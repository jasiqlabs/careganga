/** Resolve only from the original authenticated donation status endpoint. */
export function donationSessionState(raw:unknown):"RESOLVED"|"UNRESOLVED"|"UNKNOWN"{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return "UNKNOWN";
 const x=raw as Record<string,unknown>;
 if(typeof x.status!=="string"||typeof x.received!=="boolean"||
    (x.paymentVerified!==undefined&&typeof x.paymentVerified!=="boolean"))return "UNKNOWN";
 const posted=["RECEIVED_POSTED","REFUNDED_FULL","REFUNDED_PARTIAL"].includes(x.status);
 if(posted)return x.received===true?"RESOLVED":"UNKNOWN";
 if(x.received===true)return "UNKNOWN";
 if(["FAILED","EXPIRED"].includes(x.status))return x.paymentVerified===true?"UNKNOWN":"RESOLVED";
 if(x.paymentVerified===true)return ["VERIFIED_EXTERNAL","RECONCILIATION_PENDING"].includes(x.status)?"RESOLVED":"UNKNOWN";
 return ["REQUESTED","LINK_READY","PAYMENT_PENDING","VERIFIED_EXTERNAL","RECONCILIATION_PENDING"].includes(x.status)?"UNRESOLVED":"UNKNOWN";
}
