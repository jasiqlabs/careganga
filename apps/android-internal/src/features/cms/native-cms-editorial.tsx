import {useCallback,useEffect,useRef,useState} from "react";
import {ActivityIndicator,Alert,KeyboardAvoidingView,Platform,Pressable,ScrollView,StyleSheet,Text,TextInput,useWindowDimensions,View}
 from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import * as Crypto from "expo-crypto";
import {careGangaTheme as t} from "../../../../../packages/design-tokens/src/index";
import {identityRequest} from "../identity-access/http-client";
import {NativeCustomDropdown} from "../../shared/native-custom-dropdown";
import {IconArrowLeft,IconCheckCircle,IconClock,IconFileText,IconRefresh,IconSearch,IconSliders} from "../dashboard/dashboard-icons";
import {NativeCmsMediaUploader} from "./native-cms-media-uploader";
import {NativeCmsReviewer} from "./native-cms-reviewer";
import {NativeImpactPageEditor} from "./native-impact-editor";
import {NativeNgoEditor} from "./native-ngo-editor";
import {NativeGalleryEditor} from "./native-gallery-editor";
import {NativeHeroBannersEditor} from "./native-hero-editor";
import {NativeMediaLibraryEditor} from "./native-media-library-editor";
import {NativeBlogManagementEditor} from "./native-blog-management-editor";
import {NativeTeamMembersEditor} from "./native-team-editor";
import {NativeUpcomingProjectsEditor} from "./native-upcoming-projects-editor";
type Page={pageRef:string;kind:string;slug:string;title:string;
 version:string;draftStatus:string;publicStatus:string|null};
type Section={kind:string;order:number;fields:Record<string,unknown>};
type EventSource={sourceRef:string;slug:string;title:string;category:string;summary:string;area:string;scheduledStart:string;scheduledEnd:string;status:string};
type TeamSource={sourceRef:string;proof:string;name:string;designation:string};
type ProjectSource={sourceRef:string;title:string;category:string;area:string};
type CampaignSource={sourceRef:string;title:string;category:string;area:string};
type Asset={fileRef:string;version:number;role:string;altText:string;order:number};
type Navigation={loginDesired:boolean;memberJoinDesired:boolean;
 volunteerJoinDesired:boolean};
type Detail={pageRef:string;kind:string;slug:string;version:number;
 revisionRef:string;status:string;approvalCaseRef:string|null;
 title:string;seoTitle:string;seoDescription:string;canonicalPath:string;
 sections:Section[];assets:Asset[];bundledAssets?:{key:string;role:string;order:number;altText:string}[];navigation:Navigation|null;
 publicationStatus:string;scheduledAt:string|null};
// Same existing CMS editorial page types, slugs and initial section shapes as
// the original Web CmsExtendedWorkspace. These are draft defaults, not a
// second publication or independent CMS module.
type NewKind="HOME"|"ABOUT"|"IMPACT"|"COMPLIANCE"|"GALLERY"|"ARTICLE"|"CONTACT"|"HEALTHCARE"|"POLICY";
type NewPage={kind:NewKind;slug:string;title:string;seoTitle:string;
 seoDescription:string;sections:Section[];assets:Asset[];navigation?:Navigation};
const newKinds:NewKind[]=["HOME","ABOUT","IMPACT","COMPLIANCE","GALLERY","ARTICLE",
 "CONTACT","HEALTHCARE","POLICY"];
const legalPages=[["terms-and-conditions","Terms & Conditions"],
 ["privacy-policy","Privacy Policy"],["cookie-policy","Cookie Policy"],
 ["disclaimer","Disclaimer"],["refund-and-cancellation","Refund & Cancellation"],
 ["grievance-redressal","Grievance Redressal"],
 ["copyright-and-intellectual-property","Copyright & Intellectual Property"],
 ["mandatory-declaration","Mandatory Declaration"],["membership-policy","Membership Policy"]];
const impactGroups=["HERO","PILLARS","STATS","GROWTH","GEOGRAPHY",
 "BREAKDOWN","FOCUS","STORIES","UPDATES","CTA"];
const day=()=>new Date().toISOString().slice(0,10);
const initialKind=(kind:NewKind):NewPage=>{
 const sections:Section[]=kind==="HOME"?[{kind:"HERO",order:0,fields:{
  heading:"",subtitle:"",description:"",eyebrow:"",visible:true,textOnly:false,
  headingFont:"SERIF",headingWeight:"BOLD",headingSize:"LARGE",
  headingColor:"#FFE34A",subtitleColor:"#8CF442",tags:[]}}]:
 kind==="ABOUT"?[{kind:"RICH_TEXT",order:20,fields:{
  heading:"About the Foundation",body:"",variant:"STANDARD"}}]:
 kind==="IMPACT"?
  impactGroups.map((group,order)=>({kind:"IMPACT_GROUP",order,fields:{
   group,heading:"",intro:"",source:"",asOfDate:day(),items:[]}})):
 kind==="COMPLIANCE"?[{kind:"COMPLIANCE_FACTS",order:0,fields:{
   heading:"",summary:"",badgeText:"",subtitle:"",importantNote:"",
   donateTitle:"",donateDescription:"",donateButtonText:"",importantTitle:"",
   issuer:"",pan:"",registrationNumber:"",approvalNumber:"",
   validFrom:"",validUntil:"",verifiedAsOf:day(),source:"",
   verification:"NOT_VERIFIED",
   disclaimer:"Check current official records before claiming a tax benefit.",
   documents:[]}}]:
 kind==="GALLERY"?[{kind:"GALLERY_GRID",order:0,fields:{
   heading:"",description:"",videosHeading:"Stories in Motion",
   videosDescription:"",publicationsHeading:"Publications & Reports",
   publicationsDescription:"",photosEmptyText:"",videosEmptyText:"",
   publicationsEmptyText:"",items:[]}}]:
 kind==="ARTICLE"?[{kind:"ARTICLE_BODY",order:0,fields:{
   heading:"",category:"",excerpt:"",body:"",authorLabel:"",
   source:"",asOfDate:day(),tags:[]}}]:
 kind==="CONTACT"?[
  {kind:"CONTACT_INFO",order:0,fields:{
   heroTitle:"Get In Touch",heroIntro:"",officeHours:"",mapUrl:"",
   inquiries:[{title:"General Inquiries",description:""},
    {title:"Volunteer With Us",description:""},
    {title:"CSR Partnerships",description:""}],faqs:[],socialLinks:[]}},
  {kind:"RICH_TEXT",order:1,fields:{
   heading:"Contact the Foundation",
   body:"Send a private message to CareGanga Foundation for general information.",
   eyebrow:"",variant:"STANDARD",highlights:[]}}]:
 kind==="POLICY"?[{kind:"RICH_TEXT",order:0,fields:{
   heading:legalPages[0][1],body:"",eyebrow:"",variant:"STANDARD",highlights:[]}}]:
 [{kind:"HERO",order:0,fields:{
   heading:"Healthcare Assistance",subtitle:"",description:"",eyebrow:"",
   tags:[],visible:true,textOnly:false,headingFont:"SERIF",headingWeight:"BOLD",
   headingSize:"LARGE",headingColor:"#FFE34A",subtitleColor:"#8CF442"}},
  {kind:"HEALTHCARE_CATEGORIES",order:10,fields:{
   heading:"",intro:"",categories:[]}}];
 const slug=kind==="HOME"?"home":kind==="ABOUT"?"about":kind==="IMPACT"?"our-impact":kind==="COMPLIANCE"?"80g":
  kind==="POLICY"?legalPages[0][0]:kind.toLowerCase();
 return {kind,slug,title:kind==="POLICY"?legalPages[0][1]:"",
  seoTitle:"",seoDescription:"",sections,assets:[],
  ...(kind==="HOME"?{navigation:{loginDesired:true,
   memberJoinDesired:false,volunteerJoinDesired:false}}:{})};
};
const canonicalFor=(kind:NewKind,slug:string)=>kind==="HOME"?"/":
 kind==="ABOUT"?"/about":kind==="COMPLIANCE"?
 "/ngo-information":kind==="ARTICLE"?"/blog/"+slug:
 kind==="POLICY"?"/policies/"+slug:"/"+slug;
type Props={token:string;canManage:boolean;canPublish:boolean;
 canReview:boolean;initialKind?:"HOME"|"IMPACT"|"COMPLIANCE"|"FINANCIAL"|"GALLERY"|"MEDIA"|"BLOG"|"TEAM"|"PROJECTS";
 onExit:()=>void;onExpired:()=>void};
type Command={kind:string;key:string;path:string;
 method:"PUT"|"POST";payload:Record<string,unknown>};
const title=(name:string)=>name.replaceAll("_"," ").replace(/([a-z])([A-Z])/g,"$1 $2")
 .replace(/\b\w/g,c=>c.toUpperCase());
async function api<T>(token:string,path:string,method:"GET"|"PUT"|"POST"="GET",
 body?:Record<string,unknown>):Promise<T>{
 const response=await identityRequest("/api/cms/"+path,{
  method,cache:"no-store",headers:{Authorization:"Bearer "+token,
   ...(body?{"Content-Type":"application/json"}:{})},
  ...(body?{body:JSON.stringify(body)}:{})});
 if(!response.ok)throw Object.assign(new Error(
  response.status===401?"Sign in again.":
  response.status===403?"Your Foundation CMS permission does not allow this action.":
  response.status===409?"Original page changed or was already reviewed. Reload before retrying.":
  "The original CMS outcome cannot be verified."
 ),{status:response.status});
 return response.json() as Promise<T>;
}
const button=(label:string,run:()=>void,disabled=false)=>
 <Pressable accessibilityRole="button" accessibilityState={{disabled}}
  disabled={disabled} onPress={run}
  style={[styles.button,disabled&&styles.disabled]}>
  <Text style={styles.text}>{label}</Text>
 </Pressable>;
/** Native first-item defaults mirror current CG18 validated extended sections.
 * Real-person consent is NEVER pre-confirmed and no future module is created.
 */
const listLimit=(name:string,section?:string)=>name==="faqs"?8:
 name==="socialLinks"||name==="inquiries"?3:name==="categories"?12:
 name==="documents"?6:name==="tags"?8:name==="items"?
 section==="GALLERY_GRID"?12:16:24;
const initialListItem=(name:string,section?:string,group?:string):
 Record<string,unknown>|null=>{
 if(name==="faqs")return {question:"",answer:""};
 if(name==="socialLinks")return {network:"Facebook",url:""};
 if(name==="inquiries")return {title:"",description:""};
 if(name==="categories"&&section==="HEALTHCARE_CATEGORIES")
  return {title:"",description:""};
 if(name==="documents"&&section==="COMPLIANCE_FACTS")
  return {type:"OTHER",title:"",asOfDate:day()};
 if(name==="items"&&section==="GALLERY_GRID")
  return {title:"",caption:"",category:"",mediaType:"PHOTO",source:"",
   asOfDate:day(),visible:true};
 if(name==="items"&&section==="IMPACT_GROUP"){
  const v:Record<string,unknown>={title:"",description:""};
  if(group==="STATS")v.value=0;
  if(group==="GROWTH"){v.value=0;v.year=new Date().getUTCFullYear()}
  if(group==="BREAKDOWN")v.percentage=0;
  if(group==="STORIES")v.consentConfirmed=false;
  return v;
 }
 return null;
};
type FieldProps={name:string;value:unknown;onChange:(value:unknown)=>void;
 locked:boolean;depth?:number;sectionKind?:string;impactGroup?:string};
function EditField({name,value,onChange,locked,depth=0,
 sectionKind,impactGroup}:FieldProps){
 if(depth>4)return <Text style={styles.note}>Additional protected content is preserved.</Text>;
 if(typeof value==="boolean")return button((value?"✓ ":"")+title(name),
  ()=>onChange(!value),locked);
 if(typeof value==="number"&&Number.isFinite(value))
  return <View style={styles.field}>
   <Text style={styles.note}>{title(name)}</Text>
   <TextInput style={styles.input} accessibilityLabel={title(name)}
    value={String(value)} editable={!locked} keyboardType="numeric"
    onChangeText={v=>{if(/^\d{0,10}$/.test(v))
     onChange(v===""?0:Number(v));}}/>
  </View>;
 if(typeof value==="string")return <View style={styles.field}>
  <Text style={styles.note}>{title(name)}</Text>
  <TextInput style={styles.input} accessibilityLabel={title(name)}
   value={value} onChangeText={onChange} editable={!locked}
   multiline={value.length>160||["body","description","bio","summary"].includes(name)}
   maxLength={name.toLowerCase().includes("description")?3000:5000}/>
 </View>;
 if(Array.isArray(value)){
  const initial=initialListItem(name,sectionKind,impactGroup);
  const cap=listLimit(name,sectionKind);
  const allText=!initial&&value.every(x=>typeof x==="string");
  const allObjects=value.every(x=>x&&typeof x==="object"&&!Array.isArray(x));
  return <View style={styles.nested}>
   <Text style={styles.heading}>{title(name)} ({value.length}/{cap})</Text>
   {value.map((v,i)=><View style={styles.nested} key={i}>
    <Text style={styles.note}>Item {i+1}</Text>
    <EditField name={Array.isArray(v)?"List":name.slice(0,-1)||"Item"}
     value={v} locked={locked} depth={depth+1}
     sectionKind={sectionKind} impactGroup={impactGroup}
     onChange={next=>onChange(value.map((x,j)=>j===i?next:x))}/>
    {button("Remove item "+(i+1),()=>onChange(value.filter((_,j)=>i!==j)),locked)}
   </View>)}
   {value.length<cap&&allText&&
    button("Add list item",()=>onChange([...value,""]),locked)}
   {value.length===0&&initial&&
    button("Add "+title(name)+" item",()=>onChange([initial]),locked)}
   {value.length>0&&value.length<cap&&allObjects&&
    button("Add another "+title(name),()=>onChange([...value,
     Object.fromEntries(Object.entries(value[value.length-1] as Record<string,unknown>)
      .map(([k,x])=>[k,typeof x==="string"?"":typeof x==="number"?0:
        typeof x==="boolean"?false:Array.isArray(x)?[]:x]))]),locked)}
  </View>;
 }
 if(value&&typeof value==="object"){
  const fields=value as Record<string,unknown>;
  return <View style={styles.nested}>
   <Text style={styles.heading}>{title(name)}</Text>
   {Object.entries(fields).map(([k,v])=>
    <EditField key={k} name={k} value={v} locked={locked} depth={depth+1}
     sectionKind={sectionKind} impactGroup={impactGroup}
     onChange={next=>onChange({...fields,[k]:next})}/>)}
  </View>;
 }
 return <Text style={styles.note}>{title(name)}: No value recorded</Text>;
}
function eventFields(v:EventSource):Section[]{return [{kind:"ARTICLE_BODY",order:0,fields:{heading:v.title,category:v.category,excerpt:v.summary.slice(0,400).trim(),body:v.summary,authorLabel:"CareGanga Foundation",source:"Approved Foundation event",asOfDate:day(),tags:[],sourceEventRef:v.sourceRef}}];}
function EventSelection({sections,choices,error,locked,refresh,onSelect}:{sections:Section[];choices:EventSource[];error:string;locked:boolean;refresh:()=>void;onSelect:(v:EventSource)=>void}){
 const current=sections.find(s=>s.kind==="ARTICLE_BODY")?.fields.sourceEventRef;
 return <View style={styles.panel}><Text accessibilityRole="header" style={styles.heading}>Approved Foundation event</Text><Text style={styles.note}>Only the current reviewed source may be published. Separate CMS approval remains necessary.</Text>{button("Refresh approved events",refresh,locked)}{!!error&&<Text accessibilityRole="alert">{error}</Text>}{!!current&&!choices.some(v=>v.sourceRef===current)&&<Text>Current selection — refresh to verify.</Text>}{choices.map(v=>button((v.sourceRef===current?"✓ ":"")+v.title+" · "+v.category+" · "+new Date(v.scheduledStart).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"}),()=>onSelect(v),locked))}</View>;
}
function TeamSelection({sections,choices,error,locked,refresh,onChange}:{sections:Section[];choices:TeamSource[];error:string;locked:boolean;refresh:()=>void;onChange:(s:Section[])=>void}){
 const current=sections.find(s=>s.kind==="TEAM");
 const people=Array.isArray(current?.fields.members)?current.fields.members as TeamSource[]:[];
 const set=(next:TeamSource[])=>onChange([...sections.filter(s=>s.kind!=="TEAM"),...(next.length?[{kind:"TEAM",order:70,fields:{heading:typeof current?.fields.heading==="string"?current.fields.heading:"Our team",members:next}}]:[])]);
 return <View style={styles.panel}><Text accessibilityRole="header" style={styles.heading}>Public team directory</Text>
 <Text style={styles.note}>Select current consented staff name and designation only. No portrait or biography; independent CMS approval is required.</Text>
 <Pressable disabled={locked} accessibilityRole="button" onPress={refresh}><Text style={styles.heading}>Refresh consented staff</Text></Pressable>
 {!!error&&<Text accessibilityRole="alert">{error}</Text>}{!choices.length&&!error&&<Text>No current consented staff sources.</Text>}
 {choices.map(p=>{const checked=people.some(x=>x.sourceRef===p.sourceRef&&x.proof===p.proof);const disabled=locked||(!people.some(x=>x.sourceRef===p.sourceRef)&&people.length>=15);
  return <Pressable key={p.sourceRef} accessibilityRole="checkbox" accessibilityState={{checked,disabled}} disabled={disabled} onPress={()=>set(checked?people.filter(x=>x.sourceRef!==p.sourceRef):[...people.filter(x=>x.sourceRef!==p.sourceRef),p])}><Text style={styles.note}>{checked?"✓ ":"○ "}{p.name} · {p.designation}</Text></Pressable>})}
 {people.filter(p=>!choices.some(x=>x.sourceRef===p.sourceRef&&x.proof===p.proof)).map((p,i)=><Pressable key={i} disabled={locked} accessibilityRole="button" onPress={()=>set(people.filter(x=>x!==p))}><Text>Remove unavailable or historical profile</Text></Pressable>)}
 </View>;
}
function ProjectSelection({sections,choices,error,locked,refresh,onChange}:{sections:Section[];choices:ProjectSource[];error:string;locked:boolean;refresh:()=>void;onChange:(s:Section[])=>void}){
 const current=sections.find(s=>s.kind==="PROJECT_TEASER"),refs=Array.isArray(current?.fields.sourceRefs)?current.fields.sourceRefs as string[]:[];
 const set=(next:string[],enabled=!!current||next.length>0)=>onChange([...sections.filter(s=>s.kind!=="PROJECT_TEASER"),...(enabled?[{kind:"PROJECT_TEASER",order:60,fields:{heading:typeof current?.fields.heading==="string"?current.fields.heading:"Our Projects",sourceRefs:next}}]:[])]);
 return <View style={styles.panel}><Text accessibilityRole="header" style={styles.heading}>Approved operational projects</Text><Text style={styles.note}>Select the reviewed CG-05 source. Only a separate CMS publication can show it publicly.</Text>
 {button(current?"Keep project directory available ✓":"Keep project directory available",()=>set(refs,!current),locked||refs.length>0)}
 <Pressable accessibilityRole="button" disabled={locked} onPress={refresh}><Text style={styles.heading}>Refresh approved projects</Text></Pressable>
 {!!error&&<Text accessibilityRole="alert">{error}</Text>}{!choices.length&&!error&&<Text>No current eligible projects.</Text>}
 {choices.map(p=><Pressable key={p.sourceRef} accessibilityRole="checkbox" accessibilityState={{checked:refs.includes(p.sourceRef),disabled:locked||(!refs.includes(p.sourceRef)&&refs.length>=12)}} disabled={locked||(!refs.includes(p.sourceRef)&&refs.length>=12)} onPress={()=>set(refs.includes(p.sourceRef)?refs.filter(x=>x!==p.sourceRef):[...refs,p.sourceRef])}><Text style={styles.note}>{refs.includes(p.sourceRef)?"✓ ":"○ "}{p.title} · {p.category} · {p.area}</Text></Pressable>)}
 {refs.filter(x=>!choices.some(p=>p.sourceRef===x)).map(x=><Pressable key={x} accessibilityRole="button" disabled={locked} onPress={()=>set(refs.filter(y=>y!==x))}><Text>Remove unavailable project selection</Text></Pressable>)}</View>;
}
function CampaignSelection({sections,choices,error,locked,refresh,onChange}:{sections:Section[];choices:CampaignSource[];
 error:string;locked:boolean;refresh:()=>void;onChange:(s:Section[])=>void}){
 const current=sections.find(s=>s.kind==="CAMPAIGN_TEASER");
 const refs=Array.isArray(current?.fields.sourceRefs)?current.fields.sourceRefs as string[]:[];
 const set=(next:string[])=>onChange([...sections.filter(s=>s.kind!=="CAMPAIGN_TEASER"),
  ...(next.length?[{kind:"CAMPAIGN_TEASER",order:61,fields:{heading:typeof current?.fields.heading==="string"?current.fields.heading:"Campaigns",sourceRefs:next}}]:[])]);
 return <View style={styles.panel}>
  <Text accessibilityRole="header" style={styles.heading}>Original independently published campaigns</Text>
  <Text style={styles.note}>Select only current CG-03-approved campaigns. Saving requires independent CG-18 CMS review and publication; uploads and draft edits never publish or accept money.</Text>
  <Pressable accessibilityRole="button" disabled={locked} onPress={refresh}>
   <Text style={styles.heading}>Refresh approved campaigns</Text></Pressable>
  {!!error&&<Text accessibilityRole="alert">{error}</Text>}
  {!choices.length&&!error&&<Text>No currently approved campaign is eligible.</Text>}
  {choices.map(c=><Pressable key={c.sourceRef} accessibilityRole="checkbox"
   accessibilityState={{checked:refs.includes(c.sourceRef),disabled:locked||(!refs.includes(c.sourceRef)&&refs.length>=12)}}
   disabled={locked||(!refs.includes(c.sourceRef)&&refs.length>=12)}
   onPress={()=>set(refs.includes(c.sourceRef)?refs.filter(x=>x!==c.sourceRef):[...refs,c.sourceRef])}>
   <Text style={styles.note}>{refs.includes(c.sourceRef)?"✓ ":"○ "}{c.title} · {c.category} · {c.area||"Foundation-wide"}</Text>
  </Pressable>)}
  {refs.filter(x=>!choices.some(c=>c.sourceRef===x)).map(ref=>
   <Pressable key={ref} accessibilityRole="button" disabled={locked}
    onPress={()=>set(refs.filter(x=>x!==ref))}><Text>Remove unavailable campaign selection</Text></Pressable>)}
 </View>;
}
export function NativeCmsEditorial({token,canManage,canPublish,canReview,initialKind:openKind,onExit,
 onExpired}:Props){
 const {width}=useWindowDimensions();
 const kpiWidth=width<360?"100%":width>=768?"23%":"47%";
 const [pages,setPages]=useState<Page[]>([]),[projectChoices,setProjectChoices]=useState<ProjectSource[]>([]),[projectError,setProjectError]=useState("");
 const [teamChoices,setTeamChoices]=useState<TeamSource[]>([]),[teamError,setTeamError]=useState("");
 const refreshTeam=()=>{setTeamError("");void api<{sources:TeamSource[]}>(token,"team-sources").then(v=>setTeamChoices(v.sources)).catch(e=>{setTeamChoices([]);setTeamError("Current consented staff sources require HR viewing permission.");if(e?.status===401)onExpired();});};
 useEffect(()=>{if(canManage)refreshTeam();},[token,canManage]);
 const [campaignChoices,setCampaignChoices]=useState<CampaignSource[]>([]),[campaignError,setCampaignError]=useState("");
 const [eventChoices,setEventChoices]=useState<EventSource[]>([]),[eventError,setEventError]=useState("");
 const refreshEvents=()=>{setEventError("");void api<{sources:EventSource[]}>(token,"event-sources").then(v=>setEventChoices(v.sources)).catch(e=>{setEventChoices([]);setEventError("Approved event sources unavailable.");if(e?.status===401)onExpired();});};
 const refreshProjects=()=>{setProjectError("");void api<{sources:ProjectSource[]}>(token,"project-sources").then(v=>setProjectChoices(v.sources)).catch(e=>{setProjectError("Current approved project sources unavailable.");if(e?.status===401)onExpired();});};
 const refreshCampaigns=()=>{setCampaignError("");void api<{sources:CampaignSource[]}>(token,"campaign-sources")
  .then(v=>setCampaignChoices(v.sources)).catch(e=>{setCampaignError("Approved campaign sources unavailable.");if(e?.status===401)onExpired();});};
 useEffect(()=>{if(canManage){refreshProjects();refreshCampaigns();}},[token,canManage]);
 const [selected,setSelected]=useState<Detail|null>(null);
 const [newPage,setNewPage]=useState<NewPage|null>(null);
 const [draft,setDraft]=useState<Detail|null>(null);
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
 const [uncertain,setUncertain]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const [withdrawReason,setWithdrawReason]=useState("");
 const [schedule,setSchedule]=useState("");
 const [pending,setPending]=useState<Command|null>(null);
 const [mediaActive,setMediaActive]=useState(false);
 const [search,setSearch]=useState("");
 const [mobileStep,setMobileStep]=useState<"BASIC"|"SECTIONS"|"MEDIA">("BASIC");
 const turn=useRef(0);
 const fail=useCallback((e:unknown)=>{
  if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();
  if(!(e&&typeof e==="object"&&"status" in e&&
   typeof e.status==="number"&&e.status<500))setUncertain(true);
  setError(e instanceof Error?e.message:"The original CMS outcome is uncertain.");
 },[onExpired]);
 // A failed GET is not an uncertain mutation. Keep any earlier original
 // idempotency key while the user explicitly resolves that mutation.
 const readFailure=useCallback((e:unknown)=>{
  if(e&&typeof e==="object"&&"status" in e&&e.status===401)
   onExpired();
  setError(e instanceof Error?e.message:
   "Current Foundation CMS page details could not be refreshed.");
 },[onExpired]);
 const list=useCallback(async()=>{
  const response=await api<{pages:Page[]}>(token,"pages");
  if(!response||!Array.isArray(response.pages)||response.pages.length>100)
   throw Error("Current Foundation editorial pages cannot be verified.");
  setPages(response.pages);
 },[token]);
 const open=useCallback(async(ref:string)=>{
  if(mediaActive)
   throw Error("An original CG19 media upload is unresolved. "+
    "Verify or retry that source before opening another CMS page.");
  const page=await api<Detail>(token,"pages/"+encodeURIComponent(ref));
  if(!page||!Array.isArray(page.sections)||!Array.isArray(page.assets)||
   !page.pageRef||!Number.isSafeInteger(page.version))
   throw Error("The original CMS revision is incomplete.");
  setNewPage(null);
  setSelected(page);setDraft(JSON.parse(JSON.stringify(page)) as Detail);
  setUncertain(false);setPending(null);setSchedule("");
 },[token,mediaActive]);
 useEffect(()=>{
  const rev=++turn.current;setLoading(true);
  void list().catch(e=>{if(turn.current===rev)readFailure(e)})
   .finally(()=>{if(turn.current===rev)setLoading(false)});
  return()=>{turn.current++};
 },[list,readFailure]);
 const autoOpened=useRef(false);
 useEffect(()=>{
  if(openKind&&openKind!=="BLOG"&&openKind!=="TEAM"&&openKind!=="PROJECTS"&&!autoOpened.current&&pages.length>0){
   const targetKind=openKind==="FINANCIAL"||openKind==="MEDIA"?"GALLERY":openKind;
   const target=pages.find(p=>p.kind===targetKind);
   if(target){
    autoOpened.current=true;
    void open(target.pageRef).catch(readFailure);
   }else if(canManage&&!newPage){
    autoOpened.current=true;
    setNewPage(initialKind(targetKind));
   }
  }
 },[openKind,pages,open,readFailure,canManage,newPage]);
 const content=(v:Detail)=>({
  kind:v.kind,slug:v.slug,title:v.title,seoTitle:v.seoTitle,
  seoDescription:v.seoDescription,canonicalPath:v.canonicalPath,
  sections:v.sections,assets:v.assets,
  ...(v.kind==="HOME"&&v.navigation?{navigation:v.navigation}:{})
 });
 function modified(){
  return !!selected&&!!draft&&JSON.stringify(content(selected))!==
   JSON.stringify(content(draft));
 }
 async function execute(cmd:Command){
  if(busy)return;
  setBusy(true);setError("");setNotice("");setPending(cmd);
  try{
   const outcome=await api<{confirmed:boolean;pageRef?:string;status?:string}>(
    token,cmd.path,cmd.method,{requestKey:cmd.key,...cmd.payload});
   if(!outcome.confirmed)
    throw Error("The original Foundation CMS did not confirm this action.");
   // The server has definitively committed THIS command; a later list or
   // detail GET cannot make the write outcome unknown or revive its key.
   setUncertain(false);setPending(null);
   setNotice("Confirmed original editorial state: "+(outcome.status??"Saved"));
   try{
    await list();
    await open(outcome.pageRef??selected?.pageRef??"");
   }catch(refreshError){
    // A confirmed CREATE must not leave its old creation form available to
    // accidentally resubmit the same page under a new request key.
    setSelected(null);setDraft(null);setNewPage(null);
    if(refreshError&&typeof refreshError==="object"&&
      "status" in refreshError&&refreshError.status===401)onExpired();
    setError("This original CMS action is CONFIRMED, but its latest page "+
     "could not be refreshed. Refresh the page list before editing again.");
   }
  }catch(e){
   if(e&&typeof e==="object"&&"status" in e&&
    typeof e.status==="number"&&e.status<500)
    setPending(null);
   fail(e);
  }finally{setBusy(false)}
 }
 const perform=(kind:string,method:"PUT"|"POST",path:string,
  payload:Record<string,unknown>)=>{
  if(busy||uncertain)return;
  const action:Command={kind,key:Crypto.randomUUID(),method,path,payload};
  void execute(action);
 };
 const newContent=(p:NewPage)=>({
  kind:p.kind,slug:p.slug,title:p.title,
  seoTitle:p.seoTitle.trim()||p.title,
  seoDescription:p.seoDescription,canonicalPath:canonicalFor(p.kind,p.slug),
  sections:p.sections,assets:p.assets,
  ...(p.kind==="HOME"&&p.navigation?{navigation:p.navigation}:{})
 });
 const create=()=>{
  if(!canManage||!newPage||busy||uncertain||mediaActive)return;
  if(newPage.title.trim().length<3||
   !/^[a-z0-9][a-z0-9-]{0,69}$/.test(newPage.slug)){
   setError("Enter a page title and a valid original page slug.");return;
  }
  Alert.alert("Create unpublished Foundation CMS draft?",
   "Only the original CG18 page will be created. Independent approval is required to publish.",[
    {text:"Cancel",style:"cancel"},
    {text:"Create draft",onPress:()=>perform("create","POST","pages",
     {content:newContent(newPage)})}
   ]);
 };
 const changeNew=(patch:Partial<NewPage>)=>setNewPage(old=>old?{...old,...patch}:null);
 const change=<K extends keyof Detail,>(k:K,v:Detail[K])=>
  setDraft(current=>current?{...current,[k]:v}:null);
 const replaceSection=(i:number,fields:Record<string,unknown>)=>{
  const old=draft?.sections[i];
  const titles=(value:unknown)=>Array.isArray(value)?value.map(v=>v&&typeof v==="object"&&"title" in v?v.title:null):[];
  const changed=old?.kind==="HEALTHCARE_CATEGORIES"&&JSON.stringify(titles(old.fields.categories))!==JSON.stringify(titles(fields.categories));
  if(changed&&draft?.assets.some(a=>a.role==="FEATURE"))setNotice("Category labels or positions changed. Reattach the matching approved category illustrations before publishing.");
  setDraft(current=>current?{...current,sections:current.sections.map(
   (x,j)=>j===i?{...x,fields}:x),assets:changed?current.assets.filter(a=>a.role!=="FEATURE"):current.assets}:null);
 };
 const locked=!canManage||busy||uncertain;
 const original=selected?.pageRef??"";
 return <SafeAreaView style={styles.page} edges={["top","bottom"]}>
  <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==="ios"?"padding":undefined}>
  <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
   {/* Standardized Mobile App Header */}
   <View style={styles.headerBar}>
    <Pressable accessibilityRole="button" accessibilityLabel="Back to dashboard"
     disabled={busy||loading}
     onPress={()=>{
      if(pending||uncertain||mediaActive){
       Alert.alert("Original CMS action not confirmed",
        "The last request may have committed. Leaving now loses its "+
        "same-key retry on this screen. Check or retry the original request first.",[
         {text:"Keep checking",style:"cancel"},
         {text:"Leave without confirmation",onPress:onExit}
        ]);
      }else onExit();
     }}
     style={[styles.backBtn,(busy||loading)&&styles.disabled]}>
     <IconArrowLeft size={18} color="#334155"/>
    </Pressable>
    <View style={styles.headerTextWrap}>
     <Text accessibilityRole="header" style={styles.title}>Website CMS</Text>
     <Text style={styles.headerSub}>Foundation Editorial &amp; Controls</Text>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel="Refresh original CMS pages"
     disabled={busy}
     onPress={()=>{
      setLoading(true);setError("");
      // A list GET is not proof that an earlier uncertain write was ours.
      // Preserve the original request key until a same-key reply confirms it.
      void list().catch(readFailure).finally(()=>setLoading(false));
     }}
     style={[styles.refreshBtn,busy&&styles.disabled]}>
     <IconRefresh size={18} color="#4F46E5"/>
    </Pressable>
   </View>
   {!!error&&<Text accessibilityRole="alert" style={styles.inlineError}>{error}</Text>}
   {!!notice&&<Text accessibilityRole="alert" style={styles.noticeBanner}>{notice}</Text>}
   {loading&&<ActivityIndicator accessibilityLabel="Loading original CMS pages" color="#4F46E5"/>}
   {canReview&&<NativeCmsReviewer token={token} onExpired={onExpired} onDone={list}/>}
   {uncertain&&<Text style={styles.inlineError}>The last save or publication may
    have committed. Check the original page before trying another request.</Text>}
   {pending&&button("Retry same original request",()=>{
    setUncertain(false);void execute(pending);
   },busy)}
   {/* Mobile Top 4 KPI Metrics with Pastel Vector Icon Badges */}
   <View style={styles.kpiRow}>
    <View style={[styles.kpiCard,{minWidth:kpiWidth}]}>
     <View style={styles.kpiTop}>
      <View style={[styles.kpiIconBadge,{backgroundColor:"#EFF6FF"}]}><IconFileText size={16} color="#2563EB"/></View>
      <Text style={styles.kpiLabel}>Loaded Pages</Text>
     </View>
     <Text style={styles.kpiValue}>{pages.length}</Text>
    </View>
    <View style={[styles.kpiCard,{minWidth:kpiWidth}]}>
     <View style={styles.kpiTop}>
      <View style={[styles.kpiIconBadge,{backgroundColor:"#ECFDF5"}]}><IconCheckCircle size={16} color="#059669"/></View>
      <Text style={styles.kpiLabel}>Published</Text>
     </View>
     <Text style={[styles.kpiValue,{color:"#059669"}]}>{pages.filter(p=>p.publicStatus==="EFFECTIVE").length}</Text>
    </View>
    <View style={[styles.kpiCard,{minWidth:kpiWidth}]}>
     <View style={styles.kpiTop}>
      <View style={[styles.kpiIconBadge,{backgroundColor:"#FFF7ED"}]}><IconSliders size={16} color="#D97706"/></View>
      <Text style={styles.kpiLabel}>Drafts</Text>
     </View>
     <Text style={[styles.kpiValue,{color:"#D97706"}]}>{pages.filter(p=>p.draftStatus==="DRAFT").length}</Text>
    </View>
    <View style={[styles.kpiCard,{minWidth:kpiWidth}]}>
     <View style={styles.kpiTop}>
      <View style={[styles.kpiIconBadge,{backgroundColor:"#FAF5FF"}]}><IconClock size={16} color="#9333EA"/></View>
      <Text style={styles.kpiLabel}>In Review</Text>
     </View>
     <Text style={[styles.kpiValue,{color:"#9333EA"}]}>{pages.filter(p=>p.draftStatus==="SUBMITTED").length}</Text>
    </View>
   </View>

   {/* Search Filter with Inside Vector Icon */}
   {!draft&&<>
   <View style={styles.searchBar}>
    <IconSearch size={18} color="#94A3B8"/>
    <TextInput style={styles.searchInput} placeholder="Search pages by title or slug..." placeholderTextColor="#94A3B8" value={search} onChangeText={setSearch}/>
   </View>

   <Text style={styles.heading}>Managed public pages</Text>
   {!pages.length&&!loading&&<Text style={styles.note}>
    No original Foundation editorial pages recorded.</Text>}
   {pages.filter(p=>!search.trim()||p.title.toLowerCase().includes(search.toLowerCase())||p.slug.toLowerCase().includes(search.toLowerCase())).map(p=><View key={p.pageRef} style={styles.pageCardRow}>
    {button(p.title+" · "+title(p.kind)+" · Draft "+title(p.draftStatus)+
     " · Public "+title(p.publicStatus??"Not published"),()=>{
      if(busy)return;
      setError("");void open(p.pageRef).catch(readFailure);
     },busy||uncertain||mediaActive)}
   </View>)}
   {canManage&&!newPage&&button("Create a new original Foundation page",()=>{
    setSelected(null);setDraft(null);setError("");
    setNewPage(initialKind("ARTICLE"));
   },busy||uncertain||mediaActive)}
   {canManage&&newPage&&<View style={styles.panel}>
    <Text style={styles.heading}>Create an unpublished original CMS draft</Text>
    <Text style={styles.note}>Uses the original Web CMS page kinds and strict
     server template validation. A new draft is never automatically public.</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stepperRow}>
     {([["BASIC","1. Type & SEO"],["SECTIONS","2. Content"],["MEDIA","3. Review & Save"]] as const).map(([k,lbl])=>(
      <Pressable key={k} accessibilityRole="tab" accessibilityState={{selected:mobileStep===k}}
       onPress={()=>setMobileStep(k)}
       style={[styles.stepChip,mobileStep===k&&styles.stepChipActive]}>
       <Text style={[styles.stepChipText,mobileStep===k&&styles.stepChipTextActive]}>{lbl}</Text>
      </Pressable>
     ))}
    </ScrollView>
    {mobileStep==="BASIC"&&<>
     <NativeCustomDropdown
      label="Existing page type"
      value={newPage.kind}
      disabled={busy||uncertain}
      searchable
      onChange={val=>{setNewPage(initialKind(val as NewKind));setError("");}}
      options={newKinds.map(k=>({value:k,label:title(k)}))}
     />
     {newPage.kind==="POLICY"&&<NativeCustomDropdown
      label="Existing legal-page type"
      value={newPage.slug}
      disabled={busy||uncertain}
      onChange={slug=>{
       const heading=legalPages.find(p=>p[0]===slug)?.[1]??"";
       changeNew({
        slug,title:heading,sections:newPage.sections.map(x=>({
         ...x,fields:{...x.fields,heading}}))});
      }}
      options={legalPages.map(([slug,heading])=>({value:slug,label:heading}))}
     />}
     <EditField name="Public page slug" value={newPage.slug} locked={locked}
      onChange={v=>changeNew({slug:String(v).trim().toLowerCase()})}/>
     <EditField name="Page title" value={newPage.title} locked={locked}
      onChange={v=>changeNew({title:String(v)})}/>
     <EditField name="Search title" value={newPage.seoTitle} locked={locked}
      onChange={v=>changeNew({seoTitle:String(v)})}/>
     <EditField name="Search description" value={newPage.seoDescription}
      locked={locked} onChange={v=>changeNew({seoDescription:String(v)})}/>
     {button("Next: Content →",()=>setMobileStep("SECTIONS"),false)}
    </>}
    {mobileStep==="SECTIONS"&&<>
     {newPage.kind==="HOME"&&newPage.navigation&&
      <EditField name="Approved original navigation choices" value={newPage.navigation}
       locked={locked} onChange={v=>changeNew({navigation:v as Navigation})}/>}
     {(newPage.kind==="HOME"||newPage.kind==="ABOUT")&&<TeamSelection sections={newPage.sections} choices={teamChoices} error={teamError} locked={locked} refresh={refreshTeam} onChange={sections=>changeNew({sections})}/>}
     {(newPage.kind==="HOME"||newPage.kind==="ABOUT")&&<ProjectSelection sections={newPage.sections} choices={projectChoices} error={projectError} locked={locked} refresh={refreshProjects} onChange={sections=>changeNew({sections})}/>}
     {(newPage.kind==="HOME"||newPage.kind==="ABOUT")&&<CampaignSelection sections={newPage.sections} choices={campaignChoices} error={campaignError} locked={locked} refresh={refreshCampaigns} onChange={sections=>changeNew({sections})}/>}
     {newPage.kind==="ARTICLE"&&<EventSelection sections={newPage.sections} choices={eventChoices} error={eventError} locked={locked} refresh={refreshEvents} onSelect={v=>changeNew({slug:v.slug.slice(0,70),title:v.title,seoTitle:(v.title+" | CareGanga Foundation").slice(0,180),seoDescription:v.summary.slice(0,300),assets:[],sections:eventFields(v)})}/>}
     {newPage.sections.map((sec,i)=>["PROJECT_TEASER","CAMPAIGN_TEASER","TEAM"].includes(sec.kind)?null:<View key={sec.kind+"-"+i} style={styles.panel}>
      <Text style={styles.heading}>{title(sec.kind)}</Text>
      {sec.kind==="IMPACT_GROUP"&&sec.fields.group==="STATS"&&canManage&&button("Use verified beneficiary impact",()=>void api<{fields:Record<string,unknown>|null}>(token,"beneficiary-impact-source").then(v=>{if(!v.fields){setError("No publishable beneficiary aggregate for the last completed year.");return;}setNewPage(old=>old?{...old,sections:old.sections.map(x=>x.order===sec.order&&x.kind===sec.kind?{...x,fields:v.fields!}:x)}:null);}).catch(()=>setError("Current role or source cannot provide beneficiary impact.")),locked)}
      {typeof sec.fields.sourceEventRef==="string"?<><Text>{String(sec.fields.heading)} · {String(sec.fields.category)}</Text><Text>{String(sec.fields.body)}</Text></>:<EditField name="Source content" value={sec.fields} locked={locked}
       sectionKind={sec.kind}
       impactGroup={typeof sec.fields.group==="string"?sec.fields.group:""}
       onChange={v=>setNewPage(old=>old?{...old,
        sections:old.sections.map((x,j)=>i===j?{...x,
         fields:v as Record<string,unknown>}:x)}:null)}/>}
     </View>)}
     <View style={styles.row}>
      {button("← Basic",()=>setMobileStep("BASIC"),false)}
      {button("Next: Review & Save →",()=>setMobileStep("MEDIA"),false)}
     </View>
    </>}
    {mobileStep==="MEDIA"&&<>
     <Text style={styles.note}>Title: {newPage.title||"(Not set)"} · Type: {title(newPage.kind)} · Slug: /{newPage.slug}</Text>
     {button("← Content",()=>setMobileStep("SECTIONS"),false)}
     {button("Create original unpublished page draft",create,
      locked||newPage.title.trim().length<(newPage.sections.some(s=>typeof s.fields.sourceEventRef==="string")?2:3))}
    </>}
    {button("Cancel page creation",()=>{
     setNewPage(null);setMobileStep("BASIC");setError("");},busy)}
   </View>}
   </>}
   {openKind==="BLOG"?<NativeBlogManagementEditor token={token} pages={pages}
    canManage={canManage} canPublish={canPublish}
    onReload={list} onBack={onExit} onExpired={onExpired}/>:null}
   {openKind==="TEAM"?<NativeTeamMembersEditor token={token} pages={pages}
    canManage={canManage} canPublish={canPublish}
    onReload={list} onBack={onExit} onExpired={onExpired}/>:null}
   {openKind==="PROJECTS"?<NativeUpcomingProjectsEditor token={token} pages={pages}
    canManage={canManage}
    onReload={list} onBack={onExit} onExpired={onExpired}/>:null}
   {draft&&selected&&selected.kind==="IMPACT"?<NativeImpactPageEditor token={token} selected={selected} canManage={canManage} canPublish={canPublish}
    onReload={async(ref)=>{await list();await open(ref);}} onBack={()=>{setSelected(null);setDraft(null);}} onExpired={onExpired}/>:null}
   {draft&&selected&&(selected.kind==="COMPLIANCE"||(selected.kind==="GALLERY"&&openKind==="FINANCIAL"))?<NativeNgoEditor token={token} selected={selected}
    initialView={openKind==="FINANCIAL"?"FINANCIAL":"80G"} canManage={canManage} canPublish={canPublish}
    onReload={async(ref)=>{await list();await open(ref);}} onBack={()=>{setSelected(null);setDraft(null);}} onExpired={onExpired}/>:null}
   {draft&&selected&&selected.kind==="GALLERY"&&openKind==="MEDIA"?<NativeMediaLibraryEditor token={token} selected={selected}
    canManage={canManage} canPublish={canPublish}
    onReload={async(ref)=>{await list();await open(ref);}} onBack={()=>{setSelected(null);setDraft(null);}} onExpired={onExpired}/>:null}
  {draft&&selected&&selected.kind==="GALLERY"&&openKind!=="FINANCIAL"&&openKind!=="MEDIA"?<NativeGalleryEditor token={token} selected={selected}
    canManage={canManage} canPublish={canPublish}
    onReload={async(ref)=>{await list();await open(ref);}} onBack={()=>{setSelected(null);setDraft(null);}} onExpired={onExpired}/>:null}
   {draft&&selected&&selected.kind==="HOME"?<NativeHeroBannersEditor token={token} selected={selected}
    canManage={canManage} canPublish={canPublish}
    onReload={async(ref)=>{await list();await open(ref);}} onBack={()=>{setSelected(null);setDraft(null);}} onExpired={onExpired}/>:null}
   {draft&&selected&&selected.kind!=="IMPACT"&&selected.kind!=="COMPLIANCE"&&selected.kind!=="GALLERY"&&selected.kind!=="HOME"&&<View style={styles.panel}>
    <Text style={styles.heading}>{draft.title}</Text>
    <Text style={styles.note}>Original page: {title(draft.kind)} ·
     Draft: {title(selected.status)} ·
     Publication: {title(selected.publicationStatus)}</Text>
    <EditField name="Page title" value={draft.title} locked={locked}
     onChange={v=>change("title",v as string)}/>
    <EditField name="Search title" value={draft.seoTitle} locked={locked}
     onChange={v=>change("seoTitle",v as string)}/>
    <EditField name="Search description" value={draft.seoDescription} locked={locked}
     onChange={v=>change("seoDescription",v as string)}/>
    {draft.navigation&&<View style={styles.nested}>
     <Text style={styles.heading}>Approved navigation requests</Text>
     <EditField name="Navigation" value={draft.navigation}
      locked={locked} onChange={v=>change("navigation",v as Navigation)}/>
    </View>}
    {(draft.kind==="HOME"||draft.kind==="ABOUT")&&<TeamSelection sections={draft.sections} choices={teamChoices} error={teamError} locked={locked} refresh={refreshTeam} onChange={sections=>change("sections",sections)}/>}
    {(draft.kind==="HOME"||draft.kind==="ABOUT")&&<ProjectSelection sections={draft.sections} choices={projectChoices} error={projectError} locked={locked} refresh={refreshProjects} onChange={sections=>change("sections",sections)}/>}
    {(draft.kind==="HOME"||draft.kind==="ABOUT")&&<CampaignSelection sections={draft.sections} choices={campaignChoices} error={campaignError} locked={locked} refresh={refreshCampaigns} onChange={sections=>change("sections",sections)}/>}
    {draft.kind==="ARTICLE"&&<EventSelection sections={draft.sections} choices={eventChoices} error={eventError} locked={locked} refresh={refreshEvents} onSelect={v=>setDraft(x=>x?{...x,title:v.title,seoTitle:(v.title+" | CareGanga Foundation").slice(0,180),seoDescription:v.summary.slice(0,300),assets:[],sections:eventFields(v)}:null)}/>}
    {draft.sections.map((section,i)=>["PROJECT_TEASER","CAMPAIGN_TEASER","TEAM"].includes(section.kind)?null:<View key={section.kind+"-"+section.order}
     style={styles.panel}>
      <Text style={styles.heading}>{title(section.kind)} · Section {i+1}</Text>
      {canManage&&selected.kind==="HOME"&&section.kind==="RICH_TEXT"&&section.order>20&&section.order<30&&section.fields.variant==="STANDARD"&&!section.fields.placement&&
       !draft.assets.some(a=>a.role==="ABOUT"&&a.order===section.order)&&!selected.bundledAssets?.some(a=>a.role==="ABOUT"&&a.order===section.order)&&
       [35,31,32,33,34,36,37,38,39].some(n=>!draft.sections.some(x=>x.order===n))&&
       button("Move after volunteer banner",()=>{const order=[35,31,32,33,34,36,37,38,39].find(n=>!draft.sections.some(x=>x.order===n));if(order!==undefined)change("sections",draft.sections.map((x,j)=>j===i?{...x,order}:x));},locked)}

      {section.kind==="IMPACT_GROUP"&&section.fields.group==="STATS"&&canManage&&button("Use verified beneficiary impact",()=>void api<{fields:Record<string,unknown>|null}>(token,"beneficiary-impact-source").then(v=>{if(!v.fields){setError("No publishable beneficiary aggregate for the last completed year.");return;}replaceSection(i,v.fields);}).catch(()=>setError("Current role or source cannot provide beneficiary impact.")),locked)}
      {typeof section.fields.sourceEventRef==="string"?<><Text>{String(section.fields.heading)} · {String(section.fields.category)}</Text><Text>{String(section.fields.body)}</Text></>:<EditField name="Original section fields" value={section.kind==="COMPLIANCE_FACTS"?{donateTitle:"",donateDescription:"",donateButtonText:"",importantTitle:"",...section.fields}:section.fields}
       sectionKind={section.kind}
       impactGroup={typeof section.fields.group==="string"?section.fields.group:""}
       onChange={v=>replaceSection(i,v as Record<string,unknown>)}
       locked={locked}/>}
    </View>)}
    <Text style={styles.note}>Original scanner-verified placements: {draft.assets.length}</Text>
    {!!selected.bundledAssets?.length&&<Text style={styles.note}>Default release illustrations: {selected.bundledAssets.length}. Editing text preserves them; upload a replacement in a new draft.</Text>}
    {canManage&&selected.status==="DRAFT"&&!draft.sections.some(s=>typeof s.fields.sourceEventRef==="string")&&
     <NativeCmsMediaUploader token={token} kind={selected.kind}
      onAttemptChange={setMediaActive}
      sections={draft.sections}
      pageRef={selected.pageRef} revisionRef={selected.revisionRef}
      assets={draft.assets} onExpired={onExpired} disabled={locked}
      onChange={assets=>change("assets",assets)}/>}

    {!!error&&<Text accessibilityRole="alert" style={styles.inlineError}>⚠ {error}</Text>}
    {canManage&&button(selected.status==="DRAFT"?
     "Save original unpublished draft":"Create next unpublished revision",()=>{
     if(!draft||!selected)return;
     Alert.alert("Save original CMS revision?",
      "Only the Foundation-approved reviewer can later publish this content.",[
       {text:"Cancel",style:"cancel"},
       {text:"Save",onPress:()=>perform("save","PUT","pages/"+original+"/draft",
        {expectedVersion:selected.version,content:content(draft)})}
      ]);
    },locked||!modified())}
    {canManage&&selected.status==="DRAFT"&&
     button("Submit saved original revision to independent review",()=>{
      Alert.alert("Request independent review?",
       "Only the currently saved revision is submitted.",[
        {text:"Cancel",style:"cancel"},
        {text:"Submit",onPress:()=>perform("submit","POST",
         "pages/"+original+"/submit",{expectedVersion:selected.version})}
       ]);
     },locked||modified())}
    {canPublish&&selected.status==="SUBMITTED"&&selected.approvalCaseRef&&<>
     <Text style={styles.note}>Optional publish date-time (ISO; leave empty for now)</Text>
     <TextInput style={styles.input} value={schedule} onChangeText={setSchedule}
      editable={!busy&&!uncertain} placeholder="2026-11-21T17:00:00+05:30"/>
     {button("Publish original independently approved revision",()=>{
      if(schedule&&(!Number.isFinite(Date.parse(schedule))||
       Date.parse(schedule)<Date.now()+60000)){
       setError("Choose a valid future schedule or leave it blank.");return;
      }
      Alert.alert("Publish approved Foundation page?",
       "Only the approved and verified original revision becomes public.",[
        {text:"Cancel",style:"cancel"},
        {text:"Publish",onPress:()=>perform("publish","POST",
         "pages/"+original+"/publish",{expectedVersion:selected.version,
         caseRef:selected.approvalCaseRef,
         ...(schedule?{publishAt:new Date(schedule).toISOString()}:{})})}
       ]);
     },busy||uncertain||modified())}
    </>}
    {canPublish&&(selected.publicationStatus==="EFFECTIVE"||
     selected.scheduledAt)&&<>
      <TextInput accessibilityLabel="Reason for withdrawing public page"
       style={styles.input} value={withdrawReason}
       editable={!busy&&!uncertain} maxLength={400}
       placeholder="Why must this public page be withdrawn?"
       onChangeText={setWithdrawReason}/>
      {button("Withdraw existing public page",()=>Alert.alert(
       "Withdraw this publication?","The existing published page will be hidden.",[
        {text:"Cancel",style:"cancel"},
        {text:"Withdraw",style:"destructive",onPress:()=>perform("withdraw",
         "POST","pages/"+original+"/withdraw",
         {expectedVersion:selected.version,reason:withdrawReason.trim()})}
       ]),busy||uncertain||withdrawReason.trim().length<8)}
     </>}
   </View>}
  </ScrollView>
  </KeyboardAvoidingView>
 </SafeAreaView>;
}
const styles=StyleSheet.create({
 page:{flex:1,backgroundColor:"#F8FAFC"},
 content:{padding:16,paddingBottom:90,gap:12},
 title:{fontSize:20,fontWeight:"800",color:"#0F172A",letterSpacing:-0.4},
 heading:{fontSize:14,fontWeight:"700",color:"#0F172A"},
 text:{fontSize:13,fontWeight:"600",color:"#0F172A"},
 note:{fontSize:13,fontWeight:"500",color:"#64748B",lineHeight:18},
 panel:{borderWidth:1,borderColor:"#E2E8F0",backgroundColor:"#FFFFFF",
  borderRadius:12,padding:14,gap:10,elevation:2,shadowColor:"#0F172A",shadowOpacity:0.04,shadowOffset:{width:0,height:1}},
 nested:{gap:8,padding:10,borderWidth:1,borderColor:"#E2E8F0",borderRadius:8,backgroundColor:"#F8FAFC"},
 row:{flexDirection:"row",flexWrap:"wrap",gap:6},
 field:{gap:4},
 input:{borderWidth:1,borderColor:"#CBD5E1",borderRadius:8,
  backgroundColor:"#FFFFFF",paddingHorizontal:12,paddingVertical:8,color:"#0F172A",minHeight:44,fontSize:14},
 button:{borderWidth:1,borderColor:"#CBD5E1",borderRadius:8,
  backgroundColor:"#FFFFFF",minHeight:44,paddingHorizontal:14,paddingVertical:10,justifyContent:"center"},
 disabled:{opacity:.45},
 error:{fontSize:13,color:"#DC2626",fontWeight:"600"},
 inlineError:{fontSize:13,color:"#DC2626",backgroundColor:"#FEF2F2",borderWidth:1,borderColor:"#FCA5A5",borderRadius:8,padding:10,fontWeight:"600",marginVertical:6},
 noticeBanner:{fontSize:13,color:"#1E40AF",backgroundColor:"#EFF6FF",borderWidth:1,borderColor:"#BFDBFE",borderRadius:8,padding:10,fontWeight:"600",marginVertical:4},
 headerBar:{flexDirection:"row",alignItems:"center",gap:12,marginBottom:4},
 backBtn:{width:36,height:36,borderRadius:18,backgroundColor:"#F1F5F9",alignItems:"center",justifyContent:"center",borderWidth:1,borderColor:"#E2E8F0"},
 headerTextWrap:{flex:1},
 headerSub:{fontSize:12,color:"#64748B",fontWeight:"500"},
 refreshBtn:{width:44,height:44,borderRadius:22,backgroundColor:"#EEF2FF",alignItems:"center",justifyContent:"center",borderWidth:1,borderColor:"#C7D2FE"},
 kpiRow:{flexDirection:"row",flexWrap:"wrap",gap:8},
 kpiCard:{flex:1,minWidth:"45%",backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#E2E8F0",borderRadius:12,padding:12,elevation:2,shadowColor:"#0F172A",shadowOpacity:0.04,shadowOffset:{width:0,height:1},gap:6},
 kpiTop:{flexDirection:"row",alignItems:"center",gap:8},
 kpiIconBadge:{width:28,height:28,borderRadius:14,alignItems:"center",justifyContent:"center"},
 kpiLabel:{fontSize:12,color:"#64748B",fontWeight:"600"},
 kpiValue:{fontSize:22,fontWeight:"800",color:"#0F172A",fontVariant:["tabular-nums"]},
 searchBar:{flexDirection:"row",alignItems:"center",gap:8,backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#CBD5E1",borderRadius:8,paddingHorizontal:12,height:44},
 searchInput:{flex:1,fontSize:14,color:"#0F172A",height:"100%"},
 pageCardRow:{marginBottom:6},
 stepperRow:{gap:8,paddingVertical:4},
 stepChip:{paddingHorizontal:12,paddingVertical:8,borderRadius:8,backgroundColor:"#F1F5F9",borderWidth:1,borderColor:"#E2E8F0",minHeight:36,justifyContent:"center"},
 stepChipActive:{backgroundColor:"#4F46E5",borderColor:"#4338CA"},
 stepChipText:{fontSize:12,fontWeight:"600",color:"#334155"},
 stepChipTextActive:{color:"#FFFFFF"}
});
