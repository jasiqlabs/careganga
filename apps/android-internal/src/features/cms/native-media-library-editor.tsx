import {useMemo,useState} from "react";
import {Alert,Modal,Pressable,ScrollView,StyleSheet,Switch,Text,TextInput,View} from "react-native";
import * as Crypto from "expo-crypto";
import {identityRequest} from "../identity-access/http-client";
import {NativeCustomDropdown} from "../../shared/native-custom-dropdown";
import {NativeCmsMediaUploader,type CmsPlacement} from "./native-cms-media-uploader";

async function cmsApi<T>(token:string,path:string,method:"PUT"|"POST",body?:Record<string,unknown>):Promise<T>{
 const response=await identityRequest("/api/cms/"+path,{
  method,
  cache:"no-store",
  headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},
  ...(body?{body:JSON.stringify(body)}:{})
 });
 const data:unknown=await response.json().catch(()=>null);
 if(!response.ok){
  const msg=data&&typeof data==="object"&&"message" in data&&typeof data.message==="string"
   ?data.message:"Could not complete media library update.";
  throw Object.assign(Error(msg),{status:response.status});
 }
 return data as T;
}

type Section={kind:string;order:number;fields:Record<string,unknown>};
type Asset={fileRef:string;version:number;role:string;altText:string;order:number};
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
 canonicalPath?:string;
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
 date:string;
 caption:string;
 visible:boolean;
 publishImmediately:boolean;
};

const CATEGORIES=[
 "General","Education","Health","Community","Livelihood","Social Welfare","Environment"
] as const;

const str=(v:unknown)=>typeof v==="string"?v:"";
const items=(v:unknown):Record<string,unknown>[]=>
 Array.isArray(v)?v.filter((x):x is Record<string,unknown>=>Boolean(x)&&typeof x==="object"&&!Array.isArray(x)):[];
const today=()=>new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"});
const itemType=(item:Record<string,unknown>):MediaTab=>{
 const t=str(item.mediaType).toUpperCase();
 return t==="VIDEO"||t==="PUBLICATION"?t:"PHOTO";
};

export function NativeMediaLibraryEditor({token,selected,canManage,canPublish,onReload,onBack,onExpired}:{
 token:string;
 selected:Detail;
 canManage:boolean;
 canPublish:boolean;
 onReload:(pageRef:string)=>Promise<void>;
 onBack:()=>void;
 onExpired:()=>void;
}){
 const [activeTab,setActiveTab]=useState<MediaTab>("PHOTO");
 const [search,setSearch]=useState("");
 const [busy,setBusy]=useState(false);
 const [mediaBusy,setMediaBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [modal,setModal]=useState<MediaForm|null>(null);

 const isDraft=selected.status==="DRAFT";
 const isSubmitted=selected.status==="SUBMITTED";
 const isLive=selected.publicationStatus==="EFFECTIVE";
 const editable=canManage&&isDraft&&!busy;

 const gallerySec=selected.sections.find(s=>s.kind==="GALLERY_GRID")??{
  kind:"GALLERY_GRID",
  order:1,
  fields:{heading:"Media & Resources",summary:"",items:[]}
 };
 const allItems=useMemo(()=>items(gallerySec.fields.items),[gallerySec.fields.items]);

 const counts=useMemo(()=>{
  let photo=0;
  let video=0;
  let pub=0;
  for(const item of allItems){
   const t=itemType(item);
   if(t==="VIDEO")video++;
   else if(t==="PUBLICATION")pub++;
   else photo++;
  }
  return {total:allItems.length,photo,video,pub};
 },[allItems]);

 const filteredItems=useMemo(()=>{
  const q=search.trim().toLowerCase();
  return allItems
   .map((item,index)=>({item,index}))
   .filter(({item})=>{
    if(itemType(item)!==activeTab)return false;
    if(!q)return true;
    return (
     str(item.title).toLowerCase().includes(q)||
     str(item.category).toLowerCase().includes(q)||
     str(item.caption).toLowerCase().includes(q)
    );
   });
 },[allItems,activeTab,search]);

 async function saveItems(nextItems:Record<string,unknown>[],nextAssets?:Asset[],publishNow=false){
  if(mediaBusy){setError("Complete or clear the active media upload before saving.");return;}
  setBusy(true);setError("");setNotice("");
  try{
   const baseFields=gallerySec.fields??{};
   const nextSections=selected.sections.some(s=>s.kind==="GALLERY_GRID")
    ?selected.sections.map(s=>s.kind==="GALLERY_GRID"?{...s,fields:{...baseFields,items:nextItems}}:s)
    :[...selected.sections,{kind:"GALLERY_GRID",order:1,fields:{...baseFields,items:nextItems}}];
   await cmsApi(token,"pages/"+encodeURIComponent(selected.pageRef)+"/draft","PUT",{
    expectedVersion:selected.version,
    requestKey:Crypto.randomUUID(),
    content:{
     kind:selected.kind,
     slug:selected.slug,
     title:selected.title,
     seoTitle:selected.seoTitle,
     seoDescription:selected.seoDescription,
     canonicalPath:selected.canonicalPath||"/gallery",
     sections:nextSections,
     assets:nextAssets??selected.assets
    }
   });
   if(publishNow&&canPublish){
    await cmsApi(token,"pages/"+encodeURIComponent(selected.pageRef)+"/submit","POST",{
     idempotencyKey:Crypto.randomUUID()
    });
    await cmsApi(token,"pages/"+encodeURIComponent(selected.pageRef)+"/publish","POST",{
     idempotencyKey:Crypto.randomUUID(),
     effectiveAt:new Date().toISOString()
    });
    setNotice("Saved and published live to /gallery, /videos, and /publications.");
   }else{
    setNotice("Draft saved. Tap Publish Live when ready.");
   }
   await onReload(selected.pageRef);
  }catch(e){
   if(typeof e==="object"&&e&&"status" in e&&(e as {status:number}).status===401){onExpired();return;}
   setError(e instanceof Error?e.message:"Could not save media item.");
  }finally{setBusy(false);}
 }

 async function ensureDraft(){
  setBusy(true);setError("");setNotice("");
  try{
   await cmsApi(token,"pages/"+encodeURIComponent(selected.pageRef)+"/drafts","POST",{});
   setNotice("New draft created. You can now edit media items.");
   await onReload(selected.pageRef);
  }catch(e){
   if(typeof e==="object"&&e&&"status" in e&&(e as {status:number}).status===401){onExpired();return;}
   setError(e instanceof Error?e.message:"Could not create draft.");
  }finally{setBusy(false);}
 }

 async function submitOrPublish(mode:"submit"|"publish"){
  setBusy(true);setError("");setNotice("");
  try{
   await cmsApi(token,"pages/"+encodeURIComponent(selected.pageRef)+"/"+mode,"POST",{
    idempotencyKey:Crypto.randomUUID(),
    ...(mode==="publish"?{effectiveAt:new Date().toISOString()}:{})
   });
   setNotice(mode==="publish"?"Published live to /gallery, /videos, and /publications.":"Submitted for review.");
   await onReload(selected.pageRef);
  }catch(e){
   if(typeof e==="object"&&e&&"status" in e&&(e as {status:number}).status===401){onExpired();return;}
   setError(e instanceof Error?e.message:`Could not ${mode}.`);
  }finally{setBusy(false);}
 }

 function openAdd(){
  if(allItems.length>=12){
   setError("Backend supports up to 12 media items total. Delete an existing item first.");
   return;
  }
  setError("");
  setModal({
   editIndex:null,
   mediaType:activeTab,
   title:"",
   category:"General",
   date:today(),
   caption:"",
   visible:true,
   publishImmediately:canPublish
  });
 }

 function openEdit(item:Record<string,unknown>,index:number){
  setError("");
  setModal({
   editIndex:index,
   mediaType:itemType(item),
   title:str(item.title),
   category:str(item.category)||"General",
   date:str(item.asOfDate)||str(item.date)||today(),
   caption:str(item.caption),
   visible:item.visible!==false,
   publishImmediately:canPublish
  });
 }

 async function saveModal(){
  if(!modal)return;
  const title=modal.title.trim();
  if(title.length<3){setError("Title must be at least 3 characters.");return;}
  const date=modal.date.trim()||today();
  if(date>today()){setError("Date cannot be in the future.");return;}
  const itemPayload:Record<string,unknown>={
   title,
   caption:modal.caption.trim(),
   category:modal.category.trim()||"General",
   mediaType:modal.mediaType,
   source:"CareGanga Media Library",
   asOfDate:date,
   date,
   visible:modal.visible
  };
  const nextItems=modal.editIndex!==null
   ?allItems.map((it,idx)=>idx===modal.editIndex?itemPayload:it)
   :[...allItems,itemPayload];
  setModal(null);
  await saveItems(nextItems,undefined,modal.publishImmediately);
 }

 function confirmDelete(index:number,title:string){
  Alert.alert("Delete Media Item",`Remove "${title||"Untitled"}" from Media Library?`,[
   {text:"Cancel",style:"cancel"},
   {text:"Delete",style:"destructive",onPress:()=>void saveItems(allItems.filter((_,i)=>i!==index))}
  ]);
 }

 const addLabel=activeTab==="PHOTO"?"+ Add Photo":activeTab==="VIDEO"?"+ Add Video":"+ Add Publication";

 return (
  <ScrollView style={s.wrap} contentContainerStyle={s.content}>
   <View style={s.topRow}>
    <Pressable style={s.backBtn} onPress={onBack}><Text style={s.backText}>← All Pages</Text></Pressable>
    <Text style={s.badge}>{isLive?"LIVE":selected.status}</Text>
   </View>

   <View style={s.headerCard}>
    <View style={{flex:1}}>
     <Text style={s.h1}>Media & Resources Management</Text>
     <Text style={s.sub}>Manage photo galleries, video stories, and institutional publications shown on the public portal.</Text>
    </View>
    <View style={s.actionRow}>
     {!isDraft&&!isSubmitted&&canManage&&<Pressable style={s.btnOutline} onPress={()=>void ensureDraft()} disabled={busy}>
      <Text style={s.btnOutlineText}>Create New Draft</Text>
     </Pressable>}
     {isDraft&&canManage&&<Pressable style={s.btnOutline} onPress={()=>void submitOrPublish("submit")} disabled={busy}>
      <Text style={s.btnOutlineText}>Submit</Text>
     </Pressable>}
     {isSubmitted&&canPublish&&<Pressable style={s.btnPrimary} onPress={()=>void submitOrPublish("publish")} disabled={busy}>
      <Text style={s.btnPrimaryText}>Publish Live</Text>
     </Pressable>}
     {editable&&<Pressable style={s.btnGreen} onPress={openAdd} disabled={busy}>
      <Text style={s.btnGreenText}>{addLabel}</Text>
     </Pressable>}
    </View>
   </View>

   {!!error&&<View style={s.errBox}><Text style={s.errText}>{error}</Text></View>}
   {!!notice&&<View style={s.okBox}><Text style={s.okText}>{notice}</Text></View>}

   <View style={s.kpiGrid}>
    <View style={[s.kpiCard,{borderLeftColor:"#2563EB"}]}>
     <Text style={s.kpiLabel}>Total Media Items</Text>
     <Text style={s.kpiVal}>{counts.total}</Text>
    </View>
    <View style={[s.kpiCard,{borderLeftColor:"#16A34A"}]}>
     <Text style={s.kpiLabel}>Photo Gallery</Text>
     <Text style={s.kpiVal}>{counts.photo}</Text>
    </View>
    <View style={[s.kpiCard,{borderLeftColor:"#D97706"}]}>
     <Text style={s.kpiLabel}>Videos Library</Text>
     <Text style={s.kpiVal}>{counts.video}</Text>
    </View>
    <View style={[s.kpiCard,{borderLeftColor:"#7C3AED"}]}>
     <Text style={s.kpiLabel}>Publications & Reports</Text>
     <Text style={s.kpiVal}>{counts.pub}</Text>
    </View>
   </View>

   <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabRow}>
    {([
     ["PHOTO",`Photo Gallery (${counts.photo})`],
     ["VIDEO",`Videos Library (${counts.video})`],
     ["PUBLICATION",`Publications & Reports (${counts.pub})`]
    ] as [MediaTab,string][]).map(([tab,label])=>(
     <Pressable key={tab} style={[s.tab,activeTab===tab&&s.tabActive]} onPress={()=>setActiveTab(tab)}>
      <Text style={[s.tabText,activeTab===tab&&s.tabTextActive]}>{label}</Text>
     </Pressable>
    ))}
   </ScrollView>

   <TextInput style={s.searchInput} value={search} onChangeText={setSearch}
    placeholder="Search items by title..." placeholderTextColor="#94A3B8"/>

   {filteredItems.length===0?(
    <View style={s.emptyBox}>
     <Text style={s.emptyText}>
      {search.trim()
       ?"No media items match your search."
       :activeTab==="PHOTO"
        ?'No gallery photos found. Tap "+ Add Photo" above to upload the first one.'
        :activeTab==="VIDEO"
         ?'No videos found. Tap "+ Add Video" above to upload the first one.'
         :'No publications found. Tap "+ Add Publication" above to upload the first one.'}
     </Text>
    </View>
   ):(
    filteredItems.map(({item,index})=>{
     const title=str(item.title)||"Untitled";
     const cat=str(item.category)||"General";
     const date=str(item.asOfDate)||str(item.date)||"—";
     const caption=str(item.caption);
     const vis=item.visible!==false;
     return (
      <View key={index} style={s.itemCard}>
       <View style={s.itemTop}>
        <View style={{flex:1}}>
         <Text style={s.itemTitle}>{title}</Text>
         <View style={s.metaRow}>
          <Text style={s.catBadge}>{cat}</Text>
          <Text style={s.dateText}>{date}</Text>
          <Text style={[s.statusPill,vis?s.statusLive:s.statusHidden]}>{vis?"Active":"Hidden"}</Text>
         </View>
        </View>
        <Switch value={vis} disabled={!editable} onValueChange={val=>{
         const next=allItems.map((it,idx)=>idx===index?{...it,visible:val}:it);
         void saveItems(next);
        }}/>
       </View>
       {!!caption&&<Text style={s.caption} numberOfLines={2}>{caption}</Text>}
       {editable&&(
        <View style={s.itemActions}>
         <Pressable style={s.smBtn} onPress={()=>openEdit(item,index)}><Text style={s.smBtnText}>Edit</Text></Pressable>
         <Pressable style={[s.smBtn,s.smBtnDanger]} onPress={()=>confirmDelete(index,title)}><Text style={s.smBtnDangerText}>Delete</Text></Pressable>
        </View>
       )}
      </View>
     );
    })
   )}

   {editable&&(
    <View style={s.uploaderWrap}>
     <Text style={s.sectionTitle}>Media Files (Photo / Video / PDF)</Text>
     <NativeCmsMediaUploader
      token={token}
      pageRef={selected.pageRef}
      revisionRef={selected.revisionRef}
      kind="GALLERY"
      sections={selected.sections}
      assets={selected.assets}
      disabled={!editable}
      onAttemptChange={setMediaBusy}
      onExpired={onExpired}
      onChange={(nextAssets:CmsPlacement[])=>void saveItems(allItems,nextAssets)}
     />
    </View>
   )}

   <Modal visible={Boolean(modal)} transparent animationType="slide" onRequestClose={()=>setModal(null)}>
    <View style={s.modalBackdrop}>
     <View style={s.modalSheet}>
      <Text style={s.modalTitle}>
       {modal?.editIndex!==null?"Edit Media Item":modal?.mediaType==="VIDEO"?"Add Video":modal?.mediaType==="PUBLICATION"?"Add Publication":"Add Photo"}
      </Text>
      <ScrollView showsVerticalScrollIndicator={false}>
       <Text style={s.fieldLabel}>Title *</Text>
       <TextInput style={s.input} value={modal?.title??""}
        onChangeText={t=>setModal(m=>m?{...m,title:t}:m)} placeholder="e.g. Annual Nutrition Drive 2026"/>

       <NativeCustomDropdown
        label="Category"
        value={modal?.category??"General"}
        onChange={v=>setModal(m=>m?{...m,category:v}:m)}
        options={CATEGORIES.map(c=>({value:c,label:c}))}
       />

       <Text style={s.fieldLabel}>Date (YYYY-MM-DD)</Text>
       <TextInput style={s.input} value={modal?.date??today()}
        onChangeText={t=>setModal(m=>m?{...m,date:t}:m)} placeholder="YYYY-MM-DD"/>

       <Text style={s.fieldLabel}>Description</Text>
       <TextInput style={[s.input,{minHeight:80,textAlignVertical:"top"}]} multiline
        value={modal?.caption??""} onChangeText={t=>setModal(m=>m?{...m,caption:t}:m)}
        placeholder="Brief description of this item..."/>

       <View style={s.switchRow}>
        <Text style={s.switchLabel}>Visible on public portal</Text>
        <Switch value={modal?.visible??true} onValueChange={v=>setModal(m=>m?{...m,visible:v}:m)}/>
       </View>

       {canPublish&&(
        <View style={s.switchRow}>
         <Text style={s.switchLabel}>Publish live immediately</Text>
         <Switch value={modal?.publishImmediately??false} onValueChange={v=>setModal(m=>m?{...m,publishImmediately:v}:m)}/>
        </View>
       )}
      </ScrollView>
      <View style={s.modalFooter}>
       <Pressable style={s.btnOutline} onPress={()=>setModal(null)}><Text style={s.btnOutlineText}>Cancel</Text></Pressable>
       <Pressable style={s.btnGreen} onPress={()=>void saveModal()} disabled={busy}>
        <Text style={s.btnGreenText}>{modal?.editIndex!==null?"Save Changes":"Create Item"}</Text>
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
 backBtn:{paddingVertical:6,paddingHorizontal:10,borderRadius:8,backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#E2E8F0"},
 backText:{fontSize:13,fontWeight:"600",color:"#0F172A"},
 badge:{fontSize:11,fontWeight:"700",color:"#166534",backgroundColor:"#DCFCE7",paddingHorizontal:10,paddingVertical:4,borderRadius:999},
 headerCard:{backgroundColor:"#FFFFFF",borderRadius:12,padding:14,borderWidth:1,borderColor:"#E2E8F0",gap:10},
 h1:{fontSize:18,fontWeight:"700",color:"#0F172A"},
 sub:{fontSize:12,color:"#64748B",marginTop:2},
 actionRow:{flexDirection:"row",flexWrap:"wrap",gap:8},
 btnGreen:{backgroundColor:"#16A34A",paddingHorizontal:14,paddingVertical:9,borderRadius:8},
 btnGreenText:{color:"#FFFFFF",fontWeight:"700",fontSize:13},
 btnPrimary:{backgroundColor:"#2563EB",paddingHorizontal:14,paddingVertical:9,borderRadius:8},
 btnPrimaryText:{color:"#FFFFFF",fontWeight:"700",fontSize:13},
 btnOutline:{backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#CBD5E1",paddingHorizontal:12,paddingVertical:9,borderRadius:8},
 btnOutlineText:{color:"#334155",fontWeight:"600",fontSize:13},
 kpiGrid:{flexDirection:"row",flexWrap:"wrap",gap:8},
 kpiCard:{width:"48%",backgroundColor:"#FFFFFF",borderRadius:10,padding:12,borderWidth:1,borderColor:"#E2E8F0",borderLeftWidth:4},
 kpiLabel:{fontSize:11,color:"#64748B",fontWeight:"600"},
 kpiVal:{fontSize:20,fontWeight:"800",color:"#0F172A",marginTop:2},
 tabRow:{gap:8,paddingVertical:2},
 tab:{paddingHorizontal:12,paddingVertical:8,borderRadius:8,backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#E2E8F0"},
 tabActive:{backgroundColor:"#ECFDF5",borderColor:"#86EFAC"},
 tabText:{fontSize:12,fontWeight:"600",color:"#64748B"},
 tabTextActive:{color:"#15803D"},
 searchInput:{backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#E2E8F0",borderRadius:8,paddingHorizontal:12,paddingVertical:9,fontSize:13,color:"#0F172A"},
 emptyBox:{backgroundColor:"#FFFFFF",borderRadius:12,padding:24,borderWidth:1,borderColor:"#E2E8F0",alignItems:"center"},
 emptyText:{fontSize:13,color:"#64748B",textAlign:"center"},
 itemCard:{backgroundColor:"#FFFFFF",borderRadius:12,padding:12,borderWidth:1,borderColor:"#E2E8F0",gap:8},
 itemTop:{flexDirection:"row",justifyContent:"space-between",alignItems:"flex-start",gap:8},
 itemTitle:{fontSize:14,fontWeight:"700",color:"#0F172A"},
 metaRow:{flexDirection:"row",alignItems:"center",flexWrap:"wrap",gap:6,marginTop:4},
 catBadge:{fontSize:11,fontWeight:"600",color:"#475569",backgroundColor:"#F1F5F9",paddingHorizontal:8,paddingVertical:2,borderRadius:999},
 dateText:{fontSize:11,color:"#64748B"},
 statusPill:{fontSize:11,fontWeight:"700",paddingHorizontal:8,paddingVertical:2,borderRadius:999},
 statusLive:{color:"#15803D",backgroundColor:"#DCFCE7"},
 statusHidden:{color:"#475569",backgroundColor:"#F1F5F9"},
 caption:{fontSize:12,color:"#475569"},
 itemActions:{flexDirection:"row",gap:8},
 smBtn:{paddingHorizontal:12,paddingVertical:6,borderRadius:6,backgroundColor:"#F8FAFC",borderWidth:1,borderColor:"#CBD5E1"},
 smBtnText:{fontSize:12,fontWeight:"600",color:"#334155"},
 smBtnDanger:{backgroundColor:"#FEF2F2",borderColor:"#FECACA"},
 smBtnDangerText:{fontSize:12,fontWeight:"600",color:"#DC2626"},
 uploaderWrap:{backgroundColor:"#FFFFFF",borderRadius:12,padding:12,borderWidth:1,borderColor:"#E2E8F0",gap:8},
 sectionTitle:{fontSize:14,fontWeight:"700",color:"#0F172A"},
 errBox:{backgroundColor:"#FEF2F2",borderColor:"#FECACA",borderWidth:1,borderRadius:8,padding:10},
 errText:{color:"#B91C1C",fontSize:12,fontWeight:"600"},
 okBox:{backgroundColor:"#F0FDF4",borderColor:"#BBF7D0",borderWidth:1,borderRadius:8,padding:10},
 okText:{color:"#166534",fontSize:12,fontWeight:"600"},
 modalBackdrop:{flex:1,backgroundColor:"rgba(15,23,42,0.5)",justifyContent:"flex-end"},
 modalSheet:{backgroundColor:"#FFFFFF",borderTopLeftRadius:16,borderTopRightRadius:16,padding:16,maxHeight:"88%"},
 modalTitle:{fontSize:17,fontWeight:"700",color:"#0F172A",marginBottom:12},
 fieldLabel:{fontSize:12,fontWeight:"600",color:"#334155",marginTop:10,marginBottom:4},
 input:{borderWidth:1,borderColor:"#CBD5E1",borderRadius:8,paddingHorizontal:10,paddingVertical:8,fontSize:13,color:"#0F172A",backgroundColor:"#FFFFFF"},
 switchRow:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",marginTop:12},
 switchLabel:{fontSize:13,fontWeight:"600",color:"#334155"},
 modalFooter:{flexDirection:"row",justifyContent:"flex-end",gap:10,marginTop:14,paddingTop:10,borderTopWidth:1,borderTopColor:"#E2E8F0"}
});
