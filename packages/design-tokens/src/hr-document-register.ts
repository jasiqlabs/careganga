/** Shared display projection for already authorized HR document rows. Never infer provider delivery. */
export type HrRegisterRow={reference?:string;kind:string;status:string;recipient?:string;snapshot?:{recipient?:string;branch?:string;department?:string|null;issueDate?:string;letterDetails?:{subject?:string}};document?:{status:string;receiptStatus:string;dispatch:{channel:string;status:string}[]}|null};
export const hrRegisterTabs=[{value:"ALL",label:"All letters"},{value:"DRAFT",label:"Drafts"},{value:"SUBMITTED",label:"Pending approval"},{value:"ISSUED",label:"Issued"},{value:"DISPATCHED",label:"Dispatched"},{value:"RECEIVED_COPY_VERIFIED",label:"Receipt uploaded"}] as const;
export function hrDocumentDispatched(row:HrRegisterRow){return row.document?.status==="ISSUED"&&row.document.dispatch.some(d=>["IN_APP","SENT_TO_PROVIDER","DELIVERED"].includes(d.status));}
export function hrRegisterStatus(row:HrRegisterRow,filter:string){return filter==="ALL"||(filter==="DISPATCHED"?hrDocumentDispatched(row):row.status===filter||row.document?.status===filter||row.document?.receiptStatus===filter);}
export function hrDateValid(s:string){return /^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+"T00:00:00Z"))&&new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s;}
export function hrRegisterDatesValid(from:string,to:string){return (!from||hrDateValid(from))&&(!to||hrDateValid(to))&&(!from||!to||from<=to);}
export function hrDocumentSubject(row:HrRegisterRow,label:string){const s=row.snapshot?.letterDetails?.subject;return typeof s==="string"&&s.trim()?s:label;}
export function hrRegisterMatches(row:HrRegisterRow,filters:{type:string;department:string;from:string;to:string;status:string;search:string},label:string){const date=row.snapshot?.issueDate;return hrRegisterDatesValid(filters.from,filters.to)&&(filters.type==="ALL"||row.kind===filters.type)&&(filters.department==="ALL"||row.snapshot?.department===filters.department)&&(!filters.from||!!date&&date>=filters.from)&&(!filters.to||!!date&&date<=filters.to)&&hrRegisterStatus(row,filters.status)&&[row.reference&&/^CG-HR-DOC-[0-9]{6,}$/.test(row.reference)?row.reference:"",hrDocumentSubject(row,label),label,row.snapshot?.recipient??row.recipient??"",row.snapshot?.branch??"",row.snapshot?.department??""].join(" ").toLowerCase().includes(filters.search.trim().toLowerCase());}
export function hrRegisterCards(rows:readonly HrRegisterRow[],month:string){return [{label:"Total documents",count:rows.length},{label:"Pending approval",count:rows.filter(r=>r.status==="SUBMITTED").length},{label:"Issued documents",count:rows.filter(r=>r.document?.status==="ISSUED").length},{label:"Awaiting receipt",count:rows.filter(r=>r.document?.status==="ISSUED"&&r.document.receiptStatus==="AWAITING_ACKNOWLEDGEMENT").length},{label:"Received copies",count:rows.filter(r=>r.document?.receiptStatus==="RECEIVED_COPY_VERIFIED").length},{label:"This month",count:rows.filter(r=>r.document?.status==="ISSUED"&&r.snapshot?.issueDate?.slice(0,7)===month).length}];}
export function hrRegisterMonth(now:Date=new Date()){return new Date(now.getTime()+330*60000).toISOString().slice(0,7);}

export type HrRegisterFilters={type:string;department:string;from:string;to:string;status:string;search:string};
export const hrRegisterDefaults:HrRegisterFilters={type:"ALL",department:"ALL",from:"",to:"",status:"ALL",search:""};
export type HrRegisterSummary={total:number;pending:number;issued:number;awaiting:number;received:number;this_month:number;filtered:number;departments:string[]};
export function readHrRegisterSummary(raw:unknown):HrRegisterSummary|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const x=raw as Record<string,unknown>;
 if(!["total","pending","issued","awaiting","received","this_month","filtered"].every(k=>typeof x[k]==="number"&&Number.isSafeInteger(x[k])&&Number(x[k])>=0))return null;
 if(!Array.isArray(x.departments)||!x.departments.every(d=>typeof d==="string"&&d.length<=180))return null;
 if(["pending","issued","awaiting","received","this_month","filtered"].some(k=>Number(x[k])>Number(x.total)))return null;
 return x as HrRegisterSummary;
}
export function hrRegisterServerCards(summary:HrRegisterSummary){
 return hrRegisterCards([],"").map((card,i)=>({...card,count:[summary.total,summary.pending,summary.issued,summary.awaiting,summary.received,summary.this_month][i]}));
}
export function hrRegisterQuery(offset:number,limit:number,family:string,fixedKind:string|undefined,f:HrRegisterFilters){
 return "?"+new URLSearchParams({register:"1",offset:String(offset),limit:String(limit),family,kind:fixedKind??f.type,department:f.department==="ALL"?"":f.department,from:f.from,to:f.to,status:f.status,search:f.search.trim()}).toString();
}
export function hrBusinessDocumentNo(ref:unknown){return typeof ref==="string"&&/^CG-HR-DOC-[0-9]{6,}$/.test(ref)?ref:"";}
export function hrRegisterCsv(rows:readonly HrRegisterRow[],label:(s:string)=>string){
 const cell=(v:unknown)=>{let s=String(v??"").replace(/[\u0000-\u001f\u007f]/g," ");if(/^\s*[=+\-@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
 return [["Memo number","Subject","Department","Recipient","Issue date","Status"],...rows.map(x=>[hrBusinessDocumentNo(x.reference),hrDocumentSubject(x,label(x.kind)),x.snapshot?.department??"",x.snapshot?.recipient??x.recipient??"",x.snapshot?.issueDate??"",label(x.document?.status??x.status)])].map(row=>row.map(cell).join(",")).join("\r\n");
}
