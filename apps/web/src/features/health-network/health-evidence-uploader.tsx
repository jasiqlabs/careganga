"use client";
import {useEffect,useRef,useState} from "react";
import {CheckCircle2,Eye,FileCheck2,FileUp,RefreshCw,ShieldCheck,Trash2,Upload} from "lucide-react";

type Class="HEALTH_PROVIDER_REGISTRATION"|"HEALTH_CENTER_LICENSE"|"HEALTH_BANK_PROOF";
type Props={providerRef:string;centerRef?:string;sourceVersion:number;classification:Class;
 onVerified?:(fileRef:string,version:number)=>void;disabled?:boolean};
type Intent={uploadRef:string;status:string;uploadUrl?:string;
 uploadHeaders?:Record<string,string>};
type Verified={fileRef:string|null;fileVersion:number|null;cleanVerified:boolean;status:string};
const route="/api/documents/health-draft";
const labels:Record<Class,string>={
  HEALTH_PROVIDER_REGISTRATION:"Provider registration or licence",
  HEALTH_CENTER_LICENSE:"Center licence or supporting certificate",
  HEALTH_BANK_PROOF:"Protected bank proof"
};
async function request<T>(path:string,method:"GET"|"POST"="GET",body?:object):Promise<T>{
  const response=await fetch(route+path,{
    method,cache:"no-store",credentials:"same-origin",
    ...(body?{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})
  });
  const raw:unknown=await response.json().catch(()=>null);
  if(!response.ok)throw Error(
    raw&&typeof raw==="object"&&"message" in raw&&typeof raw.message==="string"?
      raw.message:"Secure file operation unavailable.");
  return raw as T;
}
export function HealthEvidenceUploader({
  providerRef,centerRef,sourceVersion,classification,onVerified,disabled=false
}:Props){
  const [file,setFile]=useState<File|null>(null);
  const [busy,setBusy]=useState(false);
  const [uploadRef,setUploadRef]=useState("");
  const [confirmed,setConfirmed]=useState(false);
  const [uncertain,setUncertain]=useState(false);
  const [notice,setNotice]=useState("");
  const [fileRefresh,setFileRefresh]=useState(0);
  const requestKey=useRef("");
  const title=labels[classification];
  function choose(f:File|null){
    if(busy||uncertain)return;
    setFile(f);setUploadRef("");setConfirmed(false);setNotice("");
    requestKey.current=crypto.randomUUID();
  }
  async function verifyOriginal(ref:string){
    const result=await request<Verified>("/intents/"+encodeURIComponent(ref));
    if(result.cleanVerified&&result.fileRef&&result.fileVersion){
      setUncertain(false);setConfirmed(true);
      onVerified?.(result.fileRef,result.fileVersion);
      setFileRefresh(x=>x+1);
      setNotice(title+" securely verified. It remains private.");
    }else{
      setUncertain(false);setConfirmed(false);
      setNotice("Original file status: "+result.status.replaceAll("_"," ").toLowerCase()+
        ". Do not treat this as a verified document.");
    }
  }
  async function upload(){
    if(disabled||busy||uncertain||!file)return;
    if(!["application/pdf","image/jpeg","image/png","image/webp"].includes(file.type)||
      file.size<1||file.size>10485760){
      setNotice("Choose a PDF, JPG, PNG or WebP under 10 MB.");return;
    }
    setBusy(true);setNotice("");
    try{
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await file.arrayBuffer())))
        .map(byte=>byte.toString(16).padStart(2,"0")).join("");
      const response=await request<Intent>("/intents","POST",{
        providerRef,centerRef:centerRef??null,sourceVersion,
        classification,requestKey:requestKey.current||crypto.randomUUID(),
        mime:file.type,sizeBytes:file.size,sha256:digest
      });
      if(!response.uploadRef)throw Error("The original file intent was not recorded.");
      setUploadRef(response.uploadRef);
      if(!response.uploadUrl||!response.uploadHeaders){
        setNotice("Private storage or malware scanning is not available. No document was verified.");
        return;
      }
      if(!response.uploadUrl.startsWith("https://")||
        response.uploadHeaders["Content-Type"]!==file.type)
        throw Error("The secure storage permission could not be verified.");
      const put=await fetch(response.uploadUrl,{
        method:"PUT",body:file,headers:response.uploadHeaders,
        credentials:"omit",mode:"cors",cache:"no-store"
      });
      if(!put.ok)throw Error("The upload outcome is unknown. Check the original upload.");
      const original=await request<Verified>(
        "/intents/"+encodeURIComponent(response.uploadRef)+"/confirm","POST");
      if(!original.cleanVerified||!original.fileRef||!original.fileVersion){
        setUncertain(true);setNotice("File or malware verification is incomplete. Check original status.");
        return;
      }
      setConfirmed(true);setUncertain(false);
      onVerified?.(original.fileRef,original.fileVersion);
      setFileRefresh(x=>x+1);
      setNotice(title+" securely verified and private.");
    }catch(e){
      setUncertain(true);
      setNotice(e instanceof Error?e.message:"The upload is uncertain. Check original status.");
    }finally{setBusy(false);}
  }
  return <div className="cg14-subbox">
    <div className="cg14-subbox-head">
      <span><ShieldCheck size={15} aria-hidden="true"/> {title}</span>
      {confirmed&&<span className="cg-hbadge cg-hbadge--verified">Verified</span>}
    </div>
    <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:"10px"}}>
      <label className="cg-hbtn-outline" style={{cursor:disabled||busy||uncertain?"not-allowed":"pointer",display:"inline-flex",alignItems:"center",gap:"7px",margin:0}}>
        <FileUp size={15} aria-hidden="true"/>
        <span>{file?file.name:"Choose PDF, JPG, PNG or WebP (max 10 MB)"}</span>
        <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" style={{display:"none"}}
          disabled={disabled||busy||uncertain}
          onChange={e=>choose(e.target.files?.[0]??null)}/>
      </label>
      <button type="button" className="cg14-btn-green" disabled={disabled||busy||uncertain||!file||confirmed}
        onClick={()=>void upload()}><Upload size={14} aria-hidden="true"/> {busy?"Verifying...":"Upload privately"}</button>
      {!!uploadRef&&<button type="button" className="cg-hbtn-outline" disabled={busy}
        onClick={()=>{setBusy(true);void verifyOriginal(uploadRef).catch(error=>{
          setUncertain(true);setNotice(error instanceof Error?error.message:
            "Original upload status unavailable.");
        }).finally(()=>setBusy(false));}}><RefreshCw size={14} aria-hidden="true"/> Check original upload</button>}
      {uncertain&&<button type="button" className="cg-hbtn-outline" disabled={busy} onClick={()=>{
        setUncertain(false);
        setNotice("Use the same original upload request or check its status before retrying.");
      }}>Review retry</button>}
    </div>
    {!!notice&&<p className={uncertain?"notice error":"notice"} role={uncertain?"alert":"status"}>{notice}</p>}
    {classification!=="HEALTH_BANK_PROOF"&&<HealthFileList
      providerRef={providerRef} centerRef={centerRef} refresh={fileRefresh}
      onChoose={onVerified}/>}
  </div>;
}


type ProtectedItem={fileRef:string;classification:string;status:string;
 currentVersion:boolean;fileVersion:number};
function HealthFileList({providerRef,centerRef,refresh,onChoose}:{
  providerRef:string;centerRef?:string;refresh:number;
  onChoose?:(fileRef:string,version:number)=>void
}){
  const [files,setFiles]=useState<ProtectedItem[]>([]);
  const [notice,setNotice]=useState("");
  const [working,setWorking]=useState(false);
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    let live=true;
    const params=centerRef?new URLSearchParams({centerRef}).toString():"";
    void request<{files:ProtectedItem[]}>(
      "/providers/"+encodeURIComponent(providerRef)+(params?"?"+params:""))
      .then(data=>{if(live)setFiles(Array.isArray(data.files)?data.files:[]);})
      .catch(()=>{if(live)setNotice("Current private file list is unavailable.");});
    return()=>{live=false;};
  },[providerRef,centerRef,refresh,revision]);
  async function revoke(file:ProtectedItem){
    if(working)return;
    setWorking(true);setNotice("");
    try{
      await request("/files/"+encodeURIComponent(file.fileRef)+"/revoke",
        "POST",{expectedRevision:file.fileVersion});
      setRevision(x=>x+1);
      setNotice("The original private proof was withdrawn.");
    }catch(e){
      setNotice(e instanceof Error?e.message:"File withdrawal cannot be confirmed.");
    }finally{setWorking(false);}
  }
  return <div style={{display:"grid",gap:"8px",paddingTop:"4px",borderTop:"1px solid #E2E8F0"}}>
    <strong style={{fontSize:".82rem",color:"#111827",display:"inline-flex",alignItems:"center",gap:"6px"}}>
      <FileCheck2 size={14} aria-hidden="true"/> Current private supporting files
    </strong>
    {!!notice&&<p role="status" className="notice">{notice}</p>}
    {files.length===0&&<p className="muted" style={{margin:0,fontSize:".8rem"}}>No verified supporting files recorded yet.</p>}
    {files.map(file=><div key={file.fileRef} style={{display:"flex",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",gap:"8px",padding:"9px 12px",border:"1px solid #E2E8F0",borderRadius:"10px",background:"#FFFFFF"}}>
      <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:"8px"}}>
        <span style={{fontSize:".84rem",fontWeight:600,color:"#111827"}}>
          {file.classification==="HEALTH_CENTER_LICENSE"?"Center licence":"Provider registration"}
        </span>
        <span className={file.status==="VALIDATED"&&file.currentVersion?"cg-hbadge cg-hbadge--verified":"cg-hbadge cg-hbadge--pending"}>
          {file.status==="VALIDATED"&&file.currentVersion?"Verified, current":"Not currently eligible"}
        </span>
      </div>
      {file.status==="VALIDATED"&&file.currentVersion&&<div style={{display:"flex",flexWrap:"wrap",gap:"6px"}}>
        <a className="cg-hbtn-outline" href={"/api/documents/health-draft/files/"+
          encodeURIComponent(file.fileRef)+"/download"}><Eye size={14} aria-hidden="true"/> View proof</a>
        {onChoose&&<button type="button" className="cg14-btn-green" disabled={working}
          onClick={()=>{onChoose(file.fileRef,file.fileVersion);
            setNotice("Current verified proof selected for this registration.");}}>
          <CheckCircle2 size={14} aria-hidden="true"/> Use verified proof</button>}
        <button type="button" className="cg-hbtn-outline" disabled={working} onClick={()=>void revoke(file)}>
          <Trash2 size={14} aria-hidden="true"/> Revoke</button>
      </div>}
    </div>)}
  </div>;
}
