import test from "node:test";
import assert from "node:assert/strict";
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
