"use client";
import {useEffect,useRef,useState} from "react";
import styles from "./portal-login-toggle.module.css";

type Result={enabled:boolean;canManage:boolean;changed:boolean;emailDelivery?:string;whatsappDelivery?:string};
async function command(url:string,enabled?:boolean):Promise<Result>{
 const r=await fetch(url,{method:enabled===undefined?"GET":"POST",cache:"no-store",
  signal:AbortSignal.timeout(enabled===undefined?15000:32000),
  ...(enabled===undefined?{}:{headers:{"Content-Type":"application/json"},body:JSON.stringify({enabled})})});
 const data=await r.json().catch(()=>null) as (Result&{message?:string})|null;
 if(!r.ok||!data||typeof data.enabled!=="boolean"||typeof data.canManage!=="boolean")
  throw new Error(typeof data?.message==="string"?data.message:"Login status could not be confirmed. Refresh before retrying.");
 return data;
}
const label=(value:string|undefined)=>value==="ACCEPTED"?"accepted by provider":value==="SKIPPED"?"not eligible or no consent":value==="UNAVAILABLE"?"not configured or unavailable":value==="UNKNOWN"?"not confirmed":"not sent";
export function PortalLoginToggle({kind,caseRef,name,initialEnabled,canManage}:{kind:"membership"|"volunteers";caseRef?:string|null;name:string;initialEnabled?:boolean;canManage:boolean}){
 const [enabled,setEnabled]=useState(initialEnabled),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const lock=useRef(false);
 useEffect(()=>{setEnabled(initialEnabled);setMessage("");},[caseRef,initialEnabled]);
 async function toggle(){
  if(lock.current||!canManage||!caseRef)return;
  const intended=enabled===undefined?null:!enabled;
  lock.current=true;setBusy(true);setMessage("");
  const url="/api/"+kind+"/reviews/"+encodeURIComponent(caseRef)+"/portal-login";
  try{
   // Read the authoritative status before changing access, even if the table is stale.
   const current=await command(url);setEnabled(current.enabled);
   if(!current.canManage){setMessage("Login cannot be changed until approval, payment and identity checks are complete.");return;}
   const desired=intended??!current.enabled;
   if(desired===current.enabled){setMessage(current.enabled?"Login already enabled.":"Login already disabled.");return;}
   const next=await command(url,desired);setEnabled(next.enabled);
   setMessage(next.enabled
     ?next.changed?"Login enabled. Email: "+label(next.emailDelivery)+". WhatsApp: "+label(next.whatsappDelivery)+".": "Login already enabled."
     :"Login disabled.");
  }catch(e){
   const error=e instanceof Error?e.message:"Login change could not be confirmed.";
   try{const actual=await command(url);setEnabled(actual.enabled);}catch{setEnabled(undefined);}
   setMessage(error);
  }finally{lock.current=false;setBusy(false);}
 }
 const disabled=busy||!canManage||!caseRef;
 return <div className={styles.control}><button type="button" role="switch" aria-checked={enabled===true}
  aria-label={"Login access for "+name} aria-busy={busy} disabled={disabled} title={!canManage?"Login management requires an approved application and reviewer permission":enabled?"Disable login":"Enable login"}
  data-on={enabled===true} className={styles.toggle} onClick={()=>void toggle()}><span className={styles.knob}/></button>
  <small className={styles.state}>{busy?"Saving…":enabled===undefined?"Unknown":enabled?"Enabled":"Disabled"}</small>
  {message&&<small className={styles.message} role="status" aria-live="polite">{message}</small>}</div>;
}
