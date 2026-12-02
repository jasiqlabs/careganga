"use client";
import {PortalLoginToggle} from "../../shared/portal-login-toggle";
import "./volunteer-reference.css";
import "./volunteer-admin-reference.css";
import {VolunteerProofPreview} from "./volunteer-proof-preview";
import {ArrowLeft,ChevronDown,ChevronLeft,ChevronRight,ChevronUp,CheckCircle,Clock,Download,Eye,FileText,Filter,History,Mail,MapPin,Phone,Printer,Search,ShieldCheck,User,UserPlus,Users,X,XCircle,Upload,Calendar,ClipboardList,MessageSquare} from "lucide-react";
import {useCallback,useEffect,useRef,useState} from "react";
import type {CG04VolunteerReviewCase,CG04VolunteerReviewPage,CG04VolunteerReviewPolicy,CG04VolunteerRosterPage,CG04VolunteerRosterExport} from "@careganga/api-contracts";
import {VolunteerCardManager} from "./volunteer-card-manager";
import {VolunteerReimbursementPanel} from "./volunteer-reimbursement-panel";
import {VolunteerStaffIntake} from "./volunteer-staff-intake";
import {VolunteerStaffRegistration} from "./volunteer-staff-registration";
type Decision="APPROVE"|"RETURN"|"REJECT";
type DetailTab="Overview"|"Personal Info"|"Volunteer Details"|"Documents"|"Generated Documents"|"Expenses"|"Communication"|"Approval Workflow"|"Activity Log";
type Pending={ref:string;body:{requestKey:string;expectedRevision:number;action:Decision;remarks:string};digest:string};
const read=(v:string)=>v.replaceAll("_"," ").toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase());
const reviewBase="/api/volunteers/reviews",rosterBase="/api/volunteers/roster";
const statusLabel=(v:string)=>({ALL:"All Status",PENDING:"Pending",SUBMITTED:"Pending review",PENDING_OWNER:"Approved · activation pending",OWNER_COMPLETED:"Activated",RETURNED:"Returned",REJECTED:"Rejected",ACTIVE:"Active",INACTIVE:"Inactive",SUSPENDED:"Suspended"} as Record<string,string>)[v]??read(v);
const dateLabel=(v:unknown,withTime=false)=>typeof v==="string"&&Number.isFinite(Date.parse(v))?new Date(v).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric",timeZone:"Asia/Kolkata"})+(withTime?" · "+new Date(v).toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Kolkata"}):""):"—";
const initials=(name:string)=>name.trim().split(/\s+/).slice(0,2).map(n=>n[0]?.toUpperCase()).join("")||"V";
const display=(v:unknown):string=>typeof v==="string"&&v.trim()?v:Array.isArray(v)?v.filter(x=>typeof x==="string").join(", ")||"—":"—";
const documentLabel=(v:string)=>({VOLUNTEER_PORTRAIT:"Profile Photo",VOLUNTEER_IDENTITY_PROOF:"Identity Proof (Front)",VOLUNTEER_IDENTITY_BACK:"Identity Proof (Back)",VOLUNTEER_PAN_FRONT:"PAN Card (Front)",VOLUNTEER_PAN_BACK:"PAN Card (Back)"} as Record<string,string>)[v]??read(v);
function InfoRows({rows}:{rows:[string,unknown][]}){return <dl className="cg-va-info">{rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{display(value)}</dd></div>)}</dl>;}

const statusOptions=["ALL","ACTIVE","PENDING","SUBMITTED","PENDING_OWNER","RETURNED","REJECTED","OWNER_COMPLETED"] as const;
const availOptions=["ALL","FULL_TIME","PART_TIME","WEEKENDS","FLEXIBLE"] as const;
async function api<T>(path:string,body?:Record<string,unknown>):Promise<T>{
 const res=await fetch(path,{method:body?"POST":"GET",cache:"no-store",signal:AbortSignal.timeout(16000),
  headers:body?{"Content-Type":"application/json"}:undefined,body:body?JSON.stringify(body):undefined});
 const value:unknown=await res.json().catch(()=>null);
 if(!res.ok||value===null)throw Object.assign(new Error(value&&typeof value==="object"&&typeof (value as {message?:unknown}).message==="string"?(value as {message:string}).message:"Could not verify the current volunteer record."),{status:res.status});
 return value as T;
}
export function VolunteerStaffWorkspace({canReview,canRoster,canExport,canConfigure,canIssueCards,canReimburse,canImport,initialCaseRef}:{
 canReview:boolean;canRoster:boolean;canExport:boolean;canConfigure:boolean;canIssueCards:boolean;canReimburse:boolean;canImport:boolean;initialCaseRef?:string
}){
 const [tab,setTab]=useState<"REVIEW"|"ROSTER">(canReview?"REVIEW":"ROSTER");
 const [policy,setPolicy]=useState<CG04VolunteerReviewPolicy|null>(null),[reviews,setReviews]=useState<CG04VolunteerReviewPage|null>(null);
 const [detail,setDetail]=useState<CG04VolunteerReviewCase|null>(null),[selected,setSelected]=useState<string|null>(null);
 const [roster,setRoster]=useState<CG04VolunteerRosterPage|null>(null);
 const [reimbursementRef,setReimbursementRef]=useState<string|null>(null);
 const [status,setStatus]=useState("ALL"),[availability,setAvailability]=useState("ALL"),[q,setQ]=useState(""),[applied,setApplied]=useState(""),[offset,setOffset]=useState(0);
 const [state,setState]=useState(""),[from,setFrom]=useState(""),[to,setTo]=useState(""),[detailTab,setDetailTab]=useState<DetailTab>("Overview"),[intakeOpen,setIntakeOpen]=useState(false);
 const [showFilters,setShowFilters]=useState(true),[decisionOpen,setDecisionOpen]=useState(false),[documentReview,setDocumentReview]=useState<{file:string;verdict:"VERIFIED"|"REJECTED"}|null>(null),[intakeMode,setIntakeMode]=useState<"SINGLE"|"CSV">("SINGLE"),[intakeBusy,setIntakeBusy]=useState(false);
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
   if(document.visibilityState!=="visible"){seq.current++;detailSeq.current++;setDetail(null);setReviews(null);setRoster(null);setChecked([]);setBulkOpen(false);setIntakeOpen(false);setDecisionOpen(false);setDocumentReview(null);setSelected(null);setNoteText("");setDocRemarks("");setPassword("");setConfigPassword("");setRemarks("");setLoading(true);}
   else void refresh();
  };
  document.addEventListener("visibilitychange",visibility);
  return()=>document.removeEventListener("visibilitychange",visibility);
 },[refresh]);
 const choose=async(ref:string,preserveTab=false,initialTab:DetailTab="Overview",initialAction?:Decision)=>{
  const n=++detailSeq.current;setSelected(ref);setDetail(null);if(!preserveTab){setDetailTab(initialTab);setDecisionOpen(false);setDocumentReview(null);window.scrollTo({top:0,behavior:"auto"});}setDocRemarks("");setNoteText("");setPassword("");docPending.current=null;notePending.current=null;setError("");
  try{const v=await api<CG04VolunteerReviewCase>(reviewBase+"/"+ref);if(document.visibilityState==="visible"&&n===detailSeq.current){setDetail(v);if(initialAction&&v.canDecide&&v.status==="SUBMITTED"){setAction(initialAction);setRemarks("");pending.current=null;setDecisionOpen(true);}}}
  catch(e){if(n===detailSeq.current)setError(e instanceof Error?e.message:"Volunteer review evidence unavailable.");}
 };
 const initialOpened=useRef(false);
 useEffect(()=>{if(initialCaseRef&&canReview&&tab==="REVIEW"&&!loading&&reviews&&!initialOpened.current){initialOpened.current=true;void choose(initialCaseRef);}},[initialCaseRef,canReview,tab,loading,reviews]);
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
  pending.current=null;setPassword("");setRemarks("");setDecisionOpen(false);setSelected(null);setDetail(null);setNotice("Independent volunteer decision recorded.");
  await refresh();
 });
 const updateDocument=(file:string,verdict:"VERIFIED"|"REJECTED")=>void run(async()=>{
  if(!detail||!detail.canDecide||detail.status!=="SUBMITTED")throw Error("This document is not available for review.");
  if(verdict==="REJECTED"&&docRemarks.trim().length<3)throw Error("Enter a reason for rejecting the document.");
  if(password.length<8)throw Error("Enter your current Foundation password.");
  const digest=JSON.stringify([detail.caseRef,file,detail.revision,verdict,docRemarks.trim()]);
  if(!docPending.current||docPending.current.digest!==digest)docPending.current={digest,key:crypto.randomUUID()};
  await api(reviewBase+"/"+detail.caseRef+"/files/"+file+"/review",{requestKey:docPending.current.key,expectedRevision:detail.revision,verdict,remarks:docRemarks.trim(),currentPassword:password});
  docPending.current=null;setDocRemarks("");setPassword("");setDocumentReview(null);await choose(detail.caseRef,true);setNotice("Document review recorded.");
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
 const filters=<form className="cg-vol-filters" onSubmit={e=>{e.preventDefault();setOffset(0);setApplied(q.trim());}}><div className="cg-va-section-head"><h2><Filter size={16}/> Advanced Filters</h2><button type="button" className="cg-va-soft" aria-expanded={showFilters} onClick={()=>setShowFilters(v=>!v)}>{showFilters?"Hide Filters":"Show Filters"}{showFilters?<ChevronUp size={14}/>:<ChevronDown size={14}/>}</button></div>{showFilters&&<><div className="cg-vol-filter-fields">
   <label>Search Keyword<span className="cg-va-search"><input placeholder="Name, Mobile, Email, ID…" value={q} maxLength={80} onChange={e=>setQ(e.target.value)}/><Search size={15}/></span></label>
   <label>Status<select value={status} onChange={e=>{setStatus(e.target.value);setOffset(0);}}>
    {(tab==="REVIEW"?statusOptions:["ALL","ACTIVE","INACTIVE","SUSPENDED"] as const).map(v=><option key={v} value={v}>{statusLabel(v)}</option>)}
   </select></label>
   {tab==="REVIEW"&&<><label>State<select value={state} onChange={e=>{setState(e.target.value);setOffset(0);}}><option value="">All States</option>{reviews?.stateOptions?.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label><label>Applied From<input type="date" value={from} max={to||undefined} onChange={e=>{setFrom(e.target.value);setOffset(0);}}/></label><label>Applied To<input type="date" value={to} min={from||undefined} onChange={e=>{setTo(e.target.value);setOffset(0);}}/></label></>}
   <label>Availability<select value={availability} onChange={e=>{setAvailability(e.target.value);setOffset(0);}}>
    {availOptions.map(v=><option key={v} value={v}>{read(v)}</option>)}</select></label>
   </div><div className="cg04-buttons cg-vol-filter-actions"><button type="button" disabled={busy} onClick={()=>{setQ("");setApplied("");setStatus("ALL");setAvailability("ALL");setState("");setFrom("");setTo("");setOffset(0);}}>Reset</button><button type="submit" className="cg04-primary" disabled={busy}>Apply Filters</button>
   <button type="button" onClick={()=>void refresh()} disabled={busy}>Refresh</button></div></>}
  </form>;
 const closeDetail=()=>{detailSeq.current++;setDetail(null);setSelected(null);setPassword("");setRemarks("");setDecisionOpen(false);setDocumentReview(null);pending.current=null;};
 const openIntake=(mode:"SINGLE"|"CSV")=>{setIntakeBusy(false);setIntakeMode(mode);setIntakeOpen(true);};
 const openDecision=(value:Decision)=>{setAction(value);setRemarks("");setPassword("");pending.current=null;setDecisionOpen(true);};
 const openDocument=(file:string,verdict:"VERIFIED"|"REJECTED")=>{setDocRemarks("");setPassword("");setDocumentReview({file,verdict});};
 const pageStats=reviews?.overview;
 const total=pageStats?.total??0,activeCount=pageStats?.active??0,pendingCount=pageStats?.pending??0,rejectedCount=pageStats?.rejected??0;
 const fraction=(count:number)=>total?Math.round(100*count/total):0;
 const greenEnd=Math.min(100,total?100*activeCount/total:0),yellowEnd=Math.min(100,greenEnd+(total?100*pendingCount/total:0)),redEnd=Math.min(100,yellowEnd+(total?100*rejectedCount/total:0));
 return <section className="cg04-panel cg04-volunteer-staff cg-vol-reference-admin cg-va" aria-label="Authorized volunteer administration">
  {/* The shared admin shell already supplies the page title. */}
  {!selected&&!loading&&tab==="REVIEW"&&pageStats&&<div className="cg-vol-kpis cg-va-metrics">{[
   {label:"Total Volunteers",value:total,icon:Users,note:"Submitted applications"},
   {label:"Active Volunteers",value:activeCount,icon:User,note:fraction(activeCount)+"% of applicants"},
   {label:"Rejected Applications",value:rejectedCount,icon:XCircle,note:fraction(rejectedCount)+"% of applicants"},
   {label:"New This Month",value:pageStats.newThisMonth??"—",icon:UserPlus,note:"Applications submitted"},
   {label:"Approval Rate",value:pageStats.approvalRate===null?"—":pageStats.approvalRate+"%",icon:ShieldCheck,note:"Of applications reviewed"},
   {label:"Pending Verification",value:pendingCount,icon:Clock,note:fraction(pendingCount)+"% of applicants"}
  ].map(({label,value,icon:Icon,note},i)=><div className="cg-vol-kpi" key={label}><div className="cg-va-kpi-main"><span className={"cg-vol-kpi-icon cg-vol-tone-"+i}><Icon size={23} strokeWidth={1.7}/></span><div><span>{label}</span><strong>{value}</strong></div></div><small>{note}</small></div>)}</div>}
  {!loading&&tab==="ROSTER"&&roster&&<div className="cg-vol-kpis">{[["Approved Volunteers",roster.overview.total],["Active Volunteers",roster.overview.active],["Inactive Volunteers",roster.overview.inactive],["Suspended Volunteers",roster.overview.suspended]].map(([label,value],i)=><div className="cg-vol-kpi" key={label}><span className={"cg-vol-kpi-icon cg-vol-tone-"+i} aria-hidden="true">{["◉","✓","–","×"][i]}</span><div><span>{label}</span><strong>{value}</strong></div></div>)}</div>}
  {!selected&&<div className="cg04-buttons cg-vol-admin-tabs" role="tablist" aria-label="Volunteer administration">
   {canReview&&<button type="button" role="tab" aria-selected={tab==="REVIEW"} onClick={()=>switchTab("REVIEW")}>Application review</button>}
   {canRoster&&<button type="button" role="tab" aria-selected={tab==="ROSTER"} onClick={()=>switchTab("ROSTER")}>Approved volunteer directory</button>}
  </div>}
  {error&&<p role="alert" className="cg04-error">{error}</p>}{notice&&<p role="status">{notice}</p>}
  {tab==="REVIEW"&&canReview&&policy&&!policy.configured&&<div className="cg04-panel">
   <p>Original independent volunteer review is not yet configured. Draft applications are saved, but cannot be submitted for approval.</p>
   {canConfigure&&<><label>Confirm current Foundation password<input type="password" autoComplete="new-password" value={configPassword} onChange={e=>setConfigPassword(e.target.value)}/></label>
    <button type="button" className="cg04-primary" disabled={busy||!configPassword} onClick={configure}>Configure original protected review</button></>}
  </div>}
  {loading&&<p role="status">Checking volunteer records…</p>}
  {selected&&!detail&&<div className="cg-va-card"><button type="button" onClick={closeDetail}><ArrowLeft size={15}/> Back</button><p role="status">{error?"Volunteer details unavailable.":"Loading volunteer details…"}</p></div>}
  {!selected&&tab==="ROSTER"&&filters}
  {tab==="REVIEW"&&canReview&&!reviews&&!selected&&filters}
  {tab==="REVIEW"&&canReview&&reviews&&<>
   {!selected&&<div className="cg-vol-dashboard-grid"><div className="cg-va-list-main">{filters}<section className="cg-va-card cg-va-list-card">
    <div className="cg-vol-list-toolbar"><div className="cg-va-status-tabs" aria-label="Application status filters">{([["ALL","All Volunteers ("+total+")"],["ACTIVE","Active ("+activeCount+")"],["PENDING","Pending ("+pendingCount+")"],["PENDING_OWNER","Awaiting activation"],["REJECTED","Rejected ("+rejectedCount+")"],["RETURNED","Returned"]] as const).map(([value,label])=><button key={value} type="button" aria-pressed={status===value} onClick={()=>{setStatus(value);setOffset(0);}}>{label}</button>)}</div><div className="cg-va-toolbar-actions"><button type="button" disabled={!checked.length||busy||loading} onClick={()=>setBulkOpen(true)}><CheckCircle size={14}/> Approve Selected{checked.length?" ("+checked.length+")":""}</button>{canExport&&<button type="button" onClick={()=>switchTab("ROSTER")}><Download size={14}/> Export directory</button>}{canImport&&<button type="button" className="cg04-primary" onClick={()=>openIntake("SINGLE")}><UserPlus size={14}/> Add Volunteer</button>}</div></div>
    {bulkOpen&&<section className="cg-vol-side-card"><h3>Approve Selected Applications</h3><p>Each selected application requires an independent protected approval.</p><label>Current Foundation password<input type="password" value={password} autoComplete="current-password" onChange={e=>setPassword(e.target.value)}/></label><div className="cg04-buttons"><button type="button" className="cg04-primary" disabled={busy||password.length<8} onClick={bulkApprove}>Confirm Approval</button><button type="button" disabled={busy} onClick={()=>{setBulkOpen(false);setPassword("");}}>Cancel</button></div></section>}
    <div className="cg-vol-table-wrap"><table className="cg-vol-table"><thead><tr><th><input type="checkbox" aria-label="Select current pending applications" disabled={loading||busy} checked={reviews.items.some(v=>v.canDecide)&&reviews.items.filter(v=>v.canDecide).every(v=>checked.includes(v.caseRef))} onChange={e=>setChecked(e.target.checked?reviews.items.filter(v=>v.canDecide).map(v=>v.caseRef):[])}/></th><th>Volunteer ID</th><th>Volunteer Details</th><th>Location</th><th>Status</th><th>Login</th><th>Applied On</th><th>Reviewed On</th><th>Actions</th></tr></thead><tbody>{reviews.items.map(v=><tr key={v.caseRef}><td><input type="checkbox" aria-label={"Select "+v.applicationNumber} disabled={!v.canDecide||busy||loading} checked={checked.includes(v.caseRef)} onChange={e=>setChecked(x=>e.target.checked?[...x,v.caseRef]:x.filter(r=>r!==v.caseRef))}/></td><td><button type="button" className="cg-va-link cg-vol-ref" onClick={()=>void choose(v.caseRef)}>{v.volunteerNumber??v.applicationNumber}</button><small>{v.volunteerNumber?v.applicationNumber:v.reference}</small></td><td><div className="cg-va-identity"><span className="cg-va-avatar">{initials(v.name)}</span><div><strong>{v.name}</strong><small>{v.mobile??v.department}</small></div></div></td><td>{v.district??"—"}<small>{v.state??"—"}</small></td><td><span className={"cg-vol-status cg-vol-status-"+(v.volunteerStatus??v.status).toLowerCase()}>{statusLabel(v.volunteerStatus??v.status)}</span></td><td><PortalLoginToggle kind="volunteers" caseRef={v.caseRef} name={v.name} initialEnabled={v.loginConfigured} canManage={canReview&&["PENDING_OWNER","OWNER_COMPLETED"].includes(v.status)}/></td><td>{dateLabel(v.submittedAt)}<small>{new Date(v.submittedAt).toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Kolkata"})}</small></td><td>{dateLabel(v.reviewedAt)}</td><td><div className="cg-va-row-actions"><button type="button" className="cg-va-icon-button" aria-label={"View "+v.name} title="View details" disabled={loading||busy} onClick={()=>void choose(v.caseRef)}><Eye size={14}/></button><button type="button" className="cg-va-icon-button cg-va-doc-action" aria-label={"Documents for "+v.name} title="Documents" disabled={loading||busy} onClick={()=>void choose(v.caseRef,false,"Documents")}><FileText size={14}/></button>{v.canDecide&&<><button type="button" className="cg-va-icon-button cg-va-approve-action" aria-label={"Approve "+v.name} title="Approve" disabled={loading||busy} onClick={()=>void choose(v.caseRef,false,"Overview","APPROVE")}><CheckCircle size={14}/></button><button type="button" className="cg-va-icon-button cg-va-reject-action" aria-label={"Reject "+v.name} title="Reject" disabled={loading||busy} onClick={()=>void choose(v.caseRef,false,"Overview","REJECT")}><XCircle size={14}/></button></>}</div></td></tr>)}</tbody></table>{!reviews.items.length&&<p className="cg-va-empty">No volunteer applications match these filters.</p>}</div>
    <footer className="cg-va-pagination"><small>{reviews.items.length?"Showing "+(offset+1)+" to "+(offset+reviews.items.length)+" entries":"No entries"}</small><div><button type="button" aria-label="Previous page" disabled={offset===0||busy} onClick={()=>setOffset(Math.max(0,offset-25))}><ChevronLeft size={16}/></button><span>{Math.floor(offset/25)+1}</span><button type="button" aria-label="Next page" disabled={!reviews.hasMore||busy} onClick={()=>setOffset(x=>x+25)}><ChevronRight size={16}/></button><small>25 / page</small></div></footer>
   </section></div><aside className="cg-vol-sidebar">
    <section className="cg-vol-side-card"><h3>Volunteer Overview</h3><div className="cg-va-donut-layout"><div className="cg-va-donut" role="img" aria-label={total+" applications, "+activeCount+" active, "+pendingCount+" pending, "+rejectedCount+" rejected"} style={{background:`conic-gradient(#0ca33e 0 ${greenEnd}%,#f9ab13 ${greenEnd}% ${yellowEnd}%,#df3750 ${yellowEnd}% ${redEnd}%,#e5e7eb ${redEnd}% 100%)`}}><div><strong>{total}</strong><small>Total Volunteers</small></div></div><div className="cg-va-legend"><p><span><i style={{background:"#0ca33e"}}/>Active</span><strong>{activeCount}</strong></p><p><span><i style={{background:"#f9ab13"}}/>Pending Verification</span><strong>{pendingCount}</strong></p><p><span><i style={{background:"#df3750"}}/>Rejected</span><strong>{rejectedCount}</strong></p>{total>activeCount+pendingCount+rejectedCount&&<p><span><i style={{background:"#e5e7eb"}}/>Other</span><strong>{total-activeCount-pendingCount-rejectedCount}</strong></p>}</div></div></section>
    <section className="cg-vol-side-card"><h3>Applications by State</h3>{reviews.stateCounts?.length?reviews.stateCounts.map(v=><div className="cg-va-state" key={v.state}><p>{v.state}<strong>{fraction(v.count)}%</strong></p><progress max={Math.max(1,total)} value={v.count}/><small>{v.count} {v.count===1?"applicant":"applicants"}</small></div>):<p>No submitted applications.</p>}</section>
    <section className="cg-vol-side-card"><h3>Quick Actions</h3><div className="cg-va-quick-grid">{canImport&&<><button type="button" onClick={()=>openIntake("SINGLE")}><UserPlus size={20}/>Add Volunteer</button><button type="button" onClick={()=>openIntake("CSV")}><Upload size={20}/>Import Volunteers</button></>}{canExport&&<button type="button" onClick={()=>switchTab("ROSTER")}><Download size={20}/>Download Report</button>}{canRoster&&<button type="button" onClick={()=>switchTab("ROSTER")}><Users size={20}/>Approved Directory</button>}</div></section>
    <section className="cg-vol-side-card"><h3>Recent Applications</h3>{reviews.items.length?reviews.items.slice(0,4).map(v=><button type="button" className="cg-va-recent" key={v.caseRef} onClick={()=>void choose(v.caseRef)}><span>{v.name}<small>{statusLabel(v.status)}</small></span><small>{dateLabel(v.reviewedAt??v.submittedAt)}</small></button>):<p>No applications to display.</p>}</section>
   </aside></div>}
   {detail&&(()=>{
    const name=[detail.source.first_name,detail.source.last_name].filter(x=>typeof x==="string"&&x).join(" "),profile=detail.source.reference_profile&&typeof detail.source.reference_profile==="object"?detail.source.reference_profile as Record<string,unknown>:{};
    const latest=detail.timeline[detail.timeline.length-1],canDecide=detail.canDecide&&detail.status==="SUBMITTED";
    const portrait=detail.files.find(f=>f.classification==="VOLUNTEER_PORTRAIT"),canRead=(file:typeof detail.files[number])=>file.verified&&["SUBMITTED","PENDING_OWNER"].includes(detail.status);
    const fileUrl=(file:string)=>reviewBase+"/"+detail.caseRef+"/files/"+file+"/download";
    const personal=<section className="cg-va-card"><h3><User size={19}/> Personal Information</h3><InfoRows rows={[["Full Name",name],["Date of Birth",dateLabel(detail.source.date_of_birth)],["Gender",detail.source.gender],["Blood Group",detail.source.blood_group],["Mobile Number",detail.source.contact_mobile],["Email Address",detail.source.contact_email],["Address",detail.source.address_text],["State",detail.state],["District",detail.district],["Block / Municipality",profile.blockMunicipality],["Village / Town",detail.source.village],["PIN Code",detail.source.pin_code],["ID Proof",profile.identityType],["Referred By",detail.source.referral_input]]}/><div className="cg-va-registration"><InfoRows rows={[["Registration Date",dateLabel(detail.submittedAt,true)],["Review Status",statusLabel(detail.status)],["Last Activity",dateLabel(latest?.occurredAt,true)]]}/></div></section>;
    const volunteer=<section className="cg-va-card"><h3><UserPlus size={19}/> Volunteer Information</h3><InfoRows rows={[["Volunteer Type","Volunteer (Free)"],["Department",detail.department],["Registration Source",detail.staffCreator?"Admin panel · "+detail.staffCreator:detail.guest?"Website":"Existing applicant account"],["Application ID",detail.applicationNumber],["Volunteer ID",detail.volunteerNumber??"Not issued"],["Verification Status",statusLabel(detail.status)],["Availability",display(detail.source.availability)==="—"?"—":read(display(detail.source.availability))],["Working Location",profile.workingLocation],["Working Days",profile.workingDays],["Education",profile.education],["Occupation",profile.occupation],["Skills",detail.source.skills],["Experience",detail.source.experience],["Reason for Joining",profile.motivation],["Role","Volunteer"]]}/></section>;
    const docs=<section className="cg-va-card"><div className="cg-va-section-head"><h3><FileText size={19}/> Uploaded Documents ({detail.files.length})</h3><div className="cg-va-inline"><span className="cg-vol-status cg-vol-status-verified">{detail.files.filter(f=>f.reviewStatus==="VERIFIED").length}/{detail.files.length} Verified</span>{detailTab==="Overview"&&<button type="button" className="cg-va-link" onClick={()=>setDetailTab("Documents")}>View All</button>}</div></div><div className="cg-vol-doc-grid">{detail.files.length?detail.files.map(file=><article key={file.fileRef} className="cg-vol-document-card"><VolunteerProofPreview url={canRead(file)?fileUrl(file.fileRef):undefined} label={documentLabel(file.classification)} status={file.reviewStatus??"PENDING"}/><div className="cg-va-doc-body"><strong>{documentLabel(file.classification)}</strong><small>{file.verified?"Security scan passed":"Security scan not confirmed"}</small>{file.reviewRemarks&&<p>{file.reviewRemarks}</p>}{canRead(file)&&<a className="cg-va-link" href={fileUrl(file.fileRef)}><Download size={13}/> Download original</a>}{canDecide&&file.verified&&<div className="cg-va-decision-buttons"><button type="button" className="cg-va-approve" disabled={busy} onClick={()=>openDocument(file.fileRef,"VERIFIED")}><CheckCircle size={14}/> Verify</button><button type="button" className="cg-va-reject" disabled={busy} onClick={()=>openDocument(file.fileRef,"REJECTED")}><XCircle size={14}/> Reject</button></div>}</div></article>):<p className="cg-va-empty">No original protected documents found.</p>}</div></section>;
    const workflow=<section className="cg-va-card"><div className="cg-va-section-head"><h3><ClipboardList size={19}/> Approval Workflow</h3>{detailTab==="Overview"&&<button type="button" className="cg-va-link" onClick={()=>setDetailTab("Approval Workflow")}>View All</button>}</div><span className={"cg-vol-status cg-vol-status-"+detail.status.toLowerCase()}>{statusLabel(detail.status)}</span><ol className="cg-va-timeline">{detail.timeline.map((e,i)=><li key={i}><span className="cg-va-timeline-dot">{i===0?<FileText size={15}/>:<CheckCircle size={15}/>}</span><div><strong>{read(e.action)}</strong><small>{dateLabel(e.occurredAt,true)} · {e.reviewer}</small></div></li>)}</ol></section>;
    const notes=<section className="cg-va-card"><h3><FileText size={19}/> Internal Notes</h3>{detail.notes?.length?detail.notes.map((n,i)=><article className="cg-va-note" key={i}><div><strong>{n.author}</strong><small>{dateLabel(n.occurredAt,true)}</small></div><p>{n.note}</p></article>):<p className="cg-va-empty">No internal notes yet.</p>}<div className="cg-va-note-entry"><input aria-label="Add an internal note" placeholder="Add an internal note…" value={noteText} maxLength={500} onChange={e=>setNoteText(e.target.value)}/><button type="button" className="cg-va-blue" disabled={busy||!noteText.trim()} onClick={addNote}>Add</button></div></section>;
    const quick=<section className="cg-va-card"><h3><ShieldCheck size={19}/> Quick Actions</h3>{canDecide?<><p className="cg-va-muted">Independent Foundation review is required.</p><div className="cg-va-decision-buttons"><button type="button" className="cg-va-approve" disabled={busy} onClick={()=>openDecision("APPROVE")}><CheckCircle size={15}/> Approve</button><button type="button" className="cg-va-reject" disabled={busy} onClick={()=>openDecision("REJECT")}><XCircle size={15}/> Reject</button><button type="button" className="cg-va-return" disabled={busy} onClick={()=>openDecision("RETURN")}>↶ Send Back</button></div></>:<p className="cg-va-muted">{detail.status==="PENDING_OWNER"?"Approved; awaiting verified applicant activation.":"No independent decision is currently available."}</p>}<div className="cg-va-decision-buttons"><button type="button" onClick={()=>window.print()}><Printer size={15}/> Print</button>{canIssueCards&&detail.volunteerRef&&<button type="button" onClick={()=>setDetailTab("Generated Documents")}><FileText size={15}/> ID Card PDF</button>}<button type="button" onClick={()=>setDetailTab("Communication")}><Mail size={15}/> Contact</button></div></section>;
    const communication=<section className="cg-va-card"><h3><MessageSquare size={19}/> Communication</h3><p className="cg-va-muted">Contact the volunteer using the recorded contact details. Sending is handled by your device.</p><div className="cg-va-contact">{typeof detail.source.contact_email==="string"&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(detail.source.contact_email)&&<a href={"mailto:"+detail.source.contact_email}><Mail size={16}/> Email</a>}{typeof detail.source.contact_mobile==="string"&&/^\+91[6-9][0-9]{9}$/.test(detail.source.contact_mobile)&&<><a href={"https://wa.me/"+detail.source.contact_mobile.slice(1)} target="_blank" rel="noopener noreferrer"><MessageSquare size={16}/> WhatsApp</a><a href={"sms:"+detail.source.contact_mobile}><Phone size={16}/> SMS</a></>}</div><p className="cg-va-muted">Automated document resend is not available in this workflow.</p></section>;
    const detailTabs=[["Overview",Eye],["Personal Info",User],["Volunteer Details",Users],["Documents",FileText],["Generated Documents",ShieldCheck],["Expenses",ClipboardList],["Communication",MessageSquare],["Approval Workflow",ShieldCheck],["Activity Log",History]] as const;
    return <section className="cg-va-detail" aria-label="Protected original volunteer review details">
     <div className="cg-va-breadcrumb"><button type="button" onClick={closeDetail}><ArrowLeft size={15}/> Back</button><span>Dashboard <ChevronRight size={13}/> Volunteers <ChevronRight size={13}/> Volunteer Details</span><button type="button" className="cg-va-close" onClick={closeDetail}><X size={14}/> Close</button></div>
     <div className="cg-vol-detail-header"><div className="cg-va-profile"><VolunteerProofPreview portrait url={portrait&&canRead(portrait)?fileUrl(portrait.fileRef):undefined} label={name} fallback={initials(name)}/><div className="cg-va-profile-info"><h2>{name||"Volunteer"}</h2><p>Application ID: <strong className="cg-va-app-id">{detail.applicationNumber}</strong> Volunteer ID: <strong className="cg-va-vol-id">{detail.volunteerNumber??"Not issued"}</strong></p><p>Role: <span className="cg-va-role">Volunteer</span></p><p><Phone size={14}/> {display(detail.source.contact_mobile)} <Mail size={14}/> {display(detail.source.contact_email)}</p><p><Calendar size={14}/> {dateLabel(detail.source.date_of_birth)} <User size={14}/> {display(detail.source.gender)}</p><p><MapPin size={14}/> {[detail.district,detail.state,"India"].filter(Boolean).join(", ")}</p></div><div className="cg-va-profile-status"><span className={"cg-vol-status cg-vol-status-"+detail.status.toLowerCase()}>{statusLabel(detail.status)}</span><small>Serve · Support · Create Change</small></div></div><div className={"cg-vol-detail-status cg-va-status-"+detail.status.toLowerCase()}><h3><Clock size={17}/> Current Status</h3><span className={"cg-vol-status cg-vol-status-"+detail.status.toLowerCase()}>{statusLabel(detail.status)}</span><p>{latest?dateLabel(latest.occurredAt,true):dateLabel(detail.submittedAt,true)}</p><p>{detail.status==="SUBMITTED"?"Application is under review.":detail.status==="PENDING_OWNER"?"Applicant activation is pending.":detail.status==="REJECTED"?"Application was rejected.":detail.status==="RETURNED"?"Application returned for correction.":read(detail.status)}</p></div></div>
     <div className="cg-vol-detail-tabs" role="tablist" aria-label="Volunteer details">{detailTabs.filter(([t])=>(t!=="Generated Documents"||canIssueCards)&&(t!=="Expenses"||canReimburse)).map(([t,Icon])=><button type="button" key={t} role="tab" aria-selected={detailTab===t} onClick={()=>setDetailTab(t)}><Icon size={15}/>{t}{t==="Documents"?" ("+detail.files.length+")":""}</button>)}</div>
     {detailTab==="Overview"&&<div className="cg-va-overview"><div className="cg-va-overview-main"><div className="cg-va-overview-pair">{personal}{volunteer}</div>{docs}{canIssueCards&&(detail.volunteerRef?<VolunteerCardManager volunteerRef={detail.volunteerRef}/>:<section className="cg-va-card"><h3><FileText size={19}/> Generated Documents</h3><p className="cg-va-empty">Official volunteer documents are available after activation.</p></section>)}</div><aside className="cg-va-overview-aside">{quick}{communication}{workflow}{notes}</aside></div>}
     {detailTab==="Personal Info"&&personal}{detailTab==="Volunteer Details"&&volunteer}{detailTab==="Documents"&&docs}
     {detailTab==="Generated Documents"&&canIssueCards&&(detail.volunteerRef?<VolunteerCardManager volunteerRef={detail.volunteerRef}/>:<section className="cg-va-card"><h3><FileText size={19}/> Generated Documents</h3><p className="cg-va-empty">Official volunteer documents are available after activation.</p></section>)}
     {detailTab==="Expenses"&&canReimburse&&(detail.volunteerRef?<VolunteerReimbursementPanel volunteerRef={detail.volunteerRef} onClose={()=>setDetailTab("Overview")}/>:<section className="cg-va-card"><h3>Expenses &amp; Reimbursements</h3><p className="cg-va-empty">Reimbursement is available for eligible activated volunteers.</p></section>)}
     {detailTab==="Communication"&&communication}{detailTab==="Approval Workflow"&&<div className="cg-va-overview-pair">{workflow}{notes}{canDecide&&quick}</div>}{detailTab==="Activity Log"&&<section className="cg-va-card"><h3><History size={19}/> Activity Log</h3><ol className="cg-va-timeline">{detail.timeline.map((e,i)=><li key={i}><span className="cg-va-timeline-dot"><History size={15}/></span><div><strong>{read(e.action)}</strong><small>{e.reviewer} · {dateLabel(e.occurredAt,true)}</small></div></li>)}</ol></section>}
     {decisionOpen&&canDecide&&<div className="cg-vol-modal-backdrop"><section className="cg-vol-modal" role="dialog" aria-modal="true" aria-label="Confirm volunteer decision"><header><h2>{action==="APPROVE"?"Approve Volunteer":action==="REJECT"?"Reject Application":"Return for Correction"}</h2><button type="button" aria-label="Close" disabled={busy} onClick={()=>{setDecisionOpen(false);setPassword("");}}><X size={17}/></button></header><label>Reviewer remarks<textarea value={remarks} maxLength={500} onChange={e=>{setRemarks(e.target.value);pending.current=null;}}/></label><label>Current Foundation password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><p className="cg-va-muted">Approval records an independent decision. The verified applicant must still activate their volunteer record.</p>{error&&<p role="alert" className="cg04-error">{error}</p>}<div className="cg-va-modal-footer"><button type="button" disabled={busy} onClick={()=>{setDecisionOpen(false);setPassword("");}}>Cancel</button><button type="button" className={action==="REJECT"?"cg-va-reject":action==="RETURN"?"cg-va-return":"cg-va-approve"} disabled={busy||password.length<8||(action!=="APPROVE"&&remarks.trim().length<3)} onClick={decide}>Confirm {read(action)}</button></div></section></div>}
     {documentReview&&canDecide&&<div className="cg-vol-modal-backdrop"><section className="cg-vol-modal" role="dialog" aria-modal="true" aria-label="Confirm document review"><header><h2>{documentReview.verdict==="VERIFIED"?"Verify Document":"Reject Document"}</h2><button type="button" aria-label="Close" disabled={busy} onClick={()=>{setDocumentReview(null);setPassword("");}}><X size={17}/></button></header><label>Document remarks<textarea value={docRemarks} maxLength={500} onChange={e=>setDocRemarks(e.target.value)}/></label><label>Current Foundation password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>{error&&<p role="alert" className="cg04-error">{error}</p>}<div className="cg-va-modal-footer"><button type="button" disabled={busy} onClick={()=>{setDocumentReview(null);setPassword("");}}>Cancel</button><button type="button" className={documentReview.verdict==="VERIFIED"?"cg-va-approve":"cg-va-reject"} disabled={busy||password.length<8||(documentReview.verdict==="REJECTED"&&docRemarks.trim().length<3)} onClick={()=>updateDocument(documentReview.file,documentReview.verdict)}>Confirm</button></div></section></div>}
    </section>;
   })()}
  </>}
  {tab==="ROSTER"&&canRoster&&canImport&&<div className="cg-va-inline"><button type="button" className="cg04-primary" onClick={()=>openIntake("SINGLE")}><UserPlus size={15}/> Add Volunteer</button><button type="button" onClick={()=>openIntake("CSV")}><Upload size={15}/> Import Volunteers</button></div>}
  {tab==="ROSTER"&&canRoster&&!loading&&roster&&<>
   <div className="cg04-buttons"><strong>Approved volunteers: {roster.overview.total}</strong><span>Active: {roster.overview.active}</span><span>Inactive: {roster.overview.inactive}</span><span>Suspended: {roster.overview.suspended}</span>
    {canExport&&<button type="button" disabled={busy} onClick={exportRoster}>Export permitted CSV</button>}</div>
   {!roster.items.length&&<p>No approved volunteers match your current permitted scope.</p>}
   <div className="cg04-review-details">{roster.items.map(row=><article className="cg04-panel" key={row.ref}>
    <strong>{row.volunteerNumber} · {row.name}</strong><p>{row.department}{row.branch?" · "+row.branch:""} · {read(row.status)}</p>
    <p>{read(row.availability)} · {row.city}, {row.district}</p>
    <p>Joined: {row.joinedOn}</p><div>Login: <PortalLoginToggle kind="volunteers" caseRef={row.reviewCaseRef} name={row.name} initialEnabled={row.loginConfigured} canManage={canReview}/></div><p>Contact: {row.mobile}{row.email?" · "+row.email:""}</p><p>Skills: {row.skills.join(", ")||"None recorded"}</p>
    {canIssueCards&&<VolunteerCardManager volunteerRef={row.ref}/>}
    {canReimburse&&<button type="button" disabled={busy} onClick={()=>setReimbursementRef(v=>v===row.ref?null:row.ref)}>
     {reimbursementRef===row.ref?"Close reimbursement":"New reimbursement (U42)"}</button>}
    {canReimburse&&reimbursementRef===row.ref&&<VolunteerReimbursementPanel volunteerRef={row.ref} onClose={()=>setReimbursementRef(null)}/>}

   </article>)}</div>
   <div className="cg04-buttons">{offset>0&&<button type="button" onClick={()=>setOffset(Math.max(0,offset-25))}>Previous volunteers</button>}
    {roster.hasMore&&<button type="button" onClick={()=>setOffset(x=>x+25)}>More volunteers</button>}</div>
  </>}
   {intakeOpen&&canImport&&<div className="cg-vol-modal-backdrop"><section className="cg-vol-modal" role="dialog" aria-modal="true" aria-label="Volunteer staff intake"><header><div><h2>{intakeMode==="SINGLE"?"Add Volunteer":"Import Volunteers"}</h2><p>{intakeMode==="SINGLE"?"Create a pending volunteer application for independent review.":"Import unverified candidates for independent registration."}</p></div><button type="button" className="cg-va-icon-button" aria-label="Close" disabled={intakeBusy} onClick={()=>setIntakeOpen(false)}><X size={18}/></button></header>{intakeMode==="SINGLE"?<VolunteerStaffRegistration onBusyChange={setIntakeBusy} onCancel={()=>setIntakeOpen(false)} onSaved={(number)=>{setIntakeOpen(false);setNotice("Volunteer application "+number+" submitted for review.");switchTab("REVIEW");void refresh();}}/>:<VolunteerStaffIntake initialMode="CSV"/>}</section></div>}
 </section>;
}
