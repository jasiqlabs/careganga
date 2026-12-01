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
   ?data.message:"Could not complete gallery update.";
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
 sections:Section[];
 assets:Asset[];
 publicationStatus:string;
};

type PhotoForm={
 editIndex:number|null;
 title:string;
 description:string;
 category:string;
 order:string;
 visible:boolean;
};

const DEFAULT_CATEGORIES=[
 "Education","Health","Community","Livelihood","Social Welfare","Environment","General"
] as const;

const str=(v:unknown)=>typeof v==="string"?v:"";
const items=(v:unknown):Record<string,unknown>[]=>
 Array.isArray(v)?v.filter((x):x is Record<string,unknown>=>Boolean(x)&&typeof x==="object"&&!Array.isArray(x)):[];
const today=()=>new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"});

export function NativeGalleryEditor({token,selected,canManage,canPublish,onReload,onBack,onExpired}:{
 token:string;
 selected:Detail;
 canManage:boolean;
 canPublish:boolean;
 onReload:(pageRef:string)=>Promise<void>;
 onBack:()=>void;
 onExpired:()=>void;
}){
 const [activeCategory,setActiveCategory]=useState("All");
 const [busy,setBusy]=useState(false);
 const [mediaBusy,setMediaBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [modal,setModal]=useState<PhotoForm|null>(null);

 const isDraft=selected.status==="DRAFT";
 const isSubmitted=selected.status==="SUBMITTED";
 const isLive=selected.publicationStatus==="EFFECTIVE";
 const editable=canManage&&isDraft&&!busy;

 const baseFields=selected.sections[0]?.fields??{};
 const allItems=useMemo(()=>items(baseFields.items),[baseFields.items]);
 const photoEntries=useMemo(()=>
  allItems
   .map((item,fullIndex)=>({item,fullIndex,asset:selected.assets.find(a=>a.role==="GALLERY"&&a.order===fullIndex)}))
   .filter(x=>(str(x.item.mediaType)||"PHOTO")==="PHOTO"),
  [allItems,selected.assets]
 );

 const categories=useMemo(()=>{
  const s=new Set<string>(DEFAULT_CATEGORIES);
  for(const p of photoEntries){
   const c=str(p.item.category).trim();
   if(c)s.add(c);
  }
  return Array.from(s);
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

 const saveGallery=async(nextItems:Record<string,unknown>[],nextAssets:Asset[],msg:string)=>{
  setBusy(true);setError("");setNotice("");
  try{
   const payload={
    requestKey:Crypto.randomUUID(),
    expectedVersion:selected.version,
    content:{
     kind:"GALLERY",
     slug:selected.slug||"gallery",
     title:selected.title||"Media Gallery",
     seoTitle:selected.seoTitle||selected.title||"Website Gallery | CareGanga Foundation",
     seoDescription:selected.seoDescription||"",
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
   const res=await cmsApi<{confirmed:boolean}>(token,`pages/${selected.pageRef}/draft`,"PUT",payload);
   if(!res.confirmed)throw Error("Server did not confirm the save.");
   setNotice(msg);
   await onReload(selected.pageRef);
  }catch(e){
   const err=e as {status?:number;message?:string};
   if(err.status===401){onExpired();return;}
   setError(err.message||"Could not save Website Gallery.");
  }finally{
   setBusy(false);
  }
 };

 const handleModalSave=async()=>{
  if(!modal||!editable)return;
  const title=modal.title.trim();
  if(title.length<3){setError("Title must be at least 3 characters.");return;}
  if(modal.editIndex===null&&allItems.length>=12){setError("Maximum 12 gallery items allowed.");return;}

  const nextItems=[...allItems];
  let nextAssets=[...selected.assets];

  const nextItem:Record<string,unknown>={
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
   nextItems[modal.editIndex]=nextItem;
   targetFullIndex=modal.editIndex;
  }else{
   nextItems.push(nextItem);
   targetFullIndex=nextItems.length-1;
  }

  const requestedOrder=Math.max(0,Number.parseInt(modal.order||"0",10)||0);
  const photoFullIndices=nextItems
   .map((it,idx)=>({it,idx}))
   .filter(x=>(str(x.it.mediaType)||"PHOTO")==="PHOTO")
   .map(x=>x.idx);
  const currentPos=photoFullIndices.indexOf(targetFullIndex);
  const clampedPos=Math.min(requestedOrder,Math.max(0,photoFullIndices.length-1));
  if(currentPos!==-1&&currentPos!==clampedPos){
   const destFullIndex=photoFullIndices[clampedPos];
   const [moved]=nextItems.splice(targetFullIndex,1);
   nextItems.splice(destFullIndex,0,moved);
   const remap=(old:number)=>{
    if(old===targetFullIndex)return destFullIndex;
    if(targetFullIndex<destFullIndex&&old>targetFullIndex&&old<=destFullIndex)return old-1;
    if(targetFullIndex>destFullIndex&&old>=destFullIndex&&old<targetFullIndex)return old+1;
    return old;
   };
   nextAssets=nextAssets.map(a=>a.role==="GALLERY"?{...a,order:remap(a.order)}:a);
  }

  setModal(null);
  await saveGallery(nextItems,nextAssets,modal.editIndex!==null?"Photo updated. Upload/attach image below if needed.":"Photo added. Attach image below and Save.");
 };

 const runAction=async(action:"submit"|"publish")=>{
  setBusy(true);setError("");setNotice("");
  try{
   const body=action==="submit"
    ?{requestKey:Crypto.randomUUID(),expectedVersion:selected.version}
    :{requestKey:Crypto.randomUUID(),expectedVersion:selected.version,caseRef:selected.approvalCaseRef};
   const res=await cmsApi<{confirmed:boolean}>(token,`pages/${selected.pageRef}/${action}`,"POST",body);
   if(!res.confirmed)throw Error("Operation not confirmed.");
   setNotice(action==="submit"?"Submitted for review.":"Published live to /gallery.");
   await onReload(selected.pageRef);
  }catch(e){
   const err=e as {status?:number;message?:string};
   if(err.status===401){onExpired();return;}
   setError(err.message||`Could not ${action} gallery.`);
  }finally{
   setBusy(false);
  }
 };

 return <View style={styles.root}>
  <View style={styles.headerCard}>
   <Pressable onPress={onBack}><Text style={styles.backLink}>← Back to Website CMS</Text></Pressable>
   <View style={styles.between}>
    <View style={{flex:1}}>
     <Text style={styles.eyebrow}>COMMUNICATION &amp; CMS</Text>
     <Text style={styles.title}>Website Gallery</Text>
     <Text style={styles.sub}>Photos shown in the gallery section of the website.</Text>
    </View>
    {editable&&<Pressable style={styles.navyBtn} onPress={()=>setModal({
     editIndex:null,title:"",description:"",category:activeCategory==="All"?"Community":activeCategory,
     order:String(photoEntries.length),visible:true
    })}>
     <Text style={styles.navyBtnText}>+ Add Photo</Text>
    </Pressable>}
   </View>
   <View style={styles.between}>
    <View style={[styles.badge,isLive?styles.badgeLive:isSubmitted?styles.badgeReview:styles.badgeDraft]}>
     <Text style={[styles.badgeText,isLive?styles.badgeTextLive:isSubmitted?styles.badgeTextReview:styles.badgeTextDraft]}>
      {isLive?"Live on /gallery":isSubmitted?"Pending Review":"Draft"} · v{selected.version}
     </Text>
    </View>
    <View style={{flexDirection:"row",gap:8}}>
     {editable&&<Pressable style={styles.secBtn} disabled={busy} onPress={()=>void runAction("submit")}>
      <Text style={styles.secBtnText}>Submit</Text>
     </Pressable>}
     {canPublish&&isSubmitted&&selected.approvalCaseRef&&<Pressable style={styles.navyBtn} disabled={busy} onPress={()=>void runAction("publish")}>
      <Text style={styles.navyBtnText}>Publish</Text>
     </Pressable>}
    </View>
   </View>
  </View>

  {error?<View style={styles.errBox}><Text style={styles.errText}>{error}</Text></View>:null}
  {notice?<View style={styles.okBox}><Text style={styles.okText}>{notice}</Text></View>:null}

  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillsRow}>
   {["All",...categories].map(cat=>{
    const active=activeCategory===cat;
    const count=categoryCounts[cat]??0;
    return <Pressable key={cat} style={[styles.catPill,active&&styles.catPillActive]} onPress={()=>setActiveCategory(cat)}>
     <Text style={[styles.catPillText,active&&styles.catPillTextActive]}>{cat}{count>0?` (${count})`:""}</Text>
    </Pressable>;
   })}
  </ScrollView>

  <View style={styles.board}>
   {visiblePhotos.length===0?(
    <View style={styles.emptyBox}>
     <Text style={styles.emptyTitle}>No photos yet.</Text>
    </View>
   ):visiblePhotos.map(({item,fullIndex,asset})=>{
    const isVisible=item.visible!==false;
    return <View key={fullIndex} style={styles.photoCard}>
     <View style={styles.between}>
      <Text style={styles.cardTitle}>{str(item.title)||"Untitled Photo"}</Text>
      <View style={styles.catTag}><Text style={styles.catTagText}>{str(item.category)||"General"}</Text></View>
     </View>
     {str(item.caption)?<Text style={styles.cardDesc}>{str(item.caption)}</Text>:null}
     <Text style={styles.assetMeta}>{asset?`Attached: ${asset.altText}`:"No image file attached yet"}</Text>
     <View style={styles.between}>
      <View style={{flexDirection:"row",alignItems:"center",gap:8}}>
       <Switch value={isVisible} disabled={!editable} onValueChange={()=>void saveGallery(
        allItems.map((it,i)=>i===fullIndex?{...it,visible:!isVisible}:it),
        selected.assets,
        "Photo visibility updated."
       )}/>
       <Text style={styles.switchLabel}>{isVisible?"Show on website":"Hidden"}</Text>
      </View>
      <View style={{flexDirection:"row",gap:8}}>
       {editable&&<Pressable style={styles.secBtn} onPress={()=>{
        const photoPos=photoEntries.findIndex(p=>p.fullIndex===fullIndex);
        setModal({
         editIndex:fullIndex,
         title:str(item.title),
         description:str(item.caption),
         category:str(item.category)||"Community",
         order:String(photoPos>=0?photoPos:0),
         visible:isVisible
        });
       }}><Text style={styles.secBtnText}>Edit</Text></Pressable>}
       {editable&&<Pressable style={styles.delBtn} onPress={()=>Alert.alert("Delete Photo","Remove this photo from Website Gallery?",[
        {text:"Cancel",style:"cancel"},
        {text:"Delete",style:"destructive",onPress:()=>{
         const nextItems=allItems.filter((_,i)=>i!==fullIndex);
         const nextAssets=selected.assets.filter(a=>a.role!=="GALLERY"||a.order!==fullIndex)
          .map(a=>a.role==="GALLERY"&&a.order>fullIndex?{...a,order:a.order-1}:a);
         void saveGallery(nextItems,nextAssets,"Photo removed.");
        }}
       ])}><Text style={styles.delBtnText}>Delete</Text></Pressable>}
      </View>
     </View>
    </View>;
   })}
  </View>

  {editable&&<NativeCmsMediaUploader
   token={token}
   pageRef={selected.pageRef}
   revisionRef={selected.revisionRef}
   kind="GALLERY"
   sections={selected.sections}
   assets={selected.assets}
   disabled={!editable||mediaBusy}
   onAttemptChange={setMediaBusy}
   onChange={(nextAssets:CmsPlacement[])=>{
    void saveGallery(allItems,nextAssets,"Photo image uploaded & saved.");
   }}
   onExpired={onExpired}
  />}

  <Modal visible={Boolean(modal)} transparent animationType="slide" onRequestClose={()=>setModal(null)}>
   <View style={styles.modalOverlay}>
    <View style={styles.modalCard}>
     <View style={styles.between}>
      <Text style={styles.modalTitle}>{modal?.editIndex!==null?"Edit Photo":"Add Photo"}</Text>
      <Pressable onPress={()=>setModal(null)}><Text style={styles.secBtnText}>Close</Text></Pressable>
     </View>
     {modal&&<ScrollView style={{maxHeight:420}} contentContainerStyle={{gap:10}}>
      <Text style={styles.label}>Title</Text>
      <TextInput style={styles.input} placeholder="Tree Plantation Drive" value={modal.title} onChangeText={v=>setModal({...modal,title:v})}/>
      <Text style={styles.label}>Description</Text>
      <TextInput style={[styles.input,{minHeight:68,textAlignVertical:"top"}]} multiline value={modal.description} onChangeText={v=>setModal({...modal,description:v})}/>
      <NativeCustomDropdown
       label="Category"
       value={modal.category}
       onChange={v=>setModal({...modal,category:v})}
       options={categories.map(c=>({value:c,label:c}))}
      />
      <Text style={styles.label}>Order</Text>
      <TextInput style={styles.input} keyboardType="number-pad" value={modal.order} onChangeText={v=>setModal({...modal,order:v})}/>
      <View style={{flexDirection:"row",alignItems:"center",gap:8,marginTop:4}}>
       <Switch value={modal.visible} onValueChange={v=>setModal({...modal,visible:v})}/>
       <Text style={styles.switchLabel}>Show on the website</Text>
      </View>
      <View style={[styles.between,{marginTop:8}]}>
       <Pressable style={styles.secBtn} onPress={()=>setModal(null)}><Text style={styles.secBtnText}>Cancel</Text></Pressable>
       <Pressable style={styles.navyBtn} onPress={()=>void handleModalSave()}><Text style={styles.navyBtnText}>{modal.editIndex!==null?"Save Photo":"Add Photo"}</Text></Pressable>
      </View>
     </ScrollView>}
    </View>
   </View>
  </Modal>
 </View>;
}

const styles=StyleSheet.create({
 root:{gap:12,paddingBottom:24},
 between:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:8,flexWrap:"wrap"},
 headerCard:{backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#E2E8F0",borderRadius:14,padding:14,gap:10},
 backLink:{fontSize:13,fontWeight:"700",color:"#0A2540"},
 eyebrow:{fontSize:11,fontWeight:"700",color:"#64748B",letterSpacing:0.8},
 title:{fontSize:20,fontWeight:"800",color:"#0F172A"},
 sub:{fontSize:12,color:"#64748B",marginTop:2},
 navyBtn:{backgroundColor:"#0A2540",borderRadius:10,paddingHorizontal:14,paddingVertical:9,flexShrink:0},
 navyBtnText:{color:"#FFFFFF",fontSize:13,fontWeight:"700"},
 secBtn:{backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#CBD5E1",borderRadius:8,paddingHorizontal:11,paddingVertical:7,flexShrink:0},
 secBtnText:{color:"#0F172A",fontSize:12,fontWeight:"600"},
 delBtn:{backgroundColor:"#FEF2F2",borderWidth:1,borderColor:"#FECACA",borderRadius:8,paddingHorizontal:11,paddingVertical:7,flexShrink:0},
 delBtnText:{color:"#DC2626",fontSize:12,fontWeight:"700"},
 badge:{paddingHorizontal:10,paddingVertical:4,borderRadius:999,borderWidth:1,flexShrink:0},
 badgeLive:{backgroundColor:"#ECFDF5",borderColor:"#A7F3D0"},
 badgeReview:{backgroundColor:"#FFFBEB",borderColor:"#FDE68A"},
 badgeDraft:{backgroundColor:"#EEF2FF",borderColor:"#C7D2FE"},
 badgeText:{fontSize:11,fontWeight:"700"},
 badgeTextLive:{color:"#047857"},
 badgeTextReview:{color:"#B45309"},
 badgeTextDraft:{color:"#4338CA"},
 errBox:{backgroundColor:"#FEF2F2",borderWidth:1,borderColor:"#FECACA",borderRadius:10,padding:10},
 errText:{color:"#B91C1C",fontSize:13,fontWeight:"600"},
 okBox:{backgroundColor:"#ECFDF5",borderWidth:1,borderColor:"#A7F3D0",borderRadius:10,padding:10},
 okText:{color:"#047857",fontSize:13,fontWeight:"600"},
 pillsRow:{gap:8,paddingVertical:2},
 catPill:{paddingHorizontal:12,paddingVertical:7,borderRadius:999,borderWidth:1,borderColor:"#E2E8F0",backgroundColor:"#FFFFFF"},
 catPillActive:{backgroundColor:"#0A2540",borderColor:"#0A2540"},
 catPillText:{fontSize:12,fontWeight:"600",color:"#334155"},
 catPillTextActive:{color:"#FFFFFF"},
 board:{backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#E2E8F0",borderRadius:14,padding:14,gap:12},
 emptyBox:{paddingVertical:32,alignItems:"center"},
 emptyTitle:{fontSize:14,color:"#64748B",fontWeight:"500"},
 photoCard:{borderWidth:1,borderColor:"#E2E8F0",borderRadius:12,padding:12,gap:8,backgroundColor:"#F8FAFC"},
 cardTitle:{fontSize:14,fontWeight:"700",color:"#0F172A",flex:1},
 cardDesc:{fontSize:12,color:"#475569"},
 assetMeta:{fontSize:11,color:"#047857",fontWeight:"600"},
 catTag:{backgroundColor:"#0A2540",paddingHorizontal:8,paddingVertical:3,borderRadius:999},
 catTagText:{color:"#FFFFFF",fontSize:11,fontWeight:"700"},
 switchLabel:{fontSize:12,fontWeight:"600",color:"#334155"},
 modalOverlay:{flex:1,backgroundColor:"rgba(15,23,42,0.45)",justifyContent:"center",padding:16},
 modalCard:{backgroundColor:"#FFFFFF",borderRadius:16,padding:16,gap:12},
 modalTitle:{fontSize:16,fontWeight:"700",color:"#0F172A"},
 label:{fontSize:12,fontWeight:"600",color:"#334155"},
 input:{borderWidth:1,borderColor:"#CBD5E1",borderRadius:8,paddingHorizontal:10,paddingVertical:8,fontSize:14,color:"#0F172A",backgroundColor:"#FFFFFF"}
});
