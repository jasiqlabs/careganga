import { ForbiddenException, Injectable } from "@nestjs/common";
import type { PoolClient } from "pg";
import { implementedCapability } from "../domain/capability-catalog";
import type { VerifiedFoundationActor } from "../public-api";

/** CG-01-owned current actor/eligibility facade: other modules never join identity tables. */
@Injectable()
export class FoundationStructureIdentityFacade {
  async assertCurrent(client:PoolClient,actor:VerifiedFoundationActor,action:string):Promise<void>{
    if(!implementedCapability(action))throw new ForbiddenException("This action is unavailable");
    const current=await client.query<{is_protected:boolean;has_grant:boolean}>(`
      SELECT r.is_protected,
        EXISTS(SELECT 1 FROM role_grant g WHERE g.role_id=r.id AND g.capability_key=$4) AS has_grant
      FROM auth_session s
      JOIN account a ON a.id=s.account_id AND a.status='ACTIVE'
        AND a.access_version=s.account_access_version AND a.id=$2 AND a.realm_id=$3
      JOIN access_realm realm ON realm.id=a.realm_id AND realm.realm_key='FOUNDATION_ROOT'
      JOIN account_role ar ON ar.account_id=a.id AND ar.realm_id=a.realm_id AND ar.revoked_at IS NULL
      JOIN role r ON r.id=ar.role_id AND r.active
        AND cg01_role_area_ready(ar.realm_id,ar.account_id,r.area_level)
      LEFT JOIN auth_security_policy policy ON policy.access_realm_id=a.realm_id
      WHERE s.id=$1 AND s.revoked_at IS NULL AND s.expires_at>now()
        AND s.password_authenticated_at IS NOT NULL
        AND s.issued_at>now()-make_interval(secs=>COALESCE(policy.max_session_age_seconds,28800))
        AND s.last_seen_at>now()-make_interval(secs=>COALESCE(policy.idle_timeout_seconds,1800))
      FOR SHARE OF s,a,ar,r`,[actor.activeSessionId,actor.accountId,actor.realmId,action]);
    if(!current.rowCount||!current.rows.some(row=>row.is_protected||row.has_grant))
      throw new ForbiddenException("This Foundation action is not permitted");
  }
  /** Public patient SELF actions have no grant-based Foundation admin role.
   * Current session, account/access version and Foundation-root proof still
   * must be checked in the same patient financial transaction.
   */
  async assertRootSelfSessionCurrent(client:PoolClient,actor:VerifiedFoundationActor){
    const q=await client.query(
      "SELECT 1 FROM auth_session s "+
      "JOIN account a ON a.id=s.account_id AND a.realm_id=$3 "+
      "AND a.status='ACTIVE' AND a.access_version=s.account_access_version "+
      "JOIN access_realm root ON root.id=a.realm_id AND root.realm_key='FOUNDATION_ROOT' "+
      "LEFT JOIN auth_security_policy policy ON policy.access_realm_id=a.realm_id "+
      "WHERE s.id=$1 AND a.id=$2 AND s.revoked_at IS NULL "+
      "AND s.expires_at>now() AND s.password_authenticated_at IS NOT NULL "+
      "AND s.issued_at>now()-make_interval(secs=>"+
      "COALESCE(policy.max_session_age_seconds,28800)) "+
      "AND s.last_seen_at>now()-make_interval(secs=>"+
      "COALESCE(policy.idle_timeout_seconds,1800)) "+
      "FOR SHARE OF s,a",
      [actor.activeSessionId,actor.accountId,actor.realmId]
    );
    if(!q.rowCount)
      throw new ForbiddenException("Your current private session has changed");
  }
  async eligibleOfficeholder(client:PoolClient,actor:VerifiedFoundationActor,accountRef:string):Promise<{accountRef:string;displayName:string}>{
    const found=await client.query<{id:string;display_name:string}>(`
      SELECT a.id,a.display_name FROM account a
      JOIN account_role ar ON ar.account_id=a.id AND ar.realm_id=a.realm_id AND ar.revoked_at IS NULL
      JOIN role r ON r.id=ar.role_id AND r.active=true
      WHERE a.id=$1 AND a.realm_id=$2 AND a.status='ACTIVE'
      FOR SHARE OF a,ar,r`,[accountRef,actor.realmId]);
    if(!found.rowCount)throw new ForbiddenException("Select an eligible current Foundation account");
    return {accountRef:found.rows[0].id,displayName:found.rows[0].display_name};
  }
  /** One CG01-owned staff-only selector for CG02 delegated branch/area access.
   * Public patient/community roles are not Foundation staff. Lock the account
   * exclusively before CG02 grant updates access_version, serializing competing
   * administrators and preventing SELECT FOR SHARE -> UPDATE upgrade deadlocks.
   */
  async eligibleDelegatedStaff(client:PoolClient,actor:VerifiedFoundationActor,accountRef:string):
   Promise<{accountRef:string;displayName:string}>{
    const q=await client.query<{id:string;display_name:string}>(`
      SELECT a.id,a.display_name FROM account a
      WHERE a.id=$1 AND a.realm_id=$2 AND a.status='ACTIVE'
       AND EXISTS(
        SELECT 1 FROM account_role ar JOIN role r
          ON r.id=ar.role_id AND r.realm_id=ar.realm_id
        WHERE ar.realm_id=a.realm_id AND ar.account_id=a.id
          AND ar.revoked_at IS NULL AND r.active
          AND NOT r.is_protected
          AND r.normalized_name NOT IN ('careganga patient','careganga community applicant')
       )
       AND NOT EXISTS(
        SELECT 1 FROM account_role roots JOIN role elevated
         ON elevated.id=roots.role_id AND elevated.realm_id=roots.realm_id
        WHERE roots.account_id=a.id AND roots.realm_id=a.realm_id
          AND roots.revoked_at IS NULL AND elevated.active AND elevated.is_protected
       ) FOR UPDATE OF a`,[accountRef,actor.realmId]);
    if(!q.rows[0])throw new ForbiddenException("Choose an active Foundation staff account");
    return {accountRef:q.rows[0].id,displayName:q.rows[0].display_name};
  }
  /** Staff search is intentionally distinct from the public-applicant
   * and general-officeholder lookups reused by other Foundation forms.
   */
  async eligibleDelegatedStaffOptions(client:PoolClient,actor:VerifiedFoundationActor,search:string){
    const q=await client.query<{id:string;display_name:string}>(`
      SELECT a.id,a.display_name FROM account a
      WHERE a.realm_id=$1 AND a.status='ACTIVE'
       AND ($2='' OR strpos(lower(a.display_name),$2)>0)
       AND EXISTS(
        SELECT 1 FROM account_role ar JOIN role r
          ON r.id=ar.role_id AND r.realm_id=ar.realm_id
        WHERE ar.realm_id=a.realm_id AND ar.account_id=a.id
          AND ar.revoked_at IS NULL AND r.active
          AND NOT r.is_protected
          AND r.normalized_name NOT IN ('careganga patient','careganga community applicant')
       )
       AND NOT EXISTS(
        SELECT 1 FROM account_role roots JOIN role elevated
         ON elevated.id=roots.role_id AND elevated.realm_id=roots.realm_id
        WHERE roots.account_id=a.id AND roots.realm_id=a.realm_id
          AND roots.revoked_at IS NULL AND elevated.active AND elevated.is_protected
       )
      ORDER BY a.display_name,a.id LIMIT 30`,[actor.realmId,
       search.trim().toLowerCase()]);
    return q.rows.map(x=>({value:x.id,label:x.display_name}));
  }
  async assertPatientSessionCurrent(client:PoolClient,actor:VerifiedFoundationActor){
    return this.assertRootSelfSessionCurrent(client,actor);
  }
  /** Current verified community applicant, without a patient record or staff
   * grant. Only the actual signed-in account may consume this private proof. */
  async membershipApplicant(client:PoolClient,actor:VerifiedFoundationActor){
    if(!actor.membershipGuest)return this.verifiedCommunityApplicant(client,actor);
    const q=await client.query<{name:string;mobile:string;email:string}>(`SELECT a.display_name AS name,a.contact_phone AS mobile,g.claimed_email AS email
      FROM membership_guest_session g JOIN account a ON a.id=g.account_id AND a.realm_id=g.root_realm_id
      WHERE g.id=$1 AND g.account_id=$2 AND g.root_realm_id=$3 AND g.expires_at>now() AND g.revoked_at IS NULL
      AND a.status='ACTIVE' AND a.membership_guest AND a.contact_phone ~ '^[+]91[6-9][0-9]{9}
    await this.assertRootSelfSessionCurrent(client,actor);
    const q=await client.query<{display_name:string;contact_phone:string;normalized_email:string|null}>(`
     SELECT a.display_name,a.contact_phone,a.normalized_email FROM account a
     WHERE a.id=$1 AND a.realm_id=$2 AND a.status='ACTIVE'
       AND a.contact_phone_verified_at IS NOT NULL
       AND a.contact_phone ~ '^[+]91[6-9][0-9]{9}$'
       AND EXISTS(SELECT 1 FROM account_role ar JOIN role r ON r.id=ar.role_id AND r.realm_id=ar.realm_id AND r.active
        WHERE ar.account_id=a.id AND ar.realm_id=a.realm_id AND ar.revoked_at IS NULL)
     FOR SHARE OF a`,[actor.accountId,actor.realmId]);
    if(!q.rows[0])throw new ForbiddenException("Verify your mobile contact and sign in before starting an application.");
    const v=q.rows[0];return {name:v.display_name,mobile:v.contact_phone,email:v.normalized_email};
  }
  /** Read-only, root-scoped display projection for permitted CG-02 lists/history.
   * Inactive accounts retain their actual historical names; this never grants access.
   */
  async accountLabels(client:PoolClient,actor:VerifiedFoundationActor,ids:readonly string[]):Promise<Record<string,string>>{
    const distinct=[...new Set(ids)];
    if(distinct.length>100)throw new ForbiddenException("Too many account labels requested");
    if(distinct.length===0)return {};
    const rows=await client.query<{id:string;display_name:string}>(`
      SELECT id,display_name FROM account WHERE realm_id=$1 AND id=ANY($2::uuid[])`,
      [actor.realmId,distinct]);
    return Object.fromEntries(rows.rows.map(row=>[row.id,row.display_name]));
  }
  async eligibleOfficeholderOptions(client:PoolClient,actor:VerifiedFoundationActor,search:string):Promise<{value:string;label:string}[]>{
    const rows=await client.query<{id:string;display_name:string}>(`
      SELECT DISTINCT a.id,a.display_name FROM account a
      JOIN account_role ar ON ar.account_id=a.id AND ar.realm_id=a.realm_id AND ar.revoked_at IS NULL
      JOIN role r ON r.id=ar.role_id AND r.active
      WHERE a.realm_id=$1 AND a.status='ACTIVE' AND
        ($2='' OR lower(a.display_name) LIKE $2 ESCAPE '\\')
      ORDER BY a.display_name,a.id LIMIT 30`,
      [actor.realmId,search?"%"+search.toLowerCase().replace(/[\\%_]/g,"\\$&")+"%":""]);
    return rows.rows.map(x=>({value:x.id,label:x.display_name}));
  }
}
 FOR SHARE OF g,a`,[actor.activeSessionId,actor.accountId,actor.realmId]);
    if(!q.rows[0])throw new ForbiddenException("Your private application session expired. Contact the Foundation to resume.");
    return q.rows[0];
  }
  async verifiedCommunityApplicant(client:PoolClient,actor:VerifiedFoundationActor){
    await this.assertRootSelfSessionCurrent(client,actor);
    const q=await client.query<{display_name:string;contact_phone:string;normalized_email:string|null}>(`
     SELECT a.display_name,a.contact_phone,a.normalized_email FROM account a
     WHERE a.id=$1 AND a.realm_id=$2 AND a.status='ACTIVE'
       AND a.contact_phone_verified_at IS NOT NULL
       AND a.contact_phone ~ '^[+]91[6-9][0-9]{9}$'
       AND EXISTS(SELECT 1 FROM account_role ar JOIN role r ON r.id=ar.role_id AND r.realm_id=ar.realm_id AND r.active
        WHERE ar.account_id=a.id AND ar.realm_id=a.realm_id AND ar.revoked_at IS NULL)
     FOR SHARE OF a`,[actor.accountId,actor.realmId]);
    if(!q.rows[0])throw new ForbiddenException("Verify your mobile contact and sign in before starting an application.");
    const v=q.rows[0];return {name:v.display_name,mobile:v.contact_phone,email:v.normalized_email};
  }
  /** Read-only, root-scoped display projection for permitted CG-02 lists/history.
   * Inactive accounts retain their actual historical names; this never grants access.
   */
  async accountLabels(client:PoolClient,actor:VerifiedFoundationActor,ids:readonly string[]):Promise<Record<string,string>>{
    const distinct=[...new Set(ids)];
    if(distinct.length>100)throw new ForbiddenException("Too many account labels requested");
    if(distinct.length===0)return {};
    const rows=await client.query<{id:string;display_name:string}>(`
      SELECT id,display_name FROM account WHERE realm_id=$1 AND id=ANY($2::uuid[])`,
      [actor.realmId,distinct]);
    return Object.fromEntries(rows.rows.map(row=>[row.id,row.display_name]));
  }
  async eligibleOfficeholderOptions(client:PoolClient,actor:VerifiedFoundationActor,search:string):Promise<{value:string;label:string}[]>{
    const rows=await client.query<{id:string;display_name:string}>(`
      SELECT DISTINCT a.id,a.display_name FROM account a
      JOIN account_role ar ON ar.account_id=a.id AND ar.realm_id=a.realm_id AND ar.revoked_at IS NULL
      JOIN role r ON r.id=ar.role_id AND r.active
      WHERE a.realm_id=$1 AND a.status='ACTIVE' AND
        ($2='' OR lower(a.display_name) LIKE $2 ESCAPE '\\')
      ORDER BY a.display_name,a.id LIMIT 30`,
      [actor.realmId,search?"%"+search.toLowerCase().replace(/[\\%_]/g,"\\$&")+"%":""]);
    return rows.rows.map(x=>({value:x.id,label:x.display_name}));
  }
}
