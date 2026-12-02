"use client";
import {PortalLoginToggle} from "../../shared/portal-login-toggle";
import {useEffect,useRef,useState,type FormEvent,type ReactNode} from "react";
import {useRouter} from "next/navigation";
import {House,UserRound,Award,FileText,Receipt,IdCard,MessagesSquare,Workflow,History,Eye,Download,ExternalLink,Phone,Mail,CalendarDays,MapPin,Star,Clock,CheckCircle2,XCircle,Undo2,ShieldCheck,LockKeyhole,Send} from "lucide-react";
import styles from "./members-reference.module.css";
import {MemberPdfCard,MemberPdfDownload} from "./member-pdf-actions";
import {MemberDocumentManager} from "./member-document-manager";
import {MemberOnlinePayment} from "./member-online-payment";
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
const statuses=["ALL","SUBMITTED","PENDING_OWNER","RETURNED","REJECTED","OWNER_COMPLETED"] as const;
const categories=["ALL","ANNUAL","LIFETIME","HONORARY","STUDENT","OTHER"] as const;
const paymentStates=["ALL","NOT_DUE","PENDING","GATEWAY_CAPTURED","AWAITING_BANK_VERIFICATION","VERIFIED","REFUND_PENDING","REFUND_AWAITING_BANK_VERIFICATION","REFUNDED"] as const;
type SearchFilter={q:string;category:string;payment:string;submittedFrom:string;submittedTo:string};
const emptySearch=():SearchFilter=>({q:"",category:"ALL",payment:"ALL",submittedFrom:"",submittedTo:""});
const detailTabs=[
 {key:"OVERVIEW",label:"Overview",icon:House},
 {key:"PERSONAL",label:"Personal Info",icon:UserRound},
 {key:"MEMBERSHIP",label:"Membership Details",icon:Award},
 {key:"DOCUMENTS",label:"Documents",icon:FileText},
 {key:"PAYMENT",label:"Payment & Donation",icon:Receipt},
 {key:"GENERATED",label:"ID Card & Certificate",icon:IdCard},
 {key:"COMMUNICATION",label:"Communication",icon:MessagesSquare},
 {key:"WORKFLOW",label:"Approval Workflow",icon:Workflow},
 {key:"ACTIVITY",label:"Activity Log",icon:History}
] as const;
type DetailTab=typeof detailTabs[number]["key"];
const money=(minor:string)=>{if(!/^\d{1,15}$/.test(minor))return "Unavailable";const v=BigInt(minor);return (v/100n).toString()+"."+String(v%100n).padStart(2,"0");};
const readable=(s:string)=>s.replaceAll("_"," ").toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase());
function InfoRows({rows}:{rows:[string,ReactNode][]}){return <dl className={styles.infoRows}>{rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;}
function ProtectedImage({href,fallback,portrait=false}:{href?:string;fallback:string;portrait?:boolean}){const [image,setImage]=useState("");useEffect(()=>{setImage("");if(!href)return;let live=true,objectUrl="";const abort=new AbortController();void fetch(href,{cache:"no-store",signal:abort.signal}).then(async r=>{if(!r.ok)return;const b=await r.blob();if(live&&["image/jpeg","image/png","image/webp"].includes(b.type)&&b.size<=10485760){objectUrl=URL.createObjectURL(b);setImage(objectUrl);}}).catch(()=>{});return()=>{live=false;abort.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};},[href]);return <span className={portrait?styles.portrait:styles.documentPreview}>{image?<img src={image} alt={portrait?"Applicant photo":fallback}/>:<span>{fallback}</span>}</span>;}
const dateText=(value?:string|null,withTime=false)=>{if(!value)return "—";const d=new Date(value.length===10?value+"T00:00:00+05:30":value);if(!Number.isFinite(d.getTime()))return "—";return new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",day:"numeric",month:"short",year:"numeric",...(withTime?{hour:"numeric",minute:"2-digit"}:{})}).format(d);};
const dobText=(value?:string|null)=>{if(!value)return "Not recorded";const d=new Date(value);if(!Number.isFinite(d.getTime()))return "Not recorded";const now=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());const get=(type:string)=>Number(now.find(x=>x.type===type)?.value);const age=get("year")-d.getUTCFullYear()-(get("month")<d.getUTCMonth()+1||get("month")===d.getUTCMonth()+1&&get("day")<d.getUTCDate()?1:0);return dateText(value.slice(0,10))+(age>=0&&age<=150?" ("+age+" years)":"");};
const caseStatus=(status:string)=>status==="SUBMITTED"?"Pending Approval":status==="PENDING_OWNER"?"Pending Activation":status==="OWNER_COMPLETED"?"Approved & Activated":readable(status);
const feeStatus=(status:string)=>status==="NOT_DUE"?"No fee due":status==="VERIFIED"?"Paid":status==="GATEWAY_CAPTURED"?"Paid · reconciliation pending":readable(status);
function ApprovalProgress({detail}:{detail:CG04ReviewCase}){
 const submitted=detail.timeline.find(e=>e.action==="SUBMITTED");
 const decision=detail.timeline.find(e=>["FINAL_APPROVED","RETURNED","REJECTED"].includes(e.action));
 const activation=detail.timeline.find(e=>e.action==="OWNER_COMPLETED");
 const approved=["PENDING_OWNER","OWNER_COMPLETED"].includes(detail.status),completed=detail.status==="OWNER_COMPLETED",returned=detail.status==="RETURNED",rejected=detail.status==="REJECTED";
 const steps=[
  {title:"Application Submitted",description:"Application received for membership review.",state:"done",label:"Completed",event:submitted,date:detail.submittedAt},
  {title:"Membership Review",description:approved?"Application approved by an authorized reviewer.":returned?"Application returned for correction.":rejected?"Application rejected by an authorized reviewer.":detail.status==="SUBMITTED"?"Waiting for an authorized reviewer to record a decision.":"Review status is not confirmed.",state:approved?"done":returned?"attention":rejected?"rejected":detail.status==="SUBMITTED"?"current":"waiting",label:approved?"Approved":returned?"Returned":rejected?"Rejected":detail.status==="SUBMITTED"?"Pending":"Waiting",event:decision,date:undefined},
  {title:"Payment & Membership Activation",description:completed?"Membership activation completed.":returned||rejected?"Activation cannot proceed with this decision.":approved?"Activation requires the existing payment and membership completion checks.":"Waiting for the membership review decision.",state:completed?"done":returned||rejected?"waiting":approved?"current":"waiting",label:completed?"Completed":returned||rejected?"Not proceeding":approved?"Pending":"Waiting",event:activation,date:undefined}
 ];
 return <ol className={styles.approvalTimeline}>{steps.map((step,i)=><li key={step.title} data-state={step.state} aria-current={step.state==="current"?"step":undefined}><span className={styles.approvalStepIcon}>{step.state==="done"?i===0?<Send size={16}/>:<CheckCircle2 size={17}/>:step.state==="rejected"?<XCircle size={17}/>:step.state==="attention"?<Undo2 size={17}/>:step.state==="current"?<Clock size={17}/>:i+1}</span><div className={styles.approvalStepBody}><div className={styles.approvalStepHeading}><strong>{step.title}</strong><span className={styles.approvalStepBadge}>{step.label}</span></div><p>{step.description}</p>{(step.event||step.date)&&<small>{dateText(step.event?.occurredAt??step.date,true)}{step.event?.reviewer?" · "+step.event.reviewer:""}</small>}</div></li>)}</ol>;
}
function PaymentBadge({status}:{status:string}){return <span className={["VERIFIED","NOT_DUE","GATEWAY_CAPTURED"].includes(status)?styles.paidBadge:styles.waitBadge}>{feeStatus(status)}</span>;}
function DocumentPreview({href,label,onClose}:{href:string;label:string;onClose:()=>void}){const dialog=useRef<HTMLDialogElement>(null);const [preview,setPreview]=useState<{url:string;mime:string}|null>(null),[error,setError]=useState(false);useEffect(()=>{if(dialog.current&&!dialog.current.open)dialog.current.showModal();const abort=new AbortController();let active=true,objectUrl="";void fetch(href,{cache:"no-store",signal:abort.signal}).then(async r=>{if(!r.ok)throw Error();const blob=await r.blob();if(!["image/jpeg","image/png","image/webp","application/pdf"].includes(blob.type)||blob.size>10485760)throw Error();if(active){objectUrl=URL.createObjectURL(blob);setPreview({url:objectUrl,mime:blob.type});}}).catch(()=>{if(active)setError(true);});return()=>{active=false;abort.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};},[href]);return <dialog ref={dialog} className={styles.previewDialog} onCancel={e=>{e.preventDefault();onClose();}} aria-label={label}><div className={styles.sectionHead}><h3>{label}</h3><button type="button" onClick={onClose}>× Close</button></div>{error?<p role="alert">This protected preview is unavailable.</p>:!preview?<p role="status">Loading protected document…</p>:preview.mime==="application/pdf"?<object data={preview.url} type="application/pdf" aria-label={label}><p>PDF preview is unavailable in this browser. Use Download.</p></object>:<img src={preview.url} alt={label}/>}<a className={styles.outlineLink} href={href}><Download size={14}/> Download</a></dialog>;}
function EvidenceCards({detail}:{detail:CG04ReviewCase}){const [preview,setPreview]=useState<{href:string;label:string}|null>(null);useEffect(()=>{setPreview(null);},[detail.caseRef,detail.revision]);const type=detail.source.identityProofType?readable(detail.source.identityProofType):"Identity Proof";return <><div className={styles.documentGrid}>{detail.files.map(f=>{const label=f.classification==="MEMBER_PORTRAIT"?"Photo":f.classification==="MEMBER_IDENTITY_PROOF"?type+" (Front)":f.classification==="MEMBER_IDENTITY_BACK"?type+" (Back)":readable(f.classification);const href=base+"/"+detail.caseRef+"/files/"+f.fileRef+"/download";const open=f.verified&&["SUBMITTED","PENDING_OWNER"].includes(detail.status);return <article className={styles.documentCard} key={f.fileRef}><div className={styles.documentVisual}><ProtectedImage href={open?href:undefined} fallback={label}/><span className={f.verified?styles.docSecurityBadge:styles.waitBadge}>{f.verified?"Security checked":"Unavailable"}</span>{open&&<div className={styles.documentTools}><button type="button" title="Preview" aria-label={"Preview "+label} onClick={()=>setPreview({href,label})}><ExternalLink size={14}/></button><a href={href} title="Download" aria-label={"Download "+label}><Download size={14}/></a></div>}</div><div className={styles.documentBody}><strong>{label}</strong><div className={styles.documentCaption}><small>Protected document</small>{open&&<button type="button" onClick={()=>setPreview({href,label})}><Eye size={13}/> Preview</button>}</div><div className={styles.documentActions}>{open&&<><button type="button" onClick={()=>setPreview({href,label})}><Eye size={14}/> View</button><a href={href}><Download size={14}/> Download</a></>}</div></div></article>;})}{!detail.files.length&&<p>No uploaded documents available.</p>}</div>{preview&&<DocumentPreview key={preview.href} {...preview} onClose={()=>setPreview(null)}/>}</>;}
function GeneratedDocuments({detail,canOpenSlip,slipHref,canIssueDocs,onUpdated,tools=false}:{detail:CG04ReviewCase;canOpenSlip:boolean;slipHref:string;canIssueDocs:boolean;onUpdated:()=>void;tools?:boolean}){
 const active=detail.status==="OWNER_COMPLETED",pack=detail.documentPack;
 const docs=[{kind:"CARD",title:"Membership ID Card",description:"Front and back · PDF"},{kind:"CERTIFICATE",title:"Membership Certificate",description:"Official membership certificate"},{kind:"WELCOME",title:"Membership Welcome Letter",description:"Membership welcome letter"}] as const;
 return <><div className={styles.generatedDocGrid}>{docs.map(d=>{const issued=pack?.status==="ISSUED"&&pack.files.some(f=>f.kind===d.kind&&f.status==="ISSUED");return <MemberPdfCard key={d.kind+":"+pack?.packRef} title={d.title} description={d.description} status={issued?"Generated — restricted":!active?"After activation":pack?.status==="REVOKED"?"Revoked":pack?.status==="UNKNOWN"?"Retry required":pack?"Awaiting issuance":"Not generated"} fileName={"CareGanga-"+d.kind.toLowerCase()+".pdf"} href={issued&&pack?.packRef&&canIssueDocs?"/api/membership/documents/packs/"+pack.packRef+"/"+d.kind+"/download":undefined}/>;})}<MemberPdfCard key="receipt" title="Membership Payment Slip" description="Membership fee acknowledgement" status="Awaiting payment" href={canOpenSlip?slipHref:undefined} fileName="CareGanga-membership-payment-slip.pdf"/></div>
 {!active&&<p className="cg04-muted">The ID card, certificate and welcome letter are generated automatically after membership activation and one-time document configuration. The payment slip is independent of approval.</p>}
 {active&&canIssueDocs&&detail.member?.memberRef&&tools&&<MemberDocumentManager key={detail.member.memberRef} mode="member" memberRef={detail.member.memberRef} memberNumber={detail.member.memberNumber} initiallyOpen hideCards onUpdated={onUpdated}/>}
 {active&&!canIssueDocs&&<p className="cg04-muted">An authorized document issuer can generate and download the official member credentials.</p>}</>;
}
export function MemberReviewPanel({canConfigure=false,canIssueDocs=false,initialCaseRef,initialDetailTab="OVERVIEW",onBack}:{canConfigure?:boolean;canIssueDocs?:boolean;initialCaseRef?:string;initialDetailTab?:DetailTab;onBack?:()=>void}){
 const router=useRouter();
 const [policy,setPolicy]=useState<CG04ReviewPolicy|null>(null),[page,setPage]=useState<CG04ReviewPage|null>(null),[detail,setDetail]=useState<CG04ReviewCase|null>(null);
 const [detailTab,setDetailTab]=useState<DetailTab>(initialDetailTab);
 const [receiptPreview,setReceiptPreview]=useState(false);
 useEffect(()=>setReceiptPreview(false),[detail?.caseRef,detail?.revision,detailTab]);
 const [status,setStatus]=useState<string>("ALL"),[offset,setOffset]=useState(0),[selected,setSelected]=useState<string|null>(initialCaseRef??null),[epoch,setEpoch]=useState(0);
 const [draftSearch,setDraftSearch]=useState<SearchFilter>(emptySearch),[search,setSearch]=useState<SearchFilter>(emptySearch);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[note,setNote]=useState("");
 const [action,setAction]=useState<"APPROVE"|"RETURN"|"REJECT">("APPROVE"),[remarks,setRemarks]=useState(""),[password,setPassword]=useState(""),[retryPassword,setRetryPassword]=useState(""),[configPassword,setConfigPassword]=useState("");
 const pending=useRef<Pending|null>(null),seq=useRef(0);
 useEffect(()=>{
  const onVisibility=()=>{
   if(document.visibilityState==="hidden"){
    seq.current++;setPage(null);setDetail(null);setLoading(true);
    setPassword("");setRetryPassword("");setConfigPassword("");
   }else setEpoch(x=>x+1);
  };
  document.addEventListener("visibilitychange",onVisibility);
  return()=>document.removeEventListener("visibilitychange",onVisibility);
 },[]);
 useEffect(()=>{
  if(initialCaseRef){setLoading(false);return;}
  const n=++seq.current;setLoading(true);setError("");
  void Promise.all([req<CG04ReviewPolicy>("/policy"),req<CG04ReviewPage>("?"+new URLSearchParams({status,offset:String(offset),...search}))])
   .then(([p,list])=>{if(n===seq.current&&document.visibilityState==="visible"){setPolicy(p);setPage(list);if(!list.items.some(x=>x.caseRef===selected))setSelected(null);}})
   .catch(e=>{if(n===seq.current){setPage(null);setError(e.message);if(e.status===401)window.location.assign("/admin/login");}})
   .finally(()=>{if(n===seq.current)setLoading(false);});
  return()=>{seq.current++;};
 },[status,offset,search,epoch,initialCaseRef]);
 useEffect(()=>{
  if(!selected){setDetail(null);return;}let active=true;setDetail(null);
  void req<CG04ReviewCase>("/"+selected).then(v=>{if(active&&document.visibilityState==="visible")setDetail(v);})
   .catch(e=>{if(active)setError(e.message);});return()=>{active=false;};
 },[selected,epoch]);
 useEffect(()=>{if(!selected||detail?.status!=="OWNER_COMPLETED"||detail.documentPack?.status==="ISSUED"||detail.documentPack?.status==="REVOKED"||busy||pending.current)return;const timer=window.setInterval(()=>{if(document.visibilityState==="visible")setEpoch(x=>x+1);},15000);return()=>window.clearInterval(timer);},[selected,detail?.status,detail?.documentPack?.status,busy]);
 const refresh=()=>setEpoch(x=>x+1);
 const closeDetail=()=>{setPassword("");setRemarks("");if(onBack){setSelected(null);setDetail(null);onBack();return;}if(initialCaseRef){router.push("/admin/approvals");return;}setSelected(null);setDetail(null);};
 const canOpenSlip=!!detail&&["SUBMITTED","PENDING_OWNER","OWNER_COMPLETED"].includes(detail.status)&&["NOT_DUE","VERIFIED","GATEWAY_CAPTURED"].includes(detail.fee.paymentStatus);
 const slipHref=detail?"/api/membership/documents/reviews/"+detail.caseRef+"/payment-slip/download":"";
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
 return <section className={`cg04-admin cg04-review ${styles.review}`}><header className="cg04-header"><div><small>REGISTRATION &amp; APPROVAL</small><h1>{selected?"Membership Application Details":"Membership Applications"}</h1></div></header>
 {!!error&&<p role="alert" className="cg04-error">{error}</p>}{!!note&&<p role="status" className="cg04-panel">{note}</p>}
 {policy&&!policy.configured&&<section className="cg04-panel"><h2>Membership review not configured</h2><p>Applications remain saved but cannot enter review until the protected Foundation approval workflow is configured.</p>
 {canConfigure&&<form onSubmit={e=>void configure(e)}><label>Confirm your current Foundation password<input type="password" autoComplete="new-password" required minLength={8} value={configPassword} onChange={e=>setConfigPassword(e.target.value)}/></label><button className="cg04-primary" disabled={busy}>Configure original CG-03 approval</button></form>}
 {!canConfigure&&<p>Ask an authorized Foundation administrator to configure the review process.</p>}</section>}
 <section className="cg04-panel" hidden={!!selected||!!initialCaseRef}><h2>Advanced Filters</h2>
 <form className="cg04-review-filters" onSubmit={applySearch}>
  <label>Application status<select value={status} onChange={e=>{setStatus(e.target.value);setOffset(0);setSelected(null);setDetail(null);setPassword("");}}>
   {statuses.map(v=><option key={v} value={v}>{v==="ALL"?"All application statuses":readable(v)}</option>)}
  </select></label>
  <label>Search name, phone, email or reference<input type="search" maxLength={100} placeholder="Find original applicant" value={draftSearch.q} onChange={e=>setDraftSearch(x=>({...x,q:e.target.value}))}/></label>
  <label>Membership tier<select value={draftSearch.category} onChange={e=>setDraftSearch(x=>({...x,category:e.target.value}))}>
   {categories.map(v=><option key={v} value={v}>{v==="ALL"?"All tiers":readable(v)}</option>)}
  </select></label>
  <label>Fee verification<select value={draftSearch.payment} onChange={e=>setDraftSearch(x=>({...x,payment:e.target.value}))}>
   {paymentStates.map(v=><option key={v} value={v}>{v==="ALL"?"All payment states":feeStatus(v)}</option>)}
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
 {loading?<p role="status">Checking current protected registration cases…</p>:page?<><div className="cg04-roster-scroll" role="region" aria-label="Membership review applications" tabIndex={0}><table><thead><tr><th>Application</th><th>Applicant</th><th>Tier</th><th>Fee status</th><th>Status</th><th>Login</th><th>Submitted</th><th>Actions</th></tr></thead><tbody>
 {page.items.map(c=><tr key={c.caseRef}><td>{c.reference}</td><td>{c.name}</td><td>{c.plan} · {readable(c.category)}</td><td><PaymentBadge status={c.paymentStatus}/></td><td>{readable(c.status)}</td><td><PortalLoginToggle kind="membership" caseRef={c.caseRef} name={c.name} initialEnabled={c.loginConfigured} canManage={["PENDING_OWNER","OWNER_COMPLETED"].includes(c.status)}/></td><td>{new Date(c.submittedAt).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"})}</td><td><button type="button" onClick={()=>{setDetail(null);setSelected(c.caseRef);setDetailTab("OVERVIEW");setPassword("");setRemarks("");setAction("APPROVE");}} aria-pressed={selected===c.caseRef}>View application</button></td></tr>)}
 {!page.items.length&&<tr><td colSpan={8}>No membership applications match your permitted filters.</td></tr>}</tbody></table></div>
 <div className="cg04-buttons"><button type="button" disabled={busy||offset===0} onClick={()=>{setOffset(Math.max(0,offset-25));setSelected(null);}}>Previous</button><button type="button" disabled={busy||!page.hasMore} onClick={()=>{setOffset(x=>x+25);setSelected(null);}}>Next</button></div></>:<p>No review data available.</p>}
 </section>
 {selected&&!detail&&<div className={styles.card}><button type="button" onClick={closeDetail}>← Back</button><p role="status">{error?"Application details could not be loaded.":"Loading application details…"}</p>{error&&<button type="button" onClick={refresh}>Retry</button>}</div>}
 {selected&&detail&&detail.caseRef===selected&&<section className="cg04-panel cg04-review-detail" aria-label="Protected membership application details">
 <div className={styles.detailBreadcrumb}><button type="button" onClick={closeDetail}>← Back</button><span>Dashboard　›　Members　›　Application Details</span><button className={styles.closeDetail} type="button" onClick={closeDetail}>× Close</button></div>
 <div className={styles.detailHero}><div className={styles.profile}><ProtectedImage href={detail.files.find(f=>f.classification==="MEMBER_PORTRAIT"&&f.verified)?base+"/"+detail.caseRef+"/files/"+detail.files.find(f=>f.classification==="MEMBER_PORTRAIT"&&f.verified)!.fileRef+"/download":undefined} fallback={detail.source.name.trim().split(/\s+/).slice(0,2).map(v=>v[0]).join("").toUpperCase()} portrait/><div className={styles.profileInfo}><h2>{detail.source.name}</h2><p>Application ID: <b className={styles.applicationNumber}>{detail.source.applicationNumber}</b></p><p><Phone size={14}/>{detail.source.mobile} <Mail size={14}/>{detail.source.email??"No email provided"}</p><p><CalendarDays size={14}/>{dobText(detail.source.dateOfBirth)} <UserRound size={14}/>{detail.source.gender?readable(detail.source.gender):"Not recorded"}</p><p><MapPin size={14}/>{detail.source.district??detail.source.city}, {detail.source.state??""}, India</p></div><div className={styles.profileBadge}><strong><Star size={14} fill="currentColor"/>{detail.status==="OWNER_COMPLETED"?"Member":detail.status==="SUBMITTED"||detail.status==="PENDING_OWNER"?"Pending Member":readable(detail.status)}</strong><p>“Together for a Better Tomorrow”</p><small>{detail.member?"Member Since":"Applied On"}</small><b>{dateText(detail.member?.startsOn??detail.submittedAt)}</b></div></div><div className={styles.statusCard}><h3><Clock size={15}/> Current Status</h3><strong className={styles.statusPill}>{detail.status==="SUBMITTED"?"Pending Approval":detail.status==="PENDING_OWNER"?"Pending Activation":readable(detail.status)}</strong><p>Submitted on {dateText(detail.submittedAt,true)}</p><p>Payment: {feeStatus(detail.fee.paymentStatus)}</p><p>{detail.status==="SUBMITTED"?"Application is under review":detail.status==="PENDING_OWNER"?"Awaiting verified payment and activation":""}</p></div></div>
 <nav className="cg04-review-tabs" role="tablist" aria-label="Applicant details">
  {detailTabs.map(t=><button key={t.key} type="button" role="tab"
   aria-selected={detailTab===t.key}
   onClick={()=>{setDetailTab(t.key);setPassword("");}}><t.icon size={15} aria-hidden="true"/>{t.label}{t.key==="DOCUMENTS"?" ("+detail.files.length+")":""}</button>)}
 </nav>
 <div role="tabpanel" className="cg04-review-tab-panel">
 {detailTab==="OVERVIEW"&&<div className={styles.overviewLayout}><div className={styles.overviewMain}><div className={styles.overviewPair}>
 <section className={styles.card}><h3>♟ Personal Information</h3><InfoRows rows={[["Full Name",detail.source.name],["Date of Birth",detail.source.dateOfBirth??"Not recorded"],["Gender",detail.source.gender?readable(detail.source.gender):"Not recorded"],["Identity Proof",detail.source.identityProofType?readable(detail.source.identityProofType):"Not recorded"],["Mobile Number",detail.source.mobile],["Email Address",detail.source.email??"—"],["Address",detail.source.address],["State",detail.source.state??"—"],["District",detail.source.district??"—"],["PIN Code",detail.source.pinCode],["Block / Municipality",detail.source.blockMunicipality||"—"],["Reference",detail.source.referral||"—"]]}/></section>
 <section className={styles.card}><h3>♙ Membership Information</h3><InfoRows rows={[["Membership Type",detail.source.plan],["Duration",detail.source.durationUnit==="LIFETIME"?"Lifetime":detail.source.durationCount+" "+readable(detail.source.durationUnit)],["Application ID",detail.source.applicationNumber],["Membership Fee","₹"+money(detail.source.feeMinor)],["Payment Status",<PaymentBadge status={detail.fee.paymentStatus}/>],["Approval Status",detail.status==="SUBMITTED"?"Pending Approval":detail.status==="PENDING_OWNER"?"Pending Activation":readable(detail.status)],["Branch",detail.source.branch??"Foundation"],["Member Status",detail.status==="OWNER_COMPLETED"?"Activated":"Not yet activated"]]}/></section></div>
 <section className={styles.card}><div className={styles.sectionHead}><h3>▤ Uploaded Documents ({detail.files.length})</h3><button type="button" onClick={()=>setDetailTab("DOCUMENTS")}>View All</button></div><EvidenceCards detail={detail}/></section>
 <section className={styles.card}><div className={styles.sectionHead}><h3><FileText size={16}/> Generated Documents</h3><button type="button" onClick={()=>setDetailTab("GENERATED")}>Manage documents</button></div><GeneratedDocuments detail={detail} canOpenSlip={canOpenSlip} slipHref={slipHref} canIssueDocs={canIssueDocs} onUpdated={refresh}/></section>
 </div><aside className={styles.overviewAside}><section className={styles.card}><h3>☷ Quick Actions</h3><p>{detail.status==="SUBMITTED"?"Pending approval":readable(detail.status)}</p>{detail.canDecide&&<div className={styles.decisionActions}>{(["APPROVE","REJECT","RETURN"] as const).map(v=><button key={v} data-action={v} type="button" disabled={busy||!!pending.current} onClick={()=>{setAction(v);setPassword("");setDetailTab("WORKFLOW");}}>{v==="RETURN"?"Send Back":readable(v)}</button>)}</div>}<div className={styles.secondaryActions}><button type="button" onClick={()=>setDetailTab("DOCUMENTS")}>Documents ({detail.files.length})</button><button type="button" onClick={()=>window.print()}>Print</button></div></section>
 <section className={styles.card}><h3>✉ Communication &amp; Resend</h3><p>Contact the applicant or view the available payment receipt.</p><div className={styles.secondaryActions}>{detail.source.email&&<a href={"mailto:"+detail.source.email}>Email</a>}<a href={"tel:"+detail.source.mobile}>Call</a></div>{canOpenSlip&&<MemberPdfDownload href={slipHref} label="Membership Payment Slip"/>}<small>Document resend is not available in this workflow yet.</small></section>
 <section className={styles.card}><div className={styles.sectionHead}><h3>☷ Approval Workflow</h3><button type="button" onClick={()=>setDetailTab("WORKFLOW")}>View All</button></div><ApprovalProgress detail={detail}/></section>
 <section className={styles.card}><div className={styles.sectionHead}><h3>▤ Activity Log</h3><button type="button" onClick={()=>setDetailTab("ACTIVITY")}>View All</button></div>{detail.timeline.slice(0,3).map((e,i)=><p key={i}>{readable(e.action)} · {e.reviewer}</p>)}{!detail.timeline.length&&<p>No recorded review activity.</p>}</section></aside></div>}
 {detailTab==="PERSONAL"&&<section className={styles.tabCard}><h3><UserRound/> Personal Information</h3><InfoRows rows={[["Full Name",detail.source.name],["Date of Birth",dobText(detail.source.dateOfBirth)],["Gender",detail.source.gender?readable(detail.source.gender):"Not recorded"],["Blood Group","Not recorded"],["Mobile Number",<a href={"tel:"+detail.source.mobile}>{detail.source.mobile}</a>],["Email Address",detail.source.email?<a href={"mailto:"+detail.source.email}>{detail.source.email}</a>:"—"],["Address",detail.source.address],["State",detail.source.state??"—"],["District",detail.source.district??"—"],["PIN Code",detail.source.pinCode],["City / Town",detail.source.city],["Block / Municipality",detail.source.blockMunicipality||"—"],["Reference",detail.source.referral||"—"],["Identity Proof",detail.source.identityProofType?readable(detail.source.identityProofType):"Not recorded"]]}/><div className={styles.accountInfo}><InfoRows rows={[["Registration Date",dateText(detail.submittedAt,true)],["Expiry Date",detail.member?detail.member.expiresOn?dateText(detail.member.expiresOn):"Lifetime":"After activation"],["Membership Status",<span className={detail.member?styles.paidBadge:styles.waitBadge}>{detail.member?readable(detail.member.status):caseStatus(detail.status)}</span>],["Consent",detail.source.consentVersion+" · "+dateText(detail.source.consentedAt,true)]]}/></div></section>}
 {detailTab==="MEMBERSHIP"&&<section className={styles.tabCard}><h3><Award/> Membership Information</h3><InfoRows rows={[["Membership Type",<span className={styles.greenText}>{detail.source.plan}</span>],["Registration Date",dateText(detail.submittedAt,true)],["Application ID",<span className={styles.blueText}>{detail.source.applicationNumber}</span>],["Member ID",detail.member?.memberNumber??"—"],["Membership Fee","₹ "+money(detail.source.feeMinor)],["Payment Status",<PaymentBadge status={detail.fee.paymentStatus}/>],["Verification Status",<span className={detail.status==="OWNER_COMPLETED"?styles.paidBadge:styles.waitBadge}>{caseStatus(detail.status)}</span>],["Valid From",detail.member?dateText(detail.member.startsOn):"After activation"],["Valid Till",detail.member?detail.member.expiresOn?dateText(detail.member.expiresOn):"Lifetime":"After activation"],["Duration",detail.source.durationUnit==="LIFETIME"?"Lifetime":detail.source.durationCount+" "+readable(detail.source.durationUnit)+(detail.source.durationCount===1?"":"s")],["Category",readable(detail.source.category)],["Branch",detail.source.branch??"Foundation"],["Referral Entered",detail.source.referral||"—"],["Member Status",detail.member?readable(detail.member.status):"Not yet activated"]]}/></section>}
 {detailTab==="DOCUMENTS"&&<section className={styles.tabCard}><div className={styles.sectionHead}><h3><FileText/> Uploaded Documents ({detail.files.length})</h3><span className={styles.docSecurityBadge}>{detail.files.filter(f=>f.verified).length}/{detail.files.length} security checked</span></div><EvidenceCards detail={detail}/></section>}
 {detailTab==="GENERATED"&&<section className={styles.tabCard}><div className={styles.sectionHead}><h3><IdCard/> Generated Documents</h3><button type="button" onClick={refresh}>Refresh</button></div><GeneratedDocuments detail={detail} canOpenSlip={canOpenSlip} slipHref={slipHref} canIssueDocs={canIssueDocs} onUpdated={refresh} tools/></section>}
 {detailTab==="PAYMENT"&&<section className={styles.tabCard}><h3><Receipt/> Payment &amp; Donation Details</h3><div className={styles.paymentMetrics}><div><small>TOTAL PAID</small><strong>Not available</strong><span>Combined total not supplied</span></div><div><small>MEMBERSHIP</small><strong>₹ {money(detail.fee.paymentStatus==="GATEWAY_CAPTURED"?detail.fee.gatewayCapturedMinor??"0":detail.fee.verifiedMinor)}</strong><span>{detail.fee.paymentStatus==="GATEWAY_CAPTURED"?"Razorpay captured":"Bank verified"}</span></div><div><small>DONATION</small><strong>Not available</strong><span>Separate Finance records</span></div></div><div className={styles.paymentTable} role="region" aria-label="Membership payment details" tabIndex={0}><table><thead><tr><th>#</th><th>Type / Purpose</th><th>Amount</th><th>Status</th><th>Date &amp; Time</th><th>Transaction ID</th><th>Receipt</th></tr></thead><tbody><tr><td>1</td><td>Membership Fee</td><td>₹ {money(detail.fee.feeMinor)}</td><td><PaymentBadge status={detail.fee.paymentStatus}/></td><td>{dateText(detail.fee.gatewayCapturedAt,true)}</td><td>{detail.fee.gatewayPaymentReference??"—"}</td><td>{canOpenSlip?<div className={styles.receiptActions}><button type="button" onClick={()=>setReceiptPreview(true)}><Eye size={13}/> View</button><MemberPdfDownload href={slipHref} label="Download"/></div>:"Not available"}</td></tr></tbody></table></div>{receiptPreview&&canOpenSlip&&<DocumentPreview href={slipHref} label="Membership Payment Slip" onClose={()=>setReceiptPreview(false)}/>}{detail.fee.refundRequired&&<p role="status">Verified original fee requires a refund.</p>}{["SUBMITTED","PENDING_OWNER"].includes(detail.status)&&<details className={styles.paymentTools}><summary>Razorpay payment status &amp; reconciliation</summary><MemberOnlinePayment key={detail.caseRef} caseRef={detail.caseRef} onCaptured={refresh}/></details>}</section>}
 {detailTab==="COMMUNICATION"&&<section className={styles.tabCard}><h3><MessagesSquare/> Communication &amp; Resend</h3><div className={styles.secondaryActions}>{detail.source.email&&<a href={"mailto:"+detail.source.email}><Mail size={15}/> Email</a>}<a href={"tel:"+detail.source.mobile}><Phone size={15}/> Call</a></div>{canOpenSlip&&<MemberPdfDownload href={slipHref} label="Membership Payment Slip"/>}<p>Document resend and messaging history are not available in this workflow.</p></section>}
 {detailTab==="WORKFLOW"&&<div className={styles.approvalLayout}>
 <section className={styles.tabCard}><div className={styles.sectionHead}><h3><Workflow/> Approval Workflow</h3><span className={detail.status==="OWNER_COMPLETED"?styles.paidBadge:styles.waitBadge}>{caseStatus(detail.status)}</span></div>
 <div className={styles.approvalSummary}><div><small>APPLICATION STATUS</small><strong>{caseStatus(detail.status)}</strong></div><div><small>PAYMENT STATUS</small><PaymentBadge status={detail.fee.paymentStatus}/></div><div><small>SUBMITTED ON</small><strong>{dateText(detail.submittedAt,true)}</strong></div></div>
 <ApprovalProgress detail={detail}/>
 <div className={styles.approvalNotice}><ShieldCheck size={18}/><div><strong>Membership activation</strong><p>Approval records the review decision. Membership activation and payment confirmation remain subject to the existing verification process.</p></div></div>
 </section>
 <section className={styles.tabCard}><div className={styles.sectionHead}><h3><ShieldCheck/> Review Decision</h3></div>
 {detail.canDecide?<form className={styles.approvalForm} onSubmit={submit}>
 <p className={styles.approvalIntro}>Review the applicant information and supporting documents before recording a decision.</p>
 <button type="button" className={styles.approvalDocuments} onClick={()=>{setPassword("");setDetailTab("DOCUMENTS");}}><FileText size={15}/> View uploaded documents ({detail.files.length})</button>
 <fieldset className={styles.approvalChoices} disabled={busy||!!pending.current}><legend>Select decision</legend>{([{value:"APPROVE",label:"Approve",description:"Approve the membership application.",icon:CheckCircle2},{value:"REJECT",label:"Reject",description:"Reject the application.",icon:XCircle},{value:"RETURN",label:"Send Back",description:"Return for correction.",icon:Undo2}] as const).map(option=><label key={option.value} data-action={option.value} data-selected={action===option.value}><input type="radio" name="membership-review-action" value={option.value} checked={action===option.value} onChange={()=>{setAction(option.value);setPassword("");}}/><option.icon size={18}/><span><strong>{option.label}</strong><small>{option.description}</small></span></label>)}</fieldset>
 <label className={styles.approvalField}>Reviewer Remarks {action==="APPROVE"?"(optional)":"*"}<textarea value={remarks} onChange={e=>setRemarks(e.target.value)} maxLength={500} required={action!=="APPROVE"} placeholder={action==="APPROVE"?"Add a note about your review…":"Enter the reason for your decision…" } disabled={busy||!!pending.current}/><small>{remarks.length}/500 characters</small></label>
 <label className={styles.approvalField}><span><LockKeyhole size={14}/> Confirm your current password *</span><input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={8} placeholder="Enter your current password" disabled={busy||!!pending.current}/><small>Required to securely authorize this decision.</small></label>
 <button type="submit" className={styles.approvalSubmit} data-action={action} disabled={busy||!!pending.current||password.length<8||action!=="APPROVE"&&remarks.trim().length<3}>{busy?"Recording decision…":action==="APPROVE"?"Confirm Approval":action==="REJECT"?"Confirm Rejection":"Confirm Send Back"}</button>
 </form>:<div className={styles.approvalReadOnly}><LockKeyhole size={24}/><strong>No decision action available</strong><p>{detail.status==="SUBMITTED"?"Your current role or application ownership does not allow this review decision.":"This application is no longer awaiting a reviewer decision."}</p></div>}
 </section>
 </div>}
 {detailTab==="ACTIVITY"&&<><h3>Original review history</h3><ol>
  {detail.timeline.map((event,i)=><li key={i}>{readable(event.action)} · {event.reviewer} · {new Date(event.occurredAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}</li>)}
 </ol>{detail.timeline.length===0&&<p>No committed review events are available.</p>}</>}
 </div>
 </section>}
 {pending.current&&<section className="cg04-panel" role="status"><p>The decision outcome is uncertain. Check the current case before retrying the exact original request.</p><button disabled={busy} onClick={refresh}>Refresh case</button><label>Re-enter current password to verify the original decision<input type="password" value={retryPassword} onChange={e=>setRetryPassword(e.target.value)} minLength={8}/></label><button disabled={busy||retryPassword.length<8} onClick={()=>void send(pending.current!,retryPassword)}>Retry original decision</button></section>}
 </section>;
}
