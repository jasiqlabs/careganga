import {readFile} from "node:fs/promises";
import {PDFDocument,rgb,type PDFFont,type PDFPage,type PDFImage} from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import {ServiceUnavailableException} from "@nestjs/common";
import {opaqueAppointmentQr} from "./cg19-appointment-qr";

export type MemberDocumentKind="CARD"|"CERTIFICATE"|"WELCOME";
export type MemberPackSource={
 memberNumber:string;name:string;plan:string;category:string;branch:string|null;
 startsOn:string;expiresOn:string|null;feeMinor:string;currency:"INR";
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
 if(asset.mime==="image/png")return pdf.embedPng(asset.bytes);
 if(asset.mime==="image/jpeg")return pdf.embedJpg(asset.bytes);
 throw new ServiceUnavailableException("Approved Foundation branding type is unavailable");
}
function image(page:PDFPage,picture:PDFImage,x:number,y:number,width:number,height:number){
 const size=picture.scaleToFit(width,height);page.drawImage(picture,{x:x+(width-size.width)/2,y:y+(height-size.height)/2,width:size.width,height:size.height});
}
export async function renderMemberPackDocument(input:{
 kind:MemberDocumentKind;source:MemberPackSource;brand:VerifiedMemberBrand;
 token:string;packRef:string;sourceDigest:string;issueRevision:number;createdAt:Date
}):Promise<Buffer>{
 if(!/^CGV-[A-F0-9]{24}$/.test(input.token))throw new ServiceUnavailableException("Private member verification is unavailable");
 const path=process.env.CG19_PDF_FONT_PATH;
 if(!path?.startsWith("/")||path.includes(".."))throw new ServiceUnavailableException("Approved document font is not configured");
 const file=await readFile(path);
 if(file.length<1000||file.length>10*1024*1024)throw new ServiceUnavailableException("Approved document font unavailable");
 const pdf=await PDFDocument.create();pdf.registerFontkit(fontkit);
 const font=await pdf.embedFont(file,{subset:true});
 const {source:s,brand}=input;
 if(!s.memberNumber||!s.name||!s.plan||!s.category||!brand.signatoryName||!brand.displayName)throw new ServiceUnavailableException("Verified membership details are incomplete");
 const [logo,signature,seal]=await Promise.all([embed(pdf,brand.logo),embed(pdf,brand.signature),embed(pdf,brand.seal)]);
 const validity=s.expiresOn??"Lifetime";
 const metadata="CG19-MEMBER:"+input.packRef+":"+input.sourceDigest+":"+input.kind;
 pdf.setTitle("CareGanga private issued "+input.kind.toLowerCase());
 pdf.setSubject(metadata);pdf.setCreationDate(input.createdAt);pdf.setModificationDate(input.createdAt);
 const mark=(page:PDFPage,x:number,y:number)=>{image(page,signature,x,y,145,42);image(page,seal,x+160,y-8,82,62);};
 const note=(page:PDFPage,text:string,x:number,y:number,width:number)=>line(page,font,text,x,y,9,width);
 if(input.kind==="CARD"){
  const W=242,H=153;
  const front=pdf.addPage([W,H]),back=pdf.addPage([W,H]);
  for(const p of [front,back]){p.drawRectangle({x:0,y:0,width:W,height:H,color:white});p.drawRectangle({x:0,y:H-35,width:W,height:35,color:navy});p.drawRectangle({x:0,y:0,width:W,height:8,color:navy});}
  image(front,logo,8,H-32,27,27);
  line(front,font,brand.displayName,39,H-17,10,W-45,white);
  line(front,font,"OFFICIAL MEMBERSHIP CARD",39,H-28,7,W-45,white);
  line(front,font,s.name,14,98,15,W-26,navy);
  line(front,font,s.memberNumber,14,82,9,W-26,grey);
  line(front,font,"Tier: "+s.plan+" ("+s.category+")",14,66,8,W-26,navy);
  line(front,font,"Valid through: "+validity,14,49,8,W-26,grey);
  line(front,font,"Branch: "+(s.branch??"Foundation"),14,32,8,W-26,grey);
  line(back,font,"VERIFY CURRENT MEMBER STATUS",12,104,10,W-24,navy);
  qr(back,input.token,14,24,71);
  line(back,font,input.token,95,78,8,W-104,navy);
  line(back,font,"Current membership must be",95,64,7,W-104,grey);
  line(back,font,"confirmed using this opaque code.",95,54,7,W-104,grey);
  image(back,signature,98,20,70,24);image(back,seal,173,13,53,40);
  line(back,font,brand.signatoryName,98,12,6,W-104,navy);
 }else if(input.kind==="CERTIFICATE"){
  const page=pdf.addPage([842,595]),W=842,H=595;
  page.drawRectangle({x:18,y:18,width:W-36,height:H-36,borderColor:gold,borderWidth:3});
  page.drawRectangle({x:29,y:29,width:W-58,height:H-58,borderColor:navy,borderWidth:1});
  page.drawRectangle({x:34,y:H-126,width:W-68,height:91,color:navy});
  image(page,logo,49,H-117,71,71);
  line(page,font,brand.displayName,130,H-80,24,650,white);
  line(page,font,"CERTIFICATE OF MEMBERSHIP",130,H-105,15,650,white);
  line(page,font,"This confirms the current registered membership of",72,402,15,700,grey);
  line(page,font,s.name,72,350,30,700,navy);
  line(page,font,"Member number: "+s.memberNumber,72,304,13,690,navy);
  line(page,font,"Membership: "+s.plan+" ("+s.category+")",72,277,13,690,grey);
  line(page,font,"Effective from: "+s.startsOn+"   Valid through: "+validity,72,252,12,690,grey);
  line(page,font,"Branch: "+(s.branch??"Foundation"),72,228,12,690,grey);
  qr(page,input.token,67,73,110);note(page,"Verify current eligibility using the opaque code.",66,62,310);
  mark(page,560,101);line(page,font,brand.signatoryName+" · Authorized signatory",550,82,10,255,navy);
 }else{
  const page=pdf.addPage([595,842]),W=595,H=842;
  page.drawRectangle({x:0,y:H-118,width:W,height:118,color:navy});
  image(page,logo,35,H-105,80,80);
  line(page,font,brand.displayName,130,H-64,22,420,white);
  line(page,font,"MEMBERSHIP WELCOME LETTER",130,H-91,12,420,white);
  let y=690;
  y=line(page,font,"Dear "+s.name+",",43,y,15,509,navy)-15;
  y=line(page,font,"Your approved membership has been recorded in the Foundation.",43,y,11,509)-10;
  y=line(page,font,"Membership number: "+s.memberNumber,43,y,11,509,navy);
  y=line(page,font,"Plan and category: "+s.plan+" ("+s.category+")",43,y,11,509);
  y=line(page,font,"Membership starts: "+s.startsOn,43,y,11,509);
  y=line(page,font,"Valid through: "+validity,43,y,11,509);
  y=line(page,font,"Branch: "+(s.branch??"Foundation"),43,y,11,509);
  y=line(page,font,"Accepted joining fee: "+s.currency+" "+(BigInt(s.feeMinor)/100n).toString()+"."+String(BigInt(s.feeMinor)%100n).padStart(2,"0"),43,y,11,509);
  y-=25;
  y=line(page,font,"Your ongoing membership status can change after issue.",43,y,11,509);
  y=line(page,font,"Please verify the current status using the code below.",43,y,11,509);
  qr(page,input.token,45,153,126);
  line(page,font,input.token,189,230,11,365,navy);
  line(page,font,"Keep this letter private and do not share the verification code",189,208,9,365);
  line(page,font,"unless a trusted recipient needs to check membership status.",189,192,9,365);
  mark(page,335,70);line(page,font,brand.signatoryName,335,53,10,218,navy);
  note(page,"This is a membership letter, not a tax exemption or payment receipt.",42,27,520);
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
 if(!/^\d{1,15}$/.test(s.feeMinor)||!s.applicationNumber||!s.name||!s.plan||!s.legalName)throw new ServiceUnavailableException("Verified membership payment slip details are incomplete.");
 const minor=BigInt(s.feeMinor),whole=minor/100n,paise=minor%100n;
 if(minor>0n&&!s.bankReference)throw new ServiceUnavailableException("Verified payment reference is unavailable.");
 const path=process.env.CG19_PDF_FONT_PATH;
 if(!path?.startsWith("/")||path.includes(".."))throw new ServiceUnavailableException("Approved document font is not configured.");
 const bytes=await readFile(path);if(bytes.length<1000||bytes.length>10485760)throw new ServiceUnavailableException("Approved document font unavailable.");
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
 field("Legal name",s.legalName,40,195,460);field("Registration",s.registrationRef??"Not configured",40,177,460);field("Authority",s.registrationAuthority??"Not configured",40,159,460);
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
