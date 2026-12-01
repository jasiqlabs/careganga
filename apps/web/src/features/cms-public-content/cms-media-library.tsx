"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileText,
  Film,
  Image as ImageIcon,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Upload,
  X
} from "lucide-react";
import {CustomDropdown} from "../../shared/custom-dropdown";
import {useCmsPageList} from "./cms-admin-workspace";
import styles from "./cms-media-library.module.css";

type Section={kind:string;order:number;fields:Record<string,unknown>};
type Asset={fileRef:string;version:number;role:string;altText:string;order:number};
type Detail={
  pageRef:string;
  kind:"GALLERY";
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
  publicationStatus:string;
};

type MediaTab="PHOTO"|"VIDEO"|"PUBLICATION";
type MediaForm={
  editIndex:number|null;
  mediaType:MediaTab;
  title:string;
  category:string;
  asOfDate:string;
  description:string;
  visible:boolean;
  file:File|null;
  existingFileName:string;
};

const CATEGORIES=[
  "General",
  "Education",
  "Health",
  "Community",
  "Livelihood",
  "Social Welfare",
  "Environment"
] as const;

const str=(v:unknown)=>typeof v==="string"?v:"";
const items=(v:unknown):Record<string,unknown>[]=>
  Array.isArray(v)?v.filter((x):x is Record<string,unknown>=>Boolean(x)&&typeof x==="object"&&!Array.isArray(x)):[];
const today=()=>new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"});

async function api<T>(path:string,init?:RequestInit):Promise<T>{
  const res=await fetch("/api/cms/"+path,{cache:"no-store",...init});
  if(!res.ok){
    const data:unknown=await res.json().catch(()=>null);
    const msg=data&&typeof data==="object"&&"message" in data&&typeof data.message==="string"
      ?data.message:"Media Library operation could not be completed.";
    throw Error(msg);
  }
  return res.json() as Promise<T>;
}

export function CmsMediaLibraryEditor({canManage,canPublish}:{canManage:boolean;canPublish:boolean}){
  const {pages,refresh,error:listError}=useCmsPageList();
  const gallerySummary=useMemo(()=>pages.find(p=>p.kind==="GALLERY"),[pages]);

  const [detail,setDetail]=useState<Detail|null>(null);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [activeTab,setActiveTab]=useState<MediaTab>("PHOTO");
  const [search,setSearch]=useState("");
  const [modal,setModal]=useState<MediaForm|null>(null);
  const [brokenImgs,setBrokenImgs]=useState<Record<number,boolean>>({});
  const fileRef=useRef<HTMLInputElement|null>(null);

  const loadDetail=useCallback(async(pageRef:string)=>{
    setLoading(true);setError("");
    try{
      const d=await api<Detail>("pages/"+pageRef);
      setDetail(d);
    }catch(e){
      setError(e instanceof Error?e.message:"Could not load Media Library.");
    }finally{
      setLoading(false);
    }
  },[]);

  useEffect(()=>{
    if(gallerySummary?.pageRef){
      void loadDetail(gallerySummary.pageRef);
    }else if(!listError&&pages.length>=0){
      const t=setTimeout(()=>setLoading(false),350);
      return ()=>clearTimeout(t);
    }
  },[gallerySummary?.pageRef,listError,pages.length,loadDetail]);

  const isDraft=!detail||detail.status==="DRAFT";
  const isSubmitted=detail?.status==="SUBMITTED";
  const isLive=detail?.publicationStatus==="EFFECTIVE";
  const editable=canManage&&Boolean(detail)&&!busy;

  const baseFields=detail?.sections[0]?.fields??{};
  const allItems=useMemo(()=>items(baseFields.items),[baseFields.items]);
  const mapped=useMemo(()=>
    allItems.map((item,fullIndex)=>({
      item,
      fullIndex,
      mediaType:(str(item.mediaType)||"PHOTO") as MediaTab,
      asset:detail?.assets.find(a=>a.role==="GALLERY"&&a.order===fullIndex)
    })),
    [allItems,detail?.assets]
  );

  const photoCount=mapped.filter(x=>x.mediaType==="PHOTO").length;
  const videoCount=mapped.filter(x=>x.mediaType==="VIDEO").length;
  const pubCount=mapped.filter(x=>x.mediaType==="PUBLICATION").length;

  const filtered=useMemo(()=>{
    const q=search.trim().toLowerCase();
    return mapped.filter(x=>
      x.mediaType===activeTab&&
      (!q||str(x.item.title).toLowerCase().includes(q)||str(x.item.category).toLowerCase().includes(q))
    );
  },[mapped,activeTab,search]);

  const categoryOptions=useMemo(()=>{
    const set=new Set<string>(CATEGORIES);
    for(const m of mapped){
      const c=str(m.item.category).trim();
      if(c)set.add(c);
    }
    return Array.from(set).map(c=>({value:c,label:c}));
  },[mapped]);

  const saveDraft=async(nextItems:Record<string,unknown>[],nextAssets:Asset[],msg:string)=>{
    if(!detail)return;
    const payload={
      expectedVersion:detail.version,
      requestKey:crypto.randomUUID(),
      content:{
        kind:"GALLERY",
        slug:detail.slug||"gallery",
        title:detail.title||"Media Gallery",
        seoTitle:detail.seoTitle||detail.title||"Media Library | CareGanga Foundation",
        seoDescription:detail.seoDescription||"",
        canonicalPath:"/gallery",
        sections:[{
          kind:"GALLERY_GRID",
          order:0,
          fields:{
            ...baseFields,
            heading:str(baseFields.heading)||"Media Gallery",
            items:nextItems
          }
        }],
        assets:nextAssets.map(a=>({fileRef:a.fileRef,version:a.version,role:a.role,altText:a.altText,order:a.order}))
      }
    };
    const res=await api<{confirmed:boolean}>(`pages/${detail.pageRef}/draft`,{
      method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)
    });
    if(!res.confirmed)throw Error("Server did not confirm the save.");
    setNotice(msg);
    await refresh();
    await loadDetail(detail.pageRef);
  };

  const uploadFile=async(file:File,mediaType:MediaTab,pageRef:string,revisionRef:string):Promise<{fileRef:string;version:number}>=>{
    const allowed=mediaType==="VIDEO"?["video/mp4"]:mediaType==="PUBLICATION"?["application/pdf"]:["image/jpeg","image/png","image/webp"];
    const cap=mediaType==="VIDEO"?26214400:10485760;
    if(!allowed.includes(file.type)||file.size<1||file.size>cap){
      throw Error(mediaType==="VIDEO"?"Choose an MP4 video under 25 MB.":mediaType==="PUBLICATION"?"Choose a PDF under 10 MB.":"Choose a JPG, PNG, or WebP image under 10 MB.");
    }
    const sha=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await file.arrayBuffer())))
      .map(b=>b.toString(16).padStart(2,"0")).join("");
    const started=await api<{status:string;uploadUrl?:string;uploadHeaders?:Record<string,string>;uploadRef:string}>(
      "media/initiate",
      {
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({pageRef,revisionRef,requestKey:crypto.randomUUID(),mime:file.type,sizeBytes:file.size,sha256:sha,rightsConfirmed:true})
      }
    );
    if(started.status==="VALIDATED"){
      const st=await api<{cleanVerified:boolean;fileRef:string|null;validatedVersion:number|null}>("media/"+encodeURIComponent(started.uploadRef));
      if(st.cleanVerified&&st.fileRef&&st.validatedVersion)return {fileRef:st.fileRef,version:st.validatedVersion};
    }
    if(!started.uploadUrl)throw Error("Upload destination unavailable.");
    const put=await fetch(started.uploadUrl,{method:"PUT",headers:{"Content-Type":file.type,...(started.uploadHeaders??{})},body:file});
    if(!put.ok)throw Error("File upload failed.");
    const conf=await api<{cleanVerified:boolean;status?:string;fileRef:string|null;validatedVersion:number|null}>(
      "media/"+encodeURIComponent(started.uploadRef)+"/confirm",
      {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({requestKey:crypto.randomUUID()})}
    );
    if(conf.status==="VERIFICATION_UNAVAILABLE"){
      throw Error("Security scan service is not configured/active on this server (VERIFICATION_UNAVAILABLE).");
    }
    if(!conf.cleanVerified||!conf.fileRef||!conf.validatedVersion){
      throw Error("File security verification did not complete.");
    }
    return {fileRef:conf.fileRef,version:conf.validatedVersion};
  };

  const handleModalSubmit=async()=>{
    if(!modal||!detail||!editable)return;
    const title=modal.title.trim();
    if(title.length<3){setError("Title must be at least 3 characters.");return;}
    if(!modal.asOfDate){setError("Date is required.");return;}
    if(modal.editIndex===null&&!modal.file){setError("Please upload a file.");return;}
    if(modal.editIndex===null&&allItems.length>=12){setError("Maximum 12 media items allowed per page.");return;}

    setBusy(true);setError("");setNotice("");
    try{
      let uploaded:{fileRef:string;version:number}|null=null;
      if(modal.file){
        uploaded=await uploadFile(modal.file,modal.mediaType,detail.pageRef,detail.revisionRef);
      }
      const nextItems=[...allItems];
      const nextItem:Record<string,unknown>={
        ...(modal.editIndex!==null?nextItems[modal.editIndex]:{}),
        title,
        caption:modal.description.trim(),
        category:modal.category||"General",
        mediaType:modal.mediaType,
        source:modal.editIndex!==null?(str(nextItems[modal.editIndex]?.source)||"CareGanga Foundation"):"CareGanga Foundation",
        asOfDate:modal.asOfDate,
        visible:modal.visible
      };
      let targetIdx:number;
      if(modal.editIndex!==null){
        nextItems[modal.editIndex]=nextItem;
        targetIdx=modal.editIndex;
      }else{
        nextItems.push(nextItem);
        targetIdx=nextItems.length-1;
      }
      let nextAssets=[...detail.assets];
      if(uploaded){
        nextAssets=[
          ...nextAssets.filter(a=>a.role!=="GALLERY"||a.order!==targetIdx),
          {fileRef:uploaded.fileRef,version:uploaded.version,role:"GALLERY",altText:title,order:targetIdx}
        ];
      }else{
        nextAssets=nextAssets.map(a=>a.role==="GALLERY"&&a.order===targetIdx?{...a,altText:title}:a);
      }
      await saveDraft(nextItems,nextAssets,modal.editIndex!==null?"Media item updated.":"Media item added to library.");
      setModal(null);
    }catch(e){
      setError(e instanceof Error?e.message:"Could not save media item.");
    }finally{
      setBusy(false);
    }
  };

  const runAction=async(action:"submit"|"publish")=>{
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
      setNotice(action==="submit"?"Submitted for review.":"Media Library published live.");
      await refresh();
      await loadDetail(detail.pageRef);
    }catch(e){
      setError(e instanceof Error?e.message:`Could not ${action}.`);
    }finally{
      setBusy(false);
    }
  };

  const addLabel=activeTab==="VIDEO"?"Add Video":activeTab==="PUBLICATION"?"Add Publication":"Add Photo";

  return <section className={styles.root} aria-label="Media Library">
    <header className={styles.header}>
      <div>
        <h1 className={styles.title}>Media &amp; Resources Management</h1>
        <p className={styles.subtitle}>Manage photo galleries, video stories, and institutional publications shown on the public portal.</p>
      </div>
      <div className={styles.headerActions}>
        {detail&&(
          <span className={`${styles.statusPill} ${isLive?"":styles.statusHidden}`}>
            {isLive?"Live":isSubmitted?"Pending Review":"Draft"} · v{detail.version}
          </span>
        )}
        <a href={activeTab==="VIDEO"?"/videos":activeTab==="PUBLICATION"?"/publications":"/gallery"} target="_blank" rel="noreferrer" className={styles.secBtn} style={{textDecoration:"none"}}>
          <ExternalLink size={14}/> View Live
        </a>
        {detail&&(
          <button type="button" className={styles.secBtn} disabled={busy} onClick={()=>void loadDetail(detail.pageRef)}>
            <RefreshCw size={14}/> Refresh
          </button>
        )}
        {editable&&isDraft&&detail&&(
          <button type="button" className={styles.secBtn} disabled={busy} onClick={()=>void runAction("submit")}>
            <Send size={14}/> Submit
          </button>
        )}
        {canPublish&&isSubmitted&&detail?.approvalCaseRef&&(
          <button type="button" className={styles.greenBtn} disabled={busy} onClick={()=>void runAction("publish")}>
            <CheckCircle2 size={14}/> Publish Live
          </button>
        )}
        {editable&&(
          <button type="button" className={styles.greenBtn} disabled={!detail||allItems.length>=12}
            onClick={()=>{setError("");setModal({
              editIndex:null,mediaType:activeTab,title:"",category:"General",asOfDate:today(),description:"",visible:true,file:null,existingFileName:""
            });}}>
            <Plus size={16}/> {addLabel}
          </button>
        )}
      </div>
    </header>

    {/* 4 KPI Metric Cards */}
    <div className={styles.kpiGrid}>
      <div className={styles.kpiCard}>
        <span className={styles.kpiIcon} style={{background:"#2563EB"}}><Layers size={20}/></span>
        <div><p className={styles.kpiLabel}>Total Media Items</p><p className={styles.kpiVal}>{allItems.length}</p></div>
      </div>
      <div className={styles.kpiCard}>
        <span className={styles.kpiIcon} style={{background:"#16A34A"}}><ImageIcon size={20}/></span>
        <div><p className={styles.kpiLabel}>Photo Gallery</p><p className={styles.kpiVal}>{photoCount}</p></div>
      </div>
      <div className={styles.kpiCard}>
        <span className={styles.kpiIcon} style={{background:"#D97706"}}><Film size={20}/></span>
        <div><p className={styles.kpiLabel}>Videos Library</p><p className={styles.kpiVal}>{videoCount}</p></div>
      </div>
      <div className={styles.kpiCard}>
        <span className={styles.kpiIcon} style={{background:"#7C3AED"}}><FileText size={20}/></span>
        <div><p className={styles.kpiLabel}>Publications &amp; Reports</p><p className={styles.kpiVal}>{pubCount}</p></div>
      </div>
    </div>

    {error&&!modal&&<div className={styles.bannerError} role="alert"><AlertCircle size={16}/> {error}</div>}
    {notice&&<div className={styles.bannerSuccess} role="status"><CheckCircle2 size={16}/> {notice}</div>}

    {/* Main Table Board */}
    <div className={styles.board}>
      <div className={styles.toolbar}>
        <div className={styles.tabsRow} role="tablist">
          <button type="button" role="tab" aria-selected={activeTab==="PHOTO"}
            className={`${styles.tabPill} ${activeTab==="PHOTO"?styles.tabPillActive:""}`}
            onClick={()=>setActiveTab("PHOTO")}>
            <ImageIcon size={15}/> Photo Gallery ({photoCount})
          </button>
          <button type="button" role="tab" aria-selected={activeTab==="VIDEO"}
            className={`${styles.tabPill} ${activeTab==="VIDEO"?styles.tabPillActive:""}`}
            onClick={()=>setActiveTab("VIDEO")}>
            <Film size={15}/> Videos Library ({videoCount})
          </button>
          <button type="button" role="tab" aria-selected={activeTab==="PUBLICATION"}
            className={`${styles.tabPill} ${activeTab==="PUBLICATION"?styles.tabPillActive:""}`}
            onClick={()=>setActiveTab("PUBLICATION")}>
            <FileText size={15}/> Publications &amp; Reports ({pubCount})
          </button>
        </div>
        <div className={styles.searchWrap}>
          <Search size={15} className={styles.searchIcon}/>
          <input className={styles.searchInput} value={search} onChange={e=>setSearch(e.target.value)}
            placeholder="Search items by title..." aria-label="Search items by title"/>
        </div>
      </div>

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>IMAGE</th>
              <th>TITLE &amp; DETAILS</th>
              <th>CATEGORY</th>
              <th>DATE</th>
              <th>STATUS</th>
              <th>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {loading?(
              <tr><td colSpan={6} className={styles.emptyCell}>Loading media items...</td></tr>
            ):filtered.length===0?(
              <tr><td colSpan={6} className={styles.emptyCell}>
                {activeTab==="PHOTO"
                  ?'No gallery photos found. Click "Add Photo" above to upload the first one.'
                  :activeTab==="VIDEO"
                    ?'No videos found. Click "Add Video" above to upload the first one.'
                    :'No publications found. Click "Add Publication" above to upload the first one.'}
              </td></tr>
            ):filtered.map(({item,fullIndex,mediaType,asset})=>{
              const isVisible=item.visible!==false;
              const imgUrl=mediaType==="PHOTO"&&asset&&!brokenImgs[fullIndex]
                ?`/api/cms-image-preview/${encodeURIComponent(asset.fileRef)}`
                :null;
              return <tr key={fullIndex}>
                <td>
                  {imgUrl?(
                    <img src={imgUrl} alt={str(item.title)} className={styles.thumb}
                      onError={()=>setBrokenImgs(p=>({...p,[fullIndex]:true}))}/>
                  ):(
                    <span className={styles.thumbIcon}>
                      {mediaType==="VIDEO"?<Film size={18}/>:mediaType==="PUBLICATION"?<FileText size={18}/>:<ImageIcon size={18}/>}
                    </span>
                  )}
                </td>
                <td>
                  <strong style={{display:"block"}}>{str(item.title)||"Untitled"}</strong>
                  {str(item.caption)&&<span style={{fontSize:"0.75rem",color:"#64748B"}}>{str(item.caption)}</span>}
                </td>
                <td><span className={styles.catBadge}>{str(item.category)||"General"}</span></td>
                <td style={{whiteSpace:"nowrap",color:"#475569"}}>{str(item.asOfDate)||"—"}</td>
                <td>
                  <span className={`${styles.statusPill} ${isVisible?"":styles.statusHidden}`}>
                    {isVisible?"Published":"Hidden"}
                  </span>
                </td>
                <td>
                  <div className={styles.actionsRow}>
                    <button type="button" role="switch" aria-checked={isVisible} disabled={!editable}
                      className={styles.switchBtn}
                      onClick={()=>{
                        if(!detail)return;
                        setBusy(true);setError("");setNotice("");
                        void saveDraft(allItems.map((it,i)=>i===fullIndex?{...it,visible:!isVisible}:it),detail.assets,"Visibility updated.")
                          .catch(e=>setError(e instanceof Error?e.message:"Could not update visibility."))
                          .finally(()=>setBusy(false));
                      }}>
                      <span className={`${styles.switchTrack} ${isVisible?styles.switchTrackOn:""}`}>
                        <span className={`${styles.switchThumb} ${isVisible?styles.switchThumbOn:""}`}/>
                      </span>
                    </button>
                    {editable&&(
                      <button type="button" className={styles.iconBtn} aria-label="Edit item"
                        onClick={()=>{setError("");setModal({
                          editIndex:fullIndex,
                          mediaType,
                          title:str(item.title),
                          category:str(item.category)||"General",
                          asOfDate:str(item.asOfDate)||today(),
                          description:str(item.caption),
                          visible:isVisible,
                          file:null,
                          existingFileName:asset?.altText||""
                        });}}>
                        <Pencil size={13}/>
                      </button>
                    )}
                    {editable&&(
                      <button type="button" className={styles.iconBtn} style={{color:"#DC2626"}} aria-label="Delete item"
                        onClick={()=>{
                          if(!detail)return;
                          setBusy(true);setError("");setNotice("");
                          const nextItems=allItems.filter((_,i)=>i!==fullIndex);
                          const nextAssets=detail.assets.filter(a=>a.role!=="GALLERY"||a.order!==fullIndex)
                            .map(a=>a.role==="GALLERY"&&a.order>fullIndex?{...a,order:a.order-1}:a);
                          void saveDraft(nextItems,nextAssets,"Media item deleted.")
                            .catch(e=>setError(e instanceof Error?e.message:"Could not delete media item."))
                            .finally(()=>setBusy(false));
                        }}>
                        <Trash2 size={13}/>
                      </button>
                    )}
                  </div>
                </td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
    </div>

    {/* Add / Edit Modal matching Screenshot 2 */}
    {modal&&(
      <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-labelledby="media-modal-title">
        <div className={styles.modalCard}>
          <div className={styles.modalHead}>
            <div>
              <h2 id="media-modal-title" className={styles.modalTitle}>
                {modal.editIndex!==null?"Edit Media Item":modal.mediaType==="VIDEO"?"Add Video":modal.mediaType==="PUBLICATION"?"Add Publication":"Add Photo"}
              </h2>
              <p className={styles.modalSub}>Fields will be saved to draft and reflected on public pages once published.</p>
            </div>
            <button type="button" className={styles.iconBtn} onClick={()=>setModal(null)} aria-label="Close"><X size={16}/></button>
          </div>
          <div className={styles.modalBody}>
            {error&&<div className={styles.bannerError} role="alert"><AlertCircle size={15}/> {error}</div>}
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Title *</span>
              <input className={styles.input} placeholder="e.g. Annual Nutrition Drive 2026" value={modal.title}
                onChange={e=>setModal({...modal,title:e.target.value})}/>
            </label>
            <div className={styles.twoCol}>
              <CustomDropdown label="Category" value={modal.category}
                onChange={val=>setModal({...modal,category:val})} options={categoryOptions}/>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Date</span>
                <input type="date" className={styles.input} value={modal.asOfDate}
                  onChange={e=>setModal({...modal,asOfDate:e.target.value})}/>
              </label>
            </div>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>
                {modal.mediaType==="VIDEO"?"Upload Video (MP4)":modal.mediaType==="PUBLICATION"?"Upload PDF":"Upload Photo (JPG, PNG, WebP)"}
              </span>
              <div className={styles.uploadRow}>
                <input className={styles.input} readOnly value={modal.file?.name||modal.existingFileName||"No file selected"}/>
                <input ref={fileRef} type="file" hidden
                  accept={modal.mediaType==="VIDEO"?"video/mp4":modal.mediaType==="PUBLICATION"?"application/pdf":"image/jpeg,image/png,image/webp"}
                  onChange={e=>{const f=e.target.files?.[0];e.currentTarget.value="";if(f)setModal({...modal,file:f});}}/>
                <button type="button" className={styles.secBtn} onClick={()=>fileRef.current?.click()}>
                  <Upload size={14}/> Upload
                </button>
              </div>
            </div>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Description</span>
              <textarea className={styles.textarea} value={modal.description}
                onChange={e=>setModal({...modal,description:e.target.value})}/>
            </label>
            <label className={styles.checkRow}>
              <input type="checkbox" checked={modal.visible} onChange={e=>setModal({...modal,visible:e.target.checked})}/>
              Publish live immediately (visible on public portal)
            </label>
          </div>
          <div className={styles.modalFoot}>
            <button type="button" className={styles.secBtn} disabled={busy} onClick={()=>setModal(null)}>Cancel</button>
            <button type="button" className={styles.greenBtn} disabled={busy} onClick={()=>void handleModalSubmit()}>
              {busy?"Saving...":modal.editIndex!==null?"Save Changes":"Create Item"}
            </button>
          </div>
        </div>
      </div>
    )}
  </section>;
}
