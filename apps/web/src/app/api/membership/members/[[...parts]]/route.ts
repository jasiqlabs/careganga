import {cookies} from "next/headers";
import {NextRequest,NextResponse} from "next/server";
export const dynamic="force-dynamic";
type Ctx={params:Promise<{parts?:string[]}>};
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
export async function GET(req:NextRequest,ctx:Ctx){
 const parts=(await ctx.params).parts??[];
 if(parts.join("/") === "intake/drafts")return intakeProxy(req,parts,"GET");
 const detail=parts.length===1&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(parts[0]);
 if(parts.length>1||parts.length===1&&parts[0]!=="export"&&parts[0]!=="overview"&&!detail)return reply({message:"Membership roster action unavailable."},404);
 const token=(await cookies()).get("cg_staff_session")?.value;
 if(!token)return reply({message:"Sign in again."},401);
 const base=process.env.BACKEND_URL;
 if(!base)return reply({message:"Membership roster unavailable."},503);
 try{
  const url=new URL("/api/v1/membership/members"+(parts.length?"/"+parts[0]:""),base);
  if(!detail&&parts[0]!=="overview")for(const k of ["q","status","category","feeClass","joinedFrom","joinedTo","branch","tier","state",...(parts.length?[]:["cursor","includeApplications"])])
   if(req.nextUrl.searchParams.has(k))url.searchParams.set(k,req.nextUrl.searchParams.get(k)!);
  const r=await fetch(url,{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(r.ok){const data:unknown=await r.json();return reply(data);}
  return reply({message:r.status===401?"Sign in again.":r.status===403?"Your current role or location cannot view these membership records.":r.status===404?"Member record unavailable.":r.status===400?"Check the membership roster filters.":r.status===409?"Membership roster changed. Refresh the filters.":"Member records could not be confirmed."},[400,401,403,404,409].includes(r.status)?r.status:503);
 }catch{return reply({message:"Member records could not be confirmed. Refresh before retrying."},503);}
}

async function intakeProxy(req:NextRequest,parts:string[],method:"GET"|"POST"){
 const route=parts.join("/");
 if(method==="GET"?route!=="intake/drafts":!["intake","intake/preview","lifecycle","notes"].includes(route))return reply({message:"Membership action unavailable."},404);
 if(method==="POST"&&req.headers.get("origin")!==req.nextUrl.origin)return reply({message:"Submit through the Foundation staff panel."},403);
 const token=(await cookies()).get("cg_staff_session")?.value,base=process.env.BACKEND_URL;
 if(!token)return reply({message:"Sign in again."},401);
 if(!base)return reply({message:"Member intake unavailable."},503);
 try{
  let body:string|undefined;
  if(method==="POST"){if(!req.headers.get("content-type")?.includes("application/json")||Number(req.headers.get("content-length")??0)>110000)return reply({message:"Choose a valid intake file under 100 KB."},400);body=await req.text();if(body.length>110000)return reply({message:"Choose a valid intake file under 100 KB."},400);}
  const res=await fetch(new URL("/api/v1/membership/members/"+route,base),{method,body,headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},cache:"no-store",signal:AbortSignal.timeout(16000)});
  if(res.ok)return reply(await res.json());
  const status=[400,401,403,404,409,429].includes(res.status)?res.status:503;
  return reply({message:status===400?"Check the selected membership action or intake fields.":status===403?"Foundation-wide member intake authority is required.":status===401?"Sign in again.":status===409?"The original request changed. Refresh and check current records.":"Member intake could not be confirmed."},status);
 }catch{return reply({message:"Member intake could not be confirmed."},503);}
}
export async function POST(req:NextRequest,ctx:Ctx){return intakeProxy(req,(await ctx.params).parts??[],"POST");}
