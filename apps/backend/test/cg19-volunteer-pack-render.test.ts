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
 for(const layoutVersion of [2,3,4,5] as const)for(const kind of ["CARD","CERTIFICATE","WELCOME"] as const){
  const output=await renderVolunteerPackDocument({kind,source:{...source,layoutVersion},brand,portrait:asset,code,cardRef,sourceDigest,createdAt,issueRevision:1});
  assert.equal(output.subarray(0,5).toString(),"%PDF-");assert.ok(output.length<10485760);
  const pdf=await PDFDocument.load(output);assert.equal(pdf.getPageCount(),1);
  assert.equal(pdf.getSubject(),"CG19-VOLUNTEER:"+cardRef+":"+sourceDigest+":"+kind);
  const {width,height}=pdf.getPage(0).getSize();assert.equal(width>height,kind!=="WELCOME");
  if(layoutVersion===5&&kind==="CARD"){const {selectVolunteerCardSide}=await import("../src/modules/cg-19-documents-notifications/application/volunteer-card-side");for(const side of ["front","back"] as const){const cropped=await PDFDocument.load(await selectVolunteerCardSide(output,side));assert.deepEqual(cropped.getPage(0).getSize(),{width:404,height:631});}}
 }
 const member=await renderMemberPackDocument({kind:"CERTIFICATE",referenceLayout:true,source:{memberNumber:"TEST/MEM/001",name:"Test Member",plan:"Test Plan",category:"ANNUAL",branch:null,startsOn:"2026-11-30",expiresOn:null,feeMinor:"0",currency:"INR"},brand,token:code,packRef:cardRef,sourceDigest,issueRevision:1,createdAt});
 assert.equal((await PDFDocument.load(member)).getSubject(),"CG19-MEMBER:"+cardRef+":"+sourceDigest+":CERTIFICATE");
});

test("Issued volunteer card side preview preserves original bytes and crops each supported layout",async()=>{
 const {selectVolunteerCardSide}=await import("../src/modules/cg-19-documents-notifications/application/volunteer-card-side");
 for(const [w,h,expectedW,expectedH] of [[1024,662,404,631],[842,595,388,567]]){
  const source=await PDFDocument.create();source.addPage([w,h]).drawRectangle({x:5,y:5,width:20,height:20});source.setSubject("CG19-VOLUNTEER:test:digest:CARD");
  const bytes=Buffer.from(await source.save()),original=Buffer.from(bytes);
  for(const side of ["front","back"] as const){const p=await PDFDocument.load(await selectVolunteerCardSide(bytes,side));assert.equal(p.getPageCount(),1);assert.deepEqual(p.getPage(0).getSize(),{width:expectedW,height:expectedH});assert.match(p.getSubject()??"",new RegExp("PREVIEW:"+side+"$"));}
  assert.deepEqual(bytes,original);
 }
 const two=await PDFDocument.create();two.addPage([242,153]);two.addPage([242,153]);two.setSubject("CG19-VOLUNTEER:test:digest:CARD");
 assert.equal((await PDFDocument.load(await selectVolunteerCardSide(Buffer.from(await two.save()),"back"))).getPageCount(),1);
});
