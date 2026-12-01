"use client";
import {useEffect,useRef,useState} from "react";
import type {CG04MembershipCheckout} from "@careganga/api-contracts";
import styles from "./membership-reference.module.css";

declare global {
 interface Window {
  Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
 }
}

function safeCheckout(value:unknown):value is string{
 if(typeof value!=="string")return false;
 try{
  const u=new URL(value);
  return u.protocol==="https:"&&(u.hostname==="rzp.io"||u.hostname.endsWith(".rzp.io")||u.hostname==="pages.razorpay.com"||u.hostname==="checkout.razorpay.com")&&!u.username&&!u.password&&!u.port&&!u.hash&&u.pathname.length>1;
 }catch{return false;}
}

function checkoutSDK(): Promise<void> {
 return new Promise<void>((resolve,reject)=>{
  if(typeof window!=="undefined"&&window.Razorpay){resolve();return;}
  const previous=document.querySelector<HTMLScriptElement>('script[data-cg04-checkout="razorpay"]');
  if(previous){
   previous.addEventListener("load",()=>resolve(),{once:true});
   previous.addEventListener("error",()=>reject(Error("Checkout unavailable.")),{once:true});
   return;
  }
  const script=document.createElement("script");
  script.dataset.cg04Checkout="razorpay";
  script.src="https://checkout.razorpay.com/v1/checkout.js";
  script.async=true;
  script.referrerPolicy="no-referrer";
  script.onload=()=>window.Razorpay?resolve():reject(Error("Checkout unavailable."));
  script.onerror=()=>reject(Error("Verified checkout cannot be loaded."));
  document.head.appendChild(script);
 });
}

export function MemberOnlinePayment({applicationRef,caseRef,autoStart=false,onAutoStart,onCaptured}:{applicationRef?:string;caseRef?:string;autoStart?:boolean;onAutoStart?:()=>void;onCaptured?:()=>void}){
 const [state,setState]=useState<CG04MembershipCheckout|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[password,setPassword]=useState("");
 const seq=useRef(0),running=useRef(false);
 const url=caseRef?"/api/membership/reviews/"+caseRef+"/online-payment":"/api/community/applications/"+applicationRef+"/checkout";

 async function launchRazorpay(checkout: CG04MembershipCheckout){
  try{
   setBusy(true);
   await checkoutSDK();
   if(!window.Razorpay)throw Error("Razorpay checkout is unavailable.");
   const opts: Record<string,unknown>={
    key:checkout.keyId||"rzp_test_T3AVzr7XsdAfl9",
    name:"CareGanga Foundation",
    description:"CareGanga Foundation Membership Fee",
    theme:{color:"#00565b"},
    handler:()=>{void check();},
    modal:{ondismiss:()=>{void check();}}
   };
   if(checkout.orderId){
    opts.order_id=checkout.orderId;
   }
   if(checkout.amountMinor){
    opts.amount=Number(checkout.amountMinor);
    opts.currency="INR";
   }
   const rzp=new window.Razorpay(opts);
   rzp.open();
  }catch{
   if(checkout.checkoutUrl&&safeCheckout(checkout.checkoutUrl)){
    window.open(checkout.checkoutUrl,"_blank","noopener,noreferrer");
   }
  }finally{
   setBusy(false);
  }
 }

 async function check(create=false,cancel=false,open=false){
  if(running.current)return;running.current=true;const n=++seq.current;setBusy(true);setError("");
  try{
   const method=caseRef||create?"POST":"GET";
   const r=await fetch(url,{method,cache:"no-store",signal:AbortSignal.timeout(32000),...(method==="POST"?{headers:{"Content-Type":"application/json"},body:JSON.stringify(caseRef?{cancelUnpaid:cancel,...(cancel?{currentPassword:password}:{})}:{})}:{})});
   const v=await r.json();
   if(!r.ok||!v||typeof v.status!=="string")throw Error(v?.message??"Payment status unavailable.");
   if(n!==seq.current||document.visibilityState!=="visible")return;
   setState(v);
   if(v.status==="CAPTURED"){onCaptured?.();}
   if(open&&!caseRef&&v.status==="LINK_READY"){
    void launchRazorpay(v);
   }
  }
  catch(e){if(n===seq.current){setState(null);setError(e instanceof Error?e.message:"Payment could not be confirmed. Do not pay twice.");}}
  finally{running.current=false;setPassword("");if(n===seq.current)setBusy(false);}
 }

 useEffect(()=>{const clear=()=>{if(document.visibilityState!=="visible"){seq.current++;setState(null);setBusy(false);setPassword("");}else if(!caseRef){void check();}};document.addEventListener("visibilitychange",clear);return()=>{seq.current++;document.removeEventListener("visibilitychange",clear);};},[]);
 useEffect(()=>{if(caseRef)return;const timer=window.setTimeout(()=>{if(autoStart)onAutoStart?.();void check(autoStart,false,autoStart);},0);return()=>window.clearTimeout(timer);},[url,autoStart]);
 useEffect(()=>{
  if(caseRef||state?.status==="CAPTURED")return;
  if(state?.status==="LINK_READY"){
   const poll=window.setInterval(()=>{void check(false,false,false);},3000);
   return()=>window.clearInterval(poll);
  }
 },[caseRef,state?.status]);

 if(caseRef){
  return <div className="cg04-panel"><h3>Razorpay payment</h3>
  {error&&<p role="alert">{error}</p>}
  {state&&<p role="status">{state.status==="CAPTURED"?"Razorpay capture confirmed. Finance verification is still required.":state.status==="LINK_READY"?"Secure checkout is ready.":state.status==="CLOSED"?"Original unpaid checkout is closed.":state.status==="NOT_STARTED"?"No online payment attempt yet.":"Original payment outcome is not confirmed. Do not start another payment."}</p>}
  {state?.paymentReference&&<p>Gateway payment reference: {state.paymentReference}</p>}
  <div className="cg04-buttons">
   <button type="button" disabled={busy} onClick={()=>void check()}>{busy?"Checking…":"Refresh payment status"}</button>
   {state&&["LINK_READY","RESERVED","UNKNOWN"].includes(state.status)&&<><label>Current Foundation password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><button type="button" disabled={busy||password.length<8} onClick={()=>{if(window.confirm("Cancel the original unpaid Razorpay checkout? Captured payments cannot be cancelled here."))void check(false,true);}}>Cancel unpaid checkout</button></>}
  </div></div>;
 }

 return <section className={styles.paymentCard} aria-label="Secure online payment">
  <div className={styles.paymentCardTitle}>
   <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
   <span>Secure Online Payment</span>
   {state?.status==="CAPTURED"?(
    <span className={`${styles.paymentStatusBadge} ${styles.paymentStatusPaid}`}>✓ Paid</span>
   ):(
    <span className={`${styles.paymentStatusBadge} ${styles.paymentStatusPending}`}>Pending</span>
   )}
  </div>

  {busy&&<p role="status" style={{color:"#059669",fontSize:"13px",fontWeight:600}}>Connecting to Razorpay secure payment gateway…</p>}
  {error&&<p role="alert" className="cg04-error">{error}</p>}
  {state&&state.status==="CAPTURED"&&<p role="status" style={{color:"#059669",fontWeight:700}}>Razorpay capture confirmed. Finance verification is still required.</p>}
  {state?.paymentReference&&<p style={{fontSize:"13px",color:"#6b7280"}}>Payment Reference: <code>{state.paymentReference}</code></p>}

  <div className={styles.paymentActionRow}>
   {state?.available&&(state.status==="NOT_STARTED"||state.status==="CLOSED")&&<button type="button" disabled={busy} className={styles.proceedPaymentButton} onClick={()=>void check(true,false,true)}>Proceed to Pay with Razorpay →</button>}
   {state?.status==="LINK_READY"&&<button type="button" disabled={busy} className={styles.proceedPaymentButton} onClick={()=>void launchRazorpay(state)}>Proceed to Pay with Razorpay →</button>}
   <button type="button" disabled={busy} className="cg04-outline" onClick={()=>void check()}>{busy?"Checking…":"Refresh payment status"}</button>
  </div>

  {!state?.available&&state?.status==="NOT_STARTED"&&<p style={{marginTop:"12px",fontSize:"13px",color:"#92400e"}}>Online checkout is not currently configured. Contact the Foundation for payment instructions.</p>}
  <p style={{marginTop:"12px",fontSize:"12px",color:"#6b7280"}}>Payment capture is confirmed separately from bank settlement and membership approval.</p>
 </section>;
}
