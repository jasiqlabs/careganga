import { isAllowedOrigin } from "../../../../shared/request-origin";
import {cookies} from "next/headers";
import {NextRequest,NextResponse} from "next/server";
export const dynamic="force-dynamic";
type Context={params:Promise<{parts?:string[]}>};
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const respond=(body:unknown,status=200)=>NextResponse.json(body,{status,
 headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
async function proxy(req:NextRequest,ctx:Context,method:"GET"|"POST"){
 const parts=(await ctx.params).parts??[];
 const route=parts.join("/");
 const path=parts.length===0&&method==="GET"?"/api/v1/donations":
  parts.length===2&&parts[0]==="detail"&&UUID.test(parts[1])&&method==="GET"?"/api/v1/donations/detail/"+parts[1]:
  route==="export"&&method==="GET"?"/api/v1/donations/export":
  parts.length===3&&parts[0]==="proofs"&&parts[1]==="donation"&&
    /^CG-DON-[0-9]{8}$/.test(parts[2])&&method==="GET"?
    "/api/v1/donations/proofs/donation/"+parts[2]:
  ["staff/options","manual/queue","refunds/queue","online/reconcile-queue","online/automation"].includes(route)&&method==="GET"?"/api/v1/donations/"+route:
  route==="proofs/initiate"&&method==="POST"?"/api/v1/donations/proofs/initiate":
  parts.length===3&&parts[0]==="proofs"&&UUID.test(parts[1])&&parts[2]==="download"&&method==="POST"?
    "/api/v1/donations/proofs/"+parts[1]+"/download":
  parts.length===3&&parts[0]==="proofs"&&UUID.test(parts[1])&&parts[2]==="confirm"&&method==="POST"?
    "/api/v1/donations/proofs/"+parts[1]+"/confirm":
  ["staff/draft","staff/payment-link","staff/lookup","donor-detail","manual/options","manual/prepare","bank/options","bank/prepare","online/options","online/post","online/automation","refunds/request"].includes(route)&&method==="POST"?
    "/api/v1/donations/"+route:
  parts.length===3&&parts[0]==="manual"&&UUID.test(parts[1])&&parts[2]==="confirm"&&method==="POST"?
    "/api/v1/donations/manual/"+parts[1]+"/confirm":
  parts.length===3&&parts[0]==="refunds"&&UUID.test(parts[1])&&parts[2]==="options"&&method==="GET"?
    "/api/v1/donations/refunds/"+parts[1]+"/options":
  parts.length===3&&parts[0]==="refunds"&&UUID.test(parts[1])&&
   ["authorize-provider","post-provider"].includes(parts[2])&&method==="POST"?
    "/api/v1/donations/refunds/"+parts[1]+"/"+parts[2]:
  parts.length===3&&parts[0]==="refunds"&&UUID.test(parts[1])&&parts[2]==="reconcile-provider"&&method==="GET"?
    "/api/v1/donations/refunds/"+parts[1]+"/reconcile-provider":
  parts.length===3&&parts[0]==="refunds"&&UUID.test(parts[1])&&parts[2]==="confirm-cash"&&method==="POST"?
    "/api/v1/donations/refunds/"+parts[1]+"/confirm-cash":null;
 if(!path)return respond({message:"Donation action unavailable."},404);
 if(method==="POST"&&!isAllowedOrigin(req))
  return respond({message:"Use the current Foundation staff panel to verify a donation."},403);
 const token=(await cookies()).get("cg_staff_session")?.value;
 if(!token)return respond({message:"Sign in again to access donation records."},401);
 if(!process.env.BACKEND_URL)return respond({message:"Donation service is temporarily unavailable."},503);
 let body:string|undefined;
 if(method==="POST"){
  if(!req.headers.get("content-type")?.includes("application/json"))
   return respond({message:"Use the donation form to submit this request."},415);
  try{body=await req.text();if(body.length>8000)throw Error();JSON.parse(body);}
  catch{return respond({message:"Check the donation request details."},400);}
 }
 try{
  const url=new URL(path,process.env.BACKEND_URL);
  if(method==="GET"&&(parts.length===0||route==="export"))
   for(const key of ["status","q","offset","method","minAmount","maxAmount","dateFrom","dateTo","campaign","cursor","branchRef"])
    if(req.nextUrl.searchParams.has(key))url.searchParams.set(key,req.nextUrl.searchParams.get(key)!);
  const r=await fetch(url,{method,body,cache:"no-store",signal:AbortSignal.timeout(16000),
   headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})}});
  if(parts[0]==="proofs"&&parts.length===3&&parts[2]==="download"){
   if(!r.ok)return respond({message:"Private clean-verified document unavailable to your current Foundation role."},
    [401,403,404].includes(r.status)?r.status:503);
   const mime=r.headers.get("content-type")?.split(";")[0]??"";
   if(!["application/pdf","image/jpeg","image/png"].includes(mime))
    return respond({message:"Private donor file type unavailable."},503);
   const bytes=await r.arrayBuffer();
   if(bytes.byteLength<1||bytes.byteLength>5242880)
    return respond({message:"Private donor file bytes cannot be verified."},503);
   return new NextResponse(bytes,{status:200,headers:{
    "Content-Type":mime,"Cache-Control":"private, no-store",
    "Content-Disposition":'attachment; filename="CareGanga-Private-Donor-Proof"',
    "X-Content-Type-Options":"nosniff"}});
  }
  if(route==="export"){
   if(!r.ok)return respond({message:r.status===403?
    "Current Foundation permissions do not permit this export.":
    "Donation export could not be verified."},r.status===403?403:503);
   const bytes=await r.arrayBuffer();
   if(bytes.byteLength>2000000)return respond({message:"Narrow the donation report dates."},413);
   return new NextResponse(bytes,{status:200,headers:{
    "Content-Type":"text/csv; charset=utf-8",
    "Content-Disposition":'attachment; filename="CareGanga-Donations.csv"',
    "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
  }
  const value:unknown=await r.json().catch(()=>null);
  if(r.ok&&value!==null)return respond(value,r.status);
  const code=[400,401,403,404,409,429].includes(r.status)?r.status:503;
  return respond({message:code===400?"Check the donation amount, cash voucher and account selections.":
   code===401?"Sign in again.":code===403?"Your current role or Foundation branch cannot perform this donation action.":
   code===404?"Donation or private status proof unavailable.":code===409?
    "Original donation or refund changed. Check existing merchant refund before retrying; never issue a second payout.":
   code===429?"Too many requests. Try again shortly.":
    "Donation verification result cannot be confirmed. Retry with the same request."},code);
 }catch{return respond({message:"The donation outcome is uncertain. Check the original voucher before retrying."},503);}
}
export const GET=(req:NextRequest,ctx:Context)=>proxy(req,ctx,"GET");
export const POST=(req:NextRequest,ctx:Context)=>proxy(req,ctx,"POST");
