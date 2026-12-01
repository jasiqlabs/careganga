"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import Link from "next/link";
import {ArrowLeft,CheckCircle2,Clock,FileCheck2,RefreshCw} from "lucide-react";
import {HealthSelect} from "./health-select";
type Case={caseRef:string;reference:string;title:string;status:string;revision:number};
type Content={description:string;services:string[];facilities:string[];
 hoursNote:string;publicEmail:string;faqs:{question:string;answer:string}[];
 media:string[]};
type Detail={caseRef:string;reference:string;title:string;centerRef:string;
 status:string;revision:number;
 content:Content|null;isCurrentPublished:boolean;
 publicationGeneration:number|null;approvedRevisionRef:string|null;
 requiresIndependentReviewer:boolean};
async function api<T>(path:string,init?:RequestInit){
 const r=await fetch("/api/health/content-reviews/"+path,{
  ...init,cache:"no-store",credentials:"same-origin"});
 const data:unknown=await r.json().catch(()=>null);
 if(!r.ok)throw Error(data&&typeof data==="object"&&"message" in data&&
  typeof data.message==="string"?data.message:"Review outcome could not be confirmed.");
 return data as T;
}
export function CenterContentReviewInbox({canPublish}:{canPublish:boolean}){
 const [cases,setCases]=useState<Case[]>([]);
 const [detail,setDetail]=useState<Detail|null>(null);
 const [action,setAction]=useState<"APPROVE"|"RETURN"|"REJECT">("APPROVE");
 const [remarks,setRemarks]=useState(""),[password,setPassword]=useState("");
 const [publicationPassword,setPublicationPassword]=useState("");
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const [busy,setBusy]=useState(false);
 const [uncertain,setUncertain]=useState(false),key=useRef(""),epoch=useRef(0);
 const load=useCallback(async()=>{
  const n=++epoch.current;
  try{
   const records=await api<{cases:Case[]}>("list");
   if(n===epoch.current)setCases(records.cases);
  }catch(e){if(n===epoch.current)setError(
   e instanceof Error?e.message:"Review queue cannot be checked.");}
 },[]);
 useEffect(()=>{void load();return()=>{epoch.current++};},[load]);
 async function select(ref:string){
  const n=++epoch.current;setDetail(null);setError("");setNotice("");
  try{
   const data=await api<Detail>(encodeURIComponent(ref));
   if(n===epoch.current){setDetail(data);setPassword("");setPublicationPassword("");
    key.current="";setUncertain(false);}
  }catch(e){if(n===epoch.current)setError(
   e instanceof Error?e.message:"Current review unavailable.");}
 }
 async function decide(){
  if(!detail||busy||uncertain||password.length<8||
    !["SUBMITTED","IN_REVIEW"].includes(detail.status))return;
  setBusy(true);setError("");setNotice("");
  if(!key.current)key.current=crypto.randomUUID();
  try{
   const currentRef=detail.caseRef;
   const response=await api<{status:string}>(encodeURIComponent(currentRef)+"/decide",{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({requestKey:key.current,expectedRevision:detail.revision,
     action,remarks,currentPassword:password})
   });
   setPassword("");key.current="";
   await load();await select(currentRef);
   setNotice(response.status==="PENDING_OWNER"?
    "Independent approval recorded. Foundation must separately publish this reviewed version.":
    "The decision is recorded in the original approval history.");
  }catch(e){setUncertain(true);setPassword("");setError(
   e instanceof Error?e.message:"Decision outcome uncertain. Refresh original review.");}
  finally{setBusy(false);}
 }
 async function publish(){
  if(!detail||busy||uncertain||!canPublish||publicationPassword.length<8||
    detail.status!=="PENDING_OWNER")return;
  setBusy(true);setError("");setNotice("");
  try{
   const ref=detail.caseRef;
   const r=await fetch("/api/health-network/my-centers/content/reviews/"+
    encodeURIComponent(ref)+"/apply",{
    method:"POST",credentials:"same-origin",cache:"no-store",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({currentPassword:publicationPassword})
   });
   const data:unknown=await r.json().catch(()=>null);
   if(!r.ok)throw Error(data&&typeof data==="object"&&"message" in data&&
    typeof data.message==="string"?data.message:
    "Publication was not confirmed. Refresh the original case.");
   setPublicationPassword("");await load();await select(ref);
   setNotice("Independently approved center presentation was published.");
  }catch(e){setUncertain(true);setError(
   e instanceof Error?e.message:"Publication unconfirmed. Recheck the original case.");}
  finally{setBusy(false);}
 }
 async function withdraw(){
  if(!detail||busy||uncertain||!canPublish||publicationPassword.length<8||
    !detail.isCurrentPublished||detail.publicationGeneration===null||
    !detail.approvedRevisionRef)return;
  setBusy(true);setError("");setNotice("");
  try{
   const r=await fetch("/api/health-network/my-centers/"+
    encodeURIComponent(detail.centerRef)+"/content/withdraw",{
    method:"POST",credentials:"same-origin",cache:"no-store",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({currentPassword:publicationPassword,
      expectedGeneration:detail.publicationGeneration,
      approvedRevisionRef:detail.approvedRevisionRef})
   });
   const data:unknown=await r.json().catch(()=>null);
   if(!r.ok)throw Error(data&&typeof data==="object"&&"message" in data&&
    typeof data.message==="string"?data.message:
    "Withdrawal was not confirmed. Recheck the published center.");
   setPublicationPassword("");await load();await select(detail.caseRef);
   setNotice("Approved center presentation was withdrawn from public pages.");
  }catch(e){setUncertain(true);setError(
   e instanceof Error?e.message:"Withdrawal outcome unconfirmed.");}
  finally{setBusy(false);}
 }
 return <section className="role-workspace cg-health-workspace">
  <div className="cg-hstats-grid" aria-label="Content review summary">
   <div className="cg-hstat-card cg-hstat-card--green">
    <div className="cg-hstat-icon cg-hstat-icon--green"><FileCheck2 size={19} aria-hidden="true"/></div>
    <div className="cg-hstat-meta">
     <span className="cg-hstat-label">Loaded Cases</span>
     <strong className="cg-hstat-value">{cases.length}</strong>
    </div>
   </div>
   <div className="cg-hstat-card cg-hstat-card--amber">
    <div className="cg-hstat-icon cg-hstat-icon--amber"><Clock size={19} aria-hidden="true"/></div>
    <div className="cg-hstat-meta">
     <span className="cg-hstat-label">Awaiting Review</span>
     <strong className="cg-hstat-value">{cases.filter(c=>["SUBMITTED","IN_REVIEW"].includes(c.status)).length}</strong>
    </div>
   </div>
   <div className="cg-hstat-card cg-hstat-card--blue">
    <div className="cg-hstat-icon cg-hstat-icon--blue"><CheckCircle2 size={19} aria-hidden="true"/></div>
    <div className="cg-hstat-meta">
     <span className="cg-hstat-label">Approved / Completed</span>
     <strong className="cg-hstat-value">{cases.filter(c=>["PENDING_OWNER","OWNER_COMPLETED"].includes(c.status)).length}</strong>
    </div>
   </div>
  </div>
  <div className="cg14-reg-card">
   <div className="cg14-reg-head">
    <h2 style={{margin:0,color:"#fff",fontSize:".92rem",display:"flex",alignItems:"center",gap:"7px"}}><FileCheck2 size={16} aria-hidden="true"/> Center content reviews</h2>
    <div className="cg-hcard-actions">
     <button type="button" className="cg-hpill-btn" disabled={busy} onClick={()=>{void load();if(detail)void select(detail.caseRef);}}>
      <RefreshCw size={13} aria-hidden="true"/> Refresh original review</button>
     <Link className="cg-hpill-btn" href="/admin/health-network" aria-label="Back to Healthcare Providers" title="Back to Healthcare Providers" style={{padding:".32rem .55rem"}}><ArrowLeft size={16} aria-hidden="true"/></Link>
    </div>
   </div>
   <div className="cg14-reg-body">
    <p className="muted" style={{margin:0,fontSize:".8rem"}}>Independent CG-03 verification of each immutable center presentation. Only Foundation approvers can decide; the submitter cannot approve.</p>
    {!!error&&<p className="notice error" role="alert">{error}</p>}
    {!!notice&&<p className="notice" role="status">{notice}</p>}
    {cases.length===0&&<p style={{margin:0,fontSize:".82rem",color:"#6B7280"}}>No content review cases currently visible.</p>}
    {cases.length>0&&<div className="toolbar">
     {cases.map(c=><button type="button" className="cg-hbtn-outline" key={c.caseRef}
      aria-pressed={detail?.caseRef===c.caseRef}
      onClick={()=>void select(c.caseRef)}>
      {c.reference} · {c.title} · {c.status.replaceAll("_"," ")}</button>)}
    </div>}
   </div>
  </div>
  {detail&&<article className="cg-hcard">
   <div className="cg-hcard-header">
    <h2>{detail.title}</h2>
    <span className="cg-hbadge cg-hbadge--submitted">{detail.status.replaceAll("_"," ")}</span>
   </div>
   <div className="cg-hcard-body" style={{display:"grid",gap:"12px"}}>
   <p style={{margin:0}}>Review: <strong>{detail.reference}</strong> · {detail.status.replaceAll("_"," ")}</p>
   {!detail.content&&<p style={{margin:0}}>This review is not awaiting another decision.
    Refresh the original center status to check its outcome.</p>}
   {canPublish&&["PENDING_OWNER","OWNER_COMPLETED"].includes(detail.status)&&
    <div className="cg14-subbox">
     <label className="cg14-field" style={{maxWidth:"360px"}}>
      <span>Confirm publication change with your current Foundation password</span>
      <input type="password" autoComplete="new-password" placeholder="Min 8 characters"
       value={publicationPassword} disabled={busy}
       onChange={e=>setPublicationPassword(e.target.value)}/>
     </label>
    </div>}
   {detail.status==="PENDING_OWNER"&&canPublish&&
     <div><button type="button" className="cg14-btn-green" disabled={busy||uncertain||publicationPassword.length<8}
      onClick={()=>void publish()}>
      <CheckCircle2 size={14} aria-hidden="true"/> Publish independently approved content
     </button></div>}
   {detail.status==="OWNER_COMPLETED"&&detail.isCurrentPublished&&canPublish&&
     <div><button type="button" className="cg-hbtn-outline" disabled={busy||uncertain||publicationPassword.length<8}
      onClick={()=>void withdraw()}>
      Withdraw currently published center presentation
     </button></div>}
   {detail.status==="OWNER_COMPLETED"&&!detail.isCurrentPublished&&
    <p role="status" style={{margin:0}}>This reviewed version is not currently published.
     Only the current approved presentation can be withdrawn.</p>}
   {detail.content&&<>
    <div className="cg14-subbox">
     <div className="cg14-subbox-head"><span>Submitted content (read-only)</span></div>
     <p style={{margin:0,fontSize:".83rem"}}>{detail.content.description}</p>
     <div className="cg14-form-grid-4">
      <div><strong style={{fontSize:".76rem",color:"#374151"}}>Declared services</strong>
       <ul style={{margin:"4px 0 0",paddingLeft:"18px",fontSize:".8rem"}}>{detail.content.services.map(x=><li key={x}>{x}</li>)}</ul>
      </div>
      <div><strong style={{fontSize:".76rem",color:"#374151"}}>Facilities</strong>
       <ul style={{margin:"4px 0 0",paddingLeft:"18px",fontSize:".8rem"}}>{detail.content.facilities.map(x=><li key={x}>{x}</li>)}</ul>
      </div>
      <div><strong style={{fontSize:".76rem",color:"#374151"}}>Working hours note</strong>
       <p style={{margin:"4px 0 0",fontSize:".8rem"}}>{detail.content.hoursNote||"Not provided"}</p>
      </div>
      <div><strong style={{fontSize:".76rem",color:"#374151"}}>Public contact email</strong>
       <p style={{margin:"4px 0 0",fontSize:".8rem"}}>{detail.content.publicEmail||"Not provided"}</p>
      </div>
     </div>
    </div>
    {detail.content.media.length>0&&<div className="cg14-subbox">
     <div className="cg14-subbox-head"><span>Submitted, scanned center photos</span></div>
     <p style={{margin:0,fontSize:".77rem",color:"#4B5563"}}>Images are sourced only from this immutable CG-03 review, verified by CG-19.</p>
     <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,240px),1fr))",gap:12}}>
      {detail.content.media.map(file=><figure key={file} style={{margin:0}}>
       {/* eslint-disable-next-line @next/next/no-img-element */}
       <img loading="lazy" width="450" height="280" alt="Submitted facility photo for independent review"
        style={{width:"100%",height:"auto",borderRadius:10}}
        src={"/api/documents/health-center-content/reviews/"+
         encodeURIComponent(detail.caseRef)+"/photos/"+encodeURIComponent(file)}/>
      </figure>)}
     </div>
    </div>}
    {detail.content.faqs.length>0&&<div className="cg14-subbox">
     <div className="cg14-subbox-head"><span>Center questions</span></div>
     {detail.content.faqs.map((f,i)=><div key={i}>
      <p style={{margin:0,fontSize:".82rem"}}><strong>{f.question}</strong></p><p style={{margin:"2px 0 0",fontSize:".8rem",color:"#4B5563"}}>{f.answer}</p>
     </div>)}
    </div>}
    <div className="cg14-form-grid-4">
     <div className="cg14-field">
      <span>Review decision</span>
      <HealthSelect size="sm" ariaLabel="Review decision" value={action}
       options={[
        {value:"APPROVE",label:"Approve this frozen version"},
        {value:"RETURN",label:"Return for correction"},
        {value:"REJECT",label:"Reject"}
       ]}
       onChange={v=>{setAction(v as "APPROVE"|"RETURN"|"REJECT");key.current="";}}/>
     </div>
     <label className="cg14-field">
      <span>Confirm with your current Foundation password *</span>
      <input type="password" autoComplete="new-password" placeholder="Min 8 characters" value={password}
       onChange={e=>{setPassword(e.target.value);key.current="";}}/>
     </label>
     <label className="cg14-field" style={{gridColumn:"span 2"}}>
      <span>Reviewer remarks (optional)</span>
      <input value={remarks} maxLength={500} placeholder="Optional review note"
       onChange={e=>{setRemarks(e.target.value);key.current="";}}/>
     </label>
    </div>
    <div><button type="button" className="cg14-btn-green" disabled={busy||uncertain||password.length<8}
     onClick={()=>void decide()}><CheckCircle2 size={14} aria-hidden="true"/> {busy?"Confirming…":"Record independent decision"}</button></div>
   </>}
   {uncertain&&<p className="notice error" role="alert">Your last decision could have succeeded.
    Reopen the original review to check before retrying.</p>}
   </div>
  </article>}
 </section>;
}
