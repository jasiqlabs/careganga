"use client";
import {useEffect,useRef,useState} from "react";
import type {CG04MembershipCheckout} from "@careganga/api-contracts";
import styles from "./membership-reference.module.css";

function safeCheckout(value:unknown):value is string{
 if(typeof value!=="string")return false;
 try{
  const u=new URL(value);
  return u.protocol==="https:"&&(u.hostname==="rzp.io"||u.hostname.endsWith(".rzp.io")||u.hostname==="pages.razorpay.com"||u.hostname==="checkout.razorpay.com")&&!u.username&&!u.password&&!u.port&&!u.hash&&u.pathname.length>1;
 }catch{return false;}
}

type RazorpayModal={open:()=>void;on:(event:string,fn:()=>void)=>void};
type RazorpayOptions={key:string;order_id:string;amount:number;currency:"INR";name:string;description:string;theme:{color:string};handler:()=>void;modal:{ondismiss:()=>void}};
type RazorpayConstructor=new(options:RazorpayOptions)=>RazorpayModal;
let checkoutScript:Promise<RazorpayConstructor>|undefined;
function loadCheckout(){
 const w=window as Window&{Razorpay?:RazorpayConstructor};
 if(w.Razorpay)return Promise.resolve(w.Razorpay);
 if(!checkoutScript)checkoutScript=new Promise<RazorpayConstructor>((resolve,reject)=>{
  const script=document.createElement("script");script.src="https://checkout.razorpay.com/v1/checkout.js";script.async=true;
  const fail=()=>{window.clearTimeout(timeout);script.remove();reject(Error("Unable to load Razorpay Checkout. Please try again."));};
  const timeout=window.setTimeout(fail,15000);
  script.onload=()=>{window.clearTimeout(timeout);if(w.Razorpay)resolve(w.Razorpay);else fail();};script.onerror=fail;
  document.head.appendChild(script);
 }).catch(e=>{checkoutScript=undefined;throw e;});
 return checkoutScript;
}
function canOpenOrder(v:CG04MembershipCheckout){
 return v.checkoutKind==="ORDER"&&v.status==="LINK_READY"&&/^order_[A-Za-z0-9]+$/.test(v.orderId??"")&&/^rzp_(test|live)_[A-Za-z0-9]+$/.test(v.keyId??"")&&/^\d+$/.test(v.amountMinor??"")&&Number.isSafeInteger(Number(v.amountMinor))&&Number(v.amountMinor)>0;
}
export function MemberOnlinePayment({applicationRef,caseRef,autoStart=false,onAutoStart,onCaptured}:{applicationRef?:string;caseRef?:string;autoStart?:boolean;onAutoStart?:()=>void;onCaptured?:()=>void}){
 const [state,setState]=useState<CG04MembershipCheckout|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[password,setPassword]=useState("");
 const seq=useRef(0),running=useRef(false),active=useRef(false),lastCheck=useRef(0),timer=useRef<number|undefined>(undefined),nextDelay=useRef(8000),modalOpen=useRef(false),opening=useRef(false);
 const callbacks=useRef({onAutoStart,onCaptured});callbacks.current={onAutoStart,onCaptured};
 const url=caseRef?"/api/membership/reviews/"+caseRef+"/online-payment":"/api/community/applications/"+applicationRef+"/checkout";
 const stop=()=>{if(timer.current!==undefined)window.clearTimeout(timer.current);timer.current=undefined;};
 const schedule=(delay:number)=>{stop();if(!active.current||caseRef||modalOpen.current||opening.current||document.visibilityState!=="visible")return;timer.current=window.setTimeout(()=>{void check(false,false,false,true);},delay);};
 async function openCheckout(v:CG04MembershipCheckout){
  if(v.status!=="LINK_READY"||modalOpen.current||opening.current)return;
  if(v.checkoutKind!=="ORDER"){if(safeCheckout(v.checkoutUrl))window.open(v.checkoutUrl,"_blank","noopener,noreferrer");return;}
  if(!canOpenOrder(v)){setError("Original payment order is not available. Refresh payment status.");return;}
  opening.current=true;stop();
  try{
   const Razorpay=await loadCheckout();if(!active.current||document.visibilityState!=="visible")return;
   const done=()=>{modalOpen.current=false;nextDelay.current=8000;if(active.current){if(!running.current)void check(false,false,false);else schedule(3000);}};
   const checkout=new Razorpay({key:v.keyId!,order_id:v.orderId!,amount:Number(v.amountMinor),currency:"INR",name:"CareGanga Foundation",description:"Membership fee",theme:{color:"#00565b"},handler:done,modal:{ondismiss:done}});
   checkout.on("payment.failed",()=>{if(active.current)setError("Payment was not confirmed. Check your payment status before retrying.");});
   modalOpen.current=true;checkout.open();
  }catch(e){modalOpen.current=false;if(active.current)setError(e instanceof Error?e.message:"Unable to open checkout.");}
  finally{opening.current=false;}
 }
 async function check(create=false,cancel=false,open=false,background=false){
  if(!active.current||running.current||modalOpen.current||opening.current||document.visibilityState!=="visible")return;
  if(background&&Date.now()-lastCheck.current<5000){schedule(5000);return;}
  stop();running.current=true;lastCheck.current=Date.now();const n=++seq.current;
  if(!background)setBusy(true);setError("");
  let retry=false;
  try{
   const method=caseRef||create?"POST":"GET";
   const r=await fetch(url,{method,cache:"no-store",signal:AbortSignal.timeout(32000),...(method==="POST"?{headers:{"Content-Type":"application/json"},body:JSON.stringify(caseRef?{cancelUnpaid:cancel,...(cancel?{currentPassword:password}:{})}:{checkoutKind:"ORDER"})}:{})});
   const v=await r.json() as CG04MembershipCheckout&{message?:string};
   if(!r.ok||!v||typeof v.status!=="string")throw Error(r.status===429?"Payment verification is temporarily busy. We will check again. Do not pay twice.":v?.message??"Payment status unavailable. Do not pay twice.");
   if(n!==seq.current||!active.current||document.visibilityState!=="visible")return;
   setState(v);
   if(v.status==="CAPTURED"){callbacks.current.onCaptured?.();retry=true;}
   else if(["LINK_READY","RESERVED","UNKNOWN"].includes(v.status))retry=true;
   if(open&&!caseRef&&v.status==="LINK_READY")await openCheckout(v);
   nextDelay.current=v.status==="UNKNOWN"||v.status==="RESERVED"?Math.min(30000,nextDelay.current*2):10000;
  }catch(e){if(n===seq.current&&active.current&&document.visibilityState==="visible"){setState(old=>old?.status==="CAPTURED"?old:null);setError(e instanceof Error?e.message:"Payment could not be confirmed. Do not pay twice.");retry=true;nextDelay.current=Math.min(30000,nextDelay.current*2);}}
  finally{running.current=false;if(active.current&&n===seq.current){setPassword("");setBusy(false);if(retry)schedule(nextDelay.current);}else if(active.current&&!caseRef&&document.visibilityState==="visible")schedule(5000);}
 }
 useEffect(()=>{
  active.current=true;nextDelay.current=8000;lastCheck.current=0;
  const resume=()=>{if(document.visibilityState!=="visible")return;nextDelay.current=8000;if(!caseRef&&!running.current&&!modalOpen.current&&!opening.current){if(Date.now()-lastCheck.current>=5000)void check(false,false,false,true);else schedule(5000);}};
  const visibility=()=>{if(document.visibilityState!=="visible"){stop();seq.current++;setState(null);setBusy(false);setPassword("");}else resume();};
  document.addEventListener("visibilitychange",visibility);window.addEventListener("focus",resume);window.addEventListener("pageshow",resume);
  if(!caseRef){const initial=autoStart;timer.current=window.setTimeout(()=>{if(initial)callbacks.current.onAutoStart?.();void check(initial,false,initial);},0);}
  return()=>{active.current=false;seq.current++;stop();document.removeEventListener("visibilitychange",visibility);window.removeEventListener("focus",resume);window.removeEventListener("pageshow",resume);};
 },[url]);
 if(caseRef){
  return <div className="cg04-panel"><h3>Razorpay payment</h3>
  {error&&<p role="alert">{error}</p>}
  {state&&<p role="status">{state.status==="CAPTURED"?"Payment received. Bank reconciliation and membership approval are separate.":state.status==="LINK_READY"?"Secure checkout is ready.":state.status==="CLOSED"?"Original unpaid checkout is closed.":state.status==="NOT_STARTED"?"No online payment attempt yet.":"Original payment outcome is not confirmed. Do not start another payment."}</p>}
  {state?.checkoutKind==="ORDER"&&["LINK_READY","RESERVED","UNKNOWN"].includes(state.status)&&<p>Standard Razorpay orders cannot be cancelled from this screen. Resolve the original order with Finance before rejecting or changing the application.</p>}
  {state?.paymentReference&&<p>Gateway payment reference: {state.paymentReference}</p>}
  <div className="cg04-buttons">
   <button type="button" disabled={busy} onClick={()=>void check()}>{busy?"Checking…":"Refresh payment status"}</button>
   {state&&state.checkoutKind!=="ORDER"&&["LINK_READY","RESERVED","UNKNOWN"].includes(state.status)&&<><label>Current Foundation password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><button type="button" disabled={busy||password.length<8} onClick={()=>{if(window.confirm("Cancel the original unpaid Razorpay checkout? Captured payments cannot be cancelled here."))void check(false,true);}}>Cancel unpaid checkout</button></>}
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
   {state&&canOpenOrder(state)&&<button type="button" disabled={busy} className={styles.proceedPaymentButton} onClick={()=>void check(false,false,true)}>Proceed to Pay with Razorpay →</button>}
   {state?.status==="LINK_READY"&&state.checkoutKind!=="ORDER"&&safeCheckout(state.checkoutUrl)&&<a className={styles.proceedPaymentButton} href={state.checkoutUrl} target="_blank" rel="noopener noreferrer" onClick={()=>schedule(10000)}>Proceed to Pay with Razorpay →</a>}
   {state?.status==="LINK_READY"&&<p className={styles.paymentNote}>{state.checkoutKind==="ORDER"?"Complete payment in the secure Razorpay checkout. We will verify your payment automatically.":"Complete the original payment in the secure Razorpay tab, then return here."} If you already paid, do not pay again.</p>}
   {state&&["RESERVED","UNKNOWN"].includes(state.status)&&<p role="status">Checking your original payment. Do not pay again until it is confirmed.</p>}
   <button type="button" disabled={busy} className="cg04-outline" onClick={()=>void check()}>{busy?"Checking…":"Refresh payment status"}</button>
  </div>

  {!state?.available&&state?.status==="NOT_STARTED"&&<p style={{marginTop:"12px",fontSize:"13px",color:"#92400e"}}>Online checkout is not currently configured. Contact the Foundation for payment instructions.</p>}
  <p style={{marginTop:"12px",fontSize:"12px",color:"#6b7280"}}>Payment capture is confirmed separately from bank settlement and membership approval.</p>
 </section>;
}
