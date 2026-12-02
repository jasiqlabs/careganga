"use client";
import {useCallback,useEffect,useRef,useState,type FormEvent} from "react";
import Link from "next/link";
import {ClipboardList,Clock,CheckCircle2,XCircle,Users,Hourglass,Search,RefreshCw,Eye,Download,Filter} from "lucide-react";
import {ProposalWorkspace} from "./proposal-workspace";
import {OperationalReviewsPanel} from "./operational-reviews-panel";
import "./registration-inbox.css";

type Kind="Member"|"Volunteer";
type SourceRow={caseRef:string;reference:string;applicationNumber:string;name:string;mobile?:string;status:string;revision:number;submittedAt:string;plan?:string;category?:string;paymentStatus?:string;feeMinor?:string;department?:string;canDecide:boolean};
type Row=SourceRow&{kind:Kind};
type Summary={total:number;pending:number;underReview:number;approved:number;rejected:number;returned:number;today:number;decisionCount:number;decisionHours:number};
type Page={items:SourceRow[];hasMore:boolean;registrationSummary:Summary};
type Filters={q:string;kind:string;status:string;category:string;payment:string;from:string;to:string};
const empty=():Filters=>({q:"",kind:"ALL",status:"ALL",category:"ALL",payment:"ALL",from:"",to:""});
const sources=[{kind:"Member" as const,url:"/api/membership/reviews",href:"/admin/membership/reviews"},{kind:"Volunteer" as const,url:"/api/volunteers/reviews",href:"/admin/volunteers"}];
const statusLabel=(s:string)=>({APPROVED:"Approved",SUBMITTED:"Pending Review",IN_REVIEW:"Under Review",PENDING_OWNER:"Approved · activation pending",OWNER_COMPLETED:"Approved",FINAL_APPROVED:"Approved · activation pending",REJECTED:"Rejected",RETURNED:"Returned for correction",OWNER_BLOCKED:"Activation blocked",OWNER_FAILED_RETRYABLE:"Activation needs retry"} as Record<string,string>)[s]??s.replaceAll("_"," ");
const paymentLabel=(s?:string)=>({NOT_DUE:"Free",VERIFIED:"Paid",GATEWAY_CAPTURED:"Paid · reconciliation pending",PENDING:"Pending",AWAITING_BANK_VERIFICATION:"Bank verification pending",REFUNDED:"Refunded",REFUND_PENDING:"Refund pending",REFUND_AWAITING_BANK_VERIFICATION:"Refund verification pending"} as Record<string,string>)[s??""]??"—";
const dateLabel=(s:string)=>Number.isFinite(Date.parse(s))?new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"}).format(new Date(s)):"—";
const amount=(minor?:string)=>minor&&/^\d{1,15}$/.test(minor)?new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(Number(minor)/100):"—";
const csv=(v:string)=>'"'+(/^[=+\-@\t\r]/.test(v)?"'"+v:v).replaceAll('"','""')+'"';
const zero:Summary={total:0,pending:0,underReview:0,approved:0,rejected:0,returned:0,today:0,decisionCount:0,decisionHours:0};
function matchesStatus(s:string,f:string){return f==="ALL"||f==="APPROVED"&&["PENDING_OWNER","FINAL_APPROVED","OWNER_COMPLETED"].includes(s)||s===f;}
export function RegistrationInbox({canMember,canVolunteer,canAccess,canProjects=false,canVisits=false,mayConfigure,mayPropose,mayReview}:{canMember:boolean;canVolunteer:boolean;canAccess:boolean;canProjects?:boolean;canVisits?:boolean;mayConfigure:boolean;mayPropose:boolean;mayReview:boolean}){
 const [tabMode,setTabMode]=useState<"REG"|"ACCESS"|"OPS">("REG"),[draft,setDraft]=useState<Filters>(empty),[filters,setFilters]=useState<Filters>(empty),[hide,setHide]=useState(false);
 const [rows,setRows]=useState<Row[]>([]),[summary,setSummary]=useState<Partial<Record<Kind,Summary>>>({}),[more,setMore]=useState<Partial<Record<Kind,number>>>({});
 const [errors,setErrors]=useState<string[]>([]),[loading,setLoading]=useState(true),[epoch,setEpoch]=useState(0),[selected,setSelected]=useState<string[]>([]);
 const [bulkAction,setBulkAction]=useState<"APPROVE"|"REJECT"|null>(null),[bulkRemarks,setBulkRemarks]=useState(""),[bulkPassword,setBulkPassword]=useState(""),[bulkBusy,setBulkBusy]=useState(false),[bulkNotice,setBulkNotice]=useState("");
 const sequence=useRef(0),lock=useRef(false),bulkKeys=useRef<Record<string,string>>({});
 const allowed=sources.filter(s=>s.kind==="Member"?canMember:canVolunteer);
 const load=useCallback(async(append:boolean,offsets:Partial<Record<Kind,number>>={})=>{
  const n=++sequence.current;setLoading(true);lock.current=true;setErrors([]);if(!append){setRows([]);setSummary({});setMore({});setSelected([]);}
  const permitted=sources.filter(s=>s.kind==="Member"?canMember:canVolunteer);
  const results=await Promise.all(permitted.filter(s=>(!append||offsets[s.kind]!==undefined)).map(async s=>{
   const offset=append?offsets[s.kind]??0:0;
   try{
    const p=new URLSearchParams({offset:String(offset),q:filters.q});
    // Filter by authoritative API status; approved includes the owner activation stage.
    if(filters.status!=="ALL")p.set("status",filters.status);
    if(s.kind==="Member"){if(filters.from)p.set("submittedFrom",filters.from);if(filters.to)p.set("submittedTo",filters.to);if(filters.category!=="ALL")p.set("category",filters.category);if(filters.payment!=="ALL")p.set("payment",filters.payment);}
    else {if(filters.from)p.set("appliedFrom",filters.from);if(filters.to)p.set("appliedTo",filters.to);}
    // Keep unfiltered source totals independent of the selected registration type.
    const r=await fetch(s.url+"?"+p,{cache:"no-store",signal:AbortSignal.timeout(18000)});
    if(r.status===401){window.location.assign("/admin/login");throw Error("Sign in again.");}
    if(!r.ok)throw Error(r.status===403?"Current review permission is unavailable.":"Could not load applications.");
    const data=await r.json() as Page;
    if(!Array.isArray(data.items)||!data.registrationSummary||typeof data.hasMore!=="boolean")throw Error("Application response could not be verified.");
    return {kind:s.kind,data,offset,error:""};
   }catch(e){return {kind:s.kind,data:null,offset,error:s.kind+": "+(e instanceof Error?e.message:"Applications unavailable.")};}
  }));
  if(n!==sequence.current)return;
  setErrors(results.filter(x=>x.error).map(x=>x.error));
  setSummary(prev=>{const next={...prev};for(const x of results){if(x.data)next[x.kind]=x.data.registrationSummary;else delete next[x.kind];}return next;});
  setMore(prev=>{const next={...prev};for(const x of results){if(x.data?.hasMore)next[x.kind]=x.offset+25;else if(x.data)delete next[x.kind];else if(!append)delete next[x.kind];}return next;});
  setRows(prev=>{const next=new Map((append?prev:[]).map(r=>[r.kind+":"+r.caseRef,r]));for(const x of results){if(!x.data){for(const [k,r] of next)if(r.kind===x.kind)next.delete(k);continue;}for(const r of x.data.items)next.set(x.kind+":"+r.caseRef,{...r,kind:x.kind});}return [...next.values()].sort((a,b)=>Date.parse(b.submittedAt)-Date.parse(a.submittedAt)||a.caseRef.localeCompare(b.caseRef));});
  setLoading(false);lock.current=false;
 },[canMember,canVolunteer,filters]);
 useEffect(()=>{void load(false);return()=>{sequence.current++;lock.current=false;};},[load,epoch]);
 useEffect(()=>{const visibility=()=>{if(document.visibilityState==="hidden"){sequence.current++;lock.current=false;setRows([]);setSummary({});setMore({});setSelected([]);setLoading(true);}else setEpoch(v=>v+1);};document.addEventListener("visibilitychange",visibility);return()=>document.removeEventListener("visibilitychange",visibility);},[]);
 const visible=rows.filter(r=>(filters.kind==="ALL"||r.kind===filters.kind)&&matchesStatus(r.status,filters.status)&&(r.kind==="Member"||(filters.kind==="Volunteer"||filters.category==="ALL")&&(filters.payment==="ALL"||filters.payment==="NOT_DUE")));
 const totals=Object.values(summary).reduce((a,b)=>{if(b)for(const k of Object.keys(zero) as (keyof Summary)[])a[k]+=b[k];return a;},{...zero});
 const complete=allowed.every(s=>summary[s.kind]!==undefined);
 const shown=(v:number)=>complete?String(v):"—";
 const apply=(e:FormEvent)=>{e.preventDefault();setFilters({...draft,q:draft.q.trim(),...(draft.kind==="Volunteer"?{category:"ALL"}:{})});};
 const tab=(status:string)=>{setDraft(x=>({...x,status}));setFilters(x=>({...x,status}));};
 const selectedVisible=visible.filter(r=>selected.includes(r.kind+":"+r.caseRef));
 const selectedPending=selectedVisible.filter(r=>r.canDecide&&r.status==="SUBMITTED");
 const runBulk=async(e:FormEvent)=>{e.preventDefault();if(!bulkAction||bulkBusy||!selectedPending.length||bulkPassword.length<8||(bulkAction==="REJECT"&&bulkRemarks.trim().length<3))return;
  setBulkBusy(true);setBulkNotice("");let confirmed=0;const failed:string[]=[];
  for(const r of selectedPending){
   const k=r.kind+":"+r.caseRef+":"+r.revision+":"+bulkAction;
   const url=(r.kind==="Member"?"/api/membership/reviews/":"/api/volunteers/reviews/")+encodeURIComponent(r.caseRef)+"/decide";
   try{
    const res=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",signal:AbortSignal.timeout(15000),body:JSON.stringify({requestKey:bulkKeys.current[k]??(bulkKeys.current[k]=crypto.randomUUID()),expectedRevision:r.revision,action:bulkAction,remarks:bulkAction==="APPROVE"?"":bulkRemarks.trim(),currentPassword:bulkPassword})});
    if(res.status===401){window.location.assign("/admin/login");return;}
    if(!res.ok)throw Error();
    confirmed++;delete bulkKeys.current[k];
   }catch{failed.push(r.applicationNumber);}
  }
  setBulkPassword("");setBulkRemarks("");setBulkAction(null);setSelected([]);setBulkBusy(false);setEpoch(x=>x+1);
  setBulkNotice(confirmed+" application "+(bulkAction==="APPROVE"?"approval":"rejection")+" decision(s) confirmed."+(failed.length?" Not confirmed: "+failed.join(", ")+". Review individual cases before retrying.":""));
 };
 const exportRows=()=>{const entries=selectedVisible.length?selectedVisible:visible;const lines=[["Application ID","Case Reference","Applicant","Contact","Type","Membership","Payment","Status","Applied on"],...entries.map(r=>[r.applicationNumber,r.reference,r.name,r.mobile??"",r.kind,r.plan??"Volunteer (Free)",r.kind==="Member"?paymentLabel(r.paymentStatus):"Free",statusLabel(r.status),dateLabel(r.submittedAt)])];const url=URL.createObjectURL(new Blob([lines.map(r=>r.map(csv).join(",")).join("\n")],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="careganga-registration-applications.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 const stats=[{label:"Total Applications",value:shown(totals.total),icon:ClipboardList,tone:"blue"},{label:"Pending Approval",value:shown(totals.pending+totals.underReview),icon:Clock,tone:"amber"},{label:"Approved",value:shown(totals.approved),icon:CheckCircle2,tone:"green"},{label:"Rejected",value:shown(totals.rejected),icon:XCircle,tone:"red"},{label:"Today's Registrations",value:shown(totals.today),icon:Users,tone:"teal"},{label:"Avg. Approval Time",value:complete&&totals.decisionCount?(totals.decisionHours/totals.decisionCount).toFixed(1)+" hrs":"—",icon:Hourglass,tone:"purple"}];
 if(!canMember&&!canVolunteer){if(canProjects||canVisits)return <section className="cg-reg-inbox"><header className="cg-reg-title"><div><h1>Approval Inbox</h1><p>Complete Command Center &amp; Control Panel</p></div></header><nav className="cg-reg-tabs" aria-label="Approval workspaces">{canAccess&&<button type="button" aria-pressed={tabMode!=="OPS"} onClick={()=>setTabMode("ACCESS")}>Staff access approvals</button>}<button type="button" aria-pressed={tabMode==="OPS"} onClick={()=>setTabMode("OPS")}>Projects &amp; Field Visits</button></nav>{tabMode==="OPS"||!canAccess?<OperationalReviewsPanel canProjects={canProjects} canVisits={canVisits}/>:<ProposalWorkspace mayConfigure={mayConfigure} mayPropose={mayPropose} mayReview={mayReview}/>}</section>;return <ProposalWorkspace mayConfigure={mayConfigure} mayPropose={mayPropose} mayReview={mayReview}/>;}
 return <section className="cg-reg-inbox">
  <header className="cg-reg-title"><div><h1>Registration &amp; Approval</h1><p>Complete Command Center &amp; Control Panel</p></div><button type="button" onClick={()=>setEpoch(x=>x+1)} disabled={loading}><RefreshCw size={16}/> Refresh</button></header>
  {(canAccess||canProjects||canVisits)&&<nav className="cg-reg-tabs" aria-label="Approval workspaces"><button type="button" aria-pressed={tabMode==="REG"} onClick={()=>setTabMode("REG")}>Registration applications</button>{canAccess&&<button type="button" aria-pressed={tabMode==="ACCESS"} onClick={()=>setTabMode("ACCESS")}>Staff access approvals</button>}{(canProjects||canVisits)&&<button type="button" aria-pressed={tabMode==="OPS"} onClick={()=>setTabMode("OPS")}>Projects &amp; Field Visits</button>}</nav>}
  {tabMode==="ACCESS"&&canAccess?<ProposalWorkspace mayConfigure={mayConfigure} mayPropose={mayPropose} mayReview={mayReview}/>:tabMode==="OPS"&&(canProjects||canVisits)?<OperationalReviewsPanel canProjects={canProjects} canVisits={canVisits}/>:<>
  <div className="cg-reg-stats">{stats.map(({label,value,icon:Icon,tone})=><article key={label}><span className={"cg-reg-icon "+tone}><Icon size={21}/></span><div><small>{label}</small><strong>{value}</strong></div></article>)}</div>
  {errors.map(e=><p key={e} role="alert" className="cg-reg-error">{e} <button type="button" onClick={()=>setEpoch(x=>x+1)}>Retry</button></p>)}
  <div className="cg-reg-columns"><div className="cg-reg-main">
   <section className="cg-reg-card"><header><h2><Filter size={16}/> Advanced Search &amp; Filters</h2><button type="button" onClick={()=>setHide(x=>!x)} aria-expanded={!hide}>{hide?"Show":"Hide"} Filters</button></header>
   {!hide&&<form onSubmit={apply}><div className="cg-reg-filters">
    <label>Search Keyword<input value={draft.q} maxLength={80} placeholder="Name, mobile, email, application ID" onChange={e=>setDraft(x=>({...x,q:e.target.value}))}/></label>
    <label>Registration Type<select value={draft.kind} onChange={e=>setDraft(x=>({...x,kind:e.target.value,...(e.target.value==="Volunteer"?{category:"ALL"}:{})}))}><option value="ALL">All Types</option>{allowed.map(s=><option key={s.kind}>{s.kind}</option>)}</select></label>
    <label>Membership Type<select value={draft.category} onChange={e=>setDraft(x=>({...x,category:e.target.value}))} disabled={!canMember||draft.kind==="Volunteer"}><option value="ALL">All Membership Types</option>{["ANNUAL","LIFETIME","HONORARY","STUDENT","OTHER"].map(s=><option key={s} value={s}>{s[0]+s.slice(1).toLowerCase()}</option>)}</select></label>
    <label>Payment Status<select value={draft.payment} onChange={e=>setDraft(x=>({...x,payment:e.target.value}))}><option value="ALL">All Status</option>{["NOT_DUE","PENDING","GATEWAY_CAPTURED","VERIFIED","AWAITING_BANK_VERIFICATION","REFUNDED","REFUND_PENDING","REFUND_AWAITING_BANK_VERIFICATION"].map(s=><option key={s} value={s}>{paymentLabel(s)}</option>)}</select></label>
    <label>Application Status<select value={draft.status} onChange={e=>setDraft(x=>({...x,status:e.target.value}))}><option value="ALL">All Status</option>{["SUBMITTED","IN_REVIEW","APPROVED","REJECTED","RETURNED"].map(s=><option key={s} value={s}>{statusLabel(s)}</option>)}</select></label>
    <label>Applied From<input type="date" value={draft.from} max={draft.to||undefined} onChange={e=>setDraft(x=>({...x,from:e.target.value}))}/></label><label>Applied To<input type="date" value={draft.to} min={draft.from||undefined} onChange={e=>setDraft(x=>({...x,to:e.target.value}))}/></label>
   </div><div className="cg-reg-actions"><button type="button" onClick={()=>{setDraft(empty());setFilters(empty());}}>Reset</button><button className="cg-reg-primary" disabled={loading}><Search size={15}/> Apply Filters</button></div></form>}</section>
   {bulkNotice&&<p role="status" className="cg-reg-notice">{bulkNotice}</p>}
   <section className="cg-reg-card"><header className="cg-reg-list-header"><div className="cg-reg-tabs" aria-label="Filter applications">{[["ALL","All Applications",totals.total],["SUBMITTED","Pending Review",totals.pending],["IN_REVIEW","Under Review",totals.underReview],["APPROVED","Approved",totals.approved],["REJECTED","Rejected",totals.rejected],["RETURNED","Returned",totals.returned]].map(([s,l,n])=><button type="button" key={s} aria-pressed={filters.status===s} onClick={()=>tab(String(s))}>{l} ({shown(Number(n))})</button>)}</div><div className="cg-reg-toolbar-actions">{selectedPending.length>0&&<><button type="button" disabled={loading||bulkBusy} onClick={()=>{setBulkAction("APPROVE");setBulkRemarks("");setBulkPassword("");}}><CheckCircle2 size={15}/> Approve Selected ({selectedPending.length})</button><button type="button" disabled={loading||bulkBusy} onClick={()=>{setBulkAction("REJECT");setBulkRemarks("");setBulkPassword("");}}><XCircle size={15}/> Reject Selected ({selectedPending.length})</button></>}<button type="button" disabled={!visible.length||loading||bulkBusy} onClick={exportRows}><Download size={15}/> Export {selectedVisible.length?"selected":"loaded"}</button></div></header>
   {bulkAction&&selectedPending.length>0&&<form className="cg-reg-bulk-box" onSubmit={e=>void runBulk(e)}><h3>{bulkAction==="APPROVE"?"Approve":"Reject"} {selectedPending.length} selected pending application(s)</h3>{bulkAction==="REJECT"&&<label>Rejection reason *<input required minLength={3} maxLength={500} value={bulkRemarks} onChange={e=>setBulkRemarks(e.target.value)} placeholder="Enter rejection reason" disabled={bulkBusy}/></label>}<label>Confirm current Foundation password *<input type="password" required minLength={8} autoComplete="current-password" value={bulkPassword} onChange={e=>setBulkPassword(e.target.value)} disabled={bulkBusy}/></label><div className="cg-reg-actions"><button type="button" disabled={bulkBusy} onClick={()=>{setBulkAction(null);setBulkPassword("");setBulkRemarks("");}}>Cancel</button><button type="submit" className="cg-reg-primary" disabled={bulkBusy||bulkPassword.length<8||(bulkAction==="REJECT"&&bulkRemarks.trim().length<3)}>{bulkBusy?"Processing…":bulkAction==="APPROVE"?"Confirm Bulk Approval":"Confirm Bulk Rejection"}</button></div></form>}
   <div className="cg-reg-table-wrap"><table><thead><tr><th><input aria-label="Select loaded applications" type="checkbox" checked={visible.length>0&&visible.every(r=>selected.includes(r.kind+":"+r.caseRef))} onChange={e=>setSelected(e.target.checked?visible.map(r=>r.kind+":"+r.caseRef):[])}/></th>{["Application ID","Applicant Details","Type","Membership","Payment","Status","Applied On","Actions"].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{visible.map(r=>{const key=r.kind+":"+r.caseRef;return <tr key={key}><td><input aria-label={"Select "+r.name} type="checkbox" checked={selected.includes(key)} onChange={e=>setSelected(x=>e.target.checked?[...x,key]:x.filter(k=>k!==key))}/></td><td><Link href={sources.find(s=>s.kind===r.kind)!.href+"?case="+encodeURIComponent(r.caseRef)}>{r.applicationNumber}</Link></td><td><div className="cg-reg-person"><span>{r.name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join("").toUpperCase()}</span><div><b>{r.name}</b><small>{r.mobile??"—"}</small></div></div></td><td><span className={"cg-reg-tag "+(r.kind==="Member"?"blue":"green")}>{r.kind}</span></td><td>{r.plan??"Volunteer (Free)"}</td><td>{r.kind==="Volunteer"?"₹0":amount(r.feeMinor)}<small>{r.kind==="Volunteer"?"Free":paymentLabel(r.paymentStatus)}</small></td><td><span className={"cg-reg-tag "+(["OWNER_COMPLETED","PENDING_OWNER","FINAL_APPROVED"].includes(r.status)?"green":r.status==="REJECTED"?"red":"amber")}>{statusLabel(r.status)}</span></td><td>{dateLabel(r.submittedAt)}</td><td><Link className="cg-reg-view" href={sources.find(s=>s.kind===r.kind)!.href+"?case="+encodeURIComponent(r.caseRef)} aria-label={"Review "+r.name}><Eye size={16}/> {r.canDecide?"Review":"View"}</Link></td></tr>})}</tbody></table></div>
   {!visible.length&&<p className="cg-reg-empty">{loading?"Loading applications…":errors.length?"Some application records could not be verified.":"No applications match these filters."}</p>}
   <footer className="cg-reg-actions"><span>{visible.length} loaded applications</span>{Object.keys(more).length>0&&<button type="button" disabled={loading} onClick={()=>{if(!lock.current)void load(true,more);}}>Load more applications</button>}</footer></section>
  </div><aside className="cg-reg-side">
   <section className="cg-reg-card"><h2>Approval Workflow Overview</h2><div className="cg-reg-flow">{[["Submitted",totals.total,"blue"],["In Review",totals.pending+totals.underReview,"amber"],["Approved",totals.approved,"green"],["Rejected",totals.rejected,"red"]].map(([l,n,t],i)=><div className={String(t)} key={l}><b>{i+1}</b><small>{l}</small><strong>{shown(Number(n))}</strong></div>)}</div></section>
   <section className="cg-reg-card"><h2>Registration Type Breakdown</h2>{complete&&totals.total>0?<div className="cg-reg-breakdown"><div role="img" aria-label={totals.total+" total applications"} className="cg-reg-donut" style={{background:"conic-gradient(#1768d5 0 "+((summary.Member?.total??0)/totals.total*100)+"%, #079647 0)"}}><span><b>{totals.total}</b><small>Total</small></span></div><div>{allowed.map(s=><p key={s.kind}><b>{s.kind}s</b> {summary[s.kind]?.total??0}</p>)}</div></div>:<p>{complete?"No applications":"Totals unavailable"}</p>}</section>
   <section className="cg-reg-card"><h2>Quick Actions</h2><div className="cg-reg-quick">{allowed.map(s=><Link key={s.kind} href={s.href}>Open {s.kind.toLowerCase()} review queue</Link>)}<button type="button" onClick={exportRows} disabled={!visible.length||loading}><Download size={16}/> Download loaded report</button></div></section>
   <section className="cg-reg-card"><h2>Recent Applications</h2>{rows.slice(0,5).map(r=><div className="cg-reg-recent" key={r.kind+r.caseRef}><b>{r.name}</b><small>{r.kind} · {statusLabel(r.status)} · {dateLabel(r.submittedAt)}</small></div>)}{!rows.length&&<p>No verified applications loaded.</p>}</section>
  </aside></div></>}
 </section>;
}
