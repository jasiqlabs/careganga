import {readFile} from "node:fs/promises";
import {isAbsolute} from "node:path";
import fontkit from "@pdf-lib/fontkit";
import {PDFDocument,StandardFonts,rgb,type PDFFont,type PDFImage} from "pdf-lib";
import {foundationWebsiteQr} from "./cg19-appointment-qr";
import type {PrivateDonor} from "../../cg-07-campaigns-donations/application/donation-receipt-source.facade";
type Asset={bytes:Buffer;mime:string};
export type ReceiptBrand={name:string;address:string;contact:string;registration:string;authority:string;signatory:string;logo?:Asset;seal?:Asset;signature?:Asset};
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
 let regular=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold),unicode=false;
 const configured=process.env.CG19_PDF_FONT_PATH?.trim();
 doc.registerFontkit(fontkit);
 for(const path of [...(configured&&isAbsolute(configured)?[configured]:[]),"/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf","/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf"]){
  try{const bytes=await readFile(path);if(bytes.length<1000||bytes.length>10485760)continue;regular=await doc.embedFont(bytes,{subset:true});bold=regular;unicode=true;break;}catch{/* fall back to safe built-in PDF font */}
 }
 const navy=rgb(.05,.18,.48),green=rgb(.08,.51,.25),red=rgb(.78,.15,.28),pink=rgb(.91,.66,.71),cream=rgb(.99,.97,.91),ink=rgb(.08,.09,.12),muted=rgb(.35,.38,.42),white=rgb(1,1,1);
 const clean=(v:string)=>{const raw=String(v||"N/A").replace(/[\u0000-\u001f\u007f]/g," ").trim()||"N/A";return unicode?raw:raw.replace(/[^\x20-\x7e\u00a0-\u00ff]/g,"?");};
 const line=(value:string,x:number,top:number,width:number,size=10,font:PDFFont=regular,color=ink,align:"left"|"center"|"right"="left")=>{
  const v=clean(value),s=Math.min(size,width/Math.max(1,font.widthOfTextAtSize(v,1))),w=font.widthOfTextAtSize(v,s);
  page.drawText(v,{x:x+(align==="right"?width-w:align==="center"?(width-w)/2:0),y:H-top-s,size:s,font,color});
 };
 const box=(x:number,t:number,w:number,h:number,fill=white,border=pink)=>page.drawRectangle({x,y:H-t-h,width:w,height:h,color:fill,borderColor:border,borderWidth:.8});
 const titled=(title:string,x:number,t:number,w:number,h:number)=>{box(x,t,w,h);const tw=bold.widthOfTextAtSize(title,9)+14;page.drawRectangle({x:x+(w-tw)/2,y:H-t-4,width:tw,height:11,color:white});line(title,x,t-7,w,9,bold,red,"center");};
 const embed=async(a?:Asset):Promise<PDFImage|undefined>=>{if(!a)return;try{return a.mime==="image/png"?await doc.embedPng(a.bytes):a.mime==="image/jpeg"?await doc.embedJpg(a.bytes):undefined;}catch{return undefined;}};
 const image=(img:PDFImage|undefined,x:number,t:number,w:number,h:number)=>{if(!img)return;const s=Math.min(w/img.width,h/img.height);page.drawImage(img,{x:x+(w-img.width*s)/2,y:H-t-(h+img.height*s)/2,width:img.width*s,height:img.height*s});};
 const [logo,seal,signature]=await Promise.all([embed(i.brand.logo),embed(i.temporary?undefined:i.brand.seal),embed(i.temporary?undefined:i.brand.signature)]);
 box(13,13,816,569,white,red);
 image(logo,33,29,177,76);line(i.brand.name,26,108,190,14,bold,navy,"center");
 line("EMPOWERING LIVES THROUGH",26,128,190,7,bold,green,"center");line("EDUCATION AND HEALTHCARE",26,138,190,7,bold,navy,"center");
 line(i.brand.name,224,30,390,28,bold,navy,"center");line("EMPOWERING LIVES THROUGH EDUCATION AND HEALTHCARE",224,65,390,8,bold,green,"center");
 box(230,82,382,62,cream,pink);line("Registered Address",238,88,366,10,bold,navy,"center");line(i.brand.address,238,104,366,9,regular,ink,"center");line(i.brand.contact,238,123,366,9,regular,ink,"center");
 line(i.temporary?"Payment Acknowledgment No.":"Donation Receipt No.",629,31,180,10,bold,red,"center");box(629,45,180,25);line(i.receiptNumber,635,51,168,11,bold,ink,"center");
 box(629,76,180,25);line("Date",637,83,45,10,bold,navy);line(i.paymentDate,680,83,121,10,bold,ink,"right");
 titled("Donation Amount",32,174,778,37);
 const n=BigInt(i.amountMinor);line("Rupees",44,185,48,11,bold,navy);line(amountInWords(i.amountMinor),98,185,490,11,bold);line((unicode?"₹ ":"INR ")+(n/100n).toLocaleString("en-IN")+"."+(n%100n).toString().padStart(2,"0"),596,181,202,17,bold,ink,"right");
 titled("Donor Details",32,238,380,123);
 const entries=[["Name",i.donor.name],["Address",i.donor.address],["Mobile",i.donor.mobile],["Email",i.donor.email],["PAN",i.donor.pan],["Location",i.donor.geography]];
 entries.forEach(([label,value],idx)=>{const t=250+idx*16;line(label,44,t,60,9,bold);line(":",105,t,8,9);line(value,116,t,283,9);page.drawLine({start:{x:116,y:H-t-12},end:{x:399,y:H-t-12},thickness:.35,color:navy});});
 titled(i.temporary?"Temporary Receipt Details":"Receipt Details",428,238,382,30);line("Transaction ID: "+i.transaction,438,248,362,10,bold,ink,"center");
 titled("Purpose of Donation",428,277,382,30);line(i.purpose,438,287,362,10,bold,ink,"center");
 titled("Payment Details",428,316,382,30);line(i.method,438,326,362,10,bold,ink,"center");
 titled("Company Registration Details",32,387,280,57);line(i.brand.authority,42,399,260,9,bold,navy,"center");line(i.brand.registration,42,415,260,10,bold,ink,"center");
 titled("Mode of Payment",324,387,210,57);line(i.method,334,408,190,11,bold,ink,"center");
 box(546,387,264,57);image(seal,564,389,86,45);image(signature,651,388,142,32);line(i.temporary?"Verified payment acknowledgment":signature?i.brand.signatory||"Authorized Signatory":"Computer-generated receipt",554,431,248,9,bold,ink,"center");
 box(32,463,778,36,cream);line(i.temporary?"Payment capture confirmed. Accounting reconciliation and official receipt issuance are pending.":"This receipt records a verified and posted donation to "+i.brand.name+".",41,469,760,9,regular,ink,"center");
 line("Donation: "+i.donationNumber+"  |  Not an 80G or tax deduction certificate.",41,484,760,9,bold,navy,"center");
 line("Please note:",35,518,565,10,bold,navy);
 ["1. This document confirms the original payment, not the current balance after refunds.","2. Donations support Foundation charitable activities.","3. This is a computer-generated document.","4. For discrepancies, contact the Foundation with your donation reference."].forEach((v,j)=>line(v,39,532+j*10,565,7.5));
 box(628,514,182,55);const matrix=foundationWebsiteQr(),m=1.35,side=(matrix.length+8)*m,x=635,t=516;
 page.drawRectangle({x,y:H-t-side,width:side,height:side,color:white});
 matrix.forEach((row,r)=>row.forEach((v,c)=>{if(v)page.drawRectangle({x:x+(c+4)*m,y:H-t-(r+5)*m,width:m,height:m,color:ink});}));
 line("Scan to visit our website",691,529,111,8,bold);line("www.careganga.com",691,544,111,8,bold,navy);
 return Buffer.from(await doc.save());
}
