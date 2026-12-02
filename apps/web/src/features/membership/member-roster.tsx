"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import type {CG04RosterPage,CG04RosterExport,CG04ReviewPage} from "@careganga/api-contracts";
import styles from "./members-reference.module.css";
import programStyles from "./membership-program.module.css";
import {Users,Crown,Clock,Search,RotateCcw,Download,Eye,FileText,ChevronLeft,ChevronRight} from "lucide-react";
import {PortalLoginToggle} from "../../shared/portal-login-toggle";
import {MemberReviewPanel} from "./member-review-panel";
import {MemberDocumentManager} from "./member-document-manager";
const categories={ALL:"All tiers",ANNUAL:"Annual",LIFETIME:"Lifetime",HONORARY:"Honorary",STUDENT:"Student",OTHER:"Other"};
const statuses={ALL:"All statuses",PENDING:"Pending",ACTIVE:"Active",EXPIRED:"Expired",SUSPENDED:"Suspended",CANCELLED:"Cancelled"};
const human=(v:string)=>v.replaceAll("_"," ").toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase());
type Filter={plan:string;expiry:string;q:string;status:string;category:string;feeClass:string;joinedFrom:string;joinedTo:string;branch:string;state:string};
const initial=():Filter=>({plan:"",expiry:"ALL",q:"",status:"ALL",category:"ALL",feeClass:"ALL",joinedFrom:"",joinedTo:"",branch:"",state:""});
async function request<T>(url:string):Promise<T>{
 const r=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(12000)});
 const data=await r.json().catch(()=>null);
 if(!r.ok||data===null)throw Object.assign(new Error(typeof data?.message==="string"?data.message:"Membership roster could not be confirmed."),{status:r.status});
 return data as T;
}
export function MemberRoster({canExport=false,canIssueDocs=false,canReview=false,onOverview,program=false,planNames=[]}:{canExport?:boolean;canIssueDocs?:boolean;canReview?:boolean;program?:boolean;planNames?:string[];onOverview?:(value:CG04RosterPage["overview"]|null)=>void}){
 const [draft,setDraft]=useState<Filter>(initial),[filter,setFilter]=useState<Filter>(initial),[cursor,setCursor]=useState(""),[history,setHistory]=useState<{cursor:string;pendingOffset:number;memberDone:boolean;pendingDone:boolean}[]>([]);
 const [page,setPage]=useState<CG04RosterPage|null>(null),[selectedRef,setSelectedRef]=useState<string|null>(null),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState(""),[epoch,setEpoch]=useState(0);
 const seq=useRef(0),detailAnchor=useRef<HTMLDivElement>(null);
 const [showFilters,setShowFilters]=useState(true);
 const [reviewTab,setReviewTab]=useState<"OVERVIEW"|"GENERATED">("OVERVIEW");
 const [pendingPage,setPendingPage]=useState<CG04ReviewPage|null>(null),[pendingOffset,setPendingOffset]=useState(0),[memberDone,setMemberDone]=useState(false),[pendingDone,setPendingDone]=useState(false),[pendingError,setPendingError]=useState(false),[pendingLoading,setPendingLoading]=useState(false),[reviewRef,setReviewRef]=useState<string|null>(null);
 useEffect(()=>{if(program&&(reviewRef||selectedRef))detailAnchor.current?.scrollIntoView({block:"start"});},[program,reviewRef,selectedRef]);
 const pendingCount=canReview?pendingPage?.overview.pending??null:0;
 const includesPending=canReview&&["ALL","PENDING"].includes(filter.status)&&filter.expiry==="ALL";
 const includesMembers=filter.status!=="PENDING";
 useEffect(()=>{if(!canReview){setPendingPage(null);return;}let active=true;setPendingLoading(true);setPendingPage(null);setPendingError(false);
  const params=new URLSearchParams({status:"PENDING",offset:String(includesPending&&!pendingDone?pendingOffset:0),q:filter.q,category:filter.category,feeClass:filter.feeClass,submittedFrom:filter.joinedFrom,submittedTo:filter.joinedTo,branch:filter.branch,state:filter.state,...(program?{plan:filter.plan}:{})});
  void request<CG04ReviewPage>("/api/membership/reviews?"+params).then(p=>{if(active&&document.visibilityState==="visible")setPendingPage(p);}).catch(()=>{if(active)setPendingError(true);}).finally(()=>{if(active)setPendingLoading(false);});
  return()=>{active=false;};
 },[canReview,filter,pendingOffset,pendingDone,includesPending,epoch,program]);
 const resetPaging=()=>{setHistory([]);setCursor("");setPendingOffset(0);setMemberDone(false);setPendingDone(false);};
 useEffect(()=>{
  const n=++seq.current;setPage(null);setLoading(true);setError("");
  const {plan,expiry,...existingFilter}=filter;
  const params=new URLSearchParams({...existingFilter,...(program?{plan,expiry}:{}),status:includesMembers?filter.status:"ALL",cursor:includesMembers&&!memberDone?cursor:""});
  void request<CG04RosterPage>("/api/membership/members?"+params).then(p=>{if(n===seq.current&&document.visibilityState==="visible")setPage(p);}).catch(e=>{if(n===seq.current){setError(e.message);if(e.status===401)window.location.assign("/admin/login");}}).finally(()=>{if(n===seq.current)setLoading(false);});
  return()=>{seq.current++;};
 },[filter,cursor,epoch,includesMembers,memberDone,program]);
 useEffect(()=>{const changed=()=>{if(document.visibilityState!=="visible"){seq.current++;setPage(null);setPendingPage(null);setSelectedRef(null);setReviewRef(null);setReviewTab("OVERVIEW");setLoading(true);}else setEpoch(x=>x+1);};document.addEventListener("visibilitychange",changed);return()=>document.removeEventListener("visibilitychange",changed);},[]);
 useEffect(()=>{onOverview?.(page?.overview??null);},[page,onOverview]);
 useEffect(()=>()=>onOverview?.(null),[onOverview]);
 const chosen=page?.items.find(m=>m.ref===selectedRef)??null;
 const apply=(e?:FormEvent)=>{e?.preventDefault();if(draft.joinedFrom&&draft.joinedTo&&draft.joinedFrom>draft.joinedTo){setError("Start date must be on or before the end date.");return;}setError("");resetPaging();setFilter({...draft,q:draft.q.trim()});};
 const reset=()=>{setDraft(initial());setFilter(initial());resetPaging();};
 const presets=[{key:"ALL",label:"All Members"},{key:"ACTIVE",label:"Active"},...(canReview?[{key:"PENDING",label:"Pending"}]:[]),{key:"EXPIRED",label:"Expired"},{key:"CANCELLED",label:"Cancelled"}];
 const preset=(key:string)=>{const next={...initial(),status:key};setDraft(next);setFilter(next);resetPaging();setError("");};
 const currentPreset=filter.plan===""&&filter.expiry==="ALL"&&filter.q===""&&filter.category==="ALL"&&filter.feeClass==="ALL"&&filter.branch===""&&filter.state===""&&filter.joinedFrom===""&&filter.joinedTo===""?filter.status:null;
 const total=page&&(pendingCount!==null)?page.overview.total+pendingCount:undefined;
 const memberRows=includesMembers&&!memberDone?page?.items??[]:[];
 const applicationRows=includesPending&&!pendingDone?pendingPage?.items??[]:[];
 const canNext=Boolean(includesMembers&&!memberDone&&page?.nextCursor||includesPending&&!pendingDone&&pendingPage?.hasMore);
 const nextPage=()=>{if(!canNext||loading||pendingLoading)return;setHistory(h=>[...h,{cursor,pendingOffset,memberDone,pendingDone}]);if(includesMembers&&!memberDone){if(page?.nextCursor)setCursor(page.nextCursor);else setMemberDone(true);}if(includesPending&&!pendingDone){if(pendingPage?.hasMore)setPendingOffset(v=>v+25);else setPendingDone(true);}};
 const previousPage=()=>{const prev=history.at(-1);if(!prev)return;setCursor(prev.cursor);setPendingOffset(prev.pendingOffset);setMemberDone(prev.memberDone);setPendingDone(prev.pendingDone);setHistory(h=>h.slice(0,-1));};
 const stateOptions=Array.from(new Map([...(page?.stateOptions??[]),...(pendingPage?.pendingStates??[])].map(v=>[v.value,v])).values()).sort((a,b)=>a.label.localeCompare(b.label));
 const combinedPlans=Array.from([...((page?.overview.byPlan??[])),...(pendingPage?.pendingPlans??[])].reduce((map,p)=>map.set(p.name,(map.get(p.name)??0)+p.count),new Map<string,number>())).map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
 const dateLabel=(value:string)=>new Date(value.length===10?value+"T00:00:00+05:30":value).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Kolkata"});
 async function exportCsv(){
  if(busy||!includesMembers)return;setBusy(true);setError("");setNotice("");
  try{
   const {plan,expiry,...existingFilter}=filter;
   const data=await request<CG04RosterExport>("/api/membership/members/export?"+new URLSearchParams({...existingFilter,...(program?{plan,expiry}:{})}));
   if(typeof data.csv!=="string"||!Number.isSafeInteger(data.rows))throw Error("Roster export unavailable.");
   const blob=new Blob([data.csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob);
   const a=document.createElement("a");a.href=url;a.download="CareGanga-approved-member-roster.csv";a.click();
   setTimeout(()=>URL.revokeObjectURL(url),1500);setNotice(data.rows+" member records exported for your permitted scope.");
  }catch(e){setError(e instanceof Error?e.message:"Member export could not be confirmed.");}finally{setBusy(false);}
 }
 const pct=(n:number)=>total?Math.min(100,Math.max(0,n/total*100)):0;
 const stats:ReadonlyArray<readonly [string,number|null|undefined,string]> = [["Total Members",total,"#5140b1"],["Active Members",page?.overview.active,"#12a150"],["Expired Members",page?.overview.expired,"#f4a000"],["Cancelled Members",page?.overview.cancelled,"#d53239"],["New This Month",page&&(!canReview||pendingPage?.pendingNewThisMonth!==undefined)?(page.overview.newThisMonth??0)+(pendingPage?.pendingNewThisMonth??0):undefined,"#df6e9a"],...(canReview?[["Pending",pendingCount,"#f4a000"] as const]:[])];
 if(canReview&&reviewRef){const panel=<MemberReviewPanel key={reviewRef} canIssueDocs={canIssueDocs} initialCaseRef={reviewRef} initialDetailTab={program?reviewTab:"OVERVIEW"} onBack={()=>{setReviewRef(null);setReviewTab("OVERVIEW");resetPaging();setEpoch(x=>x+1);}}/>;return program?<div ref={detailAnchor}>{panel}</div>:panel;}
 if(chosen)return <section className={`cg04-roster ${styles.roster}`} aria-label="Member Details">
  {program&&<div ref={detailAnchor}/>}
  <div className={styles.sectionHead}><h2>Member Details</h2><button type="button" onClick={()=>setSelectedRef(null)}>← Back to Members</button></div>
  <div className={styles.card}><h3>{chosen.name}</h3><p>Member ID: {chosen.memberNumber} · {human(chosen.status)}</p><p>{chosen.mobile} · {chosen.email??"No email provided"}</p><p>{chosen.city}, {chosen.district}{chosen.state?", "+chosen.state:""} · {chosen.branch??"Foundation"}</p></div>
  <section className="cg04-card-preview" aria-label="Member card preview">
  <div className="cg04-card-preview-head"><h3>Member card preview</h3></div>
  <p className="cg04-muted">Unofficial preview only. Open the backend-issued PDFs below if available.</p>
  <div className="cg04-card-preview-grid">
   <div className="cg04-card-face"><small>CAREGANGA FOUNDATION · MEMBER</small><strong>{chosen.name}</strong><p>Membership number: {chosen.memberNumber}</p><p>Plan: {chosen.plan} · {human(chosen.category)}</p><p>Current record: {human(chosen.status)}</p><p>Valid until: {chosen.expiresOn??"Lifetime"}</p></div>
   <div className="cg04-card-face cg04-card-face-back"><small>FOUNDATION MEMBERSHIP</small><strong>Eligibility information</strong><p>Branch: {chosen.branch??"Foundation"}</p><p>Joined: {chosen.joinedOn}</p><p>Current status: {human(chosen.status)}</p><p>This preview is not an issued membership document.</p></div>
  </div>
 </section>
  {canIssueDocs&&<MemberDocumentManager key={chosen.ref} mode="member" memberRef={chosen.ref} memberNumber={chosen.memberNumber} initiallyOpen/>}
 </section>;
 if(program){
  const names=Array.from(new Set([...planNames,...combinedPlans.map(p=>p.name)])).filter(Boolean);
  const incomplete=canReview&&(pendingCount===null||pendingError);
  const planCount=(name:string)=>!page||incomplete||page.overview.byPlanTruncated&&!page.overview.byPlan?.some(p=>p.name===name)?null:combinedPlans.find(p=>p.name===name)?.count??0;
  const changeFilter=(next:Filter)=>{next={...next,q:next.q.trim()};setDraft(next);setFilter(next);resetPaging();setError("");};
  const parts=new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
  const today=["year","month","day"].map(type=>parts.find(p=>p.type===type)?.value??"").join("-");
  const since=(value:string)=>{const date=new Date(today+"T00:00:00Z");if(value==="30")date.setUTCDate(date.getUTCDate()-29);else if(value==="90")date.setUTCDate(date.getUTCDate()-89);return value?date.toISOString().slice(0,10):"";};
  const sinceValue=draft.joinedFrom===since("30")?"30":draft.joinedFrom===since("90")?"90":"";
  const statusText=(status:string)=>status==="PENDING_OWNER"?"Pending activation":status==="SUBMITTED"?"Pending":human(status);
  const showReview=(ref:string,tab:"OVERVIEW"|"GENERATED"="OVERVIEW")=>{setReviewTab(tab);setReviewRef(ref);};
  const showMember=(m:CG04RosterPage["items"][number],tab:"OVERVIEW"|"GENERATED"="OVERVIEW")=>{if(canReview&&m.status==="ACTIVE"&&m.reviewCaseRef)showReview(m.reviewCaseRef,tab);else setSelectedRef(m.ref);};
  const avatar=(name:string)=><span className={programStyles.avatar} aria-hidden="true">{name.trim().split(/\s+/).slice(0,2).map(v=>v[0]).join("").toUpperCase()}</span>;
  const displayed=applicationRows.length+memberRows.length;
  const metrics=[{label:"Total Members",count:total,Icon:Users,color:"#08a9e5"},...names.map((name,i)=>({label:name,count:planCount(name),Icon:i===1?Crown:Users,color:i===1?"#f59e0b":"#2563eb"})),{label:"Expired Members",count:page?.overview.expired,Icon:Clock,color:"#ef285f"}];
  return <section className={programStyles.directory} aria-label="Patron roster directory">
   <aside className={programStyles.overview}><h3>Membership Overview</h3><div className={programStyles.overviewGrid}>{metrics.map((m,i)=><div key={i} className={programStyles.metric}><span style={{background:m.color}}><m.Icon size={18} aria-hidden="true"/></span><div><small>{m.label}</small><strong>{m.count??"—"}</strong></div></div>)}</div>{incomplete&&<small role="status">Pending application totals are unavailable.</small>}{page?.overview.byPlanTruncated&&<small>Some tier totals are unavailable.</small>}</aside>
   <header className={programStyles.directoryHead}><h2>Patron Roster Directory</h2>{canExport&&<button type="button" disabled={busy||loading||!includesMembers} onClick={()=>void exportCsv()} title="Export approved member records only"><Download size={14}/> Export Members</button>}</header>
   <nav className={programStyles.tabs} aria-label="Patron tier filters"><button type="button" aria-pressed={!filter.plan&&filter.status==="ALL"} onClick={()=>changeFilter(initial())}>All Members ({total??"—"})</button>{names.map(name=><button type="button" key={name} aria-pressed={filter.plan===name&&filter.status==="ALL"} onClick={()=>changeFilter({...initial(),plan:name})}>{name} ({planCount(name)??"—"})</button>)}{["EXPIRED","CANCELLED"].map(key=><button type="button" key={key} aria-pressed={filter.status===key&&!filter.plan} onClick={()=>changeFilter({...initial(),status:key})}>{human(key)} ({(key==="EXPIRED"?page?.overview.expired:page?.overview.cancelled)??"—"})</button>)}</nav>
   {error&&<p className="cg04-error" role="alert">{error} <button type="button" onClick={()=>setEpoch(x=>x+1)}>Try again</button></p>}{notice&&<p role="status">{notice}</p>}{pendingError&&<p role="alert">Pending applications could not be loaded. <button type="button" onClick={()=>setEpoch(x=>x+1)}>Refresh</button></p>}
   <div className={programStyles.tableCard}>
   <form className={programStyles.filters} onSubmit={apply}>
    <label className={programStyles.search}><span>Search</span><div><Search size={15} aria-hidden="true"/><input aria-label="Search members" value={draft.q} maxLength={100} placeholder="Search by Member ID, Name, Email, Mobile..." onChange={e=>setDraft(x=>({...x,q:e.target.value}))}/></div></label>
    <label>Status<select value={filter.status} onChange={e=>changeFilter({...draft,status:e.target.value,expiry:e.target.value==="PENDING"?"ALL":draft.expiry})}>{Object.entries(statuses).filter(([k])=>canReview||k!=="PENDING").map(([k,v])=><option key={k} value={k}>{k==="ALL"?"All Status":v}</option>)}</select></label>
    <label>Member Since<select value={sinceValue} onChange={e=>changeFilter({...draft,joinedFrom:since(e.target.value),joinedTo:""})}><option value="">All Dates</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select></label>
    <label>Expiry Date<select value={filter.expiry} disabled={filter.status==="PENDING"} onChange={e=>changeFilter({...draft,expiry:e.target.value})}><option value="ALL">All Dates</option><option value="NEXT_30">Next 30 days</option><option value="PAST">Past expiry</option><option value="DATED">Fixed expiry</option><option value="LIFETIME">Lifetime</option></select></label>
    <label>Location<select value={filter.state} onChange={e=>changeFilter({...draft,state:e.target.value})}><option value="">All Locations</option>{stateOptions.map(v=><option value={v.value} key={v.value}>{v.label}</option>)}</select></label>
    <div className={programStyles.filterActions}><button type="submit" aria-label="Apply search"><Search size={14}/> Search</button><button type="button" onClick={reset}><RotateCcw size={14}/> Reset</button></div>
   </form>
   {loading||pendingLoading?<p role="status" className={programStyles.message}>Loading membership records…</p>:page?<><div className={programStyles.tableScroll} role="region" aria-label="Patron roster" tabIndex={0}><table><thead><tr>{["#","Member ID","Name","Email","Mobile","Tier","Join Date","Expiry Date","Status","Login","City / District","Actions"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
    {applicationRows.map((c,i)=><tr key={"application:"+c.caseRef}><td>{i+1}</td><td><button className={programStyles.idLink} onClick={()=>showReview(c.caseRef)}>{c.applicationNumber??c.reference}</button></td><td><div className={programStyles.identity}>{avatar(c.name)}<strong>{c.name}</strong></div></td><td>{c.email??"—"}</td><td>{c.mobile??"—"}</td><td>{c.plan}</td><td>{dateLabel(c.submittedAt)}</td><td>After activation</td><td><span className={programStyles.status} data-status="PENDING">{statusText(c.status)}</span></td><td><PortalLoginToggle kind="membership" caseRef={c.caseRef} name={c.name} initialEnabled={c.loginConfigured} canManage={canReview&&c.status==="PENDING_OWNER"}/></td><td>{c.city??c.district??"—"}</td><td><div className={programStyles.rowActions}><button type="button" title="View application" aria-label={"View application for "+c.name} onClick={()=>showReview(c.caseRef)}><Eye size={14}/></button><button type="button" title="Generated documents" aria-label={"Documents for "+c.name} onClick={()=>showReview(c.caseRef,"GENERATED")}><FileText size={14}/></button></div></td></tr>)}
    {memberRows.map((m,i)=><tr key={"member:"+m.ref}><td>{applicationRows.length+i+1}</td><td><button className={programStyles.idLink} onClick={()=>showMember(m)}>{m.memberNumber}</button></td><td><div className={programStyles.identity}>{avatar(m.name)}<strong>{m.name}</strong></div></td><td>{m.email??"—"}</td><td>{m.mobile}</td><td>{m.plan}</td><td>{dateLabel(m.joinedOn)}</td><td>{m.expiresOn?dateLabel(m.expiresOn):"Lifetime"}</td><td><span className={programStyles.status} data-status={m.status}>{human(m.status)}</span></td><td><PortalLoginToggle kind="membership" caseRef={m.reviewCaseRef} name={m.name} initialEnabled={m.loginConfigured} canManage={canReview}/></td><td>{m.city||m.district}</td><td><div className={programStyles.rowActions}><button type="button" title="View member" aria-label={"View "+m.name} onClick={()=>showMember(m)}><Eye size={14}/></button>{(canIssueDocs||canReview&&m.status==="ACTIVE"&&m.reviewCaseRef)&&<button type="button" title="Generated documents" aria-label={"Documents for "+m.name} onClick={()=>showMember(m,"GENERATED")}><FileText size={14}/></button>}</div></td></tr>)}
    {!displayed&&<tr><td colSpan={12} className={programStyles.message}>No membership records match your permitted filters.</td></tr>}
   </tbody></table></div><footer className={programStyles.pagination}><small>Showing {displayed} records on page {history.length+1}</small><div><button type="button" aria-label="Previous page" disabled={!history.length||busy} onClick={previousPage}><ChevronLeft size={15}/></button><span>{history.length+1}</span><button type="button" aria-label="Next page" disabled={!canNext||busy||pendingError} onClick={nextPage}><ChevronRight size={15}/></button></div><button type="button" onClick={()=>setEpoch(x=>x+1)}>Refresh</button></footer></>:<p className={programStyles.message} role="status">Membership records unavailable.</p>}
   </div>{canExport&&<small className={programStyles.exportNote}>Export includes approved member records within your permitted scope.</small>}
  </section>;
 }
 return <section className={`cg04-roster ${styles.roster}`} aria-label="Members">
 <div className={styles.metrics}>{stats.map(([label,value,color])=><div className={styles.metric} key={label}><span className={styles.metricIcon} style={{background:color}} aria-hidden="true">{label==="Pending"?"◷":label==="Cancelled Members"?"×":"◎"}</span><div><small>{label}</small><strong>{value??"—"}</strong></div></div>)}</div>
 {!!error&&<p className="cg04-error" role="alert">{error} <button type="button" onClick={()=>setEpoch(x=>x+1)}>Try again</button></p>}
 {!!notice&&<p role="status">{notice}</p>}
 <div className={styles.layout}><div className={styles.primary}>
 <section className={styles.card}><div className={styles.sectionHead}><h3>Advanced Filters</h3><button type="button" aria-expanded={showFilters} onClick={()=>setShowFilters(v=>!v)}>{showFilters?"Hide Filters":"Show Filters"}</button></div>
 {showFilters&&(<form className="cg04-roster-filter" onSubmit={apply}>
 <label>Search Keyword<input maxLength={100} placeholder="Name, mobile, email, member ID" value={draft.q} onChange={e=>setDraft(x=>({...x,q:e.target.value}))}/></label>
 <label>Membership Status<select value={draft.status} onChange={e=>setDraft(x=>({...x,status:e.target.value}))}>{Object.entries(statuses).filter(([v])=>canReview||v!=="PENDING").map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
 <label>Membership Type<select value={draft.category} onChange={e=>setDraft(x=>({...x,category:e.target.value}))}>{Object.entries(categories).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
 <label>Fee category<select value={draft.feeClass} onChange={e=>setDraft(x=>({...x,feeClass:e.target.value}))}><option value="ALL">All members</option><option value="GENERAL">General (no joining fee)</option><option value="PAID">Paid membership</option></select></label>
 <label>Join Date From<input type="date" value={draft.joinedFrom} onChange={e=>setDraft(x=>({...x,joinedFrom:e.target.value}))}/></label>
 <label>Join Date To<input type="date" min={draft.joinedFrom||undefined} value={draft.joinedTo} onChange={e=>setDraft(x=>({...x,joinedTo:e.target.value}))}/></label>
 <label>State<select value={draft.state} onChange={e=>setDraft(x=>({...x,state:e.target.value}))}><option value="">All permitted states</option>{stateOptions.map(s=><option key={s.value} value={s.value}>{s.label}</option>)}</select></label>
 <label>Foundation branch<select value={draft.branch} onChange={e=>setDraft(x=>({...x,branch:e.target.value}))}><option value="">All permitted branches</option>{page?.branchOptions.map(b=><option key={b.value} value={b.value}>{b.label}</option>)}</select></label>
 <div className={styles.filterActions}><button type="button" disabled={busy||loading} onClick={reset}>Reset</button><button type="submit" disabled={busy||loading}>Apply Filters</button></div>
 </form>)}</section>
 <div className={styles.card}><div className={styles.sectionHead}><nav className="cg04-roster-tabs" aria-label="Membership quick filters">{presets.map(x=>{const count=x.key==="ALL"?total:x.key==="PENDING"?pendingCount:x.key==="ACTIVE"?page?.overview.active:x.key==="EXPIRED"?page?.overview.expired:page?.overview.cancelled;return <button key={x.key} type="button" disabled={busy} aria-pressed={currentPreset===x.key} onClick={()=>preset(x.key)}>{x.label}{count!=null?" ("+count+")":""}</button>;})}</nav><div className={styles.rosterActions}><button type="button" onClick={()=>setEpoch(x=>x+1)} disabled={loading||pendingLoading}>Refresh</button>{canExport&&includesMembers&&<button type="button" disabled={busy||loading} title="Export approved member records only" onClick={()=>void exportCsv()}>Export approved</button>}</div></div>
 {pendingError&&<p role="alert">Pending applications could not be loaded. Refresh to see the complete roster.</p>}
 {loading||pendingLoading?<p role="status">Loading membership records…</p>:page&&<>
 <div className="cg04-roster-scroll" role="region" aria-label="Members and pending applications" tabIndex={0}>
 <table><thead><tr><th>Member / Application ID</th><th>Member Details</th><th>Membership Type</th><th>Location</th><th>Status</th><th>Login</th><th>Join / Applied Date</th><th>Expiry Date</th><th>Actions</th></tr></thead><tbody>
 {applicationRows.map(c=><tr key={"application:"+c.caseRef}><td>{c.applicationNumber??c.reference}</td><td><div className={styles.identity}><span className={styles.avatar} aria-hidden="true">{c.name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join("").toUpperCase()}</span><div><strong>{c.name}</strong><small>{c.mobile??"—"}</small></div></div></td><td>{c.plan}</td><td>{c.city??c.district??"—"}<small>{c.state??""}</small></td><td><div className={styles.rosterStatus}><span className={styles.pendingStatus}>{c.status==="PENDING_OWNER"?"Pending activation":"Pending approval"}</span><small>{c.paymentStatus==="GATEWAY_CAPTURED"||c.paymentStatus==="VERIFIED"?"Paid":c.paymentStatus==="NOT_DUE"?"No fee due":human(c.paymentStatus)}</small></div></td><td><PortalLoginToggle kind="membership" caseRef={c.caseRef} name={c.name} initialEnabled={c.loginConfigured} canManage={canReview&&c.status==="PENDING_OWNER"}/></td><td>{dateLabel(c.submittedAt)}</td><td>After activation</td><td><button type="button" aria-label={"View application for "+c.name} className={styles.rosterView} onClick={()=>setReviewRef(c.caseRef)}>View Details</button></td></tr>)}
 {memberRows.map(m=><tr key={"member:"+m.ref}><td>{m.memberNumber}</td><td><div className={styles.identity}><span className={styles.avatar} aria-hidden="true">{m.name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join("").toUpperCase()}</span><div><strong>{m.name}</strong><small>{m.mobile}</small></div></div></td><td>{m.plan}</td><td>{m.city}<small>{m.state??m.district}</small></td><td><span className={"cg04-roster-state cg04-state-"+m.status.toLowerCase()}>{human(m.status)}</span></td><td><PortalLoginToggle kind="membership" caseRef={m.reviewCaseRef} name={m.name} initialEnabled={m.loginConfigured} canManage={canReview}/></td><td>{dateLabel(m.joinedOn)}</td><td>{m.expiresOn?dateLabel(m.expiresOn):"Lifetime"}</td><td><button type="button" className={styles.rosterView} aria-label={"View member "+m.name} disabled={busy} onClick={()=>canReview&&m.status==="ACTIVE"&&m.reviewCaseRef?setReviewRef(m.reviewCaseRef):setSelectedRef(m.ref)}>View Details</button></td></tr>)}
 {!memberRows.length&&!applicationRows.length&&<tr><td colSpan={9}>No membership records match your permitted filters.</td></tr>}</tbody></table></div>
 <div className={styles.sectionHead}><small>Showing {memberRows.length+applicationRows.length} records on page {history.length+1}</small><div className="cg04-buttons"><button disabled={!history.length||busy} type="button" onClick={previousPage}>Previous page</button><button disabled={!canNext||busy||pendingError} type="button" onClick={nextPage}>Next page</button></div></div>
 </>}
 </div></div>
 <aside className={styles.side} aria-label="Membership summary and quick actions">
  <section className={styles.card}><h3>Membership Summary</h3>{page&&total!==undefined?<div className={styles.summarySplit}><div className={styles.donut} style={{background:total===0?"#e5e7eb":`conic-gradient(#12a150 0% ${pct(page.overview.active)}%,#ffae13 ${pct(page.overview.active)}% ${pct(page.overview.active+(pendingCount??0))}%,#f4a000 ${pct(page.overview.active+(pendingCount??0))}% ${pct(page.overview.active+(pendingCount??0)+page.overview.expired)}%,#d53239 ${pct(page.overview.active+(pendingCount??0)+page.overview.expired)}% ${pct(page.overview.active+(pendingCount??0)+page.overview.expired+page.overview.cancelled)}%,#98a2b3 ${pct(page.overview.active+(pendingCount??0)+page.overview.expired+page.overview.cancelled)}% 100%)`}}><div><strong>{total}</strong><small>Total records</small></div></div><div className={styles.legend}>{[["Active",page.overview.active,"#12a150"],...(canReview?[["Pending",pendingCount,"#ffae13"]]:[]),["Expired",page.overview.expired,"#f4a000"],["Cancelled",page.overview.cancelled,"#d53239"],["Suspended",page.overview.suspended,"#98a2b3"]].map(([name,n,color])=><div key={name}><span><i style={{background:String(color)}}/>{name}</span><strong>{n}</strong></div>)}</div></div>:<p role="status">Summary not available yet.</p>}</section>
  <section className={styles.card}><h3>Membership Types</h3>{combinedPlans.length?combinedPlans.map(p=><div className={styles.plan} key={p.name}><div><strong>{p.name}</strong><span>{total!==undefined?Math.round(pct(p.count))+"%":"—"}</span></div><progress value={p.count} max={Math.max(1,total??p.count)} aria-label={p.name}/><small>{p.count} records</small></div>):<p>No membership type totals available.</p>}{page?.overview.byPlanTruncated&&<small>Approved plan breakdown is limited to the 20 largest plans.</small>}</section>
  {(canReview||canExport)&&<section className={styles.card}><h3>Quick Actions</h3><div className={styles.quick}>{canReview&&<button type="button" onClick={()=>preset("PENDING")}>Review applications</button>}{canExport&&<button disabled={busy||loading||!includesMembers} type="button" onClick={()=>void exportCsv()}>Download Approved Report</button>}</div></section>}
 </aside>
 </div>
 </section>;
}
