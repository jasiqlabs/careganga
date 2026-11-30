"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import type {CG04Application,CG04ApplicantOptions,CG04PublicTier} from "@careganga/api-contracts";
import {priceText,durationLabel} from "./tier-display";
import styles from "./membership-reference.module.css";
import {ReferralCodeCheck} from "../referrals/referral-code-check";
type Draft={dateOfBirth:string;gender:string;blockMunicipality:string;identityProofType:string;address:string;city:string;pinCode:string;stateRef:string;districtRef:string;branchRef:string;referral:string;consent:boolean};
const blank=():Draft=>({dateOfBirth:"",gender:"",blockMunicipality:"",identityProofType:"",address:"",city:"",pinCode:"",stateRef:"",districtRef:"",branchRef:"",referral:"",consent:false});
type Command={path:string;method:"POST"|"PATCH";body:Record<string,unknown>};
type GuestContact={firstName:string;lastName:string;mobile:string;email:string};
export function MemberApplicationForm({application,plans,onSaved,guest=false,guestSession=false}:{application:CG04Application|null;plans:CG04PublicTier[];onSaved:(record?:CG04Application)=>Promise<void>;guest?:boolean;guestSession?:boolean}){
 const [draft,setDraft]=useState<Draft>(blank),[offer,setOffer]=useState(""),[options,setOptions]=useState<CG04ApplicantOptions|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const pending=useRef<Command|null>(null),postalSeq=useRef(0),guestRequest=useRef<{contact:string;key:string}|null>(null);
 const [contact,setContact]=useState<GuestContact>({firstName:"",lastName:"",mobile:"",email:""});
 const updateContact=(key:keyof GuestContact,value:string)=>setContact(x=>({...x,[key]:value}));
 const [postalNote,setPostalNote]=useState(""),[optionsError,setOptionsError]=useState(""),[optionsLoading,setOptionsLoading]=useState(true),[optionsRetry,setOptionsRetry]=useState(0);
 useEffect(()=>{postalSeq.current++;setPostalNote("");setOffer(application?.planCode??new URLSearchParams(window.location.search).get("plan")??"");const incoming=new URLSearchParams(window.location.search).get("ref")??"";
 const referral=/^[A-Za-z0-9_-]{32}$/.test(incoming)?incoming:"";
 setDraft(application?{dateOfBirth:application.dateOfBirth??"",gender:application.gender??"",blockMunicipality:application.blockMunicipality??"",identityProofType:application.identityProofType??"",address:application.address,city:application.city,pinCode:application.pinCode,stateRef:application.stateRef,districtRef:application.districtRef,branchRef:application.branchRef??"",referral:application.referral,consent:false}:{...blank(),referral});},[application?.ref,application?.version]);
 useEffect(()=>{if(!offer&&!application&&!new URLSearchParams(window.location.search).get("plan")&&plans.length)setOffer(plans[0].planCode);},[offer,application,plans]);
 const chosenPlan=plans.find(x=>x.planCode===offer);
 const planAvailable=!!chosenPlan||!!application&&application.planCode===offer;
 const selectedRevision=chosenPlan?.offerRevision??(application?.planCode===offer?application.offerRevision:undefined);
 useEffect(()=>{setDraft(d=>({...d,consent:false}));},[offer,selectedRevision]);
 useEffect(()=>{let active=true;setOptionsError("");setOptionsLoading(true);setOptions(old=>old?{...old,districts:[]}:null);const url="/api/community/applications/"+(guest?"registration-options":"options")+(draft.stateRef?"?stateRef="+encodeURIComponent(draft.stateRef):"");void fetch(url,{cache:"no-store",signal:AbortSignal.timeout(10000)}).then(async r=>{if(!r.ok)throw Error();return r.json() as Promise<CG04ApplicantOptions>}).then(v=>{if(active){if(!Array.isArray(v.states)||!Array.isArray(v.districts)||!v.states.length)throw Error("No active states are configured in the Foundation geography master.");setOptions(v);if(draft.stateRef&&!v.districts.length)setOptionsError("No active districts are configured for the selected state.");}}).catch(e=>{if(active){setOptions(null);setOptionsError(e instanceof Error&&e.message.startsWith("No active")?e.message:"Unable to load states and districts. Please retry.");}}).finally(()=>{if(active)setOptionsLoading(false);});return()=>{active=false;};},[draft.stateRef,guest,optionsRetry]);
 const lookupPin=async(pin:string)=>{const n=++postalSeq.current;setPostalNote("");if(!/^[1-9][0-9]{5}$/.test(pin))return;setPostalNote("Checking PIN code…");try{const r=await fetch("/api/community/applications/"+(guest?"registration-postal-lookup":"postal-lookup")+"?pin="+encodeURIComponent(pin),{cache:"no-store",signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error();const v=await r.json();if(n!==postalSeq.current)return;if(v.status==="MATCH"&&Array.isArray(v.matches)&&v.matches.length===1){const m=v.matches[0];setDraft(d=>d.pinCode===pin?{...d,stateRef:m.stateRef,districtRef:m.districtRef}:d);setPostalNote("State and district selected from PIN. Please confirm.");}else setPostalNote("Select your state and district manually.");}catch{if(n===postalSeq.current)setPostalNote("PIN lookup unavailable. Select state and district manually.");}};
 useEffect(()=>()=>{postalSeq.current++;},[]);
 const update=(k:keyof Draft,v:string|boolean)=>setDraft(d=>({...d,[k]:v}));
 const expectedContact=()=>({name:(contact.firstName.trim()+" "+contact.lastName.trim()).replace(/\s+/g," "),mobile:"+91"+contact.mobile,email:contact.email.trim().toLowerCase()});
 const send=async(cmd:Command)=>{if(busy)return;setBusy(true);setError("");setNotice("");
  try{const r=await fetch("/api/community"+cmd.path,{method:cmd.method,headers:{"Content-Type":"application/json"},body:JSON.stringify(cmd.body),cache:"no-store",signal:AbortSignal.timeout(15000)});
   const v=await r.json().catch(()=>null);if(!r.ok||!v){if(r.status===400||r.status===429)pending.current=null;throw Error(typeof v?.message==="string"?v.message:"The result could not be confirmed. Refresh before retrying.");}
   const record=v.record as CG04Application|undefined;if(!record||typeof record.ref!=="string"||!Number.isInteger(record.version))throw Error("Saved application could not be confirmed. Refresh before retrying.");await onSaved(record);pending.current=null;setNotice("Application saved. Continue to Documents.");
  }catch(e){setError(e instanceof Error?e.message:"Save result uncertain. Check your application status before retrying.");}
  finally{setBusy(false);}
 };
 const submit=(e:FormEvent)=>{e.preventDefault();if(busy||pending.current||optionsLoading||optionsError||!draft.consent||!options||!planAvailable )return;
  const valid=chosenPlan??(application?.planCode===offer?{planCode:offer,offerRevision:application.offerRevision}:null);
  if(!valid){setError("Choose an available membership plan.");return;}
  const body={...draft,branchRef:draft.branchRef||null,planCode:valid.planCode,offerRevision:valid.offerRevision,requestKey:crypto.randomUUID(),...(application?{expectedVersion:application.version}:{})};
  const claimed=expectedContact();
  if(guest){const signature=JSON.stringify(claimed);if(guestRequest.current?.contact!==signature){const bytes=crypto.getRandomValues(new Uint8Array(32));guestRequest.current={contact:signature,key:"mg_"+Array.from(bytes,x=>x.toString(16).padStart(2,"0")).join("")};}}
  const cmd={path:guest?"/applications/guest-registration":application?"/applications/"+application.ref:"/applications",method:application?"PATCH" as const:"POST" as const,body:guest?{contact:claimed,draft:body,sessionKey:guestRequest.current!.key}:body};pending.current=cmd;void send(cmd);
 };
 return <form className={`cg04-enroll-form ${styles.applicationForm}`} onSubmit={submit}>
 <h2>{application?"Update personal details":"Personal details"}</h2>
 {error&&<p className="cg04-error" role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 <fieldset className="cg04-enroll-fields" disabled={busy||!!pending.current}>
 <section className="cg04-panel"><h3>Basic Information</h3><p className="cg04-muted">{guest?"Enter your details as per government-issued ID.":guestSession?"Your saved applicant contact details.":"Your account details are used for the membership application."}</p>
 {guest?<div className={styles.fields}><label>First name *<input required minLength={2} maxLength={100} autoComplete="given-name" value={contact.firstName} onChange={e=>updateContact("firstName",e.target.value)}/></label><label>Last name *<input required maxLength={100} autoComplete="family-name" value={contact.lastName} onChange={e=>updateContact("lastName",e.target.value)}/></label><label>Mobile number *<input required pattern="[6-9][0-9]{9}" maxLength={10} inputMode="tel" autoComplete="tel-national" placeholder="10-digit mobile number" value={contact.mobile} onChange={e=>updateContact("mobile",e.target.value)}/></label><label>Email address *<input required type="email" maxLength={254} autoComplete="email" value={contact.email} onChange={e=>updateContact("email",e.target.value)}/></label></div>:<div className={styles.fields}><label className={styles.full}>Full legal name<input readOnly value={options?.contact?.name??application?.name??""}/></label><label>Mobile number<input readOnly value={options?.contact?.mobile??application?.mobile??""}/></label><label>Email address<input readOnly value={options?.contact?.email??application?.email??""}/></label></div>}
 <div className={styles.fields}><label>Date of birth *<input type="date" required min="1900-01-01" max={new Date().toISOString().slice(0,10)} value={draft.dateOfBirth} onChange={e=>update("dateOfBirth",e.target.value)}/></label><label>Gender *<select required value={draft.gender} onChange={e=>update("gender",e.target.value)}><option value="">Select gender</option><option value="MALE">Male</option><option value="FEMALE">Female</option><option value="OTHER">Other</option></select></label></div>
 <label>Membership plan<select required value={planAvailable?offer:""} onChange={e=>setOffer(e.target.value)}>
 <option value="">Choose an available membership plan</option>
 {application&&!plans.some(x=>x.planCode===application.planCode)&&<option value={application.planCode}>{application.plan} — previously accepted offer</option>}
 {plans.map(x=><option value={x.planCode} key={x.planCode}>{x.name} — {priceText(x.feeMinor)} / {durationLabel(x)}</option>)}</select></label>
 {offer&&!planAvailable&&<p role="status">The selected plan is not currently available. Choose a current plan.</p>}
 </section><section className="cg04-panel"><h3>Address Information</h3><p className="cg04-muted">Your current residential address</p><div className={styles.fields}>
 <label className={styles.full}>PIN code<input value={draft.pinCode} required maxLength={6} inputMode="numeric" pattern="[1-9][0-9]{5}" onChange={e=>{update("pinCode",e.target.value);void lookupPin(e.target.value);}}/><small role="status">{postalNote||"Enter a six-digit PIN to look up state and district."}</small>{/^[1-9][0-9]{5}$/.test(draft.pinCode)&&postalNote.includes("manually")&&<button type="button" onClick={()=>void lookupPin(draft.pinCode)}>Retry PIN lookup</button>}</label>
 {optionsError&&<div className={styles.full} role="alert"><p>{optionsError}</p><button type="button" onClick={()=>setOptionsRetry(x=>x+1)}>Retry location list</button></div>}
 <label>State<select value={draft.stateRef} required disabled={!options?.states.length} onChange={e=>{postalSeq.current++;setPostalNote("");setDraft(x=>({...x,stateRef:e.target.value,districtRef:""}));}}><option value="">{optionsLoading&&!options?.states.length?"Loading states…":"Select state"}</option>{options?.states.map(x=><option value={x.value} key={x.value}>{x.label}</option>)}</select></label>
 <label>District<select value={draft.districtRef} required disabled={optionsLoading||!options?.districts.length||!draft.stateRef} onChange={e=>{postalSeq.current++;setPostalNote("");update("districtRef",e.target.value);}}><option value="">{optionsLoading&&draft.stateRef?"Loading districts…":"Select district"}</option>{options?.districts.map(x=><option value={x.value} key={x.value}>{x.label}</option>)}</select></label>
 <label>Block / Municipality<input maxLength={120} value={draft.blockMunicipality} onChange={e=>update("blockMunicipality",e.target.value)}/></label><label>City / town<input value={draft.city} maxLength={120} required onChange={e=>update("city",e.target.value)}/></label>
 {!guest&&<label>Branch preference<select value={draft.branchRef} onChange={e=>update("branchRef",e.target.value)}><option value="">None</option>{options?.branches.map(x=><option value={x.value} key={x.value}>{x.label}</option>)}</select></label>}
 <label className={styles.full}>Identity proof type *<select required value={draft.identityProofType} onChange={e=>update("identityProofType",e.target.value)}><option value="">Select identity proof</option>{[["AADHAAR","Aadhaar card"],["VOTER_ID","Voter ID"],["PAN","PAN card"],["PASSPORT","Passport"],["DRIVING_LICENCE","Driving licence"],["RATION_CARD","Ration card"],["OTHER","Other identity proof"]].map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label><label className={styles.full}>Full address<textarea value={draft.address} required maxLength={1000} onChange={e=>update("address",e.target.value)}/></label></div></section>
 <section className="cg04-panel"><h3>Referral Information</h3><p className="cg04-muted">Optional — enter your referral code if you have one.</p>
 <label>Referral code<input value={draft.referral} maxLength={100} onChange={e=>update("referral",e.target.value)}/></label>
  <ReferralCodeCheck code={draft.referral}/></section>
 <section className="cg04-panel"><label><input type="checkbox" checked={draft.consent} onChange={e=>update("consent",e.target.checked)}/> I agree to processing of my membership application and protected evidence.</label></section>
 </fieldset>
 <div className={styles.stepFooter}><span>Secure membership application</span><button className="cg04-primary" disabled={busy||optionsLoading||!!optionsError||!options||!planAvailable||!draft.consent||!!pending.current}>{busy?"Saving…":"Continue to Documents →"}</button></div>
 {pending.current&&!busy&&<div className="cg04-enroll-retry" role="status"><p>Save result uncertain. Refresh your applications before retrying the same request.</p>{!guest&&<button type="button" disabled={busy} onClick={()=>void onSaved()}>Refresh applications</button>}<button type="button" disabled={busy} onClick={()=>void send(pending.current!)}>Retry the original request</button></div>}
 </form>;
}
