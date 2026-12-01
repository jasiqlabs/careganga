import {readFile} from "node:fs/promises";
import {isAbsolute} from "node:path";
import {documentFont} from "./document-font";
import sharp from "sharp";
import {ServiceUnavailableException} from "@nestjs/common";
import fontkit from "@pdf-lib/fontkit";
import {PDFDocument,rgb,type PDFFont,type PDFImage} from "pdf-lib";
import {foundationWebsiteQr} from "./cg19-appointment-qr";
import type {PrivateDonor} from "../../cg-07-campaigns-donations/application/donation-receipt-source.facade";
type Asset={bytes:Buffer;mime:string};
export type ReceiptBrand={name:string;address:string;contact:string;registration:string;authority:string;signatory:string;legalDetails?:Record<string,string|null>;logo?:Asset;seal?:Asset;signature?:Asset};
export type ReceiptInput={receiptNumber:string;donationNumber:string;sourceDigest:string;createdAt:Date;paymentDate:string;amountMinor:string;donor:PrivateDonor;purpose:string;method:string;transaction:string;temporary:boolean;brand:ReceiptBrand};
export function amountInWords(minor:string):string{
 const n=BigInt(minor),units=n/100n,paise=n%100n;
 const small=["Zero","One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten","Eleven","Twelve","Thirteen","Fourteen","Fifteen","Sixteen","Seventeen","Eighteen","Nineteen"];
 const tens=["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"];
 const words=(v:bigint):string=>{
  if(v<20n)return small[Number(v)];
  if(v<100n)return tens[Number(v/10n)]+(v%10n?" "+small[Number(v%10n)]:"");
  for(const [div,label] of [[10000000n,"Crore"],[100000n,"Lakh"],[1000n,"Thousand"],[100n,"Hundred"]] as const){
   if(v>=div)return words(v/div)+" "+label+(v%div?" "+words(v%div):"");
  }return "";
 };
 return words(units)+(paise?" and "+words(paise)+" Paise":"")+" only";
}
/** Both capture acknowledgments and ledger-issued receipts use the same backend layout.
 * Original issued bytes and proof semantics are preserved by the document service. */
export async function renderDonationReceipt(i:ReceiptInput):Promise<Buffer>{
 const doc=await PDFDocument.create(),W=842,H=595,page=doc.addPage([W,H]);
 doc.setTitle(i.temporary?"CareGanga Payment Acknowledgment":"CareGanga Donation Receipt");
 doc.setSubject((i.temporary?"CG07-CAPTURE:":"CG07-DONATION:")+i.sourceDigest);
 doc.setCreator("CareGanga Foundation");doc.setCreationDate(i.createdAt);doc.setModificationDate(i.createdAt);
 doc.registerFontkit(fontkit);
 const fontBytes=await documentFont();
 const regular=await doc.embedFont(fontBytes,{subset:true});
 let bold=regular;
 const configuredBold=process.env.CG19_PDF_BOLD_FONT_PATH?.trim();
 if(configuredBold&&(!isAbsolute(configuredBold)||configuredBold.split(/[\\/]/).includes("..")))throw new ServiceUnavailableException("Configure an absolute PDF bold font path.");
 for(const path of configuredBold?[configuredBold]:["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf","/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf"]){
  try{const bytes=await readFile(path);if(bytes.length<1000||bytes.length>10485760)continue;bold=await doc.embedFont(bytes,{subset:true});break;}catch{/* use the configured regular font if no bold variant is available */}
 }
 const unicode=bold.getCharacterSet().includes(0x20b9);
 const navy=rgb(.05,.18,.48),green=rgb(.08,.51,.25),red=rgb(.78,.15,.28),pink=rgb(.91,.66,.71),cream=rgb(.99,.97,.91),ink=rgb(.08,.09,.12),muted=rgb(.35,.38,.42),white=rgb(1,1,1);
 const clean=(v:string)=>String(v||"N/A").replace(/[\u0000-\u001f\u007f]/g," ").trim()||"N/A";
 const line=(value:string,x:number,top:number,width:number,size=10,font:PDFFont=regular,color=ink,align:"left"|"center"|"right"="left")=>{
  const v=clean(value),s=Math.min(size,width/Math.max(1,font.widthOfTextAtSize(v,1))),w=font.widthOfTextAtSize(v,s);
  page.drawText(v,{x:x+(align==="right"?width-w:align==="center"?(width-w)/2:0),y:H-top-s,size:s,font,color});
 };
 const box=(x:number,t:number,w:number,h:number,fill=white,border=pink,r=5,stroke=.8)=>{
  const radius=Math.min(r,w/2,h/2);
  const path=`M ${radius} 0 L ${w-radius} 0 Q ${w} 0 ${w} ${radius} L ${w} ${h-radius} Q ${w} ${h} ${w-radius} ${h} L ${radius} ${h} Q 0 ${h} 0 ${h-radius} L 0 ${radius} Q 0 0 ${radius} 0 Z`;
  page.drawSvgPath(path,{x,y:H-t,color:fill,borderColor:border,borderWidth:stroke});
 };
 const titled=(title:string,x:number,t:number,w:number,h:number)=>{box(x,t,w,h);const tw=bold.widthOfTextAtSize(title,9)+14;page.drawRectangle({x:x+(w-tw)/2,y:H-t-4,width:tw,height:11,color:white});line(title,x,t-7,w,9,bold,red,"center");};
 const embed=async(a?:Asset):Promise<PDFImage|undefined>=>{
 if(!a)return;
 try{return a.mime==="image/png"?await doc.embedPng(a.bytes):await doc.embedJpg(a.bytes);}
 catch{try{return await doc.embedPng(await sharp(a.bytes,{failOn:"error",limitInputPixels:16000000}).rotate().png().toBuffer());}catch{throw new ServiceUnavailableException("Approved Foundation branding could not be rendered.");}}
 };
 const image=(img:PDFImage|undefined,x:number,t:number,w:number,h:number)=>{if(!img)return;const s=Math.min(w/img.width,h/img.height);page.drawImage(img,{x:x+(w-img.width*s)/2,y:H-t-(h+img.height*s)/2,width:img.width*s,height:img.height*s});};
 const [logo,seal,signature]=await Promise.all([embed(i.brand.logo),embed(i.temporary?undefined:i.brand.seal),embed(i.temporary?undefined:i.brand.signature)]);
 box(15,15,812,565,white,red,10,1.5);
 image(logo,73,40,98,65);line(i.brand.name,26,116,190,14,bold,navy,"center");
 line("EMPOWERING LIVES THROUGH",26,134,190,6.5,bold,navy,"center");line("EDUCATION AND HEALTHCARE",26,142,190,6.5,bold,navy,"center");
 const name=i.brand.name;
 if(/^CareGanga Foundation$/i.test(name)){
  const chunks=[["Care",navy],["Ganga",green],[" Foundation",navy]] as const;
  const size=29,total=chunks.reduce((n,[s])=>n+bold.widthOfTextAtSize(s,size),0);
  let x=224+(390-total)/2;
  for(const [s,color] of chunks){page.drawText(s,{x,y:H-30-size,size,font:bold,color});x+=bold.widthOfTextAtSize(s,size);}
 }else line(name,224,30,390,28,bold,navy,"center");
 line("EMPOWERING LIVES THROUGH EDUCATION AND HEALTHCARE",224,65,390,8,bold,navy,"center");
 box(230,82,382,62,cream,rgb(.90,.84,.72));line("Registered Address",238,88,366,10,bold,navy,"center");
 const addressWords=clean(i.brand.address).split(/\s+/);const addressLines:string[]=[];let current="";
 for(const word of addressWords){const next=current?current+" "+word:word;if(current&&regular.widthOfTextAtSize(next,9)>354){addressLines.push(current);current=word;}else current=next;}if(current)addressLines.push(current);
 if(addressLines.length>3){const overflow=addressLines.splice(2);addressLines.push(overflow.join(" "));}
 addressLines.forEach((s,j)=>line(s,238,102+j*9,366,9,regular,ink,"center"));
 line([i.brand.contact,i.brand.legalDetails?.organizationWebsite].filter(Boolean).join(" | "),238,132,366,8.5,regular,ink,"center");
 line(i.temporary?"Payment Acknowledgment No.":"Donation Receipt No.",629,31,180,10,bold,red,"center");box(629,45,180,25);line(i.receiptNumber,635,51,168,11,bold,ink,"center");
 box(629,76,180,25);line("Date",637,83,45,10,bold,navy);line(i.paymentDate,680,83,121,10,bold,ink,"right");
 titled("Donation Amount",32,176,778,34);
 const n=BigInt(i.amountMinor);line("Rupees",44,185,48,11,bold,navy);line(amountInWords(i.amountMinor),98,185,490,11,bold);box(700,183,22,21,red,red,3);line(unicode?"₹":"INR",701,187,20,12,bold,white,"center");line((n/100n).toLocaleString("en-IN")+"."+(n%100n).toString().padStart(2,"0"),725,184,75,16,bold,ink,"right");
 titled("Donor Details",32,236,380,121);
 const entries=[["Name",i.donor.name],["Address",i.donor.address],["Mobile",i.donor.mobile],["Email",i.donor.email],["PAN",i.donor.pan],["Location",i.donor.geography]];
 entries.forEach(([label,value],idx)=>{const t=250+idx*16;line(label,44,t,60,9,bold);line(":",105,t,8,9);line(value,116,t,283,9);page.drawLine({start:{x:116,y:H-t-12},end:{x:399,y:H-t-12},thickness:.35,color:navy});});
 titled(i.temporary?"Temporary Receipt Details":"Receipt Details",428,238,382,30);line("Transaction ID: "+i.transaction,438,248,362,10,bold,ink,"center");
 titled("Purpose of Donation",428,277,382,30);line(i.purpose,438,287,362,10,bold,ink,"center");
 titled("Payment Details",428,316,382,30);line(i.method,438,326,362,10,bold,ink,"center");
 const legal=i.brand.legalDetails??{};
 const taxIds=[legal.organizationPan?"PAN: "+legal.organizationPan:null,legal.organizationTan?"TAN: "+legal.organizationTan:null,legal.organizationGstin?"GSTIN: "+legal.organizationGstin:null].filter(Boolean).join(" | ");
 titled("Organization Registration Details",32,383,280,54);
 line([legal.organizationType,i.brand.authority].filter(Boolean).join(" · "),42,393,260,8.5,bold,navy,"center");
 line(i.brand.registration?(/section 8|company/i.test(legal.organizationType??"")?"CIN / Registration: ":"Registration: ")+i.brand.registration:"Registration not configured",42,405,260,9,bold,ink,"center");
 if(taxIds)line(taxIds,42,419,260,8.5,bold,ink,"center");
 titled("Mode of Payment",324,383,210,54);line(/razorpay|online/i.test(i.method)?"Online":i.method,334,404,190,11,bold,ink,"center");
 box(546,383,264,54);image(seal,579,363,108,70);image(signature,660,382,128,40);if(signature)page.drawLine({start:{x:571,y:H-419},end:{x:795,y:H-419},thickness:.45,color:navy});line(i.temporary?"Verified payment acknowledgment":signature?i.brand.signatory||"Authorized Signatory":"Computer-generated receipt",554,427,248,8.5,bold,ink,"center");
 box(32,459,778,36,cream,rgb(.90,.84,.72));line(i.temporary?"Payment capture confirmed. Accounting reconciliation and official receipt issuance are pending.":"This receipt records a verified and posted donation to "+i.brand.name+".",41,469,760,9,regular,ink,"center");
 const taxInfo=[legal.registration12ab?"12A / 12AB: "+legal.registration12ab:null,legal.taxDeductionStatus==="NOT_GRANTED"?"80G: Not granted":legal.taxDeductionStatus==="GRANTED"&&legal.registration80g?"80G registration (declared): "+legal.registration80g:null].filter(Boolean).join(" | ");
 line([ "Donation: "+i.donationNumber,taxInfo,"Not an 80G or tax deduction certificate."].filter(Boolean).join(" | "),41,484,760,8.5,bold,navy,"center");
 line("Please note:",35,518,565,10,bold,navy);
 ["1. This document confirms the original payment, not the current balance after refunds.","2. Donations support Foundation charitable activities.","3. This is a computer-generated document.","4. For discrepancies, contact the Foundation with your donation reference."].forEach((v,j)=>line(v,39,532+j*10,565,7.5));
 box(624,512,186,57);const matrix=foundationWebsiteQr(),m=1.45,side=(matrix.length+8)*m,x=629,t=512;
 page.drawRectangle({x,y:H-t-side,width:side,height:side,color:white});
 matrix.forEach((row,r)=>row.forEach((v,c)=>{if(v)page.drawRectangle({x:x+(c+4)*m,y:H-t-(r+5)*m,width:m,height:m,color:ink});}));
 line("Scan to visit our website",691,529,111,8,bold);line("www.careganga.com",691,544,111,8,bold,navy);
 return Buffer.from(await doc.save());
}
