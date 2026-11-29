export type HrDocumentHistoryEntry={action:string;at:string;actor:string|null};
export type HrDocumentDispatchEntry={channel:string;status:string;requestedAt?:string;actor?:string|null};
export type HrReceivedCopy={mime:string;scannedAt:string};
export type HrDocumentDetailFields={history?:HrDocumentHistoryEntry[];receivedCopies?:HrReceivedCopy[];historyTruncated?:boolean;dispatchTruncated?:boolean;receivedCopiesTruncated?:boolean};
const isRecord=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const date=(v:unknown)=>typeof v==="string"&&Number.isFinite(Date.parse(v));
export function validHrDocumentDetail(v:unknown,ref:string):boolean{
 if(!isRecord(v)||v.reference!==ref||typeof v.kind!=="string"||typeof v.status!=="string"||!Number.isSafeInteger(v.revision)||!isRecord(v.snapshot))return false;
 if(!Array.isArray(v.history)||v.history.length>100||!v.history.every(e=>isRecord(e)&&typeof e.action==="string"&&date(e.at)&&(e.actor===null||typeof e.actor==="string")))return false;
 if(!Array.isArray(v.receivedCopies)||v.receivedCopies.length>50||!v.receivedCopies.every(e=>isRecord(e)&&typeof e.mime==="string"&&date(e.scannedAt)))return false;
 if(v.document===null)return true;
 return isRecord(v.document)&&typeof v.document.documentRef==="string"&&typeof v.document.status==="string"&&typeof v.document.receiptStatus==="string"&&Array.isArray(v.document.dispatch)&&v.document.dispatch.length<=50&&v.document.dispatch.every(e=>isRecord(e)&&typeof e.channel==="string"&&typeof e.status==="string"&&date(e.requestedAt));
}
export const hrHistoryLabel=(s:string)=>({DRAFT_CREATED:"Draft created",SUBMITTED:"Submitted for approval",FINAL_APPROVED:"Approved",RETURNED:"Returned for changes",REJECTED:"Rejected",ISSUE_PENDING:"Issuance requested",ISSUED:"Issued",ISSUE_UNKNOWN:"Issuance outcome uncertain",REVOKED:"Revoked",ACKNOWLEDGED:"Receipt acknowledged"} as Record<string,string>)[s]??"Recorded document event";
export function hrDetailDate(v:string|undefined|null,includeTime=false){
 if(!v||!date(v))return "—";
 return new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",day:"2-digit",month:"short",year:"numeric",...(includeTime?{hour:"2-digit",minute:"2-digit",hour12:true}: {})}).format(new Date(v));
}
