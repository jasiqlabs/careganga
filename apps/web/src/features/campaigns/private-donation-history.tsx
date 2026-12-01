"use client";
import {useState,useRef,type FormEvent} from "react";
type CorrectionRow={correctionNumber:string;originalNumber:string;amountMinor:string;issuedAt:string};
type HistoricalDonation={donationNumber:string;proofIndex:number;createdAt:string;
 grossMinor:string;refundedMinor:string;netReceivedMinor:string;currency:string;
 status:string;receiptStatus:string;receiptNumber:string|null};

const input={display:"block",width:"100%",minHeight:48,borderRadius:9,padding:12,
 border:"1px solid #d4d9e1",background:"white",color:"#243349"} as const;
const button={background:"#194a3a",color:"white",padding:"12px 18px",minHeight:48,
 border:0,borderRadius:9,cursor:"pointer"} as const;
const sourceStatuses=["REQUESTED","LINK_READY","PAYMENT_PENDING","VERIFIED_EXTERNAL","RECONCILIATION_PENDING","RECEIVED_POSTED","FAILED","EXPIRED"];
const postedStatuses=["RECEIVED_POSTED","REFUNDED_FULL","REFUNDED_PARTIAL"];
const validMinor=(value:unknown):value is string=>typeof value==="string"&&/^\d+$/.test(value)&&value.length<=30;
function formatMinor(value:unknown){
 if(!validMinor(value))return "Unavailable";
 const minor=BigInt(value);
 return (minor/100n).toString()+"."+(minor%100n).toString().padStart(2,"0");
}
async function api<T>(route:string,value:object):Promise<T>{
 const res=await fetch("/api/public/donations"+route,{method:"POST",cache:"no-store",
  headers:{"Content-Type":"application/json"},body:JSON.stringify(value),signal:AbortSignal.timeout(18000)});
 const response:unknown=await res.json().catch(()=>null);
 if(!res.ok||!response)throw Error(response&&typeof response==="object"&&
  "message" in response&&typeof response.message==="string"?response.message:
  "Donation response cannot be confirmed. Retry the original request.");
 return response as T;
}

function DonationRecords({proof}:{proof:string}){
 const [status,setStatus]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false),[received,setReceived]=useState(false),[paymentVerified,setPaymentVerified]=useState(false);
 const [receiptStatus,setReceiptStatus]=useState("NOT_ISSUED"),[netMinor,setNetMinor]=useState("0"),[refundMinor,setRefundMinor]=useState("0"),
  [refundPending,setRefundPending]=useState(false),[refundStatus,setRefundStatus]=useState("NO_REFUND");
 const [additionalProofs,setAdditionalProofs]=useState(""),[history,setHistory]=useState<HistoricalDonation[]>([]),
  [historyTokens,setHistoryTokens]=useState<string[]>([]),[corrections,setCorrections]=useState<CorrectionRow[]>([]),[correctionProof,setCorrectionProof]=useState("");
 const receiptMessageKeys=useRef<{EMAIL:string|null;WHATSAPP:string|null}>({EMAIL:null,WHATSAPP:null});
 const [receiptMessage,setReceiptMessage]=useState("");
 const refresh=async()=>{
  if(!proof||busy)return;
  setBusy(true);setError("");
  try{const x=await api<{status:string;received:boolean;paymentVerified?:boolean;receiptStatus:string;
    netReceivedMinor:string;refundedMinor:string;refundPending:boolean;refundStatus:string;amountMinor:string;currency:string}>("/status",{statusToken:proof});
   if(typeof x.status!=="string"||typeof x.received!=="boolean"||typeof x.receiptStatus!=="string"||!validMinor(x.netReceivedMinor)||!validMinor(x.refundedMinor)||typeof x.refundPending!=="boolean"||typeof x.refundStatus!=="string"||x.currency!=="INR"||!validMinor(x.amountMinor)||
    ![...sourceStatuses,...postedStatuses].includes(x.status)||x.received!==postedStatuses.includes(x.status)||
    (x.received?BigInt(x.netReceivedMinor)+BigInt(x.refundedMinor)!==BigInt(x.amountMinor):BigInt(x.netReceivedMinor)!==0n||BigInt(x.refundedMinor)!==0n))throw Error("Donation status cannot be confirmed.");
   
   if(!x.received||x.receiptStatus!=="ISSUED"){setReceiptMessage("");setCorrections([]);setCorrectionProof("");}
   setStatus(x.status);setReceived(x.received);setPaymentVerified(x.paymentVerified===true);setReceiptStatus(x.received?x.receiptStatus:"NOT_ISSUED");
   setNetMinor(x.netReceivedMinor);setRefundMinor(x.refundedMinor);
   setRefundPending(x.refundPending);setRefundStatus(x.refundStatus);
  }catch(e){setStatus("STATUS_UNAVAILABLE");setReceived(false);setPaymentVerified(false);setReceiptStatus("NOT_ISSUED");setReceiptMessage("");setCorrections([]);setCorrectionProof("");setHistory([]);setHistoryTokens([]);setError(e instanceof Error?e.message:"Donation status currently unavailable.");}
  finally{setBusy(false);}
 };
 const loadHistory=async()=>{
  if(busy||!proof)return;
  setBusy(true);setError("");
  try{
   const tokens=[proof,...additionalProofs.split(/\s+/)].filter(Boolean);
   if(tokens.length>20||new Set(tokens).size!==tokens.length)
    throw new Error("Enter up to 20 distinct original private donation proofs.");
   const result=await api<{items:HistoricalDonation[]}>("/history",{statusTokens:tokens});
   if(!Array.isArray(result.items)||result.items.some(item=>!item||typeof item.donationNumber!=="string"||typeof item.status!=="string"||typeof item.receiptStatus!=="string"||!validMinor(item.netReceivedMinor)||!Number.isInteger(item.proofIndex)||item.proofIndex<0||item.proofIndex>=tokens.length))throw Error("Private donation history cannot be confirmed.");
   setHistoryTokens(tokens);setHistory(result.items);
  }catch(e){setHistory([]);setHistoryTokens([]);setError(e instanceof Error?e.message:"Private history unavailable.");}
  finally{setBusy(false);}
 };
 const requestReceiptMessage=async(channel:"EMAIL"|"WHATSAPP")=>{
  if(!proof||busy||receiptStatus!=="ISSUED")return;
  if(!receiptMessageKeys.current[channel])receiptMessageKeys.current[channel]=crypto.randomUUID();
  setBusy(true);setError("");
  try{
   const result=await api<{downloadAvailable:boolean;messageStatus:string;delivered:boolean;notice:string}>(
    "/receipt/message",{statusToken:proof,channel,requestKey:receiptMessageKeys.current[channel]});
   if(result.delivered||!result.downloadAvailable)throw Error("Receipt status cannot be verified.");
   setReceiptMessage(channel==="WHATSAPP"?
    "WhatsApp delivery is unavailable. Your private receipt remains downloadable.":
    result.notice);
  }catch(e){setError(e instanceof Error?e.message:"Receipt message outcome uncertain; do not change the request key.");}
  finally{setBusy(false);}
 };
 const refreshReceiptMessage=async()=>{
  if(!proof||busy)return;
  setBusy(true);setError("");
  try{
   const r=await api<{downloadAvailable:boolean;delivered:boolean;notice:string}>(
    "/receipt/message/status",{statusToken:proof});
   if(r.delivered||!r.downloadAvailable)throw Error("Receipt message proof cannot be confirmed.");
   setReceiptMessage(r.notice);
  }catch(e){setError(e instanceof Error?e.message:"Receipt message status unavailable.");}
  finally{setBusy(false);}
 };
 const listCorrections=async(historyToken=proof)=>{
  if(!historyToken||busy)return;
  setBusy(true);setError("");
  try{
   const result=await api<{items:CorrectionRow[]}>("/receipt/corrections",
    {statusToken:historyToken});
   if(!Array.isArray(result.items)||result.items.some(item=>!item||typeof item.correctionNumber!=="string"||typeof item.originalNumber!=="string"||!validMinor(item.amountMinor)))throw Error("Refund corrections cannot be confirmed.");
   setCorrections(result.items);setCorrectionProof(historyToken);
  }catch(e){setCorrections([]);setCorrectionProof("");setError(e instanceof Error?e.message:"Protected corrections unavailable.");}
  finally{setBusy(false);}
 };
 const downloadCorrection=async(number:string)=>{
  if(!correctionProof||busy)return;
  setBusy(true);setError("");
  try{
   const response=await fetch("/api/public/donations/receipt/correction-download",{
    method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({statusToken:correctionProof,correctionNumber:number}),
    signal:AbortSignal.timeout(17000)});
   if(!response.ok||response.headers.get("content-type")?.split(";")[0]!=="application/pdf")
    throw Error("Your private refund correction is unavailable.");
   const bytes=await response.blob();
   if(bytes.size<100||bytes.size>10485760)throw Error("Protected correction PDF was not verified.");
   const url=URL.createObjectURL(bytes),anchor=document.createElement("a");
   anchor.href=url;anchor.download="CareGanga-Donation-Correction.pdf";
   anchor.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
  }catch(e){setError(e instanceof Error?e.message:"Private correction unavailable.");}
  finally{setBusy(false);}
 };
 const download=async(historyToken=proof)=>{
  if(!historyToken||busy)return;
  setBusy(true);setError("");
  try{
   const r=await fetch("/api/public/donations/receipt/download",{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({statusToken:historyToken}),cache:"no-store",signal:AbortSignal.timeout(17000)});
   if(!r.ok||r.headers.get("content-type")?.split(";")[0]!=="application/pdf")
    throw Error("Your private receipt is not currently available.");
   const blob=await r.blob();
   if(blob.size<100||blob.size>10485760)throw Error("Receipt file could not be verified.");
   const url=URL.createObjectURL(blob),anchor=document.createElement("a");
   anchor.href=url;anchor.download="CareGanga-Donation-Receipt.pdf";
   anchor.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
  }catch(e){setError(e instanceof Error?e.message:"Receipt download unavailable.");}
  finally{setBusy(false);}
 };

 return <section className="cg-donate-card">
 {error&&<p role="alert">{error}</p>}
 {status&&<p role="status">Donation status: {paymentVerified||received?"Paid":status.replaceAll("_"," ").toLowerCase()}</p>}
   {received&&<p>Verified net received: ₹{formatMinor(netMinor)}.
    {refundMinor!=="0"?" Confirmed refund(s) have been applied.":""}
    {refundPending?" Refund requested — payout not yet verified.":""}
    {" "}Receipt: {receiptStatus.replaceAll("_"," ").toLowerCase()}.</p>}
    {refundStatus==="REFUND_RECONCILIATION_PENDING"&&
     <p role="status">Gateway refund reconciliation is pending. The original CG09 ledger has not yet confirmed a reversal. Never repeat the payout.</p>}
    {refundStatus==="REFUND_FAILED_REVIEW_REQUIRED"&&
     <p role="alert">Gateway reported a failed refund. Foundation review is required; verified net has not changed.</p>}
   {receiptStatus==="ISSUED"&&<button type="button" style={button} disabled={busy}
    onClick={()=>void download()}>Download your original verified receipt (PDF)</button>}
   {receiptStatus==="ISSUED"&&<div style={{display:"grid",gap:7}}>
    <strong>Optional receipt availability notice</strong>
    <p>No private PDF, amount, PAN or status proof is included in email. Provider acceptance is not delivery.</p>
    <button type="button" style={button} disabled={busy}
     onClick={()=>void requestReceiptMessage("EMAIL")}>Request one receipt email notice</button>
    <button type="button" style={button} disabled={busy}
     onClick={()=>void requestReceiptMessage("WHATSAPP")}>Check WhatsApp notice availability</button>
    <button type="button" style={button} disabled={busy}
     onClick={()=>void refreshReceiptMessage()}>Check receipt message status</button>
    {receiptMessage&&<p role="status">Download available. {receiptMessage}</p>}
   </div>}
   {received&&refundMinor!=="0"&&<button type="button" style={button} disabled={busy}
    onClick={()=>void listCorrections()}>View issued refund corrections</button>}
   {corrections.map(item=><div key={item.correctionNumber} style={{display:"grid",gap:6,
    border:"1px solid #d4d9e1",borderRadius:8,padding:10}}>
    <strong>{item.correctionNumber} — linked to original receipt {item.originalNumber}</strong>
    <span>Verified refund: ₹{formatMinor(item.amountMinor)}</span>
    <button type="button" style={button} disabled={busy}
     onClick={()=>void downloadCorrection(item.correctionNumber)}>
     Download separate verified correction</button>
   </div>)}
   <details className="cg-donate-extra"><summary>More donation records and private access reference</summary><div style={{display:"grid",gap:8,borderTop:"1px solid #d4d9e1",paddingTop:14}}>
    <p style={{fontSize:13}}>Keep this private access reference only if you need to recover the donation later.</p><textarea aria-label="Private donation access reference" rows={2} style={{...input,fontFamily:"monospace",fontSize:12}} readOnly value={proof}/>
    <h3>My donation history</h3>
    <p style={{fontSize:13}}>Paste up to 19 other private donation proofs. Only donations proven by your supplied tokens will appear. No account lookup by phone, PAN or email.</p>
    <textarea aria-label="Additional private donation proofs" style={{...input,minHeight:72}}
     value={additionalProofs} maxLength={1600} disabled={busy}
     onChange={e=>setAdditionalProofs(e.target.value)}
     placeholder="Paste one private proof per line"/>
    <button type="button" style={button} disabled={busy} onClick={()=>void loadHistory()}>
     View my proven donation history</button>
    {history.map(item=><div key={item.donationNumber}
      style={{display:"grid",gap:5,padding:10,border:"1px solid #d4d9e1",borderRadius:8}}>
      <strong>{item.donationNumber}</strong>
      <span>{item.status.replaceAll("_"," ").toLowerCase()} · {item.currency} · verified net {formatMinor(item.netReceivedMinor)}</span>
      <span>Receipt: {item.receiptNumber??item.receiptStatus.replaceAll("_"," ").toLowerCase()}</span>
      {item.receiptStatus==="ISSUED"&&historyTokens[item.proofIndex]&&
       <button type="button" style={button} disabled={busy}
        onClick={()=>void download(historyTokens[item.proofIndex])}>
        Download this proven receipt</button>}
      {item.status.startsWith("REFUNDED")&&historyTokens[item.proofIndex]&&
       <button type="button" style={button} disabled={busy}
        onClick={()=>void listCorrections(historyTokens[item.proofIndex])}>
        View this donation's refund corrections</button>}
     </div>)}
   </div></details>
   <button type="button" style={button} disabled={busy} onClick={()=>void refresh()}>Check donation status</button>

 </section>;
}
export function PrivateDonationHistory({reference}:{reference?:string}){
 const [proof,setProof]=useState(""),[entered,setEntered]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const recover=async()=>{
  if(busy)return;setBusy(true);setError("");
  try{const v=await api<{statusToken:string}>("/resume-recovery",reference?{linkId:reference}:{});
   if(typeof v.statusToken!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(v.statusToken))throw Error("Your original donation is not available in this browser.");
   setProof(v.statusToken);
  }catch(e){setError(e instanceof Error?e.message:"Private donation unavailable.");}finally{setBusy(false);}
 };
 const lookup=(e:FormEvent)=>{e.preventDefault();if(!/^[A-Za-z0-9_-]{43}$/.test(entered.trim())){setError("Enter a valid private donation reference.");return;}setError("");setProof(entered.trim());};
 return <div className="cg-donate-form-grid"><section className="cg-donate-card"><h2>Donation history and receipts</h2>
 <p>Access your original donation securely using this browser or a private reference you previously saved.</p>
 <button type="button" className="cg-donate-result-primary" disabled={busy} onClick={()=>void recover()}>Find my recent donation</button>
 <form className="cg-donate-form-grid" onSubmit={lookup}><label>Private donation reference<input style={input} value={entered} onChange={e=>setEntered(e.target.value)} maxLength={43} autoComplete="off"/></label><button type="submit" className="cg-donate-result-primary" disabled={busy}>View donation</button></form>
 {error&&<p role="alert">{error}</p>}</section>
 {proof&&<DonationRecords key={proof} proof={proof}/>}
 </div>;
}
