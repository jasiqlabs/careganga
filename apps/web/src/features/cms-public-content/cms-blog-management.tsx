"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {
  BookOpen,
  CheckCircle2,
  Edit3,
  ExternalLink,
  FileText,
  PenLine,
  Plus,
  Search,
  Upload,
  X
} from "lucide-react";
import {CustomDropdown} from "../../shared/custom-dropdown";
import {useCmsPageList} from "./cms-admin-workspace";
import styles from "./cms-blog-management.module.css";

type Section={kind:string;order:number;fields:Record<string,unknown>};
type Asset={fileRef:string;version:number;role:string;altText:string;order:number};
type ArticleDetail={
  pageRef:string;
  kind:string;
  slug:string;
  version:number;
  revisionRef:string;
  status:string;
  publicationStatus:string;
  approvalCaseRef?:string|null;
  title:string;
  seoTitle:string;
  seoDescription:string;
  canonicalPath:string;
  sections:Section[];
  assets:Asset[];
  updatedAt?:string;
};

type ArticleForm={
  pageRef:string|null;
  title:string;
  category:string;
  authorLabel:string;
  readTime:string;
  excerpt:string;
  body:string;
  coverAsset:Asset|null;
  coverPreviewUrl:string;
  pendingFile:File|null;
  publishImmediately:boolean;
};

const CATEGORIES=[
  "Education",
  "Health",
  "Community",
  "Success Stories",
  "Volunteer Stories",
  "Environment",
  "General"
] as const;

const FILTER_CATEGORIES=["All",...CATEGORIES] as const;

const str=(v:unknown)=>typeof v==="string"?v:"";
const today=()=>new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"});

function makeSlug(title:string){
  const clean=title.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,58);
  const base=clean||"article";
  const suffix=Math.random().toString(36).slice(2,7);
  return `${base}-${suffix}`;
}

async function api<T>(path:string,init?:RequestInit):Promise<T>{
  const res=await fetch("/api/cms/"+path,{cache:"no-store",...init});
  const data=await res.json().catch(()=>null);
  if(!res.ok){
    const msg=data&&typeof data==="object"&&"message" in data&&typeof data.message==="string"
      ?data.message:"Could not complete blog request.";
    throw Error(msg);
  }
  return data as T;
}

export function CmsBlogManagementEditor({
  canManage,
  canPublish,
  defaultAuthor="Super Admin"
}:{
  canManage:boolean;
  canPublish:boolean;
  defaultAuthor?:string;
}){
  const {pages,refresh}=useCmsPageList();
  const [articles,setArticles]=useState<ArticleDetail[]>([]);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [uploading,setUploading]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [search,setSearch]=useState("");
  const [statusFilter,setStatusFilter]=useState<"ALL"|"PUBLISHED"|"DRAFT">("ALL");
  const [categoryFilter,setCategoryFilter]=useState<string>("All");
  const [modal,setModal]=useState<ArticleForm|null>(null);
  const fileRef=useRef<HTMLInputElement|null>(null);

  const articleSummaries=useMemo(
    ()=>pages.filter(p=>p.kind==="ARTICLE"),
    [pages]
  );

  const loadAll=useCallback(async()=>{
    setLoading(true);
    try{
      const details=await Promise.all(
        articleSummaries.map(p=>api<ArticleDetail>("pages/"+encodeURIComponent(p.pageRef)))
      );
      setArticles(details);
    }catch(e){
      setError(e instanceof Error?e.message:"Could not load blog articles.");
    }finally{
      setLoading(false);
    }
  },[articleSummaries]);

  useEffect(()=>{void loadAll();},[loadAll]);

  const parsedArticles=useMemo(()=>{
    return articles.map(a=>{
      const sec=a.sections.find(s=>s.kind==="ARTICLE_BODY");
      const f=sec?.fields??{};
      const tags=Array.isArray(f.tags)?f.tags.filter((t):t is string=>typeof t==="string"):[];
      const readTime=tags.find(t=>/min\s*read/i.test(t))||"5 min read";
      const cover=a.assets.find(x=>x.role==="ARTICLE")??null;
      const isLive=a.publicationStatus==="EFFECTIVE";
      return {
        raw:a,
        pageRef:a.pageRef,
        slug:a.slug,
        title:str(f.heading)||a.title,
        category:str(f.category)||"General",
        excerpt:str(f.excerpt)||a.seoDescription,
        body:str(f.body),
        authorLabel:str(f.authorLabel)||defaultAuthor,
        asOfDate:str(f.asOfDate)||today(),
        readTime,
        cover,
        isLive
      };
    });
  },[articles,defaultAuthor]);

  const stats=useMemo(()=>{
    const total=parsedArticles.length;
    const live=parsedArticles.filter(a=>a.isLive).length;
    const drafts=total-live;
    const activeCats=new Set(parsedArticles.map(a=>a.category).filter(Boolean)).size;
    return {total,live,drafts,activeCats};
  },[parsedArticles]);

  const filtered=useMemo(()=>{
    const q=search.trim().toLowerCase();
    return parsedArticles.filter(a=>{
      if(statusFilter==="PUBLISHED"&&!a.isLive)return false;
      if(statusFilter==="DRAFT"&&a.isLive)return false;
      if(categoryFilter!=="All"&&a.category!==categoryFilter)return false;
      if(!q)return true;
      return (
        a.title.toLowerCase().includes(q)||
        a.excerpt.toLowerCase().includes(q)||
        a.authorLabel.toLowerCase().includes(q)
      );
    });
  },[parsedArticles,statusFilter,categoryFilter,search]);

  const openNew=()=>{
    setError("");
    setModal({
      pageRef:null,
      title:"",
      category:"Community",
      authorLabel:defaultAuthor||"Super Admin",
      readTime:"5 min read",
      excerpt:"",
      body:"",
      coverAsset:null,
      coverPreviewUrl:"",
      pendingFile:null,
      publishImmediately:canPublish
    });
  };

  const openEdit=(a:(typeof parsedArticles)[number])=>{
    setError("");
    setModal({
      pageRef:a.pageRef,
      title:a.title,
      category:a.category,
      authorLabel:a.authorLabel,
      readTime:a.readTime,
      excerpt:a.excerpt,
      body:a.body,
      coverAsset:a.cover,
      coverPreviewUrl:a.cover?`/api/cms-image-preview/${encodeURIComponent(a.cover.fileRef)}`:"",
      pendingFile:null,
      publishImmediately:a.isLive&&canPublish
    });
  };

  const uploadCoverFile=async(file:File,targetPageRef:string,targetRevisionRef:string,titleText:string):Promise<Asset>=>{
    const sha=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await file.arrayBuffer())))
      .map(b=>b.toString(16).padStart(2,"0")).join("");
    const started=await api<{status:string;uploadUrl?:string;uploadHeaders?:Record<string,string>;uploadRef:string}>(
      "media/initiate",
      {
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({pageRef:targetPageRef,revisionRef:targetRevisionRef,requestKey:crypto.randomUUID(),mime:file.type,sizeBytes:file.size,sha256:sha,rightsConfirmed:true})
      }
    );
    let fileRefId="";
    let version=1;
    if(started.status==="VALIDATED"){
      const st=await api<{cleanVerified:boolean;fileRef:string|null;validatedVersion:number|null}>("media/"+encodeURIComponent(started.uploadRef));
      if(st.cleanVerified&&st.fileRef&&st.validatedVersion){fileRefId=st.fileRef;version=st.validatedVersion;}
    }else{
      if(!started.uploadUrl)throw Error("Upload destination unavailable.");
      const put=await fetch(started.uploadUrl,{method:"PUT",headers:{"Content-Type":file.type,...(started.uploadHeaders??{})},body:file});
      if(!put.ok)throw Error("Cover image upload failed.");
      const conf=await api<{cleanVerified:boolean;status?:string;fileRef:string|null;validatedVersion:number|null}>(
        "media/"+encodeURIComponent(started.uploadRef)+"/confirm",
        {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({requestKey:crypto.randomUUID()})}
      );
      if(conf.status==="VERIFICATION_UNAVAILABLE"){
        throw Error("Security scan service is not configured/active on this server (VERIFICATION_UNAVAILABLE).");
      }
      if(!conf.cleanVerified||!conf.fileRef||!conf.validatedVersion){
        throw Error("Cover image security verification did not complete.");
      }
      fileRefId=conf.fileRef;
      version=conf.validatedVersion;
    }
    return {fileRef:fileRefId,version,role:"ARTICLE",altText:(titleText||"Blog cover image").slice(0,200),order:0};
  };

  const handleUpload=async(file:File)=>{
    if(!modal)return;
    const allowed=["image/jpeg","image/png","image/webp"];
    if(!allowed.includes(file.type)||file.size<1||file.size>10485760){
      setError("Choose a JPG, PNG, or WebP cover image under 10 MB.");
      return;
    }
    if(!modal.pageRef){
      setError("");
      setModal(m=>m?{...m,pendingFile:file,coverPreviewUrl:URL.createObjectURL(file)}:m);
      return;
    }
    setUploading(true);setError("");
    try{
      const cur=articles.find(x=>x.pageRef===modal.pageRef);
      if(!cur)throw Error("Article revision not found.");
      const asset=await uploadCoverFile(file,modal.pageRef,cur.revisionRef,modal.title.trim());
      setModal(m=>m?{
        ...m,
        coverAsset:asset,
        pendingFile:null,
        coverPreviewUrl:`/api/cms-image-preview/${encodeURIComponent(asset.fileRef)}`
      }:m);
    }catch(e){
      setError(e instanceof Error?e.message:"Could not upload cover image.");
    }finally{
      setUploading(false);
    }
  };

  const handleSave=async()=>{
    if(!modal||!canManage)return;
    const title=modal.title.trim();
    const excerpt=modal.excerpt.trim();
    const body=modal.body.trim();
    const authorLabel=modal.authorLabel.trim()||"Super Admin";
    const readTime=modal.readTime.trim()||"5 min read";
    if(title.length<3){setError("Article Title must be at least 3 characters.");return;}
    if(excerpt.length<10){setError("Short Excerpt must be at least 10 characters.");return;}
    if(body.length<20){setError("Article Body Content must be at least 20 characters.");return;}

    setBusy(true);setError("");setNotice("");
    try{
      const tags=readTime.length>=2&&readTime.length<=40?[readTime]:["5 min read"];
      const sectionPayload:Section={
        kind:"ARTICLE_BODY",
        order:0,
        fields:{
          heading:title,
          category:modal.category,
          excerpt,
          body,
          authorLabel,
          source:"CareGanga Editorial Desk",
          asOfDate:today(),
          tags
        }
      };

      let targetPageRef=modal.pageRef;
      if(!targetPageRef){
        const slug=makeSlug(title);
        const created=await api<{confirmed:boolean;pageRef:string}>("pages",{
          method:"POST",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify({
            requestKey:crypto.randomUUID(),
            content:{
              kind:"ARTICLE",
              slug,
              title,
              seoTitle:`${title} | CareGanga Blog`,
              seoDescription:excerpt.slice(0,290),
              canonicalPath:`/blog/${slug}`,
              sections:[sectionPayload],
              assets:[]
            }
          })
        });
        targetPageRef=created.pageRef;
        if(modal.pendingFile&&targetPageRef){
          const cur=await api<ArticleDetail>("pages/"+encodeURIComponent(targetPageRef));
          const uploadedAsset=await uploadCoverFile(modal.pendingFile,targetPageRef,cur.revisionRef,title);
          await api("pages/"+encodeURIComponent(targetPageRef)+"/draft",{
            method:"PUT",
            headers:{"Content-Type":"application/json"},
            body:JSON.stringify({
              expectedVersion:cur.version,
              requestKey:crypto.randomUUID(),
              content:{
                kind:"ARTICLE",
                slug:cur.slug,
                title,
                seoTitle:`${title} | CareGanga Blog`,
                seoDescription:excerpt.slice(0,290),
                canonicalPath:`/blog/${cur.slug}`,
                sections:[sectionPayload],
                assets:[uploadedAsset]
              }
            })
          });
        }
      }else{
        const cur=await api<ArticleDetail>("pages/"+encodeURIComponent(targetPageRef));
        const assets=modal.coverAsset?[{...modal.coverAsset,altText:title.slice(0,200),order:0}]:[];
        await api("pages/"+encodeURIComponent(targetPageRef)+"/draft",{
          method:"PUT",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify({
            expectedVersion:cur.version,
            requestKey:crypto.randomUUID(),
            content:{
              kind:"ARTICLE",
              slug:cur.slug,
              title,
              seoTitle:`${title} | CareGanga Blog`,
              seoDescription:excerpt.slice(0,290),
              canonicalPath:`/blog/${cur.slug}`,
              sections:[sectionPayload],
              assets
            }
          })
        });
      }

      if(modal.publishImmediately&&canPublish&&targetPageRef){
        let latest=await api<ArticleDetail>("pages/"+encodeURIComponent(targetPageRef));
        if(latest.status==="DRAFT"){
          await api("pages/"+encodeURIComponent(targetPageRef)+"/submit",{
            method:"POST",headers:{"Content-Type":"application/json"},
            body:JSON.stringify({expectedVersion:latest.version,requestKey:crypto.randomUUID()})
          });
          latest=await api<ArticleDetail>("pages/"+encodeURIComponent(targetPageRef));
        }
        if(latest.status==="SUBMITTED"&&latest.approvalCaseRef){
          try{
            await api("pages/"+encodeURIComponent(targetPageRef)+"/publish",{
              method:"POST",headers:{"Content-Type":"application/json"},
              body:JSON.stringify({expectedVersion:latest.version,caseRef:latest.approvalCaseRef,requestKey:crypto.randomUUID()})
            });
            setNotice("Article published live to /blog.");
          }catch(pubErr){
            setNotice(pubErr instanceof Error?`Article submitted for review (${pubErr.message})`:"Article submitted for review.");
          }
        }else{
          setNotice("Article submitted for review.");
        }
      }else{
        setNotice("Article saved as draft.");
      }
      setModal(null);
      await refresh();
      await loadAll();
    }catch(e){
      setError(e instanceof Error?e.message:"Could not save article.");
    }finally{
      setBusy(false);
    }
  };

  const togglePublish=async(a:(typeof parsedArticles)[number])=>{
    if(!canPublish)return;
    setBusy(true);setError("");setNotice("");
    try{
      if(a.isLive){
        await api("pages/"+encodeURIComponent(a.pageRef)+"/withdraw",{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({expectedVersion:a.raw.version,reason:"Withdrawn from Blog Management",requestKey:crypto.randomUUID()})
        });
        setNotice(`"${a.title}" moved to Draft.`);
      }else{
        const latest=await api<ArticleDetail>("pages/"+encodeURIComponent(a.pageRef));
        if(latest.status==="DRAFT"){
          await api("pages/"+encodeURIComponent(a.pageRef)+"/submit",{
            method:"POST",headers:{"Content-Type":"application/json"},
            body:JSON.stringify({expectedVersion:latest.version,requestKey:crypto.randomUUID()})
          });
          setNotice(`"${a.title}" submitted for review. Approve it from another Super Admin account, then click Publish.`);
        }else if(latest.status==="SUBMITTED"&&latest.approvalCaseRef){
          await api("pages/"+encodeURIComponent(a.pageRef)+"/publish",{
            method:"POST",headers:{"Content-Type":"application/json"},
            body:JSON.stringify({expectedVersion:latest.version,caseRef:latest.approvalCaseRef,requestKey:crypto.randomUUID()})
          });
          setNotice(`"${a.title}" published live.`);
        }else{
          setNotice(`"${a.title}" is awaiting independent approval.`);
        }
      }
      await refresh();
      await loadAll();
    }catch(e){
      setError(e instanceof Error?e.message:"Could not update article publication status.");
    }finally{
      setBusy(false);
    }
  };

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <div>
          <p className={styles.eyebrow}>COMMUNICATION &amp; CMS</p>
          <h1 className={styles.title}>Blogs &amp; Articles Management</h1>
          <p className={styles.subtitle}>Write, publish, and manage grassroots impact stories and articles displayed live on the CareGanga public blog.</p>
        </div>
        <div className={styles.headerActions}>
          <a href="/blog" target="_blank" rel="noreferrer" className={styles.btnOutline}>
            <ExternalLink size={15}/> View Public Blog
          </a>
          {canManage&&(
            <button type="button" className={styles.btnPrimary} onClick={openNew} disabled={busy}>
              <Plus size={15}/> Write New Article
            </button>
          )}
        </div>
      </div>

      {error&&<div className={styles.alertErr}>{error}</div>}
      {notice&&<div className={styles.alertOk}>{notice}</div>}

      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIcon} ${styles.kpiBlue}`}><BookOpen size={18}/></div>
          <div><p className={styles.kpiLabel}>Total Articles</p><p className={styles.kpiValue}>{stats.total}</p></div>
        </div>
        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIcon} ${styles.kpiGreen}`}><CheckCircle2 size={18}/></div>
          <div><p className={styles.kpiLabel}>Live in Public</p><p className={styles.kpiValue}>{stats.live}</p></div>
        </div>
        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIcon} ${styles.kpiAmber}`}><PenLine size={18}/></div>
          <div><p className={styles.kpiLabel}>Draft Stories</p><p className={styles.kpiValue}>{stats.drafts}</p></div>
        </div>
        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIcon} ${styles.kpiGold}`}><FileText size={18}/></div>
          <div><p className={styles.kpiLabel}>Active Categories</p><p className={styles.kpiValue}>{stats.activeCats}</p></div>
        </div>
      </div>

      <div className={styles.filterCard}>
        <div className={styles.filterTop}>
          <div className={styles.searchBox}>
            <Search size={15} className={styles.searchIcon}/>
            <input
              type="text"
              className={styles.searchInput}
              value={search}
              onChange={e=>setSearch(e.target.value)}
              placeholder="Search by title, excerpt, or author..."
            />
          </div>
          <div className={styles.statusPills}>
            {(["ALL","PUBLISHED","DRAFT"] as const).map(st=>(
              <button
                key={st}
                type="button"
                className={`${styles.statusPill} ${statusFilter===st?styles.statusPillActive:""}`}
                onClick={()=>setStatusFilter(st)}
              >
                {st==="ALL"?"All":st==="PUBLISHED"?"Published":"Draft"}
              </button>
            ))}
          </div>
        </div>
        <div className={styles.catRow}>
          {FILTER_CATEGORIES.map(cat=>(
            <button
              key={cat}
              type="button"
              className={`${styles.catPill} ${categoryFilter===cat?styles.catPillActive:""}`}
              onClick={()=>setCategoryFilter(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {loading?(
        <div className={styles.emptyCard}><p className={styles.emptyTitle}>Loading blog articles...</p></div>
      ):filtered.length===0?(
        <div className={styles.emptyCard}>
          <BookOpen size={34} className={styles.emptyIcon}/>
          <p className={styles.emptyTitle}>No blog articles found</p>
          <p className={styles.emptySub}>Try adjusting your filters or write a new article.</p>
        </div>
      ):(
        <div className={styles.listGrid}>
          {filtered.map(a=>(
            <div key={a.pageRef} className={styles.articleCard}>
              <div className={styles.cardThumb}>
                {a.cover?(
                  <img
                    src={`/api/cms-image-preview/${encodeURIComponent(a.cover.fileRef)}`}
                    alt={a.title}
                    onError={e=>{(e.currentTarget as HTMLImageElement).style.display="none";}}
                  />
                ):(
                  <BookOpen size={28} color="#94a3b8"/>
                )}
              </div>
              <div className={styles.cardBody}>
                <div className={styles.cardMeta}>
                  <span className={styles.catTag}>{a.category}</span>
                  <span className={`${styles.badge} ${a.isLive?styles.badgeLive:styles.badgeDraft}`}>
                    {a.isLive?"Published":"Draft"}
                  </span>
                </div>
                <h3 className={styles.cardTitle}>{a.title}</h3>
                <p className={styles.cardExcerpt}>{a.excerpt}</p>
                <div className={styles.cardFoot}>
                  <span>{a.authorLabel} • {a.readTime}</span>
                  <div className={styles.cardActions}>
                    {canManage&&(
                      <button type="button" className={styles.iconBtn} onClick={()=>openEdit(a)} disabled={busy}>
                        <Edit3 size={13}/> Edit
                      </button>
                    )}
                    {canPublish&&(
                      <button
                        type="button"
                        className={`${styles.iconBtn} ${a.isLive?styles.iconBtnAmber:styles.iconBtnGreen}`}
                        onClick={()=>void togglePublish(a)}
                        disabled={busy}
                      >
                        {a.isLive?"Withdraw":"Publish"}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modal&&(
        <div className={styles.modalOverlay} onClick={()=>setModal(null)}>
          <div className={styles.modal} onClick={e=>e.stopPropagation()}>
            <div className={styles.modalHead}>
              <div>
                <h2 className={styles.modalTitle}>{modal.pageRef?"Edit Article":"Write New Article"}</h2>
                <p className={styles.modalSub}>Fill in the details below to publish directly onto the public website.</p>
              </div>
              <button type="button" className={styles.closeBtn} onClick={()=>setModal(null)} aria-label="Close"><X size={16}/></button>
            </div>
            <div className={styles.modalBody}>
              <div>
                <label className={styles.fieldLabel}>Article Title *</label>
                <input
                  type="text"
                  className={styles.input}
                  value={modal.title}
                  onChange={e=>setModal(m=>m?{...m,title:e.target.value}:m)}
                  placeholder="e.g. Empowering Rural Children Through Quality Education"
                />
              </div>

              <div className={styles.row3}>
                <div>
                  <CustomDropdown
                    label="Category"
                    value={modal.category}
                    onChange={val=>setModal(m=>m?{...m,category:val}:m)}
                    options={CATEGORIES.map(c=>({value:c,label:c}))}
                  />
                </div>
                <div>
                  <label className={styles.fieldLabel}>Author Name</label>
                  <input
                    type="text"
                    className={styles.input}
                    value={modal.authorLabel}
                    onChange={e=>setModal(m=>m?{...m,authorLabel:e.target.value}:m)}
                    placeholder="Super Admin"
                  />
                </div>
                <div>
                  <label className={styles.fieldLabel}>Read Time</label>
                  <input
                    type="text"
                    className={styles.input}
                    value={modal.readTime}
                    onChange={e=>setModal(m=>m?{...m,readTime:e.target.value}:m)}
                    placeholder="5 min read"
                  />
                </div>
              </div>

              <div>
                <label className={styles.fieldLabel}>Short Excerpt *</label>
                <textarea
                  className={styles.textarea}
                  rows={2}
                  value={modal.excerpt}
                  onChange={e=>setModal(m=>m?{...m,excerpt:e.target.value}:m)}
                  placeholder="Brief summary of the article highlighting the key takeaway..."
                />
              </div>

              <div>
                <label className={styles.fieldLabel}>Cover Image</label>
                <div className={styles.uploadRow}>
                  <input
                    type="text"
                    className={styles.input}
                    readOnly
                    value={modal.pendingFile?modal.pendingFile.name:modal.coverAsset?modal.coverAsset.fileRef:"https://... or upload cover image"}
                  />
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    style={{display:"none"}}
                    onChange={e=>{
                      const f=e.target.files?.[0];
                      if(f)void handleUpload(f);
                      e.currentTarget.value="";
                    }}
                  />
                  <button
                    type="button"
                    className={styles.btnOutline}
                    disabled={uploading}
                    onClick={()=>fileRef.current?.click()}
                  >
                    <Upload size={14}/> {uploading?"Uploading...":"Upload Image"}
                  </button>
                </div>
              </div>

              <div>
                <label className={styles.fieldLabel}>Article Body Content *</label>
                <textarea
                  className={styles.textarea}
                  rows={6}
                  value={modal.body}
                  onChange={e=>setModal(m=>m?{...m,body:e.target.value}:m)}
                  placeholder="Write the article content here. Separate paragraphs with double newlines..."
                />
              </div>

              {canPublish&&(
                <label className={styles.publishBox}>
                  <div>
                    <p className={styles.publishTitle}>Publish Immediately</p>
                    <p className={styles.publishSub}>When active, this article will immediately show on the public website.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={modal.publishImmediately}
                    onChange={e=>setModal(m=>m?{...m,publishImmediately:e.target.checked}:m)}
                  />
                </label>
              )}
            </div>
            <div className={styles.modalFoot}>
              <button type="button" className={styles.btnOutline} onClick={()=>setModal(null)} disabled={busy}>Cancel</button>
              <button type="button" className={styles.btnPrimary} onClick={()=>void handleSave()} disabled={busy||uploading}>
                {busy?"Saving...":modal.publishImmediately?"Publish Article":"Save Draft"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
