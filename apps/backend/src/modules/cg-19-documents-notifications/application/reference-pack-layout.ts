import {rgb,type PDFDocument,type PDFFont,type PDFPage,type PDFImage} from "pdf-lib";
import type {MemberDocumentKind,MemberPackSource,VerifiedMemberBrand} from "./member-pack-renderer";
type Input={pdf:PDFDocument;font:PDFFont;logo:PDFImage;signature:PDFImage;seal:PDFImage;portrait?:PDFImage;kind:MemberDocumentKind;source:MemberPackSource;brand:VerifiedMemberBrand;volunteer:boolean;issueDate:string;joinedDate:string;validity:string;cardValidity:string;drawQr:(page:PDFPage,x:number,y:number,size:number)=>void};
const N=rgb(.025,.13,.29),B=rgb(.025,.27,.57),G=rgb(.05,.43,.23),Au=rgb(.81,.59,.14),L=rgb(.99,.87,.57),W=rgb(1,1,1),Ink=rgb(.09,.16,.24),Muted=rgb(.31,.38,.46),P=rgb(.94,.97,.99),Border=rgb(.87,.91,.94);
const colors=[rgb(.84,.02,.22),rgb(.02,.48,.75),rgb(.0,.55,.32),rgb(.97,.52,.03),rgb(.49,.04,.84),rgb(.0,.52,.53)];
/** Common visual reference for both audiences. Only approved runtime branding and source data enter this template. */
export function drawReferencePack(i:Input){
 const {pdf,font,logo,signature,seal,portrait,source:s,brand,volunteer}=i;
 const role=volunteer?"Volunteer":"Member",program=volunteer?"Volunteer":"Membership",title=program.toUpperCase(),active=volunteer?"ACTIVE VOLUNTEER":s.plan.toUpperCase()+" MEMBER";
 const fmt=(value:string)=>value.replace(/[\u0000-\u001f\u007f]/g," ").trim();
 const make=(width:number,height:number)=>{
  const p=pdf.addPage([width,height]),y=(top:number)=>height-top;
  const rect=(x:number,t:number,w:number,h:number,color:ReturnType<typeof rgb>,border?:ReturnType<typeof rgb>,bw=1)=>p.drawRectangle({x,y:y(t+h),width:w,height:h,color,...(border?{borderColor:border,borderWidth:bw}:{})});
  const rule=(x:number,t:number,x2:number,t2:number,color=Border,thickness=1)=>p.drawLine({start:{x,y:y(t)},end:{x:x2,y:y(t2)},color,thickness});
  const circle=(x:number,t:number,r:number,color:ReturnType<typeof rgb>,border?:ReturnType<typeof rgb>,bw=1)=>p.drawCircle({x,y:y(t),size:r,color,...(border?{borderColor:border,borderWidth:bw}:{})});
  const text=(v:string,x:number,t:number,size:number,max:number,color=Ink,center=false)=>{
   const value=fmt(v);if(!value)return;
   const natural=font.widthOfTextAtSize(value,size),actual=Math.min(size,size*max/Math.max(max,natural));
   p.drawText(value,{font,size:actual,x:center?x+(max-font.widthOfTextAtSize(value,actual))/2:x,y:y(t+size),color});
  };
  const mid=(v:string,x:number,t:number,size:number,max:number,color=Ink)=>text(v,x,t,size,max,color,true);
  const img=(asset:PDFImage,x:number,t:number,w:number,h:number)=>{const a=asset.scaleToFit(w,h);p.drawImage(asset,{x:x+(w-a.width)/2,y:y(t+(h+a.height)/2),width:a.width,height:a.height});};
  const path=(d:string,x:number,t:number,color:ReturnType<typeof rgb>,border?:ReturnType<typeof rgb>,bw=1)=>p.drawSvgPath(d,{x,y:y(t),color,...(border?{borderColor:border,borderWidth:bw}:{})});
  const qr=(x:number,t:number,size:number)=>i.drawQr(p,x,y(t+size),size);
  const field=(label:string,value:string,x:number,t:number,w:number)=>{text(label,x,t,10,w*.39,Muted);text(":",x+w*.40,t,10,7,Muted);text(value,x+w*.44,t,11,w*.56,Ink);};
  const section=(label:string,x:number,t:number,w:number)=>{rect(x,t,w,25,P,Border,.6);rect(x+5,t+4,23,17,N);mid("•",x+5,t+3,12,23,W);text(label,x+36,t+6,10,w-43,N);};
  return {p,rect,rule,circle,text,mid,img,path,qr,field,section};
 };
 if(i.kind==="CARD"){
  const {rect,rule,circle,text,mid,img,path,qr,field}=make(842,595);
  for(const x of [25,429]){
   rect(x,14,388,567,W,Border,.65);
   path("M0 9 Q0 0 10 0 H378 Q388 0 388 10 V38 C276 99 199 35 102 30 Q39 25 0 36 Z",x,14,G);
   path("M0 9 Q0 0 10 0 H378 Q388 0 388 10 V34 C276 95 199 31 102 26 Q39 21 0 32 Z",x,14,N);
   rect(x+160,25,68,12,W);
   img(logo,x+24,65,68,68);text(brand.displayName,x+105,78,22,265,N);text("Care Today, Empower Tomorrow",x+105,112,10,265,G);
   path("M0 2 C95 -19 183 53 272 41 Q339 31 388 0 V75 Q388 82 378 82 H10 Q0 82 0 72 Z",x,499,G);
   path("M0 8 C95 -13 183 59 272 47 Q339 37 388 6 V75 Q388 82 378 82 H10 Q0 82 0 72 Z",x,499,N);
   text("WE CARE  •  WE SERVE  •  WE EMPOWER",x+17,549,9,354,W);text("www.careganga.com",x+17,564,9,354,W);
  }
  const x=25;
  rect(x+27,142,122,125,W,G,1.4);if(portrait)img(portrait,x+32,147,112,115);else img(logo,x+37,157,102,95);
  mid(s.name.toUpperCase(),x+160,166,27,212,N);rule(x+170,217,x+361,217,G,.8);mid(volunteer?"VOLUNTEER":active,x+158,220,12,214,G);
  const rows=[[role+" ID",s.memberNumber],[volunteer?"Role":"Membership",s.plan],["State",s.state??"Not recorded"],["District",s.district??"Not recorded"],["Block",s.block||"Not recorded"],["Mobile Number",s.mobile??"Not recorded"],["Issue Date",i.issueDate],["Valid Upto",i.cardValidity]];
  rows.forEach(([label,value],n)=>{const t=284+n*19;circle(x+23,t+6,7,G);mid("•",x+16,t-1,10,14,W);field(label,value,x+35,t,246);});
  rect(x+295,357,70,78,W,G,1.2);qr(x+299,361,62);rect(x+295,424,70,11,G);mid("SCAN TO VERIFY",x+295,424,7,70,W);
  img(signature,x+283,440,74,29);img(seal,x+307,463,49,36);mid(brand.signatoryName,x+278,494,7,95,N);
  const z=429;
  circle(z+25,157,12,G);text("VERIFY THIS ID",z+44,149,14,219,G);text("Scan the QR code to verify",z+44,176,11,214,Muted);text("the authenticity of this card.",z+44,192,11,214,Muted);
  rect(z+266,142,101,101,W,G,1.2);qr(z+270,146,93);
  circle(z+25,262,12,colors[3]);text("TERMS & CONDITIONS",z+44,254,14,313,colors[3]);
  ["This ID card is the property of the Foundation.","For authorized "+role.toLowerCase()+"s only.","This card is non-transferable.","Misuse may lead to action under Foundation policy.",volunteer?"Return the card if you leave the organization.":"Return the card if membership is discontinued."].forEach((v,n)=>text("• "+v,z+43,280+n*17,10,321,Muted));
  rule(z+25,375,z+363,375);circle(z+25,393,12,colors[4]);text("FOUNDATION CONTACT",z+44,385,13,313,colors[4]);text("Official website: www.careganga.com",z+44,410,10,313,Muted);
  rule(z+25,436,z+363,436);circle(z+25,456,12,B);text("OFFICE INFORMATION",z+44,448,13,313,B);text("Refer to the official Foundation website",z+44,473,10,313,Muted);text("for current office and emergency contact details.",z+44,487,9,313,Muted);
 }else if(i.kind==="CERTIFICATE"){
  const {rect,rule,circle,text,mid,img,path,qr,field}=make(842,595);
  rect(8,8,826,579,N);rect(18,18,806,559,W);rect(22,22,798,551,W,Au,3);rect(29,29,784,537,W,Au,.9);
  path("M0 0 C77 4 105 76 140 122 L140 338 C84 379 47 402 0 423 Z",30,76,N,Au,3);
  path("M0 0 C85 1 108 71 140 122 L140 145 C96 88 55 30 0 25 Z",30,76,L,Au,1);
  path("M0 0 L38 21 L76 0 V83 L38 58 L0 83 Z",62,314,Au,L,1);
  circle(100,287,61,Au,L,2);circle(100,287,53,N,L,1.5);circle(100,287,46,N,Au,1);
  mid("★ ★ ★",50,248,14,100,L);mid("ACTIVE",50,274,13,100,L);mid(role.toUpperCase(),50,293,14,100,L);mid("★ ★ ★",50,319,11,100,L);
  img(logo,199,37,75,75);text(brand.displayName,280,42,29,365,N);text("PEOPLE | SERVICE | A BETTER TOMORROW",281,81,10,360,G);rule(648,38,648,104,Border,1);mid("Together for a",653,45,14,151,N);mid("Better Tomorrow",653,66,14,151,N);
  text("Ref No.: "+s.memberNumber,43,39,10,149,N);text("Date of Issue: "+i.issueDate,656,24,9,148,N);
  path("M22 0 H563 L583 18 Q611 35 583 53 L563 68 H22 L2 52 Q-23 34 2 18 Z",205,121,N,Au,3);
  mid(title+" CERTIFICATE",205,139,26,584,W);
  path("M0 0 H484 L467 11 L484 23 H0 L16 11 Z",249,178,Au,L,.6);mid("PROUD TO WELCOME YOU TO THE CAREGANGA FAMILY",252,184,11,478,N);
  mid("This is to certify that",191,220,14,386,Muted);mid(s.name.toUpperCase(),191,244,36,386,N);rule(224,293,546,293,Au,.7);mid("is a valued "+role.toLowerCase()+" of "+brand.displayName,191,301,12,386,Muted);
  rect(222,328,324,27,L,Au,.6);mid(active,222,333,15,324,N);
  rect(591,214,204,153,P,Border,.8);
  [[role+" ID",s.memberNumber],[role+" Name",s.name],[program+" Type",s.plan],["Date of Joining",i.joinedDate],["Validity",i.validity]].forEach(([a,b],n)=>{circle(604,230+n*27,6,B);text(a,615,224+n*27,8,82,Muted);text(b,700,224+n*27,9,89,N);});
  mid("We appreciate your support and commitment to education, health,",192,365,10,385,Muted);mid("livelihood, environment and community development.",192,380,10,385,Muted);
  ["Education","Healthcare","Livelihood","Communities","Environment"].forEach((v,n)=>{const x=196+n*77;circle(x+36,418,18,[B,colors[0],G,colors[3],colors[4]][n]);mid(["E","H","L","C","N"][n],x,410,15,72,W);mid(v,x,442,10,72,N);});
  // Decorative blue river and bridge, created as vector art rather than copying a signed sample.
  path("M0 55 C35 41 60 67 105 51 S178 68 220 49 V91 H0 Z",31,458,rgb(.85,.92,.97));rule(43,506,234,506,B,2);rule(66,506,66,474,B,1.7);rule(206,506,206,474,B,1.7);rule(66,474,136,505,B,1.3);rule(136,505,206,474,B,1.3);for(let x=78;x<204;x+=16)rule(x,506,x,Math.min(503,474+Math.abs(x-66)*.43),B,.7);
  mid("People • Service • A Better Tomorrow",37,548,10,238,N);
  img(signature,349,474,108,44);img(seal,446,463,64,57);rule(338,523,525,523,Au,.9);mid(brand.signatoryName,322,531,11,225,N);mid(brand.displayName,322,546,9,225,N);
  qr(665,388,79);img(seal,661,476,88,74);
 }else{
  const {rect,rule,circle,text,mid,img,path,qr,field,section}=make(595,842);
  img(logo,29,22,74,75);text(brand.displayName,113,30,28,315,N);text("PEOPLE | SERVICE | A BETTER TOMORROW",114,68,9,315,G);rule(432,29,432,92,Border);mid("Together for a",438,34,12,129,B);mid("Better Tomorrow",438,56,12,129,B);
  rule(29,105,566,105,Au,2);
  path("M0 0 L55 12 V46 L0 57 L13 28 Z",24,115,Au,L);path("M55 0 L0 12 V46 L55 57 L42 28 Z",516,115,Au,L);rect(64,127,467,39,N);mid(title+" WELCOME LETTER",64,132,21,467,W);mid("WELCOME TO THE CAREGANGA FAMILY",64,154,8,467,W);
  text("Ref No.: "+s.memberNumber,30,181,9,335,N);text("Date: "+i.issueDate,432,181,9,132,N);
  text("Dear "+s.name+",",30,201,13,267,N);text("Welcome to "+brand.displayName+"!",30,219,12,267,N);
  ["Thank you for joining us as an active "+role.toLowerCase()+".","Your support strengthens our mission of working for","education, health, livelihood, environment and community","development. Together, we can create a better, brighter","and more compassionate society.","As a valued "+role.toLowerCase()+", you are part of a growing movement","of changemakers who believe in people, service and","a better tomorrow.","We look forward to your active participation and support."].forEach((v,n)=>text(v,30,241+n*14,9.7,270,Muted));
  text("Warm regards,",30,376,10,270,Muted);img(signature,30,394,90,32);img(seal,103,385,47,47);text(brand.signatoryName,30,430,10,270,N);text(brand.displayName,30,445,9,270,Muted);
  rect(313,204,251,162,P,Border);rect(313,204,251,47,N);img(logo,320,210,37,35);text(brand.displayName,362,216,14,191,W);rect(446,235,110,12,G);mid("ACTIVE "+role.toUpperCase(),446,236,8,110,W);
  if(portrait)img(portrait,322,262,57,65);else img(logo,322,262,57,65);
  text(role.toUpperCase()+" ID",386,260,8,98,Muted);text(s.memberNumber,386,271,10,99,B);text(role.toUpperCase()+" NAME",386,288,8,98,Muted);text(s.name,386,300,10,98,N);text("Joined: "+i.joinedDate,386,316,8,98,Muted);text("Valid: "+i.validity,386,328,8,98,Muted);qr(491,270,61);rect(313,343,251,23,B);mid("PEOPLE | SERVICE | A BETTER TOMORROW",313,350,8,251,W);
  rect(313,378,251,72,rgb(.92,.98,.95),Border,.7);text("“Your service is a step towards a stronger, kinder",324,396,10,229,G);text("and more empowered society.”",324,412,10,229,G);text("— "+brand.displayName,324,430,9,229,G);
  section("YOUR "+title+" BENEFITS",30,464,534);
  const benefits=volunteer?[["Social impact","movement"],["Field experience","& outreach"],["Events &","campaigns"],["Networking","& teamwork"],["Recognition &","certificate"],["Training &","skill development"]]:[["Social impact","movement"],["Exclusive programs","& updates"],["Events &","volunteer drives"],["Networking","& teamwork"],["Member","recognition"],["Member offers","& opportunities"]];
  benefits.forEach(([a,b],n)=>{const x=30+n*90;rect(x,497,84,82,P,Border,.5);rect(x+22,504,40,41,colors[n]);mid(["●","▣","▦","○","★","◆"][n],x+22,510,21,40,W);mid(a,x+3,550,8,78,N);mid(b,x+3,563,8,78,N);});
  section("IMPORTANT INFORMATION",30,589,534);
  rect(30,621,269,106,P,Border,.6);rect(310,621,254,106,rgb(.94,.98,.99),Border,.6);
  const fee=s.currency+" "+(BigInt(s.feeMinor)/100n).toString()+"."+String(BigInt(s.feeMinor)%100n).padStart(2,"0");
  [[role+" ID",s.memberNumber],[program+" Type",volunteer?"Volunteer (Free)":s.plan],["Joining Date",i.joinedDate],[volunteer?"Contribution":"Membership Fee",volunteer?"Free (Voluntary Service)":fee],["Validity",i.validity]].forEach(([a,b],n)=>field(a,b,38,629+n*19,253));
  text("Note:",322,632,11,230,N);["This system-generated welcome letter serves as","proof of enrollment with the Foundation.","Keep this letter and your ID for future reference.","Participation is subject to the Foundation’s","Terms & Conditions and Code of Conduct."].forEach((v,n)=>text(v,322,651+n*13,9,230,Muted));
  section("LET'S STAY CONNECTED",30,737,534);text("Visit our official website",31,770,10,260,Muted);text("www.careganga.com",31,784,11,260,N);mid(brand.displayName,302,775,13,262,N);
  rect(0,806,595,36,N);mid("CAREGANGA FOUNDATION  |  PEOPLE • SERVICE • A BETTER TOMORROW",0,819,10,595,W);
 }
}
