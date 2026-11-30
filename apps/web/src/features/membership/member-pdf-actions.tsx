"use client";
import {useEffect,useRef,useState} from "react";
import {CreditCard,Download,Eye,FileText,Printer,ShieldCheck,X} from "lucide-react";
import styles from "./members-reference.module.css";

async function getPdf(href:string,signal?:AbortSignal){
 const r=await fetch(href,{cache:"no-store",signal:signal??AbortSignal.timeout(30000)});
 if(!r.ok){const v=await r.json().catch(()=>null);throw Error(typeof v?.message==="string"?v.message:"The membership PDF could not be generated. Please retry.");}
 const blob=await r.blob();
 if(blob.type!=="application/pdf"||blob.size<5||blob.size>10485760||await blob.slice(0,5).text()!=="%PDF-")throw Error("The membership PDF could not be confirmed.");
 return blob;
}
function save(blob:Blob,name:string){
 const url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download=name;a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1500);
}
export function MemberPdfDownload({href,label="Download PDF",fileName="CareGanga-membership-payment-slip.pdf",className}:{href:string;label?:string;fileName?:string;className?:string}){
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const running=useRef(false);
 async function download(){if(running.current)return;running.current=true;setBusy(true);setError("");try{save(await getPdf(href),fileName);}catch(e){setError(e instanceof Error?e.message:"PDF unavailable. Please retry.");}finally{running.current=false;setBusy(false);}}
 return <div className={styles.pdfDownload}><button type="button" className={className??styles.outlineLink} disabled={busy} onClick={()=>void download()}><Download size={14}/>{busy?"Preparing PDF…":label}</button>{error&&<small role="alert">{error}</small>}</div>;
}
export function MemberPdfCard({href,title,description,status,fileName,volunteerCard}:{href?:string;title:string;description:string;status:string;fileName:string;volunteerCard?:{number:string;layoutVersion:number}}){
 const [doc,setDoc]=useState<{blob:Blob;url:string}|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(false),[retry,setRetry]=useState(0),[visible,setVisible]=useState(true),[preview,setPreview]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const change=()=>{setVisible(document.visibilityState==="visible");setPreview(false);};change();document.addEventListener("visibilitychange",change);return()=>document.removeEventListener("visibilitychange",change);},[]);
 useEffect(()=>{setDoc(null);setError("");setLoading(false);if(!href||!visible)return;let active=true,url="";const abort=new AbortController();setLoading(true);void getPdf(href,abort.signal).then(blob=>{if(active){url=URL.createObjectURL(blob);setDoc({blob,url});}}).catch(e=>{if(active)setError(e instanceof Error?e.message:"PDF unavailable.");}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;abort.abort();if(url)URL.revokeObjectURL(url);};},[href,retry,visible]);
 useEffect(()=>{if(!volunteerCard&&preview&&doc&&dialog.current&&!dialog.current.open)dialog.current.showModal();},[preview,doc,volunteerCard]);
 return <article className={styles.generatedDocCard}><div className={styles.generatedDocVisual}>{doc?<object className={styles.generatedDocPdf} data={doc.url+"#toolbar=0&navpanes=0&scrollbar=0&view=Fit"} type="application/pdf" aria-label={title}><FileText size={42}/></object>:<div className={styles.generatedDocPlaceholder}><FileText size={40}/><small>{loading?"Preparing PDF…":error?"PDF unavailable":status}</small></div>}<span className={doc?styles.paidBadge:styles.waitBadge}>{doc?"Generated":error?"Unavailable":loading?"Preparing":status}</span></div><div className={styles.generatedDocBody}><strong>{title}</strong><small>{description}</small>{error&&<p role="alert">{error}</p>}<div className={styles.generatedDocActions}>{doc?<><button type="button" onClick={()=>setPreview(true)}><Eye size={14}/> View</button><button type="button" onClick={()=>save(doc.blob,fileName)}><Download size={14}/> Download</button></>:href&&error?<button type="button" onClick={()=>setRetry(v=>v+1)}>Retry</button>:null}</div></div>{preview&&doc&&volunteerCard&&href?<VolunteerIdCardPreview href={href} original={doc} fileName={fileName} number={volunteerCard.number} layoutVersion={volunteerCard.layoutVersion} close={()=>setPreview(false)}/>:preview&&doc&&<dialog ref={dialog} className={styles.previewDialog} onCancel={e=>{e.preventDefault();setPreview(false);}} aria-label={title}><div className={styles.sectionHead}><h3>{title}</h3><button type="button" onClick={()=>setPreview(false)}>× Close</button></div><object data={doc.url} type="application/pdf" aria-label={title}><p>Use Download to open this PDF.</p></object><button type="button" onClick={()=>save(doc.blob,fileName)}><Download size={14}/> Download</button></dialog>}</article>;
}

/** Same issued PDF, three actual views; all downloads and print use the verified original. */
function VolunteerIdCardPreview({href,original,fileName,number,layoutVersion,close}:{href:string;original:{blob:Blob;url:string};fileName:string;number:string;layoutVersion:number;close:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),[mode,setMode]=useState<"both"|"front"|"back">("both"),[views,setViews]=useState<{front:string;back:string}|null>(null),[error,setError]=useState(""),[retry,setRetry]=useState(0);
 useEffect(()=>{if(dialog.current&&!dialog.current.open)dialog.current.showModal();},[]);
 useEffect(()=>{
  let active=true;const abort=new AbortController(),urls:string[]=[];setViews(null);setError("");
  const side=(s:string)=>getPdf(href.replace(/\/download$/,"/sides/"+s),abort.signal);
  void Promise.all([side("front"),side("back")]).then(([f,b])=>{if(!active)return;const front=URL.createObjectURL(f),back=URL.createObjectURL(b);urls.push(front,back);setViews({front,back});}).catch(e=>{if(active)setError(e instanceof Error?e.message:"Card preview unavailable.");});
  return()=>{active=false;abort.abort();urls.forEach(u=>URL.revokeObjectURL(u));};
 },[href,retry]);
 const openPrint=()=>{const url=URL.createObjectURL(original.blob),win=window.open(url+"#view=Fit","_blank");if(win){try{win.opener=null;}catch{}window.setTimeout(()=>URL.revokeObjectURL(url),60000);}else{URL.revokeObjectURL(url);setError("Allow pop-ups to open the print-ready PDF.");}};
 const sides=mode==="both"?["front","back"] as const:[mode] as const;
 return <dialog ref={dialog} className={styles.idCardDialog} aria-label="Official Volunteer Photo ID Card" onCancel={e=>{e.preventDefault();close();}}>
  <header className={styles.idCardHeader}>
   <div className={styles.idCardHeading}><span className={styles.idCardHeadingIcon}><CreditCard size={25}/></span><div><h3>Official Volunteer Photo ID Card <span className={styles.idCardReady}><ShieldCheck size={13}/> PRINT READY</span></h3><p>{number?"ID: "+number+" · ":""}Double-sided Photo ID</p></div></div>
   <div className={styles.idCardControls}><div role="group" aria-label="Select card side" className={styles.idCardTabs}>{(["both","front","back"] as const).map(s=><button type="button" key={s} aria-pressed={mode===s} onClick={()=>setMode(s)}>{s==="both"?"Both Sides":s==="front"?"Front":"Back"}</button>)}</div>
    <button type="button" onClick={openPrint} title="Open the print-ready PDF in a new tab"><Printer size={16}/> Print</button><button type="button" className={styles.idCardDownload} onClick={()=>save(original.blob,fileName)}><Download size={16}/> Download PDF</button><button type="button" className={styles.idCardClose} onClick={close}><X size={16}/> Close</button></div>
  </header>
  <div className={styles.idCardStage}>
   {error&&<div role="alert" className={styles.idCardError}>{error} <button type="button" onClick={()=>setRetry(v=>v+1)}>Retry</button></div>}
   {!views&&!error&&<p role="status">Preparing secure card preview…</p>}
   {views&&<div className={styles.idCardSides} data-count={sides.length}>{sides.map(side=><div key={side} className={styles.idCardSide} data-landscape={layoutVersion===0?"true":"false"}><object type="application/pdf" aria-label={side==="front"?"Volunteer ID card front":"Volunteer ID card back"} data={views[side]+"#toolbar=0&navpanes=0&scrollbar=0&view=Fit"}><a href={views[side]} target="_blank" rel="noreferrer">Open {side} side</a></object></div>)}</div>}
  </div>
 </dialog>;
}
