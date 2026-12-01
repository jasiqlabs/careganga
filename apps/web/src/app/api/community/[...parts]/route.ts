import { isAllowedOrigin } from "../../../../shared/request-origin";
import {cookies} from "next/headers";
import {NextRequest,NextResponse} from "next/server";
export const dynamic="force-dynamic";
type Ctx={params:Promise<{parts:string[]}>};
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
function destination(parts:string[],method:string):string|null{
 const route=parts.join("/");
 if(route==="signup/start"&&method==="POST")return "/api/identity/community/start";
 if(route==="signup"&&method==="POST")return "/api/identity/community/register";
 if(route==="login"&&method==="POST")return "/api/identity/login";
 if(route==="logout"&&method==="POST")return "/api/identity/logout";
 if(route==="mobile/status"&&method==="GET")return "/api/identity/mobile/status";
 if(route==="mobile/start"&&method==="POST")return "/api/identity/mobile/verify/start";
 if(route==="mobile/confirm"&&method==="POST")return "/api/identity/mobile/verify/confirm";
 if(["volunteers/claim/start","volunteers/claim/complete"].includes(route)&&method==="POST")return "/api/identity/community/volunteer-claim/"+parts[2];
 if(route==="volunteers/applications/guest-registration"&&method==="POST")return "/api/v1/volunteers/applications/guest-registration";
 if(route==="volunteers/applications"&&["GET","POST"].includes(method))return "/api/v1/volunteers/applications";
 if(route==="volunteers/applications/options"&&method==="GET")return "/api/v1/volunteers/applications/options";
 if(parts.length===3&&parts[0]==="volunteers"&&parts[1]==="applications"&&UUID.test(parts[2])&&["GET","PATCH"].includes(method))
  return "/api/v1/volunteers/applications/"+parts[2];
 if(parts.length===4&&parts[0]==="volunteers"&&parts[1]==="applications"&&UUID.test(parts[2])&&["submit","cancel","activate"].includes(parts[3])&&method==="POST")
  return "/api/v1/volunteers/applications/"+parts[2]+"/"+parts[3];
 if(route==="volunteers/me"&&method==="GET")return "/api/v1/volunteers/me";
 if(route==="volunteers/documents/me"&&method==="GET")return "/api/v1/volunteers/documents/me";
 if(parts.length===7&&parts[0]==="volunteers"&&parts[1]==="documents"&&parts[2]==="cards"&&UUID.test(parts[3])&&parts[4]==="documents"&&["CERTIFICATE","WELCOME"].includes(parts[5])&&parts[6]==="download"&&method==="GET")return "/api/v1/volunteers/documents/cards/"+parts[3]+"/documents/"+parts[5]+"/download";
 if(parts.length===5&&parts[0]==="volunteers"&&parts[1]==="documents"&&parts[2]==="cards"&&UUID.test(parts[3])&&parts[4]==="download"&&method==="GET")
  return "/api/v1/volunteers/documents/cards/"+parts[3]+"/download";
  if(route==="volunteers/documents/intents"&&method==="POST")return "/api/documents/volunteer/intents";
 if(parts.length===4&&parts[0]==="volunteers"&&parts[1]==="documents"&&parts[2]==="intents"&&UUID.test(parts[3])&&method==="GET")
  return "/api/documents/volunteer/intents/"+parts[3];
 if(parts.length===5&&parts[0]==="volunteers"&&parts[1]==="documents"&&parts[2]==="intents"&&UUID.test(parts[3])&&["confirm","discard"].includes(parts[4])&&method==="POST")
  return "/api/documents/volunteer/intents/"+parts[3]+"/"+parts[4];
 if(parts.length===5&&parts[0]==="volunteers"&&parts[1]==="documents"&&parts[2]==="applications"&&UUID.test(parts[3])&&parts[4]==="files"&&method==="GET")
  return "/api/documents/volunteer/applications/"+parts[3]+"/files";
 if(parts.length===5&&parts[0]==="volunteers"&&parts[1]==="documents"&&parts[2]==="files"&&UUID.test(parts[3])&&["download","revoke"].includes(parts[4])&&((parts[4]==="download"&&method==="GET")||(parts[4]==="revoke"&&method==="POST")))
  return "/api/documents/volunteer/files/"+parts[3]+"/"+parts[4];
  if(route==="applications/session"&&method==="GET")return "/api/identity/mobile/status";
 if(route==="applications/session/logout"&&method==="POST")return "/api/identity/logout";
 if(route==="applications/guest-registration"&&method==="POST")return "/api/v1/membership/applications/guest-registration";
  if(route==="applications/registration"&&method==="POST")return "/api/v1/membership/applications/registration";
  if(route==="applications"&&["GET","POST"].includes(method))return "/api/v1/membership/applications";
 if(route==="applications/postal-lookup"&&method==="GET")return "/api/v1/membership/applications/postal-lookup";
 if(route==="applications/registration-postal-lookup"&&method==="GET")return "/api/v1/membership/applications/registration-postal-lookup";
 if(route==="applications/registration-options"&&method==="GET")return "/api/v1/membership/applications/registration-options";
 if(route==="applications/options"&&method==="GET")return "/api/v1/membership/applications/options";
 if(parts.length===2&&parts[0]==="applications"&&UUID.test(parts[1])&&["GET","PATCH"].includes(method))
  return "/api/v1/membership/applications/"+parts[1];
 if(parts.length===3&&parts[0]==="applications"&&UUID.test(parts[1])&&["submit","cancel","activate"].includes(parts[2])&&method==="POST")
  return "/api/v1/membership/applications/"+parts[1]+"/"+parts[2];
 if(parts.length===3&&parts[0]==="applications"&&UUID.test(parts[1])&&parts[2]==="checkout"&&["GET","POST"].includes(method))return "/api/v1/membership/applications/"+parts[1]+"/checkout";
 if(parts.length===3&&parts[0]==="applications"&&UUID.test(parts[1])&&parts[2]==="fee"&&method==="GET")
  return "/api/v1/membership/applications/"+parts[1]+"/fee";
 if(route==="me"&&method==="GET")return "/api/v1/membership/me";
 if(route==="me/history"&&method==="GET")return "/api/v1/membership/me/history";
 if(parts.length===5&&parts[0]==="documents"&&parts[1]==="applications"&&UUID.test(parts[2])&&parts[3]==="payment-slip"&&parts[4]==="download"&&method==="GET")return "/api/v1/membership/documents/applications/"+parts[2]+"/payment-slip/download";
 if(route==="documents/me"&&method==="GET")return "/api/v1/membership/documents/me";
 if(parts.length===5&&parts[0]==="documents"&&parts[1]==="packs"&&UUID.test(parts[2])&&["CARD","CERTIFICATE","WELCOME"].includes(parts[3])&&parts[4]==="download"&&method==="GET")return "/api/v1/membership/documents/packs/"+parts[2]+"/"+parts[3]+"/download";
 if(route==="documents/intents"&&method==="POST")return "/api/documents/membership/intents";
 if(parts.length===3&&parts[0]==="documents"&&parts[1]==="intents"&&UUID.test(parts[2])&&method==="GET")return "/api/documents/membership/intents/"+parts[2];
 if(parts.length===4&&parts[0]==="documents"&&parts[1]==="intents"&&UUID.test(parts[2])&&["confirm","discard"].includes(parts[3])&&method==="POST")return "/api/documents/membership/intents/"+parts[2]+"/"+parts[3];
 if(parts.length===4&&parts[0]==="documents"&&parts[1]==="applications"&&UUID.test(parts[2])&&parts[3]==="files"&&method==="GET")return "/api/documents/membership/applications/"+parts[2]+"/files";
 if(parts.length===4&&parts[0]==="documents"&&parts[1]==="files"&&UUID.test(parts[2])&&parts[3]==="download"&&method==="GET")return "/api/documents/membership/files/"+parts[2]+"/download";
 if(parts.length===4&&parts[0]==="documents"&&parts[1]==="files"&&UUID.test(parts[2])&&parts[3]==="revoke"&&method==="POST")return "/api/documents/membership/files/"+parts[2]+"/revoke";
 return null;
}
async function proxy(request:NextRequest,ctx:Ctx,method:"GET"|"POST"|"PATCH"){
 const incoming=(await ctx.params).parts;
 const guestScoped=incoming[0]==="volunteers"&&incoming[1]==="guest";
 const parts=guestScoped?["volunteers",...incoming.slice(2)]:incoming;
 if(guestScoped&&!(parts[1]==="applications"&&!parts.includes("activate")||parts[1]==="documents"&&["intents","applications","files","me","cards"].includes(parts[2])||parts[1]==="claim"&&["start","complete"].includes(parts[2])))return reply({message:"That volunteer application action is unavailable."},404);
 if(!guestScoped&&(parts.join("/")==="volunteers/applications/guest-registration"||parts[1]==="claim"&&parts[0]==="volunteers"))return reply({message:"That volunteer application action is unavailable."},404);
 const route=parts.join("/");
 if(method==="POST"&&(route==="applications/session/new"||guestScoped&&route==="volunteers/applications/session/new")){
  if(!isAllowedOrigin(request))return reply({message:"Submit this form from the CareGanga website."},403);
  const out=reply({reset:true});out.cookies.set(guestScoped?"cg_volunteer_guest":"cg_membership_guest","",{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:guestScoped?"/api/community/volunteers/guest":"/",maxAge:0});return out;
 }
 let target=destination(parts,method);
 if(!target)return reply({message:"That membership action is unavailable."},404);
 if(method!=="GET"&&!isAllowedOrigin(request))return reply({message:"Submit this form from the CareGanga website."},403);
 const volunteerGuestStart=guestScoped&&route==="volunteers/applications/guest-registration";
 const publicRoute=["signup/start","signup","login","applications/guest-registration","applications/registration-options","applications/registration-postal-lookup"].includes(route)||volunteerGuestStart;
 const jar=await cookies();
 const guest=jar.get("cg_membership_guest")?.value;
 const membershipRoute=route==="applications"||route.startsWith("applications/")||route==="me"||route==="me/history"||route.startsWith("documents/");
 const guestSession=membershipRoute&&typeof guest==="string"&&/^mg_[a-f0-9]{64}$/.test(guest);
 const volunteerGuest=jar.get("cg_volunteer_guest")?.value;
 const session=guestScoped?(typeof volunteerGuest==="string"&&/^vg_[a-f0-9]{64}$/.test(volunteerGuest)?volunteerGuest:undefined):guestSession?guest:jar.get("cg_community_session")?.value;
 if(route==="applications/session"&&request.nextUrl.searchParams.get("guestOnly")==="1"&&!guestSession)return reply({message:"No active application session."},401);
 if(guestSession&&route==="applications/session"&&method==="GET")target="/api/v1/membership/applications/guest-session";
 if(guestSession&&route==="applications/session/logout"&&method==="POST")target="/api/v1/membership/applications/guest-logout";
 if(!publicRoute&&!session)return reply({message:guestScoped?"No active volunteer application session. Return to your application in the original browser.":membershipRoute?"No active membership application session. Return to your application in the original browser.":"Sign in to manage your own application."},401);
 const backend=process.env.BACKEND_URL;
 if(!backend)return reply({message:"Membership service is temporarily unavailable."},503);
 let body:string|undefined;
 if(method!=="GET"&&route!=="logout"&&route!=="applications/session/logout"){
  try{const raw:unknown=await request.json();if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Invalid");
   body=JSON.stringify(raw);if(body.length>9000)throw Error("Too large");
  }catch{return reply({message:"Check the membership form details."},400);}
 }
 try{
  const url=new URL(target,backend);
  if(route==="applications/postal-lookup"||route==="applications/registration-postal-lookup")url.searchParams.set("pin",request.nextUrl.searchParams.get("pin")??"");
  if(["applications/options","applications/registration-options","volunteers/applications/options"].includes(route)){
   for(const field of ["stateRef","branchRef"])if(request.nextUrl.searchParams.has(field))
    url.searchParams.set(field,request.nextUrl.searchParams.get(field)!);
  }
  if(volunteerGuestStart){const x=JSON.parse(body??"{}") as Record<string,unknown>;if(typeof x.sessionKey!=="string"||!/^vg_[a-f0-9]{64}$/.test(x.sessionKey))return reply({message:"Unable to start private volunteer application."},400);}
  if(route==="applications/guest-registration"){const x=JSON.parse(body??"{}") as Record<string,unknown>;if(typeof x.sessionKey!=="string"||!/^mg_[a-f0-9]{64}$/.test(x.sessionKey))return reply({message:"Unable to start private application."},400);}
  if(route==="login"){
   const x=JSON.parse(body??"{}") as Record<string,unknown>;
   body=JSON.stringify({identifier:x.identifier,password:x.password,deviceLabel:"CareGanga Membership Web"});
  }
  const r=await fetch(url,{method,body,cache:"no-store",signal:AbortSignal.timeout(route.endsWith("/checkout")?30000:15000),
   headers:{...(session&&!publicRoute?{Authorization:"Bearer "+session}:{}),...(body?{"Content-Type":"application/json"}:{})}});
  if(!r.ok){
   const status=[400,401,403,404,409,429].includes(r.status)?r.status:503;
   const error:unknown=await r.json().catch(()=>null);
   const v=error&&typeof error==="object"&&!Array.isArray(error)?error as Record<string,unknown>:{};
   const publicMessage=typeof v.message==="string"&&v.message.length<250&&
     (/^CG04_|^CG19_|^CG01_|^CG03_/.test(String(v.code??""))||(status===409&&!v.message.includes("database")&&!v.message.includes("SQL")&&!v.message.includes("violates")&&v.message!=="This record changed concurrently. Refresh before retrying."))?v.message:null;
   const out=reply({message:publicMessage??(status===401?(guestSession?"Your private application session has expired or is unavailable. Return to membership plans or retry the original registration in this browser.":"Sign in again."):status===403?"Your account cannot perform this action.":status===404?"Your membership record is unavailable.":status===409?"This application or document changed. Refresh before continuing.":status===429?"Too many attempts. Try again later.":status===400?"Check the form and selected options.":"The outcome could not be confirmed. Refresh before retrying.")},status);
   if(guestScoped&&!publicRoute&&status===401)out.cookies.set("cg_volunteer_guest","",{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/api/community/volunteers/guest",maxAge:0});
   if(guestSession&&!publicRoute&&status===401)out.cookies.set("cg_membership_guest","",{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/",maxAge:0});
   return out;
  }
  if(route==="logout"||route==="applications/session/logout"){
   const out=reply({signedOut:true});
   out.cookies.set(guestSession?"cg_membership_guest":"cg_community_session","",{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/",maxAge:0});return out;
  }
  if(route==="login"){
   const v:unknown=await r.json();
   const s=v&&typeof v==="object"?v as Record<string,unknown>:{};
   if(typeof s.sessionToken!=="string"||typeof s.expiresAt!=="string"||!Number.isFinite(Date.parse(s.expiresAt))||Date.parse(s.expiresAt)<=Date.now())return reply({message:"Sign-in could not be confirmed."},503);
   const out=reply({signedIn:true});
   out.cookies.set("cg_community_session",s.sessionToken,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/",expires:new Date(s.expiresAt)});return out;
  }
  if((route.startsWith("documents/files/")||route.startsWith("documents/packs/")||route.startsWith("documents/applications/")||(route.startsWith("volunteers/documents/files/")||route.startsWith("volunteers/documents/cards/")))&&route.endsWith("/download")){
   const type=r.headers.get("Content-Type")??"application/octet-stream";
   if(!["application/pdf","image/jpeg","image/png","image/webp"].includes(type.split(";")[0].trim()))return reply({message:"Protected document unavailable."},503);
   const bytes=await r.arrayBuffer();
   if(bytes.byteLength>10485760)return reply({message:"Protected document is too large."},503);
   return new NextResponse(bytes,{status:200,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Type":type,"Content-Disposition":'attachment; filename="CareGanga-original-private-document"'}});
  }
  const v:unknown=await r.json();
  if(route==="applications/guest-registration"){const x=JSON.parse(body??"{}") as Record<string,unknown>,out=reply(v,r.status);out.cookies.set("cg_membership_guest",x.sessionKey as string,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/",maxAge:7*24*60*60});return out;}
  if(volunteerGuestStart){const key=(JSON.parse(body??"{}") as {sessionKey?:unknown}).sessionKey;
   if(typeof key!=="string"||!/^vg_[a-f0-9]{64}$/.test(key))return reply({message:"Volunteer session could not be confirmed."},503);
   const out=reply(v,r.status);out.cookies.set("cg_volunteer_guest",key,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/api/community/volunteers/guest",maxAge:604800});return out;
  }
  if(guestScoped&&route==="volunteers/claim/complete"){const out=reply(v,r.status);out.cookies.set("cg_volunteer_guest","",{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/api/community/volunteers/guest",maxAge:0});return out;}
  return reply(v,r.status);
 }catch{return reply({message:"The result is uncertain. Refresh the application status before trying again."},503);}
}
export const GET=(r:NextRequest,c:Ctx)=>proxy(r,c,"GET");
export const POST=(r:NextRequest,c:Ctx)=>proxy(r,c,"POST");
export const PATCH=(r:NextRequest,c:Ctx)=>proxy(r,c,"PATCH");
