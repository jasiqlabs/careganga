import Link from "next/link";
import { ArrowLeft, Settings } from "lucide-react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { VisitReviewPolicy } from "../../../../../features/projects/visit-review-policy";
import "../../../../../features/projects/visit-review-policy.css";
import { FoundationAdminNav } from "../../../../../shared/foundation-admin-nav";
import { UnavailablePage } from "../../../../../shared/unavailable-page";

export const dynamic = "force-dynamic";

export default async function DedicatedOperationsPage() {
  const token = (await cookies()).get("cg_staff_session")?.value;
  if (!token) redirect("/admin/login");
  const endpoint = process.env.BACKEND_URL;
  try {
    if (!endpoint) throw Error("Unavailable");
    const headers = { Authorization: "Bearer " + token };
    const [me, rights] = await Promise.all([
      fetch(new URL("/api/identity/me", endpoint), {
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      }),
      fetch(new URL("/api/access/effective", endpoint), {
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      }),
    ]);
    if (me.status === 401 || rights.status === 401) redirect("/admin/login");
    if (!me.ok || !rights.ok) throw Error("Access unavailable");
    const actor = await me.json(),
      access = await rights.json();
    if (
      typeof actor?.displayName !== "string" ||
      typeof actor?.roleName !== "string" ||
      !Array.isArray(access?.actions)
    )
      throw Error("Access unavailable");
    const actions = access.actions
      .filter(
        (x: unknown): x is { key: string } =>
          !!x && typeof x === "object" && "key" in x && typeof x.key === "string"
      )
      .map((x: { key: string }) => x.key);
    if (!actions.includes("projects.visits.view"))
      return (
        <UnavailablePage
          title="Field visits access unavailable"
          description="Your current role cannot view field visits."
          linkLabel="Return to dashboard"
        />
      );
    if (!actions.includes("approvals.process.manage"))
      return (
        <UnavailablePage
          title="Visit Approval Settings access restricted"
          description="Your current role cannot open this page."
          linkLabel="Return to dashboard"
        />
      );
    return (
      <div className="shell">
        <FoundationAdminNav
          active="fieldVisits"
          initialActions={actions}
          displayName={actor.displayName}
          roleName={actor.roleName}
          canViewRoles={actions.includes("roles.view")}
          canViewAccounts={actions.includes("accounts.view")}
          canViewBranches={actions.includes("foundation.branches.view")}
          canViewFoundation={actions.includes("foundation.profile.view")}
        />
        <main className="workspace cg-ops-workspace cg-vas-workspace">
          <div className="cg-vas-shell">
            <div className="cg-vas-header-block">
              <Link className="cg-vas-back-btn" href="/admin/field-visits">
                <ArrowLeft size={15} aria-hidden="true" />
                <span>Back to Field Visits</span>
              </Link>
              <header className="cg-vas-page-header">
                <span className="cg-vas-header-icon" aria-hidden="true">
                  <Settings size={23} strokeWidth={2} />
                </span>
                <div className="cg-vas-header-copy">
                  <h1>Visit Approval Settings</h1>
                  <p>
                    Configure the independent approval route for newly submitted
                    field visits.
                  </p>
                </div>
              </header>
            </div>
            <VisitReviewPolicy dedicated />
          </div>
        </main>
      </div>
    );
  } catch (e) {
    if (
      e &&
      typeof e === "object" &&
      "digest" in e &&
      typeof e.digest === "string" &&
      e.digest.startsWith("NEXT_REDIRECT")
    )
      throw e;
    return (
      <UnavailablePage
        title="Field visits unavailable"
        description="We cannot confirm your field visit access."
        linkLabel="Return to dashboard"
      />
    );
  }
}
