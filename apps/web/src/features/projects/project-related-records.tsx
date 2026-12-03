"use client";
import {useEffect,useState} from "react";
import type {CG05TaskList,CG05ActivityList,CG05VisitList} from "@careganga/api-contracts";
type Kind="Tasks"|"Field Visits"|"Activities"|"Beneficiaries";
type Result={count:number;rows:{ref:string;title:string;status:string}[];hasMore:boolean};
type Beneficiaries={summary:{total:number};items:{ref:string;reference:string;name:string;verification:string}[];hasMore:boolean};
const sources=[{kind:"Tasks",permission:"projects.tasks.view",path:"/api/project-tasks",href:"/admin/tasks"},{kind:"Field Visits",permission:"projects.visits.view",path:"/api/field-visits",href:"/admin/field-visits"},{kind:"Activities",permission:"projects.activities.view",path:"/api/activities",href:"/admin/activities"},{kind:"Beneficiaries",permission:"beneficiaries.view",path:"/api/beneficiaries",href:"/admin/beneficiaries"}] as const;
const nice=(x:string)=>x.toLowerCase().replaceAll("_"," ").replace(/^./,s=>s.toUpperCase());
function normalize(kind:Kind,v:unknown):Result{
 if(kind==="Tasks"){const x=v as CG05TaskList;return {count:x.counts.total,rows:x.items.map(t=>({ref:t.ref,title:t.title,status:t.status})),hasMore:x.hasMore};}
 if(kind==="Field Visits"){const x=v as CG05VisitList;return {count:x.total,rows:x.items.map(t=>({ref:t.ref,title:t.code+" · "+t.visitType,status:t.status})),hasMore:x.hasMore};}
 if(kind==="Activities"){const x=v as CG05ActivityList;return {count:x.counts.total,rows:x.items.map(t=>({ref:t.ref,title:t.title,status:t.status})),hasMore:x.hasMore};}
 const x=v as Beneficiaries;return {count:x.summary.total,rows:x.items.map(t=>({ref:t.ref,title:t.reference+" · "+t.name,status:t.verification})),hasMore:x.hasMore};
}
export function ProjectRelatedRecords({projectRef,actions,requested}:{projectRef:string;actions:string[];requested?:{kind:Kind;sequence:number}|null}){
 const available=sources.filter(s=>actions.includes(s.permission));
 const [selected,setSelected]=useState<Kind|null>(null),[result,setResult]=useState<Result|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState(""),[revision,setRevision]=useState(0);
 useEffect(()=>{if(requested&&sources.some(s=>s.kind===requested.kind&&actions.includes(s.permission))){setResult(null);setError("");setSelected(requested.kind);setRevision(v=>v+1);}},[requested,actions]);
 const current=available.find(s=>s.kind===selected);
 useEffect(()=>{setResult(null);setError("");if(!current){setLoading(false);return;}const ac=new AbortController();setLoading(true);const q=new URLSearchParams({projectRef});void fetch(current.path+"?"+q,{cache:"no-store",signal:ac.signal}).then(async r=>{if(!r.ok)throw Error("Current related records unavailable.");return normalize(current.kind,await r.json());}).then(v=>{if(!ac.signal.aborted)setResult(v);}).catch(()=>{if(!ac.signal.aborted)setError("Current related records unavailable.");}).finally(()=>{if(!ac.signal.aborted)setLoading(false);});return()=>ac.abort();},[current,projectRef,revision]);
 if(!available.length)return null;
 return <section id="cg05-related" style={{background:"var(--cg-surface,#fff)",border:"1px solid var(--cg-border)",borderRadius:12,padding:16,minWidth:0}}><h3>Related Operations</h3><div className="cg05-tabs" role="group" aria-label="Project related records">{available.map(s=><button type="button" key={s.kind} className="cg05-tab" aria-pressed={selected===s.kind} onClick={()=>{setResult(null);setError("");setSelected(s.kind);setRevision(v=>v+1);}}>{s.kind}</button>)}</div>{!current?<p>Select a section to view current records for this project.</p>:<><div style={{display:"flex",justifyContent:"space-between",gap:10,flexWrap:"wrap",marginTop:12}}><strong>{current.kind}{result?" ("+result.count+")":""}</strong><a href={current.href}>Open {current.kind} module</a></div>{loading?<p role="status">Loading related records…</p>:error?<p role="alert">{error} <button type="button" onClick={()=>setRevision(v=>v+1)}>Retry</button></p>:result&&!result.rows.length?<p>No permitted related records.</p>:result?<><div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",textAlign:"left"}}><thead><tr><th>Record</th><th>Status</th><th>Action</th></tr></thead><tbody>{result.rows.map(r=><tr key={r.ref}><td>{r.title}</td><td>{nice(r.status)}</td><td><a className="cg-record-view-link" href={current.href+"/"+encodeURIComponent(r.ref)}>View</a></td></tr>)}</tbody></table></div>{result.hasMore&&<p>More records are available in the full module.</p>}</>:null}</>}</section>;
}
