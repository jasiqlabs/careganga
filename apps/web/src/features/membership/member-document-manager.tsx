"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {MemberPdfCard} from "./member-pdf-actions";
import styles from "./members-reference.module.css";
type Brand={configured:boolean;qrConfigured?:boolean;version:number;displayName?:string;signatoryName?:string};
type AssetKind="LOGO"|"SIGNATURE"|"SEAL";
type Asset={assetRef:string;kind:AssetKind;verified:boolean;status:string;uploadUrl?:string;uploadHeaders?:Record<string,string>};
type Pack={packRef:string;status:string;issueRevision:number;issuedAt:string|null;canDownload:boolean;canRetry:boolean};
type Pending={path:string;body:Record<string,unknown>;kind:"brand"|"issue"|"regenerate"};
const base="/api/membership/documents";
const kinds=["CARD","CERTIFICATE","WELCOME"] as const;
async function api<T>(path:string,body?:Record<string,unknown>):Promise<T>{
 const res=await fetch(base+path,{method:body?"POST":"GET",cache:"no-store",
  headers:body?{"Content-Type":"application/json"}:undefined,body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});
 const data:unknown=await res.json().catch(()=>null);
 if(!res.ok||data===null){
  const v=data&&typeof data==="object"?data as {message?:string}:{};
  throw new Error(v.message??"Official document outcome could not be confirmed. Refresh before retrying.");
 }
 return data as T;
}
/** Restricted to CG01 effective membership.documents.issue root permission by page and CG19. */
type Props={mode:"settings";memberRef?:never;memberNumber?:never}|{mode:"member";memberRef:string;memberNumber:string;initiallyOpen?:boolean;onUpdated?:()=>void;hideCards?:boolean};
export function MemberDocumentManager(props:Props){
 const {mode,memberRef,memberNumber}=props;const settings=mode==="settings",onUpdated=props.mode==="member"?props.onUpdated:undefined;
 const [opened,setOpened]=useState(settings||(props.mode==="member"&&!!props.initiallyOpen)),[brand,setBrand]=useState<Brand|null>(null),[assets,setAssets]=useState<Partial<Record<AssetKind,string>>>({});
 const [displayName,setDisplayName]=useState(""),[signatoryName,setSignatoryName]=useState(""),[password,setPassword]=useState("");
 const [pack,setPack]=useState<Pack|null>(null),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[note,setNote]=useState("");
 const pending=useRef<Pending|null>(null),working=useRef(false),seq=useRef(0);
 const refresh=useCallback(async()=>{
  const n=++seq.current;setLoading(true);
  try{
   const [current,member]=await Promise.all([
    api<Brand>("/config"),memberRef?api<{pack:Pack|null}>("/members/"+memberRef):Promise.resolve({pack:null})
   ]);
   if(n===seq.current&&document.visibilityState==="visible"){setBrand(current);setPack(member.pack);}
  }catch(e){if(n===seq.current)setError(e instanceof Error?e.message:"Official document state is unavailable.");}
  finally{if(n===seq.current)setLoading(false);}
 },[memberRef]);
 useEffect(()=>{if(opened)void refresh();},[opened,refresh]);
 useEffect(()=>{if(!opened||settings||busy||!brand?.configured||!brand.qrConfigured||pack?.status==="ISSUED"||pack?.status==="REVOKED")return;const timer=window.setInterval(()=>{if(document.visibilityState==="visible"&&!working.current)void refresh();},15000);return()=>window.clearInterval(timer);},[opened,settings,busy,brand?.configured,brand?.qrConfigured,pack?.status,refresh]);
 useEffect(()=>{
  if(memberRef){setPack(null);}
 },[memberRef]);
 useEffect(()=>{
  const hide=()=>{if(document.visibilityState==="hidden"){seq.current++;setPack(null);setBrand(null);setPassword("");setAssets({});setLoading(true);}
   else if(opened)void refresh();};
  document.addEventListener("visibilitychange",hide);
  return()=>document.removeEventListener("visibilitychange",hide);
 },[opened,refresh]);
 const work=async(job:()=>Promise<void>)=>{
  if(working.current)return;working.current=true;setBusy(true);setError("");setNote("");
  try{await job();}catch(e){setError(e instanceof Error?e.message:"Official document outcome cannot be confirmed. Refresh before retrying.");}
  finally{working.current=false;setBusy(false);setPassword("");}
 };
 async function upload(kind:AssetKind,file:File){
  if(!settings)return;
  await work(async()=>{
   if(!["image/jpeg","image/png"].includes(file.type)||file.size<1||file.size>2097152)throw Error("Use an actual Foundation JPG/PNG logo, seal or signature under 2 MB.");
   const raw=await file.arrayBuffer(),sha=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",raw))).map(n=>n.toString(16).padStart(2,"0")).join("");
   const intent=await api<Asset>("/assets",{kind,requestKey:crypto.randomUUID(),mime:file.type,sizeBytes:file.size,sha256:sha});
   if(intent.status!=="UPLOAD_READY"||!intent.uploadUrl||!intent.uploadHeaders)throw Error("Official private asset upload is unavailable. Refresh before retrying.");
   const sent=await fetch(intent.uploadUrl,{method:"PUT",headers:intent.uploadHeaders,body:file,signal:AbortSignal.timeout(20000)});
   if(!sent.ok)throw Error("Private branding upload could not be confirmed.");
   const verified=await api<Asset>("/assets/"+intent.assetRef+"/confirm",{});
   if(!verified.verified)throw Error("The selected Foundation branding image has not passed secure verification.");
   setAssets(v=>({...v,[kind]:intent.assetRef}));setNote(kind+" image was privately verified. Complete all three files before approval.");
  });
 }
 async function submit(cmd:Pending,enteredPassword:string){
  await work(async()=>{
   if(enteredPassword.length<8)throw Error("Enter your current Foundation password.");
   if((cmd.kind==="brand")!==settings)throw Error("This document action is unavailable here.");
   pending.current=cmd;
   const response=await api<{configured?:boolean;packRef?:string;status?:string;version?:number}>(cmd.path,{...cmd.body,currentPassword:enteredPassword});
   pending.current=null;
   await refresh();onUpdated?.();
   setNote(cmd.kind==="brand"?"Original verified Foundation brand configuration approved.":"Original official document request recorded as "+(response.status??"PENDING")+".");
  });
 }
 const approve=()=>settings&&submit({kind:"brand",path:"/config",body:{
  displayName:displayName.trim(),signatoryName:signatoryName.trim(),signatureAssetRef:assets.SIGNATURE,
  sealAssetRef:assets.SEAL,logoAssetRef:assets.LOGO,expectedVersion:brand?.version??0,requestKey:crypto.randomUUID()
 }},password);
 const issue=()=>{if(settings||!memberRef)return;void submit({kind:"issue",path:"/members/"+memberRef+"/issue",body:{requestKey:crypto.randomUUID()}},password);};
 const retry=()=>{const p=pending.current;if(p)void submit(p,password);};
 const assetTitle=(kind:AssetKind)=>kind==="LOGO"?"Official Foundation logo":kind==="SIGNATURE"?"Approved signatory signature":"Official seal";
 const assetHint=(kind:AssetKind)=>kind==="LOGO"?"PNG or JPG • Up to 2 MB":kind==="SIGNATURE"?"Transparent PNG/JPG • Up to 2 MB":"Stamp/Seal PNG or JPG • Up to 2 MB";

 if(settings){
  return <section className={styles.docSettingsWrap} aria-label="Document Settings">
   <div className={styles.docHeaderCard}>
    <div className={styles.docHeaderTitle}>
     <div className={styles.docHeaderIcon} aria-hidden="true">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
     </div>
     <div>
      <h3>Foundation Document Branding</h3>
      <p>Configure the approved logo, authorized signatory signature, and official seal used to generate membership cards, certificates, and welcome letters.</p>
     </div>
    </div>
    <div className={styles.docHeaderActions}>
     <button type="button" className={styles.docRefreshBtn} disabled={busy||loading} onClick={()=>void refresh()}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
      <span>{loading?"Checking…":"Refresh state"}</span>
     </button>
    </div>
   </div>

   {brand&&<div className={styles.docStatusRow}>
    <span role="status" className={`${styles.docStatusChip} ${brand.configured?styles.docStatusChipOk:styles.docStatusChipWarn}`}>
     {brand.configured?"✓ Branding Configured & Active":"⚠ Branding Setup Required"}
    </span>
    <span role="status" className={`${styles.docStatusChip} ${brand.qrConfigured?styles.docStatusChipOk:styles.docStatusChipWarn}`}>
     {brand.qrConfigured?"✓ QR Signing Key Configured":"⚠ QR Signing Key Not Configured"}
    </span>
   </div>}

   {error&&<div role="alert" className={`${styles.docAlert} ${styles.docAlertError}`}>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{flex:"none",marginTop:2}}><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
    <span>{error}</span>
   </div>}
   {note&&<div role="status" className={`${styles.docAlert} ${styles.docAlertNote}`}>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{flex:"none",marginTop:2}}><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
    <span>{note}</span>
   </div>}

   {loading&&!brand&&<p role="status" style={{fontSize:"13px",color:"#64748b"}}>Checking original Foundation document authority…</p>}

   {brand?.configured&&<div className={styles.docSectionCard}>
    <div className={styles.docSectionHead}>
     <h4>Approved Official Brand</h4>
     <p>Active configuration used for automated and manual membership document issuance.</p>
    </div>
    <div className={styles.docConfiguredSummary}>
     <div className={styles.docConfiguredItem}><small>Foundation Name</small><strong>{brand.displayName}</strong></div>
     <div className={styles.docConfiguredItem}><small>Authorized Signatory</small><strong>{brand.signatoryName}</strong></div>
     <div className={styles.docConfiguredItem}><small>Brand Version</small><strong>Version {brand.version}</strong></div>
    </div>
   </div>}

   {brand&&!brand.configured&&<div className={styles.docSectionCard}>
    <div className={styles.docSectionHead}>
     <h4>Approve Genuine Foundation Signing Assets</h4>
     <p>Upload your official Foundation logo, authorized signatory signature, and official seal. All three assets are privately verified before approval.</p>
    </div>

    <div className={styles.docAssetGrid}>
     {(["LOGO","SIGNATURE","SEAL"] as const).map(kind=>{
      const done=!!assets[kind];
      return <div key={kind} className={`${styles.docAssetCard} ${done?styles.docAssetCardVerified:""}`}>
       <div className={styles.docAssetTop}>
        <span className={styles.docAssetLabel}>
         {kind==="LOGO"&&<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>}
         {kind==="SIGNATURE"&&<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.586 7.586"/></svg>}
         {kind==="SEAL"&&<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>}
         <span>{assetTitle(kind)}</span>
        </span>
        <span className={`${styles.docBadge} ${done?styles.docBadgeDone:styles.docBadgePending}`}>{done?"✓ Verified":"Required"}</span>
       </div>
       <label className={styles.docUploadBox}>
        <input type="file" accept="image/png,image/jpeg" disabled={busy||loading} onChange={e=>{const file=e.target.files?.[0];if(file)void upload(kind,file);e.target.value="";}}/>
        <strong>{busy?"Uploading…":done?"Replace verified file":"Click to upload image"}</strong>
        <small>{done?"Verified "+kind.toLowerCase()+" ready":assetHint(kind)}</small>
       </label>
      </div>;
     })}
    </div>

    <div className={styles.docFieldGrid}>
     <label className={styles.docField}>
      <span>Approved Foundation display name</span>
      <input maxLength={120} placeholder="e.g. CareGanga Foundation" value={displayName} onChange={e=>setDisplayName(e.target.value)}/>
     </label>
     <label className={styles.docField}>
      <span>Actual authorized signatory name</span>
      <input maxLength={120} placeholder="e.g. Dr. A. K. Verma" value={signatoryName} onChange={e=>setSignatoryName(e.target.value)}/>
     </label>
    </div>

    <div className={styles.docApproveBar}>
     <label className={styles.docField}>
      <span>Current Foundation password (required to approve)</span>
      <input type="password" autoComplete="current-password" placeholder="Enter your admin password" value={password} onChange={e=>setPassword(e.target.value)}/>
     </label>
     <button type="button" className={styles.docPrimaryBtn} disabled={busy||loading||!!pending.current||!assets.LOGO||!assets.SIGNATURE||!assets.SEAL||displayName.trim().length<3||signatoryName.trim().length<2||password.length<8} onClick={()=>void approve()}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>
      <span>Approve original branding</span>
     </button>
    </div>
   </div>}

   {pending.current&&<div className="cg04-warning" role="status"><p>The official request result is uncertain. Refresh its current status before retrying the identical command. No duplicate issue should be created.</p>
    <label>Re-enter current Foundation password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
    <button disabled={busy||password.length<8} type="button" onClick={retry}>Retry original request</button></div>}
  </section>;
 }

 return <section className="cg04-panel cg04-document-desk" aria-label="Official membership documents">
  <div className="cg04-roster-head"><div><h3>Official membership documents</h3><p className="cg04-muted">View or issue official PDFs for this member, subject to verified approval, payment and signing assets.</p></div>
   <button type="button" disabled={busy} onClick={()=>{setOpened(x=>!x);setPassword("");}}>{opened?"Close document tools":"Open official document tools"}</button></div>
  {opened&&<>
   {error&&<p role="alert" className="cg04-error">{error}</p>}{note&&<p role="status">{note}</p>}
   <div className="cg04-buttons"><button type="button" disabled={busy||loading} onClick={()=>void refresh()}>Refresh current document state</button></div>
   {loading&&<p role="status">Checking original Foundation document authority…</p>}
   {brand?.configured&&!brand.qrConfigured&&<p role="status">The QR verification key is not configured. Ask the deployment administrator to complete the one-time setup.</p>}
   {brand&&!brand.configured&&<p role="status">Official document branding has not been configured. <a href="/admin/settings/documents">Open Document Settings</a> to complete setup.</p>}
   {!settings&&memberRef&&<div className="cg04-panel">
    <h4>Member documents · {memberNumber??"Selected member"}</h4>
    {pack?<><p>Status: <strong>{pack.status==="ISSUED"?"Three verified documents issued":pack.status==="REVOKED"?"Revoked":pack.status==="UNKNOWN"?"Issue outcome uncertain":pack.status}</strong></p>
     {pack.canDownload&&!(props.mode==="member"&&props.hideCards)&&<div className={styles.generatedDocGrid}>{kinds.map(kind=><MemberPdfCard key={kind} href={base+"/packs/"+pack.packRef+"/"+kind+"/download"} title={kind==="CARD"?"Membership ID Card":kind==="CERTIFICATE"?"Membership Certificate":"Membership Welcome Letter"} description="Official issued membership document" status="Generated" fileName={"CareGanga-"+kind.toLowerCase()+".pdf"}/>)}</div>}
     {pack.canRetry&&<button type="button" disabled={busy||loading} onClick={()=>void work(async()=>{await api("/packs/"+pack.packRef+"/reconcile",{});await refresh();onUpdated?.();setNote("Original document verification refreshed.");})}>Retry verification of original documents</button>}
     {pack.status!=="REVOKED"&&<><label>Current Foundation password for document changes<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
      {pack.status==="ISSUED"&&<button type="button" className="cg04-primary" disabled={busy||loading||!!pending.current||password.length<8} onClick={()=>{if(window.confirm("Regenerate all three membership PDFs? The previous verification QR will be revoked."))void submit({kind:"regenerate",path:"/packs/"+pack.packRef+"/regenerate",body:{requestKey:crypto.randomUUID()}},password);}}>Regenerate documents</button>}
      <button type="button" disabled={busy||password.length<8} onClick={()=>void work(async()=>{await api("/packs/"+pack.packRef+"/revoke",{currentPassword:password});await refresh();onUpdated?.();setNote("Original official document pack revoked.");})}>Revoke existing pack</button></>}
    </>:<p>Documents are not issued yet. Eligible active memberships are automatically processed after branding is approved.</p>}
    {brand?.configured&&brand.qrConfigured&&(!pack||pack.status==="REVOKED")&&<><label>Confirm current Foundation password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
     <button type="button" disabled={busy||loading||!!pending.current||password.length<8} className="cg04-primary" onClick={issue}>Issue three verified membership documents</button></>}
   </div>}
   {pending.current&&<div className="cg04-warning" role="status"><p>The official request result is uncertain. Refresh its current status before retrying the identical command. No duplicate issue should be created.</p>
    <label>Re-enter current Foundation password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
    <button disabled={busy||password.length<8} type="button" onClick={retry}>Retry original request</button></div>}
  </>}
 </section>;
}
