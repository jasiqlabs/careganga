"use client";
import {useState,useEffect} from "react";
import {hrBusinessDocumentNo,hrDocumentSubject,hrRegisterTabs,type HrRegisterRow,type HrRegisterFilters,type HrRegisterSummary} from "../../../../../packages/design-tokens/src/hr-document-register";
import "./hr-document-register.css";
type Props<T extends HrRegisterRow>={rows:T[];summary:HrRegisterSummary|null;cards:{label:string;count:number}[];filters:HrRegisterFilters;appliedStatus:string;family:string;kinds:string[];departments:string[];offset:number;limit:number;hasMore:boolean;loading:boolean;failed:boolean;blocked:boolean;exporting:boolean;invalidDates:boolean;label:(s:string)=>string;onFilters:(patch:Partial<HrRegisterFilters>)=>void;onApply:()=>void;onClear:()=>void;onTab:(status:string)=>void;onCreate:()=>void;onExport:(rows:T[])=>void;onOpen:(row:T)=>void;onPage:(offset:number)=>void;onLimit:(limit:number)=>void;onRetry:()=>void};
const paths=["M7 3h8l4 4v14H5V3h2m7 0v5h5M8 12h8m-8 4h8","M12 3a9 9 0 1 0 .01 0M12 7v5l3 2","M3 11l18-8-8 18-3-7-7-3m7 3 11-11","M7 3h10M7 21h10M8 3v4l4 5-4 5v4m8-18v4l-4 5 4 5v4","M12 3a9 9 0 1 0 .01 0M8 12l3 3 5-6","M4 6h16v15H4zM4 10h16M8 3v6m8-6v6"];
const colors=["#2563EB","#6C4AF2","#079669","#D99B0A","#16A34A","#A21CAF"], backgrounds=["#EDF3FF","#F1EEFF","#EAFBF2","#FFF8E1","#EBF9EE","#F9EEFF"];
function Icon({path}:{path:string}){return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path}/></svg>;}
export function HrDocumentRegisterView<T extends HrRegisterRow>(p:Props<T>){
 const [picked,setPicked]=useState<string[]>([]);
 const keys=p.rows.map(row=>hrBusinessDocumentNo(row.reference)).filter(Boolean);
 const fingerprint=keys.join("|");
 useEffect(()=>{setPicked([]);},[fingerprint,p.offset,p.appliedStatus]);
 const chosen=p.rows.filter(row=>picked.includes(hrBusinessDocumentNo(row.reference)));
 const all=keys.length>0&&keys.every(k=>picked.includes(k));
 const unavailable=p.loading||p.failed||!p.summary;
 const disabled=p.blocked;
 const filter=(patch:Partial<HrRegisterFilters>)=>p.onFilters(patch);
 return <section className="cg-hr-letter-register" aria-label="Document register">
  <div className="cg-hr-register-cards">{p.cards.map((card,i)=><article key={card.label} className="cg-hr-register-kpi"><span className="cg-hr-register-icon" style={{color:colors[i],background:backgrounds[i]}}><Icon path={paths[i]}/></span><div><small>{p.family==="LETTERS"?card.label.replace("documents","letters"):card.label}</small><strong>{unavailable?"—":card.count.toLocaleString("en-IN")}</strong></div></article>)}</div>
  <div className="cg-hr-register-panel">
   <header className="cg-hr-register-heading"><h3><span style={{color:"#1B57F3"}}><Icon path={paths[0]}/></span>{p.family==="LETTERS"?"Memo Register":"Document Register"}</h3><button className="cg-hr-register-primary" type="button" disabled={disabled} onClick={p.onCreate}>＋ {p.family==="LETTERS"?"Create New Letter":"Create Document"}</button></header>
   <div className="cg-hr-register-tabs" role="group" aria-label="Document lifecycle">{hrRegisterTabs.map(t=><button type="button" disabled={disabled} key={t.value} aria-pressed={p.appliedStatus===t.value} onClick={()=>{setPicked([]);p.onTab(t.value);}}>{t.value==="ALL"&&p.family!=="LETTERS"?"All documents":t.label}</button>)}</div>
   <div className="cg-hr-register-filters">
    <label className="cg-hr-register-search"><span aria-hidden="true"><Icon path="M10 3a7 7 0 1 0 .01 0M15 15l6 6"/></span><input aria-label="Search memo number, recipient or subject" placeholder="Search by memo number, recipient, subject..." maxLength={80} disabled={disabled} value={p.filters.search} onChange={e=>filter({search:e.target.value})} onKeyDown={e=>{if(e.key==="Enter"&&!p.invalidDates&&!disabled){setPicked([]);p.onApply();}}}/></label>
    <select aria-label="Department" disabled={disabled} value={p.filters.department} onChange={e=>filter({department:e.target.value})}><option value="ALL">All Departments</option>{p.departments.map(d=><option key={d} value={d}>{d}</option>)}</select>
    <select aria-label="Document status" disabled={disabled} value={p.filters.status} onChange={e=>filter({status:e.target.value})}>{["ALL","DRAFT","SUBMITTED","APPROVED","PENDING","ISSUED","REVOKED","UNKNOWN","RETURNED","REJECTED","DISPATCHED","ACKNOWLEDGED","RECEIVED_COPY_VERIFIED","AWAITING_ACKNOWLEDGEMENT","FAILED","VERIFYING"].map(s=><option key={s} value={s}>{s==="ALL"?"All Status":p.label(s)}</option>)}</select>
    <select aria-label="Document type" disabled={disabled} value={p.filters.type} onChange={e=>filter({type:e.target.value})}><option value="ALL">All Types</option>{p.kinds.map(s=><option key={s} value={s}>{p.label(s)}</option>)}</select>
    <div className="cg-hr-register-date"><input aria-label="Issue date from" type="date" disabled={disabled} value={p.filters.from} onChange={e=>filter({from:e.target.value})}/><span aria-hidden="true">–</span><input aria-label="Issue date to" type="date" disabled={disabled} value={p.filters.to} onChange={e=>filter({to:e.target.value})}/></div>
    <button type="button" disabled={disabled||p.invalidDates} onClick={()=>{setPicked([]);p.onApply();}}><Icon path="M3 4h18l-7 9v6l-4 2v-8z"/>Filter</button>
    <button type="button" disabled={disabled||unavailable||!p.summary?.filtered} onClick={()=>p.onExport(chosen)}><Icon path="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>{p.exporting?"Preparing…":chosen.length?"Export ("+chosen.length+")":"Export"}</button>
    <button type="button" disabled={disabled} onClick={()=>{setPicked([]);p.onClear();}}>Clear</button>
   </div>
   {p.invalidDates&&<p role="alert" className="cg-hr-register-message">Enter valid dates with the end on or after the start.</p>}
   <div className="cg-hr-register-table-wrap"><table><thead><tr><th><input aria-label="Select all on this page" type="checkbox" disabled={disabled||unavailable||!keys.length} checked={all} onChange={()=>setPicked(all?[]:keys)}/></th>{["#","Memo No.","Subject","Department","Recipient","Issue Date","Status","Action"].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
    <tbody>{!unavailable&&p.rows.map((row,i)=>{const ref=hrBusinessDocumentNo(row.reference);return <tr key={ref||i}><td><input aria-label={"Select "+(ref||"document")} type="checkbox" disabled={disabled||!ref} checked={!!ref&&picked.includes(ref)} onChange={()=>setPicked(old=>old.includes(ref)?old.filter(x=>x!==ref):[...old,ref])}/></td><td>{p.offset+i+1}</td><td>{ref||"Not available"}</td><td>{hrDocumentSubject(row,p.label(row.kind))}</td><td>{row.snapshot?.department??"—"}</td><td>{row.snapshot?.recipient??row.recipient??"—"}</td><td>{row.snapshot?.issueDate??"—"}</td><td><span className="cg-hr-register-status">{p.label(row.document?.status??row.status)}</span></td><td><button type="button" disabled={disabled} onClick={()=>p.onOpen(row)}>View details</button></td></tr>;})}</tbody>
   </table></div>
   {p.loading?<div className="cg-hr-register-empty" role="status"><span className="cg-hr-register-spinner"/>Loading documents…</div>:p.failed?<div className="cg-hr-register-empty" role="alert">Document history could not be verified.<button type="button" disabled={disabled} onClick={p.onRetry}>Retry</button></div>:!p.rows.length&&<div className="cg-hr-register-empty">No documents match this view.</div>}
   <footer className="cg-hr-register-footer"><span>{unavailable?"Records unavailable":"Showing "+(p.rows.length?p.offset+1:0)+"–"+(p.rows.length?p.offset+p.rows.length:0)+" of "+p.summary!.filtered+" records"}</span><div><label>Show <select aria-label="Records per page" disabled={disabled||p.loading} value={String(p.limit)} onChange={e=>{setPicked([]);p.onLimit(Number(e.target.value));}}>{[10,25,50].map(n=><option key={n} value={n}>{n}</option>)}</select></label><button type="button" aria-label="Previous page" disabled={disabled||p.loading||p.offset===0} onClick={()=>{setPicked([]);p.onPage(Math.max(0,p.offset-p.limit));}}>‹</button><span className="cg-hr-register-page">{Math.floor(p.offset/p.limit)+1}</span><button type="button" aria-label="Next page" disabled={disabled||p.loading||!p.hasMore} onClick={()=>{setPicked([]);p.onPage(p.offset+p.limit);}}>›</button></div></footer>
  </div>
 </section>;
}
