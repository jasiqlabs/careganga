"use client";

import React from "react";
import type { CG03ProcessView } from "./registration-approvals-types";
import {approvalSteps,readApprovalRoute} from "./approval-route-summary";
import {
  IconShield,
  IconLock,
  IconArrowRight,
  IconLayers,
  IconSliders
} from "./registration-approvals-icons";

interface VersionProcessViewProps {
  process: CG03ProcessView | null;
  loading: boolean;
  mayConfigure: boolean;
  onOpenVersionModal: () => void;
}

export function VersionProcessView({
  process,
  loading,
  mayConfigure,
  onOpenVersionModal
}: VersionProcessViewProps) {
  const route=readApprovalRoute(process);
  if(!route)return <p role="status">{loading?"Checking the active process…":"The active process could not be verified. Refresh before configuring it."}</p>;
  const currentVersion=route.version;
  const steps=approvalSteps(route);
  const versionHistory=[{
   version:`v${currentVersion}`,
   versionBadgeClass:"badge-v-active",
   description:"Protected role-change process",
   route:steps.map(step=>step.reviewer).join(" → "),
   status:"Active"
  }];

  return (
    <div className="cg-ra-process-section">
      {/* 1. Approval Process Card matching Wireframe Panel 9 */}
      <div className="cg-ra-approval-process-card">
        <div className="cg-ra-process-card-header">
          <div className="cg-ra-process-card-title-wrap">
            <div className="cg-ra-process-shield-icon">
              <IconShield size={22} />
            </div>
            <h3 className="cg-ra-process-card-title">Approval Process</h3>
            <span className="cg-ra-badge badge-approved">
              <span className="cg-ra-badge-dot" /> Active (v{currentVersion})
            </span>
          </div>

          {mayConfigure && (
            <button
              type="button"
              className="cg-ra-btn-configure"
              onClick={onOpenVersionModal}
            >
              <IconSliders size={16} /> Configure Process
            </button>
          )}
        </div>

        {/* Visual Workflow Representation: Step 1 -> Step 2 | Security */}
        <div className="cg-ra-workflow-strip">
          {steps.map((step,index)=><React.Fragment key={step.label}>
            {index>0&&<div className="cg-ra-workflow-arrow-wrap"><IconArrowRight size={20} className="cg-ra-workflow-arrow" /></div>}
            <div className="cg-ra-workflow-step-box">
             <div className="cg-ra-step-number-badge">{index+1}</div>
             <div className="cg-ra-step-info"><strong className="cg-ra-step-title">{step.label}</strong><span className="cg-ra-step-desc">{step.reviewer}</span></div>
            </div>
          </React.Fragment>)}

          <div className="cg-ra-workflow-divider" />

          <div className="cg-ra-workflow-security-box">
            <div className="cg-ra-security-icon-wrap">
              <IconLock size={18} />
            </div>
            <div className="cg-ra-step-info">
              <strong className="cg-ra-step-title">Security</strong>
              <span className="cg-ra-step-desc">{route.requiresCurrentPassword?"Current password required":"Current password requirement not enabled"}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Process Versions Table Card matching Wireframe Panel 9 */}
      <div className="cg-ra-process-versions-card">
        <div className="cg-ra-versions-header">
          <IconLayers size={20} className="cg-ra-versions-icon" />
          <h4 className="cg-ra-versions-title">Process Versions</h4>
        </div>

        <p style={{padding:"0 1rem",fontSize:"0.8rem"}}>Only the current verified version is returned by this view. Historical versions are not inferred.</p>
        <div className="cg-ra-table-wrap">
          <table className="cg-ra-table">
            <thead>
              <tr>
                <th style={{ width: "120px" }}>Version</th>
                <th>Description</th>
                <th>Reviewer Route</th>
                <th style={{ width: "130px" }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {versionHistory.map((item) => (
                <tr key={item.version}>
                  <td>
                    <span className={`cg-ra-version-badge ${item.versionBadgeClass}`}>
                      {item.version}
                    </span>
                  </td>
                  <td>
                    <span className="cg-ra-version-desc">{item.description}</span>
                  </td>
                  <td>
                    <span className="cg-ra-version-route">{item.route}</span>
                  </td>
                  <td>
                    {item.status === "Active" ? (
                      <span className="cg-ra-badge badge-approved">
                        <span className="cg-ra-badge-dot" /> Active
                      </span>
                    ) : (
                      <span className="cg-ra-badge badge-archived">
                        <span className="cg-ra-badge-dot" /> Archived
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
