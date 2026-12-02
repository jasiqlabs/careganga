"use client";
import {useCallback,useEffect,useRef,useState,type FormEvent} from "react";
import styles from "./campaigns-reference-ui.module.css";
import {Megaphone,Filter,Target,CheckCircle,Clock,CheckSquare,XCircle,Eye,Plus,Image as ImageIcon,CalendarDays,MapPin,Users,ArrowLeft,UserPlus,Upload,Pencil,Headphones,Save,Send,MoreHorizontal} from "lucide-react";
import {CampaignBannerPanel,CampaignSupportingDocumentsPanel} from "./campaign-banner-panel";
const steps=["Basic Details","Project & Category","Team & Assignment","Budget & Targets","Documents & Media","Review & Submit"];
type Row={raisedMinor?:string|null;donationCount?:number|null;publicationVersion?:string;publicationEnabled?:boolean;publicLive?:boolean;ref:string;code:string;title:string;category:string;status:string;version:number;revision:number;
 branch:string|null;goalMinor:string|null;updatedAt:string;steps?:Record<string,unknown>};
type Summary={total:number;active:number;publicCount:number;draft:number;completed:number;cancelled:number;goalMinor:string;raisedMinor?:string|null};
type Activity={code:string;title:string;action:string;at:string;by:string};
type Page={items:Row[];offset:number;hasMore:boolean;summary:Summary;recentActivities:Activity[]};
type Choice={value:string;label:string};
type CampaignFilters={stateRef:string;districtRef:string;leaderRef:string;branchRef:string;featured:"ALL"|"YES"|"NO";createdFrom:string;createdTo:string};
const emptyCampaignFilters=():CampaignFilters=>({stateRef:"",districtRef:"",leaderRef:"",branchRef:"",featured:"ALL",createdFrom:"",createdTo:""});
type Choices={canFoundation:boolean;branches:Choice[];states:Choice[];districts:Choice[];coordinators:Choice[];volunteers:Choice[];employees?:Choice[];members?:Choice[];projects:Choice[];events:(Choice&{projectRef:string|null})[]};
type Draft={
 basic:{title:string;type:"GENERAL";summary:string;description:string;tags:string[];organizer:string};
 project:{category:string;branchRef:string|null;projectRef:string|null;eventRef:string|null;stateRef:string|null;districtRef:string|null;location:string;
  targetGroup:string;plannedBeneficiaries:number|null};
 team:{coordinatorRef:string|null;volunteerRef:string|null;employeeRefs:string[];memberRefs:string[];volunteerRefs:string[]};
 budget:{goal:string;expectedCost:string;startAt:string;endAt:string};
 media:{coverRef:string|null;fileRef:string|null;supportingFileRefs:string[];alt:string};review:Record<string,never>;
};
const blank=():Draft=>({
 basic:{title:"",type:"GENERAL",summary:"",description:"",tags:[],organizer:""},
 project:{category:"GENERAL",branchRef:null,projectRef:null,eventRef:null,stateRef:null,districtRef:null,
  location:"",targetGroup:"",plannedBeneficiaries:null},
 team:{coordinatorRef:null,volunteerRef:null,employeeRefs:[],memberRefs:[],volunteerRefs:[]},
 budget:{goal:"",expectedCost:"",startAt:"",endAt:""},
 media:{coverRef:null,fileRef:null,supportingFileRefs:[],alt:""},review:{}
});
const minorToRupees=(value:unknown)=>{
 try{if(typeof value!=="string"||!/^[0-9]+$/.test(value))return "";
  const x=BigInt(value);return (x/100n).toString()+"."+(x%100n).toString().padStart(2,"0");}
 catch{return "";}
};
function fromRow(row:Row):Draft{
 const p=row.steps??{},basic=p.basic as Partial<Draft["basic"]>|undefined,
  project=p.project as Partial<Draft["project"]>|undefined,
  team=p.team as Partial<Draft["team"]>|undefined,
  budget=p.budget as {goalMinor?:string|null;expectedCostMinor?:string|null;startAt?:string|null;endAt?:string|null}|undefined,
  media=p.media as Partial<Draft["media"]>|undefined;
 return {...blank(),
  basic:{...blank().basic,title:basic?.title??row.title,summary:basic?.summary??"",
   description:basic?.description??"",tags:Array.isArray(basic?.tags)?basic.tags:[],organizer:basic?.organizer??""},
  project:{...blank().project,category:project?.category??"GENERAL",branchRef:project?.branchRef??null,
   projectRef:project?.projectRef??null,eventRef:project?.eventRef??null,
   stateRef:project?.stateRef??null,districtRef:project?.districtRef??null,location:project?.location??"",
   targetGroup:project?.targetGroup??"",plannedBeneficiaries:project?.plannedBeneficiaries??null},
  team:{...blank().team,coordinatorRef:team?.coordinatorRef??null,volunteerRef:team?.volunteerRef??null,employeeRefs:Array.isArray(team?.employeeRefs)?team.employeeRefs:[],memberRefs:Array.isArray(team?.memberRefs)?team.memberRefs:[],volunteerRefs:Array.isArray(team?.volunteerRefs)?team.volunteerRefs:[]},
  budget:{goal:minorToRupees(budget?.goalMinor),expectedCost:minorToRupees(budget?.expectedCostMinor),
   startAt:budget?.startAt??"",endAt:budget?.endAt??""},
  media:{coverRef:media?.coverRef??null,fileRef:media?.fileRef??null,supportingFileRefs:Array.isArray(media?.supportingFileRefs)?media.supportingFileRefs:[],alt:media?.alt??""}};
}
async function api<T>(path:string,method:"GET"|"POST"|"PATCH"="GET",body?:Record<string,unknown>):Promise<T>{
 const r=await fetch("/api/campaigns"+(path.startsWith("?")?path:path?"/"+path:""),{method,cache:"no-store",
  headers:body?{"Content-Type":"application/json"}:undefined,
  body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(18000)});
 const data:unknown=await r.json().catch(()=>null);
 if(!r.ok||!data)throw Object.assign(Error(data&&typeof data==="object"&&"message" in data&&
  typeof data.message==="string"?data.message:"Current campaign result cannot be verified."),{status:r.ok?503:r.status});
 return data as T;
}
const field={display:"grid",gap:5,fontSize:12,fontWeight:600} as const;
const entry={minHeight:36,borderRadius:8,border:"1px solid var(--cg-border)",padding:"8px 10px",width:"100%",background:"var(--cg-surface,#fff)",color:"inherit"} as const;
const actions={display:"flex",gap:8,flexWrap:"wrap" as const,alignItems:"center" as const};
export function CampaignDraftsWorkspace({canManage,initialCreate=false,canReview=false}:{canManage:boolean;initialCreate?:boolean;canReview?:boolean}){
 const [rows,setRows]=useState<Row[]>([]),[offset,setOffset]=useState(0),[hasMore,setHasMore]=useState(false),
  [q,setQ]=useState(""),[applied,setApplied]=useState(""),[selected,setSelected]=useState<Row|null>(null),
  [draft,setDraft]=useState<Draft>(blank),[step,setStep]=useState(0),[editing,setEditing]=useState(initialCreate&&canManage),
  [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[notice,setNotice]=useState(""),
  [failure,setFailure]=useState(""),[choices,setChoices]=useState<Choices|null>(null),
  [savedDraft,setSavedDraft]=useState<Draft>(blank),
  [summary,setSummary]=useState<Summary|null>(null),[statusFilter,setStatusFilter]=useState("ALL"),
  [filters,setFilters]=useState<CampaignFilters>(emptyCampaignFilters),[appliedFilters,setAppliedFilters]=useState<CampaignFilters>(emptyCampaignFilters),
  [filterChoices,setFilterChoices]=useState<Choices|null>(null),[filterError,setFilterError]=useState(""),[filtersVisible,setFiltersVisible]=useState(true),
  [activities,setActivities]=useState<Activity[]>([]);
 const choiceSeq=useRef(0),filterSeq=useRef(0);
 const pending=useRef<{key:string;body:Record<string,unknown>;method:"POST"|"PATCH";path:string}|null>(null);
 const submitPending=useRef<{key:string;ref:string;version:number}|null>(null);
 const lifecyclePending=useRef<{key:string;ref:string;version:number;publicationVersion:string;action:"PAUSE"|"RESUME"|"CLOSE"|"WITHDRAW"|"PUBLISH"|"UNPUBLISH"}|null>(null);
 const serial=useRef(0),editingSerial=useRef(0);
 const [tagEntry,setTagEntry]=useState("");
 const refresh=useCallback(async()=>{
  const id=++serial.current;setLoading(true);
  try{
   const data=await api<Page>("?"+new URLSearchParams({offset:String(offset),q:applied,status:statusFilter,...appliedFilters}));
   if(id===serial.current){setRows(data.items);setHasMore(data.hasMore);setSummary(data.summary);setActivities(data.recentActivities??[]);setFailure("");}
  }catch(e){if(id===serial.current){setRows([]);setSummary(null);setActivities([]);setFailure(e instanceof Error?e.message:"Campaign records unavailable.");}}
  finally{if(id===serial.current)setLoading(false);}
 },[offset,applied,statusFilter,appliedFilters]);
 useEffect(()=>{void refresh();return()=>{serial.current++;editingSerial.current++;};},[refresh]);
 useEffect(()=>{
  if(!editing){setChoices(null);return;}
  const id=++choiceSeq.current;
  void api<Choices>("options?"+new URLSearchParams({stateRef:draft.project.stateRef??"",branchRef:draft.project.branchRef??""}))
   .then(data=>{if(id===choiceSeq.current)setChoices(data);})
   .catch(()=>{if(id===choiceSeq.current){setChoices(null);setFailure("Current branch, area or coordinator choices could not be verified.");}});
  return()=>{choiceSeq.current++;};
 },[editing,draft.project.stateRef,draft.project.branchRef]);
 useEffect(()=>{
  if(editing){setFilterChoices(null);return;}
  const id=++filterSeq.current;setFilterError("");
  void api<Choices>("options?"+new URLSearchParams({stateRef:filters.stateRef,branchRef:filters.branchRef}))
   .then(data=>{if(id===filterSeq.current)setFilterChoices(data);})
   .catch(()=>{if(id===filterSeq.current){setFilterChoices(null);setFilterError("Current campaign area and fundraiser choices could not be verified.");}});
  return()=>{filterSeq.current++;};
 },[editing,filters.stateRef,filters.branchRef]);
  const reset=()=>{if(busy||pending.current||submitPending.current||lifecyclePending.current)return;editingSerial.current++;setSelected(null);setDraft(blank());setSavedDraft(blank());setTagEntry("");setStep(0);setEditing(false);setFailure("");setNotice("");};
 const open=async(row:Row)=>{if(busy||pending.current||submitPending.current||lifecyclePending.current)return;const id=++editingSerial.current;setLoading(true);setFailure("");
  try{const result=await api<Row>(row.ref);if(id===editingSerial.current){setSelected(result);setDraft(fromRow(result));setSavedDraft(fromRow(result));setEditing(true);setStep(0);setNotice("");}}
  catch(e){if(id===editingSerial.current)setFailure(e instanceof Error?e.message:"Campaign detail unavailable.");}
  finally{if(id===editingSerial.current)setLoading(false);}
 };
 const update=<K extends keyof Draft>(kind:K,key:string,value:unknown)=>{
  if(!editable||pending.current||submitPending.current)return;
  setDraft(d=>({...d,[kind]:{...d[kind],[key]:value}}));
 };
 const save=async(e?:FormEvent)=>{e?.preventDefault();if(!editable||busy||submitPending.current)return;setBusy(true);setFailure("");setNotice("");
  if(!pending.current){
   const key=crypto.randomUUID();
   pending.current={key,method:selected?"PATCH":"POST",path:selected?selected.ref+"/draft":"",
    body:{requestKey:key,...(selected?{expectedVersion:selected.version}:{}),steps:draft}};
  }
  const command=pending.current;
  try{
   const result=await api<{ref:string;version:number;code:string;status:string;replayed:boolean}>(command.path,command.method,command.body);
   pending.current=null;
   setNotice("Campaign "+result.code+" saved as a private draft. Approval and public publication have not occurred.");
   const current=await api<Row>(result.ref);
   setSelected(current);setDraft(fromRow(current));setSavedDraft(fromRow(current));setEditing(true);
   void refresh();
  }catch(e){
   const status=e&&typeof e==="object"&&"status" in e?Number(e.status):0;
   if(status>0&&status<500&&![408,429].includes(status))pending.current=null;
   setFailure(e instanceof Error?e.message:"Campaign result uncertain. Check the saved draft.");
  }finally{setBusy(false);}
 };
 const editable=canManage&&(!selected||selected.status==="DRAFT"||selected.status==="RETURNED");
 const submitForReview=async()=>{
  if(!canManage||busy||pending.current||!selected||selected.status!=="DRAFT")return;
  if(JSON.stringify(draft)!==JSON.stringify(savedDraft)){
   setFailure("Save your latest six-step campaign changes before submitting for independent verification.");
   return;
  }
  setBusy(true);setFailure("");setNotice("");
  if(!submitPending.current)submitPending.current={key:crypto.randomUUID(),ref:selected.ref,version:selected.version};
  const command=submitPending.current;
  try{
   const result=await api<{reference:string;status:string;replayed:boolean}>(
    command.ref+"/submit","POST",{requestKey:command.key,expectedVersion:command.version});
   submitPending.current=null;
   setNotice("Campaign submitted as "+result.reference+" for independent Foundation verification. It is not yet public or eligible for donations.");
   setEditing(false);setSelected(null);setSavedDraft(blank());setDraft(blank());void refresh();
  }catch(e){
   const status=e&&typeof e==="object"&&"status" in e?Number(e.status):0;
   if(status>0&&status<500&&![408,429].includes(status))submitPending.current=null;
   setFailure(e instanceof Error?e.message:"Submission outcome unknown. Retry using the same original request.");
  }finally{setBusy(false);}
 };
 const lifecycle=async(row:Row,action:"PAUSE"|"RESUME"|"CLOSE"|"WITHDRAW"|"PUBLISH"|"UNPUBLISH")=>{
  if(!canManage||busy||pending.current||submitPending.current)return;
  const prior=lifecyclePending.current;
  if(prior&&(prior.ref!==row.ref||prior.version!==row.version||prior.action!==action)){
   setFailure("The previous campaign status change has an uncertain result. Retry its original action before changing another campaign.");return;
  }
  const allowed=row.status==="APPROVED"?["PAUSE","CLOSE","WITHDRAW",row.publicationEnabled?"UNPUBLISH":"PUBLISH"]:
   row.status==="PAUSED"?["RESUME","CLOSE","WITHDRAW",...(row.publicationEnabled?["UNPUBLISH"]:[])]:
   ["DRAFT","RETURNED"].includes(row.status)?["WITHDRAW"]:[];
  if(!allowed.includes(action))return;
  if(!lifecyclePending.current)lifecyclePending.current={key:crypto.randomUUID(),ref:row.ref,version:row.version,publicationVersion:row.publicationVersion??"0",action};
  const request=lifecyclePending.current;
  setBusy(true);setFailure("");setNotice("");
  try{
   const publication=request.action==="PUBLISH"||request.action==="UNPUBLISH";
   const result=await api<{status:string;version:number;replayed:boolean;publicLive?:boolean}>(request.ref+(publication?"/publication":"/lifecycle"),"POST",
    {requestKey:request.key,expectedVersion:request.version,action:request.action,...(publication?{expectedPublicationVersion:request.publicationVersion}:{})});
   lifecyclePending.current=null;
   setNotice(publication?(result.publicLive?"Campaign is live on the website.":request.action==="UNPUBLISH"?"Campaign unpublished.":"Publication saved; campaign is not currently eligible for public visibility."):"Campaign "+row.code+" is now "+result.status.replaceAll("_"," ").toLowerCase()+".");
   setEditing(false);setSelected(null);setDraft(blank());setSavedDraft(blank());void refresh();
  }catch(e){
   const code=e&&typeof e==="object"&&"status" in e?Number(e.status):0;
   if(code>0&&code<500&&![408,429].includes(code))lifecyclePending.current=null;
   setFailure(e instanceof Error?e.message:"Campaign status cannot be confirmed. Retry the same original action.");
  }finally{setBusy(false);}
 };
 const goStep=(index:number)=>{setStep(index);document.getElementById("campaign-stage-"+(index+1))?.scrollIntoView({behavior:"smooth",block:"start"});};
 const hasUnsavedChanges=JSON.stringify(draft)!==JSON.stringify(savedDraft);
 const select=(label:string,value:string|null,items:Choice[],change:(v:string|null)=>void,empty:string)=>
  <label style={field}>{label}<select style={entry} disabled={busy||!editable||!!pending.current||!!submitPending.current||!choices}
   value={value??""} onChange={e=>change(e.target.value||null)}>
    <option value="">{empty}</option>{items.map(c=><option key={c.value} value={c.value}>{c.label}</option>)}
  </select></label>;
 const multi=(label:string,values:string[],items:Choice[],onChange:(v:string[])=>void)=><fieldset className={styles.teamPicker} disabled={busy||!editable||!!pending.current||!!submitPending.current||!choices}><legend>{label} ({values.length})</legend>{!items.length&&<p>No eligible people available in this scope.</p>}{items.map(item=><label key={item.value}><input type="checkbox" checked={values.includes(item.value)} disabled={!values.includes(item.value)&&values.length>=20} onChange={e=>onChange(e.target.checked?[...values,item.value]:values.filter(v=>v!==item.value))}/>{item.label}</label>)}{values.filter(v=>!items.some(i=>i.value===v)).map((v,i)=><button type="button" key={v} onClick={()=>onChange(values.filter(x=>x!==v))}>Remove unavailable assignment {i+1}</button>)}</fieldset>;
 const input=(label:string,value:string,onChange:(v:string)=>void,multiline=false,opts?:{placeholder?:string;maxLength?:number;full?:boolean;hint?:string;counter?:boolean})=>
  <label style={field} className={opts?.full?styles.fullWidth:undefined}>{label}{multiline?
   <textarea style={{...entry,minHeight:100}} value={value} placeholder={opts?.placeholder} maxLength={opts?.maxLength} onChange={e=>onChange(e.target.value)} disabled={busy||!editable||!!pending.current||!!submitPending.current}/>:
   <input style={entry} value={value} placeholder={opts?.placeholder} maxLength={opts?.maxLength} onChange={e=>onChange(e.target.value)} disabled={busy||!editable||!!pending.current||!!submitPending.current}/>}
   {opts?.hint&&<small className={styles.fieldHint}>{opts.hint}</small>}{opts?.counter&&<small className={styles.charCount}>{value.length}/{opts.maxLength}</small>}</label>;
 const addTag=()=>{const tag=tagEntry.trim();if(!editable||!tag||draft.basic.tags.length>=12)return;if(draft.basic.tags.some(t=>t.toLowerCase()===tag.toLowerCase())){setTagEntry("");return;}update("basic","tags",[...draft.basic.tags,tag]);setTagEntry("");};
 const teamAction=(id:string)=>{goStep(2);requestAnimationFrame(()=>document.getElementById(id)?.scrollIntoView({behavior:"smooth",block:"center"}));};
 const tabItems=[{key:"ALL",label:"All Campaigns",count:summary?.total},
  {key:"APPROVED",label:"Active",count:summary?.active},
  {key:"DRAFT",label:"Drafts",count:summary?.draft},
  {key:"CLOSED",label:"Completed",count:summary?.completed},
  {key:"WITHDRAWN",label:"Cancelled",count:summary?.cancelled}];
 const kpis=[{name:"Total Campaigns",count:summary?.total,style:styles.statBlue,icon:<Target size={20}/>},
  {name:"Active Campaigns",count:summary?.active,style:styles.statGreen,icon:<CheckCircle size={20}/>},
  {name:"Draft Campaigns",count:summary?.draft,style:styles.statAmber,icon:<Clock size={20}/>},
  {name:"Completed Campaigns",count:summary?.completed,style:styles.statPurple,icon:<CheckSquare size={20}/>},
  {name:"Cancelled Campaigns",count:summary?.cancelled,style:styles.statRed,icon:<XCircle size={20}/>}];
 return <section aria-label="Foundation campaigns" className={styles.workspace+" "+styles.campaignWorkspace}>
  {!editing&&<>
   <div className={styles.wizardFeedback} aria-live="polite">
    {lifecyclePending.current&&<p role="alert" className={styles.feedbackWarning}><span>A campaign status result is uncertain. Retry its original action before changing another campaign.</span></p>}
    {failure&&<p role="alert" className={styles.feedbackError}><span><strong>Action failed</strong><span>{failure}</span></span><button type="button" onClick={()=>setFailure("")} aria-label="Dismiss error">×</button></p>}
    {notice&&<p role="status" className={styles.feedbackSuccess}><span>{notice}</span><button type="button" onClick={()=>setNotice("")} aria-label="Dismiss notice">×</button></p>}
   </div>
   <div className={styles.statGrid} aria-label="Campaign source status overview">
    {kpis.map(item=><article className={styles.statCard+" "+item.style} key={item.name}>
     <span className={styles.statIcon} aria-hidden="true">{item.icon}</span>
     <div><div className={styles.statLabel}>{item.name}</div><div className={styles.statNumber}>{item.count??"—"}</div></div>
    </article>)}
   </div>
   <div className={styles.overviewColumns}><div className={styles.donationReport}>
   <section className={styles.filterPanel} aria-label="Advanced campaign search and filters">
    <div className={styles.filterHeader}><h2><Filter size={15}/> Advanced Search &amp; Filters</h2><button type="button" aria-expanded={filtersVisible} onClick={()=>setFiltersVisible(v=>!v)}>{filtersVisible?"Hide Filters":"Show Filters"}</button></div>
    <div className={styles.filterGrid} hidden={!filtersVisible} style={filtersVisible?undefined:{display:"none"}}>
     <label style={field}>Search keyword<input style={entry} value={q} onChange={e=>setQ(e.target.value)}
       placeholder="Campaign Title, Code..." maxLength={80}/></label>
     <label style={field}>Campaign status<select style={entry} value={statusFilter}
      onChange={e=>{setStatusFilter(e.target.value);setOffset(0);}}>
      {tabItems.map(t=><option key={t.key} value={t.key}>{t.label}</option>)}
      {["SUBMITTED","RETURNED","REJECTED","PAUSED"].map(t=>
       <option key={t} value={t}>{t.replaceAll("_"," ").toLowerCase()}</option>)}
     </select></label>
     <label style={field}>Foundation branch<select style={entry} value={filters.branchRef}
       onChange={e=>setFilters(f=>({...f,branchRef:e.target.value,leaderRef:""}))}>
       <option value="">All permitted branches</option>
       {(filterChoices?.branches??[]).map(x=><option key={x.value} value={x.value}>{x.label}</option>)}
      </select></label>
     <label style={field}>Campaign leader<select style={entry} value={filters.leaderRef}
       onChange={e=>setFilters(f=>({...f,leaderRef:e.target.value}))}>
       <option value="">All permitted leaders</option>
       {(filterChoices?.coordinators??[]).map(x=><option key={x.value} value={x.value}>{x.label}</option>)}
      </select></label>
     <label style={field}>State<select style={entry} value={filters.stateRef}
       onChange={e=>setFilters(f=>({...f,stateRef:e.target.value,districtRef:""}))}>
       <option value="">All permitted states</option>
       {(filterChoices?.states??[]).map(x=><option key={x.value} value={x.value}>{x.label}</option>)}
      </select></label>
     <label style={field}>District<select style={entry} value={filters.districtRef}
       disabled={!filters.stateRef} onChange={e=>setFilters(f=>({...f,districtRef:e.target.value}))}>
       <option value="">All districts</option>
       {(filterChoices?.districts??[]).map(x=><option key={x.value} value={x.value}>{x.label}</option>)}
      </select></label>
     <label style={field}>Featured on published website<select style={entry} value={filters.featured}
       onChange={e=>setFilters(f=>({...f,featured:e.target.value as CampaignFilters["featured"]}))}>
       <option value="ALL">All campaigns</option><option value="YES">Editorially featured</option>
       <option value="NO">Not editorially featured</option>
      </select></label>
     <label style={field}>Created from<input type="date" style={entry} value={filters.createdFrom}
       onChange={e=>setFilters(f=>({...f,createdFrom:e.target.value}))}/></label>
     <label style={field}>Created through<input type="date" style={entry} value={filters.createdTo}
       onChange={e=>setFilters(f=>({...f,createdTo:e.target.value}))}/></label>
     {filterError&&<p role="alert">{filterError}</p>}
     <div className={styles.filterActions}><button type="button" disabled={busy} onClick={()=>{setQ("");setApplied("");setStatusFilter("ALL");setFilters(emptyCampaignFilters());setAppliedFilters(emptyCampaignFilters());setOffset(0);}}>Reset</button>
     <button type="button" className={styles.launch} disabled={busy} onClick={()=>{setOffset(0);setApplied(q.trim());setAppliedFilters({...filters});}}>Apply Filters</button></div>
    </div>
   </section>
    <section className={styles.campaignRecords} aria-label="Campaign records">
     <div className={styles.listTop}>
      <nav className={styles.tabStrip} aria-label="Campaign status tabs">
       {tabItems.map(t=><button type="button" key={t.key}
        className={styles.tabButton+(statusFilter===t.key?" "+styles.tabActive:"")}
        aria-current={statusFilter===t.key?"page":undefined} disabled={busy}
        onClick={()=>{setOffset(0);setStatusFilter(t.key);}}>
        {t.label} ({t.count??"—"})</button>)}
      </nav>
      {canManage&&<button type="button" className={styles.launch}
       disabled={busy||!!pending.current||!!submitPending.current}
       onClick={()=>window.location.assign("/admin/campaigns/new")}><Plus size={14}/> Launch New Campaign</button>}
     </div>
     {loading&&<p role="status">Verifying current campaign records…</p>}
     {!loading&&!rows.length&&<p className={styles.emptyCampaign}>No campaigns match the current filters.</p>}
     {rows.length>0&&<div className={styles.campaignTableScroll} tabIndex={0} role="region" aria-label="Campaign table, scroll horizontally for additional columns">
      <table className={styles.campaignTable}>
       <thead><tr>{["Campaign","Status","Website","Category","Goal","Raised","Donations","Progress","Actions"].map(h=><th key={h} scope="col">{h}</th>)}</tr></thead>
       <tbody>{rows.map(row=>{
        const percent=row.raisedMinor!=null&&row.goalMinor!=null&&BigInt(row.goalMinor)>0n?Number(BigInt(row.raisedMinor)*10000n/BigInt(row.goalMinor))/100:null;
        const organizer=(row.steps?.basic as {organizer?:string}|undefined)?.organizer;
        const status=({APPROVED:"Approved",CLOSED:"Completed",WITHDRAWN:"Cancelled",SUBMITTED:"Pending review",RETURNED:"Returned for correction"} as Record<string,string>)[row.status]??row.status.replaceAll("_"," ").toLowerCase().replace(/^./,v=>v.toUpperCase());
        return <tr key={row.ref}>
         <td className={styles.campaignNameCell}><strong>{row.title}</strong><small>{row.code}</small>{organizer&&<small>{organizer}</small>}</td>
         <td><span className={styles.statusPill} data-state={row.status}>{status}</span></td>
         <td><span className={styles.statusPill} data-state={row.publicLive?"LIVE":"OFFLINE"}>{row.publicLive?"Live":row.publicationEnabled?"Not currently live":"Not published"}</span></td>
         <td>{row.category}</td>
         <td className={styles.campaignAmount}>{row.goalMinor==null?"—":"₹"+minorToRupees(row.goalMinor)}</td>
         <td className={styles.campaignAmount+" "+styles.raisedValue}>{row.raisedMinor==null?"—":"₹"+minorToRupees(row.raisedMinor)}</td>
         <td className={styles.campaignCount}>{row.donationCount??"—"}</td>
         <td className={styles.campaignProgressCell}>{percent===null?"—":<><span>{percent.toLocaleString("en-IN",{maximumFractionDigits:2})}%</span><progress max={100} value={Math.max(0,Math.min(100,percent))} aria-label={"Funding progress for "+row.title}/></>}</td>
         <td><div className={styles.campaignTableActions}>
         <button type="button" className={styles.campaignAction} disabled={busy||!!pending.current||!!submitPending.current||!!lifecyclePending.current}
          onClick={()=>void open(row)}><Eye size={14}/>{canManage?"Open campaign":"View details"}</button>
         {canManage&&(row.status==="APPROVED"||row.status==="PAUSED"||row.status==="DRAFT"||row.status==="RETURNED")&&
          <details className={styles.campaignMore} open={lifecyclePending.current?.ref===row.ref?true:undefined}><summary aria-label={"More actions for "+row.title}><MoreHorizontal size={16}/><span>More</span></summary><div className={styles.campaignMenu}>{(row.status==="APPROVED"?[row.publicationEnabled?"UNPUBLISH":"PUBLISH","PAUSE","CLOSE","WITHDRAW"]:
            row.status==="PAUSED"?["RESUME","CLOSE","WITHDRAW",...(row.publicationEnabled?["UNPUBLISH"]:[])]:["WITHDRAW"]).map(action=>
           <button key={action} type="button" className={styles.campaignAction} data-action={action} disabled={busy||!!pending.current||!!submitPending.current||
             !!lifecyclePending.current&&(lifecyclePending.current.ref!==row.ref||lifecyclePending.current.action!==action)}
            onClick={()=>void lifecycle(row,action as "PAUSE"|"RESUME"|"CLOSE"|"WITHDRAW"|"PUBLISH"|"UNPUBLISH")}>
            {lifecyclePending.current?.ref===row.ref&&lifecyclePending.current.action===action?"Retry ":""}
            {action==="PUBLISH"?"Publish Live":action==="UNPUBLISH"?"Unpublish":action==="WITHDRAW"?"Cancel / withdraw":action==="PAUSE"?"Pause":action==="RESUME"?"Resume":"Complete"}
           </button>)}</div></details>}
         </div></td>
        </tr>;
       })}</tbody>
      </table>
     </div>}
     <div style={{...actions,marginTop:12}}>
      {offset>0&&<button type="button" onClick={()=>setOffset(v=>Math.max(0,v-25))} disabled={busy}>Previous page</button>}
      {hasMore&&<button type="button" onClick={()=>setOffset(v=>v+25)} disabled={busy}>Next page</button>}
     </div>
    </section></div>
    <aside className={styles.sideRail} aria-label="Campaign overview sidebar">
     <section className={styles.sideCard}><h3>Campaign Overview</h3>
      {summary?.total===0?<p className={styles.emptyCampaign}>No data in this scope yet.</p>:<>
      <p>Approved campaigns: {summary?.active??"—"}</p>
      <p>Currently published campaigns: {summary?.publicCount??"—"}</p>
      <p>Awaiting verification: {canReview?<a className={styles.inlineLink} href="/admin/campaigns/verification?status=SUBMITTED">View pending review</a>:summary?<button type="button" className={styles.inlineLink} onClick={()=>{setOffset(0);setStatusFilter("SUBMITTED");}}>View submitted campaigns</button>:"Not available"}</p>
      <p>Publish approved campaigns directly from the Actions column.</p></>}</section>
     <section className={styles.sideCard}><h3>Funding Overview (₹)</h3>
      <div className={styles.fundingLine}><span>Total Goal</span><strong>{summary?"₹"+minorToRupees(summary.goalMinor):"—"}</strong></div>
      <div className={styles.fundingLine}><span>Raised so far (verified net):</span><strong>{summary?.raisedMinor!=null?"₹"+minorToRupees(summary.raisedMinor):"—"}</strong></div>
      {summary?.raisedMinor!=null&&<><progress aria-label="Verified campaign funding progress" max={100} value={BigInt(summary.goalMinor)>0n?Math.min(100,Number(BigInt(summary.raisedMinor)*10000n/BigInt(summary.goalMinor))/100):0}/><p>Remaining to goal: <strong>₹{minorToRupees((BigInt(summary.goalMinor)>BigInt(summary.raisedMinor)?BigInt(summary.goalMinor)-BigInt(summary.raisedMinor):0n).toString())}</strong></p></>}
      <p>Verified donations to approved campaigns, less confirmed refunds. Unverified payments are excluded.</p></section>
     <section className={styles.sideCard}><h3>Recent Activities</h3>
      {!activities.length?<p>No campaign activity yet.</p>:
       <div style={{display:"grid",gap:10}}>{activities.map((item,i)=>
        <article key={item.code+"-"+item.at+"-"+i}>
         <strong>{item.title}</strong>
         <p style={{margin:0}}>{item.action.replaceAll("_"," ").toLowerCase()} · {item.by}</p>
         <small>{Number.isFinite(Date.parse(item.at))?new Date(item.at).toLocaleString("en-IN"):"Recorded"}</small>
        </article>)}</div>}
     </section>
    </aside>
   </div>
  </>}
  {editing&&<>
   <div className={styles.wizardIntro}>
    <div className={styles.wizardIntroIdentity}><span className={styles.wizardIntroIcon}><Megaphone size={24}/></span><div><h2>{selected?"Campaign Details":"Create New Campaign"}</h2>
     <p>Create and manage a campaign. Independent verification is required before it can appear publicly.</p>
     {selected&&<p>{selected.code}{selected.raisedMinor!=null?" · Raised ₹"+minorToRupees(selected.raisedMinor)+" · "+(selected.donationCount??"—")+" contributions":""}</p>}
    </div></div>
    <button type="button" disabled={busy||!!pending.current||!!submitPending.current} onClick={()=>{if(initialCreate){if(!hasUnsavedChanges||window.confirm("Discard unsaved campaign changes?"))window.location.assign("/admin/campaigns");}else reset();}}>
     <ArrowLeft size={14}/> Back to Campaigns</button>
   </div>
   <nav aria-label="Campaign wizard steps" className={styles.stepsStrip}>
    {steps.map((name,i)=><button type="button" key={name} aria-current={i===step?"step":undefined}
      disabled={busy||!!pending.current||!!submitPending.current}
      onClick={()=>goStep(i)} className={styles.stepButton+(step===i?" "+styles.stepActive:"")}>
      <span>{i+1}</span><span>{name}<small className={styles.stepDescription}>{["Campaign information","Select project and type","Assign campaign team","Set financial targets","Upload documents","Final check and submit"][i]}</small></span>
     </button>)}
   </nav>
   <div className={styles.wizardGrid}>
    <form onSubmit={e=>void save(e)} className={styles.wizardMain} aria-label="Six-step campaign draft wizard">
     <div className={styles.wizardFeedback} aria-live="polite">
     {failure&&<p role="alert" className={styles.feedbackError}><span><strong>Unable to save campaign</strong><span>{failure}</span></span><button type="button" onClick={()=>setFailure("")} aria-label="Dismiss error">×</button></p>}
     {notice&&<p role="status" className={styles.feedbackSuccess}><span>{notice}</span><button type="button" onClick={()=>setNotice("")} aria-label="Dismiss notice">×</button></p>}
     {pending.current&&<p role="alert" className={styles.feedbackWarning}>Original save outcome unknown. Retry the same request; do not change campaign fields until confirmed.</p>}
     {submitPending.current&&<p role="alert" className={styles.feedbackWarning}>Review submission outcome may be uncertain; retry with its original request key before changing the draft.</p>}
     </div>
    {selected&&!editable&&<p role="status">This campaign is currently {selected.status.replaceAll("_"," ")}. Its submitted and approved information is read-only; corrections require an original returned review.</p>}
    <section id="campaign-stage-1" className={styles.formPanel} aria-label="Campaign Basic Details"><header className={styles.sectionHeading}><span>1</span><div><h3>Campaign Basic Details</h3><p>Enter the basic information for your campaign</p></div></header><div className={styles.formGrid}>
     {input("Campaign Title *",draft.basic.title,v=>update("basic","title",v),false,{placeholder:"e.g. Vidya-Kit Initiative 2026",maxLength:160})}
     <label style={field}><span className={styles.codeLabel}>Campaign Code <small>Auto Generate</small></span><input style={entry} readOnly value={selected?.code??"Generated on save"}/></label>
     {input("Organizer / Initiative Tag",draft.basic.organizer,v=>update("basic","organizer",v),false,{placeholder:"Care Ganga Foundation (or custom partner name)",maxLength:120,hint:"Badge shown next to the category on campaign cards."})}
     {input("Short Description *",draft.basic.summary,v=>update("basic","summary",v),true,{placeholder:"Enter a short description about the campaign...",maxLength:500,counter:true})}
     {input("Detailed / Long Description (Optional)",draft.basic.description,v=>update("basic","description",v),true,{placeholder:"Comprehensive information about the initiative, project timeline, impact, and background.",maxLength:4000,full:true})}
     <div className={styles.basicTypeStatus}><label style={field}>Campaign Type *<select style={entry} value="GENERAL" disabled><option value="GENERAL">General Foundation Campaign</option></select></label><label style={field}>Status<input style={entry} readOnly value={selected?.status.replaceAll("_"," ")??"Draft"}/></label></div>
     <div className={styles.coverSlot}>
      {selected?<CampaignBannerPanel key={selected.ref+"-cover"} campaignRef={selected.ref} version={selected.version} kind="COVER" canUpload={editable&&!busy&&!pending.current&&!submitPending.current} currentFileRef={draft.media.coverRef} onVerified={ref=>update("media","coverRef",ref||null)}/>:<><label className={styles.uploadLabel}>Cover Image (Optional)</label><button type="button" className={styles.uploadPlaceholder} disabled={!editable||busy||!!submitPending.current||draft.basic.title.trim().length<2} onClick={()=>void save()}><ImageIcon size={23}/><strong>Choose image</strong><small>JPG, PNG (Max 2 MB)</small><small>Save draft to enable secure upload</small></button></>}
     </div>
     <div className={styles.tagField}><label style={field} htmlFor="cg-campaign-tag">Tags (Optional)</label><div className={styles.tagInput}><input id="cg-campaign-tag" style={entry} placeholder="Type a tag..." value={tagEntry} maxLength={32} disabled={!editable||busy||!!pending.current||!!submitPending.current} onChange={e=>setTagEntry(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();addTag();}}}/><button type="button" className={styles.campaignAction} disabled={!editable||busy||!!pending.current||!!submitPending.current||!tagEntry.trim()||draft.basic.tags.length>=12} onClick={addTag}><Plus size={15}/><span className={styles.visuallyHidden}>Add tag</span></button></div><div className={styles.tagList}>{draft.basic.tags.map(t=><button type="button" key={t} disabled={!editable||busy||!!pending.current||!!submitPending.current} onClick={()=>update("basic","tags",draft.basic.tags.filter(x=>x!==t))}>{t} ×</button>)}</div></div>
    </div><div className={styles.formFooter}>{editable&&<button type="submit" disabled={busy||!!submitPending.current||draft.basic.title.trim().length<2}>{busy?"Confirming draft…":pending.current?"Retry original save":"Save as Draft"}</button>}<button type="button" data-next="true" disabled={busy||!!pending.current||!!submitPending.current} onClick={()=>goStep(1)}>Next →</button></div></section>
    <section id="campaign-stage-2" className={styles.formPanel} aria-label="Project, Category & Location"><header className={styles.sectionHeading}><span>2</span><div><h3>Project, Category & Location</h3><p>Select project, category and location</p></div></header><div className={styles.formGrid}>
     {select("Select Project / Program",draft.project.projectRef,choices?.projects??[],v=>setDraft(d=>({...d,project:{...d.project,projectRef:v,eventRef:null}})),"General campaign — no project")}
     {select("Campaign Category",draft.project.category,Array.from(new Set(["GENERAL","Education","Healthcare","Environment","Poverty","Disaster-Relief","Animal-Welfare","Other",draft.project.category].filter(Boolean))).map(c=>({value:c,label:c==="GENERAL"?"General":c})),v=>update("project","category",v||"GENERAL"),"Select Category")}
     {select("State",draft.project.stateRef,choices?.states??[],v=>setDraft(d=>({...d,project:{...d.project,stateRef:v,districtRef:null}})),"Select State")}
     {select("District",draft.project.districtRef,choices?.districts??[],v=>update("project","districtRef",v),"Select District")}
     {input("Location",draft.project.location,v=>update("project","location",v),false,{placeholder:"Enter campaign location",maxLength:250})}
     <label style={field}>Target Beneficiaries<input style={entry} type="number" min="0" max="10000000" step="1" placeholder="e.g. 1000" value={draft.project.plannedBeneficiaries??""} disabled={busy||!editable||!!pending.current||!!submitPending.current} onChange={e=>update("project","plannedBeneficiaries",e.target.value===""?null:Number(e.target.value))}/></label>
     {input("Target group",draft.project.targetGroup,v=>update("project","targetGroup",v),false,{placeholder:"e.g. Children",maxLength:160})}
     {select("Foundation branch",draft.project.branchRef,choices?.branches??[],v=>setDraft(d=>({...d,project:{...d.project,branchRef:v,projectRef:null,eventRef:null},team:{...d.team,coordinatorRef:null,volunteerRef:null,employeeRefs:[],memberRefs:[],volunteerRefs:[]}})),choices?.canFoundation?"Foundation-wide campaign":"Select your assigned branch")}
     {select("Current scheduled or ongoing event (optional)",draft.project.eventRef,(choices?.events??[]).filter(e=>e.projectRef===draft.project.projectRef),v=>update("project","eventRef",v),"No linked event")}
    </div><div className={styles.formFooter}><button type="button" disabled={busy||!!pending.current||!!submitPending.current} onClick={()=>goStep(0)}>← Previous</button><button type="button" data-next="true" disabled={busy||!!pending.current||!!submitPending.current} onClick={()=>goStep(2)}>Next →</button></div></section>
    <section id="campaign-stage-3" className={styles.formPanel} aria-label="Campaign Details"><header className={styles.sectionHeading}><span>3</span><div><h3>Campaign Details</h3><p>Set campaign duration, goals and the team</p></div></header><div className={styles.formGrid}><div className={styles.campaignDateGrid}>
     <label style={field}>Start Date *<input type="date" style={entry} value={draft.budget.startAt} disabled={busy||!editable||!!pending.current||!!submitPending.current}
      onChange={e=>update("budget","startAt",e.target.value)}/></label>
     <label style={field}>End Date *<input type="date" style={entry} value={draft.budget.endAt} disabled={busy||!editable||!!pending.current||!!submitPending.current}
      onChange={e=>update("budget","endAt",e.target.value)}/></label>
     {input("Goal / Target (₹) *",draft.budget.goal,v=>update("budget","goal",v),false,{placeholder:"e.g. 500000"})}
</div><h3>Team &amp; Assignment</h3>{select("Campaign leader",draft.team.coordinatorRef,choices?.coordinators??[],
      v=>update("team","coordinatorRef",v),"Use current signed-in Foundation operator")}
     {select("Current approved volunteer (optional)",draft.team.volunteerRef,choices?.volunteers??[],
       v=>{setDraft(d=>({...d,team:{...d.team,volunteerRef:v,volunteerRefs:d.team.volunteerRefs.filter(x=>x!==v)}}));},"No volunteer assigned")}
     <div id="campaign-team-employees">{multi("Add Employees",draft.team.employeeRefs,choices?.employees??[],v=>update("team","employeeRefs",v))}</div>
     <div id="campaign-team-members">{multi("Add Members",draft.team.memberRefs,choices?.members??[],v=>update("team","memberRefs",v))}</div>
     <div id="campaign-team-volunteers">{multi("Add Volunteers",draft.team.volunteerRefs,(choices?.volunteers??[]).filter(x=>x.value!==draft.team.volunteerRef),v=>update("team","volunteerRefs",v))}</div>
     <p>Only eligible people in the selected branch can be assigned.</p></div><div className={styles.formFooter}><button type="button" disabled={busy||!!pending.current||!!submitPending.current} onClick={()=>goStep(1)}>← Previous</button><button type="button" data-next="true" disabled={busy||!!pending.current||!!submitPending.current} onClick={()=>goStep(3)}>Next →</button></div></section>
    <section id="campaign-stage-4" className={styles.formPanel} aria-label="Budget & Targets"><header className={styles.sectionHeading}><span>4</span><div><h3>Budget & Targets</h3><p>Review the financial goal and beneficiary target</p></div></header><div className={styles.formGrid}>

     <div className={styles.budgetSummary}><div><small>Goal / Target</small><strong>{draft.budget.goal?"₹"+draft.budget.goal:"—"}</strong></div><div><small>Target Beneficiaries</small><strong>{draft.project.plannedBeneficiaries??"—"}</strong></div><div><small>Duration</small><strong>{draft.budget.startAt&&draft.budget.endAt&&draft.budget.startAt<=draft.budget.endAt?Math.round((Date.parse(draft.budget.endAt)-Date.parse(draft.budget.startAt))/86400000)+1+" days":"—"}</strong></div></div>
     {input("Expected cost (INR, planned)",draft.budget.expectedCost,v=>update("budget","expectedCost",v))}

     <p>Goal and expected cost are estimates—not finance budget approval, donations received or available funds.</p>
    </div><div className={styles.formFooter}><button type="button" disabled={busy||!!pending.current||!!submitPending.current} onClick={()=>goStep(2)}>← Previous</button><button type="button" data-next="true" disabled={busy||!!pending.current||!!submitPending.current} onClick={()=>goStep(4)}>Next →</button></div></section>
    <section id="campaign-stage-5" className={styles.formPanel} aria-label="Documents & Media"><header className={styles.sectionHeading}><span>5</span><div><h3>Documents & Media</h3><p>Upload a hero banner and supporting documents</p></div></header><div className={styles.formGrid}>
     {selected?<><CampaignBannerPanel key={selected.ref+"-hero"} campaignRef={selected.ref} kind="BANNER" version={selected.version} canUpload={editable&&!busy&&!pending.current&&!submitPending.current} currentFileRef={draft.media.fileRef} onVerified={ref=>update("media","fileRef",ref||null)}/>
      <CampaignSupportingDocumentsPanel key={selected.ref+"-documents"} campaignRef={selected.ref} version={selected.version} canUpload={editable&&!busy&&!pending.current&&!submitPending.current} refs={draft.media.supportingFileRefs} onChange={refs=>update("media","supportingFileRefs",refs)}/></>:<><div><label className={styles.uploadLabel}>Hero Banner (Optional)</label><button type="button" className={styles.uploadPlaceholder} disabled={!editable||busy||!!submitPending.current||draft.basic.title.trim().length<2} onClick={()=>void save()}><ImageIcon size={23}/><strong>Choose image</strong><small>PNG, JPG or WEBP up to 5 MB</small><small>Save draft to enable secure upload</small></button></div><div className={styles.supportingPlaceholder}><label className={styles.uploadLabel}>Supporting Documents</label><button type="button" className={styles.inlineLink} disabled={!editable||busy||!!submitPending.current||draft.basic.title.trim().length<2} onClick={()=>void save()}><Upload size={13}/> Upload</button><p>No documents added yet.</p></div></>}
     {input("Image description (optional)",draft.media.alt,v=>update("media","alt",v))}
    </div><div className={styles.formFooter}><button type="button" disabled={busy||!!pending.current||!!submitPending.current} onClick={()=>goStep(3)}>← Previous</button>{editable&&<button type="submit" disabled={busy||!!submitPending.current||draft.basic.title.trim().length<2}>{busy?"Confirming draft…":pending.current?"Retry original save":"Save as Draft"}</button>}<button type="button" data-next="true" disabled={busy||!!pending.current||!!submitPending.current} onClick={()=>goStep(5)}>Next →</button></div></section>
    <section id="campaign-stage-6" className={styles.formPanel} aria-label="Review & Submit"><header className={styles.sectionHeading}><span>6</span><div><h3>Review & Submit</h3><p>Check the details, save as a draft or submit for verification</p></div></header><div className={styles.formGrid}>
     <dl className={styles.campaignReviewGrid}>{[
      ["Title",draft.basic.title],["Type","General"],["Project",choices?.projects.find(x=>x.value===draft.project.projectRef)?.label??""],["Category",draft.project.category],["Location",draft.project.location],["Duration",draft.budget.startAt&&draft.budget.endAt?draft.budget.startAt+" – "+draft.budget.endAt:""],["Goal / Target",draft.budget.goal?"₹"+draft.budget.goal:""],["Target Beneficiaries",draft.project.plannedBeneficiaries??""],["Leader",choices?.coordinators.find(x=>x.value===draft.team.coordinatorRef)?.label??""],["Team",draft.team.employeeRefs.length+" employees, "+draft.team.memberRefs.length+" members, "+(draft.team.volunteerRefs.length+(draft.team.volunteerRef?1:0))+" volunteers"],["Documents",draft.media.supportingFileRefs.length+" attached"]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value===""?"—":value}</dd></div>)}</dl>
     <p>After verification, select Publish Live from All Campaigns.</p>
     {canManage&&<button type="button" disabled={busy||!!pending.current||!selected||
      selected.status!=="DRAFT"||hasUnsavedChanges}
       onClick={()=>void submitForReview()}>
       <Send size={14}/>{submitPending.current?"Retry original verification request":"Submit for Verification"}
      </button>}
     {hasUnsavedChanges&&selected&&<p>Save changes as a draft first to pin the exact revision.</p>}
    </div><div className={styles.formFooter}><button type="button" disabled={busy||!!pending.current||!!submitPending.current} onClick={()=>goStep(4)}>← Previous</button>{editable&&<button type="submit" disabled={busy||!!submitPending.current||draft.basic.title.trim().length<2}><Save size={14}/>{busy?"Confirming draft…":pending.current?"Retry original save":"Save as Draft"}</button>}</div></section>
    </form>
    <aside className={styles.wizardAside} aria-label="Campaign preview and actions">
     <section className={styles.wizardSideCard}>
      <h3>Campaign Preview</h3>
      <div className={styles.previewCard}><div className={styles.previewIdentity}><div className={styles.previewThumb}>{selected&&(draft.media.coverRef||draft.media.fileRef)?<img src={"/api/campaign-media/files/"+(draft.media.coverRef||draft.media.fileRef)} alt={draft.media.alt||draft.basic.title||"Campaign preview"} style={{width:"100%",height:"100%",objectFit:"cover"}}/>:<ImageIcon size={24}/>}</div><div><strong>{draft.basic.title||"Campaign Title"}</strong>{draft.basic.organizer&&<p>{draft.basic.organizer}</p>}<p>{draft.basic.summary||"Short description will appear here..."}</p></div></div>
      <p><CalendarDays size={13}/> {draft.budget.startAt&&draft.budget.endAt?draft.budget.startAt+" – "+draft.budget.endAt:"Dates not set"}</p>
      <p><MapPin size={13}/> {draft.project.location||"Location not set"}</p>
      <p><Users size={13}/> Target: {draft.project.plannedBeneficiaries??0} beneficiaries</p></div>
     </section>
     <section className={styles.wizardSideCard}><h3>Quick Actions</h3>
      <div className={styles.wizardQuick}>
       <button type="button" disabled={busy||!!pending.current||!!submitPending.current||!editable} onClick={()=>teamAction("campaign-team-employees")}><UserPlus size={14}/> Add Employees</button>
       <button type="button" disabled={busy||!!pending.current||!!submitPending.current||!editable} onClick={()=>teamAction("campaign-team-members")}><UserPlus size={14}/> Add Members</button>
       <button type="button" disabled={busy||!!pending.current||!!submitPending.current||!editable} onClick={()=>teamAction("campaign-team-volunteers")}><UserPlus size={14}/> Add Volunteers</button>
       <button type="button" disabled={busy||!!pending.current||!!submitPending.current||!editable} onClick={()=>teamAction("campaign-team-employees")}><Users size={14}/> Assign Employees</button>
       <button type="button" disabled={busy||!!pending.current||!!submitPending.current} onClick={()=>goStep(2)}><Users size={14}/> Manage Team</button>
       <button type="button" disabled={busy||!!pending.current||!!submitPending.current} onClick={()=>goStep(4)}><Upload size={14}/> Upload Documents</button>
       <button type="button" disabled={busy||!!pending.current||!!submitPending.current||!editable} onClick={()=>goStep(0)}><Pencil size={14}/> Edit Campaign</button>
       <button type="button" disabled={busy||!!pending.current||!!submitPending.current} onClick={()=>{if(!hasUnsavedChanges||window.confirm("Discard unsaved campaign changes?")){if(initialCreate)window.location.assign("/admin/campaigns");else reset();}}}><XCircle size={14}/> Close Form</button>
      </div>
     </section>
     <section className={styles.note}>
      <strong>Important Note</strong>
      <p>Saving a draft does not publish the campaign or collect donations. Submitting requires a separate independent approval.</p>
     </section>
    </aside>
    <aside className={styles.wizardAside} aria-label="Wizard overview">
     <section className={styles.wizardSideCard}>
      <h3>Steps Overview</h3>
      {steps.map((name,i)=><button type="button" key={name} className={styles.miniStep+(step===i?" "+styles.miniActive:"")} disabled={busy||!!pending.current||!!submitPending.current} onClick={()=>goStep(i)}>
        <strong>{i+1}</strong><span>{name}<small className={styles.stepDescription}>{["Campaign information","Select project and type","Add employees, members & volunteers","Set financial details","Upload documents","Final check and submit"][i]}</small></span></button>)}
     </section>
     <section className={styles.wizardSideCard}><h3><Users size={15}/> Team Summary</h3>
      <div className={styles.teamSummary}>{[{label:"Employees",count:draft.team.employeeRefs.length},{label:"Members",count:draft.team.memberRefs.length},{label:"Volunteers",count:draft.team.volunteerRefs.length+(draft.team.volunteerRef?1:0)}].map(x=><div key={x.label}><span><Users size={16}/></span><div><small>{x.label}</small><strong>{x.count}</strong></div></div>)}</div>
     </section>
     <section className={styles.wizardSideCard}><h3><Headphones size={15}/> Need Help?</h3>
      <p>Complete the six steps and submit for verification. <a href="/contact" target="_blank" rel="noreferrer">Contact Support</a> if you need assistance.</p>
     </section>
    </aside>
   </div>
  </>}
 </section>;
}
