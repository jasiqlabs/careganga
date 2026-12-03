"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import Link from "next/link";
import {ArrowLeft,CheckCircle2,ClipboardList,Clock,Download,RefreshCw,Search,ShieldCheck} from "lucide-react";
import {HealthSelect} from "./health-select";
type Case={caseRef:string;reference:string;title:string;kind:string;status:string;revision:number};
type Detail={caseRef:string;reference:string;status:string;revision:number;
 kind:"HEALTH_PROVIDER_VERIFICATION"|"HEALTH_CENTER_VERIFICATION"|"HEALTH_DOCTOR_VERIFICATION";
 source:null|{kind:string;source:Record<string,unknown>;proofStatus:string;sourceVersion:number}};
const statusText=(s:string)=>s.replace(/([a-z])([A-Z])/g,"$1 $2")
 .replaceAll("_"," ").toLowerCase().replace(/\b\w/g,x=>x.toUpperCase());
async function data<T>(url:string,method:"GET"|"POST"="GET",body?:object):Promise<T>{
 const r=await fetch(url,{method,credentials:"same-origin",cache:"no-store",
  ...(body?{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
 const value:unknown=await r.json().catch(()=>null);
 if(!r.ok)throw Object.assign(new Error(value&&typeof value==="object"&&
  "message" in value&&typeof value.message==="string"?
  value.message:"Review result could not be confirmed."),{status:r.status});
 return value as T;
}
const dayLabels=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const safeText=(v:unknown):string=>{
 if(typeof v==="string")return v;
 if(typeof v==="number"&&Number.isFinite(v))return String(v);
 if(Array.isArray(v))return v.length?
   v.map(row=>{
     if(typeof row==="string")return statusText(row);
     if(row&&typeof row==="object"){
       const x=row as Record<string,unknown>;
       if(typeof x.weekday==="number"&&typeof x.opens==="string"&&
         typeof x.closes==="string"&&typeof x.service==="string")
         return (dayLabels[x.weekday]??"Day")+" "+x.opens+"–"+x.closes+
           " ("+statusText(x.service)+")";
     }
     return "Declaration unavailable";
   }).join("; "):"None declared";
 return "Not specified";
};
export function HealthReviewInbox({canManageProviders=false,canManageDoctors=false,canVerifyProviders=false,canVerifyDoctors=false}:{canManageProviders?:boolean;canManageDoctors?:boolean;canVerifyProviders?:boolean;canVerifyDoctors?:boolean}){
 const [cases,setCases]=useState<Case[]>([]);
 const [detail,setDetail]=useState<Detail|null>(null);
 const [decision,setDecision]=useState<"APPROVE"|"RETURN"|"REJECT">("APPROVE");
 const [currentPassword,setCurrentPassword]=useState("");
 const [remarks,setRemarks]=useState("");
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const [uncertain,setUncertain]=useState(false);
 const [statusFilter,setStatusFilter]=useState("ALL");
 const [kindFilter,setKindFilter]=useState("ALL");
 const [searchText,setSearchText]=useState("");
 const [appliedSearch,setAppliedSearch]=useState("");
 const [nextOffset,setNextOffset]=useState<number|null>(null);
 const [pageLoading,setPageLoading]=useState(false);
 const currentRequest=useRef(0),detailRequest=useRef(0),selectedCase=useRef("");
 const [detailLoading,setDetailLoading]=useState(false),[refreshVersion,setRefreshVersion]=useState(0);
 const key=useRef("");
 const load=useCallback(async(offset=0)=>{
  const thisRequest=++currentRequest.current;
  const search=new URLSearchParams({
    offset:String(offset),status:statusFilter,kind:kindFilter,q:appliedSearch
  });
  const out=await data<{cases:Case[];nextOffset:number|null}>(
    "/api/health/reviews?"+search.toString());
  if(thisRequest!==currentRequest.current)return;
  if(!Array.isArray(out.cases)||out.cases.some(x=>!x.caseRef||!x.reference))
    throw Error("The current case list is incomplete.");
  if(offset===0)setCases(out.cases);
  else setCases(previous=>{
    const refs=new Set(previous.map(x=>x.caseRef));
    return [...previous,...out.cases.filter(x=>!refs.has(x.caseRef))];
  });
  setNextOffset(Number.isSafeInteger(out.nextOffset)?out.nextOffset:null);
 },[statusFilter,kindFilter,appliedSearch]);
 useEffect(()=>{
  let active=true;detailRequest.current++;selectedCase.current="";setDetailLoading(false);
  setLoading(true);setError("");setDetail(null);setCases([]);setNextOffset(null);
  void load(0).catch(e=>{if(active)setError(e instanceof Error?e.message:"Healthcare reviews unavailable");})
    .finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;currentRequest.current++;detailRequest.current++;};
 },[load,refreshVersion]);
 async function loadMore(){
  if(nextOffset===null||pageLoading||loading||busy||uncertain)return;
  setPageLoading(true);
  try{await load(nextOffset);}
  catch(e){setError(e instanceof Error?e.message:"Additional reviews unavailable.");}
  finally{setPageLoading(false);}
 }
 async function open(ref:string){
  const turn=++detailRequest.current;selectedCase.current=ref;setDetailLoading(true);
  setError("");setNotice("");setDetail(null);setCurrentPassword("");setRemarks("");setDecision("APPROVE");
  try{
   const found=await data<Detail>("/api/health/reviews/"+encodeURIComponent(ref));
   if(turn!==detailRequest.current)return;
   if(!found||found.caseRef!==ref)throw Error("The selected review cannot be verified.");
   setDetail(found);setUncertain(false);key.current="";
  }catch(e){if(turn===detailRequest.current)setError(e instanceof Error?e.message:"Review not available.");}
  finally{if(turn===detailRequest.current)setDetailLoading(false);}
 }
 async function sendDecision(){
  if(!detail||busy||uncertain||currentPassword.length<8||!(detail.kind==="HEALTH_DOCTOR_VERIFICATION"?canVerifyDoctors:canVerifyProviders))return;
  setBusy(true);setError("");setNotice("");
  if(!key.current)key.current=crypto.randomUUID();
  try{
   await data("/api/health/reviews/"+encodeURIComponent(detail.caseRef)+"/decide","POST",{
    requestKey:key.current,expectedRevision:detail.revision,
    action:decision,remarks,currentPassword
   });
   setCurrentPassword("");key.current="";
   await open(detail.caseRef);await load();
   setNotice("Original independent review decision recorded. Approval still requires the owner to apply it.");
  }catch(e){
   setCurrentPassword("");
   setError(e instanceof Error?e.message:"Review result uncertain.");
   if(!(e&&typeof e==="object"&&"status" in e&&
      typeof e.status==="number"&&e.status<500))
    setUncertain(true);
  }finally{setBusy(false);}
 }
 async function apply(){
  if(!detail||busy||uncertain||!(detail.kind==="HEALTH_DOCTOR_VERIFICATION"?canVerifyDoctors:canVerifyProviders))return;
  const ref=detail.caseRef;
  const kind=detail.kind==="HEALTH_PROVIDER_VERIFICATION"?"providers":detail.kind==="HEALTH_DOCTOR_VERIFICATION"?"doctors":"centers";
  setBusy(true);setError("");setNotice("");
  try{
   await data("/api/health-network/"+kind+"/reviews/"+encodeURIComponent(ref)+"/apply",
     "POST",{});
   await open(ref);await load();
   setNotice("Approved evidence was applied. Center access and publication remain separate.");
  }catch(e){
   setError(e instanceof Error?e.message:"Applying approval could not be confirmed.");
   if(!(e&&typeof e==="object"&&"status" in e&&
      typeof e.status==="number"&&e.status<500))
     setUncertain(true);
  }finally{setBusy(false);}
 }
 async function returnForCorrection(){
  if(!detail||busy||uncertain)return;
  const ref=detail.caseRef;
  const kind=detail.kind==="HEALTH_PROVIDER_VERIFICATION"?"providers":detail.kind==="HEALTH_DOCTOR_VERIFICATION"?"doctors":"centers";
  setBusy(true);setError("");setNotice("");
  try{
   await data("/api/health-network/"+kind+"/reviews/"+
     encodeURIComponent(ref)+"/return-to-draft","POST",{});
   await open(ref);await load();
   setNotice("Returned application is ready for corrections and new current evidence.");
  }catch(e){setError(e instanceof Error?e.message:"Return could not be confirmed.");if(!(e&&typeof e==="object"&&"status" in e&&typeof e.status==="number"&&e.status<500))setUncertain(true);}
  finally{setBusy(false);}
 }
function reviewBadgeClass(status:string){
  if(["OWNER_COMPLETED","FINAL_APPROVED"].includes(status))return "cg-hbadge cg-hbadge--verified";
  if(["SUBMITTED","IN_REVIEW","PENDING_OWNER"].includes(status))return "cg-hbadge cg-hbadge--submitted";
  if(["REJECTED"].includes(status))return "cg-hbadge cg-hbadge--suspended";
  return "cg-hbadge cg-hbadge--pending";
}
 return <div className="role-workspace">
  <header className="topbar"><div><h1>Healthcare verification queue</h1>
   <p>Each registration requires an independent authorized reviewer and verified private evidence.</p></div>
   <div className="cg-htopbar-actions">
    <button type="button" disabled={loading||busy||uncertain||pageLoading||detailLoading} onClick={()=>setRefreshVersion(v=>v+1)}>Refresh queue</button>
    <Link className="cg-hback-btn" href="/admin/health-network" aria-label="Back to Healthcare Providers" title="Back to Healthcare Providers"><ArrowLeft size={18} aria-hidden="true"/></Link>
   </div>
  </header>
  <div className="cg-hstats-grid" aria-label="Loaded verification queue summary" aria-busy={loading}>
    <div className="cg-hstat-card cg-hstat-card--green">
      <div className="cg-hstat-icon cg-hstat-icon--green"><ClipboardList size={19} aria-hidden="true"/></div>
      <div className="cg-hstat-meta">
        <span className="cg-hstat-label">Loaded Cases</span>
        <strong className="cg-hstat-value">{loading?"—":cases.length}</strong>
      </div>
    </div>
    <div className="cg-hstat-card cg-hstat-card--amber">
      <div className="cg-hstat-icon cg-hstat-icon--amber"><Clock size={19} aria-hidden="true"/></div>
      <div className="cg-hstat-meta">
        <span className="cg-hstat-label">Awaiting Review</span>
        <strong className="cg-hstat-value">{loading?"—":cases.filter(c=>["SUBMITTED","IN_REVIEW","PENDING_OWNER"].includes(c.status)).length}</strong>
      </div>
    </div>
    <div className="cg-hstat-card cg-hstat-card--purple">
      <div className="cg-hstat-icon cg-hstat-icon--purple"><CheckCircle2 size={19} aria-hidden="true"/></div>
      <div className="cg-hstat-meta">
        <span className="cg-hstat-label">Verified &amp; Applied</span>
        <strong className="cg-hstat-value">{loading?"—":cases.filter(c=>c.status==="OWNER_COMPLETED").length}</strong>
      </div>
    </div>
  </div>
  {!detail&&<>
  <form className="cg-hcard" onSubmit={e=>{e.preventDefault();if(!busy&&!uncertain&&!detailLoading&&!pageLoading)setAppliedSearch(searchText.trim());}}>
    <div className="cg-hcard-header">
      <h2>Find registrations</h2>
    </div>
    <div className="cg-hcard-body">
    <div className="form-grid">
      <label className="field">Search case number or organization
        <input type="search" maxLength={80} value={searchText}
          onChange={e=>setSearchText(e.target.value)} placeholder="Search current registrations"/>
      </label>
      <div className="field">Approval status
        <HealthSelect ariaLabel="Approval status" value={statusFilter}
          disabled={busy||uncertain||loading||detailLoading||pageLoading}
          onChange={setStatusFilter}
          options={[
            {value:"ALL",label:"All statuses"},
            {value:"SUBMITTED",label:"Submitted"},
            {value:"IN_REVIEW",label:"In review"},
            {value:"PENDING_OWNER",label:"Approved — awaiting application"},
            {value:"OWNER_COMPLETED",label:"Verified and applied"},
            {value:"RETURNED",label:"Returned for corrections"},
            {value:"REJECTED",label:"Rejected"}
          ]}/>
      </div>
      <div className="field">Registration type
        <HealthSelect ariaLabel="Registration type" value={kindFilter}
          disabled={busy||uncertain||loading||detailLoading||pageLoading}
          onChange={setKindFilter}
          options={[
            {value:"ALL",label:"All healthcare registrations"},
            {value:"HEALTH_PROVIDER_VERIFICATION",label:"Provider"},
            {value:"HEALTH_CENTER_VERIFICATION",label:"Center"},
            {value:"HEALTH_DOCTOR_VERIFICATION",label:"Doctor"}
          ]}/>
      </div>
    </div>
    <div className="toolbar">
      <button type="submit" className="primary" disabled={busy||uncertain||loading||detailLoading||pageLoading}>Apply search</button>
      <button type="button" disabled={busy||uncertain||loading||detailLoading||pageLoading} onClick={()=>{
        setStatusFilter("ALL");setKindFilter("ALL");setSearchText("");setAppliedSearch("");
      }}>Reset filters</button>
    </div>
    {!loading&&<p className="muted" role="status">
      {cases.length} matching cases loaded{nextOffset!==null?" — more available":""}.
      These are current original review records, not sample counts.</p>}
    </div>
  </form>
  {loading&&<p role="status">Checking submitted registrations…</p>}
  {!!error&&<p className="notice error" role="alert">{error}</p>}
  {!!notice&&<p className="notice" role="status">{notice}</p>}
  {uncertain&&<div role="alert" className="notice">
    The last review action may have succeeded. Refresh the original case before doing anything else.
    <button type="button" disabled={busy||detailLoading||!selectedCase.current} onClick={()=>{if(selectedCase.current)void open(selectedCase.current);}}>Check current case</button>
  </div>}
  {!loading&&!error&&cases.length===0&&<p>No healthcare registrations are awaiting review.</p>}
  <div className="cg-hcard">
    <div className="cg-hcard-header">
      <h2>Verification Cases ({cases.length})</h2>
      <div className="cg-hcard-actions">
        <button type="button" className="cg-hpill-btn" disabled={loading||busy||uncertain||pageLoading||detailLoading} onClick={()=>setRefreshVersion(v=>v+1)}>Refresh queue</button>
      </div>
    </div>
    <div className="table-wrap"><table><thead><tr><th>Case</th>
     <th>Registration</th><th>Kind</th><th>Status</th><th>Action</th></tr></thead><tbody>
     {!loading&&cases.map(c=><tr key={c.caseRef}>
      <td><strong>{c.reference}</strong></td><td>{c.title}</td>
      <td>{c.kind==="HEALTH_PROVIDER_VERIFICATION"?"Provider":c.kind==="HEALTH_DOCTOR_VERIFICATION"?"Doctor":"Center"}</td>
      <td><span className={reviewBadgeClass(c.status)}>{statusText(c.status)}</span></td><td><button type="button" className="cg-hbtn-outline"
       disabled={busy||uncertain||detailLoading||pageLoading} onClick={()=>void open(c.caseRef)}>Review</button></td>
     </tr>)}
    </tbody></table></div>
  </div>
  {nextOffset!==null&&<div className="toolbar">
    <button type="button" className="cg-hbtn-outline" disabled={pageLoading||loading||busy||uncertain||detailLoading} onClick={()=>void loadMore()}>
      {pageLoading?"Loading more…":"Load more matching reviews"}</button>
  </div>}
  </>}
  {detailLoading&&<div className="cg-hcard"><div className="cg-hcard-body"><p role="status" className="cg-module-loading">Checking selected registration…</p></div></div>}
  {detail&&!detailLoading&&<section className="cg-hcard">
   <div className="cg-hcard-header">
    <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:"10px"}}>
     <h2 style={{margin:0}}><ShieldCheck size={17} aria-hidden="true"/> {detail.reference}</h2>
     <span className="cg-hbadge cg-hbadge--submitted" style={{background:"#FFFFFF",color:"#0B3D24"}}>{statusText(detail.status)}</span>
    </div>
    <div className="cg-hcard-actions">
     <button type="button" className="cg-hpill-btn" onClick={()=>setDetail(null)}>
      <ArrowLeft size={14} aria-hidden="true"/> Back to cases</button>
    </div>
   </div>
   <div className="cg-hcard-body" style={{display:"grid",gap:"14px"}}>
   <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",gap:"8px",padding:"10px 14px",borderRadius:"10px",background:"#F0FDF4",border:"1px solid #BBF7D0",fontSize:".84rem",color:"#14532D"}}>
    <span><strong>Case type:</strong> {statusText(detail.kind)}</span>
    {detail.source&&<span><strong>Evidence:</strong> {statusText(detail.source.proofStatus)}</span>}
   </div>
   {detail.source&&<div className="cg14-subbox">
    <div className="cg14-subbox-head">
     <span><ClipboardList size={15} aria-hidden="true"/> Original submitted details</span>
     <a className="cg-hbtn-outline" href={(detail.kind==="HEALTH_DOCTOR_VERIFICATION"?"/api/documents/doctor-evidence/reviews/":"/api/documents/health-draft/reviews/")+
       encodeURIComponent(detail.caseRef)+"/download"}>
       <Download size={14} aria-hidden="true"/> Download scanned evidence</a>
    </div>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))",gap:"10px"}}>
     {Object.entries(detail.source.source).map(([key,value])=><div key={key} style={{padding:"9px 12px",border:"1px solid #E2E8F0",borderRadius:"10px",background:"#FFFFFF"}}>
      <div style={{fontSize:".72rem",fontWeight:600,color:"#6B7280",textTransform:"uppercase",letterSpacing:"0.03em"}}>{statusText(key)}</div>
      <div style={{fontSize:".86rem",fontWeight:600,color:"#111827",marginTop:"2px",wordBreak:"break-word"}}>{safeText(value)}</div>
     </div>)}
    </div>
    {detail.kind==="HEALTH_CENTER_VERIFICATION"&&
     typeof detail.source.source.diagnosticLicenseValidThrough==="string"&&
     <p className="cg-diagnostics-note" style={{margin:0}}>Diagnostic licence expiry is an
      applicant declaration, not an automatic verification. Compare the
      displayed valid-through date with the original protected licence,
      center identity and date before making the independent Foundation
      decision. Return or reject mismatched or expired evidence.</p>}
   </div>}
   {["SUBMITTED","IN_REVIEW"].includes(detail.status)&&(detail.kind==="HEALTH_DOCTOR_VERIFICATION"?canVerifyDoctors:canVerifyProviders)&&
    <div className="cg14-subbox">
     <div className="cg14-subbox-head"><span><CheckCircle2 size={15} aria-hidden="true"/> Independent Foundation decision</span></div>
     <div className="cg14-form-grid-2">
      <div className="cg14-field">
       <span>Review action</span>
       <HealthSelect ariaLabel="Review action" value={decision} disabled={busy||uncertain}
        onChange={v=>{setDecision(v as typeof decision);key.current="";}}
        options={[
         {value:"APPROVE",label:"Approve verified registration"},
         {value:"RETURN",label:"Return for corrections"},
         {value:"REJECT",label:"Reject application"}
        ]}/>
      </div>
      <label className="cg14-field"><span>Confirm with current password</span>
       <input type="password" autoComplete="current-password"
        placeholder="Min 8 characters"
        value={currentPassword} disabled={busy||uncertain} minLength={8}
        onChange={e=>{setCurrentPassword(e.target.value);key.current="";}}/>
      </label>
     </div>
     <label className="cg14-field"><span>Reviewer note</span>
      <textarea maxLength={500} rows={3} value={remarks} disabled={busy||uncertain}
       placeholder="Optional review note or reason for return/rejection"
       onChange={e=>{setRemarks(e.target.value);key.current="";}}/>
     </label>
     <div>
      <button type="button" className="cg14-btn-green"
       disabled={busy||uncertain||currentPassword.length<8}
       onClick={()=>void sendDecision()}>
       <CheckCircle2 size={14} aria-hidden="true"/> {busy?"Recording…":"Record independent review decision"}</button>
     </div>
    </div>}
   {detail.status==="PENDING_OWNER"&&(detail.kind==="HEALTH_DOCTOR_VERIFICATION"?canVerifyDoctors:canVerifyProviders)&&
    <div>
     <button type="button" className="cg14-btn-green"
      disabled={busy||uncertain} onClick={()=>void apply()}>
      <CheckCircle2 size={14} aria-hidden="true"/> Apply approved registration</button>
    </div>}
   {(detail.kind==="HEALTH_DOCTOR_VERIFICATION"?canManageDoctors:canManageProviders)&&["RETURNED","REJECTED"].includes(detail.status)&&
    <div>
     <button type="button" className="cg-hbtn-outline"
      disabled={busy||uncertain} onClick={()=>void returnForCorrection()}>
      Reopen for corrections</button>
    </div>}
   {!(detail.kind==="HEALTH_DOCTOR_VERIFICATION"?canManageDoctors:canManageProviders)&&["RETURNED","REJECTED"].includes(detail.status)&&
     <p className="muted" style={{margin:0,fontSize:".82rem"}}>Only an authorized Foundation registration manager can reopen this application for corrections.</p>}
   <p className="muted" style={{margin:0,fontSize:".78rem"}}>Doctor verification does not activate a center association or fee. Only separately approved centers can be published. No approval creates an appointment or payment.</p>
   </div>
  </section>}
 </div>;
}
