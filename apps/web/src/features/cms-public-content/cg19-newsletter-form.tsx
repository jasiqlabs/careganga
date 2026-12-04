"use client";
import {useState} from "react";
type Action="SUBSCRIBE"|"WITHDRAW";
type Step="REQUEST"|"CODE"|"KEY";
const mail=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function Cg19NewsletterForm(){
 const [email,setEmail]=useState(""),[action,setAction]=useState<Action>("SUBSCRIBE");
 const [step,setStep]=useState<Step>("REQUEST"),[consent,setConsent]=useState(false);
 const [expanded,setExpanded]=useState(false);
 const [code,setCode]=useState(""),[busy,setBusy]=useState(false),[feedback,setFeedback]=useState("");
 const reset=(a:Action,s:Step="REQUEST",keepExpanded=true)=>{setAction(a);setStep(s);setCode("");setConsent(false);setFeedback("");setExpanded(keepExpanded);};
 async function submit(){
  if(busy)return;
  const address=email.trim();
  if(address.length>254||!mail.test(address)){setFeedback("Enter a valid email address.");return;}
  if(step==="REQUEST"&&action==="SUBSCRIBE"&&!consent){
   setExpanded(true);
   setFeedback("Confirm that you want to receive Foundation newsletters.");
   return;
  }
  if(step==="CODE"&&!/^\d{8}$/.test(code)||step==="KEY"&&!/^[A-Za-z0-9_-]{43}$/.test(code)){setFeedback("Enter the complete private verification code or withdrawal key.");return;}
  const path=step==="REQUEST"?"start":step==="KEY"?"withdraw":"confirm";
  const body=step==="REQUEST"?{email:address,action,...(action==="SUBSCRIBE"?{consent:true}:{})}:
   step==="KEY"?{email:address,key:code}:{email:address,action,code};
  setBusy(true);setFeedback("");
  try{
   const r=await fetch("/api/support/public/newsletter/"+path,{method:"POST",cache:"no-store",
    headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(23000)});
   if(!r.ok){setFeedback(r.status===429?"Too many requests. Try again later.":
    r.status===400?"Check the email or private code. If it expired, request a new one.":
    step==="KEY"?"Withdrawal outcome is unconfirmed. Retry with your original private withdrawal key.":
    "Newsletter verification is unavailable or the outcome is unconfirmed. If a code arrives, enter it; otherwise try later.");
    if(step==="REQUEST"&&r.status>=500)setStep("CODE");return;}
   const result:unknown=await r.json();
   const state=result&&typeof result==="object"&&!Array.isArray(result)&&"state" in result&&typeof result.state==="string"?result.state:null;
   if(step==="REQUEST"&&state!==null&&["CHECK_EMAIL","CHECK_EXISTING_CODE","SEND_UNCONFIRMED"].includes(state)){
    setStep("CODE");setExpanded(true);
    setFeedback(state==="CHECK_EMAIL"?"The verification email was accepted for sending. Check your inbox and spam folder.":
     state==="CHECK_EXISTING_CODE"?"Use the recently requested verification code.":"Email delivery is not confirmed. Enter the code if it arrives.");
   }else if(state===(action==="SUBSCRIBE"?"SUBSCRIBED":"WITHDRAWN")&&step!=="REQUEST"){
    setCode("");setEmail("");setConsent(false);setStep("REQUEST");setExpanded(false);
    setFeedback(state==="SUBSCRIBED"?"Your newsletter subscription is confirmed. Keep the private withdrawal key from the email.":"Your newsletter consent has been withdrawn.");
   }else setFeedback("The outcome could not be confirmed. Use the original private code.");
  }catch{if(step==="REQUEST")setStep("CODE");setFeedback(step==="KEY"?"Withdrawal outcome is unconfirmed. Retry with your original private withdrawal key.":
    step==="CODE"?"Outcome unconfirmed. Retry with the original verification code.":"Outcome unconfirmed. Enter the verification code if it arrives.");}
  finally{setBusy(false);}
 }
 return <div className="cg-site-newsletter-box">
  <form onSubmit={e=>{e.preventDefault();void submit();}}>
   <label className="cg-site-newsletter-field"><span className="cg-site-sr-only">Newsletter email address</span>
    <input type="email" autoComplete="email" maxLength={254} value={email} required disabled={busy||step==="CODE"}
     placeholder="Enter your email" onChange={e=>{setEmail(e.target.value);if(e.target.value.trim()&&!expanded)setExpanded(true);}}/></label>
   {(expanded||step!=="REQUEST"||action==="WITHDRAW")&&step==="REQUEST"&&action==="SUBSCRIBE"&&<label className="cg-site-newsletter-consent">
    <input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/>
    <span>I agree to receive CareGanga Foundation newsletters by email. I can unsubscribe at any time.</span></label>}
   {step!=="REQUEST"&&<label className="cg-site-newsletter-field">
    <span className="cg-site-newsletter-code-label">{step==="KEY"?"Private withdrawal key":"Email verification code"}</span>
    <input value={code} disabled={busy} autoComplete={step==="CODE"?"one-time-code":"off"} type={step==="KEY"?"password":"text"}
     inputMode={step==="CODE"?"numeric":"text"} maxLength={64} placeholder={step==="KEY"?"Enter withdrawal key":"Enter 8-digit code"}
     onChange={e=>setCode(e.target.value.trim())}/></label>}
   <button type="submit" disabled={busy} className="cg-site-newsletter-button">
    {busy?"Processing…":step==="REQUEST"?(action==="WITHDRAW"?"Send unsubscribe code":expanded&&consent?"Send verification code":"SUBSCRIBE"):step==="KEY"?"Withdraw consent":"Confirm "+(action==="SUBSCRIBE"?"subscription":"withdrawal")}</button>
  </form>
  {(expanded||step!=="REQUEST"||action==="WITHDRAW")&&<div className="cg-site-newsletter-links">
   {step==="REQUEST"&&<button type="button" className="cg-site-newsletter-link" disabled={busy} onClick={()=>reset(action==="SUBSCRIBE"?"WITHDRAW":"SUBSCRIBE","REQUEST",true)}>{action==="SUBSCRIBE"?"Unsubscribe instead":"Back to subscribe"}</button>}
   {action==="WITHDRAW"&&step!=="KEY"&&<button className="cg-site-newsletter-link" type="button" disabled={busy} onClick={()=>reset("WITHDRAW","KEY",true)}>Use private withdrawal key</button>}
   {step!=="REQUEST"&&<button className="cg-site-newsletter-link" type="button" disabled={busy} onClick={()=>reset(action,"REQUEST",true)}>Change email or request a new code</button>}
  </div>}
  {feedback&&<p role="status" aria-live="polite" className="cg-site-newsletter-feedback">{feedback}</p>}
 </div>;
}
