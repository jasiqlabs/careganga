"use client";
import {useCallback,useEffect,useRef,useState,type FormEvent} from "react";
import {isDonationCheckoutOrder,openDonationCheckout} from "./donation-checkout-sdk";
type Outcome={status:string;amountMinor:string;currency:string;statusToken:string;expiresAt:string;replayed:boolean};
type Payment={status:string;checkoutUrl:string|null;message?:string;linkId?:string};
const sourceStatuses=["REQUESTED","LINK_READY","PAYMENT_PENDING","VERIFIED_EXTERNAL","RECONCILIATION_PENDING","RECEIVED_POSTED","FAILED","EXPIRED"];
function amountInMinor(value:string):string|null{
 if(!/^(0|[1-9][0-9]{0,11})(\.[0-9]{1,2})?$/.test(value))return null;
 const [units,fraction=""]=value.split(".");const minor=BigInt(units)*100n+BigInt(fraction.padEnd(2,"0"));
 return minor>=100n&&minor<=99999999999999n?minor.toString():null;
}

class DonationRequestError extends Error{constructor(message:string,readonly status:number){super(message);}}
async function api<T>(route:string,value:object):Promise<T>{
 const res=await fetch("/api/public/donations"+route,{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify(value),signal:AbortSignal.timeout(18000)});
 const response:unknown=await res.json().catch(()=>null);
 if(!res.ok||!response)throw new DonationRequestError(response&&typeof response==="object"&&"message" in response&&typeof response.message==="string"?response.message:"Donation response cannot be confirmed. Retry the original request.",res.status);
 return response as T;
}
export function PublicDonationForm({campaignSlug=null,policies=[],paymentAvailable=true}:{campaignSlug?:string|null;policies?:{label:string;href:string}[];paymentAvailable?:boolean}){
 const [preset,setPreset]=useState("1000"),[custom,setCustom]=useState(""),amount=custom||preset;
 const [name,setName]=useState(""),[email,setEmail]=useState(""),[mobile,setMobile]=useState(""),[remarks,setRemarks]=useState(""),[anonymousPublic,setAnonymousPublic]=useState(false),
  [pan,setPan]=useState(""),[address,setAddress]=useState(""),[geography,setGeography]=useState(""),[recurringIntent,setRecurringIntent]=useState(false),[extra,setExtra]=useState(false),
  [consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[proof,setProof]=useState("");
 const [recent,setRecent]=useState<"CHECKING"|"NONE"|"UNRESOLVED"|"UNKNOWN">("CHECKING"),[reference,setReference]=useState("");
 const intentKey=useRef<string|null>(null),linkKey=useRef<string|null>(null),running=useRef(false),sessionSequence=useRef(0);
 const checkSession=useCallback(async()=>{
  const seq=++sessionSequence.current;setRecent("CHECKING");
  try{
   const r=await api<{state:string;reference?:string}>("/resume-active",{});
   if(seq!==sessionSequence.current)return;
   if(r.state==="NONE"||r.state==="RESOLVED"){setRecent("NONE");setReference("");}
   else if(r.state==="UNRESOLVED"&&typeof r.reference==="string"&&/^(?:plink|order)_[A-Za-z0-9]{8,}$/.test(r.reference)){setRecent("UNRESOLVED");setReference(r.reference);}
   else setRecent("UNKNOWN");
  }catch{if(seq===sessionSequence.current)setRecent("UNKNOWN");}
 },[]);
 useEffect(()=>{void checkSession();const onShow=(e:PageTransitionEvent)=>{if(!e.persisted)return;if(running.current){window.location.reload();return;}void checkSession();};window.addEventListener("pageshow",onShow);return()=>{sessionSequence.current++;window.removeEventListener("pageshow",onShow);};},[checkSession]);
 const requestLink=async(token:string)=>{
  if(!linkKey.current)linkKey.current=crypto.randomUUID();
  const out=await api<Payment>("/payment-link",{statusToken:token,requestKey:linkKey.current,standardCheckout:true});
  if(out.status==="LINK_READY"&&isDonationCheckoutOrder(out)){
   if(out.amountMinor!==amountInMinor(amount))throw Error("Original order amount does not match your donation.");
   await openDonationCheckout(out,{name:name.trim(),email:email.trim(),contact:mobile.trim()});return true;
  }
  // Retain compatibility with an existing verified hosted link; no manual link UI.
  if(out.status==="LINK_READY"&&out.checkoutUrl){
   const u=new URL(out.checkoutUrl);
   if(u.protocol!=="https:"||u.hostname!=="rzp.io"||u.username||u.password||u.port)throw Error("The secure payment link could not be verified.");
   window.location.assign(u.toString());return true;
  }
  if(["VERIFIED_EXTERNAL","RECEIVED_POSTED","RECONCILIATION_PENDING"].includes(out.status)&&typeof out.linkId==="string"&&/^(?:plink|order)_[A-Za-z0-9]{8,}$/.test(out.linkId)){
   window.location.assign("/donate/success?ref="+encodeURIComponent(out.linkId));return true;
  }
  throw Error(out.message??"Checkout could not be confirmed. Please retry the same donation.");
 };
 const create=async(event:FormEvent)=>{
  event.preventDefault();if(running.current||!consent||!paymentAvailable||recent!=="NONE")return;
  const expectedMinor=amountInMinor(amount);
  if(expectedMinor===null){setError("Enter a donation of at least ₹1, with no more than two decimal places.");return;}
  if(!anonymousPublic&&(!name.trim()||!email.trim()||!mobile.trim())){setError("Enter your name, email address and mobile number.");return;}
  if(mobile.trim()&&!/^[+]?[0-9]{8,15}$/.test(mobile.trim())){setError("Enter a valid mobile number.");return;}
  if(!intentKey.current)intentKey.current=crypto.randomUUID();
  running.current=true;setBusy(true);setError("");let opened=false;
  try{
   if(proof){opened=await requestLink(proof);return;}
   const out=await api<Outcome>("",{requestKey:intentKey.current,campaignSlug,amount,consent:true,
    donor:{name,mobile,email,pan,address,geography,remarks,recurringIntent,...(anonymousPublic?{anonymousPublic:true}:{})}});
   if(typeof out.statusToken!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(out.statusToken)||!sourceStatuses.includes(out.status)||out.amountMinor!==expectedMinor||out.currency!=="INR"||typeof out.replayed!=="boolean"||!Number.isFinite(Date.parse(out.expiresAt))||Date.parse(out.expiresAt)<=Date.now())throw Error("Donation request cannot be confirmed.");
   setProof(out.statusToken);
   if(["REQUESTED","LINK_READY"].includes(out.status))opened=await requestLink(out.statusToken);
   else {opened=await requestLink(out.statusToken);}
  }catch(e){
   // A definitive input rejection did not create the original donation.
   // Keep the idempotency key after uncertain/network outcomes.
   if(!proof&&e instanceof DonationRequestError&&e.status===400&&!linkKey.current)intentKey.current=null;
   setError(e instanceof Error?e.message:"Donation result uncertain. Please retry the same donation.");
  }finally{if(!opened){running.current=false;setBusy(false);}}
 };
 const locked=busy||!!intentKey.current;
 const format=amountInMinor(amount)?Number(amount).toLocaleString("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2,minimumFractionDigits:0}):"—";
 return <section className="cg-public-donation-form" aria-label="CareGanga donation">
 <form onSubmit={e=>void create(e)} className="cg-donate-form-grid">
  <section className="cg-donate-card cg-donate-amount"><h2><span>1</span> Choose Donation Amount (₹)</h2>
   <div className="cg-donate-presets">{["500","1000","2500","5000"].map(v=><button key={v} type="button" aria-pressed={!custom&&preset===v} disabled={locked} onClick={()=>{setPreset(v);setCustom("");}}>₹{Number(v).toLocaleString("en-IN")}</button>)}</div>
   <label className="cg-donate-custom"><span aria-hidden="true">₹</span><input aria-label="Custom donation amount in INR" value={custom} readOnly={locked} inputMode="decimal" placeholder="Or enter custom amount in INR" maxLength={16} onChange={e=>setCustom(e.target.value)}/></label>
  </section>
  <section className="cg-donate-card cg-donate-donor"><h2><span>2</span> Donor Information</h2>
   <div className="cg-donate-fields">
    <label>Full name {!anonymousPublic&&<span>*</span>}<input placeholder="e.g. Anita Roy" autoComplete="name" readOnly={locked} required={!anonymousPublic} value={name} maxLength={120} onChange={e=>setName(e.target.value)}/></label>
    <label>Email address {!anonymousPublic&&<span>*</span>}<input placeholder="e.g. anita.donor@example.com" autoComplete="email" readOnly={locked} required={!anonymousPublic} type="email" value={email} maxLength={254} onChange={e=>setEmail(e.target.value)}/></label>
    <label>Mobile number {!anonymousPublic&&<span>*</span>}<input placeholder="e.g. 9876500001" autoComplete="tel" type="tel" readOnly={locked} required={!anonymousPublic} value={mobile} maxLength={20} onChange={e=>setMobile(e.target.value)}/></label>
    <label>Support message (optional)<input placeholder="e.g. Supporting CareGanga Foundation!" readOnly={locked} value={remarks} maxLength={300} onChange={e=>setRemarks(e.target.value)}/></label>
   </div>
   <div className="cg-donate-donor-options"><label className="cg-donate-check"><input type="checkbox" checked={anonymousPublic} disabled={locked} onChange={e=>setAnonymousPublic(e.target.checked)}/>Keep my name anonymous on public donor list</label>
    <button type="button" className="cg-donate-optional-link" aria-expanded={extra} disabled={locked} onClick={()=>setExtra(v=>!v)}>{extra?"Hide optional details":"Optional details"}</button></div>
   {extra&&<div className="cg-donate-fields cg-donate-optional-fields">
    <label>Address (optional)<textarea readOnly={locked} value={address} maxLength={300} onChange={e=>setAddress(e.target.value)}/></label>
    <label>PAN (optional)<input readOnly={locked} value={pan} maxLength={10} autoCapitalize="characters" onChange={e=>setPan(e.target.value.toUpperCase())}/></label>
    <label>City / area (optional)<input readOnly={locked} value={geography} maxLength={100} onChange={e=>setGeography(e.target.value)}/></label>
    <label className="cg-donate-check"><input type="checkbox" checked={recurringIntent} disabled={locked} onChange={e=>setRecurringIntent(e.target.checked)}/>I may donate again (no automatic payments)</label>
   </div>}
   {anonymousPublic&&<p className="cg-donate-privacy">You may leave your personal details blank. Any supplied details remain private.</p>}
  </section>
  <section className="cg-donate-card cg-donate-consent" data-checked={consent}>
   <label className="cg-donate-check"><input type="checkbox" checked={consent} disabled={locked} required onChange={e=>setConsent(e.target.checked)}/><span>I confirm that I am voluntarily making this donation{policies.length>0?" and have read and agree to the published policies below.":" and agree to the Foundation's processing of supplied payment-contact information."} <span aria-hidden="true" className="cg-donate-required">*</span></span></label>
   {policies.length>0&&<nav className="cg-donate-policies" aria-label="Published donation policies"><span>Links:</span>{policies.map(p=><a key={p.href} href={p.href} target="_blank" rel="noopener noreferrer">{p.label} <span aria-hidden="true">↗</span></a>)}</nav>}
  </section>
  <section className="cg-donate-card cg-donate-total">
   <div><small>Total contribution</small><strong>{format}</strong><p className="cg-donate-secure-note"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg> Secure payment via Razorpay</p></div>
   <button type="submit" className="cg-donate-pay" disabled={busy||!consent||recent!=="NONE"||!paymentAvailable}><span aria-hidden="true">♥</span> {busy?"Processing payment…":"Pay Securely"}</button>
   {recent==="UNRESOLVED"&&<p className="cg-donate-unavailable" role="status">An earlier payment is still being checked. <a href={"/donate/success?ref="+encodeURIComponent(reference)}>View payment status</a></p>}
   {recent==="UNKNOWN"&&<p className="cg-donate-unavailable" role="status">We could not confirm your previous payment. <button type="button" className="cg-donate-retry" onClick={()=>void checkSession()}>Try again</button></p>}
   {!paymentAvailable&&<p className="cg-donate-unavailable" role="status">Online payment is temporarily unavailable. No payment will be taken. <a href="/contact">Contact the Foundation</a> or <button type="button" className="cg-donate-retry" onClick={()=>window.location.reload()}>try again</button>.</p>}
   {error&&<p role="alert" className="cg-donate-form-error">{error}</p>}
  </section>
 </form>
 </section>;
}
