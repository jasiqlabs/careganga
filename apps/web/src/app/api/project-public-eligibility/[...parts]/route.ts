import { isAllowedOrigin } from "../../../../shared/request-origin";
import {cookies} from "next/headers";
import {NextRequest,NextResponse} from "next/server";
export const dynamic="force-dynamic";
type Ctx={params:Promise<{parts:string[]}>};
async function proxy(req:NextRequest,ctx:Ctx,method:"GET"|"POST"){
 const p=(await ctx.params).parts,uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
 const reply=(v:unknown,status=200)=>NextResponse.json(v,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
 if(method==="POST"&&!isAllowedOrigin(req))return reply({message:"Request origin not allowed."},403);
 if(!(p.length===2&&p[0]==="projects"&&uuid.test(p[1])&&method==="GET"||p.length===3&&uuid.test(p[1])&&method==="POST"&&(p[0]==="projects"&&["submit","withdraw"].includes(p[2])||p[0]==="cases"&&p[2]==="decide")))return reply({message:"Project eligibility action unavailable."},404);
 const token=(await cookies()).get("cg_staff_session")?.value,base=process.env.BACKEND_URL;
 if(!token)return reply({message:"Sign in again."},401);
 if(!base)return reply({message:"Eligibility service unavailable."},503);
 try{
  let body:string|undefined;if(method==="POST"){body=await req.text();if(body.length>8192)return reply({message:"Check eligibility fields."},400);}
  const r=await fetch(new URL("/api/v1/project-public-eligibility/"+p.join("/"),base),{method,headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body,cache:"no-store",signal:AbortSignal.timeout(15000)});
  const v=await r.json().catch(()=>null);
  if(r.ok&&v!==null)return reply(v,r.status);
  return reply({message:r.status===401?"Sign in again.":r.status===403?"Your current role cannot perform this review.":r.status===409?"The original project or review changed. Refresh before retrying.":r.status===400?"Check the required public-safe details and password.":"Eligibility result could not be confirmed."},r.ok?503:r.status);
 }catch{return reply({message:"Eligibility result could not be confirmed."},503);}
}
export const GET=(r:NextRequest,c:Ctx)=>proxy(r,c,"GET");
export const POST=(r:NextRequest,c:Ctx)=>proxy(r,c,"POST");
