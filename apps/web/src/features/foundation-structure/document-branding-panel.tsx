"use client";
import {useEffect,useRef,useState} from "react";
import {Image as ImageIcon,Signature,Stamp,ShieldCheck,RefreshCw} from "lucide-react";
import styles from "./document-branding-panel.module.css";
type Kind="LOGO"|"SIGNATURE"|"SEAL";
type Asset={assetRef:string;kind:Kind;status:string;verifiedAt:string|null};
type Config={configured:boolean;version:number;displayName?:string;signatoryName?:string;logoAssetRef?:string|null;signatureAssetRef?:string|null;sealAssetRef?:string|null;availableAssets:Asset[]};
type Grant={assetRef:string;status:string;uploadUrl?:string;uploadHeaders?:Record<string,string>};
const kinds=[{kind:"LOGO",label:"Organization logo",Icon:ImageIcon},{kind:"SIGNATURE",label:"Authorized signature",Icon:Signature},{kind:"SEAL",label:"Official seal",Icon:Stamp}] as const;
async function request<T>(path:string,body?:object):Promise<T>{
 const r=await fetch("/api/document-branding/"+path,{cache:"no-store",signal:AbortSignal.timeout(25000),...(body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
 const data=await r.json().catch(()=>null);if(!r.ok||!data)throw Error(typeof data?.message==="string"?data.message:"Document settings unavailable.");return data as T;
}
export function DocumentBrandingPanel({legalName}:{legalName:string}){
 const [config,setConfig]=useState<Config|null>(null),[name,setName]=useState(""),[signatory,setSignatory]=useState(""),[selected,setSelected]=useState<Record<Kind,string>>({LOGO:"",SIGNATURE:"",SEAL:""}),[password,setPassword]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const pending=useRef<{body:object}|null>(null),mounted=useRef(true),lock=useRef(false);
 const populate=(c:Config)=>{setConfig(c);setName(c.displayName||legalName||"");setSignatory(c.signatoryName||"");setSelected({LOGO:c.logoAssetRef||"",SIGNATURE:c.signatureAssetRef||"",SEAL:c.sealAssetRef||""});};
 useEffect(()=>{mounted.current=true;void request<Config>("config").then(c=>{if(mounted.current)populate(c);}).catch(e=>{if(mounted.current)setError(e.message);});return()=>{mounted.current=false;};},[]);
 const reload=async()=>{if(lock.current)return;lock.current=true;setBusy(true);setError("");try{populate(await request<Config>("config"));pending.current=null;setPassword("");}catch(e){setError(e instanceof Error?e.message:"Reload failed.");}finally{lock.current=false;setBusy(false);}};
 const upload=async(kind:Kind,file:File)=>{if(lock.current||pending.current)return;lock.current=true;setBusy(true);setError("");setNotice("");try{
 if(!["image/png","image/jpeg"].includes(file.type)||file.size<1||file.size>2097152)throw Error("Choose a PNG or JPG image up to 2 MB.");
 const sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await file.arrayBuffer()))).map(b=>b.toString(16).padStart(2,"0")).join("");
 const grant=await request<Grant>("assets",{kind,mime:file.type,sizeBytes:file.size,sha256,requestKey:crypto.randomUUID()});
 if(grant.status==="UPLOAD_READY"){
 if(!grant.uploadUrl||!grant.uploadHeaders||new URL(grant.uploadUrl).protocol!=="https:")throw Error("Secure upload reservation unavailable.");
 const r=await fetch(grant.uploadUrl,{method:"PUT",headers:grant.uploadHeaders,body:file,signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error("Upload failed. Select the file again.");
 }else if(grant.status!=="VALIDATED")throw Error("Secure storage unavailable. Try again later.");
 const verified=await request<Grant>("assets/"+grant.assetRef+"/confirm",{});
 if(verified.status!=="VALIDATED")throw Error("Image verification is not complete. Please try again.");
 const current=await request<Config>("config");setConfig(current);setSelected(v=>({...v,[kind]:grant.assetRef}));setNotice("Image verified and saved to your asset library. Apply the branding when ready.");
 }catch(e){setError(e instanceof Error?e.message:"Upload unavailable.");}finally{lock.current=false;setBusy(false);}};
 const apply=async()=>{if(lock.current||!config||password.length<8||!name.trim()||!signatory.trim())return;lock.current=true;setBusy(true);setNotice("");setError("");try{
 if(!pending.current)pending.current={body:{displayName:name.trim(),signatoryName:signatory.trim(),logoAssetRef:selected.LOGO||null,signatureAssetRef:selected.SIGNATURE||null,sealAssetRef:selected.SEAL||null,expectedVersion:config.version,requestKey:crypto.randomUUID()}};
 await request("config",{...pending.current.body,currentPassword:password});pending.current=null;setPassword("");populate(await request<Config>("config"));setNotice("Verified branding applied. New official documents will use this configuration.");
 }catch(e){setError(e instanceof Error?e.message:"Branding could not be applied.");}finally{lock.current=false;setBusy(false);}};
 return <section className={styles.panel}><header><div><h2>Document &amp; Branding Settings</h2><p>Use the Foundation profile above for official organization and registration details. Manage shared document assets here.</p></div><button type="button" disabled={busy} onClick={()=>void reload()}><RefreshCw size={15}/> Refresh</button></header>
 {error&&<p role="alert" className={styles.error}>{error}</p>}{notice&&<p role="status" className={styles.notice}>{notice}</p>}
 {!config?<p>Loading document branding settings…</p>:<><p className={styles.status}><ShieldCheck size={17}/>{config.configured?"Approved branding · Version "+config.version:"Branding not yet applied. Upload assets at any time."}</p>
 <div className={styles.fields}><label>Foundation display name<input value={name} maxLength={120} disabled={busy||!!pending.current} onChange={e=>setName(e.target.value)}/></label><label>Authorized signatory name<input value={signatory} maxLength={120} disabled={busy||!!pending.current} onChange={e=>setSignatory(e.target.value)}/></label></div>
 <div className={styles.assets}>{kinds.map(({kind,label,Icon})=>{const items=config.availableAssets.filter(a=>a.kind===kind);const active=kind==="LOGO"?config.logoAssetRef:kind==="SIGNATURE"?config.signatureAssetRef:config.sealAssetRef;return <section key={kind}><Icon size={25}/><h3>{label}</h3><p>{active?"Approved image available":"No approved image"}</p><label>Choose verified image<select value={selected[kind]} disabled={busy||!!pending.current} onChange={e=>setSelected(v=>({...v,[kind]:e.target.value}))}><option value="">No image (remove from active branding)</option>{active&&!items.some(a=>a.assetRef===active)&&<option value={active}>Current approved image</option>}{items.map((a,i)=><option value={a.assetRef} key={a.assetRef}>{a.assetRef===active?"Current approved image":"Verified upload "+(i+1)}{a.verifiedAt?" · "+new Date(a.verifiedAt).toLocaleDateString("en-IN"):""}</option>)}</select></label>{selected[kind]&&<button type="button" disabled={busy||!!pending.current} onClick={()=>setSelected(v=>({...v,[kind]:""}))}>Remove image</button>}<label className={styles.upload}>Upload / replace image<input type="file" accept="image/png,image/jpeg" disabled={busy||!!pending.current} onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f)void upload(kind,f);}}/></label></section>;})}</div>
 <p className={styles.help}>Verified uploads remain available for later selection. Apply any combination of verified images. Removed images stay in historical snapshots, and new receipts omit them. Official member and volunteer credentials still require all three images; changing approved branding can require credential renewal under the existing verification rules.</p>
 <form className={styles.apply} onSubmit={e=>{e.preventDefault();void apply();}}><label>Confirm your password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} disabled={busy}/></label><button className={styles.primary} disabled={busy||password.length<8||name.trim().length<3||signatory.trim().length<2} type="submit">{pending.current?"Retry original update":"Save & Apply"}</button></form></>}
 </section>;
}
