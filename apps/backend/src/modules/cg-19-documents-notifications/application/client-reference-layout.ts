import {PDFDocument,StandardFonts,rgb,type PDFFont,type PDFImage,type PDFPage} from "pdf-lib";
import sharp from "sharp";
import type {MemberDocumentKind,MemberPackSource,MembershipPaymentSlipSource,VerifiedMemberBrand} from "./member-pack-renderer";
type Input={revision?:3;pdf:PDFDocument;font:PDFFont;logo:PDFImage;signature:PDFImage;seal:PDFImage;portrait?:PDFImage;kind:MemberDocumentKind;source:MemberPackSource;brand:VerifiedMemberBrand;volunteer:boolean;issueDate:string;joinedDate:string;validity:string;cardValidity:string;drawQr:(p:PDFPage,x:number,y:number,size:number)=>void};
const N="#092c61",G="#18823c",B="#0869af",Ink="#172331",Grey="#535d69",Red="#e51d4d",Gold="#d7a132",Pale="#eef5fc",White="#ffffff";
const c=(hex:string)=>rgb(parseInt(hex.slice(1,3),16)/255,parseInt(hex.slice(3,5),16)/255,parseInt(hex.slice(5,7),16)/255);
const esc=(s:string)=>s.replace(/[\u0000-\u001f\u007f]/g," ").trim();
const iconPaths:Record<string,string>={
 user:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
 users:'<circle cx="9" cy="7" r="3.5" fill="currentColor"/><path d="M2 21v-2a7 7 0 0 1 14 0v2Z" fill="currentColor"/><path d="M17 4a4 4 0 0 1 0 8m1 3a5 5 0 0 1 4 5"/>',
 shield:'<path d="M12 2 3 6v6c0 6 9 10 9 10s9-4 9-10V6Z"/><path d="m8 12 3 3 5-6"/>',
 brief:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V3h8v4M3 13h18m-11 0v3h4v-3"/>',
 pin:'<path d="M20 9c0 6-8 13-8 13S4 15 4 9a8 8 0 0 1 16 0Z"/><circle cx="12" cy="9" r="3"/>',
 building:'<path d="M4 22V6l8-4 8 4v16M2 22h20M8 9h1m6 0h1m-8 5h1m6 0h1m-6 8v-4h4v4"/>',
 phone:'<path d="M5 3h4l2 5-3 2c1 3 3 5 6 6l2-3 5 2v4c0 2-2 3-4 2C9 19 5 15 3 7c-1-2 0-4 2-4Z"/>',
 calendar:'<rect x="3" y="5" width="18" height="17" rx="2"/><path d="M7 2v6m10-6v6M3 10h18M7 14h3m4 0h3m-10 4h3m4 0h3"/>',
 file:'<path d="M5 2h10l5 5v15H5Z M15 2v6h5M8 12h9m-9 4h9"/>',
 book:'<path d="M12 5C8 2 4 2 2 3v17c4-1 7-1 10 2 3-3 6-3 10-2V3c-2-1-6-1-10 2Zm0 0v17"/>',
 heart:'<path d="M12 21 3 12a6 6 0 0 1 9-8 6 6 0 0 1 9 8Z"/><path d="M2 12h5l2-4 3 8 3-4h7"/>',
 leaf:'<path d="M12 22v-9M12 15C2 16 1 8 2 4c7 0 11 3 10 11Zm0 0c0-9 4-13 11-13 1 7-3 12-11 13Z" fill="currentColor"/>',
 network:'<circle cx="12" cy="4" r="3" fill="currentColor"/><circle cx="4" cy="17" r="3" fill="currentColor"/><circle cx="20" cy="17" r="3" fill="currentColor"/><path d="M6 7a10 10 0 0 0-4 6m20 0a10 10 0 0 0-4-6M8 21a10 10 0 0 0 8 0"/>',
 award:'<circle cx="12" cy="9" r="7"/><path d="m7 15-2 8 7-4 7 4-2-8M12 5l1 3 3 .5-2 2 .5 3-2.5-1.5-2.5 1.5.5-3-2-2 3-.5Z" fill="currentColor"/>',
 cap:'<path d="m1 8 11-6 11 6-11 6ZM5 11v7c5 4 9 4 14 0v-7M23 8v10" fill="currentColor"/>',
 crown:'<path d="m2 6 5 5 5-8 5 8 5-5-3 15H5Z" fill="currentColor"/>',
 info:'<circle cx="12" cy="12" r="10"/><path d="M12 11v6m0-10v1"/>',
 globe:'<circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4" ry="10"/><path d="M2 12h20M4 6h16M4 18h16"/>',
 mail:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m2 5 10 8 10-8"/>',
 play:'<rect x="1" y="4" width="22" height="16" rx="5"/><path d="m10 8 6 4-6 4Z" fill="currentColor"/>',
 camera:'<rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="18" cy="6" r="1" fill="currentColor"/>',
 facebook:'<path d="M14 23V13h4l1-4h-5V6c0-2 1-2 4-2V1h-4c-4 0-6 2-6 6v2H5v4h3v10Z" fill="currentColor"/>',
 megaphone:'<path d="M3 9h6l12-6v18L9 15H3Zm4 6 2 7h4l-2-6"/>',
};
const icons=(name:string,x:number,y:number,size:number,foreground="#ffffff")=>'<g transform="translate('+x+' '+y+') scale('+size/24+')" stroke="'+foreground+'" color="'+foreground+'" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+(iconPaths[name]??iconPaths.file)+'</g>';
const star=(x:number,y:number,r:number,color:string)=>{const points=Array.from({length:10},(_,n)=>{const a=n*Math.PI/5-Math.PI/2,z=n%2?r*.43:r;return (x+Math.cos(a)*z).toFixed(2)+","+(y+Math.sin(a)*z).toFixed(2)});return '<polygon points="'+points.join(" ")+'" fill="'+color+'"/>';};
const circle=(x:number,y:number,r:number,color:string)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+color+'"/>';
const round=(x:number,y:number,w:number,h:number,r:number,fill:string,stroke="none",sw=1)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>';
const line=(x:number,y:number,x2:number,y2:number,color:string,sw=1)=>'<path d="M'+x+' '+y+'L'+x2+' '+y2+'" stroke="'+color+'" stroke-width="'+sw+'" fill="none"/>';
const tile=(name:string,x:number,y:number,size:number,color:string,r=size/2)=>round(x,y,size,size,r,color)+icons(name,x+size*.22,y+size*.22,size*.56);
const grad='<defs><linearGradient id="gold" x1="0" x2="1" y1="0" y2=".8"><stop stop-color="#a4690b"/><stop offset=".17" stop-color="#ffe7a0"/><stop offset=".37" stop-color="#c28a1a"/><stop offset=".64" stop-color="#fff3c5"/><stop offset="1" stop-color="#b87b0a"/></linearGradient><linearGradient id="navy" x2="0" y2="1"><stop stop-color="#04162f"/><stop offset=".58" stop-color="#092e65"/><stop offset="1" stop-color="#0e5097"/></linearGradient><linearGradient id="ribbon"><stop stop-color="#c38a16"/><stop offset=".2" stop-color="#ffe6a0"/><stop offset=".8" stop-color="#e3ad39"/><stop offset="1" stop-color="#a66c08"/></linearGradient><linearGradient id="water" x2="0" y2="1"><stop stop-color="#ffffff"/><stop offset=".4" stop-color="#d4ecfa"/><stop offset="1" stop-color="#ffffff"/></linearGradient></defs>';
async function art(pdf:PDFDocument,w:number,h:number,body:string){
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'">'+grad+body+'</svg>';
 return pdf.embedPng(await sharp(Buffer.from(svg),{density:144}).png().toBuffer());
}
async function canvas(pdf:PDFDocument,font:PDFFont,w:number,h:number,background:string){
 const p=pdf.addPage([w,h]),bold=await pdf.embedFont(StandardFonts.HelveticaBold),serif=await pdf.embedFont(StandardFonts.TimesRomanBold),italic=await pdf.embedFont(StandardFonts.TimesRomanBoldItalic);
 const backdrop=await art(pdf,w,h,background);p.drawImage(backdrop,{x:0,y:0,width:w,height:h});
 const txt=(value:string,x:number,t:number,size:number,width:number,color=Ink,align:"left"|"center"|"right"="left",style:"regular"|"bold"|"serif"|"italic"="regular")=>{
  const v=esc(value);if(!v)return;
  let f=style==="bold"?bold:style==="serif"?serif:style==="italic"?italic:font;
  try{f.encodeText(v);}catch{f=font;}
  const max=Math.max(1,width),actual=Math.min(size,max*size/Math.max(max,f.widthOfTextAtSize(v,size))),tw=f.widthOfTextAtSize(v,actual);
  p.drawText(v,{font:f,size:actual,x:align==="center"?x+(max-tw)/2:align==="right"?x+max-tw:x,y:h-t-actual,color:c(color)});
 };
 const img=(asset:PDFImage,x:number,t:number,w:number,h2:number,opacity=1)=>{const z=asset.scaleToFit(w,h2);p.drawImage(asset,{x:x+(w-z.width)/2,y:h-t-(h2+z.height)/2,width:z.width,height:z.height,opacity});};
 const wrap=(value:string,x:number,t:number,size:number,width:number,leading:number,maxLines:number,color=Ink,style:"regular"|"bold"="regular")=>{
  const words=esc(value).split(/\s+/),rows:string[]=[];let row="";
  for(const word of words){const next=row?row+" "+word:word;if(row&&font.widthOfTextAtSize(next,size)>width){rows.push(row);row=word;}else row=next;}if(row)rows.push(row);
  const visible=rows.slice(0,maxLines);if(rows.length>maxLines)visible[maxLines-1]=rows.slice(maxLines-1).join(" ");
  visible.forEach((v,n)=>txt(v,x,t+n*leading,size,width,color,"left",style));return t+visible.length*leading;
 };
 return {p,txt,img,wrap,bold,serif,italic};
}
const brandWord=(t:Awaited<ReturnType<typeof canvas>>,brand:string,x:number,y:number,w:number,size:number,style:"bold"|"serif"="bold",uppercase=false)=>{
 const m=/^(care)(ganga)(?:\s+foundation)?$/i.exec(brand.trim());
 if(!m){t.txt(brand,x,y,size,w,N,"left",style);return;}
 const f=style==="serif"?t.serif:t.bold,a=uppercase?"CARE":"Care",b=uppercase?"GANGA":"ganga",aWidth=f.widthOfTextAtSize(a,size),bWidth=f.widthOfTextAtSize(b,size),scale=Math.min(1,w/(aWidth+bWidth));
 t.txt(a,x,y,size*scale,aWidth*scale,N,"left",style);t.txt(b,x+aWidth*scale,y,size*scale,bWidth*scale,G,"left",style);
};
export async function drawClientReferencePack(i:Input){
 const {pdf,font,logo,signature,seal,portrait,source:s,brand,volunteer}=i,role=volunteer?"Volunteer":"Member",program=volunteer?"Volunteer":"Membership",title=program.toUpperCase(),active=volunteer?"ACTIVE VOLUNTEER":"ACTIVE MEMBER";
 const site="www.careganga.com",contact=s.foundationContact||"See the official website",address=s.foundationAddress||"See the official website for the current office address.";
 const QR=(p:PDFPage,x:number,t:number,size:number,h:number)=>i.drawQr(p,x,h-t-size,size);
 if(i.kind==="CARD"){
  const W=1024,H=662;let bg="";
  for(const x of [15,442]){
   bg+='<g transform="translate('+x+' 16)"><path d="M0 15Q0 0 16 0H388Q404 0 404 16V31C240 92 144 12 0 30Z" fill="'+N+'"/><path d="M0 34C144 14 240 96 404 35" stroke="'+G+'" stroke-width="3.2" fill="none"/><rect x="165" y="13" width="74" height="17" rx="8.5" fill="#e9e9e9" stroke="#bfc4c9"/><path d="M0 540C143 516 222 646 404 544" fill="none" stroke="'+G+'" stroke-width="3.3"/><path d="M0 549C143 525 222 655 404 553V615Q404 631 388 631H16Q0 631 0 615Z" fill="'+N+'"/></g>';
  }
  bg+=round(46,158,137,148,10,"#ffffff",G,2)+round(318,413,70,83,7,White,G,2)+round(320,479,66,15,3,G)+round(723,162,92,92,8,White,G,2);
  ["user","brief","pin","building","building","phone","calendar","calendar"].forEach((name,n)=>bg+=tile(name,46,330+n*20,16,G));
  [["shield",162,G],["file",254,"#fa571e"],["phone",375,"#613799"],["pin",482,B]].forEach(([name,y,color])=>bg+=tile(String(name),472,Number(y),25,String(color)));
  bg+=line(473,367,815,367,"#e3e7e9")+line(473,475,815,475,"#e3e7e9")+line(202,274,232,274,G)+line(314,274,346,274,G);
  bg+=icons("globe",279,621,13)+icons("globe",472,608,12)+icons("mail",472,626,12)+icons("facebook",757,607,14)+icons("camera",779,607,14)+icons("play",801,607,14)+line(648,604,648,635,"#4d6b90");
  const t=await canvas(pdf,font,W,H,bg);for(const x of [15,442]){t.img(logo,x+31,72,71,70);brandWord(t,brand.displayName,x+124,80,258,24,"bold",true);t.txt("FOUNDATION",x+125,107,20,258,"#42474d","left","bold");t.txt("Care Today, Empower Tomorrow",x+157,132,10,219,Grey);}
  if(portrait)t.img(portrait,48,160,133,144);else t.txt("Photo not available",52,216,10,125,Grey,"center");
  t.img(logo,200,187,172,151,.075);
  const parts=s.name.toUpperCase().split(/\s+/),cut=Math.ceil(parts.length/2);if(parts.length>1){t.txt(parts.slice(0,cut).join(" "),193,181,34,180,N,"center","bold");t.txt(parts.slice(cut).join(" "),193,222,34,180,N,"center","bold");}else t.txt(s.name.toUpperCase(),193,204,34,180,N,"center","bold");
  t.txt(role.toUpperCase(),234,267,12,80,G,"center","bold");
  const rows=[[role+" ID",s.memberNumber],[volunteer?"Role":"Membership",s.plan],["State",s.state??"Not recorded"],["District",s.district??"Not recorded"],["Block",s.block||"Not recorded"],["Mobile",s.mobile??"Not recorded"],["Issue Date",i.issueDate],["Valid Upto",i.cardValidity]];
  rows.forEach(([a,b],n)=>{t.txt(a,70,330+n*20,12,102);t.txt(":",169,330+n*20,11,8,Grey);t.txt(b,183,330+n*20,12,n<4?215:129,n===0?G:Ink,"left",n===0?"bold":"regular");});
  QR(t.p,322,417,62,H);t.txt("SCAN TO VERIFY",320,483,6.2,66,White,"center","bold");t.img(signature,330,505,45,31);t.img(seal,329,505,47,45);t.txt("Authorised Signatory",306,552,8,95,Ink,"center");
  t.txt("VERIFY THIS ID",505,168,13,197,G,"left","bold");t.txt("Scan the QR code to verify",505,195,10,208,Grey);t.txt("the authenticity of this card.",505,211,10,208,Grey);QR(t.p,727,166,84,H);
  t.txt("TERMS & CONDITIONS",505,260,13,300,"#f2551d","left","bold");
  ["This ID card is the property of "+brand.displayName+".","This card is only for authorized "+role.toLowerCase()+"s.","This card is non-transferable.","Misuse may lead to action under Foundation policy.",volunteer?"Return this card if you leave the organization.":"Return this card if membership is discontinued."].forEach((v,n)=>t.txt("• "+v,500,286+n*16.5,9.5,316,Grey));
  t.txt("EMERGENCY CONTACT",505,382,13,300,"#613799","left","bold");t.wrap(contact,505,408,10,307,13,4,Grey);
  t.txt("OFFICE ADDRESS",505,489,13,302,B,"left","bold");t.wrap(address,505,514,10,310,13,3,Grey);
  ["WE CARE","WE SERVE","WE EMPOWER"].forEach((v,n)=>t.txt(v,46,597+n*13,9,112,White,"left","bold"));t.txt(site,298,623,9,112,White);t.txt(site,490,608,9,150,White);t.txt("Official website & contact",490,626,8,150,White);t.txt(brand.displayName,682,627,8,145,White,"right");
 }else if(i.kind==="CERTIFICATE"){
  const W=1024,H=693;
  let bg=round(16,16,992,661,15,N)+'<path d="M16 93Q98 68 207 224L207 386Q106 485 16 515Z" fill="url(#navy)" stroke="url(#gold)" stroke-width="5"/><path d="M16 90Q105 79 207 222L195 214Q78 98 16 111Z" fill="url(#gold)"/><path d="M16 520Q128 488 205 397L207 387Q106 475 16 492Z" fill="url(#gold)"/><path d="M16 20H222L208 31H16ZM805 20H1006V31H824Z M16 633L163 677H864L1008 605V661L991 677H32L16 660Z" fill="url(#gold)"/>'+round(31,30,960,605,4,White,"url(#gold)",3);
  // Left ceremonial ribbon and lower landscape over the inner white panel.
  bg+='<path d="M16 95Q91 72 206 226V386Q99 487 16 518Z" fill="url(#navy)" stroke="url(#gold)" stroke-width="5"/><path d="M16 94Q95 76 207 225L195 218Q100 115 16 104Z" fill="url(#gold)"/><path d="M67 336L58 418 93 397 110 425 135 375 161 421 181 391 192 411 170 336Z" fill="url(#gold)"/>';
  let points=[];for(let k=0;k<64;k++){const a=k*Math.PI/32,r=k%2?67:73;points.push((117+Math.cos(a)*r).toFixed(2)+","+(303+Math.sin(a)*r).toFixed(2));}
  bg+='<polygon points="'+points.join(" ")+'" fill="url(#gold)"/>'+circle(117,303,63,"#071d41")+'<circle cx="117" cy="303" r="56" fill="none" stroke="#e6c66b" stroke-width="2"/>'+icons("crown",101,264,32,"#ffdf78");
  for(let n=0;n<7;n++){const y=276+n*8,x=73+Math.abs(n-3)*1.9;bg+='<ellipse cx="'+x+'" cy="'+y+'" rx="3" ry="7" transform="rotate(-32 '+x+' '+y+')" fill="#dcb557"/><ellipse cx="'+(234-x)+'" cy="'+y+'" rx="3" ry="7" transform="rotate(32 '+(234-x)+' '+y+')" fill="#dcb557"/>';}
  bg+='<path d="M220 144H829Q840 144 847 156L856 168Q887 183 856 199L847 211Q840 222 825 222H221Q207 222 203 211L193 198Q163 182 193 168L203 155Q207 144 220 144Z" fill="url(#navy)" stroke="url(#gold)" stroke-width="5"/><path d="M271 209H755L744 222 755 234H271L282 222Z" fill="url(#ribbon)"/>'+round(388,349,219,27,6,"url(#ribbon)")+round(718,246,243,170,13,"#ffffff","#e8eaf0");
  ["user","user","award","calendar","info"].forEach((v,n)=>bg+=tile(v,729,257+n*28,17,N));
  ["book","heart","leaf","users","leaf"].forEach((v,n)=>bg+=tile(v,309+n*91,425,45,[B,"#ce0643","#008a42","#f65a12","#7918c6"][n]));
  for(let k=0;k<4;k++)bg+=line(378+k*91,436,378+k*91,482,"#d9b252",1.2);
  bg+=line(331,318,665,318,"#c9bb88")+line(456,562,618,562,"#c7a14d",1.4)+line(625,57,625,127,"#657086")+line(725,57,725,127,"#657086");
  if(i.revision===3){
   // Curved gold corner ribbons, thin gilded inner keyline, and paired filigree ornaments from the reference composition.
   bg+='<path d="M17 16H236L205 25H32Q24 25 17 41Z M801 16H1007V43Q989 25 973 25H823Z M17 634Q85 642 143 677H874Q958 650 1007 604V648Q977 674 943 677H32Q17 677 17 661Z" fill="url(#gold)"/><path d="M32 32H992V631H32Z" fill="none" stroke="#a97822" stroke-width="1.1"/><path d="M37 37H987V626H37Z" fill="none" stroke="#e9c66f" stroke-width=".7"/><path d="M187 199Q160 196 164 184Q170 175 175 184Q179 194 191 196M187 207Q157 207 158 193Q158 186 165 189M864 199Q891 196 887 184Q881 175 876 184Q872 194 860 196M864 207Q894 207 893 193Q893 186 886 189" fill="none" stroke="#d4a33e" stroke-width="2.8" stroke-linecap="round"/><path d="M747 126Q799 116 873 110" stroke="#1d7c43" stroke-width="2.2" fill="none"/><path d="M749 130Q798 120 852 118" stroke="#e7a52a" stroke-width="1.3" fill="none"/>';
   for(const x of [103,117,131])bg+=star(x,342,4.5,"#fbe09b");
  }
  // River artwork is static, contains no sample identity or signature.
  const bridge=await pdf.embedJpg(Uint8Array.from(Buffer.from(CERTIFICATE_RIVER,"base64")));
  const t=await canvas(pdf,font,W,H,bg);
  t.img(bridge,35,480,419,146);t.txt("Ref No.: "+s.memberNumber,57,46,12,190,N,"left","bold");t.txt("Date of Issue: "+i.issueDate,748,46,12,213,Ink,"right","bold");
  t.img(logo,249,43,89,86);brandWord(t,brand.displayName,352,40,260,48,"serif");t.txt("F o u n d a t i o n",350,92,19,265,N,"center","serif");t.txt("PEOPLE | SERVICE | A BETTER TOMORROW",351,119,9,265,N,"center","bold");
  ["EDUCATION","HEALTH","LIVELIHOOD","ENVIRONMENT","COMMUNITY"].forEach((v,n)=>t.txt(v,636,57+n*15,9,88,N,"left","bold"));t.txt("Together",746,64,22,159,N,"center","italic");t.txt("for a",746,86,17,159,N,"center","italic");t.txt("Brighter Tomorrow",737,104,21,200,N,"center","italic");
  t.txt(title+" CERTIFICATE",207,167,29,642,White,"center","serif");t.txt("PROUD TO WELCOME YOU TO THE CAREGANGA FAMILY",279,215,12,468,N,"center","serif");
  t.txt("ACTIVE",70,287,13,94,"#fbe09b","center","bold");t.txt(role.toUpperCase(),69,309,14,96,"#fbe09b","center","bold");if(i.revision!==3)t.txt("★ ★ ★",73,329,12,88,"#fbe09b","center");
  t.txt("This is to certify that",307,247,15,385,Ink,"center","serif");t.txt(s.name,309,270,43,380,N,"center",i.revision===3?"italic":"regular");t.txt("is a valued "+role.toLowerCase()+" of "+brand.displayName+" as a",289,329,12,418,N,"center","serif");t.txt(active,389,356,15,217,N,"center","bold");
  [[role+" ID",s.memberNumber],[role+" Name",s.name],[program+" Type",s.plan],["Date of Joining",i.joinedDate],["Validity",i.validity]].forEach(([a,b],n)=>{t.txt(a,752,260+n*28,9,80,Grey,"left","bold");t.txt(":",835,260+n*28,9,6);t.txt(b,845,260+n*28,9,110,Ink,"left","bold");});
  ["We appreciate your support and commitment to our mission of working for education, health,","livelihood, environment and community development. Together, we can create a better,","brighter and more compassionate society."].forEach((v,n)=>t.txt(v,290,384+n*11,9.6,423,Grey,"center","serif"));
  [["Education","For All"],["Better","Healthcare"],["Sustainable","Livelihood"],["Stronger","Communities"],["A Cleaner","Environment"]].forEach(([a,b],n)=>{t.txt(a,295+n*91,472,10,73,N,"center","bold");t.txt(b,295+n*91,484,10,73,N,"center","bold");});
  t.img(signature,470,507,105,45);t.img(seal,473,477,105,105);t.txt(brand.signatoryName,450,577,12,175,N,"center","bold");t.txt(brand.displayName,450,592,11,175,N,"center","bold");
  QR(t.p,835,431,79,H); // Decorative medallion uses the configured Foundation logo, never a copied seal.
  const rosette=Array.from({length:64},(_,n)=>{const a=n*Math.PI/32,r=n%2?57:62;return (63+Math.cos(a)*r).toFixed(2)+","+(63+Math.sin(a)*r).toFixed(2)}).join(" ");
  const medal=await art(pdf,126,126,(i.revision===3?'<polygon points="'+rosette+'" fill="url(#gold)" stroke="#b27b17" stroke-width="1.5"/>':'<circle cx="63" cy="63" r="61" fill="url(#gold)"/>')+'<circle cx="63" cy="63" r="53" fill="none" stroke="#965b12" stroke-width="2"/><circle cx="63" cy="63" r="47" fill="none" stroke="#965b12" stroke-width="1"/>');t.p.drawImage(medal,{x:812,y:H-508-126,width:126,height:126});t.img(logo,835,532,79,79);
 }else{
  const W=768,H=1024;
  let bg=line(44,132,725,132,Gold,2.1)+'<path d="M48 145L109 157V206L48 185 62 167Z" fill="url(#gold)"/><path d="M720 145L659 157V206L720 185 706 167Z" fill="url(#gold)"/>'+round(107,157,555,50,3,"url(#navy)")+round(419,251,305,194,13,Pale,"#b8d0e9")+round(419,251,305,64,13,"url(#navy)")+round(419,302,305,13,0,N)+round(621,271,91,25,12,"#00a373")+round(419,414,305,31,0,"#1153a0")+round(419,457,305,81,12,"#eaf9f1","#d8eee3");
  const sec=(y:number,ic:string)=>round(44,y,680,34,7,"#eaf2fc","#d5e4f3")+tile(ic,52,y+6,34,N,5);
  bg+=sec(550,"crown")+sec(709,"file")+sec(870,"megaphone");
  const cols=["#ed0050","#008cc5","#00a273","#ff9800","#8614e9","#009e99"],pales=["#fff0f3","#edf9ff","#e9fbf2","#fff8e4","#f6f0ff","#e7fbf7"];
  ["users","book","calendar","network","award","cap"].forEach((v,n)=>{let x=44+n*115.5;bg+=round(x,592,108,109,11,pales[n],"#e1e9ed")+tile(v,x+25,600,58,cols[n],9);});
  bg+=round(44,751,365,108,9,"#f8fafc","#e3e8ef")+round(420,751,304,108,9,"#eff9fc","#d7e8ef");
  for(let n=1;n<5;n++)bg+=line(45,751+n*21.5,408,751+n*21.5,"#e8edf2");
  bg+=tile("info",431,763,22,"#2566ee");
  ["globe","facebook","camera","play"].forEach((v,n)=>bg+=tile(v,44+n*173,915,36,["#0088bd","#1877f2","#b23bb0","#e60000"][n]));
  bg+=round(15,961,738,50,0,"url(#navy)") + icons("pin",45,977,17)+line(492,969,492,1004,"#47698d");
  const t=await canvas(pdf,font,W,H,bg);
  t.img(logo,59,26,98,94);brandWord(t,brand.displayName,177,24,258,43);t.txt("Foundation",177,75,24,258,N,"left","bold");t.txt("PEOPLE | SERVICE | A BETTER TOMORROW",177,104,9,265,N,"left","bold");if(s.foundationRegistration)t.txt(s.foundationRegistration,177,117,8,267,Grey,"right","bold");
  t.txt("Together",569,19,28,151,N,"right","italic");t.txt("for a",569,53,16,151,N,"right","italic");t.txt("Better Tomorrow",555,82,23,165,N,"right","italic");
  ["EDUCATION","HEALTH","LIVELIHOOD","ENVIRONMENT","COMMUNITY"].forEach((v,n)=>t.txt(v,470,40+n*12,8,88,Grey,"left","bold"));
  t.txt(title+" WELCOME LETTER",109,165,24,551,White,"center","bold");t.txt("W E L C O M E   T O   T H E   C A R E G A N G A   F A M I L Y",109,190,9,551,White,"center","bold");
  t.txt("Ref No.: "+s.memberNumber,44,221,10.5,420,Ink,"left","bold");t.txt("Date: "+i.issueDate,537,221,10.5,187,Ink,"right","bold");
  t.txt("Dear "+s.name+",",44,249,14,355,N,"left","bold");t.txt("Welcome to "+brand.displayName+"!",44,265,14,355,N,"left","bold");
  let next=t.wrap("Thank you for joining us as an active "+role.toLowerCase()+". Your support strengthens our mission of working for education, health, livelihood, environment and community development. Together, we can create a better, brighter and more compassionate society.",44,282,11.5,354,13,5,Grey);
  next=t.wrap("As a valued "+role.toLowerCase()+", you are part of a growing movement of changemakers who believe in people, service and a better tomorrow.",44,next+6,11.5,354,13,3,Grey);
  next=t.wrap("We look forward to your active participation, guidance and continued support in our journey.",44,next+6,11.5,354,13,2,Grey);
  t.txt("Warm regards,",44,422,11.5,350,Grey,"left","bold");t.img(signature,67,434,65,34);t.img(seal,71,433,52,43);t.txt(brand.signatoryName,44,475,11,350,N,"left","bold");t.txt(brand.displayName,44,489,10,350,Grey);
  t.img(logo,245,408,175,141,.045);t.img(logo,446,262,43,42);t.txt(brand.displayName,504,265,17,114,White,"left","bold");t.txt(active,621,279,8,91,White,"center","bold");
  if(portrait)t.img(portrait,430,335,58,60);else t.txt("Photo unavailable",428,359,7,65,Grey,"center");
  t.txt(role.toUpperCase()+" ID",499,326,8,151,Grey,"left","bold");t.txt(s.memberNumber,499,339,10,151,N,"left","bold");t.txt(role.toUpperCase()+" NAME",499,354,8,151,Grey,"left","bold");t.txt(s.name,499,366,10,151,Ink,"left","bold");t.txt("Joined: "+i.joinedDate,499,381,8,147,Grey);t.txt("Valid: "+i.validity,499,394,8,150,Grey);QR(t.p,663,340,46,H);
  t.txt("PEOPLE | SERVICE | A BETTER TOMORROW",419,426,8,305,White,"center","bold");t.txt("“Your service is not just a support, it is a step towards a",432,473,11,281,Grey,"left","italic");t.txt("stronger, kinder and more empowered society.”",432,489,11,281,Grey,"left","italic");t.txt("— "+brand.displayName,432,516,10,280,G,"right","bold");
  t.txt("YOUR "+title+" BENEFITS",96,561,12,620,N,"left","bold");t.txt("IMPORTANT INFORMATION",96,720,12,620,N,"left","bold");t.txt("LET'S STAY CONNECTED",96,881,12,620,N,"left","bold");
  const benefits=volunteer?[["Be Part of a Social","Impact Movement"],["Field Experience &","Community Outreach"],["Participation in","Events & Campaigns"],["Networking with","Like-Minded Changemakers"],["Recognition &","Certificate of Service"],["Volunteer Training &","Skill Development"]]:[["Social Impact","Movement"],["Exclusive Programs","& Updates"],["Events &","Volunteer Drives"],["Networking with","Like-Minded Members"],["Recognition &","Member Certificate"],["Learning &","Opportunities"]];
  benefits.forEach(([a,b],n)=>{let x=48+n*115.5;t.txt(a,x,665,8.6,100,Ink,"center","bold");t.txt(b,x,678,8.6,100,Ink,"center","bold");});
  [[role+" ID",s.memberNumber],[program+" Type",volunteer?"Volunteer (Free)":s.plan],["Joining Date",i.joinedDate],[volunteer?"Contribution":"Membership Fee",volunteer?"Free (Voluntary Service)":s.currency+" "+(BigInt(s.feeMinor)/100n)+"."+String(BigInt(s.feeMinor)%100n).padStart(2,"0")],["Validity",i.validity]].forEach(([a,b],n)=>{t.txt(a,55,757+n*21.5,10,108,Ink,"left","bold");t.txt(b,168,757+n*21.5,10,231,n===0?N:Ink,"left",n===0?"bold":"regular");});
  t.txt("Note:",462,764,10,250,Ink,"left","bold");t.wrap("This is a system-generated Welcome Letter and serves as proof of your enrollment with "+brand.displayName+". Please keep this letter and your ID for future reference. Your participation is subject to the Foundation's Terms & Conditions and Code of Conduct.",462,780,9.5,251,13,5,Grey);
  [["Visit Our Website",site],["Follow Us on Facebook","/caregangafoundation"],["Follow Us on Instagram","/caregangafoundation"],["Subscribe on YouTube","/caregangafoundation"]].forEach(([a,b],n)=>{t.txt(a,89+n*173,920,9,126,Grey);t.txt(b,89+n*173,934,9,126,Ink,"left","bold");});
  t.txt("Registered Office:",69,974,9,407,White,"left","bold");t.wrap(address,69,987,9,411,12,2,White);t.img(logo,511,974,22,22);t.txt(brand.displayName,542,976,13,201,White,"right","bold");t.txt("PEOPLE | SERVICE | A BETTER TOMORROW",538,991,7,205,White,"right","bold");
 }
}
const CERTIFICATE_RIVER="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";

/** Public website QR only. It contains no personal or payment identifier. */
const WEBSITE_QR=[0x0,0x0,0x0,0x0,0x1fc387f0,0x1045f410,0x175925d0,0x1758e5d0,0x175615d0,0x1057b410,0x1fd557f0,0x1a5000,0x17c4e7c0,0x6879220,0x156ee7b0,0x3165c10,0x19e7cd70,0x1a989aa0,0x106f77b0,0x16926310,0x10f63f40,0x11b180,0x1fc4d570,0x105591b0,0x17557f70,0x17541df0,0x175f00d0,0x10427f90,0x1fde0ff0,0x0,0x0,0x0,0x0];
export async function drawClientPaymentSlip(i:{pdf:PDFDocument;font:PDFFont;logo:PDFImage|null;source:MembershipPaymentSlipSource;displayName:string;words:string;amount:string;date:string}){
 const {pdf,font,logo,source:s}=i,W=1024,H=725,zero=BigInt(s.feeMinor)===0n,mode=zero?"NO FEE DUE":s.paymentMode==="RAZORPAY"?"RAZORPAY":"BANK COLLECTION",pink="#edb9c5",cream="#fcf6e9";
 const frame=(x:number,y:number,w:number,h:number)=>round(x,y,w,h,7,White,pink,1.4);
 let bg=round(18,18,988,688,10,White,Red,1.7)+round(294,99,457,72,7,cream,"#ecdec1",1.1)+frame(778,80,207,33)+frame(778,122,207,31)+frame(40,208,945,43)+frame(40,278,463,154)+frame(521,278,464,31)+frame(521,319,464,31)+frame(521,360,464,31)+frame(40,459,351,62)+frame(405,459,260,62)+frame(680,459,305,62)+round(40,546,945,43,7,cream,"#ecdec1")+frame(758,620,227,69);
 for(let n=0;n<6;n++)bg+=line(125,308+n*23,486,308+n*23,"#8cb3e0",.8);
 bg+=round(891,217,23,23,3,"#dd1d42")+line(722,498,944,498,"#8cb3e0");
 let qr="";for(let y=0;y<WEBSITE_QR.length;y++)for(let x=0;x<33;x++)if(Math.floor(WEBSITE_QR[y]/2**(32-x))%2)qr+='<rect x="'+x+'" y="'+y+'" width="1" height="1" fill="#000"/>';
 bg+='<g transform="translate(765 620) scale(2.07)">'+qr+'</g>';
 // Floating section labels interrupt the light pink frame in the same style as the supplied receipt.
 const floating=[["Membership Fee",450,200,124],["Member Details",213,271,116],["Temporary Receipt Details",654,271,198],["Membership Plan",689,312,128],["Payment Details",689,353,129],["Company Registration Details",116,452,205],["Mode of Payment",467,452,144]] as const;
 for(const [,x,y,w] of floating)bg+=round(x,y,w,15,0,White);
 const t=await canvas(pdf,font,W,H,bg);if(logo)t.img(logo,116,57,74,69);
 brandWord(t,i.displayName,309,42,330,40);t.txt("Foundation",577,42,40,178,N,"left","bold");t.txt("EMPOWERING LIVES THROUGH EDUCATION AND HEALTHCARE",330,83,9,385,N,"center","bold");
 t.txt(i.displayName,40,146,17,227,N,"center","bold");t.txt("EMPOWERING LIVES THROUGH EDUCATION AND",40,166,8,227,N,"center","bold");t.txt("HEALTHCARE",40,177,8,227,N,"center","bold");
 t.txt("Registered Address",294,107,13,457,N,"center","bold");t.wrap(s.postalAddress||"Not configured",310,124,11,425,13,2,Ink,"bold");t.txt(s.officialContact||"Official contact not configured",306,153,9,433,Ink,"center");t.txt("Membership Receipt / Ref.",778,62,12,207,Red,"center","bold");t.txt(s.applicationNumber,778,89,13,207,Ink,"center","bold");t.txt("Date",791,131,13,53,N,"left","bold");t.txt(i.date,850,131,12,126,Ink,"right","bold");
 for(const [label,x,y,w] of floating)t.txt(label,x,y+1,12,w,Red,"center","bold");
 t.txt("Rupees",57,222,14,62,N,"left","bold");t.txt(i.words,124,223,13,749,Ink,"left","bold");t.txt("₹",891,220,13,23,White,"center","bold");t.txt(i.amount,918,219,18,51,Ink,"right","bold");
 const rows=[["Name",s.name],["Address",s.address],["Mobile",s.mobile],["Email",s.email??"Not provided"],["PAN","Not recorded"],["GSTIN","Not recorded"]];
 rows.forEach(([a,b],n)=>{t.txt(a,58,293+n*23,12,59,Ink,"left","bold");t.txt(":",117,293+n*23,12,7,Ink);t.txt(b,127,293+n*23,11.5,358,Ink,"left",n===0?"bold":"regular");});
 t.txt("Transaction ID: "+(s.bankReference??"Not applicable"),535,286,11,436,Ink,"center","bold");t.txt("Plan: "+s.plan,535,327,11,436,Ink,"center","bold");t.txt(zero?"No payment collected":s.paymentMode==="RAZORPAY"?"Razorpay capture confirmed":"Verified bank collection",535,368,11,436,Ink,"center","bold");
 t.txt("Registration: "+(s.registrationRef??"Not configured"),50,475,11,331,Ink,"center","bold");t.txt("Authority: "+(s.registrationAuthority??"Not configured"),50,494,10,331,Ink,"center");
 t.txt(mode,405,482,13,260,Ink,"center","bold");t.txt("Computer-generated acknowledgement",686,478,11,294,Ink,"center","bold");t.txt("No handwritten signature applied",686,504,9,294,Grey,"center");
 t.txt(s.legalName||i.displayName,50,555,11,925,Ink,"center","bold");t.txt("Payment acknowledgement only. Not a tax receipt, bank settlement confirmation or proof of membership activation.",50,572,10,925,Ink,"center");
 t.txt("Please note:",44,619,11,687,N,"left","bold");
 ["This document acknowledges the accepted membership fee and current verified payment source.","No payment was collected when the accepted fee is zero.","For changes or refunds, check the current membership record.","This is a computer-generated document and does not require a copied signature.","For any queries, use the Foundation's configured official contact."].forEach((v,n)=>t.txt(v,56,634+n*11,8.7,684,Ink));
 t.txt("Scan to visit",839,636,10,135,Ink,"left","bold");t.txt("our website",839,649,10,135,Ink,"left","bold");t.txt("https://careganga.com",839,662,10,135,N,"left","bold");
 // Preserve long values rather than silently truncating the receipt's source.
 const long=rows.filter(([,v])=>font.widthOfTextAtSize(esc(v),11.5)>358);
 if(long.length){const extra=await canvas(pdf,font,W,H,"");extra.txt("Membership payment slip — continued",42,35,22,940,N,"left","bold");extra.txt("Reference: "+s.applicationNumber,42,66,12,940,N);let y=100;for(const [label,value] of long){extra.txt(label,42,y,13,940,Red,"left","bold");y=extra.wrap(value,42,y+22,12,940,16,25,Ink)+18;}}
}
