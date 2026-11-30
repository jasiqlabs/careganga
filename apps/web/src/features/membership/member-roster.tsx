"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import type {CG04RosterPage,CG04RosterExport,CG04ReviewPage} from "@careganga/api-contracts";
import styles from "./members-reference.module.css";
import {MemberReviewPanel} from "./member-review-panel";
import {MemberDocumentManager} from "./member-document-manager";
const categories={ALL:"All tiers",ANNUAL:"Annual",LIFETIME:"Lifetime",HONORARY:"Honorary",STUDENT:"Student",OTHER:"Other"};
const statuses={ALL:"All statuses",ACTIVE:"Active",EXPIRED:"Expired",SUSPENDED:"Suspended",CANCELLED:"Cancelled"};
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
 const [draft,setDraft]=useState<Filter>(initial),[filter,setFilter]=useState<Filter>(initial),[cursor,setCursor]=useState(""),[history,setHistory]=useState<string[]>([]);
 const [page,setPage]=useState<CG04RosterPage|null>(null),[selectedRef,setSelectedRef]=useState<string|null>(null),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState(""),[epoch,setEpoch]=useState(0);
 const seq=useRef(0);
 const [showFilters,setShowFilters]=useState(true);
 const [pendingCount,setPendingCount]=useState<number|null>(null),[pendingRows,setPendingRows]=useState<CG04ReviewPage["items"]|null>(null),[pendingOnly,setPendingOnly]=useState(false),[pendingMore,setPendingMore]=useState(false),[pendingError,setPendingError]=useState(false),[reviewRef,setReviewRef]=useState<string|null>(null);
 useEffect(()=>{if(!canReview)return;let active=true,requestNo=0;const refresh=()=>{const n=++requestNo;setPendingCount(null);setPendingRows(null);setPendingError(false);if(document.visibilityState!=="visible")return;void Promise.all([request<CG04ReviewPage>("/api/membership/reviews?status=ALL&offset=0"),request<CG04ReviewPage>("/api/membership/reviews?status=SUBMITTED&offset=0"),request<CG04ReviewPage>("/api/membership/reviews?status=PENDING_OWNER&offset=0")]).then(([all,submitted,approved])=>{if(active&&n===requestNo&&document.visibilityState==="visible"){setPendingCount(all.overview.pending);setPendingRows([...submitted.items,...approved.items].sort((a,b)=>Date.parse(b.submittedAt)-Date.parse(a.submittedAt)));setPendingMore(submitted.hasMore||approved.hasMore);}}).catch(()=>{if(active&&n===requestNo)setPendingError(true);});};refresh();document.addEventListener("visibilitychange",refresh);return()=>{active=false;document.removeEventListener("visibilitychange",refresh);};},[canReview,epoch]);
 useEffect(()=>{
  const n=++seq.current;setPage(null);setLoading(true);setError("");
  const params=new URLSearchParams({...filter,cursor});
  void request<CG04RosterPage>("/api/membership/members?"+params).then(p=>{if(n===seq.current&&document.visibilityState==="visible")setPage(p);}).catch(e=>{if(n===seq.current){setError(e.message);if(e.status===401)window.location.assign("/admin/login");}}).finally(()=>{if(n===seq.current)setLoading(false);});
  return()=>{seq.current++;};
 },[filter,cursor,epoch]);
 useEffect(()=>{const changed=()=>{if(document.visibilityState!=="visible"){seq.current++;setPage(null);setSelectedRef(null);setLoading(true);}else setEpoch(x=>x+1);};document.addEventListener("visibilitychange",changed);return()=>document.removeEventListener("visibilitychange",changed);},[]);
 useEffect(()=>{onOverview?.(page?.overview??null);},[page,onOverview]);
 useEffect(()=>()=>onOverview?.(null),[onOverview]);
 const chosen=page?.items.find(m=>m.ref===selectedRef)??null;
 const apply=(e?:FormEvent)=>{e?.preventDefault();if(draft.joinedFrom&&draft.joinedTo&&draft.joinedFrom>draft.joinedTo){setError("Start date must be on or before the end date.");return;}setError("");setHistory([]);setCursor("");setFilter({...draft,q:draft.q.trim()});};
 const reset=()=>{setDraft(initial());setFilter(initial());setHistory([]);setCursor("");};
 const presets=[{key:"ALL",label:"All Members"},{key:"ACTIVE",label:"Active"},{key:"GENERAL",label:"General"},{key:"PAID",label:"Paid"},{key:"EXPIRED",label:"Expired"},{key:"CANCELLED",label:"Cancelled"}] as const;
 const preset=(key:typeof presets[number]["key"])=>{setPendingOnly(false);
  const next:Filter={...initial(),feeClass:key==="GENERAL"||key==="PAID"?key:"ALL",status:key==="ACTIVE"||key==="EXPIRED"||key==="CANCELLED"?key:"ALL"};
  // The previous status must apply to expiry/cancellation, not merely the fee filter.
  if(key==="EXPIRED"||key==="CANCELLED")next.status=key;
  setDraft(next);setFilter(next);setHistory([]);setCursor("");setError("");
 };
 const currentPreset=filter.q===""&&filter.category==="ALL"&&filter.branch===""&&filter.state===""&&filter.joinedFrom===""&&filter.joinedTo===""
  ?filter.status==="ACTIVE"||filter.status==="EXPIRED"||filter.status==="CANCELLED"?filter.status:filter.status==="ALL"&&["GENERAL","PAID"].includes(filter.feeClass)?filter.feeClass:filter.status==="ALL"&&filter.feeClass==="ALL"?"ALL":null:null;
 async function exportCsv(){
  if(busy)return;setBusy(true);setError("");setNotice("");
  try{
   const data=await request<CG04RosterExport>("/api/membership/members/export?"+new URLSearchParams(filter));
   if(typeof data.csv!=="string"||!Number.isSafeInteger(data.rows))throw Error("Roster export unavailable.");
   const blob=new Blob([data.csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob);
   const a=document.createElement("a");a.href=url;a.download="CareGanga-approved-member-roster.csv";a.click();
   setTimeout(()=>URL.revokeObjectURL(url),1500);setNotice(data.rows+" member records exported for your permitted scope.");
  }catch(e){setError(e instanceof Error?e.message:"Member export could not be confirmed.");}finally{setBusy(false);}
 }
 const pct=(n:number)=>page?.overview.total?Math.min(100,Math.max(0,n/page.overview.total*100)):0;
 const stats:ReadonlyArray<readonly [string,number|null|undefined,string]> = [["Approved Members",page?.overview.total,"#5140b1"],["Active Members",page?.overview.active,"#12a150"],["Expired Members",page?.overview.expired,"#f4a000"],["Cancelled Members",page?.overview.cancelled,"#d53239"],["New This Month",page?.overview.newThisMonth,"#df6e9a"],...(canReview?[["Pending Applications",pendingCount,"#f4a000"] as const]:[])];
 if(canReview&&reviewRef)return <MemberReviewPanel key={reviewRef} initialCaseRef={reviewRef} onBack={()=>{setReviewRef(null);setEpoch(x=>x+1);}}/>;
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
  {canIssueDocs&&<MemberDocumentManager key={chosen.ref} mode="member" memberRef={chosen.ref} memberNumber={chosen.memberNumber}/>}
 </section>;
 return <section className={`cg04-roster ${styles.roster}`} aria-label="Members">
 <div className={styles.metrics}>{stats.map(([label,value,color])=><div className={styles.metric} key={label}><span className={styles.metricIcon} style={{background:color}} aria-hidden="true">{label==="Pending Applications"?"◷":label==="Cancelled Members"?"×":"◎"}</span><div><small>{label}</small><strong>{value??"—"}</strong></div></div>)}</div>
 {!!error&&<p className="cg04-error" role="alert">{error} <button type="button" onClick={()=>setEpoch(x=>x+1)}>Try again</button></p>}
 {!!notice&&<p role="status">{notice}</p>}
 <div className={styles.layout}><div className={styles.primary}>
 <section className={styles.card}><div className={styles.sectionHead}><h3>Advanced Filters</h3><button type="button" aria-expanded={showFilters} onClick={()=>setShowFilters(v=>!v)}>{showFilters?"Hide Filters":"Show Filters"}</button></div>
 {showFilters&&(<form className="cg04-roster-filter" onSubmit={apply}>
 <label>Search Keyword<input maxLength={100} placeholder="Name, mobile, email, member ID" value={draft.q} onChange={e=>setDraft(x=>({...x,q:e.target.value}))}/></label>
 <label>Membership Status<select value={draft.status} onChange={e=>setDraft(x=>({...x,status:e.target.value}))}>{Object.entries(statuses).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
 <label>Membership Type<select value={draft.category} onChange={e=>setDraft(x=>({...x,category:e.target.value}))}>{Object.entries(categories).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
 <label>Fee category<select value={draft.feeClass} onChange={e=>setDraft(x=>({...x,feeClass:e.target.value}))}><option value="ALL">All members</option><option value="GENERAL">General (no joining fee)</option><option value="PAID">Paid membership</option></select></label>
 <label>Join Date From<input type="date" value={draft.joinedFrom} onChange={e=>setDraft(x=>({...x,joinedFrom:e.target.value}))}/></label>
 <label>Join Date To<input type="date" min={draft.joinedFrom||undefined} value={draft.joinedTo} onChange={e=>setDraft(x=>({...x,joinedTo:e.target.value}))}/></label>
 <label>State<select value={draft.state} onChange={e=>setDraft(x=>({...x,state:e.target.value}))}><option value="">All permitted states</option>{page?.stateOptions?.map(s=><option key={s.value} value={s.value}>{s.label}</option>)}</select></label>
 <label>Foundation branch<select value={draft.branch} onChange={e=>setDraft(x=>({...x,branch:e.target.value}))}><option value="">All permitted branches</option>{page?.branchOptions.map(b=><option key={b.value} value={b.value}>{b.label}</option>)}</select></label>
 <button type="submit" disabled={busy||loading}>Apply Filters</button><button type="button" disabled={busy||loading} onClick={reset}>Reset</button>
 </form>)}</section>
 <div className={styles.card}><div className={styles.sectionHead}><nav className="cg04-roster-tabs" aria-label="Membership quick filters">{presets.map(x=><button key={x.key} type="button" disabled={busy||loading} aria-pressed={!pendingOnly&&currentPreset===x.key} onClick={()=>preset(x.key)}>{x.label}{page&&x.key==="ALL"?" ("+page.overview.total+")":page&&x.key==="ACTIVE"?" ("+page.overview.active+")":page&&x.key==="EXPIRED"?" ("+page.overview.expired+")":page&&x.key==="CANCELLED"?" ("+page.overview.cancelled+")":""}</button>)}{canReview&&<button type="button" aria-pressed={pendingOnly} onClick={()=>setPendingOnly(true)}>Pending applications{pendingCount!==null?" ("+pendingCount+")":""}</button>}</nav>{canExport&&<button type="button" disabled={busy||loading} onClick={()=>void exportCsv()}>Export</button>}</div>
 {!pendingOnly&&(loading?<p role="status">Checking currently permitted membership roster…</p>:page&&<>
 <p className="cg04-muted">Showing {page.items.length} approved member records in your permitted scope.</p>
 <div className="cg04-roster-scroll" role="region" aria-label="Approved member records" tabIndex={0}>
 <table><thead><tr><th>Member ID</th><th>Member Details</th><th>Membership Type</th><th>Location</th><th>Status</th><th>Join Date</th><th>Expiry Date</th><th>Actions</th></tr></thead>
 <tbody>{page.items.map(m=><tr key={m.ref}><td>{m.memberNumber}</td><td><div className={styles.identity}><span className={styles.avatar} aria-hidden="true">{m.name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join("").toUpperCase()}</span><div><strong>{m.name}</strong><small>{m.mobile}</small><small>{m.email??"No email provided"}</small></div></div></td><td>{m.plan}</td><td>{m.city} / {m.district}<small>{m.state?m.state+" · ":""}{m.branch??"Foundation"}</small></td><td><span className={"cg04-roster-state cg04-state-"+m.status.toLowerCase()}>{human(m.status)}</span></td><td>{m.joinedOn}</td><td>{m.expiresOn??"Lifetime"}</td><td><button type="button" aria-pressed={selectedRef===m.ref} disabled={busy} onClick={()=>setSelectedRef(v=>v===m.ref?null:m.ref)}>View Details</button></td></tr>)}
 {!page.items.length&&<tr><td colSpan={8}>No approved members match your permitted filters.</td></tr>}</tbody></table></div>

 <div className="cg04-buttons"><button disabled={!history.length||busy} type="button" onClick={()=>{setCursor(history.at(-1)??"");setHistory(x=>x.slice(0,-1));}}>Previous page</button>
 <button disabled={!page.nextCursor||busy} type="button" onClick={()=>{setHistory(x=>[...x,cursor]);setCursor(page.nextCursor??"");}}>Next page</button></div>
 </>)}
 {canReview&&(pendingOnly||currentPreset==="ALL")&&<section aria-label="Pending membership applications" className={styles.pendingList}><div className={styles.sectionHead}><h3>Pending Applications {pendingCount!==null?"("+pendingCount+")":""}</h3><button type="button" onClick={()=>setEpoch(x=>x+1)}>Refresh</button></div>
 {pendingError?<p role="alert">Pending applications could not be loaded. Please refresh.</p>:pendingRows===null?<p role="status">Loading pending applications…</p>:<div className="cg04-roster-scroll" role="region" aria-label="Pending applications" tabIndex={0}><table><thead><tr><th>Application ID</th><th>Applicant</th><th>Membership Type</th><th>Payment</th><th>Status</th><th>Submitted</th><th>Actions</th></tr></thead><tbody>{pendingRows.map(c=><tr key={c.caseRef}><td>{c.applicationNumber??c.reference}</td><td><strong>{c.name}</strong></td><td>{c.plan}</td><td>{c.paymentStatus==="GATEWAY_CAPTURED"||c.paymentStatus==="VERIFIED"?<span className={styles.paidBadge}>Paid</span>:human(c.paymentStatus)}</td><td><span className={styles.pendingStatus}>{c.status==="PENDING_OWNER"?"Pending activation":"Pending approval"}</span></td><td>{new Date(c.submittedAt).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"})}</td><td><button type="button" onClick={()=>setReviewRef(c.caseRef)}>View Details</button></td></tr>)}{!pendingRows.length&&<tr><td colSpan={7}>No pending applications.</td></tr>}</tbody></table></div>}
 {pendingMore&&<a href="/admin/membership/reviews">View all applications</a>}</section>}
 </div></div>
 <aside className={styles.side} aria-label="Membership summary and quick actions">
  <section className={styles.card}><h3>Membership Summary</h3>{page?<><div className={styles.donut} style={{background:page.overview.total===0?"#e5e7eb":`conic-gradient(#12a150 0% ${pct(page.overview.active)}%,#f4a000 ${pct(page.overview.active)}% ${pct(page.overview.active+page.overview.expired)}%,#d53239 ${pct(page.overview.active+page.overview.expired)}% ${pct(page.overview.active+page.overview.expired+page.overview.cancelled)}%,#98a2b3 ${pct(page.overview.active+page.overview.expired+page.overview.cancelled)}% 100%)`}}><div><strong>{page.overview.total}</strong><small>Approved members</small></div></div><div className={styles.legend}>{[["Active",page.overview.active],["Expired",page.overview.expired],["Cancelled",page.overview.cancelled],["Suspended",page.overview.suspended]].map(([name,n])=><div key={name}><span>{name}</span><strong>{n}</strong></div>)}</div></>:<p role="status">Summary not available yet.</p>}</section>
  <section className={styles.card}><h3>Membership Types</h3>{page?.overview.byPlan?.length?page.overview.byPlan.map(p=><div className={styles.plan} key={p.name}><div><strong>{p.name}</strong><span>{Math.round(pct(p.count))}%</span></div><progress value={p.count} max={Math.max(1,page.overview.total)} aria-label={p.name}/><small>{p.count} members</small></div>):<p>No membership type totals available.</p>}{page?.overview.byPlanTruncated&&<small>Showing 20 largest plans.</small>}</section>
  {(canReview||canExport)&&<section className={styles.card}><h3>Quick Actions</h3><div className={styles.quick}>{canReview&&<button type="button" onClick={()=>setPendingOnly(true)}>Review applications</button>}{canExport&&<button disabled={busy||loading} type="button" onClick={()=>void exportCsv()}>Download Report</button>}</div></section>}
 </aside>
 </div>
 </section>;
}
