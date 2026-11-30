import {useMemo,useState} from "react";
import {Alert,Pressable,ScrollView,StyleSheet,Switch,Text,TextInput,View} from "react-native";
import * as Crypto from "expo-crypto";
import {identityRequest} from "../identity-access/http-client";
import {NativeCustomDropdown} from "../../shared/native-custom-dropdown";
import {NativeCmsMediaUploader,type CmsPlacement} from "./native-cms-media-uploader";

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
 canonicalPath:string;
 sections:Section[];
 assets:Asset[];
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

const CTA_ROUTES=[
 {value:"",label:"No Link"},
 {value:"/",label:"Home (/)"},
 {value:"/projects",label:"Projects (/projects)"},
 {value:"/about",label:"About (/about)"},
 {value:"/our-impact",label:"Our Impact (/our-impact)"},
 {value:"/healthcare",label:"Healthcare (/healthcare)"},
 {value:"/ngo-information",label:"NGO Information (/ngo-information)"},
 {value:"/gallery",label:"Gallery (/gallery)"},
 {value:"/contact",label:"Contact (/contact)"},
 {value:"/donate",label:"Donate (/donate)"}
];

const str=(v:unknown)=>typeof v==="string"?v:"";
const blankSlide=():Slide=>({
 heading:"",subtitle:"",description:"",eyebrow:"",tags:"",visible:true,
 headingFont:"SERIF",headingWeight:"BOLD",headingSize:"LARGE",
 headingColor:"#FFE34A",subtitleColor:"#8CF442",
 primaryLabel:"Explore Now",primaryPath:"/projects",secondaryLabel:"Our Projects",secondaryPath:"/about"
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

async function cmsApi<T>(token:string,path:string,method:"PUT"|"POST",body?:Record<string,unknown>):Promise<T>{
 const response=await identityRequest("/api/cms/"+path,{
  method,cache:"no-store",
  headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},
  ...(body?{body:JSON.stringify(body)}:{})
 });
 const data:unknown=await response.json().catch(()=>null);
 if(!response.ok){
  const msg=data&&typeof data==="object"&&"message" in data&&typeof data.message==="string"
   ?data.message:"Could not complete Hero Banners update.";
  throw Object.assign(Error(msg),{status:response.status});
 }
 return data as T;
}

export function NativeHeroBannersEditor({token,selected,canManage,canPublish,onReload,onBack,onExpired}:{
 token:string;
 selected:Detail;
 canManage:boolean;
 canPublish:boolean;
 onReload:(pageRef:string)=>Promise<void>;
 onBack:()=>void;
 onExpired:()=>void;
}){
 const initialSlides=useMemo(()=>parseSlides(selected.sections),[selected.sections]);
 const [slides,setSlides]=useState<Slide[]>(initialSlides);
 const [assets,setAssets]=useState<Asset[]>(selected.assets);
 const [editingIdx,setEditingIdx]=useState<number|null>(initialSlides.length>0?0:null);
 const [form,setForm]=useState<Slide>(initialSlides[0]??blankSlide());
 const [tab,setTab]=useState<"BASIC"|"IMAGES"|"BUTTONS"|"PREVIEW">("BASIC");
 const [busy,setBusy]=useState(false);
 const [mediaBusy,setMediaBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");

 const isDraft=selected.status==="DRAFT";
 const isSubmitted=selected.status==="SUBMITTED";
 const isLive=selected.publicationStatus==="EFFECTIVE";
 const editable=canManage&&isDraft&&!busy&&!mediaBusy;

 const saveHomeDraft=async(nextSlides:Slide[],nextAssets:Asset[],msg:string)=>{
  setBusy(true);setError("");setNotice("");
  try{
   const otherSections=selected.sections.filter(s=>s.kind!=="HERO");
   const heroSections:Section[]=nextSlides.map((sl,idx)=>{
    const fields:Record<string,unknown>={
     heading:sl.heading,subtitle:sl.subtitle,description:sl.description,eyebrow:sl.eyebrow,visible:sl.visible,
     headingFont:sl.headingFont,headingWeight:sl.headingWeight,headingSize:sl.headingSize,
     headingColor:sl.headingColor,subtitleColor:sl.subtitleColor,
     tags:sl.tags.split(",").map(x=>x.trim()).filter(Boolean).slice(0,4)
    };
    if(sl.primaryLabel.trim())fields.primaryLabel=sl.primaryLabel;
    if(sl.primaryPath.trim())fields.primaryPath=sl.primaryPath;
    if(sl.secondaryLabel.trim())fields.secondaryLabel=sl.secondaryLabel;
    if(sl.secondaryPath.trim())fields.secondaryPath=sl.secondaryPath;
    return {kind:"HERO",order:idx,fields};
   });
   const payload={
    requestKey:Crypto.randomUUID(),
    expectedVersion:selected.version,
    content:{
     kind:"HOME",
     slug:selected.slug||"home",
     title:selected.title||"CareGanga Foundation",
     seoTitle:selected.seoTitle||selected.title||"CareGanga Foundation",
     seoDescription:selected.seoDescription||"",
     canonicalPath:"/",
     ...(selected.navigation?{navigation:selected.navigation}:{}),
     sections:[...heroSections,...otherSections],
     assets:nextAssets.map(a=>({fileRef:a.fileRef,version:a.version,role:a.role,altText:a.altText,order:a.order}))
    }
   };
   const res=await cmsApi<{confirmed:boolean}>(token,`pages/${selected.pageRef}/draft`,"PUT",payload);
   if(!res.confirmed)throw Error("Server did not confirm the save.");
   setSlides(nextSlides);
   setAssets(nextAssets);
   setNotice(msg);
   await onReload(selected.pageRef);
  }catch(e){
   const err=e as {status?:number;message?:string};
   if(err.status===401){onExpired();return;}
   setError(err.message||"Could not save Hero Banners.");
  }finally{
   setBusy(false);
  }
 };

 const runAction=async(action:"submit"|"publish")=>{
  setBusy(true);setError("");setNotice("");
  try{
   const body=action==="submit"
    ?{requestKey:Crypto.randomUUID(),expectedVersion:selected.version}
    :{requestKey:Crypto.randomUUID(),expectedVersion:selected.version,caseRef:selected.approvalCaseRef};
   const res=await cmsApi<{confirmed:boolean}>(token,`pages/${selected.pageRef}/${action}`,"POST",body);
   if(!res.confirmed)throw Error("Operation not confirmed.");
   setNotice(action==="submit"?"Submitted for review.":"Hero Banners published live to /.");
   await onReload(selected.pageRef);
  }catch(e){
   const err=e as {status?:number;message?:string};
   if(err.status===401){onExpired();return;}
   setError(err.message||`Could not ${action}.`);
  }finally{
   setBusy(false);
  }
 };

 return <View style={styles.root}>
  <View style={styles.card}>
   <Pressable onPress={onBack}><Text style={styles.backLink}>← Back to Website CMS</Text></Pressable>
   <View style={styles.between}>
    <View style={{flex:1}}>
     <Text style={styles.title}>Hero Banners</Text>
     <Text style={styles.sub}>{slides.length} banner(s) · {isLive?"Live on /":isSubmitted?"Pending Review":"Draft"} · v{selected.version}</Text>
    </View>
    {editable&&slides.length<6&&<Pressable style={styles.navyBtn} onPress={()=>{setEditingIdx(null);setForm(blankSlide());setTab("BASIC");}}>
     <Text style={styles.navyBtnText}>+ Add Banner</Text>
    </Pressable>}
   </View>
   <View style={{flexDirection:"row",gap:8,flexWrap:"wrap"}}>
    {editable&&<Pressable style={styles.secBtn} disabled={busy} onPress={()=>void runAction("submit")}><Text style={styles.secBtnText}>Submit</Text></Pressable>}
    {canPublish&&isSubmitted&&selected.approvalCaseRef&&<Pressable style={styles.blueBtn} disabled={busy} onPress={()=>void runAction("publish")}><Text style={styles.navyBtnText}>Publish Live</Text></Pressable>}
   </View>
  </View>

  {error?<View style={styles.errBox}><Text style={styles.errText}>{error}</Text></View>:null}
  {notice?<View style={styles.okBox}><Text style={styles.okText}>{notice}</Text></View>:null}

  {/* Banner List */}
  <View style={styles.card}>
   <Text style={styles.sectionTitle}>Banner List ({slides.length}/6)</Text>
   {slides.map((sl,idx)=><View key={idx} style={[styles.itemBox,editingIdx===idx&&styles.itemBoxActive]}>
    <View style={styles.between}>
     <Text style={styles.itemTitle}>#{idx+1} · {sl.heading||"Untitled Banner"}</Text>
     <Switch value={sl.visible} disabled={!editable} onValueChange={()=>{
      const next=slides.map((s,i)=>i===idx?{...s,visible:!s.visible}:s);
      void saveHomeDraft(next,assets,`Banner #${idx+1} visibility updated.`);
     }}/>
    </View>
    {sl.subtitle?<Text style={styles.sub}>{sl.subtitle}</Text>:null}
    <View style={{flexDirection:"row",gap:6,flexWrap:"wrap",marginTop:4}}>
     <Pressable style={styles.secBtn} onPress={()=>{setEditingIdx(idx);setForm(sl);setTab("BASIC");}}><Text style={styles.secBtnText}>Edit</Text></Pressable>
     {editable&&idx>0&&<Pressable style={styles.secBtn} onPress={()=>{
      const next=[...slides];[next[idx],next[idx-1]]=[next[idx-1],next[idx]];
      void saveHomeDraft(next,assets,"Banner moved up.");
     }}><Text style={styles.secBtnText}>↑</Text></Pressable>}
     {editable&&idx<slides.length-1&&<Pressable style={styles.secBtn} onPress={()=>{
      const next=[...slides];[next[idx],next[idx+1]]=[next[idx+1],next[idx]];
      void saveHomeDraft(next,assets,"Banner moved down.");
     }}><Text style={styles.secBtnText}>↓</Text></Pressable>}
     {editable&&slides.length<6&&<Pressable style={styles.secBtn} onPress={()=>{
      const copy={...sl,heading:`${sl.heading} (Copy)`};
      const next=[...slides.slice(0,idx+1),copy,...slides.slice(idx+1)];
      void saveHomeDraft(next,assets,"Banner duplicated.");
     }}><Text style={styles.secBtnText}>Duplicate</Text></Pressable>}
     {editable&&slides.length>1&&<Pressable style={styles.delBtn} onPress={()=>Alert.alert("Delete Banner",`Remove Banner #${idx+1}?`,[
      {text:"Cancel",style:"cancel"},
      {text:"Delete",style:"destructive",onPress:()=>void saveHomeDraft(slides.filter((_,i)=>i!==idx),assets,"Banner deleted.")}
     ])}><Text style={styles.delBtnText}>Delete</Text></Pressable>}
    </View>
   </View>)}
  </View>

  {/* Add / Edit Panel (4 Tabs) */}
  <View style={styles.card}>
   <Text style={styles.sectionTitle}>{editingIdx!==null?`Edit Banner #${editingIdx+1}`:"Add New Hero Banner"}</Text>
   <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>
    {(["BASIC","IMAGES","BUTTONS","PREVIEW"] as const).map(tKey=>(
     <Pressable key={tKey} style={[styles.tabPill,tab===tKey&&styles.tabPillActive]} onPress={()=>setTab(tKey)}>
      <Text style={[styles.tabText,tab===tKey&&styles.tabTextActive]}>
       {tKey==="BASIC"?"Basic Info":tKey==="IMAGES"?"Images":tKey==="BUTTONS"?"Buttons":"Preview"}
      </Text>
     </Pressable>
    ))}
   </ScrollView>

   {tab==="BASIC"&&<View style={{gap:8}}>
    <Text style={styles.label}>Title *</Text>
    <TextInput style={styles.input} editable={editable} value={form.heading} onChangeText={v=>setForm(f=>({...f,heading:v}))}/>
    <NativeCustomDropdown label="Title Font" value={form.headingFont} disabled={!editable}
     onChange={v=>setForm(f=>({...f,headingFont:v==="SANS"?"SANS":"SERIF"}))}
     options={[{value:"SERIF",label:"Serif"},{value:"SANS",label:"Sans"}]}/>
    <NativeCustomDropdown label="Title Weight" value={form.headingWeight} disabled={!editable}
     onChange={v=>setForm(f=>({...f,headingWeight:v==="REGULAR"?"REGULAR":"BOLD"}))}
     options={[{value:"BOLD",label:"Bold"},{value:"REGULAR",label:"Regular"}]}/>
    <NativeCustomDropdown label="Title Size" value={form.headingSize} disabled={!editable}
     onChange={v=>setForm(f=>({...f,headingSize:v==="STANDARD"?"STANDARD":"LARGE"}))}
     options={[{value:"LARGE",label:"Large"},{value:"STANDARD",label:"Standard"}]}/>
    <Text style={styles.label}>Tagline *</Text>
    <TextInput style={styles.input} editable={editable} value={form.subtitle} onChangeText={v=>setForm(f=>({...f,subtitle:v}))}/>
    <Text style={styles.label}>Description *</Text>
    <TextInput style={[styles.input,{minHeight:68,textAlignVertical:"top"}]} multiline editable={editable} value={form.description} onChangeText={v=>setForm(f=>({...f,description:v}))}/>
    <Text style={styles.label}>Tags (comma-separated)</Text>
    <TextInput style={styles.input} editable={editable} value={form.tags} onChangeText={v=>setForm(f=>({...f,tags:v}))}/>
    <View style={{flexDirection:"row",alignItems:"center",gap:8}}>
     <Switch value={form.visible} disabled={!editable} onValueChange={v=>setForm(f=>({...f,visible:v}))}/>
     <Text style={styles.label}>Show on Website</Text>
    </View>
   </View>}

   {tab==="IMAGES"&&<View style={{gap:8}}>
    {editable?<NativeCmsMediaUploader token={token} pageRef={selected.pageRef} revisionRef={selected.revisionRef}
     kind="HOME" sections={selected.sections} assets={assets} disabled={!editable}
     onAttemptChange={setMediaBusy} onExpired={onExpired}
     onChange={(nextAssets:CmsPlacement[])=>void saveHomeDraft(slides,nextAssets,"Banner image uploaded & saved.")}/>:<Text style={styles.sub}>Draft locked.</Text>}
   </View>}

   {tab==="BUTTONS"&&<View style={{gap:8}}>
    <Text style={styles.label}>Primary Button Label</Text>
    <TextInput style={styles.input} editable={editable} value={form.primaryLabel} onChangeText={v=>setForm(f=>({...f,primaryLabel:v}))}/>
    <NativeCustomDropdown label="Primary Button Link" value={form.primaryPath} disabled={!editable}
     onChange={v=>setForm(f=>({...f,primaryPath:v}))} options={CTA_ROUTES}/>
    <Text style={styles.label}>Secondary Button Label</Text>
    <TextInput style={styles.input} editable={editable} value={form.secondaryLabel} onChangeText={v=>setForm(f=>({...f,secondaryLabel:v}))}/>
    <NativeCustomDropdown label="Secondary Button Link" value={form.secondaryPath} disabled={!editable}
     onChange={v=>setForm(f=>({...f,secondaryPath:v}))} options={CTA_ROUTES}/>
   </View>}

   {tab==="PREVIEW"&&<View style={styles.previewBox}>
    <Text style={{color:form.headingColor,fontSize:18,fontWeight:"800"}}>{form.heading||"New Careganga Campaign"}</Text>
    <Text style={{color:form.subtitleColor,fontSize:13,fontWeight:"700"}}>{form.subtitle||"Tagline"}</Text>
    <Text style={{color:"#E2E8F0",fontSize:12}}>{form.description}</Text>
   </View>}

   {editable&&<Pressable style={styles.blueBtn} disabled={busy} onPress={()=>{
    if(form.heading.trim().length<3){setError("Title must be at least 3 characters.");return;}
    const next=editingIdx!==null?slides.map((s,i)=>i===editingIdx?form:s):[...slides,form];
    void saveHomeDraft(next,assets,editingIdx!==null?"Banner updated.":"New banner added.");
   }}><Text style={styles.navyBtnText}>Save Banner</Text></Pressable>}
  </View>
 </View>;
}

const styles=StyleSheet.create({
 root:{gap:12,paddingBottom:24},
 between:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:8,flexWrap:"wrap"},
 card:{backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#E2E8F0",borderRadius:14,padding:14,gap:10},
 backLink:{fontSize:13,fontWeight:"700",color:"#0A2540"},
 title:{fontSize:20,fontWeight:"800",color:"#0F172A"},
 sub:{fontSize:12,color:"#64748B"},
 sectionTitle:{fontSize:15,fontWeight:"700",color:"#0F172A"},
 navyBtn:{backgroundColor:"#0A2540",borderRadius:10,paddingHorizontal:14,paddingVertical:9,flexShrink:0},
 blueBtn:{backgroundColor:"#2563EB",borderRadius:10,paddingHorizontal:14,paddingVertical:10,alignItems:"center",flexShrink:0},
 navyBtnText:{color:"#FFFFFF",fontSize:13,fontWeight:"700"},
 secBtn:{backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#CBD5E1",borderRadius:8,paddingHorizontal:10,paddingVertical:6,flexShrink:0},
 secBtnText:{color:"#0F172A",fontSize:12,fontWeight:"600"},
 delBtn:{backgroundColor:"#FEF2F2",borderWidth:1,borderColor:"#FECACA",borderRadius:8,paddingHorizontal:10,paddingVertical:6,flexShrink:0},
 delBtnText:{color:"#DC2626",fontSize:12,fontWeight:"700"},
 itemBox:{borderWidth:1,borderColor:"#E2E8F0",borderRadius:10,padding:10,gap:6,backgroundColor:"#F8FAFC"},
 itemBoxActive:{borderColor:"#2563EB",backgroundColor:"#EFF6FF"},
 itemTitle:{fontSize:14,fontWeight:"700",color:"#0F172A",flex:1},
 tabPill:{paddingHorizontal:12,paddingVertical:6,borderRadius:999,borderWidth:1,borderColor:"#E2E8F0",backgroundColor:"#FFFFFF"},
 tabPillActive:{backgroundColor:"#2563EB",borderColor:"#2563EB"},
 tabText:{fontSize:12,fontWeight:"600",color:"#334155"},
 tabTextActive:{color:"#FFFFFF"},
 label:{fontSize:12,fontWeight:"600",color:"#334155"},
 input:{borderWidth:1,borderColor:"#CBD5E1",borderRadius:8,paddingHorizontal:10,paddingVertical:8,fontSize:14,color:"#0F172A",backgroundColor:"#FFFFFF"},
 previewBox:{backgroundColor:"#0F172A",borderRadius:12,padding:14,gap:6},
 errBox:{backgroundColor:"#FEF2F2",borderWidth:1,borderColor:"#FECACA",borderRadius:10,padding:10},
 errText:{color:"#B91C1C",fontSize:13,fontWeight:"600"},
 okBox:{backgroundColor:"#ECFDF5",borderWidth:1,borderColor:"#A7F3D0",borderRadius:10,padding:10},
 okText:{color:"#047857",fontSize:13,fontWeight:"600"}
});
