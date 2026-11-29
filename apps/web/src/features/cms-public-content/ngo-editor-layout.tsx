import type {ReactNode} from "react";

export type NgoPreviewDevice="DESKTOP"|"TABLET"|"MOBILE";

/** Shared original U30 cards: only real, owner-backed fields belong here. */
export function NgoEditorCard({title,children,id}:{title:string;children:ReactNode;id?:string}){
 return <section id={id} aria-label={title} style={{display:"grid",gap:10,minWidth:0,padding:14,border:"1px solid #E2E8F0",borderRadius:12,background:"#fff",boxShadow:"0 1px 2px rgba(15,23,42,.06)"}}>
  <h4 style={{fontSize:13,fontWeight:700,color:"#172033",margin:0,display:"flex",alignItems:"center",gap:8}}><span aria-hidden="true" style={{width:24,height:24,display:"grid",placeItems:"center",background:"#EEF2FF",color:"#4F46E5",borderRadius:6}}>▤</span>{title}</h4>
  {children}
 </section>;
}
export function NgoEditorGrid({children,min=155}:{children:ReactNode;min?:number}){
 return <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,"+min+"px),1fr))",gap:10,minWidth:0,alignItems:"start"}}>{children}</div>;
}

/** Keep the existing editor and private draft renderer mounted together. */
export function CmsNgoEditorLayout({children,preview}:{children:ReactNode;preview?:ReactNode}){
 return <div className="cg-ngo-editor-layout" style={{display:"grid",gridTemplateColumns:preview?"repeat(auto-fit,minmax(min(100%,420px),1fr))":"minmax(0,1fr)",gap:12,alignItems:"start",minWidth:0}}>
  <div aria-label="NGO content editing fields" style={{minWidth:0}}>{children}</div>
  {preview&&<aside aria-label="Live Preview" style={{minWidth:0,border:"1px solid #E2E8F0",borderRadius:12,padding:12,background:"#fff"}}>
   <h3 style={{fontSize:15,margin:"0 0 12px",color:"#172033"}}>Live Preview</h3>
   {preview}
  </aside>}
 </div>;
}

/** Width-constrained preview, not an assertion of a physical device viewport. */
export function NgoPreviewFrame({device,children}:{device:NgoPreviewDevice;children:ReactNode}){
 return <div className={device==="MOBILE"?"cg-cms-preview-mobile":"cg-cms-preview-desktop"} style={{width:"100%",maxWidth:device==="MOBILE"?390:device==="TABLET"?768:undefined,margin:"0 auto",minWidth:0}}>{children}</div>;
}
