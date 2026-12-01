import {BadRequestException,UnauthorizedException,ConflictException,ServiceUnavailableException} from "@nestjs/common";
import {createHmac,timingSafeEqual} from "node:crypto";
import type {Pool,PoolClient} from "pg";
type App={id:string;version:number;status:string;fee:string;digest:string|null};
type Attempt={checkout_kind?:"LINK"|"ORDER";provider_order_id?:string|null;id:string;root_realm_id:string;application_id:string;application_version:number;source_digest:string;amount_minor:string;merchant_ref:string;merchant_key_id:string;status:"RESERVED"|"UNKNOWN"|"LINK_READY"|"CAPTURED"|"CLOSED";provider_link_id:string|null;checkout_url:string|null;provider_payment_id:string|null;expires_at:Date};
type Merchant={id:string;secret:string;ref:string};
const unavailable=()=>new ServiceUnavailableException("Membership online payment is not configured or could not be verified. Do not pay twice.");
const changed=()=>new ConflictException("The membership payment source changed. Refresh the original application.");
const safeUrl=(v:unknown):v is string=>{if(typeof v!=="string"||v.length>500)return false;try{const u=new URL(v);return u.protocol==="https:"&&(u.hostname==="rzp.io"||u.hostname.endsWith(".rzp.io")||u.hostname==="pages.razorpay.com")&&!u.username&&!u.password&&!u.port&&!u.hash&&u.pathname.length>1;}catch{return false;}};
async function merchant(tx:PoolClient,realm:string):Promise<Merchant>{
 const id=(process.env.CG04_RAZORPAY_KEY_ID||process.env.RAZORPAY_KEY_ID)?.trim()??"",secret=(process.env.CG04_RAZORPAY_KEY_SECRET||process.env.RAZORPAY_KEY_SECRET)?.trim()??"",ref=(process.env.CG04_RAZORPAY_SECRET_REF||"secretref:membership-razorpay-key")?.trim()??"";
 if(!/^rzp_(live|test)_[A-Za-z0-9]{8,}$/.test(id)||secret.length<16||!ref||(process.env.NODE_ENV==="production"&&!id.startsWith("rzp_live_")))throw unavailable();
 const q=await tx.query("SELECT 1 FROM integration_connection WHERE foundation_realm_id=$1 AND scope_kind='FOUNDATION' AND provider='razorpay' AND purpose='membership' AND secret_reference=$2 AND verification_status='VERIFIED' AND last_checked_credential_revision=credential_revision",[realm,ref]);
 if(q.rowCount!==1)throw unavailable();return {id,secret,ref};
}
async function provider(m:Merchant,path:string,method:"GET"|"POST"="GET",body?:Record<string,unknown>){
 const r=await fetch("https://api.razorpay.com/v1/"+path,{method,headers:{Authorization:"Basic "+Buffer.from(m.id+":"+m.secret).toString("base64"),...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(6500)});
 if(!r.ok)throw unavailable();const v:unknown=await r.json();if(!v||typeof v!=="object"||Array.isArray(v))throw unavailable();return v as Record<string,unknown>;
}
const refOf=(a:Attempt)=>a.id.replaceAll("-","");
function checkMerchant(a:Attempt,m:Merchant){if(a.merchant_ref!==m.ref||a.merchant_key_id!==m.id)throw unavailable();}
async function latest(tx:PoolClient,realm:string,id:string){
 return (await tx.query<Attempt>("SELECT *,amount_minor::text FROM membership_online_attempt WHERE root_realm_id=$1 AND application_id=$2 ORDER BY created_at DESC,id DESC LIMIT 1 FOR UPDATE",[realm,id])).rows[0];
}
function summary(a:Attempt|undefined,eligible=false,available=false,orderId?:string|null){
 return {available,status:a?.status??"NOT_STARTED",checkoutKind:a?.checkout_kind??"LINK",checkoutUrl:eligible&&a?.status==="LINK_READY"&&a.expires_at.getTime()>Date.now()&&safeUrl(a.checkout_url)?a.checkout_url:null,paymentReference:a?.provider_payment_id??null,keyId:available?(process.env.CG04_RAZORPAY_KEY_ID||process.env.RAZORPAY_KEY_ID):null,linkId:eligible&&a?.status==="LINK_READY"?a.provider_link_id:null,orderId:eligible&&a?.status==="LINK_READY"?(a.provider_order_id??orderId??null):null,amountMinor:eligible&&a?a.amount_minor:null};
}
export async function prepareMembershipCheckout(tx:PoolClient,realm:string,actor:string,app:App,create:boolean,kind:"LINK"|"ORDER"="LINK"){
 let attempt=await latest(tx,realm,app.id);
 const eligible=app.status==="SUBMITTED"&&!!app.digest&&BigInt(app.fee)>0n&&!!(await tx.query("SELECT 1 FROM cg03_case WHERE realm_id=$1 AND case_kind='MEMBER_APPLICATION' AND membership_application_id=$2 AND membership_application_version=$3 AND membership_review_digest=$4 AND status IN('SUBMITTED','PENDING_OWNER')",[realm,app.id,app.version,app.digest])).rowCount;
 const collection=!!(await tx.query("SELECT 1 FROM finance_membership_collection WHERE root_realm_id=$1 AND application_id=$2",[realm,app.id])).rowCount;
 if(!eligible||collection||attempt?.status==="CAPTURED")return {attempt:null,merchant:null,fresh:false,result:summary(attempt)};
 const enabled=process.env.CG04_RAZORPAY_CHECKOUT==="1";
 if((!create||!enabled)&&(!attempt||attempt.status==="CLOSED")){const available=enabled&&await merchant(tx,realm).then(()=>true).catch(()=>false);return {attempt:null,merchant:null,fresh:false,result:summary(attempt,false,available)};}
 const m=await merchant(tx,realm);
 if(attempt&&attempt.status!=="CLOSED"){checkMerchant(attempt,m);if(attempt.application_version!==app.version||attempt.source_digest!==app.digest||attempt.amount_minor!==app.fee)throw changed();return {attempt,merchant:m,fresh:false,result:null};}
 if(!create)return {attempt:null,merchant:null,fresh:false,result:summary(attempt)};
 attempt=(await tx.query<Attempt>("INSERT INTO membership_online_attempt(root_realm_id,application_id,application_version,source_digest,amount_minor,merchant_ref,merchant_key_id,created_by,updated_by,checkout_kind,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$8,$9,date_trunc('second',now())+interval '30 minutes') RETURNING *,amount_minor::text",[realm,app.id,app.version,app.digest,app.fee,m.ref,m.id,actor,kind])).rows[0];
 return {attempt,merchant:m,fresh:true,result:null};
}
async function locate(a:Attempt,m:Merchant){
 if(a.provider_link_id)return provider(m,"payment_links/"+a.provider_link_id);
 const list=await provider(m,"payment_links?reference_id="+encodeURIComponent(refOf(a)));
 if(!Array.isArray(list.items)||list.items.length!==1)return null;return list.items[0] as Record<string,unknown>;
}
function validLink(a:Attempt,v:Record<string,unknown>){
 return typeof v.id==="string"&&/^plink_[A-Za-z0-9]+$/.test(v.id)&&(!a.provider_link_id||a.provider_link_id===v.id)&&v.reference_id===refOf(a)&&v.currency==="INR"&&v.amount===Number(a.amount_minor)&&v.accept_partial===false&&Number.isSafeInteger(v.expire_by)&&Number(v.expire_by)<=Math.floor(a.expires_at.getTime()/1000);
}
// Optional deployment-specific return URL. It is navigation only, never payment proof.
export function membershipPaymentReturn(applicationId:string,configured=process.env.CG04_RAZORPAY_RETURN_URL){
 if(!configured)return {};
 try{const u=new URL(configured);if(u.protocol!=="https:"||u.username||u.password||u.search||u.hash||u.pathname!=="/membership/apply")return {};
  u.searchParams.set("track","1");u.searchParams.set("paymentReturn","1");u.searchParams.set("applicationRef",applicationId);
  return {callback_url:u.toString(),callback_method:"get"};
 }catch{return {};}
}
async function readStandardOrder(a:Attempt,m:Merchant,fresh:boolean,cancel:boolean){
 const result=(status:"UNKNOWN"|"LINK_READY"|"CAPTURED",orderId:string|null,paymentId:string|null=null)=>({status,linkId:null,url:null,paymentId,orderId});
 try{
  let order:Record<string,unknown>|null=null;
  if(a.provider_order_id)order=await provider(m,"orders/"+a.provider_order_id);
  else if(fresh)order=await provider(m,"orders","POST",{amount:Number(a.amount_minor),currency:"INR",receipt:refOf(a),partial_payment:false});
  else{const list=await provider(m,"orders?receipt="+encodeURIComponent(refOf(a)));if(Array.isArray(list.items)&&list.items.length===1)order=list.items[0] as Record<string,unknown>;}
  if(!order||typeof order.id!=="string"||!/^order_[A-Za-z0-9]+$/.test(order.id)||(a.provider_order_id&&a.provider_order_id!==order.id)||order.receipt!==refOf(a)||order.currency!=="INR"||order.amount!==Number(a.amount_minor)||order.partial_payment===true)return result("UNKNOWN",a.provider_order_id??null);
  const id=order.id;
  if(order.status==="paid"&&order.amount_paid===Number(a.amount_minor)){
   const list=await provider(m,"orders/"+id+"/payments");
   const items=Array.isArray(list.items)?list.items.filter(p=>p.status==="captured"&&p.order_id===id&&p.currency==="INR"&&p.amount===Number(a.amount_minor)&&p.amount_refunded===0&&typeof p.id==="string"&&/^pay_[A-Za-z0-9]+$/.test(p.id)):[];
   if(items.length===1)return result("CAPTURED",id,items[0].id);
   return result("UNKNOWN",id);
  }
  // Orders do not expose a cancel endpoint. Never pretend a payable order is closed.
  if(cancel)throw new ConflictException("A standard Razorpay order cannot be cancelled here. Resolve the original payment with Finance.");
  if(["created","attempted"].includes(String(order.status))&&order.amount_paid===0&&order.amount_due===Number(a.amount_minor))return result("LINK_READY",id);
  return result("UNKNOWN",id);
 }catch(e){if(e instanceof ConflictException)throw e;return result("UNKNOWN",a.provider_order_id??null);}
}
export async function readMembershipProvider(a:Attempt,m:Merchant,fresh=false,cancel=false){
 checkMerchant(a,m);
 if(a.checkout_kind==="ORDER")return readStandardOrder(a,m,fresh,cancel);
 try{
  let v=fresh?await provider(m,"payment_links","POST",{amount:Number(a.amount_minor),currency:"INR",accept_partial:false,reference_id:refOf(a),description:"CareGanga Foundation membership fee",expire_by:Math.floor(a.expires_at.getTime()/1000),notify:{sms:false,email:false},reminder_enable:false,...membershipPaymentReturn(a.application_id),options:{checkout:{name:"CareGanga Foundation",theme:{color:"#00565b"}}}}):await locate(a,m);
  if(!v||!validLink(a,v))return {status:"UNKNOWN" as const,linkId:a.provider_link_id,url:null,paymentId:null,orderId:null};
  const orderId=typeof v.order_id==="string"?v.order_id:null;
  if(cancel&&v.status==="created"){await provider(m,"payment_links/"+v.id+"/cancel","POST");v=await provider(m,"payment_links/"+v.id);if(!validLink(a,v))throw unavailable();}
  if(["cancelled","expired"].includes(String(v.status))&&v.amount_paid===0)return {status:"CLOSED" as const,linkId:String(v.id),url:null,paymentId:null,orderId:null};
  if(v.status==="paid"&&v.amount_paid===Number(a.amount_minor)&&Array.isArray(v.payments)&&v.payments.length===1){
   const id=v.payments[0]?.payment_id;
   if(typeof id==="string"&&/^pay_[A-Za-z0-9]+$/.test(id)){
    const payment=await provider(m,"payments/"+id);
    if(payment.id===id&&payment.status==="captured"&&payment.currency==="INR"&&payment.amount===Number(a.amount_minor)&&payment.amount_refunded===0&&(!orderId||payment.order_id===orderId))return {status:"CAPTURED" as const,linkId:String(v.id),url:null,paymentId:id,orderId};
   }
  }
  if(v.status==="created"&&v.amount_paid===0&&safeUrl(v.short_url)&&a.expires_at.getTime()>Date.now())return {status:"LINK_READY" as const,linkId:String(v.id),url:v.short_url,paymentId:null,orderId};
  return {status:"UNKNOWN" as const,linkId:String(v.id),url:null,paymentId:null,orderId:null};
 }catch{return {status:"UNKNOWN" as const,linkId:a.provider_link_id,url:null,paymentId:null,orderId:null};}
}
export async function saveMembershipProvider(tx:PoolClient,realm:string,actor:string,id:string,a:Attempt,v:Awaited<ReturnType<typeof readMembershipProvider>>,eligible:boolean){
 const current=await latest(tx,realm,id);if(!current||current.id!==a.id)throw changed();
 if(["CAPTURED","CLOSED"].includes(current.status))return summary(current);
 // Do not let a concurrent uncertain observation replace an already usable link.
 if(current.checkout_kind==="ORDER"&&current.provider_order_id&&v.orderId&&current.provider_order_id!==v.orderId)throw changed();
 if(v.status==="UNKNOWN"&&current.status==="LINK_READY")return {...summary(current,false,false),status:"UNKNOWN" as const};
 const row=(await tx.query<Attempt>("UPDATE membership_online_attempt SET status=$3,provider_link_id=COALESCE(provider_link_id,$4),checkout_url=$5,provider_payment_id=$6,updated_by=$7,provider_order_id=COALESCE(provider_order_id,$8),updated_at=now() WHERE root_realm_id=$1 AND id=$2 RETURNING *,amount_minor::text",[realm,a.id,v.status,v.linkId,v.url,v.paymentId,actor,a.checkout_kind==="ORDER"?v.orderId:null])).rows[0];
 return summary(row,eligible,process.env.CG04_RAZORPAY_CHECKOUT==="1",v.orderId);
}
export async function membershipOnlineReview(tx:PoolClient,realm:string,actor:string,app:string,cancel=false){
 const row=await latest(tx,realm,app);
 if(!row||["CAPTURED","CLOSED"].includes(row.status))return summary(row);
 // Do not cancel a provider create while it is still in flight.
 if(row.status==="RESERVED"&&Date.now()-row.expires_at.getTime()+30*60000<30000)return summary(row);
 const m=await merchant(tx,realm);const v=await readMembershipProvider(row,m,false,cancel);
 return saveMembershipProvider(tx,realm,actor,app,row,v,false);
}
export async function assertMembershipOnlineTransition(tx:PoolClient,realm:string,app:string,kind:"REVIEW"|"FINANCE"){
 const row=await latest(tx,realm,app);if(!row||row.status==="CLOSED")return;
 if(row.status==="CAPTURED"){
  if(kind==="FINANCE")return;
  const verified=await tx.query("SELECT 1 FROM finance_membership_verified_collection WHERE root_realm_id=$1 AND application_id=$2",[realm,app]);
  if(verified.rowCount)return;
 }
 throw new ConflictException({code:"CG04_ONLINE_PENDING",message:"Resolve the original Razorpay payment first. Refresh or cancel the unpaid checkout, or verify the captured fee through Finance before continuing."});
}

/** The signed webhook is only a trigger. The provider link and captured payment
 * must still be independently read back using the pinned merchant credentials. */
export function parseMembershipWebhook(raw:Buffer|undefined,signature:string|undefined,secret:string|undefined){
 if(!secret||secret.length<16)throw unavailable();
 if(!raw||raw.length>262144||!signature||! /^[a-f0-9]{64}$/i.test(signature))throw new UnauthorizedException("Invalid payment webhook signature.");
 const expected=createHmac("sha256",secret).update(raw).digest();
 if(!timingSafeEqual(expected,Buffer.from(signature,"hex")))throw new UnauthorizedException("Invalid payment webhook signature.");
 let event:any;try{event=JSON.parse(raw.toString("utf8"));}catch{throw new BadRequestException("Invalid payment webhook.");}
 if(event?.event==="order.paid"){const o=event?.payload?.order?.entity;if(typeof o?.id!=="string"||!/^order_[A-Za-z0-9]{1,100}$/.test(o.id)||typeof o.receipt!=="string"||! /^[a-f0-9]{32}$/.test(o.receipt))return null;return {orderId:o.id,attemptId:o.receipt.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/,"$1-$2-$3-$4-$5")};}
 if(event?.event!=="payment_link.paid")return null;
 const link=event?.payload?.payment_link?.entity;
 if(typeof link?.id!=="string"||!/^plink_[A-Za-z0-9]{1,100}$/.test(link.id)||typeof link.reference_id!=="string"||! /^[a-f0-9]{32}$/.test(link.reference_id))return null;
 const attemptId=link.reference_id.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/,"$1-$2-$3-$4-$5");
 return {linkId:link.id,attemptId};
}
export async function reconcileMembershipWebhook(pool:Pool,raw:Buffer|undefined,signature:string|undefined){
 const event=parseMembershipWebhook(raw,signature,process.env.CG04_RAZORPAY_WEBHOOK_SECRET||process.env.RAZORPAY_WEBHOOK_SECRET);
 if(!event)return {received:true};
 // Lock the application before the attempt, consistent with checkout and finance.
 const transaction=async<T>(work:(tx:PoolClient)=>Promise<T>)=>{const tx=await pool.connect();try{await tx.query("BEGIN");const result=await work(tx);await tx.query("COMMIT");return result;}catch(e){await tx.query("ROLLBACK").catch(()=>{});throw e;}finally{tx.release();}};
 const isOrder="orderId" in event;const providerId=isOrder?event.orderId:event.linkId;
 const match=(await pool.query<Attempt & {created_by:string}>("SELECT *,amount_minor::text FROM membership_online_attempt WHERE id=$1 AND checkout_kind=$3 AND "+(isOrder?"(provider_order_id=$2 OR provider_order_id IS NULL)":"(provider_link_id=$2 OR provider_link_id IS NULL)"),[event.attemptId,providerId,isOrder?"ORDER":"LINK"])).rows;
 if(match.length!==1)return {received:true};
 const original=match[0];
 const load=async(tx:PoolClient)=>{
  const app=(await tx.query<{id:string;status:string;version:number;submitted_digest:string;fee:string}>("SELECT id,status,version,submitted_digest,accepted_fee_minor::text AS fee FROM membership_application WHERE root_realm_id=$1 AND id=$2 FOR UPDATE",[original.root_realm_id,original.application_id])).rows[0];
  const attempt=await latest(tx,original.root_realm_id,original.application_id);
  if(!app||!attempt||attempt.id!==original.id||(isOrder?(!!attempt.provider_order_id&&attempt.provider_order_id!==providerId):(attempt.provider_link_id!==null&&attempt.provider_link_id!==providerId)))throw changed();
  return {app,attempt};
 };
 const reserved=await transaction(async tx=>{const {app,attempt}=await load(tx);if(attempt.status==="CAPTURED")return null;
  if(attempt.status==="CLOSED"||app.status!=="SUBMITTED"||app.version!==attempt.application_version||app.submitted_digest!==attempt.source_digest||app.fee!==attempt.amount_minor)throw changed();
  return {attempt,merchant:await merchant(tx,original.root_realm_id)};
 });
 if(!reserved)return {received:true};
 const verified=await readMembershipProvider({...reserved.attempt,...(isOrder?{provider_order_id:providerId}:{provider_link_id:providerId})},reserved.merchant);
 if(verified.status!=="CAPTURED"||(isOrder?verified.orderId:verified.linkId)!==providerId)throw unavailable();
 await transaction(async tx=>{const {app,attempt}=await load(tx);if(attempt.status==="CAPTURED")return;
  if(attempt.status==="CLOSED"||app.status!=="SUBMITTED"||app.version!==attempt.application_version||app.submitted_digest!==attempt.source_digest||app.fee!==attempt.amount_minor)throw changed();
  // Keep existing applicant ownership and immutable provider event history.
  await saveMembershipProvider(tx,original.root_realm_id,original.created_by,original.application_id,attempt,verified,false);
 });
 return {received:true};
}
