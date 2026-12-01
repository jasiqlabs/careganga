"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import type {CG04RosterPage,CG04RosterExport,CG04ReviewPage} from "@careganga/api-contracts";
import styles from "./members-reference.module.css";
import {MemberReviewPanel} from "./member-review-panel";
import {MemberDocumentManager} from "./member-document-manager";
const categories={ALL:"All tiers",ANNUAL:"Annual",LIFETIME:"Lifetime",HONORARY:"Honorary",STUDENT:"Student",OTHER:"Other"};
const statuses={ALL:"All statuses",PENDING:"Pending",ACTIVE:"Active",EXPIRED:"Expired",SUSPENDED:"Suspended",CANCELLED:"Cancelled"};
const human=(v:string)=>v.replaceAll("_"," ").toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase());
type Filter={q:string;status:string;category:string;feeClass:string;joinedFrom:string;joinedTo:string;branch:string;state:string};
const initial=():Filter=>({q:"",status:"ALL",category:"ALL",feeClass:"ALL",joinedFrom:"",joinedTo:"",branch:"",state:""});
async function request<T>(url:string):Promise<T>{
 const r=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(12000)});
 const data=await r.json().catch(()=>null);
 if(!r.ok||data===null)throw Object.assign(new Error(typeof data?.message==="string"?data.message:"Membership roster could not be confirmed."),{status:r.status});
 return data as T;
}
export function MemberRoster({canExport=false,canIssueDocs=false,canReview=false,onOverview}:{canExport?:boolean;canIssueDocs?:boolean;canReview?:boolean;onOverview?:(value:CG04RosterPage["overview"]|null)=>void}){
 const [draft,setDraft]=useState<Filter>(initial),[filter,setFilter]=useState<Filter>(initial),[cursor,setCursor]=useState(""),[history,setHistory]=useState<{cursor:string;pendingOffset:number;memberDone:boolean;pendingDone:boolean}[]>([]);
 const [page,setPage]=useState<CG04RosterPage|null>(null),[selectedRef,setSelectedRef]=useState<string|null>(null),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState(""),[epoch,setEpoch]=useState(0);
 const seq=useRef(0);
 const [showFilters,setShowFilters]=useState(true);
 const [pendingPage,setPendingPage]=useState<CG04ReviewPage|null>(null),[pendingOffset,setPendingOffset]=useState(0),[memberDone,setMemberDone]=useState(false),[pendingDone,setPendingDone]=useState(false),[pendingError,setPendingError]=useState(false),[pendingLoading,setPendingLoading]=useState(false),[reviewRef,setReviewRef]=useState<string|null>(null);
 const pendingCount=canReview?pendingPage?.overview.pending??null:0;
 const includesPending=canReview&&["ALL","PENDING"].includes(filter.status);
 const includesMembers=filter.status!=="PENDING";
 useEffect(()=>{if(!canReview){setPendingPage(null);return;}let active=true;setPendingLoading(true);setPendingPage(null);setPendingError(false);
  const params=new URLSearchParams({status:"PENDING",offset:String(includesPending&&!pendingDone?pendingOffset:0),q:filter.q,category:filter.category,feeClass:filter.feeClass,submittedFrom:filter.joinedFrom,submittedTo:filter.joinedTo,branch:filter.branch,state:filter.state});
  void request<CG04ReviewPage>("/api/membership/reviews?"+params).then(p=>{if(active&&document.visibilityState==="visible")setPendingPage(p);}).catch(()=>{if(active)setPendingError(true);}).finally(()=>{if(active)setPendingLoading(false);});
  return()=>{active=false;};
 },[canReview,filter,pendingOffset,pendingDone,includesPending,epoch]);
 const resetPaging=()=>{setHistory([]);setCursor("");setPendingOffset(0);setMemberDone(false);setPendingDone(false);};
 useEffect(()=>{
  const n=++seq.current;setPage(null);setLoading(true);setError("");
  const params=new URLSearchParams({...filter,status:includesMembers?filter.status:"ALL",cursor:includesMembers&&!memberDone?cursor:""});
  void request<CG04RosterPage>("/api/membership/members?"+params).then(p=>{if(n===seq.current&&document.visibilityState==="visible")setPage(p);}).catch(e=>{if(n===seq.current){setError(e.message);if(e.status===401)window.location.assign("/admin/login");}}).finally(()=>{if(n===seq.current)setLoading(false);});
  return()=>{seq.current++;};
 },[filter,cursor,epoch,includesMembers,memberDone]);
 useEffect(()=>{const changed=()=>{if(document.visibilityState!=="visible"){seq.current++;setPage(null);setPendingPage(null);setSelectedRef(null);setReviewRef(null);setLoading(true);}else setEpoch(x=>x+1);};document.addEventListener("visibilitychange",changed);return()=>document.removeEventListener("visibilitychange",changed);},[]);
 useEffect(()=>{onOverview?.(page?.overview??null);},[page,onOverview]);
 useEffect(()=>()=>onOverview?.(null),[onOverview]);
 const chosen=page?.items.find(m=>m.ref===selectedRef)??null;
 const apply=(e?:FormEvent)=>{e?.preventDefault();if(draft.joinedFrom&&draft.joinedTo&&draft.joinedFrom>draft.joinedTo){setError("Start date must be on or before the end date.");return;}setError("");resetPaging();setFilter({...draft,q:draft.q.trim()});};
 const reset=()=>{setDraft(initial());setFilter(initial());resetPaging();};
 const presets=[{key:"ALL",label:"All Members"},{key:"ACTIVE",label:"Active"},...(canReview?[{key:"PENDING",label:"Pending"}]:[]),{key:"EXPIRED",label:"Expired"},{key:"CANCELLED",label:"Cancelled"}];
 const preset=(key:string)=>{const next={...initial(),status:key};setDraft(next);setFilter(next);resetPaging();setError("");};
 const currentPreset=filter.q===""&&filter.category==="ALL"&&filter.feeClass==="ALL"&&filter.branch===""&&filter.state===""&&filter.joinedFrom===""&&filter.joinedTo===""?filter.status:null;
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
   const data=await request<CG04RosterExport>("/api/membership/members/export?"+new URLSearchParams(filter));
   if(typeof data.csv!=="string"||!Number.isSafeInteger(data.rows))throw Error("Roster export unavailable.");
   const blob=new Blob([data.csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob);
   const a=document.createElement("a");a.href=url;a.download="CareGanga-approved-member-roster.csv";a.click();
   setTimeout(()=>URL.revokeObjectURL(url),1500);setNotice(data.rows+" member records exported for your permitted scope.");
  }catch(e){setError(e instanceof Error?e.message:"Member export could not be confirmed.");}finally{setBusy(false);}
 }
 const pct=(n:number)=>total?Math.min(100,Math.max(0,n/total*100)):0;
 const stats:ReadonlyArray<readonly [string,number|null|undefined,string]> = [["Total Members",total,"#5140b1"],["Active Members",page?.overview.active,"#12a150"],["Expired Members",page?.overview.expired,"#f4a000"],["Cancelled Members",page?.overview.cancelled,"#d53239"],["New This Month",page&&(!canReview||pendingPage?.pendingNewThisMonth!==undefined)?(page.overview.newThisMonth??0)+(pendingPage?.pendingNewThisMonth??0):undefined,"#df6e9a"],...(canReview?[["Pending",pendingCount,"#f4a000"] as const]:[])];
 if(canReview&&reviewRef)return <MemberReviewPanel key={reviewRef} canIssueDocs={canIssueDocs} initialCaseRef={reviewRef} onBack={()=>{setReviewRef(null);resetPaging();setEpoch(x=>x+1);}}/>;
 if(chosen)return <section className={`cg04-roster ${styles.roster}`} aria-label="Member Details">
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
 <table><thead><tr><th>Member / Application ID</th><th>Member Details</th><th>Membership Type</th><th>Location</th><th>Status</th><th>Join / Applied Date</th><th>Expiry Date</th><th>Actions</th></tr></thead><tbody>
 {applicationRows.map(c=><tr key={"application:"+c.caseRef}><td>{c.applicationNumber??c.reference}</td><td><div className={styles.identity}><span className={styles.avatar} aria-hidden="true">{c.name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join("").toUpperCase()}</span><div><strong>{c.name}</strong><small>{c.mobile??"—"}</small></div></div></td><td>{c.plan}</td><td>{c.city??c.district??"—"}<small>{c.state??""}</small></td><td><div className={styles.rosterStatus}><span className={styles.pendingStatus}>{c.status==="PENDING_OWNER"?"Pending activation":"Pending approval"}</span><small>{c.paymentStatus==="GATEWAY_CAPTURED"||c.paymentStatus==="VERIFIED"?"Paid":c.paymentStatus==="NOT_DUE"?"No fee due":human(c.paymentStatus)}</small></div></td><td>{dateLabel(c.submittedAt)}</td><td>After activation</td><td><button type="button" aria-label={"View application for "+c.name} className={styles.rosterView} onClick={()=>setReviewRef(c.caseRef)}>View Details</button></td></tr>)}
 {memberRows.map(m=><tr key={"member:"+m.ref}><td>{m.memberNumber}</td><td><div className={styles.identity}><span className={styles.avatar} aria-hidden="true">{m.name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join("").toUpperCase()}</span><div><strong>{m.name}</strong><small>{m.mobile}</small></div></div></td><td>{m.plan}</td><td>{m.city}<small>{m.state??m.district}</small></td><td><span className={"cg04-roster-state cg04-state-"+m.status.toLowerCase()}>{human(m.status)}</span></td><td>{dateLabel(m.joinedOn)}</td><td>{m.expiresOn?dateLabel(m.expiresOn):"Lifetime"}</td><td><button type="button" className={styles.rosterView} aria-label={"View member "+m.name} disabled={busy} onClick={()=>canReview&&m.status==="ACTIVE"&&m.reviewCaseRef?setReviewRef(m.reviewCaseRef):setSelectedRef(m.ref)}>View Details</button></td></tr>)}
 {!memberRows.length&&!applicationRows.length&&<tr><td colSpan={8}>No membership records match your permitted filters.</td></tr>}</tbody></table></div>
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
