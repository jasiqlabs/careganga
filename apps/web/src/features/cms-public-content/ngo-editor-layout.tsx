import type {ReactNode} from "react";

/** Keep the existing editor and private draft renderer mounted together. */
export function CmsNgoEditorLayout({children,preview}:{children:ReactNode;preview?:ReactNode}){
 return <div className="cg-ngo-editor-layout" style={{display:"grid",gridTemplateColumns:preview?"repeat(auto-fit,minmax(min(100%,420px),1fr))":"minmax(0,1fr)",gap:16,alignItems:"start",minWidth:0}}>
  <div aria-label="NGO content editing fields" style={{minWidth:0}}>{children}</div>
  {preview&&<aside aria-label="Live Preview" style={{minWidth:0,border:"1px solid #E2E8F0",borderRadius:12,padding:12,background:"#fff"}}>
   <h3 style={{fontSize:15,margin:"0 0 12px",color:"#172033"}}>Live Preview</h3>
   {preview}
  </aside>}
 </div>;
}
