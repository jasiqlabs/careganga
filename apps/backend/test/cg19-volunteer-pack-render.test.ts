import {test} from "node:test";
import assert from "node:assert/strict";
import {PDFDocument} from "pdf-lib";
import sharp from "sharp";
import {renderVolunteerPackDocument,volunteerValidity} from "../src/modules/cg-19-documents-notifications/application/volunteer-card-renderer";
import {renderMemberPackDocument} from "../src/modules/cg-19-documents-notifications/application/member-pack-renderer";
test("One-year validity respects India date and leap-day renewal",()=>{
 assert.equal(volunteerValidity(new Date("2026-11-29T20:00:00Z")),"2027-11-30");
 assert.equal(volunteerValidity(new Date("2024-02-29T10:00:00Z")),"2025-02-28");
});
test("Actual PDF rendering: all three volunteer documents and unchanged member metadata",async()=>{
 const bytes=await sharp({create:{width:64,height:64,channels:3,background:"#24688a"}}).png().toBuffer();
 const asset={bytes,mime:"image/png"},brand={displayName:"Test Foundation",signatoryName:"Test signatory",logo:asset,signature:asset,seal:asset};
 const createdAt=new Date("2026-11-30T10:00:00Z"),code="CGV-0123456789ABCDEF01234567",cardRef="11111111-1111-4111-8111-111111111111",sourceDigest="a".repeat(64);
 const source={volunteerNumber:"TEST/VOL/2026/001",name:"Test Volunteer",branch:null,department:"Community",joinedOn:"2026-11-30",layoutVersion:3 as const,mobile:"+919999999999",state:"Delhi",district:"New Delhi",block:null};
 for(const layoutVersion of [2,3,4] as const)for(const kind of ["CARD","CERTIFICATE","WELCOME"] as const){
  const output=await renderVolunteerPackDocument({kind,source:{...source,layoutVersion},brand,portrait:asset,code,cardRef,sourceDigest,createdAt,issueRevision:1});
  assert.equal(output.subarray(0,5).toString(),"%PDF-");assert.ok(output.length<10485760);
  const pdf=await PDFDocument.load(output);assert.equal(pdf.getPageCount(),1);
  assert.equal(pdf.getSubject(),"CG19-VOLUNTEER:"+cardRef+":"+sourceDigest+":"+kind);
  const {width,height}=pdf.getPage(0).getSize();assert.equal(width>height,kind!=="WELCOME");
 }
 const member=await renderMemberPackDocument({kind:"CERTIFICATE",referenceLayout:true,source:{memberNumber:"TEST/MEM/001",name:"Test Member",plan:"Test Plan",category:"ANNUAL",branch:null,startsOn:"2026-11-30",expiresOn:null,feeMinor:"0",currency:"INR"},brand,token:code,packRef:cardRef,sourceDigest,issueRevision:1,createdAt});
 assert.equal((await PDFDocument.load(member)).getSubject(),"CG19-MEMBER:"+cardRef+":"+sourceDigest+":CERTIFICATE");
});
