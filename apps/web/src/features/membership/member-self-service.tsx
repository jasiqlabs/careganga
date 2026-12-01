"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import type {CG04Application,CG04Member,CG04MemberHistory,CG19OwnMemberPacks,CG04MembershipFee,CG04PublicTier,CG04PublicTierPage} from "@careganga/api-contracts";
import {CommunityAuth} from "./community-auth";
import {PublicRewardsCatalogue} from "../referrals/public-rewards-catalogue";
import {PublicReferralCode} from "../referrals/public-referral-code";
import {MemberApplicationForm} from "./member-application-form";
import {MemberEvidencePanel} from "./member-evidence-panel";
import {priceText} from "./tier-display";
import {MemberPdfDownload} from "./member-pdf-actions";
import {MemberOnlinePayment} from "./member-online-payment";
import styles from "./membership-reference.module.css";
type Pending={path:string;body:Record<string,unknown>};
async function api<T>(path:string,method:"GET"|"POST"="GET",body?:Record<string,unknown>):Promise<T>{
 const r=await fetch("/api/community"+path,{method,headers:body?{"Content-Type":"application/json"}:undefined,body:body?JSON.stringify(body):undefined,cache:"no-store",signal:AbortSignal.timeout(15000)});
 const data=await r.json().catch(()=>null);
 if(!r.ok||data===null)throw Object.assign(new Error(typeof data?.message==="string"?data.message:"The membership outcome could not be confirmed. Refresh before retrying."),{status:r.status});
 return data as T;
}
export function MemberSelfService({policies=[]}:{policies?:{slug:string;available:boolean}[]}={}){
 const [signed,setSigned]=useState(false),[hasAccess,setHasAccess]=useState(false),[guestSession,setGuestSession]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [apps,setApps]=useState<CG04Application[]>([]),[chosen,setChosen]=useState<CG04Application|null>(null),[member,setMember]=useState<CG04Member|null>(null),[history,setHistory]=useState<CG04MemberHistory|null>(null),[issued,setIssued]=useState<CG19OwnMemberPacks|null>(null),[feeResult,setFee]=useState<{ref:string;version:number;value:CG04MembershipFee}|null>(null),[plans,setPlans]=useState<CG04PublicTier[]>([]);
 const fee=chosen&&feeResult?.ref===chosen.ref&&feeResult.version===chosen.version?feeResult.value:null;
 const pending=useRef<Pending|null>(null),sequence=useRef(0),autoCheckout=useRef<string|null>(null);
 const [feeEpoch,setFeeEpoch]=useState(0),[resume,setResume]=useState(false),[requestedPlan,setRequestedPlan]=useState("");
 const [proofType,setProofType]=useState("");
 const proofCommand=useRef<{ref:string;version:number;type:string;key:string}|null>(null);
 const chosenRef=useRef(chosen);
 useEffect(()=>{chosenRef.current=chosen;},[chosen]);
 useEffect(()=>setProofType(chosen?.identityProofType??""),[chosen?.ref,chosen?.identityProofType]);
 useEffect(()=>{const q=new URLSearchParams(window.location.search);setRequestedPlan(q.get("plan")??"");if(q.get("track")==="1")setResume(true);if(q.get("paymentReturn")==="1"){for(const k of Array.from(q.keys()))if(k.startsWith("razorpay_"))q.delete(k);window.history.replaceState(window.history.state,"",window.location.pathname+"?"+q.toString());}},[]);
 const selectedPlan=plans.find(p=>p.planCode===requestedPlan);
 const [stepChoice,setStepChoice]=useState<{ref:string;step:1|2|3}|null>(null),[proofReady,setProofReady]=useState(false),[reviewAccepted,setReviewAccepted]=useState(false),[whatsappOptIn,setWhatsappOptIn]=useState(false);
 const editable=!!chosen&&["DRAFT","RETURNED"].includes(chosen.status);
 const step=!chosen?1:editable?(stepChoice?.ref===chosen.ref?stepChoice.step:1):4;
 const setStep=(next:1|2|3)=>{if(chosen)setStepChoice({ref:chosen.ref,step:next});setReviewAccepted(false);};
 useEffect(()=>{window.scrollTo({top:0,behavior:"auto"});},[step]);
 useEffect(()=>{setProofReady(false);setReviewAccepted(false);},[chosen?.ref,chosen?.version]);
 const refresh=useCallback(async(preferredRef?:string)=>{
  const n=++sequence.current;
  const query=new URLSearchParams(window.location.search);
  const freshPlanStart=!preferredRef&&!chosenRef.current&&query.has("plan")&&!query.has("applicationRef")&&query.get("track")!=="1"&&query.get("paymentReturn")!=="1";
  if(freshPlanStart){setSigned(false);setHasAccess(false);setGuestSession(false);setApps([]);setChosen(null);chosenRef.current=null;setMember(null);setHistory(null);setIssued(null);setFee(null);return;}
  let phone:{verified?:boolean;guest?:boolean};
  try{phone=await api<{verified?:boolean;guest?:boolean}>("/applications/session"+(query.has("plan")?"?guestOnly=1":""));}catch(e){if(n===sequence.current){setSigned(false);setHasAccess(false);setGuestSession(false);setApps([]);setChosen(null);setMember(null);setHistory(null);setIssued(null);setFee(null);}if((e as {status?:number})?.status===401&&!preferredRef)return;throw e;}
  if(n!==sequence.current)return;
  if(!phone.verified&&!phone.guest){if(preferredRef)throw Error("Your private application could not be loaded. Retry the original save request in this browser.");setSigned(false);setHasAccess(false);setGuestSession(false);setApps([]);setChosen(null);setMember(null);setHistory(null);setIssued(null);return;}
  const list=await api<{items:CG04Application[]}>("/applications");
  const self=phone.guest?await api<{member:CG04Member|null}>("/me").catch(()=>({member:null})):await api<{member:CG04Member|null}>("/me");
  const [terms,documents]=phone.guest&&!self.member?[null,null]:await Promise.all([phone.guest?api<CG04MemberHistory>("/me/history").catch(()=>null):api<CG04MemberHistory>("/me/history"),api<CG19OwnMemberPacks>("/documents/me").catch(()=>null)]);
  if(n!==sequence.current)return;
  if(preferredRef&&!list.items.some(x=>x.ref===preferredRef))throw Error("Saved application is not available in this private session. Retry the original request.");
  setSigned(true);setHasAccess(true);setGuestSession(phone.guest===true);setError("");setApps(list.items);setMember(self.member);setHistory(terms);setIssued(documents);setFeeEpoch(x=>x+1);
  const returnedRef=new URLSearchParams(window.location.search).get("applicationRef");
  const nextChosen=list.items.find(x=>x.ref===preferredRef)??list.items.find(x=>x.ref===returnedRef)??list.items.find(x=>x.ref===chosenRef.current?.ref)??list.items.find(x=>["DRAFT","RETURNED","SUBMITTED"].includes(x.status))??list.items[0]??null;
  setChosen(nextChosen);
  chosenRef.current=nextChosen;
 },[]);
 useEffect(()=>{
  let live=true;
  void refresh().catch(()=>{if(live){setSigned(false);setError("Membership service could not be reached. You can enter your details and retry.");}}).finally(()=>{if(live)setLoading(false);});
  void (async()=>{const all:CG04PublicTier[]=[];let cursor="";for(let i=0;i<4;i++){
   const r=await fetch("/api/public/membership/tiers?"+new URLSearchParams({cursor}),{cache:"no-store",signal:AbortSignal.timeout(10000)});
   if(!r.ok)throw Error();const v=await r.json() as CG04PublicTierPage;if(!Array.isArray(v.items))throw Error();all.push(...v.items);if(!v.nextCursor)break;cursor=v.nextCursor;
  }if(live)setPlans(all);})().catch(()=>{if(live)setError("Current membership plans are unavailable. Refresh before choosing a plan.");});
  return()=>{live=false;sequence.current++;};
 },[refresh]);
 useEffect(()=>{
  const onVisibility=()=>{
   if(!signed)return;
   if(document.visibilityState!=="visible"){sequence.current++;setApps([]);setChosen(null);setMember(null);setHistory(null);setIssued(null);setFee(null);setHasAccess(false);setLoading(true);}
   else void refresh().catch(()=>setError("Private membership status could not be confirmed. Retry.")).finally(()=>setLoading(false));
  };
  document.addEventListener("visibilitychange",onVisibility);
  return()=>document.removeEventListener("visibilitychange",onVisibility);
 },[refresh,signed]);
 useEffect(()=>{if(!chosen){setFee(null);return;}let active=true,timer:number|undefined;let failures=0;
  const load=async()=>{try{const x=await api<CG04MembershipFee>("/applications/"+chosen.ref+"/fee");if(active&&document.visibilityState==="visible")setFee({ref:chosen.ref,version:chosen.version,value:x});}
   catch{if(active&&document.visibilityState==="visible"&&failures<4){timer=window.setTimeout(()=>void load(),Math.min(2000*2**failures++,16000));}}
  };void load();return()=>{active=false;if(timer!==undefined)window.clearTimeout(timer);};},[chosen?.ref,chosen?.version,feeEpoch]);
 const saveAndContinue=async(record?:CG04Application)=>{if(record?.ref){const q=new URLSearchParams(window.location.search);q.set("applicationRef",record.ref);window.history.replaceState(window.history.state,"",window.location.pathname+"?"+q.toString());}await refresh(record?.ref);if(record&&["DRAFT","RETURNED"].includes(record.status)){setStepChoice({ref:record.ref,step:2});setResume(false);}setProofReady(false);setReviewAccepted(false);};
 const act=async(job:()=>Promise<void>)=>{if(busy)return;setBusy(true);setError("");setNotice("");try{await job();}catch(e){setError(e instanceof Error?e.message:"Outcome uncertain. Refresh before retrying.");}finally{setBusy(false);}};
 const send=(cmd:Pending)=>void act(async()=>{pending.current=cmd;await api(cmd.path,"POST",cmd.body);pending.current=null;if(cmd.path.endsWith("/submit"))autoCheckout.current=cmd.path.split("/")[2];await refresh();if(!cmd.path.endsWith("/submit"))setNotice("Your application status has been updated.");});
 const saveProofType=(value:string=proofType)=>{
  setProofType(value);
  const current=chosenRef.current??chosen;
  if(!current||!value||busy||value===current.identityProofType)return;
  void act(async()=>{
   const a=chosenRef.current??chosen;
   if(!a||!value||value===a.identityProofType)return;
   if(proofCommand.current?.ref!==a.ref||proofCommand.current.version!==a.version||proofCommand.current.type!==value)
    proofCommand.current={ref:a.ref,version:a.version,type:value,key:crypto.randomUUID()};
   const body={requestKey:proofCommand.current.key,expectedVersion:a.version,planCode:a.planCode,offerRevision:a.offerRevision,address:a.address,city:a.city,pinCode:a.pinCode,stateRef:a.stateRef,districtRef:a.districtRef,branchRef:a.branchRef,referral:a.referral,consent:true,...(a.dateOfBirth?{dateOfBirth:a.dateOfBirth}:{}),...(a.gender?{gender:a.gender}:{}),blockMunicipality:a.blockMunicipality??"",identityProofType:value};
   const response=await fetch("/api/community/applications/"+a.ref,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store",signal:AbortSignal.timeout(15000)});
   const result=await response.json().catch(()=>null);
   if(!response.ok||!result?.record){
    await refresh().catch(()=>{});
    throw Error(result?.message??"Unable to save document type. Retry.");
   }
   setChosen(result.record);
   chosenRef.current=result.record;
   proofCommand.current=null;
   setError("");
   await refresh(result.record.ref);
  });
 };
 const action=(kind:"submit"|"cancel"|"activate")=>{
  const current=chosenRef.current??chosen;
  if(!current||busy||pending.current||(kind==="submit"&&(!proofReady||!reviewAccepted||step!==3)))return;
  send({path:"/applications/"+current.ref+"/"+kind,body:{requestKey:crypto.randomUUID(),...(kind==="activate"?{}:{expectedVersion:current.version}),...(kind==="submit"?{whatsappOptIn}:{})}});
 };
 const startAnother=()=>void act(async()=>{
  if(!window.confirm("Start a separate membership application? This browser will stop showing the previous private application. Save its reference and payment receipt first. This does not cancel your existing application or payment."))return;
  await api("/applications/session/new","POST",{});
  const q=new URLSearchParams(window.location.search);q.delete("applicationRef");q.delete("track");q.delete("paymentReturn");window.history.replaceState(window.history.state,"",window.location.pathname+(q.toString()?"?"+q.toString():""));
  sequence.current++;pending.current=null;proofCommand.current=null;autoCheckout.current=null;chosenRef.current=null;setStepChoice(null);setProofType("");setProofReady(false);setReviewAccepted(false);setResume(false);setSigned(false);setHasAccess(false);setGuestSession(false);setChosen(null);setApps([]);setMember(null);setHistory(null);setIssued(null);setFee(null);setLoading(false);
 });
 const logout=()=>void act(async()=>{await api("/applications/session/logout","POST",{});pending.current=null;setSigned(false);setHasAccess(false);setGuestSession(false);setChosen(null);setApps([]);setMember(null);setHistory(null);setIssued(null);setFee(null);});
 return <section className={`cg04-public cg04-self-service ${styles.wizard}`}><header className={styles.wizardHeader}><div className={styles.wizardBrand}><span aria-hidden="true">CG</span><div><strong>CareGanga Foundation</strong><p>Membership Registration{chosen?<>&nbsp;— <span className={styles.greenPlan}>{chosen.plan}</span> ({priceText(chosen.feeMinor)})</>:selectedPlan?<>&nbsp;— <span className={styles.greenPlan}>{selectedPlan.name}</span> ({priceText(selectedPlan.feeMinor)})</>:""}</p></div></div><a href="/membership">× Close</a></header>
 <nav className={styles.steps} aria-label="Registration progress">{["Personal Details","Documents","Review","Payment"].map((label,i)=><div key={label} aria-current={step===i+1?"step":undefined} data-done={step>i+1&&chosen?.status!=="CANCELLED"&&chosen?.status!=="REJECTED"}><span>{step>i+1&&chosen?.status!=="CANCELLED"&&chosen?.status!=="REJECTED"?"✓":i+1}</span><strong>{label}</strong></div>)}</nav><div className={styles.wizardBody}>
 {error&&<p className="cg04-error" role="alert">{error}</p>}{notice&&<p role="status" className="cg04-panel">{notice}</p>}
 {loading?<p role="status">Loading membership registration…</p>:!signed?<>{!requestedPlan&&resume?<><button type="button" onClick={()=>setResume(false)}>← New membership application</button><CommunityAuth heading="Resume your membership application" onSignedIn={async()=>{setError("");await refresh();}}/></>:<>{!requestedPlan&&<div className={styles.resumeLink}><span>Already a member?</span><button type="button" onClick={()=>setResume(true)}>Member sign in</button></div>}<MemberApplicationForm application={null} plans={plans} guest onSaved={saveAndContinue}/></>}</>:
 <>{guestSession&&<div className="cg04-panel cg04-buttons"><button type="button" disabled={busy||!!pending.current} onClick={startAnother}>Register Another Member</button></div>}{!guestSession&&<div className="cg04-panel cg04-buttons"><strong>Your private membership account</strong><button disabled={busy} onClick={logout}>Sign out</button></div>}
 {hasAccess&&<>
 {(!guestSession||member)&&<details className="cg04-panel"><summary>Current membership and history</summary>{member?<p>{member.memberNumber} · {member.plan} · {member.status} · Valid {member.expiresOn?"until "+member.expiresOn:"for lifetime"}</p>:<p>No membership identity has been issued yet.</p>}
 {member&&history&&<details><summary>Membership renewals and branch history</summary>
  <h3>Recorded membership terms</h3>
  {!history.terms.length?<p>No historical terms have been recorded.</p>:<div className="cg04-roster-scroll" role="region" tabIndex={0} aria-label="Your recorded membership terms"><table><thead><tr><th>Plan</th><th>Validity</th><th>Accepted fee</th><th>Application</th></tr></thead><tbody>
   {history.terms.map(t=><tr key={t.applicationNumber}><td>{t.plan} · {t.category}</td><td>{t.startsOn} to {t.expiresOn??"Lifetime"}</td><td>{priceText(t.feeMinor)}</td><td>{t.applicationNumber}</td></tr>)}
  </tbody></table></div>}
  {history.termsHasMore&&<p className="cg04-muted">More older terms exist. Contact the Foundation for your full historical statement.</p>}
  <h3>Recorded Foundation branch affiliations</h3>
  {!history.branches.length?<p>No branch history was recorded.</p>:<div className="cg04-roster-scroll" role="region" tabIndex={0} aria-label="Your recorded branch history"><table><thead><tr><th>Branch</th><th>Effective</th><th>Reason</th></tr></thead><tbody>
   {history.branches.map((h,i)=><tr key={h.effectiveFrom+":"+i}><td>{h.branch??"Foundation"}</td><td>{new Date(h.effectiveFrom).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"})} to {h.effectiveTo?new Date(h.effectiveTo).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"}):"Current"}</td><td>{h.reason}</td></tr>)}
  </tbody></table></div>}
  {history.branchesHasMore&&<p className="cg04-muted">Older branch affiliations are available from the Foundation.</p>}
 </details>}
 </details>}
 {member&&<section className="cg04-panel" aria-label="Issued official membership documents"><h2>Official membership documents</h2>
  <p className="cg04-muted">Only original verified, currently eligible PDF documents can be downloaded. Review approval or pending payment is not an issued document.</p>
  {!issued?<p>Official document status cannot be confirmed. Refresh membership before trying again.</p>:
   issued.items.length===0?<p>No signed membership documents have been issued yet.</p>:
   issued.items.map(pack=><div key={pack.packRef} className="cg04-panel">
    <p><strong>{pack.status==="ISSUED"?"Official PDF pack issued":pack.status==="REVOKED"?"Revoked document pack":pack.status==="UNKNOWN"?"Document issue outcome uncertain":"Document generation pending"}</strong> · Revision {pack.issueRevision}</p>
    {pack.canDownload&&<div className="cg04-buttons">
     {(["CARD","CERTIFICATE","WELCOME"] as const).map(kind=><a key={kind} href={"/api/community/documents/packs/"+pack.packRef+"/"+kind+"/download"}>{kind==="CARD"?"Front/back membership card":kind==="CERTIFICATE"?"Membership certificate":"Welcome letter"} PDF</a>)}
    </div>}
   </div>)}
  {issued?.hasMore&&<p className="cg04-muted">Older document revisions can be requested from the Foundation.</p>}
 </section>}
 {!guestSession&&<details className="cg04-panel"><summary>Applications and renewal</summary><div className="cg04-buttons">
 {apps.map(a=><button type="button" key={a.ref} aria-pressed={chosen?.ref===a.ref} onClick={()=>{setChosen(a);setStepChoice(null);setReviewAccepted(false);}}>{a.applicationNumber} · {a.status}</button>)}
 <button type="button" disabled={busy||apps.some(a=>["DRAFT","RETURNED","SUBMITTED"].includes(a.status))} onClick={()=>{setChosen(null);setStepChoice(null);setReviewAccepted(false);}}>New application / renewal</button>
 </div></details>}
 {step===1&&(!chosen||editable)&&<MemberApplicationForm application={chosen} plans={plans} guestSession={guestSession} onSaved={saveAndContinue}/>}
 {chosen&&editable&&step===2&&<><MemberEvidencePanel key={chosen.ref+":"+chosen.version} applicationRef={chosen.ref} version={chosen.version} editable onChange={()=>void refresh().catch(()=>setError("Refresh application status before continuing."))} onReady={setProofReady} proofType={proofType} savedProofType={chosen.identityProofType??""} onProofTypeChange={saveProofType} onSaveProofType={()=>saveProofType()} proofTypeBusy={busy}/><div className={styles.stepFooter}><button type="button" className={styles.backButton} onClick={()=>setStep(1)}>← Back</button><span className={styles.securedBadge}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#9ca3af" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>Secured by 256-bit SSL &amp; Razorpay</span><button className={`cg04-primary ${styles.continueButton}`} type="button" disabled={!proofReady||busy||!chosen.identityProofType||proofType!==chosen.identityProofType} onClick={()=>setStep(3)}>Continue to Next Step →</button></div></>}
 {chosen&&editable&&step===3&&<>
  <section className={`cg04-panel ${styles.reviewPlanCard}`}>
   <div className={styles.sectionHead}>
    <div>
     <small className={styles.selectedPlanLabel}>Selected Plan</small>
     <h2 className={styles.selectedPlanName}>{chosen.plan}</h2>
     <strong className={styles.selectedPlanPrice}>{priceText(chosen.feeMinor)}</strong>
    </div>
    <button type="button" className={styles.editPlanButton} onClick={()=>setStep(1)}>
     <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>
     Edit
    </button>
   </div>
  </section>

  <details className={styles.reviewAccordion}>
   <summary>
    <div className={styles.accordionTitle}>
     <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
     <strong>Personal Details</strong>
    </div>
    <span className={styles.viewDetailsText}>View Details ⌄</span>
   </summary>
   <div className={styles.accordionBody}>
    <p><strong>Name:</strong> {chosen.name}</p>
    <p><strong>Mobile:</strong> {chosen.mobile}</p>
    <p><strong>Email:</strong> {chosen.email??"No email provided"}</p>
    <p><strong>Date of birth:</strong> {chosen.dateOfBirth??"Not recorded"}</p>
    <p><strong>Gender:</strong> {chosen.gender??"Not recorded"}</p>
   </div>
  </details>

  <details className={styles.reviewAccordion}>
   <summary>
    <div className={styles.accordionTitle}>
     <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
     <strong>Address Information</strong>
    </div>
    <span className={styles.viewDetailsText}>View Details ⌄</span>
   </summary>
   <div className={styles.accordionBody}>
    <p><strong>Address:</strong> {chosen.address}{chosen.blockMunicipality?", "+chosen.blockMunicipality:""}</p>
    <p><strong>City / Town:</strong> {chosen.city}</p>
    <p><strong>District:</strong> {chosen.district}</p>
    <p><strong>State:</strong> {chosen.state}</p>
    <p><strong>PIN Code:</strong> {chosen.pinCode}</p>
   </div>
  </details>

  <details className={styles.reviewAccordion}>
   <summary>
    <div className={styles.accordionTitle}>
     <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="2"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="7" y1="8" x2="17" y2="8"/><line x1="7" y1="16" x2="13" y2="16"/></svg>
     <strong>Uploaded Documents</strong>
    </div>
    <span className={styles.viewDetailsText}>View Details ⌄</span>
   </summary>
   <div className={styles.accordionBody}>
    <p><strong>Identity proof:</strong> {chosen.identityProofType?.replaceAll("_"," ")??"Not recorded"}</p>
    <MemberEvidencePanel key={chosen.ref} applicationRef={chosen.ref} version={chosen.version} editable={false} onChange={refresh} onReady={setProofReady}/>
   </div>
  </details>

  <section className={`cg04-panel ${styles.paymentSummaryCard}`}>
   <h3>Payment Summary</h3>
   <div className={styles.summaryLine}><span>Membership Plan</span><strong>{chosen.plan}</strong></div>
   <div className={styles.summaryLine}><span>Amount</span><strong>{priceText(chosen.feeMinor)}</strong></div>
   <div className={styles.summaryLine}><span>Processing Fee</span><strong>₹0</strong></div>
   <div className={styles.totalLine}><strong>Total Payable Amount</strong><strong className={styles.totalAmount}>{priceText(chosen.feeMinor)}</strong></div>
  </section>

  <section className={`cg04-panel ${styles.policyCard}`}>
   <label className={styles.consentLabel}>
    <input type="checkbox" checked={reviewAccepted} onChange={e=>setReviewAccepted(e.target.checked)}/>
    <span>I have read and agree to the following: <b className={styles.requiredMark}>*</b></span>
   </label>
   <p>Application updates will be sent to your supplied email address.</p><label className={styles.consentLabel}><input type="checkbox" checked={whatsappOptIn} disabled={busy||!!pending.current} onChange={e=>setWhatsappOptIn(e.target.checked)}/><span>Receive application and document updates on my WhatsApp number (optional).</span></label>
   <ul className={styles.policyList}>
    {[
     {slug:"mandatory-declaration",label:"Mandatory Declaration"},
     {slug:"terms-and-conditions",label:"Terms & Conditions"},
     {slug:"privacy-policy",label:"Privacy Policy"},
     {slug:"refund-and-cancellation",label:"Refund & Cancellation Policy"},
     {slug:"membership-policy",label:"Membership Policy"},
    ].map(p=>(
     <li key={p.slug}>
      <a href={"/policies/"+p.slug} target="_blank" rel="noopener noreferrer" className={styles.policyLink}>
       <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
       {p.label}
      </a>
     </li>
    ))}
   </ul>
  </section>

  <div className={styles.stepFooter}>
   <button type="button" className={styles.backButton} onClick={()=>setStep(2)}>← Back</button>
   <span className={styles.securedBadge}>
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
    Secured by 256-bit SSL &amp; Razorpay
   </span>
   <button className={styles.proceedPaymentButton} disabled={busy||!!pending.current||!reviewAccepted||!proofReady} onClick={()=>action("submit")}>Proceed to Payment →</button>
  </div>
 </>}
 {chosen&&step===4&&<section className="cg04-panel">
 {fee&&["GATEWAY_CAPTURED","VERIFIED","NOT_DUE"].includes(fee.paymentStatus)?<div className={styles.paymentSuccess} role="status"><span className={styles.successMark} aria-hidden="true">✓</span><h2>{fee.paymentStatus==="NOT_DUE"?"Application Submitted!":"Payment Successful!"}</h2><p>{fee.paymentStatus==="NOT_DUE"?"Your application has been submitted. No payment is required.":"Your membership payment has been received. Please do not pay again."}</p><strong>{priceText(chosen.feeMinor)}</strong></div>:<h2>{fee?.paymentStatus==="PENDING"?"Complete Your Payment":"Membership Application Status"}</h2>}
 <dl className={styles.paymentSummary}><div><dt>Application number</dt><dd>{chosen.applicationNumber}</dd></div><div><dt>Membership plan</dt><dd>{chosen.plan}</dd></div><div><dt>Application status</dt><dd>{chosen.status==="SUBMITTED"?(chosen.reviewStatus==="PENDING_OWNER"?"Pending activation":"Pending approval"):chosen.status.replaceAll("_"," ").toLowerCase()}</dd></div><div><dt>Payment status</dt><dd className={fee&&["GATEWAY_CAPTURED","VERIFIED","NOT_DUE"].includes(fee.paymentStatus)?styles.paymentConfirmed:undefined}>{fee?.paymentStatus==="GATEWAY_CAPTURED"||fee?.paymentStatus==="VERIFIED"?"Paid":fee?.paymentStatus==="NOT_DUE"?"No fee due":fee?.paymentStatus.replaceAll("_"," ").toLowerCase()??"Checking status"}</dd></div>{fee?.gatewayPaymentReference&&<div><dt>Payment reference</dt><dd>{fee.gatewayPaymentReference}</dd></div>}</dl>
 {fee?.paymentStatus==="GATEWAY_CAPTURED"&&<p className={styles.paymentNote}>Your payment is confirmed by Razorpay. Bank reconciliation and membership activation will be completed separately.</p>}
 {guestSession&&<p className={styles.paymentNote}>Keep your application number. Your private browser session is available for seven days.</p>}
 {chosen.reviewRemarks&&<p role="status">Reviewer notes: {chosen.reviewRemarks}</p>}
 {["SUBMITTED","APPROVED"].includes(chosen.status)&&fee&&["NOT_DUE","VERIFIED","GATEWAY_CAPTURED"].includes(fee.paymentStatus)&&<MemberPdfDownload className={styles.receiptDownload} href={"/api/community/documents/applications/"+chosen.ref+"/payment-slip/download"} label="Download membership payment slip"/>}
 {chosen.status==="SUBMITTED"&&(!fee||fee.paymentStatus==="PENDING")&&<MemberOnlinePayment key={chosen.ref+":"+chosen.version} applicationRef={chosen.ref} autoStart={autoCheckout.current===chosen.ref} onAutoStart={()=>{autoCheckout.current=null;}} onCaptured={()=>setFeeEpoch(x=>x+1)}/>}
 {chosen.status==="SUBMITTED"&&chosen.reviewStatus==="PENDING_OWNER"&&fee&&["NOT_DUE","VERIFIED"].includes(fee.paymentStatus)&&<button className="cg04-primary" disabled={busy||!!pending.current} onClick={()=>action("activate")}>Complete approved membership</button>}
 <div className="cg04-buttons"><button type="button" onClick={()=>{setFeeEpoch(x=>x+1);void act(refresh);}}>Refresh application status</button><a href="/membership">Back to membership plans</a></div>
 </section>}
 {chosen&&editable&&step>3&&<div className="cg04-buttons"><button type="button" disabled={busy||!!pending.current} onClick={()=>action("cancel")}>Cancel draft</button></div>}
 {pending.current&&<section role="status" className="cg04-panel"><p>Outcome uncertain. Refresh the current record first, then retry the original request. Do not create a second transaction.</p><div className="cg04-buttons"><button disabled={busy} onClick={()=>void act(refresh)}>Refresh</button><button disabled={busy} onClick={()=>send(pending.current!)}>Retry same request</button></div></section>}
 {!guestSession&&step>3&&<details className="cg04-panel"><summary>Membership rewards and referral code</summary><PublicRewardsCatalogue/><PublicReferralCode/></details>}
 {!guestSession&&step>3&&<div className="cg04-buttons"><button disabled={busy} onClick={()=>void act(refresh)}>Refresh membership status</button><a href="/membership">Back to plans</a></div>}
 </>}
 </>}</div></section>;
}
