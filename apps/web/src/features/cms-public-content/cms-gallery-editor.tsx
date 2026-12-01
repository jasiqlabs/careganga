"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  X
} from "lucide-react";
import {CustomDropdown} from "../../shared/custom-dropdown";
import {useCmsPageList} from "./cms-admin-workspace";
import styles from "./cms-gallery-editor.module.css";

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

type PhotoForm={
  editIndex:number|null; // index in full items array, or null when adding
  title:string;
  description:string;
  category:string;
  order:string;
  visible:boolean;
  rightsConfirmed:boolean;
  file:File|null;
  previewUrl:string|null;
};

const DEFAULT_CATEGORIES=[
  "Education",
  "Health",
  "Community",
  "Livelihood",
  "Social Welfare",
  "Environment",
  "General"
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
      ?data.message
      :res.status===409?"The gallery changed on the server. Refreshing latest version."
      :"The gallery operation could not be completed.";
    throw Error(msg);
  }
  return res.json() as Promise<T>;
}

export function CmsGalleryEditor({canManage,canPublish}:{canManage:boolean;canPublish:boolean}){
  const {pages,refresh,error:listError}=useCmsPageList();
  const gallerySummary=useMemo(()=>pages.find(p=>p.kind==="GALLERY"),[pages]);

  const [detail,setDetail]=useState<Detail|null>(null);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [activeCategory,setActiveCategory]=useState("All");
  const [modal,setModal]=useState<PhotoForm|null>(null);
  const [dragOver,setDragOver]=useState(false);
  const [brokenImgs,setBrokenImgs]=useState<Record<number,boolean>>({});
  const fileInputRef=useRef<HTMLInputElement|null>(null);

  const loadDetail=useCallback(async(pageRef:string)=>{
    setLoading(true);
    setError("");
    try{
      const d=await api<Detail>("pages/"+pageRef);
      setDetail(d);
    }catch(e){
      setError(e instanceof Error?e.message:"Could not load Website Gallery.");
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
  const editable=canManage&&isDraft&&!busy;

  const section=detail?.sections[0];
  const allItems=useMemo(()=>items(section?.fields.items),[section]);
  const photoEntries=useMemo(()=>
    allItems
      .map((item,fullIndex)=>({item,fullIndex,asset:detail?.assets.find(a=>a.role==="GALLERY"&&a.order===fullIndex)}))
      .filter(x=>(str(x.item.mediaType)||"PHOTO")==="PHOTO"),
    [allItems,detail?.assets]
  );

  const categories=useMemo(()=>{
    const set=new Set<string>(DEFAULT_CATEGORIES);
    for(const p of photoEntries){
      const c=str(p.item.category).trim();
      if(c)set.add(c);
    }
    return Array.from(set);
  },[photoEntries]);

  const categoryCounts=useMemo(()=>{
    const map:Record<string,number>={All:photoEntries.length};
    for(const c of categories)map[c]=0;
    for(const p of photoEntries){
      const c=str(p.item.category).trim()||"General";
      map[c]=(map[c]??0)+1;
    }
    return map;
  },[categories,photoEntries]);

  const visiblePhotos=useMemo(()=>
    activeCategory==="All"
      ?photoEntries
      :photoEntries.filter(p=>(str(p.item.category).trim()||"General")===activeCategory),
    [activeCategory,photoEntries]
  );

  const saveGallery=async(nextItems:Record<string,unknown>[],nextAssets:Asset[],successMsg:string)=>{
    if(!detail)return;
    const baseFields=detail.sections[0]?.fields??{};
    const payload={
      expectedVersion:detail.version,
      requestKey:crypto.randomUUID(),
      content:{
        kind:"GALLERY",
        slug:detail.slug||"gallery",
        title:detail.title||"Media Gallery",
        seoTitle:detail.seoTitle||detail.title||"Website Gallery | CareGanga Foundation",
        seoDescription:detail.seoDescription||"",
        canonicalPath:"/gallery",
        sections:[{
          kind:"GALLERY_GRID",
          order:0,
          fields:{
            ...baseFields,
            heading:str(baseFields.heading)||"Website Gallery",
            items:nextItems
          }
        }],
        assets:nextAssets.map(a=>({
          fileRef:a.fileRef,
          version:a.version,
          role:a.role,
          altText:a.altText,
          order:a.order
        }))
      }
    };
    const res=await api<{confirmed:boolean;pageRef?:string}>(
      `pages/${detail.pageRef}/draft`,
      {method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)}
    );
    if(!res.confirmed)throw Error("Server did not confirm the save.");
    setNotice(successMsg);
    await refresh();
    await loadDetail(detail.pageRef);
  };

  const uploadPhotoFile=async(file:File,pageRef:string,revisionRef:string):Promise<{fileRef:string;version:number}>=>{
    const allowed=["image/jpeg","image/png","image/webp"];
    if(!allowed.includes(file.type)||file.size<1||file.size>10485760){
      throw Error("Please choose a JPG, PNG, or WebP image under 10 MB.");
    }
    const sha=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await file.arrayBuffer())))
      .map(b=>b.toString(16).padStart(2,"0")).join("");
    const started=await api<{status:string;uploadUrl?:string;uploadHeaders?:Record<string,string>;uploadRef:string}>(
      "media/initiate",
      {
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          pageRef,
          revisionRef,
          requestKey:crypto.randomUUID(),
          mime:file.type,
          sizeBytes:file.size,
          sha256:sha,
          rightsConfirmed:true
        })
      }
    );
    if(!started.uploadRef)throw Error("Upload could not be initiated.");
    if(started.status==="VALIDATED"){
      const st=await api<{cleanVerified:boolean;fileRef:string|null;validatedVersion:number|null}>("media/"+encodeURIComponent(started.uploadRef));
      if(st.cleanVerified&&st.fileRef&&st.validatedVersion)return {fileRef:st.fileRef,version:st.validatedVersion};
      throw Error("Image verification did not complete.");
    }
    if(!started.uploadUrl)throw Error("Upload destination unavailable.");
    const put=await fetch(started.uploadUrl,{
      method:"PUT",
      headers:{"Content-Type":file.type,...(started.uploadHeaders??{})},
      body:file
    });
    if(!put.ok)throw Error("Photo upload failed. Please try again.");
    const confirmed=await api<{cleanVerified:boolean;status?:string;fileRef:string|null;validatedVersion:number|null}>(
      "media/"+encodeURIComponent(started.uploadRef)+"/confirm",
      {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({requestKey:crypto.randomUUID()})}
    );
    if(confirmed.status==="VERIFICATION_UNAVAILABLE"){
      throw Error("Image security verification is currently unavailable on the server (VERIFICATION_UNAVAILABLE).");
    }
    if(!confirmed.cleanVerified||!confirmed.fileRef||!confirmed.validatedVersion){
      throw Error("Photo failed security verification.");
    }
    return {fileRef:confirmed.fileRef,version:confirmed.validatedVersion};
  };

  const openAddModal=()=>{
    setError("");
    setModal({
      editIndex:null,
      title:"",
      description:"",
      category:activeCategory==="All"?"Community":activeCategory,
      order:String(photoEntries.length),
      visible:true,
      rightsConfirmed:true,
      file:null,
      previewUrl:null
    });
  };

  const openEditModal=(entry:{item:Record<string,unknown>;fullIndex:number;asset?:Asset})=>{
    setError("");
    const photoPos=photoEntries.findIndex(p=>p.fullIndex===entry.fullIndex);
    setModal({
      editIndex:entry.fullIndex,
      title:str(entry.item.title),
      description:str(entry.item.caption),
      category:str(entry.item.category)||"Community",
      order:String(photoPos>=0?photoPos:0),
      visible:entry.item.visible!==false,
      rightsConfirmed:true,
      file:null,
      previewUrl:entry.asset
        ?`/api/cms-image-preview/${encodeURIComponent(entry.asset.fileRef)}`
        :null
    });
  };

  const handleModalSubmit=async()=>{
    if(!modal||!detail||!editable)return;
    const title=modal.title.trim();
    if(title.length<3){setError("Title must be at least 3 characters.");return;}
    if(modal.editIndex===null&&!modal.file){setError("Please select a photo to upload.");return;}
    if(modal.file&&!modal.rightsConfirmed){setError("Please confirm the Foundation owns public-use rights for this photo.");return;}
    if(modal.editIndex===null&&allItems.length>=12){setError("Maximum 12 gallery items allowed per page.");return;}

    setBusy(true);
    setError("");
    setNotice("");
    try{
      let uploaded:{fileRef:string;version:number}|null=null;
      if(modal.file){
        uploaded=await uploadPhotoFile(modal.file,detail.pageRef,detail.revisionRef);
      }

      const nextItems=[...allItems];
      let nextAssets=[...detail.assets];

      const newItem:Record<string,unknown>={
        ...(modal.editIndex!==null?nextItems[modal.editIndex]:{}),
        title,
        caption:modal.description.trim(),
        category:modal.category||"Community",
        mediaType:"PHOTO",
        source:modal.editIndex!==null?(str(nextItems[modal.editIndex]?.source)||"CareGanga Foundation"):"CareGanga Foundation",
        asOfDate:modal.editIndex!==null?(str(nextItems[modal.editIndex]?.asOfDate)||today()):today(),
        visible:modal.visible
      };

      let targetFullIndex:number;
      if(modal.editIndex!==null){
        nextItems[modal.editIndex]=newItem;
        targetFullIndex=modal.editIndex;
      }else{
        nextItems.push(newItem);
        targetFullIndex=nextItems.length-1;
      }

      if(uploaded){
        nextAssets=[
          ...nextAssets.filter(a=>a.role!=="GALLERY"||a.order!==targetFullIndex),
          {fileRef:uploaded.fileRef,version:uploaded.version,role:"GALLERY",altText:title,order:targetFullIndex}
        ];
      }else{
        nextAssets=nextAssets.map(a=>a.role==="GALLERY"&&a.order===targetFullIndex?{...a,altText:title}:a);
      }

      // Apply requested Order among PHOTO items if changed
      const requestedOrder=Math.max(0,Number.parseInt(modal.order||"0",10)||0);
      const photoFullIndices=nextItems
        .map((it,idx)=>({it,idx}))
        .filter(x=>(str(x.it.mediaType)||"PHOTO")==="PHOTO")
        .map(x=>x.idx);
      const currentPhotoPos=photoFullIndices.indexOf(targetFullIndex);
      const clampedPhotoPos=Math.min(requestedOrder,Math.max(0,photoFullIndices.length-1));
      if(currentPhotoPos!==-1&&currentPhotoPos!==clampedPhotoPos){
        const destFullIndex=photoFullIndices[clampedPhotoPos];
        const [movedItem]=nextItems.splice(targetFullIndex,1);
        nextItems.splice(destFullIndex,0,movedItem);
        const remap=(old:number)=>{
          if(old===targetFullIndex)return destFullIndex;
          if(targetFullIndex<destFullIndex&&old>targetFullIndex&&old<=destFullIndex)return old-1;
          if(targetFullIndex>destFullIndex&&old>=destFullIndex&&old<targetFullIndex)return old+1;
          return old;
        };
        nextAssets=nextAssets.map(a=>a.role==="GALLERY"?{...a,order:remap(a.order)}:a);
      }

      await saveGallery(nextItems,nextAssets,modal.editIndex!==null?"Photo updated in draft.":"Photo added to Website Gallery.");
      if(modal.previewUrl?.startsWith("blob:"))URL.revokeObjectURL(modal.previewUrl);
      setModal(null);
    }catch(e){
      setError(e instanceof Error?e.message:"Could not save photo.");
    }finally{
      setBusy(false);
    }
  };

  const handleToggleVisible=async(fullIndex:number)=>{
    if(!detail||!editable)return;
    setBusy(true);setError("");setNotice("");
    try{
      const nextItems=allItems.map((it,i)=>i===fullIndex?{...it,visible:!(it.visible!==false)}:it);
      await saveGallery(nextItems,detail.assets,"Photo visibility updated.");
    }catch(e){
      setError(e instanceof Error?e.message:"Could not update visibility.");
    }finally{
      setBusy(false);
    }
  };

  const handleDeletePhoto=async(fullIndex:number)=>{
    if(!detail||!editable)return;
    setBusy(true);setError("");setNotice("");
    try{
      const nextItems=allItems.filter((_,i)=>i!==fullIndex);
      const nextAssets=detail.assets
        .filter(a=>a.role!=="GALLERY"||a.order!==fullIndex)
        .map(a=>a.role==="GALLERY"&&a.order>fullIndex?{...a,order:a.order-1}:a);
      await saveGallery(nextItems,nextAssets,"Photo removed from gallery.");
    }catch(e){
      setError(e instanceof Error?e.message:"Could not remove photo.");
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
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify(body)
      });
      if(!res.confirmed)throw Error("Operation not confirmed.");
      setNotice(action==="submit"?"Submitted for review.":"Published live to /gallery.");
      await refresh();
      await loadDetail(detail.pageRef);
    }catch(e){
      setError(e instanceof Error?e.message:`Could not ${action} gallery.`);
    }finally{
      setBusy(false);
    }
  };

  const selectModalFile=(file:File)=>{
    if(!modal)return;
    const allowed=["image/jpeg","image/png","image/webp"];
    if(!allowed.includes(file.type)){
      setError("Only JPG, PNG or WebP photos are supported.");
      return;
    }
    setError("");
    if(modal.previewUrl?.startsWith("blob:"))URL.revokeObjectURL(modal.previewUrl);
    setModal({...modal,file,previewUrl:URL.createObjectURL(file)});
  };

  return <section className={styles.root} aria-label="Website Gallery">
    {/* Header matching reference screenshot */}
    <header className={styles.header}>
      <div>
        <p className={styles.eyebrow}>COMMUNICATION &amp; CMS</p>
        <h1 className={styles.title}>Website Gallery</h1>
        <p className={styles.subtitle}>Photos shown in the gallery section of the website.</p>
      </div>
      <div className={styles.headerActions}>
        <a href="/gallery" target="_blank" rel="noreferrer" className={styles.secondaryBtn} style={{textDecoration:"none"}}>
          <ExternalLink size={15}/> View Live
        </a>
        {editable&&(
          <button type="button" className={styles.primaryNavyBtn} onClick={openAddModal} disabled={!detail||allItems.length>=12}>
            <Plus size={16}/> Add Photo
          </button>
        )}
      </div>
    </header>

    {/* Draft / Review / Publish status bar */}
    {detail&&(
      <div className={styles.statusBar}>
        <div style={{display:"flex",alignItems:"center",gap:10,flexWrap:"wrap"}}>
          <span style={{
            padding:"4px 10px",borderRadius:999,fontSize:"0.74rem",fontWeight:700,
            background:isLive?"#ECFDF5":isSubmitted?"#FFFBEB":"#EEF2FF",
            color:isLive?"#047857":isSubmitted?"#B45309":"#4338CA",
            border:`1px solid ${isLive?"#A7F3D0":isSubmitted?"#FDE68A":"#C7D2FE"}`
          }}>
            {isLive?"Live on /gallery":isSubmitted?"Pending Review":"Draft"}
          </span>
          <span style={{fontSize:"0.8rem",color:"#64748B"}}>
            {photoEntries.length} photo{photoEntries.length===1?"":"s"} · v{detail.version}
          </span>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:8,flexWrap:"wrap"}}>
          <button type="button" className={styles.secondaryBtn} disabled={busy} onClick={()=>void loadDetail(detail.pageRef)}>
            <RefreshCw size={14}/> Refresh
          </button>
          {editable&&(
            <button type="button" className={styles.secondaryBtn} disabled={busy} onClick={()=>void handleSubmitOrPublish("submit")}>
              <Send size={14}/> Submit for Review
            </button>
          )}
          {canPublish&&isSubmitted&&detail.approvalCaseRef&&(
            <button type="button" className={styles.primaryNavyBtn} disabled={busy} onClick={()=>void handleSubmitOrPublish("publish")}>
              <CheckCircle2 size={15}/> Publish Live
            </button>
          )}
        </div>
      </div>
    )}

    {error&&!modal&&(
      <div className={styles.bannerError} role="alert"><AlertCircle size={16}/> {error}</div>
    )}
    {notice&&(
      <div className={styles.bannerSuccess} role="status"><CheckCircle2 size={16}/> {notice}</div>
    )}

    {/* Category Filter Pills */}
    <div className={styles.pillsRow} role="tablist" aria-label="Filter gallery by category">
      {["All",...categories].map(cat=>{
        const active=activeCategory===cat;
        const count=categoryCounts[cat]??0;
        return <button
          key={cat}
          type="button"
          role="tab"
          aria-selected={active}
          className={`${styles.catPill} ${active?styles.catPillActive:""}`}
          onClick={()=>setActiveCategory(cat)}>
          <span>{cat}</span>
          {count>0&&<span className={styles.catCount}>({count})</span>}
        </button>;
      })}
    </div>

    {/* Gallery Photo Grid / Empty State */}
    <div className={styles.board}>
      {loading?(
        <div className={styles.emptyState}>
          <RefreshCw size={26} className={styles.emptyIcon}/>
          <p className={styles.emptyText}>Loading gallery photos...</p>
        </div>
      ):visiblePhotos.length===0?(
        <div className={styles.emptyState}>
          <ImagePlus size={40} strokeWidth={1.6} className={styles.emptyIcon}/>
          <p className={styles.emptyText}>No photos yet.</p>
        </div>
      ):(
        <div className={styles.grid}>
          {visiblePhotos.map(({item,fullIndex,asset})=>{
            const isVisible=item.visible!==false;
            const imgUrl=asset
              ?`/api/cms-image-preview/${encodeURIComponent(asset.fileRef)}`
              :null;
            return <article className={styles.photoCard} key={fullIndex}>
              <div className={styles.thumbWrap}>
                {imgUrl&&!brokenImgs[fullIndex]?(
                  <img
                    src={imgUrl}
                    alt={asset?.altText||str(item.title)}
                    className={styles.thumbImg}
                    onError={()=>setBrokenImgs(p=>({...p,[fullIndex]:true}))}
                  />
                ):(
                  <div className={styles.thumbPlaceholder}>
                    <ImagePlus size={28}/>
                    <span>No image attached</span>
                  </div>
                )}
                <span className={styles.catBadge}>{str(item.category)||"General"}</span>
              </div>
              <div className={styles.cardBody}>
                <h3 className={styles.cardTitle}>{str(item.title)||"Untitled Photo"}</h3>
                {str(item.caption)&&<p className={styles.cardDesc}>{str(item.caption)}</p>}
              </div>
              <div className={styles.cardFoot}>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isVisible}
                  disabled={!editable}
                  className={styles.switchBtn}
                  onClick={()=>void handleToggleVisible(fullIndex)}>
                  <span className={`${styles.switchTrack} ${isVisible?styles.switchTrackOn:""}`}>
                    <span className={`${styles.switchThumb} ${isVisible?styles.switchThumbOn:""}`}/>
                  </span>
                  <span>{isVisible?"Show on website":"Hidden"}</span>
                </button>
                <div className={styles.iconActions}>
                  {editable&&(
                    <button type="button" className={styles.iconBtn} onClick={()=>openEditModal({item,fullIndex,asset})} aria-label="Edit photo">
                      <Pencil size={14}/>
                    </button>
                  )}
                  {editable&&(
                    <button type="button" className={`${styles.iconBtn} ${styles.iconBtnDanger}`} onClick={()=>void handleDeletePhoto(fullIndex)} aria-label="Delete photo">
                      <Trash2 size={14}/>
                    </button>
                  )}
                </div>
              </div>
            </article>;
          })}
        </div>
      )}
    </div>

    {/* Add / Edit Photo Modal matching reference Screenshots 2 & 3 */}
    {modal&&(
      <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-labelledby="gallery-modal-title">
        <div className={styles.modalCard}>
          <div className={styles.modalHead}>
            <h2 id="gallery-modal-title" className={styles.modalTitle}>
              {modal.editIndex!==null?"Edit Photo":"Add Photo"}
            </h2>
            <button type="button" className={styles.modalClose} onClick={()=>setModal(null)} aria-label="Close modal">
              <X size={18}/>
            </button>
          </div>
          <div className={styles.modalBody}>
            {error&&<div className={styles.bannerError} role="alert"><AlertCircle size={15}/> {error}</div>}
            <div
              className={`${styles.dropzone} ${dragOver?styles.dropzoneActive:""}`}
              onClick={()=>fileInputRef.current?.click()}
              onDragOver={e=>{e.preventDefault();setDragOver(true);}}
              onDragLeave={()=>setDragOver(false)}
              onDrop={e=>{
                e.preventDefault();setDragOver(false);
                const f=e.dataTransfer.files?.[0];
                if(f)selectModalFile(f);
              }}>
              <input
                ref={fileInputRef}
                type="file"
                hidden
                accept="image/jpeg,image/png,image/webp"
                onChange={e=>{
                  const f=e.target.files?.[0];
                  e.currentTarget.value="";
                  if(f)selectModalFile(f);
                }}
              />
              {modal.previewUrl?(
                <>
                  <img src={modal.previewUrl} alt="Selected preview" className={styles.dropzonePreview}/>
                  <span style={{fontSize:"0.78rem",color:"#475569",fontWeight:600}}>Click or drop to replace photo</span>
                </>
              ):(
                <>
                  <ImagePlus size={34} strokeWidth={1.6} color="#94A3B8"/>
                  <span style={{fontSize:"0.875rem",fontWeight:600,color:"#334155"}}>Click or drop a photo</span>
                  <span style={{fontSize:"0.75rem",color:"#94A3B8"}}>JPG, PNG or WebP. Large images are compressed automatically.</span>
                </>
              )}
            </div>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Title</span>
              <input
                className={styles.input}
                placeholder="Tree Plantation Drive"
                value={modal.title}
                onChange={e=>setModal({...modal,title:e.target.value})}
              />
            </label>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Description</span>
              <textarea
                className={styles.textarea}
                value={modal.description}
                onChange={e=>setModal({...modal,description:e.target.value})}
              />
            </label>

            <div className={styles.twoCol}>
              <CustomDropdown
                label="Category"
                value={modal.category}
                menuPlacement="top"
                onChange={val=>setModal({...modal,category:val})}
                options={categories.map(c=>({value:c,label:c}))}
              />
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Order</span>
                <input
                  type="number"
                  min={0}
                  max={11}
                  className={styles.input}
                  value={modal.order}
                  onChange={e=>setModal({...modal,order:e.target.value})}
                />
              </label>
            </div>

            <label className={styles.checkRow}>
              <input
                type="checkbox"
                checked={modal.visible}
                onChange={e=>setModal({...modal,visible:e.target.checked})}
              />
              Show on the website
            </label>

            {modal.file&&(
              <label className={styles.checkRow}>
                <input
                  type="checkbox"
                  checked={modal.rightsConfirmed}
                  onChange={e=>setModal({...modal,rightsConfirmed:e.target.checked})}
                />
                The Foundation owns public-use rights for this photo
              </label>
            )}
          </div>
          <div className={styles.modalFoot}>
            <button type="button" className={styles.secondaryBtn} disabled={busy} onClick={()=>setModal(null)}>
              Cancel
            </button>
            <button type="button" className={styles.primaryNavyBtn} disabled={busy} onClick={()=>void handleModalSubmit()}>
              {busy?"Saving...":modal.editIndex!==null?"Save Photo":"Add Photo"}
            </button>
          </div>
        </div>
      </div>
    )}
  </section>;
}
