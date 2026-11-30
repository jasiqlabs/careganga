import {useMemo,useRef,useState} from "react";
import {Pressable,StyleSheet,Text,TextInput,View} from "react-native";
import * as Crypto from "expo-crypto";
import {careGangaTheme as t} from "../../../../../packages/design-tokens/src/index";
import {identityRequest} from "../identity-access/http-client";
import {NativeCustomDropdown} from "../../shared/native-custom-dropdown";
import {IconCheckCircle,IconFileText,IconRefresh} from "../dashboard/dashboard-icons";
import {NativeCmsMediaUploader,type CmsPlacement} from "./native-cms-media-uploader";

type Section={kind:string;order:number;fields:Record<string,unknown>};
type Draft={
 kind:string;
 slug:string;
 title:string;
 seoTitle:string;
 seoDescription:string;
 sections:Section[];
 assets:CmsPlacement[];
};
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
 assets:CmsPlacement[];
 publicationStatus:string;
 scheduledAt:string|null;
};

type Props={
 token:string;
 selected:Detail;
 canManage:boolean;
 canPublish:boolean;
 onReload:(pageRef:string)=>Promise<void>;
 onBack:()=>void;
 onExpired:()=>void;
};

const IMPACT_GROUPS=[
 "HERO","PILLARS","STATS","GROWTH","GEOGRAPHY",
 "BREAKDOWN","FOCUS","STORIES","UPDATES","CTA"
] as const;

const GROUP_DEFAULT_HEADINGS:Record<string,string>={
 HERO:"Real People. Real Stories.",
 PILLARS:"Our Pillars of Action",
 STATS:"Impact Statistics",
 GROWTH:"Impact Growth",
 GEOGRAPHY:"Geographical Reach",
 BREAKDOWN:"Impact by Category",
 FOCUS:"Key Impact Areas",
 STORIES:"Success Stories",
 UPDATES:"Latest Updates",
 CTA:"Be a Part of Our Impact"
};

const VALID_CTA_PATHS=[
 {value:"/",label:"Home (/)"},
 {value:"/about",label:"About (/about)"},
 {value:"/our-impact",label:"Our Impact (/our-impact)"},
 {value:"/healthcare",label:"Healthcare (/healthcare)"},
 {value:"/gallery",label:"Gallery (/gallery)"},
 {value:"/ngo-information",label:"NGO Information (/ngo-information)"},
 {value:"/contact",label:"Contact (/contact)"}
];

const BREAKDOWN_COLORS=["#15803D","#2563EB","#EAB308","#DC2626","#7C3AED","#0D9488"];

const today=()=>new Date().toISOString().slice(0,10);
const str=(v:unknown)=>typeof v==="string"?v:"";
const numStr=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)?String(v):"";
const items=(v:unknown)=>Array.isArray(v)?(v.filter(x=>!!x&&typeof x==="object"&&!Array.isArray(x)) as Record<string,unknown>[]):[];

function normalizeSections(existing:Section[]):Section[]{
 const map=new Map<string,Section>();
 for(const s of existing){
  if(s.kind==="IMPACT_GROUP"&&typeof s.fields?.group==="string")map.set(s.fields.group,s);
 }
 return IMPACT_GROUPS.map((g,i)=>{
  const found=map.get(g);
  if(!found)return {kind:"IMPACT_GROUP",order:i,fields:{group:g,heading:GROUP_DEFAULT_HEADINGS[g]??g,intro:"",source:"CareGanga Foundation",asOfDate:today(),items:[]}};
  return {
   kind:"IMPACT_GROUP",
   order:i,
   fields:{
    ...found.fields,
    group:g,
    heading:str(found.fields.heading)||GROUP_DEFAULT_HEADINGS[g]||g,
    asOfDate:str(found.fields.asOfDate)||today(),
    items:Array.isArray(found.fields.items)?found.fields.items:[]
   }
  };
 });
}

function toPayload(d:Draft){
 return {
  kind:"IMPACT",
  slug:d.slug||"our-impact",
  title:d.title.trim()||"Our Impact",
  seoTitle:d.seoTitle.trim()||d.title.trim()||"Our Impact",
  seoDescription:d.seoDescription,
  canonicalPath:"/our-impact",
  sections:d.sections.map((s,i)=>{
   const fields={...s.fields};
   const lbl=str(fields.ctaLabel).trim();
   const p=str(fields.ctaPath).trim();
   if(!lbl&&!p){delete fields.ctaLabel;delete fields.ctaPath;}
   else{fields.ctaLabel=lbl;fields.ctaPath=p;}
   return {...s,order:i,fields};
  }),
  assets:d.assets
 };
}

async function cmsApi<T>(token:string,path:string,method:"GET"|"PUT"|"POST"="GET",body?:Record<string,unknown>):Promise<T>{
 const response=await identityRequest("/api/cms/"+path,{
  method,
  cache:"no-store",
  headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},
  ...(body?{body:JSON.stringify(body)}:{})
 });
 if(!response.ok){
  const data:unknown=await response.json().catch(()=>null);
  const msg=data&&typeof data==="object"&&"message" in data&&typeof data.message==="string"
   ?data.message
   :response.status===409?"Page changed on server. Refresh and try again."
   :"The CMS operation could not be confirmed.";
  throw Object.assign(new Error(msg),{status:response.status});
 }
 return response.json() as Promise<T>;
}

export function NativeImpactPageEditor({token,selected,canManage,canPublish,onReload,onBack,onExpired}:Props){
 const initialDraft=useMemo<Draft>(()=>({
  kind:"IMPACT",
  slug:selected.slug,
  title:selected.title,
  seoTitle:selected.seoTitle,
  seoDescription:selected.seoDescription,
  sections:normalizeSections(selected.sections),
  assets:selected.assets
 }),[selected]);

 const [draft,setDraft]=useState<Draft>(initialDraft);
 const baseline=useRef<string>(JSON.stringify(toPayload(initialDraft)));
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [mediaBusy,setMediaBusy]=useState(false);
 const [showDisable,setShowDisable]=useState(false);
 const [withdrawReason,setWithdrawReason]=useState("");
 const [showSeo,setShowSeo]=useState(false);

 const unsaved=useMemo(()=>JSON.stringify(toPayload(draft))!==baseline.current,[draft]);
 const isLive=selected.publicationStatus==="EFFECTIVE";
 const isScheduled=Boolean(selected.scheduledAt)||selected.publicationStatus==="SCHEDULED";
 const isSubmitted=selected.status==="SUBMITTED";
 const isDraft=selected.status==="DRAFT";
 const editable=canManage&&isDraft&&!busy&&!mediaBusy;

 const getSec=(group:string)=>draft.sections.find(s=>s.fields.group===group);
 const setGroupField=(group:string,key:string,val:unknown)=>{
  setDraft(d=>({...d,sections:d.sections.map(s=>s.fields.group===group?{...s,fields:{...s.fields,[key]:val}}:s)}));
 };
 const addItem=(group:string,starter:Record<string,unknown>)=>{
  setDraft(d=>({...d,sections:d.sections.map(s=>{
   if(s.fields.group!==group)return s;
   const cur=items(s.fields.items);
   if(cur.length>=16)return s;
   return {...s,fields:{...s.fields,items:[...cur,starter]}};
  })}));
 };
 const updateItem=(group:string,idx:number,patch:Record<string,unknown>)=>{
  setDraft(d=>({...d,sections:d.sections.map(s=>{
   if(s.fields.group!==group)return s;
   const cur=items(s.fields.items);
   return {...s,fields:{...s.fields,items:cur.map((r,i)=>i===idx?{...r,...patch}:r)}};
  })}));
 };
 const removeItem=(group:string,idx:number)=>{
  setDraft(d=>({...d,sections:d.sections.map(s=>{
   if(s.fields.group!==group)return s;
   return {...s,fields:{...s.fields,items:items(s.fields.items).filter((_,i)=>i!==idx)}};
  })}));
 };

 const validateSubmit=():string|null=>{
  if(draft.title.trim().length<3)return "Page title must be at least 3 characters.";
  const curToday=today();
  for(const s of draft.sections){
   const f=s.fields,g=str(f.group),list=items(f.items);
   if(str(f.heading).trim().length<3)return `${g}: Heading must be at least 3 characters.`;
   if(list.length>0&&str(f.source).trim().length<3)return `${g}: Source is required when items exist (min 3 chars).`;
   const asOf=str(f.asOfDate);
   if(!asOf||asOf>curToday)return `${g}: As-of date must be today or earlier.`;
   if(g==="BREAKDOWN"&&f.claimsFullBreakdown===true){
    const total=list.reduce((sum,it)=>sum+(typeof it.percentage==="number"?it.percentage:0),0);
    if(Math.abs(total-100)>0.001)return `Impact by Category: Percentages must total 100% (currently ${total}%).`;
   }
   if(g==="HERO"||g==="CTA"){
    const hasL=str(f.ctaLabel).trim().length>0,hasP=str(f.ctaPath).trim().length>0;
    if(hasL!==hasP)return `${g}: Provide both button label and destination link, or leave both empty.`;
    if(hasL&&str(f.ctaLabel).trim().length<2)return `${g}: Button label must be at least 2 characters.`;
   }
   for(let i=0;i<list.length;i++){
    const it=list[i];
    if(str(it.title).trim().length<2)return `${g} item ${i+1}: Title must be at least 2 characters.`;
    if(g==="STORIES"&&it.consentConfirmed!==true)return `Success Stories item ${i+1}: Confirm consent before submitting.`;
    if(g==="GEOGRAPHY"&&((it.latitude!==undefined)!==(it.longitude!==undefined)))return `Geographical Reach item ${i+1}: Provide both Latitude and Longitude, or leave both empty.`;
   }
  }
  return null;
 };

 const run=async(path:string,method:"PUT"|"POST",body:Record<string,unknown>)=>{
  setBusy(true);setError("");setNotice("");
  try{
   const res=await cmsApi<{confirmed:boolean;status?:string}>(token,path,method,{requestKey:Crypto.randomUUID(),...body});
   if(!res.confirmed)throw Error("Server did not confirm this change.");
   setNotice("Confirmed: "+str(res.status).replaceAll("_"," "));
   setShowDisable(false);setWithdrawReason("");
   await onReload(selected.pageRef);
  }catch(e){
   const err=e as {status?:number;message?:string};
   if(err.status===401){onExpired();return;}
   setError(err.message??"Operation failed.");
  }finally{setBusy(false);}
 };

 const heroSec=getSec("HERO"),pillarsSec=getSec("PILLARS"),statsSec=getSec("STATS"),
  growthSec=getSec("GROWTH"),geoSec=getSec("GEOGRAPHY"),bdSec=getSec("BREAKDOWN"),
  focusSec=getSec("FOCUS"),storiesSec=getSec("STORIES"),updatesSec=getSec("UPDATES"),ctaSec=getSec("CTA");

 const statCount=items(statsSec?.fields.items).length;
 const focusCount=items(focusSec?.fields.items).length;
 const storyCount=items(storiesSec?.fields.items).length;
 const updateCount=items(updatesSec?.fields.items).length;
 const mapPins=items(geoSec?.fields.items).filter(x=>typeof x.latitude==="number"&&typeof x.longitude==="number").length;

 return <View style={styles.root}>
  {/* Top Header Card */}
  <View style={styles.headerCard}>
   <View style={styles.headerRow}>
    <View style={styles.headerIcon}><IconFileText size={20} color="#FFFFFF"/></View>
    <View style={{flex:1}}>
     <Text style={styles.headerTitle}>Our Impact Page</Text>
     <Text style={styles.headerSub}>Everything on the public Our Impact page. Changes go live after you publish.</Text>
    </View>
   </View>
   <View style={styles.headerActions}>
    <View style={[styles.badge,isLive?styles.badgeLive:isSubmitted?styles.badgeReview:styles.badgeDraft]}>
     <Text style={[styles.badgeText,isLive?styles.badgeTextLive:isSubmitted?styles.badgeTextReview:styles.badgeTextDraft]}>
      {isLive?"Live on Website":isScheduled?"Scheduled":isSubmitted?"Awaiting Publish":"Draft"}
     </Text>
    </View>
    {canPublish&&(isLive||isScheduled)&&<Pressable style={[styles.btn,styles.btnDanger]} disabled={busy} onPress={()=>setShowDisable(v=>!v)}>
     <Text style={styles.btnDangerText}>Disable Page</Text>
    </Pressable>}
    {canPublish&&isSubmitted&&selected.approvalCaseRef&&!isLive&&<Pressable style={[styles.btn,styles.btnSuccess,unsaved&&styles.disabled]} disabled={busy||unsaved}
     onPress={()=>void run(`pages/${selected.pageRef}/publish`,"POST",{expectedVersion:selected.version,caseRef:selected.approvalCaseRef})}>
     <Text style={styles.btnSuccessText}>Enable &amp; Publish</Text>
    </Pressable>}
    <Pressable style={styles.btn} disabled={busy} onPress={()=>void onReload(selected.pageRef)} accessibilityLabel="Refresh">
     <IconRefresh size={16} color="#0F172A"/>
    </Pressable>
    <Pressable style={styles.btn} disabled={busy} onPress={onBack}>
     <Text style={styles.btnText}>All Pages</Text>
    </Pressable>
   </View>
  </View>

  {!!error&&<View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View>}
  {!!notice&&<View style={styles.noticeBox}><Text style={styles.noticeText}>{notice}</Text></View>}

  {showDisable&&canPublish&&(isLive||isScheduled)&&<View style={[styles.card,{borderColor:"#FECACA",backgroundColor:"#FEF2F2"}]}>
   <Text style={[styles.cardTitle,{color:"#991B1B"}]}>Disable Public Our Impact Page</Text>
   <TextInput style={styles.input} value={withdrawReason} onChangeText={setWithdrawReason} placeholder="Reason for hiding page (min 8 chars)" placeholderTextColor="#94A3B8"/>
   <Pressable style={[styles.btn,styles.btnDanger,withdrawReason.trim().length<8&&styles.disabled]} disabled={busy||withdrawReason.trim().length<8}
    onPress={()=>void run(`pages/${selected.pageRef}/withdraw`,"POST",{expectedVersion:selected.version,reason:withdrawReason})}>
    <Text style={styles.btnDangerText}>Confirm Disable</Text>
   </Pressable>
  </View>}

  {!isDraft&&canManage&&<View style={[styles.card,{backgroundColor:"#EFF6FF",borderColor:"#BFDBFE"}]}>
   <Text style={{fontSize:13,color:"#1E3A8A",fontWeight:"600"}}>
    Editing locked on {selected.status.toLowerCase()} revision. Start a new draft revision to edit while keeping the live site unchanged.
   </Text>
   <Pressable style={[styles.btn,styles.btnPrimary]} disabled={busy}
    onPress={()=>void run(`pages/${selected.pageRef}/draft`,"PUT",{content:toPayload(draft),expectedVersion:selected.version})}>
    <Text style={styles.btnPrimaryText}>Start New Draft Revision</Text>
   </Pressable>
  </View>}

  {/* Page Facts Card */}
  <View style={styles.card}>
   <Text style={styles.cardTitle}>Page Facts</Text>
   <View style={styles.factsGrid}>
    {([["STAT CARDS",statCount],["IMPACT AREAS",focusCount],["STORIES",storyCount],["UPDATES",updateCount],["MAP PINS",mapPins]] as const).map(([lbl,val])=>(
     <View key={lbl} style={styles.factTile}>
      <Text style={styles.factLbl}>{lbl}</Text>
      <Text style={styles.factVal}>{val}</Text>
     </View>
    ))}
   </View>
   <Text style={styles.metaNote}>Publication: {isLive?"Live on /our-impact":selected.publicationStatus.replaceAll("_"," ")}</Text>
   <Pressable style={styles.btn} onPress={()=>setShowSeo(v=>!v)}>
    <Text style={styles.btnText}>{showSeo?"Hide":"Show"} Page Title &amp; SEO</Text>
   </Pressable>
   {showSeo&&<View style={styles.gap8}>
    <Text style={styles.label}>Page Title</Text>
    <TextInput style={styles.input} editable={editable} value={draft.title} onChangeText={v=>setDraft(d=>({...d,title:v}))}/>
    <Text style={styles.label}>SEO Title</Text>
    <TextInput style={styles.input} editable={editable} value={draft.seoTitle} onChangeText={v=>setDraft(d=>({...d,seoTitle:v}))}/>
    <Text style={styles.label}>SEO Description</Text>
    <TextInput style={[styles.input,styles.multiline]} multiline editable={editable} value={draft.seoDescription} onChangeText={v=>setDraft(d=>({...d,seoDescription:v}))}/>
   </View>}
  </View>

  {/* 1. Header */}
  <View style={styles.card}>
   <View style={styles.stepHead}><View style={styles.stepBadge}><Text style={styles.stepNum}>1</Text></View><Text style={styles.cardTitle}>Header</Text></View>
   <Text style={styles.cardSub}>The eyebrow, headline and intro at the top of the page.</Text>
   <Text style={styles.label}>Eyebrow</Text>
   <TextInput style={styles.input} editable={editable} value={str(heroSec?.fields.eyebrow)} placeholder="OUR IMPACT" onChangeText={v=>setGroupField("HERO","eyebrow",v)}/>
   <Text style={styles.label}>Heading</Text>
   <TextInput style={styles.input} editable={editable} value={str(heroSec?.fields.heading)} placeholder="Real People. Real Stories." onChangeText={v=>setGroupField("HERO","heading",v)}/>
   <Text style={styles.label}>Highlighted words (green)</Text>
   <TextInput style={styles.input} editable={editable} value={str(heroSec?.fields.highlight)} placeholder="Real Change." onChangeText={v=>setGroupField("HERO","highlight",v)}/>
   <Text style={styles.label}>Handwritten quote</Text>
   <TextInput style={styles.input} editable={editable} value={str(heroSec?.fields.quote)} placeholder="Optional quote" onChangeText={v=>setGroupField("HERO","quote",v)}/>
   <Text style={styles.label}>Sub-heading</Text>
   <TextInput style={[styles.input,styles.multiline]} multiline editable={editable} value={str(heroSec?.fields.intro)} placeholder="Together we are building a healthier, educated and empowered society..." onChangeText={v=>setGroupField("HERO","intro",v)}/>
   <Text style={styles.label}>Mobile hero button label</Text>
   <TextInput style={styles.input} editable={editable} value={str(heroSec?.fields.ctaLabel)} placeholder="Watch Our Journey" onChangeText={v=>setGroupField("HERO","ctaLabel",v)}/>
   <NativeCustomDropdown label="Mobile hero button link" value={str(heroSec?.fields.ctaPath)} disabled={!editable}
    onChange={v=>setGroupField("HERO","ctaPath",v)} options={[{value:"",label:"None (optional)"},...VALID_CTA_PATHS]}/>
   <NativeCmsMediaUploader token={token} pageRef={selected.pageRef} revisionRef={selected.revisionRef}
    kind="IMPACT" sections={draft.sections} assets={draft.assets} disabled={!editable}
    onAttemptChange={setMediaBusy} onExpired={onExpired}
    onChange={assets=>setDraft(d=>({...d,assets}))}/>
  </View>

  {/* 2. Pillars */}
  <View style={styles.card}>
   <View style={styles.stepBetween}>
    <View style={styles.stepHead}><View style={styles.stepBadge}><Text style={styles.stepNum}>2</Text></View><Text style={styles.cardTitle}>Pillars</Text></View>
    <Pressable style={[styles.addBtn,!editable&&styles.disabled]} disabled={!editable} onPress={()=>addItem("PILLARS",{title:"",description:""})}><Text style={styles.addBtnText}>+ Add pillar</Text></Pressable>
   </View>
   <Text style={styles.cardSub}>The Educate / Care / Empower / Serve row under the headline.</Text>
   {items(pillarsSec?.fields.items).map((it,idx)=><View key={idx} style={styles.repeatRow}>
    <Text style={styles.label}>Pillar Title</Text>
    <TextInput style={styles.input} editable={editable} value={str(it.title)} placeholder="Educate" onChangeText={v=>updateItem("PILLARS",idx,{title:v})}/>
    <Text style={styles.label}>Description</Text>
    <TextInput style={styles.input} editable={editable} value={str(it.description)} placeholder="Short description" onChangeText={v=>updateItem("PILLARS",idx,{description:v})}/>
    {editable&&<Pressable style={styles.delBtn} onPress={()=>removeItem("PILLARS",idx)}><Text style={styles.delText}>Remove</Text></Pressable>}
   </View>)}
  </View>

  {/* 3. Stat cards */}
  <View style={styles.card}>
   <View style={styles.stepBetween}>
    <View style={styles.stepHead}><View style={styles.stepBadge}><Text style={styles.stepNum}>3</Text></View><Text style={styles.cardTitle}>Stat cards</Text></View>
    <Pressable style={[styles.addBtn,!editable&&styles.disabled]} disabled={!editable} onPress={()=>addItem("STATS",{title:"",value:0,unit:"+",description:""})}><Text style={styles.addBtnText}>+ Add stat</Text></Pressable>
   </View>
   {editable&&<Pressable style={styles.btn} onPress={()=>void cmsApi<{fields:Record<string,unknown>|null}>(token,"beneficiary-impact-source").then(v=>{
    if(!v.fields){setError("No verified beneficiary aggregate available yet.");return;}
    setDraft(d=>({...d,sections:d.sections.map(s=>s.fields.group==="STATS"?{...s,fields:{...s.fields,...v.fields}}:s)}));
    setNotice("Loaded verified beneficiary statistics.");
   }).catch(()=>setError("Could not load verified beneficiary impact."))}><Text style={styles.btnText}>Use Verified Stats</Text></Pressable>}
   {items(statsSec?.fields.items).map((it,idx)=><View key={idx} style={styles.repeatRow}>
    <Text style={styles.label}>Label</Text>
    <TextInput style={styles.input} editable={editable} value={str(it.title)} placeholder="Lives Impacted" onChangeText={v=>updateItem("STATS",idx,{title:v})}/>
    <Text style={styles.label}>Number</Text>
    <TextInput style={styles.input} keyboardType="numeric" editable={editable} value={numStr(it.value)} onChangeText={v=>updateItem("STATS",idx,{value:v===""?0:Number(v)})}/>
    <Text style={styles.label}>Suffix / Unit</Text>
    <TextInput style={styles.input} editable={editable} value={str(it.unit)} placeholder="+" onChangeText={v=>updateItem("STATS",idx,{unit:v})}/>
    {editable&&<Pressable style={styles.delBtn} onPress={()=>removeItem("STATS",idx)}><Text style={styles.delText}>Remove</Text></Pressable>}
   </View>)}
  </View>

  {/* 4. Impact growth chart */}
  <View style={styles.card}>
   <View style={styles.stepBetween}>
    <View style={styles.stepHead}><View style={styles.stepBadge}><Text style={styles.stepNum}>4</Text></View><Text style={styles.cardTitle}>Impact growth chart</Text></View>
    <Pressable style={[styles.addBtn,!editable&&styles.disabled]} disabled={!editable} onPress={()=>{const yr=new Date().getFullYear();addItem("GROWTH",{title:String(yr),year:yr,value:0,description:""});}}><Text style={styles.addBtnText}>+ Add year</Text></Pressable>
   </View>
   <Text style={styles.label}>Title</Text>
   <TextInput style={styles.input} editable={editable} value={str(growthSec?.fields.heading)} onChangeText={v=>setGroupField("GROWTH","heading",v)}/>
   <Text style={styles.label}>Caption</Text>
   <TextInput style={styles.input} editable={editable} value={str(growthSec?.fields.intro)} onChangeText={v=>setGroupField("GROWTH","intro",v)}/>
   <Text style={styles.label}>Data Source</Text>
   <TextInput style={styles.input} editable={editable} value={str(growthSec?.fields.source)} onChangeText={v=>setGroupField("GROWTH","source",v)}/>
   {items(growthSec?.fields.items).map((it,idx)=><View key={idx} style={styles.repeatRow}>
    <Text style={styles.label}>Year</Text>
    <TextInput style={styles.input} keyboardType="numeric" editable={editable} value={numStr(it.year)} onChangeText={v=>{const yr=Number(v)||new Date().getFullYear();updateItem("GROWTH",idx,{year:yr,title:String(yr)});}}/>
    <Text style={styles.label}>Value</Text>
    <TextInput style={styles.input} keyboardType="numeric" editable={editable} value={numStr(it.value)} onChangeText={v=>updateItem("GROWTH",idx,{value:v===""?0:Number(v)})}/>
    {editable&&<Pressable style={styles.delBtn} onPress={()=>removeItem("GROWTH",idx)}><Text style={styles.delText}>Remove</Text></Pressable>}
   </View>)}
  </View>

  {/* 5. Geographical reach */}
  <View style={styles.card}>
   <View style={styles.stepBetween}>
    <View style={styles.stepHead}><View style={styles.stepBadge}><Text style={styles.stepNum}>5</Text></View><Text style={styles.cardTitle}>Geographical reach</Text></View>
    <Pressable style={[styles.addBtn,!editable&&styles.disabled]} disabled={!editable} onPress={()=>addItem("GEOGRAPHY",{title:"",description:"",level:"HIGH",value:1})}><Text style={styles.addBtnText}>+ Add state / pin</Text></Pressable>
   </View>
   <Text style={styles.label}>Title</Text>
   <TextInput style={styles.input} editable={editable} value={str(geoSec?.fields.heading)} onChangeText={v=>setGroupField("GEOGRAPHY","heading",v)}/>
   <Text style={styles.label}>Data Source</Text>
   <TextInput style={styles.input} editable={editable} value={str(geoSec?.fields.source)} onChangeText={v=>setGroupField("GEOGRAPHY","source",v)}/>
   {items(geoSec?.fields.items).map((it,idx)=><View key={idx} style={styles.repeatRow}>
    <Text style={styles.label}>State / Region / Figure</Text>
    <TextInput style={styles.input} editable={editable} value={str(it.title)} placeholder="West Bengal" onChangeText={v=>updateItem("GEOGRAPHY",idx,{title:v})}/>
    <NativeCustomDropdown label="Level" value={str(it.level)||"HIGH"} disabled={!editable}
     onChange={v=>updateItem("GEOGRAPHY",idx,{level:v})}
     options={[{value:"HIGH",label:"High Impact"},{value:"MEDIUM",label:"Medium"},{value:"EXPANDING",label:"Expanding"}]}/>
    <Text style={styles.label}>Count (optional)</Text>
    <TextInput style={styles.input} keyboardType="numeric" editable={editable} value={numStr(it.value)} onChangeText={v=>updateItem("GEOGRAPHY",idx,{value:v===""?undefined:Number(v)})}/>
    <Text style={styles.label}>Latitude (optional)</Text>
    <TextInput style={styles.input} keyboardType="numeric" editable={editable} value={numStr(it.latitude)} onChangeText={v=>updateItem("GEOGRAPHY",idx,{latitude:v===""?undefined:Number(v)})}/>
    <Text style={styles.label}>Longitude (optional)</Text>
    <TextInput style={styles.input} keyboardType="numeric" editable={editable} value={numStr(it.longitude)} onChangeText={v=>updateItem("GEOGRAPHY",idx,{longitude:v===""?undefined:Number(v)})}/>
    {editable&&<Pressable style={styles.delBtn} onPress={()=>removeItem("GEOGRAPHY",idx)}><Text style={styles.delText}>Remove</Text></Pressable>}
   </View>)}
  </View>

  {/* 6. Impact by category */}
  <View style={styles.card}>
   <View style={styles.stepBetween}>
    <View style={styles.stepHead}><View style={styles.stepBadge}><Text style={styles.stepNum}>6</Text></View><Text style={styles.cardTitle}>Impact by category</Text></View>
    <Pressable style={[styles.addBtn,!editable&&styles.disabled]} disabled={!editable} onPress={()=>addItem("BREAKDOWN",{title:"",percentage:0,description:""})}><Text style={styles.addBtnText}>+ Add category</Text></Pressable>
   </View>
   <Text style={styles.label}>Title</Text>
   <TextInput style={styles.input} editable={editable} value={str(bdSec?.fields.heading)} onChangeText={v=>setGroupField("BREAKDOWN","heading",v)}/>
   <Pressable disabled={!editable} onPress={()=>setGroupField("BREAKDOWN","claimsFullBreakdown",!(bdSec?.fields.claimsFullBreakdown===true))} style={styles.checkRow}>
    <Text style={styles.btnText}>{bdSec?.fields.claimsFullBreakdown===true?"☑":"☐"} Complete 100% breakdown</Text>
   </Pressable>
   {items(bdSec?.fields.items).map((it,idx)=><View key={idx} style={styles.repeatRow}>
    <View style={{flexDirection:"row",alignItems:"center",gap:8}}>
     <View style={{width:14,height:14,borderRadius:7,backgroundColor:BREAKDOWN_COLORS[idx%BREAKDOWN_COLORS.length]}}/>
     <Text style={styles.label}>Category Label</Text>
    </View>
    <TextInput style={styles.input} editable={editable} value={str(it.title)} placeholder="Healthcare" onChangeText={v=>updateItem("BREAKDOWN",idx,{title:v})}/>
    <Text style={styles.label}>Percent (%)</Text>
    <TextInput style={styles.input} keyboardType="numeric" editable={editable} value={numStr(it.percentage)} onChangeText={v=>updateItem("BREAKDOWN",idx,{percentage:v===""?0:Number(v)})}/>
    {editable&&<Pressable style={styles.delBtn} onPress={()=>removeItem("BREAKDOWN",idx)}><Text style={styles.delText}>Remove</Text></Pressable>}
   </View>)}
  </View>

  {/* 7. Key impact areas */}
  <View style={styles.card}>
   <View style={styles.stepBetween}>
    <View style={styles.stepHead}><View style={styles.stepBadge}><Text style={styles.stepNum}>7</Text></View><Text style={styles.cardTitle}>Key impact areas</Text></View>
    <Pressable style={[styles.addBtn,!editable&&styles.disabled]} disabled={!editable} onPress={()=>addItem("FOCUS",{title:"",description:""})}><Text style={styles.addBtnText}>+ Add area</Text></Pressable>
   </View>
   {items(focusSec?.fields.items).map((it,idx)=><View key={idx} style={styles.repeatRow}>
    <Text style={styles.label}>Area Title</Text>
    <TextInput style={styles.input} editable={editable} value={str(it.title)} onChangeText={v=>updateItem("FOCUS",idx,{title:v})}/>
    <Text style={styles.label}>Description</Text>
    <TextInput style={styles.input} editable={editable} value={str(it.description)} onChangeText={v=>updateItem("FOCUS",idx,{description:v})}/>
    {editable&&<Pressable style={styles.delBtn} onPress={()=>removeItem("FOCUS",idx)}><Text style={styles.delText}>Remove</Text></Pressable>}
   </View>)}
  </View>

  {/* 8. Success stories */}
  <View style={styles.card}>
   <View style={styles.stepBetween}>
    <View style={styles.stepHead}><View style={styles.stepBadge}><Text style={styles.stepNum}>8</Text></View><Text style={styles.cardTitle}>Success stories</Text></View>
    <Pressable style={[styles.addBtn,!editable&&styles.disabled]} disabled={!editable} onPress={()=>addItem("STORIES",{title:"",description:"",consentConfirmed:false})}><Text style={styles.addBtnText}>+ Add story</Text></Pressable>
   </View>
   {items(storiesSec?.fields.items).map((it,idx)=><View key={idx} style={styles.repeatRow}>
    <Text style={styles.label}>Story Title / Name</Text>
    <TextInput style={styles.input} editable={editable} value={str(it.title)} onChangeText={v=>updateItem("STORIES",idx,{title:v})}/>
    <Text style={styles.label}>Story Summary</Text>
    <TextInput style={styles.input} editable={editable} value={str(it.description)} onChangeText={v=>updateItem("STORIES",idx,{description:v})}/>
    <Pressable disabled={!editable} onPress={()=>updateItem("STORIES",idx,{consentConfirmed:!(it.consentConfirmed===true)})} style={styles.checkRow}>
     <Text style={styles.btnText}>{it.consentConfirmed===true?"☑":"☐"} Public-sharing consent confirmed</Text>
    </Pressable>
    {editable&&<Pressable style={styles.delBtn} onPress={()=>removeItem("STORIES",idx)}><Text style={styles.delText}>Remove</Text></Pressable>}
   </View>)}
  </View>

  {/* 9. Latest updates */}
  <View style={styles.card}>
   <View style={styles.stepBetween}>
    <View style={styles.stepHead}><View style={styles.stepBadge}><Text style={styles.stepNum}>9</Text></View><Text style={styles.cardTitle}>Latest updates</Text></View>
    <Pressable style={[styles.addBtn,!editable&&styles.disabled]} disabled={!editable} onPress={()=>addItem("UPDATES",{title:"",description:""})}><Text style={styles.addBtnText}>+ Add update</Text></Pressable>
   </View>
   {items(updatesSec?.fields.items).map((it,idx)=><View key={idx} style={styles.repeatRow}>
    <Text style={styles.label}>Update Headline</Text>
    <TextInput style={styles.input} editable={editable} value={str(it.title)} onChangeText={v=>updateItem("UPDATES",idx,{title:v})}/>
    <Text style={styles.label}>Details</Text>
    <TextInput style={styles.input} editable={editable} value={str(it.description)} onChangeText={v=>updateItem("UPDATES",idx,{description:v})}/>
    {editable&&<Pressable style={styles.delBtn} onPress={()=>removeItem("UPDATES",idx)}><Text style={styles.delText}>Remove</Text></Pressable>}
   </View>)}
  </View>

  {/* 10. Call to action */}
  <View style={styles.card}>
   <View style={styles.stepBetween}>
    <View style={styles.stepHead}><View style={styles.stepBadge}><Text style={styles.stepNum}>10</Text></View><Text style={styles.cardTitle}>Call to action</Text></View>
    <Pressable style={[styles.addBtn,!editable&&styles.disabled]} disabled={!editable} onPress={()=>addItem("CTA",{title:"",description:""})}><Text style={styles.addBtnText}>+ Add badge</Text></Pressable>
   </View>
   <Text style={styles.label}>Title</Text>
   <TextInput style={styles.input} editable={editable} value={str(ctaSec?.fields.heading)} onChangeText={v=>setGroupField("CTA","heading",v)}/>
   <Text style={styles.label}>Subtitle</Text>
   <TextInput style={styles.input} editable={editable} value={str(ctaSec?.fields.intro)} onChangeText={v=>setGroupField("CTA","intro",v)}/>
   <Text style={styles.label}>Button label</Text>
   <TextInput style={styles.input} editable={editable} value={str(ctaSec?.fields.ctaLabel)} onChangeText={v=>setGroupField("CTA","ctaLabel",v)}/>
   <NativeCustomDropdown label="Button link" value={str(ctaSec?.fields.ctaPath)} disabled={!editable}
    onChange={v=>setGroupField("CTA","ctaPath",v)} options={[{value:"",label:"None (optional)"},...VALID_CTA_PATHS]}/>
   {items(ctaSec?.fields.items).map((it,idx)=><View key={idx} style={styles.repeatRow}>
    <Text style={styles.label}>Badge Title</Text>
    <TextInput style={styles.input} editable={editable} value={str(it.title)} onChangeText={v=>updateItem("CTA",idx,{title:v})}/>
    <Text style={styles.label}>Badge Subtitle</Text>
    <TextInput style={styles.input} editable={editable} value={str(it.description)} onChangeText={v=>updateItem("CTA",idx,{description:v})}/>
    {editable&&<Pressable style={styles.delBtn} onPress={()=>removeItem("CTA",idx)}><Text style={styles.delText}>Remove</Text></Pressable>}
   </View>)}
  </View>

  {/* Bottom Action Bar */}
  <View style={styles.saveBar}>
   <View style={{flexDirection:"row",alignItems:"center",gap:8}}>
    <IconCheckCircle size={16} color={unsaved?"#B45309":"#047857"}/>
    <Text style={{fontSize:13,fontWeight:"700",color:unsaved?"#B45309":"#047857"}}>
     {unsaved?"Unsaved changes in draft":"All changes saved"}
    </Text>
   </View>
   <View style={styles.saveActions}>
    {editable&&<Pressable style={[styles.btn,styles.btnPrimary]} disabled={busy}
     onPress={()=>void run(`pages/${selected.pageRef}/draft`,"PUT",{content:toPayload(draft),expectedVersion:selected.version})}>
     <Text style={styles.btnPrimaryText}>Save Draft</Text>
    </Pressable>}
    {editable&&<Pressable style={[styles.btn,unsaved&&styles.disabled]} disabled={busy||unsaved}
     onPress={()=>{const err=validateSubmit();if(err){setError(err);return;}void run(`pages/${selected.pageRef}/submit`,"POST",{expectedVersion:selected.version});}}>
     <Text style={styles.btnText}>Submit for Review</Text>
    </Pressable>}
   </View>
  </View>
 </View>;
}

const styles=StyleSheet.create({
 root:{gap:14,paddingBottom:28},
 gap8:{gap:8},
 headerCard:{backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#E2E8F0",borderRadius:14,padding:14,gap:12},
 headerRow:{flexDirection:"row",alignItems:"center",gap:12},
 headerIcon:{width:40,height:40,borderRadius:10,backgroundColor:"#2563EB",alignItems:"center",justifyContent:"center"},
 headerTitle:{fontSize:17,fontWeight:"800",color:"#0F172A"},
 headerSub:{fontSize:12,color:"#64748B",marginTop:2},
 headerActions:{flexDirection:"row",flexWrap:"wrap",gap:8,alignItems:"center"},
 badge:{paddingHorizontal:10,paddingVertical:4,borderRadius:999,borderWidth:1},
 badgeLive:{backgroundColor:"#ECFDF5",borderColor:"#A7F3D0"},
 badgeReview:{backgroundColor:"#FFFBEB",borderColor:"#FDE68A"},
 badgeDraft:{backgroundColor:"#EFF6FF",borderColor:"#BFDBFE"},
 badgeText:{fontSize:11,fontWeight:"700"},
 badgeTextLive:{color:"#047857"},
 badgeTextReview:{color:"#B45309"},
 badgeTextDraft:{color:"#1D4ED8"},
 card:{backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#E2E8F0",borderRadius:14,padding:14,gap:10},
 stepBetween:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:8,flexWrap:"wrap"},
 stepHead:{flexDirection:"row",alignItems:"center",gap:8},
 stepBadge:{width:24,height:24,borderRadius:6,backgroundColor:"#2563EB",alignItems:"center",justifyContent:"center"},
 stepNum:{color:"#FFFFFF",fontSize:12,fontWeight:"800"},
 cardTitle:{fontSize:15,fontWeight:"700",color:"#0F172A"},
 cardSub:{fontSize:12,color:"#64748B"},
 label:{fontSize:12,fontWeight:"600",color:"#334155",marginTop:2},
 input:{borderWidth:1,borderColor:"#CBD5E1",borderRadius:8,paddingHorizontal:10,paddingVertical:8,fontSize:14,color:"#0F172A",backgroundColor:"#FFFFFF"},
 multiline:{minHeight:68,textAlignVertical:"top"},
 addBtn:{borderWidth:1,borderColor:"#BFDBFE",borderRadius:8,paddingHorizontal:10,paddingVertical:6,backgroundColor:"#FFFFFF"},
 addBtnText:{color:"#2563EB",fontSize:12,fontWeight:"700"},
 btn:{borderWidth:1,borderColor:"#CBD5E1",borderRadius:8,paddingHorizontal:12,paddingVertical:8,backgroundColor:"#FFFFFF",alignItems:"center",justifyContent:"center"},
 btnText:{color:"#0F172A",fontSize:13,fontWeight:"600"},
 btnPrimary:{backgroundColor:"#2563EB",borderColor:"#2563EB"},
 btnPrimaryText:{color:"#FFFFFF",fontSize:13,fontWeight:"700"},
 btnDanger:{backgroundColor:"#FFFFFF",borderColor:"#FECACA"},
 btnDangerText:{color:"#DC2626",fontSize:13,fontWeight:"700"},
 btnSuccess:{backgroundColor:"#ECFDF5",borderColor:"#A7F3D0"},
 btnSuccessText:{color:"#047857",fontSize:13,fontWeight:"700"},
 disabled:{opacity:0.5},
 repeatRow:{backgroundColor:"#F8FAFC",borderWidth:1,borderColor:"#E2E8F0",borderRadius:10,padding:10,gap:6},
 delBtn:{alignSelf:"flex-end",paddingHorizontal:10,paddingVertical:5,borderRadius:6,backgroundColor:"#FEF2F2",borderWidth:1,borderColor:"#FECACA",marginTop:4},
 delText:{color:"#DC2626",fontSize:12,fontWeight:"700"},
 checkRow:{paddingVertical:6},
 factsGrid:{flexDirection:"row",flexWrap:"wrap",gap:8},
 factTile:{backgroundColor:"#F8FAFC",borderWidth:1,borderColor:"#E2E8F0",borderRadius:8,padding:8,minWidth:92},
 factLbl:{fontSize:10,fontWeight:"700",color:"#64748B"},
 factVal:{fontSize:16,fontWeight:"800",color:"#0F172A",marginTop:2},
 metaNote:{fontSize:12,color:"#64748B"},
 errorBox:{backgroundColor:"#FEF2F2",borderWidth:1,borderColor:"#FECACA",borderRadius:10,padding:10},
 errorText:{color:"#991B1B",fontSize:13,fontWeight:"600"},
 noticeBox:{backgroundColor:"#ECFDF5",borderWidth:1,borderColor:"#A7F3D0",borderRadius:10,padding:10},
 noticeText:{color:"#047857",fontSize:13,fontWeight:"600"},
 saveBar:{backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#E2E8F0",borderRadius:14,padding:12,gap:10},
 saveActions:{flexDirection:"row",flexWrap:"wrap",gap:8}
});
