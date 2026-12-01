import { isAllowedOrigin } from "../../../../../shared/request-origin";
import {cookies} from "next/headers";
import {NextRequest,NextResponse} from "next/server";
export const dynamic="force-dynamic";
type Ctx={params:Promise<{parts?:string[]}>};
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const reply=(v:unknown,status=200)=>NextResponse.json(v,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
export async function POST(req:NextRequest,ctx:Ctx){
 const parts=(await ctx.params).parts??[];
 if(!(parts.length===0||parts.length===1&&parts[0]==="intents"||parts.length===3&&parts[0]==="intents"&&uuid.test(parts[1])&&parts[2]==="confirm"||parts.length===2&&uuid.test(parts[0])&&parts[1]==="submit"))return reply({message:"Volunteer registration action unavailable."},404);
 if(!isAllowedOrigin(req))return reply({message:"Submit this form from the Foundation admin panel."},403);
 const token=(await cookies()).get("cg_staff_session")?.value,base=process.env.BACKEND_URL;
 if(!token)return reply({message:"Sign in again."},401);
 if(!base)return reply({message:"Volunteer registration service unavailable."},503);
 const key=req.headers.get("x-volunteer-registration");
 if(parts.length&&(!key||!/^vg_[a-f0-9]{64}$/.test(key)))return reply({message:"Resume the current staff registration."},400);
 let body:string;try{const v:unknown=await req.json();if(!v||typeof v!=="object"||Array.isArray(v))throw Error("Invalid");body=JSON.stringify(v);if(body.length>9000)throw Error("Size");}catch{return reply({message:"Check the volunteer registration details."},400);}
 try{
  const r=await fetch(new URL("/api/v1/volunteers/applications/staff-registration"+(parts.length?"/"+parts.join("/"):""),base),{method:"POST",body,cache:"no-store",signal:AbortSignal.timeout(25000),headers:{Authorization:"Bearer "+token,"Content-Type":"application/json",...(key?{"x-volunteer-registration":key}:{})}});
  const v=await r.json().catch(()=>null);
  if(!r.ok){const status=[400,401,403,404,409,429].includes(r.status)?r.status:503;const message=typeof v?.message==="string"&&v.message.length<=250&&!/SQL|database|constraint|Bearer |vg_[a-f0-9]{64}/i.test(v.message)?v.message:null;return reply({message:message??(status===403?"Your role cannot register this volunteer.":status===401?"Sign in again.":status===409?"Registration changed. Retry the same application.":"Volunteer registration could not be confirmed. Please retry.")},status);}
  return reply(v,r.status);
 }catch{return reply({message:"The registration outcome is uncertain. Retry the same application."},503);}
}
