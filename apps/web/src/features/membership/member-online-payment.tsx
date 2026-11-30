"use client";
import {useEffect,useRef,useState} from "react";
import type {CG04MembershipCheckout} from "@careganga/api-contracts";
function safeCheckout(value:unknown):value is string{if(typeof value!=="string")return false;try{const u=new URL(value);return u.protocol==="https:"&&(u.hostname==="rzp.io"||u.hostname.endsWith(".rzp.io")||u.hostname==="pages.razorpay.com")&&!u.username&&!u.password&&!u.port&&!u.hash&&u.pathname.length>1;}catch{return false;}}
export function MemberOnlinePayment({applicationRef,caseRef,autoStart=false,onAutoStart}:{applicationRef?:string;caseRef?:string;autoStart?:boolean;onAutoStart?:()=>void}){
 const [state,setState]=useState<CG04MembershipCheckout|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[password,setPassword]=useState("");
 const seq=useRef(0),running=useRef(false);
 const url=caseRef?"/api/membership/reviews/"+caseRef+"/online-payment":"/api/community/applications/"+applicationRef+"/checkout";
 async function check(create=false,cancel=false,open=false){
  if(running.current)return;running.current=true;const n=++seq.current;setBusy(true);setError("");
  try{const method=caseRef||create?"POST":"GET";const r=await fetch(url,{method,cache:"no-store",signal:AbortSignal.timeout(32000),...(method==="POST"?{headers:{"Content-Type":"application/json"},body:JSON.stringify(caseRef?{cancelUnpaid:cancel,...(cancel?{currentPassword:password}:{})}:{})}:{})});const v=await r.json();if(!r.ok||!v||typeof v.status!=="string")throw Error(v?.message??"Payment status unavailable.");if(n!==seq.current||document.visibilityState!=="visible")return;setState(v);if(open&&!caseRef&&v.status==="LINK_READY"&&safeCheckout(v.checkoutUrl))window.location.assign(v.checkoutUrl);}
  catch(e){if(n===seq.current){setState(null);setError(e instanceof Error?e.message:"Payment could not be confirmed. Do not pay twice.");}}
  finally{running.current=false;setPassword("");if(n===seq.current)setBusy(false);}
 }
 useEffect(()=>{const clear=()=>{if(document.visibilityState!=="visible"){seq.current++;setState(null);setBusy(false);setPassword("");}};document.addEventListener("visibilitychange",clear);return()=>{seq.current++;document.removeEventListener("visibilitychange",clear);};},[]);
 useEffect(()=>{if(caseRef)return;const timer=window.setTimeout(()=>{if(autoStart)onAutoStart?.();void check(autoStart,false,autoStart);},0);return()=>window.clearTimeout(timer);},[url,autoStart]);
 const link=state?.checkoutUrl;const safe=safeCheckout(link);
 return <div className="cg04-panel"><h3>{caseRef?"Razorpay payment":"Secure online payment"}</h3>{!caseRef&&busy&&<p role="status">Preparing your secure Razorpay payment. Please do not close this page.</p>}{error&&<p role="alert">{error}</p>}{state&&<p role="status">{state.status==="CAPTURED"?"Razorpay capture confirmed. Finance verification is still required.":state.status==="LINK_READY"?"Secure checkout is ready.":state.status==="CLOSED"?"Original unpaid checkout is closed.":state.status==="NOT_STARTED"?"No online payment attempt yet.":"Original payment outcome is not confirmed. Do not start another payment."}</p>}
 {state?.paymentReference&&<p>Gateway payment reference: {state.paymentReference}</p>}
 <div className="cg04-buttons">{!caseRef&&state?.available&&(state.status==="NOT_STARTED"||state.status==="CLOSED")&&<button type="button" disabled={busy} className="cg04-primary" onClick={()=>void check(true,false,true)}>Continue to Payment →</button>}
 {!caseRef&&safe&&link&&<a className="cg04-primary" href={link}>Continue to Payment →</a>}
 <button type="button" disabled={busy} onClick={()=>void check()}>{busy?(!caseRef?"Connecting to Razorpay…":"Checking…"):"Refresh payment status"}</button>{caseRef&&state&&["LINK_READY","RESERVED","UNKNOWN"].includes(state.status)&&<><label>Current Foundation password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><button type="button" disabled={busy||password.length<8} onClick={()=>{if(window.confirm("Cancel the original unpaid Razorpay checkout? Captured payments cannot be cancelled here."))void check(false,true);}}>Cancel unpaid checkout</button></>}</div>
 {!caseRef&&state&&!state.available&&state.status==="NOT_STARTED"&&<p>Online checkout is not currently configured. Contact the Foundation for payment instructions.</p>}
 <small>Membership activation and official receipts still require the existing Finance verification.</small></div>;
}
