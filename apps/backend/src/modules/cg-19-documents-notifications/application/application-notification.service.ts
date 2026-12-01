import {Inject,Injectable,Logger} from "@nestjs/common";
import type {Pool} from "pg";
import {DATABASE} from "../../../core/infrastructure/database.module";
import {RecoveryDelivery} from "../../cg-01-identity-access/infrastructure/recovery-delivery";
import {CommunicationProviders} from "../infrastructure/channel-providers";
import {MemberPackService} from "./member-pack.service";
import {VolunteerCardService} from "./volunteer-card.service";
import {applicationNotice,applicationDate,type ApplicationEvent,type ApplicationNotice} from "./application-notice-template";

type Queue={id:string;realm_id:string;case_id:string;event:ApplicationEvent;channel:"EMAIL"|"WHATSAPP";whatsapp_opt_in:boolean};
type Source={kind:"MEMBER"|"VOLUNTEER";case_status:string;application_status:string;name:string;application_number:string;plan:string;submitted_at:Date;email:string|null;mobile:string;account_active:boolean;approval_date:Date|null;amount_minor:string|null;payment_reference:string|null;payment_date:Date|null};
type Result={state:"ACCEPTED"|"UNKNOWN"|"FAILED"|"QUEUED"|"SKIPPED";providerRef?:string|null;reason:string};
const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const mobilePattern=/^\+[1-9]\d{7,14}$/;
const env=(k:string)=>process.env[k]?.trim()??"";
const cents=(s:string)=>{const x=BigInt(s);return "INR "+(x/100n).toString()+"."+String(x%100n).padStart(2,"0");};
const tracking=(kind:Source["kind"])=>{
 const root=env("CG19_APPLICATION_PUBLIC_URL");if(!root)return null;
 try{const u=new URL(root);if(u.protocol!=="https:"||u.username||u.password||u.search||u.hash||u.pathname!=="/")return null;
 return new URL(kind==="MEMBER"?"/membership/apply?track=1":"/volunteer?track=1",u).toString();}catch{return null;}
};
@Injectable()
export class ApplicationNotificationService{
 private readonly log=new Logger(ApplicationNotificationService.name);
 constructor(@Inject(DATABASE)private readonly db:Pool,private readonly smtp:RecoveryDelivery,private readonly providers:CommunicationProviders,private readonly members:MemberPackService,private readonly volunteers:VolunteerCardService){}
 private async source(q:Queue){
  return (await this.db.query<Source>(`SELECT CASE WHEN c.case_kind='MEMBER_APPLICATION' THEN 'MEMBER' ELSE 'VOLUNTEER' END AS kind,
   c.status AS case_status,COALESCE(m.status,v.status) AS application_status,c.account_name_snapshot AS name,
   COALESCE(m.application_ref,v.application_ref) AS application_number,COALESCE(t.name,'Volunteer (Free)') AS plan,c.submitted_at,
   COALESCE(m.contact_email,v.contact_email) AS email,COALESCE(m.contact_mobile,v.contact_mobile) AS mobile,a.status='ACTIVE' AS account_active,
   (SELECT max(d.created_at) FROM cg03_case_decision d WHERE d.realm_id=c.realm_id AND d.case_id=c.id AND d.action='APPROVE') AS approval_date,
   g.amount_minor::text AS amount_minor,g.provider_payment_id AS payment_reference,g.updated_at AS payment_date
   FROM cg03_case c JOIN access_realm r ON r.id=c.realm_id AND r.realm_key='FOUNDATION_ROOT'
   JOIN account a ON a.realm_id=c.realm_id AND a.id=c.proposer_id
   LEFT JOIN membership_application m ON m.root_realm_id=c.realm_id AND m.id=c.membership_application_id AND m.applicant_account_ref=c.proposer_id AND m.submitted_digest=c.membership_review_digest
   LEFT JOIN membership_tier_version t ON t.root_realm_id=m.root_realm_id AND t.id=m.tier_version_id
   LEFT JOIN volunteer_application v ON v.root_realm_id=c.realm_id AND v.id=c.volunteer_application_id AND v.applicant_account_ref=c.proposer_id AND v.submitted_digest=c.volunteer_review_digest
   LEFT JOIN membership_online_attempt g ON g.root_realm_id=m.root_realm_id AND g.application_id=m.id AND g.application_version=c.membership_application_version AND g.source_digest=c.membership_review_digest AND g.status='CAPTURED'
   WHERE c.realm_id=$1 AND c.id=$2 AND ((c.case_kind='MEMBER_APPLICATION' AND m.id IS NOT NULL) OR (c.case_kind='VOLUNTEER_APPLICATION' AND v.id IS NOT NULL))`,[q.realm_id,q.case_id])).rows[0];
 }
 private async finish(q:Queue,result:Result){
  await this.db.query("UPDATE cg19_application_notification SET state=$2,provider_ref=$3,outcome=$4,due_at=CASE WHEN $2='QUEUED' THEN now()+interval '2 minutes' ELSE due_at END WHERE id=$1 AND state='RESERVED'",[q.id,result.state,result.providerRef??null,result.reason]);
 }
 private async reserve(q:Queue){
  return (await this.db.query("UPDATE cg19_application_notification SET state='RESERVED',reserved_at=now() WHERE id=$1 AND state='QUEUED' AND due_at<=now() RETURNING id",[q.id])).rowCount===1;
 }
 private async defer(q:Queue,reason:string){
  await this.db.query("UPDATE cg19_application_notification SET due_at=now()+interval '2 minutes',outcome=$2 WHERE id=$1 AND state='QUEUED'",[q.id,reason]);
 }
 private async sendWhatsApp(q:Queue,s:Source,params:string[]):Promise<Result>{
  const campaign=env("CG19_AISENSY_"+s.kind+"_"+q.event+"_CAMPAIGN");
  try{
   const r=await fetch("https://backend.aisensy.com/campaign/t1/api/v2",{method:"POST",signal:AbortSignal.timeout(12000),headers:{"Content-Type":"application/json"},body:JSON.stringify({apiKey:env("CG19_AISENSY_API_KEY"),campaignName:campaign,destination:s.mobile,userName:s.name,source:"CareGanga application",templateParams:params})});
   if(r.status===429||r.status>=500)return {state:"UNKNOWN",reason:"Provider response uncertain"};
   if(!r.ok)return {state:"FAILED",reason:"WhatsApp provider rejected request"};
   const data=await r.json().catch(()=>null) as {success?:boolean;status?:string;messageId?:string;submitted_message_id?:string}|null;
   if(!data||data.success===false||["failed","error"].includes(String(data.status).toLowerCase()))return {state:data?"FAILED":"UNKNOWN",reason:"WhatsApp acceptance not confirmed"};
   const ref=data.messageId??data.submitted_message_id;
   return {state:"ACCEPTED",providerRef:typeof ref==="string"&&ref.length<=160?ref:null,reason:"Provider accepted; delivery not confirmed"};
  }catch{return {state:"UNKNOWN",reason:"WhatsApp request outcome uncertain"};}
 }
 private async process(q:Queue){
  const s=await this.source(q);
  const skip=async(reason:string)=>{if(await this.reserve(q))await this.finish(q,{state:"SKIPPED",reason});};
  if(!s||!s.account_active){await skip("Original application no longer current");return;}
  if(q.channel==="WHATSAPP"&&(!q.whatsapp_opt_in||!mobilePattern.test(s.mobile))){await skip("No WhatsApp consent or valid destination");return;}
  if(q.channel==="EMAIL"&&(!s.email||!emailPattern.test(s.email))){await skip("No valid applicant email");return;}
  if(q.event==="APPROVED"&&!["PENDING_OWNER","OWNER_COMPLETED"].includes(s.case_status)){await skip("Approval is no longer current");return;}
  if(q.event==="REJECTED"&&s.case_status!=="REJECTED"){await skip("Rejection is no longer current");return;}
  if(q.event==="DOCUMENTS_READY"&&s.case_status!=="OWNER_COMPLETED"){await skip("Activation is no longer current");return;}
  if(q.event==="PAYMENT_CONFIRMED"&&(!s.amount_minor||!s.payment_reference||!["SUBMITTED","PENDING_OWNER","OWNER_COMPLETED"].includes(s.case_status))){await skip("Payment is no longer confirmed");return;}
  const url=tracking(s.kind);if(!url){await this.defer(q,"Public HTTPS application URL not configured");return;}
  const provider=env("CG19_APPLICATION_EMAIL_PROVIDER")||"SMTP";
  if(q.channel==="EMAIL"&&(!(provider==="SMTP"&&this.smtp.isConfigured())&&!(provider==="SENDGRID"&&this.providers.configured("EMAIL")))){await this.defer(q,"Email provider not configured");return;}
  if(q.channel==="WHATSAPP"&&(env("CG19_APPLICATION_WHATSAPP_ENABLED")!=="1"||!env("CG19_AISENSY_API_KEY")||!env("CG19_AISENSY_"+s.kind+"_"+q.event+"_CAMPAIGN"))){await this.defer(q,"AiSensy campaign not configured");return;}
  let pack:Awaited<ReturnType<MemberPackService["notificationPack"]>>|Awaited<ReturnType<VolunteerCardService["notificationPack"]>>|null=null;
  if(q.event==="DOCUMENTS_READY"){
   try{pack=await (s.kind==="MEMBER"?this.members:this.volunteers).notificationPack(q.realm_id,q.case_id,q.channel==="EMAIL"?s.email:null);}catch{await this.defer(q,"Official document proof not ready");return;}
   if(!pack){await this.defer(q,"Waiting for all three issued PDFs");return;}
  }
  // Suppress the intermediate notice when the complete approved pack is already
  // available; the separate DOCUMENTS_READY event supplies the final approval.
  if(q.event==="APPROVED"&&s.case_status==="OWNER_COMPLETED"){
   const ready=await (s.kind==="MEMBER"?this.members:this.volunteers).notificationPack(q.realm_id,q.case_id,null).catch(()=>null);
   if(ready){await skip("Final approved document notice supersedes intermediate approval");return;}
  }
  const status=q.event==="SUBMITTED"?"Pending review":q.event==="REJECTED"?"Rejected":q.event==="APPROVED"&&s.case_status==="PENDING_OWNER"?"Pending activation":q.event==="PAYMENT_CONFIRMED"?(s.case_status==="OWNER_COMPLETED"?"Approved":s.case_status==="REJECTED"?"Rejected":s.case_status==="PENDING_OWNER"?"Pending activation":"Pending review"):"Approved";
  const attachments=pack?.attachments??[];
  if(q.event==="PAYMENT_CONFIRMED"&&q.channel==="EMAIL"&&s.email){try{const pdf=await this.members.notificationPaymentSlip(q.realm_id,q.case_id,s.email);if(pdf)attachments.push({filename:"CareGanga-Membership-Payment-Slip.pdf",content:pdf,contentType:"application/pdf"});}catch{await this.defer(q,"Verified payment slip not ready");return;}}
  // Do not finalize a document email unless the full required PDF set is present.
  if(q.channel==="EMAIL"&&(q.event==="DOCUMENTS_READY"||q.event==="PAYMENT_CONFIRMED")){
   const expected=q.event==="DOCUMENTS_READY"?3:1;
   if(attachments.length!==expected||new Set(attachments.map(f=>f.filename)).size!==expected||attachments.some(f=>f.contentType!=="application/pdf"||!f.content.length)){await this.defer(q,"Required PDF attachments unavailable");return;}
   if(attachments.reduce((n,f)=>n+f.content.length,0)>15*1024*1024){await this.defer(q,"Required PDFs exceed safe email attachment size");return;}
  }
  const safeAttachments=attachments;
  const n:ApplicationNotice={kind:s.kind,event:q.event,name:s.name,applicationNumber:s.application_number,plan:s.plan,submittedAt:s.submitted_at,trackingUrl:url,status,
   ...(pack?{memberNumber:pack.memberNumber,issueDate:applicationDate(pack.issueDate),expiryDate:pack.expiresOn?applicationDate(pack.expiresOn):"No expiry",validity:pack.expiresOn?applicationDate(pack.startsOn)+" to "+applicationDate(pack.expiresOn):"Lifetime",approvalDate:s.approval_date?applicationDate(s.approval_date):undefined}:{}),
   ...(q.event==="PAYMENT_CONFIRMED"?{amount:cents(s.amount_minor!),paymentReference:s.payment_reference!,paymentDate:s.payment_date?applicationDate(s.payment_date):undefined}:{}),
   attachments:safeAttachments.map(f=>f.filename)};
  const message=applicationNotice(n);
  if(!await this.reserve(q))return;
  let outcome:Result;
  try{
   if(q.channel==="WHATSAPP")outcome=await this.sendWhatsApp(q,s,message.templateParams);
   else if(provider==="SMTP"){
    const r=await this.smtp.send(s.email!,message.subject,message.text,{html:message.html,attachments:safeAttachments});
    outcome={state:r==="PROVIDER_ACCEPTED"?"ACCEPTED":r==="UNAVAILABLE"?"QUEUED":"UNKNOWN",reason:r==="PROVIDER_ACCEPTED"?"Provider accepted; delivery not confirmed":r==="UNAVAILABLE"?"SMTP not configured":"SMTP outcome uncertain"};
   }else{
    const r=await this.providers.send({notificationRef:q.id,attemptRef:q.id,channel:"EMAIL",purpose:"TRANSACTIONAL",to:s.email!,subject:message.subject,body:message.text,html:message.html,attachments:safeAttachments});
    outcome={state:r.state==="UNAVAILABLE"?"QUEUED":r.state,providerRef:r.providerRef,reason:"Email provider "+r.state.toLowerCase()};
   }
  }catch{outcome={state:"UNKNOWN",reason:"Provider outcome uncertain"};}
  await this.finish(q,outcome);
 }
 async tick(){
  if(env("CG19_APPLICATION_NOTIFICATIONS_ENABLED")!=="1")return;
  // A process failure after the send could mean acceptance. Never blindly resend.
  await this.db.query("UPDATE cg19_application_notification SET state='UNKNOWN',outcome='Interrupted provider outcome; inspect before retry' WHERE state='RESERVED' AND reserved_at<now()-interval '10 minutes'");
  const rows=(await this.db.query<Queue>("SELECT id,realm_id,case_id,event,channel,whatsapp_opt_in FROM cg19_application_notification WHERE state='QUEUED' AND due_at<=now() ORDER BY created_at,id LIMIT 20")).rows;
  for(const q of rows){try{await this.process(q);}catch{this.log.warn("Application notification processing failed; retained for safe recovery.");}}
 }
}
