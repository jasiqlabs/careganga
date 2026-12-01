"use client";

import type { ReactNode } from "react";
import { FoundationAdminNav, type FoundationAdminNavProps } from "./foundation-admin-nav";
import { useInsideHealthNetworkLayout } from "./healthcare-layout-context";

/**
 * Renders the outer .shell + FoundationAdminNav only when not already mounted
 * inside a persistent Next.js App Router layout (e.g. /center). Inside
 * /admin/health-network/*, layout.tsx keeps FoundationAdminNav mounted across
 * navigations so only the workspace breadcrumb and page content swap.
 */
export function HealthcareShellFrame({
  navProps,
  breadcrumb,
  children,
}: {
  navProps: FoundationAdminNavProps;
  breadcrumb: ReactNode;
  children: ReactNode;
}) {
  const insideLayout = useInsideHealthNetworkLayout();
  if (insideLayout) {
    return (
      <>
        {breadcrumb}
        {children}
      </>
    );
  }
  return (
    <div className="shell">
      <FoundationAdminNav {...navProps} />
      <main className="workspace cg-health-admin-workspace">
        {breadcrumb}
        {children}
      </main>
    </div>
  );
}
