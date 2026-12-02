"use client";
import {useCallback,useEffect,useState} from "react";
import Link from "next/link";

type ReviewItem={caseRef:string;caseNumber:string;targetRef:string;code:string;title:string;status:string;revision:number;submittedAt:string;branchName:string;canDecide:boolean};
type Row=ReviewItem&{kind:"Project"|"Field Visit"};
const statusLabel=(s:string)=>({SUBMITTED:"Pending Review",IN_REVIEW:"Under Review",OWNER_COMPLETED:"Approved",PENDING_OWNER:"Approved",REJECTED:"Rejected",RETURNED:"Returned"} as Record<string,string>)[s]??s.replaceAll("_"," ");
const dateLabel=(s:string)=>Number.isFinite(Date.parse(s))?new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"}).format(new Date(s)):"—";

export function OperationalReviewsPanel({canProjects,canVisits}:{canProjects:boolean;canVisits:boolean}){
 const [rows,setRows]=useState<Row[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [active,setActive]=useState<Row|null>(null);
 const [remarks,setRemarks]=useState("");
 const [password,setPassword]=useState("");
 const [busy,setBusy]=useState(false);

 const load=useCallback(async()=>{
  setLoading(true);setError("");
  const next:Row[]=[];const errs:string[]=[];
  if(canProjects){
   try{
    const r=await fetch("/api/project-internal-review/inbox",{cache:"no-store",signal:AbortSignal.timeout(15000)});
    if(r.ok){const d=await r.json() as {items?:ReviewItem[]};for(const x of d.items??[])next.push({...x,kind:"Project"});}
    else if(r.status!==403)errs.push("Project reviews unavailable.");
   }catch{errs.push("Project reviews unavailable.");}
  }
  if(canVisits){
   try{
    const r=await fetch("/api/field-visit-review/inbox",{cache:"no-store",signal:AbortSignal.timeout(15000)});
    if(r.ok){const d=await r.json() as {items?:ReviewItem[]};for(const x of d.items??[])next.push({...x,kind:"Field Visit"});}
    else if(r.status!==403)errs.push("Field visit reviews unavailable.");
   }catch{errs.push("Field visit reviews unavailable.");}
  }
  next.sort((a,b)=>Date.parse(b.submittedAt)-Date.parse(a.submittedAt));
  setRows(next);setError(errs.join(" "));setLoading(false);
 },[canProjects,canVisits]);

 useEffect(()=>{void load();},[load]);

 async function decide(action:"APPROVE"|"RETURN"|"REJECT"){
  if(!active||busy)return;
  if(password.length<8){setError("Enter your current Foundation password (min 8 characters).");return;}
  if(action!=="APPROVE"&&remarks.trim().length<3){setError("Enter remarks (min 3 characters) for send-back or rejection.");return;}
  setBusy(true);setError("");setNotice("");
  const base=active.kind==="Project"?"/api/project-internal-review/cases/":"/api/field-visit-review/cases/";
  try{
   const r=await fetch(base+encodeURIComponent(active.caseRef)+"/decide",{
    method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",
    body:JSON.stringify({requestKey:crypto.randomUUID(),expectedRevision:active.revision,action,remarks:remarks.trim(),currentPassword:password})
   });
   const v=await r.json().catch(()=>null);
   if(!r.ok)throw Error(v?.message??"Decision could not be confirmed.");
   setNotice(`${active.caseNumber} (${active.kind}) decision recorded.`);
   setActive(null);setRemarks("");setPassword("");void load();
  }catch(e){setError(e instanceof Error?e.message:"Decision unavailable.");}
  finally{setBusy(false);}
 }

 return <section className="cg-reg-card" style={{padding:16,display:"grid",gap:12}}>
  <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap",gap:8}}>
   <div><h2 style={{margin:0}}>Projects &amp; Field Visits Review Inbox</h2><small>Scoped internal project and field visit approvals</small></div>
   <button type="button" onClick={()=>void load()} disabled={loading}>Refresh</button>
  </header>
  {error&&<p role="alert" className="cg-reg-error">{error}</p>}
  {notice&&<p role="status" className="cg-reg-notice">{notice}</p>}
  {active&&<div className="cg-reg-bulk-box" style={{display:"grid",gap:8}}>
   <strong>Decide {active.caseNumber} · {active.kind}: {active.title}</strong>
   <label>Remarks {active.status==="SUBMITTED"?"(required for Send Back / Reject)":""}<input value={remarks} maxLength={500} disabled={busy} onChange={e=>setRemarks(e.target.value)}/></label>
   <label>Current Foundation password *<input type="password" value={password} disabled={busy} onChange={e=>setPassword(e.target.value)}/></label>
   <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
    <button type="button" className="cg-reg-primary" disabled={busy||password.length<8} onClick={()=>void decide("APPROVE")}>Approve</button>
    <button type="button" disabled={busy||password.length<8||remarks.trim().length<3} onClick={()=>void decide("RETURN")}>Send Back</button>
    <button type="button" disabled={busy||password.length<8||remarks.trim().length<3} onClick={()=>void decide("REJECT")}>Reject</button>
    <button type="button" disabled={busy} onClick={()=>{setActive(null);setRemarks("");setPassword("");}}>Cancel</button>
   </div>
  </div>}
  {loading?<p role="status">Loading operational reviews…</p>:!rows.length?<p className="cg-reg-empty">No project or field visit reviews in your current scope.</p>:
  <div className="cg-reg-table-wrap"><table><thead><tr><th>Case</th><th>Type</th><th>Record</th><th>Branch</th><th>Status</th><th>Submitted</th><th>Actions</th></tr></thead>
  <tbody>{rows.map(r=><tr key={r.kind+":"+r.caseRef}>
   <td>{r.caseNumber}</td>
   <td><span className={"cg-reg-tag "+(r.kind==="Project"?"blue":"green")}>{r.kind}</span></td>
   <td><b>{r.code}</b><small> {r.title}</small></td>
   <td>{r.branchName}</td>
   <td><span className={"cg-reg-tag "+(["OWNER_COMPLETED","PENDING_OWNER"].includes(r.status)?"green":r.status==="REJECTED"?"red":"amber")}>{statusLabel(r.status)}</span></td>
   <td>{dateLabel(r.submittedAt)}</td>
   <td style={{display:"flex",gap:8,flexWrap:"wrap"}}>
    <Link className="cg-reg-view" href={r.kind==="Project"?"/admin/projects":"/admin/field-visits"}>Open</Link>
    {r.canDecide&&<button type="button" className="cg-reg-primary" onClick={()=>{setActive(r);setRemarks("");setPassword("");setError("");}}>Decide</button>}
   </td>
  </tr>)}</tbody></table></div>}
 </section>;
}
