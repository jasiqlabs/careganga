"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import Link from "next/link";
import {ArrowLeft,CheckCircle2,ClipboardList,Clock,RefreshCw,ShieldCheck} from "lucide-react";
import {HealthSelect} from "./health-select";
type Review={caseRef:string;reference:string;title:string;status:string;revision:number};
type Detail=Review&{capability?:string;centerName?:string;
 validFrom?:string;validUntil?:string|null;independentReviewerRequired:true};
type Grant={centerRef:string;centerName:string;providerName:string;
 capability:string;status:string;version:number;global:string;effective:false;
 approvedCaseRef:string|null;readyToApply:boolean};
async function api<T>(path:string,init?:RequestInit):Promise<T>{
 const response=await fetch(path,{...init,cache:"no-store",credentials:"same-origin"});
 const data:unknown=await response.json().catch(()=>null);
 if(!response.ok)throw Error(data&&typeof data==="object"&&"message" in data&&
  typeof data.message==="string"?data.message:
  "The original capability review could not be confirmed.");
 return data as T;
}
const nice=(s:string)=>s.replaceAll("_"," ").toLowerCase()
 .replace(/\b\w/g,x=>x.toUpperCase());
export function CenterErpGrantReviews({canReview,canPublish}:{
 canReview:boolean;canPublish:boolean
}){
 const [items,setItems]=useState<Review[]>([]),[current,setCurrent]=useState<Detail|null>(null);
 const [grants,setGrants]=useState<Grant[]>([]);
 const [action,setAction]=useState<"APPROVE"|"RETURN"|"REJECT">("APPROVE");
 const [remarks,setRemarks]=useState(""),[reviewPassword,setReviewPassword]=useState("");
 const [publishPassword,setPublishPassword]=useState("");
 const [busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false);
 const [notice,setNotice]=useState(""),[error,setError]=useState("");
 const key=useRef(""),epoch=useRef(0);
 const load=useCallback(async()=>{
  const n=++epoch.current;
  try{
   const [inbox,registered]=await Promise.all([
    canReview?api<{cases:Review[]}>("/api/health/erp-grant-reviews/list"):
     Promise.resolve({cases:[] as Review[]}),
    canPublish?api<{grants:Grant[]}>("/api/health-network/erp-grants/foundation"):
     Promise.resolve({grants:[] as Grant[]})
   ]);
   if(n===epoch.current){setItems(inbox.cases);setGrants(registered.grants);setError("");
     setUncertain(false);}
  }catch(e){if(n===epoch.current)setError(e instanceof Error?
    e.message:"The Foundation capability queue is unavailable.");}
 },[canReview,canPublish]);
 useEffect(()=>{void load();return()=>{epoch.current++;};},[load]);
 async function select(ref:string){
  const n=++epoch.current;setError("");setNotice("");
  try{
   const data=await api<Detail>("/api/health/erp-grant-reviews/"+encodeURIComponent(ref));
   if(n===epoch.current){setCurrent(data);setReviewPassword("");setPublishPassword("");
    setRemarks("");key.current="";}
  }catch(e){if(n===epoch.current)setError(e instanceof Error?
    e.message:"The original case is unavailable.");}
 }
 async function decide(){
  if(!canReview||!current||busy||uncertain||reviewPassword.length<8||
    !["SUBMITTED","IN_REVIEW"].includes(current.status))return;
  if(!key.current)key.current=crypto.randomUUID();
  setBusy(true);setError("");setNotice("");
  try{
   await api("/api/health/erp-grant-reviews/"+encodeURIComponent(current.caseRef)+"/decide",{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({requestKey:key.current,expectedRevision:current.revision,
      action,remarks,currentPassword:reviewPassword})
   });
   key.current="";setReviewPassword("");await load();await select(current.caseRef);
   setNotice("Independent decision saved in the original Foundation approval case.");
  }catch(e){setUncertain(true);setError(e instanceof Error?e.message:
   "Decision uncertain. Check the original case before retrying.");}
  finally{setBusy(false);}
 }
 async function publish(){
  if(!canPublish||!current||busy||uncertain||current.status!=="PENDING_OWNER"||
    publishPassword.length<8)return;
  setBusy(true);setError("");setNotice("");
  try{
   await api("/api/health-network/erp-grants/reviews/"+
    encodeURIComponent(current.caseRef)+"/apply",{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({currentPassword:publishPassword})
   });
   setPublishPassword("");await load();await select(current.caseRef);
   setNotice("Center capability approved. Optional ERP operations remain unavailable until the owning module is installed.");
  }catch(e){setUncertain(true);setError(e instanceof Error?e.message:
   "The approved grant was not confirmed. Recheck original status.");}
  finally{setBusy(false);}
 }
 async function publishReady(g:Grant){
  if(!canPublish||busy||uncertain||!g.readyToApply||!g.approvedCaseRef||
     publishPassword.length<8)return;
  setBusy(true);setError("");setNotice("");
  try{
   await api("/api/health-network/erp-grants/reviews/"+
    encodeURIComponent(g.approvedCaseRef)+"/apply",{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({currentPassword:publishPassword,
      expectedVersion:g.version})
   });
   setPublishPassword("");await load();
   setNotice("Approved center capability recorded. Actual ERP operations remain disabled.");
  }catch(e){setUncertain(true);setError(e instanceof Error?e.message:
   "Approved grant outcome uncertain. Check the original state.");}
  finally{setBusy(false);}
 }
 async function changeGrant(g:Grant,operation:"suspend"|"withdraw"){
  if(!canPublish||busy||uncertain||publishPassword.length<8)return;
  setBusy(true);setError("");setNotice("");
  try{
   await api("/api/health-network/erp-grants/foundation/"+
    encodeURIComponent(g.centerRef)+"/"+encodeURIComponent(g.capability)+"/"+operation,{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({currentPassword:publishPassword,expectedVersion:g.version})
   });
   setPublishPassword("");await load();
   setNotice("Optional center capability was "+(operation==="suspend"?"suspended":"withdrawn")+
    ". No separate ERP module has been enabled.");
  }catch(e){setUncertain(true);setError(e instanceof Error?e.message:
   "This capability change is uncertain. Recheck original state.");}
  finally{setBusy(false);}
 }
 return <div className="cg-health-workspace" aria-labelledby="erp-grants-heading">
  <div className="cg-hstats-grid" aria-label="Capability review summary">
   <div className="cg-hstat-card cg-hstat-card--green">
    <div className="cg-hstat-icon cg-hstat-icon--green"><ClipboardList size={19} aria-hidden="true"/></div>
    <div className="cg-hstat-meta">
     <span className="cg-hstat-label">Review Cases</span>
     <strong className="cg-hstat-value">{items.length}</strong>
    </div>
   </div>
   <div className="cg-hstat-card cg-hstat-card--amber">
    <div className="cg-hstat-icon cg-hstat-icon--amber"><Clock size={19} aria-hidden="true"/></div>
    <div className="cg-hstat-meta">
     <span className="cg-hstat-label">Awaiting Decision</span>
     <strong className="cg-hstat-value">{items.filter(c=>["SUBMITTED","IN_REVIEW"].includes(c.status)).length}</strong>
    </div>
   </div>
   <div className="cg-hstat-card cg-hstat-card--purple">
    <div className="cg-hstat-icon cg-hstat-icon--purple"><ShieldCheck size={19} aria-hidden="true"/></div>
    <div className="cg-hstat-meta">
     <span className="cg-hstat-label">Center Grants</span>
     <strong className="cg-hstat-value">{grants.length}</strong>
    </div>
   </div>
  </div>
  <section className="cg-hcard">
   <div className="cg-hcard-header">
    <h1 id="erp-grants-heading" style={{margin:0,color:"#fff",fontSize:"0.95rem",display:"flex",alignItems:"center",gap:"7px"}}><ShieldCheck size={17} aria-hidden="true"/> Optional healthcare capability approvals</h1>
    <div className="cg-hcard-actions">
     <button type="button" className="cg-hpill-btn" disabled={busy} onClick={()=>void load()}><RefreshCw size={14} aria-hidden="true"/> Refresh original queue</button>
     <Link className="cg-hpill-btn" href="/admin/health-network" aria-label="Back to Healthcare Providers" title="Back to Healthcare Providers" style={{padding:".35rem .55rem"}}><ArrowLeft size={16} aria-hidden="true"/></Link>
    </div>
   </div>
   <div className="cg-hcard-body">
   <p className="muted" style={{margin:"0 0 12px",fontSize:".82rem"}}>Partner operations are separately installed and disabled by default.
    This page authorizes a center only; it does not create pharmacy stock,
    laboratory orders, nursing tasks or operation theatre appointments.</p>
   {!!error&&<p className="notice error" role="alert">{error}</p>}
   {!!notice&&<p className="notice" role="status">{notice}</p>}
   {uncertain&&<p className="notice error" role="alert">A recent change may already be recorded. Refresh
    the original case before retrying.</p>}
   {canReview&&<div className="cg14-subbox" style={{marginBottom:"12px"}}>
    <div className="cg14-subbox-head"><span><ClipboardList size={15} aria-hidden="true"/> Independent CG-03 approval cases</span></div>
    {items.length===0&&<p style={{margin:0,fontSize:".8rem",color:"#6B7280"}}>No capability reviews are currently available.</p>}
    {items.length>0&&<div className="toolbar">{items.map(c=><button type="button" className="cg-hbtn-outline" key={c.caseRef}
     onClick={()=>void select(c.caseRef)} disabled={busy}
     aria-pressed={current?.caseRef===c.caseRef}>
      {c.title} · {nice(c.status)} · {c.reference}
     </button>)}</div>}
    {current&&<section className="permission-group" style={{marginTop:"8px"}} aria-label="Original review details">
     <h3 style={{margin:"0 0 4px"}}>{current.title}</h3>
     <p style={{margin:"0 0 8px",fontSize:".82rem"}}>State: <strong>{nice(current.status)}</strong>{current.centerName?" · "+current.centerName:""}{current.capability?" · "+nice(current.capability):""}</p>
     {current.validFrom&&<p style={{margin:"0 0 8px",fontSize:".8rem",color:"#4B5563"}}>Proposed effective from: {new Date(current.validFrom).toLocaleDateString("en-IN")}{current.validUntil?" Until "+new Date(current.validUntil).toLocaleDateString("en-IN"):""}</p>}
     {["SUBMITTED","IN_REVIEW"].includes(current.status)&&<div className="cg14-form-grid-4">
      <div className="cg14-field">
       <span>Independent decision</span>
       <HealthSelect size="sm" ariaLabel="Independent decision"
        value={action} disabled={busy}
        options={[
         {value:"APPROVE",label:"Approve source request"},
         {value:"RETURN",label:"Return for correction"},
         {value:"REJECT",label:"Reject request"}
        ]}
        onChange={v=>{setAction(v as typeof action);key.current="";}}/>
      </div>
      <label className="cg14-field">
       <span>Current Foundation password *</span>
       <input type="password" autoComplete="new-password"
        placeholder="Min 8 characters"
        value={reviewPassword} disabled={busy}
        onChange={e=>setReviewPassword(e.target.value)}/>
      </label>
      <label className="cg14-field" style={{gridColumn:"span 2"}}>
       <span>Remarks</span>
       <input maxLength={500} value={remarks} placeholder="Optional review note"
        disabled={busy} onChange={e=>{setRemarks(e.target.value);key.current="";}}/>
      </label>
      <div>
       <button type="button" className="cg14-btn-green" onClick={()=>void decide()}
        disabled={busy||uncertain||reviewPassword.length<8}>
        <CheckCircle2 size={14} aria-hidden="true"/> Record independent decision</button>
      </div>
     </div>}
     {current.status==="PENDING_OWNER"&&canPublish&&
      <button type="button" className="cg14-btn-green" disabled={busy||uncertain||publishPassword.length<8}
       onClick={()=>void publish()}>Apply approved center grant</button>}
    </section>}
   </div>}
   {canPublish&&<div className="cg14-subbox" style={{marginBottom:"12px"}}>
    <label className="cg14-field" style={{maxWidth:"360px"}}>
     <span>Current Foundation password for protected publication / suspension</span>
     <input type="password" value={publishPassword} disabled={busy}
      placeholder="Enter current Foundation password"
      autoComplete="new-password" onChange={e=>setPublishPassword(e.target.value)}/>
    </label>
   </div>}
   <h2 style={{margin:"8px 0 6px",fontSize:".96rem"}}>Actual center permission ledger</h2>
   {grants.length===0&&<p style={{margin:"0 0 8px",fontSize:".82rem",color:"#6B7280"}}>No center has requested optional ERP access.</p>}
   <div className="role-table-wrap"><table className="role-table">
    <thead><tr><th>Center</th><th>Capability</th><th>Permission</th>
     <th>Deployment</th><th>Action</th></tr></thead>
    <tbody>{grants.map(g=><tr key={g.centerRef+g.capability}>
     <td><strong>{g.centerName}</strong> · {g.providerName}</td><td>{nice(g.capability)}</td>
     <td><span className="cg-hbadge cg-hbadge--pending">{nice(g.status)}</span></td>
     <td>{nice(g.global)} · No module enabled</td>
     <td>{canPublish&&<div className="toolbar">
      {g.readyToApply&&g.approvedCaseRef&&
       <button type="button" className="cg14-btn-green" disabled={busy||uncertain||publishPassword.length<8}
        onClick={()=>void publishReady(g)}>Apply independently approved grant</button>}
      {g.status==="APPROVED"&&<button type="button" className="cg-hbtn-outline" disabled={busy||uncertain||
       publishPassword.length<8} onClick={()=>void changeGrant(g,"suspend")}>
        Suspend</button>}
      {g.status!=="WITHDRAWN"&&<button type="button" className="cg-hbtn-outline" disabled={busy||uncertain||
       publishPassword.length<8} onClick={()=>void changeGrant(g,"withdraw")}>
        Withdraw</button>}
     </div>}</td>
    </tr>)}</tbody>
   </table></div>
   </div>
  </section>
 </div>;
}
