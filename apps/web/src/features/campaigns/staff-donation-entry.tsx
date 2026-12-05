"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import styles from "./staff-donation-entry.module.css";

type Choice={value:string;label:string;branchRef?:string|null};
type Options={generalAllowed:boolean;campaigns:Choice[];projects?:Choice[];onlineReady:boolean};
type Draft={status:string;amountMinor:string;currency:string;statusToken:string;expiresAt:string;donationNumber:string;replayed:boolean};
type Payment={status:string;checkoutUrl:string|null;expiresAt?:string;message?:string};
const statuses=["REQUESTED","LINK_READY","PAYMENT_PENDING","VERIFIED_EXTERNAL","RECONCILIATION_PENDING","RECEIVED_POSTED","FAILED","EXPIRED"];
export function staffDonationMinor(value:string):string|null{
 if(!/^(0|[1-9][0-9]{0,11})(\.[0-9]{1,2})?$/.test(value))return null;
 const [whole,fraction=""]=value.split(".");
 const amount=BigInt(whole)*100n+BigInt(fraction.padEnd(2,"0"));
 return amount>=100n&&amount<=99999999999999n?amount.toString():null;
}
export function staffDonationLink(value:unknown):string|null{
 if(typeof value!=="string"||value.length>500)return null;
 try{const url=new URL(value);return url.protocol==="https:"&&url.hostname==="rzp.io"&&!url.username&&!url.password&&!url.port&&!url.hash&&url.pathname.length>1?url.toString():null;}catch{return null;}
}
async function request<T>(path:string,body?:object):Promise<T>{
 const response=await fetch("/api/donations/staff/"+path,{method:body?"POST":"GET",cache:"no-store",credentials:"same-origin",
  headers:body?{"Content-Type":"application/json"}:undefined,body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(19000)});
 const data:unknown=await response.json().catch(()=>null);
 if(!response.ok||!data||typeof data!=="object")throw Error(data&&typeof data==="object"&&"message" in data&&typeof data.message==="string"?data.message:"Donation request could not be confirmed.");
 return data as T;
}
const fmt=(amount:string|null)=>amount===null?"—":"₹"+(BigInt(amount)/100n).toLocaleString("en-IN")+"."+(BigInt(amount)%100n).toString().padStart(2,"0");
export type StaffManualMethod="CASH"|"BANK"|"NEFT"|"CHEQUE";
const methodLabels:Record<StaffManualMethod,string>={CASH:"Cash",BANK:"Bank deposit",NEFT:"NEFT / bank transfer",CHEQUE:"Cheque"};
export function donationAmountInWords(minor:string):string {
 if(!/^\d{1,14}$/.test(minor))return "—";
 const one=["Zero","One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten","Eleven","Twelve","Thirteen","Fourteen","Fifteen","Sixteen","Seventeen","Eighteen","Nineteen"];
 const tens=["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"];
 function spell(n:bigint):string{
  if(n<20n)return one[Number(n)];
  if(n<100n)return tens[Number(n/10n)]+(n%10n?" "+spell(n%10n):"");
  for(const [base,label] of [[10000000n,"Crore"],[100000n,"Lakh"],[1000n,"Thousand"],[100n,"Hundred"]] as const){
   if(n>=base)return spell(n/base)+" "+label+(n%base?" "+spell(n%base):"");
  }
  return "";
 }
 const amount=BigInt(minor),rupees=amount/100n,paise=amount%100n;
 return spell(rupees)+(rupees===1n?" Rupee":" Rupees")+(paise?" and "+spell(paise)+(paise===1n?" Paisa":" Paise"):"")+" Only";
}
export function StaffDonationEntry({onManual,canBank=false,canAttachProof=false,actor}:{onManual:(proof:string,method:StaffManualMethod)=>void;canBank?:boolean;canAttachProof?:boolean;actor?:{displayName:string;roleName:string}}){
 const [options,setOptions]=useState<Options|null>(null),[optionError,setOptionError]=useState("");
 const [donor,setDonor]=useState({name:"",mobile:"",email:"",pan:"",panName:"",address:"",city:"",state:"",pin:"",remarks:"",recurringIntent:false});
 const [donorMode,setDonorMode]=useState<"NEW"|"EXISTING">("NEW"),[lookupSource,setLookupSource]=useState<"DONATION"|"MEMBER"|"BENEFICIARY">("MEMBER"),[lookupQuery,setLookupQuery]=useState(""),[lookupConsent,setLookupConsent]=useState(false),[lookupRows,setLookupRows]=useState<{reference:string;name:string;contact:string}[]>([]),[lookupNotice,setLookupNotice]=useState("");
 const [supportType,setSupportType]=useState<"GENERAL"|"SPECIFIC_CAMPAIGN"|"PROJECT_SUPPORT"|"CSR_INSTITUTIONAL"|"OTHER">("GENERAL"),[donationSource,setDonationSource]=useState<"INDIVIDUAL"|"CORPORATE"|"INSTITUTIONAL"|"OTHER">("INDIVIDUAL"),[project,setProject]=useState("");
 const [amount,setAmount]=useState(""),[kind,setKind]=useState<"GENERAL"|"CAMPAIGN">("GENERAL"),[campaign,setCampaign]=useState("");
 const [method,setMethod]=useState<"ONLINE"|"OFFLINE">("ONLINE"),[consent,setConsent]=useState(false);
 const [manualMethod,setManualMethod]=useState<StaffManualMethod>("CASH");
 const [draft,setDraft]=useState<Draft|null>(null),[checkout,setCheckout]=useState(""),[linkState,setLinkState]=useState("");
 const [busy,setBusy]=useState(false),[locked,setLocked]=useState(false),[linkAttempted,setLinkAttempted]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const pending=useRef<{requestKey:string;payload:object;minor:string}|null>(null),linkKey=useRef<string|null>(null),inFlight=useRef(false);
 const [panFile,setPanFile]=useState<File|null>(null),[panVerified,setPanVerified]=useState(false),[panStatus,setPanStatus]=useState("");
 const panCommand=useRef<{key:string;ref?:string}|null>(null);
 async function uploadPan(original:Draft){
  if(!panFile||panVerified)return;
  if(!canAttachProof||original.status!=="REQUESTED")throw Error("Private document upload is unavailable for this donation.");
  if(!["application/pdf","image/jpeg","image/png"].includes(panFile.type)||panFile.size<1||panFile.size>2097152)throw Error("Choose a PDF, JPG or PNG up to 2 MB.");
  const proofApi=async<T,>(path:string,body:object):Promise<T>=>{
   const r=await fetch("/api/donations/proofs/"+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store",signal:AbortSignal.timeout(19000)});
   const data=await r.json().catch(()=>null);if(!r.ok||!data)throw Error(typeof data?.message==="string"?data.message:"Private evidence could not be confirmed.");return data as T;
  };
  type Scan={proofRef:string;status:string;cleanVerified:boolean;uploadUrl?:string;uploadHeaders?:Record<string,string>};
  const cmd:{key:string;ref?:string}=panCommand.current??(panCommand.current={key:crypto.randomUUID()});
  const confirm=async()=>proofApi<Scan>(cmd.ref+"/confirm",{});
  const accept=(v:Scan)=>{if(v.status==="VALIDATED"&&v.cleanVerified){setPanVerified(true);setPanStatus("Private PAN document scanner-verified. Tax eligibility is not confirmed.");return true;}return false;};
  setPanStatus("Checking private document…");
  if(cmd.ref){try{if(accept(await confirm()))return;}catch{/* Recover original upload reservation, never start a second request. */}}
  const bytes=await panFile.arrayBuffer(),sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),v=>v.toString(16).padStart(2,"0")).join("");
  const v=await proofApi<Scan>("initiate",{donationNumber:original.donationNumber,requestKey:cmd.key,mime:panFile.type,sizeBytes:panFile.size,sha256});
  if(accept(v))return;
  if(v.status!=="UPLOAD_READY"||!v.uploadUrl||!v.uploadHeaders||!v.proofRef)throw Error("Private document reservation is unavailable. Retry the original request.");
  cmd.ref=v.proofRef;
  const url=new URL(v.uploadUrl);
  if(url.protocol!=="https:"||url.username||url.password||url.hash||v.uploadHeaders["Content-Type"]!==panFile.type)throw Error("Invalid private upload reservation.");
  const sent=await fetch(url,{method:"PUT",headers:v.uploadHeaders,body:bytes,credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(45000)});
  if(!sent.ok)throw Error("Private upload outcome uncertain. Retry verification.");
  if(!accept(await confirm()))throw Error("Private document has not been scanner-verified. Retry verification or remove the optional file.");
 }
 const load=async()=>{
  setOptionError("");setOptions(null);
  try{
   const value=await request<Options>("options");
   if(typeof value.generalAllowed!=="boolean"||typeof value.onlineReady!=="boolean"||!Array.isArray(value.campaigns)||
    value.campaigns.some(x=>!x||typeof x.value!=="string"||!/^cg-camp-[0-9]{8}$/.test(x.value)||typeof x.label!=="string"))throw Error("Permitted donation options cannot be verified.");
   setOptions(value);
   if(!value.generalAllowed){setKind("CAMPAIGN");setSupportType("SPECIFIC_CAMPAIGN");}
   if(!value.onlineReady)setMethod("OFFLINE");
  }catch(e){setOptionError(e instanceof Error?e.message:"Donation options unavailable.");}
 };
 useEffect(()=>{void load();},[]);
 useEffect(()=>{
  if(!locked)return;
  const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};
  window.addEventListener("beforeunload",warn);
  return()=>window.removeEventListener("beforeunload",warn);
 },[locked]);
 const clearDonorLookup=()=>{setDonor(old=>({...old,name:"",mobile:"",email:"",pan:"",panName:"",address:"",city:"",state:"",pin:""}));setConsent(false);setLookupConsent(false);setLookupRows([]);setLookupNotice("");setPanFile(null);panCommand.current=null;setPanVerified(false);setPanStatus("");};
 const update=(key:keyof typeof donor,value:string|boolean)=>setDonor(old=>({...old,[key]:value}));
 const valid=!!options&&consent&&!!donor.name.trim()&&/^[+]?[0-9]{8,15}$/.test(donor.mobile.trim())&&
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(donor.email.trim())&&!!donor.address.trim()&&
  (!donor.pan||/^[A-Za-z]{5}[0-9]{4}[A-Za-z]$/.test(donor.pan.trim()))&&(!donor.pin||/^[0-9]{6}$/.test(donor.pin))&&
  staffDonationMinor(amount)!==null&&(kind==="GENERAL"?options.generalAllowed:options.campaigns.some(c=>c.value===campaign))&&(!donor.panName.trim()||!!donor.pan.trim())&&(supportType!=="PROJECT_SUPPORT"||!!project)&&(!project||options.projects?.some(p=>p.value===project&&p.branchRef===(kind==="GENERAL"?null:options.campaigns.find(c=>c.value===campaign)?.branchRef))===true);
 async function lookup(reference?:string){
  if(busy||locked||!lookupConsent||(!reference&&lookupQuery.trim().length<3))return;
  setBusy(true);setError("");setLookupNotice("");
  try{
   const result=await request<{items:{reference:string;name:string;contact:string}[];hasMore?:boolean;donor:null|{name:string;mobile:string;email:string;address:string;city:string;state:string;pin:string}}>("lookup",
    {source:lookupSource,query:reference??lookupQuery.trim(),consent:true,select:!!reference});
   if(!Array.isArray(result.items))throw Error("Donor search is unavailable.");
   setLookupRows(result.items);
   if(reference&&result.donor){setConsent(false);setPanFile(null);panCommand.current=null;setPanVerified(false);setPanStatus("");const selected=result.donor;setDonor(old=>({...old,...selected,pan:"",panName:""}));setLookupNotice("Existing donor information loaded. Confirm or complete missing details before saving.");}
   else setLookupNotice(result.hasMore?"More matches exist. Narrow your search.":result.items.length?"Select the matching donor reference.":"No accessible donor matched your search.");
  }catch(e){setLookupRows([]);setError(e instanceof Error?e.message:"Donor lookup unavailable.");}
  finally{setBusy(false);}
 }
 async function saveDraft(){
  if(draft)return draft;
  if(!valid&&!pending.current)throw Error("Complete donor name, mobile, email, address, valid amount and consent.");
  if(!pending.current){
   const requestKey=crypto.randomUUID(),minor=staffDonationMinor(amount)!;
   pending.current={requestKey,minor,payload:{requestKey,campaignSlug:kind==="CAMPAIGN"?campaign:null,amount,consent:true,panName:donor.panName,support:{type:supportType,source:donationSource,projectRef:project||null},
    donor:{name:donor.name,mobile:donor.mobile,email:donor.email,pan:donor.pan,address:donor.address,
     geography:[donor.city,donor.state,donor.pin].filter(Boolean).join(", "),remarks:donor.remarks,recurringIntent:donor.recurringIntent}}};
  }
  setLocked(true);
  const result=await request<Draft>("draft",pending.current.payload);
  if(typeof result.donationNumber!=="string"||!/^CG-DON-[0-9]{8}$/.test(result.donationNumber)||
   typeof result.statusToken!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(result.statusToken)||!statuses.includes(result.status)||result.currency!=="INR"||typeof result.replayed!=="boolean"||
   result.amountMinor!==pending.current.minor||!Number.isFinite(Date.parse(result.expiresAt))||Date.parse(result.expiresAt)<=Date.now())
    throw Error("Original donation request cannot be confirmed. Keep the same request.");
  setDraft(result);setNotice("Donation "+result.donationNumber+" saved. No payment or receipt has been confirmed.");
  return result;
 }
 async function execute(online:boolean){
  if(inFlight.current||busy||(!valid&&!pending.current&&!draft))return;
  if(online&&(!options?.onlineReady||method!=="ONLINE"))return;
  inFlight.current=true;setBusy(true);setError("");setNotice("");
  try{
   const original=await saveDraft();
   await uploadPan(original);
   if(!online)return;
   if(!["REQUESTED","LINK_READY"].includes(original.status))throw Error("This donation is not eligible for a new payment link. Review its original status.");
   if(!linkKey.current)linkKey.current=crypto.randomUUID();
   setLinkAttempted(true);setCheckout("");
   const result=await request<Payment>("payment-link",{statusToken:original.statusToken,requestKey:linkKey.current});
   setLinkState(result.status);
   const url=staffDonationLink(result.checkoutUrl);
   if(result.status!=="LINK_READY"||!url)throw Error(result.message??"Payment link is not confirmed. Retry the original request only.");
   setCheckout(url);setNotice("Payment link confirmed by the provider. Receipt remains unissued until verified finance posting.");
  }catch(e){setError((e instanceof Error?e.message:"Donation outcome uncertain.")+" Keep the original details and retry the same action.");}
  finally{inFlight.current=false;setBusy(false);}
 }
 async function copy(value:string,message:string){try{await navigator.clipboard.writeText(value);setNotice(message);}catch{setError("Copy is unavailable on this device. Use the displayed link.");}}
 const cancel=(event:FormEvent)=>{if(locked&&!window.confirm("Leave this recorded or uncertain donation? Check the existing record before creating another."))event.preventDefault();};
 const minor=staffDonationMinor(amount),activeCampaign=options?.campaigns.find(c=>c.value===campaign)?.label;
 const branch=kind==="CAMPAIGN"?options?.campaigns.find(c=>c.value===campaign)?.branchRef:null;
 const projectOptions=(options?.projects??[]).filter(p=>p.branchRef===branch&&(kind!=="CAMPAIGN"||!!campaign));
 const supportLabels={GENERAL:"General Donation",SPECIFIC_CAMPAIGN:"Specific Campaign",PROJECT_SUPPORT:"Project Support",CSR_INSTITUTIONAL:"CSR / Institutional",OTHER:"Other"};
 const manualAllowed=draft?.status==="REQUESTED"&&!linkAttempted&&(!panFile||panVerified);
 const validationHint=!options||draft||valid?"":
  !donor.name.trim()?"Enter donor full name.":
  !/^[+]?[0-9]{8,15}$/.test(donor.mobile.trim())?"Enter an 8 to 15 digit donor mobile number.":
  !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(donor.email.trim())?"Enter a valid donor email address.":
  !donor.address.trim()?"Enter donor address.":
  donor.pan&&!/^[A-Za-z]{5}[0-9]{4}[A-Za-z]$/.test(donor.pan.trim())?"Enter PAN in ABCDE1234F format.":
  donor.panName.trim()&&!donor.pan.trim()?"Enter PAN number when Name as per PAN Card is supplied.":
  donor.pin&&!/^[0-9]{6}$/.test(donor.pin)?"Enter a 6-digit PIN code.":
  kind==="CAMPAIGN"&&!options.campaigns.some(c=>c.value===campaign)?"Select an eligible approved campaign.":
  supportType==="PROJECT_SUPPORT"&&!project?"Select an active project matching the donation branch.":
  staffDonationMinor(amount)===null?"Enter a valid rupee amount (₹1 or more, up to 2 decimals).":
  !consent?"Confirm donor authorization checkbox before saving.":"";
 return <section className={styles.workspace}>
  <header className={styles.heading}><div><h1>Add Donation</h1><p>Dashboard › Donations & Finance › Donations › Add Donation</p></div><a href="/admin/donations" onClick={cancel}>All Donations</a></header>
  {optionError&&<p role="alert">{optionError} <button type="button" onClick={()=>void load()}>Retry</button></p>}
  {!options&&!optionError&&<p role="status">Checking permitted donation options…</p>}
  {options&&!options.generalAllowed&&!options.campaigns.length&&<p role="alert">No eligible donation campaign is assigned to your current scope.</p>}
  {error&&<p role="alert" className={styles.error}>{error}</p>}{notice&&<p role="status" className={styles.notice}>{notice}</p>}
  <nav aria-label="Donation entry stages" className={styles.stages}>{["Donor Information","Donation Details","Payment Information","Review & Submit"].map((name,i)=><a key={name} href={"#donation-stage-"+(i+1)}><span>{i+1}</span>{name}</a>)}</nav>
  <div className={styles.layout}>
   <form onSubmit={e=>{e.preventDefault();void execute(false);}} className={styles.form}>
    <fieldset id="donation-stage-1" disabled={busy||locked||!options} className={styles.section}>
     <legend><span>1</span> Donor Information</legend>
     <div className={styles.donorTabs}><button type="button" aria-pressed={donorMode==="EXISTING"} onClick={()=>setDonorMode("EXISTING")}>Search Existing Donor</button><button type="button" aria-pressed={donorMode==="NEW"} onClick={()=>{if(donorMode!=="NEW"){clearDonorLookup();setDonorMode("NEW");}}}>Add New Donor</button></div>
     {donorMode==="EXISTING"&&<div className={styles.lookup}><label className={styles.check}><input type="checkbox" checked={lookupConsent} onChange={e=>{if(!e.target.checked)clearDonorLookup();else setLookupConsent(true);}}/>The donor authorizes lookup and reuse of their contact information.</label><div className={styles.grid}><label>Search source<select value={lookupSource} onChange={e=>{clearDonorLookup();setLookupSource(e.target.value as typeof lookupSource);}}><option value="MEMBER">Members</option><option value="DONATION">Previous donation</option><option value="BENEFICIARY">Consenting adult beneficiaries</option></select></label><label className={styles.wide}>Search {lookupSource==="DONATION"?"by original donation number":"by name, reference or contact"}<input value={lookupQuery} onChange={e=>{setLookupQuery(e.target.value);setLookupRows([]);setLookupNotice("");}} maxLength={100}/></label></div><button type="button" disabled={!lookupConsent||lookupQuery.trim().length<3||busy} onClick={()=>void lookup()}>Search</button>{lookupRows.map(item=><button key={item.reference} type="button" onClick={()=>void lookup(item.reference)}>{item.reference} · {item.name} {item.contact}</button>)}{lookupNotice&&<p role="status">{lookupNotice}</p>}</div>}
     <h3>Donor Personal &amp; Tax Information</h3><div className={styles.grid}>
      <label>Full Name *<input required maxLength={120} value={donor.name} onChange={e=>update("name",e.target.value)}/></label>
      <label>Mobile Number *<input required type="tel" maxLength={20} value={donor.mobile} onChange={e=>update("mobile",e.target.value)}/></label>
      <label>Email ID *<input required type="email" maxLength={254} value={donor.email} onChange={e=>update("email",e.target.value)}/></label>
      <label>PAN Number (optional)<input maxLength={10} value={donor.pan} placeholder="ABCDE1234F" onChange={e=>update("pan",e.target.value.toUpperCase())}/></label>
      <label>Name as per PAN Card<input maxLength={120} value={donor.panName} onChange={e=>update("panName",e.target.value)}/></label>
      <label className={styles.wide}>Address *<input required maxLength={300} value={donor.address} placeholder="House, street, locality" onChange={e=>update("address",e.target.value)}/></label>
      <label>City<input maxLength={40} value={donor.city} onChange={e=>update("city",e.target.value)}/></label>
      <label>State<input maxLength={40} value={donor.state} onChange={e=>update("state",e.target.value)}/></label>
      <label>PIN Code<input inputMode="numeric" maxLength={6} value={donor.pin} onChange={e=>update("pin",e.target.value)}/></label>
     </div>
     {canAttachProof&&<div className={styles.panUpload}><label>PAN Card (Optional)<input type="file" accept="application/pdf,image/jpeg,image/png" disabled={busy||locked} onChange={e=>{const f=e.target.files?.[0]??null;panCommand.current=null;setPanVerified(false);setPanStatus("");if(f&&(!["application/pdf","image/jpeg","image/png"].includes(f.type)||f.size<1||f.size>2097152)){setPanFile(null);setError("Choose a PDF, JPG or PNG up to 2 MB.");return;}setPanFile(f);}}/></label><small>Private scan · JPG, PNG or PDF, maximum 2 MB. Saved with the original donation before payment link generation.</small>{panFile&&<span>{panFile.name}</span>}{panStatus&&<p role="status">{panStatus}</p>}</div>}
     <p className={styles.hint}>PAN information must match the donor's actual legal name. Tax eligibility and receipt issuance require independent verification.</p>
     <label className={styles.check}><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>The donor has authorized recording their information and this donation request.</label>
    </fieldset>
    <fieldset id="donation-stage-2" disabled={busy||locked||!options} className={styles.section}>
     <legend><span>2</span> Donation Details</legend>
     <div className={styles.radios}>{(Object.keys(supportLabels) as (keyof typeof supportLabels)[]).map(value=><label key={value}><input type="radio" name="supportType" checked={supportType===value} disabled={value==="GENERAL"&&!options?.generalAllowed||value==="SPECIFIC_CAMPAIGN"&&!options?.campaigns.length} onChange={()=>{setSupportType(value);setProject("");if(value==="GENERAL"){setKind("GENERAL");setCampaign("");}else setKind(value==="SPECIFIC_CAMPAIGN"||campaign||!options?.generalAllowed?"CAMPAIGN":"GENERAL");}}/>{supportLabels[value]}</label>)}</div>
     <div className={styles.grid}>
      <label>Campaign *<select disabled={supportType==="GENERAL"} required={kind==="CAMPAIGN"} value={campaign} onChange={e=>{const v=e.target.value;setCampaign(v);setProject("");setKind(v||supportType==="SPECIFIC_CAMPAIGN"||!options?.generalAllowed?"CAMPAIGN":"GENERAL");}}><option value="">{supportType==="SPECIFIC_CAMPAIGN"||!options?.generalAllowed?"Select campaign":"General (no campaign)"}</option>{options?.campaigns.map(c=><option key={c.value} value={c.value}>{c.label}</option>)}</select></label>
      <label>Project / Program {supportType==="PROJECT_SUPPORT"?"*":"(optional)"}<select required={supportType==="PROJECT_SUPPORT"} value={project} onChange={e=>setProject(e.target.value)}><option value="">Select project</option>{projectOptions.map(p=><option key={p.value} value={p.value}>{p.label}</option>)}</select></label><label>Donation Source *<select value={donationSource} onChange={e=>setDonationSource(e.target.value as typeof donationSource)}>{[["INDIVIDUAL","Individual"],["CORPORATE","Corporate"],["INSTITUTIONAL","Institutional"],["OTHER","Other"]].map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label><label>Donation Amount (₹) *<input required inputMode="decimal" maxLength={15} value={amount} onChange={e=>setAmount(e.target.value)}/></label>
      <label>Amount in Words<input readOnly value={minor?donationAmountInWords(minor):""}/></label><label className={styles.check}><input type="checkbox" checked={donor.recurringIntent} onChange={e=>update("recurringIntent",e.target.checked)}/>Recurring donation interest (no automatic charge)</label>
      <label className={styles.full}>Purpose / Remarks<textarea maxLength={300} value={donor.remarks} onChange={e=>update("remarks",e.target.value)}/></label>
     </div>
    </fieldset>
    <section id="donation-stage-3" className={styles.section}><h2><span>3</span> Payment Information</h2>
     <div className={styles.paymentTabs}><label><input type="radio" name="method" checked={method==="OFFLINE"} disabled={busy||linkAttempted} onChange={()=>setMethod("OFFLINE")}/>Manual Entry (Offline)</label>
      <label><input type="radio" name="method" checked={method==="ONLINE"} disabled={busy||linkAttempted||!options?.onlineReady} onChange={()=>setMethod("ONLINE")}/>Online Payment (Payment Link)</label>{(["CASH","BANK","CHEQUE","NEFT"] as StaffManualMethod[]).filter(m=>m==="CASH"||canBank).map(m=><button key={m} type="button" aria-pressed={method==="OFFLINE"&&manualMethod===m} disabled={busy||linkAttempted} onClick={()=>{setManualMethod(m);setMethod("OFFLINE");}}>{methodLabels[m]}</button>)}</div>
     {method==="ONLINE"?<div className={styles.payment}>
      <div><strong>Razorpay Payment Gateway</strong><p>Generate a secure payment link for this request. This does not confirm a payment.</p>
       <button type="button" className={styles.green} disabled={busy||!options?.onlineReady||(!valid&&!pending.current&&!draft)||!!checkout} onClick={()=>void execute(true)}>{linkAttempted?"Retry Original Payment Link":"Generate Payment Link"}</button>
      </div><div><strong>Payment Link Details</strong>{checkout?<><input readOnly aria-label="Confirmed payment link" value={checkout}/><button type="button" onClick={()=>void copy(checkout,"Payment link copied.")}>Copy Link</button></>:<p>{linkState?linkState.replaceAll("_"," "):"Link will appear after generation"}</p>}</div>
      <div><strong>Share &amp; Send Link</strong>{checkout&&donor.email?<a href={"mailto:"+encodeURIComponent(donor.email.trim())+"?subject="+encodeURIComponent("CareGanga donation payment link")+"&body="+encodeURIComponent("Please use this CareGanga payment link: "+checkout)}>Open Email</a>:<p>Email available after link confirmation</p>}{checkout&&/^[+]?[0-9]{10,15}$/.test(donor.mobile.trim())?<a href={"https://wa.me/"+(donor.mobile.trim().replace(/^\+/,"").length===10?"91":"")+donor.mobile.trim().replace(/^\+/,"")+"?text="+encodeURIComponent("CareGanga donation payment link: "+checkout)} target="_blank" rel="noopener noreferrer">Open WhatsApp</a>:<p>WhatsApp available after link confirmation</p>}</div>
     </div>:<div className={styles.grid}>
      <label>Payment method<select value={manualMethod} disabled={busy||linkAttempted} onChange={e=>{const v=e.target.value;if(v==="CASH"||(canBank&&(v==="BANK"||v==="NEFT"||v==="CHEQUE")))setManualMethod(v);}}>
       <option value="CASH">Cash</option>{canBank&&<><option value="BANK">Bank deposit</option><option value="NEFT">NEFT / bank transfer</option><option value="CHEQUE">Cheque</option></>}
      </select></label>
      <p className={styles.hint}>{manualMethod==="CASH"?"Use the original physical cash voucher and independent cash review.":"Use original bank details and independent bank statement reconciliation."} The donation remains unpaid until the existing verification process confirms receipt.</p>
     </div>}
     {!options?.onlineReady&&<p className={styles.hint}>Online payment provider is not confirmed ready for this Foundation.</p>}
    </section>
    <div id="donation-stage-4" className={styles.actions}>
     {validationHint&&<p className={styles.hint} style={{flexBasis:"100%",margin:0}}>{validationHint}</p>}
     {draft&&panFile&&!panVerified&&!linkAttempted&&<button type="button" disabled={busy} onClick={()=>{setPanFile(null);panCommand.current=null;setPanStatus("Optional file removed from this form. Any reserved private evidence remains subject to scanner controls.");}}>Continue without optional file</button>}
     <button type="submit" disabled={busy||!!draft&&(!panFile||panVerified)||(!valid&&!pending.current)}>{busy?"Processing…":draft?"Retry Private Document":"Save as Draft"}</button>
     {draft&&manualAllowed&&method==="OFFLINE"&&<button type="button" className={styles.primary} disabled={manualMethod!=="CASH"&&!canBank} onClick={()=>onManual(draft.statusToken,manualMethod)}>Continue to {methodLabels[manualMethod]} Verification</button>}
     <a href="/admin/donations" onClick={cancel}>Cancel / All Donations</a>
    </div>
   </form>
   <aside className={styles.rail}>
    {actor&&<section className={styles.summary}><h3>Logged-in Employee <small>(Donation is created by)</small></h3><div className={styles.employee}><span aria-hidden="true">{actor.displayName.trim().split(/\s+/).slice(0,2).map(x=>x[0]??"").join("").toUpperCase()}</span><div><strong>{actor.displayName}</strong><p>{actor.roleName}</p></div></div><p className={styles.hint}>Auto-selected from your signed-in account.</p></section>}
    <section className={styles.summary}><h3>Live Summary</h3><dl><dt>Donor Name</dt><dd>{donor.name||"—"}</dd><dt>Campaign</dt><dd>{kind==="GENERAL"?"General":activeCampaign||"—"}</dd><dt>Donation Type</dt><dd>{supportLabels[supportType]}</dd><dt>Project</dt><dd>{projectOptions.find(p=>p.value===project)?.label||"—"}</dd><dt>Donation Source</dt><dd>{donationSource.toLowerCase()}</dd><dt>Amount</dt><dd>{fmt(minor)}</dd><dt>Payment Method</dt><dd>{method==="ONLINE"?"Online Payment (Payment Link)":methodLabels[manualMethod]}</dd><dt>Receipt</dt><dd>Not issued</dd>{draft&&<><dt>Donation Number</dt><dd>{draft.donationNumber}</dd><dt>Request Status</dt><dd>{(linkState||draft.status).replaceAll("_"," ")}</dd></>}</dl></section>
    <section className={styles.preview}><h3>Donation Receipt Preview</h3><div className={styles.receiptPaper}><p className={styles.watermark}>DRAFT — NOT A TAX RECEIPT</p><div className={styles.receiptBrand}><img src="/careganga-mark.webp" alt="" width={40} height={40}/><div><strong>CareGanga Foundation</strong><p>Donation acknowledgment preview</p></div></div><div className={styles.receiptMeta}><span>Donation request</span><strong>{draft?.donationNumber??"Generated on save"}</strong></div><div className={styles.receiptBox}><small>Donation amount</small><div className={styles.amount}>{fmt(minor)}</div><p>{minor?donationAmountInWords(minor):"Amount in words"}</p></div><div className={styles.receiptColumns}><div className={styles.receiptBox}><small>Donor Details</small><p>{donor.name||"Name —"}</p><p>{donor.address||"Address —"}</p><p>{donor.mobile||"Mobile —"}</p><p>{donor.email||"Email —"}</p><p>{donor.pan?"PAN supplied (private)":"PAN —"}</p></div><div className={styles.receiptBox}><small>Purpose &amp; Payment</small><p>{supportLabels[supportType]}</p><p>{activeCampaign||"General fund"}</p><p>{method==="ONLINE"?"Online (Razorpay)":methodLabels[manualMethod]}</p><p>Receipt not issued</p></div></div><p>Receipt is issued only after verified finance posting. No tax deduction, official seal or signature is asserted by this preview.</p></div></section>
    {draft&&<section className={styles.summary}><h3>Private donation proof</h3><p>Give the original private proof only to the donor or authorized finance operator. Never post it publicly.</p><button type="button" onClick={()=>void copy(draft.statusToken,"Private donation proof copied.")}>Copy private proof</button></section>}
   </aside>
  </div>
 </section>;
}
