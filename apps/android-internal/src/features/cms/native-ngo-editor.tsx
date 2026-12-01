import {useMemo,useRef,useState} from "react";
import {Pressable,StyleSheet,Text,TextInput,View} from "react-native";
import * as Crypto from "expo-crypto";
import {identityRequest} from "../identity-access/http-client";
import {NativeCustomDropdown} from "../../shared/native-custom-dropdown";
import {IconCheckCircle,IconFileText,IconRefresh} from "../dashboard/dashboard-icons";
import {NativeCmsMediaUploader,type CmsPlacement} from "./native-cms-media-uploader";

export type NativeNgoView="80G"|"PAN"|"REGISTRATION"|"ANNUAL_REPORT"|"FINANCIAL"|"TRANSPARENCY";

type Section={kind:string;order:number;fields:Record<string,unknown>};
type Draft={
 kind:"COMPLIANCE"|"GALLERY";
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
 initialView?:NativeNgoView;
 canManage:boolean;
 canPublish:boolean;
 onReload:(pageRef:string)=>Promise<void>;
 onBack:()=>void;
 onExpired:()=>void;
};

const today=()=>new Date().toISOString().slice(0,10);
const str=(v:unknown)=>typeof v==="string"?v:"";
const items=(v:unknown)=>Array.isArray(v)?(v.filter(x=>!!x&&typeof x==="object"&&!Array.isArray(x)) as Record<string,unknown>[]):[];

function toPayload(d:Draft){
 return {
  kind:d.kind,
  slug:d.slug,
  title:d.title.trim()||(d.kind==="GALLERY"?"Website Gallery":"NGO Information"),
  seoTitle:d.seoTitle.trim()||d.title.trim()||"CareGanga Foundation",
  seoDescription:d.seoDescription,
  canonicalPath:d.kind==="COMPLIANCE"?"/ngo-information":"/gallery",
  sections:d.sections,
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

const VIEW_TABS:{value:NativeNgoView;label:string}[]=[
 {value:"80G",label:"80G Tax Benefit"},
 {value:"PAN",label:"PAN Details"},
 {value:"REGISTRATION",label:"Registrations"},
 {value:"ANNUAL_REPORT",label:"Annual Reports"},
 {value:"TRANSPARENCY",label:"Transparency"}
];

export function NativeNgoEditor({token,selected,initialView,canManage,canPublish,onReload,onBack,onExpired}:Props){
 const isFinancial=selected.kind==="GALLERY"||initialView==="FINANCIAL";
 const [ngoView,setNgoView]=useState<NativeNgoView>(initialView??(isFinancial?"FINANCIAL":"80G"));

 const initialDraft=useMemo<Draft>(()=>({
  kind:isFinancial?"GALLERY":"COMPLIANCE",
  slug:selected.slug,
  title:selected.title,
  seoTitle:selected.seoTitle,
  seoDescription:selected.seoDescription,
  sections:selected.sections,
  assets:selected.assets
 }),[selected,isFinancial]);

 const [draft,setDraft]=useState<Draft>(initialDraft);
 const baseline=useRef<string>(JSON.stringify(toPayload(initialDraft)));
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [mediaBusy,setMediaBusy]=useState(false);
 const [showDisable,setShowDisable]=useState(false);
 const [withdrawReason,setWithdrawReason]=useState("");

 const unsaved=useMemo(()=>JSON.stringify(toPayload(draft))!==baseline.current,[draft]);
 const isLive=selected.publicationStatus==="EFFECTIVE";
 const isScheduled=Boolean(selected.scheduledAt)||selected.publicationStatus==="SCHEDULED";
 const isSubmitted=selected.status==="SUBMITTED";
 const isDraft=selected.status==="DRAFT";
 const editable=canManage&&isDraft&&!busy&&!mediaBusy;

 const fields=draft.sections[0]?.fields??{};
 const docs=items(fields.documents);
 const gItems=items(fields.items);

 const setField=(key:string,val:unknown)=>{
  setDraft(d=>({...d,sections:d.sections.map((s,i)=>i===0?{...s,fields:{...s.fields,[key]:val}}:s)}));
 };
 const updateItem=(listKey:"documents"|"items",idx:number,patch:Record<string,unknown>)=>{
  setDraft(d=>({...d,sections:d.sections.map((s,i)=>{
   if(i!==0)return s;
   const cur=items(s.fields[listKey]);
   return {...s,fields:{...s.fields,[listKey]:cur.map((r,j)=>j===idx?{...r,...patch}:r)}};
  })}));
 };
 const addItem=(listKey:"documents"|"items",starter:Record<string,unknown>)=>{
  setDraft(d=>({...d,sections:d.sections.map((s,i)=>{
   if(i!==0)return s;
   return {...s,fields:{...s.fields,[listKey]:[...items(s.fields[listKey]),starter]}};
  })}));
 };
 const removeItem=(listKey:"documents"|"items",idx:number,role:"DOCUMENT"|"GALLERY")=>{
  setDraft(d=>({
   ...d,
   sections:d.sections.map((s,i)=>i===0?{...s,fields:{...s.fields,[listKey]:items(s.fields[listKey]).filter((_,j)=>j!==idx)}}:s),
   assets:d.assets.filter(a=>a.role!==role||a.order!==idx).map(a=>a.role===role&&a.order>idx?{...a,order:a.order-1}:a)
  }));
 };
 const moveItem=(listKey:"documents"|"items",fromIdx:number,toIdx:number,role:"DOCUMENT"|"GALLERY")=>{
  if(!editable||fromIdx===toIdx||fromIdx<0||toIdx<0)return;
  setDraft(d=>{
   const cur=items(d.sections[0]?.fields[listKey]);
   if(fromIdx>=cur.length||toIdx>=cur.length)return d;
   const next=[...cur];
   const [moved]=next.splice(fromIdx,1);
   next.splice(toIdx,0,moved);
   const reorder=(old:number)=>{
    if(old===fromIdx)return toIdx;
    if(fromIdx<toIdx&&old>fromIdx&&old<=toIdx)return old-1;
    if(fromIdx>toIdx&&old>=toIdx&&old<fromIdx)return old+1;
    return old;
   };
   return {
    ...d,
    sections:d.sections.map((s,i)=>i===0?{...s,fields:{...s.fields,[listKey]:next}}:s),
    assets:d.assets.map(a=>a.role===role?{...a,order:reorder(a.order)}:a)
   };
  });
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

 return <View style={styles.root}>
  {/* Header Card */}
  <View style={styles.headerCard}>
   <View style={styles.headerRow}>
    <View style={styles.headerIcon}><IconFileText size={20} color="#FFFFFF"/></View>
    <View style={{flex:1}}>
     <Text style={styles.headerTitle}>{isFinancial?"Financial Reports":"NGO Information & Compliance"}</Text>
     <Text style={styles.headerSub}>Edit statutory disclosures, documents and visibility. Changes go live after publish.</Text>
    </View>
   </View>
   <View style={styles.headerActions}>
    <View style={[styles.badge,isLive?styles.badgeLive:isSubmitted?styles.badgeReview:styles.badgeDraft]}>
     <Text style={[styles.badgeText,isLive?styles.badgeTextLive:isSubmitted?styles.badgeTextReview:styles.badgeTextDraft]}>
      {isLive?"Active / Live":isScheduled?"Scheduled":isSubmitted?"Awaiting Publish":"Draft"}
     </Text>
    </View>
    {canPublish&&(isLive||isScheduled)&&<Pressable style={[styles.btn,styles.btnDanger]} disabled={busy} onPress={()=>setShowDisable(v=>!v)}>
     <Text style={styles.btnDangerText}>Disable</Text>
    </Pressable>}
    {canPublish&&isSubmitted&&selected.approvalCaseRef&&!isLive&&<Pressable style={[styles.btn,styles.btnSuccess,unsaved&&styles.disabled]} disabled={busy||unsaved}
     onPress={()=>void run(`pages/${selected.pageRef}/publish`,"POST",{expectedVersion:selected.version,caseRef:selected.approvalCaseRef})}>
     <Text style={styles.btnSuccessText}>Enable &amp; Publish</Text>
    </Pressable>}
    <Pressable style={styles.btn} disabled={busy} onPress={()=>void onReload(selected.pageRef)}><IconRefresh size={16} color="#0F172A"/></Pressable>
    <Pressable style={styles.btn} disabled={busy} onPress={onBack}><Text style={styles.btnText}>All Pages</Text></Pressable>
   </View>
  </View>

  {!isFinancial&&<NativeCustomDropdown label="NGO Section" value={ngoView} disabled={false}
   onChange={v=>setNgoView(v as NativeNgoView)} options={VIEW_TABS}/>}

  {!!error&&<View style={styles.errorBox}><Text style={styles.errorText}>{error}</Text></View>}
  {!!notice&&<View style={styles.noticeBox}><Text style={styles.noticeText}>{notice}</Text></View>}

  {showDisable&&canPublish&&(isLive||isScheduled)&&<View style={[styles.card,{borderColor:"#FECACA",backgroundColor:"#FEF2F2"}]}>
   <Text style={[styles.cardTitle,{color:"#991B1B"}]}>Disable Public Page</Text>
   <TextInput style={styles.input} value={withdrawReason} onChangeText={setWithdrawReason} placeholder="Reason for hiding (min 8 chars)" placeholderTextColor="#94A3B8"/>
   <Pressable style={[styles.btn,styles.btnDanger,withdrawReason.trim().length<8&&styles.disabled]} disabled={busy||withdrawReason.trim().length<8}
    onPress={()=>void run(`pages/${selected.pageRef}/withdraw`,"POST",{expectedVersion:selected.version,reason:withdrawReason})}>
    <Text style={styles.btnDangerText}>Confirm Disable</Text>
   </Pressable>
  </View>}

  {!isDraft&&canManage&&<View style={[styles.card,{backgroundColor:"#EEF2FF",borderColor:"#C7D2FE"}]}>
   <Text style={{fontSize:13,color:"#312E81",fontWeight:"600"}}>
    Editing locked on {selected.status.toLowerCase()} revision. Start a new draft revision to edit.
   </Text>
   <Pressable style={[styles.btn,styles.btnPrimary]} disabled={busy}
    onPress={()=>void run(`pages/${selected.pageRef}/draft`,"PUT",{content:toPayload(draft),expectedVersion:selected.version})}>
    <Text style={styles.btnPrimaryText}>Start New Draft Revision</Text>
   </Pressable>
  </View>}

  {isFinancial?(
   <>
    <View style={styles.card}>
     <Text style={styles.cardTitle}>Section Settings</Text>
     <Text style={styles.label}>Publications Heading</Text>
     <TextInput style={styles.input} editable={editable} value={str(fields.publicationsHeading)} onChangeText={v=>setField("publicationsHeading",v)}/>
     <Text style={styles.label}>Description</Text>
     <TextInput style={[styles.input,styles.multiline]} multiline editable={editable} value={str(fields.publicationsDescription)} onChangeText={v=>setField("publicationsDescription",v)}/>
     <Text style={styles.label}>Empty State Text</Text>
     <TextInput style={styles.input} editable={editable} value={str(fields.publicationsEmptyText)} onChangeText={v=>setField("publicationsEmptyText",v)}/>
    </View>
    <View style={styles.card}>
     <View style={styles.between}>
      <Text style={styles.cardTitle}>Reports List ({gItems.length}/12)</Text>
      {editable&&gItems.length<12&&<Pressable style={styles.addBtn} onPress={()=>addItem("items",{title:"",caption:"",category:"Financial Reports",source:"CareGanga Foundation",asOfDate:today(),mediaType:"PUBLICATION",visible:true})}><Text style={styles.addBtnText}>+ Add Report</Text></Pressable>}
     </View>
     {gItems.map((it,idx)=><View key={idx} style={styles.repeatRow}>
      <View style={styles.between}>
       <Text style={styles.label}>Report {idx+1}</Text>
       <View style={{flexDirection:"row",gap:6,alignItems:"center"}}>
        {editable&&idx>0&&<Pressable style={styles.pill} onPress={()=>moveItem("items",idx,idx-1,"GALLERY")}><Text style={styles.pillText}>↑</Text></Pressable>}
        {editable&&idx<gItems.length-1&&<Pressable style={styles.pill} onPress={()=>moveItem("items",idx,idx+1,"GALLERY")}><Text style={styles.pillText}>↓</Text></Pressable>}
        <Pressable disabled={!editable} onPress={()=>updateItem("items",idx,{visible:!(it.visible!==false)})} style={[styles.pill,it.visible!==false&&styles.pillActive]}>
         <Text style={styles.pillText}>{it.visible!==false?"Active":"Inactive"}</Text>
        </Pressable>
       </View>
      </View>
      <Text style={styles.label}>Title</Text>
      <TextInput style={styles.input} editable={editable} value={str(it.title)} onChangeText={v=>updateItem("items",idx,{title:v})}/>
      <Text style={styles.label}>Category</Text>
      <TextInput style={styles.input} editable={editable} value={str(it.category)} onChangeText={v=>updateItem("items",idx,{category:v})}/>
      <Text style={styles.label}>Source</Text>
      <TextInput style={styles.input} editable={editable} value={str(it.source)} onChangeText={v=>updateItem("items",idx,{source:v})}/>
      <Text style={styles.label}>Published Date (YYYY-MM-DD)</Text>
      <TextInput style={styles.input} editable={editable} value={str(it.asOfDate)} onChangeText={v=>updateItem("items",idx,{asOfDate:v})}/>
      <NativeCustomDropdown label="File Type" value={str(it.mediaType)||"PUBLICATION"} disabled={!editable}
       onChange={v=>updateItem("items",idx,{mediaType:v})}
       options={[{value:"PUBLICATION",label:"Publication PDF"},{value:"PHOTO",label:"Photo"},{value:"VIDEO",label:"Video"}]}/>
      {editable&&<Pressable style={styles.delBtn} onPress={()=>removeItem("items",idx,"GALLERY")}><Text style={styles.delText}>Remove</Text></Pressable>}
     </View>)}
    </View>
   </>
  ):(
   <>
    <View style={styles.card}>
     <Text style={styles.cardTitle}>Section Settings</Text>
     <NativeCustomDropdown label="Public Verification Status" value={str(fields.verification)||"NOT_VERIFIED"} disabled={!editable}
      onChange={v=>setField("verification",v)}
      options={[{value:"NOT_VERIFIED",label:"Not Verified (Inactive)"},{value:"VERIFIED",label:"Verified (Active — 80G doc at pos 1)"}]}/>
     <Text style={styles.label}>Page Title</Text>
     <TextInput style={styles.input} editable={editable} value={draft.title} onChangeText={v=>setDraft(d=>({...d,title:v}))}/>
    </View>

    {(ngoView==="80G"||ngoView==="TRANSPARENCY"||ngoView==="ANNUAL_REPORT")&&<View style={styles.card}>
     <Text style={styles.cardTitle}>Main Content</Text>
     <Text style={styles.label}>Title</Text>
     <TextInput style={styles.input} editable={editable} value={str(fields.heading)} onChangeText={v=>setField("heading",v)}/>
     <Text style={styles.label}>Badge Text</Text>
     <TextInput style={styles.input} editable={editable} value={str(fields.badgeText)} onChangeText={v=>setField("badgeText",v)}/>
     <Text style={styles.label}>Subtitle / Heading</Text>
     <TextInput style={styles.input} editable={editable} value={str(fields.subtitle)} onChangeText={v=>setField("subtitle",v)}/>
     <Text style={styles.label}>Description</Text>
     <TextInput style={[styles.input,styles.multiline]} multiline editable={editable} value={str(fields.summary)} onChangeText={v=>setField("summary",v)}/>
    </View>}

    {(ngoView==="80G"||ngoView==="PAN"||ngoView==="TRANSPARENCY")&&<View style={styles.card}>
     <Text style={styles.cardTitle}>{ngoView==="PAN"?"PAN & Tax Profile":"Organisation Information"}</Text>
     <Text style={styles.label}>PAN Number</Text>
     <TextInput style={styles.input} editable={editable} value={str(fields.pan)} autoCapitalize="characters" onChangeText={v=>setField("pan",v.toUpperCase())}/>
     <Text style={styles.label}>Approval Number</Text>
     <TextInput style={styles.input} editable={editable} value={str(fields.approvalNumber)} onChangeText={v=>setField("approvalNumber",v)}/>
     <Text style={styles.label}>Registration Number</Text>
     <TextInput style={styles.input} editable={editable} value={str(fields.registrationNumber)} onChangeText={v=>setField("registrationNumber",v)}/>
     <Text style={styles.label}>Issuing Authority</Text>
     <TextInput style={styles.input} editable={editable} value={str(fields.issuer)} onChangeText={v=>setField("issuer",v)}/>
     <Text style={styles.label}>Valid From (YYYY-MM-DD)</Text>
     <TextInput style={styles.input} editable={editable} value={str(fields.validFrom)} onChangeText={v=>setField("validFrom",v)}/>
     <Text style={styles.label}>Valid Until (YYYY-MM-DD)</Text>
     <TextInput style={styles.input} editable={editable} value={str(fields.validUntil)} onChangeText={v=>setField("validUntil",v)}/>
     <Text style={styles.label}>Reviewed On (YYYY-MM-DD)</Text>
     <TextInput style={styles.input} editable={editable} value={str(fields.verifiedAsOf)} onChangeText={v=>setField("verifiedAsOf",v)}/>
     <Text style={styles.label}>Official Verification Source</Text>
     <TextInput style={styles.input} editable={editable} value={str(fields.source)} onChangeText={v=>setField("source",v)}/>
    </View>}

    {ngoView==="80G"&&<View style={styles.card}>
     <Text style={styles.cardTitle}>Donate Card</Text>
     <Text style={styles.label}>Title</Text>
     <TextInput style={styles.input} editable={editable} value={str(fields.donateTitle)} onChangeText={v=>setField("donateTitle",v)}/>
     <Text style={styles.label}>Description</Text>
     <TextInput style={styles.input} editable={editable} value={str(fields.donateDescription)} onChangeText={v=>setField("donateDescription",v)}/>
     <Text style={styles.label}>Button Text</Text>
     <TextInput style={styles.input} editable={editable} value={str(fields.donateButtonText)} onChangeText={v=>setField("donateButtonText",v)}/>
    </View>}

    <View style={styles.card}>
     <View style={styles.between}>
      <Text style={styles.cardTitle}>Documents ({docs.length}/6)</Text>
      {editable&&docs.length<6&&<Pressable style={styles.addBtn} onPress={()=>addItem("documents",{type:docs.length===0?"80G":ngoView==="REGISTRATION"?"REGISTRATION":ngoView==="ANNUAL_REPORT"?"ANNUAL_REPORT":"OTHER",title:"",asOfDate:today()})}><Text style={styles.addBtnText}>+ Add Document</Text></Pressable>}
     </View>
     {docs.map((doc,idx)=><View key={idx} style={styles.repeatRow}>
      <View style={styles.between}>
       <Text style={styles.label}>Document {idx+1}{idx===0?" · Primary Proof":""}</Text>
       <View style={{flexDirection:"row",gap:6}}>
        {editable&&idx>0&&<Pressable style={styles.pill} onPress={()=>moveItem("documents",idx,idx-1,"DOCUMENT")}><Text style={styles.pillText}>↑</Text></Pressable>}
        {editable&&idx<docs.length-1&&<Pressable style={styles.pill} onPress={()=>moveItem("documents",idx,idx+1,"DOCUMENT")}><Text style={styles.pillText}>↓</Text></Pressable>}
       </View>
      </View>
      <NativeCustomDropdown label="Document Type" value={str(doc.type)||"OTHER"} disabled={!editable}
       onChange={v=>updateItem("documents",idx,{type:v})}
       options={[{value:"80G",label:"80G Approval"},{value:"REGISTRATION",label:"Registration Certificate"},{value:"ANNUAL_REPORT",label:"Annual Report"},{value:"OTHER",label:"Other / PAN"}]}/>
      <Text style={styles.label}>Document Title</Text>
      <TextInput style={styles.input} editable={editable} value={str(doc.title)} onChangeText={v=>updateItem("documents",idx,{title:v})}/>
      <Text style={styles.label}>Document Date (YYYY-MM-DD)</Text>
      <TextInput style={styles.input} editable={editable} value={str(doc.asOfDate)} onChangeText={v=>updateItem("documents",idx,{asOfDate:v})}/>
      {editable&&<Pressable style={styles.delBtn} onPress={()=>removeItem("documents",idx,"DOCUMENT")}><Text style={styles.delText}>Remove</Text></Pressable>}
     </View>)}
    </View>

    <View style={styles.card}>
     <Text style={styles.cardTitle}>Important Note &amp; Disclaimer</Text>
     <Text style={styles.label}>Important Title</Text>
     <TextInput style={styles.input} editable={editable} value={str(fields.importantTitle)} onChangeText={v=>setField("importantTitle",v)}/>
     <Text style={styles.label}>Important Note</Text>
     <TextInput style={[styles.input,styles.multiline]} multiline editable={editable} value={str(fields.importantNote)} onChangeText={v=>setField("importantNote",v)}/>
     <Text style={styles.label}>Required Disclaimer</Text>
     <TextInput style={[styles.input,styles.multiline]} multiline editable={editable} value={str(fields.disclaimer)} onChangeText={v=>setField("disclaimer",v)}/>
    </View>
   </>
  )}

  <NativeCmsMediaUploader token={token} pageRef={selected.pageRef} revisionRef={selected.revisionRef}
   kind={draft.kind} sections={draft.sections} assets={draft.assets} disabled={!editable}
   onAttemptChange={setMediaBusy} onExpired={onExpired}
   onChange={assets=>setDraft(d=>({...d,assets}))}/>

  <View style={styles.saveBar}>
   <View style={{flexDirection:"row",alignItems:"center",gap:8}}>
    <IconCheckCircle size={16} color={unsaved?"#B45309":"#047857"}/>
    <Text style={{fontSize:13,fontWeight:"700",color:unsaved?"#B45309":"#047857"}}>
     {unsaved?"Unsaved changes":"All changes saved"}
    </Text>
   </View>
   <View style={styles.saveActions}>
    {editable&&<Pressable style={[styles.btn,styles.btnPrimary]} disabled={busy}
     onPress={()=>void run(`pages/${selected.pageRef}/draft`,"PUT",{content:toPayload(draft),expectedVersion:selected.version})}>
     <Text style={styles.btnPrimaryText}>Save Changes</Text>
    </Pressable>}
    {editable&&<Pressable style={[styles.btn,unsaved&&styles.disabled]} disabled={busy||unsaved}
     onPress={()=>void run(`pages/${selected.pageRef}/submit`,"POST",{expectedVersion:selected.version})}>
     <Text style={styles.btnText}>Submit for Review</Text>
    </Pressable>}
   </View>
  </View>
 </View>;
}

const styles=StyleSheet.create({
 root:{gap:14,paddingBottom:28},
 between:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:8,flexWrap:"wrap"},
 headerCard:{backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#E2E8F0",borderRadius:14,padding:14,gap:12},
 headerRow:{flexDirection:"row",alignItems:"center",gap:12},
 headerIcon:{width:40,height:40,borderRadius:10,backgroundColor:"#4F46E5",alignItems:"center",justifyContent:"center"},
 headerTitle:{fontSize:17,fontWeight:"800",color:"#0F172A"},
 headerSub:{fontSize:12,color:"#64748B",marginTop:2},
 headerActions:{flexDirection:"row",flexWrap:"wrap",gap:8,alignItems:"center"},
 badge:{paddingHorizontal:10,paddingVertical:4,borderRadius:999,borderWidth:1,flexShrink:0},
 badgeLive:{backgroundColor:"#ECFDF5",borderColor:"#A7F3D0"},
 badgeReview:{backgroundColor:"#FFFBEB",borderColor:"#FDE68A"},
 badgeDraft:{backgroundColor:"#EEF2FF",borderColor:"#C7D2FE"},
 badgeText:{fontSize:11,fontWeight:"700"},
 badgeTextLive:{color:"#047857"},
 badgeTextReview:{color:"#B45309"},
 badgeTextDraft:{color:"#4338CA"},
 card:{backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#E2E8F0",borderRadius:14,padding:14,gap:10},
 cardTitle:{fontSize:15,fontWeight:"700",color:"#0F172A"},
 label:{fontSize:12,fontWeight:"600",color:"#334155",marginTop:2},
 input:{borderWidth:1,borderColor:"#CBD5E1",borderRadius:8,paddingHorizontal:10,paddingVertical:8,fontSize:14,color:"#0F172A",backgroundColor:"#FFFFFF"},
 multiline:{minHeight:68,textAlignVertical:"top"},
 addBtn:{borderWidth:1,borderColor:"#C7D2FE",borderRadius:8,paddingHorizontal:10,paddingVertical:6,backgroundColor:"#EEF2FF",flexShrink:0},
 addBtnText:{color:"#4F46E5",fontSize:12,fontWeight:"700"},
 btn:{borderWidth:1,borderColor:"#CBD5E1",borderRadius:8,paddingHorizontal:12,paddingVertical:8,backgroundColor:"#FFFFFF",alignItems:"center",justifyContent:"center",flexShrink:0},
 btnText:{color:"#0F172A",fontSize:13,fontWeight:"600"},
 btnPrimary:{backgroundColor:"#4F46E5",borderColor:"#4F46E5"},
 btnPrimaryText:{color:"#FFFFFF",fontSize:13,fontWeight:"700"},
 btnDanger:{backgroundColor:"#FFFFFF",borderColor:"#FECACA"},
 btnDangerText:{color:"#DC2626",fontSize:13,fontWeight:"700"},
 btnSuccess:{backgroundColor:"#ECFDF5",borderColor:"#A7F3D0"},
 btnSuccessText:{color:"#047857",fontSize:13,fontWeight:"700"},
 disabled:{opacity:0.5},
 repeatRow:{backgroundColor:"#F8FAFC",borderWidth:1,borderColor:"#E2E8F0",borderRadius:10,padding:10,gap:6},
 delBtn:{alignSelf:"flex-end",paddingHorizontal:10,paddingVertical:5,borderRadius:6,backgroundColor:"#FEF2F2",borderWidth:1,borderColor:"#FECACA",marginTop:4,flexShrink:0},
 delText:{color:"#DC2626",fontSize:12,fontWeight:"700"},
 pill:{paddingHorizontal:10,paddingVertical:4,borderRadius:999,borderWidth:1,borderColor:"#CBD5E1",backgroundColor:"#FFFFFF",flexShrink:0},
 pillActive:{backgroundColor:"#EEF2FF",borderColor:"#A5B4FC"},
 pillText:{fontSize:11,fontWeight:"700",color:"#4338CA"},
 errorBox:{backgroundColor:"#FEF2F2",borderWidth:1,borderColor:"#FECACA",borderRadius:10,padding:10},
 errorText:{color:"#991B1B",fontSize:13,fontWeight:"600"},
 noticeBox:{backgroundColor:"#ECFDF5",borderWidth:1,borderColor:"#A7F3D0",borderRadius:10,padding:10},
 noticeText:{color:"#047857",fontSize:13,fontWeight:"600"},
 saveBar:{backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#E2E8F0",borderRadius:14,padding:12,gap:10},
 saveActions:{flexDirection:"row",flexWrap:"wrap",gap:8}
});
