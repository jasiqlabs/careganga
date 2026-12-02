import {cookies} from "next/headers";
import {NextRequest,NextResponse} from "next/server";
import {isAllowedOrigin} from "../../../../shared/request-origin";
export const dynamic="force-dynamic";
type Context={params:Promise<{parts?:string[]}>};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
async function proxy(req:NextRequest,ctx:Context,method:"GET"|"POST"){
 const p=(await ctx.params).parts??[];
 const valid=p.length===1&&p[0]==="config"||method==="POST"&&p.length===1&&p[0]==="assets"||method==="POST"&&p.length===3&&p[0]==="assets"&&uuid.test(p[1])&&p[2]==="confirm";
 if(!valid)return reply({message:"Document settings action unavailable."},404);
 if(method==="POST"&&!isAllowedOrigin(req))return reply({message:"Invalid request origin."},403);
 const token=(await cookies()).get("cg_staff_session")?.value;
 if(!token)return reply({message:"Please sign in again."},401);
 if(!process.env.BACKEND_URL)return reply({message:"Document settings unavailable."},503);
 let body:string|undefined;
 if(method==="POST"){if(!req.headers.get("content-type")?.includes("application/json"))return reply({message:"Invalid request."},415);
 try{body=await req.text();if(body.length>8192)throw Error();JSON.parse(body);}catch{return reply({message:"Invalid request."},400);}}
 try{const r=await fetch(new URL("/api/v1/membership/documents/"+p.join("/"),process.env.BACKEND_URL),{method,body,headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},cache:"no-store",signal:AbortSignal.timeout(20000)});
 const data=await r.json().catch(()=>null);
 return r.ok&&data?reply(data,r.status):reply({message:r.status===403?"You do not have permission to manage document branding.":r.status===409?"Branding changed or could not be verified. Reload and try again.":r.status===400?"Check the selected assets and password.":"Document settings could not be confirmed."},[400,401,403,404,409,429].includes(r.status)?r.status:503);
 }catch{return reply({message:"Document settings service unavailable."},503);}
}
export const GET=(req:NextRequest,ctx:Context)=>proxy(req,ctx,"GET");
export const POST=(req:NextRequest,ctx:Context)=>proxy(req,ctx,"POST");
