"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import type {CG04RosterPage,CG04RosterExport} from "@careganga/api-contracts";
import {MemberDocumentManager} from "./member-document-manager";
const categories={ALL:"All tiers",ANNUAL:"Annual",LIFETIME:"Lifetime",HONORARY:"Honorary",STUDENT:"Student",OTHER:"Other"};
const statuses={ALL:"All statuses",ACTIVE:"Active",EXPIRED:"Expired",SUSPENDED:"Suspended",CANCELLED:"Cancelled"};
const human=(v:string)=>v.replaceAll("_"," ").toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase());
type Filter={q:string;status:string;category:string;feeClass:string;joinedFrom:string;joinedTo:string;branch:string;tier:string;state:string};
const initial=():Filter=>({q:"",status:"ALL",category:"ALL",feeClass:"ALL",joinedFrom:"",joinedTo:"",branch:"",tier:"",state:""});
async function request<T>(url:string):Promise<T>{
 const r=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(12000)});
 const data=await r.json().catch(()=>null);
 if(!r.ok||data===null)throw Object.assign(new Error(typeof data?.message==="string"?data.message:"Membership roster could not be confirmed."),{status:r.status});
 return data as T;
}
export function MemberRoster({canExport=false,canIssueDocs=false,canLifecycle=false}:{canExport?:boolean;canIssueDocs?:boolean;canLifecycle?:boolean}){
 const [draft,setDraft]=useState<Filter>(initial),[filter,setFilter]=useState<Filter>(initial),[cursor,setCursor]=useState(""),[history,setHistory]=useState<string[]>([]);
 const [page,setPage]=useState<CG04RosterPage|null>(null),[selectedRef,setSelectedRef]=useState<string|null>(null),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState(""),[epoch,setEpoch]=useState(0);
 const seq=useRef(0);
 const [selected,setSelected]=useState<string[]>([]),[operation,setOperation]=useState<"SUSPEND"|"RESUME"|"CANCEL">("SUSPEND"),[reason,setReason]=useState(""),[password,setPassword]=useState("");
 const lifecyclePending=useRef<{requestKey:string;members:{ref:string;expectedVersion:number}[];action:string;reason:string}|null>(null);
 async function changeStatus(){if(busy||password.length<8)return;const members=page?.items.filter(m=>selected.includes(m.ref)&&Number.isSafeInteger(m.version)).map(m=>({ref:m.ref,expectedVersion:m.version!}))??[];if(!lifecyclePending.current&&(!members.length||reason.trim().length<3))return;const command=lifecyclePending.current??{requestKey:crypto.randomUUID(),members,action:operation,reason:reason.trim()};lifecyclePending.current=command;setBusy(true);setError("");try{const res=await fetch("/api/membership/members/lifecycle",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...command,currentPassword:password}),cache:"no-store",signal:AbortSignal.timeout(20000)});const value=await res.json();if(!res.ok||!value.confirmed){if([400,403,409].includes(res.status))lifecyclePending.current=null;if(res.status===401)window.location.assign("/admin/login");throw Error(value.message??"Membership action not confirmed.");}lifecyclePending.current=null;setSelected([]);setReason("");setNotice(value.updated+" membership statuses updated.");setEpoch(x=>x+1);}catch(e){setError(e instanceof Error?e.message:"Membership action uncertain. Retry the same request.");}finally{setPassword("");setBusy(false);}}
 useEffect(()=>{
  const n=++seq.current;setPage(null);setLoading(true);setError("");
  const params=new URLSearchParams({...filter,cursor});
  void request<CG04RosterPage>("/api/membership/members?"+params).then(p=>{if(n===seq.current&&document.visibilityState==="visible"){setPage(p);setSelectedRef(ref=>p.items.some(m=>m.ref===ref)?ref:null);setSelected([]);}}).catch(e=>{if(n===seq.current){setError(e.message);if(e.status===401)window.location.assign("/admin/login");}}).finally(()=>{if(n===seq.current)setLoading(false);});
  return()=>{seq.current++;};
 },[filter,cursor,epoch]);
 useEffect(()=>{const changed=()=>{if(document.visibilityState!=="visible"){seq.current++;setPage(null);setSelectedRef(null);setSelected([]);setPassword("");setReason("");setLoading(true);}else setEpoch(x=>x+1);};document.addEventListener("visibilitychange",changed);return()=>document.removeEventListener("visibilitychange",changed);},[]);
 const chosen=page?.items.find(m=>m.ref===selectedRef)??null;
 const apply=(e?:FormEvent)=>{e?.preventDefault();if(draft.joinedFrom&&draft.joinedTo&&draft.joinedFrom>draft.joinedTo){setError("Start date must be on or before the end date.");return;}setError("");setHistory([]);setCursor("");setFilter({...draft,q:draft.q.trim()});};
 const reset=()=>{setDraft(initial());setFilter(initial());setHistory([]);setCursor("");};
 const presets=[{key:"ALL",label:"All Members"},{key:"ACTIVE",label:"Active"},{key:"GENERAL",label:"General"},{key:"PAID",label:"Paid"},{key:"EXPIRED",label:"Expired"},{key:"CANCELLED",label:"Cancelled"}] as const;
 const preset=(key:typeof presets[number]["key"])=>{
  const next:Filter={...initial(),feeClass:key==="GENERAL"||key==="PAID"?key:"ALL",status:key==="ACTIVE"||key==="EXPIRED"||key==="CANCELLED"?key:"ALL"};
  // The previous status must apply to expiry/cancellation, not merely the fee filter.
  if(key==="ACTIVE"||key==="EXPIRED"||key==="CANCELLED")next.status=key;
  setDraft(next);setFilter(next);setHistory([]);setCursor("");setError("");
 };
 const currentPreset=filter.q===""&&filter.category==="ALL"&&filter.branch===""&&filter.tier===""&&filter.state===""&&filter.joinedFrom===""&&filter.joinedTo===""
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
 return <section className="cg04-roster cg04-members-roster" aria-label="Approved members directory">
 {page&&<div className="cg04-members-kpis" aria-label="Approved membership statistics">{([["Total Members",page.overview.total,"total"],["Active Members",page.overview.active,"active"],["Expired Members",page.overview.expired,"expired"],["Cancelled Members",page.overview.cancelled,"cancelled"],["Suspended Members",page.overview.suspended,"suspended"],...(page.overview.newThisMonth===undefined?[]:[["New This Month",page.overview.newThisMonth,"new"] as const]) ] as const).map(([label,count,tone])=><div key={label} className="cg04-members-kpi"><span aria-hidden="true" className={"cg04-kpi-icon cg04-kpi-"+tone}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="10" cy="7" r="3"/><path d="M3 20v-3a7 7 0 0 1 14 0v3"/><path d="M18 10v6m-3-3h6"/></svg></span><div><small>{label}</small><strong>{count}</strong>{tone==="new"&&page.overview.previousMonth!==undefined&&<small>Previous month: {page.overview.previousMonth}</small>}</div></div>)}</div>}
 <div className="cg04-members-layout"><div className="cg04-members-main"><section className="cg04-panel cg04-members-filter"><h2>Advanced Filters</h2>
 {!!error&&<p className="cg04-error" role="alert">{error} <button type="button" onClick={()=>setEpoch(x=>x+1)}>Try again</button></p>}
 {!!notice&&<p role="status">{notice}</p>}
 <form className="cg04-roster-filter" onSubmit={apply}>
 <label>Search member number, name or contact<input maxLength={100} placeholder="Search authorized members" value={draft.q} onChange={e=>setDraft(x=>({...x,q:e.target.value}))}/></label>
 <label>Status<select value={draft.status} onChange={e=>setDraft(x=>({...x,status:e.target.value}))}>{Object.entries(statuses).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
 <label>Membership type<select value={draft.category} onChange={e=>setDraft(x=>({...x,category:e.target.value}))}>{Object.entries(categories).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
 <label>Membership plan<select value={draft.tier} onChange={e=>setDraft(x=>({...x,tier:e.target.value}))}><option value="">All plans</option>{Object.keys(page?.overview.byTier??{}).sort().map(name=><option key={name} value={name}>{name}</option>)}</select></label>
 <label>State<select value={draft.state} onChange={e=>setDraft(x=>({...x,state:e.target.value}))}><option value="">All states</option>{page?.overview.stateOptions?.map(name=><option key={name} value={name}>{name}</option>)}</select></label>
 <label>Fee category<select value={draft.feeClass} onChange={e=>setDraft(x=>({...x,feeClass:e.target.value}))}><option value="ALL">All members</option><option value="GENERAL">General (no joining fee)</option><option value="PAID">Paid membership</option></select></label>
 <label>Joined from<input type="date" value={draft.joinedFrom} onChange={e=>setDraft(x=>({...x,joinedFrom:e.target.value}))}/></label>
 <label>Joined through<input type="date" min={draft.joinedFrom||undefined} value={draft.joinedTo} onChange={e=>setDraft(x=>({...x,joinedTo:e.target.value}))}/></label>
 <label>Foundation branch<select value={draft.branch} onChange={e=>setDraft(x=>({...x,branch:e.target.value}))}><option value="">All permitted branches</option>{page?.branchOptions.map(b=><option key={b.value} value={b.value}>{b.label}</option>)}</select></label>
 <button type="submit" className="cg04-primary" disabled={busy||loading}>Apply Filters</button><button type="button" disabled={busy||loading} onClick={reset}>Reset</button>
 </form></section><section className="cg04-panel cg04-members-table"><div className="cg04-roster-head"><div><h2>Members</h2><p className="cg04-muted">Approved members only. Applications awaiting approval are managed in the protected review workspace.</p></div>{canExport&&<button type="button" disabled={busy||loading} onClick={()=>void exportCsv()}>Export Members</button>}</div>
 <nav className="cg04-roster-tabs" aria-label="Membership quick filters">{presets.map(x=><button key={x.key} type="button" disabled={busy||loading} aria-pressed={currentPreset===x.key} onClick={()=>preset(x.key)}>{x.label}</button>)}</nav>
 {loading?<p role="status">Checking currently permitted membership roster…</p>:page&&<>
 <p className="cg04-muted">Showing {page.items.length} authorized member records on this page.</p>
 <div className="cg04-roster-scroll" role="region" aria-label="Approved member records" tabIndex={0}>
 {canLifecycle&&page.canManage&&<div className="cg04-panel"><h3>Membership status actions</h3><p className="cg04-muted">Select members on this page. Cancellation is permanent; suspension may be resumed. No payment or approval is changed.</p><div className="cg04-buttons"><label>Action<select value={operation} disabled={busy||!!lifecyclePending.current} onChange={e=>setOperation(e.target.value as typeof operation)}><option value="SUSPEND">Suspend</option><option value="RESUME">Resume</option><option value="CANCEL">Cancel permanently</option></select></label><label>Reason<input maxLength={500} value={reason} disabled={busy||!!lifecyclePending.current} onChange={e=>setReason(e.target.value)}/></label><label>Current password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><button disabled={busy||password.length<8||(!lifecyclePending.current&&(!selected.length||reason.trim().length<3))} onClick={()=>void changeStatus()}>{lifecyclePending.current?"Retry original action":"Confirm for "+selected.length+" selected"}</button></div></div>}
 <table><thead><tr>{canLifecycle&&page.canManage&&<th>Select</th>}<th>Member ID</th><th>Member Details</th><th>Membership Type</th><th>Location</th><th>Status</th><th>Join Date</th><th>Expiry Date</th><th>Actions</th></tr></thead>
 <tbody>{page.items.map(m=><tr key={m.ref}>{canLifecycle&&page.canManage&&<td><input type="checkbox" aria-label={"Select "+m.memberNumber} checked={selected.includes(m.ref)} disabled={busy||!!lifecyclePending.current||!m.version||m.status==="CANCELLED"} onChange={e=>setSelected(x=>e.target.checked?[...x,m.ref]:x.filter(v=>v!==m.ref))}/></td>}<td><a href={"/admin/members/"+encodeURIComponent(m.ref)}>{m.memberNumber}</a></td><td><div className="cg04-members-person"><span className="cg04-members-avatar" aria-hidden="true">{m.name.trim().split(/\s+/).slice(0,2).map(part=>part[0]?.toUpperCase()).join("")}</span><div><strong>{m.name}</strong><small>{m.mobile}</small><small>{m.email??"Not provided"}</small></div></div></td><td>{m.plan}</td><td>{m.city} / {m.district}{m.state&&<small className="cg04-member-branch">{m.state}</small>}<small className="cg04-member-branch">{m.branch??"Foundation"}</small></td><td><span className={"cg04-roster-state cg04-state-"+m.status.toLowerCase()}>{human(m.status)}</span></td><td>{m.joinedOn}</td><td>{m.expiresOn??"Lifetime"}</td><td><div className="cg04-member-row-actions"><a href={"/admin/members/"+encodeURIComponent(m.ref)}>View details</a><button type="button" aria-pressed={selectedRef===m.ref} disabled={busy} onClick={()=>setSelectedRef(v=>v===m.ref?null:m.ref)}>Preview card</button></div></td></tr>)}
 {!page.items.length&&<tr><td colSpan={canLifecycle&&page.canManage?9:8}>No approved members match your permitted filters.</td></tr>}</tbody></table></div>
 {chosen&&<section className="cg04-card-preview" aria-label="Non-issued permitted membership card preview">
  <div className="cg04-card-preview-head"><h3>Member card preview</h3><button type="button" onClick={()=>setSelectedRef(null)}>Close preview</button></div>
  <p className="cg04-muted">Preview only — no issued document, signing or verification QR exists yet. Actual CG-19 documents require the approved original signatory and source verification.</p>
  <div className="cg04-card-preview-grid">
   <div className="cg04-card-face"><small>CAREGANGA FOUNDATION · MEMBER</small><strong>{chosen.name}</strong><p>Membership number: {chosen.memberNumber}</p><p>Plan: {chosen.plan} · {human(chosen.category)}</p><p>Current record: {human(chosen.status)}</p><p>Valid until: {chosen.expiresOn??"Lifetime"}</p></div>
   <div className="cg04-card-face cg04-card-face-back"><small>FOUNDATION MEMBERSHIP</small><strong>Eligibility information</strong><p>Branch: {chosen.branch??"Foundation"}</p><p>Joined: {chosen.joinedOn}</p><p>Current status: {human(chosen.status)}</p><p>No verification QR has been issued. This preview is not proof of active membership.</p></div>
  </div>
 </section>}
 <div className="cg04-buttons"><button disabled={!history.length||busy} type="button" onClick={()=>{setCursor(history.at(-1)??"");setHistory(x=>x.slice(0,-1));}}>Previous page</button>
 <button disabled={!page.nextCursor||busy} type="button" onClick={()=>{setHistory(x=>[...x,cursor]);setCursor(page.nextCursor??"");}}>Next page</button></div>
 </>}
 {canIssueDocs&&<MemberDocumentManager memberRef={chosen?.ref} memberNumber={chosen?.memberNumber}/>}
 </section></div><aside className="cg04-members-aside">{page&&<><section className="cg04-panel"><h3>Membership Summary</h3>{page.overview.total>0?<><div role="img" aria-label={`${page.overview.active} active, ${page.overview.expired} expired, ${page.overview.cancelled} cancelled, ${page.overview.suspended} suspended`} className="cg04-members-donut" style={{background:`conic-gradient(#16a34a 0 ${page.overview.active/page.overview.total*100}%, #f59e0b 0 ${(page.overview.active+page.overview.expired)/page.overview.total*100}%, #dc2626 0 ${(page.overview.active+page.overview.expired+page.overview.cancelled)/page.overview.total*100}%, #64748b 0 100%)`}}><div><strong>{page.overview.total}</strong><small>Approved members</small></div></div><div className="cg04-members-legend">{([["Active",page.overview.active,"#16a34a"],["Expired",page.overview.expired,"#f59e0b"],["Cancelled",page.overview.cancelled,"#dc2626"],["Suspended",page.overview.suspended,"#64748b"]] as const).map(([label,n,color])=><div key={label}><span aria-hidden="true" style={{background:color}}/>{label}<strong>{n}</strong></div>)}</div></>:<p className="cg04-muted">No approved members in your permitted scope.</p>}</section><section className="cg04-panel"><h3>{page.overview.byTier?"Membership Types":"Membership Categories"}</h3>{Object.entries(page.overview.byTier??page.overview.byCategory).map(([category,n])=><div key={category} className="cg04-members-distribution"><div><span>{page.overview.byTier?category:human(category)}</span><strong>{page.overview.total?Math.round(n/page.overview.total*100):0}%</strong></div><progress max={Math.max(page.overview.total,1)} value={n} aria-label={category+" membership count"}/><small>{n} members</small></div>)}</section><section className="cg04-panel"><h3>Recent Activities</h3><p className="cg04-muted">Latest confirmed activations and renewals in your permitted member scope.</p>{page.recentActivity?.length?<ul>{page.recentActivity.map((event,i)=><li key={event.memberNumber+":"+event.occurredAt+":"+i}><strong>{event.kind==="ACTIVATE"?"Member activated":"Membership renewed"}</strong><p>{event.name} · {event.memberNumber}</p><small>{new Date(event.occurredAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}</small></li>)}</ul>:<p className="cg04-muted">No confirmed recent membership activities available.</p>}</section></>}{canExport&&<section className="cg04-panel"><h3>Quick Actions</h3><button type="button" disabled={busy||loading} onClick={()=>void exportCsv()}>Download roster report</button></section>}</aside></div>
 </section>;
}
