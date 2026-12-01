import {NextRequest,NextResponse} from "next/server";
import {donationSessionState} from "../../../../../features/campaigns/donation-session-state";
export const dynamic="force-dynamic";
type Context={params:Promise<{parts?:string[]}>};
const reply=(value:unknown,status=200)=>NextResponse.json(value,{status,
 headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff",
 "Referrer-Policy":"no-referrer"}});
export async function POST(req:NextRequest,ctx:Context){
 const parts=(await ctx.params).parts??[];
 const resume=parts.length===1&&parts[0]==="resume";
 const resumeActive=parts.length===1&&parts[0]==="resume-active";
 const resumeRecovery=parts.length===1&&parts[0]==="resume-recovery";
 const resumeReceipt=parts.length===1&&parts[0]==="resume-receipt";
 const resumeAcknowledgment=parts.length===1&&parts[0]==="resume-acknowledgment";
 const resumeClear=parts.length===1&&parts[0]==="resume-clear";
 const cookieName="cg07_donation_resume";
 const resumeCheckout=parts.length===1&&parts[0]==="resume-checkout";
 const verifyCheckout=parts.length===1&&parts[0]==="verify-checkout";
 const activeCookie=req.cookies.get(cookieName)?.value??"";
 const recentCookieName=cookieName+"_recent";
 const recentCookie=req.cookies.get(recentCookieName)?.value??"";
 const referencePattern=/^(?:plink|order)_[A-Za-z0-9]{8,}$/;
 const cookieOptions={httpOnly:true,sameSite:"lax" as const,secure:req.nextUrl.protocol==="https:",path:"/api/public/donations"};
 const clearActive=(response:NextResponse)=>{response.cookies.set(cookieName,"",{...cookieOptions,maxAge:0});return response;};
 // Retire the blocking pointer but retain the original private capability
 // for recent-history recovery and per-order PDF access.
 const archiveActive=(response:NextResponse,reference:string)=>{
  const options={...cookieOptions,maxAge:86400};
  response.cookies.set(recentCookieName,activeCookie,options);
  if(!req.cookies.get(cookieName+"_"+reference))response.cookies.set(cookieName+"_"+reference,activeCookie,options);
  return clearActive(response);
 };
 let [resumeLink="",resumeToken="",resumeKey=""]=(activeCookie||(!resumeActive&&!resumeCheckout&&!verifyCheckout?recentCookie:"")).split(".");
 const receipt=resumeAcknowledgment||resumeReceipt||parts.length===2&&parts[0]==="receipt"&&(parts[1]==="download"||parts[1]==="correction-download"); // receipt/download
 const correctionList=parts.length===2&&parts[0]==="receipt"&&parts[1]==="corrections";
 const receiptMessage=parts[0]==="receipt"&&(
  parts.length===2&&parts[1]==="message"||
  parts.length===3&&parts[1]==="message"&&parts[2]==="status");
 const path=verifyCheckout?"/api/public/donations/verify-checkout":resumeCheckout?"/api/public/donations/payment-link":resumeAcknowledgment?"/api/public/donations/receipt/payment-acknowledgment":resumeReceipt?"/api/public/donations/receipt/download":resume||resumeClear||resumeActive||resumeRecovery?"/api/public/donations/status":receipt?"/api/public/donations/receipt/"+parts[1]:
  correctionList?"/api/public/donations/receipt/corrections":
  receiptMessage?"/api/public/donations/receipt/message"+
   (parts[2]==="status"?"/status":""):
  parts.length===0?"/api/public/donations":
  parts.length===1&&["status","history","payment-link"].includes(parts[0])?
  "/api/public/donations/"+parts[0]:null;
 if(!path)return reply({message:"Donation action unavailable."},404);
 if(req.headers.get("origin")!==req.nextUrl.origin)
  return reply({message:"Use the current CareGanga donation form."},403);
 if(!req.headers.get("content-type")?.includes("application/json"))
  return reply({message:"Check the original donation form."},415);
 // An empty browser session does not require an upstream status call.
 if(resumeActive&&!activeCookie)return reply({state:"NONE"});
 if(!process.env.BACKEND_URL)return reply({message:"Donation service unavailable."},503);
 let body:string;
 try{body=await req.text();if(body.length>5000)throw Error();const parsed=JSON.parse(body);
  if(resume||resumeReceipt||resumeAcknowledgment||resumeClear||resumeCheckout||verifyCheckout||resumeActive||resumeRecovery){
   if(!parsed||typeof parsed!=="object"||Array.isArray(parsed)||Object.keys(parsed).some(k=>!(verifyCheckout?["orderId","paymentId","signature"]:["linkId"]).includes(k)))throw Error();
   if(resumeActive&&Object.keys(parsed).length)throw Error();
   const requested=verifyCheckout?parsed.orderId:parsed.linkId;
   if(requested!==undefined){
    if(typeof requested!=="string"||!referencePattern.test(requested))return reply({message:"Original checkout unavailable."},404);
    const specific=req.cookies.get(cookieName+"_"+requested)?.value;
    if(specific)[resumeLink,resumeToken,resumeKey]=specific.split(".");
    if(requested!==resumeLink)return reply({message:"This browser does not have the original donation for this return."},404);
   }
   if(!referencePattern.test(resumeLink)||!/^[A-Za-z0-9_-]{43}$/.test(resumeToken))return resumeActive?clearActive(reply({state:"NONE"})):reply({message:"No recent donation in this browser."},404);
   if(resumeCheckout){
    if(!/^[-a-f0-9]{36}$/i.test(resumeKey))return reply({message:"Original checkout cannot be resumed here."},409);
    body=JSON.stringify({statusToken:resumeToken,requestKey:resumeKey,...(/^order_/.test(resumeLink)?{standardCheckout:true}:{webCheckout:true})});
   }else if(verifyCheckout){
    if(typeof parsed.orderId!=="string"||parsed.orderId!==resumeLink)return reply({message:"Original checkout unavailable."},404);
    body=JSON.stringify({statusToken:resumeToken,orderId:parsed.orderId,paymentId:parsed.paymentId,signature:parsed.signature});
   }else body=JSON.stringify({statusToken:resumeToken});
  }
  if(parts.length===1&&parts[0]==="payment-link"&&parsed?.standardCheckout===true&&activeCookie&&resumeToken&&parsed.statusToken!==resumeToken)
   return reply({message:"Check your original donation before starting another payment."},409);
 }
 catch{return reply({message:"Check donation amount and contact details."},400);}
 try{
  const response=await fetch(new URL(path,process.env.BACKEND_URL),{
   method:"POST",body,cache:"no-store",signal:AbortSignal.timeout(17000),
   headers:{"Content-Type":"application/json"}});
  if(receipt){
   if(!response.ok)return reply({message:"An issued private receipt is not available."},response.status===404?404:503);
   const bytes=await response.arrayBuffer();
   if(response.headers.get("content-type")?.split(";")[0]!=="application/pdf"||bytes.byteLength<100||bytes.byteLength>10485760)
    return reply({message:"Original private receipt is unavailable."},503);
   return new NextResponse(bytes,{status:200,headers:{"Content-Type":"application/pdf",
    "Content-Disposition":resumeAcknowledgment?'attachment; filename="CareGanga-Payment-Acknowledgment.pdf"':parts[1]==="correction-download"?'attachment; filename="CareGanga-Donation-Correction.pdf"':'attachment; filename="CareGanga-Donation-Receipt.pdf"',
    "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff",
    "Referrer-Policy":"no-referrer"}});
  }
  const value:unknown=await response.json().catch(()=>null);
  if(resumeActive&&response.status===404)return clearActive(reply({state:"NONE"}));
  if(response.ok&&value!==null){
   if(resumeActive){
    const state=donationSessionState(value);
    if(state==="UNKNOWN")return reply({message:"Previous payment status is temporarily unavailable."},503);
    // Only the active pointer is retired. The original order-bound cookie stays
    // available for verified receipt/download and browser history recovery.
    return state==="RESOLVED"?archiveActive(reply({state}),resumeLink):reply({state,reference:resumeLink});
   }
   if(resumeClear){
    if(donationSessionState(value)!=="RESOLVED")
     return reply({message:"The original payment is not resolved. Check status before starting another donation."},409);
    const cleared=reply({cleared:true});return activeCookie.startsWith(resumeLink+".")?archiveActive(cleared,resumeLink):cleared;
   }
   if(resumeRecovery){
    if(donationSessionState(value)==="UNKNOWN")return reply({message:"Original donation status unavailable."},503);
    // Only an explicit recovery request on the separate private history screen
    // can retrieve this existing accountless access capability.
    return reply({statusToken:resumeToken});
   }
   const result=reply(value,response.status);
   if(parts.length===1&&parts[0]==="payment-link"){
    const original=JSON.parse(body) as {webCheckout?:boolean;standardCheckout?:boolean;statusToken?:string;requestKey?:string};
    const v=value as {status?:string;checkoutUrl?:string;linkId?:string;orderId?:string};
    if((original.standardCheckout===true||original.webCheckout===true)&&typeof original.statusToken==="string"&&/^[A-Za-z0-9_-]{43}$/.test(original.statusToken)&&typeof v.linkId==="string"&&referencePattern.test(v.linkId)&&typeof original.requestKey==="string"&&/^[-a-f0-9]{36}$/i.test(original.requestKey)){
     const cookie=v.linkId+"."+original.statusToken+"."+original.requestKey;
     const options={httpOnly:true,sameSite:"lax" as const,secure:req.nextUrl.protocol==="https:",path:"/api/public/donations",maxAge:86400};
     result.cookies.set(cookieName,cookie,options);
     result.cookies.set(recentCookieName,cookie,options);
     result.cookies.set(cookieName+"_"+v.linkId,cookie,options);
    }
   }
   return result;
  }
  const status=[400,401,403,404,409,429].includes(response.status)?response.status:503;
  return reply({message:status===409?"This donation request changed. Check original status before retrying.":
   status===429?"Too many requests. Try again shortly.":
   status===404?"This donation or campaign is no longer available.":
   status===400?"Check the donation amount and consent.":
   "Donation outcome cannot be confirmed. Keep your original request reference."},status);
 }catch{return reply({message:"Donation result is uncertain. Retry the same original request."},503);}
}
