import {NextRequest,NextResponse} from "next/server";
export const dynamic="force-dynamic";
const reply=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
const UUID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export async function GET(req:NextRequest){
 const params=req.nextUrl.searchParams,pin=params.get("pin"),state=params.get("stateRef");
 if([...params.keys()].some(k=>!["pin","stateRef"].includes(k))||pin!==null&&(state!==null||!(/^[1-9][0-9]{5}$/.test(pin)))||state!==null&&!UUID.test(state))
  return reply({message:"Check the PIN code or state."},400);
 const base=process.env.BACKEND_URL;if(!base)return reply({message:"Volunteer registration options are temporarily unavailable."},503);
 try{
  const target=new URL("/api/v1/volunteers/applications/"+(pin!==null?"registration-postal-lookup":"registration-options"),base);
  if(pin!==null)target.searchParams.set("pin",pin);if(state!==null)target.searchParams.set("stateRef",state);
  const r=await fetch(target,{cache:"no-store",signal:AbortSignal.timeout(9000)});
  if(!r.ok)return reply({message:"Volunteer registration options are temporarily unavailable."},r.status===400?400:503);
  return reply(await r.json());
 }catch{return reply({message:"Volunteer registration options are temporarily unavailable."},503);}
}
