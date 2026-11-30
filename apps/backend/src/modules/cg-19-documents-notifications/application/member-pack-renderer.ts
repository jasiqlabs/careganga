import {readFile} from "node:fs/promises";
import {isAbsolute,join} from "node:path";
import {PDFDocument,rgb,type PDFFont,type PDFPage,type PDFImage} from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import sharp from "sharp";
import {ServiceUnavailableException} from "@nestjs/common";
import {opaqueAppointmentQr} from "./cg19-appointment-qr";
import {drawReferencePack} from "./reference-pack-layout";

export type MemberDocumentKind="CARD"|"CERTIFICATE"|"WELCOME";
export type MemberPackSource={
 memberNumber:string;name:string;plan:string;category:string;branch:string|null;
 startsOn:string;expiresOn:string|null;feeMinor:string;currency:"INR";mobile?:string;state?:string|null;district?:string|null;block?:string|null;
};
export type VerifiedMemberBrand={
 displayName:string;signatoryName:string;
 logo:{bytes:Buffer;mime:string};signature:{bytes:Buffer;mime:string};seal:{bytes:Buffer;mime:string};
};
const navy=rgb(.055,.16,.31),gold=rgb(.78,.59,.2),blue=rgb(.13,.31,.69),grey=rgb(.28,.34,.42),white=rgb(1,1,1);
function fit(font:PDFFont,value:string,size:number,maxWidth:number){
 const text=value.replace(/[\u0000-\u001f\u007f]/g," ").trim();
 if(!text)return {text:"",size};
 const actual=Math.min(size,Math.max(5,size*maxWidth/Math.max(maxWidth,font.widthOfTextAtSize(text,size))));
 return {text,size:actual};
}
function line(page:PDFPage,font:PDFFont,body:string,x:number,y:number,size:number,width:number,color=grey){
 const v=fit(font,body,size,width);
 if(v.text)page.drawText(v.text,{x,y,size:v.size,font,color});return y-size-7;
}
function qr(page:PDFPage,token:string,x:number,y:number,length:number){
 const matrix=opaqueAppointmentQr(token),moduleSize=length/(matrix.length+8);
 page.drawRectangle({x,y,width:length,height:length,color:white});
 for(let row=0;row<matrix.length;row++)for(let col=0;col<matrix.length;col++)
  if(matrix[row][col])page.drawRectangle({x:x+(col+4)*moduleSize,y:y+(matrix.length+4-row-1)*moduleSize,width:moduleSize,height:moduleSize,color:rgb(0,0,0)});
}
async function embed(pdf:PDFDocument,asset:{bytes:Buffer;mime:string}){
 if(asset.bytes.length<1||asset.bytes.length>2097152)throw new ServiceUnavailableException("Approved Foundation brand file unavailable");
 if(!["image/png","image/jpeg"].includes(asset.mime))throw new ServiceUnavailableException("Approved Foundation branding type is unavailable");
 try{
  return asset.mime==="image/png"?await pdf.embedPng(asset.bytes):await pdf.embedJpg(asset.bytes);
 }catch{
  try{
   const normalized=await sharp(asset.bytes,{failOn:"error"}).rotate().png().toBuffer();
   return await pdf.embedPng(normalized);
  }catch{
   throw new ServiceUnavailableException("Approved Foundation branding image could not be embedded.");
  }
 }
}
function image(page:PDFPage,picture:PDFImage,x:number,y:number,width:number,height:number){
 const size=picture.scaleToFit(width,height);page.drawImage(picture,{x:x+(width-size.width)/2,y:y+(height-size.height)/2,width:size.width,height:size.height});
}
async function documentFont(){
 const configured=process.env.CG19_PDF_FONT_PATH?.trim();
 if(configured&&(!isAbsolute(configured)||configured.split(/[\\/]/).includes("..")))throw new ServiceUnavailableException("Configure an absolute PDF font path.");
 const paths=configured?[configured]:process.platform==="win32"?[join(process.env.SystemRoot??"C:\\Windows","Fonts","arial.ttf")]:["/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf","/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf","/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf"];
 for(const path of paths){try{const bytes=await readFile(path);if(bytes.length>=1000&&bytes.length<=10485760)return bytes;}catch{}}
 throw new ServiceUnavailableException("PDF font unavailable. Configure CG19_PDF_FONT_PATH on the backend.");
}
export async function renderMemberPackDocument(input:{
 kind:MemberDocumentKind;source:MemberPackSource;brand:VerifiedMemberBrand;audience?:"MEMBER"|"VOLUNTEER";referenceLayout?:true;
 portrait?:{bytes:Buffer;mime:string};token:string;packRef:string;sourceDigest:string;issueRevision:number;createdAt:Date
}):Promise<Buffer>{
 if(!/^CGV-[A-F0-9]{24}$/.test(input.token))throw new ServiceUnavailableException("Private member verification is unavailable");
 const file=await documentFont();
 const pdf=await PDFDocument.create();pdf.registerFontkit(fontkit);
 const font=await pdf.embedFont(file,{subset:true});
 const {source:s,brand}=input;
 if(!s.memberNumber||!s.name||!s.plan||!s.category||!brand.signatoryName||!brand.displayName)throw new ServiceUnavailableException("Verified membership details are incomplete");
 const [logo,signature,seal]=await Promise.all([embed(pdf,brand.logo),embed(pdf,brand.signature),embed(pdf,brand.seal)]);
 const volunteer=input.audience==="VOLUNTEER",role=volunteer?"Volunteer":"Member",roleUpper=role.toUpperCase(),program=volunteer?"Volunteer":"Membership",programUpper=program.toUpperCase();
 const activeLabel=volunteer?"ACTIVE VOLUNTEER":s.plan+" MEMBER";
 const validity=volunteer?(s.expiresOn?"1 Year (Renewable)":"Subject to current volunteer status"):s.expiresOn??"Lifetime";
 const issueDate=volunteer?input.createdAt.toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric",timeZone:"Asia/Kolkata"}):input.createdAt.toISOString().slice(0,10);
 const cardValidity=volunteer&&s.expiresOn?new Date(s.expiresOn+"T00:00:00Z").toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric",timeZone:"UTC"}):validity;
 const joinedDate=volunteer?new Date(s.startsOn+"T00:00:00Z").toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric",timeZone:"UTC"}):s.startsOn;
 const metadata=(volunteer?"CG19-VOLUNTEER:":"CG19-MEMBER:")+input.packRef+":"+input.sourceDigest+":"+input.kind;
 pdf.setTitle("CareGanga private issued "+(volunteer?"volunteer ":"")+input.kind.toLowerCase());
 pdf.setSubject(metadata);pdf.setCreationDate(input.createdAt);pdf.setModificationDate(input.createdAt);
 const mark=(page:PDFPage,x:number,y:number)=>{image(page,signature,x,y,145,42);image(page,seal,x+160,y-8,82,62);};
 const green=rgb(.04,.44,.23),pale=rgb(.94,.97,.98),softGold=rgb(.98,.94,.82);
 const rect=(p:PDFPage,x:number,y:number,width:number,height:number,color:ReturnType<typeof rgb>)=>p.drawRectangle({x,y,width,height,color});
 const center=(p:PDFPage,value:string,x:number,y:number,size:number,width:number,color=navy)=>{const v=fit(font,value,size,width);p.drawText(v.text,{x:x+(width-font.widthOfTextAtSize(v.text,v.size))/2,y,size:v.size,font,color});};
 const detail=(p:PDFPage,label:string,value:string,x:number,y:number,width:number)=>{line(p,font,label,x,y,9,width*.42,grey);line(p,font,value,x+width*.43,y,10,width*.57,navy);};
 if(input.referenceLayout){
  let portrait:PDFImage|undefined;
  if(input.portrait){
   if(input.portrait.bytes.length>10485760||!["image/png","image/jpeg","image/webp"].includes(input.portrait.mime))throw new ServiceUnavailableException("Document portrait must be a verified image.");
   const normalized=await sharp(input.portrait.bytes,{limitInputPixels:20000000,failOn:"error"}).rotate().resize(512,512,{fit:"inside",withoutEnlargement:true}).flatten({background:"#ffffff"}).jpeg({quality:88}).toBuffer();
   portrait=await pdf.embedJpg(normalized);
  }
  drawReferencePack({pdf,font,logo,signature,seal,portrait,kind:input.kind,source:s,brand,volunteer,issueDate,joinedDate,validity,cardValidity,drawQr:(page,x,y,size)=>qr(page,input.token,x,y,size)});
 }else if(input.kind==="CARD"){
  const p=pdf.addPage([842,595]),w=380,h=535,y=30;
  for(const x of [32,430]){p.drawRectangle({x,y,width:w,height:h,color:white,borderColor:green,borderWidth:1});p.drawSvgPath("M0 0 H380 V46 C288 90 239 22 151 38 C82 51 37 37 0 43 Z",{x,y:y+h,color:green});p.drawSvgPath("M0 0 H380 V40 C288 84 239 16 151 32 C82 45 37 31 0 37 Z",{x,y:y+h,color:navy});p.drawSvgPath("M0 0 C90 -30 158 40 250 5 C300 -13 341 -22 380 -38 L380 61 H0 Z",{x,y:y+61,color:green});p.drawSvgPath("M0 0 C90 -30 158 40 250 5 C300 -13 341 -22 380 -38 L380 56 H0 Z",{x,y:y+56,color:navy});p.drawRectangle({x:x+155,y:y+h-29,width:70,height:11,color:white});image(p,logo,x+15,y+h-147,62,62);line(p,font,brand.displayName,x+89,y+h-113,19,w-103,navy);line(p,font,"Care Today, Empower Tomorrow",x+89,y+h-131,10,w-103,green);center(p,"CAREGANGA FOUNDATION",x+10,y+34,10,w-20,white);center(p,"www.careganga.com",x+10,y+16,9,w-20,white);}
  const x=32;
  p.drawRectangle({x:x+19,y:327,width:104,height:100,borderColor:green,borderWidth:1});
  if(input.portrait){
   if(input.portrait.bytes.length>10485760||!["image/png","image/jpeg","image/webp"].includes(input.portrait.mime))throw new ServiceUnavailableException("Membership portrait must be a verified image.");
   const normalized=await sharp(input.portrait.bytes,{limitInputPixels:20000000,failOn:"error"}).rotate().resize(512,512,{fit:"inside",withoutEnlargement:true}).flatten({background:"#ffffff"}).jpeg({quality:88}).toBuffer();
   const photo=await pdf.embedJpg(normalized);
   image(p,photo,x+24,332,94,90);
  }else center(p,"Photo not recorded",x+19,372,10,104,grey);
  line(p,font,s.name,x+139,400,22,220,navy);line(p,font,volunteer?"VOLUNTEER":s.plan+" MEMBER",x+139,370,13,220,green);
  [[role+" ID",s.memberNumber],[volunteer?"Role":"Membership",s.plan],["State",s.state??"Not recorded"],["District",s.district??"Not recorded"],["Block",s.block||"Not recorded"],["Mobile",s.mobile??"Not recorded"],["Issue Date",issueDate],["Valid Upto",cardValidity]].forEach(([label,value],i)=>detail(p,label,value,x+21,314-i*20,335));
  qr(p,input.token,x+20,94,72);image(p,signature,x+185,116,113,35);image(p,seal,x+290,101,63,60);center(p,brand.signatoryName,x+173,95,9,180,navy);
  const z=430;line(p,font,"VERIFY THIS ID",z+20,413,15,340,green);qr(p,input.token,z+254,320,100);
  line(p,font,"Scan the verification code",z+20,386,11,220);line(p,font,"to check current "+program.toLowerCase()+".",z+20,369,10,220);
  line(p,font,"TERMS & CONDITIONS",z+20,296,14,340,navy);
  (volunteer?["This card is for the authorized volunteer only.","This card is non-transferable.","Volunteer status can change after issue.","Return the card if you leave the Foundation."]:["This card is for the registered member only.","This card is non-transferable.","Membership status can change after issue.","Return the card if membership is discontinued."]).forEach((v,i)=>line(p,font,v,z+20,269-i*20,10,335));
  line(p,font,"FOUNDATION CONTACT",z+20,171,14,340,green);line(p,font,"Visit www.careganga.com for contact information.",z+20,145,10,335);
 }else if(input.kind==="CERTIFICATE"){
  const p=pdf.addPage([842,595]);rect(p,0,0,842,595,navy);rect(p,15,15,812,565,white);
  p.drawRectangle({x:22,y:22,width:798,height:551,borderColor:gold,borderWidth:4});p.drawRectangle({x:31,y:31,width:780,height:533,borderColor:gold,borderWidth:1});
  rect(p,34,34,140,435,navy);rect(p,174,34,5,435,gold);
  image(p,logo,196,489,77,64);line(p,font,brand.displayName,281,518,27,430,navy);line(p,font,"PEOPLE | SERVICE | A BETTER TOMORROW",281,495,10,430,green);
  line(p,font,"Ref: "+s.memberNumber,45,550,9,142,navy);line(p,font,"Issued: "+issueDate,655,550,9,145,navy);
  p.drawSvgPath("M20 0 H596 L616 23 L596 47 H20 L0 23 Z",{x:185,y:469,color:navy,borderColor:gold,borderWidth:2});center(p,programUpper+" CERTIFICATE",185,438,25,616,white);
  rect(p,230,395,526,26,gold);center(p,"PROUD TO WELCOME YOU TO THE CAREGANGA FAMILY",235,403,10,516,navy);
  p.drawCircle({x:104,y:302,size:53,color:gold});p.drawCircle({x:104,y:302,size:46,color:navy,borderColor:softGold,borderWidth:1});center(p,"ACTIVE",47,309,14,114,softGold);center(p,roleUpper,47,289,14,114,softGold);
  center(p,"This is to certify that",193,365,13,395,grey);center(p,s.name,193,325,32,395,navy);
  center(p,"is a valued "+role.toLowerCase()+" of the Foundation",193,300,13,395,grey);
  rect(p,220,259,340,25,softGold);center(p,activeLabel,220,267,14,340,navy);
  p.drawRectangle({x:590,y:245,width:210,height:139,color:pale,borderColor:gold,borderWidth:.5});
  (volunteer?[[role+" ID",s.memberNumber],[role+" Name",s.name],[role+" Type",s.plan],["Joining Date",joinedDate],["Validity",validity]]:[["Member ID",s.memberNumber],["Membership",s.plan],["Joining Date",s.startsOn],["Validity",validity]]).forEach(([label,value],i)=>detail(p,label,value,601,357-i*(volunteer?24:28),190));
  if(volunteer){center(p,"We appreciate your commitment to education, health, livelihood,",193,235,9,395,grey);center(p,"environment and community development.",193,222,9,395,grey);p.drawSvgPath("M0 0 L34 18 L68 0 L68 65 L34 45 L0 65 Z",{x:70,y:253,color:gold});}else center(p,"Together for a better tomorrow",193,229,14,395,green);
  if(volunteer){["Education","Healthcare","Livelihood","Community","Environment"].forEach((v,i)=>{const x=198+i*79;p.drawCircle({x:x+38,y:184,size:19,color:[blue,rgb(.8,.05,.23),green,rgb(.93,.36,.08),rgb(.48,.08,.66)][i]});center(p,String(i+1),x,179,13,76,white);center(p,v,x,151,9,76,navy);});}else ["Education","Healthcare","Community","Environment"].forEach((v,i)=>{p.drawCircle({x:239+i*105,y:184,size:20,color:[blue,green,gold,navy][i]});center(p,v,194+i*105,151,10,90,navy);});
  qr(p,input.token,667,73,100);mark(p,388,67);center(p,brand.signatoryName+" - Authorized Signatory",360,49,10,280,navy);
 }else{
  const p=pdf.addPage([595,842]);image(p,logo,34,743,82,72);line(p,font,brand.displayName,126,790,26,431,navy);line(p,font,"PEOPLE | SERVICE | A BETTER TOMORROW",126,765,10,431,green);
  rect(p,33,731,529,3,gold);if(volunteer){p.drawSvgPath("M0 0 L78 10 V47 L0 58 L17 29 Z",{x:20,y:729,color:gold});p.drawSvgPath("M78 0 L0 10 V47 L78 58 L61 29 Z",{x:497,y:729,color:gold});}rect(p,33,682,529,40,navy);center(p,programUpper+" WELCOME LETTER",33,695,20,529,white);
  line(p,font,"Ref: "+(volunteer?s.memberNumber.replace(/^(CGF?\/VOL)\//,"$1/WL/"):s.memberNumber),34,659,10,330,navy);line(p,font,"Date: "+issueDate,430,659,10,131,navy);
  line(p,font,"Dear "+s.name+",",34,624,15,286,navy);line(p,font,"Welcome to the CareGanga Foundation!",34,600,12,286,green);
  ["Thank you for joining as an active "+role.toLowerCase()+".","Your support strengthens our shared mission.","We look forward to your participation and","continued support in our journey."].forEach((v,i)=>line(p,font,v,34,572-i*19,10,286,grey));
  line(p,font,"Warm regards,",34,483,10,286);image(p,signature,35,435,116,38);image(p,seal,163,433,55,47);line(p,font,brand.signatoryName,34,419,10,286,navy);
  p.drawRectangle({x:332,y:435,width:230,height:197,color:pale,borderColor:navy,borderWidth:1});rect(p,332,591,230,41,navy);center(p,"ACTIVE "+roleUpper,332,605,12,230,white);
  line(p,font,s.name,343,566,16,205,navy);line(p,font,s.memberNumber,343,543,10,205,navy);line(p,font,s.plan,343,521,11,205,green);qr(p,input.token,466,443,82);line(p,font,"Joined: "+joinedDate,343,499,9,115);line(p,font,"Valid: "+validity,343,478,9,115);
  rect(p,33,373,529,26,pale);line(p,font,"YOUR "+programUpper+" BENEFITS",45,382,12,505,navy);
  if(volunteer){const benefits=[["Social impact","movement"],["Field experience","& outreach"],["Events &","campaigns"],["Networking","& teamwork"],["Recognition &","certificate"],["Training &","skill development"]];benefits.forEach(([a,b],i)=>{const x=33+i*89;rect(p,x,306,83,59,pale);p.drawCircle({x:x+41.5,y:349,size:10,color:[rgb(.83,.03,.25),blue,green,gold,rgb(.45,.12,.75),rgb(.02,.55,.53)][i]});center(p,a,x+3,329,8,77,navy);center(p,b,x+3,317,8,77,navy);});}else ["Community","Participation","Programs","Recognition"].forEach((v,i)=>{const x=33+i*133;rect(p,x,306,124,59,pale);center(p,v,x,328,11,124,navy);});
  rect(p,33,268,529,26,pale);line(p,font,"IMPORTANT INFORMATION",45,277,12,505,navy);
  [[role+" ID",s.memberNumber],[program+" Type",volunteer?"Volunteer (Free)":s.plan],["Joining Date",joinedDate],[volunteer?"Contribution":"Membership Fee",volunteer?"Free (Voluntary Service)":s.currency+" "+(BigInt(s.feeMinor)/100n).toString()+"."+String(BigInt(s.feeMinor)%100n).padStart(2,"0")],["Validity",validity]].forEach(([label,value],i)=>detail(p,label,value,45,244-i*24,504));
  rect(p,33,75,529,40,pale);line(p,font,"Keep this letter for your records. "+program+" remains subject to Foundation policy.",44,94,10,506);
  if(volunteer){line(p,font,"LET’S STAY CONNECTED",44,62,9,506,navy);center(p,"Your service is a step towards a stronger, kinder and empowered society.",33,409,9,529,green);}
  rect(p,0,0,595,53,navy);center(p,"CareGanga Foundation | www.careganga.com",0,22,12,595,white);
 }
 const result=Buffer.from(await pdf.save({useObjectStreams:false}));
 if(result.length>10*1024*1024)throw new ServiceUnavailableException("Member document exceeds private storage limit");
 return result;
}


/** Current membership payment slip: not a tax receipt or an issued membership credential. */
export type MembershipPaymentSlipSource={
 applicationNumber:string;name:string;address:string;mobile:string;email:string|null;plan:string;
 feeMinor:string;paymentDate:string;bankReference:string|null;paymentMode?:"RAZORPAY"|"BANK";
 legalName:string;officialContact:string;postalAddress:string;registrationRef:string|null;registrationAuthority:string|null;
};
function amountWords(value:bigint):string{
 const units=["zero","one","two","three","four","five","six","seven","eight","nine","ten","eleven","twelve","thirteen","fourteen","fifteen","sixteen","seventeen","eighteen","nineteen"];
 const tens=["","","twenty","thirty","forty","fifty","sixty","seventy","eighty","ninety"];
 const below=(n:number):string=>n<20?units[n]:n<100?tens[Math.floor(n/10)]+(n%10?" "+units[n%10]:""):units[Math.floor(n/100)]+" hundred"+(n%100?" "+below(n%100):"");
 if(value===0n)return "zero";
 const names=["","thousand","million","billion","trillion"];
 const parts:string[]=[];let i=0;
 while(value>0n){const group=Number(value%1000n);if(group)parts.unshift(below(group)+(names[i]?" "+names[i]:""));value/=1000n;i++;}
 return parts.join(" ");
}
export async function renderMembershipPaymentSlip(s:MembershipPaymentSlipSource,brand:Pick<VerifiedMemberBrand,"displayName">&Partial<Pick<VerifiedMemberBrand,"logo">>):Promise<Buffer>{
 if(!/^\d{1,15}$/.test(s.feeMinor)||!s.applicationNumber||!s.name||!s.plan)throw new ServiceUnavailableException("Verified membership payment slip details are incomplete.");
 const minor=BigInt(s.feeMinor),whole=minor/100n,paise=minor%100n;
 if(minor>0n&&!s.bankReference)throw new ServiceUnavailableException("Verified payment reference is unavailable.");
 const bytes=await documentFont();
 const pdf=await PDFDocument.create();pdf.registerFontkit(fontkit);
 const font=await pdf.embedFont(bytes,{subset:true}),logo=brand.logo?await embed(pdf,brand.logo):null;
 const W=842,H=595,p=pdf.addPage([W,H]),red=rgb(.78,.13,.26),pink=rgb(.93,.73,.78),cream=rgb(.99,.97,.91);
 const date=new Date(s.paymentDate+"T00:00:00.000Z");if(!Number.isFinite(date.getTime()))throw new ServiceUnavailableException("Membership payment date unavailable.");
 pdf.setTitle("CareGanga membership payment slip");pdf.setCreationDate(date);pdf.setModificationDate(date);
 const frame=(x:number,y:number,w:number,h:number)=>p.drawRectangle({x,y,width:w,height:h,borderColor:pink,borderWidth:1});
 const text=(v:string,x:number,y:number,size:number,width:number,color=navy)=>line(p,font,v,x,y,size,width,color);
 const box=(title:string,x:number,y:number,w:number,h:number)=>{frame(x,y,w,h);text(title,x+10,y+h-15,11,w-20,red);};
 const continuation:{label:string;value:string}[]=[];
 const field=(label:string,value:string,x:number,y:number,width:number)=>{
  text(label,x,y,9,75,navy);
  const clean=value.replace(/[\u0000-\u001f\u007f]/g," ").trim();let short=clean;
  while(short.length&&font.widthOfTextAtSize(short,9)>width-83)short=short.slice(0,-1);
  if(short!==clean){while(short.length&&font.widthOfTextAtSize(short+"...",9)>width-83)short=short.slice(0,-1);continuation.push({label,value:clean});short+="...";}
  text(short||"Not provided",x+80,y,9,width-80,grey);
 };
 p.drawRectangle({x:12,y:12,width:W-24,height:H-24,borderColor:red,borderWidth:1.5});
 if(logo)image(p,logo,36,457,118,112);else{text(brand.displayName,36,513,15,126,navy);text("Payment acknowledgement",36,490,9,126,grey);}
 text(brand.displayName,184,548,28,460,navy);
 text("MEMBERSHIP PAYMENT SLIP",184,523,13,440,red);
 p.drawRectangle({x:182,y:451,width:445,height:60,color:cream});
 text("Registered address",193,495,10,420,navy);
 field("Address",s.postalAddress||"Not configured",193,479,422);
 field("Contact",s.officialContact||"Not configured",193,464,422);
 box("Application / receipt reference",642,500,172,62);text(s.applicationNumber,652,519,12,152);
 box("Date",642,451,172,43);text(s.paymentDate,652,462,12,152);
 box("Membership fee",28,394,786,47);
 const words=amountWords(whole)+(paise?" rupees and "+amountWords(paise)+" paise":" rupees")+" only";
 text(words,40,407,11,565);text("INR "+whole.toLocaleString("en-IN")+"."+String(paise).padStart(2,"0"),625,407,17,175);
 box("Member details",28,240,384,143);
 field("Name",s.name,40,348,358);field("Address",s.address,40,323,358);field("Mobile",s.mobile,40,298,358);field("Email",s.email??"",40,273,358);
 box("Payment details",424,240,390,143);
 field("Plan",s.plan,436,348,364);field("Payment",minor===0n?"No fee due":s.paymentMode==="RAZORPAY"?"Razorpay capture confirmed":"Verified bank collection",436,323,364);
 field(s.paymentMode==="RAZORPAY"?"Payment ref.":"Bank reference",s.bankReference??"Not applicable",436,298,364);field("Confirmed date",s.paymentDate,436,273,364);
 box("Foundation registration details",28,147,486,82);
 field("Legal name",s.legalName||"Not configured",40,195,460);field("Registration",s.registrationRef??"Not configured",40,177,460);field("Authority",s.registrationAuthority??"Not configured",40,159,460);
 box("Mode of payment",526,147,288,82);
 text(minor===0n?"NO FEE DUE":s.paymentMode==="RAZORPAY"?"RAZORPAY":"BANK COLLECTION",539,191,13,260,navy);
 text("Original membership fee source",539,168,10,260,grey);
 p.drawRectangle({x:28,y:97,width:786,height:36,color:cream});
 text("Payment acknowledgement only. Not a tax receipt, bank settlement confirmation or proof of membership activation.",40,113,10,758,navy);
 text("Please note:",35,77,11,765,red);
 text("No payment was received when the accepted fee is zero. For changes or refunds, check the current membership record.",35,57,9,765,grey);
 text("Computer-generated payment status document. No handwritten or copied signature is applied.",35,40,9,765,grey);
 if(continuation.length){
  let extra=pdf.addPage([W,H]),y=550;
  line(extra,font,"Membership payment slip — continued",35,y,19,765,navy);y-=35;
  for(const row of continuation){
   if(y<90){extra=pdf.addPage([W,H]);y=550;}
   y=line(extra,font,row.label,35,y,12,765,red);
   let part="";
   for(const ch of row.value){if(part&&font.widthOfTextAtSize(part+ch,10)>760){if(y<60){extra=pdf.addPage([W,H]);y=550;}y=line(extra,font,part,35,y,10,765);part="";}part+=ch;}
   if(part){if(y<60){extra=pdf.addPage([W,H]);y=550;}y=line(extra,font,part,35,y,10,765);}y-=15;
  }
 }
 const out=Buffer.from(await pdf.save({useObjectStreams:false}));if(out.length<100||out.length>10485760)throw new ServiceUnavailableException("Membership payment slip could not be generated.");return out;
}
