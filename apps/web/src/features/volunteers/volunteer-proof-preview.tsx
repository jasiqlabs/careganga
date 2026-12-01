"use client";
import {useEffect,useState} from "react";
import {Eye,FileText,X} from "lucide-react";
/** The existing staff-only download endpoint is the only source. Never persist private bytes. */
export function VolunteerProofPreview({url,label,status,portrait=false,fallback}:{url?:string;label:string;status?:string;portrait?:boolean;fallback?:string}){
 const [src,setSrc]=useState(""),[kind,setKind]=useState<"image"|"pdf"|"none">("none"),[open,setOpen]=useState(false);
 useEffect(()=>{
  setSrc("");setKind("none");setOpen(false);if(!url)return;
  const controller=new AbortController();let objectUrl="";
  const clear=()=>{controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl="";setSrc("");setOpen(false);};
  const hide=()=>{if(document.visibilityState!=="visible")clear();};
  document.addEventListener("visibilitychange",hide);
  void fetch(url,{cache:"no-store",signal:controller.signal}).then(async r=>{
   if(!r.ok)return;const type=(r.headers.get("content-type")??"").split(";")[0].trim();
   if(type==="application/pdf"){if(!controller.signal.aborted)setKind("pdf");return;}
   if(!["image/jpeg","image/png","image/webp"].includes(type))return;
   const blob=await r.blob();if(controller.signal.aborted||document.visibilityState!=="visible"||blob.size<1||blob.size>10485760)return;
   objectUrl=URL.createObjectURL(blob);setSrc(objectUrl);setKind("image");
  }).catch(()=>{});
  return()=>{controller.abort();document.removeEventListener("visibilitychange",hide);if(objectUrl)URL.revokeObjectURL(objectUrl);};
 },[url]);
 if(portrait)return <div className="cg-va-portrait">{src?<img src={src} alt="Volunteer profile"/>:<span>{fallback??"V"}</span>}</div>;
 return <><div className="cg-va-document-preview">{status&&<span className={"cg-vol-status cg-vol-status-"+status.toLowerCase()}>{status==="VERIFIED"?"Verified":status==="REJECTED"?"Rejected":"Pending"}</span>}{src&&kind==="image"?<button type="button" className="cg-va-preview-image" aria-label={"Preview "+label} onClick={()=>setOpen(true)}><img src={src} alt={label}/><span><Eye size={13}/> Preview</span></button>:<div className="cg-va-file-symbol"><FileText size={28}/><small>{kind==="pdf"?"PDF document":"Protected document"}</small></div>}</div>{open&&src&&<div className="cg-vol-modal-backdrop"><section className="cg-vol-modal cg-va-proof-modal" role="dialog" aria-modal="true" aria-label={label}><header><h2>{label}</h2><button type="button" aria-label="Close preview" onClick={()=>setOpen(false)}><X size={18}/></button></header><img src={src} alt={label}/></section></div>}</>;
}
