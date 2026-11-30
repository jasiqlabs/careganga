"use client";
import {useCallback,useEffect,useMemo,useState} from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  GripVertical,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Monitor,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Send,
  Smartphone,
  Tablet,
  Trash2,
  UploadCloud,
  X
} from "lucide-react";
import {CustomDropdown} from "../../shared/custom-dropdown";
import {useCmsPageList} from "./cms-admin-workspace";
import styles from "./cms-hero-editor.module.css";

type Section={kind:string;order:number;fields:Record<string,unknown>};
type Asset={fileRef:string;version:number;role:string;altText:string;order:number};
type BundledAsset={key:string;role:string;order:number;altText:string};
type Detail={
  pageRef:string;
  kind:string;
  slug:string;
  version:number;
  revisionRef:string;
  status:string;
  approvalCaseRef:string|null;
  title:string;
  seoTitle:string;
  seoDescription:string;
  canonicalPath:string;
  sections:Section[];
  assets:Asset[];
  bundledAssets?:BundledAsset[];
  navigation:{loginDesired:boolean;memberJoinDesired:boolean;volunteerJoinDesired:boolean}|null;
  publicationStatus:string;
};

type Slide={
  heading:string;
  subtitle:string;
  description:string;
  eyebrow:string;
  tags:string;
  visible:boolean;
  textOnly?:boolean;
  headingFont:"SERIF"|"SANS";
  headingWeight:"REGULAR"|"BOLD";
  headingSize:"STANDARD"|"LARGE";
  headingColor:string;
  subtitleColor:string;
  primaryLabel:string;
  primaryPath:string;
  secondaryLabel:string;
  secondaryPath:string;
};

type EditorTab="BASIC"|"IMAGES"|"BUTTONS"|"PREVIEW";
type PreviewDevice="DESKTOP"|"TABLET"|"MOBILE";

const CTA_ROUTES=[
  {value:"",label:"No Link"},
  {value:"/",label:"Home (/)"},
  {value:"/our-work",label:"Our Work (/our-work)"},
  {value:"/upcoming-projects",label:"Upcoming Projects (/upcoming-projects)"},
  {value:"/about",label:"About (/about)"},
  {value:"/our-impact",label:"Our Impact (/our-impact)"},
  {value:"/healthcare",label:"Healthcare (/healthcare)"},
  {value:"/ngo-information",label:"NGO Information (/ngo-information)"},
  {value:"/gallery",label:"Gallery (/gallery)"},
  {value:"/videos",label:"Videos (/videos)"},
  {value:"/publications",label:"Publications (/publications)"},
  {value:"/collaboration",label:"Collaboration (/collaboration)"},
  {value:"/contact",label:"Contact (/contact)"}
];

const str=(v:unknown)=>typeof v==="string"?v:"";
const blankSlide=():Slide=>({
  heading:"",
  subtitle:"",
  description:"",
  eyebrow:"",
  tags:"",
  visible:true,
  headingFont:"SERIF",
  headingWeight:"BOLD",
  headingSize:"LARGE",
  headingColor:"#FFE34A",
  subtitleColor:"#8CF442",
  primaryLabel:"Explore Now",
  primaryPath:"/our-work",
  secondaryLabel:"Our Projects",
  secondaryPath:"/upcoming-projects"
});

function parseSlides(sections:Section[]):Slide[]{
  return sections
    .filter(s=>s.kind==="HERO")
    .sort((a,b)=>a.order-b.order)
    .map(s=>({
      heading:str(s.fields.heading),
      subtitle:str(s.fields.subtitle),
      description:str(s.fields.description),
      eyebrow:str(s.fields.eyebrow),
      tags:Array.isArray(s.fields.tags)?s.fields.tags.filter((x):x is string=>typeof x==="string").join(", "):"",
      visible:s.fields.visible!==false,
      textOnly:s.fields.textOnly===true,
      headingFont:s.fields.headingFont==="SANS"?"SANS":"SERIF",
      headingWeight:s.fields.headingWeight==="REGULAR"?"REGULAR":"BOLD",
      headingSize:s.fields.headingSize==="STANDARD"?"STANDARD":"LARGE",
      headingColor:str(s.fields.headingColor)||"#FFE34A",
      subtitleColor:str(s.fields.subtitleColor)||"#8CF442",
      primaryLabel:str(s.fields.primaryLabel),
      primaryPath:str(s.fields.primaryPath),
      secondaryLabel:str(s.fields.secondaryLabel),
      secondaryPath:str(s.fields.secondaryPath)
    }));
}

async function api<T>(path:string,init?:RequestInit):Promise<T>{
  const res=await fetch("/api/cms/"+path,{cache:"no-store",...init});
  if(!res.ok){
    const data:unknown=await res.json().catch(()=>null);
    const msg=data&&typeof data==="object"&&"message" in data&&typeof data.message==="string"
      ?data.message:"Could not complete Hero Banners operation.";
    throw Error(msg);
  }
  return res.json() as Promise<T>;
}

export function CmsHeroBannersEditor({canManage,canPublish}:{canManage:boolean;canPublish:boolean}){
  const {pages,refresh,error:listError}=useCmsPageList();
  const homeSummary=useMemo(()=>pages.find(p=>p.kind==="HOME"),[pages]);

  const [detail,setDetail]=useState<Detail|null>(null);
  const [slides,setSlides]=useState<Slide[]>([]);
  const [assets,setAssets]=useState<Asset[]>([]);
  const [editingIndex,setEditingIndex]=useState<number|null>(0); // null = Adding new banner
  const [form,setForm]=useState<Slide>(blankSlide);
  const [formOrder,setFormOrder]=useState<string>("0");
  const [tab,setTab]=useState<EditorTab>("BASIC");
  const [tabPreviewDevice,setTabPreviewDevice]=useState<"DESKTOP"|"MOBILE">("DESKTOP");
  const [modalSlideIdx,setModalSlideIdx]=useState<number|null>(null);
  const [modalDevice,setModalDevice]=useState<PreviewDevice>("DESKTOP");
  const [overlayHex,setOverlayHex]=useState("#0F172A");
  const [overlayOpacity,setOverlayOpacity]=useState(55);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");

  const loadDetail=useCallback(async(pageRef:string)=>{
    setLoading(true);setError("");
    try{
      const d=await api<Detail>("pages/"+pageRef);
      const parsed=parseSlides(d.sections);
      setDetail(d);
      setSlides(parsed);
      setAssets(d.assets);
      if(parsed.length>0){
        setEditingIndex(0);
        setForm(parsed[0]);
        setFormOrder("1");
      }else{
        setEditingIndex(null);
        setForm(blankSlide());
        setFormOrder("1");
      }
    }catch(e){
      setError(e instanceof Error?e.message:"Could not load Hero Banners.");
    }finally{
      setLoading(false);
    }
  },[]);

  useEffect(()=>{
    if(homeSummary?.pageRef){
      void loadDetail(homeSummary.pageRef);
    }else if(!listError&&pages.length>=0){
      const t=setTimeout(()=>setLoading(false),350);
      return ()=>clearTimeout(t);
    }
  },[homeSummary?.pageRef,listError,pages.length,loadDetail]);

  const isDraft=!detail||detail.status==="DRAFT";
  const isSubmitted=detail?.status==="SUBMITTED";
  const isLive=detail?.publicationStatus==="EFFECTIVE";
  const editable=canManage&&!busy;

  const getSlideImage=(idx:number,role:"HERO"|"MOBILE_HERO"):string|null=>{
    const uploaded=assets.find(a=>a.role===role&&a.order===idx);
    if(uploaded)return `/api/cms-image-preview/${encodeURIComponent(uploaded.fileRef)}`;
    const bundled=detail?.bundledAssets?.find(b=>b.role===role&&b.order===idx);
    if(bundled)return `/api/cms-image-preview/release-${encodeURIComponent(bundled.key)}`;
    return null;
  };

  const saveHomeDraft=async(nextSlides:Slide[],nextAssets:Asset[],msg:string)=>{
    if(!detail)return;
    setBusy(true);setError("");setNotice("");
    try{
      const otherSections=detail.sections.filter(s=>s.kind!=="HERO");
      const heroSections:Section[]=nextSlides.map((sl,idx)=>{
        const fields:Record<string,unknown>={
          heading:sl.heading,
          subtitle:sl.subtitle,
          description:sl.description,
          eyebrow:sl.eyebrow,
          visible:sl.visible,
          ...(sl.textOnly?{textOnly:true}:{}),
          headingFont:sl.headingFont,
          headingWeight:sl.headingWeight,
          headingSize:sl.headingSize,
          headingColor:sl.headingColor,
          subtitleColor:sl.subtitleColor,
          tags:sl.tags.split(",").map(x=>x.trim()).filter(Boolean).slice(0,4)
        };
        if(sl.primaryLabel.trim())fields.primaryLabel=sl.primaryLabel;
        if(sl.primaryPath.trim())fields.primaryPath=sl.primaryPath;
        if(sl.secondaryLabel.trim())fields.secondaryLabel=sl.secondaryLabel;
        if(sl.secondaryPath.trim())fields.secondaryPath=sl.secondaryPath;
        return {kind:"HERO",order:idx,fields};
      });
      const payload={
        expectedVersion:detail.version,
        requestKey:crypto.randomUUID(),
        content:{
          kind:"HOME",
          slug:detail.slug||"home",
          title:detail.title||"CareGanga Foundation",
          seoTitle:detail.seoTitle||detail.title||"CareGanga Foundation",
          seoDescription:detail.seoDescription||"",
          canonicalPath:"/",
          ...(detail.navigation?{navigation:detail.navigation}:{}),
          sections:[...heroSections,...otherSections],
          assets:nextAssets.map(a=>({
            fileRef:a.fileRef,
            version:a.version,
            role:a.role,
            altText:a.altText,
            order:a.order
          }))
        }
      };
      const res=await api<{confirmed:boolean}>(
        `pages/${detail.pageRef}/draft`,
        {method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}
      );
      if(!res.confirmed)throw Error("Server did not confirm the save.");
      setNotice(msg);
      await refresh();
      await loadDetail(detail.pageRef);
    }catch(e){
      setError(e instanceof Error?e.message:"Could not save Hero Banners.");
    }finally{
      setBusy(false);
    }
  };

  const handleSaveBanner=async()=>{
    if(!editable)return;
    if(form.heading.trim().length<3){setError("Title must be at least 3 characters.");return;}
    if(form.subtitle.trim().length<2){setError("Tagline is required.");return;}
    if(form.description.trim().length<5){setError("Description is required.");return;}
    if(Boolean(form.primaryLabel.trim())!==Boolean(form.primaryPath.trim())){setError("Primary Button: Provide both Label and Target Link, or leave both empty.");return;}
    if(Boolean(form.secondaryLabel.trim())!==Boolean(form.secondaryPath.trim())){setError("Secondary Button: Select a Target Link for \"Our Projects\" / button label, or clear both.");return;}

    const nextSlides=[...slides];
    let nextAssets=[...assets];
    let targetIdx:number;

    if(editingIndex!==null){
      nextSlides[editingIndex]=form;
      targetIdx=editingIndex;
    }else{
      if(nextSlides.length>=6){setError("Maximum 6 Hero Banners supported.");return;}
      nextSlides.push(form);
      targetIdx=nextSlides.length-1;
    }

    const reqOrder=Math.max(0,(Number.parseInt(formOrder||"1",10)||1)-1);
    const clamped=Math.min(reqOrder,nextSlides.length-1);
    if(targetIdx!==clamped){
      const [moved]=nextSlides.splice(targetIdx,1);
      nextSlides.splice(clamped,0,moved);
      const remap=(old:number)=>{
        if(old===targetIdx)return clamped;
        if(targetIdx<clamped&&old>targetIdx&&old<=clamped)return old-1;
        if(targetIdx>clamped&&old>=clamped&&old<targetIdx)return old+1;
        return old;
      };
      nextAssets=nextAssets.map(a=>(a.role==="HERO"||a.role==="MOBILE_HERO")?{...a,order:remap(a.order)}:a);
      targetIdx=clamped;
    }

    await saveHomeDraft(nextSlides,nextAssets,editingIndex!==null?"Banner updated in draft.":"New banner added to draft.");
    setEditingIndex(targetIdx);
  };

  const handleMoveSlide=async(idx:number,delta:-1|1)=>{
    const target=idx+delta;
    if(!editable||target<0||target>=slides.length)return;
    const nextSlides=[...slides];
    [nextSlides[idx],nextSlides[target]]=[nextSlides[target],nextSlides[idx]];
    const nextAssets=assets.map(a=>{
      if(a.role!=="HERO"&&a.role!=="MOBILE_HERO")return a;
      if(a.order===idx)return {...a,order:target};
      if(a.order===target)return {...a,order:idx};
      return a;
    });
    await saveHomeDraft(nextSlides,nextAssets,"Banner order updated.");
  };

  const handleDuplicate=async(idx:number)=>{
    if(!editable||slides.length>=6)return;
    const copy:Slide={...slides[idx],heading:`${slides[idx].heading} (Copy)`};
    const nextSlides=[...slides.slice(0,idx+1),copy,...slides.slice(idx+1)];
    const nextAssets=assets.map(a=>(a.role==="HERO"||a.role==="MOBILE_HERO")&&a.order>idx?{...a,order:a.order+1}:a);
    await saveHomeDraft(nextSlides,nextAssets,"Banner duplicated.");
  };

  const handleDelete=async(idx:number)=>{
    if(!editable||slides.length<=1){setError("At least 1 Hero Banner is required.");return;}
    const nextSlides=slides.filter((_,i)=>i!==idx);
    const nextAssets=assets
      .filter(a=>!["HERO","MOBILE_HERO"].includes(a.role)||a.order!==idx)
      .map(a=>["HERO","MOBILE_HERO"].includes(a.role)&&a.order>idx?{...a,order:a.order-1}:a);
    await saveHomeDraft(nextSlides,nextAssets,"Banner deleted.");
  };

  const handleUploadImage=async(file:File,role:"HERO"|"MOBILE_HERO",slideIdx:number)=>{
    if(!detail||!editable)return;
    const allowed=["image/jpeg","image/png","image/webp"];
    if(!allowed.includes(file.type)||file.size<1||file.size>10485760){
      setError("Please select a JPG, PNG, or WebP image under 10 MB.");
      return;
    }
    setBusy(true);setError("");setNotice("");
    try{
      let activeDetail=detail;
      if(activeDetail.status!=="DRAFT"){
        const otherSections=activeDetail.sections.filter(s=>s.kind!=="HERO");
        const heroSections:Section[]=slides.map((sl,idx)=>{
          const fields:Record<string,unknown>={
            heading:sl.heading,subtitle:sl.subtitle,description:sl.description,eyebrow:sl.eyebrow,visible:sl.visible,
            ...(sl.textOnly?{textOnly:true}:{}),headingFont:sl.headingFont,headingWeight:sl.headingWeight,
            headingSize:sl.headingSize,headingColor:sl.headingColor,subtitleColor:sl.subtitleColor,
            tags:sl.tags.split(",").map(x=>x.trim()).filter(Boolean).slice(0,4)
          };
          if(sl.primaryLabel.trim())fields.primaryLabel=sl.primaryLabel;
          if(sl.primaryPath.trim())fields.primaryPath=sl.primaryPath;
          if(sl.secondaryLabel.trim())fields.secondaryLabel=sl.secondaryLabel;
          if(sl.secondaryPath.trim())fields.secondaryPath=sl.secondaryPath;
          return {kind:"HERO",order:idx,fields};
        });
        await api<{confirmed:boolean}>(`pages/${activeDetail.pageRef}/draft`,{
          method:"PUT",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify({
            expectedVersion:activeDetail.version,
            requestKey:crypto.randomUUID(),
            content:{
              kind:"HOME",slug:activeDetail.slug||"home",title:activeDetail.title||"CareGanga Foundation",
              seoTitle:activeDetail.seoTitle||activeDetail.title||"CareGanga Foundation",
              seoDescription:activeDetail.seoDescription||"",canonicalPath:"/",
              ...(activeDetail.navigation?{navigation:activeDetail.navigation}:{}),
              sections:[...heroSections,...otherSections],
              assets:assets.map(a=>({fileRef:a.fileRef,version:a.version,role:a.role,altText:a.altText,order:a.order}))
            }
          })
        });
        activeDetail=await api<Detail>(`pages/${activeDetail.pageRef}`);
        setDetail(activeDetail);
      }
      const sha=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await file.arrayBuffer())))
        .map(b=>b.toString(16).padStart(2,"0")).join("");
      const started=await api<{status:string;uploadUrl?:string;uploadHeaders?:Record<string,string>;uploadRef:string}>(
        "media/initiate",
        {
          method:"POST",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify({
            pageRef:activeDetail.pageRef,
            revisionRef:activeDetail.revisionRef,
            requestKey:crypto.randomUUID(),
            mime:file.type,
            sizeBytes:file.size,
            sha256:sha,
            rightsConfirmed:true
          })
        }
      );
      let fileRef:string|null=null;
      let version:number|null=null;
      if(started.status==="VALIDATED"){
        const st=await api<{cleanVerified:boolean;fileRef:string|null;validatedVersion:number|null}>("media/"+encodeURIComponent(started.uploadRef));
        fileRef=st.fileRef;version=st.validatedVersion;
      }else if(started.uploadUrl){
        const put=await fetch(started.uploadUrl,{method:"PUT",headers:{"Content-Type":file.type,...(started.uploadHeaders??{})},body:file});
        if(!put.ok)throw Error("Image transfer failed.");
        const conf=await api<{cleanVerified:boolean;status?:string;fileRef:string|null;validatedVersion:number|null}>(
          "media/"+encodeURIComponent(started.uploadRef)+"/confirm",
          {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({requestKey:crypto.randomUUID()})}
        );
        if(conf.status==="VERIFICATION_UNAVAILABLE"){
          throw Error("Security scan service is not configured/active on this server (VERIFICATION_UNAVAILABLE).");
        }
        fileRef=conf.fileRef;version=conf.validatedVersion;
      }
      if(!fileRef||!version)throw Error("Image verification did not complete.");
      const nextAssets=[
        ...assets.filter(a=>a.role!==role||a.order!==slideIdx),
        {fileRef,version,role,altText:form.heading||`Banner ${slideIdx+1}`,order:slideIdx}
      ];
      setAssets(nextAssets);
      setNotice(`${role==="MOBILE_HERO"?"Mobile":"Desktop"} banner image verified & attached. Click Save Banner to keep.`);
    }catch(e){
      setError(e instanceof Error?e.message:"Could not upload banner image.");
    }finally{
      setBusy(false);
    }
  };

  const handleSubmitOrPublish=async(action:"submit"|"publish")=>{
    if(!detail||busy)return;
    setBusy(true);setError("");setNotice("");
    try{
      const body=action==="submit"
        ?{requestKey:crypto.randomUUID(),expectedVersion:detail.version}
        :{requestKey:crypto.randomUUID(),expectedVersion:detail.version,caseRef:detail.approvalCaseRef};
      const res=await api<{confirmed:boolean}>(`pages/${detail.pageRef}/${action}`,{
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)
      });
      if(!res.confirmed)throw Error("Operation not confirmed.");
      setNotice(action==="submit"?"Submitted for review.":"Hero Banners published live to /.");
      await refresh();
      await loadDetail(detail.pageRef);
    }catch(e){
      setError(e instanceof Error?e.message:`Could not ${action}.`);
    }finally{
      setBusy(false);
    }
  };

  const activeSlideIndex=editingIndex??slides.length;
  const formDesktopImg=editingIndex!==null?getSlideImage(editingIndex,"HERO"):null;
  const formMobileImg=editingIndex!==null?getSlideImage(editingIndex,"MOBILE_HERO"):null;
  const modalSlide=modalSlideIdx!==null?slides[modalSlideIdx]??null:null;
  const publishedCount=slides.filter(s=>s.visible).length;
  const hiddenCount=slides.length-publishedCount;
  const mobileImgCount=slides.filter((_,idx)=>Boolean(getSlideImage(idx,"MOBILE_HERO"))).length;

  return <section className={styles.root} aria-label="Hero Banners">
    {/* Top Header Bar matching reference */}
    <header className={styles.topBar}>
      <div className={styles.topLeft}>
        <div>
          <p style={{margin:"0 0 4px",fontSize:"0.75rem",color:"#64748B",fontWeight:600}}>
            Dashboard &rsaquo; Website CMS &rsaquo; <strong style={{color:"#0F172A"}}>Hero Banners</strong>
          </p>
          <h1 className={styles.topTitle}>Hero Banners</h1>
          <p className={styles.topSub}>Manage the homepage hero banners. Customize title, tagline, description, button text, colors, fonts and links. Active banners appear in slider on the website.</p>
        </div>
      </div>
      <div className={styles.topActions}>
        {detail&&(
          <span className={`${styles.statusBadge} ${isLive?styles.statusLive:isSubmitted?styles.statusReview:styles.statusDraft}`}>
            {isLive?"Live on /":isSubmitted?"Pending Review":"Draft"} · v{detail.version}
          </span>
        )}
        <a href="/" target="_blank" rel="noreferrer" className={styles.btn} style={{textDecoration:"none"}}>
          <ExternalLink size={14}/> View Site
        </a>
        {detail&&(
          <button type="button" className={styles.btn} disabled={busy} onClick={()=>void loadDetail(detail.pageRef)}>
            <RefreshCw size={14}/> Refresh
          </button>
        )}
        {editable&&detail&&isDraft&&(
          <button type="button" className={styles.btn} disabled={busy} onClick={()=>void handleSubmitOrPublish("submit")}>
            <Send size={14}/> Submit
          </button>
        )}
        {canPublish&&isSubmitted&&detail?.approvalCaseRef&&(
          <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy} onClick={()=>void handleSubmitOrPublish("publish")}>
            <CheckCircle2 size={14}/> Publish Live
          </button>
        )}
        {editable&&(
          <button type="button" className={`${styles.btn} ${styles.btnGreen}`} disabled={slides.length>=6}
            onClick={()=>{setEditingIndex(null);setForm(blankSlide());setFormOrder(String(slides.length+1));setTab("BASIC");}}>
            <Plus size={15}/> Add New Banner
          </button>
        )}
      </div>
    </header>

    {/* 4 Dynamic KPI Stat Cards */}
    <div className={styles.kpiGrid}>
      <div className={styles.kpiCard}>
        <span className={styles.kpiIcon} style={{background:"#EFF6FF",color:"#2563EB"}}><Layers size={18}/></span>
        <div><p className={styles.kpiLabel}>Total Banners</p><p className={styles.kpiVal}>{slides.length}</p></div>
      </div>
      <div className={styles.kpiCard}>
        <span className={styles.kpiIcon} style={{background:"#ECFDF5",color:"#16A34A"}}><Globe size={18}/></span>
        <div><p className={styles.kpiLabel}>Published</p><p className={styles.kpiVal}>{publishedCount}</p></div>
      </div>
      <div className={styles.kpiCard}>
        <span className={styles.kpiIcon} style={{background:"#FFFBEB",color:"#D97706"}}><EyeOff size={18}/></span>
        <div><p className={styles.kpiLabel}>Hidden</p><p className={styles.kpiVal}>{hiddenCount}</p></div>
      </div>
      <div className={styles.kpiCard}>
        <span className={styles.kpiIcon} style={{background:"#FAF5FF",color:"#7C3AED"}}><Smartphone size={18}/></span>
        <div><p className={styles.kpiLabel}>With Mobile Image</p><p className={styles.kpiVal}>{mobileImgCount}</p></div>
      </div>
    </div>

    {error&&<div className={styles.bannerError} role="alert"><AlertCircle size={16}/> {error}</div>}
    {notice&&<div className={styles.bannerSuccess} role="status"><CheckCircle2 size={16}/> {notice}</div>}

    {loading?(
      <div className={styles.editorPanel} style={{alignItems:"center",padding:40}}>
        <RefreshCw size={22}/>
        <p className={styles.panelSub}>Loading Hero Banners...</p>
      </div>
    ):(
      <div className={styles.splitGrid}>
        {/* Left Column — Banner List Cards */}
        <div className={styles.listCol}>
          {slides.map((sl,idx)=>{
            const thumb=getSlideImage(idx,"HERO");
            const hasMobile=Boolean(getSlideImage(idx,"MOBILE_HERO"));
            const tagList=sl.tags.split(",").map(x=>x.trim()).filter(Boolean);
            const isSelected=editingIndex===idx;
            return <article className={`${styles.bannerCard} ${isSelected?styles.bannerCardActive:""}`} key={idx}>
              {/* Reorder Column */}
              <div className={styles.reorderCol}>
                <GripVertical size={15} color="#94A3B8"/>
                <button type="button" className={styles.miniIconBtn} disabled={!editable||idx===0}
                  onClick={()=>void handleMoveSlide(idx,-1)} aria-label="Move banner up">
                  <ArrowUp size={13}/>
                </button>
                <button type="button" className={styles.miniIconBtn} disabled={!editable||idx===slides.length-1}
                  onClick={()=>void handleMoveSlide(idx,1)} aria-label="Move banner down">
                  <ArrowDown size={13}/>
                </button>
              </div>

              {/* Thumbnail Preview */}
              <div className={styles.thumbBox}>
                {thumb&&<img src={thumb} alt={sl.heading||`Banner ${idx+1}`} className={styles.thumbImg}/>}
                <div className={styles.thumbOverlay}/>
                <div className={styles.thumbTopPills}>
                  <span className={styles.thumbBrandPill}>Careganga</span>
                  {hasMobile&&<span className={styles.thumbMobilePill}>Mobile</span>}
                </div>
                <div className={styles.thumbContent}>
                  <p className={styles.thumbTitle} style={{color:sl.headingColor}}>{sl.heading||"Untitled Banner"}</p>
                  {tagList.length>0&&(
                    <div className={styles.thumbTags}>
                      {tagList.slice(0,3).map((t,ti)=><span key={ti} className={styles.thumbTag}>{t}</span>)}
                    </div>
                  )}
                </div>
              </div>

              {/* Info Column */}
              <div className={styles.infoCol}>
                <div className={styles.infoHead}>
                  <span className={styles.orderNum}>#{idx+1}</span>
                  <span className={`${styles.pubPill} ${sl.visible?"":styles.draftPill}`}>
                    {sl.visible?(isLive?"● Published":"● Active"):"● Hidden"}
                  </span>
                </div>
                <div className={styles.metaRow}><span className={styles.metaKey}>Title</span><span className={styles.metaVal}>{sl.heading||"—"}</span></div>
                <div className={styles.metaRow}><span className={styles.metaKey}>Tagline</span><span className={styles.metaVal}>{sl.subtitle||"—"}</span></div>
                <div className={styles.metaRow}><span className={styles.metaKey}>Description</span><span className={styles.metaDesc}>{sl.description||"—"}</span></div>
                <div className={styles.cardBtnsRow}>
                  {sl.primaryLabel&&<span className={styles.btnPreviewGreen}>{sl.primaryLabel}</span>}
                  {sl.secondaryLabel&&<span className={styles.btnPreviewOutline}>{sl.secondaryLabel}</span>}
                </div>
                <div className={styles.linksLine}>
                  {sl.primaryPath&&<span>Link 1: {sl.primaryPath}</span>}
                  {sl.secondaryPath&&<span>Link 2: {sl.secondaryPath}</span>}
                </div>
              </div>

              {/* Right Card Actions */}
              <div className={styles.actionsCol}>
                <button type="button" role="switch" aria-checked={sl.visible} disabled={!editable}
                  className={styles.switchBtn}
                  onClick={()=>{
                    const next=slides.map((s,i)=>i===idx?{...s,visible:!s.visible}:s);
                    void saveHomeDraft(next,assets,`Banner #${idx+1} ${sl.visible?"hidden":"shown"} on website.`);
                  }}
                  title={sl.visible?"Hide from website":"Show on website"}>
                  <span className={`${styles.switchTrack} ${sl.visible?styles.switchTrackOn:""}`}>
                    <span className={`${styles.switchThumb} ${sl.visible?styles.switchThumbOn:""}`}/>
                  </span>
                </button>
                <button type="button" className={styles.miniIconBtn} aria-label="Edit banner"
                  onClick={()=>{setEditingIndex(idx);setForm(sl);setFormOrder(String(idx+1));setTab("BASIC");}}>
                  <Pencil size={13}/>
                </button>
                <button type="button" className={styles.miniIconBtn} aria-label="Full screen preview"
                  onClick={()=>{setModalSlideIdx(idx);setModalDevice("DESKTOP");}}>
                  <Eye size={13}/>
                </button>
                {editable&&(
                  <button type="button" className={styles.miniIconBtn} disabled={slides.length>=6}
                    aria-label="Duplicate banner" onClick={()=>void handleDuplicate(idx)}>
                    <Copy size={13}/>
                  </button>
                )}
                {editable&&(
                  <button type="button" className={styles.miniIconBtn} style={{color:"#DC2626"}}
                    aria-label="Delete banner" onClick={()=>void handleDelete(idx)}>
                    <Trash2 size={13}/>
                  </button>
                )}
              </div>
            </article>;
          })}
        </div>

        {/* Right Column — Inline Add/Edit Banner Panel (4 Tabs) */}
        <aside className={styles.editorPanel} aria-label="Banner Editor">
          <div className={styles.panelHead}>
            <div>
              <h2 className={styles.panelTitle}>
                {editingIndex!==null?`Edit Banner #${editingIndex+1}`:"Add New Hero Banner"}
              </h2>
              <p className={styles.panelSub}>Configure visual style, typography, links and buttons.</p>
            </div>
            {editingIndex===null&&slides.length>0&&(
              <button type="button" className={styles.miniIconBtn} aria-label="Cancel new banner"
                onClick={()=>{setEditingIndex(0);setForm(slides[0]);setFormOrder("1");}}>
                <X size={14}/>
              </button>
            )}
          </div>

          <div className={styles.tabsRow} role="tablist">
            {(["BASIC","IMAGES","BUTTONS","PREVIEW"] as const).map(tKey=>(
              <button key={tKey} type="button" role="tab" aria-selected={tab===tKey}
                className={`${styles.tabBtn} ${tab===tKey?styles.tabBtnActive:""}`}
                onClick={()=>setTab(tKey)}>
                {tKey==="BASIC"?"Basic Information":tKey==="IMAGES"?"Images":tKey==="BUTTONS"?"Button Settings":"Preview"}
              </button>
            ))}
          </div>

          {tab==="BASIC"&&(
            <>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between"}}>
                <span className={styles.fieldLabel}>Banner Preview (Live Style)</span>
                <button type="button" className={styles.btn} style={{minHeight:28,padding:"2px 10px",fontSize:"0.74rem"}}
                  onClick={()=>{if(editingIndex!==null){setModalSlideIdx(editingIndex);setModalDevice("DESKTOP");}}}>
                  <Maximize2 size={12}/> Full Screen
                </button>
              </div>
              <div className={styles.liveBannerBox}>
                {formDesktopImg&&<img src={formDesktopImg} alt="Banner Preview" className={styles.thumbImg}/>}
                <div className={styles.thumbOverlay} style={{background:`linear-gradient(180deg, rgba(15,23,42,0.2) 0%, ${overlayHex}${Math.round((overlayOpacity/100)*255).toString(16).padStart(2,"0")} 100%)`}}/>
                <div className={styles.thumbTopPills}>
                  <span className={styles.thumbBrandPill}>Careganga</span>
                  <span className={styles.thumbBrandPill}>Slide #{activeSlideIndex+1}</span>
                </div>
                <div className={styles.thumbContent}>
                  <p className={styles.liveBannerTitle} style={{
                    fontFamily:form.headingFont==="SERIF"?"Georgia, serif":"inherit",
                    fontWeight:form.headingWeight==="BOLD"?800:500,
                    fontSize:form.headingSize==="LARGE"?"1.2rem":"0.98rem",
                    color:form.headingColor
                  }}>{form.heading||"New Careganga Campaign"}</p>
                  <p className={styles.liveBannerTagline} style={{color:form.subtitleColor,fontSize:"0.8rem"}}>
                    {form.subtitle||"Inspire · Support · Transform"}
                  </p>
                  <p className={styles.liveBannerDesc}>{form.description||"Banner description preview."}</p>
                  <div className={styles.cardBtnsRow}>
                    {form.primaryLabel&&<span className={styles.btnPreviewGreen}>{form.primaryLabel}</span>}
                    {form.secondaryLabel&&<span className={styles.btnPreviewOutline}>{form.secondaryLabel}</span>}
                  </div>
                </div>
              </div>

              <label className={styles.field}>
                <span className={styles.fieldLabel}>Title *</span>
                <input className={styles.input} value={form.heading} disabled={!editable}
                  onChange={e=>setForm(f=>({...f,heading:e.target.value}))}/>
              </label>
              <div className={styles.styleGrid}>
                <CustomDropdown label="Font" value={form.headingFont} disabled={!editable}
                  onChange={val=>setForm(f=>({...f,headingFont:val==="SANS"?"SANS":"SERIF"}))}
                  options={[{value:"SERIF",label:"Serif (Georgia)"},{value:"SANS",label:"Sans (Poppins)"}]}/>
                <CustomDropdown label="Weight" value={form.headingWeight} disabled={!editable}
                  onChange={val=>setForm(f=>({...f,headingWeight:val==="REGULAR"?"REGULAR":"BOLD"}))}
                  options={[{value:"BOLD",label:"Bold"},{value:"REGULAR",label:"Regular"}]}/>
                <CustomDropdown label="Size" value={form.headingSize} disabled={!editable}
                  onChange={val=>setForm(f=>({...f,headingSize:val==="STANDARD"?"STANDARD":"LARGE"}))}
                  options={[{value:"LARGE",label:"Large"},{value:"STANDARD",label:"Standard"}]}/>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Title Color</span>
                  <div className={styles.colorRow}>
                    <input type="color" className={styles.colorSwatch} value={form.headingColor} disabled={!editable}
                      onChange={e=>setForm(f=>({...f,headingColor:e.target.value}))}/>
                    <span style={{fontSize:"0.74rem",fontFamily:"monospace"}}>{form.headingColor}</span>
                  </div>
                </label>
              </div>

              <label className={styles.field}>
                <span className={styles.fieldLabel}>Tagline *</span>
                <input className={styles.input} value={form.subtitle} disabled={!editable}
                  onChange={e=>setForm(f=>({...f,subtitle:e.target.value}))}/>
              </label>
              <div className={styles.twoCol}>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Tagline Color</span>
                  <div className={styles.colorRow}>
                    <input type="color" className={styles.colorSwatch} value={form.subtitleColor} disabled={!editable}
                      onChange={e=>setForm(f=>({...f,subtitleColor:e.target.value}))}/>
                    <span style={{fontSize:"0.74rem",fontFamily:"monospace"}}>{form.subtitleColor}</span>
                  </div>
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Eyebrow</span>
                  <input className={styles.input} value={form.eyebrow} disabled={!editable}
                    onChange={e=>setForm(f=>({...f,eyebrow:e.target.value}))}/>
                </label>
              </div>

              <label className={styles.field}>
                <span className={styles.fieldLabel}>Description *</span>
                <textarea className={styles.textarea} value={form.description} disabled={!editable}
                  onChange={e=>setForm(f=>({...f,description:e.target.value}))}/>
              </label>

              <label className={styles.field}>
                <span className={styles.fieldLabel}>Tags (comma-separated, max 4)</span>
                <input className={styles.input} value={form.tags} disabled={!editable}
                  placeholder="Health, Education, Community"
                  onChange={e=>setForm(f=>({...f,tags:e.target.value}))}/>
              </label>

              <div className={styles.twoCol}>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Overlay Color</span>
                  <div className={styles.colorRow}>
                    <input type="color" className={styles.colorSwatch} value={overlayHex}
                      onChange={e=>setOverlayHex(e.target.value)}/>
                    <span style={{fontSize:"0.74rem",fontFamily:"monospace"}}>{overlayHex}</span>
                  </div>
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Darkness Opacity ({overlayOpacity}%)</span>
                  <input type="range" min={10} max={90} value={overlayOpacity}
                    onChange={e=>setOverlayOpacity(Number(e.target.value))}/>
                </label>
              </div>

              <div className={styles.twoCol}>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Order</span>
                  <input type="number" min={1} max={6} className={styles.input} value={formOrder} disabled={!editable}
                    onChange={e=>setFormOrder(e.target.value)}/>
                </label>
                <div className={styles.field}>
                  <span className={styles.fieldLabel}>Show on Website</span>
                  <button type="button" role="switch" aria-checked={form.visible} disabled={!editable}
                    className={styles.switchBtn} style={{marginTop:6}}
                    onClick={()=>setForm(f=>({...f,visible:!f.visible}))}>
                    <span className={`${styles.switchTrack} ${form.visible?styles.switchTrackOn:""}`}>
                      <span className={`${styles.switchThumb} ${form.visible?styles.switchThumbOn:""}`}/>
                    </span>
                    <span style={{fontSize:"0.8rem",fontWeight:700}}>{form.visible?"Published / Visible":"Hidden"}</span>
                  </button>
                </div>
              </div>
            </>
          )}

          {tab==="IMAGES"&&(
            <>
              <div className={styles.field}>
                <span className={styles.fieldLabel}>Desktop Banner Image</span>
                <div className={styles.dropBox}>
                  {formDesktopImg&&<img src={formDesktopImg} alt="Desktop Banner" style={{width:"100%",maxHeight:150,objectFit:"cover",borderRadius:8}}/>}
                  {editable&&editingIndex!==null?(
                    <label style={{cursor:"pointer",display:"flex",flexDirection:"column",alignItems:"center",gap:4}}>
                      <UploadCloud size={20} color="#2563EB"/>
                      <span style={{fontSize:"0.78rem",fontWeight:700,color:"#2563EB"}}>
                        {formDesktopImg?"Click to change desktop image":"Click to upload desktop image"}
                      </span>
                      <input type="file" hidden accept="image/jpeg,image/png,image/webp"
                        onChange={e=>{const f=e.target.files?.[0];e.currentTarget.value="";if(f)void handleUploadImage(f,"HERO",editingIndex);}}/>
                    </label>
                  ):editingIndex===null?(
                    <span className={styles.panelSub}>Save the new banner first, then upload its desktop/mobile images.</span>
                  ):null}
                </div>
              </div>

              <div className={styles.field}>
                <span className={styles.fieldLabel}>Mobile Banner Image (Optional — Portrait)</span>
                <div className={`${styles.dropBox} ${styles.dropBoxPurple}`}>
                  {formMobileImg&&<img src={formMobileImg} alt="Mobile Banner" style={{width:"100%",maxHeight:150,objectFit:"contain",borderRadius:8}}/>}
                  {editable&&editingIndex!==null?(
                    <label style={{cursor:"pointer",display:"flex",flexDirection:"column",alignItems:"center",gap:4}}>
                      <Smartphone size={20} color="#7C3AED"/>
                      <span style={{fontSize:"0.78rem",fontWeight:700,color:"#7C3AED"}}>
                        {formMobileImg?"Replace portrait mobile version":"Add portrait mobile version"}
                      </span>
                      <span style={{fontSize:"0.7rem",color:"#64748B"}}>If unset, desktop image is auto-cropped</span>
                      <input type="file" hidden accept="image/jpeg,image/png,image/webp"
                        onChange={e=>{const f=e.target.files?.[0];e.currentTarget.value="";if(f)void handleUploadImage(f,"MOBILE_HERO",editingIndex);}}/>
                    </label>
                  ):editingIndex===null?(
                    <span className={styles.panelSub}>Save banner first to attach portrait mobile image.</span>
                  ):null}
                </div>
              </div>

              {detail?.bundledAssets&&detail.bundledAssets.length>0&&(
                <div className={styles.field}>
                  <span className={styles.fieldLabel}>Approved Release Illustrations</span>
                  <div className={styles.twoCol}>
                    {detail.bundledAssets.filter(b=>b.role==="HERO").map(b=>(
                      <div key={b.key} style={{border:"1px solid #E2E8F0",borderRadius:10,padding:8,display:"flex",alignItems:"center",gap:8}}>
                        <img src={`/api/cms-image-preview/release-${encodeURIComponent(b.key)}`} alt={b.altText}
                          style={{width:44,height:32,objectFit:"cover",borderRadius:6}}/>
                        <span style={{fontSize:"0.74rem",fontWeight:600,color:"#0F172A"}}>{b.altText||b.key}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {tab==="BUTTONS"&&(
            <>
              <div className={styles.panelSub}>Configure Primary (Button 1) and Secondary (Button 2) labels and target routes.</div>
              <p className={styles.fieldLabel} style={{margin:"4px 0 0"}}>Primary Button (Button 1)</p>
              <div className={styles.twoCol}>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Label</span>
                  <input className={styles.input} value={form.primaryLabel} disabled={!editable}
                    onChange={e=>setForm(f=>({...f,primaryLabel:e.target.value}))}/>
                </label>
                <CustomDropdown label="Target Link" value={form.primaryPath} disabled={!editable}
                  onChange={val=>setForm(f=>({...f,primaryPath:val}))} options={CTA_ROUTES}/>
              </div>
              <p className={styles.fieldLabel} style={{margin:"6px 0 0"}}>Secondary Button (Button 2)</p>
              <div className={styles.twoCol}>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Label</span>
                  <input className={styles.input} value={form.secondaryLabel} disabled={!editable}
                    onChange={e=>setForm(f=>({...f,secondaryLabel:e.target.value}))}/>
                </label>
                <CustomDropdown label="Target Link" value={form.secondaryPath} disabled={!editable}
                  onChange={val=>setForm(f=>({...f,secondaryPath:val}))} options={CTA_ROUTES}/>
              </div>
            </>
          )}

          {tab==="PREVIEW"&&(
            <>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between"}}>
                <span className={styles.fieldLabel}>Responsive Slider Preview</span>
                <div style={{display:"flex",gap:6}}>
                  <button type="button" className={`${styles.btn} ${tabPreviewDevice==="DESKTOP"?styles.btnPrimary:""}`}
                    style={{minHeight:30,padding:"4px 10px"}} onClick={()=>setTabPreviewDevice("DESKTOP")}>
                    <Monitor size={13}/> Desktop
                  </button>
                  <button type="button" className={`${styles.btn} ${tabPreviewDevice==="MOBILE"?styles.btnPrimary:""}`}
                    style={{minHeight:30,padding:"4px 10px"}} onClick={()=>setTabPreviewDevice("MOBILE")}>
                    <Smartphone size={13}/> Mobile
                  </button>
                </div>
              </div>
              <div style={{display:"flex",justifyContent:"center"}}>
                <div className={styles.liveBannerBox} style={{maxWidth:tabPreviewDevice==="MOBILE"?320:"100%",aspectRatio:tabPreviewDevice==="MOBILE"?"4 / 5":"16 / 9"}}>
                  {(tabPreviewDevice==="MOBILE"?(formMobileImg||formDesktopImg):formDesktopImg)&&(
                    <img src={(tabPreviewDevice==="MOBILE"?(formMobileImg||formDesktopImg):formDesktopImg)!} alt="Responsive Preview" className={styles.thumbImg}/>
                  )}
                  <div className={styles.thumbOverlay}/>
                  <div className={styles.thumbTopPills}>
                    <span className={styles.thumbBrandPill}>Careganga</span>
                  </div>
                  <div className={styles.thumbContent}>
                    <p className={styles.liveBannerTitle} style={{
                      fontFamily:form.headingFont==="SERIF"?"Georgia, serif":"inherit",
                      fontWeight:form.headingWeight==="BOLD"?800:500,
                      fontSize:form.headingSize==="LARGE"?"1.15rem":"0.95rem",
                      color:form.headingColor
                    }}>{form.heading||"New Careganga Campaign"}</p>
                    <p className={styles.liveBannerTagline} style={{color:form.subtitleColor,fontSize:"0.78rem"}}>{form.subtitle}</p>
                    <p className={styles.liveBannerDesc}>{form.description}</p>
                    <div className={styles.cardBtnsRow}>
                      {form.primaryLabel&&<span className={styles.btnPreviewGreen}>{form.primaryLabel}</span>}
                      {form.secondaryLabel&&<span className={styles.btnPreviewOutline}>{form.secondaryLabel}</span>}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {editable&&(
            <div className={styles.panelFoot}>
              <button type="button" className={styles.btn} disabled={busy}
                onClick={()=>{
                  if(editingIndex!==null&&slides[editingIndex]){setForm(slides[editingIndex]);setFormOrder(String(editingIndex+1));}
                  else{setForm(blankSlide());}
                }}>
                Cancel
              </button>
              <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} disabled={busy} onClick={()=>void handleSaveBanner()}>
                <Save size={14}/> Save Banner
              </button>
            </div>
          )}
        </aside>
      </div>
    )}

    {/* Full-Screen Preview Modal */}
    {modalSlide&&modalSlideIdx!==null&&(
      <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-label="Banner Full Screen Preview">
        <div className={styles.modalCard}>
          <div className={styles.modalHead}>
            <strong style={{fontSize:"0.98rem",color:"#0F172A"}}>
              Banner #{modalSlideIdx+1}: {modalSlide.heading||"Untitled Banner"}
            </strong>
            <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
              <button type="button" className={`${styles.btn} ${modalDevice==="DESKTOP"?styles.btnPrimary:""}`}
                onClick={()=>setModalDevice("DESKTOP")}><Monitor size={14}/> Desktop</button>
              <button type="button" className={`${styles.btn} ${modalDevice==="TABLET"?styles.btnPrimary:""}`}
                onClick={()=>setModalDevice("TABLET")}><Tablet size={14}/> Tablet</button>
              <button type="button" className={`${styles.btn} ${modalDevice==="MOBILE"?styles.btnPrimary:""}`}
                onClick={()=>setModalDevice("MOBILE")}><Smartphone size={14}/> Mobile</button>
              <button type="button" className={`${styles.btn} ${styles.btnDanger}`} onClick={()=>setModalSlideIdx(null)}>
                <X size={14}/> Close
              </button>
            </div>
          </div>
          <div className={styles.modalBody}>
            <div className={styles.liveBannerBox} style={{
              width:"100%",
              maxWidth:modalDevice==="MOBILE"?375:modalDevice==="TABLET"?680:900,
              aspectRatio:modalDevice==="MOBILE"?"4 / 5":"16 / 9"
            }}>
              {(modalDevice==="MOBILE"?(getSlideImage(modalSlideIdx,"MOBILE_HERO")||getSlideImage(modalSlideIdx,"HERO")):getSlideImage(modalSlideIdx,"HERO"))&&(
                <img src={(modalDevice==="MOBILE"?(getSlideImage(modalSlideIdx,"MOBILE_HERO")||getSlideImage(modalSlideIdx,"HERO")):getSlideImage(modalSlideIdx,"HERO"))!} alt={modalSlide.heading} className={styles.thumbImg}/>
              )}
              <div className={styles.thumbOverlay}/>
              <div className={styles.thumbTopPills}>
                <span className={styles.thumbBrandPill}>Careganga</span>
                <span className={styles.thumbBrandPill}>Slide #{modalSlideIdx+1}</span>
              </div>
              <div className={styles.thumbContent}>
                <p className={styles.liveBannerTitle} style={{
                  fontFamily:modalSlide.headingFont==="SERIF"?"Georgia, serif":"inherit",
                  fontWeight:modalSlide.headingWeight==="BOLD"?800:500,
                  fontSize:modalSlide.headingSize==="LARGE"?"1.6rem":"1.2rem",
                  color:modalSlide.headingColor
                }}>{modalSlide.heading}</p>
                <p className={styles.liveBannerTagline} style={{color:modalSlide.subtitleColor,fontSize:"0.95rem"}}>{modalSlide.subtitle}</p>
                <p className={styles.liveBannerDesc} style={{fontSize:"0.86rem"}}>{modalSlide.description}</p>
                <div className={styles.cardBtnsRow}>
                  {modalSlide.primaryLabel&&<span className={styles.btnPreviewGreen}>{modalSlide.primaryLabel}</span>}
                  {modalSlide.secondaryLabel&&<span className={styles.btnPreviewOutline}>{modalSlide.secondaryLabel}</span>}
                </div>
              </div>
            </div>
          </div>
          <div className={styles.modalFoot}>
            <div className={styles.linksLine}>
              {modalSlide.primaryPath&&<span>Primary Link: <strong>{modalSlide.primaryPath}</strong></span>}
              {modalSlide.secondaryPath&&<span>Secondary Link: <strong>{modalSlide.secondaryPath}</strong></span>}
            </div>
            <button type="button" className={`${styles.btn} ${styles.btnPrimary}`}
              onClick={()=>{setEditingIndex(modalSlideIdx);setForm(modalSlide);setFormOrder(String(modalSlideIdx+1));setModalSlideIdx(null);}}>
              <Pencil size={14}/> Edit This Banner
            </button>
          </div>
        </div>
      </div>
    )}
  </section>;
}
