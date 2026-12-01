import {useEffect,useRef,useState} from "react";
import {AppState,ActivityIndicator,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from "react-native";
import * as Crypto from "expo-crypto";
import {identityRequest} from "../identity-access/http-client";
import {NativeCampaignMediaPanel} from "./native-campaign-media-panel";
import {careGangaTheme as t} from "../../../../../packages/design-tokens/src/index";

const steps=["Basic Details","Project & Category","Team & Assignment","Budget & Targets","Documents & Media","Review & Submit"];
type Draft={
 basic:{title:string;type:"GENERAL";summary:string;description:string;tags:string[];organizer:string};
 project:{category:string;branchRef:string|null;projectRef:string|null;eventRef:string|null;stateRef:string|null;districtRef:string|null;location:string;targetGroup:string;plannedBeneficiaries:number|null};
 team:{coordinatorRef:string|null;volunteerRef:string|null;employeeRefs:string[];memberRefs:string[];volunteerRefs:string[]};
 budget:{goal:string;expectedCost:string;startAt:string;endAt:string};
 media:{coverRef:string|null;fileRef:string|null;supportingFileRefs:string[];alt:string};review:Record<string,never>;
};
type Row={raisedMinor?:string|null;donationCount?:number|null;publicationVersion?:string;publicationEnabled?:boolean;publicLive?:boolean;ref:string;code:string;title:string;status:string;category:string;version:number;revision:number;steps?:Record<string,unknown>};
type Summary={total:number;active:number;publicCount:number;draft:number;completed:number;cancelled:number;goalMinor:string;raisedMinor?:string|null};
type Page={items:Row[];offset:number;hasMore:boolean;summary?:Summary};
type LifecycleAction="PAUSE"|"RESUME"|"CLOSE"|"WITHDRAW"|"PUBLISH"|"UNPUBLISH";
const campaignActions=(row:Row):LifecycleAction[]=>row.status==="APPROVED"?[row.publicationEnabled?"UNPUBLISH":"PUBLISH","PAUSE","CLOSE","WITHDRAW"]:row.status==="PAUSED"?["RESUME","CLOSE","WITHDRAW",...(row.publicationEnabled?["UNPUBLISH" as const]:[])]:["DRAFT","RETURNED"].includes(row.status)?["WITHDRAW"]:[];
type Saved={ref:string;version:number;code:string;replayed:boolean;status:string};
type Choice={value:string;label:string};
type Choices={canFoundation:boolean;branches:Choice[];states:Choice[];districts:Choice[];coordinators:Choice[];volunteers:Choice[];employees?:Choice[];members?:Choice[];projects:Choice[];events:(Choice&{projectRef:string|null})[]};
const blank=():Draft=>({basic:{title:"",type:"GENERAL",summary:"",description:"",tags:[],organizer:""},
 project:{category:"GENERAL",branchRef:null,projectRef:null,eventRef:null,stateRef:null,districtRef:null,location:"",targetGroup:"",plannedBeneficiaries:null},
 team:{coordinatorRef:null,volunteerRef:null,employeeRefs:[],memberRefs:[],volunteerRefs:[]},budget:{goal:"",expectedCost:"",startAt:"",endAt:""},media:{coverRef:null,fileRef:null,supportingFileRefs:[],alt:""},review:{}});
const rupees=(v:unknown)=>{try{if(typeof v!=="string"||!/^[0-9]+$/.test(v))return "";
 const n=BigInt(v);return (n/100n).toString()+"."+(n%100n).toString().padStart(2,"0");}catch{return "";}};
function fromRow(row:Row):Draft{
 const b=row.steps?.basic as Partial<Draft["basic"]>|undefined;
 const p=row.steps?.project as Partial<Draft["project"]>|undefined;
 const t=row.steps?.team as Partial<Draft["team"]>|undefined;
 const g=row.steps?.budget as {goalMinor?:string;expectedCostMinor?:string;startAt?:string|null;endAt?:string|null}|undefined;
 const media=row.steps?.media as Partial<Draft["media"]>|undefined;
 return {...blank(),basic:{...blank().basic,title:b?.title??row.title,summary:b?.summary??"",
  description:b?.description??"",tags:Array.isArray(b?.tags)?b.tags:[],organizer:b?.organizer??""},
  project:{...blank().project,category:p?.category??row.category,branchRef:p?.branchRef??null,
   projectRef:p?.projectRef??null,eventRef:p?.eventRef??null,
   stateRef:p?.stateRef??null,districtRef:p?.districtRef??null,location:p?.location??"",targetGroup:p?.targetGroup??"",
   plannedBeneficiaries:p?.plannedBeneficiaries??null},
  team:{...blank().team,coordinatorRef:t?.coordinatorRef??null,volunteerRef:t?.volunteerRef??null,employeeRefs:Array.isArray(t?.employeeRefs)?t.employeeRefs:[],memberRefs:Array.isArray(t?.memberRefs)?t.memberRefs:[],volunteerRefs:Array.isArray(t?.volunteerRefs)?t.volunteerRefs:[]},
  budget:{goal:rupees(g?.goalMinor),expectedCost:rupees(g?.expectedCostMinor),
   startAt:g?.startAt??"",endAt:g?.endAt??""},
  media:{coverRef:media?.coverRef??null,fileRef:media?.fileRef??null,supportingFileRefs:Array.isArray(media?.supportingFileRefs)?media.supportingFileRefs:[],alt:media?.alt??""}};
}
export function NativeCampaignDrafts({token,canManage,onExpired}:{
 token:string;canManage:boolean;onExpired:()=>void
}){
 const [rows,setRows]=useState<Row[]>([]),[selected,setSelected]=useState<Row|null>(null);
 const [form,setForm]=useState<Draft>(blank),[savedForm,setSavedForm]=useState<Draft>(blank),
  [step,setStep]=useState(0),[editing,setEditing]=useState(false);
 const [offset,setOffset]=useState(0),[hasMore,setHasMore]=useState(false),[search,setSearch]=useState(""),[statusFilter,setStatusFilter]=useState("ALL"),[summary,setSummary]=useState<Summary|null>(null);
 const [applied,setApplied]=useState(""),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false);
 const [notice,setNotice]=useState(""),[error,setError]=useState(""),[choices,setChoices]=useState<Choices|null>(null);
 const choiceSeq=useRef(0);
 const pending=useRef<{key:string;body:Record<string,unknown>;path:string;method:"POST"|"PATCH"}|null>(null);
 const submitPending=useRef<{key:string;ref:string;version:number}|null>(null);
 const lifecyclePending=useRef<{key:string;ref:string;version:number;publicationVersion:string;action:LifecycleAction}|null>(null);
 const seq=useRef(0),active=useRef(true);
 async function api<T>(path:string,method:"GET"|"POST"|"PATCH"="GET",body?:Record<string,unknown>){
  const r=await identityRequest("/api/v1/campaigns"+(path.startsWith("?")?path:path?"/"+path:""),{
   method,cache:"no-store",headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},
   ...(body?{body:JSON.stringify(body)}:{})});
  if(r.status===401){onExpired();throw Error("Sign in again.");}
  const data:unknown=await r.json().catch(()=>null);
  if(!r.ok||!data)throw Object.assign(Error(r.status===403?"Your current Foundation role or branch cannot access this campaign.":
   r.status===409?"This campaign changed. Refresh the saved draft.":
   r.status===400?"Check campaign title, amounts, dates and required details.":
   "Campaign result cannot be confirmed. Check the original draft."),{status:r.status});
  return data as T;
 }
 const refresh=async()=>{
  const id=++seq.current;setLoading(true);setError("");
  try{
   const p=await api<Page>("?"+new URLSearchParams({offset:String(offset),q:applied,status:statusFilter}).toString());
   if(id===seq.current&&active.current){setRows(p.items);setHasMore(p.hasMore);setSummary(p.summary??null);}
  }catch(e){if(id===seq.current&&active.current){setRows([]);setSummary(null);setError(e instanceof Error?e.message:"Campaigns unavailable.");}}
  finally{if(id===seq.current&&active.current)setLoading(false);}
 };
 useEffect(()=>{void refresh();return()=>{seq.current++;};},[token,offset,applied,statusFilter]);
 useEffect(()=>{
  if(!editing||!active.current){setChoices(null);return;}
  const id=++choiceSeq.current;
  void api<Choices>("options?"+new URLSearchParams({stateRef:form.project.stateRef??"",branchRef:form.project.branchRef??""}).toString())
   .then(value=>{if(id===choiceSeq.current&&active.current)setChoices(value);})
   .catch(()=>{if(id===choiceSeq.current&&active.current){setChoices(null);setError("Current campaign branch and area choices are unavailable.");}});
  return()=>{choiceSeq.current++;};
 },[editing,form.project.stateRef,form.project.branchRef,token]);
 useEffect(()=>{
  const subscription=AppState.addEventListener("change",state=>{
   active.current=state==="active";
   if(!active.current){
    seq.current++;choiceSeq.current++;setRows([]);setSelected(null);setForm(blank());setSavedForm(blank());setEditing(false);setChoices(null);
    setError("");setNotice("");pending.current=null;submitPending.current=null;lifecyclePending.current=null;
   }else void refresh();
  });
  return()=>subscription.remove();
 },[token,offset,applied]);
 const editable=canManage&&(!selected||selected.status==="DRAFT"||selected.status==="RETURNED");
 const reset=()=>{
  if(busy||pending.current||submitPending.current||lifecyclePending.current)return;
  seq.current++;setSelected(null);setForm(blank());setSavedForm(blank());setEditing(false);setStep(0);setError("");setNotice("");
 };
 const open=async(row:Row)=>{
  if(busy||pending.current||submitPending.current||lifecyclePending.current)return;const id=++seq.current;setLoading(true);setError("");
  try{
   const item=await api<Row>(row.ref);
   if(id===seq.current&&active.current){setSelected(item);setForm(fromRow(item));setSavedForm(fromRow(item));setEditing(true);setStep(0);}
  }catch(e){if(id===seq.current&&active.current)setError(e instanceof Error?e.message:"Campaign details unavailable.");}
  finally{if(id===seq.current&&active.current)setLoading(false);}
 };
 const change=<K extends keyof Draft>(name:K,key:string,value:unknown)=>{
  if(!editable||pending.current||submitPending.current)return;setForm(x=>({...x,[name]:{...x[name],[key]:value}}));
 };
 const save=async()=>{
  if(!editable||busy||submitPending.current||!form.basic.title.trim()||!active.current)return;setBusy(true);setError("");setNotice("");
  if(!pending.current)pending.current={key:Crypto.randomUUID(),path:selected?selected.ref+"/draft":"",
   method:selected?"PATCH":"POST",body:{requestKey:"",...(selected?{expectedVersion:selected.version}:{}),steps:form}};
  const current=pending.current;current.body.requestKey=current.key;
  const id=seq.current;
  try{
   const outcome=await api<Saved>(current.path,current.method,current.body);
   if(!active.current||id!==seq.current)return;
   pending.current=null;
   setNotice("Campaign "+outcome.code+" saved as private draft. No publication or donation has been approved.");
   const row=await api<Row>(outcome.ref);
   if(!active.current||id!==seq.current)return;
   setSelected(row);setForm(fromRow(row));setSavedForm(fromRow(row));setEditing(true);await refresh();
  }catch(e){
   if(!active.current||id!==seq.current)return;
   const code=e&&typeof e==="object"&&"status" in e?Number(e.status):0;
   if(code>0&&code<500&&![408,429].includes(code))pending.current=null;
   setError(e instanceof Error?e.message:"Save result uncertain. Retry the same original request.");
  }finally{setBusy(false);}
 };
 const submitForReview=async()=>{
  if(!canManage||busy||pending.current||!selected||selected.status!=="DRAFT"||!active.current)return;
  if(JSON.stringify(form)!==JSON.stringify(savedForm)){
   setError("Save the current six-step draft before submitting it for independent review.");return;
  }
  setBusy(true);setError("");setNotice("");
  if(!submitPending.current)submitPending.current={key:Crypto.randomUUID(),ref:selected.ref,version:selected.version};
  const cmd=submitPending.current,id=seq.current;
  try{
   const result=await api<{reference:string;status:string;replayed:boolean}>(cmd.ref+"/submit","POST",
    {requestKey:cmd.key,expectedVersion:cmd.version});
   if(!active.current||id!==seq.current)return;
   submitPending.current=null;
   setNotice("Campaign submitted as "+result.reference+" for independent verification. No public donation is enabled.");
   setEditing(false);setSelected(null);setForm(blank());setSavedForm(blank());void refresh();
  }catch(e){
   if(!active.current||id!==seq.current)return;
   const status=e&&typeof e==="object"&&"status" in e?Number(e.status):0;
   if(status>0&&status<500&&![408,429].includes(status))submitPending.current=null;
   setError(e instanceof Error?e.message:"Review submission outcome uncertain. Retry the same request.");
  }finally{setBusy(false);}
 };
 const lifecycle=async(row:Row,action:LifecycleAction)=>{
  if(!canManage||busy||pending.current||submitPending.current||!active.current)return;
  const old=lifecyclePending.current;
  if(old&&(old.ref!==row.ref||old.version!==row.version||old.action!==action)){
   setError("Reconcile the previous campaign status request before changing another campaign.");return;
  }
  if(!old&&!campaignActions(row).includes(action))return;
  if(!lifecyclePending.current)lifecyclePending.current={key:Crypto.randomUUID(),ref:row.ref,
   version:row.version,publicationVersion:row.publicationVersion??"0",action};
  const command=lifecyclePending.current;
  setBusy(true);setError("");setNotice("");
  const activeId=seq.current;
  try{
   const publication=command.action==="PUBLISH"||command.action==="UNPUBLISH";
   const result=await api<{status:string;version:number;replayed:boolean;publicLive?:boolean}>(command.ref+(publication?"/publication":"/lifecycle"),"POST",
    {requestKey:command.key,expectedVersion:command.version,action:command.action,...(publication?{expectedPublicationVersion:command.publicationVersion}:{})});
   if(!active.current||activeId!==seq.current)return;
   lifecyclePending.current=null;
   setNotice(publication?(result.publicLive?"Campaign is live on the website.":command.action==="UNPUBLISH"?"Campaign unpublished.":"Publication saved; campaign is not currently eligible for public visibility."):"Campaign "+row.code+" is now "+result.status.replaceAll("_"," ").toLowerCase()+".");
   setEditing(false);setSelected(null);setForm(blank());setSavedForm(blank());void refresh();
  }catch(e){
   if(!active.current||activeId!==seq.current)return;
   const status=e&&typeof e==="object"&&"status" in e?Number(e.status):0;
   if(status>0&&status<500&&![408,429].includes(status))lifecyclePending.current=null;
   setError(e instanceof Error?e.message:"Campaign status uncertain. Retry the same action.");
  }finally{setBusy(false);}
 };
 const unsaved=JSON.stringify(form)!==JSON.stringify(savedForm);
 const button=(label:string,fn:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled||busy}
  onPress={fn} style={[s.button,(disabled||busy)&&{opacity:.5}]}><Text style={s.action}>{label}</Text></Pressable>;
 const pick=(label:string,value:string|null,items:Choice[],onPick:(v:string|null)=>void,empty:string)=>
  <View style={s.block}><Text style={s.label}>{label}</Text>
   <ScrollView horizontal contentContainerStyle={s.row} nestedScrollEnabled>
    {button(empty,()=>onPick(null),!!pending.current||!choices||value===null)}
    {items.map(item=><View key={item.value}>{button((value===item.value?"✓ ":"")+item.label,
     ()=>onPick(item.value),!!pending.current||!choices||item.value===value)}</View>)}
   </ScrollView>
  </View>;
 const multi=(label:string,values:string[],items:Choice[],onPick:(v:string[])=>void)=><View style={s.block}><Text style={s.label}>{label} ({values.length})</Text>{!items.length&&<Text style={s.muted}>No eligible people available in this scope.</Text>}{items.map(item=><View key={item.value}>{button((values.includes(item.value)?"✓ ":"")+item.label,()=>onPick(values.includes(item.value)?values.filter(v=>v!==item.value):[...values,item.value]),!editable||!choices||!!pending.current||!!submitPending.current||(!values.includes(item.value)&&values.length>=20))}</View>)}{values.filter(v=>!items.some(i=>i.value===v)).map((v,i)=><View key={v}>{button("Remove unavailable assignment "+(i+1),()=>onPick(values.filter(x=>x!==v)),!editable||!!pending.current||!!submitPending.current)}</View>)}</View>;
 const field=(label:string,value:string,changeValue:(v:string)=>void,large=false)=><View style={s.block}>
  <Text style={s.label}>{label}</Text><TextInput accessibilityLabel={label} style={[s.input,large&&{minHeight:92}]}
   multiline={large} editable={editable&&!busy&&!pending.current&&!submitPending.current} value={value} onChangeText={changeValue}/></View>;
 return <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
  <Text accessibilityRole="header" style={s.title}>Campaigns</Text>
  <Text style={s.muted}>Current Foundation campaign drafts. Verified contributions and public publication are separate.</Text>
  <View style={s.block}>
   {canManage&&button("Launch New Campaign",()=>{reset();setEditing(true);},!!pending.current)}
   {field("Search campaign or code",search,setSearch)}
   <View style={s.row}>{button("Search",()=>{setOffset(0);setApplied(search.trim());})}{button("Refresh",()=>void refresh())}</View>
   {summary&&<Text style={s.muted}>Total {summary.total} · Approved {summary.active} · Live {summary.publicCount} · Draft {summary.draft} · Completed {summary.completed} · Cancelled {summary.cancelled}{summary.raisedMinor!=null?" · Verified net ₹"+rupees(summary.raisedMinor):""}</Text>}
   <ScrollView horizontal contentContainerStyle={s.row}>
    {[["ALL","All"],["APPROVED","Approved"],["DRAFT","Drafts"],["SUBMITTED","Pending"],["CLOSED","Completed"],["WITHDRAWN","Cancelled"]].map(([k,lbl])=><View key={k}>{button((statusFilter===k?"✓ ":"")+lbl,()=>{setOffset(0);setStatusFilter(k);})}</View>)}
   </ScrollView>
  </View>
  {loading&&<ActivityIndicator accessibilityLabel="Checking original Foundation campaigns"/>}
  {!loading&&!rows.length&&<Text style={s.muted}>No permitted campaigns match the current search.</Text>}
  {rows.map(c=><View key={c.ref} style={s.card}><Text style={s.heading}>{c.title}</Text>
   <Text>{c.code} · {c.status==="APPROVED"?(c.publicLive?"Live on Website":c.publicationEnabled?"Approved · Not currently live":"Approved · Not Published"):c.status.replaceAll("_"," ")} · {c.category}</Text>
    {c.raisedMinor!=null&&<Text style={s.muted}>Raised ₹{rupees(c.raisedMinor)} · {c.donationCount??"—"} contributions</Text>}
   {button(canManage?"Open draft":"View details",()=>void open(c),!!pending.current||!!lifecyclePending.current)}
   {canManage&&!editing&&(c.status==="APPROVED"||c.status==="PAUSED"||c.status==="DRAFT"||c.status==="RETURNED")&&
    <View style={s.row}>{(lifecyclePending.current?.ref===c.ref?[lifecyclePending.current.action]:campaignActions(c)).map(action=>
     <View key={action}>{button((lifecyclePending.current?.ref===c.ref&&lifecyclePending.current.action===action?"Retry ":"")+
       (action==="PUBLISH"?"Publish Live":action==="UNPUBLISH"?"Unpublish":action==="WITHDRAW"?"Cancel / withdraw":action==="PAUSE"?"Pause":action==="RESUME"?"Resume":"Complete"),
       ()=>void lifecycle(c,action),
       !!pending.current||!!submitPending.current||!!lifecyclePending.current&&
        (lifecyclePending.current.ref!==c.ref||lifecyclePending.current.action!==action))}</View>)}</View>}
  </View>)}
  <View style={s.row}>{offset>0&&button("Previous page",()=>setOffset(v=>Math.max(0,v-25)))}
   {hasMore&&button("Next page",()=>setOffset(v=>v+25))}</View>
  {editing&&<View style={s.card}>
   <Text style={s.heading}>{selected?selected.code:"New Campaign"} · Step {step+1} of 6</Text>
   <Text>{steps[step]}</Text>
   <ScrollView horizontal contentContainerStyle={s.row}>
    {steps.map((name,i)=><View key={name}>{button((i+1)+". "+name,()=>setStep(i),!!pending.current)}</View>)}
   </ScrollView>
   {selected&&!editable&&<Text style={s.muted}>This campaign is {selected.status.replaceAll("_"," ")}. The submitted or approved source is read-only.</Text>}
   {step===0&&<>
    {field("Campaign title (required)",form.basic.title,v=>change("basic","title",v))}
     {field("Organizer / Initiative Tag (optional, public after approval)",form.basic.organizer,v=>change("basic","organizer",v))}
    <Text>General Foundation Campaign</Text>
    {field("Short explanation",form.basic.summary,v=>change("basic","summary",v),true)}
    {field("Full explanation",form.basic.description,v=>change("basic","description",v),true)}
    {field("Tags (comma-separated)",form.basic.tags.join(", "),v=>change("basic","tags",v.split(",").map(x=>x.trim()).filter(Boolean)))}
    {selected?<NativeCampaignMediaPanel key={selected.ref+"-cover"} campaignRef={selected.ref}
     version={selected.version} token={token} onExpired={onExpired} kind="COVER"
     canUpload={editable&&!busy&&!pending.current&&!submitPending.current}
     attached={form.media.coverRef?[form.media.coverRef]:[]}
     onChange={refs=>change("media","coverRef",refs[0]??null)}/>:
     <Text style={s.muted}>Save the private campaign draft first to upload an optional cover image.</Text>}
   </>}
   {step===1&&<>
    {pick("Foundation branch",form.project.branchRef,choices?.branches??[],v=>setForm(d=>({...d,project:{...d.project,branchRef:v,projectRef:null,eventRef:null},team:{...d.team,coordinatorRef:null,volunteerRef:null,employeeRefs:[],memberRefs:[],volunteerRefs:[]}})),
      choices?.canFoundation?"Foundation-wide":"Select active branch")}
    {pick("State",form.project.stateRef,choices?.states??[],v=>setForm(d=>({...d,
      project:{...d.project,stateRef:v,districtRef:null}})),"No state")}
    {pick("District",form.project.districtRef,choices?.districts??[],v=>change("project","districtRef",v),"No district")}
    {pick("Current active project",form.project.projectRef,choices?.projects??[],
      v=>setForm(d=>({...d,project:{...d.project,projectRef:v,eventRef:null}})),"General campaign")}
    {pick("Scheduled or ongoing event",form.project.eventRef,
      (choices?.events??[]).filter(x=>x.projectRef===form.project.projectRef),
      v=>change("project","eventRef",v),"No event")}
    {field("Campaign category",form.project.category,v=>change("project","category",v))}
    {field("Location description",form.project.location,v=>change("project","location",v))}
    {field("Planned target group",form.project.targetGroup,v=>change("project","targetGroup",v))}
    {field("Planned beneficiaries (estimate, not achieved)",form.project.plannedBeneficiaries===null?"":String(form.project.plannedBeneficiaries),
     v=>change("project","plannedBeneficiaries",v===""?null:/^\d+$/.test(v)?Number(v):-1))}
    <Text style={s.muted}>Project and event choices are current CG-05 records. General campaigns require neither association.</Text>
   </>}
   {step===2&&<View style={s.block}>
    {pick("Campaign coordinator",form.team.coordinatorRef,choices?.coordinators??[],v=>change("team","coordinatorRef",v),
      "Use signed-in operator")}
    {pick("Current approved volunteer",form.team.volunteerRef,choices?.volunteers??[],
      v=>{change("team","volunteerRef",v);if(v)change("team","volunteerRefs",form.team.volunteerRefs.filter(x=>x!==v));},"No volunteer")}
    {multi("Add employees",form.team.employeeRefs,choices?.employees??[],v=>change("team","employeeRefs",v))}
    {multi("Add members",form.team.memberRefs,choices?.members??[],v=>change("team","memberRefs",v))}
    {multi("Add volunteers",form.team.volunteerRefs,(choices?.volunteers??[]).filter(x=>x.value!==form.team.volunteerRef),v=>change("team","volunteerRefs",v))}
    <Text style={s.muted}>Only current verified CG-04 volunteers assigned to the selected branch are eligible. Source is rechecked on save, submit and review.</Text>
   </View>}
   {step===3&&<>
    {field("Fundraising goal in INR",form.budget.goal,v=>change("budget","goal",v))}
    {field("Expected cost in INR",form.budget.expectedCost,v=>change("budget","expectedCost",v))}
    {field("Start date (YYYY-MM-DD)",form.budget.startAt,v=>change("budget","startAt",v))}
    {field("End date (YYYY-MM-DD)",form.budget.endAt,v=>change("budget","endAt",v))}
    <Text style={s.muted}>Planned targets are not approved CG-09 budgets or collected donations.</Text>
   </>}
   {step===4&&<View style={s.block}>
    <Text style={s.muted}>Original CG19 scanner-verified private banner and supporting documents. A scanned file is not a public campaign or donation.</Text>
    {selected?<><NativeCampaignMediaPanel key={selected.ref+"-banner"} campaignRef={selected.ref}
      version={selected.version} token={token} onExpired={onExpired}
      canUpload={editable&&!busy&&!pending.current&&!submitPending.current}
      kind="BANNER" attached={form.media.fileRef?[form.media.fileRef]:[]}
      onChange={refs=>change("media","fileRef",refs[0]??null)}/>
     <NativeCampaignMediaPanel key={selected.ref+"-docs"} campaignRef={selected.ref}
      version={selected.version} token={token} onExpired={onExpired}
      canUpload={editable&&!busy&&!pending.current&&!submitPending.current}
      kind="DOCUMENT" attached={form.media.supportingFileRefs}
      onChange={refs=>change("media","supportingFileRefs",refs)}/>
    </>:<Text style={s.muted}>Save this campaign as a private draft before uploading files. Media is optional.</Text>}
    {field("Image description (optional)",form.media.alt,v=>change("media","alt",v))}
   </View>}
   {step===5&&<View style={s.block}>
    <Text style={s.heading}>Review private draft</Text>
    <Text>Title: {form.basic.title||"Not entered"}</Text><Text>Category: {form.project.category}</Text>
    <Text>Target: {form.budget.goal||"Not entered"} INR</Text>
    <Text>Dates: {form.budget.startAt||"Not entered"} to {form.budget.endAt||"Not entered"}</Text>
    <Text style={s.muted}>After independent campaign verification, select Publish Live from Campaigns. No separate CMS publication is required. Draft does not enable donation.</Text>
    {canManage&&button(submitPending.current?"Retry original verification request":"Submit for Verification",
      ()=>void submitForReview(),!selected||selected.status!=="DRAFT"||!!pending.current||unsaved)}
   </View>}
   <View style={s.row}>
    {button("Previous",()=>setStep(v=>Math.max(0,v-1)),step===0||!!pending.current)}
    {button("Next",()=>setStep(v=>Math.min(5,v+1)),step===5||!!pending.current)}
    {editable&&button(pending.current?"Retry original draft":"Save as Draft",()=>void save(),form.basic.title.trim().length<2)}
    {button("Close",reset,!!pending.current)}
   </View>
  </View>}
  {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
  {!!notice&&<Text accessibilityRole="alert">{notice}</Text>}
  {!!lifecyclePending.current&&<Text accessibilityRole="alert">Campaign state outcome unknown. Retry the same original operation before changing another campaign.</Text>}
  {!!pending.current&&<Text accessibilityRole="alert">Original save outcome unconfirmed. Retry the same request or refresh the original list before another change.</Text>}
  {!!submitPending.current&&<Text accessibilityRole="alert">Review submission outcome unknown. Retry with the original request key.</Text>}
 </ScrollView>;
}
const s=StyleSheet.create({
 page:{backgroundColor:t.adminCanvas,padding:15,paddingBottom:56,gap:12},
 title:{fontSize:23,fontWeight:"700",color:t.text},heading:{fontSize:16,fontWeight:"700",color:t.text},
 muted:{fontSize:13,color:t.mutedText},block:{gap:9},row:{flexDirection:"row",gap:7,flexWrap:"wrap"},
 card:{backgroundColor:t.surface,borderWidth:1,borderColor:t.border,borderRadius:12,padding:13,gap:10},
 label:{color:t.text,fontWeight:"600"},input:{borderWidth:1,borderColor:t.border,borderRadius:8,
  padding:11,minHeight:44,color:t.text,backgroundColor:t.surface},
 button:{minHeight:44,padding:11,borderRadius:9,borderWidth:1,borderColor:t.border,justifyContent:"center"},
 action:{color:t.text,fontWeight:"600",fontSize:13},error:{color:t.error}
});
