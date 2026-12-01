import {PDFDocument} from "pdf-lib";
import {ServiceUnavailableException} from "@nestjs/common";
export type VolunteerCardSide="front"|"back";
/** Render a view-only crop from the immutable issued card. Never generate or alter the official verification code. */
export async function selectVolunteerCardSide(bytes:Buffer,side:VolunteerCardSide):Promise<Buffer>{
 const source=await PDFDocument.load(bytes,{updateMetadata:false});
 if(!/^CG19-VOLUNTEER:.*:CARD$/.test(source.getSubject()??""))throw new ServiceUnavailableException("Official volunteer card source unavailable.");
 const target=await PDFDocument.create(),pages=source.getPages();
 if(pages.length===2){
  const [p]=await target.copyPages(source,[side==="front"?0:1]);target.addPage(p);
 }else if(pages.length===1){
  const p=pages[0],{width,height}=p.getSize();
  // Coordinates in the original renderer, not arbitrary half-page cuts.
  const bounds=width===1024&&height===662
   ?{left:side==="front"?15:442,right:side==="front"?419:846,bottom:15,top:646}
   :width===842&&height===595
   ?{left:side==="front"?25:429,right:side==="front"?413:817,bottom:14,top:581}
   :null;
  if(!bounds)throw new ServiceUnavailableException("This official card layout does not support side preview.");
  const embedded=await target.embedPage(p,bounds),out=target.addPage([bounds.right-bounds.left,bounds.top-bounds.bottom]);
  out.drawPage(embedded,{x:0,y:0,width:out.getWidth(),height:out.getHeight()});
 }else throw new ServiceUnavailableException("Official volunteer card page count unavailable.");
 target.setTitle("CareGanga volunteer card — "+side+" view");target.setSubject((source.getSubject()??"")+":PREVIEW:"+side);
 const out=Buffer.from(await target.save({useObjectStreams:false}));
 if(out.length<5||out.length>10485760)throw new ServiceUnavailableException("Volunteer card side preview unavailable.");
 return out;
}
