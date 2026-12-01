"use client";
import {useCallback,useEffect,useRef,useState,type FormEvent} from "react";
import styles from "./campaigns-reference-ui.module.css";
import {DonationBankPanel} from "./donation-bank-panel";
import type {StaffManualMethod} from "./staff-donation-entry";
import {DonationFinanceActions} from "./donation-finance-actions";
import {DonationAnalytics} from "./donation-analytics";
type Choice={value:string;label:string};
type Options={donationNumber:string;amountMinor:string;cashAccounts:Choice[];incomeAccounts:Choice[];
 years:Choice[];complete:boolean};
type QueueItem={evidenceRef:string;voucher:string;status:string;amountMinor:string;
 donationNumber:string;postingDate:string;recordedAt:string;canReview:boolean};
type MaskedDonor={donationNumber:string;name:string;mobileMasked:string;emailMasked:string;panMasked:string;location:string;anonymousPublic?:boolean;paymentId?:string|null;provider?:string|null;verifiedAt?:string|null;receiptNumber?:string|null};
type DonationItem={paymentVerified?:boolean;donationNumber:string;donationRef:string;refundMinor:string;receiptStatus:string;latestCorrectionNumber:string|null;
 amountMinor:string;status:string;method:string|null;
 campaignTitle:string|null;branchName:string|null;voucher:string|null;createdAt:string;supportType?:string|null;donationSource?:string|null;projectTitle?:string|null};
type Report={items:DonationItem[];offset:number;hasMore:boolean;nextCursor:string|null;
 branchSelection:string;branchOptions:Choice[];
 summary:{total:number;received:number|null;paidCount?:number|null;paidMinor?:string|null;unpaidPendingCount?:number|null;unpaidPendingMinor?:string|null;pending:number;failed:number;requestedMinor?:string|null;pendingMinor?:string|null;failedMinor?:string|null;receivedMinor:string|null;
 netReceivedMinor:string|null;verifiedRefundMinor:string|null;verifiedRefundCount:number|null};
 monthlyTrend:{month:string;grossMinor:string;refundMinor:string;netMinor:string}[];analytics?:{topCampaigns:{label:string;netMinor:string}[];paymentMethods:{method:string;requestedMinor:string}[]}|null;message:string};
const rupees=(n:string)=>{
 try{const raw=BigInt(n),value=raw<0n?-raw:raw;return (raw<0n?"−":"")+"₹"+(value/100n).toLocaleString("en-IN")+
  "."+(value%100n).toString().padStart(2,"0");}catch{return "Amount unavailable";}
};
async function api<T>(path:string,method:"GET"|"POST"="GET",body?:Record<string,unknown>){
 const r=await fetch("/api/donations"+path,{method,cache:"no-store",
  headers:body?{"Content-Type":"application/json"}:undefined,
  body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(19000)});
 const raw:unknown=await r.json().catch(()=>null);
 if(!r.ok||!raw)throw Error(raw&&typeof raw==="object"&&"message" in raw&&
  typeof raw.message==="string"?raw.message:"Current donation outcome cannot be confirmed.");
 return raw as T;
}
const input={display:"block",width:"100%",minHeight:42,padding:"10px 12px",
 border:"1px solid var(--cg-border)",borderRadius:8,background:"var(--cg-surface)",color:"inherit"} as const;
const label={display:"grid",gap:5,fontSize:13,fontWeight:600} as const;
const panel={border:"1px solid var(--cg-border)",borderRadius:12,
 padding:18,background:"var(--cg-surface)",display:"grid",gap:12} as const;
const button={padding:"10px 14px",background:"#0a9f69",color:"white",
 border:0,borderRadius:8,minHeight:44,cursor:"pointer"} as const;
export function DonationAdminWorkspace({canView,canRecord,canReview,canIssue,canExport,canBank,canAttachProof,canViewProof,initialProof="",initialManualMethod="CASH",financeOnly=false}:{
 canView:boolean;canRecord:boolean;canReview:boolean;canIssue:boolean;canExport:boolean;
 canAttachProof:boolean;canViewProof:boolean;canBank:boolean;initialProof?:string;initialManualMethod?:StaffManualMethod;financeOnly?:boolean}){
 const [data,setData]=useState<Report|null>(null),[queue,setQueue]=useState<QueueItem[]>([]);
 const [donor,setDonor]=useState<MaskedDonor|null>(null);
 const [detailNumber,setDetailNumber]=useState("");
 const [receiptPreview,setReceiptPreview]=useState("");
 useEffect(()=>()=>{if(receiptPreview)URL.revokeObjectURL(receiptPreview);},[receiptPreview]);
 const closeDetail=()=>{setDetailNumber("");setReceiptPreview("");setDonor(null);};
 const detailItem=data?.items.find(x=>x.donationNumber===detailNumber);
 useEffect(()=>{if(detailNumber&&!detailItem){setDetailNumber("");setReceiptPreview("");setDonor(null);}},[detailNumber,detailItem]);

 const [filter,setFilter]=useState("ALL"),[search,setSearch]=useState(""),[offset,setOffset]=useState(0);
 const [branchRef,setBranchRef]=useState("ALL");
 const [filtersVisible,setFiltersVisible]=useState(true);
 const [cursor,setCursor]=useState(""),[cursorTrail,setCursorTrail]=useState<string[]>([]);
 const [method,setMethod]=useState("ALL"),[minAmount,setMinAmount]=useState(""),[maxAmount,setMaxAmount]=useState(""),
  [dateFrom,setDateFrom]=useState(""),[dateTo,setDateTo]=useState(""),[campaign,setCampaign]=useState("");
 const [proof,setProof]=useState(initialManualMethod==="CASH"?initialProof:""),[options,setOptions]=useState<Options|null>(null);
 const [cash,setCash]=useState(""),[income,setIncome]=useState(""),[year,setYear]=useState("");
 const [voucher,setVoucher]=useState(""),[postingDate,setPostingDate]=useState("");
 const [privateFile,setPrivateFile]=useState<File|null>(null),[privateFileStatus,setPrivateFileStatus]=useState("");
 const [fileChooserVersion,setFileChooserVersion]=useState(0);
 const [privateProofHistory,setPrivateProofHistory]=useState<{proofRef:string;mime:string;status:string;verified:boolean}[]>([]);
 const privateFileKey=useRef<string|null>(null);
 const [review,setReview]=useState<QueueItem|null>(null),[password,setPassword]=useState("");
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const pending=useRef<{key:string;payload:Record<string,unknown>}|null>(null);
 const confirmPending=useRef<{key:string;ref:string}|null>(null);
 const seq=useRef(0),mounted=useRef(true);
 const refresh=useCallback(async()=>{
  const id=++seq.current;
  try{
   const [report,work]=await Promise.all([
    canView?api<Report>("?"+new URLSearchParams({status:filter,q:search,offset:String(offset),cursor,
     method,minAmount,maxAmount,dateFrom,dateTo,campaign:campaign||"ALL",branchRef})):Promise.resolve(null),
    canRecord&&financeOnly?api<{items:QueueItem[]}>("/manual/queue"):Promise.resolve(null)]);
   if(id!==seq.current||!mounted.current)return;
   if(report)setData(report);
   if(work)setQueue(work.items);
   setError("");
  }catch(e){if(id===seq.current&&mounted.current){setError(e instanceof Error?e.message:"Donations unavailable.");setData(null);setQueue([]);}}
 },[canView,canRecord,financeOnly,filter,search,offset,cursor,method,minAmount,maxAmount,dateFrom,dateTo,campaign,branchRef]);
 useEffect(()=>{mounted.current=true;void refresh();return()=>{mounted.current=false;seq.current++;};},[refresh]);
 const resetPage=()=>{setOffset(0);setCursor("");setCursorTrail([]);};
 const exportReport=async()=>{
  if(busy||!canExport)return;
  setBusy(true);setError("");setNotice("");
  try{
   const params=new URLSearchParams({status:filter,q:search,method,minAmount,maxAmount,
    dateFrom,dateTo,campaign:campaign||"ALL",branchRef});
   const r=await fetch("/api/donations/export?"+params,{cache:"no-store",signal:AbortSignal.timeout(19000)});
   if(!r.ok)throw new Error("Current protected donation export is unavailable.");
   const blob=await r.blob();
   if(blob.size<20||blob.size>2000000)throw new Error("Donation export could not be verified.");
   const url=URL.createObjectURL(blob);
   try{
    const a=document.createElement("a");
    a.href=url;a.download="CareGanga-Donations.csv";document.body.appendChild(a);a.click();a.remove();
   }finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
   setNotice("Scoped report exported without donor PAN, contacts or technical identifiers.");
  }catch(e){setError(e instanceof Error?e.message:"Donation export unavailable.");}
  finally{setBusy(false);}
 };
 const viewDonor=async(number:string)=>{
  if(busy||!canExport)return;
  setBusy(true);setError("");setDonor(null);
  try{
   const detail=await api<MaskedDonor>("/donor-detail","POST",{donationNumber:number});
   if(mounted.current)setDonor(detail);
  }catch(e){if(mounted.current)setError(e instanceof Error?e.message:"Protected donor details unavailable.");}
  finally{if(mounted.current)setBusy(false);}
 };
 const uploadDonorProof=async()=>{
  if(!privateFile||!options||busy||!canAttachProof)return;
  if(!["application/pdf","image/jpeg","image/png"].includes(privateFile.type)||
   privateFile.size<1||privateFile.size>5242880){
   setError("Choose a PDF, JPG or PNG under 5 MB.");return;
  }
  if(!privateFileKey.current)privateFileKey.current=crypto.randomUUID();
  setBusy(true);setError("");setPrivateFileStatus("Proof uploaded only after independent malware scan.");
  try{
   const raw=await privateFile.arrayBuffer();
   const hashBytes=new Uint8Array(await crypto.subtle.digest("SHA-256",raw));
   const sha256=Array.from(hashBytes,v=>v.toString(16).padStart(2,"0")).join("");
   const prepared=await api<{proofRef:string;status:string;uploadUrl?:string;
    uploadHeaders?:Record<string,string>;cleanVerified:boolean}>("/proofs/initiate","POST",{
     donationNumber:options.donationNumber,requestKey:privateFileKey.current,
     mime:privateFile.type,sizeBytes:privateFile.size,sha256});
   if(prepared.status==="VALIDATED"&&prepared.cleanVerified){
    setPrivateFileStatus("Original private document verified as clean.");
    privateFileKey.current=null;setPrivateFile(null);setFileChooserVersion(n=>n+1);return;
   }
   if(prepared.status!=="UPLOAD_READY"||!prepared.uploadUrl||!prepared.uploadHeaders)
    throw Error("Private storage reservation unavailable. No proof was accepted.");
   const destination=new URL(prepared.uploadUrl);
   if(destination.protocol!=="https:")throw Error("Private storage URL was rejected.");
   const uploaded=await fetch(destination,{method:"PUT",headers:prepared.uploadHeaders,
    body:privateFile,signal:AbortSignal.timeout(20000)});
   if(!uploaded.ok)throw Error("Secure upload failed. Your document remains unverified.");
   const verified=await api<{status:string;cleanVerified:boolean}>(
    "/proofs/"+prepared.proofRef+"/confirm","POST",{});
   setPrivateFileStatus(verified.cleanVerified&&verified.status==="VALIDATED"?
    "CG19 scanner verified this private document. It is not proof of received money.":
    "CG19 proof is pending or rejected; do not treat it as verified.");
   if(verified.cleanVerified&&verified.status==="VALIDATED"){
    privateFileKey.current=null;setPrivateFile(null);setFileChooserVersion(n=>n+1);
   }
  }catch(e){setError(e instanceof Error?e.message:"Private proof was not verified.");}
  finally{setBusy(false);}
 };
 const downloadReceipt=async(donationRef:string,preview=false)=>{
  if(busy||!canRecord||!canViewProof)return;
  setBusy(true);setError("");
  try{
   const r=await fetch("/api/donation-receipts/"+donationRef+"/download",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}",cache:"no-store",signal:AbortSignal.timeout(19000)});
   if(!r.ok||r.headers.get("content-type")?.split(";")[0]!=="application/pdf")throw Error("The verified donation receipt is unavailable.");
   const b=await r.blob();if(b.size<100||b.size>10485760)throw Error("Receipt could not be verified.");
   const url=URL.createObjectURL(b);if(preview){if(mounted.current)setReceiptPreview(url);else URL.revokeObjectURL(url);}else{const a=document.createElement("a");a.href=url;a.download="CareGanga-Donation-Receipt.pdf";a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
  }catch(e){setError(e instanceof Error?e.message:"Receipt download failed.");}finally{setBusy(false);}
 };
 const downloadDonorProof=async(proofRef:string,mime:string)=>{
  if(busy||!canViewProof)return;
  setBusy(true);setError("");
  try{
   const r=await fetch("/api/donations/proofs/"+proofRef+"/download",{
    method:"POST",headers:{"Content-Type":"application/json"},body:"{}",
    cache:"no-store",signal:AbortSignal.timeout(18000)});
   if(!r.ok||r.headers.get("content-type")?.split(";")[0]!==mime)
    throw new Error("The verified private donor document is not available.");
   const file=await r.blob();
   if(file.size<1||file.size>5242880)throw new Error("CG19 private file bytes were not verified.");
   const url=URL.createObjectURL(file),a=document.createElement("a");
   a.href=url;a.download="CareGanga-Private-Donor-Proof."+
    (mime==="application/pdf"?"pdf":mime==="image/png"?"png":"jpg");
   a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
  }catch(e){setError(e instanceof Error?e.message:"Protected private document cannot be opened.");}
  finally{setBusy(false);}
 };
 const reviewDonorProof=async(donationNumber:string)=>{
  if(busy||!canViewProof)return;
  setBusy(true);setError("");setPrivateProofHistory([]);
  try{
   const report=await api<{proofs:{proofRef:string;mime:string;status:string;verified:boolean}[]}>(
    "/proofs/donation/"+donationNumber);
   setPrivateProofHistory(report.proofs);
   setNotice("CG19 private evidence scan status loaded. A verified file does not confirm a donation payment.");
  }catch(e){setError(e instanceof Error?e.message:"Protected evidence unavailable.");}
  finally{setBusy(false);}
 };
 const findOptions=async()=>{
  if(busy||!canRecord||!proof.trim())return;
  setBusy(true);setError("");setNotice("");setOptions(null);pending.current=null;
  try{const x=await api<Options>("/manual/options","POST",{statusToken:proof.trim()});if(mounted.current){
   setOptions(x);setCash(x.cashAccounts[0]?.value??"");setIncome(x.incomeAccounts[0]?.value??"");
   setYear(x.years[0]?.value??"");}}
  catch(e){if(mounted.current)setError(e instanceof Error?e.message:"Cash account choices unavailable.");}
  finally{if(mounted.current)setBusy(false);}
 };
 const prepare=async(event:FormEvent)=>{
  event.preventDefault();
  if(!options||busy||!cash||!income||!year||!postingDate||!voucher.trim()||!canRecord)return;
  if(!pending.current)pending.current={key:crypto.randomUUID(),payload:{
   statusToken:proof.trim(),requestKey:"",cashVoucher:voucher.trim(),
   cashAccountRef:cash,incomeAccountRef:income,financialYearRef:year,postingDate}};
  const p=pending.current;p.payload.requestKey=p.key;setBusy(true);setError("");setNotice("");
  try{
   const out=await api<{voucher:string;status:string}>("/manual/prepare","POST",p.payload);
   if(mounted.current){
    setNotice("Cash voucher "+out.voucher+" recorded for independent review. No donation is marked paid yet.");
    setProof("");setOptions(null);setCash("");setIncome("");setYear("");setVoucher("");setPostingDate("");
    pending.current=null;void refresh();
   }
  }catch(e){if(mounted.current)setError((e instanceof Error?e.message:"Voucher result is uncertain.")+
    " Retry this voucher without changing its original details.");}
  finally{if(mounted.current)setBusy(false);}
 };
 const verify=async(event:FormEvent)=>{
  event.preventDefault();if(!review||!canReview||busy||!password)return;
  if(!confirmPending.current||confirmPending.current.ref!==review.evidenceRef)
   confirmPending.current={key:crypto.randomUUID(),ref:review.evidenceRef};
  const p=confirmPending.current;setBusy(true);setError("");setNotice("");
  try{
   const outcome=await api<{status:string;voucher:string}>(
    "/manual/"+p.ref+"/confirm","POST",{requestKey:p.key,currentPassword:password});
   if(mounted.current){
    setNotice("Voucher "+outcome.voucher+" confirmed in the original Foundation finance ledger.");
    setPassword("");setReview(null);confirmPending.current=null;void refresh();
   }
  }catch(e){if(mounted.current)setError((e instanceof Error?e.message:"Verification is uncertain.")+
   " Check this voucher before retrying the same confirmation.");}
  finally{if(mounted.current)setBusy(false);}
 };
 const select=(xs:Choice[],value:string,onChange:(x:string)=>void,title:string)=>
  <label style={label}>{title}<select value={value} onChange={e=>{pending.current=null;onChange(e.target.value);}}
    style={input} required><option value="">Choose {title.toLowerCase()}</option>
   {xs.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select></label>;
 if(!financeOnly&&canView&&detailItem)return <section className={styles.workspace} aria-label="Donation receipt and history">
  <header className={styles.titleRow}><div><h1>Donation Details</h1><p>Donor information, verified transaction and receipt history.</p></div><button type="button" className={styles.closeDetail} disabled={busy} onClick={closeDetail}>← Back to Donations</button></header>
  {error&&<p role="alert" className={styles.note}>{error}</p>}
  <div className={styles.receiptDetailLayout}><div className={styles.donationReport}>
   <section className={styles.sideCard}><span className={styles.statusPill} data-state={detailItem.paymentVerified?"RECEIVED_POSTED":detailItem.status}>{detailItem.paymentVerified||detailItem.status==="RECEIVED_POSTED"?"Paid":detailItem.status.replaceAll("_"," ").toLowerCase()}</span>{detailItem.paymentVerified&&detailItem.status!=="RECEIVED_POSTED"&&<small>Accounting reconciliation pending</small>}<h3>{detailItem.donationNumber}</h3><p>Donated on: {new Date(detailItem.createdAt).toLocaleString("en-IN")}</p></section>
   <div className={styles.detailPair}><section className={styles.sideCard}><h3>Donor Information</h3>{donor?.donationNumber===detailItem.donationNumber?<><strong>{donor.name}</strong><p>Mobile: {donor.mobileMasked||"—"}</p><p>Email: {donor.emailMasked||"—"}</p><p>PAN: {donor.panMasked||"—"}</p><p>Location: {donor.location||"—"}</p></>:<p>{canExport?"Protected donor details not loaded.":"Your role cannot view private donor details."}</p>}{canExport&&<button type="button" className={styles.inlineLink} disabled={busy} onClick={()=>void viewDonor(detailItem.donationNumber)}>View protected donor details</button>}</section>
   <section className={styles.sideCard}><h3>Donation Details</h3><dl className={styles.detailFields}><dt>Campaign</dt><dd>{detailItem.campaignTitle??"General donation"}</dd><dt>Branch</dt><dd>{detailItem.branchName??"Foundation"}</dd><dt>Project</dt><dd>{detailItem.projectTitle??"—"}</dd><dt>Donation source</dt><dd>{detailItem.donationSource??"—"}</dd><dt>Amount</dt><dd>{rupees(detailItem.amountMinor)}</dd><dt>Payment method</dt><dd>{detailItem.method??"Not selected"}</dd><dt>Receipt status</dt><dd>{detailItem.receiptStatus.replaceAll("_"," ").toLowerCase()}</dd><dt>Verified refunds</dt><dd>{rupees(detailItem.refundMinor)}</dd></dl></section></div>
   <section className={styles.sideCard}><h3>Transaction Details</h3><dl className={styles.detailFields}><dt>Payment status</dt><dd>{detailItem.paymentVerified||detailItem.status==="RECEIVED_POSTED"?"Verified":"Not verified"}</dd><dt>Accounting</dt><dd>{detailItem.status==="RECEIVED_POSTED"?"Posted":detailItem.status.replaceAll("_"," ").toLowerCase()}</dd><dt>Provider</dt><dd>{donor?.donationNumber===detailItem.donationNumber?donor.provider||"—":"—"}</dd><dt>Payment reference</dt><dd>{donor?.donationNumber===detailItem.donationNumber?donor.paymentId||"—":"—"}</dd><dt>Verified at</dt><dd>{donor?.donationNumber===detailItem.donationNumber&&donor.verifiedAt?new Date(donor.verifiedAt).toLocaleString("en-IN"):"—"}</dd><dt>Voucher</dt><dd>{detailItem.voucher||"—"}</dd><dt>Receipt number</dt><dd>{donor?.donationNumber===detailItem.donationNumber?donor.receiptNumber||"Not issued":"—"}</dd></dl></section><section className={styles.campaignRecords}><h3>Donation History</h3><table className={styles.recordTable}><thead><tr><th scope="col">Date &amp; Time</th><th scope="col">Activity</th></tr></thead><tbody><tr><td>{new Date(detailItem.createdAt).toLocaleString("en-IN")}</td><td>Donation request recorded</td></tr>{donor?.donationNumber===detailItem.donationNumber&&donor.verifiedAt&&<tr><td>{new Date(donor.verifiedAt).toLocaleString("en-IN")}</td><td>Provider payment verified</td></tr>}</tbody></table><p className={styles.reportNote}>Current receipt and refund status is shown above. Additional activity history is not available in this report.</p>{detailItem.latestCorrectionNumber&&<p>Latest issued correction: {detailItem.latestCorrectionNumber}</p>}</section>
  </div><aside className={styles.sideRail}><section className={styles.sideCard}><h3>Receipt Preview</h3>{detailItem.receiptStatus!=="ISSUED"?<p>A verified receipt is not available for this donation.</p>:!canRecord||!canViewProof?<p>Your role cannot open this private receipt.</p>:<>{receiptPreview?<iframe title="Verified donation receipt" className={styles.receiptFrame} src={receiptPreview}/>:<p>Open the actual issued PDF to preview the receipt.</p>}<div className={styles.donationTools}><button type="button" disabled={busy} onClick={()=>void downloadReceipt(detailItem.donationRef,true)}>Preview Receipt</button><button type="button" disabled={busy} onClick={()=>void downloadReceipt(detailItem.donationRef)}>Download Receipt</button>{receiptPreview&&<a className={styles.financeLink} href={receiptPreview} target="_blank" rel="noopener noreferrer">Open full PDF</a>}</div></>}</section>{canRecord&&<a className={styles.financeLink} href="/admin/donations/verification">Manage payment, refund or receipt</a>}</aside></div>
 </section>;
 return <section className={styles.workspace}>
  {financeOnly?<header className={styles.titleRow}><div><h1>Donation payment verification, refunds and receipts</h1><p>Manage recorded payments, refunds and verified documents.</p></div><a className={styles.donationPrimary} href="/admin/donations">← All Donations</a></header>:<header className={styles.titleRow}><div><h1><span className={styles.donationHeart} aria-hidden="true">♥</span> Donations</h1>
   <p>Dashboard › Donations &amp; Finance › Donations</p></div>
   {canView&&<label className={styles.headerSearch}><span className={styles.visuallyHidden}>Search donations</span><input style={input} value={search} placeholder="Search donations" maxLength={80} onChange={e=>{resetPage();setSearch(e.target.value);}}/></label>}{canRecord&&!canView&&<a className={styles.donationPrimary} href="/admin/donations/new">＋ Add Donation</a>}</header>}
  {notice&&<p role="status" className={styles.note}>{notice}</p>}
  {error&&<p role="alert" className={styles.note}>{error}</p>}
  {canView&&!financeOnly&&<><div className={styles.statGrid+" "+styles.donationStats}>
   {([{name:"Total requested",amount:data?.summary.requestedMinor,count:data?.summary.total,icon:"₹",color:styles.statBlue},
    {name:"Paid donations",amount:data?.summary.paidMinor,count:data?.summary.paidCount,icon:"✓",color:styles.statGreen},
    {name:"Pending donations",amount:data?.summary.unpaidPendingMinor,count:data?.summary.unpaidPendingCount,icon:"◷",color:styles.statAmber},
    {name:"Failed / expired",amount:data?.summary.failedMinor,count:data?.summary.failed,icon:"×",color:styles.statRed},
    {name:"Confirmed refunds",amount:data?.summary.verifiedRefundMinor,count:data?.summary.verifiedRefundCount,icon:"↶",color:styles.statPurple}]).map(item=>
     <article className={styles.statCard+" "+item.color} key={item.name}><span className={styles.statIcon} aria-hidden="true">{item.icon}</span><div><div className={styles.statLabel}>{item.name}</div><div className={styles.statNumber}>{item.amount==null?"—":rupees(item.amount)}</div><div className={styles.statLabel}>{item.count==null?"—":item.count} {item.name==="Confirmed refunds"?"refunds":"requests"}</div></div></article>)}
  </div>
  {data?.message&&<p className={styles.reportNote} role="status">{data.message}</p>}
  <div className={styles.overviewColumns}><div className={styles.donationReport}><div className={styles.filterPanel}>
    <div className={styles.filterHeader}>
     <h2>Advanced Search &amp; Filters</h2><button type="button" aria-expanded={filtersVisible} onClick={()=>setFiltersVisible(v=>!v)}>{filtersVisible?"Less Filters":"Show Filters"}</button>
    </div>
   <div className={styles.filterGrid} hidden={!filtersVisible} style={filtersVisible?undefined:{display:"none"}}>
    <label style={label}>Foundation / branch reporting scope
     <select style={input} value={branchRef} onChange={e=>{
      resetPage();setDonor(null);setPrivateProofHistory([]);setBranchRef(e.target.value);}}>
      {(data?.branchOptions??[{value:"ALL",label:"All permitted branches"}]).map(b=>
       <option key={b.value} value={b.value}>{b.label}</option>)}
     </select></label>
    <label style={label}>Search donation or campaign
     <input style={input} value={search} onChange={e=>{resetPage();setSearch(e.target.value);}} maxLength={80}/></label>
    <label style={label}>Payment state
     <select style={input} value={filter} onChange={e=>{resetPage();setFilter(e.target.value);}}>
      {["ALL","PENDING","FAILED_OR_EXPIRED","REQUESTED","LINK_READY","PAYMENT_PENDING","VERIFIED_EXTERNAL","RECONCILIATION_PENDING","RECEIVED_POSTED","REFUNDED","FAILED","EXPIRED"].map(x=>
       <option key={x} value={x}>{x==="ALL"?"All":x.replaceAll("_"," ").toLowerCase()}</option>)}</select></label>
    <label style={label}>Method
     <select style={input} value={method} onChange={e=>{resetPage();setMethod(e.target.value);}}>
      {["ALL","CASH","BANK","CHEQUE","NEFT","ONLINE"].map(x=>
       <option key={x} value={x}>{x==="ALL"?"All methods":x.toLowerCase()}</option>)}</select></label>
    <label style={label}>Minimum amount (₹)
     <input style={input} inputMode="decimal" value={minAmount} maxLength={16}
      onChange={e=>{resetPage();setMinAmount(e.target.value);}}/></label>
    <label style={label}>Maximum amount (₹)
     <input style={input} inputMode="decimal" value={maxAmount} maxLength={16}
      onChange={e=>{resetPage();setMaxAmount(e.target.value);}}/></label>
    <label style={label}>From
     <input type="date" style={input} value={dateFrom} onChange={e=>{resetPage();setDateFrom(e.target.value);}}/></label>
    <label style={label}>To
     <input type="date" style={input} value={dateTo} onChange={e=>{resetPage();setDateTo(e.target.value);}}/></label>
    <label style={label}>Campaign reference (optional)
     <input style={input} value={campaign} maxLength={16} placeholder="All campaigns"
      onChange={e=>{resetPage();setCampaign(e.target.value);}}/></label>
    <button type="button" onClick={()=>{resetPage();setFilter("ALL");setSearch("");setMethod("ALL");setMinAmount("");setMaxAmount("");setDateFrom("");setDateTo("");setCampaign("");}}>Reset</button>
   </div></div><div className={styles.campaignRecords}><div className={styles.donationTabs}><nav className={styles.tabStrip} aria-label="Donation status filters">{[["ALL","All Donations"],["PAID","Paid"],["UNPAID_PENDING","Pending"],["FAILED_OR_EXPIRED","Failed / expired"],["REFUNDED","Refunded"]].map(([key,title])=><button key={key} type="button" className={styles.tabButton+(filter===key?" "+styles.tabActive:"")} aria-pressed={filter===key} onClick={()=>{resetPage();setFilter(key);}}>{title}{key!=="REFUNDED"&&<small className={styles.tabCount}>{({ALL:data?.summary.total,PAID:data?.summary.paidCount,UNPAID_PENDING:data?.summary.unpaidPendingCount,FAILED_OR_EXPIRED:data?.summary.failed} as Record<string,number|null|undefined>)[key]??"—"}</small>}</button>)}</nav><div className={styles.donationTools}>{canExport&&<button type="button" disabled={busy} onClick={()=>void exportReport()}>Export CSV</button>}{canRecord&&<a className={styles.donationPrimary} href="/admin/donations/new">＋ Add Donation</a>}</div></div>
   {data?.items.length===0?<p>No matching donation records.</p>:
    <div style={{overflowX:"auto"}}><table className={styles.recordTable}>
     <thead><tr>{["Donation No.","Branch","Campaign","Amount (₹)","Gateway / Method","Date & Time","Status","Receipt / Actions"].map(t=>
      <th key={t} scope="col" style={{textAlign:"left",padding:10,borderBottom:"1px solid var(--cg-border)"}}>{t}</th>)}</tr></thead>
     <tbody>{data?.items.map(x=><tr key={x.donationNumber}>
      <td style={{padding:10}}><button type="button" className={styles.recordLink} disabled={busy} onClick={()=>{setReceiptPreview("");setDetailNumber(x.donationNumber);if(canExport)void viewDonor(x.donationNumber);else setDonor(null);}}>{x.donationNumber}</button>
       {canExport&&<button type="button" disabled={busy}
        onClick={()=>void viewDonor(x.donationNumber)}>View donor</button>}<button type="button" className={styles.recordLink} disabled={busy} onClick={()=>{setReceiptPreview("");setDonor(null);setDetailNumber(x.donationNumber);if(canExport)void viewDonor(x.donationNumber);}}>View Details →</button></td>
       <td style={{padding:10}}>{x.branchName??"Foundation-wide"}</td>
       <td style={{padding:10}}>{x.campaignTitle??"General donation"}{x.projectTitle&&<small style={{display:"block"}}>{x.projectTitle}</small>}{x.supportType&&<small style={{display:"block"}}>{x.supportType.replaceAll("_"," ").toLowerCase()}</small>}</td>
      <td style={{padding:10}}>{rupees(x.amountMinor)}</td><td style={{padding:10}}>{x.method??"Not selected"}</td><td style={{padding:10}}>{new Date(x.createdAt).toLocaleDateString("en-IN")}<small style={{display:"block",color:"#64748b"}}>{new Date(x.createdAt).toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"})}</small></td>
      <td style={{padding:10}}><span className={styles.statusPill} data-state={x.paymentVerified?"RECEIVED_POSTED":x.status}>{x.paymentVerified||x.status==="RECEIVED_POSTED"?"Paid":x.status.replaceAll("_"," ").toLowerCase()}</span>{x.paymentVerified&&x.status!=="RECEIVED_POSTED"&&<small style={{display:"block",color:"#64748b"}}>Accounting pending</small>}</td>
      <td style={{padding:10}}>{x.receiptStatus.replaceAll("_"," ").toLowerCase()}{x.receiptStatus==="ISSUED"&&canRecord&&canViewProof&&<button type="button" disabled={busy} onClick={()=>void downloadReceipt(x.donationRef)}>Download receipt</button>}
       {x.latestCorrectionNumber&&<p>Latest correction: {x.latestCorrectionNumber}</p>}
       {x.refundMinor!=="0"&&!x.latestCorrectionNumber&&<p>Refund posted; correction pending or unavailable.</p>}
      </td>
     </tr>)}</tbody></table></div>}
   <div className={styles.pagination}><span>{data?data.items.length+" records on this page":"Loading records"}</span><div>
    <button type="button" disabled={cursorTrail.length===0||busy}
     onClick={()=>{setCursor(cursorTrail[cursorTrail.length-1]??"");setCursorTrail(x=>x.slice(0,-1));}}>Previous</button>
    <button type="button" disabled={!data?.nextCursor||busy}
     onClick={()=>{if(data?.nextCursor){setCursorTrail(x=>[...x,cursor]);setCursor(data.nextCursor);}}}>Next</button>
   </div></div></div>  {data&&<section aria-label="Verified monthly donation trend"><DonationAnalytics analytics={data.analytics??null} trend={data.monthlyTrend} verified={data.summary.receivedMinor!==null} format={rupees}/></section>}
</div><aside className={styles.sideRail} aria-label="Donation overview"><section className={styles.sideCard}><h3>Donation Overview</h3>{data?.summary.requestedMinor!=null&&data.summary.paidMinor!=null&&data.summary.unpaidPendingMinor!=null&&data.summary.failedMinor!=null?<><div className={styles.overviewDonut} style={{background:BigInt(data.summary.requestedMinor)>0n?`conic-gradient(#10b981 0 ${Number(BigInt(data.summary.paidMinor)*10000n/BigInt(data.summary.requestedMinor))/100}%, #f59e0b 0 ${Number((BigInt(data.summary.paidMinor)+BigInt(data.summary.unpaidPendingMinor))*10000n/BigInt(data.summary.requestedMinor))/100}%, #ef4444 0 100%)`:"#e5e7eb"}}><span>Total requested<strong>{rupees(data.summary.requestedMinor)}</strong></span></div><div className={styles.legend}>{[{name:"Paid",amount:data.summary.paidMinor,color:"#10b981"},{name:"Pending",amount:data.summary.unpaidPendingMinor,color:"#f59e0b"},{name:"Failed / expired",amount:data.summary.failedMinor,color:"#ef4444"},{name:"Confirmed refunds (separate)",amount:data.summary.verifiedRefundMinor,color:"#8b5cf6"}].map(({name,amount,color})=><div key={name}><span><i style={{background:color}}/>{name}</span><strong>{amount==null?"—":rupees(amount)}</strong></div>)}</div></>:<p>Verified status breakdown unavailable.</p>}<p>Paid includes verified Razorpay captures; accounting totals below reflect only posted finance. Refunds are displayed separately.</p></section>   {donor&&canExport&&<section aria-label="Protected donor details" className={styles.sideCard+" "+styles.donorDetails}><h3>Donor Details</h3>
     <strong>Donor: {donor.name}</strong>
     <span>Mobile: {donor.mobileMasked||"Not provided"}</span>
     <span>Email: {donor.emailMasked||"Not provided"}</span>
     <span>PAN (masked): {donor.panMasked||"Not provided"}</span>
     <span>Location: {donor.location}</span>{donor.anonymousPublic&&<span>Public name visibility: Anonymous requested</span>}
     <button type="button" onClick={()=>setDonor(null)}>Close donor details</button>
    </section>}
{canRecord&&<section className={styles.sideCard}><h3>Quick Actions</h3><div className={styles.quickDonation}>{donor&&data?.items.find(x=>x.donationNumber===donor.donationNumber&&x.receiptStatus==="ISSUED")&&canViewProof&&<button type="button" disabled={busy} onClick={()=>{const item=data?.items.find(x=>x.donationNumber===donor.donationNumber&&x.receiptStatus==="ISSUED");if(item)void downloadReceipt(item.donationRef);}}>Download Receipt</button>}<a className={styles.financeLink} href="/admin/donations/verification">Manage payments, refunds &amp; receipts</a></div></section>}
{data&&<section className={styles.sideCard}><h3>Recent Activities</h3>{data.items.length===0?<p>No donation activity yet.</p>:<><small>Current report page</small>{data.items.slice(0,5).map(x=><div className={styles.recentRecord} key={x.donationNumber}><span>{x.status.replaceAll("_"," ").toLowerCase()} · {rupees(x.amountMinor)}</span><small>{new Date(x.createdAt).toLocaleString("en-IN")}</small></div>)}</>}</section>}
{data&&<section className={styles.sideCard}><h3>Largest Successful Donations</h3><small>Current report page · verified records</small>{data.items.filter(x=>x.status==="RECEIVED_POSTED").length===0?<p>No successful donations on this page.</p>:[...data.items].filter(x=>x.status==="RECEIVED_POSTED").sort((a,b)=>BigInt(a.amountMinor)>BigInt(b.amountMinor)?-1:BigInt(a.amountMinor)<BigInt(b.amountMinor)?1:0).slice(0,3).map(x=><div className={styles.recentRecord} key={x.donationNumber}><span>{x.campaignTitle??"General donation"} · <strong>{rupees(x.amountMinor)}</strong></span><small>{new Date(x.createdAt).toLocaleDateString("en-IN")}</small></div>)}</section>}
<section className={styles.sideCard}><h3>Verified finance totals</h3><p>Gross received: {data?.summary.receivedMinor?rupees(data.summary.receivedMinor):"—"}</p><p>Confirmed refunds: {data?.summary.verifiedRefundMinor?rupees(data.summary.verifiedRefundMinor):"—"}</p><p>Net received: {data?.summary.netReceivedMinor?rupees(data.summary.netReceivedMinor):"—"}</p></section></aside></div></>}
  {!financeOnly&&canRecord&&!canView&&<a className={styles.financeLink} href="/admin/donations/verification">Donation payment verification, refunds and receipts</a>}
  {financeOnly&&(canRecord||canBank||canIssue)&&<div className={styles.financeWorkflows}><div className={styles.donationReport}>
  {initialProof&&initialManualMethod!=="CASH"&&canBank&&<p role="status">Donation draft saved. Continue in Bank, NEFT &amp; cheque collection below. The original proof has been transferred privately; no money is confirmed yet.</p>}
  {canRecord&&<div style={panel}><h2>Record physical cash</h2>
   <p>Use the donor's private status proof. An independent Foundation reviewer must confirm the cash voucher before accounting records it as received.</p>
   <label style={label}>Private donor status proof
    <textarea style={{...input,minHeight:68}} value={proof}
     onChange={e=>{if(!pending.current){setProof(e.target.value);setOptions(null);}}}
     placeholder="Enter the private proof supplied by the donor" maxLength={80}/></label>
   <button type="button" disabled={busy||!proof.trim()||!!pending.current} style={button} onClick={()=>void findOptions()}>
    Check donation and eligible accounts</button>
   {options&&<form onSubmit={e=>void prepare(e)} style={{display:"grid",gap:12}}>
    <strong>Donation {options.donationNumber} — {rupees(options.amountMinor)}</strong>
    {canAttachProof&&<section style={{display:"grid",gap:9,padding:12,border:"1px solid var(--cg-border)",borderRadius:8}}>
     <strong>Optional private donor document — securely scanned</strong>
     <p>PDF, JPG or PNG; maximum 5 MB. This file is confidential and never marks an unverified payment as received.</p>
     <input key={fileChooserVersion} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
      aria-label="Private donor supporting document" disabled={busy}
      onChange={e=>{if(!privateFileKey.current){setPrivateFile(e.target.files?.[0]??null);setPrivateFileStatus("");}}}/>
     <button type="button" style={button} disabled={busy||!privateFile}
      onClick={()=>void uploadDonorProof()}>Upload and verify private document</button>
     {privateFileStatus&&<p role="status">{privateFileStatus}</p>}
    </section>}
    {!options.complete&&<p role="alert">Finance account choices are incomplete. Ask a Foundation Administrator.</p>}
    {select(options.cashAccounts,cash,setCash,"Cash account")}
    {select(options.incomeAccounts,income,setIncome,"Donation income account")}
    {select(options.years,year,setYear,"Open financial year")}
    <label style={label}>Physical cash voucher number
     <input style={input} value={voucher} maxLength={100}
      onChange={e=>{if(!pending.current)setVoucher(e.target.value);}} required/></label>
    <label style={label}>Cash receipt date
     <input type="date" style={input} value={postingDate}
      onChange={e=>{if(!pending.current)setPostingDate(e.target.value);}} required/></label>
    <button type="submit" style={button} disabled={busy||!options.complete}>
     Save for independent review (not paid)</button>
   </form>}</div>}
  {canRecord&&<div style={panel}><h2>Cash voucher review</h2>
   {queue.length===0?<p>No recent cash vouchers.</p>:queue.map(x=><div key={x.evidenceRef}
     style={{padding:12,border:"1px solid var(--cg-border)",borderRadius:10,display:"grid",gap:8}}>
    <strong>{x.voucher}</strong>
    <span>{x.donationNumber} · {rupees(x.amountMinor)} · {x.status.replaceAll("_"," ").toLowerCase()}</span>
    {canViewProof&&<button type="button" disabled={busy}
     onClick={()=>void reviewDonorProof(x.donationNumber)}>
     View confidential document scan status</button>}
    {canReview&&x.canReview&&x.status==="PENDING_REVIEW"&&
     <button type="button" style={button} disabled={busy}
      onClick={()=>{setReview(x);setPassword("");confirmPending.current=null;}}>
       Independently review</button>}
   </div>)}
   {canViewProof&&privateProofHistory.length>0&&<div>
    <strong>Private donor document statuses</strong>
    {privateProofHistory.map(item=><div key={item.proofRef} style={{display:"flex",gap:9,alignItems:"center"}}>
     <span>{item.mime} — {item.verified?"Clean-verified":item.status.toLowerCase()}</span>
     {item.verified&&<button type="button" disabled={busy}
      onClick={()=>void downloadDonorProof(item.proofRef,item.mime)}>
      Open protected file</button>}
    </div>)}
    <p>Only CG19 clean-verified documents may be used as evidence; independent finance verification is still required.</p>
   </div>}
   {review&&<form onSubmit={e=>void verify(e)} style={{display:"grid",gap:12}}>
    <h3>Confirm cash voucher {review.voucher}</h3>
    <p>Confirm only after independently checking the actual physical cash and the selected original accounts. This posts to CG-09 once.</p>
    <label style={label}>Current password
     <input type="password" autoComplete="current-password" style={input}
      value={password} onChange={e=>setPassword(e.target.value)} required minLength={8}/></label>
    <div style={{display:"flex",gap:12}}>
     <button style={button} disabled={busy||!password} type="submit">Confirm received cash</button>
     <button type="button" disabled={busy} onClick={()=>{setReview(null);setPassword("");confirmPending.current=null;}}>Cancel</button>
    </div></form>}
  </div>}
  {canBank&&<DonationBankPanel initialProof={initialManualMethod!=="CASH"?initialProof:""} initialMethod={initialManualMethod==="CASH"?"NEFT":initialManualMethod} onRecorded={()=>void refresh()}/>}
  <DonationFinanceActions items={data?.items??[]} canRecord={canRecord} canReview={canReview}
   canIssue={canIssue} onChange={()=>void refresh()}/>
  <p className={styles.note}>Only verified collections are recorded as received. Refunds and receipts require genuine payment evidence.</p>
  </div></div>}
 </section>;
}
