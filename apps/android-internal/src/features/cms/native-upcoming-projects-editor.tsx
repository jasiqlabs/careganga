import {useCallback,useEffect,useMemo,useState} from "react";
import {Alert,Modal,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from "react-native";
import * as Crypto from "expo-crypto";
import {identityRequest} from "../identity-access/http-client";
import {NativeCustomDropdown} from "../../shared/native-custom-dropdown";

async function req<T>(token:string,path:string,method:"GET"|"POST"|"PUT"|"PATCH",body?:Record<string,unknown>):Promise<T>{
 const response=await identityRequest(path,{
  method,
  cache:"no-store",
  headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},
  ...(body?{body:JSON.stringify(body)}:{})
 });
 const data:unknown=await response.json().catch(()=>null);
 if(!response.ok){
  const msg=data&&typeof data==="object"&&"message" in data&&typeof data.message==="string"
   ?data.message:"Could not complete project request.";
  throw Object.assign(Error(msg),{status:response.status});
 }
 return data as T;
}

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
type PageSummary={pageRef:string;kind:string;slug:string;title:string};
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
 canonicalPath?:string;
 sections:Section[];
 assets:Asset[];
};

const CATEGORIES=["Healthcare","Community Development","Education","Livelihood","Social Welfare","Environment"] as const;
const TODAY=()=>new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"});

export function NativeUpcomingProjectsEditor({
 token,
 pages,
 canManage,
 onReload,
 onBack,
 onExpired
}:{
 token:string;
 pages:PageSummary[];
 canManage:boolean;
 onReload:()=>Promise<void>;
 onBack:()=>void;
 onExpired:()=>void;
}){
 const [sources,setSources]=useState<ProjectSource[]>([]);
 const [aboutPage,setAboutPage]=useState<PageDetail|null>(null);
 const [homePage,setHomePage]=useState<PageDetail|null>(null);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [modal,setModal]=useState<{
  sourceRef:string|null;
  title:string;
  category:string;
  summary:string;
  launch:string;
  status:"Published"|"Draft"|"Hidden";
 }|null>(null);

 const aboutSummary=useMemo(()=>pages.find(p=>p.kind==="ABOUT"),[pages]);
 const homeSummary=useMemo(()=>pages.find(p=>p.kind==="HOME"),[pages]);

 const loadAll=useCallback(async()=>{
  setLoading(true);
  try{
   const [srcRes,aboutRes,homeRes]=await Promise.all([
    req<{sources:ProjectSource[]}>(token,"/api/cms/project-sources","GET").catch(()=>({sources:[]})),
    aboutSummary?req<PageDetail>(token,"/api/cms/pages/"+encodeURIComponent(aboutSummary.pageRef),"GET"):Promise.resolve(null),
    homeSummary?req<PageDetail>(token,"/api/cms/pages/"+encodeURIComponent(homeSummary.pageRef),"GET"):Promise.resolve(null)
   ]);
   setSources(Array.isArray(srcRes.sources)?srcRes.sources:[]);
   setAboutPage(aboutRes);
   setHomePage(homeRes);
  }catch(e){
   if(typeof e==="object"&&e&&"status" in e&&(e as {status:number}).status===401){onExpired();return;}
   setError(e instanceof Error?e.message:"Could not load upcoming projects.");
  }finally{setLoading(false);}
 },[token,aboutSummary,homeSummary,onExpired]);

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

 const stats=useMemo(()=>({
  total:sources.length,
  published:sources.filter(s=>publishedRefs.has(s.sourceRef.toLowerCase())).length,
  hidden:sources.filter(s=>!publishedRefs.has(s.sourceRef.toLowerCase())).length,
  categories:new Set(sources.map(s=>s.category.trim()).filter(Boolean)).size
 }),[sources,publishedRefs]);

 async function updateTeaserRefs(nextRefs:string[],msg:string){
  const target=aboutPage||homePage;
  if(!target){setError("About/Home page is not initialized.");return;}
  setBusy(true);setError("");setNotice("");
  try{
   let cur=await req<PageDetail>(token,"/api/cms/pages/"+encodeURIComponent(target.pageRef),"GET");
   if(cur.status!=="DRAFT"){
    await req(token,"/api/cms/pages/"+encodeURIComponent(cur.pageRef)+"/drafts","POST",{});
    cur=await req<PageDetail>(token,"/api/cms/pages/"+encodeURIComponent(cur.pageRef),"GET");
   }
   const hasTeaser=cur.sections.some(s=>s.kind==="PROJECT_TEASER");
   const nextSections=hasTeaser
    ?cur.sections.map(s=>s.kind==="PROJECT_TEASER"?{...s,fields:{heading:typeof s.fields.heading==="string"&&s.fields.heading?s.fields.heading:"Planned Projects",sourceRefs:nextRefs.slice(0,12)}}:s)
    :[...cur.sections,{kind:"PROJECT_TEASER",order:cur.sections.length,fields:{heading:"Planned Projects",sourceRefs:nextRefs.slice(0,12)}}];

   await req(token,"/api/cms/pages/"+encodeURIComponent(cur.pageRef)+"/draft","PUT",{
    expectedVersion:cur.version,
    requestKey:Crypto.randomUUID(),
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
   });
   setNotice(msg+" (Saved to CMS draft)");
   await onReload();
   await loadAll();
  }catch(e){
   if(typeof e==="object"&&e&&"status" in e&&(e as {status:number}).status===401){onExpired();return;}
   setError(e instanceof Error?e.message:"Could not update project visibility.");
  }finally{setBusy(false);}
 }

 async function saveNewProject(){
  if(!modal||!canManage)return;
  const title=modal.title.trim();
  const summary=modal.summary.trim();
  if(title.length<3){setError("Title must be at least 3 characters.");return;}
  if(summary.length<10){setError("Description must be at least 10 characters.");return;}
  setBusy(true);setError("");setNotice("");
  try{
   if(!modal.sourceRef){
    const opts=await req<{owners?:{value:string}[]}>(token,"/api/projects/options","GET").catch(()=>null);
    const ownerRef=opts?.owners?.[0]?.value;
    if(!ownerRef){setError("No eligible project owner found.");return;}
    await req(token,"/api/projects","POST",{
     requestKey:Crypto.randomUUID(),
     title,
     category:modal.category,
     summary:summary.slice(0,300),
     description:summary,
     priority:"NORMAL",
     ownerRef,
     plannedStart:modal.launch||TODAY(),
     status:"PLANNED"
    });
    setNotice(`Project "${title}" created.`);
   }else{
    const isShown=publishedRefs.has(modal.sourceRef.toLowerCase());
    if(modal.status==="Published"&&!isShown){
     await updateTeaserRefs([...Array.from(publishedRefs),modal.sourceRef.toLowerCase()],`"${title}" shown.`);
    }else if(modal.status!=="Published"&&isShown){
     await updateTeaserRefs(Array.from(publishedRefs).filter(r=>r!==modal.sourceRef!.toLowerCase()),`"${title}" hidden.`);
    }
   }
   setModal(null);
   await loadAll();
  }catch(e){
   if(typeof e==="object"&&e&&"status" in e&&(e as {status:number}).status===401){onExpired();return;}
   setError(e instanceof Error?e.message:"Could not save project.");
  }finally{setBusy(false);}
 }

 return (
  <ScrollView style={s.wrap} contentContainerStyle={s.content}>
   <View style={s.topRow}>
    <Pressable style={s.backBtn} onPress={onBack}><Text style={s.backText}>← Back</Text></Pressable>
    {canManage&&<Pressable style={s.btnGreen} onPress={()=>{
     setError("");
     setModal({sourceRef:null,title:"",category:"Healthcare",summary:"",launch:TODAY(),status:"Draft"});
    }}><Text style={s.btnGreenText}>+ Add New Project</Text></Pressable>}
   </View>

   <View style={s.headerCard}>
    <Text style={s.h1}>Upcoming Projects</Text>
    <Text style={s.sub}>Manage upcoming projects. Published projects appear on /upcoming-projects.</Text>
   </View>

   {!!error&&<View style={s.errBox}><Text style={s.errText}>{error}</Text></View>}
   {!!notice&&<View style={s.okBox}><Text style={s.okText}>{notice}</Text></View>}

   <View style={s.kpiGrid}>
    {[
     ["Total Projects",stats.total,"#2563EB"],
     ["Published",stats.published,"#16A34A"],
     ["Hidden",stats.hidden,"#D97706"],
     ["Categories",stats.categories,"#7C3AED"]
    ].map(([lbl,val,clr])=>(
     <View key={String(lbl)} style={[s.kpiCard,{borderLeftColor:String(clr)}]}>
      <Text style={s.kpiLabel}>{lbl}</Text>
      <Text style={s.kpiVal}>{val}</Text>
     </View>
    ))}
   </View>

   {loading?(
    <View style={s.emptyBox}><Text style={s.emptyText}>Loading upcoming projects...</Text></View>
   ):sources.length===0?(
    <View style={s.emptyBox}><Text style={s.emptyText}>No eligible projects found.</Text></View>
   ):(
    sources.map((src,idx)=>{
     const isPub=publishedRefs.has(src.sourceRef.toLowerCase());
     return (
      <View key={src.sourceRef} style={s.card}>
       <View style={s.cardTop}>
        <Text style={s.catText}>#{idx+1} • {src.category.toUpperCase()}</Text>
        <Text style={[s.badge,isPub?s.badgePub:s.badgeHidden]}>{isPub?"PUBLISHED":"HIDDEN"}</Text>
       </View>
       <Text style={s.cardTitle}>{src.title}</Text>
       <Text style={s.cardMeta}>{src.launch||"Jan 2026"} | {src.area}</Text>
       {canManage&&(
        <View style={s.cardActions}>
         <Pressable style={s.smBtn} onPress={()=>setModal({
          sourceRef:src.sourceRef,
          title:src.title,
          category:src.category,
          summary:src.summary,
          launch:src.launch||TODAY(),
          status:isPub?"Published":"Hidden"
         })}><Text style={s.smBtnText}>Edit</Text></Pressable>
         <Pressable style={s.smBtn} onPress={()=>{
          const cur=Array.from(publishedRefs);
          const next=isPub?cur.filter(r=>r!==src.sourceRef.toLowerCase()):[...cur,src.sourceRef.toLowerCase()];
          void updateTeaserRefs(next,isPub?`"${src.title}" hidden.`:`"${src.title}" shown.`);
         }} disabled={busy}><Text style={s.smBtnText}>{isPub?"Hide":"Show"}</Text></Pressable>
         <Pressable style={[s.smBtn,s.smDanger]} onPress={()=>{
          Alert.alert("Remove Project",`Remove "${src.title}" from Upcoming Projects?`,[
           {text:"Cancel",style:"cancel"},
           {text:"Delete",style:"destructive",onPress:()=>void updateTeaserRefs(Array.from(publishedRefs).filter(r=>r!==src.sourceRef.toLowerCase()),`"${src.title}" removed.`)}
          ]);
         }} disabled={busy}><Text style={s.smDangerText}>Delete</Text></Pressable>
        </View>
       )}
      </View>
     );
    })
   )}

   <Modal visible={Boolean(modal)} transparent animationType="slide" onRequestClose={()=>setModal(null)}>
    <View style={s.modalBackdrop}>
     <View style={s.modalSheet}>
      <Text style={s.modalTitle}>{modal?.sourceRef?"Edit Project":"Add New Project"}</Text>
      <ScrollView showsVerticalScrollIndicator={false}>
       <Text style={s.fieldLabel}>Title *</Text>
       <TextInput style={s.input} value={modal?.title??""} onChangeText={t=>setModal(m=>m?{...m,title:t}:m)} placeholder="Project title"/>
       <NativeCustomDropdown label="Category *" value={modal?.category??"Healthcare"} onChange={v=>setModal(m=>m?{...m,category:v}:m)} options={CATEGORIES.map(c=>({value:c,label:c}))}/>
       <Text style={s.fieldLabel}>Expected Start Date</Text>
       <TextInput style={s.input} value={modal?.launch??TODAY()} onChangeText={t=>setModal(m=>m?{...m,launch:t}:m)} placeholder="YYYY-MM-DD"/>
       <NativeCustomDropdown label="Project Status" value={modal?.status??"Draft"} onChange={v=>setModal(m=>m?{...m,status:v as "Published"|"Draft"|"Hidden"}:m)} options={[{value:"Published",label:"Published"},{value:"Draft",label:"Draft"},{value:"Hidden",label:"Hidden"}]}/>
       <Text style={s.fieldLabel}>Description *</Text>
       <TextInput style={[s.input,{minHeight:90,textAlignVertical:"top"}]} multiline value={modal?.summary??""} onChangeText={t=>setModal(m=>m?{...m,summary:t}:m)} placeholder="Project summary..."/>
      </ScrollView>
      <View style={s.modalFooter}>
       <Pressable style={s.btnOutline} onPress={()=>setModal(null)}><Text style={s.btnOutlineText}>Cancel</Text></Pressable>
       <Pressable style={s.btnGreen} onPress={()=>void saveNewProject()} disabled={busy}><Text style={s.btnGreenText}>Save Project</Text></Pressable>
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
 btnGreen:{backgroundColor:"#16A34A",paddingHorizontal:14,paddingVertical:9,borderRadius:8},
 btnGreenText:{color:"#FFFFFF",fontWeight:"700",fontSize:13},
 btnOutline:{backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#CBD5E1",paddingHorizontal:12,paddingVertical:9,borderRadius:8},
 btnOutlineText:{color:"#334155",fontWeight:"600",fontSize:13},
 headerCard:{backgroundColor:"#FFFFFF",borderRadius:12,padding:14,borderWidth:1,borderColor:"#E2E8F0"},
 h1:{fontSize:19,fontWeight:"800",color:"#0F172A"},
 sub:{fontSize:12,color:"#64748B",marginTop:2},
 kpiGrid:{flexDirection:"row",flexWrap:"wrap",gap:8},
 kpiCard:{width:"48%",backgroundColor:"#FFFFFF",borderRadius:10,padding:12,borderWidth:1,borderColor:"#E2E8F0",borderLeftWidth:4},
 kpiLabel:{fontSize:11,color:"#64748B",fontWeight:"600"},
 kpiVal:{fontSize:20,fontWeight:"800",color:"#0F172A",marginTop:2},
 emptyBox:{backgroundColor:"#FFFFFF",borderRadius:12,padding:24,borderWidth:1,borderColor:"#E2E8F0",alignItems:"center"},
 emptyText:{fontSize:12.5,color:"#64748B"},
 card:{backgroundColor:"#FFFFFF",borderRadius:12,padding:12,borderWidth:1,borderColor:"#E2E8F0",gap:6},
 cardTop:{flexDirection:"row",justifyContent:"space-between",alignItems:"center"},
 catText:{fontSize:11,fontWeight:"700",color:"#64748B"},
 badge:{fontSize:10.5,fontWeight:"800",paddingHorizontal:8,paddingVertical:2,borderRadius:999},
 badgePub:{backgroundColor:"#DCFCE7",color:"#15803D"},
 badgeHidden:{backgroundColor:"#FEF3C7",color:"#B45309"},
 cardTitle:{fontSize:14.5,fontWeight:"700",color:"#0F172A"},
 cardMeta:{fontSize:12,color:"#64748B"},
 cardActions:{flexDirection:"row",gap:8,marginTop:4},
 smBtn:{paddingHorizontal:12,paddingVertical:6,borderRadius:6,backgroundColor:"#F8FAFC",borderWidth:1,borderColor:"#CBD5E1"},
 smBtnText:{fontSize:12,fontWeight:"600",color:"#334155"},
 smDanger:{backgroundColor:"#FEF2F2",borderColor:"#FECACA"},
 smDangerText:{fontSize:12,fontWeight:"600",color:"#DC2626"},
 errBox:{backgroundColor:"#FEF2F2",borderColor:"#FECACA",borderWidth:1,borderRadius:8,padding:10},
 errText:{color:"#B91C1C",fontSize:12,fontWeight:"600"},
 okBox:{backgroundColor:"#F0FDF4",borderColor:"#BBF7D0",borderWidth:1,borderRadius:8,padding:10},
 okText:{color:"#166534",fontSize:12,fontWeight:"600"},
 modalBackdrop:{flex:1,backgroundColor:"rgba(15,23,42,0.5)",justifyContent:"flex-end"},
 modalSheet:{backgroundColor:"#FFFFFF",borderTopLeftRadius:16,borderTopRightRadius:16,padding:16,maxHeight:"88%"},
 modalTitle:{fontSize:17,fontWeight:"700",color:"#0F172A",marginBottom:10},
 fieldLabel:{fontSize:12,fontWeight:"600",color:"#334155",marginTop:10,marginBottom:4},
 input:{borderWidth:1,borderColor:"#CBD5E1",borderRadius:8,paddingHorizontal:10,paddingVertical:8,fontSize:13,color:"#0F172A"},
 modalFooter:{flexDirection:"row",justifyContent:"flex-end",gap:10,marginTop:14,paddingTop:10,borderTopWidth:1,borderTopColor:"#E2E8F0"}
});
