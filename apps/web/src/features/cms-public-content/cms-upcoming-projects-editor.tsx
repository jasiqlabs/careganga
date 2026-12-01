"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {
  Calendar,
  Edit3,
  Eye,
  EyeOff,
  FolderKanban,
  Globe,
  Plus,
  Tag,
  Trash2,
  Upload,
  X
} from "lucide-react";
import {CustomDropdown} from "../../shared/custom-dropdown";
import {useCmsPageList} from "./cms-admin-workspace";
import styles from "./cms-upcoming-projects-editor.module.css";

type ProjectSource={
  sourceRef:string;
  slug:string;
  title:string;
  category:string;
  summary:string;
  area:string;
  launch:string|null;
  status:"ACTIVE"|"PLANNED";
  coverSrc:string|null;
};

type ProjectItem={
  ref:string;
  code:string;
  version?:number;
  ownerRef?:string;
  title:string;
  category:string;
  summary:string;
  description:string;
  status:string;
  priority?:string;
  state:string|null;
  branch:string|null;
};

type Section={kind:string;order:number;fields:Record<string,unknown>};
type Asset={fileRef:string;version:number;role:string;altText:string;order:number};
type PageDetail={
  pageRef:string;
  kind:string;
  slug:string;
  version:number;
  revisionRef:string;
  status:string;
  publicationStatus:string;
  title:string;
  seoTitle:string;
  seoDescription:string;
  canonicalPath:string;
  sections:Section[];
  assets:Asset[];
};

type EditorTab="BASIC"|"IMAGES"|"SETTINGS"|"PREVIEW";

type ProjectForm={
  sourceRef:string|null;
  projectRef:string|null;
  projectVersion:number;
  title:string;
  titleFont:string;
  titleWeight:string;
  titleSize:string;
  titleColor:string;
  titleBold:boolean;
  titleItalic:boolean;
  titleUnderline:boolean;
  category:string;
  state:string;
  district:string;
  block:string;
  expectedStartDate:string;
  targetAmount:string;
  description:string;
  descFont:string;
  descWeight:string;
  descSize:string;
  descColor:string;
  tagline:string;
  projectStatus:"Published"|"Draft"|"Hidden";
  desktopPreviewUrl:string;
  mobilePreviewUrl:string;
  pendingFile:File|null;
};

const CATEGORIES=[
  "Healthcare",
  "Community Development",
  "Education",
  "Livelihood",
  "Social Welfare",
  "Environment"
] as const;

const STATES=["West Bengal","Bihar","Uttar Pradesh","Jharkhand"] as const;
const DISTRICTS:Record<string,string[]>={
  "West Bengal":["Murshidabad","Nadia","Malda","Kolkata"],
  Bihar:["Patna","Madhubani","Jamui","Bhagalpur"],
  "Uttar Pradesh":["Varanasi","Prayagraj","Lucknow"],
  Jharkhand:["Ranchi","Dhanbad"]
};
const BLOCKS:Record<string,string[]>={
  Murshidabad:["Berhampore","Bhagwangola","Jiaganj"],
  Patna:["Patna Sadar","Danapur","Phulwari Sharif"],
  Madhubani:["Madhubani","Jhanjharpur"],
  Jamui:["Jamui","Jhajha"]
};

const TODAY=()=>new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"});

function fmtMonthYear(iso:string|null):string{
  if(!iso)return "Jan 2026";
  const d=new Date(iso+"T00:00:00Z");
  if(!Number.isFinite(d.getTime()))return iso;
  return d.toLocaleDateString("en-US",{month:"short",year:"numeric",timeZone:"UTC"});
}

async function cmsApi<T>(path:string,init?:RequestInit):Promise<T>{
  const res=await fetch("/api/cms/"+path,{cache:"no-store",...init});
  const data=await res.json().catch(()=>null);
  if(!res.ok){
    const msg=data&&typeof data==="object"&&"message" in data&&typeof data.message==="string"
      ?data.message:"Could not complete project CMS request.";
    throw Error(msg);
  }
  return data as T;
}

export function CmsUpcomingProjectsEditor({
  canManage,
  canPublish
}:{
  canManage:boolean;
  canPublish:boolean;
}){
  const {pages,refresh}=useCmsPageList();
  const [sources,setSources]=useState<ProjectSource[]>([]);
  const [projectsList,setProjectsList]=useState<ProjectItem[]>([]);
  const [defaultOwnerRef,setDefaultOwnerRef]=useState<string>("");
  const [adminCovers,setAdminCovers]=useState<Record<string,string>>({});
  const [aboutPage,setAboutPage]=useState<PageDetail|null>(null);
  const [homePage,setHomePage]=useState<PageDetail|null>(null);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [uploading,setUploading]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [tab,setTab]=useState<EditorTab>("BASIC");
  const [form,setForm]=useState<ProjectForm|null>(null);
  const desktopInputRef=useRef<HTMLInputElement|null>(null);
  const mobileInputRef=useRef<HTMLInputElement|null>(null);

  const aboutSummary=useMemo(()=>pages.find(p=>p.kind==="ABOUT"),[pages]);
  const homeSummary=useMemo(()=>pages.find(p=>p.kind==="HOME"),[pages]);

  const loadAll=useCallback(async()=>{
    setLoading(true);
    setError("");
    try{
      const [srcRes,prjRes,optRes,aboutRes,homeRes]=await Promise.all([
        cmsApi<{sources:ProjectSource[]}>("project-sources").catch(()=>({sources:[]})),
        fetch("/api/projects",{cache:"no-store"}).then(r=>r.ok?r.json():{items:[]}).catch(()=>({items:[]})),
        fetch("/api/projects/options",{cache:"no-store"}).then(r=>r.ok?r.json():null).catch(()=>null),
        aboutSummary?cmsApi<PageDetail>("pages/"+encodeURIComponent(aboutSummary.pageRef)):Promise.resolve(null),
        homeSummary?cmsApi<PageDetail>("pages/"+encodeURIComponent(homeSummary.pageRef)):Promise.resolve(null)
      ]);
      const srcs=Array.isArray(srcRes.sources)?srcRes.sources:[];
      const prjs=Array.isArray(prjRes.items)?prjRes.items as ProjectItem[]:[];
      setSources(srcs);
      setProjectsList(prjs);
      const ownerFromOpt=optRes?.owners?.[0]?.value||prjs[0]?.ownerRef||"";
      if(ownerFromOpt)setDefaultOwnerRef(ownerFromOpt);
      setAboutPage(aboutRes);
      setHomePage(homeRes);
      // Load private admin covers for projects so HIDDEN projects never hit 404 on /api/public/content/media
      const covEntries=await Promise.all(prjs.slice(0,12).map(async p=>{
        try{
          const cov=await fetch(`/api/project-covers/projects/${encodeURIComponent(p.ref)}`,{cache:"no-store"}).then(r=>r.ok?r.json():null);
          if(Array.isArray(cov?.files)&&cov.files[0]?.fileRef){
            return [p.title.toLowerCase(),`/api/project-covers/files/${encodeURIComponent(cov.files[0].fileRef)}`] as const;
          }
        }catch{/* ignore */}
        return null;
      }));
      const covMap:Record<string,string>={};
      for(const e of covEntries)if(e)covMap[e[0]]=e[1];
      setAdminCovers(covMap);
      if(srcs.length>0&&!form){
        const first=srcs[0];
        setForm({
          sourceRef:first.sourceRef,
          projectRef:null,
          projectVersion:1,
          title:first.title,
          titleFont:"Poppins",
          titleWeight:"Bold",
          titleSize:"48px",
          titleColor:"#ff0000",
          titleBold:true,
          titleItalic:false,
          titleUnderline:false,
          category:first.category||"Healthcare",
          state:"West Bengal",
          district:"Murshidabad",
          block:"Berhampore",
          expectedStartDate:first.launch||TODAY(),
          targetAmount:"20000",
          description:first.summary,
          descFont:"Poppins",
          descWeight:"Bold",
          descSize:"16px",
          descColor:"#374151",
          tagline:"Together, We Care. Together, We Serve.",
          projectStatus:"Published",
          desktopPreviewUrl:covMap[first.title.toLowerCase()]||"",
          mobilePreviewUrl:covMap[first.title.toLowerCase()]||"",
          pendingFile:null
        });
      }
    }catch(e){
      setError(e instanceof Error?e.message:"Could not load upcoming projects.");
    }finally{
      setLoading(false);
    }
  },[aboutSummary,homeSummary,form]);

  useEffect(()=>{void loadAll();},[loadAll]);

  const publishedRefs=useMemo(()=>{
    const set=new Set<string>();
    for(const pg of [aboutPage,homePage]){
      for(const sec of pg?.sections??[]){
        if(sec.kind==="PROJECT_TEASER"&&Array.isArray(sec.fields?.sourceRefs)){
          for(const r of sec.fields.sourceRefs){
            if(typeof r==="string")set.add(r.toLowerCase());
          }
        }
      }
    }
    return set;
  },[aboutPage,homePage]);

  const stats=useMemo(()=>{
    const total=sources.length;
    const pub=sources.filter(s=>publishedRefs.has(s.sourceRef.toLowerCase())).length;
    const hidden=total-pub;
    const cats=new Set(sources.map(s=>s.category.trim()).filter(Boolean)).size;
    return {total,pub,hidden,cats};
  },[sources,publishedRefs]);

  const updateTeaserRefs=async(nextRefs:string[],msg:string)=>{
    const target=aboutPage||homePage;
    if(!target){setError("About/Home page is not initialized.");return;}
    setBusy(true);setError("");setNotice("");
    try{
      let cur=await cmsApi<PageDetail>("pages/"+encodeURIComponent(target.pageRef));
      if(cur.status!=="DRAFT"){
        await cmsApi("pages/"+encodeURIComponent(cur.pageRef)+"/drafts",{
          method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({})
        });
        cur=await cmsApi<PageDetail>("pages/"+encodeURIComponent(cur.pageRef));
      }
      const hasTeaser=cur.sections.some(s=>s.kind==="PROJECT_TEASER");
      const nextSections=hasTeaser
        ?cur.sections.map(s=>s.kind==="PROJECT_TEASER"?{...s,fields:{heading:typeof s.fields.heading==="string"&&s.fields.heading?s.fields.heading:"Planned Projects",sourceRefs:nextRefs.slice(0,12)}}:s)
        :[...cur.sections,{kind:"PROJECT_TEASER",order:cur.sections.length,fields:{heading:"Planned Projects",sourceRefs:nextRefs.slice(0,12)}}];

      await cmsApi("pages/"+encodeURIComponent(cur.pageRef)+"/draft",{
        method:"PUT",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          expectedVersion:cur.version,
          requestKey:crypto.randomUUID(),
          content:{
            kind:cur.kind,
            slug:cur.slug,
            title:cur.title,
            seoTitle:cur.seoTitle,
            seoDescription:cur.seoDescription,
            canonicalPath:cur.canonicalPath||(cur.kind==="HOME"?"/":"/about"),
            sections:nextSections,
            assets:cur.assets.map(a=>({fileRef:a.fileRef,version:a.version,role:a.role,altText:a.altText,order:a.order}))
          }
        })
      });
      setNotice(msg+" (Saved to CMS draft — publish when approved).");
      await refresh();
      await loadAll();
    }catch(e){
      setError(e instanceof Error?e.message:"Could not update project visibility.");
    }finally{
      setBusy(false);
    }
  };

  const toggleHideShow=async(src:ProjectSource)=>{
    const isShown=publishedRefs.has(src.sourceRef.toLowerCase());
    const currentRefs=Array.from(publishedRefs);
    const nextRefs=isShown
      ?currentRefs.filter(r=>r!==src.sourceRef.toLowerCase())
      :[...currentRefs,src.sourceRef.toLowerCase()];
    await updateTeaserRefs(nextRefs,isShown?`"${src.title}" hidden from public teaser.`:`"${src.title}" added to public teaser.`);
  };

  const deleteFromTeaser=async(src:ProjectSource)=>{
    if(typeof window!=="undefined"&&!window.confirm(`Remove "${src.title}" from Upcoming Projects listing?`))return;
    const nextRefs=Array.from(publishedRefs).filter(r=>r!==src.sourceRef.toLowerCase());
    await updateTeaserRefs(nextRefs,`"${src.title}" removed from Upcoming Projects.`);
  };

  const selectForEdit=async(src:ProjectSource)=>{
    setTab("BASIC");
    setError("");
    const matched=projectsList.find(p=>p.title.toLowerCase()===src.title.toLowerCase());
    let pVer=matched?.version??1;
    let adminCoverUrl=src.coverSrc||"";
    if(matched?.ref){
      try{
        const cov=await fetch(`/api/project-covers/projects/${encodeURIComponent(matched.ref)}`,{cache:"no-store"}).then(r=>r.ok?r.json():null);
        if(cov?.projectVersion)pVer=cov.projectVersion;
        if(Array.isArray(cov?.files)&&cov.files[0]?.fileRef){
          adminCoverUrl=`/api/project-covers/files/${encodeURIComponent(cov.files[0].fileRef)}`;
        }
      }catch{/* ignore */}
    }
    setForm({
      sourceRef:src.sourceRef,
      projectRef:matched?.ref??null,
      projectVersion:pVer,
      title:src.title,
      titleFont:"Poppins",
      titleWeight:"Bold",
      titleSize:"48px",
      titleColor:"#ff0000",
      titleBold:true,
      titleItalic:false,
      titleUnderline:false,
      category:src.category||"Healthcare",
      state:"West Bengal",
      district:"Murshidabad",
      block:"Berhampore",
      expectedStartDate:src.launch||TODAY(),
      targetAmount:"20000",
      description:src.summary,
      descFont:"Poppins",
      descWeight:"Bold",
      descSize:"16px",
      descColor:"#374151",
      tagline:"Together, We Care. Together, We Serve.",
      projectStatus:publishedRefs.has(src.sourceRef.toLowerCase())?"Published":"Hidden",
      desktopPreviewUrl:adminCoverUrl,
      mobilePreviewUrl:adminCoverUrl,
      pendingFile:null
    });
  };

  const openNewProject=()=>{
    setTab("BASIC");
    setError("");
    setForm({
      sourceRef:null,
      projectRef:null,
      projectVersion:1,
      title:"",
      titleFont:"Poppins",
      titleWeight:"Bold",
      titleSize:"48px",
      titleColor:"#0f2942",
      titleBold:true,
      titleItalic:false,
      titleUnderline:false,
      category:"Healthcare",
      state:"Bihar",
      district:"Patna",
      block:"Patna Sadar",
      expectedStartDate:TODAY(),
      targetAmount:"20000",
      description:"",
      descFont:"Poppins",
      descWeight:"Regular",
      descSize:"16px",
      descColor:"#374151",
      tagline:"Together, We Care. Together, We Serve.",
      projectStatus:"Draft",
      desktopPreviewUrl:"",
      mobilePreviewUrl:"",
      pendingFile:null
    });
  };

  const uploadCoverToProject=async(file:File,targetRef:string,targetVersion:number)=>{
    const sha=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await file.arrayBuffer())))
      .map(b=>b.toString(16).padStart(2,"0")).join("");
    const initRes=await fetch("/api/project-covers/intents",{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({projectRef:targetRef,projectVersion:targetVersion,requestKey:crypto.randomUUID(),mime:file.type,sizeBytes:file.size,sha256:sha})
    });
    const initData=await initRes.json().catch(()=>null);
    if(!initRes.ok)throw Error(initData?.message||"Could not start project cover upload.");
    if(initData?.uploadUrl){
      const put=await fetch(initData.uploadUrl,{method:"PUT",headers:{"Content-Type":file.type,...(initData.uploadHeaders??{})},body:file});
      if(!put.ok)throw Error("Project cover upload failed.");
      const confRes=await fetch(`/api/project-covers/intents/${encodeURIComponent(initData.intentRef||initData.uploadRef)}/confirm`,{
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({requestKey:crypto.randomUUID()})
      });
      const confData=await confRes.json().catch(()=>null);
      if(!confRes.ok)throw Error(confData?.message||"Cover verification failed.");
    }
  };

  const handleUploadImage=async(file:File,kind:"DESKTOP"|"MOBILE")=>{
    if(!form)return;
    const allowed=["image/jpeg","image/png","image/webp"];
    if(!allowed.includes(file.type)||file.size<1||file.size>5242880){
      setError("Choose a JPG, PNG, or WebP image under 5 MB.");
      return;
    }
    const preview=URL.createObjectURL(file);
    if(!form.projectRef){
      setForm(f=>f?(kind==="DESKTOP"?{...f,desktopPreviewUrl:preview,pendingFile:file}:{...f,mobilePreviewUrl:preview,pendingFile:f.pendingFile||file}):f);
      return;
    }
    setUploading(true);setError("");
    try{
      await uploadCoverToProject(file,form.projectRef,form.projectVersion);
      setForm(f=>f?(kind==="DESKTOP"?{...f,desktopPreviewUrl:preview,pendingFile:null}:{...f,mobilePreviewUrl:preview,pendingFile:null}):f);
      setNotice("Project cover uploaded and verified.");
      await loadAll();
    }catch(e){
      setError(e instanceof Error?e.message:"Could not upload project image.");
    }finally{
      setUploading(false);
    }
  };

  const handleSaveProject=async()=>{
    if(!form||!canManage)return;
    const title=form.title.trim();
    const desc=form.description.trim();
    if(title.length<3){setError("Project Title must be at least 3 characters.");return;}
    if(desc.length<10){setError("Description must be at least 10 characters.");return;}
    if(!defaultOwnerRef&&!form.projectRef){setError("No eligible project owner found. Refresh and try again.");return;}
    setBusy(true);setError("");setNotice("");
    try{
      const budgetClean=/^\d+(?:\.\d{1,2})?$/.test(form.targetAmount.trim())?form.targetAmount.trim():"";
      const locText=[form.block,form.district,form.state].filter(Boolean).join(", ");
      if(!form.projectRef){
        const createRes=await fetch("/api/projects",{
          method:"POST",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify({
            requestKey:crypto.randomUUID(),
            title,
            category:form.category,
            summary:desc.slice(0,300),
            description:desc,
            priority:"NORMAL",
            ownerRef:defaultOwnerRef,
            location:locText,
            plannedStart:form.expectedStartDate||null,
            plannedBudget:budgetClean||null,
            status:"PLANNED"
          })
        });
        const createData=await createRes.json().catch(()=>null);
        if(!createRes.ok)throw Error(createData?.message||"Could not create project.");
        const newRef=createData?.ref||createData?.projectRef;
        if(form.pendingFile&&newRef){
          await uploadCoverToProject(form.pendingFile,newRef,createData?.version??1);
        }
        setNotice(`Project "${title}" created! Submit it for Public Eligibility to publish on /upcoming-projects.`);
      }else{
        const matched=projectsList.find(p=>p.ref===form.projectRef);
        const patchRes=await fetch(`/api/projects/${encodeURIComponent(form.projectRef)}`,{
          method:"PATCH",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify({
            requestKey:crypto.randomUUID(),
            expectedVersion:form.projectVersion,
            code:matched?.code||"CG-PRJ-001",
            title,
            category:form.category,
            summary:desc.slice(0,300),
            description:desc,
            priority:matched?.priority||"NORMAL",
            ownerRef:matched?.ownerRef||defaultOwnerRef,
            location:locText,
            plannedStart:form.expectedStartDate||null,
            plannedBudget:budgetClean||null
          })
        });
        if(!patchRes.ok){
          const d=await patchRes.json().catch(()=>null);
          throw Error(d?.message||"Could not update project.");
        }
        if(form.sourceRef){
          const isShown=publishedRefs.has(form.sourceRef.toLowerCase());
          if(form.projectStatus==="Published"&&!isShown){
            await updateTeaserRefs([...Array.from(publishedRefs),form.sourceRef.toLowerCase()],`"${title}" saved and shown.`);
            return;
          }
          if(form.projectStatus!=="Published"&&isShown){
            await updateTeaserRefs(Array.from(publishedRefs).filter(r=>r!==form.sourceRef!.toLowerCase()),`"${title}" saved and hidden.`);
            return;
          }
        }
        setNotice(`Project "${title}" updated.`);
      }
      await loadAll();
    }catch(e){
      setError(e instanceof Error?e.message:"Could not save project.");
    }finally{
      setBusy(false);
    }
  };

  const districtOpts=(DISTRICTS[form?.state||"West Bengal"]||["Murshidabad","Patna"]).map(d=>({value:d,label:d}));
  const blockOpts=(BLOCKS[form?.district||"Murshidabad"]||["Berhampore","Patna Sadar"]).map(b=>({value:b,label:b}));

  return (
    <div className={styles.root}>
      <p className={styles.breadcrumb}>
        <span>Dashboard</span><span>&rsaquo;</span><span>Website CMS</span><span>&rsaquo;</span><span className={styles.breadcrumbStrong}>Upcoming Projects</span>
      </p>

      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Upcoming Projects</h1>
          <p className={styles.subtitle}>Manage upcoming projects. Add, edit, publish or stop projects. Published projects appear on the website.</p>
        </div>
        {canManage&&(
          <button type="button" className={styles.btnGreen} onClick={openNewProject} disabled={busy}>
            <Plus size={15}/> + Add New Project
          </button>
        )}
      </div>

      {error&&<div className={styles.alertErr}>{error}</div>}
      {notice&&<div className={styles.alertOk}>{notice}</div>}

      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIcon} ${styles.kpiBlue}`}><FolderKanban size={18}/></div>
          <div><p className={styles.kpiLabel}>Total Projects</p><p className={styles.kpiValue}>{stats.total}</p></div>
        </div>
        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIcon} ${styles.kpiGreen}`}><Globe size={18}/></div>
          <div><p className={styles.kpiLabel}>Published</p><p className={styles.kpiValue}>{stats.pub}</p></div>
        </div>
        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIcon} ${styles.kpiAmber}`}><EyeOff size={18}/></div>
          <div><p className={styles.kpiLabel}>Hidden</p><p className={styles.kpiValue}>{stats.hidden}</p></div>
        </div>
        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIcon} ${styles.kpiPurple}`}><Tag size={18}/></div>
          <div><p className={styles.kpiLabel}>Categories</p><p className={styles.kpiValue}>{stats.cats}</p></div>
        </div>
      </div>

      <div className={styles.workspace}>
        <div className={styles.cardsGrid}>
          {loading?(
            <div className={styles.card} style={{padding:24,gridColumn:"1 / -1"}}>Loading upcoming projects...</div>
          ):sources.length===0?(
            <div className={styles.card} style={{padding:24,gridColumn:"1 / -1"}}>No eligible projects found. Create a project and submit it for public eligibility.</div>
          ):(
            sources.map((src,idx)=>{
              const isPub=publishedRefs.has(src.sourceRef.toLowerCase());
              const isSelected=form?.sourceRef===src.sourceRef;
              return (
                <article key={src.sourceRef} className={`${styles.card} ${isSelected?styles.cardSelected:""}`}>
                  <div className={styles.cardMedia}>
                    {(isPub?src.coverSrc:adminCovers[src.title.toLowerCase()])?<img src={(isPub?src.coverSrc:adminCovers[src.title.toLowerCase()])!} alt={src.title} onError={e=>{(e.currentTarget as HTMLImageElement).style.display="none";}}/>:<FolderKanban size={30} color="#64748b"/>}
                    <span className={styles.pillBrand}>Careganga</span>
                    <div className={styles.pillRight}>
                      <span className={styles.pillNum}>#{idx+1}</span>
                      <span className={isPub?styles.pillPub:styles.pillHidden}>{isPub?"PUBLISHED":"HIDDEN"}</span>
                    </div>
                    <span className={styles.pillLoc}>{fmtMonthYear(src.launch)} | {src.area}</span>
                  </div>
                  <div className={styles.cardBody}>
                    <span className={styles.cardCat}>{src.category}</span>
                    <h3 className={styles.cardTitle}>{src.title}</h3>
                    <span className={styles.cardDate}><Calendar size={12}/> from {fmtMonthYear(src.launch)}</span>
                    <div className={styles.cardActions}>
                      {canManage&&<button type="button" className={styles.btnOutline} onClick={()=>void selectForEdit(src)}><Edit3 size={12}/> Edit</button>}
                      {canManage&&<button type="button" className={styles.btnOutline} onClick={()=>void toggleHideShow(src)} disabled={busy}>
                        {isPub?<><EyeOff size={12}/> Hide</>:<><Eye size={12}/> Show</>}
                      </button>}
                      {canManage&&<button type="button" className={styles.btnDanger} onClick={()=>void deleteFromTeaser(src)} disabled={busy}><Trash2 size={12}/> Delete</button>}
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>

        {form&&(
          <aside className={styles.panel}>
            <div className={styles.panelHead}>
              <h2 className={styles.panelTitle}>Add / Edit Project</h2>
              <button type="button" className={styles.closeBtn} onClick={()=>setForm(null)}><X size={15}/></button>
            </div>

            <div className={styles.tabBar}>
              {([["BASIC","Basic Information"],["IMAGES","Images"],["SETTINGS","Settings"],["PREVIEW","Preview"]] as [EditorTab,string][]).map(([t,lbl])=>(
                <button key={t} type="button" className={`${styles.tabBtn} ${tab===t?styles.tabBtnActive:""}`} onClick={()=>setTab(t)}>{lbl}</button>
              ))}
            </div>

            <div className={styles.panelBody}>
              {tab==="BASIC"&&(
                <>
                  <p className={styles.reqLabel}>Project Images (Both Required)</p>
                  <div className={styles.imgGrid}>
                    <div className={styles.dropBox}>
                      <span style={{fontSize:11.5,fontWeight:700}}>Desktop Image (1920 &times; 720)</span>
                      {form.desktopPreviewUrl?<img src={form.desktopPreviewUrl} alt="Desktop" className={styles.dropThumb} onError={e=>{(e.currentTarget as HTMLImageElement).style.display="none";}}/>:null}
                      <input ref={desktopInputRef} type="file" accept="image/jpeg,image/png,image/webp" style={{display:"none"}} onChange={e=>{const f=e.target.files?.[0];if(f)void handleUploadImage(f,"DESKTOP");}}/>
                      <button type="button" className={styles.btnOutline} onClick={()=>desktopInputRef.current?.click()} disabled={uploading}>
                        <Upload size={12}/> Choose File
                      </button>
                    </div>
                    <div className={styles.dropBox}>
                      <span style={{fontSize:11.5,fontWeight:700}}>Mobile Image (768 &times; 1365)</span>
                      {form.mobilePreviewUrl?<img src={form.mobilePreviewUrl} alt="Mobile" className={styles.dropThumb} onError={e=>{(e.currentTarget as HTMLImageElement).style.display="none";}}/>:null}
                      <input ref={mobileInputRef} type="file" accept="image/jpeg,image/png,image/webp" style={{display:"none"}} onChange={e=>{const f=e.target.files?.[0];if(f)void handleUploadImage(f,"MOBILE");}}/>
                      <button type="button" className={styles.btnOutline} onClick={()=>mobileInputRef.current?.click()} disabled={uploading}>
                        <Upload size={12}/> Choose File
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className={styles.fieldLabel}>Title *</label>
                    <input className={styles.input} value={form.title} onChange={e=>setForm(f=>f?{...f,title:e.target.value}:f)} placeholder="Project title"/>
                  </div>

                  <div>
                    <label className={styles.fieldLabel}>Title Style</label>
                    <div className={styles.styleBar}>
                      <CustomDropdown value={form.titleFont} onChange={v=>setForm(f=>f?{...f,titleFont:v}:f)} options={[{value:"Poppins",label:"Poppins"},{value:"Georgia",label:"Georgia"},{value:"Inter",label:"Inter"}]}/>
                      <CustomDropdown value={form.titleWeight} onChange={v=>setForm(f=>f?{...f,titleWeight:v}:f)} options={[{value:"Bold",label:"Bold"},{value:"Semi Bold",label:"Semi Bold"},{value:"Regular",label:"Regular"}]}/>
                      <CustomDropdown value={form.titleSize} onChange={v=>setForm(f=>f?{...f,titleSize:v}:f)} options={[{value:"48px",label:"48px"},{value:"36px",label:"36px"},{value:"24px",label:"24px"}]}/>
                      <input className={styles.input} value={form.titleColor} onChange={e=>setForm(f=>f?{...f,titleColor:e.target.value}:f)}/>
                    </div>
                    <div className={styles.fmtRow} style={{marginTop:6}}>
                      <button type="button" className={`${styles.fmtBtn} ${form.titleBold?styles.fmtBtnActive:""}`} onClick={()=>setForm(f=>f?{...f,titleBold:!f.titleBold}:f)}>B</button>
                      <button type="button" className={`${styles.fmtBtn} ${form.titleItalic?styles.fmtBtnActive:""}`} onClick={()=>setForm(f=>f?{...f,titleItalic:!f.titleItalic}:f)}>I</button>
                      <button type="button" className={`${styles.fmtBtn} ${form.titleUnderline?styles.fmtBtnActive:""}`} onClick={()=>setForm(f=>f?{...f,titleUnderline:!f.titleUnderline}:f)}>U</button>
                    </div>
                  </div>

                  <CustomDropdown label="Category *" value={form.category} onChange={v=>setForm(f=>f?{...f,category:v}:f)} options={CATEGORIES.map(c=>({value:c,label:c}))}/>

                  <div>
                    <label className={styles.fieldLabel}>Location (Hierarchical) *</label>
                    <div className={styles.locGrid}>
                      <CustomDropdown label="State" value={form.state} onChange={v=>setForm(f=>f?{...f,state:v,district:DISTRICTS[v]?.[0]||""}:f)} options={STATES.map(s=>({value:s,label:s}))}/>
                      <CustomDropdown label="District" value={form.district} onChange={v=>setForm(f=>f?{...f,district:v,block:BLOCKS[v]?.[0]||""}:f)} options={districtOpts}/>
                      <CustomDropdown label="Block" value={form.block} onChange={v=>setForm(f=>f?{...f,block:v}:f)} options={blockOpts}/>
                    </div>
                  </div>

                  <div className={styles.grid2}>
                    <div>
                      <label className={styles.fieldLabel}>Expected Start Date *</label>
                      <input type="date" className={styles.input} value={form.expectedStartDate} onChange={e=>setForm(f=>f?{...f,expectedStartDate:e.target.value}:f)}/>
                    </div>
                    <div>
                      <label className={styles.fieldLabel}>Target Amount (₹) *</label>
                      <input className={styles.input} value={form.targetAmount} onChange={e=>setForm(f=>f?{...f,targetAmount:e.target.value}:f)}/>
                    </div>
                  </div>

                  <div>
                    <label className={styles.fieldLabel}>Description *</label>
                    <div className={styles.styleBar} style={{marginBottom:8}}>
                      <CustomDropdown value={form.descFont} onChange={v=>setForm(f=>f?{...f,descFont:v}:f)} options={[{value:"Poppins",label:"Poppins"},{value:"Inter",label:"Inter"}]}/>
                      <CustomDropdown value={form.descWeight} onChange={v=>setForm(f=>f?{...f,descWeight:v}:f)} options={[{value:"Bold",label:"Bold"},{value:"Regular",label:"Regular"}]}/>
                      <CustomDropdown value={form.descSize} onChange={v=>setForm(f=>f?{...f,descSize:v}:f)} options={[{value:"16px",label:"16px"},{value:"14px",label:"14px"}]}/>
                      <input className={styles.input} value={form.descColor} onChange={e=>setForm(f=>f?{...f,descColor:e.target.value}:f)}/>
                    </div>
                    <textarea className={styles.textarea} value={form.description} onChange={e=>setForm(f=>f?{...f,description:e.target.value}:f)} placeholder="Project summary and objectives..."/>
                  </div>
                </>
              )}

              {tab==="IMAGES"&&(
                <>
                  <p style={{fontSize:12.5,color:"#64748b",margin:0}}>Upload high-resolution landscape banners for desktop visitors and optional portrait posters for mobile devices.</p>
                  <div>
                    <label className={styles.fieldLabel}>Desktop Image (1920 &times; 720)</label>
                    <div className={styles.dropBox}>
                      {form.desktopPreviewUrl?<img src={form.desktopPreviewUrl} alt="Desktop" className={styles.dropThumb} style={{height:120}}/>:null}
                      <button type="button" className={styles.btnOutline} onClick={()=>desktopInputRef.current?.click()}>Click to change desktop image</button>
                    </div>
                  </div>
                  <div>
                    <label className={styles.fieldLabel}>Mobile Portrait Poster (768 &times; 1365)</label>
                    <div className={styles.dropBox}>
                      {form.mobilePreviewUrl?(
                        <>
                          <img src={form.mobilePreviewUrl} alt="Mobile" style={{width:72,height:96,objectFit:"cover",borderRadius:6}}/>
                          <button type="button" className={styles.btnDanger} onClick={()=>setForm(f=>f?{...f,mobilePreviewUrl:""}:f)}>Remove Mobile Poster</button>
                        </>
                      ):(
                        <button type="button" className={styles.btnOutline} onClick={()=>mobileInputRef.current?.click()}>Upload Mobile Poster</button>
                      )}
                    </div>
                  </div>
                </>
              )}

              {tab==="SETTINGS"&&(
                <>
                  <div>
                    <label className={styles.fieldLabel}>Project Tagline</label>
                    <input className={styles.input} value={form.tagline} onChange={e=>setForm(f=>f?{...f,tagline:e.target.value}:f)} placeholder="Together, We Care. Together, We Serve."/>
                  </div>
                  <CustomDropdown
                    label="Project Status"
                    value={form.projectStatus}
                    onChange={v=>setForm(f=>f?{...f,projectStatus:v as ProjectForm["projectStatus"]}:f)}
                    options={[{value:"Published",label:"Published"},{value:"Draft",label:"Draft"},{value:"Hidden",label:"Hidden"}]}
                  />
                </>
              )}

              {tab==="PREVIEW"&&(
                <div>
                  <p style={{fontSize:12.5,fontWeight:700,color:"#334155",margin:"0 0 8px"}}>Public Card Simulation</p>
                  <div className={styles.simCard}>
                    <div className={styles.simMedia}>
                      {form.desktopPreviewUrl?<img src={form.desktopPreviewUrl} alt={form.title}/>:<FolderKanban size={32} color="#64748b"/>}
                      <span className={styles.pillBrand}>Careganga</span>
                      <div className={styles.pillRight}><span className={styles.pillPub}>{form.projectStatus.toUpperCase()}</span></div>
                      <span className={styles.pillLoc}>{form.expectedStartDate} | {form.district}</span>
                    </div>
                    <div className={styles.simBody}>
                      <span className={styles.cardCat}>{form.category}</span>
                      <h3 style={{margin:0,fontSize:15,fontWeight:700,color:form.titleColor}}>{form.title||"Project Title"}</h3>
                      <p style={{margin:0,fontSize:12,color:form.descColor}}>{form.description||"Project description preview..."}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className={styles.panelFoot}>
              <button type="button" className={styles.btnOutline} onClick={()=>setForm(null)} disabled={busy}>Cancel</button>
              <button type="button" className={styles.btnPrimary} onClick={()=>void handleSaveProject()} disabled={busy||uploading}>
                {busy?"Saving...":"Save Project"}
              </button>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
