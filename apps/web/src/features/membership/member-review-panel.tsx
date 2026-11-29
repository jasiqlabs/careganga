"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import type {CG04ReviewPolicy,CG04ReviewPage,CG04ReviewCase,CG04ReviewDecisionResult} from "@careganga/api-contracts";
type Pending={url:string;body:{requestKey:string;expectedRevision:number;action:"APPROVE"|"RETURN"|"REJECT";remarks:string}};
const base="/api/membership/reviews";
async function req<T>(path:string,body?:Record<string,unknown>):Promise<T>{
 const r=await fetch(base+path,{method:body?"POST":"GET",body:body?JSON.stringify(body):undefined,
  headers:body?{"Content-Type":"application/json"}:undefined,cache:"no-store",signal:AbortSignal.timeout(14000)});
 const data=await r.json().catch(()=>null);
 if(!r.ok||data===null)throw Object.assign(new Error(typeof data?.message==="string"?data.message:"Membership review could not be confirmed."),{status:r.status});
 return data as T;
}
const statuses=["ALL","PENDING","SUBMITTED","PENDING_OWNER","RETURNED","REJECTED","OWNER_COMPLETED"] as const;
const categories=["ALL","ANNUAL","LIFETIME","HONORARY","STUDENT","OTHER"] as const;
const paymentStates=["ALL","NOT_DUE","PENDING","AWAITING_BANK_VERIFICATION","VERIFIED","REFUND_PENDING","REFUND_AWAITING_BANK_VERIFICATION","REFUNDED"] as const;
type SearchFilter={q:string;category:string;payment:string;submittedFrom:string;submittedTo:string};
const emptySearch=():SearchFilter=>({q:"",category:"ALL",payment:"ALL",submittedFrom:"",submittedTo:""});
const detailTabs=[
 {key:"OVERVIEW",label:"Overview"},
 {key:"PERSONAL",label:"Personal Info"},
 {key:"MEMBERSHIP",label:"Membership Details"},
 {key:"DOCUMENTS",label:"Documents"},
 {key:"PAYMENT",label:"Payment & Donation"},
 {key:"GENERATED",label:"Generated Documents"},
 {key:"WORKFLOW",label:"Approval Workflow"},
 {key:"COMMUNICATION",label:"Communication",pending:true},
 {key:"ACTIVITY",label:"Activity Log"}
] as const;
type DetailTab=typeof detailTabs[number]["key"];
const money=(minor:string)=>{if(!/^\d{1,15}$/.test(minor))return "Unavailable";const v=BigInt(minor);return (v/100n).toString()+"."+String(v%100n).padStart(2,"0");};
const readable=(s:string)=>s.replaceAll("_"," ").toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase());
export function MemberReviewPanel({canConfigure=false,initialCaseRef,initialStatus="ALL"}:{canConfigure?:boolean;initialCaseRef?:string;initialStatus?:"ALL"|"PENDING"}){
 const [policy,setPolicy]=useState<CG04ReviewPolicy|null>(null),[page,setPage]=useState<CG04ReviewPage|null>(null),[detail,setDetail]=useState<CG04ReviewCase|null>(null);
 const [detailTab,setDetailTab]=useState<DetailTab>("OVERVIEW");
 const [status,setStatus]=useState<string>(initialStatus),[offset,setOffset]=useState(0),[selected,setSelected]=useState<string|null>(initialCaseRef??null),[epoch,setEpoch]=useState(0);
 const [draftSearch,setDraftSearch]=useState<SearchFilter>(emptySearch),[search,setSearch]=useState<SearchFilter>(emptySearch);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[note,setNote]=useState("");
 const [action,setAction]=useState<"APPROVE"|"RETURN"|"REJECT">("APPROVE"),[remarks,setRemarks]=useState(""),[password,setPassword]=useState(""),[retryPassword,setRetryPassword]=useState(""),[configPassword,setConfigPassword]=useState("");
 const pending=useRef<Pending|null>(null),seq=useRef(0);
 const [proofUrl,setProofUrl]=useState<string|null>(null),[proofLabel,setProofLabel]=useState(""),[docRemarks,setDocRemarks]=useState(""),[docPassword,setDocPassword]=useState("");const proofRef=useRef<string|null>(null),proofSeq=useRef(0),docPending=useRef<{path:string;body:Record<string,unknown>}|null>(null);
 const closeProof=()=>{proofSeq.current++;if(proofRef.current)URL.revokeObjectURL(proofRef.current);proofRef.current=null;setProofUrl(null);setProofLabel("");};
 useEffect(()=>{closeProof();setDocRemarks("");setDocPassword("");return()=>{proofSeq.current++;if(proofRef.current)URL.revokeObjectURL(proofRef.current);proofRef.current=null;};},[selected,detailTab,epoch]);
 async function previewProof(file:string){if(!detail||busy)return;closeProof();const generation=++proofSeq.current;setBusy(true);setError("");try{const response=await fetch(base+"/"+detail.caseRef+"/files/"+file+"/download",{cache:"no-store",signal:AbortSignal.timeout(13000)});if(!response.ok)throw Error("Protected proof unavailable.");const mime=(response.headers.get("content-type")??"").split(";")[0];const blob=await response.blob();if(!["image/jpeg","image/png","image/webp","application/pdf"].includes(mime)||blob.size<1||blob.size>10485760)throw Error("Protected proof unavailable.");if(generation!==proofSeq.current||document.visibilityState!=="visible")return;if(mime==="application/pdf"){setProofLabel("PDF verified for download. Use Download protected proof to open it.");return;}const url=URL.createObjectURL(blob);proofRef.current=url;setProofUrl(url);}catch(e){if(generation===proofSeq.current)setError(e instanceof Error?e.message:"Protected proof unavailable.");}finally{setBusy(false);}}
 async function decideProof(file?:{fileRef:string;fileVersion:number},decision?:"VERIFY"|"REJECT"){if(!detail||busy||docPassword.length<8)return;if(!docPending.current){if(!file||!decision||decision==="REJECT"&&docRemarks.trim().length<3)return;docPending.current={path:"/"+detail.caseRef+"/files/"+file.fileRef+"/decide",body:{requestKey:crypto.randomUUID(),expectedRevision:detail.revision,fileVersion:file.fileVersion,decision,remarks:docRemarks.trim()}};}setBusy(true);setError("");try{const cmd=docPending.current!;const result=await req<{confirmed:boolean}>(cmd.path,{...cmd.body,currentPassword:docPassword});if(!result.confirmed)throw Error("Document decision not confirmed.");docPending.current=null;setDocRemarks("");setNote("Document decision recorded.");refresh();}catch(e){if(e&&typeof e==="object"&&"status" in e&&[400,403,409].includes(Number(e.status)))docPending.current=null;setError(e instanceof Error?e.message:"Decision uncertain. Retry the original request.");}finally{setDocPassword("");setBusy(false);}}
 useEffect(()=>{
  const onVisibility=()=>{
   if(document.visibilityState==="hidden"){
    seq.current++;setPage(null);setDetail(null);setLoading(true);
    setPassword("");setRetryPassword("");setConfigPassword("");setDocPassword("");setDocRemarks("");closeProof();
   }else setEpoch(x=>x+1);
  };
  document.addEventListener("visibilitychange",onVisibility);
  return()=>document.removeEventListener("visibilitychange",onVisibility);
 },[]);
 useEffect(()=>{
  if(initialCaseRef){setLoading(false);setError("");return;}
  const n=++seq.current;setLoading(true);setError("");
  void Promise.all([req<CG04ReviewPolicy>("/policy"),req<CG04ReviewPage>("?"+new URLSearchParams({status,offset:String(offset),...search}))])
   .then(([p,list])=>{if(n===seq.current&&document.visibilityState==="visible"){setPolicy(p);setPage(list);if(!list.items.some(x=>x.caseRef===selected))setSelected(null);}})
   .catch(e=>{if(n===seq.current){setPage(null);setError(e.message);if(e.status===401)window.location.assign("/admin/login");}})
   .finally(()=>{if(n===seq.current)setLoading(false);});
  return()=>{seq.current++;};
 },[status,offset,search,epoch,initialCaseRef]);
 useEffect(()=>{
  if(!selected){setDetail(null);return;}let active=true;setDetail(null);if(initialCaseRef)setError("");
  void req<CG04ReviewCase>("/"+selected).then(v=>{if(active&&document.visibilityState==="visible")setDetail(v);})
   .catch(e=>{if(active&&document.visibilityState==="visible"){setError(e.message);if(e.status===401)window.location.assign("/admin/login");}});return()=>{active=false;};
 },[selected,epoch]);
 const refresh=()=>setEpoch(x=>x+1);
 const applySearch=(e:FormEvent)=>{e.preventDefault();
  if(draftSearch.submittedFrom&&draftSearch.submittedTo&&draftSearch.submittedFrom>draftSearch.submittedTo){setError("The start date cannot be after the end date.");return;}
  setError("");setSearch({...draftSearch,q:draftSearch.q.trim()});setOffset(0);setSelected(null);setDetail(null);setPassword("");
 };
 const resetSearch=()=>{setDraftSearch(emptySearch());setSearch(emptySearch());setOffset(0);setSelected(null);setDetail(null);setPassword("");};
 async function configure(e:FormEvent){e.preventDefault();if(busy)return;setBusy(true);setError("");setNote("");
  try{const result=await req<CG04ReviewPolicy>("/policy",{currentPassword:configPassword});
   setPolicy(result);setConfigPassword("");setNote("Original protected membership approval workflow configured.");refresh();
  }catch(e){setError(e instanceof Error?e.message:"Workflow configuration cannot be confirmed.");}
  finally{setBusy(false);setConfigPassword("");}
 }
 const send=async(cmd:Pending,enteredPassword:string)=>{
  if(busy)return;setBusy(true);setError("");setNote("");pending.current=cmd;
  try{const result=await req<CG04ReviewDecisionResult>(cmd.url,{...cmd.body,currentPassword:enteredPassword});
   pending.current=null;setPassword("");setRemarks("");setAction("APPROVE");
   setNote(result.status==="PENDING_OWNER"?"Decision approved. Membership remains pending until the original fee and owner activation are verified.":"Decision recorded as "+result.status+".");
   refresh();
  }catch(e){setError(e instanceof Error?e.message:"Decision result uncertain. Refresh the case before retrying.");}
  finally{setBusy(false);setPassword("");setRetryPassword("");}
 };
 const submit=(e:FormEvent)=>{e.preventDefault();if(!detail||!detail.canDecide||busy||pending.current)return;
  if((action!=="APPROVE"&&remarks.trim().length<3)||password.length<8){setError("Provide a reason for return/reject and your current password.");return;}
  const cmd:Pending={url:"/"+detail.caseRef+"/decide",body:{requestKey:crypto.randomUUID(),expectedRevision:detail.revision,action,remarks:remarks.trim()}};
  void send(cmd,password);
 };
 return <section className="cg04-admin cg04-review"><header className="cg04-header"><div><small>REGISTRATION &amp; APPROVAL</small><h1>{initialCaseRef?"Membership Application Details":"Membership Applications"}</h1><p className="cg04-muted">Review only the original verified applicant and protected case evidence. Approval alone does not activate a member.</p></div></header>
 {!!error&&<p role="alert" className="cg04-error">{error}</p>}{!!note&&<p role="status" className="cg04-panel">{note}</p>}
 {initialCaseRef&&<p><a href="/admin/membership/reviews">← Back to applications</a></p>}{initialCaseRef&&!detail&&!error&&<p role="status">Checking protected application details…</p>}
 {policy&&!policy.configured&&<section className="cg04-panel"><h2>Membership review not configured</h2><p>Applications remain saved but cannot enter review until the protected Foundation approval workflow is configured.</p>
 {canConfigure&&<form onSubmit={e=>void configure(e)}><label>Confirm your current Foundation password<input type="password" required minLength={8} value={configPassword} onChange={e=>setConfigPassword(e.target.value)}/></label><button className="cg04-primary" disabled={busy}>Configure original CG-03 approval</button></form>}
 {!canConfigure&&<p>Ask an authorized Foundation administrator to configure the review process.</p>}</section>}
 {!initialCaseRef&&<section className="cg04-panel"><h2>Review applications</h2>
 <form className="cg04-review-filters" onSubmit={applySearch}>
  <label>Application status<select value={status} onChange={e=>{setStatus(e.target.value);setOffset(0);setSelected(null);setDetail(null);setPassword("");}}>
   {statuses.map(v=><option key={v} value={v}>{v==="ALL"?"All application statuses":readable(v)}</option>)}
  </select></label>
  <label>Search name, phone, email or reference<input type="search" maxLength={100} placeholder="Find original applicant" value={draftSearch.q} onChange={e=>setDraftSearch(x=>({...x,q:e.target.value}))}/></label>
  <label>Membership tier<select value={draftSearch.category} onChange={e=>setDraftSearch(x=>({...x,category:e.target.value}))}>
   {categories.map(v=><option key={v} value={v}>{v==="ALL"?"All tiers":readable(v)}</option>)}
  </select></label>
  <label>Fee verification<select value={draftSearch.payment} onChange={e=>setDraftSearch(x=>({...x,payment:e.target.value}))}>
   {paymentStates.map(v=><option key={v} value={v}>{v==="ALL"?"All payment states":readable(v)}</option>)}
  </select></label>
  <label>Submitted from<input type="date" value={draftSearch.submittedFrom} onChange={e=>setDraftSearch(x=>({...x,submittedFrom:e.target.value}))}/></label>
  <label>Submitted through<input type="date" min={draftSearch.submittedFrom||undefined} value={draftSearch.submittedTo} onChange={e=>setDraftSearch(x=>({...x,submittedTo:e.target.value}))}/></label>
  <div className="cg04-buttons"><button type="submit" disabled={busy||loading}>Search</button>
   <button type="button" disabled={busy||loading} onClick={resetSearch}>Reset</button>
   <button type="button" disabled={busy||loading} onClick={refresh}>Refresh</button></div>
 </form>
 {page&&!loading&&<div className="cg04-review-overview" aria-label="Current Foundation membership review statistics">
  {([
   ["Applications",page.overview.total],
   ["Pending",page.overview.pending],
   ["Approved & activated",page.overview.approved],
   ["Rejected",page.overview.rejected],
   ["Submitted today",page.overview.today],
   ["Average decision time",page.overview.averageDecisionHours===null?"Not available":page.overview.averageDecisionHours+" hours"]
  ] as const).map(([name,value])=><div className="cg04-review-stat" key={name}><small>{name}</small><strong>{value}</strong></div>)}
 </div>}
 {loading?<p role="status">Checking current protected registration cases…</p>:page?<><div className="cg04-roster-scroll" role="region" aria-label="Membership review applications" tabIndex={0}><table><thead><tr><th>Application</th><th>Applicant</th><th>Tier</th><th>Fee status</th><th>Status</th><th>Submitted</th><th>Actions</th></tr></thead><tbody>
 {page.items.map(c=><tr key={c.caseRef}><td>{c.reference}</td><td>{c.name}</td><td>{c.plan} · {readable(c.category)}</td><td>{readable(c.paymentStatus)}</td><td>{readable(c.status)}</td><td>{new Date(c.submittedAt).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"})}</td><td><button type="button" onClick={()=>{setDetail(null);setSelected(c.caseRef);setDetailTab("OVERVIEW");setPassword("");setRemarks("");setAction("APPROVE");}} aria-pressed={selected===c.caseRef}>View application</button> <a href={"/admin/membership/reviews/"+encodeURIComponent(c.caseRef)}>Open details</a></td></tr>)}
 {!page.items.length&&<tr><td colSpan={7}>No membership applications match your permitted filters.</td></tr>}</tbody></table></div>
 <div className="cg04-buttons"><button type="button" disabled={busy||offset===0} onClick={()=>{setOffset(Math.max(0,offset-25));setSelected(null);}}>Previous</button><button type="button" disabled={busy||!page.hasMore} onClick={()=>{setOffset(x=>x+25);setSelected(null);}}>Next</button></div></>:<p>No review data available.</p>}
 </section>}
 {selected&&detail&&detail.caseRef===selected&&<section className="cg04-panel cg04-review-detail" aria-label="Protected membership application details">
 <header className="cg04-member-detail-hero"><div className="cg04-panel cg04-member-identity"><span className="cg04-members-avatar" aria-hidden="true">{detail.source.name.trim().split(/\s+/).slice(0,2).map(p=>p[0]?.toUpperCase()).join("")}</span><div><h2>{detail.source.name}</h2><p>Application ID: <strong>{detail.source.applicationNumber}</strong></p><p>{detail.source.mobile} · {detail.source.email??"Email not provided"}</p><p>{detail.source.district??""}, {detail.source.state??""}</p></div></div><div className="cg04-panel cg04-member-status-panel"><h3>Current Status</h3><strong>{readable(detail.status)}</strong><p>{detail.source.plan}</p></div></header>
 <nav className="cg04-review-tabs" role="tablist" aria-label="Applicant details">
  {detailTabs.map(t=><button key={t.key} type="button" role="tab"
   aria-selected={detailTab===t.key} disabled={"pending" in t&&t.pending}
   title={"pending" in t&&t.pending?"Awaiting original approved source integration":undefined}
   onClick={()=>{setDetailTab(t.key);setPassword("");}}>{t.label}{"pending" in t&&t.pending?" (pending)":""}</button>)}
 </nav>
 <div role="tabpanel" className="cg04-review-tab-panel">
 {detailTab==="OVERVIEW"&&<div className="cg04-review-details">
  <div><strong>Personal Information</strong><p>{detail.source.name}</p><p>{detail.source.mobile}</p><p>{detail.source.email??"No email provided"}</p><p>{detail.source.dateOfBirth?"Date of birth: "+detail.source.dateOfBirth:"Date of birth not provided"}</p><p>{detail.source.gender?"Gender: "+readable(detail.source.gender):"Gender not provided"}</p><p>{detail.source.address}</p></div>
  <div><strong>Membership</strong><p>{detail.source.plan}</p><p>{readable(detail.source.category)} · {detail.source.branch??"Foundation"}</p></div>
  <div><strong>Original approval</strong><p>{readable(detail.status)}</p><p>Documents verified: {detail.files.filter(f=>f.verified).length} of {detail.files.length}</p></div>
  <div><strong>Verified payment state</strong><p>{readable(detail.fee.paymentStatus)}</p><p>Accepted joining fee: {detail.source.currency} {money(detail.source.feeMinor)}</p></div>
 </div>}
 {detailTab==="PERSONAL"&&<div className="cg04-review-details">
  <div><strong>Contact</strong><p>{detail.source.name}</p><p>{detail.source.mobile}</p><p>{detail.source.email??"No email provided"}</p></div>
  <div><strong>Personal details</strong><p>Date of birth: {detail.source.dateOfBirth??"Not provided"}</p><p>Gender: {detail.source.gender?readable(detail.source.gender):"Not provided"}</p><p>Blood group: {detail.source.bloodGroup??"Not provided"}</p></div><div><strong>Registered address</strong><p>{detail.source.address}</p>{detail.source.blockMunicipality&&<p>{detail.source.blockMunicipality}</p>}<p>{detail.source.city} · {detail.source.pinCode}</p><p>{detail.source.district??"District not available"}, {detail.source.state??"State not available"}</p></div>
  <div><strong>Consent</strong><p>Policy: {detail.source.consentVersion}</p><p>Recorded: {new Date(detail.source.consentedAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}</p></div>
  <div><strong>Referral</strong><p>{detail.source.referral||"No referral entered"}</p></div>
 </div>}
 {detailTab==="MEMBERSHIP"&&<div className="cg04-review-details">
  <div><strong>Selected tier</strong><p>{detail.source.plan}</p><p>{readable(detail.source.category)}</p></div>
  <div><strong>Duration</strong><p>{detail.source.durationUnit==="LIFETIME"?"Lifetime":detail.source.durationCount+" "+readable(detail.source.durationUnit)+(detail.source.durationCount===1?"":"s")}</p></div>
  <div><strong>Branch</strong><p>{detail.source.branch??"Foundation"}</p></div>
  <div><strong>Accepted fee</strong><p>{detail.source.currency} {money(detail.source.feeMinor)}</p><p>The original accepted amount never changes with new tier prices.</p></div>
 </div>}
 {detailTab==="DOCUMENTS"&&<><h3>Protected original evidence</h3>
  {detail.canDecide&&<div className="cg04-panel"><p>Review the original evidence before recording a decision. A security scan is not a human verification.</p><label>Document remarks (required for rejection)<textarea maxLength={500} value={docRemarks} onChange={e=>setDocRemarks(e.target.value)}/></label><label>Current Foundation password<input type="password" value={docPassword} autoComplete="current-password" onChange={e=>setDocPassword(e.target.value)}/></label>{docPending.current&&<button disabled={busy||docPassword.length<8} onClick={()=>void decideProof()}>Retry original document decision</button>}</div>}
 {detail.files.length===0?<p>No verified evidence is attached to this review.</p>:
   <div className="cg04-buttons">{detail.files.map(file=><div key={file.fileRef} className="cg04-panel"><p>{readable(file.classification)} · {file.verified?"Verified":"No longer current"}</p>
    <p>Human review: {file.humanDecision?readable(file.humanDecision):"Not reviewed"}{file.remarks?" — "+file.remarks:""}</p>{file.verified&&["SUBMITTED","PENDING_OWNER"].includes(detail.status)&&<><button disabled={busy} onClick={()=>void previewProof(file.fileRef)}>Preview</button> <a href={base+"/"+detail.caseRef+"/files/"+file.fileRef+"/download"}>Download protected proof</a></>}{detail.canDecide&&file.verified&&!file.humanDecision&&<div className="cg04-buttons"><button disabled={busy||!!docPending.current||docPassword.length<8} onClick={()=>void decideProof(file,"VERIFY")}>Verify</button><button disabled={busy||!!docPending.current||docPassword.length<8||docRemarks.trim().length<3} onClick={()=>void decideProof(file,"REJECT")}>Reject</button></div>}
   </div>)}</div>}{proofUrl&&<div className="cg04-panel"><button type="button" onClick={closeProof}>Close preview</button><img src={proofUrl} alt="Protected document preview" style={{maxWidth:"100%",maxHeight:500,objectFit:"contain"}}/></div>}{proofLabel&&<p>{proofLabel}</p>}
 </>}
 {detailTab==="GENERATED"&&<><h3>Original issued membership documents</h3>
 {detail.documentPack?<><p>Current issue: <strong>{readable(detail.documentPack.status)}</strong> · revision {detail.documentPack.issueRevision}{detail.documentPack.issuedAt?" · "+new Date(detail.documentPack.issuedAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"}):""}</p>
  {detail.documentPack.files.length>0?<div className="cg04-review-details">{detail.documentPack.files.map(doc=><div key={doc.kind}><strong>{doc.kind==="CARD"?"Member card (front/back)":doc.kind==="CERTIFICATE"?"Membership certificate":"Welcome letter"}</strong><p>{readable(doc.status)}</p></div>)}</div>:<p>No verified document files have been recorded for this issue.</p>}
  <p className="cg04-muted">This panel displays original CG-19 state only. Issuance and authenticated downloads are restricted to the separate authorized document tools and member account.</p>
 </>:<p>No original membership document pack has been issued for this application.</p>}
 </>}
 {detailTab==="PAYMENT"&&<><h3>Membership fee verification</h3>
  <div className="cg04-review-details">
   <div><strong>Accepted fee</strong><p>{detail.source.currency} {money(detail.fee.feeMinor)}</p></div>
   <div><strong>Payment status</strong><p>{readable(detail.fee.paymentStatus)}</p></div>
   <div><strong>Bank verified amount</strong><p>{detail.fee.currency} {money(detail.fee.verifiedMinor)}</p></div>
   <div><strong>Refund status</strong><p>{detail.fee.refundRequired?"Verified original fee requires a refund":detail.fee.paymentStatus==="REFUNDED"?"Verified refund completed":"No outstanding verified refund indicated"}</p></div>
  </div><p className="cg04-muted">Only the existing CG-09 verified finance source can confirm payment or refund. Donation records belong to Finance and are not inferred from membership fees.</p>
 </>}
 {detailTab==="WORKFLOW"&&<><h3>Current protected review</h3><p>Status: {readable(detail.status)}. Approval alone does not issue membership or confirm payment.</p>
 {detail.canDecide&&<form className="cg04-review-decision" onSubmit={submit}><h3>Independent protected decision</h3><label>Decision<select value={action} onChange={e=>setAction(e.target.value as typeof action)}><option value="APPROVE" disabled={detail.documentReviewComplete===false}>Approve (pending owner completion)</option><option value="RETURN">Return for correction</option><option value="REJECT">Reject</option></select></label>
 <label>Reason / reviewer remarks<textarea value={remarks} onChange={e=>setRemarks(e.target.value)} maxLength={500} required={action!=="APPROVE"}/></label>
 <label>Current Foundation password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={8}/></label>
 <button type="submit" className="cg04-primary" disabled={busy||!!pending.current||action==="APPROVE"&&detail.documentReviewComplete===false}>Confirm protected decision</button></form>}
 {!detail.canDecide&&<p className="cg04-muted">No decision action is available to your role or in the current case status.</p>}
 </>}
 {detailTab==="ACTIVITY"&&<><h3>Original review history</h3><ol>
  {detail.timeline.map((event,i)=><li key={i}>{readable(event.action)} · {event.reviewer} · {new Date(event.occurredAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}</li>)}
 </ol>{detail.timeline.length===0&&<p>No committed review events are available.</p>}</>}
 </div>
 </section>}
 {pending.current&&<section className="cg04-panel" role="status"><p>The decision outcome is uncertain. Check the current case before retrying the exact original request.</p><button disabled={busy} onClick={refresh}>Refresh case</button><label>Re-enter current password to verify the original decision<input type="password" value={retryPassword} onChange={e=>setRetryPassword(e.target.value)} minLength={8}/></label><button disabled={busy||retryPassword.length<8} onClick={()=>void send(pending.current!,retryPassword)}>Retry original decision</button></section>}
 </section>;
}
