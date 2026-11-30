"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  Gift,
  GripVertical,
  Landmark,
  Monitor,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Sliders,
  Smartphone,
  Tablet,
  Trash2,
  UploadCloud,
  X
} from "lucide-react";
import {CustomDropdown} from "../../shared/custom-dropdown";
import {useCmsPageList} from "./cms-admin-workspace";
import {CmsPublicPage,type PublicCmsPage} from "./cms-public-page";
import {NgoPreviewFrame,type NgoPreviewDevice} from "./ngo-editor-layout";
import styles from "./cms-ngo-editor.module.css";

export type NgoView="80G"|"PAN"|"REGISTRATION"|"ANNUAL_REPORT"|"FINANCIAL"|"TRANSPARENCY";

type Section={kind:string;order:number;fields:Record<string,unknown>};
type Asset={fileRef:string;version:number;role:string;altText:string;order:number};
type Draft={
  kind:"COMPLIANCE"|"GALLERY";
  slug:string;
  title:string;
  seoTitle:string;
  seoDescription:string;
  sections:Section[];
  assets:Asset[];
};
type Detail={
  pageRef:string;
  kind:"COMPLIANCE"|"GALLERY";
  slug:string;
  version:number;
  revisionRef:string;
  status:string;
  approvalCaseRef:string|null;
  title:string;
  seoTitle:string;
  seoDescription:string;
  sections:Section[];
  assets:Asset[];
  bundledAssets?:{key:string;role:string;order:number;altText:string}[];
  publicationStatus:string;
  scheduledAt:string|null;
};
type Command={path:string;method:"POST"|"PUT";body:Record<string,unknown>};

const VIEW_META:Record<NgoView,{title:string;subtitle:string;publicHref:string;Icon:typeof ShieldCheck}>={
  "80G":{title:"Edit 80G Tax Benefit Section",subtitle:"Update the content, images and details for the 80G tax benefit section.",publicHref:"/ngo-information",Icon:Award},
  PAN:{title:"Edit PAN Details Page",subtitle:"Update the PAN details, tax profile information and supporting PAN copy.",publicHref:"/ngo-information",Icon:CreditCard},
  REGISTRATION:{title:"Edit Registration Certificates Page",subtitle:"Update statutory registrations, certificates and approval documents.",publicHref:"/ngo-information",Icon:ShieldCheck},
  ANNUAL_REPORT:{title:"Edit Annual Reports Page",subtitle:"Manage annual reports and compliance publications for NGO Information.",publicHref:"/ngo-information",Icon:FileText},
  FINANCIAL:{title:"Edit Financial Reports Page",subtitle:"Update financial reports, publications and visibility for visitors.",publicHref:"/publications",Icon:Landmark},
  TRANSPARENCY:{title:"Edit Transparency & Compliance Page",subtitle:"Manage public compliance disclosures, disclaimers and supporting documents.",publicHref:"/ngo-information",Icon:CheckCircle2}
};

const today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60_000).toISOString().slice(0,10);
const str=(v:unknown)=>typeof v==="string"?v:"";
const items=(v:unknown)=>Array.isArray(v)?(v.filter(x=>!!x&&typeof x==="object"&&!Array.isArray(x)) as Record<string,unknown>[]):[];

function initialDraft(isFinancial:boolean):Draft{
  if(isFinancial){
    return {
      kind:"GALLERY",
      slug:"gallery",
      title:"Website Gallery",
      seoTitle:"Financial Reports & Publications | CareGanga Foundation",
      seoDescription:"Explore CareGanga Foundation financial reports and official publications.",
      sections:[{
        kind:"GALLERY_GRID",
        order:0,
        fields:{
          heading:"Website Gallery",
          description:"",
          videosHeading:"Stories in Motion",
          videosDescription:"",
          publicationsHeading:"Financial Reports & Publications",
          publicationsDescription:"",
          photosEmptyText:"",
          videosEmptyText:"",
          publicationsEmptyText:"No financial reports published yet.",
          items:[]
        }
      }],
      assets:[]
    };
  }
  return {
    kind:"COMPLIANCE",
    slug:"80g",
    title:"80G Tax Benefit & NGO Information",
    seoTitle:"NGO Information & 80G Compliance | CareGanga Foundation",
    seoDescription:"Official NGO registration, 80G tax exemption, PAN and compliance disclosures of CareGanga Foundation.",
    sections:[{
      kind:"COMPLIANCE_FACTS",
      order:0,
      fields:{
        heading:"80G TAX BENEFIT",
        summary:"",
        badgeText:"",
        subtitle:"",
        importantNote:"",
        donateTitle:"DONATE & GET TAX BENEFIT",
        donateDescription:"Subject to applicable law and eligibility",
        donateButtonText:"DONATE NOW",
        importantTitle:"IMPORTANT",
        issuer:"",
        pan:"",
        registrationNumber:"",
        approvalNumber:"",
        validFrom:"",
        validUntil:"",
        verifiedAsOf:today(),
        source:"",
        verification:"NOT_VERIFIED",
        disclaimer:"Check current official records before claiming a tax benefit.",
        documents:[]
      }
    }],
    assets:[]
  };
}

function toPayload(d:Draft){
  return {
    kind:d.kind,
    slug:d.slug,
    title:d.title.trim()||(d.kind==="GALLERY"?"Website Gallery":"NGO Information"),
    seoTitle:d.seoTitle.trim()||d.title.trim()||"CareGanga Foundation",
    seoDescription:d.seoDescription,
    canonicalPath:d.kind==="COMPLIANCE"?"/ngo-information":"/gallery",
    sections:d.sections,
    assets:d.assets
  };
}

class Rejected extends Error{
  constructor(message:string){
    super(message);
    this.name="Rejected";
  }
}

async function api<T>(path:string,init?:RequestInit):Promise<T>{
  const response=await fetch("/api/cms/"+path,{cache:"no-store",...init});
  if(!response.ok){
    const data:unknown=await response.json().catch(()=>null);
    const message=data&&typeof data==="object"&&"message" in data&&typeof data.message==="string"
      ?data.message
      :response.status===409?"The page changed on the server. Refresh before retrying."
      :"The website operation could not be confirmed.";
    if(response.status>=400&&response.status<500)throw new Rejected(message);
    throw Error(message);
  }
  return response.json() as Promise<T>;
}

const jsonInit=(value:object):RequestInit=>({
  method:"POST",
  headers:{"Content-Type":"application/json"},
  body:JSON.stringify(value)
});

export function CmsNgoEditor({ngoView,canManage,canPublish}:{
  ngoView:NgoView;
  canManage:boolean;
  canPublish:boolean;
}){
  const isFinancial=ngoView==="FINANCIAL";
  const targetKind=isFinancial?"GALLERY":"COMPLIANCE";
  const meta=VIEW_META[ngoView];
  const HeaderIcon=meta.Icon;

  const {pages,error:listError,refresh}=useCmsPageList();
  const pageSummary=useMemo(()=>pages.find(p=>p.kind===targetKind),[pages,targetKind]);

  const [loading,setLoading]=useState(true);
  const [selected,setSelected]=useState<Detail|null>(null);
  const [draft,setDraft]=useState<Draft>(()=>initialDraft(isFinancial));
  const baseline=useRef<Draft>(initialDraft(isFinancial));

  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [pending,setPending]=useState<Command|null>(null);

  const [previewDevice,setPreviewDevice]=useState<NgoPreviewDevice>("DESKTOP");
  const [fullPreview,setFullPreview]=useState(false);
  const [showDisableBox,setShowDisableBox]=useState(false);
  const [withdrawReason,setWithdrawReason]=useState("");

  // Per-slot CG-19 upload state
  const [docRights,setDocRights]=useState<Record<number,boolean>>({});
  const [docAlt,setDocAlt]=useState<Record<number,string>>({});
  const [imgRights,setImgRights]=useState<Partial<Record<"HERO"|"ABOUT",boolean>>>({});
  const [imgAlt,setImgAlt]=useState<Partial<Record<"HERO"|"ABOUT",string>>>({});
  const [dragIdx,setDragIdx]=useState<number|null>(null);
  const [openDocs,setOpenDocs]=useState<Record<number,boolean>>({0:true});
  const [pvYear,setPvYear]=useState<string>("ALL");
  const [pvType,setPvType]=useState<string>("ALL");
  const mediaAttempt=useRef<{fingerprint:string;key:string;uploadRef:string|null}|null>(null);

  const loadDetail=useCallback(async(pageRef:string)=>{
    setLoading(true);
    setError("");
    try{
      const detail=await api<Detail>("pages/"+pageRef);
      const loaded:Draft={
        kind:detail.kind,
        slug:detail.slug,
        title:detail.title,
        seoTitle:detail.seoTitle,
        seoDescription:detail.seoDescription,
        sections:detail.sections,
        assets:detail.assets
      };
      setSelected(detail);
      setDraft(loaded);
      baseline.current=loaded;
      setDocRights({});setDocAlt({});setImgRights({});setImgAlt({});
    }catch(e){
      setError(e instanceof Error?e.message:"Could not load page details.");
    }finally{
      setLoading(false);
    }
  },[]);

  useEffect(()=>{
    if(pageSummary?.pageRef){
      void loadDetail(pageSummary.pageRef);
    }else if(!listError&&pages.length>=0){
      const t=setTimeout(()=>setLoading(false),350);
      return()=>clearTimeout(t);
    }
  },[pageSummary?.pageRef,listError,pages.length,loadDetail]);

  const unsaved=useMemo(()=>{
    return JSON.stringify(toPayload(draft))!==JSON.stringify(toPayload(baseline.current));
  },[draft]);

  const isLive=selected?.publicationStatus==="EFFECTIVE";
  const isScheduled=Boolean(selected?.scheduledAt)||selected?.publicationStatus==="SCHEDULED";
  const isSubmitted=selected?.status==="SUBMITTED";
  const isDraft=!selected||selected.status==="DRAFT";
  const editable=canManage&&isDraft&&!busy&&!pending;

  const setSectionField=(key:string,value:unknown)=>{
    setDraft(d=>({
      ...d,
      sections:d.sections.map((s,i)=>i===0?{...s,fields:{...s.fields,[key]:value}}:s)
    }));
  };

  const updateListItem=(listKey:"documents"|"items",itemIndex:number,patch:Record<string,unknown>)=>{
    setDraft(d=>({
      ...d,
      sections:d.sections.map((s,i)=>{
        if(i!==0)return s;
        const cur=items(s.fields[listKey]);
        return {...s,fields:{...s.fields,[listKey]:cur.map((r,j)=>j===itemIndex?{...r,...patch}:r)}};
      })
    }));
  };

  const addListItem=(listKey:"documents"|"items",starter:Record<string,unknown>)=>{
    setDraft(d=>({
      ...d,
      sections:d.sections.map((s,i)=>{
        if(i!==0)return s;
        const cur=items(s.fields[listKey]);
        return {...s,fields:{...s.fields,[listKey]:[...cur,starter]}};
      })
    }));
  };

  const removeListItem=(listKey:"documents"|"items",itemIndex:number,role:"DOCUMENT"|"GALLERY")=>{
    setDocRights({});setDocAlt({});
    setDraft(d=>({
      ...d,
      sections:d.sections.map((s,i)=>{
        if(i!==0)return s;
        const cur=items(s.fields[listKey]);
        return {...s,fields:{...s.fields,[listKey]:cur.filter((_,j)=>j!==itemIndex)}};
      }),
      assets:d.assets
        .filter(a=>a.role!==role||a.order!==itemIndex)
        .map(a=>a.role===role&&a.order>itemIndex?{...a,order:a.order-1}:a)
    }));
  };

  const moveListItem=(listKey:"documents"|"items",fromIndex:number,toIndex:number,role:"DOCUMENT"|"GALLERY")=>{
    if(!editable||fromIndex===toIndex||fromIndex<0||toIndex<0)return;
    setDraft(d=>{
      const cur=items(d.sections[0]?.fields[listKey]);
      if(fromIndex>=cur.length||toIndex>=cur.length)return d;
      const next=[...cur];
      const [moved]=next.splice(fromIndex,1);
      next.splice(toIndex,0,moved);
      const reorder=(old:number)=>{
        if(old===fromIndex)return toIndex;
        if(fromIndex<toIndex&&old>fromIndex&&old<=toIndex)return old-1;
        if(fromIndex>toIndex&&old>=toIndex&&old<fromIndex)return old+1;
        return old;
      };
      return {
        ...d,
        sections:d.sections.map((s,i)=>i===0?{...s,fields:{...s.fields,[listKey]:next}}:s),
        assets:d.assets.map(a=>a.role===role?{...a,order:reorder(a.order)}:a)
      };
    });
    setDocRights({});setDocAlt({});
  };

  const moveDocFirst=(itemIndex:number)=>{
    moveListItem("documents",itemIndex,0,"DOCUMENT");
  };

  const validateDraft=(d:Draft):string|null=>{
    if(d.title.trim().length<3)return "Page title must be at least 3 characters.";
    const curToday=today();
    const f=d.sections[0]?.fields??{};
    if(d.kind==="COMPLIANCE"){
      if(str(f.heading).trim().length<3)return "Section title must be at least 3 characters.";
      const pan=str(f.pan).trim().toUpperCase();
      if(pan&&!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan))return "PAN must be a valid 10-character format (e.g. ABCDE1234F).";
      const docs=items(f.documents);
      if((str(f.verification)==="VERIFIED"||pan||str(f.registrationNumber).trim()||str(f.approvalNumber).trim()||docs.length>0)&&str(f.source).trim().length<3){
        return "Official verification source is required (at least 3 characters).";
      }
      if(!str(f.verifiedAsOf)||str(f.verifiedAsOf)>curToday)return "Reviewed on date must be today or earlier.";
      if(str(f.disclaimer).trim().length<10)return "Required disclaimer must be at least 10 characters.";
      if(str(f.verification)==="VERIFIED"){
        if(!str(f.issuer).trim()||!str(f.approvalNumber).trim()||!str(f.validFrom)||!str(f.validUntil)){
          return "Verified 80G status requires Issuing Authority, Approval Number, Valid From, and Valid Until.";
        }
        if(str(f.validUntil)<str(f.validFrom))return "Valid Until cannot be earlier than Valid From.";
        if(str(f.validUntil)<curToday)return "Valid Until cannot be in the past when Verified.";
      }
      for(let i=0;i<docs.length;i++){
        const doc=docs[i];
        if(str(doc.title).trim().length<3)return `Document ${i+1}: Title must be at least 3 characters.`;
        if(!str(doc.asOfDate)||str(doc.asOfDate)>curToday)return `Document ${i+1}: Document date must be today or earlier.`;
      }
    }else{
      if(str(f.heading).trim().length<3)return "Gallery heading must be at least 3 characters.";
      const gItems=items(f.items);
      for(let i=0;i<gItems.length;i++){
        const it=gItems[i];
        if(str(it.title).trim().length<3)return `Report ${i+1}: Title must be at least 3 characters.`;
        if(str(it.category).trim().length<2)return `Report ${i+1}: Category is required.`;
        if(str(it.source).trim().length<3)return `Report ${i+1}: Source must be at least 3 characters.`;
        if(!str(it.asOfDate)||str(it.asOfDate)>curToday)return `Report ${i+1}: Date must be today or earlier.`;
      }
    }
    return null;
  };

  async function runCommand(cmd:Command){
    setBusy(true);
    setPending(cmd);
    setError("");
    setNotice("");
    try{
      const outcome=await api<{confirmed:boolean;pageRef?:string;status?:string}>(
        cmd.path,
        {method:cmd.method,headers:{"Content-Type":"application/json"},body:JSON.stringify(cmd.body)}
      );
      if(!outcome.confirmed)throw Error("Server did not confirm this change.");
      setPending(null);
      setNotice("Confirmed: "+str(outcome.status).replaceAll("_"," "));
      setShowDisableBox(false);
      setWithdrawReason("");
      await refresh();
      const ref=outcome.pageRef??selected?.pageRef;
      if(ref)await loadDetail(ref);
    }catch(e){
      if(e instanceof Rejected)setPending(null);
      setError(e instanceof Error?e.message:"Could not complete the operation.");
    }finally{
      setBusy(false);
    }
  }

  const triggerAction=(path:string,method:"POST"|"PUT",body:Record<string,unknown>)=>{
    if(busy||pending||mediaAttempt.current){
      setError("Please resolve the previous action before continuing.");
      return;
    }
    if(method==="PUT"||path==="pages"){
      const issue=validateDraft(draft);
      if(issue){setError(issue);return;}
    }
    if(path.endsWith("/submit")){
      if(draft.kind==="COMPLIANCE"){
        const f=draft.sections[0]?.fields;
        const docs=items(f?.documents);
        if(str(f?.verification)==="VERIFIED"&&(docs.length===0||str(docs[0]?.type)!=="80G")){
          setError("Verified 80G status requires an 80G document in position 1.");
          return;
        }
        const missing=docs.findIndex((_,i)=>!draft.assets.some(a=>a.role==="DOCUMENT"&&a.order===i));
        if(missing!==-1){
          setError(`Document ${missing+1}: Upload its PDF or image and click Save Changes before submitting.`);
          return;
        }
      }else{
        const gItems=items(draft.sections[0]?.fields.items);
        const missing=gItems.findIndex((it,i)=>it.visible!==false&&!draft.assets.some(a=>a.role==="GALLERY"&&a.order===i));
        if(missing!==-1){
          setError(`Report ${missing+1}: Upload its file and click Save Changes before submitting.`);
          return;
        }
      }
    }
    void runCommand({path,method,body:{requestKey:crypto.randomUUID(),...body}});
  };

  const handleUpload=async(file:File,role:"HERO"|"ABOUT"|"DOCUMENT"|"GALLERY",order:number,altRaw:string,rightsConfirmed:boolean)=>{
    if(!canManage||!selected||selected.status!=="DRAFT"||busy||pending)return;
    const alt=altRaw.trim();
    if(!rightsConfirmed||alt.length<3){
      setError("Confirm public-use rights and provide a 3+ character description.");
      return;
    }
    const imageMimes=["image/jpeg","image/png","image/webp"];
    let allowed=imageMimes;
    if(role==="DOCUMENT")allowed=[...imageMimes,"application/pdf"];
    if(role==="GALLERY"){
      const mType=str(items(draft.sections[0]?.fields.items)[order]?.mediaType)||"PHOTO";
      allowed=mType==="VIDEO"?["video/mp4"]:mType==="PUBLICATION"?["application/pdf"]:imageMimes;
    }
    const cap=file.type==="video/mp4"?26214400:10485760;
    if(!allowed.includes(file.type)||file.size<1||file.size>cap){
      setError("Invalid file type or size for this slot.");
      return;
    }
    setBusy(true);setError("");setNotice("");
    try{
      const sha=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await file.arrayBuffer())))
        .map(x=>x.toString(16).padStart(2,"0")).join("");
      const fingerprint=JSON.stringify([selected.pageRef,selected.revisionRef,file.type,file.size,sha,role,order,alt]);
      const old=mediaAttempt.current;
      if(old&&old.fingerprint!==fingerprint)throw Error("Previous upload pending. Re-select the same file.");
      const attempt=old??{fingerprint,key:crypto.randomUUID(),uploadRef:null};
      mediaAttempt.current=attempt;
      const attach=(fileRef:string,version:number)=>{
        const placement:Asset={fileRef,version,role,order,altText:alt};
        setDraft(d=>({...d,assets:[...d.assets.filter(a=>a.role!==role||a.order!==order),placement]}));
        mediaAttempt.current=null;
        if(role==="HERO"||role==="ABOUT"){
          setImgRights(p=>({...p,[role]:false}));
          setImgAlt(p=>({...p,[role]:""}));
        }else{
          setDocRights(p=>({...p,[order]:false}));
          setDocAlt(p=>{const n={...p};delete n[order];return n;});
        }
        setNotice("File verified by CG-19 and attached to draft. Click Save Changes to keep it.");
      };
      if(attempt.uploadRef){
        const st=await api<{cleanVerified:boolean;fileRef:string|null;validatedVersion:number|null}>("media/"+encodeURIComponent(attempt.uploadRef));
        if(st.cleanVerified&&st.fileRef&&st.validatedVersion){attach(st.fileRef,st.validatedVersion);return;}
      }
      const started=await api<{status:string;uploadUrl?:string;uploadHeaders?:Record<string,string>;uploadRef:string}>(
        "media/initiate",
        jsonInit({pageRef:selected.pageRef,revisionRef:selected.revisionRef,requestKey:attempt.key,mime:file.type,sizeBytes:file.size,sha256:sha,rightsConfirmed:true})
      );
      if(!started.uploadRef)throw Error("Upload intent not recorded.");
      attempt.uploadRef=started.uploadRef;
      if(started.status==="VALIDATED"){
        const st=await api<{cleanVerified:boolean;fileRef:string|null;validatedVersion:number|null}>("media/"+encodeURIComponent(started.uploadRef));
        if(st.cleanVerified&&st.fileRef&&st.validatedVersion){attach(st.fileRef,st.validatedVersion);return;}
      }
      if(started.status!=="UPLOAD_READY"||!started.uploadUrl||!started.uploadHeaders)throw Error("Upload URL not ready. Retry with same file.");
      const written=await fetch(started.uploadUrl,{method:"PUT",body:file,headers:started.uploadHeaders,cache:"no-store"});
      if(!written.ok)throw Error("File transfer failed. Retry with same file.");
      const confirmed=await api<{cleanVerified:boolean;status?:string;fileRef:string|null;validatedVersion:number|null}>("media/"+encodeURIComponent(started.uploadRef)+"/confirm",jsonInit({}));
      if(confirmed.status==="VERIFICATION_UNAVAILABLE"){
        mediaAttempt.current=null;
        throw Error("Security scan service is not configured/active on this server (VERIFICATION_UNAVAILABLE).");
      }
      if(!confirmed.cleanVerified||!confirmed.fileRef||!confirmed.validatedVersion){
        throw Error("Scan verification pending. Re-select same file.");
      }
      attach(confirmed.fileRef,confirmed.validatedVersion);
    }catch(e){
      setError(e instanceof Error?e.message:"Upload failed.");
    }finally{
      setBusy(false);
    }
  };

  const fields=draft.sections[0]?.fields??{};
  const gItems=items(fields.items);
  const docs=items(fields.documents);

  const previewPage:PublicCmsPage={
    schemaVersion:1,
    effectiveGeneration:"PRIVATE_DRAFT",
    kind:draft.kind,
    slug:draft.slug,
    title:draft.title,
    seoTitle:draft.seoTitle,
    seoDescription:draft.seoDescription,
    canonicalPath:draft.kind==="COMPLIANCE"?"/ngo-information":"/gallery",
    lastPublishedAt:"",
    sections:draft.kind==="GALLERY"
      ?draft.sections.map(s=>({...s,fields:{...s.fields,items:items(s.fields.items).flatMap((entry,idx)=>entry.visible===false?[]:[{...entry,originalIndex:idx}])}}))
      :draft.sections,
    assets:draft.assets
      .filter(a=>a.role!=="GALLERY"||gItems[a.order]?.visible!==false)
      .map(a=>({...a,src:(a.role==="GALLERY"||a.role==="DOCUMENT"?"/api/cms-file-preview/":"/api/cms-image-preview/")+a.fileRef}))
  };

  const imageSlot=(role:"HERO"|"ABOUT",label:string)=>{
    const asset=draft.assets.find(a=>a.role===role&&a.order===0);
    const alt=(imgAlt[role]??"").trim()||label;
    const ok=imgRights[role]??true;
    const ready=editable&&Boolean(selected)&&ok&&alt.length>=3;
    return <div style={{display:"flex",flexDirection:"column",gap:6,minWidth:0}}>
      <span className={styles.fieldLabel}>{label}</span>
      <div
        className={styles.refDropCard}
        onDragOver={e=>{if(ready)e.preventDefault();}}
        onDrop={e=>{
          if(!ready)return;
          e.preventDefault();
          const f=e.dataTransfer.files?.[0];
          if(f)void handleUpload(f,role,0,alt,ok);
        }}>
        {asset&&editable&&(
          <button type="button" className={styles.refDropTrash} aria-label={`Remove ${label}`}
            onClick={()=>setDraft(d=>({...d,assets:d.assets.filter(a=>a!==asset)}))}>
            <Trash2 size={14}/>
          </button>
        )}
        {asset?(
          <img src={`/api/cms-image-preview/${encodeURIComponent(asset.fileRef)}`} alt={asset.altText||label}
            className={role==="ABOUT"?styles.refLogoPreview:styles.refHeroPreview}/>
        ):null}
        {editable&&selected?(
          <label style={{display:"flex",flexDirection:"column",alignItems:"center",gap:4,cursor:ready?"pointer":"not-allowed",opacity:ready?1:0.55}}>
            <UploadCloud size={18} color="#4F46E5"/>
            <span style={{fontSize:"0.75rem",fontWeight:700,color:"#0F172A"}}>
              {asset?"Click to replace image":"Click to upload new image"}
            </span>
            <span style={{fontSize:"0.68rem",color:"#64748B"}}>
              or drag and drop JPG, PNG, WEBP (Max 10MB)
            </span>
            <input type="file" hidden accept="image/jpeg,image/png,image/webp" disabled={!ready}
              onChange={e=>{const f=e.target.files?.[0];e.currentTarget.value="";if(f)void handleUpload(f,role,0,alt,ok);}}/>
          </label>
        ):!asset?(
          <span style={{fontSize:"0.74rem",color:"#94A3B8"}}>No image attached</span>
        ):null}
      </div>
      {editable&&selected&&(
        <label className={styles.checkboxRow} style={{fontSize:"0.73rem"}}>
          <input type="checkbox" checked={ok} onChange={e=>setImgRights(p=>({...p,[role]:e.target.checked}))}/>
          Foundation owns public-use rights
        </label>
      )}
    </div>;
  };

  const docFocusType=ngoView==="REGISTRATION"?"REGISTRATION":ngoView==="ANNUAL_REPORT"?"ANNUAL_REPORT":undefined;
  const sortedDocs=docs.map((doc,j)=>({doc,j})).sort((a,b)=>docFocusType?Number(b.doc.type===docFocusType)-Number(a.doc.type===docFocusType):a.j-b.j);

  if(loading){
    return <section className={styles.root}>
      <div className={styles.topBar}>
        <div className={styles.topLeft}>
          <div className={styles.topIcon}><HeaderIcon size={20}/></div>
          <div><h2 className={styles.topTitle}>{meta.title}</h2><p className={styles.topSub}>Loading latest draft from server…</p></div>
        </div>
      </div>
    </section>;
  }

  return <section className={styles.root} aria-label={meta.title}>
    {/* Header Bar */}
    <header className={styles.topBar}>
      <div className={styles.topLeft}>
        <div className={styles.topIcon} aria-hidden="true"><HeaderIcon size={20}/></div>
        <div>
          <h2 className={styles.topTitle}>{meta.title}</h2>
          <p className={styles.topSub}>{meta.subtitle}</p>
        </div>
      </div>
      <div className={styles.topActions}>
        <span className={`${styles.statusBadge} ${isLive?styles.statusLive:isSubmitted?styles.statusReview:isDraft?styles.statusDraft:styles.statusHidden}`}>
          {isLive?"Active / Live":isScheduled?"Scheduled":isSubmitted?"Awaiting Publish":selected?"Draft":"New Draft"}
        </span>
        {canPublish&&selected&&(isLive||isScheduled)&&(
          <button type="button" className={`${styles.btn} ${styles.btnDanger}`} disabled={busy} onClick={()=>setShowDisableBox(v=>!v)}>
            <EyeOff size={14}/> Disable
          </button>
        )}
        {canPublish&&selected&&isSubmitted&&selected.approvalCaseRef&&!isLive&&(
          <button type="button" className={`${styles.btn} ${styles.btnSuccess}`} disabled={busy||unsaved}
            onClick={()=>triggerAction(`pages/${selected.pageRef}/publish`,"POST",{expectedVersion:selected.version,caseRef:selected.approvalCaseRef})}>
            <Eye size={14}/> Enable &amp; Publish
          </button>
        )}
        <a href={meta.publicHref} target="_blank" rel="noopener noreferrer" className={styles.btn}>
          <ExternalLink size={14}/> View Page
        </a>
        {selected&&<button type="button" className={styles.btn} disabled={busy} onClick={()=>void loadDetail(selected.pageRef)} aria-label="Refresh">
          <RefreshCw size={14}/>
        </button>}
      </div>
    </header>

    {!!error&&<div className="cg-cms-admin-inline-error" role="alert"><AlertCircle size={16}/> {error}</div>}
    {!!notice&&<p className="cg-cms-notice" role="status" style={{margin:0}}>{notice}</p>}
    {pending&&<div className="cg-cms-notice" role="alert" style={{margin:0,display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}>
      <span>Previous action is not confirmed. Retry safely before continuing.</span>
      <button type="button" className={styles.btn} disabled={busy} onClick={()=>void runCommand(pending)}>Retry Request</button>
    </div>}

    {showDisableBox&&canPublish&&selected&&(isLive||isScheduled)&&(
      <div className={styles.card} style={{borderColor:"#FECACA",background:"#FEF2F2"}}>
        <div className={styles.cardHead}>
          <strong style={{color:"#991B1B"}}>Disable / Hide Public Page</strong>
          <button type="button" className={styles.btn} onClick={()=>setShowDisableBox(false)}><X size={14}/></button>
        </div>
        <div className={styles.fieldsGrid}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Reason for hiding (min 8 chars)</span>
            <input className={styles.input} value={withdrawReason} onChange={e=>setWithdrawReason(e.target.value)} placeholder="e.g. Updating statutory certificates"/>
          </label>
          <div style={{display:"flex",alignItems:"flex-end"}}>
            <button type="button" className={`${styles.btn} ${styles.btnDanger}`} disabled={busy||withdrawReason.trim().length<8}
              onClick={()=>triggerAction(`pages/${selected.pageRef}/withdraw`,"POST",{expectedVersion:selected.version,reason:withdrawReason})}>
              Confirm Disable
            </button>
          </div>
        </div>
      </div>
    )}

    {!isDraft&&canManage&&(
      <div className={styles.card} style={{background:"#EEF2FF",borderColor:"#C7D2FE",flexDirection:"row",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap"}}>
        <span style={{fontSize:"0.83rem",color:"#312E81"}}>
          <strong>Editing locked on {selected?.status.toLowerCase()} revision.</strong> Start a new draft revision to edit while keeping the live site unchanged.
        </span>
        <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy}
          onClick={()=>triggerAction(`pages/${selected!.pageRef}/draft`,"PUT",{content:toPayload(draft),expectedVersion:selected!.version})}>
          Start New Draft Revision
        </button>
      </div>
    )}

    {fullPreview?(
      <div className={styles.previewCol} style={{position:"static"}}>
        <div className={styles.previewHead}>
          <h3 className={styles.previewTitle}><Eye size={16} color="#4F46E5"/> Full Live Preview</h3>
          <div className={styles.stickyGroup}>
            <div className={styles.deviceGroup}>
              <button type="button" className={`${styles.deviceBtn} ${previewDevice==="DESKTOP"?styles.deviceBtnActive:""}`} onClick={()=>setPreviewDevice("DESKTOP")} aria-label="Desktop preview"><Monitor size={15}/></button>
              <button type="button" className={`${styles.deviceBtn} ${previewDevice==="TABLET"?styles.deviceBtnActive:""}`} onClick={()=>setPreviewDevice("TABLET")} aria-label="Tablet preview"><Tablet size={15}/></button>
              <button type="button" className={`${styles.deviceBtn} ${previewDevice==="MOBILE"?styles.deviceBtnActive:""}`} onClick={()=>setPreviewDevice("MOBILE")} aria-label="Mobile preview"><Smartphone size={15}/></button>
            </div>
            <button type="button" className={styles.btn} onClick={()=>setFullPreview(false)}>Back to Editor</button>
          </div>
        </div>
        <NgoPreviewFrame device={previewDevice}>
          <CmsPublicPage page={previewPage} privateDraft mediaScope={isFinancial?"PUBLICATION":undefined}/>
        </NgoPreviewFrame>
      </div>
    ):(
      <div className={styles.splitGrid}>
        {/* Left Editor Column */}
        <div className={styles.editorCol} inert={busy||!!pending||!editable}>
          {isFinancial?(
            <>
              {/* Financial Reports (GALLERY) */}
              <article className={styles.card}>
                <div className={styles.cardHead}>
                  <div className={styles.cardTitleWrap}>
                    <span className={styles.cardIcon}><Sliders size={16}/></span>
                    <div><h3 className={styles.cardTitle}>Section Settings</h3><p className={styles.cardSub}>Configure Financial Reports &amp; Publications heading and empty state.</p></div>
                  </div>
                </div>
                <div className={styles.fieldsGrid}>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Publications Heading</span>
                    <input className={styles.input} value={str(fields.publicationsHeading)} onChange={e=>setSectionField("publicationsHeading",e.target.value)}/>
                  </label>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Empty State Text</span>
                    <input className={styles.input} value={str(fields.publicationsEmptyText)} onChange={e=>setSectionField("publicationsEmptyText",e.target.value)}/>
                  </label>
                </div>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Description</span>
                  <textarea className={styles.textarea} value={str(fields.publicationsDescription)} onChange={e=>setSectionField("publicationsDescription",e.target.value)}/>
                </label>
              </article>

              <article className={styles.card}>
                <div className={styles.cardHead}>
                  <div className={styles.cardTitleWrap}>
                    <span className={styles.cardIcon}><FileText size={16}/></span>
                    <div><h3 className={styles.cardTitle}>Reports List ({gItems.length}/12)</h3><p className={styles.cardSub}>Manage the reports listed on the page. Drag or use arrows to reorder.</p></div>
                  </div>
                  {editable&&gItems.length<12&&(
                    <button type="button" className={`${styles.btn} ${styles.btnPrimary}`}
                      onClick={()=>addListItem("items",{title:"",caption:"",category:"Financial Reports",source:"CareGanga Foundation",asOfDate:today(),mediaType:"PUBLICATION",visible:true})}>
                      <Plus size={14}/> Add Report
                    </button>
                  )}
                </div>
                {gItems.map((it,j)=>({it,j})).map(({it,j})=>{
                  const asset=draft.assets.find(a=>a.role==="GALLERY"&&a.order===j);
                  const alt=(docAlt[j]??str(it.title)).trim();
                  const ok=docRights[j]===true;
                  const canUp=editable&&Boolean(selected)&&ok&&alt.length>=3;
                  const mType=str(it.mediaType)||"PUBLICATION";
                  const isVisible=it.visible!==false;
                  return <div
                    className={`${styles.itemCard} ${dragIdx===j?styles.itemCardDragging:""}`}
                    key={j}
                    draggable={editable}
                    onDragStart={()=>setDragIdx(j)}
                    onDragOver={e=>{if(editable)e.preventDefault();}}
                    onDrop={()=>{if(dragIdx!==null&&dragIdx!==j)moveListItem("items",dragIdx,j,"GALLERY");setDragIdx(null);}}
                    onDragEnd={()=>setDragIdx(null)}>
                    <div className={styles.itemHead}>
                      <span className={styles.itemBadge}>
                        {editable&&<span className={styles.dragHandle} title="Drag to reorder"><GripVertical size={15}/></span>}
                        <FileText size={14} color="#4F46E5"/> Report {j+1}{str(it.title)?` · ${str(it.title)}`:""}
                      </span>
                      <div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap"}}>
                        <button type="button" role="switch" aria-checked={isVisible} disabled={!editable}
                          className={styles.switchBtn}
                          onClick={()=>updateListItem("items",j,{visible:!isVisible})}
                          title={isVisible?"Disable report on live page":"Enable report on live page"}>
                          <span className={`${styles.switchTrack} ${isVisible?styles.switchTrackOn:""}`}>
                            <span className={`${styles.switchThumb} ${isVisible?styles.switchThumbOn:""}`}/>
                          </span>
                          <span style={{color:isVisible?"#047857":"#64748b"}}>{isVisible?"Active":"Inactive"}</span>
                        </button>
                        {editable&&j>0&&(
                          <button type="button" className={styles.btn} style={{minHeight:28,padding:"2px 7px"}}
                            onClick={()=>moveListItem("items",j,j-1,"GALLERY")} aria-label="Move report up">
                            <ArrowUp size={13}/>
                          </button>
                        )}
                        {editable&&j<gItems.length-1&&(
                          <button type="button" className={styles.btn} style={{minHeight:28,padding:"2px 7px"}}
                            onClick={()=>moveListItem("items",j,j+1,"GALLERY")} aria-label="Move report down">
                            <ArrowDown size={13}/>
                          </button>
                        )}
                        {editable&&<button type="button" className={`${styles.btn} ${styles.btnDanger}`} style={{minHeight:28,padding:"2px 8px"}}
                          onClick={()=>removeListItem("items",j,"GALLERY")} aria-label="Remove report"><Trash2 size={14}/></button>}
                      </div>
                    </div>
                    <div className={styles.fieldsGrid}>
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>Report Title</span>
                        <input className={styles.input} value={str(it.title)} onChange={e=>updateListItem("items",j,{title:e.target.value})}/>
                      </label>
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>Category</span>
                        <input className={styles.input} value={str(it.category)} onChange={e=>updateListItem("items",j,{category:e.target.value})}/>
                      </label>
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>Source</span>
                        <input className={styles.input} value={str(it.source)} onChange={e=>updateListItem("items",j,{source:e.target.value})}/>
                      </label>
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>Published On</span>
                        <input type="date" className={styles.input} value={str(it.asOfDate)} onChange={e=>updateListItem("items",j,{asOfDate:e.target.value})}/>
                      </label>
                      <CustomDropdown label="File Type" value={mType} disabled={!editable}
                        onChange={val=>updateListItem("items",j,{mediaType:val})}
                        options={[{value:"PUBLICATION",label:"Publication PDF"},{value:"PHOTO",label:"Photo"},{value:"VIDEO",label:"Video"}]}/>
                    </div>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>Summary / Caption</span>
                      <input className={styles.input} value={str(it.caption)} onChange={e=>updateListItem("items",j,{caption:e.target.value})}/>
                    </label>
                    {asset?(
                      <div className={styles.attachedBar}>
                        <span style={{display:"inline-flex",alignItems:"center",gap:6}}><FileCheck2 size={15}/> Attached: {asset.altText}</span>
                        {editable&&<button type="button" className={styles.btn} style={{minHeight:28,padding:"2px 10px"}}
                          onClick={()=>setDraft(d=>({...d,assets:d.assets.filter(v=>v!==asset)}))}>Remove File</button>}
                      </div>
                    ):editable&&selected?(
                      <div className={styles.uploadBox}>
                        <input className={styles.input} value={docAlt[j]??str(it.title)} placeholder="File description (min 3 chars)" onChange={e=>setDocAlt(p=>({...p,[j]:e.target.value}))}/>
                        <label className={styles.checkboxRow}>
                          <input type="checkbox" checked={ok} onChange={e=>setDocRights(p=>({...p,[j]:e.target.checked}))}/>
                          The Foundation owns public-use rights
                        </label>
                        <label className={`${styles.btn} ${canUp?styles.btnPrimary:""}`} style={{opacity:canUp?1:0.55,cursor:canUp?"pointer":"not-allowed"}}>
                          <UploadCloud size={15}/> Upload {mType==="PUBLICATION"?"PDF":mType==="VIDEO"?"MP4 Video":"Image"}
                          <input type="file" hidden disabled={!canUp}
                            accept={mType==="PUBLICATION"?"application/pdf":mType==="VIDEO"?"video/mp4":"image/jpeg,image/png,image/webp"}
                            onChange={e=>{const f=e.target.files?.[0];e.currentTarget.value="";if(f)void handleUpload(f,"GALLERY",j,alt,ok);}}/>
                        </label>
                      </div>
                    ):null}
                  </div>;
                })}
              </article>
            </>
          ):(
            <>
              {/* COMPLIANCE_FACTS views: 80G, PAN, REGISTRATION, ANNUAL_REPORT, TRANSPARENCY */}
              <article className={styles.card}>
                <div className={styles.cardHead}>
                  <div className={styles.cardTitleWrap}>
                    <span className={styles.cardIcon}><Sliders size={16}/></span>
                    <div><h3 className={styles.cardTitle}>{ngoView==="TRANSPARENCY"?"Page Settings":"Section Settings"}</h3><p className={styles.cardSub}>Verification status and page metadata.</p></div>
                  </div>
                </div>
                {ngoView==="TRANSPARENCY"?(
                  <div className={styles.mainContentSplit}>
                    <div style={{display:"flex",flexDirection:"column",gap:12,minWidth:0}}>
                      <div className={styles.fieldsGrid}>
                        <label className={styles.field}>
                          <span className={styles.fieldLabel}>Page Title *</span>
                          <input className={styles.input} value={str(fields.heading)} placeholder="Transparency & Compliance" onChange={e=>setSectionField("heading",e.target.value)}/>
                        </label>
                        <div className={styles.field}>
                          <span className={styles.fieldLabel}>Page Status</span>
                          <div className={styles.radioRow} role="radiogroup" aria-label="Page Status">
                            <label className={styles.radioOption}>
                              <input type="radio" name="section-status" checked={str(fields.verification)==="VERIFIED"} disabled={!editable}
                                onChange={()=>setSectionField("verification","VERIFIED")}/>
                              Active
                            </label>
                            <label className={styles.radioOption}>
                              <input type="radio" name="section-status" checked={str(fields.verification)!=="VERIFIED"} disabled={!editable}
                                onChange={()=>setSectionField("verification","NOT_VERIFIED")}/>
                              Inactive
                            </label>
                          </div>
                        </div>
                      </div>
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>Description</span>
                        <textarea className={styles.textarea} value={str(fields.summary)} onChange={e=>setSectionField("summary",e.target.value)}/>
                      </label>
                    </div>
                    {imageSlot("HERO","Header Image")}
                  </div>
                ):(
                  <>
                    <div className={styles.fieldsGrid}>
                      {ngoView==="REGISTRATION"&&(
                        <label className={styles.field}>
                          <span className={styles.fieldLabel}>Section Title *</span>
                          <input className={styles.input} value={str(fields.heading)} placeholder="REGISTRATION CERTIFICATES" onChange={e=>setSectionField("heading",e.target.value)}/>
                        </label>
                      )}
                      <div className={styles.field}>
                        <span className={styles.fieldLabel}>Section Status *</span>
                        <div className={styles.radioRow} role="radiogroup" aria-label="Section Status">
                          <label className={styles.radioOption}>
                            <input type="radio" name="section-status" checked={str(fields.verification)==="VERIFIED"} disabled={!editable}
                              onChange={()=>setSectionField("verification","VERIFIED")}/>
                            Active
                          </label>
                          <label className={styles.radioOption}>
                            <input type="radio" name="section-status" checked={str(fields.verification)!=="VERIFIED"} disabled={!editable}
                              onChange={()=>setSectionField("verification","NOT_VERIFIED")}/>
                            Inactive
                          </label>
                        </div>
                      </div>
                      {ngoView!=="REGISTRATION"&&(
                        <label className={styles.field}>
                          <span className={styles.fieldLabel}>Page Title</span>
                          <input className={styles.input} value={draft.title} onChange={e=>setDraft(d=>({...d,title:e.target.value}))}/>
                        </label>
                      )}
                    </div>
                    {ngoView==="REGISTRATION"&&(
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>Section Subtitle / Description *</span>
                        <textarea className={styles.textarea} value={str(fields.summary)} onChange={e=>setSectionField("summary",e.target.value)}/>
                      </label>
                    )}
                  </>
                )}
              </article>

              {(ngoView==="80G"||ngoView==="ANNUAL_REPORT")&&(
                <article className={styles.card}>
                  <div className={styles.cardHead}>
                    <div className={styles.cardTitleWrap}>
                      <span className={styles.cardIcon}><FileText size={16}/></span>
                      <div><h3 className={styles.cardTitle}>Main Content</h3><p className={styles.cardSub}>Heading, subtitle, description and header image.</p></div>
                    </div>
                  </div>
                  <div className={styles.mainContentSplit}>
                    <div style={{display:"flex",flexDirection:"column",gap:12,minWidth:0}}>
                      <div className={styles.fieldsGrid}>
                        <label className={styles.field}>
                          <span className={styles.fieldLabel}>Title *</span>
                          <input className={styles.input} value={str(fields.heading)} onChange={e=>setSectionField("heading",e.target.value)}/>
                        </label>
                        <label className={styles.field}>
                          <span className={styles.fieldLabel}>Badge Text</span>
                          <input className={styles.input} value={str(fields.badgeText)} placeholder="VERIFIED / ACTIVE" onChange={e=>setSectionField("badgeText",e.target.value)}/>
                        </label>
                      </div>
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>Subtitle / Heading (Orange Text) *</span>
                        <input className={styles.input} value={str(fields.subtitle)} onChange={e=>setSectionField("subtitle",e.target.value)}/>
                      </label>
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>Description *</span>
                        <textarea className={styles.textarea} value={str(fields.summary)} onChange={e=>setSectionField("summary",e.target.value)}/>
                      </label>
                    </div>
                    {imageSlot("HERO","Hero Image")}
                  </div>
                </article>
              )}

              {ngoView==="PAN"?(
                <article className={styles.card}>
                  <div className={styles.cardHead}>
                    <div className={styles.cardTitleWrap}>
                      <span className={styles.cardIcon}><CreditCard size={16}/></span>
                      <div><h3 className={styles.cardTitle}>PAN Card Design (Left Side)</h3><p className={styles.cardSub}>Configure PAN card display and statutory tax profile.</p></div>
                    </div>
                  </div>
                  <div className={styles.fieldsGrid}>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>PAN Number</span>
                      <input className={styles.input} value={str(fields.pan)} placeholder="ABCDE1234F" onChange={e=>setSectionField("pan",e.target.value.toUpperCase())}/>
                    </label>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>Department / Issuing Authority</span>
                      <input className={styles.input} value={str(fields.issuer)} placeholder="Income Tax Department, Govt. of India" onChange={e=>setSectionField("issuer",e.target.value)}/>
                    </label>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>Top Right Badge Text</span>
                      <input className={styles.input} value={str(fields.badgeText)} placeholder="VERIFIED / ACTIVE" onChange={e=>setSectionField("badgeText",e.target.value)}/>
                    </label>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>Approval / Registration No.</span>
                      <input className={styles.input} value={str(fields.approvalNumber)} onChange={e=>setSectionField("approvalNumber",e.target.value)}/>
                    </label>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>Reviewed On</span>
                      <input type="date" className={styles.input} value={str(fields.verifiedAsOf)} onChange={e=>setSectionField("verifiedAsOf",e.target.value)}/>
                    </label>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>Official Verification Source</span>
                      <input className={styles.input} value={str(fields.source)} onChange={e=>setSectionField("source",e.target.value)}/>
                    </label>
                  </div>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Section Summary / Description</span>
                    <textarea className={styles.textarea} value={str(fields.summary)} onChange={e=>setSectionField("summary",e.target.value)}/>
                  </label>
                </article>
              ):(ngoView==="80G"||ngoView==="TRANSPARENCY")&&(
                <article className={styles.card}>
                  <div className={styles.cardHead}>
                    <div className={styles.cardTitleWrap}>
                      <span className={styles.cardIcon}><CreditCard size={16}/></span>
                      <div><h3 className={styles.cardTitle}>{ngoView==="TRANSPARENCY"?"Compliance Status":"Organisation Information Card"}</h3><p className={styles.cardSub}>Statutory identifiers, logo, approval validity and source.</p></div>
                    </div>
                  </div>
                  <div className={ngoView==="80G"?styles.orgTopSplit:undefined}>
                    {ngoView==="80G"&&imageSlot("ABOUT","Organisation Logo")}
                    <div style={{display:"flex",flexDirection:"column",gap:10,minWidth:0}}>
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>Approval / Registration No.</span>
                        <input className={styles.input} value={str(fields.approvalNumber)} placeholder="AANCC9968KF20261" onChange={e=>setSectionField("approvalNumber",e.target.value)}/>
                      </label>
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>PAN Number</span>
                        <input className={styles.input} value={str(fields.pan)} placeholder="ABCDE1234F" onChange={e=>setSectionField("pan",e.target.value.toUpperCase())}/>
                      </label>
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>Registration Number</span>
                        <input className={styles.input} value={str(fields.registrationNumber)} onChange={e=>setSectionField("registrationNumber",e.target.value)}/>
                      </label>
                    </div>
                  </div>
                  <p className={styles.infoDetailsTitle}>Information Details</p>
                  <div className={styles.infoDetailsBox}>
                    <div className={styles.infoDetailRow}>
                      <span className={styles.infoDetailLabel}><ShieldCheck size={15} color="#059669"/> {ngoView==="80G"?"80G Status":"Verification Status"}</span>
                      <CustomDropdown value={str(fields.verification)||"NOT_VERIFIED"} disabled={!editable}
                        onChange={val=>setSectionField("verification",val)}
                        options={[
                          {value:"VERIFIED",label:"Active (Verified)"},
                          {value:"NOT_VERIFIED",label:"Inactive (Not Verified)"}
                        ]}/>
                    </div>
                    <div className={styles.infoDetailRow}>
                      <span className={styles.infoDetailLabel}><Calendar size={15} color="#059669"/> Valid From</span>
                      <input type="date" className={styles.input} value={str(fields.validFrom)} onChange={e=>setSectionField("validFrom",e.target.value)}/>
                    </div>
                    <div className={styles.infoDetailRow}>
                      <span className={styles.infoDetailLabel}><Calendar size={15} color="#059669"/> Valid Until</span>
                      <input type="date" className={styles.input} value={str(fields.validUntil)} onChange={e=>setSectionField("validUntil",e.target.value)}/>
                    </div>
                    <div className={styles.infoDetailRow}>
                      <span className={styles.infoDetailLabel}><Landmark size={15} color="#059669"/> Issuing Authority</span>
                      <input className={styles.input} value={str(fields.issuer)} onChange={e=>setSectionField("issuer",e.target.value)}/>
                    </div>
                    <div className={styles.infoDetailRow}>
                      <span className={styles.infoDetailLabel}><Calendar size={15} color="#4F46E5"/> Reviewed On</span>
                      <input type="date" className={styles.input} value={str(fields.verifiedAsOf)} onChange={e=>setSectionField("verifiedAsOf",e.target.value)}/>
                    </div>
                    <div className={styles.infoDetailRow}>
                      <span className={styles.infoDetailLabel}><CheckCircle2 size={15} color="#4F46E5"/> Official Verification Source</span>
                      <input className={styles.input} value={str(fields.source)} onChange={e=>setSectionField("source",e.target.value)}/>
                    </div>
                  </div>
                </article>
              )}

              {ngoView==="80G"&&(
                <article className={styles.card}>
                  <div className={styles.cardHead}>
                    <div className={styles.cardTitleWrap}>
                      <span className={styles.cardIcon}><Gift size={16}/></span>
                      <div><h3 className={styles.cardTitle}>Donate Card</h3><p className={styles.cardSub}>Call-to-action card shown on the public 80G page.</p></div>
                    </div>
                  </div>
                  <div className={styles.fieldsGrid}>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>Title</span>
                      <input className={styles.input} placeholder="DONATE & GET TAX BENEFIT" value={str(fields.donateTitle)} onChange={e=>setSectionField("donateTitle",e.target.value)}/>
                    </label>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>Button Text</span>
                      <input className={styles.input} placeholder="DONATE NOW" value={str(fields.donateButtonText)} onChange={e=>setSectionField("donateButtonText",e.target.value)}/>
                    </label>
                  </div>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Description</span>
                    <input className={styles.input} placeholder="Subject to applicable law and eligibility" value={str(fields.donateDescription)} onChange={e=>setSectionField("donateDescription",e.target.value)}/>
                  </label>
                </article>
              )}

              {/* Documents Section (shared across 80G, PAN, REGISTRATION, ANNUAL_REPORT, TRANSPARENCY) */}
              <article className={styles.card}>
                <div className={styles.cardHead}>
                  <div className={styles.cardTitleWrap}>
                    <span className={`${styles.cardIcon} ${styles.cardIconGreen}`}><ShieldCheck size={16}/></span>
                    <div>
                      <h3 className={styles.cardTitle}>
                        {ngoView==="REGISTRATION"?`Certificate Items (${docs.length}/6)`:ngoView==="ANNUAL_REPORT"?`Annual Reports List (${docs.length}/6)`:ngoView==="TRANSPARENCY"?`Key Documents (${docs.length}/6)`:`Documents (${docs.length}/6)`}
                      </h3>
                      <p className={styles.cardSub}>
                        {ngoView==="REGISTRATION"
                          ?"Drag the handle to reorder. Upload official PDFs or certificate scans via CG-19."
                          :"Upload official PDFs or scanned images via CG-19. Verified 80G requires an 80G document at position 1."}
                      </p>
                    </div>
                  </div>
                  {editable&&docs.length<6&&(
                    <button type="button" className={`${styles.btn} ${styles.btnPrimary}`}
                      onClick={()=>addListItem("documents",{type:docs.length===0&&(ngoView==="80G"||str(fields.verification)==="VERIFIED")?"80G":docFocusType??"OTHER",title:"",asOfDate:today()})}>
                      <Plus size={14}/> {ngoView==="REGISTRATION"?"Add Certificate":ngoView==="ANNUAL_REPORT"?"Add Report":"Add Document"}
                    </button>
                  )}
                </div>
                {sortedDocs.map(({doc,j})=>{
                  const docAsset=draft.assets.find(a=>a.role==="DOCUMENT"&&a.order===j);
                  const alt=(docAlt[j]??str(doc.title)).trim();
                  const ok=docRights[j]??true;
                  const canUp=editable&&Boolean(selected)&&ok&&alt.length>=3;
                  const isDocOpen=ngoView!=="TRANSPARENCY"||Boolean(openDocs[j]);
                  return <div
                    className={`${styles.itemCard} ${dragIdx===j?styles.itemCardDragging:""}`}
                    key={j}
                    draggable={editable}
                    onDragStart={()=>setDragIdx(j)}
                    onDragOver={e=>{if(editable)e.preventDefault();}}
                    onDrop={()=>{if(dragIdx!==null&&dragIdx!==j)moveListItem("documents",dragIdx,j,"DOCUMENT");setDragIdx(null);}}
                    onDragEnd={()=>setDragIdx(null)}>
                    <div className={styles.itemHead}>
                      <div style={{display:"flex",alignItems:"center",gap:8,flex:"1 1 200px",minWidth:0}}>
                        {editable&&<span className={styles.dragHandle} title="Drag to reorder"><GripVertical size={15}/></span>}
                        <span style={{width:28,height:28,borderRadius:7,background:ngoView==="TRANSPARENCY"?"#FEF2F2":"#ECFDF5",color:ngoView==="TRANSPARENCY"?"#DC2626":"#059669",display:"inline-flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
                          <FileText size={14}/>
                        </span>
                        {ngoView==="REGISTRATION"?(
                          <input
                            className={styles.input}
                            style={{fontWeight:700,padding:"6px 10px"}}
                            value={str(doc.title)}
                            placeholder={`Certificate ${j+1} Title`}
                            disabled={!editable}
                            onChange={e=>updateListItem("documents",j,{title:e.target.value})}
                          />
                        ):ngoView==="TRANSPARENCY"?(
                          <button type="button"
                            onClick={()=>setOpenDocs(p=>({...p,[j]:!p[j]}))}
                            style={{border:"none",background:"transparent",padding:0,textAlign:"left",cursor:"pointer",fontWeight:700,fontSize:"0.86rem",color:"#0F172A",flex:1,minWidth:0,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>
                            {str(doc.title)||`Key Document ${j+1}`}
                          </button>
                        ):(
                          <span className={styles.itemBadge}>
                            {ngoView==="ANNUAL_REPORT"?"Report":"Document"} {j+1}{j===0?" · Primary Proof":""}
                          </span>
                        )}
                      </div>
                      <div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap"}}>
                        {ngoView==="TRANSPARENCY"&&(
                          <span style={{fontSize:"0.74rem",color:"#64748B",fontWeight:600,whiteSpace:"nowrap"}}>{str(doc.asOfDate)||"—"}</span>
                        )}
                        {editable&&j>0&&(
                          <button type="button" className={styles.btn} style={{minHeight:28,padding:"2px 7px"}}
                            onClick={()=>moveListItem("documents",j,j-1,"DOCUMENT")} aria-label="Move up">
                            <ArrowUp size={13}/>
                          </button>
                        )}
                        {editable&&j<docs.length-1&&(
                          <button type="button" className={styles.btn} style={{minHeight:28,padding:"2px 7px"}}
                            onClick={()=>moveListItem("documents",j,j+1,"DOCUMENT")} aria-label="Move down">
                            <ArrowDown size={13}/>
                          </button>
                        )}
                        {editable&&j>0&&str(doc.type)==="80G"&&(
                          <button type="button" className={styles.btn} style={{minHeight:28,padding:"2px 8px"}} onClick={()=>moveDocFirst(j)}>
                            Make Primary
                          </button>
                        )}
                        {editable&&(
                          <button type="button" className={`${styles.btn} ${styles.btnDanger}`} style={{minHeight:28,padding:"2px 8px"}}
                            onClick={()=>removeListItem("documents",j,"DOCUMENT")} aria-label="Remove document">
                            <Trash2 size={14}/>
                          </button>
                        )}
                        {ngoView==="TRANSPARENCY"&&(
                          <button type="button" className={styles.btn} style={{minHeight:28,padding:"2px 7px"}}
                            onClick={()=>setOpenDocs(p=>({...p,[j]:!p[j]}))} aria-label={isDocOpen?"Collapse document":"Expand document"}>
                            {isDocOpen?<ChevronUp size={14}/>:<ChevronDown size={14}/>}
                          </button>
                        )}
                      </div>
                    </div>
                    {isDocOpen&&<>
                    <div className={styles.fieldsGrid}>
                      <CustomDropdown label="Document Type" value={str(doc.type)||"OTHER"} disabled={!editable}
                        onChange={val=>updateListItem("documents",j,{type:val})}
                        options={[
                          {value:"80G",label:"80G Approval"},
                          {value:"REGISTRATION",label:"Registration Certificate"},
                          {value:"ANNUAL_REPORT",label:"Annual Report"},
                          {value:"OTHER",label:"Other / PAN / Compliance"}
                        ]}/>
                      {ngoView!=="REGISTRATION"&&(
                        <label className={styles.field}>
                          <span className={styles.fieldLabel}>Document Title</span>
                          <input className={styles.input} value={str(doc.title)} onChange={e=>updateListItem("documents",j,{title:e.target.value})}/>
                        </label>
                      )}
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>{ngoView==="REGISTRATION"?"Registration Date":"Document Date"}</span>
                        <input type="date" className={styles.input} value={str(doc.asOfDate)} onChange={e=>updateListItem("documents",j,{asOfDate:e.target.value})}/>
                      </label>
                    </div>
                    {docAsset?(
                      <div className={styles.attachedBar}>
                        <span style={{display:"inline-flex",alignItems:"center",gap:6,minWidth:0,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>
                          <FileCheck2 size={15}/> {docAsset.altText}
                        </span>
                        {editable&&<div style={{display:"flex",alignItems:"center",gap:6,flexShrink:0}}>
                          <button type="button" className={styles.btn} style={{minHeight:28,padding:"2px 8px"}} aria-label="Remove file"
                            onClick={()=>setDraft(d=>({...d,assets:d.assets.filter(v=>v!==docAsset)}))}>
                            <X size={13}/>
                          </button>
                          <label className={styles.btn} style={{minHeight:28,padding:"2px 10px",cursor:"pointer"}}>
                            Change File
                            <input type="file" hidden accept="image/jpeg,image/png,image/webp,application/pdf"
                              onChange={e=>{const f=e.target.files?.[0];e.currentTarget.value="";if(f)void handleUpload(f,"DOCUMENT",j,alt||docAsset.altText||"Certificate",true);}}/>
                          </label>
                        </div>}
                      </div>
                    ):editable&&selected?(
                      <div className={styles.uploadBox}>
                        <input className={styles.input} value={docAlt[j]??str(doc.title)} placeholder="File description (min 3 chars)" onChange={e=>setDocAlt(p=>({...p,[j]:e.target.value}))}/>
                        <label className={styles.checkboxRow}>
                          <input type="checkbox" checked={ok} onChange={e=>setDocRights(p=>({...p,[j]:e.target.checked}))}/>
                          The Foundation owns public-use rights
                        </label>
                        <label className={`${styles.btn} ${canUp?styles.btnPrimary:""}`} style={{opacity:canUp?1:0.55,cursor:canUp?"pointer":"not-allowed"}}>
                          <UploadCloud size={15}/> Upload PDF / Image (max 10 MB)
                          <input type="file" hidden disabled={!canUp} accept="image/jpeg,image/png,image/webp,application/pdf"
                            onChange={e=>{const f=e.target.files?.[0];e.currentTarget.value="";if(f)void handleUpload(f,"DOCUMENT",j,alt,ok);}}/>
                        </label>
                      </div>
                    ):null}
                    </>}
                  </div>;
                })}
              </article>

              <article className={styles.card}>
                <div className={styles.cardHead}>
                  <div className={styles.cardTitleWrap}>
                    <span className={`${styles.cardIcon} ${styles.cardIconAmber}`}><AlertTriangle size={16}/></span>
                    <div><h3 className={styles.cardTitle}>Important Note &amp; Disclaimer</h3><p className={styles.cardSub}>Legal notices displayed below compliance cards.</p></div>
                  </div>
                </div>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Important Section Title</span>
                  <input className={styles.input} value={str(fields.importantTitle)} onChange={e=>setSectionField("importantTitle",e.target.value)}/>
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Important Note</span>
                  <textarea className={styles.textarea} value={str(fields.importantNote)} onChange={e=>setSectionField("importantNote",e.target.value)}/>
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Required Disclaimer *</span>
                  <textarea className={styles.textarea} value={str(fields.disclaimer)} onChange={e=>setSectionField("disclaimer",e.target.value)}/>
                </label>
              </article>
            </>
          )}
        </div>

        {/* Right Live Preview Column */}
        <aside className={styles.previewCol} aria-label="Live Preview">
          <div className={styles.previewHead}>
            <div>
              <h3 className={styles.previewTitle}><Eye size={16} color="#4F46E5"/> Live Preview</h3>
            </div>
            <div className={styles.deviceGroup}>
              <button type="button" className={`${styles.deviceBtn} ${previewDevice==="DESKTOP"?styles.deviceBtnActive:""}`} onClick={()=>setPreviewDevice("DESKTOP")} aria-label="Desktop preview"><Monitor size={15}/></button>
              <button type="button" className={`${styles.deviceBtn} ${previewDevice==="TABLET"?styles.deviceBtnActive:""}`} onClick={()=>setPreviewDevice("TABLET")} aria-label="Tablet preview"><Tablet size={15}/></button>
              <button type="button" className={`${styles.deviceBtn} ${previewDevice==="MOBILE"?styles.deviceBtnActive:""}`} onClick={()=>setPreviewDevice("MOBILE")} aria-label="Mobile preview"><Smartphone size={15}/></button>
            </div>
          </div>
          <p className={styles.pvSubCaption}>
            This preview shows how the {meta.title.toLowerCase()} section will look on the website.
          </p>
          <div className={styles.previewScroll}>
            <NgoPreviewFrame device={previewDevice}>
              <div className={styles.pvSurface}>
                {isFinancial?(()=>{
                  const visibleReports=gItems.filter(it=>it.visible!==false);
                  const years=Array.from(new Set(visibleReports.map(r=>str(r.asOfDate).slice(0,4)).filter(Boolean)));
                  const types=Array.from(new Set(visibleReports.map(r=>str(r.category)).filter(Boolean)));
                  const filteredReports=visibleReports.filter(r=>
                    (pvYear==="ALL"||str(r.asOfDate).startsWith(pvYear))&&
                    (pvType==="ALL"||str(r.category)===pvType)
                  );
                  const heroAsset=draft.assets.find(a=>a.role==="HERO");
                  return <>
                    <div className={styles.pvBreadcrumb}>
                      <span>Home</span><span>›</span><span>NGO Information</span><span>›</span><strong>{meta.title}</strong>
                    </div>
                    <div className={styles.pvHeadRow}>
                      <h2 className={styles.pvTitle}>{str(fields.publicationsHeading)||"Financial Reports"}</h2>
                      <span className={`${styles.pvBadge} ${isLive?"":styles.pvBadgeAmber}`}>
                        {isLive?"ACTIVE":"DRAFT"}
                      </span>
                    </div>
                    {str(fields.publicationsDescription)&&(
                      <p className={styles.pvDesc}>{str(fields.publicationsDescription)}</p>
                    )}
                    {heroAsset&&(
                      <img
                        src={`/api/cms-image-preview/${encodeURIComponent(heroAsset.fileRef)}`}
                        alt={heroAsset.altText||"Financial Reports Header"}
                        className={styles.pvHeroImg}
                      />
                    )}
                    <div className={styles.pvFinBox}>
                      <div className={styles.pvFinBar}>
                        <span style={{display:"inline-flex",alignItems:"center",gap:6,fontSize:"0.78rem",fontWeight:700,color:"#0f172a"}}>
                          <FileText size={14} color="#059669"/> All Financial Reports ({filteredReports.length})
                        </span>
                        <div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap"}}>
                          <div style={{minWidth:105}}>
                            <CustomDropdown value={pvYear} onChange={setPvYear}
                              options={[{value:"ALL",label:"All Years"},...years.map(y=>({value:y,label:y}))]}/>
                          </div>
                          <div style={{minWidth:125}}>
                            <CustomDropdown value={pvType} onChange={setPvType}
                              options={[{value:"ALL",label:"All Types"},...types.map(t=>({value:t,label:t}))]}/>
                          </div>
                          <span className={styles.pvGreenBtn}><Download size={12}/> Export</span>
                        </div>
                      </div>
                      <div className={styles.pvFinTableWrap}>
                        <table className={styles.pvFinTable}>
                          <thead>
                            <tr>
                              <th>Report Title</th>
                              <th>Type</th>
                              <th>Published On</th>
                              <th>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredReports.length===0?(
                              <tr>
                                <td colSpan={4} style={{textAlign:"center",padding:"18px 10px",color:"#64748b"}}>
                                  {str(fields.publicationsEmptyText)||"No reports to show."}
                                </td>
                              </tr>
                            ):filteredReports.map((rep,idx)=>(
                              <tr key={idx}>
                                <td style={{fontWeight:600}}>{str(rep.title)||"Untitled Report"}</td>
                                <td style={{color:"#475569"}}>{str(rep.category)||"Financial Reports"}</td>
                                <td style={{whiteSpace:"nowrap",color:"#475569"}}>{str(rep.asOfDate)||"—"}</td>
                                <td><span className={styles.pvBadge}>Active</span></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </>;
                })():(()=>{
                  const heroAsset=draft.assets.find(a=>a.role==="HERO");
                  const isVerified=str(fields.verification)==="VERIFIED";
                  const filteredDocs=ngoView==="REGISTRATION"
                    ?sortedDocs.filter(x=>str(x.doc.type)==="REGISTRATION"||sortedDocs.every(d=>str(d.doc.type)!=="REGISTRATION"))
                    :ngoView==="ANNUAL_REPORT"
                      ?sortedDocs.filter(x=>str(x.doc.type)==="ANNUAL_REPORT"||sortedDocs.every(d=>str(d.doc.type)!=="ANNUAL_REPORT"))
                      :sortedDocs;
                  return <>
                    <div className={styles.pvBreadcrumb}>
                      <span>Home</span><span>›</span><span>NGO Information</span><span>›</span><strong>{meta.title}</strong>
                    </div>
                    <div className={styles.pvHeadRow}>
                      <h2 className={styles.pvTitle}>{str(fields.heading)||meta.title.toUpperCase()}</h2>
                      <span className={`${styles.pvBadge} ${isVerified?"":styles.pvBadgeAmber}`}>
                        {str(fields.badgeText)||(isVerified?"VERIFIED / ACTIVE":"UNVERIFIED")}
                      </span>
                    </div>
                    {str(fields.subtitle)&&(
                      <p className={styles.pvSubtitle}>{str(fields.subtitle)}</p>
                    )}
                    {str(fields.summary)&&(
                      <p className={styles.pvDesc}>{str(fields.summary)}</p>
                    )}
                    {heroAsset&&(
                      <img
                        src={`/api/cms-image-preview/${encodeURIComponent(heroAsset.fileRef)}`}
                        alt={heroAsset.altText||meta.title}
                        className={styles.pvHeroImg}
                      />
                    )}

                    {ngoView==="PAN"?(
                      <>
                        <div className={styles.panCardDark}>
                          <div className={styles.panCardTop}>
                            <div style={{display:"flex",alignItems:"center",gap:8}}>
                              <Landmark size={18} color="#CBD5E1"/>
                              <div>
                                <p className={styles.panDeptTitle}>INCOME TAX DEPARTMENT</p>
                                <p className={styles.panDeptSub}>GOVT. OF INDIA</p>
                              </div>
                            </div>
                            <span className={styles.panEntityPill}>SECTION 8 COMPANY / TRUST</span>
                          </div>
                          <div>
                            <p className={styles.panLabelSmall}>PERMANENT ACCOUNT NUMBER</p>
                            <p className={styles.panNumberGold}>{str(fields.pan)||"—"}</p>
                            <p className={styles.panHolderName}>CAREGANGA FOUNDATION</p>
                          </div>
                          <div className={styles.panCardFoot}>
                            <span style={{color:"#CBD5E1"}}>Reviewed On: <strong style={{color:"#FFFFFF"}}>{str(fields.verifiedAsOf)||"—"}</strong></span>
                            <span style={{color:isVerified?"#34D399":"#FBBF24",fontWeight:700,display:"inline-flex",alignItems:"center",gap:4}}>
                              <CheckCircle2 size={13}/> {isVerified?"Verified Valid":"Pending Verification"}
                            </span>
                          </div>
                        </div>
                        <div className={styles.pvKvBox}>
                          <div className={styles.pvKvRow}>
                            <span className={styles.pvKvKey}>Legal Entity Name</span>
                            <span className={styles.pvKvVal}>CAREGANGA FOUNDATION</span>
                          </div>
                          <div className={styles.pvKvRow}>
                            <span className={styles.pvKvKey}>Issuing Authority</span>
                            <span className={styles.pvKvVal}>{str(fields.issuer)||"Income Tax Department"}</span>
                          </div>
                          <div className={styles.pvKvRow}>
                            <span className={styles.pvKvKey}>Approval / Registration No.</span>
                            <span className={styles.pvKvVal}>{str(fields.approvalNumber)||str(fields.registrationNumber)||"—"}</span>
                          </div>
                          <div className={styles.pvKvRow}>
                            <span className={styles.pvKvKey}>Verification Source</span>
                            <span className={styles.pvKvVal}>{str(fields.source)||"—"}</span>
                          </div>
                        </div>
                      </>
                    ):ngoView==="TRANSPARENCY"?(()=>{
                      const attachedCount=docs.filter((_,idx)=>draft.assets.some(a=>a.role==="DOCUMENT"&&a.order===idx)).length;
                      return <>
                        <div className={styles.trStatGrid}>
                          <div className={styles.trStatCard}>
                            <span className={styles.trStatIcon} style={{background:"#ECFDF5",color:"#059669"}}><ShieldCheck size={16}/></span>
                            <div style={{minWidth:0}}>
                              <p className={styles.trStatLabel}>COMPLIANCE STATUS</p>
                              <p className={styles.trStatVal}>{isVerified?"Active":"Pending"}</p>
                            </div>
                          </div>
                          <div className={styles.trStatCard}>
                            <span className={styles.trStatIcon} style={{background:"#EFF6FF",color:"#2563EB"}}><FileText size={16}/></span>
                            <div style={{minWidth:0}}>
                              <p className={styles.trStatLabel}>KEY DOCUMENTS</p>
                              <p className={styles.trStatVal}>{docs.length} ({attachedCount} Attached)</p>
                            </div>
                          </div>
                          <div className={styles.trStatCard}>
                            <span className={styles.trStatIcon} style={{background:"#F5F3FF",color:"#7C3AED"}}><Award size={16}/></span>
                            <div style={{minWidth:0}}>
                              <p className={styles.trStatLabel}>APPROVAL / REG NO.</p>
                              <p className={styles.trStatVal}>{str(fields.approvalNumber)||str(fields.registrationNumber)||"—"}</p>
                            </div>
                          </div>
                          <div className={styles.trStatCard}>
                            <span className={styles.trStatIcon} style={{background:"#FFFBEB",color:"#D97706"}}><Calendar size={16}/></span>
                            <div style={{minWidth:0}}>
                              <p className={styles.trStatLabel}>LAST REVIEWED</p>
                              <p className={styles.trStatVal}>{str(fields.verifiedAsOf)||"—"}</p>
                            </div>
                          </div>
                        </div>

                        <div className={styles.trCardBox}>
                          <h4 className={styles.trCardTitle}>Compliance Status</h4>
                          <div className={styles.trStatusRow}>
                            <span className={styles.pvKvKey}><CheckCircle2 size={14} color="#059669"/> 80G Registration</span>
                            <span className={`${styles.trCompliantPill} ${isVerified?"":styles.trPendingPill}`}>
                              {isVerified?"Compliant":"Pending"}
                            </span>
                          </div>
                          <div className={styles.trStatusRow}>
                            <span className={styles.pvKvKey}><CheckCircle2 size={14} color="#059669"/> PAN Verification</span>
                            <span className={`${styles.trCompliantPill} ${str(fields.pan)?"":styles.trPendingPill}`}>
                              {str(fields.pan)?`Verified (${str(fields.pan)})`:"Pending"}
                            </span>
                          </div>
                          <div className={styles.trStatusRow}>
                            <span className={styles.pvKvKey}><CheckCircle2 size={14} color="#059669"/> Statutory Registration</span>
                            <span className={`${styles.trCompliantPill} ${str(fields.registrationNumber)?"":styles.trPendingPill}`}>
                              {str(fields.registrationNumber)?"Compliant":"Pending"}
                            </span>
                          </div>
                          <div className={styles.trStatusRow}>
                            <span className={styles.pvKvKey}><CheckCircle2 size={14} color="#059669"/> Issuing Authority</span>
                            <span className={`${styles.trCompliantPill} ${str(fields.issuer)?"":styles.trPendingPill}`}>
                              {str(fields.issuer)?"Verified":"Pending"}
                            </span>
                          </div>
                        </div>
                      </>;
                    })():ngoView==="80G"&&(()=>{
                      const aboutAsset=draft.assets.find(a=>a.role==="ABOUT"&&a.order===0);
                      return <>
                        <div className={styles.pvNavyCard}>
                          {aboutAsset?(
                            <img src={`/api/cms-image-preview/${encodeURIComponent(aboutAsset.fileRef)}`} alt={aboutAsset.altText||"Organisation Logo"}
                              style={{width:44,height:44,objectFit:"contain",borderRadius:8,marginBottom:4}}/>
                          ):<Building2 size={20} color="#FBBF24"/>}
                          <p className={styles.pvNavyBrand}>CareGanga Foundation</p>
                          <p className={styles.pvNavySub}>
                            {ngoView==="80G"?"Eligible Charitable Organisation":"Transparency & Statutory Compliance"}
                          </p>
                        </div>
                        <div className={styles.pvKvBox}>
                          {ngoView==="80G"&&(
                            <>
                              <div className={styles.pvKvRow}>
                                <span className={styles.pvKvKey}><ShieldCheck size={14} color="#059669"/> 80G Status</span>
                                <span className={styles.pvKvVal} style={{color:isVerified?"#047857":"#B45309"}}>
                                  {isVerified?"Active":"Pending / Inactive"}
                                </span>
                              </div>
                              <div className={styles.pvKvRow}>
                                <span className={styles.pvKvKey}><FileText size={14} color="#4F46E5"/> Approval / Registration No.</span>
                                <span className={styles.pvKvVal}>{str(fields.approvalNumber)||"—"}</span>
                              </div>
                              <div className={styles.pvKvRow}>
                                <span className={styles.pvKvKey}><Landmark size={14} color="#4F46E5"/> Issuing Authority</span>
                                <span className={styles.pvKvVal}>{str(fields.issuer)||"—"}</span>
                              </div>
                              <div className={styles.pvKvRow}>
                                <span className={styles.pvKvKey}><Calendar size={14} color="#4F46E5"/> Validity</span>
                                <span className={styles.pvKvVal}>{str(fields.validFrom)||"—"} → {str(fields.validUntil)||"—"}</span>
                              </div>
                            </>
                          )}
                        </div>
                      </>;
                    })()}

                    {/* Certificates / Annual Reports / Documents Cards */}
                    <div className={styles.pvCertList}>
                      {filteredDocs.length===0?(
                        <div className={styles.pvCertCard} style={{textAlign:"center",color:"#64748b",fontSize:"0.78rem"}}>
                          No documents added yet. Click &ldquo;Add&rdquo; on the left to add items.
                        </div>
                      ):filteredDocs.map(({doc,j})=>{
                        const hasAsset=draft.assets.some(a=>a.role==="DOCUMENT"&&a.order===j);
                        return <div className={styles.pvCertCard} key={j}>
                          <div className={styles.pvCertTop}>
                            <div className={styles.pvCertLeft}>
                              <span className={styles.pvCertIcon}><FileText size={16}/></span>
                              <div style={{minWidth:0}}>
                                <h4 className={styles.pvCertTitle}>{str(doc.title)||`Untitled ${ngoView==="REGISTRATION"?"Certificate":"Document"}`}</h4>
                                <p className={styles.pvCertSub}>Type: {str(doc.type)||"OTHER"}</p>
                              </div>
                            </div>
                            <span className={styles.pvBadge}>{hasAsset?"Active":"Pending File"}</span>
                          </div>
                          <div className={styles.pvCertFoot}>
                            <span className={styles.pvCertMeta}>Date: {str(doc.asOfDate)||"—"}</span>
                            <span className={styles.pvGreenBtn} style={{opacity:hasAsset?1:0.55}}>
                              <FileCheck2 size={13}/> {hasAsset?"View Document":"No PDF Attached"}
                            </span>
                          </div>
                        </div>;
                      })}
                    </div>

                    {ngoView==="80G"&&str(fields.donateTitle)&&(
                      <div className={styles.pvDonateBox}>
                        <div style={{minWidth:0,flex:"1 1 180px"}}>
                          <p style={{margin:0,fontSize:"0.8rem",fontWeight:800,color:"#14532d"}}>{str(fields.donateTitle)}</p>
                          {str(fields.donateDescription)&&<p style={{margin:"2px 0 0",fontSize:"0.73rem",color:"#166534"}}>{str(fields.donateDescription)}</p>}
                        </div>
                        <span className={styles.pvGreenBtn}>{str(fields.donateButtonText)||"DONATE NOW"}</span>
                      </div>
                    )}

                    {(str(fields.importantNote)||str(fields.disclaimer))&&(
                      <div className={styles.pvNoteBox}>
                        <p className={styles.pvNoteTitle}>{str(fields.importantTitle)||"IMPORTANT NOTE"}</p>
                        {str(fields.importantNote)&&<p className={styles.pvNoteText}>{str(fields.importantNote)}</p>}
                        {str(fields.disclaimer)&&<p className={styles.pvNoteText} style={{marginTop:4,opacity:0.85}}>{str(fields.disclaimer)}</p>}
                      </div>
                    )}
                  </>;
                })()}
              </div>
            </NgoPreviewFrame>
          </div>
        </aside>
      </div>
    )}

    {/* Bottom Sticky Action Bar */}
    <footer className={styles.stickyBar}>
      <div className={styles.stickyGroup}>
        {editable&&unsaved&&(
          <button type="button" className={`${styles.btn} ${styles.btnDanger}`} disabled={busy}
            onClick={()=>{setDraft(baseline.current);setError("");setNotice("Unsaved edits reset.");}}>
            <RotateCcw size={14}/> Reset to Default
          </button>
        )}
        <span style={{fontSize:"0.8rem",fontWeight:600,color:unsaved?"#B45309":"#047857"}}>
          {unsaved?"Unsaved changes":"All changes saved"}
        </span>
      </div>
      <div className={styles.stickyGroup}>
        <button type="button" className={styles.btn} onClick={()=>setFullPreview(v=>!v)}>
          <Eye size={14}/> {fullPreview?"Back to Editor":"Preview"}
        </button>
        {editable&&(
          <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy}
            onClick={()=>selected?triggerAction(`pages/${selected.pageRef}/draft`,"PUT",{content:toPayload(draft),expectedVersion:selected.version}):triggerAction("pages","POST",{content:toPayload(draft)})}>
            <Save size={14}/> {selected?"Save Changes":"Create Draft"}
          </button>
        )}
        {editable&&selected&&(
          <button type="button" className={styles.btn} disabled={busy||unsaved}
            onClick={()=>triggerAction(`pages/${selected.pageRef}/submit`,"POST",{expectedVersion:selected.version})}>
            <Send size={14}/> Submit for Review
          </button>
        )}
        {canPublish&&selected&&isSubmitted&&selected.approvalCaseRef&&(
          <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy||unsaved}
            onClick={()=>triggerAction(`pages/${selected.pageRef}/publish`,"POST",{expectedVersion:selected.version,caseRef:selected.approvalCaseRef})}>
            <CheckCircle2 size={14}/> Publish Changes
          </button>
        )}
      </div>
    </footer>
  </section>;
}
