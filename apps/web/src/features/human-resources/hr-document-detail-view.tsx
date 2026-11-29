"use client";
import type {ReactNode} from "react";
import {hrDetailDate,hrHistoryLabel,type HrDocumentDetailFields,type HrDocumentDispatchEntry} from "../../../../../packages/design-tokens/src/hr-document-detail";
import {hrBusinessDocumentNo,hrDocumentSubject,type HrRegisterRow} from "../../../../../packages/design-tokens/src/hr-document-register";
import "./hr-document-detail.css";
export type DetailRow=Omit<HrRegisterRow,"snapshot"|"document">&HrDocumentDetailFields&{snapshot?:HrRegisterRow["snapshot"]&{designation?:string;hireDate?:string;expiryDate?:string|null;lastWorkingDate?:string|null};document?:(Omit<NonNullable<HrRegisterRow["document"]>,"dispatch">&{dispatch:HrDocumentDispatchEntry[];canDownload?:boolean;canDownloadReceipt?:boolean;issuedAt?:string|null})|null};
type Props={row:DetailRow;label:(s:string)=>string;blocked:boolean;canIssue:boolean;children:ReactNode;onClose:()=>void;onView:()=>void;onUpload:()=>void;onDispatch:()=>void;onHistory:()=>void};
export function HrDocumentDetailCards({row,label,onDispatch,onUpload,canIssue,blocked}:{row:DetailRow;label:(s:string)=>string;onDispatch:()=>void;onUpload:()=>void;canIssue:boolean;blocked:boolean}){
 const issued=!!row.document?.canDownload;
 return <section className="cg-hr-detail-cards" aria-label="Memo history and tracking">
  <article className="cg-hr-detail-card" id="cg-hr-approval-history" tabIndex={-1}><h4><span aria-hidden="true">◷</span> Approval History</h4>
   {row.history===undefined?<p>History has not been loaded.</p>:!row.history.length?<p>No recorded approval events.</p>:<ol className="cg-hr-detail-timeline">{row.history.map((e,i)=><li key={e.at+e.action+i}><div><strong>{hrHistoryLabel(e.action)}</strong><small>{hrDetailDate(e.at,true)}</small></div><span>{e.actor??"Actor unavailable"}</span></li>)}</ol>}
   {row.historyTruncated&&<p>Only the first 100 recorded events are shown.</p>}
  </article>
  <article className="cg-hr-detail-card" id="cg-hr-dispatch-history" tabIndex={-1}><h4><span aria-hidden="true">↗</span> Dispatch Details {canIssue&&issued&&<button type="button" disabled={blocked} onClick={onDispatch}>Dispatch</button>}</h4>
   {row.history===undefined?<p>Dispatch history has not been loaded.</p>:!row.document?.dispatch.length?<p className="cg-hr-detail-empty">Not dispatched yet.</p>:row.document.dispatch.map((d,i)=><div className="cg-hr-detail-event" key={d.channel+i}><strong>{label(d.channel)} · {label(d.status)}</strong><small>Requested: {hrDetailDate(d.requestedAt,true)}</small><small>Requested by: {d.actor??"Not available"}</small></div>)}
   {row.dispatchTruncated&&<p>Additional dispatch records are not shown.</p>}
   <p className="cg-hr-detail-note">Provider acceptance is not proof of delivery. Tracking numbers are not supplied by the current notification workflow.</p>
  </article>
  <article className="cg-hr-detail-card"><h4><span aria-hidden="true">▤</span> Received Copies {canIssue&&issued&&row.document?.receiptStatus!=="RECEIVED_COPY_VERIFIED"&&<button type="button" disabled={blocked} onClick={onUpload}>Add Received Copy</button>}</h4>
   {row.receivedCopies===undefined?<p>Received copies have not been loaded.</p>:!row.receivedCopies.length?<p className="cg-hr-detail-empty">No received copies yet.</p>:row.receivedCopies.map((copy,i)=><div className="cg-hr-detail-event" key={copy.scannedAt+i}><strong>{copy.mime==="application/pdf"?"PDF":copy.mime==="image/png"?"PNG image":"JPEG image"}</strong><small>Scan verified: {hrDetailDate(copy.scannedAt,true)}</small></div>)}
   {row.receivedCopiesTruncated&&<p>Additional received copies are not shown.</p>}
   <p className="cg-hr-detail-note">A scan-verified received copy does not by itself confirm that the recipient received the letter.</p>
  </article>
 </section>;
}
export function HrDocumentDetailDrawer(p:Props){
 const row=p.row,s=row.snapshot,d=row.document;
 const available=!!d?.canDownload,canPreview=available||["DRAFT","SUBMITTED","APPROVED"].includes(row.status);
 const fields=[["Department",s?.department],["Recipient",s?.recipient??row.recipient],["Designation",s?.designation],["Issue Date",hrDetailDate(s?.issueDate)],["Subject",hrDocumentSubject(row,p.label(row.kind))]];
 const dispatch=d?.dispatch??[];
 return <aside className="cg-hr-detail-drawer" aria-label="Memo details"><header><h3><span aria-hidden="true">▤</span> {row.kind==="EMPLOYEE_ID"?"ID Card Details":"Memo Details"}</h3><button type="button" aria-label="Close memo details" disabled={p.blocked} onClick={p.onClose}>×</button></header>
  <div className="cg-hr-detail-status" data-state={d?.status??row.status}>{p.label(d?.status??row.status)}</div><strong className="cg-hr-detail-number">{hrBusinessDocumentNo(row.reference)||"Document"}</strong><p className="cg-hr-detail-subject">{hrDocumentSubject(row,p.label(row.kind))}</p>
  <dl>{fields.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v||"—"}</dd></div>)}</dl>
  <section><h4><span aria-hidden="true">↗</span> Dispatch Details</h4><dl><div><dt>Dispatch requested</dt><dd>{hrDetailDate(dispatch[0]?.requestedAt,true)}</dd></div><div><dt>Delivery method</dt><dd>{dispatch.length?dispatch.map(d=>p.label(d.channel)).join(", "):"—"}</dd></div><div><dt>Tracking number</dt><dd>—</dd></div><div><dt>Requested by</dt><dd>{dispatch[0]?.actor??"—"}</dd></div></dl></section>
  <section><h4><span aria-hidden="true">⚡</span> Quick Actions</h4><div className="cg-hr-detail-actions">
   {p.canIssue&&available&&d?.receiptStatus!=="RECEIVED_COPY_VERIFIED"&&<button type="button" className="cg-hr-detail-primary" disabled={p.blocked} onClick={p.onUpload}>↑ Upload Received Copy</button>}
   {p.canIssue&&available&&<button type="button" disabled={p.blocked} onClick={p.onDispatch}>↗ Dispatch Letter</button>}
   {canPreview&&<button type="button" disabled={p.blocked} onClick={p.onView}>◉ View Letter</button>}
   <button type="button" disabled={p.blocked} onClick={p.onHistory}>◷ View History</button>
  </div></section>
  <div className="cg-hr-detail-existing-actions">{p.children}</div>
 </aside>;
}
