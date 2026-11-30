import React, {useEffect,useState} from "react";
import type {CG01AccountList} from "@careganga/api-contracts";
import Link from "next/link";
import {roleAreaDisplay} from "./roles-permissions-types";
import {formatDisplayDateTime} from "../users-management/users-management-types";
import type { Role } from "./roles-permissions-types";
import { roleColor } from "../../../../../../packages/design-tokens/src/index";
import {
  IconEye,
  IconPencil,
  IconCopy,
  IconBan,
  IconClock
} from "./roles-permissions-icons";

type Props = {
  selectedRole: Role | null;
  canManage: boolean;
  canAudit: boolean;
  canViewAccounts:boolean;
  canAssign:boolean;
  totalActions:number;
  saving: boolean;
  onViewDetails: (role: Role) => void;
  onEditRole: (role: Role) => void;
  onCopyRole: (role: Role) => void;
  onRetireRole: (role: Role) => void;
  onViewActivity: () => void;
};

export function RoleDetailsPanel({
  selectedRole,
  canManage,
  canAudit,canViewAccounts,canAssign,totalActions,
  saving,
  onViewDetails,
  onEditRole,
  onCopyRole,
  onRetireRole,
  onViewActivity
}: Props) {
  const [assigned,setAssigned]=useState<{roleRef:string;rows:CG01AccountList["accounts"]}|null>(null);
  const [assignedError,setAssignedError]=useState("");
  const ref=selectedRole?.roleRef;
  const revision=selectedRole?.revision;
  useEffect(()=>{
    setAssigned(null);setAssignedError("");
    if(!ref||!canViewAccounts)return;
    const controller=new AbortController();
    const params=new URLSearchParams({roleRef:ref,limit:"5",offset:"0"});
    void fetch("/api/access/accounts?"+params,{credentials:"same-origin",cache:"no-store",signal:controller.signal})
      .then(async response=>{if(!response.ok)throw Error("Assigned users are unavailable.");return response.json() as Promise<CG01AccountList>;})
      .then(page=>{if(!controller.signal.aborted){if(!Array.isArray(page.accounts)||page.accounts.some(row=>row.roleRef!==ref))throw Error("Assigned users cannot be verified.");setAssigned({roleRef:ref,rows:page.accounts});}})
      .catch(()=>{if(!controller.signal.aborted)setAssignedError("Assigned users are unavailable.");});
    return()=>controller.abort();
  },[ref,revision,canViewAccounts]);
  if (!selectedRole) {
    return (
      <aside aria-label="Selected role details" className="cg-rp-panel">
        <header className="cg-rp-panel-header">
          <div className="cg-rp-panel-title-wrap">
            <h2 className="cg-rp-panel-title">Role Details</h2>
            <p className="cg-rp-panel-subtitle">Foundation access</p>
          </div>
        </header>
        <div style={{ padding: "2rem", textAlign: "center", color: "#64748B", fontSize: "0.8125rem" }}>
          Select a role to inspect its details and actions.
        </div>
      </aside>
    );
  }

  const getInitials = (name: string) => {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  const initials = getInitials(selectedRole.name);
  const bgColor = roleColor(selectedRole.colorKey);

  const canEdit = canManage && !selectedRole.protected && selectedRole.active;
  const canCopy = canManage && !selectedRole.protected && selectedRole.active;
  const canRetire = canManage && !selectedRole.protected && selectedRole.active && selectedRole.assignedCount === 0;

  return (
    <aside aria-label="Selected role details" className="cg-rp-panel">
      <header className="cg-rp-panel-header">
        <div className="cg-rp-panel-title-wrap">
          <h2 className="cg-rp-panel-title">Role Details</h2>
          <p className="cg-rp-panel-subtitle">Foundation access</p>
        </div>
      </header>

      <div className="cg-rp-role-details-content">
        {/* Hero Identity */}
        <div className="cg-rp-detail-hero">
          <div
            className="cg-rp-detail-avatar-lg"
            style={{ backgroundColor: bgColor }}
            aria-hidden="true"
          >
            {initials}
          </div>
          <h3 className="cg-rp-detail-name">{selectedRole.name}</h3>

          <div className="cg-rp-detail-badges">
            <span className={`cg-rp-badge ${selectedRole.active ? "active" : "retired"}`}>
              ● {selectedRole.active ? "Active" : "Retired"}
            </span>
            <span className={`cg-rp-badge ${selectedRole.protected ? "system" : "custom"}`}>
              {selectedRole.protected ? "System Role" : "Custom Role"}
            </span>
          </div>
        </div>

        {/* Metadata List */}
        <div className="cg-rp-detail-meta-list">
          <div className="cg-rp-detail-meta-row">
            <span className="cg-rp-detail-meta-label">Scope</span>
            <span className="cg-rp-detail-meta-val">{roleAreaDisplay(selectedRole.areaLevel)}</span>
          </div>

          <div className="cg-rp-detail-meta-row">
            <span className="cg-rp-detail-meta-label">Created by</span>
            <span className="cg-rp-detail-meta-val">{selectedRole.creatorDisplay??"Not recorded"}</span>
          </div>
          <div className="cg-rp-detail-meta-row">
            <span className="cg-rp-detail-meta-label">Created on</span>
            <span className="cg-rp-detail-meta-val">{formatDisplayDateTime(selectedRole.createdAt,"Not recorded")}</span>
          </div>
          <div className="cg-rp-detail-meta-row">
            <span className="cg-rp-detail-meta-label">Assigned accounts</span>
            <span className="cg-rp-detail-meta-val">{selectedRole.assignedCount}</span>
          </div>

          <div className="cg-rp-detail-meta-row">
            <span className="cg-rp-detail-meta-label">Allowed actions</span>
            <span className="cg-rp-detail-meta-val">
              {selectedRole.protected ? "Protected administrator" : `${selectedRole.actionKeys.length} of ${totalActions} granted`}
            </span>
          </div>
        </div>

        {/* Description Box */}
        <div className="cg-rp-detail-desc-box">
          <span style={{ display: "block", fontSize: "0.7rem", fontWeight: 700, color: "#64748B", marginBottom: "0.2rem" }}>
            Description
          </span>
          <span>{selectedRole.description || "No description provided."}</span>
        </div>

        {canViewAccounts&&<section aria-label="Assigned users" className="cg-rp-detail-desc-box">
          <div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap"}}><strong>Assigned Users ({selectedRole.assignedCount})</strong>
            {canAssign&&selectedRole.active&&!selectedRole.protected&&<Link href="/admin/accounts?view=role-assignment">Assign</Link>}
          </div>
          {assignedError?<p role="alert">{assignedError}</p>:assigned?.roleRef!==selectedRole.roleRef?<p role="status">Loading assigned users…</p>:assigned.rows.length===0?<p>No assigned users.</p>:assigned.rows.map(row=><div key={row.accountRef} style={{padding:"8px 0",borderTop:"1px solid #e2e8f0",overflowWrap:"anywhere"}}><strong>{row.displayName}</strong>{row.email&&<div>{row.email}</div>}</div>)}
          {selectedRole.assignedCount>5&&<Link href="/admin/accounts">View account directory</Link>}
        </section>}
        {/* Actions Stack */}
        <div className="cg-rp-detail-actions-stack">
          <button
            type="button"
            className="cg-rp-detail-action-btn"
            onClick={() => onViewDetails(selectedRole)}
          >
            <IconEye size={15} />
            <span>View details</span>
          </button>

          {canEdit && (
            <button
              type="button"
              className="cg-rp-detail-action-btn"
              onClick={() => onEditRole(selectedRole)}
              disabled={saving}
            >
              <IconPencil size={15} />
              <span>Edit role</span>
            </button>
          )}

          {canCopy && (
            <button
              type="button"
              className="cg-rp-detail-action-btn"
              onClick={() => onCopyRole(selectedRole)}
              disabled={saving}
            >
              <IconCopy size={15} />
              <span>Copy role</span>
            </button>
          )}

          {!selectedRole.protected && selectedRole.active && (
            <button
              type="button"
              className="cg-rp-detail-action-btn"
              onClick={() => onRetireRole(selectedRole)}
              disabled={!canRetire || saving}
              title={
                selectedRole.assignedCount > 0
                  ? "Reassign assigned accounts before retiring this role"
                  : "Retire this role"
              }
            >
              <IconBan size={15} />
              <span>Retire role</span>
            </button>
          )}

          {canAudit && (
            <button
              type="button"
              className="cg-rp-detail-action-btn"
              onClick={onViewActivity}
            >
              <IconClock size={15} />
              <span>View role activity</span>
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
