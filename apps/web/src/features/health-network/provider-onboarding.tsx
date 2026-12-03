"use client";
import {useCallback,useEffect,useRef,useState,type FormEvent} from "react";
import Link from "next/link";
import {ArrowLeft,Building2,CheckCircle2,ClipboardCheck,Clock,Edit3,Eye,Landmark,MapPin,Plus,Save,Search,ShieldCheck,Trash2,UserPlus} from "lucide-react";
import {blankCenter,CenterEditor,type CenterDraft} from "./center-editor";
import {HealthEvidenceUploader} from "./health-evidence-uploader";
import {CenterRepresentatives} from "./center-representatives";
import {HealthSelect} from "./health-select";
type ProviderDraft={providerCode:string;legalName:string;providerType:string;
 contactName:string;contactPhone:string;contactEmail:string;registrationRef:string};
type Row={providerRef:string;code:string;name:string;type:string;
 status:string;version:number;centerCount:number};
type Detail={provider:{providerRef:string;code:string;name:string;status:string;version:number;
 type:string;contactName:string;contactPhone:string;
 contactEmail:string|null;registrationRef:string|null};centers:{
 centerRef:string;code:string;name:string;type:string;status:string;version:number;
 accessState:string;publicationState:string;publicSlug:string|null;publicationGeneration:number}[]};
type Option={value:string;label:string};
type CenterDetail={centerRef:string;version:number;center:CenterDraft};
const types=[["HOSPITAL","Hospital"],["CLINIC","Clinic"],
 ["DIAGNOSTIC_LAB","Diagnostic lab"],["PHARMACY","Pharmacy"],
 ["NURSING","Nursing center"],["OTHER","Other provider"]] as const;
function statusBadgeClass(status:string){
  if(["VERIFIED","ENABLED","PUBLISHED","ACTIVE"].includes(status))return "cg-hbadge cg-hbadge--verified";
  if(["SUBMITTED","RETURNED"].includes(status))return "cg-hbadge cg-hbadge--submitted";
  if(["SUSPENDED","REJECTED","DISABLED"].includes(status))return "cg-hbadge cg-hbadge--suspended";
  return "cg-hbadge cg-hbadge--pending";
}
const emptyProvider=():ProviderDraft=>({providerCode:"",legalName:"",providerType:"CLINIC",
 contactName:"",contactPhone:"",contactEmail:"",registrationRef:""});
async function api<T>(path:string,method:"GET"|"POST"|"PATCH"="GET",body?:object):Promise<T>{
  const response=await fetch("/api/health-network/"+path,{
    method,credentials:"same-origin",cache:"no-store",
    ...(body?{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})
  });
  const raw:unknown=await response.json().catch(()=>null);
  if(!response.ok)throw Object.assign(new Error(
    raw&&typeof raw==="object"&&"message" in raw&&typeof raw.message==="string"?
      raw.message:"Healthcare request cannot be confirmed."),{status:response.status});
  return raw as T;
}
function ProviderFields({value,onChange,disabled=false}:{value:ProviderDraft;
 onChange:(next:ProviderDraft)=>void;disabled?:boolean}){
  const provider=value,setProvider=onChange;
  return <div className="cg14-form-grid-4">
        <label className="cg14-field">
          <span>Provider code *</span>
          <input required maxLength={24} disabled={disabled} value={provider.providerCode}
            placeholder="E.g. CG-PROV-01"
            onChange={e=>setProvider({...provider,providerCode:e.target.value.toUpperCase()})}/>
        </label>
        <label className="cg14-field">
          <span>Legal organization name *</span>
          <input required maxLength={180} disabled={disabled} value={provider.legalName}
            placeholder="Registered hospital or clinic name"
            onChange={e=>setProvider({...provider,legalName:e.target.value})}/>
        </label>
        <div className="cg14-field">
          <span>Organization type *</span>
          <HealthSelect size="sm" ariaLabel="Organization type"
            value={provider.providerType} disabled={disabled}
            options={types.map(([key,label])=>({value:key,label}))}
            onChange={v=>setProvider({...provider,providerType:v})}/>
        </div>
        <label className="cg14-field">
          <span>Contact person *</span>
          <input required maxLength={120} disabled={disabled} value={provider.contactName}
            placeholder="Full name"
            onChange={e=>setProvider({...provider,contactName:e.target.value})}/>
        </label>
        <label className="cg14-field">
          <span>Registered contact number *</span>
          <input required type="tel" maxLength={16} disabled={disabled} value={provider.contactPhone}
            placeholder="10-digit mobile number"
            onChange={e=>setProvider({...provider,contactPhone:e.target.value})}/>
        </label>
        <label className="cg14-field">
          <span>Email (optional)</span>
          <input type="email" maxLength={180} disabled={disabled} value={provider.contactEmail}
            placeholder="contact@example.com"
            onChange={e=>setProvider({...provider,contactEmail:e.target.value})}/>
        </label>
        <label className="cg14-field">
          <span>Registration reference (optional)</span>
          <input maxLength={120} disabled={disabled} value={provider.registrationRef}
            placeholder="Govt / clinic reg. no."
            onChange={e=>setProvider({...provider,registrationRef:e.target.value})}/>
        </label>
      </div>;
}
export function ProviderOnboarding({canManage,canSelectAccounts,canViewFinance,canManageFinance,
 canVerify,canActivate,canPublish}:{
 canManage:boolean;canSelectAccounts:boolean;canViewFinance:boolean;canManageFinance:boolean;
 canVerify:boolean;canActivate:boolean;canPublish:boolean
}){
  const [list,setList]=useState<Row[]>([]);
  const [listStatus,setListStatus]=useState("ALL");
  const [listSearch,setListSearch]=useState("");
  const [appliedListSearch,setAppliedListSearch]=useState("");
  const [nextListOffset,setNextListOffset]=useState<number|null>(null);
  const [listPageLoading,setListPageLoading]=useState(false);
  const listRequest=useRef(0),detailRequest=useRef(0);
  const [detailLoading,setDetailLoading]=useState(false);
  const activeProvider=useRef("");
  const [selected,setSelected]=useState<Detail|null>(null);
  const [detailTab,setDetailTab]=useState<"locations"|"proof"|"bank">("locations");
  const [activeCenterRef,setActiveCenterRef]=useState<string>("");
  const [provider,setProvider]=useState(emptyProvider);
  const [centers,setCenters]=useState<CenterDraft[]>([blankCenter()]);
  const [mode,setMode]=useState<"list"|"create">("list");
  const [editingProvider,setEditingProvider]=useState(false);
  const [centerEditor,setCenterEditor]=useState<{
    centerRef:string|null;version:number;value:CenterDraft}|null>(null);
  const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
  const [notice,setNotice]=useState(""),[error,setError]=useState("");
  const [uncertain,setUncertain]=useState(false);
  const [options,setOptions]=useState<Option[]>([]);
  const [representativeRefresh,setRepresentativeRefresh]=useState(0);
  const [account,setAccount]=useState("");
  const [bankProof,setBankProof]=useState("");
  const [providerProof,setProviderProof]=useState("");
  const [centerProofs,setCenterProofs]=useState<Record<string,string>>({});
  const [accessPassword,setAccessPassword]=useState("");
  const [publicationPassword,setPublicationPassword]=useState("");
  const [suspensionPassword,setSuspensionPassword]=useState("");
  const [publicSlug,setPublicSlug]=useState("");
  const reviewRequestKeys=useRef<Record<string,string>>({});
  const [existingBankProof,setExistingBankProof]=useState("");
  const [maskedLabel,setMaskedLabel]=useState("");
  const [bankVersion,setBankVersion]=useState(0);
  const key=useRef("");
  const loadList=useCallback(async(offset=0)=>{
    const requestId=++listRequest.current;
    const query=new URLSearchParams({
      offset:String(offset),status:listStatus,q:appliedListSearch
    });
    const rows=await api<{providers:Row[];nextOffset:number|null}>(
      "providers?"+query.toString());
    if(requestId!==listRequest.current)return;
    if(!Array.isArray(rows.providers))throw Error("Healthcare list is incomplete");
    if(offset===0)setList(rows.providers);
    else setList(previous=>{
      const seen=new Set(previous.map(x=>x.providerRef));
      return [...previous,...rows.providers.filter(x=>!seen.has(x.providerRef))];
    });
    setNextListOffset(Number.isSafeInteger(rows.nextOffset)?rows.nextOffset:null);
  },[listStatus,appliedListSearch]);
  const loadDetail=useCallback(async(ref:string)=>{
    const details=await api<Detail>("providers/"+encodeURIComponent(ref));
    if(details?.provider?.providerRef!==ref||!Array.isArray(details.centers))
      throw Error("Provider source is not available");
    if(activeProvider.current===ref)setSelected(details);
    return details;
  },[]);
  useEffect(()=>{
    detailRequest.current++;activeProvider.current="";setDetailLoading(false);
    setLoading(true);setList([]);setNextListOffset(null);setSelected(null);
    void loadList().catch(e=>setError(e instanceof Error?e.message:"Providers unavailable."))
      .finally(()=>setLoading(false));
  },[loadList]);
  async function loadMoreProviders(){
    if(nextListOffset===null||loading||listPageLoading)return;
    setListPageLoading(true);
    try{await loadList(nextListOffset);}
    catch(e){setError(e instanceof Error?e.message:"Additional providers are unavailable.");}
    finally{setListPageLoading(false);}
  }
  async function open(ref:string){
    const turn=++detailRequest.current;activeProvider.current=ref;
    setDetailLoading(true);setSelected(null);setMaskedLabel("");setBankVersion(0);
    setError("");setNotice("");setCenterEditor(null);setBankProof("");setExistingBankProof("");
    setEditingProvider(false);setProviderProof("");setCenterProofs({});
    setAccessPassword("");setPublicationPassword("");setSuspensionPassword("");
    try{
      await loadDetail(ref);
      if(turn!==detailRequest.current)return;
      if(canViewFinance){
        const result=await api<{reference:{maskedLabel:string;fileRef:string;version:number}|null}>(
          "providers/"+encodeURIComponent(ref)+"/finance-reference");
        if(turn!==detailRequest.current)return;
        setMaskedLabel(result.reference?.maskedLabel??"");
        setExistingBankProof(result.reference?.fileRef??"");
        setBankVersion(result.reference?.version??0);
      }
    }catch(e){if(turn===detailRequest.current){activeProvider.current="";setSelected(null);setError(e instanceof Error?e.message:"Provider unavailable");}}
    finally{if(turn===detailRequest.current)setDetailLoading(false);}
  }
  async function submitCreate(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!canManage||busy||uncertain)return;
    setBusy(true);setError("");setNotice("");
    if(!key.current)key.current=crypto.randomUUID();
    try{
      const saved=await api<{providerRef:string;status:string}>("providers","POST",{
        requestKey:key.current,
        provider:{...provider,contactEmail:provider.contactEmail||null,
          registrationRef:provider.registrationRef||null},
        centers
      });
      if(!saved.providerRef)throw Error("Provider creation was not confirmed.");
      setMode("list");setProvider(emptyProvider());setCenters([blankCenter()]);
      key.current="";setUncertain(false);
      await loadList();await open(saved.providerRef);
      setNotice("Provider and pending centers saved. Verification is a separate step.");
    }catch(e){
      setError(e instanceof Error?e.message:"Provider save outcome uncertain.");
      if(!(e&&typeof e==="object"&&"status" in e&&
        typeof e.status==="number"&&e.status>=400&&e.status<500))
        setUncertain(true);
    }finally{setBusy(false);}
  }
  async function saveProvider(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!selected||!canManage||busy||uncertain)return;
    setBusy(true);setError("");setNotice("");
    if(!key.current)key.current=crypto.randomUUID();
    try{
      await api("providers/"+encodeURIComponent(selected.provider.providerRef),"PATCH",{
        requestKey:key.current,expectedVersion:selected.provider.version,
        provider:{...provider,contactEmail:provider.contactEmail||null,
          registrationRef:provider.registrationRef||null}
      });
      key.current="";setEditingProvider(false);
      await loadDetail(selected.provider.providerRef);await loadList();
      setNotice("Pending provider details saved. Verification is still required.");
    }catch(e){
      setError(e instanceof Error?e.message:"Provider correction result cannot be confirmed.");
      if(!(e&&typeof e==="object"&&"status" in e&&
         typeof e.status==="number"&&e.status>=400&&e.status<500))
        setUncertain(true);
    }finally{setBusy(false);}
  }
  async function saveCenter(){
    if(!selected||!centerEditor||busy||uncertain)return;
    setBusy(true);setError("");setNotice("");
    if(!key.current)key.current=crypto.randomUUID();
    try{
      if(centerEditor.centerRef){
        await api("centers/"+encodeURIComponent(centerEditor.centerRef),"PATCH",{
          requestKey:key.current,expectedVersion:centerEditor.version,center:centerEditor.value
        });
      }else{
        await api("providers/"+encodeURIComponent(selected.provider.providerRef)+"/centers","POST",{
          requestKey:key.current,expectedVersion:selected.provider.version,center:centerEditor.value
        });
      }
      const ref=selected.provider.providerRef;
      setCenterEditor(null);key.current="";
      await loadDetail(ref);await loadList();
      setNotice("Pending center saved without approval or public publication.");
    }catch(e){
      setError(e instanceof Error?e.message:"Center save unconfirmed.");
      if(!(e&&typeof e==="object"&&"status" in e&&
        typeof e.status==="number"&&e.status>=400&&e.status<500))setUncertain(true);
    }finally{setBusy(false);}
  }
  async function editCenter(ref:string){
    setError("");setNotice("");setCenterEditor(null);
    try{
      const item=await api<CenterDetail>("centers/"+encodeURIComponent(ref));
      if(!item?.center)throw Error("Pending center unavailable");
      setCenterEditor({centerRef:ref,version:item.version,value:item.center});
      key.current="";
    }catch(e){setError(e instanceof Error?e.message:"Center unavailable.");}
  }
  useEffect(()=>{
    if(!selected||!canSelectAccounts)return;
    let live=true;
    void fetch("/api/health-network/representatives/options",{cache:"no-store"})
      .then(async r=>{
        if(!r.ok)throw Error("Eligible staff options unavailable");
        return r.json() as Promise<{options:Option[]}>;
      }).then(r=>{if(live)setOptions(Array.isArray(r.options)?r.options:[]);})
      .catch(()=>{if(live)setOptions([]);});
    return()=>{live=false;};
  },[selected?.provider.providerRef,canSelectAccounts]);
  async function assign(centerRef:string){
    if(!canManage||!canSelectAccounts||busy||!account)return;
    setBusy(true);setError("");setNotice("");
    try{
      await api("centers/"+encodeURIComponent(centerRef)+"/representatives","POST",{
        requestKey:crypto.randomUUID(),accountRef:account
      });
      const center=selected?.centers.find(c=>c.centerRef===centerRef);
      setNotice(center?.status==="VERIFIED"?
        center.accessState==="ENABLED"?
          "Representative assigned to this active center only.":
          "Representative recorded. Center access remains disabled until Foundation activation.":
        "Staff member assigned to edit this pending center only.");
      setRepresentativeRefresh(previous=>previous+1);
      setAccount("");
    }catch(e){setError(e instanceof Error?e.message:"Staff assignment was not confirmed.");}
    finally{setBusy(false);}
  }
  async function submitProviderForReview(){
    if(!selected||busy||uncertain||!canManage||!providerProof||selected.provider.status!=="PENDING")
      return;
    const ref=selected.provider.providerRef;
    const key="provider:"+ref;
    if(!reviewRequestKeys.current[key])reviewRequestKeys.current[key]=crypto.randomUUID();
    setBusy(true);setError("");setNotice("");
    try{
      await api("providers/"+encodeURIComponent(ref)+"/submit","POST",{
        requestKey:reviewRequestKeys.current[key],
        expectedVersion:selected.provider.version,proofFileRef:providerProof
      });
      delete reviewRequestKeys.current[key];
      setProviderProof("");
      await loadDetail(ref);await loadList();
      setNotice("Provider evidence submitted for independent approval. No center access was enabled.");
    }catch(e){
      setError(e instanceof Error?e.message:"Provider submission result cannot be confirmed.");
      if(!(e&&typeof e==="object"&&"status" in e&&
        typeof e.status==="number"&&e.status<500))setUncertain(true);
    }finally{setBusy(false);}
  }
  async function submitCenterForReview(centerRef:string,expectedVersion:number){
    if(!selected||busy||uncertain||!canManage||!centerProofs[centerRef]||
      selected.provider.status!=="VERIFIED")return;
    const key="center:"+centerRef;
    if(!reviewRequestKeys.current[key])reviewRequestKeys.current[key]=crypto.randomUUID();
    setBusy(true);setError("");setNotice("");
    try{
      await api("centers/"+encodeURIComponent(centerRef)+"/submit","POST",{
        requestKey:reviewRequestKeys.current[key],expectedVersion,
        proofFileRef:centerProofs[centerRef]
      });
      delete reviewRequestKeys.current[key];
      setCenterProofs(old=>({...old,[centerRef]:""}));
      await loadDetail(selected.provider.providerRef);await loadList();
      setNotice("Center licence submitted for independent review. Public listing remains disabled.");
    }catch(e){
      setError(e instanceof Error?e.message:"Center submission result cannot be confirmed.");
      if(!(e&&typeof e==="object"&&"status" in e&&
        typeof e.status==="number"&&e.status<500))setUncertain(true);
    }finally{setBusy(false);}
  }
  async function changeAccess(centerRef:string,version:number,enabled:boolean){
    if(!canActivate||busy||uncertain||!accessPassword)return;
    setBusy(true);setError("");setNotice("");
    const key="access:"+centerRef;
    if(!reviewRequestKeys.current[key])reviewRequestKeys.current[key]=crypto.randomUUID();
    try{
      await api("centers/"+encodeURIComponent(centerRef)+"/access","POST",{
        requestKey:reviewRequestKeys.current[key],expectedVersion:version,
        enabled,currentPassword:accessPassword
      });
      delete reviewRequestKeys.current[key];setAccessPassword("");
      if(selected)await loadDetail(selected.provider.providerRef);
      setNotice(enabled?"Verified center access enabled. Publication remains a separate action.":
        "Center access disabled and public listing withdrawn.");
    }catch(e){
      setError(e instanceof Error?e.message:"Access change outcome cannot be confirmed.");
      if(!(e&&typeof e==="object"&&"status" in e&&
        typeof e.status==="number"&&e.status<500))setUncertain(true);
    }finally{setBusy(false);}
  }
  async function changePublication(centerRef:string,version:number,published:boolean){
    if(!canPublish||busy||uncertain||!publicationPassword)return;
    setBusy(true);setError("");setNotice("");
    const key="publish:"+centerRef;
    if(!reviewRequestKeys.current[key])reviewRequestKeys.current[key]=crypto.randomUUID();
    try{
      await api("centers/"+encodeURIComponent(centerRef)+"/publication","POST",{
        requestKey:reviewRequestKeys.current[key],expectedVersion:version,
        published,slug:published?publicSlug:null,currentPassword:publicationPassword
      });
      delete reviewRequestKeys.current[key];setPublicationPassword("");
      if(selected)await loadDetail(selected.provider.providerRef);
      setNotice(published?
        "Verified center listing published. Booking and payment remain unavailable.":
        "Center public listing withdrawn.");
    }catch(e){
      setError(e instanceof Error?e.message:"Publication outcome cannot be confirmed.");
      if(!(e&&typeof e==="object"&&"status" in e&&
        typeof e.status==="number"&&e.status<500))setUncertain(true);
    }finally{setBusy(false);}
  }
  async function suspendOriginal(kind:"providers"|"centers",ref:string,version:number){
    if(!canVerify||busy||uncertain||suspensionPassword.length<8)return;
    setBusy(true);setError("");setNotice("");
    const stable="suspend:"+kind+":"+ref;
    if(!reviewRequestKeys.current[stable])
      reviewRequestKeys.current[stable]=crypto.randomUUID();
    try{
      await api(kind+"/"+encodeURIComponent(ref)+"/suspend","POST",{
        requestKey:reviewRequestKeys.current[stable],expectedVersion:version,
        currentPassword:suspensionPassword
      });
      delete reviewRequestKeys.current[stable];
      setSuspensionPassword("");
      if(selected)await loadDetail(selected.provider.providerRef);
      await loadList();
      setNotice(kind==="providers"?
        "Provider suspended. Its centers are no longer publicly visible or active.":
        "Center suspended. Its access and public listing have been withdrawn.");
    }catch(e){
      setError(e instanceof Error?e.message:"Suspension outcome could not be confirmed.");
      if(!(e&&typeof e==="object"&&"status" in e&&
        typeof e.status==="number"&&e.status<500))setUncertain(true);
    }finally{setBusy(false);}
  }
  async function reopenOriginal(kind:"providers"|"centers",ref:string,version:number){
    if(!canVerify||busy||uncertain||suspensionPassword.length<8)return;
    setBusy(true);setError("");setNotice("");
    const stable="reopen:"+kind+":"+ref;
    if(!reviewRequestKeys.current[stable])
      reviewRequestKeys.current[stable]=crypto.randomUUID();
    try{
      await api(kind+"/"+encodeURIComponent(ref)+"/reopen","POST",{
        requestKey:reviewRequestKeys.current[stable],expectedVersion:version,
        currentPassword:suspensionPassword
      });
      delete reviewRequestKeys.current[stable];
      setSuspensionPassword("");
      if(selected)await loadDetail(selected.provider.providerRef);
      await loadList();
      setNotice(kind==="providers"?
        "Provider reopened as a draft. A new secure proof and independent review are mandatory.":
        "Center reopened as a draft. New license verification is required; it is not active or published.");
    }catch(e){
      setError(e instanceof Error?e.message:"Reopening cannot be confirmed.");
      if(!(e&&typeof e==="object"&&"status" in e&&
        typeof e.status==="number"&&e.status<500))setUncertain(true);
    }finally{setBusy(false);}
  }
  async function saveBank(){
    if(!selected||!bankProof||!canManageFinance||busy||uncertain)return;
    setBusy(true);setError("");
    try{
      const result=await api<{version:number}>(
        "providers/"+encodeURIComponent(selected.provider.providerRef)+"/finance-reference","POST",{
          requestKey:crypto.randomUUID(),expectedVersion:bankVersion,
          fileRef:bankProof,maskedLabel
        });
      setBankVersion(result.version);setExistingBankProof(bankProof);setBankProof("");
      setNotice("Masked settlement reference saved with verified private document.");
    }catch(e){setError(e instanceof Error?e.message:"Private bank reference could not be confirmed.");}
    finally{setBusy(false);}
  }
  return <div className="role-workspace">
    <header className="topbar"><div><h1>Healthcare providers</h1>
      <p>Register organizations and centers, review private evidence and publish only independently verified services.</p></div>
      <div className="toolbar cg-module-header-actions">
      {canVerify&&<Link className="cg-hbtn-outline" href="/admin/health-network/reviews"><ClipboardCheck size={16} aria-hidden="true"/> Review submitted registrations</Link>}
      {canManage&&<button className="cg-hbtn-green" type="button" disabled={busy||uncertain||detailLoading||mode==="create"} onClick={()=>{
        detailRequest.current++;activeProvider.current="";setMode("create");setSelected(null);setCenterEditor(null);
        setProvider(emptyProvider());setCenters([blankCenter()]);
        setError("");setNotice("");setUncertain(false);key.current="";
      }}><Plus size={16} aria-hidden="true"/> Add provider</button>}
      </div>
    </header>
    {loading&&<p role="status" className="cg-module-loading">Loading current providers…</p>}
    {!!error&&<p role="alert" className="notice error">{error}</p>}
    {!!notice&&<p role="status" className="notice">{notice}</p>}
    {uncertain&&<div role="alert" className="notice">
      A change may have been saved. Check the original provider list before submitting it again.
      <button type="button" onClick={()=>{setUncertain(false);void loadList();}}>Refresh original records</button>
    </div>}
    {mode==="create"&&canManage&&<form onSubmit={event=>void submitCreate(event)} className="cg14-reg-wrap">
      <div className="cg14-reg-top">
        <div>
          <h2 style={{margin:0,fontSize:"1.15rem",fontWeight:700,color:"#111827"}}>Provider registration</h2>
          <p className="muted" style={{margin:"2px 0 0",fontSize:".8rem"}}>Step 1: Fill organization details. Step 2: Add operating center(s). Verification happens separately.</p>
        </div>
        <button type="button" className="cg-hbtn-outline" disabled={busy||uncertain}
          onClick={()=>{if(window.confirm("Discard this unsaved provider registration?"))setMode("list");}}>
          <ArrowLeft size={15} aria-hidden="true"/> Back to list</button>
      </div>

      <div className="cg14-reg-card">
        <div className="cg14-reg-head">
          <h3><Building2 size={16} aria-hidden="true"/> 1. Organization &amp; contact details</h3>
        </div>
        <div className="cg14-reg-body">
          <ProviderFields value={provider} disabled={busy||uncertain} onChange={setProvider}/>
        </div>
      </div>

      {centers.map((center,index)=><div key={index} className="cg14-reg-card">
        <div className="cg14-reg-head">
          <h3><MapPin size={16} aria-hidden="true"/> 2.{index+1} {center.displayName.trim()||"Operating center"} ({index+1} of {centers.length})</h3>
          {centers.length>1&&<button type="button" className="cg14-del-head" disabled={busy||uncertain}
            onClick={()=>{if(window.confirm("Remove this unsaved center?"))setCenters(prev=>prev.filter((_,i)=>i!==index));}}>
            <Trash2 size={13} aria-hidden="true"/> Remove center</button>}
        </div>
        <div className="cg14-reg-body">
          <CenterEditor value={center} disabled={busy||uncertain} onChange={value=>
            setCenters(prev=>prev.map((x,i)=>i===index?value:x))}/>
        </div>
      </div>)}

      <div className="cg14-reg-savebar">
        <span style={{fontSize:".76rem",color:"#4B5563"}}>Saved as pending draft until verified by Foundation reviewer.</span>
        <div className="cg14-reg-savebar-actions">
          <button type="button" className="cg-hbtn-outline" disabled={busy||uncertain||centers.length>=10}
            onClick={()=>setCenters(prev=>[...prev,blankCenter()])}><Plus size={15} aria-hidden="true"/> Add another center</button>
          <button type="button" className="cg-hbtn-outline" disabled={busy||uncertain}
            onClick={()=>{if(window.confirm("Discard this unsaved provider registration?"))setMode("list");}}>Cancel</button>
          <button type="submit" className="cg14-btn-green" disabled={busy||uncertain}>
            <Save size={15} aria-hidden="true"/> {busy?"Saving…":"Save pending provider"}</button>
        </div>
      </div>
    </form>}
    {mode==="list"&&!selected&&<>
      <div className="cg-hstats-grid" aria-label="Loaded provider summary" aria-busy={loading}>
        <div className="cg-hstat-card cg-hstat-card--green">
          <div className="cg-hstat-icon cg-hstat-icon--green"><Building2 size={20} aria-hidden="true"/></div>
          <div className="cg-hstat-meta">
            <span className="cg-hstat-label">Loaded Providers</span>
            <strong className="cg-hstat-value">{loading?"—":list.length}</strong>
          </div>
        </div>
        <div className="cg-hstat-card cg-hstat-card--blue">
          <div className="cg-hstat-icon cg-hstat-icon--blue"><MapPin size={20} aria-hidden="true"/></div>
          <div className="cg-hstat-meta">
            <span className="cg-hstat-label">Total Centers</span>
            <strong className="cg-hstat-value">{loading?"—":list.reduce((sum,x)=>sum+x.centerCount,0)}</strong>
          </div>
        </div>
        <div className="cg-hstat-card cg-hstat-card--green">
          <div className="cg-hstat-icon cg-hstat-icon--green"><CheckCircle2 size={20} aria-hidden="true"/></div>
          <div className="cg-hstat-meta">
            <span className="cg-hstat-label">Verified Providers</span>
            <strong className="cg-hstat-value">{loading?"—":list.filter(x=>x.status==="VERIFIED").length}</strong>
          </div>
        </div>
        <div className="cg-hstat-card cg-hstat-card--amber">
          <div className="cg-hstat-icon cg-hstat-icon--amber"><Clock size={20} aria-hidden="true"/></div>
          <div className="cg-hstat-meta">
            <span className="cg-hstat-label">Pending / In Review</span>
            <strong className="cg-hstat-value">{loading?"—":list.filter(x=>["PENDING","SUBMITTED","RETURNED"].includes(x.status)).length}</strong>
          </div>
        </div>
      </div>
      <form className="cg14-reg-card" onSubmit={e=>{
        e.preventDefault();if(!busy&&!uncertain&&!detailLoading)setAppliedListSearch(listSearch.trim());
      }}>
        <div className="cg14-reg-head">
          <h3><Search size={16} aria-hidden="true"/> Find healthcare providers</h3>
          {!loading&&<span style={{fontSize:".74rem",opacity:.9}}>{list.length} loaded{nextListOffset!==null?" · more available":""}</span>}
        </div>
        <div className="cg14-reg-body">
          <div className="cg14-filter-bar">
            <label className="cg14-field" style={{flex:"2 1 240px"}}>
              <span>Organization name or provider code</span>
              <input type="search" maxLength={80} value={listSearch}
                onChange={e=>setListSearch(e.target.value)}
                placeholder="Search registered organizations…"/>
            </label>
            <div className="cg14-field" style={{flex:"1 1 190px"}}>
              <span>Registration status</span>
              <HealthSelect size="sm" ariaLabel="Registration status" value={listStatus}
                disabled={busy||uncertain||detailLoading} onChange={setListStatus}
                options={[
                  {value:"ALL",label:"All statuses"},
                  {value:"PENDING",label:"Pending draft"},
                  {value:"SUBMITTED",label:"Submitted for review"},
                  {value:"RETURNED",label:"Returned for corrections"},
                  {value:"REJECTED",label:"Rejected"},
                  {value:"VERIFIED",label:"Verified"},
                  {value:"SUSPENDED",label:"Suspended"}
                ]}/>
            </div>
            <div className="cg14-filter-actions">
              <button type="submit" className="cg14-btn-green" disabled={busy||uncertain||detailLoading}><Search size={14} aria-hidden="true"/> Apply search</button>
              <button type="button" className="cg-hbtn-outline" disabled={busy||uncertain||detailLoading} onClick={()=>{
                setListStatus("ALL");setListSearch("");setAppliedListSearch("");
              }}>Reset</button>
            </div>
          </div>
        </div>
      </form>
      {!loading&&list.length===0&&
        <p className="cg-module-empty" role="status">No providers match the current filters. Reset filters or register a provider.</p>}
      <div className="cg14-reg-card">
        <div className="cg14-reg-head">
          <h3><Building2 size={16} aria-hidden="true"/> Provider Directory ({list.length})</h3>
          <div className="cg-hcard-actions">
            {canVerify&&<Link className="cg-hpill-btn" href="/admin/health-network/reviews"><ClipboardCheck size={14} aria-hidden="true"/> Review Queue</Link>}
            {canManage&&<button type="button" className="cg-hpill-btn cg-hpill-btn--mint" disabled={busy||uncertain||detailLoading} onClick={()=>{
              detailRequest.current++;activeProvider.current="";setMode("create");setSelected(null);setCenterEditor(null);
              setProvider(emptyProvider());setCenters([blankCenter()]);
              setError("");setNotice("");setUncertain(false);key.current="";
            }}><Plus size={14} aria-hidden="true"/> Add provider</button>}
          </div>
        </div>
        <div className="table-wrap cg14-dir-table-wrap"><table className="role-table cg14-dir-table"><thead><tr><th>Organization</th><th>Type</th>
          <th>Centers</th><th>Status</th><th style={{textAlign:"right"}}>Action</th></tr></thead><tbody>
          {list.map(x=><tr key={x.providerRef}>
            <td data-label="Organization"><strong>{x.name}</strong></td>
            <td data-label="Type"><span className="cg14-type-tag">{x.type.replaceAll("_"," ")}</span></td>
            <td data-label="Centers"><strong style={{fontVariantNumeric:"tabular-nums"}}>{x.centerCount}</strong></td>
            <td data-label="Status"><span className={statusBadgeClass(x.status)}>{x.status.replaceAll("_"," ")}</span></td>
            <td data-label="Action" style={{textAlign:"right"}}>
              <button type="button" className="cg14-view-btn" disabled={busy||uncertain||detailLoading||loading} onClick={()=>void open(x.providerRef)}><Eye size={14} aria-hidden="true"/> View draft</button>
            </td></tr>)}
        </tbody></table></div>
      </div>
      {nextListOffset!==null&&<div className="toolbar">
        <button type="button" disabled={listPageLoading||loading}
          onClick={()=>void loadMoreProviders()}>
          {listPageLoading?"Loading more…":"Load more providers"}</button>
      </div>}
    </>}
    {mode==="list"&&detailLoading&&<div className="cg-hcard"><div className="cg-hcard-body"><p role="status" className="cg-module-loading">Loading provider details…</p></div></div>}
    {mode==="list"&&selected&&!detailLoading&&(()=>{
        const center=selected.centers.find(c=>c.centerRef===activeCenterRef)??selected.centers[0]??null;
        return <section key={selected.provider.providerRef} className="cg-hcard">
          <div className="cg-hcard-header">
            <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:"10px"}}>
              <h2 style={{margin:0}}><Building2 size={17} aria-hidden="true"/> {selected.provider.name}</h2>
              <span className={statusBadgeClass(selected.provider.status)} style={{background:"#FFFFFF",color:"#0B3D24"}}>{selected.provider.status.replaceAll("_"," ")}</span>
            </div>
            <div className="cg-hcard-actions">
              {canManage&&selected.provider.status==="PENDING"&&<button type="button" className="cg-hpill-btn cg-hpill-btn--mint" onClick={()=>{
                setProvider({providerCode:selected.provider.code,legalName:selected.provider.name,
                  providerType:selected.provider.type,contactName:selected.provider.contactName,
                  contactPhone:selected.provider.contactPhone,
                  contactEmail:selected.provider.contactEmail??"",
                  registrationRef:selected.provider.registrationRef??""});
                key.current="";setEditingProvider(true);
              }}><Edit3 size={14} aria-hidden="true"/> Edit provider</button>}
              <button type="button" className="cg-hpill-btn" onClick={()=>{setSelected(null);setEditingProvider(false);setCenterEditor(null);}}>
                <ArrowLeft size={14} aria-hidden="true"/> Back to directory</button>
            </div>
          </div>
          <div className="cg-hcard-body" style={{display:"grid",gap:"14px"}}>
            <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",gap:"8px",padding:"10px 14px",borderRadius:"10px",background:"#F0FDF4",border:"1px solid #BBF7D0"}}>
              <div style={{fontSize:".84rem",color:"#14532D"}}>
                <strong>Contact:</strong> {selected.provider.contactName} · {selected.provider.contactPhone}
                {selected.provider.status!=="VERIFIED"?" · Centers cannot be publicly published until verified.":""}
              </div>
            </div>

            {editingProvider&&canManage&&<form className="cg14-subbox" onSubmit={event=>void saveProvider(event)}>
              <div className="cg14-subbox-head"><span><Edit3 size={15} aria-hidden="true"/> Correct pending provider details</span></div>
              <ProviderFields value={provider} onChange={setProvider}/>
              <div className="toolbar">
                <button type="submit" className="cg14-btn-green" disabled={busy||uncertain}><Save size={14} aria-hidden="true"/> Save corrections</button>
                <button type="button" className="cg-hbtn-outline" onClick={()=>setEditingProvider(false)}>Cancel</button>
              </div>
            </form>}

            <div style={{display:"flex",flexWrap:"wrap",gap:"10px",borderBottom:"1px solid #E2E8F0",paddingBottom:"12px"}} role="tablist" aria-label="Provider detail sections">
              <button type="button" role="tab" aria-selected={detailTab==="locations"}
                className={detailTab==="locations"?"cg14-btn-green":"cg-hbtn-outline"}
                onClick={()=>setDetailTab("locations")}>
                <MapPin size={14} aria-hidden="true"/> Locations &amp; Staff ({selected.centers.length})
              </button>
              <button type="button" role="tab" aria-selected={detailTab==="proof"}
                className={detailTab==="proof"?"cg14-btn-green":"cg-hbtn-outline"}
                onClick={()=>setDetailTab("proof")}>
                <ShieldCheck size={14} aria-hidden="true"/> Provider Proof &amp; Submit
              </button>
              {(canManageFinance||canViewFinance)&&<button type="button" role="tab" aria-selected={detailTab==="bank"}
                className={detailTab==="bank"?"cg14-btn-green":"cg-hbtn-outline"}
                onClick={()=>setDetailTab("bank")}>
                <Landmark size={14} aria-hidden="true"/> Bank &amp; Settlement
              </button>}
            </div>

            {detailTab==="locations"&&<div style={{display:"grid",gap:"14px"}}>
              <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",gap:"10px"}}>
                <div style={{display:"flex",flexWrap:"wrap",gap:"10px"}}>
                  {selected.centers.map(c=><button key={c.centerRef} type="button"
                    className={center?.centerRef===c.centerRef?"cg14-btn-green":"cg-hbtn-outline"}
                    style={{gap:"8px"}}
                    onClick={()=>setActiveCenterRef(c.centerRef)}>
                    <Building2 size={14} aria-hidden="true"/> <span>{c.name}</span>
                    <span className={statusBadgeClass(c.status)} style={center?.centerRef===c.centerRef?{background:"#FFFFFF",color:"#0B3D24"}:undefined}>{c.status.replaceAll("_"," ")}</span>
                  </button>)}
                </div>
                {canManage&&["PENDING","VERIFIED"].includes(selected.provider.status)&&
                  <button type="button" className="cg-hbtn-outline" onClick={()=>{
                    key.current="";setCenterEditor({centerRef:null,version:0,value:blankCenter()});
                  }}><Plus size={14} aria-hidden="true"/> Add pending location</button>}
              </div>

              {centerEditor&&canManage&&<div className="cg14-subbox">
                <div className="cg14-subbox-head"><span><Edit3 size={15} aria-hidden="true"/> {centerEditor.centerRef?"Edit current center":"Add pending center"}</span></div>
                <CenterEditor value={centerEditor.value} disabled={busy}
                  onChange={value=>setCenterEditor(prev=>prev?{...prev,value}:null)}/>
                <div className="toolbar">
                  <button type="button" className="cg14-btn-green" disabled={busy||uncertain}
                    onClick={()=>void saveCenter()}><Save size={14} aria-hidden="true"/> Save center</button>
                  <button type="button" className="cg-hbtn-outline" onClick={()=>setCenterEditor(null)}>Cancel</button>
                </div>
              </div>}

              {center&&!centerEditor&&<div key={center.centerRef} style={{display:"grid",gap:"12px"}}>
                <div className="cg14-subbox">
                  <div className="cg14-subbox-head">
                    <span><MapPin size={15} aria-hidden="true"/> {center.name} · {center.type.replaceAll("_"," ")}</span>
                    <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:"8px"}}>
                      <span className={statusBadgeClass(center.status)}>{center.status.replaceAll("_"," ")}</span>
                      {canManage&&center.status==="PENDING"&&
                        <button type="button" className="cg-hbtn-outline" onClick={()=>void editCenter(center.centerRef)}>
                          <Edit3 size={14} aria-hidden="true"/> Edit pending center</button>}
                    </div>
                  </div>

                  {canVerify&&center.status==="SUSPENDED"&&<div className="cg14-subbox" style={{background:"#FFFBEB",borderColor:"#FDE68A"}}>
                    <p style={{margin:0,fontSize:".84rem"}}>This center is suspended, not approved for new access or public listing.</p>
                    <div className="cg14-form-grid-2">
                      <label className="cg14-field"><span>Confirm your current password</span>
                        <input type="password" minLength={8} autoComplete="current-password"
                          value={suspensionPassword} disabled={busy||uncertain}
                          onChange={e=>setSuspensionPassword(e.target.value)}/>
                      </label>
                      <div style={{display:"flex",alignItems:"flex-end"}}>
                        <button type="button" className="cg14-btn-green" disabled={busy||uncertain||suspensionPassword.length<8}
                          onClick={()=>void reopenOriginal("centers",center.centerRef,center.version)}>
                          Reopen center for new licence review</button>
                      </div>
                    </div>
                  </div>}

                  {canSelectAccounts&&canManage&&["PENDING","VERIFIED"].includes(center.status)&&
                    <div className="cg14-form-grid-2" style={{alignItems:"end"}}>
                      <div className="cg14-field">
                        <span>Eligible representative</span>
                        <HealthSelect value={account} onChange={setAccount}
                          ariaLabel="Eligible representative"
                          options={[{value:"",label:"Choose active staff"},...options]}/>
                      </div>
                      <div style={{display:"flex",alignItems:"flex-end"}}>
                        <button type="button" className="cg14-btn-green" disabled={!account||busy||uncertain}
                          onClick={()=>void assign(center.centerRef)}>
                          <UserPlus size={14} aria-hidden="true"/> Assign to this center</button>
                      </div>
                    </div>}

                  {center.status==="VERIFIED"&&<div style={{display:"grid",gap:"10px",padding:"12px",borderRadius:"10px",background:"#F8FAFC",border:"1px solid #E2E8F0"}}>
                    <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",gap:"8px",fontSize:".84rem"}}>
                      <strong>Verified center controls:</strong>
                      <span className={center.accessState==="ENABLED"?"cg-hbadge cg-hbadge--verified":"cg-hbadge cg-hbadge--suspended"}>
                        Access: {center.accessState==="ENABLED"?"Enabled":"Disabled"}
                      </span>
                      <span className={center.publicationState==="PUBLISHED"?"cg-hbadge cg-hbadge--verified":"cg-hbadge cg-hbadge--pending"}>
                        Listing: {center.publicationState==="PUBLISHED"?"Published":"Not published"}
                      </span>
                      {center.publicationState==="PUBLISHED"&&center.publicSlug&&
                        <Link className="cg-hbtn-outline" href={"/healthcare/centers/"+encodeURIComponent(center.publicSlug)}>
                          <Eye size={14} aria-hidden="true"/> View public page</Link>}
                    </div>
                    {canActivate&&<div className="cg14-form-grid-2" style={{alignItems:"end"}}>
                      <label className="cg14-field"><span>Confirm password for center access</span>
                        <input type="password" minLength={8} autoComplete="current-password"
                          value={accessPassword} disabled={busy||uncertain}
                          onChange={e=>{setAccessPassword(e.target.value);
                            delete reviewRequestKeys.current["access:"+center.centerRef];}}/>
                      </label>
                      <div>
                        <button type="button" className="cg14-btn-green" disabled={busy||uncertain||accessPassword.length<8}
                          onClick={()=>void changeAccess(center.centerRef,center.version,
                            center.accessState!=="ENABLED")}>
                          {center.accessState==="ENABLED"?"Disable center access":"Enable verified center access"}
                        </button>
                      </div>
                    </div>}
                    {canPublish&&center.accessState==="ENABLED"&&<div className="cg14-form-grid-3" style={{alignItems:"end"}}>
                      <label className="cg14-field"><span>Public page address</span>
                        <input value={publicSlug} maxLength={80}
                          placeholder={center.publicSlug??"clinic-location"}
                          disabled={busy||uncertain}
                          onChange={e=>{setPublicSlug(e.target.value.toLowerCase());
                            delete reviewRequestKeys.current["publish:"+center.centerRef];}}/>
                      </label>
                      <label className="cg14-field"><span>Confirm password for publication</span>
                        <input type="password" minLength={8} autoComplete="current-password"
                          value={publicationPassword} disabled={busy||uncertain}
                          onChange={e=>{setPublicationPassword(e.target.value);
                            delete reviewRequestKeys.current["publish:"+center.centerRef];}}/>
                      </label>
                      <div>
                        <button type="button" className="cg14-btn-green" disabled={busy||uncertain||
                          publicationPassword.length<8||
                          (center.publicationState!=="PUBLISHED"&&!publicSlug.trim())}
                          onClick={()=>void changePublication(center.centerRef,center.version,
                            center.publicationState!=="PUBLISHED")}>
                          {center.publicationState==="PUBLISHED"?"Withdraw public listing":
                            "Publish verified center"}
                        </button>
                      </div>
                    </div>}
                    {canVerify&&<div className="cg14-form-grid-2" style={{alignItems:"end"}}>
                      <label className="cg14-field"><span>Confirm password to suspend center</span>
                        <input type="password" minLength={8} autoComplete="current-password"
                          value={suspensionPassword} disabled={busy||uncertain}
                          onChange={e=>{setSuspensionPassword(e.target.value);
                            delete reviewRequestKeys.current["suspend:centers:"+center.centerRef];}}/>
                      </label>
                      <div>
                        <button type="button" className="cg-hbtn-outline" disabled={busy||uncertain||suspensionPassword.length<8}
                          onClick={()=>void suspendOriginal("centers",center.centerRef,center.version)}>
                          Suspend this center</button>
                      </div>
                    </div>}
                  </div>}
                </div>

                {canManage&&<CenterRepresentatives centerRef={center.centerRef}
                  canRevoke={canManage} refresh={representativeRefresh}/>}

                {canManage&&center.status==="PENDING"&&<>
                  <HealthEvidenceUploader providerRef={selected.provider.providerRef}
                    centerRef={center.centerRef} sourceVersion={center.version}
                    classification="HEALTH_CENTER_LICENSE"
                    onVerified={fileRef=>setCenterProofs(prev=>({...prev,
                      [center.centerRef]:fileRef}))}/>
                  {selected.provider.status==="VERIFIED"&&<div>
                    <button type="button" className="cg14-btn-green" disabled={busy||uncertain||
                      !centerProofs[center.centerRef]}
                      onClick={()=>void submitCenterForReview(center.centerRef,center.version)}>
                      <CheckCircle2 size={14} aria-hidden="true"/> Submit center licence for review</button>
                  </div>}
                </>}
              </div>}
            </div>}

            {detailTab==="proof"&&<div style={{display:"grid",gap:"12px"}}>
              {canManage&&selected.provider.status==="PENDING"&&<>
                <HealthEvidenceUploader providerRef={selected.provider.providerRef}
                  sourceVersion={selected.provider.version}
                  classification="HEALTH_PROVIDER_REGISTRATION"
                  onVerified={fileRef=>{if(activeProvider.current===selected.provider.providerRef)setProviderProof(fileRef);}}/>
                <div>
                  <button type="button" className="cg14-btn-green"
                    disabled={busy||uncertain||!providerProof}
                    onClick={()=>void submitProviderForReview()}>
                    <CheckCircle2 size={14} aria-hidden="true"/> Submit provider for independent verification</button>
                </div>
              </>}
              {selected.provider.status!=="PENDING"&&<div className="cg14-subbox">
                <p style={{margin:0,fontSize:".86rem"}}>Provider status is currently <strong>{selected.provider.status.replaceAll("_"," ")}</strong>.</p>
              </div>}
              {canVerify&&selected.provider.status==="VERIFIED"&&<div className="cg14-subbox">
                <div className="cg14-subbox-head"><span>Independent suspension</span></div>
                <p className="muted" style={{margin:0,fontSize:".82rem"}}>Suspension withdraws all provider center access and public listings. Restoration requires a fresh Foundation review.</p>
                <div className="cg14-form-grid-2" style={{alignItems:"end"}}>
                  <label className="cg14-field"><span>Confirm your password</span>
                    <input type="password" minLength={8} autoComplete="current-password"
                      value={suspensionPassword} disabled={busy||uncertain}
                      onChange={e=>{setSuspensionPassword(e.target.value);
                        delete reviewRequestKeys.current["suspend:providers:"+selected.provider.providerRef];}}/>
                  </label>
                  <div>
                    <button type="button" className="cg-hbtn-outline" disabled={busy||uncertain||suspensionPassword.length<8}
                      onClick={()=>void suspendOriginal("providers",selected.provider.providerRef,
                        selected.provider.version)}>Suspend provider and its centers</button>
                  </div>
                </div>
              </div>}
              {canVerify&&selected.provider.status==="SUSPENDED"&&<div className="cg14-subbox">
                <div className="cg14-subbox-head"><span>Reopen for a new independent review</span></div>
                <p className="muted" style={{margin:0,fontSize:".82rem"}}>The original approval is not restored. Centers remain disabled and unpublished.</p>
                <div className="cg14-form-grid-2" style={{alignItems:"end"}}>
                  <label className="cg14-field"><span>Confirm your current password</span>
                    <input type="password" minLength={8} autoComplete="current-password"
                      value={suspensionPassword} disabled={busy||uncertain}
                      onChange={e=>setSuspensionPassword(e.target.value)}/>
                  </label>
                  <div>
                    <button type="button" className="cg14-btn-green" disabled={busy||uncertain||suspensionPassword.length<8}
                      onClick={()=>void reopenOriginal("providers",selected.provider.providerRef,
                        selected.provider.version)}>Reopen provider as pending</button>
                  </div>
                </div>
              </div>}
            </div>}

            {detailTab==="bank"&&<div style={{display:"grid",gap:"12px"}}>
              {canManageFinance&&<div className="cg14-subbox">
                <div className="cg14-subbox-head"><span><Landmark size={15} aria-hidden="true"/> Protected settlement reference</span></div>
                <p className="muted" style={{margin:0,fontSize:".82rem"}}>Enter only a masked display label. The full bank document stays in protected private storage.</p>
                {!!existingBankProof&&<div>
                  <a className="cg-hbtn-outline" href={"/api/documents/health-draft/files/"+encodeURIComponent(existingBankProof)+"/download"}>
                    <Eye size={14} aria-hidden="true"/> View current private bank proof</a>
                </div>}
                <HealthEvidenceUploader providerRef={selected.provider.providerRef}
                  sourceVersion={selected.provider.version} classification="HEALTH_BANK_PROOF"
                  onVerified={ref=>{if(activeProvider.current===selected.provider.providerRef)setBankProof(ref);}}/>
                <div className="cg14-form-grid-2" style={{alignItems:"end"}}>
                  <label className="cg14-field"><span>Masked bank label</span>
                    <input value={maskedLabel} maxLength={60} placeholder="Bank ****1234"
                      onChange={e=>setMaskedLabel(e.target.value)}/>
                  </label>
                  <div>
                    <button type="button" className="cg14-btn-green" disabled={!bankProof||busy||uncertain}
                      onClick={()=>void saveBank()}><Save size={14} aria-hidden="true"/> Save protected reference</button>
                  </div>
                </div>
              </div>}
              {!canManageFinance&&canViewFinance&&<div className="cg14-subbox">
                <p style={{margin:0,fontSize:".86rem"}}>
                  {existingBankProof?<>
                    Masked settlement reference: <strong>{maskedLabel}</strong>.{" "}
                    <a className="cg-hbtn-outline" href={"/api/documents/health-draft/files/"+encodeURIComponent(existingBankProof)+"/download"}>
                      <Eye size={14} aria-hidden="true"/> View private verified proof</a>
                  </>:"No current protected settlement reference is available."}
                </p>
              </div>}
            </div>}
          </div>
        </section>;
      })()}
  </div>;
}
