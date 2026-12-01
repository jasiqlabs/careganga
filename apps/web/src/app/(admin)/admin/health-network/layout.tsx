import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { FoundationAdminNav } from "../../../../shared/foundation-admin-nav";
import { buildHealthcareNavProps } from "../../../../shared/healthcare-admin-shell";
import { HealthNetworkLayoutProvider } from "../../../../shared/healthcare-layout-context";
import { UnavailablePage } from "../../../../shared/unavailable-page";

export const dynamic = "force-dynamic";

export default async function HealthNetworkLayout({ children }: { children: ReactNode }) {
  const token = (await cookies()).get("cg_staff_session")?.value;
  if (!token) redirect("/admin/login");
  const backend = process.env.BACKEND_URL;
  if (!backend) {
    return (
      <UnavailablePage
        title="Healthcare access unavailable"
        description="Current permissions could not be verified."
        linkLabel="Return to account"
      />
    );
  }
  try {
    const headers = { Authorization: "Bearer " + token };
    const [me, effective] = await Promise.all([
      fetch(new URL("/api/identity/me", backend), {
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(7000),
      }),
      fetch(new URL("/api/access/effective", backend), {
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(7000),
      }),
    ]);
    if (me.status === 401 || effective.status === 401) redirect("/admin/login");
    if (!me.ok || !effective.ok) throw Error("Access unavailable");
    const person: unknown = await me.json();
    const rights: unknown = await effective.json();
    if (
      !person ||
      typeof person !== "object" ||
      !("displayName" in person) ||
      typeof person.displayName !== "string" ||
      !("roleName" in person) ||
      typeof person.roleName !== "string" ||
      !rights ||
      typeof rights !== "object" ||
      !("actions" in rights) ||
      !Array.isArray(rights.actions)
    ) {
      throw Error("Current role unavailable");
    }
    const actions = new Set<string>(
      rights.actions.flatMap((item: unknown) =>
        item && typeof item === "object" && "key" in item && typeof item.key === "string"
          ? [item.key]
          : []
      )
    );
    const navProps = buildHealthcareNavProps({
      actor: { displayName: person.displayName, roleName: person.roleName },
      actions,
      active: "healthNetwork",
    });
    return (
      <div className="shell">
        <FoundationAdminNav {...navProps} />
        <main className="workspace cg-health-admin-workspace">
          <HealthNetworkLayoutProvider>{children}</HealthNetworkLayoutProvider>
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
    ) {
      throw e;
    }
    return (
      <UnavailablePage
        title="Healthcare access cannot be verified"
        description="Protected healthcare records stay hidden until permissions can be confirmed."
        linkLabel="Return to account"
      />
    );
  }
}
