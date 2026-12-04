import type {ReactNode} from "react";

/** Shared semantic table frame. Data, authorization, sorting and mutations remain with the owning module. */
export function AdminDataTable({label,children,empty=false,emptyMessage="No matching records.",className=""}:{label:string;children:ReactNode;empty?:boolean;emptyMessage?:ReactNode;className?:string}){
 return <div className={"cg-admin-table "+className}><div className="cg-admin-table-scroll" tabIndex={0} role="region" aria-label={label}><table className="cg-fin-table cg-admin-data-table" aria-label={label}>{children}</table></div>{empty&&<div className="cg-admin-table-empty" role="status">{emptyMessage}</div>}</div>;
}
/** Pagination does not assume a total when the server has not supplied one. */
export function AdminTablePagination({offset,count,total,pageSize,nextOffset,busy=false,onPage}:{offset:number;count:number;total?:string|number|null;pageSize:number;nextOffset:number|null;busy?:boolean;onPage:(offset:number)=>void}){
 return <div className="cg-admin-table-pagination"><span>{count?"Showing "+(offset+1)+"–"+(offset+count):"No entries displayed"}{total!=null?" of "+total:""}</span><div><button type="button" aria-label="Previous page" disabled={busy||offset===0} onClick={()=>onPage(Math.max(0,offset-pageSize))}>‹</button><span aria-current="page">Page {Math.floor(offset/pageSize)+1}</span><button type="button" aria-label="Next page" disabled={busy||nextOffset===null} onClick={()=>{if(nextOffset!==null)onPage(nextOffset);}}>›</button></div></div>;
}
export function AdminStatus({children,tone="neutral"}:{children:ReactNode;tone?:"neutral"|"success"|"warning"|"danger"|"info"}){
 return <span className={"cg-admin-status cg-admin-status-"+tone}>{children}</span>;
}
