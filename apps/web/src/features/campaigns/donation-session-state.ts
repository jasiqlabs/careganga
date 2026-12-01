/** Resolve only from the original authenticated donation status endpoint. */
export function donationSessionState(raw:unknown):"RESOLVED"|"UNRESOLVED"|"UNKNOWN"{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return "UNKNOWN";
 const x=raw as Record<string,unknown>;
 if(typeof x.status!=="string"||typeof x.received!=="boolean"||
    (x.paymentVerified!==undefined&&typeof x.paymentVerified!=="boolean"))return "UNKNOWN";
 if(x.received===true||x.paymentVerified===true||["FAILED","EXPIRED"].includes(x.status))return "RESOLVED";
 return ["REQUESTED","LINK_READY","PAYMENT_PENDING","VERIFIED_EXTERNAL","RECONCILIATION_PENDING"].includes(x.status)?"UNRESOLVED":"UNKNOWN";
}
