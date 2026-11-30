"use client";
import "./volunteer-reference.css";
import {useCallback,useEffect,useRef,useState} from "react";
import type {CG04VolunteerReviewCase,CG04VolunteerReviewPage,CG04VolunteerReviewPolicy,CG04VolunteerRosterPage,CG04VolunteerRosterExport} from "@careganga/api-contracts";
import {VolunteerCardManager} from "./volunteer-card-manager";
import {VolunteerReimbursementPanel} from "./volunteer-reimbursement-panel";
import {VolunteerStaffIntake} from "./volunteer-staff-intake";
type Decision="APPROVE"|"RETURN"|"REJECT";
type Pending={ref:string;body:{requestKey:string;expectedRevision:number;action:Decision;remarks:string};digest:string};
const read=(v:string)=>v.replaceAll("_"," ").toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase());
const reviewBase="/api/volunteers/reviews",rosterBase="/api/volunteers/roster";
const statusOptions=["ALL","SUBMITTED","PENDING_OWNER","RETURNED","REJECTED","OWNER_COMPLETED"] as const;
const availOptions=["ALL","FULL_TIME","PART_TIME","WEEKENDS","FLEXIBLE"] as const;
async function api<T>(path:string,body?:Record<string,unknown>):Promise<T>{
 const res=await fetch(path,{method:body?"POST":"GET",cache:"no-store",signal:AbortSignal.timeout(16000),
  headers:body?{"Content-Type":"application/json"}:undefined,body:body?JSON.stringify(body):undefined});
 const value:unknown=await res.json().catch(()=>null);
 if(!res.ok||value===null)throw Object.assign(new Error(value&&typeof value==="object"&&typeof (value as {message?:unknown}).message==="string"?(value as {message:string}).message:"Could not verify the current volunteer record."),{status:res.status});
 return value as T;
}
export function VolunteerStaffWorkspace({canReview,canRoster,canExport,canConfigure,canIssueCards,canReimburse,canImport}:{
 canReview:boolean;canRoster:boolean;canExport:boolean;canConfigure:boolean;canIssueCards:boolean;canReimburse:boolean;canImport:boolean
}){
 const [tab,setTab]=useState<"REVIEW"|"ROSTER">(canReview?"REVIEW":"ROSTER");
 const [policy,setPolicy]=useState<CG04VolunteerReviewPolicy|null>(null),[reviews,setReviews]=useState<CG04VolunteerReviewPage|null>(null);
 const [detail,setDetail]=useState<CG04VolunteerReviewCase|null>(null),[selected,setSelected]=useState<string|null>(null);
 const [roster,setRoster]=useState<CG04VolunteerRosterPage|null>(null);
 const [reimbursementRef,setReimbursementRef]=useState<string|null>(null);
 const [status,setStatus]=useState("ALL"),[availability,setAvailability]=useState("ALL"),[q,setQ]=useState(""),[applied,setApplied]=useState(""),[offset,setOffset]=useState(0);
 const [state,setState]=useState(""),[from,setFrom]=useState(""),[to,setTo]=useState(""),[detailTab,setDetailTab]=useState<"Overview"|"Personal Info"|"Volunteer Details"|"Documents"|"Generated Documents"|"Expenses"|"Approval Workflow"|"Activity Log">("Overview"),[intakeOpen,setIntakeOpen]=useState(false);
 const [noteText,setNoteText]=useState(""),[docRemarks,setDocRemarks]=useState(""),[checked,setChecked]=useState<string[]>([]),[bulkOpen,setBulkOpen]=useState(false);
 const docPending=useRef<{digest:string;key:string}|null>(null),notePending=useRef<{digest:string;key:string}|null>(null),bulkKeys=useRef<Record<string,string>>({});
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [action,setAction]=useState<Decision>("APPROVE"),[remarks,setRemarks]=useState(""),[password,setPassword]=useState(""),[configPassword,setConfigPassword]=useState("");
 const pending=useRef<Pending|null>(null),seq=useRef(0),detailSeq=useRef(0);
 const refresh=useCallback(async()=>{
  const id=++seq.current;setLoading(true);
  const params=new URLSearchParams({status,q:applied,offset:String(offset),availability});if(tab==="REVIEW"){if(state)params.set("stateRef",state);if(from)params.set("appliedFrom",from);if(to)params.set("appliedTo",to);}
  try{
   if(tab==="REVIEW"&&canReview){
    const [p,items]=await Promise.all([api<CG04VolunteerReviewPolicy>(reviewBase+"/policy"),api<CG04VolunteerReviewPage>(reviewBase+"?"+params)]);
    if(id!==seq.current||document.visibilityState!=="visible")return;
    setPolicy(p);setReviews(items);setDetail(null);setSelected(null);
   }else if(canRoster){
    const items=await api<CG04VolunteerRosterPage>(rosterBase+"?"+params);
    if(id!==seq.current||document.visibilityState!=="visible")return;
    setRoster(items);
   }
   if(id===seq.current){setError("");setChecked([]);setBulkOpen(false);}
  }catch(e){if(id===seq.current){setError(e instanceof Error?e.message:"Volunteer data is unavailable.");setReviews(null);setRoster(null);}}
  finally{if(id===seq.current)setLoading(false);}
 },[tab,canReview,canRoster,offset,applied,status,availability,state,from,to]);
 useEffect(()=>{void refresh();return()=>{seq.current++;};},[refresh]);
 useEffect(()=>{
  const visibility=()=>{
   if(document.visibilityState!=="visible"){seq.current++;detailSeq.current++;setDetail(null);setReviews(null);setRoster(null);setChecked([]);setBulkOpen(false);setIntakeOpen(false);setNoteText("");setDocRemarks("");setPassword("");setConfigPassword("");setRemarks("");setLoading(true);}
   else void refresh();
  };
  document.addEventListener("visibilitychange",visibility);
  return()=>document.removeEventListener("visibilitychange",visibility);
 },[refresh]);
 const choose=async(ref:string,preserveTab=false)=>{
  const n=++detailSeq.current;setSelected(ref);setDetail(null);if(!preserveTab)setDetailTab("Overview");setDocRemarks("");setNoteText("");setPassword("");docPending.current=null;notePending.current=null;setError("");
  try{const v=await api<CG04VolunteerReviewCase>(reviewBase+"/"+ref);if(document.visibilityState==="visible"&&n===detailSeq.current)setDetail(v);}
  catch(e){setError(e instanceof Error?e.message:"Volunteer review evidence unavailable.");}
 };
 const run=async(work:()=>Promise<void>)=>{
  if(busy)return;setBusy(true);setError("");setNotice("");
  try{await work();}catch(e){setError(e instanceof Error?e.message:"The outcome is not confirmed. Refresh current status before retrying.");}
  finally{setBusy(false);}
 };
 const configure=()=>void run(async()=>{
  if(!canConfigure||!configPassword)throw Error("Enter the current password for protected Foundation configuration.");
  const policy=await api<CG04VolunteerReviewPolicy>(reviewBase+"/policy",{currentPassword:configPassword});
  setPolicy(policy);setConfigPassword("");setNotice("Original volunteer review process configured.");
 });
 const decide=()=>void run(async()=>{
  if(!detail||!detail.canDecide||detail.status!=="SUBMITTED")throw Error("Only a submitted original case may be independently reviewed.");
  if(action!=="APPROVE"&&remarks.trim().length<3)throw Error("Provide an original review remark for return or rejection.");
  const digest=JSON.stringify([detail.caseRef,detail.revision,action,remarks.trim()]);
  if(!pending.current||pending.current.digest!==digest)pending.current={ref:detail.caseRef,digest,body:{
   requestKey:crypto.randomUUID(),expectedRevision:detail.revision,action,remarks:remarks.trim()
  }};
  const key=pending.current;
  await api(reviewBase+"/"+key.ref+"/decide",{...key.body,currentPassword:password});
  pending.current=null;setPassword("");setRemarks("");setSelected(null);setDetail(null);setNotice("Original independent Foundation volunteer decision recorded.");
  await refresh();
 });
 const updateDocument=(file:string,verdict:"VERIFIED"|"REJECTED")=>void run(async()=>{
  if(!detail||!detail.canDecide||detail.status!=="SUBMITTED")throw Error("This document is not available for review.");
  if(verdict==="REJECTED"&&docRemarks.trim().length<3)throw Error("Enter a reason for rejecting the document.");
  if(password.length<8)throw Error("Enter your current Foundation password.");
  const digest=JSON.stringify([detail.caseRef,file,detail.revision,verdict,docRemarks.trim()]);
  if(!docPending.current||docPending.current.digest!==digest)docPending.current={digest,key:crypto.randomUUID()};
  await api(reviewBase+"/"+detail.caseRef+"/files/"+file+"/review",{requestKey:docPending.current.key,expectedRevision:detail.revision,verdict,remarks:docRemarks.trim(),currentPassword:password});
  docPending.current=null;setDocRemarks("");setPassword("");await choose(detail.caseRef,true);setNotice("Document review recorded.");
 });
 const addNote=()=>void run(async()=>{
  if(!detail||!noteText.trim())return;
  const digest=JSON.stringify([detail.caseRef,noteText.trim()]);
  if(!notePending.current||notePending.current.digest!==digest)notePending.current={digest,key:crypto.randomUUID()};
  await api(reviewBase+"/"+detail.caseRef+"/notes",{requestKey:notePending.current.key,note:noteText.trim()});notePending.current=null;setNoteText("");await choose(detail.caseRef,true);setNotice("Internal note saved.");
 });
 const bulkApprove=()=>void run(async()=>{
  const records=reviews?.items.filter(x=>checked.includes(x.caseRef)&&x.canDecide&&x.status==="SUBMITTED")??[];
  if(!records.length||password.length<8)throw Error("Select pending applications and confirm your password.");
  let completed=0;const failed:string[]=[];
  for(const v of records){const key=v.caseRef+":"+v.revision;
   try{await api(reviewBase+"/"+v.caseRef+"/decide",{requestKey:bulkKeys.current[key]??(bulkKeys.current[key]=crypto.randomUUID()),expectedRevision:v.revision,action:"APPROVE",remarks:"",currentPassword:password});completed++;delete bulkKeys.current[key];}
   catch{failed.push(v.applicationNumber);}
  }
  setPassword("");setBulkOpen(false);setChecked([]);await refresh();setNotice(completed+" approval decisions confirmed."+(failed.length?" Not confirmed: "+failed.join(", ")+". Review current status before retrying.":""));
 });
 const exportRoster=()=>void run(async()=>{
  if(!canExport)throw Error("Volunteer export is not permitted.");
  const params=new URLSearchParams({status,q:applied,availability});
  const result=await api<CG04VolunteerRosterExport>(rosterBase+"/export?"+params);
  if(typeof result.csv!=="string"||!Number.isSafeInteger(result.rows))throw Error("Original volunteer export is unavailable.");
  const blob=new Blob([result.csv],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob),anchor=document.createElement("a");
  try{anchor.href=url;anchor.download="CareGanga-approved-volunteers.csv";anchor.click();}
  finally{window.setTimeout(()=>URL.revokeObjectURL(url),1500);}
  setNotice(result.rows+" permitted approved volunteer records exported.");
 });
 const switchTab=(value:"REVIEW"|"ROSTER")=>{detailSeq.current++;setTab(value);setOffset(0);setApplied("");setQ("");setStatus("ALL");setAvailability("ALL");setDetail(null);setSelected(null);setPassword("");pending.current=null;};
 return <section className="cg04-panel cg04-volunteer-staff cg-vol-reference-admin" aria-label="Authorized volunteer administration">
  <header className="cg-vol-admin-heading"><h1>Volunteers</h1><p>Complete Command Center &amp; Control Panel</p></header>
  {!loading&&tab==="REVIEW"&&reviews&&<div className="cg-vol-kpis">{[["Total Volunteers",reviews.overview.total],["Active Volunteers",reviews.overview.active],["Rejected Applications",reviews.overview.rejected],["New This Month",reviews.overview.newThisMonth??"—"],["Approval Rate",reviews.overview.approvalRate===null?"—":reviews.overview.approvalRate+"%"],["Pending Verification",reviews.overview.pending]].map(([label,value],i)=><div className="cg-vol-kpi" key={label}><span className={"cg-vol-kpi-icon cg-vol-tone-"+i} aria-hidden="true">{["◉","✓","×","+","✓","◷"][i]}</span><div><span>{label}</span><strong>{value}</strong></div></div>)}</div>}
  {!loading&&tab==="ROSTER"&&roster&&<div className="cg-vol-kpis">{[["Approved Volunteers",roster.overview.total],["Active Volunteers",roster.overview.active],["Inactive Volunteers",roster.overview.inactive],["Suspended Volunteers",roster.overview.suspended]].map(([label,value],i)=><div className="cg-vol-kpi" key={label}><span className={"cg-vol-kpi-icon cg-vol-tone-"+i} aria-hidden="true">{["◉","✓","–","×"][i]}</span><div><span>{label}</span><strong>{value}</strong></div></div>)}</div>}
  <div className="cg04-buttons cg-vol-admin-tabs" role="tablist" aria-label="Volunteer administration">
   {canReview&&<button type="button" role="tab" aria-selected={tab==="REVIEW"} onClick={()=>switchTab("REVIEW")}>Application review</button>}
   {canRoster&&<button type="button" role="tab" aria-selected={tab==="ROSTER"} onClick={()=>switchTab("ROSTER")}>Approved volunteer directory</button>}
  </div>
  {error&&<p role="alert" className="cg04-error">{error}</p>}{notice&&<p role="status">{notice}</p>}
  {tab==="REVIEW"&&canReview&&policy&&!policy.configured&&<div className="cg04-panel">
   <p>Original independent volunteer review is not yet configured. Draft applications are saved, but cannot be submitted for approval.</p>
   {canConfigure&&<><label>Confirm current Foundation password<input type="password" value={configPassword} onChange={e=>setConfigPassword(e.target.value)}/></label>
    <button type="button" className="cg04-primary" disabled={busy||!configPassword} onClick={configure}>Configure original protected review</button></>}
  </div>}
  <form className="cg-vol-filters" onSubmit={e=>{e.preventDefault();setOffset(0);setApplied(q.trim());}}><h2>Advanced Filters</h2><div className="cg-vol-filter-fields">
   <label>Search Keyword<input placeholder="Name, Mobile, Email, ID…" value={q} maxLength={80} onChange={e=>setQ(e.target.value)}/></label>
   <label>Status<select value={status} onChange={e=>{setStatus(e.target.value);setOffset(0);}}>
    {(tab==="REVIEW"?statusOptions:["ALL","ACTIVE","INACTIVE","SUSPENDED"] as const).map(v=><option key={v} value={v}>{read(v)}</option>)}
   </select></label>
   {tab==="REVIEW"&&<><label>State<select value={state} onChange={e=>{setState(e.target.value);setOffset(0);}}><option value="">All States</option>{reviews?.stateOptions?.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label><label>Applied From<input type="date" value={from} max={to||undefined} onChange={e=>{setFrom(e.target.value);setOffset(0);}}/></label><label>Applied To<input type="date" value={to} min={from||undefined} onChange={e=>{setTo(e.target.value);setOffset(0);}}/></label></>}
   <label>Availability<select value={availability} onChange={e=>{setAvailability(e.target.value);setOffset(0);}}>
    {availOptions.map(v=><option key={v} value={v}>{read(v)}</option>)}</select></label>
   </div><div className="cg04-buttons cg-vol-filter-actions"><button type="button" disabled={busy} onClick={()=>{setQ("");setApplied("");setStatus("ALL");setAvailability("ALL");setState("");setFrom("");setTo("");setOffset(0);}}>Reset</button><button type="submit" className="cg04-primary" disabled={busy}>Apply Filters</button>
   <button type="button" onClick={()=>void refresh()} disabled={busy}>Refresh</button></div>
  </form>
  {loading&&<p role="status">Checking original Foundation volunteer records…</p>}
  {tab==="REVIEW"&&canReview&&!loading&&reviews&&<>
   {!detail&&<div className="cg-vol-dashboard-grid"><div><div className="cg-vol-list-toolbar"><div className="cg04-buttons" aria-label="Application status filters">{([["ALL","All Volunteers"],["SUBMITTED","Pending"],["PENDING_OWNER","Approved – awaiting activation"],["REJECTED","Rejected"],["RETURNED","Returned"]] as const).map(([value,label])=><button key={value} type="button" aria-pressed={status===value} onClick={()=>{setStatus(value);setOffset(0);}}>{label}</button>)}</div>{canImport&&<button type="button" className="cg04-primary" onClick={()=>setIntakeOpen(true)}>Add Volunteer Candidate / Import</button>}<button type="button" disabled={!checked.length||busy} onClick={()=>setBulkOpen(true)}>Approve Selected ({checked.length})</button></div>{bulkOpen&&<section className="cg-vol-side-card"><h3>Approve Selected Applications</h3><p>Each selected application is reviewed independently with your existing protected approval authority.</p><label>Current Foundation password<input type="password" value={password} autoComplete="current-password" onChange={e=>setPassword(e.target.value)}/></label><button type="button" disabled={busy||password.length<8} onClick={bulkApprove}>Confirm Approval</button><button type="button" disabled={busy} onClick={()=>{setBulkOpen(false);setPassword("");}}>Cancel</button></section>}
   {!reviews.items.length&&<p>No original volunteer cases match these filters.</p>}
   <div className="cg-vol-table-wrap"><table className="cg-vol-table"><thead><tr><th><input type="checkbox" aria-label="Select current pending applications" checked={reviews.items.some(v=>v.canDecide)&&reviews.items.filter(v=>v.canDecide).every(v=>checked.includes(v.caseRef))} onChange={e=>setChecked(e.target.checked?reviews.items.filter(v=>v.canDecide).map(v=>v.caseRef):[])}/></th><th>Volunteer ID / Application</th><th>Volunteer Details</th><th>Location</th><th>Status</th><th>Applied On</th><th>Reviewed On</th><th>Actions</th></tr></thead><tbody>{reviews.items.map(v=><tr key={v.caseRef}><td><input type="checkbox" aria-label={"Select "+v.applicationNumber} disabled={!v.canDecide||busy} checked={checked.includes(v.caseRef)} onChange={e=>setChecked(x=>e.target.checked?[...x,v.caseRef]:x.filter(r=>r!==v.caseRef))}/></td><td><strong className="cg-vol-ref">{v.volunteerNumber??v.applicationNumber}</strong><small>{v.volunteerNumber?v.applicationNumber:v.reference}</small></td><td><strong>{v.name}</strong><small>{v.mobile??v.department}</small></td><td>{v.district??"—"}<small>{v.state??"—"}</small></td><td><span className={"cg-vol-status cg-vol-status-"+v.status.toLowerCase()}>{read(v.status)}</span></td><td>{new Date(v.submittedAt).toLocaleDateString("en-IN")}</td><td>{v.reviewedAt?new Date(v.reviewedAt).toLocaleDateString("en-IN"):"—"}</td><td><button type="button" aria-pressed={selected===v.caseRef} onClick={()=>void choose(v.caseRef)}>View details</button></td></tr>)}</tbody></table></div>
   <div className="cg04-buttons">{offset>0&&<button type="button" onClick={()=>setOffset(Math.max(0,offset-25))}>Previous cases</button>}
    {reviews.hasMore&&<button type="button" onClick={()=>setOffset(x=>x+25)}>More cases</button>}</div></div>
    <aside className="cg-vol-sidebar"><section className="cg-vol-side-card"><h3>Volunteer Overview</h3><div className="cg-vol-overview-count"><strong>{reviews.overview.total}</strong><small>Total submitted volunteers</small></div><p>Active Volunteers <strong>{reviews.overview.active}</strong></p><p>Pending Verification <strong>{reviews.overview.pending}</strong></p><p>Rejected <strong>{reviews.overview.rejected}</strong></p></section><section className="cg-vol-side-card"><h3>Applications by State</h3>{reviews.stateCounts?.length?reviews.stateCounts.map(s=><div key={s.state}><p>{s.state}<strong>{reviews.overview.total?Math.round(100*s.count/reviews.overview.total):0}%</strong></p><progress max={Math.max(1,reviews.overview.total)} value={s.count}/><small>{s.count} applications</small></div>):<p>No submitted applications.</p>}</section><section className="cg-vol-side-card"><h3>Quick Actions</h3>{canImport&&<button type="button" onClick={()=>setIntakeOpen(true)}>Add Volunteer Candidate / Import</button>}{canExport&&<button type="button" onClick={()=>switchTab("ROSTER")}>Approved directory / Export</button>}</section></aside></div>}
   {intakeOpen&&canImport&&<div className="cg-vol-modal-backdrop"><section className="cg-vol-modal" role="dialog" aria-modal="true" aria-label="Volunteer staff intake"><header><h2>Volunteer Intake</h2><button type="button" onClick={()=>setIntakeOpen(false)}>Close</button></header><VolunteerStaffIntake/></section></div>}
   {detail&&<section className="cg04-panel" aria-label="Protected original volunteer review details">
    <div className="cg-vol-detail-header"><div><button type="button" onClick={()=>{detailSeq.current++;setDetail(null);setSelected(null);setPassword("");setRemarks("");pending.current=null;}}>← Back to volunteers</button><h2>Volunteer Details</h2><strong>{[detail.source.first_name,detail.source.last_name].filter(x=>typeof x==="string").join(" ")}</strong><p>Application ID: {detail.applicationNumber} · {detail.reference}</p><p>{detail.department}{detail.branch?" · "+detail.branch:""}</p></div><div className="cg-vol-detail-status"><h3>Current Status</h3><span className={"cg-vol-status cg-vol-status-"+detail.status.toLowerCase()}>{read(detail.status)}</span></div></div>
    <div className="cg-vol-detail-tabs" role="tablist">{(["Overview","Personal Info","Volunteer Details","Documents","Generated Documents","Expenses","Approval Workflow","Activity Log"] as const).filter(t=>(t!=="Generated Documents"||canIssueCards&&detail.volunteerRef)&&(t!=="Expenses"||canReimburse&&detail.volunteerRef)).map(t=><button type="button" key={t} role="tab" aria-selected={detailTab===t} onClick={()=>setDetailTab(t)}>{t}{t==="Documents"?" ("+detail.files.length+")":""}</button>)}</div>
    {(detailTab==="Overview"||detailTab==="Personal Info")&&<section className="cg-vol-side-card"><h3>Personal Information</h3><p><strong>Location:</strong> {[detail.district,detail.state].filter(Boolean).join(", ")}</p>
    <div className="cg04-review-details">
     {(["first_name","last_name","date_of_birth","gender","blood_group","contact_mobile","contact_email","address_text","city","village","pin_code","referral_input"] as const).map(key=>
      <p key={key}><strong>{read(key)}</strong>: {typeof detail.source[key]==="string"?String(detail.source[key]):Array.isArray(detail.source[key])?(detail.source[key] as string[]).join(", "):"Not supplied"}</p>)}
    </div></section>}
    {(detailTab==="Overview"||detailTab==="Volunteer Details")&&<section className="cg-vol-side-card"><h3>Volunteer Information</h3><div className="cg04-review-details"><p><strong>Department:</strong> {detail.department}</p><p><strong>Volunteer ID:</strong> {detail.volunteerNumber??"Not issued"}</p><p><strong>Registration source:</strong> {detail.guest?"Public website":"Existing applicant account"}</p>{["availability","skills","experience"].map(k=><p key={k}><strong>{read(k)}:</strong> {Array.isArray(detail.source[k])?(detail.source[k] as string[]).join(", "):typeof detail.source[k]==="string"?String(detail.source[k]):"Not supplied"}</p>)}{detail.source.reference_profile&&typeof detail.source.reference_profile==="object"?Object.entries(detail.source.reference_profile as Record<string,unknown>).map(([k,v])=><p key={k}><strong>{k.replace(/([A-Z])/g," $1").replace(/^./,s=>s.toUpperCase())}:</strong> {typeof v==="string"?v:"Not supplied"}</p>):null}</div></section>}
    {(detailTab==="Overview"||detailTab==="Documents")&&<section className="cg-vol-side-card"><h3>Uploaded Documents ({detail.files.length})</h3><p>{detail.files.filter(f=>f.reviewStatus==="VERIFIED").length}/{detail.files.length} manually verified</p>{detail.canDecide&&detail.status==="SUBMITTED"&&<div className="cg-vol-pair"><label>Current Foundation password<input type="password" value={password} autoComplete="current-password" onChange={e=>setPassword(e.target.value)}/></label><label>Document remarks (required for rejection)<input maxLength={500} value={docRemarks} onChange={e=>setDocRemarks(e.target.value)}/></label></div>}<div className="cg-vol-doc-grid">
    {detail.files.length ? (
     detail.files.map(file => (
      <div key={file.fileRef} className="cg-vol-document-card">
       <strong>{read(file.classification.replace(/^VOLUNTEER_/,""))}</strong><span>{file.verified ? "Security scan passed" : "Security scan not confirmed"}</span><span className={"cg-vol-status cg-vol-status-"+(file.reviewStatus??"PENDING").toLowerCase()}>{file.reviewStatus==="VERIFIED"?"Verified by reviewer":file.reviewStatus==="REJECTED"?"Rejected":"Pending review"}</span>{file.reviewRemarks&&<small>{file.reviewRemarks}</small>}
       {file.verified && ["SUBMITTED","PENDING_OWNER"].includes(detail.status) ? (
        <a href={reviewBase+"/"+detail.caseRef+"/files/"+file.fileRef+"/download"}>Download original private proof</a>
       ) : null}
       {detail.canDecide&&detail.status==="SUBMITTED"&&file.verified&&<div className="cg04-buttons"><button type="button" disabled={busy||password.length<8} onClick={()=>updateDocument(file.fileRef,"VERIFIED")}>Verify</button><button type="button" disabled={busy||password.length<8||docRemarks.trim().length<3} onClick={()=>updateDocument(file.fileRef,"REJECTED")}>Reject</button></div>}
      </div>
     ))
    ) : (
     <p>No original protected document was found.</p>
    )}
    </div></section>}
    {(detailTab==="Overview"||detailTab==="Approval Workflow"||detailTab==="Activity Log")&&<section className="cg-vol-side-card"><h3>{detailTab==="Activity Log"?"Activity Log":"Approval Workflow"}</h3>{detail.timeline.map((event,i)=><p key={i}>{read(event.action)} · {event.reviewer} · {new Date(event.occurredAt).toLocaleString("en-IN")}</p>)}</section>}
    {(detailTab==="Overview"||detailTab==="Approval Workflow")&&<section className="cg-vol-side-card"><h3>Internal Notes</h3>{detail.notes?.length?detail.notes.map((n,i)=><article key={i}><strong>{n.author}</strong><small> · {new Date(n.occurredAt).toLocaleString("en-IN")}</small><p>{n.note}</p></article>):<p>No internal notes yet.</p>}<label>Add an internal note<textarea value={noteText} maxLength={500} onChange={e=>setNoteText(e.target.value)}/></label><button type="button" disabled={busy||!noteText.trim()} onClick={addNote}>Add</button></section>}
    {detailTab==="Generated Documents"&&canIssueCards&&detail.volunteerRef&&<VolunteerCardManager volunteerRef={detail.volunteerRef}/>}
    {detailTab==="Expenses"&&canReimburse&&detail.volunteerRef&&<VolunteerReimbursementPanel volunteerRef={detail.volunteerRef} onClose={()=>setDetailTab("Overview")}/>}

    {(detailTab==="Overview"||detailTab==="Approval Workflow")&&detail.canDecide&&detail.status==="SUBMITTED"&&<div className="cg04-panel">
     <h3>Quick Actions</h3>
     <label>Decision<select value={action} onChange={e=>{setAction(e.target.value as Decision);pending.current=null;}}>
      <option value="APPROVE">Approve original volunteer</option><option value="RETURN">Return for correction</option><option value="REJECT">Reject application</option>
     </select></label>
     <label>Reviewer remarks<textarea value={remarks} maxLength={500} onChange={e=>{setRemarks(e.target.value);pending.current=null;}}/></label>
     <label>Current Foundation password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
     <p>Approval records the independent original decision. The verified applicant must still confirm volunteer activation.</p>
     <button type="button" className="cg04-primary" disabled={busy||password.length<8} onClick={decide}>Record independent decision</button>
    </div>}
   </section>}
  </>}
  {tab==="ROSTER"&&canRoster&&canImport&&<VolunteerStaffIntake/>}
  {tab==="ROSTER"&&canRoster&&!loading&&roster&&<>
   <div className="cg04-buttons"><strong>Approved volunteers: {roster.overview.total}</strong><span>Active: {roster.overview.active}</span><span>Inactive: {roster.overview.inactive}</span><span>Suspended: {roster.overview.suspended}</span>
    {canExport&&<button type="button" disabled={busy} onClick={exportRoster}>Export permitted CSV</button>}</div>
   {!roster.items.length&&<p>No approved volunteers match your current permitted scope.</p>}
   <div className="cg04-review-details">{roster.items.map(row=><article className="cg04-panel" key={row.ref}>
    <strong>{row.volunteerNumber} · {row.name}</strong><p>{row.department}{row.branch?" · "+row.branch:""} · {read(row.status)}</p>
    <p>{read(row.availability)} · {row.city}, {row.district}</p>
    <p>Joined: {row.joinedOn}</p><p>Contact: {row.mobile}{row.email?" · "+row.email:""}</p><p>Skills: {row.skills.join(", ")||"None recorded"}</p>
    {canIssueCards&&<VolunteerCardManager volunteerRef={row.ref}/>}
    {canReimburse&&<button type="button" disabled={busy} onClick={()=>setReimbursementRef(v=>v===row.ref?null:row.ref)}>
     {reimbursementRef===row.ref?"Close reimbursement":"New reimbursement (U42)"}</button>}
    {canReimburse&&reimbursementRef===row.ref&&<VolunteerReimbursementPanel volunteerRef={row.ref} onClose={()=>setReimbursementRef(null)}/>}

   </article>)}</div>
   <div className="cg04-buttons">{offset>0&&<button type="button" onClick={()=>setOffset(Math.max(0,offset-25))}>Previous volunteers</button>}
    {roster.hasMore&&<button type="button" onClick={()=>setOffset(x=>x+25)}>More volunteers</button>}</div>
  </>}
 </section>;
}
