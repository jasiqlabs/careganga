"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import styles from "./campaign-review-workspace.module.css";
import {ArrowLeft,ClipboardCheck,Search,RefreshCw,Eye,CheckCircle,Clock,ShieldCheck,Settings,ChevronLeft,ChevronRight} from "lucide-react";
type Item={caseRef:string;reference:string;status:string;revision:number;title:string;campaign:string;canDecide:boolean;submittedAt:string};
type Page={items:Item[];offset:number;hasMore:boolean};
type Policy={configured:boolean;version:number};
type Frozen={title:string;category:string;goalMinor:string|null;startAt:string|null;endAt:string|null;
 projectRef:string|null;eventRef:string|null;steps:Record<string,unknown>};
type Case={caseRef:string;reference:string;status:string;revision:number;canDecide:boolean;source:Frozen;
 history:{action:string;remarks:string;at:string;actor:string}[]};
type Decision="APPROVE"|"RETURN"|"REJECT";
const statuses:Record<string,string>={ALL:"All statuses",SUBMITTED:"Pending review",RETURNED:"Returned for correction",REJECTED:"Rejected",OWNER_COMPLETED:"Approved",PENDING_OWNER:"Approval in progress",APPROVED:"Approved"};
const statusLabel=(s:string)=>statuses[s]??s.toLowerCase().replaceAll("_"," ").replace(/^./,v=>v.toUpperCase());
const historyLabel=(s:string)=>({SUBMIT:"Submitted for verification",APPROVE:"Approved",RETURN:"Returned for correction",REJECT:"Rejected",OWNER_COMPLETED:"Approval completed"} as Record<string,string>)[s]??statusLabel(s);
const dateText=(s:string|null)=>{if(!s)return "Not set";const d=new Date(s);return Number.isNaN(d.getTime())?"Not available":d.toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric",timeZone:"Asia/Kolkata"});};
async function request<T>(path:string,method:"GET"|"POST"="GET",body?:Record<string,unknown>):Promise<T>{
 const r=await fetch("/api/campaign-reviews"+(path.startsWith("?")?path:path?"/"+path:""),{method,cache:"no-store",
  headers:body?{"Content-Type":"application/json"}:undefined,body:body?JSON.stringify(body):undefined,
  signal:AbortSignal.timeout(16000)});
 const v:unknown=await r.json().catch(()=>null);
 if(!r.ok||v===null)throw Object.assign(Error(v&&typeof v==="object"&&"message" in v&&typeof v.message==="string"?
   v.message:"Cannot confirm current campaign review."),{status:r.status});
 return v as T;
}
const rupees=(minor:string|null)=>{try{
 if(minor===null||!/^[0-9]+$/.test(minor))return "Not entered";
 const v=BigInt(minor);return "₹"+(v/100n).toLocaleString("en-IN")+"."+(v%100n).toString().padStart(2,"0");
 }catch{return "Not available";}};
export function CampaignReviewWorkspace({canConfigure,canViewCampaigns=false,initialStatus="ALL"}:{canConfigure:boolean;canViewCampaigns?:boolean;initialStatus?:string}){
 const [list,setList]=useState<Item[]>([]),[caseData,setCaseData]=useState<Case|null>(null);
 const [policy,setPolicy]=useState<Policy|null>(null),[filter,setFilter]=useState(initialStatus==="SUBMITTED"?"SUBMITTED":"ALL");
 const [q,setQ]=useState(""),[search,setSearch]=useState(""),[offset,setOffset]=useState(0),[more,setMore]=useState(false);
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(false);
 const [notice,setNotice]=useState(""),[error,setError]=useState("");
 const [action,setAction]=useState<Decision>("APPROVE"),[remarks,setRemarks]=useState(""),
  [password,setPassword]=useState(""),[setupPassword,setSetupPassword]=useState("");
 const seq=useRef(0),pending=useRef<{key:string;ref:string;revision:number;action:Decision;remarks:string}|null>(null);
 const refresh=useCallback(async()=>{
  const i=++seq.current;setLoading(true);
  try{
   const result=await request<Page>("?"+new URLSearchParams({status:filter,q:search,offset:String(offset)}));
   if(i===seq.current){setList(result.items);setMore(result.hasMore);setError("");}
  }catch(e){if(i===seq.current){setList([]);setError(e instanceof Error?e.message:"Review queue unavailable.");}}
  finally{if(i===seq.current)setLoading(false);}
 },[filter,search,offset]);
 useEffect(()=>{void refresh();void request<Policy>("policy").then(setPolicy).catch(()=>setPolicy(null));
  return()=>{seq.current++;};
 },[refresh]);
 const open=async(c:Item)=>{
  if(busy||loading||pending.current)return;setLoading(true);setError("");setNotice("");
  try{const x=await request<Case>(c.caseRef);setCaseData(x);setAction("APPROVE");setRemarks("");setPassword("");}
  catch(e){setError(e instanceof Error?e.message:"Review details unavailable.");}
  finally{setLoading(false);}
 };
 const configure=async()=>{
  if(busy||!canConfigure||!setupPassword)return;setBusy(true);setError("");
  try{const p=await request<Policy>("policy","POST",{currentPassword:setupPassword});
   setPolicy(p);setSetupPassword("");setNotice("Campaign verification is now configured.");
  }catch(e){setError(e instanceof Error?e.message:"Campaign review configuration not confirmed.");}
  finally{setBusy(false);}
 };
 const decide=async()=>{
  if(busy||!caseData||!caseData.canDecide||!password)return;setBusy(true);setError("");
  if(!pending.current)pending.current={key:crypto.randomUUID(),ref:caseData.caseRef,
   revision:caseData.revision,action,remarks:remarks.trim()};
  const cmd=pending.current;
  try{
   await request(cmd.ref+"/decide","POST",{requestKey:cmd.key,expectedRevision:cmd.revision,
    action:cmd.action,remarks:cmd.remarks,currentPassword:password});
   pending.current=null;setPassword("");setRemarks("");
   setNotice("Review decision saved. Approved campaigns can be published from All Campaigns.");
   const x=await request<Case>(cmd.ref);setCaseData(x);void refresh();
  }catch(e){
   const status=e&&typeof e==="object"&&"status" in e?Number(e.status):0;
   if(status>0&&status<500&&![408,429].includes(status))pending.current=null;
   setError(e instanceof Error?e.message:"The review result could not be confirmed. Retry the original decision before starting another.");
  }finally{setBusy(false);}
 };
 const alerts=<>{error&&<p role="alert" className={styles.error}>{error}</p>}{notice&&<p role="status" className={styles.success}>{notice}</p>}{pending.current&&<p role="alert" className={styles.warning}>The previous decision may have been saved. Retry the same decision before reviewing another campaign.</p>}</>;
 const badge=(s:string)=><span className={styles.badge} data-status={s}>{statusLabel(s)}</span>;
 if(caseData)return <section className={styles.workspace} aria-label="Campaign review details">
  <header className={styles.heading}><div className={styles.headingMain}><span className={styles.headingIcon}><ClipboardCheck size={24}/></span><div><h1>{caseData.canDecide?"Review Campaign":"Verification History"}</h1><p>{caseData.reference} · {caseData.source.title}</p></div></div><button type="button" className={styles.secondary} disabled={busy||!!pending.current} onClick={()=>{setCaseData(null);setPassword("");setError("");setNotice("");}}><ArrowLeft size={16}/> Back to Verification</button></header>
  {alerts}
  <div className={styles.detailGrid}>
   <div className={styles.stack}><section className={styles.panel}><div className={styles.panelHeading}><h2>Campaign information</h2>{badge(caseData.status)}</div><h3 className={styles.campaignTitle}>{caseData.source.title}</h3><dl className={styles.facts}><div><dt>Application reference</dt><dd>{caseData.reference}</dd></div><div><dt>Category</dt><dd>{caseData.source.category||"Not set"}</dd></div><div><dt>Fundraising target</dt><dd>{rupees(caseData.source.goalMinor)}</dd></div><div><dt>Campaign dates</dt><dd>{dateText(caseData.source.startAt)} – {dateText(caseData.source.endAt)}</dd></div></dl></section>
   <section className={styles.panel}><h2>Decision history</h2>{caseData.history.length===0?<p className={styles.muted}>No review activity yet.</p>:<ol className={styles.timeline}>{caseData.history.map((h,i)=><li key={i}><span className={styles.timelineIcon}><Clock size={16}/></span><div><strong>{historyLabel(h.action)}</strong><p>{h.actor} · {new Date(h.at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}</p>{h.remarks&&<p className={styles.remarks}>{h.remarks}</p>}</div></li>)}</ol>}</section></div>
   <aside className={styles.stack}>{caseData.canDecide&&<section className={styles.panel}><h2>Review decision</h2><p className={styles.muted}>Review the submitted campaign and choose a decision.</p><form className={styles.form} onSubmit={e=>{e.preventDefault();void decide();}}>
    <label>Decision<select value={action} disabled={busy||!!pending.current} onChange={e=>setAction(e.target.value as Decision)}><option value="APPROVE">Approve campaign</option><option value="RETURN">Return for correction</option><option value="REJECT">Reject campaign</option></select></label>
    <label>Remarks {action==="APPROVE"?"(optional)":"(required)"}<textarea placeholder="Add your review comments..." value={remarks} maxLength={500} disabled={busy||!!pending.current} onChange={e=>setRemarks(e.target.value)}/></label>
    <label>Confirm your password<input type="password" autoComplete="current-password" required minLength={8} disabled={busy} value={password} onChange={e=>setPassword(e.target.value)}/></label>
    <button type="submit" className={styles.primary} data-decision={action} disabled={busy||password.length<8||(action!=="APPROVE"&&remarks.trim().length<3)}>{busy?"Saving decision…":pending.current?"Retry original decision":action==="APPROVE"?"Approve Campaign":action==="RETURN"?"Return for Correction":"Reject Campaign"}</button>
   </form></section>}
   <section className={styles.info}><ShieldCheck size={20}/><div><strong>Independent verification</strong><p>An independent, authorized reviewer must confirm the decision. Approval alone does not publish the campaign.</p></div></section></aside>
  </div>
 </section>;
 return <section className={styles.workspace} aria-label="Campaign verification">
  <header className={styles.heading}><div className={styles.headingMain}><span className={styles.headingIcon}><ClipboardCheck size={24}/></span><div><h1>Campaign Verification</h1><p>Review submitted campaigns and track approval decisions.</p></div></div>{canViewCampaigns&&<a href="/admin/campaigns" className={styles.secondary}><ArrowLeft size={16}/> Back to Campaigns</a>}</header>
  {alerts}
  {policy&&!policy.configured&&<section className={styles.panel}><div className={styles.panelHeading}><h2><Settings size={18}/> Verification setup required</h2></div><p className={styles.muted}>A Foundation administrator must configure verification before campaigns can be submitted.</p>{canConfigure&&<form className={styles.setup} onSubmit={e=>{e.preventDefault();void configure();}}><label>Confirm your password<input type="password" autoComplete="current-password" value={setupPassword} minLength={8} required onChange={e=>setSetupPassword(e.target.value)}/></label><button className={styles.primary} type="submit" disabled={busy||setupPassword.length<8}>Configure Verification</button></form>}</section>}
  <section className={styles.panel}><div className={styles.panelHeading}><h2><Search size={17}/> Search &amp; Filters</h2></div><form className={styles.filters} onSubmit={e=>{e.preventDefault();setOffset(0);setSearch(q.trim());}}>
   <label>Search campaign<input placeholder="Campaign title or reference" value={q} maxLength={80} onChange={e=>setQ(e.target.value)}/></label>
   <label>Verification status<select value={filter} onChange={e=>{setFilter(e.target.value);setOffset(0);}}>{["ALL","SUBMITTED","RETURNED","REJECTED","OWNER_COMPLETED"].map(v=><option key={v} value={v}>{statusLabel(v)}</option>)}</select></label>
   <div className={styles.filterActions}><button type="submit" className={styles.primary} disabled={busy||loading}><Search size={15}/> Search</button><button type="button" className={styles.secondary} disabled={busy||loading} onClick={()=>void refresh()}><RefreshCw size={15}/> Refresh</button></div>
  </form></section>
  <section className={styles.panel} aria-label="Verification records"><div className={styles.panelHeading}><h2>Verification records</h2><span className={styles.muted}>{loading?"Loading…":list.length+" on this page"}</span></div>
   <div className={styles.tabs} aria-label="Verification status filters">{["ALL","SUBMITTED","OWNER_COMPLETED","RETURNED","REJECTED"].map(v=><button key={v} type="button" aria-pressed={filter===v} onClick={()=>{setFilter(v);setOffset(0);}}>{v==="ALL"?"All":statusLabel(v)}</button>)}</div>
   {loading&&<p className={styles.empty} role="status">Loading campaign verification records…</p>}
   {!loading&&!list.length&&!error&&<div className={styles.empty}><ClipboardCheck size={32}/><strong>No matching campaigns</strong><span>Submitted campaigns will appear here.</span></div>}
   {!loading&&list.length>0&&<div className={styles.tableWrap}><table className={styles.table}><thead><tr><th scope="col">Campaign</th><th scope="col">Reference</th><th scope="col">Submitted on</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead><tbody>{list.map(c=><tr key={c.caseRef}><td><strong>{c.title}</strong></td><td>{c.reference}</td><td>{dateText(c.submittedAt)}</td><td>{badge(c.status)}</td><td><button type="button" className={c.canDecide?styles.primary:styles.secondary} disabled={busy||loading||!!pending.current} onClick={()=>void open(c)}>{c.canDecide?<CheckCircle size={15}/>:<Eye size={15}/>} {c.canDecide?"Review":"View History"}</button></td></tr>)}</tbody></table></div>}
   <div className={styles.pagination}><span>Page {Math.floor(offset/25)+1}</span><div><button type="button" className={styles.secondary} disabled={offset===0||busy||loading} onClick={()=>setOffset(v=>Math.max(0,v-25))}><ChevronLeft size={15}/> Previous</button><button type="button" className={styles.secondary} disabled={!more||busy||loading} onClick={()=>setOffset(v=>v+25)}>Next <ChevronRight size={15}/></button></div></div>
  </section>
 </section>;
}
