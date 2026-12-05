"use client";
export type DonationCheckoutOrder={orderId:string;keyId:string;amountMinor:string};
export function isDonationCheckoutOrder(v:unknown):v is DonationCheckoutOrder{
 if(!v||typeof v!=="object")return false;
 const x=v as DonationCheckoutOrder;return typeof x.orderId==="string"&&/^order_[A-Za-z0-9]{8,}$/.test(x.orderId)&&typeof x.keyId==="string"&&/^rzp_(live|test)_[A-Za-z0-9]{8,}$/.test(x.keyId)&&typeof x.amountMinor==="string"&&/^[1-9][0-9]{0,13}$/.test(x.amountMinor);
}
function sdk(){
 return new Promise<void>((resolve,reject)=>{
  if(window.Razorpay){resolve();return;}
  const script=document.createElement("script");script.src="https://checkout.razorpay.com/v1/checkout.js";script.async=true;script.referrerPolicy="no-referrer";
  const timeout=window.setTimeout(()=>{script.remove();reject(Error("Razorpay checkout could not be loaded."));},12000);
  script.onload=()=>{window.clearTimeout(timeout);if(window.Razorpay)resolve();else{script.remove();reject(Error("Razorpay checkout is unavailable."));}};
  script.onerror=()=>{window.clearTimeout(timeout);script.remove();reject(Error("Razorpay checkout could not be loaded."));};
  document.head.appendChild(script);
 });
}
export async function openDonationCheckout(order:DonationCheckoutOrder,prefill?:{name:string;email:string;contact:string}){
 if(!isDonationCheckoutOrder(order))throw Error("Original Razorpay order cannot be verified.");
 await sdk();if(!window.Razorpay)throw Error("Razorpay checkout unavailable.");
 let completed=false;
 const resultPath="/donate/success?ref="+encodeURIComponent(order.orderId);
 const checkout=new window.Razorpay({
  key:order.keyId,order_id:order.orderId,amount:Number(order.amountMinor),currency:"INR",
  name:"CareGanga Foundation",description:"Donation",image:"/careganga-mark.webp",theme:{color:"#148c45"},
  ...(prefill?{prefill}:{}),
  handler:async(proof:unknown)=>{
   if(completed)return;completed=true;
   const v:Record<string,unknown>={};
   if(proof&&typeof proof==="object")Object.assign(v,proof);
   try{await fetch("/api/public/donations/verify-checkout",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({orderId:v.razorpay_order_id,paymentId:v.razorpay_payment_id,signature:v.razorpay_signature}),cache:"no-store",signal:AbortSignal.timeout(20000)});}
   catch{/* Webhook or current backend status decides; never trust the callback alone. */}
   finally{window.location.assign(resultPath);}
  },
  modal:{ondismiss:()=>{if(!completed)window.location.assign(resultPath);}}
 });
 checkout.open();
}
