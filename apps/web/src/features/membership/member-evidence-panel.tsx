"use client";
import {useCallback,useEffect,useState,type ChangeEvent} from "react";
import styles from "./membership-reference.module.css";
import type {CG04MembershipEvidenceList,CG04MembershipEvidenceStatus,CG04MembershipEvidenceClass,CG04MembershipEvidenceFile} from "@careganga/api-contracts";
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
 const frontDoc=list?.files.find(f=>f.classification==="MEMBER_IDENTITY_PROOF");
 const backDoc=list?.files.find(f=>f.classification==="MEMBER_IDENTITY_BACK");
 const [previews,setPreviews]=useState<Record<string,string>>({});

 useEffect(()=>{
  const urls:Record<string,string>={};
  const stop=new AbortController();
  let alive=true;
  const load=async()=>{
   if(!list?.files)return;
   for(const file of list.files){
    if(["image/jpeg","image/png","image/webp"].includes(file.mime)){
     try{
      const r=await fetch(base+"/files/"+file.fileRef+"/download",{cache:"no-store",signal:stop.signal});
      if(r.ok){
       const blob=await r.blob();
       if(alive){urls[file.fileRef]=URL.createObjectURL(blob);}
      }
     }catch{}
    }
   }
   if(alive)setPreviews({...urls});
  };
  void load();
  return()=>{alive=false;stop.abort();Object.values(urls).forEach(u=>URL.revokeObjectURL(u));};
 },[list?.files]);

 const ready=!!list&&!busy&&(!editable||proofType===undefined||(!!savedProofType&&proofType===savedProofType))&&!list.pending.length&&list.files.some(f=>f.classification==="MEMBER_IDENTITY_PROOF")&&list.files.some(f=>f.classification==="MEMBER_PORTRAIT");
 useEffect(()=>{onReady?.(ready);return()=>onReady?.(false);},[ready,onReady]);

 const refresh=useCallback(async()=>{
  setSource(null);
  const x=await api<CG04MembershipEvidenceList>("/applications/"+applicationRef+"/files");
  setSource({ref:applicationRef,version,list:x});
 },[applicationRef,version]);

 useEffect(()=>{
  let alive=true;
  void api<CG04MembershipEvidenceList>("/applications/"+applicationRef+"/files")
   .then(v=>{if(alive)setSource({ref:applicationRef,version,list:v});})
   .catch(()=>{if(alive){setSource(null);setError("Original secure documents could not be confirmed. Refresh before submitting.");}});
  return()=>{alive=false;};
 },[applicationRef,version]);

 const upload=async(file:File,classification:CG04MembershipEvidenceClass)=>{
  if(busy||!editable||(classification!=="MEMBER_PORTRAIT"&&proofType!==undefined&&(!savedProofType||proofType!==savedProofType)))return;
  setBusy(true);setSource(null);setError("");setNote("");
  try{
   if(file.size<1||file.size>5242880||!["application/pdf","image/jpeg","image/png","image/webp"].includes(file.type)||(classification==="MEMBER_PORTRAIT"&&file.type==="application/pdf"))
    throw new Error("Choose a supported image or PDF up to 5 MB.");
   const checksum=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await file.arrayBuffer()))).map(b=>b.toString(16).padStart(2,"0")).join("");
   const intent=await api<CG04MembershipEvidenceStatus>("/intents",{applicationRef,applicationVersion:version,requestKey:crypto.randomUUID(),classification,mime:file.type,sizeBytes:file.size,sha256:checksum});
   if(intent.cleanVerified){await refresh();onChange();setNote("Document already verified securely.");return;}
   if(intent.status!=="UPLOAD_READY"||!intent.uploadUrl||!intent.uploadHeaders)throw new Error("Secure storage is not ready. Refresh the original upload status before retrying.");
   const stored=await fetch(intent.uploadUrl,{method:"PUT",headers:intent.uploadHeaders,body:file,signal:AbortSignal.timeout(20000)});
   if(!stored.ok&&![409,412].includes(stored.status))throw new Error("The document transfer could not be confirmed. Select the same file to retry, or discard the unfinished upload.");
   const verified=await api<CG04MembershipEvidenceStatus>("/intents/"+intent.uploadRef+"/confirm",{});
   if(!verified.cleanVerified)throw new Error("The document has not passed its security verification yet.");
   await refresh();onChange();setNote("Document verified securely.");
  }catch(e){setError(e instanceof Error?e.message:"The protected file result is uncertain.");await refresh().catch(()=>{});}finally{setBusy(false);}
 };

 const discard=async(uploadRef:string)=>{if(busy||!editable)return;setBusy(true);setError("");try{await api("/intents/"+uploadRef+"/discard",{});await refresh();setNote("Unfinished upload cleared. Choose a file again.");}catch(e){setError(e instanceof Error?e.message:"Could not clear the unfinished upload.");await refresh().catch(()=>{});}finally{setBusy(false);}};
 const revoke=async(fileRef:string,fileVersion:number)=>{
  if(busy||!editable)return;
  setBusy(true);setSource(null);setError("");
  try{
   await api("/files/"+fileRef+"/revoke",{expectedVersion:fileVersion});
   await refresh();onChange();setNote("The previous document was revoked.");
  }catch(e){setError(e instanceof Error?e.message:"Revocation could not be confirmed.");}finally{setBusy(false);}
 };

 const renderDocSlot=(classification:CG04MembershipEvidenceClass,label:string,slotName:string,existing?:CG04MembershipEvidenceFile)=>{
  const disabled=busy||proofTypeBusy||(proofType!==undefined&&(!savedProofType||proofType!==savedProofType));
  const choose=(e:ChangeEvent<HTMLInputElement>)=>{const f=e.target.files?.[0];if(f)void upload(f,classification);e.target.value="";};
  const previewUrl=existing?previews[existing.fileRef]:undefined;
  return(
   <div className={styles.uploadSlot}>
    <strong className={styles.slotLabel}>{label}</strong>
    {existing?(
     <div className={styles.uploadedCard}>
      {previewUrl?(
       <img src={previewUrl} alt={label} className={styles.uploadedImage}/>
      ):(
       <div className={styles.uploadedPdfCard}>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#0d9488" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="15" x2="15" y2="15"/></svg>
        <span>{slotName} Uploaded</span>
       </div>
      )}
      {editable&&<button type="button" className={styles.removeCircleBtn} aria-label={`Remove ${label}`} disabled={busy} onClick={()=>void revoke(existing.fileRef,existing.fileVersion)}>×</button>}
     </div>
    ):(
     <>
      <label className={styles.dropZone}>
       <svg className={styles.uploadIcon} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#0d9488" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
       <span className={styles.dropClick}>Click to upload</span>
       <span className={styles.slotName}>{slotName}</span>
       <small>JPG, PNG, PDF (Max 5 MB)</small>
       <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" disabled={disabled} onChange={choose}/>
      </label>
      <div className={styles.uploadActions}>
       <label className={styles.cameraBtn}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
        Camera / Photo
        <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" disabled={disabled} onChange={choose}/>
       </label>
       <label className={styles.chooseDocBtn}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
        Choose Document
        <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" disabled={disabled} onChange={choose}/>
       </label>
      </div>
     </>
    )}
   </div>
  );
 };

 const choosePhoto=(e:ChangeEvent<HTMLInputElement>)=>{const f=e.target.files?.[0];if(f)void upload(f,"MEMBER_PORTRAIT");e.target.value="";};
 const portraitUrl=portrait?previews[portrait.fileRef]:undefined;

 return(
  <section className={`cg04-panel ${styles.evidence}`}>
   <div className={styles.evidenceHeader}>
    <h2>Upload Documents</h2>
    <p>Upload your profile photo and identity documents.</p>
   </div>
   {error&&<p role="alert" className="cg04-error">{error}</p>}
   {note&&<p role="status" className="cg04-muted">{note}</p>}
   {editable&&list?.pending.map(p=><div key={p.uploadRef} className="cg04-panel"><p>Unfinished {p.classification==="MEMBER_PORTRAIT"?"profile photo":p.classification==="MEMBER_IDENTITY_BACK"?"identity back":"identity front"} upload. Select the same file to retry or clear it to upload a replacement.</p><button type="button" disabled={busy} onClick={()=>void discard(p.uploadRef)}>Discard unfinished upload</button></div>)}
   {editable&&(
    <>
     <div className={styles.photoRow}>
      <div className={styles.photoUploadSlot}>
       <strong className={styles.photoLabel}>Profile Photo *</strong>
       {portrait?(
        <div className={styles.uploadedCard}>
         {portraitUrl?(
          <img src={portraitUrl} alt="Uploaded profile photo" className={styles.uploadedImage}/>
         ):(
          <div className={styles.uploadedPdfCard}>
           <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#0d9488" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
           <span>Profile Photo</span>
          </div>
         )}
         <button type="button" className={styles.removeCircleBtn} aria-label="Remove profile photo" disabled={busy} onClick={()=>void revoke(portrait.fileRef,portrait.fileVersion)}>×</button>
        </div>
       ):(
        <>
         <label className={styles.dropZone}>
          <svg className={styles.uploadIcon} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#0d9488" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
          <span className={styles.dropClick}>Click to upload</span>
          <small>JPG, PNG, WebP (Max 5 MB)</small>
          <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={choosePhoto}/>
         </label>
         <div className={styles.uploadActions}>
          <label className={styles.cameraBtn}>
           <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
           Camera / Photo
           <input type="file" accept="image/jpeg,image/png,image/webp" capture="user" disabled={busy} onChange={choosePhoto}/>
          </label>
         </div>
        </>
       )}
      </div>

      {portrait&&portraitUrl&&(
       <div className={styles.previewBox}>
        <span>Preview</span>
        <div className={styles.previewThumb}>
         <img src={portraitUrl} alt="Thumbnail preview"/>
        </div>
       </div>
      )}

      <div className={styles.guidelines}>
       <strong>Photo Guidelines:</strong>
       <ul>
        <li>Recent passport-size photo</li>
        <li>Clear and front view</li>
        <li>No sunglasses</li>
        <li>White or light background</li>
        <li>Maximum 5 MB</li>
       </ul>
      </div>
     </div>

     <div className={styles.identityCard}>
      <div className={styles.identityHeader}>
       <div className={styles.identityTitle}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0d9488" strokeWidth="2"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="7" y1="8" x2="17" y2="8"/><line x1="7" y1="12" x2="17" y2="12"/><line x1="7" y1="16" x2="13" y2="16"/></svg>
        <h3>Identity Proof *</h3>
       </div>
       <p>Select any one identity proof and upload clear copy.</p>
      </div>

      {onProofTypeChange&&(
       <div className={styles.proofSelectWrapper}>
        <select aria-label="Identity proof type" value={proofType??""} disabled={busy||proofTypeBusy} onChange={e=>onProofTypeChange(e.target.value)} className={styles.proofSelectInput}>
         <option value="">Select identity proof</option>
         {[["AADHAAR","Aadhaar card"],["VOTER_ID","Voter ID"],["PAN","PAN card"],["PASSPORT","Passport"],["DRIVING_LICENCE","Driving licence"],["RATION_CARD","Ration Card"],["OTHER","Other identity proof"]].map(([v,l])=><option key={v} value={v}>{l}</option>)}
        </select>
       </div>
      )}

      <div className={styles.uploadGrid}>
       {renderDocSlot("MEMBER_IDENTITY_PROOF","Front Side *","Front Side",frontDoc)}
       {renderDocSlot("MEMBER_IDENTITY_BACK","Back Side","Back Side",backDoc)}
      </div>
     </div>
    </>
   )}

   <div className={styles.importantNotesCard}>
    <div className={styles.importantNotesTitle}>
     <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#b45309" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
     <strong>Important Notes</strong>
    </div>
    <ul>
     <li>Profile photo should be a recent passport-size photo with a clear front view.</li>
     <li>All documents should be clearly visible and not blurred.</li>
     <li>Maximum file size allowed is 5 MB per file</li>
     <li>Accepted formats: JPEG, PNG, WebP for photo; JPEG, PNG, PDF for documents.</li>
     <li>Profile photo and identity proof (front side) are mandatory for verification</li>
    </ul>
   </div>
  </section>
 );
}
