import type { Pool, PoolClient } from "pg";

const DEFAULT_PROCESS_KINDS = ["MEMBER_APPLICATION", "VOLUNTEER_APPLICATION"] as const;

function processCurrentTable(kind: "MEMBER_APPLICATION" | "VOLUNTEER_APPLICATION"): string {
  return kind === "MEMBER_APPLICATION"
    ? "cg03_membership_process_current"
    : "cg03_volunteer_process_current";
}

/**
 * Ensures the default one-step protected Foundation review workflow exists for
 * membership and volunteer applications so intake and admin review work out of the box.
 */
export async function ensureApplicationReviewProcessInTx(
  tx: PoolClient,
  realmId: string,
  kind: "MEMBER_APPLICATION" | "VOLUNTEER_APPLICATION",
  actorAccountId?: string,
): Promise<{ id: string; version: number } | undefined> {
  const table = processCurrentTable(kind);
  const current = (
    await tx.query<{ id: string; version: number }>(
      `SELECT p.id, p.version FROM ${table} cur JOIN cg03_process p ON p.id=cur.process_id AND p.realm_id=cur.realm_id WHERE cur.realm_id=$1 AND p.process_kind=$2 FOR SHARE OF p`,
      [realmId, kind],
    )
  ).rows[0];
  if (current) return current;

  const realmLock = await tx.query(
    "SELECT id FROM access_realm WHERE id=$1 AND realm_key='FOUNDATION_ROOT' FOR UPDATE",
    [realmId],
  );
  if (!realmLock.rowCount) return undefined;

  const recheck = (
    await tx.query<{ id: string; version: number }>(
      `SELECT p.id, p.version FROM ${table} cur JOIN cg03_process p ON p.id=cur.process_id AND p.realm_id=cur.realm_id WHERE cur.realm_id=$1 AND p.process_kind=$2 FOR SHARE OF p`,
      [realmId, kind],
    )
  ).rows[0];
  if (recheck) return recheck;

  let configuredBy = actorAccountId;
  if (!configuredBy) {
    configuredBy = (
      await tx.query<{ account_id: string }>(
        "SELECT ar.account_id FROM account_role ar JOIN account a ON a.id=ar.account_id AND a.realm_id=ar.realm_id JOIN role r ON r.id=ar.role_id AND r.realm_id=ar.realm_id WHERE ar.realm_id=$1 AND ar.revoked_at IS NULL AND a.status='ACTIVE' AND r.active AND r.is_protected ORDER BY a.created_at LIMIT 1",
        [realmId],
      )
    ).rows[0]?.account_id;
  }
  if (!configuredBy) return undefined;

  const p = (
    await tx.query<{ id: string; version: number }>(
      "INSERT INTO cg03_process(realm_id,version,first_reviewer_capability,configured_by,process_kind) SELECT $1,COALESCE(MAX(version),0)+1,NULL,$2,$3 FROM cg03_process WHERE realm_id=$1 RETURNING id,version",
      [realmId, configuredBy, kind],
    )
  ).rows[0];
  await tx.query(
    "INSERT INTO cg03_process_step(process_id,ordinal,capability_key,protected_root_required) VALUES($1,1,'approvals.review',true)",
    [p.id],
  );
  await tx.query(`INSERT INTO ${table}(realm_id,process_id) VALUES($1,$2)`, [realmId, p.id]);
  return p;
}

/** Ensures both membership and volunteer review workflows are initialized for FOUNDATION_ROOT. */
export async function ensureDefaultApplicationReviewProcesses(pool: Pool): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const rootId = (
      await client.query<{ id: string }>(
        "SELECT id FROM access_realm WHERE realm_key='FOUNDATION_ROOT'",
      )
    ).rows[0]?.id;
    if (rootId) {
      for (const kind of DEFAULT_PROCESS_KINDS) {
        await ensureApplicationReviewProcessInTx(client, rootId, kind);
      }
    }
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
