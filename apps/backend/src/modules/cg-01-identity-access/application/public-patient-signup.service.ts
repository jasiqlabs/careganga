import {
 BadRequestException,ConflictException,HttpException,HttpStatus,Inject,Injectable,
 ServiceUnavailableException
} from "@nestjs/common";
import {createHmac} from "node:crypto";
import type {Pool} from "pg";
import {DATABASE} from "../../../core/infrastructure/database.module";
import {hashPassword} from "../domain/secret-crypto";
import {SessionService} from "./session.service";

const ID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const MOBILE=/^[6-9][0-9]{9}$/;
const EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
type Command={request_digest:string;account_id:string|null};
function secret(){
 const key=Buffer.from(process.env.IDENTITY_ENCRYPTION_KEY??"","base64");
 if(key.length!==32)throw new ServiceUnavailableException({
  code:"CG01_PUBLIC_SIGNUP_UNAVAILABLE"});
 return key;
}
const hash=(key:Buffer,s:string)=>createHmac("sha256",key).update(s).digest("hex");
function providerConfigured(){
 const sid=process.env.CG01_VERIFY_TWILIO_ACCOUNT_SID??"";
 const token=process.env.CG01_VERIFY_TWILIO_AUTH_TOKEN??"";
 const service=process.env.CG01_VERIFY_TWILIO_SERVICE_SID??"";
 const hmac=process.env.CG01_MOBILE_PROOF_HMAC_KEY??"";
 return process.env.CG01_PHONE_VERIFICATION_ENABLED==="1"&&
  /^AC[a-f0-9]{32}$/i.test(sid)&&token.length>=20&&
  /^VA[a-f0-9]{32}$/i.test(service)&&hmac.length>=32;
}
function isDevOtpFallback(){
 return process.env.NODE_ENV!=="production"&&!providerConfigured();
}
@Injectable()
export class PublicPatientSignupService{
 constructor(@Inject(DATABASE)private readonly db:Pool,private readonly sessions:SessionService){}
 /** A guest can claim their own submitted application, never an existing account.
  * The OTP is deliberately post-submission and uses the original CG01 provider.
  */
 private async volunteerClaimSource(token:string){
  const actor=await this.sessions.verifyVolunteerSession(token);
  if(!actor.volunteerGuest||actor.volunteerStaff)throw new BadRequestException({code:"CG01_PUBLIC_SIGNUP_INVALID",message:"Open your private volunteer application first."});
  const person=(await this.db.query<{mobile:string;email:string}>(`SELECT a.contact_phone AS mobile,g.claimed_email AS email
   FROM volunteer_guest_session g JOIN account a ON a.id=g.account_id AND a.realm_id=g.root_realm_id
   WHERE g.id=$1 AND g.account_id=$2 AND g.root_realm_id=$3 AND g.revoked_at IS NULL AND g.expires_at>now()
   AND a.volunteer_guest AND a.status='ACTIVE' AND EXISTS(SELECT 1 FROM volunteer_application v
    WHERE v.root_realm_id=a.realm_id AND v.applicant_account_ref=a.id AND v.submitted_at IS NOT NULL)`,
   [actor.activeSessionId,actor.accountId,actor.realmId])).rows[0];
  if(!person||!/^\+91[6-9][0-9]{9}$/.test(person.mobile)||!EMAIL.test(person.email))throw new BadRequestException({code:"CG01_PUBLIC_SIGNUP_INVALID",message:"Submit your volunteer application before setting up account access."});
  return {actor,...person,digits:person.mobile.slice(3)};
 }
 async startVolunteerClaim(token:string,remote:string){
  const source=await this.volunteerClaimSource(token);
  return this.requestCode({mobile:source.digits},remote);
 }
 async completeVolunteerClaim(token:string,raw:unknown,remote:string){
  if(!raw||typeof raw!=="object"||Array.isArray(raw)||Object.keys(raw).some(k=>!["password","code"].includes(k)))throw new BadRequestException({code:"CG01_PUBLIC_SIGNUP_INVALID"});
  const v=raw as Record<string,unknown>,password=v.password,code=v.code;
  if(typeof password!=="string"||password.length<8||Buffer.byteLength(password,"utf8")>1024||typeof code!=="string"||!/^\d{4,10}$/.test(code))throw new BadRequestException({code:"CG01_PUBLIC_SIGNUP_INVALID",message:"Enter the received code and a password of at least 8 characters."});
  const {actor,mobile,digits,email}=await this.volunteerClaimSource(token);
  await this.attempt(remote,digits,secret(),"finish");
  const check=await this.provider("VerificationCheck",new URLSearchParams({To:mobile,Code:code}));
  if(check!=="approved")throw new BadRequestException({code:"CG01_PUBLIC_SIGNUP_CODE_INVALID",message:"The verification code is incorrect or expired."});
  const passwordHash=await hashPassword(password),tx=await this.db.connect();
  try{
   await tx.query("BEGIN");
   await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",["CG01:PATIENT_SHARED_CONTACT:"+digits]);
   const own=(await tx.query(`SELECT 1 FROM volunteer_guest_session g JOIN account a ON a.id=g.account_id AND a.realm_id=g.root_realm_id
    WHERE g.id=$1 AND g.account_id=$2 AND g.root_realm_id=$3 AND g.revoked_at IS NULL AND g.expires_at>now()
    AND a.volunteer_guest AND a.status='ACTIVE' AND a.contact_phone=$4 AND g.claimed_email=$5
    AND EXISTS(SELECT 1 FROM volunteer_application v WHERE v.root_realm_id=a.realm_id AND v.applicant_account_ref=a.id AND v.submitted_at IS NOT NULL)
    FOR UPDATE OF g,a`,[actor.activeSessionId,actor.accountId,actor.realmId,mobile,email])).rowCount;
   if(!own)throw new ConflictException({code:"CG01_PUBLIC_SIGNUP_CONFLICT",message:"Your volunteer application session changed. Contact the Foundation."});
   // Never attach to or overwrite an existing identity on a matching phone/email.
   if((await tx.query("SELECT 1 FROM account WHERE normalized_mobile=$1 OR normalized_email=$2 LIMIT 1",[digits,email])).rowCount)
    throw new ConflictException({code:"CG01_PUBLIC_SIGNUP_EXISTS",message:"An existing account uses this contact. Contact the Foundation for secure application linkage."});
   const role=(await tx.query<{id:string}>(`SELECT r.id FROM role r WHERE r.realm_id=$1 AND r.normalized_name='careganga community applicant'
     AND r.active AND NOT r.is_protected AND NOT EXISTS(SELECT 1 FROM role_grant g WHERE g.role_id=r.id) FOR SHARE OF r`,[actor.realmId])).rows[0];
   if(!role)throw new ServiceUnavailableException({code:"CG01_PUBLIC_SIGNUP_UNAVAILABLE"});
   // Changing login identifiers resets mobile proof via CG01's trigger; set verified proof only after the provider confirmed ownership.
   await tx.query("UPDATE account SET volunteer_guest=false,normalized_mobile=$3,normalized_email=$4,updated_at=now() WHERE id=$1 AND realm_id=$2",[actor.accountId,actor.realmId,digits,email]);
   await tx.query("UPDATE account SET contact_phone_verified_at=now(),updated_at=now() WHERE id=$1 AND realm_id=$2 AND contact_phone=$3",[actor.accountId,actor.realmId,mobile]);
   await tx.query("INSERT INTO identity_credential(account_id,password_hash) VALUES($1,$2)",[actor.accountId,passwordHash]);
   await tx.query("INSERT INTO account_role(account_id,role_id,realm_id) VALUES($1,$2,$3)",[actor.accountId,role.id,actor.realmId]);
   await tx.query("UPDATE volunteer_guest_session SET revoked_at=now() WHERE id=$1 AND account_id=$2",[actor.activeSessionId,actor.accountId]);
   await tx.query("COMMIT");
   return {status:"ACCOUNT_CREATED" as const,nextStep:"SIGN_IN_TO_VIEW_APPLICATION" as const};
  }catch(e){await tx.query("ROLLBACK").catch(()=>{});if(e&&typeof e==="object"&&"code" in e&&e.code==="23505")throw new ConflictException({code:"CG01_PUBLIC_SIGNUP_EXISTS",message:"An existing account uses this contact. Contact the Foundation."});throw e;}finally{tx.release();}
 }
 private async provider(path:"Verifications"|"VerificationCheck",form:URLSearchParams){
  if(!providerConfigured()){
   if(isDevOtpFallback()){
    const to=form.get("To")??"";
    if(path==="Verifications"){
     console.info(`[DEV OTP] Verification code for ${to}: 123456`);
     return "pending";
    }
    const code=form.get("Code")??"";
    if(code==="123456")return "approved";
    throw new BadRequestException({code:"CG01_PUBLIC_SIGNUP_CODE_INVALID"});
   }
   throw new ServiceUnavailableException({code:"CG01_PUBLIC_SIGNUP_UNAVAILABLE"});
  }
  const sid=process.env.CG01_VERIFY_TWILIO_ACCOUNT_SID!;
  const token=process.env.CG01_VERIFY_TWILIO_AUTH_TOKEN!;
  const service=process.env.CG01_VERIFY_TWILIO_SERVICE_SID!;
  let response:Response;
  try{
   response=await fetch(
    "https://verify.twilio.com/v2/Services/"+service+"/"+path,{
     method:"POST",signal:AbortSignal.timeout(12000),
     headers:{"Authorization":"Basic "+Buffer.from(sid+":"+token).toString("base64"),
      "Content-Type":"application/x-www-form-urlencoded"},
     body:form.toString()
    });
  }catch{throw new ServiceUnavailableException({code:"CG01_PUBLIC_SIGNUP_UNAVAILABLE"});}
  if(response.status===429)
   throw new HttpException({code:"CG01_PUBLIC_SIGNUP_LIMIT"},HttpStatus.TOO_MANY_REQUESTS);
  if(!response.ok){
   if(path==="VerificationCheck"&&[400,404].includes(response.status))
    throw new BadRequestException({code:"CG01_PUBLIC_SIGNUP_CODE_INVALID"});
   throw new ServiceUnavailableException({code:"CG01_PUBLIC_SIGNUP_UNAVAILABLE"});
  }
  const data:unknown=await response.json().catch(()=>null);
  if(!data||typeof data!=="object"||!("status" in data)||
   typeof data.status!=="string")
   throw new ServiceUnavailableException({code:"CG01_PUBLIC_SIGNUP_UNAVAILABLE"});
  return data.status;
 }
 async requestCode(raw:unknown,remote:string){
  if(!raw||typeof raw!=="object"||Array.isArray(raw)||
   Object.keys(raw).length!==1||!("mobile" in raw)||
   typeof raw.mobile!=="string"||!MOBILE.test(raw.mobile.trim()))
   throw new BadRequestException({code:"CG01_PUBLIC_SIGNUP_INVALID"});
  const mobile=raw.mobile.trim(),key=secret();
  await this.attempt(remote,mobile,key,"start");
  const form=new URLSearchParams({To:"+91"+mobile,Channel:"sms"});
  const status=await this.provider("Verifications",form);
  if(status!=="pending"&&status!=="approved")
   throw new ServiceUnavailableException({code:"CG01_PUBLIC_SIGNUP_UNAVAILABLE"});
  if(isDevOtpFallback()){
   return {status:"CODE_REQUESTED_UNCONFIRMED_DELIVERY" as const,
    message:"Development mode: use test verification code 123456.",
    devOtpHint:"123456"};
  }
  return {status:"CODE_REQUESTED_UNCONFIRMED_DELIVERY" as const,
   message:"A code was requested for the provided mobile. Delivery may be delayed."};
 }
 private async attempt(remote:string,mobile:string,key:Buffer,mode:"start"|"finish"){
  // Do not trust a body/header-supplied address. The controller supplies the
  // same transport-derived request.ip used in the original CG01 login.
  const buckets=[
   {label:"public-patient-"+mode+"-network",value:remote,
    limit:mode==="start"?12:24,window:900},
   {label:"public-patient-"+mode+"-mobile",value:mobile,
    limit:mode==="start"?5:10,window:86400}
  ];
  for(const b of buckets){
   const result=await this.db.query<{attempt_count:number}>(
    "INSERT INTO auth_login_attempt(key_digest,window_started_at,attempt_count) "+
    "VALUES($1,now(),1) ON CONFLICT(key_digest) DO UPDATE SET "+
    "attempt_count=CASE WHEN auth_login_attempt.window_started_at<"+
    "now()-make_interval(secs=>$2) THEN 1 ELSE "+
    "LEAST(auth_login_attempt.attempt_count+1,2147483647) END,"+
    "window_started_at=CASE WHEN auth_login_attempt.window_started_at<"+
    "now()-make_interval(secs=>$2) THEN now() "+
    "ELSE auth_login_attempt.window_started_at END RETURNING attempt_count",
    [hash(key,b.label+":"+b.value),b.window]);
   if((result.rows[0]?.attempt_count??b.limit+1)>b.limit)
    throw new HttpException({code:"CG01_PUBLIC_SIGNUP_LIMIT"},HttpStatus.TOO_MANY_REQUESTS);
  }
 }
 async register(raw:unknown,remote:string,audience:"PATIENT"|"COMMUNITY"="PATIENT"){
  if(!raw||typeof raw!=="object"||Array.isArray(raw))
   throw new BadRequestException({code:"CG01_PUBLIC_SIGNUP_INVALID"});
  const v=raw as Record<string,unknown>;
  if(Object.keys(v).some(k=>![
   "requestKey","firstName","lastName","mobile","email","password","code"].includes(k)))
   throw new BadRequestException({code:"CG01_PUBLIC_SIGNUP_INVALID"});
  const requestKey=v.requestKey,firstName=v.firstName,lastName=v.lastName,
   mobile=v.mobile,email=v.email,password=v.password,code=v.code;
  if(typeof requestKey!=="string"||!ID.test(requestKey)||
   typeof firstName!=="string"||firstName.trim().length<2||
   firstName.trim().length>100||/[\u0000-\u001f\u007f<>]/.test(firstName)||
   typeof lastName!=="string"||lastName.trim().length<1||
   lastName.trim().length>100||/[\u0000-\u001f\u007f<>]/.test(lastName)||
   typeof mobile!=="string"||!MOBILE.test(mobile.trim())||
   email!==undefined&&email!==null&&email!==""&&
    (typeof email!=="string"||!EMAIL.test(email.trim())||email.length>254)||
   typeof code!=="string"||!/^[0-9]{4,10}$/.test(code)||
   typeof password!=="string"||password.length<8||
   Buffer.byteLength(password,"utf8")>1024)
   throw new BadRequestException({code:"CG01_PUBLIC_SIGNUP_INVALID"});
  const safeFirst=firstName.trim().replace(/\s+/g," "),
   safeLast=lastName.trim().replace(/\s+/g," ");
  const normalizedEmail=typeof email==="string"&&email.trim()?
   email.trim().toLowerCase():null;
  const digits=mobile.trim(),key=secret();
  if(!providerConfigured()&&!isDevOtpFallback())
   throw new ServiceUnavailableException({code:"CG01_PUBLIC_SIGNUP_UNAVAILABLE"});
  await this.attempt(remote,digits,key,"finish");
  const signature=hash(key,JSON.stringify({safeFirst,safeLast,digits,
   normalizedEmail,password,code,...(audience==="COMMUNITY"?{audience}: {})}));
  // Keep external SMS verification and password hashing OUTSIDE PostgreSQL
  // transactions; recheck the idempotency key under a row lock before insert.
  const realm=await this.db.query<{id:string}>(
   "SELECT id FROM access_realm WHERE realm_key='FOUNDATION_ROOT'");
  if(!realm.rows[0])throw new ServiceUnavailableException({
   code:"CG01_PUBLIC_SIGNUP_UNAVAILABLE"});
  const root=realm.rows[0].id;
  const replay=await this.db.query<Command>(
   "SELECT request_digest,account_id FROM cg01_public_patient_signup_command "+
   "WHERE root_realm_id=$1 AND request_key=$2",
   [root,requestKey]);
  if(replay.rows[0]){
   if(replay.rows[0].request_digest!==signature)
    throw new ConflictException({code:"CG01_PUBLIC_SIGNUP_CONFLICT"});
   if(replay.rows[0].account_id)
    return {status:"ACCOUNT_CREATED" as const,
     nextStep:audience==="COMMUNITY"?"SIGN_IN_THEN_START_APPLICATION" as const:"SIGN_IN_THEN_CREATE_PATIENT_PROFILE" as const};
  }
  const check=await this.provider("VerificationCheck",
   new URLSearchParams({To:"+91"+digits,Code:code}));
  if(check!=="approved")
   throw new BadRequestException({code:"CG01_PUBLIC_SIGNUP_CODE_INVALID"});
  const passwordHash=await hashPassword(password);
  const tx=await this.db.connect();let open=false;
  try{
   await tx.query("BEGIN");open=true;
   await tx.query(
    "INSERT INTO cg01_public_patient_signup_command(root_realm_id,request_key,request_digest) "+
    "VALUES($1,$2,$3) ON CONFLICT(root_realm_id,request_key) DO NOTHING",
    [root,requestKey,signature]);
   const cmd=await tx.query<Command>(
    "SELECT request_digest,account_id FROM cg01_public_patient_signup_command "+
    "WHERE root_realm_id=$1 AND request_key=$2 FOR UPDATE",
    [root,requestKey]);
   const saved=cmd.rows[0];
   if(!saved||saved.request_digest!==signature)
    throw new ConflictException({code:"CG01_PUBLIC_SIGNUP_CONFLICT"});
   if(saved.account_id){
    await tx.query("COMMIT");open=false;
    return {status:"ACCOUNT_CREATED" as const,
     nextStep:audience==="COMMUNITY"?"SIGN_IN_THEN_START_APPLICATION" as const:"SIGN_IN_THEN_CREATE_PATIENT_PROFILE" as const};
   }
   const role=await tx.query<{id:string}>(
    "SELECT r.id FROM role r WHERE r.realm_id=$1 "+
    "AND r.normalized_name=$2 AND r.active AND NOT r.is_protected "+
    "AND NOT EXISTS(SELECT 1 FROM role_grant g WHERE g.role_id=r.id) "+
    "FOR SHARE OF r",[root,audience==="COMMUNITY"?"careganga community applicant":"careganga patient"]);
   if(!role.rows[0])throw new ServiceUnavailableException({
    code:"CG01_PUBLIC_SIGNUP_UNAVAILABLE"});
   // Verified SMS controls a CONTACT, not a unique human. Keep the
   // historic first account's mobile login unchanged. A different person
   // using the same household phone signs in with their own unique email;
   // their account must still pass independent CG15 patient identity proof.
   // Serialize new patient signups for this phone across app instances.
   // Password hashing and the SMS provider call remain outside the lock.
   await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",
    ["CG01:PATIENT_SHARED_CONTACT:"+digits]);
   const alreadyLogin=await tx.query<{id:string}>(
    "SELECT id FROM account WHERE normalized_mobile=$1 LIMIT 1",
    [digits]);
   const emailOnly=Boolean(alreadyLogin.rows[0]);
   if(emailOnly&&!normalizedEmail)
    throw new ConflictException({code:"CG01_PUBLIC_SIGNUP_EXISTS",
     message:"For a shared family phone, provide your own email address and use it to sign in."});
   const newAccount=await tx.query<{id:string}>(
    "INSERT INTO account(realm_id,display_name,normalized_mobile,"+
    "normalized_email,contact_phone,contact_phone_verified_at,status) "+
    "VALUES($1,$2,$3,$4,$5,now(),'ACTIVE') RETURNING id",
    [root,safeFirst+" "+safeLast,emailOnly?null:digits,normalizedEmail,
     "+91"+digits]);
   const id=newAccount.rows[0].id;
   await tx.query(
    "INSERT INTO identity_credential(account_id,password_hash) VALUES($1,$2)",
    [id,passwordHash]);
   await tx.query(
    "INSERT INTO account_role(account_id,role_id,realm_id) VALUES($1,$2,$3)",
    [id,role.rows[0].id,root]);
   await tx.query(
    "UPDATE cg01_public_patient_signup_command SET account_id=$3 "+
    "WHERE root_realm_id=$1 AND request_key=$2",[root,requestKey,id]);
   await tx.query("COMMIT");open=false;
   return {status:"ACCOUNT_CREATED" as const,
    nextStep:audience==="COMMUNITY"?"SIGN_IN_THEN_START_APPLICATION" as const:"SIGN_IN_THEN_CREATE_PATIENT_PROFILE" as const};
  }catch(error){
   if(open)try{await tx.query("ROLLBACK");}catch{}
   if(error&&typeof error==="object"&&"code" in error&&error.code==="23505")
    throw new ConflictException({code:"CG01_PUBLIC_SIGNUP_EXISTS"});
   throw error;
  }finally{tx.release();}
 }
}
