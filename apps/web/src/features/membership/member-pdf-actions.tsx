"use client";
import {useEffect,useRef,useState} from "react";
import {Download,Eye,FileText} from "lucide-react";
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
export function MemberPdfCard({href,title,description,status,fileName}:{href?:string;title:string;description:string;status:string;fileName:string}){
 const [doc,setDoc]=useState<{blob:Blob;url:string}|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(false),[retry,setRetry]=useState(0),[visible,setVisible]=useState(true),[preview,setPreview]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const change=()=>{setVisible(document.visibilityState==="visible");setPreview(false);};change();document.addEventListener("visibilitychange",change);return()=>document.removeEventListener("visibilitychange",change);},[]);
 useEffect(()=>{setDoc(null);setError("");setLoading(false);if(!href||!visible)return;let active=true,url="";const abort=new AbortController();setLoading(true);void getPdf(href,abort.signal).then(blob=>{if(active){url=URL.createObjectURL(blob);setDoc({blob,url});}}).catch(e=>{if(active)setError(e instanceof Error?e.message:"PDF unavailable.");}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;abort.abort();if(url)URL.revokeObjectURL(url);};},[href,retry,visible]);
 useEffect(()=>{if(preview&&doc&&dialog.current&&!dialog.current.open)dialog.current.showModal();},[preview,doc]);
 return <article className={styles.generatedDocCard}><div className={styles.generatedDocVisual}>{doc?<object className={styles.generatedDocPdf} data={doc.url+"#toolbar=0&navpanes=0&scrollbar=0&view=Fit"} type="application/pdf" aria-label={title}><FileText size={42}/></object>:<div className={styles.generatedDocPlaceholder}><FileText size={40}/><small>{loading?"Preparing PDF…":error?"PDF unavailable":status}</small></div>}<span className={doc?styles.paidBadge:styles.waitBadge}>{doc?"Generated":error?"Unavailable":loading?"Preparing":status}</span></div><div className={styles.generatedDocBody}><strong>{title}</strong><small>{description}</small>{error&&<p role="alert">{error}</p>}<div className={styles.generatedDocActions}>{doc?<><button type="button" onClick={()=>setPreview(true)}><Eye size={14}/> View</button><button type="button" onClick={()=>save(doc.blob,fileName)}><Download size={14}/> Download</button></>:href&&error?<button type="button" onClick={()=>setRetry(v=>v+1)}>Retry</button>:null}</div></div>{preview&&doc&&<dialog ref={dialog} className={styles.previewDialog} onCancel={e=>{e.preventDefault();setPreview(false);}} aria-label={title}><div className={styles.sectionHead}><h3>{title}</h3><button type="button" onClick={()=>setPreview(false)}>× Close</button></div><object data={doc.url} type="application/pdf" aria-label={title}><p>Use Download to open this PDF.</p></object><button type="button" onClick={()=>save(doc.blob,fileName)}><Download size={14}/> Download</button></dialog>}</article>;
}
