"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import type {CG04Application,CG04Member,CG04MemberHistory,CG19OwnMemberPacks,CG04MembershipFee,CG04PublicTier,CG04PublicTierPage} from "@careganga/api-contracts";
import {CommunityAuth} from "./community-auth";
import {PublicRewardsCatalogue} from "../referrals/public-rewards-catalogue";
import {PublicReferralCode} from "../referrals/public-referral-code";
import {MemberApplicationForm} from "./member-application-form";
import {MemberEvidencePanel} from "./member-evidence-panel";
import {priceText} from "./tier-display";
type Pending={path:string;body:Record<string,unknown>};
async function api<T>(path:string,method:"GET"|"POST"="GET",body?:Record<string,unknown>):Promise<T>{
 const r=await fetch("/api/community"+path,{method,headers:body?{"Content-Type":"application/json"}:undefined,body:body?JSON.stringify(body):undefined,cache:"no-store",signal:AbortSignal.timeout(15000)});
 const data=await r.json().catch(()=>null);
 if(!r.ok||data===null)throw new Error(typeof data?.message==="string"?data.message:"The membership outcome could not be confirmed. Refresh before retrying.");
 return data as T;
}
export function MemberSelfService(){
 const [signed,setSigned]=useState(false),[verified,setVerified]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [apps,setApps]=useState<CG04Application[]>([]),[chosen,setChosen]=useState<CG04Application|null>(null),[member,setMember]=useState<CG04Member|null>(null),[history,setHistory]=useState<CG04MemberHistory|null>(null),[issued,setIssued]=useState<CG19OwnMemberPacks|null>(null),[fee,setFee]=useState<CG04MembershipFee|null>(null),[plans,setPlans]=useState<CG04PublicTier[]>([]),[code,setCode]=useState("");
 const pending=useRef<Pending|null>(null),sequence=useRef(0);
 const [step,setStep]=useState<1|2|3>(1);const editable=!!chosen&&["DRAFT","RETURNED"].includes(chosen.status);const currentStep=chosen?(editable?step:4):1;
 const refresh=useCallback(async()=>{
  const n=++sequence.current;
  let phone:{verified:boolean};
  try{phone=await api<{verified:boolean}>("/mobile/status");}catch(e){if(n===sequence.current){setSigned(false);setVerified(false);setApps([]);setChosen(null);setMember(null);setHistory(null);setIssued(null);setFee(null);}throw e;}
  if(n!==sequence.current)return;
  setSigned(true);setVerified(phone.verified);
  if(!phone.verified){setApps([]);setChosen(null);setMember(null);setHistory(null);setIssued(null);return;}
  const [list,self,terms,documents]=await Promise.all([api<{items:CG04Application[]}>("/applications"),api<{member:CG04Member|null}>("/me"),api<CG04MemberHistory>("/me/history"),api<CG19OwnMemberPacks>("/documents/me").catch(()=>null)]);
  if(n!==sequence.current)return;
  setApps(list.items);setMember(self.member);setHistory(terms);setIssued(documents);
  setChosen(old=>list.items.find(x=>x.ref===old?.ref)??list.items.find(x=>["DRAFT","RETURNED","SUBMITTED"].includes(x.status))??list.items[0]??null);
 },[]);
 useEffect(()=>{
  let live=true;
  void refresh().catch(()=>{if(live)setSigned(false);}).finally(()=>{if(live)setLoading(false);});
  void (async()=>{const all:CG04PublicTier[]=[];let cursor="";for(let i=0;i<4;i++){
   const r=await fetch("/api/public/membership/tiers?"+new URLSearchParams({cursor}),{cache:"no-store",signal:AbortSignal.timeout(10000)});
   if(!r.ok)throw Error();const v=await r.json() as CG04PublicTierPage;if(!Array.isArray(v.items))throw Error();all.push(...v.items);if(!v.nextCursor)break;cursor=v.nextCursor;
  }if(live)setPlans(all);})().catch(()=>{if(live)setError("Current membership plans are unavailable. Refresh before choosing a plan.");});
  return()=>{live=false;sequence.current++;};
 },[refresh]);
 useEffect(()=>{
  const onVisibility=()=>{
   if(document.visibilityState!=="visible"){sequence.current++;setApps([]);setChosen(null);setMember(null);setHistory(null);setIssued(null);setFee(null);setVerified(false);setLoading(true);setCode("");setStep(1);}
   else void refresh().catch(()=>setError("Private membership status could not be confirmed. Retry.")).finally(()=>setLoading(false));
  };
  document.addEventListener("visibilitychange",onVisibility);
  return()=>document.removeEventListener("visibilitychange",onVisibility);
 },[refresh]);
 useEffect(()=>{setFee(null);if(!chosen)return;let active=true;void api<CG04MembershipFee>("/applications/"+chosen.ref+"/fee").then(x=>{if(active&&document.visibilityState==="visible")setFee(x);}).catch(()=>{if(active&&document.visibilityState==="visible")setFee(null);});return()=>{active=false;};},[chosen?.ref,chosen?.version]);
 const act=async(job:()=>Promise<void>)=>{if(busy)return;setBusy(true);setError("");setNotice("");try{await job();}catch(e){setError(e instanceof Error?e.message:"Outcome uncertain. Refresh before retrying.");}finally{setBusy(false);}};
 const send=(cmd:Pending)=>void act(async()=>{pending.current=cmd;await api(cmd.path,"POST",cmd.body);pending.current=null;await refresh();setNotice("The original action has been confirmed. Review the updated status.");});
 const action=(kind:"submit"|"cancel"|"activate")=>{if(!chosen||busy||pending.current)return;send({path:"/applications/"+chosen.ref+"/"+kind,body:{requestKey:crypto.randomUUID(),...(kind==="activate"?{}:{expectedVersion:chosen.version})}});};
 const logout=()=>void act(async()=>{await api("/logout","POST",{});pending.current=null;setSigned(false);setVerified(false);setChosen(null);setApps([]);setMember(null);setHistory(null);setIssued(null);setFee(null);setStep(1);});
 const verify=()=>void act(async()=>{await api("/mobile/start","POST",{});setNotice("Verification code requested. Delivery is not guaranteed.");});
 const confirm=()=>void act(async()=>{const r=await api<{status:string}>("/mobile/confirm","POST",{code});if(r.status!=="VERIFIED")throw new Error("Mobile verification was not confirmed.");setCode("");await refresh();});
 return <section className="cg04-public cg04-self-service cg04-registration-wizard"><header className="cg04-wizard-header"><div><strong>CareGanga Foundation</strong><p>Membership Registration{chosen?" — "+chosen.plan+" ("+priceText(chosen.feeMinor)+")":""}</p></div><a href="/membership">Close</a></header>
 {error&&<p className="cg04-error" role="alert">{error}</p>}{notice&&<p role="status" className="cg04-panel">{notice}</p>}
 {loading?<p role="status">Checking membership account…</p>:!signed?<CommunityAuth onSignedIn={refresh}/>:
 <><div className="cg04-panel cg04-buttons"><strong>Your private membership account</strong><button disabled={busy} onClick={logout}>Sign out</button></div>
 {!verified?<section className="cg04-panel"><h2>Verify contact</h2><p>Verify the mobile number on your account before submitting an application.</p><button disabled={busy} onClick={verify}>Request verification code</button><label>Received code<input value={code} onChange={e=>setCode(e.target.value)} maxLength={10}/></label><button disabled={busy||!code} onClick={confirm}>Verify code</button></section>:
 <>
 {(member||apps.length>0)&&<section className="cg04-panel"><h2>Current membership</h2>{member?<p>{member.memberNumber} · {member.plan} · {member.status} · Valid {member.expiresOn?"until "+member.expiresOn:"for lifetime"}</p>:<p>No membership identity has been issued yet.</p>}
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
 </section>}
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
 <section className="cg04-panel"><h2>Applications and renewal</h2><div className="cg04-buttons">
 {apps.map(a=><button type="button" key={a.ref} aria-pressed={chosen?.ref===a.ref} disabled={busy||!!pending.current} onClick={()=>{setChosen(a);setStep(1);}}>{a.applicationNumber} · {a.status}</button>)}
 <button type="button" disabled={busy||!!pending.current||apps.some(a=>["DRAFT","RETURNED","SUBMITTED"].includes(a.status))} onClick={()=>{setChosen(null);setStep(1);}}>New application / renewal</button>
 </div></section>
 <ol className="cg04-wizard-steps" aria-label="Registration progress">{["Personal Details","Documents","Review","Payment"].map((label,i)=><li key={label} aria-current={i+1===currentStep?"step":undefined} className={i+1<currentStep?"cg04-step-complete":""}><span aria-hidden="true">{i+1}</span><strong>{label}</strong></li>)}</ol>
 {currentStep===1&&<MemberApplicationForm key={chosen?.ref??"new"} application={chosen} plans={plans} onSaved={refresh} onConfirmed={()=>setStep(2)}/>}
 {chosen&&editable&&currentStep===2&&<><MemberEvidencePanel key={chosen.ref+":"+chosen.version} applicationRef={chosen.ref} version={chosen.version} editable onChange={refresh} onContinue={()=>setStep(3)}/><div className="cg04-wizard-footer"><button disabled={busy||!!pending.current} onClick={()=>setStep(1)}>← Back to Personal Details</button><button disabled={busy||!!pending.current} onClick={()=>action("cancel")}>Cancel draft</button></div></>}
 {chosen&&editable&&currentStep===3&&<section className="cg04-panel cg04-wizard-review"><h2>Review your application</h2><p>Check your saved details before submitting them for Foundation approval.</p><dl className="cg04-member-detail-fields">{[["Application",chosen.applicationNumber],["Full name",chosen.name],["Date of birth",chosen.dateOfBirth??"Not provided"],["Gender",chosen.gender??"Not provided"],["Mobile",chosen.mobile],["Email",chosen.email??"Not provided"],["Address",[chosen.address,chosen.blockMunicipality,chosen.city,chosen.district,chosen.state,chosen.pinCode].filter(Boolean).join(", ")],["Membership plan",chosen.plan],["Accepted fee",priceText(chosen.feeMinor)]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><p className="cg04-muted">Your identity evidence and accepted plan will be checked again on the server. Approval and verified payment are required before activation.</p><div className="cg04-wizard-footer"><button disabled={busy||!!pending.current} onClick={()=>setStep(2)}>← Back to Documents</button><button className="cg04-primary" disabled={busy||!!pending.current} onClick={()=>action("submit")}>Submit for approval →</button><button disabled={busy||!!pending.current} onClick={()=>action("cancel")}>Cancel draft</button></div></section>}
 {chosen&&currentStep===4&&<section className="cg04-panel cg04-wizard-review"><h2>Payment and application status</h2><p>Application {chosen.applicationNumber} · {chosen.plan}</p><p>Status: <strong>{chosen.status.replaceAll("_"," ")}</strong></p>
 {chosen.reviewReference&&<p>Review {chosen.reviewReference} · {chosen.reviewStatus?.replaceAll("_"," ")}</p>}
 {chosen.reviewRemarks&&<p role="status">Reviewer notes: {chosen.reviewRemarks}</p>}
 <dl className="cg04-member-detail-fields"><div><dt>Accepted fee</dt><dd>{priceText(chosen.feeMinor)}</dd></div><div><dt>Payment</dt><dd>{fee?.paymentStatus.replaceAll("_"," ")??"Not confirmed"}</dd></div>{fee&&<div><dt>Verified amount</dt><dd>{priceText(fee.verifiedMinor)}</dd></div>}</dl>
 <p className="cg04-muted">Only confirmed Foundation finance records establish payment. A posted bank entry is not verified payment. Online membership checkout is not currently available in this flow.</p>
 {chosen.status==="SUBMITTED"&&chosen.reviewStatus==="PENDING_OWNER"&&fee&&["NOT_DUE","VERIFIED"].includes(fee.paymentStatus)&&<button className="cg04-primary" disabled={busy||!!pending.current} onClick={()=>action("activate")}>Complete approved membership</button>}
 <div className="cg04-wizard-footer"><button disabled={busy||!!pending.current} onClick={()=>void act(refresh)}>Refresh status</button><a href="/membership">Back to membership plans</a></div></section>}
 {pending.current&&<section role="status" className="cg04-panel"><p>Outcome uncertain. Refresh the current record first, then retry the original request. Do not create a second transaction.</p><div className="cg04-buttons"><button disabled={busy} onClick={()=>void act(refresh)}>Refresh</button><button disabled={busy} onClick={()=>send(pending.current!)}>Retry same request</button></div></section>}
 <PublicRewardsCatalogue/>
 <PublicReferralCode/>
 <div className="cg04-buttons"><button disabled={busy} onClick={()=>void act(refresh)}>Refresh membership status</button><a href="/membership">Back to plans</a></div>
 </>}
 </>}</section>;
}
