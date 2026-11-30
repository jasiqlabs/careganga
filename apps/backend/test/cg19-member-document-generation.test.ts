import test from "node:test";
import assert from "node:assert/strict";
import {PDFDocument} from "pdf-lib";
import sharp from "sharp";
import {renderMemberPackDocument,renderMembershipPaymentSlip} from "../src/modules/cg-19-documents-notifications/application/member-pack-renderer";
import {MemberPackDueWorker} from "../src/modules/cg-19-documents-notifications/infrastructure/member-pack-due.worker";
import type {MemberPackService} from "../src/modules/cg-19-documents-notifications/application/member-pack.service";
const source={memberNumber:"TEST-MEMBER",name:"Test Member",plan:"Test Annual",category:"ANNUAL",branch:"Test Branch",startsOn:"2026-11-30",expiresOn:"2027-11-30",feeMinor:"100",currency:"INR" as const,mobile:"0000000000",state:"Test State",district:"Test District",block:"Test Block"};
test("all three official document types render with verified portrait inputs and pinned metadata",async()=>{
 const image=await sharp({create:{width:64,height:64,channels:3,background:"#ffffff"}}).png().toBuffer();
 const portrait=await sharp({create:{width:120,height:160,channels:3,background:"#aaccff"}}).webp().toBuffer();
 const asset={bytes:image,mime:"image/png"};
 const brand={displayName:"Test Foundation",signatoryName:"Test Signatory",logo:asset,seal:asset,signature:asset};
 for(const referenceLayout of [undefined,true,"CLIENT_V2","CLIENT_V3"] as const)for(const kind of ["CARD","CERTIFICATE","WELCOME"] as const){
  const bytes=await renderMemberPackDocument({kind,referenceLayout,source,brand,portrait:{bytes:portrait,mime:"image/webp"},token:"CGV-"+"A".repeat(24),packRef:"test-pack",sourceDigest:"b".repeat(64),issueRevision:1,createdAt:new Date("2026-11-30T00:00:00Z")});
  const pdf=await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(),1);assert.equal(pdf.getSubject(),"CG19-MEMBER:test-pack:"+"b".repeat(64)+":"+kind);
  assert.ok(bytes.length>100);
  const {width,height}=pdf.getPage(0).getSize();assert.equal(width>height,kind!=="WELCOME");
 }
});
test("confirmed payment acknowledgement renders before approved branding exists",async()=>{
 const bytes=await renderMembershipPaymentSlip({applicationNumber:"TEST-APP",name:"Test Member",address:"Test address",mobile:"0000000000",email:null,plan:"Test Annual",feeMinor:"100",paymentDate:"2026-11-30",bankReference:"pay_test",paymentMode:"RAZORPAY",legalName:"",officialContact:"",postalAddress:"",registrationRef:null,registrationAuthority:null},{displayName:"Test Foundation"});
 assert.ok((await PDFDocument.load(bytes)).getPageCount()>=1);
});
test("automatic worker uses only committed eligible candidates and does not overlap sweeps",async()=>{
 const c={realmId:"realm",accountId:"account",memberId:"member",termId:"term"};
 let scans=0,issued=0;
 const mock={automaticCandidates:async()=>{scans++;return [c];},autoIssueActivated:async(...args:string[])=>{assert.deepEqual(args,[c.realmId,c.accountId,c.memberId,c.termId]);issued++;return {status:"ISSUED"};}};
 const worker=new MemberPackDueWorker(mock as unknown as MemberPackService);
 await Promise.all([worker.tick(),worker.tick()]);
 assert.equal(scans,1);assert.equal(issued,1);worker.onModuleDestroy();await worker.tick();assert.equal(scans,1);
});
test("automatic worker backs off a temporarily unconfirmed issuance",async()=>{
 const c={realmId:"realm",accountId:"account",memberId:"member",termId:"term"};let attempts=0;
 const mock={automaticCandidates:async()=>[c],autoIssueActivated:async()=>{attempts++;throw Error("temporary storage failure");}};
 const worker=new MemberPackDueWorker(mock as unknown as MemberPackService);
 await worker.tick();await worker.tick();assert.equal(attempts,1);worker.onModuleDestroy();
});
