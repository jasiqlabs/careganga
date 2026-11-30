"use client";
import {useCallback,useEffect,useState,type ChangeEvent} from "react";
import styles from "./membership-reference.module.css";
import type {CG04MembershipEvidenceList,CG04MembershipEvidenceStatus,CG04MembershipEvidenceClass} from "@careganga/api-contracts";
const base="/api/community/documents";
async function api<T>(path:string,body?:Record<string,unknown>):Promise<T>{
 const r=await fetch(base+path,{method:body?"POST":"GET",headers:body?{"Content-Type":"application/json"}:undefined,body:body?JSON.stringify(body):undefined,cache:"no-store",signal:AbortSignal.timeout(15000)});
 const value=await r.json().catch(()=>null);
 if(!r.ok||!value)throw new Error(typeof value?.message==="string"?value.message:"Your protected document result is not confirmed.");
 return value as T;
}
export function MemberEvidencePanel({applicationRef,version,editable,onChange,onReady,proofType,savedProofType,onProofTypeChange,onSaveProofType,proofTypeBusy=false}:{applicationRef:string;version:number;editable:boolean;onChange:()=>void;onReady?:(ready:boolean)=>void;proofType?:string;savedProofType?:string;onProofTypeChange?:(v:string)=>void;onSaveProofType?:()=>void;proofTypeBusy?:boolean}){
 const [source,setSource]=useState<{ref:string;version:number;list:CG04MembershipEvidenceList}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[note,setNote]=useState("");
 const list=source?.ref===applicationRef&&source.version===version?source.list:null;
 const portrait=list?.files.find(f=>f.classification==="MEMBER_PORTRAIT");
 const [preview,setPreview]=useState<{ref:string;url:string}|null>(null);
 useEffect(()=>{setPreview(null);if(!portrait)return;let alive=true,url:string|undefined;const stop=new AbortController();void fetch(base+"/files/"+portrait.fileRef+"/download",{cache:"no-store",signal:stop.signal}).then(async r=>{if(!r.ok)throw Error();const blob=await r.blob();if(!["image/jpeg","image/png","image/webp"].includes(blob.type)||blob.size>10485760)throw Error();if(alive){url=URL.createObjectURL(blob);setPreview({ref:portrait.fileRef,url});}}).catch(()=>{});return()=>{alive=false;stop.abort();if(url)URL.revokeObjectURL(url);};},[portrait?.fileRef,portrait?.fileVersion]);
 const ready=!!list&&!busy&&(!editable||proofType===undefined||!!savedProofType&&proofType===savedProofType)&&!list.pending.length&&list.files.some(f=>f.classification==="MEMBER_IDENTITY_PROOF")&&list.files.some(f=>f.classification==="MEMBER_PORTRAIT");
 useEffect(()=>{onReady?.(ready);return()=>onReady?.(false);},[ready,onReady]);
 const refresh=useCallback(async()=>{setSource(null);const x=await api<CG04MembershipEvidenceList>("/applications/"+applicationRef+"/files");setSource({ref:applicationRef,version,list:x});},[applicationRef,version]);
 useEffect(()=>{let alive=true;void api<CG04MembershipEvidenceList>("/applications/"+applicationRef+"/files").then(v=>{if(alive)setSource({ref:applicationRef,version,list:v});}).catch(()=>{if(alive){setSource(null);setError("Original secure documents could not be confirmed. Refresh before submitting.");}});return()=>{alive=false;};},[applicationRef,version]);
 const upload=async(file:File,classification:CG04MembershipEvidenceClass)=>{
  if(busy||!editable||classification!=="MEMBER_PORTRAIT"&&proofType!==undefined&&(!savedProofType||proofType!==savedProofType))return;setBusy(true);setSource(null);setError("");setNote("");
  try{
   if(file.size<1||file.size>5242880||!["application/pdf","image/jpeg","image/png","image/webp"].includes(file.type)||classification==="MEMBER_PORTRAIT"&&file.type==="application/pdf")throw new Error("Choose a supported image or PDF up to 5 MB.");
   const checksum=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await file.arrayBuffer()))).map(b=>b.toString(16).padStart(2,"0")).join("");
   const intent=await api<CG04MembershipEvidenceStatus>("/intents",{applicationRef,applicationVersion:version,requestKey:crypto.randomUUID(),classification,mime:file.type,sizeBytes:file.size,sha256:checksum});
   if(intent.status!=="UPLOAD_READY"||!intent.uploadUrl||!intent.uploadHeaders)throw new Error("Secure storage is not ready. Refresh the original upload status before retrying.");
   const stored=await fetch(intent.uploadUrl,{method:"PUT",headers:intent.uploadHeaders,body:file,signal:AbortSignal.timeout(20000)});
   if(!stored.ok)throw new Error("The document transfer could not be confirmed. Refresh its status.");
   const verified=await api<CG04MembershipEvidenceStatus>("/intents/"+intent.uploadRef+"/confirm",{});
   if(!verified.cleanVerified)throw new Error("The document has not passed its security verification yet.");
   await refresh();onChange();setNote("Document verified securely.");
  }catch(e){setError(e instanceof Error?e.message:"The protected file result is uncertain.");await refresh().catch(()=>{});}finally{setBusy(false);}
 };
 const revoke=async(fileRef:string,fileVersion:number)=>{if(busy||!editable)return;setBusy(true);setSource(null);setError("");try{await api("/files/"+fileRef+"/revoke",{expectedVersion:fileVersion});await refresh();onChange();setNote("The previous document was revoked.");}catch(e){setError(e instanceof Error?e.message:"Revocation could not be confirmed.");}finally{setBusy(false);}};
 const picker=(classification:CG04MembershipEvidenceClass,label:string,photo=false)=>{const disabled=busy||proofTypeBusy||!photo&&proofType!==undefined&&(!savedProofType||proofType!==savedProofType);const choose=(e:ChangeEvent<HTMLInputElement>)=>{const f=e.target.files?.[0];if(f)void upload(f,classification);e.target.value="";};return <div className={styles.uploadSlot}><strong>{label}</strong><label className={styles.dropZone}>{photo&&portrait&&preview?.ref===portrait.fileRef&&preview?.url?<img className={styles.photoPreview} src={preview.url} alt="Uploaded profile photo"/>:<><span aria-hidden="true">⇧</span><strong>Click to upload</strong></>}<small>{photo?"JPG, PNG, WebP":"JPG, PNG, PDF"} (Max 5 MB)</small><input type="file" accept={photo?"image/jpeg,image/png,image/webp":"application/pdf,image/jpeg,image/png,image/webp"} disabled={disabled} onChange={choose}/></label><div className={styles.uploadActions}><label>Camera / Photo<input type="file" accept="image/jpeg,image/png,image/webp" capture={photo?"user":"environment"} disabled={disabled} onChange={choose}/></label>{!photo&&<label>Choose Document<input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" disabled={disabled} onChange={choose}/></label>}</div></div>;};
 return <section className={`cg04-panel ${styles.evidence}`}><h3>Upload Documents</h3><p className="cg04-muted">Upload your profile photo and identity documents.</p>
 {error&&<p role="alert" className="cg04-error">{error}</p>}{note&&<p role="status">{note}</p>}
 {editable&&<><div className={styles.photoRow}>{picker("MEMBER_PORTRAIT","Profile Photo *",true)}<div><strong>Photo Guidelines:</strong><ul><li>Recent passport-size photo</li><li>Clear and front view</li><li>No sunglasses</li><li>White or light background</li><li>Maximum 5 MB</li></ul></div></div>
 <div className={styles.identityCard}><h3>Identity Proof *</h3><p>Select any one identity proof and upload a clear copy.</p>{onProofTypeChange&&<div className={styles.proofSelect}><select aria-label="Identity proof type" value={proofType??""} disabled={busy||proofTypeBusy} onChange={e=>onProofTypeChange(e.target.value)}><option value="">Select identity proof</option>{[["AADHAAR","Aadhaar card"],["VOTER_ID","Voter ID"],["PAN","PAN card"],["PASSPORT","Passport"],["DRIVING_LICENCE","Driving licence"],["RATION_CARD","Ration card"],["OTHER","Other identity proof"]].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>{proofType&&proofType!==savedProofType&&!proofTypeBusy&&<button type="button" disabled={busy||proofTypeBusy} onClick={onSaveProofType}>Retry saving document type</button>}</div>}
 <div className={styles.uploadGrid}>{picker("MEMBER_IDENTITY_PROOF","Front Side *")}{picker("MEMBER_IDENTITY_BACK","Back Side (optional)")}</div></div></>}
 {list?.files.map(f=><div className="cg04-buttons" key={f.fileRef}><strong>{f.classification==="MEMBER_IDENTITY_PROOF"?"Identity proof — front":f.classification==="MEMBER_IDENTITY_BACK"?"Identity proof — back":"Profile photo"}</strong><a href={base+"/files/"+f.fileRef+"/download"}>Download privately</a>{editable&&<button type="button" disabled={busy} onClick={()=>void revoke(f.fileRef,f.fileVersion)}>Remove</button>}</div>)}
 {!!list?.pending.length&&<p role="status">Your document upload is still processing. Refresh documents before continuing.</p>}
 <div className="cg04-buttons"><button disabled={busy} type="button" onClick={()=>void refresh().catch(()=>setError("Documents cannot be confirmed."))}>Refresh documents</button></div>
 <div className={styles.important}><strong>Important Notes</strong><ul><li>Profile photo should be a recent passport-size photo with a clear front view.</li><li>All documents should be clearly visible and not blurred.</li><li>Maximum file size: 5 MB per file.</li><li>Accepted formats: JPEG, PNG, WebP for photos; JPEG, PNG, PDF for documents.</li><li>Profile photo and front identity proof are mandatory.</li></ul></div>
 <small>{ready?"Required identity proof and photo verified. You may continue.":"Upload your profile photo and front identity proof to continue."}</small>
 </section>;
}
