"use client";
import {CheckCircle2, XCircle, Clock3, Download, ShieldCheck, Heart, ArrowRight} from "lucide-react";
import {useCallback,useEffect,useRef,useState} from "react";
import {isDonationCheckoutOrder,openDonationCheckout} from "./donation-checkout-sdk";
type PaymentResult={status:string;paymentVerified:boolean;received:boolean;amountMinor:string;currency:string;receiptStatus:string;refundedMinor:string;refundStatus:string};
const valid=(v:unknown):v is PaymentResult=>{if(!v||typeof v!=="object")return false;const x=v as PaymentResult;return typeof x.status==="string"&&typeof x.received==="boolean"&&typeof x.paymentVerified==="boolean"&&x.currency==="INR"&&typeof x.amountMinor==="string"&&/^\d{1,14}$/.test(x.amountMinor)&&typeof x.receiptStatus==="string"&&typeof x.refundedMinor==="string"&&/^\d{1,14}$/.test(x.refundedMinor)&&typeof x.refundStatus==="string";};
const money=(n:string)=>"₹"+(BigInt(n)/100n).toLocaleString("en-IN")+(BigInt(n)%100n?"."+(BigInt(n)%100n).toString().padStart(2,"0"):"");
export function DonationPaymentResult({linkId,invalidReturn=false}:{linkId?:string;invalidReturn?:boolean}){
 const [data,setData]=useState<PaymentResult|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[missing,setMissing]=useState(invalidReturn);
 const active=useRef(false),locked=useRef(false);
 const request=useCallback(async(path:string)=>fetch("/api/public/donations/"+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(linkId?{linkId}:{}),cache:"no-store",signal:AbortSignal.timeout(19000)}),[linkId]);
 const check=useCallback(async()=>{
  if(locked.current||invalidReturn)return null;locked.current=true;setBusy(true);setMessage("");
  try{const r=await request("resume");if(r.status===404){if(active.current){setMissing(true);setData(null);}return null;}
   const v:unknown=await r.json();if(!r.ok||!valid(v))throw Error("Payment status cannot be confirmed. Please check again.");
   if(active.current){setData(v);setMissing(false);}return v;
  }catch(e){if(active.current)setMessage(e instanceof Error?e.message:"Unable to verify your payment.");return null;}
  finally{locked.current=false;if(active.current)setBusy(false);}
 },[request,invalidReturn]);
 useEffect(()=>{active.current=true;let cancelled=false,timer:number|undefined,attempts=0;const poll=async()=>{
  const v=await check();if(cancelled)return;
  if(v&&(v.received||v.paymentVerified||["FAILED","EXPIRED"].includes(v.status)))return;
  if(!v)return;
  if(++attempts<8)timer=window.setTimeout(()=>void poll(),8000);
 };timer=window.setTimeout(()=>void poll(),0);return()=>{active.current=false;cancelled=true;if(timer!==undefined)window.clearTimeout(timer);};},[check]);
 const paid=!!data&&(data.paymentVerified===true||data.received===true);
 const terminal=!!data&&["FAILED","EXPIRED"].includes(data.status);
 const refunded=!!data&&BigInt(data.refundedMinor)>0n;
 const resumePayment=async()=>{if(locked.current||paid||terminal)return;locked.current=true;setBusy(true);setMessage("");try{
  const r=await request("resume-checkout"),v:unknown=await r.json();
  if(!r.ok)throw Error("Original checkout is not available. Check payment status before retrying.");
  if(isDonationCheckoutOrder(v)){
   if(data&&v.amountMinor!==data.amountMinor)throw Error("Original payment amount changed.");
   await openDonationCheckout(v);
  }else if(v&&typeof v==="object"&&"status" in v&&v.status==="LINK_READY"&&"checkoutUrl" in v&&typeof v.checkoutUrl==="string"){
   const url=new URL(v.checkoutUrl);
   if(url.protocol!=="https:"||url.hostname!=="rzp.io"||url.username||url.password||url.port)throw Error("Original checkout cannot be verified.");
   window.location.assign(url.toString());
  }else throw Error("Original checkout is no longer available. Refresh your payment status.");
 }catch(e){setMessage(e instanceof Error?e.message:"Checkout cannot be resumed.");}finally{locked.current=false;setBusy(false);}};
 const download=async()=>{if(locked.current||!data||!paid)return;locked.current=true;setBusy(true);setMessage("");try{
  const official=data.received&&data.receiptStatus==="ISSUED";
  const r=await request(official?"resume-receipt":"resume-acknowledgment");if(!r.ok||r.headers.get("content-type")?.split(";")[0]!=="application/pdf")throw Error("The verified receipt is not yet available.");
  const b=await r.blob();if(b.size<100||b.size>10485760)throw Error("Receipt file could not be verified.");
  const u=URL.createObjectURL(b);const a=document.createElement("a");a.href=u;a.download=official?"CareGanga-Donation-Receipt.pdf":"CareGanga-Payment-Acknowledgment.pdf";a.click();window.setTimeout(()=>URL.revokeObjectURL(u),10000);
 }catch(e){setMessage(e instanceof Error?e.message:"Receipt download unavailable.");}finally{locked.current=false;setBusy(false);}};
 const again=async()=>{if(locked.current||(!paid&&!terminal))return;locked.current=true;setBusy(true);setMessage("");try{
  const r=await request("resume-clear");if(!r.ok)throw Error("Please confirm the original payment status before making another donation.");window.location.assign("/donate");
 }catch(e){setMessage(e instanceof Error?e.message:"Could not start another donation.");}finally{locked.current=false;setBusy(false);}};
 const home=async()=>{
  if(locked.current)return;
  if(!paid&&!terminal){window.location.assign("/");return;}
  locked.current=true;setBusy(true);
  try{await request("resume-clear");}catch{/* The fresh donation page rechecks and retires a resolved marker. */}
  finally{window.location.assign("/");}
 };
 const official=!!data&&data.received&&data.receiptStatus==="ISSUED";
 return <section className="cg-donate-result cg-donate-result-premium" aria-live="polite">
 <div className="cg-donate-result-brand"><Heart size={17} fill="currentColor"/> CareGanga Foundation</div>
 <div className={"cg-donate-result-icon "+(paid?"is-paid":terminal?"is-failed":"")}>{paid?<CheckCircle2 size={42}/>:terminal?<XCircle size={42}/>:<Clock3 size={42}/>}</div>
 <span className="cg-donate-result-eyebrow">{paid?"THANK YOU FOR YOUR GENEROSITY":terminal?"PAYMENT UPDATE":"SECURE PAYMENT VERIFICATION"}</span>
 <h1>{missing?"Donation status unavailable":paid?(refunded?"Payment received · refund recorded":"Payment Successful"):terminal?"Payment not completed":"Verifying your payment"}</h1>
 {paid?<><p>Your kindness helps us make a meaningful difference.</p><div className="cg-donate-result-amount"><small>Donation amount</small><strong>{money(data!.amountMinor)}</strong><span className="cg-donate-paid-label"><ShieldCheck size={15}/> Payment verified</span></div>
 <div className="cg-donate-result-info"><strong>{official?"Your donation receipt is ready":"Payment confirmed"}</strong><p>{official?"Download your official Foundation donation receipt.":"Your payment acknowledgment is available once capture is verified. The official receipt is issued after accounting reconciliation."}</p>{refunded&&<p>Verified refund: {money(data!.refundedMinor)}.</p>}</div>
 </>:terminal?<p>This payment was cancelled or expired without confirmed payment. You may start another donation.</p>:missing?<p>Open your original donation on the same browser, or contact the Foundation for assistance.</p>:<p>We are checking the original transaction with Razorpay. Please do not pay again while verification is pending.</p>}
 {message&&<p role="alert">{message}</p>}
 <div className="cg-donate-result-actions">
 {paid&&<button type="button" disabled={busy||(!data?.paymentVerified&&!official)} onClick={()=>void download()}><Download size={18}/> {official?"Download Receipt":"Download Payment Acknowledgment"}</button>}
 {!paid&&!terminal&&!missing&&data?.status==="LINK_READY"&&<button type="button" disabled={busy} onClick={()=>void resumePayment()}>Resume Payment</button>}
 {(!terminal&&!missing)&&<button type="button" className="cg-donate-result-secondary" disabled={busy} onClick={()=>void check()}>{busy?"Checking…":"Refresh payment status"}</button>}
 {(paid||terminal)&&<button type="button" className="cg-donate-result-secondary" disabled={busy} onClick={()=>void again()}>Make another donation <ArrowRight size={15}/></button>}
 <button type="button" className="cg-donate-result-secondary" disabled={busy} onClick={()=>void home()}>Back to Home</button>
 </div>
 {!missing&&!invalidReturn&&<p className="cg-donate-result-history"><a href={"/donate/history"+(linkId?"?ref="+encodeURIComponent(linkId):"")}>Donation history and receipt support</a></p>}
 <div className="cg-donate-result-secure"><ShieldCheck size={15}/> Secure Razorpay payment · Foundation verified records</div>
 </section>;
}
