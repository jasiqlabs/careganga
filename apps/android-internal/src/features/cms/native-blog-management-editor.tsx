import {useCallback,useEffect,useMemo,useState} from "react";
import {Modal,Pressable,ScrollView,StyleSheet,Switch,Text,TextInput,View} from "react-native";
import * as Crypto from "expo-crypto";
import {identityRequest} from "../identity-access/http-client";
import {NativeCustomDropdown} from "../../shared/native-custom-dropdown";
import {NativeCmsMediaUploader,type CmsPlacement} from "./native-cms-media-uploader";

async function cmsApi<T>(token:string,path:string,method:"GET"|"PUT"|"POST",body?:Record<string,unknown>):Promise<T>{
 const response=await identityRequest("/api/cms/"+path,{
  method,
  cache:"no-store",
  headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},
  ...(body?{body:JSON.stringify(body)}:{})
 });
 const data:unknown=await response.json().catch(()=>null);
 if(!response.ok){
  const msg=data&&typeof data==="object"&&"message" in data&&typeof data.message==="string"
   ?data.message:"Could not complete blog request.";
  throw Object.assign(Error(msg),{status:response.status});
 }
 return data as T;
}

type PageSummary={pageRef:string;kind:string;slug:string;title:string};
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
 title:string;
 seoTitle:string;
 seoDescription:string;
 canonicalPath?:string;
 sections:Section[];
 assets:Asset[];
};

type ArticleForm={
 pageRef:string|null;
 detail:ArticleDetail|null;
 title:string;
 category:string;
 authorLabel:string;
 readTime:string;
 excerpt:string;
 body:string;
 publishImmediately:boolean;
};

const CATEGORIES=[
 "Education","Health","Community","Success Stories","Volunteer Stories","Environment","General"
] as const;
const FILTER_CATEGORIES=["All",...CATEGORIES] as const;

const str=(v:unknown)=>typeof v==="string"?v:"";
const today=()=>new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"});
function makeSlug(title:string){
 const clean=title.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,58);
 return `${clean||"article"}-${Math.random().toString(36).slice(2,7)}`;
}

export function NativeBlogManagementEditor({
 token,
 pages,
 canManage,
 canPublish,
 onReload,
 onBack,
 onExpired
}:{
 token:string;
 pages:PageSummary[];
 canManage:boolean;
 canPublish:boolean;
 onReload:()=>Promise<void>;
 onBack:()=>void;
 onExpired:()=>void;
}){
 const [articles,setArticles]=useState<ArticleDetail[]>([]);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [mediaBusy,setMediaBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [search,setSearch]=useState("");
 const [statusFilter,setStatusFilter]=useState<"ALL"|"PUBLISHED"|"DRAFT">("ALL");
 const [categoryFilter,setCategoryFilter]=useState("All");
 const [modal,setModal]=useState<ArticleForm|null>(null);

 const articleSummaries=useMemo(()=>pages.filter(p=>p.kind==="ARTICLE"),[pages]);

 const loadAll=useCallback(async()=>{
  setLoading(true);
  try{
   const details=await Promise.all(
    articleSummaries.map(p=>cmsApi<ArticleDetail>(token,"pages/"+encodeURIComponent(p.pageRef),"GET"))
   );
   setArticles(details);
  }catch(e){
   if(typeof e==="object"&&e&&"status" in e&&(e as {status:number}).status===401){onExpired();return;}
   setError(e instanceof Error?e.message:"Could not load blog articles.");
  }finally{setLoading(false);}
 },[articleSummaries,token,onExpired]);

 useEffect(()=>{void loadAll();},[loadAll]);

 const parsed=useMemo(()=>{
  return articles.map(a=>{
   const sec=a.sections.find(s=>s.kind==="ARTICLE_BODY");
   const f=sec?.fields??{};
   const tags=Array.isArray(f.tags)?f.tags.filter((t):t is string=>typeof t==="string"):[];
   const readTime=tags.find(t=>/min\s*read/i.test(t))||"5 min read";
   return {
    raw:a,
    pageRef:a.pageRef,
    title:str(f.heading)||a.title,
    category:str(f.category)||"General",
    excerpt:str(f.excerpt)||a.seoDescription,
    body:str(f.body),
    authorLabel:str(f.authorLabel)||"Super Admin",
    readTime,
    isLive:a.publicationStatus==="EFFECTIVE"
   };
  });
 },[articles]);

 const stats=useMemo(()=>{
  const total=parsed.length;
  const live=parsed.filter(a=>a.isLive).length;
  const drafts=total-live;
  const activeCats=new Set(parsed.map(a=>a.category).filter(Boolean)).size;
  return {total,live,drafts,activeCats};
 },[parsed]);

 const filtered=useMemo(()=>{
  const q=search.trim().toLowerCase();
  return parsed.filter(a=>{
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
 },[parsed,statusFilter,categoryFilter,search]);

 function openNew(){
  setError("");
  setModal({
   pageRef:null,
   detail:null,
   title:"",
   category:"Community",
   authorLabel:"Super Admin",
   readTime:"5 min read",
   excerpt:"",
   body:"",
   publishImmediately:canPublish
  });
 }

 function openEdit(a:(typeof parsed)[number]){
  setError("");
  setModal({
   pageRef:a.pageRef,
   detail:a.raw,
   title:a.title,
   category:a.category,
   authorLabel:a.authorLabel,
   readTime:a.readTime,
   excerpt:a.excerpt,
   body:a.body,
   publishImmediately:a.isLive&&canPublish
  });
 }

 async function saveModal(){
  if(!modal||!canManage)return;
  if(mediaBusy){setError("Wait for cover image upload to finish.");return;}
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
    const created=await cmsApi<{confirmed:boolean;pageRef:string}>(token,"pages","POST",{
     requestKey:Crypto.randomUUID(),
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
    });
    targetPageRef=created.pageRef;
   }else{
    let cur=await cmsApi<ArticleDetail>(token,"pages/"+encodeURIComponent(targetPageRef),"GET");
    if(cur.status!=="DRAFT"){
     await cmsApi(token,"pages/"+encodeURIComponent(targetPageRef)+"/drafts","POST",{});
     cur=await cmsApi<ArticleDetail>(token,"pages/"+encodeURIComponent(targetPageRef),"GET");
    }
    const assets=(modal.detail?.assets??[]).map(x=>({...x,altText:title.slice(0,200)}));
    await cmsApi(token,"pages/"+encodeURIComponent(targetPageRef)+"/draft","PUT",{
     expectedVersion:cur.version,
     requestKey:Crypto.randomUUID(),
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
    });
   }

   if(modal.publishImmediately&&canPublish&&targetPageRef){
    await cmsApi(token,"pages/"+encodeURIComponent(targetPageRef)+"/submit","POST",{idempotencyKey:Crypto.randomUUID()});
    await cmsApi(token,"pages/"+encodeURIComponent(targetPageRef)+"/publish","POST",{
     idempotencyKey:Crypto.randomUUID(),
     effectiveAt:new Date().toISOString()
    });
    setNotice("Article published live to /blog.");
   }else{
    setNotice("Article saved as draft.");
   }
   setModal(null);
   await onReload();
   await loadAll();
  }catch(e){
   if(typeof e==="object"&&e&&"status" in e&&(e as {status:number}).status===401){onExpired();return;}
   setError(e instanceof Error?e.message:"Could not save article.");
  }finally{setBusy(false);}
 }

 async function togglePublish(a:(typeof parsed)[number]){
  if(!canPublish)return;
  setBusy(true);setError("");setNotice("");
  try{
   if(a.isLive){
    await cmsApi(token,"pages/"+encodeURIComponent(a.pageRef)+"/withdraw","POST",{idempotencyKey:Crypto.randomUUID()});
    setNotice(`"${a.title}" moved to Draft.`);
   }else{
    if(a.raw.status==="DRAFT"){
     await cmsApi(token,"pages/"+encodeURIComponent(a.pageRef)+"/submit","POST",{idempotencyKey:Crypto.randomUUID()});
    }
    await cmsApi(token,"pages/"+encodeURIComponent(a.pageRef)+"/publish","POST",{
     idempotencyKey:Crypto.randomUUID(),
     effectiveAt:new Date().toISOString()
    });
    setNotice(`"${a.title}" published live.`);
   }
   await onReload();
   await loadAll();
  }catch(e){
   if(typeof e==="object"&&e&&"status" in e&&(e as {status:number}).status===401){onExpired();return;}
   setError(e instanceof Error?e.message:"Could not update publication status.");
  }finally{setBusy(false);}
 }

 return (
  <ScrollView style={s.wrap} contentContainerStyle={s.content}>
   <View style={s.topRow}>
    <Pressable style={s.backBtn} onPress={onBack}><Text style={s.backText}>← Back</Text></Pressable>
    {canManage&&<Pressable style={s.btnPrimary} onPress={openNew} disabled={busy}>
     <Text style={s.btnPrimaryText}>+ Write New Article</Text>
    </Pressable>}
   </View>

   <View style={s.headerCard}>
    <Text style={s.eyebrow}>COMMUNICATION & CMS</Text>
    <Text style={s.h1}>Blogs & Articles Management</Text>
    <Text style={s.sub}>Write, publish, and manage grassroots impact stories and articles displayed live on the CareGanga public blog.</Text>
   </View>

   {!!error&&<View style={s.errBox}><Text style={s.errText}>{error}</Text></View>}
   {!!notice&&<View style={s.okBox}><Text style={s.okText}>{notice}</Text></View>}

   <View style={s.kpiGrid}>
    <View style={[s.kpiCard,{borderLeftColor:"#2563EB"}]}>
     <Text style={s.kpiLabel}>Total Articles</Text>
     <Text style={s.kpiVal}>{stats.total}</Text>
    </View>
    <View style={[s.kpiCard,{borderLeftColor:"#16A34A"}]}>
     <Text style={s.kpiLabel}>Live in Public</Text>
     <Text style={s.kpiVal}>{stats.live}</Text>
    </View>
    <View style={[s.kpiCard,{borderLeftColor:"#D97706"}]}>
     <Text style={s.kpiLabel}>Draft Stories</Text>
     <Text style={s.kpiVal}>{stats.drafts}</Text>
    </View>
    <View style={[s.kpiCard,{borderLeftColor:"#B45309"}]}>
     <Text style={s.kpiLabel}>Active Categories</Text>
     <Text style={s.kpiVal}>{stats.activeCats}</Text>
    </View>
   </View>

   <TextInput style={s.searchInput} value={search} onChangeText={setSearch}
    placeholder="Search by title, excerpt, or author..." placeholderTextColor="#94A3B8"/>

   <View style={s.statusRow}>
    {(["ALL","PUBLISHED","DRAFT"] as const).map(st=>(
     <Pressable key={st} style={[s.statusPill,statusFilter===st&&s.statusPillActive]} onPress={()=>setStatusFilter(st)}>
      <Text style={[s.statusText,statusFilter===st&&s.statusTextActive]}>
       {st==="ALL"?"All":st==="PUBLISHED"?"Published":"Draft"}
      </Text>
     </Pressable>
    ))}
   </View>

   <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.catRow}>
    {FILTER_CATEGORIES.map(cat=>(
     <Pressable key={cat} style={[s.catPill,categoryFilter===cat&&s.catPillActive]} onPress={()=>setCategoryFilter(cat)}>
      <Text style={[s.catText,categoryFilter===cat&&s.catTextActive]}>{cat}</Text>
     </Pressable>
    ))}
   </ScrollView>

   {loading?(
    <View style={s.emptyBox}><Text style={s.emptyText}>Loading blog articles...</Text></View>
   ):filtered.length===0?(
    <View style={s.emptyBox}>
     <Text style={s.emptyTitle}>No blog articles found</Text>
     <Text style={s.emptyText}>Try adjusting your filters or write a new article.</Text>
    </View>
   ):(
    filtered.map(a=>(
     <View key={a.pageRef} style={s.articleCard}>
      <View style={s.cardMeta}>
       <Text style={s.catBadge}>{a.category}</Text>
       <Text style={[s.badge,a.isLive?s.badgeLive:s.badgeDraft]}>{a.isLive?"Published":"Draft"}</Text>
      </View>
      <Text style={s.cardTitle}>{a.title}</Text>
      <Text style={s.cardExcerpt} numberOfLines={2}>{a.excerpt}</Text>
      <View style={s.cardFoot}>
       <Text style={s.metaText}>{a.authorLabel} • {a.readTime}</Text>
       <View style={s.cardActions}>
        {canManage&&<Pressable style={s.smBtn} onPress={()=>openEdit(a)} disabled={busy}>
         <Text style={s.smBtnText}>Edit</Text>
        </Pressable>}
        {canPublish&&<Pressable style={[s.smBtn,a.isLive?s.smAmber:s.smGreen]} onPress={()=>void togglePublish(a)} disabled={busy}>
         <Text style={a.isLive?s.smAmberText:s.smGreenText}>{a.isLive?"Withdraw":"Publish"}</Text>
        </Pressable>}
       </View>
      </View>
     </View>
    ))
   )}

   <Modal visible={Boolean(modal)} transparent animationType="slide" onRequestClose={()=>setModal(null)}>
    <View style={s.modalBackdrop}>
     <View style={s.modalSheet}>
      <Text style={s.modalTitle}>{modal?.pageRef?"Edit Article":"Write New Article"}</Text>
      <ScrollView showsVerticalScrollIndicator={false}>
       <Text style={s.fieldLabel}>Article Title *</Text>
       <TextInput style={s.input} value={modal?.title??""}
        onChangeText={t=>setModal(m=>m?{...m,title:t}:m)}
        placeholder="e.g. Empowering Rural Children Through Quality Education"/>

       <NativeCustomDropdown
        label="Category"
        value={modal?.category??"Community"}
        onChange={v=>setModal(m=>m?{...m,category:v}:m)}
        options={CATEGORIES.map(c=>({value:c,label:c}))}
       />

       <Text style={s.fieldLabel}>Author Name</Text>
       <TextInput style={s.input} value={modal?.authorLabel??"Super Admin"}
        onChangeText={t=>setModal(m=>m?{...m,authorLabel:t}:m)} placeholder="Super Admin"/>

       <Text style={s.fieldLabel}>Read Time</Text>
       <TextInput style={s.input} value={modal?.readTime??"5 min read"}
        onChangeText={t=>setModal(m=>m?{...m,readTime:t}:m)} placeholder="5 min read"/>

       <Text style={s.fieldLabel}>Short Excerpt *</Text>
       <TextInput style={[s.input,{minHeight:64,textAlignVertical:"top"}]} multiline
        value={modal?.excerpt??""} onChangeText={t=>setModal(m=>m?{...m,excerpt:t}:m)}
        placeholder="Brief summary of the article highlighting the key takeaway..."/>

       {modal?.detail&&modal.detail.status==="DRAFT"&&(
        <View style={{marginTop:10}}>
         <Text style={s.fieldLabel}>Cover Image</Text>
         <NativeCmsMediaUploader
          token={token}
          pageRef={modal.detail.pageRef}
          revisionRef={modal.detail.revisionRef}
          kind="ARTICLE"
          sections={modal.detail.sections}
          assets={modal.detail.assets}
          disabled={busy}
          onAttemptChange={setMediaBusy}
          onExpired={onExpired}
          onChange={(nextAssets:CmsPlacement[])=>{
           setModal(m=>m&&m.detail?{...m,detail:{...m.detail,assets:nextAssets}}:m);
          }}
         />
        </View>
       )}

       <Text style={s.fieldLabel}>Article Body Content *</Text>
       <TextInput style={[s.input,{minHeight:120,textAlignVertical:"top"}]} multiline
        value={modal?.body??""} onChangeText={t=>setModal(m=>m?{...m,body:t}:m)}
        placeholder="Write the article content here. Separate paragraphs with double newlines..."/>

       {canPublish&&(
        <View style={s.switchRow}>
         <Text style={s.switchLabel}>Publish Immediately</Text>
         <Switch value={modal?.publishImmediately??false} onValueChange={v=>setModal(m=>m?{...m,publishImmediately:v}:m)}/>
        </View>
       )}
      </ScrollView>
      <View style={s.modalFooter}>
       <Pressable style={s.btnOutline} onPress={()=>setModal(null)}><Text style={s.btnOutlineText}>Cancel</Text></Pressable>
       <Pressable style={s.btnPrimary} onPress={()=>void saveModal()} disabled={busy||mediaBusy}>
        <Text style={s.btnPrimaryText}>{busy?"Saving...":modal?.publishImmediately?"Publish Article":"Save Draft"}</Text>
       </Pressable>
      </View>
     </View>
    </View>
   </Modal>
  </ScrollView>
 );
}

const s=StyleSheet.create({
 wrap:{flex:1,backgroundColor:"#F8FAFC"},
 content:{padding:14,gap:12,paddingBottom:36},
 topRow:{flexDirection:"row",justifyContent:"space-between",alignItems:"center"},
 backBtn:{paddingVertical:7,paddingHorizontal:12,borderRadius:8,backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#CBD5E1"},
 backText:{fontSize:13,fontWeight:"600",color:"#0F172A"},
 btnPrimary:{backgroundColor:"#0F2942",paddingHorizontal:14,paddingVertical:9,borderRadius:8},
 btnPrimaryText:{color:"#FFFFFF",fontWeight:"700",fontSize:13},
 btnOutline:{backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#CBD5E1",paddingHorizontal:12,paddingVertical:9,borderRadius:8},
 btnOutlineText:{color:"#334155",fontWeight:"600",fontSize:13},
 headerCard:{backgroundColor:"#FFFFFF",borderRadius:12,padding:14,borderWidth:1,borderColor:"#E2E8F0"},
 eyebrow:{fontSize:10,fontWeight:"700",color:"#64748B",letterSpacing:0.8},
 h1:{fontSize:19,fontWeight:"800",color:"#0F172A",marginTop:2},
 sub:{fontSize:12,color:"#64748B",marginTop:3},
 kpiGrid:{flexDirection:"row",flexWrap:"wrap",gap:8},
 kpiCard:{width:"48%",backgroundColor:"#FFFFFF",borderRadius:10,padding:12,borderWidth:1,borderColor:"#E2E8F0",borderLeftWidth:4},
 kpiLabel:{fontSize:11,color:"#64748B",fontWeight:"600"},
 kpiVal:{fontSize:20,fontWeight:"800",color:"#0F172A",marginTop:2},
 searchInput:{backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#E2E8F0",borderRadius:8,paddingHorizontal:12,paddingVertical:9,fontSize:13,color:"#0F172A"},
 statusRow:{flexDirection:"row",gap:8},
 statusPill:{flex:1,paddingVertical:8,borderRadius:8,backgroundColor:"#F1F5F9",alignItems:"center"},
 statusPillActive:{backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#CBD5E1"},
 statusText:{fontSize:12,fontWeight:"600",color:"#64748B"},
 statusTextActive:{color:"#0F172A"},
 catRow:{gap:8,paddingVertical:2},
 catPill:{paddingHorizontal:12,paddingVertical:6,borderRadius:999,backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#E2E8F0"},
 catPillActive:{backgroundColor:"#0F2942",borderColor:"#0F2942"},
 catText:{fontSize:12,fontWeight:"600",color:"#475569"},
 catTextActive:{color:"#FFFFFF"},
 emptyBox:{backgroundColor:"#FFFFFF",borderRadius:12,padding:28,borderWidth:1,borderColor:"#E2E8F0",alignItems:"center",gap:4},
 emptyTitle:{fontSize:14,fontWeight:"700",color:"#0F172A"},
 emptyText:{fontSize:12.5,color:"#64748B",textAlign:"center"},
 articleCard:{backgroundColor:"#FFFFFF",borderRadius:12,padding:14,borderWidth:1,borderColor:"#E2E8F0",gap:6},
 cardMeta:{flexDirection:"row",justifyContent:"space-between",alignItems:"center"},
 catBadge:{fontSize:11,fontWeight:"600",color:"#334155",backgroundColor:"#F1F5F9",paddingHorizontal:8,paddingVertical:2,borderRadius:999},
 badge:{fontSize:11,fontWeight:"700",paddingHorizontal:8,paddingVertical:2,borderRadius:999},
 badgeLive:{backgroundColor:"#DCFCE7",color:"#15803D"},
 badgeDraft:{backgroundColor:"#FEF3C7",color:"#B45309"},
 cardTitle:{fontSize:15,fontWeight:"700",color:"#0F172A"},
 cardExcerpt:{fontSize:12.5,color:"#64748B"},
 cardFoot:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",marginTop:4,paddingTop:8,borderTopWidth:1,borderTopColor:"#F1F5F9"},
 metaText:{fontSize:11.5,color:"#64748B",flex:1},
 cardActions:{flexDirection:"row",gap:6},
 smBtn:{paddingHorizontal:10,paddingVertical:5,borderRadius:6,backgroundColor:"#F8FAFC",borderWidth:1,borderColor:"#CBD5E1"},
 smBtnText:{fontSize:12,fontWeight:"600",color:"#334155"},
 smGreen:{backgroundColor:"#F0FDF4",borderColor:"#BBF7D0"},
 smGreenText:{fontSize:12,fontWeight:"600",color:"#15803D"},
 smAmber:{backgroundColor:"#FFFBEB",borderColor:"#FDE68A"},
 smAmberText:{fontSize:12,fontWeight:"600",color:"#B45309"},
 errBox:{backgroundColor:"#FEF2F2",borderColor:"#FECACA",borderWidth:1,borderRadius:8,padding:10},
 errText:{color:"#B91C1C",fontSize:12,fontWeight:"600"},
 okBox:{backgroundColor:"#F0FDF4",borderColor:"#BBF7D0",borderWidth:1,borderRadius:8,padding:10},
 okText:{color:"#166534",fontSize:12,fontWeight:"600"},
 modalBackdrop:{flex:1,backgroundColor:"rgba(15,23,42,0.5)",justifyContent:"flex-end"},
 modalSheet:{backgroundColor:"#FFFFFF",borderTopLeftRadius:16,borderTopRightRadius:16,padding:16,maxHeight:"90%"},
 modalTitle:{fontSize:17,fontWeight:"700",color:"#0F172A",marginBottom:10},
 fieldLabel:{fontSize:12,fontWeight:"600",color:"#334155",marginTop:10,marginBottom:4},
 input:{borderWidth:1,borderColor:"#CBD5E1",borderRadius:8,paddingHorizontal:10,paddingVertical:8,fontSize:13,color:"#0F172A",backgroundColor:"#FFFFFF"},
 switchRow:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",marginTop:12},
 switchLabel:{fontSize:13,fontWeight:"600",color:"#334155"},
 modalFooter:{flexDirection:"row",justifyContent:"flex-end",gap:10,marginTop:14,paddingTop:10,borderTopWidth:1,borderTopColor:"#E2E8F0"}
});
