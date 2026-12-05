"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {ExternalLink,FileText,Info} from "lucide-react";
import {CenterPhotoUploader} from "./center-photo-uploader";
type Content={description:string;services:string[];facilities:string[];
 hoursNote:string;publicEmail:string;faqs:{question:string;answer:string}[];media:string[]};
type Snapshot={centerRef:string;version:number;state:string;content:Content;
 reviewCaseRef:string|null;reviewStatus:string|null;
 approvedPresentationPublished:boolean;publicSlug:string|null};
const EMPTY:Content={description:"",services:[],facilities:[],
 hoursNote:"",publicEmail:"",faqs:[],media:[]};
async function api<T>(ref:string,init?:RequestInit):Promise<T>{
 const r=await fetch("/api/health-network/my-centers/"+encodeURIComponent(ref)+"/content",{
  ...init,cache:"no-store",credentials:"same-origin"});
 const body:unknown=await r.json().catch(()=>null);
 if(!r.ok)throw Error(body&&typeof body==="object"&&"message" in body&&
  typeof body.message==="string"?body.message:
  "The center content version could not be confirmed.");
 return body as T;
}
const lines=(value:string,limit:number)=>value.split("\n").map(s=>s.trim())
 .filter(Boolean).slice(0,limit);
export function CenterContentEditor({centerRef}:{centerRef:string}){
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
 const [content,setContent]=useState<Content>(EMPTY);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const [notice,setNotice]=useState(""),[uncertain,setUncertain]=useState(false);
 const key=useRef(""),submitKey=useRef(""),epoch=useRef(0);
 const load=useCallback(async()=>{
  const n=++epoch.current;setError("");
  try{
   const data=await api<Snapshot>(centerRef);
   if(n!==epoch.current)return;
   setSnapshot(data);setContent(data.content);key.current="";
   setUncertain(false);
  }catch(e){if(n===epoch.current)setError(
   e instanceof Error?e.message:"Current content could not be checked.");}
 },[centerRef]);
 useEffect(()=>{void load();return()=>{epoch.current++};},[load]);
 const change=(patch:Partial<Content>)=>{key.current="";submitKey.current="";setContent(s=>({...s,...patch}));};
 const dirty=!!snapshot&&JSON.stringify(content)!==JSON.stringify(snapshot.content);

 async function save(){
  if(!snapshot||busy||uncertain||snapshot.state==="SUBMITTED")return;
  if(!key.current)key.current=crypto.randomUUID();
  setBusy(true);setError("");setNotice("");
  try{
   const result=await api<{version:number;message:string}>(centerRef,{
    method:"PATCH",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({requestKey:key.current,
     expectedVersion:snapshot.version,content})
   });
   await load();setNotice(result.message);
  }catch(e){setUncertain(true);setError(e instanceof Error?e.message:
    "This save may already exist. Check the original version before retrying.");}
  finally{setBusy(false);}
 }
 async function submit(){
  if(!snapshot||busy||uncertain||dirty||
    !["DRAFT","RETURNED"].includes(snapshot.state))return;
  if(!submitKey.current)submitKey.current=crypto.randomUUID();
  setBusy(true);setError("");setNotice("");
  try{
   const response=await fetch(
    "/api/health-network/my-centers/"+encodeURIComponent(centerRef)+"/content/submit",{
    method:"POST",cache:"no-store",credentials:"same-origin",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({requestKey:submitKey.current,expectedVersion:snapshot.version})
   });
   const data:unknown=await response.json().catch(()=>null);
   if(!response.ok)throw Error(data&&typeof data==="object"&&"message" in data&&
    typeof data.message==="string"?data.message:
    "The center content review could not be confirmed.");
   submitKey.current="";await load();
   setNotice("Your frozen center presentation was submitted for independent Foundation approval.");
  }catch(e){setUncertain(true);setError(e instanceof Error?e.message:
    "Review submission uncertain. Refresh the original center before retrying.");}
  finally{setBusy(false);}
 }
 async function reopen(){
  if(!snapshot?.reviewCaseRef||busy||uncertain)return;
  setBusy(true);setError("");setNotice("");
  try{
   const r=await fetch("/api/health-network/my-centers/"+
    encodeURIComponent(centerRef)+"/content/reviews/"+
    encodeURIComponent(snapshot.reviewCaseRef)+"/reopen",{
    method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},
    body:"{}"
   });
   if(!r.ok)throw Error("The returned content could not be reopened. Recheck the review status.");
   await load();
   setNotice("The submitted content is back in your private draft for correction.");
  }catch(e){setError(e instanceof Error?e.message:"Reopen outcome uncertain.");}
  finally{setBusy(false);}
 }
 return <section className="cg14-settlement-card" aria-labelledby="center-presentation-heading">
  <div className="cg14-settlement-head">
    <div className="cg14-settlement-title">
      <div className="cg14-settlement-title-icon" aria-hidden="true">
        <FileText size={18} strokeWidth={2}/>
      </div>
      <h3 id="center-presentation-heading">My center presentation</h3>
    </div>
    {snapshot&&<span className={snapshot.approvedPresentationPublished?"cg-hbadge cg-hbadge--verified":"cg-hbadge cg-hbadge--pending"}>
      {snapshot.state.replaceAll("_"," ")} · v{snapshot.version}
    </span>}
  </div>
  <div className="cg14-status-banner" style={{marginBottom:"14px"}}>
    <Info size={16} aria-hidden="true" style={{flexShrink:0}}/>
    <span>Describe services, facilities and center-specific FAQs. Drafts are private. No change affects verified licensing, doctor fees, appointments or support policy.</span>
  </div>
  {!!error&&<p role="alert" className="notice error">{error}</p>}
  {!!notice&&<p role="status" className="notice">{notice}</p>}
  {!snapshot?<button type="button" className="cg-hbtn-outline" onClick={()=>void load()}>Recheck current content</button>:<>
   <div style={{display:"flex",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",gap:"10px",marginBottom:"14px"}}>
    <span className="muted" style={{fontSize:"13px"}}>
      {snapshot.reviewStatus?"Original review: "+snapshot.reviewStatus.replaceAll("_"," ")+" · ":""}
      {snapshot.approvedPresentationPublished?
       "Independently approved presentation is currently public.":
       "No independently approved presentation is currently public."}
    </span>
    {snapshot.approvedPresentationPublished&&snapshot.publicSlug&&
     <a className="cg-hbtn-outline" href={"/healthcare/centers/"+encodeURIComponent(snapshot.publicSlug)}
       target="_blank" rel="noopener noreferrer">
       <ExternalLink size={14} aria-hidden="true"/> Preview current published center page</a>}
   </div>
   <div className="cg14-form-grid-3">
    <label className="cg14-field">Center description
     <textarea value={content.description} rows={4} maxLength={1600}
      placeholder="Describe your clinic, care focus, and patient support"
      disabled={busy||snapshot.state==="SUBMITTED"}
      onChange={e=>change({description:e.target.value})}/></label>
    <label className="cg14-field">Services offered (one per line, max 20)
     <textarea value={content.services.join("\n")} rows={4} maxLength={2100}
      placeholder={"General OPD\nPreventive Checkup"}
      disabled={busy||snapshot.state==="SUBMITTED"}
      onChange={e=>change({services:lines(e.target.value,20)})}/></label>
    <label className="cg14-field">Available facilities (one per line, max 20)
     <textarea value={content.facilities.join("\n")} rows={4} maxLength={2100}
      placeholder={"Wheelchair Access\nPharmacy Counter"}
      disabled={busy||snapshot.state==="SUBMITTED"}
      onChange={e=>change({facilities:lines(e.target.value,20)})}/></label>
   </div>
   <div className="cg14-form-grid-2" style={{marginTop:"12px"}}>
    <label className="cg14-field">Working hours note (subject to Foundation verification)
     <textarea value={content.hoursNote} rows={2} maxLength={320}
      placeholder="Mon–Sat 9:00 AM – 6:00 PM"
      disabled={busy||snapshot.state==="SUBMITTED"}
      onChange={e=>change({hoursNote:e.target.value})}/></label>
    <label className="cg14-field">Public email address (optional)
     <input type="email" value={content.publicEmail} maxLength={180}
      placeholder="clinic@example.com"
      disabled={busy||snapshot.state==="SUBMITTED"}
      onChange={e=>change({publicEmail:e.target.value})}/></label>
   </div>
   <div style={{marginTop:"14px"}}>
    <CenterPhotoUploader key={centerRef} centerRef={centerRef}
     version={snapshot.version} media={content.media??[]}
     disabled={busy||snapshot.state==="SUBMITTED"}
     onChange={media=>change({media})}/>
   </div>
   <div className="cg14-subbox" style={{marginTop:"14px"}}>
    <div className="cg14-subbox-head">
      <h4>Center-specific questions and answers</h4>
      <button type="button" className="cg-hbtn-outline" disabled={busy||snapshot.state==="SUBMITTED"||content.faqs.length>=15}
       onClick={()=>change({faqs:[...content.faqs,{question:"",answer:""}]})}>
       + Add question</button>
    </div>
    {content.faqs.length===0&&<p className="muted" style={{margin:0}}>No center FAQs added yet.</p>}
    {content.faqs.map((faq,i)=><div className="cg14-form-grid-3" style={{alignItems:"end",marginTop:"10px"}} key={i}>
     <label className="cg14-field">Question {i+1}
      <input value={faq.question} maxLength={160}
       disabled={busy||snapshot.state==="SUBMITTED"}
       onChange={e=>change({faqs:content.faqs.map((f,j)=>
        i===j?{...f,question:e.target.value}:f)})}/></label>
     <label className="cg14-field">Answer
      <textarea value={faq.answer} rows={2} maxLength={800}
       disabled={busy||snapshot.state==="SUBMITTED"}
       onChange={e=>change({faqs:content.faqs.map((f,j)=>
        i===j?{...f,answer:e.target.value}:f)})}/></label>
     <div className="toolbar">
      <button type="button" className="cg-hbtn-outline" disabled={busy||snapshot.state==="SUBMITTED"}
       onClick={()=>change({faqs:content.faqs.filter((_,j)=>i!==j)})}>
       Remove question</button>
     </div>
    </div>)}
   </div>
   <div className="toolbar" style={{flexWrap:"wrap",gap:"10px",marginTop:"14px"}}>
    <button type="button" disabled={busy||uncertain||snapshot.state==="SUBMITTED"}
     className="cg14-btn-green" onClick={()=>void save()}>{busy?"Saving…":"Save private draft"}</button>
    {["DRAFT","RETURNED"].includes(snapshot.state)&&
     <button type="button" className="cg14-btn-green" disabled={busy||uncertain||dirty||
      content.description.trim().length<20||content.services.length===0}
      onClick={()=>void submit()}>
      Submit saved version for Foundation approval</button>}
    {snapshot.state==="SUBMITTED"&&
      ["RETURNED","REJECTED"].includes(snapshot.reviewStatus??"")&&
      snapshot.reviewCaseRef&&<button type="button" className="cg-hbtn-outline" disabled={busy||uncertain}
       onClick={()=>void reopen()}>Reopen returned content for correction</button>}
    <button type="button" className="cg-hbtn-outline" disabled={busy} onClick={()=>void load()}>Reload saved version</button>
   </div>
   {dirty&&<p role="status" className="notice" style={{marginTop:"10px"}}>Save your latest description, photos and questions before submitting for Foundation approval.</p>}
   <p className="muted" style={{marginTop:"10px",marginBottom:0}}>Only an approved independent Foundation review can make a future version public.
    No photo is published without scanned media and verified publication rights.</p>
  </>}
 </section>;
}
