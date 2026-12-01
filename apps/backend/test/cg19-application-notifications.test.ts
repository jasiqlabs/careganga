import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {applicationNotice,type ApplicationNotice} from "../src/modules/cg-19-documents-notifications/application/application-notice-template";
import {ApplicationNotificationService} from "../src/modules/cg-19-documents-notifications/application/application-notification.service";
import type {Pool} from "pg";
import type {RecoveryDelivery} from "../src/modules/cg-01-identity-access/infrastructure/recovery-delivery";
import type {CommunicationProviders} from "../src/modules/cg-19-documents-notifications/infrastructure/channel-providers";
import type {MemberPackService} from "../src/modules/cg-19-documents-notifications/application/member-pack.service";
import type {VolunteerCardService} from "../src/modules/cg-19-documents-notifications/application/volunteer-card.service";
const base:ApplicationNotice={kind:"MEMBER",event:"SUBMITTED",name:"<Test & Applicant>",applicationNumber:"CG/MAPP/2026/1",plan:"Care Start",submittedAt:new Date("2026-11-30T00:00:00Z"),trackingUrl:"https://example.org/membership/apply",status:"Pending review"};
test("reference templates escape applicant data and include event details for both application types",()=>{
 for(const kind of ["MEMBER","VOLUNTEER"] as const)for(const event of ["SUBMITTED","APPROVED","REJECTED","DOCUMENTS_READY"] as const){
  const value=applicationNotice({...base,kind,event,status:event==="REJECTED"?"Rejected":event==="SUBMITTED"?"Pending review":"Approved"});
  assert.ok(value.subject.includes(base.applicationNumber));
  assert.ok(value.text.includes(base.trackingUrl));
  assert.ok(value.html.includes("&lt;Test &amp; Applicant&gt;"));
  assert.ok(!value.html.includes(base.name));
  assert.equal(value.templateParams.length,event==="DOCUMENTS_READY"?10:7);
  if(event==="REJECTED")assert.ok(value.html.includes("#811e20"));
 }
});
test("payment and approval templates never claim missing attachments",()=>{
 const paid=applicationNotice({...base,event:"PAYMENT_CONFIRMED",amount:"INR 1.00",paymentReference:"pay_test"});
 assert.match(paid.text,/download the payment slip/i);assert.doesNotMatch(paid.text,/Attached documents:/);
 const ready=applicationNotice({...base,event:"DOCUMENTS_READY",status:"Approved",attachments:["card.pdf","welcome.pdf","certificate.pdf"]});
 assert.match(ready.text,/Attached documents: card.pdf, welcome.pdf, certificate.pdf/);
});
test("queue accepts a message once and preserves unknown provider outcomes",async()=>{
 const keys=["CG19_APPLICATION_NOTIFICATIONS_ENABLED","CG19_APPLICATION_EMAIL_PROVIDER","CG19_APPLICATION_PUBLIC_URL"];
 const prior=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 Object.assign(process.env,{CG19_APPLICATION_NOTIFICATIONS_ENABLED:"1",CG19_APPLICATION_EMAIL_PROVIDER:"SMTP",CG19_APPLICATION_PUBLIC_URL:"https://example.org"});
 try{
  let state="QUEUED",sends=0;
  const q={id:"queue",realm_id:"realm",case_id:"case",event:"SUBMITTED",channel:"EMAIL",whatsapp_opt_in:false};
  const row={kind:"MEMBER",case_status:"SUBMITTED",application_status:"SUBMITTED",name:"Test",application_number:"CG/MAPP/2026/1",plan:"Care Start",submitted_at:new Date("2026-11-30"),email:"test@example.org",mobile:"+919000000000",account_active:true};
  const db={query:async(sql:string,params?:unknown[])=>{
   if(sql.startsWith("UPDATE")&&sql.includes("Interrupted provider"))return {rows:[],rowCount:0};
   if(sql.startsWith("SELECT id,realm_id"))return {rows:state==="QUEUED"?[q]:[]};
   if(sql.startsWith("SELECT CASE"))return {rows:[row]};
   if(sql.includes("SET state='RESERVED'")){if(state!=="QUEUED")return {rowCount:0};state="RESERVED";return {rowCount:1};}
   if(sql.includes("SET state=$2")){state=String(params?.[1]);return {rowCount:1};}
   throw Error("Unexpected query");
  }};
  const smtp={isConfigured:()=>true,send:async()=>{sends++;return "UNKNOWN";}};
  const service=new ApplicationNotificationService(db as unknown as Pool,smtp as unknown as RecoveryDelivery,{} as CommunicationProviders,{} as MemberPackService,{} as VolunteerCardService);
  await service.tick();await service.tick();assert.equal(sends,1);assert.equal(state,"UNKNOWN");
 }finally{for(const k of keys){if(prior[k]===undefined)delete process.env[k];else process.env[k]=prior[k];}}
});

test("WhatsApp AiSensy delivery handles opt-in, acceptance, rejection and uncertain network outcomes",async()=>{
 const keys=["CG19_APPLICATION_NOTIFICATIONS_ENABLED","CG19_APPLICATION_WHATSAPP_ENABLED","CG19_APPLICATION_PUBLIC_URL","CG19_AISENSY_API_KEY","CG19_AISENSY_VOLUNTEER_SUBMITTED_CAMPAIGN"];
 const prior=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 const origFetch=globalThis.fetch;
 Object.assign(process.env,{CG19_APPLICATION_NOTIFICATIONS_ENABLED:"1",CG19_APPLICATION_WHATSAPP_ENABLED:"1",CG19_APPLICATION_PUBLIC_URL:"https://example.org",CG19_AISENSY_API_KEY:"test-key",CG19_AISENSY_VOLUNTEER_SUBMITTED_CAMPAIGN:"vol_submitted"});
 try{
  const scenarios=[
   {optIn:false,fetchResult:null,expected:"SKIPPED"},
   {optIn:true,fetchResult:()=>new Response(JSON.stringify({success:true,submitted_message_id:"msg_123"}),{status:200}),expected:"ACCEPTED",ref:"msg_123"},
   {optIn:true,fetchResult:()=>new Response(JSON.stringify({success:false,status:"failed"}),{status:200}),expected:"FAILED"},
   {optIn:true,fetchResult:()=>new Response("err",{status:503}),expected:"UNKNOWN"}
  ];
  for(const sc of scenarios){
   let state="QUEUED",ref:string|null=null;
   const q={id:"q1",realm_id:"realm",case_id:"case",event:"SUBMITTED",channel:"WHATSAPP",whatsapp_opt_in:sc.optIn};
   const row={kind:"VOLUNTEER",case_status:"SUBMITTED",application_status:"SUBMITTED",name:"Asha",application_number:"CG/VAPP/2026/1",plan:"Volunteer (Free)",submitted_at:new Date("2026-11-30"),email:"asha@example.org",mobile:"+919876543210",account_active:true};
   const db={query:async(sql:string,params?:unknown[])=>{
    if(sql.startsWith("UPDATE")&&sql.includes("Interrupted provider"))return {rows:[],rowCount:0};
    if(sql.startsWith("SELECT id,realm_id"))return {rows:state==="QUEUED"?[q]:[]};
    if(sql.startsWith("SELECT CASE"))return {rows:[row]};
    if(sql.includes("SET state='RESERVED'")){state="RESERVED";return {rowCount:1};}
    if(sql.includes("SET state=$2")){state=String(params?.[1]);ref=(params?.[2] as string|null)??null;return {rowCount:1};}
    throw Error("Unexpected query");
   }};
   globalThis.fetch=(async()=>sc.fetchResult!()) as typeof fetch;
   const service=new ApplicationNotificationService(db as unknown as Pool,{} as RecoveryDelivery,{} as CommunicationProviders,{} as MemberPackService,{} as VolunteerCardService);
   await service.tick();
   assert.equal(state,sc.expected);
   if(sc.ref)assert.equal(ref,sc.ref);
  }
 }finally{
  globalThis.fetch=origFetch;
  for(const k of keys){if(prior[k]===undefined)delete process.env[k];else process.env[k]=prior[k];}
 }
});

test("payment slip and approved document attachments, intermediate suppression, and non-current payment skipping",async()=>{
 const keys=["CG19_APPLICATION_NOTIFICATIONS_ENABLED","CG19_APPLICATION_EMAIL_PROVIDER","CG19_APPLICATION_PUBLIC_URL"];
 const prior=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 Object.assign(process.env,{CG19_APPLICATION_NOTIFICATIONS_ENABLED:"1",CG19_APPLICATION_EMAIL_PROVIDER:"SMTP",CG19_APPLICATION_PUBLIC_URL:"https://example.org"});
 try{
  const runCase=async(event:"PAYMENT_CONFIRMED"|"APPROVED"|"DOCUMENTS_READY",caseStatus:string,kind:"MEMBER"|"VOLUNTEER"="MEMBER",missing=false)=>{
   let state="QUEUED",sentAttachments:string[]=[];
   const q={id:"q2",realm_id:"realm",case_id:"case",event,channel:"EMAIL",whatsapp_opt_in:false};
   const row={kind,case_status:caseStatus,application_status:caseStatus==="OWNER_COMPLETED"?"APPROVED":caseStatus,name:"Member",application_number:"CG/MAPP/2026/2",plan:"Annual",submitted_at:new Date("2026-11-30"),email:"member@example.org",mobile:"+919876543210",account_active:true,approval_date:new Date("2026-11-30"),amount_minor:"50000",payment_reference:"pay_abc",payment_date:new Date("2026-11-30")};
   const db={query:async(sql:string,params?:unknown[])=>{
    if(sql.startsWith("UPDATE")&&sql.includes("Interrupted provider"))return {rows:[],rowCount:0};
    if(sql.startsWith("SELECT id,realm_id"))return {rows:state==="QUEUED"?[q]:[]};
    if(sql.startsWith("SELECT CASE"))return {rows:[row]};
    if(sql.includes("SET state='RESERVED'")){state="RESERVED";return {rowCount:1};}
    if(sql.includes("SET state=$2")){state=String(params?.[1]);return {rowCount:1};}
    if(sql.includes("SET due_at="))return {rowCount:1};
    throw Error("Unexpected query");
   }};
   const smtp={isConfigured:()=>true,send:async(_to:string,_sub:string,_txt:string,opts?:{attachments?:{filename:string}[]})=>{sentAttachments=(opts?.attachments??[]).map(a=>a.filename);return "PROVIDER_ACCEPTED" as const;}};
   const members={
    notificationPaymentSlip:async()=>missing?null:Buffer.from("%PDF-1.4"),
    notificationPack:async()=>({memberNumber:"CG/MEM/2026/1",issueDate:new Date("2026-11-30"),startsOn:"2026-11-30",expiresOn:"2027-11-30",attachments:missing?[]:[{filename:"CareGanga-Membership-card.pdf",content:Buffer.from("%PDF"),contentType:"application/pdf"},{filename:"CareGanga-Membership-certificate.pdf",content:Buffer.from("%PDF"),contentType:"application/pdf"},{filename:"CareGanga-Membership-welcome.pdf",content:Buffer.from("%PDF"),contentType:"application/pdf"}]})
   };
   const service=new ApplicationNotificationService(db as unknown as Pool,smtp as unknown as RecoveryDelivery,{} as CommunicationProviders,members as unknown as MemberPackService,members as unknown as VolunteerCardService);
   await service.tick();
   return {state,sentAttachments};
  };
  assert.deepEqual(await runCase("PAYMENT_CONFIRMED","SUBMITTED"),{state:"ACCEPTED",sentAttachments:["CareGanga-Membership-Payment-Slip.pdf"]});
  assert.deepEqual(await runCase("PAYMENT_CONFIRMED","RETURNED"),{state:"SKIPPED",sentAttachments:[]});
  assert.deepEqual(await runCase("APPROVED","OWNER_COMPLETED"),{state:"SKIPPED",sentAttachments:[]});
  assert.deepEqual(await runCase("DOCUMENTS_READY","OWNER_COMPLETED"),{state:"ACCEPTED",sentAttachments:["CareGanga-Membership-card.pdf","CareGanga-Membership-certificate.pdf","CareGanga-Membership-welcome.pdf"]});
  assert.equal((await runCase("DOCUMENTS_READY","OWNER_COMPLETED","VOLUNTEER")).sentAttachments.length,3);
  assert.deepEqual(await runCase("DOCUMENTS_READY","OWNER_COMPLETED","VOLUNTEER",true),{state:"QUEUED",sentAttachments:[]});
  assert.deepEqual(await runCase("PAYMENT_CONFIRMED","SUBMITTED","MEMBER",true),{state:"QUEUED",sentAttachments:[]});
 }finally{for(const k of keys){if(prior[k]===undefined)delete process.env[k];else process.env[k]=prior[k];}}
});

test("guest volunteers remain eligible for issued packs and notifications",()=>{
 const volunteerCard=readFileSync(resolve(__dirname,"../src/modules/cg-19-documents-notifications/application/volunteer-card.service.ts"),"utf8");
 assert.match(volunteerCard,/actor\.volunteer_guest/);
 assert.match(volunteerCard,/volunteer_guest_session/);
});

test("application attachment delivery binds recipient to immutable submitted snapshot",()=>{
 for(const file of ["member-pack.service.ts","volunteer-card.service.ts"]){
  const source=readFileSync(resolve(__dirname,"../src/modules/cg-19-documents-notifications/application/"+file),"utf8");
  const fn=source.slice(source.indexOf("async notificationPack("),source.indexOf(" async download(",source.indexOf("async notificationPack(")));
  assert.match(fn,/source_snapshot->'record'->>'contact_email'/);
  assert.match(fn,/a.email_verified_at IS NULL OR/);
  assert.match(fn,/if\(email&&!first.row.recipient_matches\)/);
  assert.match(fn,/after\?\.row.recipient_matches/);
 }
});
