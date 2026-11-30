"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Image as ImageIcon,
  Monitor,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
  UploadCloud,
  X
} from "lucide-react";
import {useCmsPageList} from "./cms-admin-workspace";
import {CmsPublicPage,type PublicCmsPage} from "./cms-public-page";
import {NgoPreviewFrame,type NgoPreviewDevice} from "./ngo-editor-layout";
import styles from "./cms-impact-editor.module.css";

type Section={kind:string;order:number;fields:Record<string,unknown>};
type Asset={fileRef:string;version:number;role:string;altText:string;order:number};
type Draft={
  kind:"IMPACT";
  slug:string;
  title:string;
  seoTitle:string;
  seoDescription:string;
  sections:Section[];
  assets:Asset[];
};
type Detail={
  pageRef:string;
  kind:"IMPACT";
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

const IMPACT_GROUPS=[
  "HERO","PILLARS","STATS","GROWTH","GEOGRAPHY",
  "BREAKDOWN","FOCUS","STORIES","UPDATES","CTA"
] as const;

const GROUP_DEFAULT_HEADINGS:Record<string,string>={
  HERO:"Real People. Real Stories.",
  PILLARS:"Our Pillars of Action",
  STATS:"Impact Statistics",
  GROWTH:"Impact Growth",
  GEOGRAPHY:"Geographical Reach",
  BREAKDOWN:"Impact by Category",
  FOCUS:"Key Impact Areas",
  STORIES:"Success Stories",
  UPDATES:"Latest Updates",
  CTA:"Be a Part of Our Impact"
};

const VALID_CTA_PATHS=[
  {value:"/",label:"Home (/)"},
  {value:"/about",label:"About (/about)"},
  {value:"/our-impact",label:"Our Impact (/our-impact)"},
  {value:"/healthcare",label:"Healthcare (/healthcare)"},
  {value:"/gallery",label:"Gallery (/gallery)"},
  {value:"/ngo-information",label:"NGO Information (/ngo-information)"},
  {value:"/contact",label:"Contact (/contact)"}
];

const BREAKDOWN_COLORS=["#15803D","#2563EB","#EAB308","#DC2626","#7C3AED","#0D9488"];

const today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60_000).toISOString().slice(0,10);
const str=(v:unknown)=>typeof v==="string"?v:"";
const numOrEmpty=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)?String(v):"";
const items=(v:unknown)=>Array.isArray(v)?(v.filter(x=>!!x&&typeof x==="object"&&!Array.isArray(x)) as Record<string,unknown>[]):[];

function emptyGroupSection(group:string,order:number):Section{
  return {
    kind:"IMPACT_GROUP",
    order,
    fields:{
      group,
      heading:GROUP_DEFAULT_HEADINGS[group]??group,
      intro:"",
      source:"CareGanga Foundation",
      asOfDate:today(),
      items:[]
    }
  };
}

function initialImpactDraft():Draft{
  return {
    kind:"IMPACT",
    slug:"our-impact",
    title:"Our Impact",
    seoTitle:"Our Impact | CareGanga Foundation",
    seoDescription:"Explore CareGanga Foundation impact statistics, growth, geographical reach, and community stories.",
    sections:IMPACT_GROUPS.map((g,i)=>emptyGroupSection(g,i)),
    assets:[]
  };
}

function normalizeImpactSections(existing:Section[]):Section[]{
  const byGroup=new Map<string,Section>();
  for(const sec of existing){
    if(sec.kind==="IMPACT_GROUP"&&typeof sec.fields?.group==="string"){
      byGroup.set(sec.fields.group,sec);
    }
  }
  return IMPACT_GROUPS.map((g,i)=>{
    const found=byGroup.get(g);
    if(!found)return emptyGroupSection(g,i);
    return {
      kind:"IMPACT_GROUP",
      order:i,
      fields:{
        ...found.fields,
        group:g,
        heading:str(found.fields.heading)||GROUP_DEFAULT_HEADINGS[g]||g,
        asOfDate:str(found.fields.asOfDate)||today(),
        items:Array.isArray(found.fields.items)?found.fields.items:[]
      }
    };
  });
}

function toPayload(d:Draft){
  return {
    kind:d.kind,
    slug:d.slug||"our-impact",
    title:d.title.trim()||"Our Impact",
    seoTitle:d.seoTitle.trim()||d.title.trim()||"Our Impact",
    seoDescription:d.seoDescription,
    canonicalPath:"/our-impact",
    sections:d.sections.map((s,i)=>{
      const fields={...s.fields};
      const g=str(fields.group);
      const list=items(fields.items);
      if(!["GROWTH","GEOGRAPHY","BREAKDOWN"].includes(g)&&list.length>0&&str(fields.source).trim().length<3){
        fields.source="CareGanga Foundation";
      }
      const lbl=str(fields.ctaLabel).trim();
      const path=str(fields.ctaPath).trim();
      if(!lbl&&!path){
        delete fields.ctaLabel;
        delete fields.ctaPath;
      }else{
        fields.ctaLabel=lbl;
        fields.ctaPath=path;
      }
      return {...s,order:i,fields};
    }),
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
      :response.status===409
        ?"The page changed on the server. Refresh before retrying."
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

export function CmsImpactEditor({canManage,canPublish}:{canManage:boolean;canPublish:boolean}){
  const {pages,error:listError,refresh}=useCmsPageList();
  const impactSummary=useMemo(()=>pages.find(p=>p.kind==="IMPACT"),[pages]);

  const [loading,setLoading]=useState(true);
  const [selected,setSelected]=useState<Detail|null>(null);
  const [draft,setDraft]=useState<Draft>(initialImpactDraft);
  const baseline=useRef<Draft>(initialImpactDraft());
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [pending,setPending]=useState<Command|null>(null);

  const [previewOpen,setPreviewOpen]=useState(false);
  const [previewDevice,setPreviewDevice]=useState<NgoPreviewDevice>("DESKTOP");
  const [showDisableBox,setShowDisableBox]=useState(false);
  const [withdrawReason,setWithdrawReason]=useState("");
  const [showSeoSettings,setShowSeoSettings]=useState(false);

  // CG-19 Hero image upload modal state
  const [uploadModalOpen,setUploadModalOpen]=useState(false);
  const [uploadAlt,setUploadAlt]=useState("");
  const [uploadRights,setUploadRights]=useState(false);
  const [viewImageOpen,setViewImageOpen]=useState(false);
  const mediaAttempt=useRef<{fingerprint:string;key:string;uploadRef:string|null}|null>(null);

  const loadDetail=useCallback(async(pageRef:string)=>{
    setLoading(true);
    setError("");
    try{
      const detail=await api<Detail>("pages/"+pageRef);
      const loaded:Draft={
        kind:"IMPACT",
        slug:detail.slug,
        title:detail.title,
        seoTitle:detail.seoTitle,
        seoDescription:detail.seoDescription,
        sections:normalizeImpactSections(detail.sections),
        assets:detail.assets
      };
      setSelected(detail);
      setDraft(loaded);
      baseline.current=loaded;
    }catch(e){
      setError(e instanceof Error?e.message:"Could not load Our Impact page.");
    }finally{
      setLoading(false);
    }
  },[]);

  useEffect(()=>{
    if(impactSummary?.pageRef){
      void loadDetail(impactSummary.pageRef);
    }else if(!listError&&pages.length>=0){
      // Wait briefly if list is still loading; if list loaded without IMPACT, allow creating
      const timer=setTimeout(()=>setLoading(false),400);
      return()=>clearTimeout(timer);
    }
  },[impactSummary?.pageRef,listError,pages.length,loadDetail]);

  const unsaved=useMemo(()=>{
    return JSON.stringify(toPayload(draft))!==JSON.stringify(toPayload(baseline.current));
  },[draft]);

  const groupIndex=(group:string)=>draft.sections.findIndex(s=>s.fields.group===group);
  const getSection=(group:string)=>draft.sections.find(s=>s.fields.group===group);

  const setGroupField=(group:string,key:string,value:unknown)=>{
    setDraft(d=>({
      ...d,
      sections:d.sections.map(s=>s.fields.group===group?{...s,fields:{...s.fields,[key]:value}}:s)
    }));
  };

  const addGroupItem=(group:string,starter:Record<string,unknown>)=>{
    setDraft(d=>({
      ...d,
      sections:d.sections.map(s=>{
        if(s.fields.group!==group)return s;
        const cur=items(s.fields.items);
        if(cur.length>=16)return s;
        return {...s,fields:{...s.fields,items:[...cur,starter]}};
      })
    }));
  };

  const updateGroupItem=(group:string,itemIdx:number,patch:Record<string,unknown>)=>{
    setDraft(d=>({
      ...d,
      sections:d.sections.map(s=>{
        if(s.fields.group!==group)return s;
        const cur=items(s.fields.items);
        return {...s,fields:{...s.fields,items:cur.map((row,i)=>i===itemIdx?{...row,...patch}:row)}};
      })
    }));
  };

  const removeGroupItem=(group:string,itemIdx:number)=>{
    setDraft(d=>({
      ...d,
      sections:d.sections.map(s=>{
        if(s.fields.group!==group)return s;
        const cur=items(s.fields.items);
        return {...s,fields:{...s.fields,items:cur.filter((_,i)=>i!==itemIdx)}};
      })
    }));
  };

  const validateForSubmit=(d:Draft):string|null=>{
    if(d.title.trim().length<3)return "Page title must be at least 3 characters.";
    const curToday=today();
    for(const s of d.sections){
      const f=s.fields;
      const g=str(f.group);
      const list=items(f.items);
      if(str(f.heading).trim().length<3)return `${g}: Heading must be at least 3 characters.`;
      if(["GROWTH","GEOGRAPHY","BREAKDOWN"].includes(g)&&list.length>0&&str(f.source).trim().length<3)return `${g}: Data Source is required when items are added (min 3 characters).`;
      const asOf=str(f.asOfDate);
      if(!asOf||asOf>curToday)return `${g}: As-of date must be today or earlier.`;
      if(g==="BREAKDOWN"&&f.claimsFullBreakdown===true){
        const total=list.reduce((sum,it)=>sum+(typeof it.percentage==="number"?it.percentage:0),0);
        if(Math.abs(total-100)>0.001)return `Impact by Category: Percentages must total 100% (currently ${total}%).`;
      }
      if(g==="HERO"||g==="CTA"){
        const hasLbl=str(f.ctaLabel).trim().length>0;
        const hasPath=str(f.ctaPath).trim().length>0;
        if(hasLbl!==hasPath)return `${g}: Provide both button label and button link, or leave both empty.`;
        if(hasLbl&&str(f.ctaLabel).trim().length<2)return `${g}: Button label must be at least 2 characters.`;
      }
      for(let i=0;i<list.length;i++){
        const it=list[i];
        if(str(it.title).trim().length<2)return `${g} item ${i+1}: Title must be at least 2 characters.`;
        if(g==="STORIES"&&it.consentConfirmed!==true)return `Success Stories item ${i+1}: Please confirm consent before submitting.`;
        if(g==="GEOGRAPHY"&&((it.latitude!==undefined)!==(it.longitude!==undefined))){
          return `Geographical Reach item ${i+1}: Provide both Latitude and Longitude for a map pin, or leave both empty.`;
        }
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
      setError("Please wait for or retry the previous action first.");
      return;
    }
    if(path.endsWith("/submit")){
      const err=validateForSubmit(draft);
      if(err){setError(err);return;}
    }
    void runCommand({path,method,body:{requestKey:crypto.randomUUID(),...body}});
  };

  const handleSaveDraft=()=>{
    if(!canManage)return;
    if(!selected){
      triggerAction("pages","POST",{content:toPayload(draft)});
      return;
    }
    triggerAction(`pages/${selected.pageRef}/draft`,"PUT",{
      content:toPayload(draft),
      expectedVersion:selected.version
    });
  };

  const handleHeroUpload=async(file:File)=>{
    if(!canManage||!selected||selected.status!=="DRAFT"||busy||pending)return;
    const alt=uploadAlt.trim();
    if(!uploadRights||alt.length<3){
      setError("Enter a 3+ character image description and confirm public-use rights.");
      return;
    }
    const allowed=["image/jpeg","image/png","image/webp"];
    if(!allowed.includes(file.type)||file.size<1||file.size>10485760){
      setError("Select a valid JPG, PNG, or WebP image (max 10 MB).");
      return;
    }
    const heroOrder=Math.max(0,groupIndex("HERO"));
    setBusy(true);
    setError("");
    setNotice("");
    try{
      const sha=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await file.arrayBuffer())))
        .map(x=>x.toString(16).padStart(2,"0")).join("");
      const fingerprint=JSON.stringify([selected.pageRef,selected.revisionRef,file.type,file.size,sha,"IMPACT",heroOrder,alt]);
      const old=mediaAttempt.current;
      if(old&&old.fingerprint!==fingerprint){
        throw Error("Previous upload may be pending. Re-select the same file to confirm.");
      }
      const attempt=old??{fingerprint,key:crypto.randomUUID(),uploadRef:null};
      mediaAttempt.current=attempt;
      const attach=(fileRef:string,version:number)=>{
        const placement:Asset={fileRef,version,role:"IMPACT",order:heroOrder,altText:alt};
        setDraft(d=>({...d,assets:[...d.assets.filter(a=>a.role!=="IMPACT"||a.order!==heroOrder),placement]}));
        mediaAttempt.current=null;
        setUploadModalOpen(false);
        setUploadAlt("");
        setUploadRights(false);
        setNotice("Hero image verified and attached to draft. Click Save Draft to keep it.");
      };
      if(attempt.uploadRef){
        const st=await api<{status:string;cleanVerified:boolean;fileRef:string|null;validatedVersion:number|null}>("media/"+encodeURIComponent(attempt.uploadRef));
        if(st.cleanVerified&&st.fileRef&&st.validatedVersion){attach(st.fileRef,st.validatedVersion);return;}
      }
      const started=await api<{status:string;uploadUrl?:string;uploadHeaders?:Record<string,string>;uploadRef:string}>(
        "media/initiate",
        jsonInit({pageRef:selected.pageRef,revisionRef:selected.revisionRef,requestKey:attempt.key,mime:file.type,sizeBytes:file.size,sha256:sha,rightsConfirmed:true})
      );
      if(!started.uploadRef)throw Error("Upload intent was not recorded.");
      attempt.uploadRef=started.uploadRef;
      if(started.status==="VALIDATED"){
        const st=await api<{cleanVerified:boolean;fileRef:string|null;validatedVersion:number|null}>("media/"+encodeURIComponent(started.uploadRef));
        if(st.cleanVerified&&st.fileRef&&st.validatedVersion){attach(st.fileRef,st.validatedVersion);return;}
      }
      if(started.status!=="UPLOAD_READY"||!started.uploadUrl||!started.uploadHeaders)throw Error("Upload URL not ready. Retry with same file.");
      const written=await fetch(started.uploadUrl,{method:"PUT",body:file,headers:started.uploadHeaders,cache:"no-store"});
      if(!written.ok)throw Error("Image transfer failed. Retry with same file.");
      const confirmed=await api<{cleanVerified:boolean;status?:string;fileRef:string|null;validatedVersion:number|null}>("media/"+encodeURIComponent(started.uploadRef)+"/confirm",jsonInit({}));
      if(confirmed.status==="VERIFICATION_UNAVAILABLE"){
        mediaAttempt.current=null;
        throw Error("Security scan service is not configured/active on this server (VERIFICATION_UNAVAILABLE).");
      }
      if(!confirmed.cleanVerified||!confirmed.fileRef||!confirmed.validatedVersion)throw Error("Verification pending. Re-select same file.");
      attach(confirmed.fileRef,confirmed.validatedVersion);
    }catch(e){
      if(mediaAttempt.current&&!mediaAttempt.current.uploadRef){
        mediaAttempt.current=null;
      }
      setError(e instanceof Error?e.message:"Could not upload hero image.");
    }finally{
      setBusy(false);
    }
  };

  const heroSec=getSection("HERO");
  const pillarsSec=getSection("PILLARS");
  const statsSec=getSection("STATS");
  const growthSec=getSection("GROWTH");
  const geoSec=getSection("GEOGRAPHY");
  const breakdownSec=getSection("BREAKDOWN");
  const focusSec=getSection("FOCUS");
  const storiesSec=getSection("STORIES");
  const updatesSec=getSection("UPDATES");
  const ctaSec=getSection("CTA");

  const heroOrder=Math.max(0,groupIndex("HERO"));
  const heroAsset=draft.assets.find(a=>a.role==="IMPACT"&&a.order===heroOrder);
  const heroBundled=selected?.bundledAssets?.find(a=>a.role==="IMPACT"&&a.order===heroOrder);
  const heroPreviewUrl=heroAsset
    ?`/api/cms-image-preview/${heroAsset.fileRef}`
    :heroBundled?`/api/cms-image-preview/release-${heroBundled.key}`:null;

  const statCount=items(statsSec?.fields.items).length;
  const focusCount=items(focusSec?.fields.items).length;
  const storyCount=items(storiesSec?.fields.items).length;
  const updateCount=items(updatesSec?.fields.items).length;
  const mapPinCount=items(geoSec?.fields.items).filter(x=>typeof x.latitude==="number"&&typeof x.longitude==="number").length;

  const isLive=selected?.publicationStatus==="EFFECTIVE";
  const isScheduled=Boolean(selected?.scheduledAt)||selected?.publicationStatus==="SCHEDULED";
  const isSubmitted=selected?.status==="SUBMITTED";
  const isDraft=!selected||selected.status==="DRAFT";
  const editable=canManage&&isDraft;

  const previewPage:PublicCmsPage={
    schemaVersion:1,
    effectiveGeneration:"PRIVATE_DRAFT",
    kind:"IMPACT",
    slug:"our-impact",
    title:draft.title,
    seoTitle:draft.seoTitle,
    seoDescription:draft.seoDescription,
    canonicalPath:"/our-impact",
    lastPublishedAt:"",
    sections:draft.sections,
    assets:[
      ...draft.assets.map(a=>({...a,src:`/api/cms-image-preview/${a.fileRef}`})),
      ...(selected?.bundledAssets??[])
        .filter(b=>!draft.assets.some(a=>a.role===b.role&&a.order===b.order))
        .map(b=>({role:b.role,order:b.order,altText:b.altText,src:`/api/cms-image-preview/release-${b.key}`}))
    ]
  };

  if(loading){
    return <div className={styles.root}>
      <div className={styles.headerCard}>
        <div className={styles.headerLeft}>
          <div className={styles.headerIcon}><FileText size={20}/></div>
          <div>
            <h2 className={styles.headerTitle}>Our Impact Page</h2>
            <p className={styles.headerSubtitle}>Loading latest content from server…</p>
          </div>
        </div>
      </div>
    </div>;
  }

  return <section className={styles.root} aria-label="Our Impact Page Editor">
    {/* Header Card */}
    <header className={styles.headerCard}>
      <div className={styles.headerLeft}>
        <div className={styles.headerIcon} aria-hidden="true">
          <FileText size={20}/>
        </div>
        <div>
          <h2 className={styles.headerTitle}>Our Impact Page</h2>
          <p className={styles.headerSubtitle}>
            Everything on the public Our Impact page. Changes go live for visitors who open the page after you publish.
          </p>
        </div>
      </div>
      <div className={styles.headerActions}>
        <span className={`${styles.statusBadge} ${isLive?styles.statusLive:isSubmitted?styles.statusReview:isDraft?styles.statusDraft:styles.statusHidden}`}>
          {isLive?"Live on Website":isScheduled?"Scheduled":isSubmitted?"Awaiting Publish":selected?"Draft":"New Draft"}
        </span>
        {canPublish&&selected&&(isLive||isScheduled)&&(
          <button type="button" className={`${styles.btn} ${styles.btnDanger}`} disabled={busy} onClick={()=>setShowDisableBox(v=>!v)}>
            <EyeOff size={15}/> Disable Page
          </button>
        )}
        {canPublish&&selected&&isSubmitted&&selected.approvalCaseRef&&!isLive&&(
          <button type="button" className={`${styles.btn} ${styles.btnSuccess}`} disabled={busy||unsaved}
            onClick={()=>triggerAction(`pages/${selected.pageRef}/publish`,"POST",{expectedVersion:selected.version,caseRef:selected.approvalCaseRef})}>
            <Eye size={15}/> Enable &amp; Publish
          </button>
        )}
        <button type="button" className={styles.btn} disabled={busy} onClick={()=>setPreviewOpen(v=>!v)}>
          <Eye size={15}/> {previewOpen?"Back to Editor":"Live Preview"}
        </button>
        {selected&&<button type="button" className={styles.btn} disabled={busy} onClick={()=>void loadDetail(selected.pageRef)} aria-label="Refresh from server">
          <RefreshCw size={15}/>
        </button>}
      </div>
    </header>

    {!!error&&<div className="cg-cms-admin-inline-error" role="alert"><AlertCircle size={16}/> {error}</div>}
    {!!notice&&<p className="cg-cms-notice" role="status" style={{margin:0}}>{notice}</p>}
    {pending&&<div className="cg-cms-notice" role="alert" style={{margin:0,display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}>
      <span>The previous server action is not confirmed. Retry safely before editing further.</span>
      <button type="button" className={styles.btn} disabled={busy} onClick={()=>void runCommand(pending)}>Retry Request</button>
    </div>}

    {showDisableBox&&canPublish&&selected&&(isLive||isScheduled)&&(
      <div className={styles.sectionCard} style={{borderColor:"#FECACA",background:"#FEF2F2"}}>
        <div className={styles.sectionHead}>
          <strong style={{color:"#991B1B",fontSize:"0.9rem"}}>Disable Public Our Impact Page</strong>
          <button type="button" className={styles.trashBtn} onClick={()=>setShowDisableBox(false)} aria-label="Cancel disable"><X size={16}/></button>
        </div>
        <div className={styles.repeatRow} style={{background:"#FFFFFF"}}>
          <label className={styles.field} style={{flex:"1 1 260px"}}>
            <span className={styles.fieldLabel}>Reason for hiding page (min 8 characters)</span>
            <input className={styles.input} value={withdrawReason} onChange={e=>setWithdrawReason(e.target.value)} placeholder="e.g. Updating annual impact figures"/>
          </label>
          <button type="button" className={`${styles.btn} ${styles.btnDanger}`} disabled={busy||withdrawReason.trim().length<8}
            onClick={()=>triggerAction(`pages/${selected.pageRef}/withdraw`,"POST",{expectedVersion:selected.version,reason:withdrawReason})}>
            Confirm Disable
          </button>
        </div>
      </div>
    )}

    {!isDraft&&canManage&&(
      <div className={styles.sectionCard} style={{background:"#EFF6FF",borderColor:"#BFDBFE",flexDirection:"row",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap"}}>
        <div style={{fontSize:"0.83rem",color:"#1E3A8A"}}>
          <strong>Editing locked on current {selected?.status.toLowerCase()} revision.</strong> Start a new draft revision to make changes while keeping the live page unchanged.
        </div>
        <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy}
          onClick={()=>triggerAction(`pages/${selected!.pageRef}/draft`,"PUT",{content:toPayload(draft),expectedVersion:selected!.version})}>
          Start New Draft Revision
        </button>
      </div>
    )}

    {previewOpen?(
      <div className={styles.previewModal}>
        <div className={styles.sectionHead}>
          <span style={{fontSize:"0.84rem",color:"#64748B",fontWeight:600}}>
            Private Preview — matches live /our-impact layout
          </span>
          <div style={{display:"flex",gap:8}}>
            <button type="button" className={`${styles.btn} ${previewDevice==="DESKTOP"?styles.btnPrimary:""}`} onClick={()=>setPreviewDevice("DESKTOP")}>
              <Monitor size={14}/> Desktop
            </button>
            <button type="button" className={`${styles.btn} ${previewDevice==="MOBILE"?styles.btnPrimary:""}`} onClick={()=>setPreviewDevice("MOBILE")}>
              <Smartphone size={14}/> Mobile
            </button>
          </div>
        </div>
        <NgoPreviewFrame device={previewDevice}>
          <CmsPublicPage page={previewPage} privateDraft/>
        </NgoPreviewFrame>
      </div>
    ):(
      <div className={styles.mainGrid}>
        {/* Left Main Editor Column */}
        <div className={styles.leftColumn} inert={busy||!!pending||!editable}>
          {/* 1. Header */}
          <article className={styles.sectionCard}>
            <div className={styles.sectionHead}>
              <div className={styles.sectionTitleWrap}>
                <span className={styles.stepBadge}>1</span>
                <h3 className={styles.sectionTitle}>Header</h3>
                <span className={styles.sectionDesc}>The eyebrow, headline and intro at the top of the page.</span>
              </div>
            </div>
            <div className={styles.heroSplit}>
              <div style={{display:"flex",flexDirection:"column",gap:12}}>
                <div className={styles.fieldsGrid}>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Eyebrow</span>
                    <input className={styles.input} value={str(heroSec?.fields.eyebrow)} placeholder="OUR IMPACT"
                      onChange={e=>setGroupField("HERO","eyebrow",e.target.value)}/>
                  </label>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Heading</span>
                    <input className={styles.input} value={str(heroSec?.fields.heading)} placeholder="Real People. Real Stories."
                      onChange={e=>setGroupField("HERO","heading",e.target.value)}/>
                  </label>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Highlighted words (shown in green)</span>
                    <input className={styles.input} value={str(heroSec?.fields.highlight)} placeholder="Real Change."
                      onChange={e=>setGroupField("HERO","highlight",e.target.value)}/>
                  </label>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Handwritten quote</span>
                    <input className={styles.input} value={str(heroSec?.fields.quote)} placeholder="Optional quote"
                      onChange={e=>setGroupField("HERO","quote",e.target.value)}/>
                  </label>
                </div>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Sub-heading</span>
                  <textarea className={styles.textarea} value={str(heroSec?.fields.intro)}
                    placeholder="Together we are building a healthier, educated and empowered society across communities."
                    onChange={e=>setGroupField("HERO","intro",e.target.value)}/>
                </label>
              </div>
              <div style={{display:"flex",flexDirection:"column",gap:12}}>
                <div className={styles.field}>
                  <span className={styles.fieldLabel}>Hero image</span>
                  <div className={styles.heroMediaBox}>
                    <div className={styles.heroPreviewThumb}>
                      {heroPreviewUrl?(
                        <img src={heroPreviewUrl} alt={heroAsset?.altText??heroBundled?.altText??"Hero image"} className={styles.heroPreviewImg}/>
                      ):(
                        <>
                          <ImageIcon size={22} color="#3B82F6"/>
                          <span>No hero image attached</span>
                        </>
                      )}
                    </div>
                    <div className={styles.heroMediaBtns}>
                      <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} disabled={!editable||!selected}
                        onClick={()=>setUploadModalOpen(true)}>
                        <UploadCloud size={14}/> {heroPreviewUrl?"Replace":"Upload"}
                      </button>
                      {heroPreviewUrl&&<button type="button" className={styles.btn} onClick={()=>setViewImageOpen(true)}>
                        <Eye size={14}/> View
                      </button>}
                      {heroAsset&&<button type="button" className={`${styles.btn} ${styles.btnDanger}`} disabled={!editable}
                        onClick={()=>setDraft(d=>({...d,assets:d.assets.filter(a=>!(a.role==="IMPACT"&&a.order===heroOrder))}))}>
                        <Trash2 size={14}/> Remove
                      </button>}
                    </div>
                  </div>
                </div>
                <div className={styles.fieldsGrid}>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Mobile hero button label</span>
                    <input className={styles.input} value={str(heroSec?.fields.ctaLabel)} placeholder="Watch Our Journey"
                      onChange={e=>setGroupField("HERO","ctaLabel",e.target.value)}/>
                  </label>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Mobile hero button link</span>
                    <select className={styles.select} value={str(heroSec?.fields.ctaPath)}
                      onChange={e=>setGroupField("HERO","ctaPath",e.target.value)}>
                      <option value="">Select destination (optional)</option>
                      {VALID_CTA_PATHS.map(opt=><option key={opt.value} value={opt.value}>{opt.label}</option>)}
                    </select>
                  </label>
                </div>
              </div>
            </div>
          </article>

          {/* 2. Pillars */}
          <article className={styles.sectionCard}>
            <div className={styles.sectionHead}>
              <div className={styles.sectionTitleWrap}>
                <span className={styles.stepBadge}>2</span>
                <h3 className={styles.sectionTitle}>Pillars</h3>
                <span className={styles.sectionDesc}>The Educate / Care / Empower / Serve row under the headline.</span>
              </div>
              <button type="button" className={styles.addBtn} onClick={()=>addGroupItem("PILLARS",{title:"",description:""})}>
                <Plus size={14}/> Add pillar
              </button>
            </div>
            {items(pillarsSec?.fields.items).length===0?(
              <p className={styles.emptyHint}>No pillars added yet. Click &ldquo;+ Add pillar&rdquo; to add one.</p>
            ):(
              items(pillarsSec?.fields.items).map((item,idx)=>(
                <div className={styles.repeatRow} key={idx}>
                  <div className={styles.repeatRowGrid}>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>Pillar title</span>
                      <input className={styles.input} value={str(item.title)} placeholder="e.g. Educate"
                        onChange={e=>updateGroupItem("PILLARS",idx,{title:e.target.value})}/>
                    </label>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>Description</span>
                      <input className={styles.input} value={str(item.description)} placeholder="Short description"
                        onChange={e=>updateGroupItem("PILLARS",idx,{description:e.target.value})}/>
                    </label>
                  </div>
                  <button type="button" className={styles.trashBtn} onClick={()=>removeGroupItem("PILLARS",idx)} aria-label="Remove pillar">
                    <Trash2 size={15}/>
                  </button>
                </div>
              ))
            )}
          </article>

          {/* 3. Stat cards */}
          <article className={styles.sectionCard}>
            <div className={styles.sectionHead}>
              <div className={styles.sectionTitleWrap}>
                <span className={styles.stepBadge}>3</span>
                <h3 className={styles.sectionTitle}>Stat cards</h3>
                <span className={styles.sectionDesc}>The headline numbers shown at the top of the dashboard.</span>
              </div>
              <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
                {editable&&<button type="button" className={styles.btn}
                  onClick={()=>void api<{fields:Record<string,unknown>|null}>("beneficiary-impact-source").then(v=>{
                    if(!v.fields){setError("No verified beneficiary aggregate available yet.");return;}
                    setDraft(d=>({...d,sections:d.sections.map(s=>s.fields.group==="STATS"?{...s,fields:{...s.fields,...v.fields}}:s)}));
                    setNotice("Loaded verified beneficiary statistics into draft.");
                  }).catch(()=>setError("Could not load verified beneficiary impact."))}>
                  <Sparkles size={14}/> Use Verified Stats
                </button>}
                <button type="button" className={styles.addBtn} onClick={()=>addGroupItem("STATS",{title:"",value:0,unit:"+",description:""})}>
                  <Plus size={14}/> Add stat card
                </button>
              </div>
            </div>
            {items(statsSec?.fields.items).length===0?(
              <p className={styles.emptyHint}>No stat cards added yet.</p>
            ):(
              items(statsSec?.fields.items).map((item,idx)=>(
                <div className={styles.repeatRow} key={idx}>
                  <div className={styles.repeatRowGrid}>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>Label</span>
                      <input className={styles.input} value={str(item.title)} placeholder="e.g. Lives Impacted"
                        onChange={e=>updateGroupItem("STATS",idx,{title:e.target.value})}/>
                    </label>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>Number</span>
                      <input type="number" min={0} className={styles.input} value={numOrEmpty(item.value)} placeholder="25680"
                        onChange={e=>updateGroupItem("STATS",idx,{value:e.target.value===""?0:Number(e.target.value)})}/>
                    </label>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>Suffix / Unit</span>
                      <input className={styles.input} value={str(item.unit)} placeholder="+"
                        onChange={e=>updateGroupItem("STATS",idx,{unit:e.target.value})}/>
                    </label>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>Sub-text (optional)</span>
                      <input className={styles.input} value={str(item.description)} placeholder="Across river-belt communities"
                        onChange={e=>updateGroupItem("STATS",idx,{description:e.target.value})}/>
                    </label>
                  </div>
                  <button type="button" className={styles.trashBtn} onClick={()=>removeGroupItem("STATS",idx)} aria-label="Remove stat card">
                    <Trash2 size={15}/>
                  </button>
                </div>
              ))
            )}
          </article>

          {/* 4. Impact growth chart */}
          <article className={styles.sectionCard}>
            <div className={styles.sectionHead}>
              <div className={styles.sectionTitleWrap}>
                <span className={styles.stepBadge}>4</span>
                <h3 className={styles.sectionTitle}>Impact growth chart</h3>
                <span className={styles.sectionDesc}>Bar &amp; trend chart on the left of the middle row.</span>
              </div>
              <button type="button" className={styles.addBtn}
                onClick={()=>{
                  const yr=new Date().getFullYear();
                  addGroupItem("GROWTH",{title:String(yr),year:yr,value:0,description:""});
                }}>
                <Plus size={14}/> Add year
              </button>
            </div>
            <div className={styles.fieldsGrid}>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Title</span>
                <input className={styles.input} value={str(growthSec?.fields.heading)} placeholder="Impact Growth"
                  onChange={e=>setGroupField("GROWTH","heading",e.target.value)}/>
              </label>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Caption</span>
                <input className={styles.input} value={str(growthSec?.fields.intro)} placeholder="A steady journey of trust"
                  onChange={e=>setGroupField("GROWTH","intro",e.target.value)}/>
              </label>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Data Source</span>
                <input className={styles.input} value={str(growthSec?.fields.source)} placeholder="CareGanga Annual Records"
                  onChange={e=>setGroupField("GROWTH","source",e.target.value)}/>
              </label>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>As of Date</span>
                <input type="date" className={styles.input} value={str(growthSec?.fields.asOfDate)}
                  onChange={e=>setGroupField("GROWTH","asOfDate",e.target.value)}/>
              </label>
            </div>
            {items(growthSec?.fields.items).map((item,idx)=>(
              <div className={styles.repeatRow} key={idx}>
                <div className={styles.repeatRowGrid}>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Year</span>
                    <input type="number" min={1900} max={new Date().getFullYear()} className={styles.input} value={numOrEmpty(item.year)}
                      onChange={e=>{
                        const yr=e.target.value===""?new Date().getFullYear():Number(e.target.value);
                        updateGroupItem("GROWTH",idx,{year:yr,title:String(yr)});
                      }}/>
                  </label>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Value</span>
                    <input type="number" min={0} className={styles.input} value={numOrEmpty(item.value)}
                      onChange={e=>updateGroupItem("GROWTH",idx,{value:e.target.value===""?0:Number(e.target.value)})}/>
                  </label>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Label</span>
                    <input className={styles.input} value={str(item.title)} placeholder="e.g. 2026"
                      onChange={e=>updateGroupItem("GROWTH",idx,{title:e.target.value})}/>
                  </label>
                </div>
                <button type="button" className={styles.trashBtn} onClick={()=>removeGroupItem("GROWTH",idx)} aria-label="Remove year">
                  <Trash2 size={15}/>
                </button>
              </div>
            ))}
          </article>

          {/* 5. Geographical reach */}
          <article className={styles.sectionCard}>
            <div className={styles.sectionHead}>
              <div className={styles.sectionTitleWrap}>
                <span className={styles.stepBadge}>5</span>
                <h3 className={styles.sectionTitle}>Geographical reach</h3>
                <span className={styles.sectionDesc}>Map shading, pins and the States / Districts / Villages figures.</span>
              </div>
              <button type="button" className={styles.addBtn}
                onClick={()=>addGroupItem("GEOGRAPHY",{title:"",description:"",level:"HIGH",value:1})}>
                <Plus size={14}/> Add state / pin
              </button>
            </div>
            <div className={styles.fieldsGrid}>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Title</span>
                <input className={styles.input} value={str(geoSec?.fields.heading)} placeholder="Geographical Reach"
                  onChange={e=>setGroupField("GEOGRAPHY","heading",e.target.value)}/>
              </label>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Data Source</span>
                <input className={styles.input} value={str(geoSec?.fields.source)} placeholder="Field Operations"
                  onChange={e=>setGroupField("GEOGRAPHY","source",e.target.value)}/>
              </label>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>As of Date</span>
                <input type="date" className={styles.input} value={str(geoSec?.fields.asOfDate)}
                  onChange={e=>setGroupField("GEOGRAPHY","asOfDate",e.target.value)}/>
              </label>
            </div>
            {items(geoSec?.fields.items).map((item,idx)=>(
              <div className={styles.repeatRow} key={idx}>
                <div className={styles.repeatRowGrid}>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>State / Region / Figure</span>
                    <input className={styles.input} value={str(item.title)} placeholder="e.g. West Bengal or States"
                      onChange={e=>updateGroupItem("GEOGRAPHY",idx,{title:e.target.value})}/>
                  </label>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Level</span>
                    <select className={styles.select} value={str(item.level)||"HIGH"}
                      onChange={e=>updateGroupItem("GEOGRAPHY",idx,{level:e.target.value})}>
                      <option value="HIGH">High Impact</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="EXPANDING">Expanding</option>
                    </select>
                  </label>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Count (optional)</span>
                    <input type="number" min={0} className={styles.input} value={numOrEmpty(item.value)}
                      onChange={e=>updateGroupItem("GEOGRAPHY",idx,{value:e.target.value===""?undefined:Number(e.target.value)})}/>
                  </label>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Latitude (pin)</span>
                    <input type="number" step="any" className={styles.input} value={numOrEmpty(item.latitude)} placeholder="22.57"
                      onChange={e=>{
                        const v=e.target.value===""?undefined:Number(e.target.value);
                        updateGroupItem("GEOGRAPHY",idx,{latitude:v});
                      }}/>
                  </label>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Longitude (pin)</span>
                    <input type="number" step="any" className={styles.input} value={numOrEmpty(item.longitude)} placeholder="88.36"
                      onChange={e=>{
                        const v=e.target.value===""?undefined:Number(e.target.value);
                        updateGroupItem("GEOGRAPHY",idx,{longitude:v});
                      }}/>
                  </label>
                </div>
                <button type="button" className={styles.trashBtn} onClick={()=>removeGroupItem("GEOGRAPHY",idx)} aria-label="Remove location">
                  <Trash2 size={15}/>
                </button>
              </div>
            ))}
          </article>

          {/* 6. Impact by category */}
          <article className={styles.sectionCard}>
            <div className={styles.sectionHead}>
              <div className={styles.sectionTitleWrap}>
                <span className={styles.stepBadge}>6</span>
                <h3 className={styles.sectionTitle}>Impact by category</h3>
                <span className={styles.sectionDesc}>The donut chart on the right of the middle row.</span>
              </div>
              <button type="button" className={styles.addBtn} onClick={()=>addGroupItem("BREAKDOWN",{title:"",percentage:0,description:""})}>
                <Plus size={14}/> Add category
              </button>
            </div>
            <div className={styles.fieldsGrid}>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Title</span>
                <input className={styles.input} value={str(breakdownSec?.fields.heading)} placeholder="Impact by Category"
                  onChange={e=>setGroupField("BREAKDOWN","heading",e.target.value)}/>
              </label>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Data Source</span>
                <input className={styles.input} value={str(breakdownSec?.fields.source)} placeholder="Program Reports"
                  onChange={e=>setGroupField("BREAKDOWN","source",e.target.value)}/>
              </label>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>As of Date</span>
                <input type="date" className={styles.input} value={str(breakdownSec?.fields.asOfDate)}
                  onChange={e=>setGroupField("BREAKDOWN","asOfDate",e.target.value)}/>
              </label>
            </div>
            <label className={styles.checkboxRow}>
              <input type="checkbox" checked={breakdownSec?.fields.claimsFullBreakdown===true}
                onChange={e=>setGroupField("BREAKDOWN","claimsFullBreakdown",e.target.checked)}/>
              Complete 100% breakdown (category percentages must total 100%)
            </label>
            {items(breakdownSec?.fields.items).map((item,idx)=>(
              <div className={styles.repeatRow} key={idx}>
                <span className={styles.colorSwatch} style={{background:BREAKDOWN_COLORS[idx%BREAKDOWN_COLORS.length]}} aria-hidden="true"/>
                <div className={styles.repeatRowGrid}>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Category Label</span>
                    <input className={styles.input} value={str(item.title)} placeholder="e.g. Healthcare"
                      onChange={e=>updateGroupItem("BREAKDOWN",idx,{title:e.target.value})}/>
                  </label>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Percent (%)</span>
                    <input type="number" min={0} max={100} className={styles.input} value={numOrEmpty(item.percentage)}
                      onChange={e=>updateGroupItem("BREAKDOWN",idx,{percentage:e.target.value===""?0:Number(e.target.value)})}/>
                  </label>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Notes (optional)</span>
                    <input className={styles.input} value={str(item.description)} placeholder="Brief context"
                      onChange={e=>updateGroupItem("BREAKDOWN",idx,{description:e.target.value})}/>
                  </label>
                </div>
                <button type="button" className={styles.trashBtn} onClick={()=>removeGroupItem("BREAKDOWN",idx)} aria-label="Remove category">
                  <Trash2 size={15}/>
                </button>
              </div>
            ))}
          </article>

          {/* 7 & 8. Key impact areas + Success stories side-by-side */}
          <div className={styles.twoColRow}>
            <article className={styles.sectionCard}>
              <div className={styles.sectionHead}>
                <div className={styles.sectionTitleWrap}>
                  <span className={styles.stepBadge}>7</span>
                  <h3 className={styles.sectionTitle}>Key impact areas</h3>
                  <span className={styles.sectionDesc}>The four cards at the bottom left.</span>
                </div>
                <button type="button" className={styles.addBtn} onClick={()=>addGroupItem("FOCUS",{title:"",description:""})}>
                  <Plus size={14}/> Add impact area
                </button>
              </div>
              {items(focusSec?.fields.items).length===0?(
                <p className={styles.emptyHint}>No impact areas added yet.</p>
              ):(
                items(focusSec?.fields.items).map((item,idx)=>(
                  <div className={styles.repeatRow} key={idx}>
                    <div className={styles.repeatRowGrid}>
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>Area Title</span>
                        <input className={styles.input} value={str(item.title)} placeholder="e.g. Maternal Healthcare"
                          onChange={e=>updateGroupItem("FOCUS",idx,{title:e.target.value})}/>
                      </label>
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>Description</span>
                        <input className={styles.input} value={str(item.description)} placeholder="Summary"
                          onChange={e=>updateGroupItem("FOCUS",idx,{description:e.target.value})}/>
                      </label>
                    </div>
                    <button type="button" className={styles.trashBtn} onClick={()=>removeGroupItem("FOCUS",idx)} aria-label="Remove impact area">
                      <Trash2 size={15}/>
                    </button>
                  </div>
                ))
              )}
            </article>

            <article className={styles.sectionCard}>
              <div className={styles.sectionHead}>
                <div className={styles.sectionTitleWrap}>
                  <span className={styles.stepBadge}>8</span>
                  <h3 className={styles.sectionTitle}>Success stories</h3>
                  <span className={styles.sectionDesc}>Shown in the carousel at the bottom middle.</span>
                </div>
                <button type="button" className={styles.addBtn} onClick={()=>addGroupItem("STORIES",{title:"",description:"",consentConfirmed:false})}>
                  <Plus size={14}/> Add story
                </button>
              </div>
              {items(storiesSec?.fields.items).length===0?(
                <p className={styles.emptyHint}>No success stories added yet.</p>
              ):(
                items(storiesSec?.fields.items).map((item,idx)=>(
                  <div className={styles.repeatRow} key={idx}>
                    <div className={styles.repeatRowGrid}>
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>Story Title / Name</span>
                        <input className={styles.input} value={str(item.title)} placeholder="e.g. Asha's Recovery"
                          onChange={e=>updateGroupItem("STORIES",idx,{title:e.target.value})}/>
                      </label>
                      <label className={styles.field}>
                        <span className={styles.fieldLabel}>Story Summary</span>
                        <input className={styles.input} value={str(item.description)} placeholder="Short story"
                          onChange={e=>updateGroupItem("STORIES",idx,{description:e.target.value})}/>
                      </label>
                      <label className={styles.checkboxRow} style={{gridColumn:"1 / -1"}}>
                        <input type="checkbox" checked={item.consentConfirmed===true}
                          onChange={e=>updateGroupItem("STORIES",idx,{consentConfirmed:e.target.checked})}/>
                        Informed public-sharing consent confirmed
                      </label>
                    </div>
                    <button type="button" className={styles.trashBtn} onClick={()=>removeGroupItem("STORIES",idx)} aria-label="Remove story">
                      <Trash2 size={15}/>
                    </button>
                  </div>
                ))
              )}
            </article>
          </div>

          {/* 9. Latest updates */}
          <article className={styles.sectionCard}>
            <div className={styles.sectionHead}>
              <div className={styles.sectionTitleWrap}>
                <span className={styles.stepBadge}>9</span>
                <h3 className={styles.sectionTitle}>Latest updates</h3>
                <span className={styles.sectionDesc}>The news list at the bottom right.</span>
              </div>
              <button type="button" className={styles.addBtn} onClick={()=>addGroupItem("UPDATES",{title:"",description:""})}>
                <Plus size={14}/> Add update
              </button>
            </div>
            {items(updatesSec?.fields.items).length===0?(
              <p className={styles.emptyHint}>No updates added yet.</p>
            ):(
              items(updatesSec?.fields.items).map((item,idx)=>(
                <div className={styles.repeatRow} key={idx}>
                  <div className={styles.repeatRowGrid}>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>Update Headline</span>
                      <input className={styles.input} value={str(item.title)} placeholder="e.g. Mobile Health Camp in Nadia"
                        onChange={e=>updateGroupItem("UPDATES",idx,{title:e.target.value})}/>
                    </label>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>Details</span>
                      <input className={styles.input} value={str(item.description)} placeholder="Brief summary"
                        onChange={e=>updateGroupItem("UPDATES",idx,{description:e.target.value})}/>
                    </label>
                  </div>
                  <button type="button" className={styles.trashBtn} onClick={()=>removeGroupItem("UPDATES",idx)} aria-label="Remove update">
                    <Trash2 size={15}/>
                  </button>
                </div>
              ))
            )}
          </article>

          {/* 10. Call to action */}
          <article className={styles.sectionCard}>
            <div className={styles.sectionHead}>
              <div className={styles.sectionTitleWrap}>
                <span className={styles.stepBadge}>10</span>
                <h3 className={styles.sectionTitle}>Call to action</h3>
                <span className={styles.sectionDesc}>The donate band across the bottom of the page.</span>
              </div>
              <button type="button" className={styles.addBtn} onClick={()=>addGroupItem("CTA",{title:"",description:""})}>
                <Plus size={14}/> Add badge
              </button>
            </div>
            <div className={styles.fieldsGrid}>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Title</span>
                <input className={styles.input} value={str(ctaSec?.fields.heading)} placeholder="Be a Part of Our Impact"
                  onChange={e=>setGroupField("CTA","heading",e.target.value)}/>
              </label>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Subtitle</span>
                <input className={styles.input} value={str(ctaSec?.fields.intro)} placeholder="Your support can change lives"
                  onChange={e=>setGroupField("CTA","intro",e.target.value)}/>
              </label>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Button label</span>
                <input className={styles.input} value={str(ctaSec?.fields.ctaLabel)} placeholder="Donate Now"
                  onChange={e=>setGroupField("CTA","ctaLabel",e.target.value)}/>
              </label>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Button link</span>
                <select className={styles.select} value={str(ctaSec?.fields.ctaPath)}
                  onChange={e=>setGroupField("CTA","ctaPath",e.target.value)}>
                  <option value="">Select destination (optional)</option>
                  {VALID_CTA_PATHS.map(opt=><option key={opt.value} value={opt.value}>{opt.label}</option>)}
                </select>
              </label>
            </div>
            {items(ctaSec?.fields.items).map((item,idx)=>(
              <div className={styles.repeatRow} key={idx}>
                <div className={styles.repeatRowGrid}>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Trust Badge Title</span>
                    <input className={styles.input} value={str(item.title)} placeholder="e.g. Secure Donation"
                      onChange={e=>updateGroupItem("CTA",idx,{title:e.target.value})}/>
                  </label>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Badge Subtitle</span>
                    <input className={styles.input} value={str(item.description)} placeholder="e.g. 100% Safe & Secure"
                      onChange={e=>updateGroupItem("CTA",idx,{description:e.target.value})}/>
                  </label>
                </div>
                <button type="button" className={styles.trashBtn} onClick={()=>removeGroupItem("CTA",idx)} aria-label="Remove badge">
                  <Trash2 size={15}/>
                </button>
              </div>
            ))}
          </article>
        </div>

        {/* Right Sticky Page Facts Sidebar */}
        <aside className={styles.factsSidebar} aria-label="Page Facts">
          <div className={styles.factsCard}>
            <h3 className={styles.factsHeader}>
              <BarChart3 size={17} color="#2563EB" aria-hidden="true"/> Page Facts
            </h3>
            <dl className={styles.factsList}>
              <div className={styles.factsRow}>
                <dt className={styles.factsTerm}>STAT CARDS</dt>
                <dd className={styles.factsVal}>{statCount}</dd>
              </div>
              <div className={styles.factsRow}>
                <dt className={styles.factsTerm}>KEY IMPACT AREAS</dt>
                <dd className={styles.factsVal}>{focusCount}</dd>
              </div>
              <div className={styles.factsRow}>
                <dt className={styles.factsTerm}>SUCCESS STORIES</dt>
                <dd className={styles.factsVal}>{storyCount}</dd>
              </div>
              <div className={styles.factsRow}>
                <dt className={styles.factsTerm}>LATEST UPDATES</dt>
                <dd className={styles.factsVal}>{updateCount}</dd>
              </div>
              <div className={styles.factsRow}>
                <dt className={styles.factsTerm}>MAP PINS</dt>
                <dd className={styles.factsVal}>{mapPinCount}</dd>
              </div>
            </dl>
            <hr className={styles.factsDivider}/>
            <p className={styles.lastPubLabel}>PUBLICATION STATUS</p>
            <p className={styles.lastPubValue}>
              {isLive?"Live on /our-impact":isScheduled?"Scheduled":selected?selected.publicationStatus.replaceAll("_"," "):"Not published yet"}
            </p>
          </div>

          <div className={styles.factsCard}>
            <button type="button" className={styles.btn} style={{width:"100%",justifyContent:"space-between"}}
              onClick={()=>setShowSeoSettings(v=>!v)}>
              <span>Page Title &amp; SEO</span>
              <span>{showSeoSettings?"−":"+"}</span>
            </button>
            {showSeoSettings&&(
              <div style={{display:"flex",flexDirection:"column",gap:10,marginTop:12}} inert={!editable}>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Page Title</span>
                  <input className={styles.input} value={draft.title} onChange={e=>setDraft(d=>({...d,title:e.target.value}))}/>
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>SEO Title</span>
                  <input className={styles.input} value={draft.seoTitle} onChange={e=>setDraft(d=>({...d,seoTitle:e.target.value}))}/>
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>SEO Description</span>
                  <textarea className={styles.textarea} value={draft.seoDescription} onChange={e=>setDraft(d=>({...d,seoDescription:e.target.value}))}/>
                </label>
              </div>
            )}
          </div>
        </aside>
      </div>
    )}

    {/* Bottom Sticky Save Bar */}
    <footer className={styles.stickyBar}>
      <div className={`${styles.saveStatePill} ${unsaved?styles.saveStateDirty:styles.saveStateClean}`}>
        {unsaved?(
          <><AlertCircle size={16}/> Unsaved changes in draft</>
        ):(
          <><CheckCircle2 size={16}/> All changes saved</>
        )}
      </div>
      <div className={styles.stickyActions}>
        {editable&&unsaved&&(
          <button type="button" className={styles.btn} disabled={busy}
            onClick={()=>{setDraft(baseline.current);setError("");setNotice("Unsaved edits reset.");}}>
            <RotateCcw size={14}/> Reset
          </button>
        )}
        {editable&&(
          <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy} onClick={handleSaveDraft}>
            <Save size={14}/> {selected?"Save Draft":"Create Draft"}
          </button>
        )}
        {editable&&selected&&(
          <button type="button" className={styles.btn} disabled={busy||unsaved}
            title={unsaved?"Save draft before submitting for review":"Submit draft for approval"}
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

    {/* Hero Image Upload Modal */}
    {uploadModalOpen&&(
      <div className={styles.uploadModalBackdrop} role="dialog" aria-modal="true" aria-label="Upload Hero Image">
        <div className={styles.uploadModalCard}>
          <div className={styles.sectionHead}>
            <h3 className={styles.sectionTitle}>Upload Hero Image</h3>
            <button type="button" className={styles.trashBtn} onClick={()=>setUploadModalOpen(false)} aria-label="Close"><X size={16}/></button>
          </div>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Image description (alt text, min 3 chars)</span>
            <input className={styles.input} value={uploadAlt} onChange={e=>setUploadAlt(e.target.value)} placeholder="e.g. CareGanga community healthcare camp"/>
          </label>
          <label className={styles.checkboxRow}>
            <input type="checkbox" checked={uploadRights} onChange={e=>setUploadRights(e.target.checked)}/>
            The Foundation owns the public-use rights for this image
          </label>
          <label className={`${styles.btn} ${uploadRights&&uploadAlt.trim().length>=3?styles.btnPrimary:""}`}
            style={{opacity:uploadRights&&uploadAlt.trim().length>=3?1:0.55,cursor:uploadRights&&uploadAlt.trim().length>=3?"pointer":"not-allowed"}}>
            <UploadCloud size={15}/> {busy?"Uploading…":"Choose Image (JPG, PNG, WebP)"}
            <input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={busy||!uploadRights||uploadAlt.trim().length<3}
              onChange={e=>{const f=e.target.files?.[0];e.currentTarget.value="";if(f)void handleHeroUpload(f);}}/>
          </label>
        </div>
      </div>
    )}

    {/* Hero Image View Modal */}
    {viewImageOpen&&heroPreviewUrl&&(
      <div className={styles.uploadModalBackdrop} role="dialog" aria-modal="true" aria-label="Hero Image Preview" onClick={()=>setViewImageOpen(false)}>
        <div className={styles.uploadModalCard} style={{maxWidth:680}} onClick={e=>e.stopPropagation()}>
          <div className={styles.sectionHead}>
            <h3 className={styles.sectionTitle}>Hero Image</h3>
            <button type="button" className={styles.trashBtn} onClick={()=>setViewImageOpen(false)} aria-label="Close"><X size={16}/></button>
          </div>
          <img src={heroPreviewUrl} alt={heroAsset?.altText??"Hero image"} style={{width:"100%",maxHeight:"70vh",objectFit:"contain",borderRadius:10}}/>
        </div>
      </div>
    )}
  </section>;
}
