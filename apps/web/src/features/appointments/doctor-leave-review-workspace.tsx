"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import Link from "next/link";
import {ArrowLeft,CalendarOff,CheckCircle2,Clock,Info,RefreshCw,ShieldCheck} from "lucide-react";
import {HealthSelect} from "../health-network/health-select";
type Case={caseRef:string;reference:string;status:string;revision:number;title:string};
type Detail=Case&{doctorName?:string;startAt?:string;endAt?:string;
 reason?:string;requiresIndependentReviewer:true};
type Approved={caseRef:string;reference:string;doctorName:string;
 centerName:string;exceptionVersion:number;startAt:string;endAt:string;
 affectedCount:number;affectedBookingIds:string[]};
type Applied={status:string;impactedBookingIds?:string[];
 moreImpactedBookings?:boolean;message?:string};
type Decision="APPROVE"|"RETURN"|"REJECT";
async function fetchJson<T>(route:string,method:"GET"|"POST"="GET",data?:object){
 const res=await fetch(route,{method,credentials:"same-origin",cache:"no-store",
  ...(data?{headers:{"Content-Type":"application/json"},body:JSON.stringify(data)}:{})});
 const value:unknown=await res.json().catch(()=>null);
 if(!res.ok)throw Object.assign(new Error(value&&typeof value==="object"&&
  "message" in value&&typeof value.message==="string"?value.message:
  "The original leave review could not be verified."),{status:res.status});
 return value as T;
}
const status=(x:string)=>x.replaceAll("_"," ").toLowerCase()
 .replace(/\b\w/g,c=>c.toUpperCase());
const timestamp=(s:string)=>new Date(s).toLocaleString("en-IN");
export function DoctorLeaveReviewWorkspace({canReview,canManage}:{
 canReview:boolean;canManage:boolean
}){
 const [cases,setCases]=useState<Case[]>([]),[ready,setReady]=useState<Approved[]>([]);
 const [detail,setDetail]=useState<Detail|null>(null),[decision,setDecision]=useState<Decision>("APPROVE");
 const [remarks,setRemarks]=useState(""),[reviewPassword,setReviewPassword]=useState("");
 const [publishPassword,setPublishPassword]=useState("");
 const [impactAcknowledged,setImpactAcknowledged]=useState("");
 const [appliedImpact,setAppliedImpact]=useState<Applied|null>(null);
 const [busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const decisionKey=useRef(""),applyKey=useRef(""),applyTarget=useRef("");
 const generation=useRef(0);
 const load=useCallback(async()=>{
  const epoch=++generation.current;
  try{
   const [reviews,approved]=await Promise.all([
    canReview?fetchJson<{cases:Case[]}>("/api/health/doctor-leave-reviews/list"):
      Promise.resolve({cases:[] as Case[]}),
    canManage?fetchJson<{requests:Approved[]}>("/api/appointments/schedules/leave/ready"):
      Promise.resolve({requests:[] as Approved[]})
   ]);
   if(epoch!==generation.current)return;
   setCases(reviews.cases);setReady(approved.requests);setError("");setUncertain(false);
  }catch(e){if(epoch===generation.current)setError(e instanceof Error?e.message:
   "The original leave approvals could not be confirmed.");}
 },[canReview,canManage]);
 useEffect(()=>{void load();return()=>{generation.current++;};},[load]);
 async function open(ref:string){
  const epoch=++generation.current;setError("");
  try{
   const row=await fetchJson<Detail>("/api/health/doctor-leave-reviews/"+encodeURIComponent(ref));
   if(epoch===generation.current){setDetail(row);setRemarks("");setReviewPassword("");
    decisionKey.current="";}
  }catch(e){if(epoch===generation.current)setError(e instanceof Error?e.message:
   "The current original leave source is unavailable.");}
 }
 async function decide(){
  if(!detail||!canReview||busy||uncertain||reviewPassword.length<8||
    !["SUBMITTED","IN_REVIEW"].includes(detail.status))return;
  if(!decisionKey.current)decisionKey.current=crypto.randomUUID();
  setBusy(true);setError("");setNotice("");
  try{
   await fetchJson("/api/health/doctor-leave-reviews/"+
    encodeURIComponent(detail.caseRef)+"/decide","POST",{
    requestKey:decisionKey.current,expectedRevision:detail.revision,
    action:decision,remarks,currentPassword:reviewPassword
   });
   decisionKey.current="";setReviewPassword("");
   await load();await open(detail.caseRef);
   setNotice("The independent reviewer decision is recorded in the original Foundation approval case.");
  }catch(e){setError(e instanceof Error?e.message:"Decision outcome uncertain.");
   if(!(e&&typeof e==="object"&&"status" in e&&
    typeof e.status==="number"&&e.status<500))setUncertain(true);
  }finally{setBusy(false);}
 }
 async function apply(item:Approved){
  if(!canManage||busy||uncertain||publishPassword.length<8||
   (item.affectedCount>0&&impactAcknowledged!==item.caseRef))return;
  if(!applyKey.current||applyTarget.current!==item.caseRef){
   applyKey.current=crypto.randomUUID();applyTarget.current=item.caseRef;
  }
  setBusy(true);setError("");setNotice("");
  try{
   const saved=await fetchJson<Applied>("/api/appointments/schedules/leave/"+
    encodeURIComponent(item.caseRef)+"/apply","POST",{
    requestKey:applyKey.current,expectedVersion:item.exceptionVersion,
    currentPassword:publishPassword
   });
   applyKey.current="";applyTarget.current="";setPublishPassword("");
   setImpactAcknowledged("");await load();
   setAppliedImpact(saved);
   setNotice(saved.message??"Approved doctor leave was applied to the current source.");
  }catch(e){setError(e instanceof Error?e.message:"Application outcome uncertain.");
   if(!(e&&typeof e==="object"&&"status" in e&&
    typeof e.status==="number"&&e.status<500))setUncertain(true);
  }finally{setBusy(false);}
 }
 const affectedTotal=ready.reduce((sum,x)=>sum+x.affectedCount,0);
 return <section className="role-workspace" aria-labelledby="doctor-leave-heading" style={{display:"flex",flexDirection:"column",gap:"16px"}}>
  <header className="topbar" style={{marginBottom:0}}>
   <div>
    <h1 id="doctor-leave-heading">Doctor Leave &amp; Schedule Approvals</h1>
    <p>CareGanga keeps the review decision and actual doctor-time blocking separate.
     Pending leave never silently cancels an existing booking.</p>
   </div>
   <div className="cg-htopbar-actions">
    <button type="button" className="cg-hbtn-outline" disabled={busy} onClick={()=>void load()}><RefreshCw size={15} aria-hidden="true"/> Refresh original cases</button>
    <Link className="cg-hback-btn" href="/admin/health-network/schedules" aria-label="Back to Doctor Schedules" title="Back to Doctor Schedules"><ArrowLeft size={18} aria-hidden="true"/></Link>
   </div>
  </header>

  <div className="cg-hstats-grid" aria-label="Doctor leave summary">
   <div className="cg-hstat-card cg-hstat-card--amber">
    <div className="cg-hstat-icon cg-hstat-icon--amber"><Clock size={19} aria-hidden="true"/></div>
    <div className="cg-hstat-meta">
     <span className="cg-hstat-label">Pending Leave Reviews</span>
     <strong className="cg-hstat-value">{cases.length}</strong>
    </div>
   </div>
   <div className="cg-hstat-card cg-hstat-card--green">
    <div className="cg-hstat-icon cg-hstat-icon--green"><CheckCircle2 size={19} aria-hidden="true"/></div>
    <div className="cg-hstat-meta">
     <span className="cg-hstat-label">Approved Ready to Apply</span>
     <strong className="cg-hstat-value">{ready.length}</strong>
    </div>
   </div>
   <div className="cg-hstat-card cg-hstat-card--blue">
    <div className="cg-hstat-icon cg-hstat-icon--blue"><CalendarOff size={19} aria-hidden="true"/></div>
    <div className="cg-hstat-meta">
     <span className="cg-hstat-label">Confirmed Bookings Affected</span>
     <strong className="cg-hstat-value">{affectedTotal}</strong>
    </div>
   </div>
  </div>

  <div className="cg14-status-banner" style={{marginBottom:0}}>
   <Info size={16} aria-hidden="true" style={{flexShrink:0}}/>
   <span>Independent CG-03 review decisions and schedule leave application stay separated. Pending or approved leave never silently cancels an existing patient appointment.</span>
  </div>

  {!!error&&<p role="alert" className="notice error">{error}</p>}
  {!!notice&&<p role="status" className="notice">{notice}</p>}
  {uncertain&&<p role="alert" className="notice">The result is uncertain. Refresh original
   leave status before submitting a different request.</p>}
  {canReview&&<div className="cg-hcard">
   <div className="cg-hcard-header"><h2><ShieldCheck size={17} aria-hidden="true"/> Independent CG-03 reviewer</h2></div>
   <div className="cg-hcard-body">
   {cases.length===0&&<div className="cg14-subbox"><p className="muted" style={{margin:0}}>No original doctor leave reviews available.</p></div>}
   {cases.length>0&&<div className="toolbar" style={{flexWrap:"wrap",gap:"8px",marginBottom:"14px"}}>{cases.map(c=><button type="button"
     key={c.caseRef} disabled={busy}
     className={detail?.caseRef===c.caseRef?"cg14-btn-green":"cg-hbtn-outline"}
     aria-pressed={detail?.caseRef===c.caseRef}
     onClick={()=>void open(c.caseRef)}>
     {c.title} · {status(c.status)} · {c.reference}</button>)}</div>}
   {detail&&<section className="cg14-subbox" aria-label="Original doctor leave review">
    <div className="cg14-subbox-head">
     <div>
      <h4>{detail.title}</h4>
      <span className="muted">Original case: <strong>{detail.reference}</strong></span>
     </div>
     <span className="cg-hbadge cg-hbadge--pending">{status(detail.status)}</span>
    </div>
    {detail.startAt&&detail.endAt&&<div className="cg14-form-grid-3" style={{marginBottom:"12px"}}>
     <div className="cg14-field"><span className="muted">Doctor</span><strong>{detail.doctorName}</strong></div>
     <div className="cg14-field"><span className="muted">Requested leave</span><strong>{timestamp(detail.startAt)} to {timestamp(detail.endAt)}</strong></div>
     <div className="cg14-field"><span className="muted">Reason (protected)</span><strong>{detail.reason||"—"}</strong></div>
    </div>}
    {["SUBMITTED","IN_REVIEW"].includes(detail.status)&&
     <div style={{display:"flex",flexDirection:"column",gap:"12px"}}>
      <div className="cg14-form-grid-3">
       <div className="cg14-field">Independent decision
        <HealthSelect ariaLabel="Independent decision" value={decision} disabled={busy}
         onChange={v=>{setDecision(v as Decision);decisionKey.current="";}}
         options={[
          {value:"APPROVE",label:"Approve"},
          {value:"RETURN",label:"Return for correction"},
          {value:"REJECT",label:"Reject"}
         ]}/>
       </div>
       <label className="cg14-field">Reviewer remarks (optional)
        <textarea rows={2} value={remarks} maxLength={500} disabled={busy}
         placeholder="Optional review note"
         onChange={e=>{setRemarks(e.target.value);decisionKey.current="";}}/>
       </label>
       <label className="cg14-field">Current protected Foundation password
        <input type="password" autoComplete="current-password" value={reviewPassword}
         disabled={busy} onChange={e=>setReviewPassword(e.target.value)}/>
       </label>
      </div>
      <div className="toolbar">
       <button type="button" className="cg14-btn-green" disabled={busy||uncertain||reviewPassword.length<8}
        onClick={()=>void decide()}>Record independent CG-03 decision</button>
      </div>
     </div>}
   </section>}
   </div>
  </div>}
  {canManage&&<div className="cg-hcard">
   <div className="cg-hcard-header"><h2><CalendarOff size={17} aria-hidden="true"/> Apply independently approved doctor leave</h2></div>
   <div className="cg-hcard-body">
   <p className="muted" style={{marginTop:0}}>Foundation schedule management does not provide the independent
    reviewer permission. Only previously approved original cases appear below.</p>
   <div className="cg14-form-grid-2" style={{marginBottom:"14px"}}>
    <label className="cg14-field">Current Foundation password for protected leave application
     <input type="password" autoComplete="current-password" value={publishPassword}
      disabled={busy} onChange={e=>setPublishPassword(e.target.value)}/>
    </label>
   </div>
   {ready.length===0&&<div className="cg14-subbox" style={{marginBottom:"12px"}}><p role="status" className="muted" style={{margin:0}}>No approved doctor leave awaits application.</p></div>}
   {appliedImpact?.status==="ACTIVE"&&
    <div className="notice" role="status" style={{marginBottom:"12px"}}>
     <p style={{margin:0}}>{appliedImpact.message}</p>
     {!!appliedImpact.impactedBookingIds?.length&&
      <p style={{margin:"6px 0 0"}}><strong>Confirmed bookings requiring individual follow-up:</strong>
       {" "+appliedImpact.impactedBookingIds.join(", ")}
       {appliedImpact.moreImpactedBookings?" (additional bookings exist; review full current center list)":""}
      </p>}
    </div>}
   <div className="table-wrap"><table className="role-table">
    <thead><tr><th>Doctor and center</th><th>Approved dates</th>
     <th>Original case</th><th>Confirmed bookings affected</th><th>Action</th></tr></thead>
    <tbody>{ready.map(item=><tr key={item.caseRef}>
     <td><strong>{item.doctorName}</strong> — {item.centerName}</td>
     <td>{timestamp(item.startAt)} to {timestamp(item.endAt)}</td>
     <td>{item.reference}</td>
     <td>{item.affectedCount>0?<details>
       <summary>{item.affectedCount} existing appointment(s)</summary>
       <p>Booking references: {item.affectedBookingIds.join(", ")}
        {item.affectedCount>item.affectedBookingIds.length?
         " (more bookings exist; review the current H15 booking list)":""}</p>
       <p>None of these bookings will be automatically cancelled or notified.</p>
      </details>:"None"}</td>
     <td>
      <div style={{display:"flex",flexDirection:"column",gap:"8px"}}>
       {item.affectedCount>0&&
        <label style={{display:"flex",alignItems:"flex-start",gap:"6px",cursor:"pointer"}}>
         <input type="checkbox" style={{width:"auto",marginTop:"3px"}} checked={impactAcknowledged===item.caseRef}
          disabled={busy||uncertain} onChange={e=>setImpactAcknowledged(e.target.checked?item.caseRef:"")}/>
         <span>I reviewed the affected bookings and will arrange individual follow-up</span>
        </label>}
       <button type="button" className="cg14-btn-green" disabled={busy||uncertain||
        publishPassword.length<8||(item.affectedCount>0&&impactAcknowledged!==item.caseRef)}
        onClick={()=>void apply(item)}>
        Apply approved leave</button>
      </div>
     </td>
    </tr>)}</tbody>
   </table></div>
   </div>
  </div>}
 </section>;
}
