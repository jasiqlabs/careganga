"use client";
import {useEffect,useRef,useState} from "react";
type Project={ref:string;version:number};
type Event={caseNumber:string;projectVersion:number;status:string;action:string;at:string;actor:string};
type Review={status:string;caseRef:string|null;caseNumber:string|null;revision:number|null;canSubmit:boolean;canReview:boolean;history:Event[]};
type Command={path:string;body:Record<string,unknown>};
const label=(s:string)=>s.toLowerCase().replaceAll("_"," ").replace(/^./,c=>c.toUpperCase());
export function ProjectInternalReviewPanel({project}:{project:Project}){
 const path="projects/"+project.ref,[state,setState]=useState<Review|null>(null),[remarks,setRemarks]=useState(""),[password,setPassword]=useState(""),[epoch,refresh]=useState(0),[busy,setBusy]=useState(false),[pending,setPending]=useState(false),[error,setError]=useState("");
 const command=useRef<Command|null>(null),running=useRef(false);
 async function api<T>(p:string,body?:Record<string,unknown>):Promise<T>{
  const r=await fetch("/api/project-internal-review/"+p,{cache:"no-store",...(body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
  const v=await r.json().catch(()=>null);if(!r.ok||!v)throw Object.assign(Error(v?.message??"Project review unavailable."),{status:r.ok?503:r.status});return v as T;
 }
 useEffect(()=>{let live=true;setState(null);void api<Review>(path).then(v=>{if(live)setState(v);}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[path,project.version,epoch]);
 async function perform(next?:Command){if(running.current)return;const c=command.current??next;if(!c)return;command.current=c;running.current=true;setBusy(true);setError("");try{await api(c.path,c.body);command.current=null;setPending(false);setPassword("");setRemarks("");refresh(x=>x+1);}catch(e){const status=(e as {status?:number}).status;setError(e instanceof Error?e.message:"Review result unconfirmed.");if(!status||status>=500||status===408||status===429){setPending(true);}else{command.current=null;setPending(false);setPassword("");refresh(x=>x+1);}}finally{running.current=false;setBusy(false);}}
 const locked=busy||pending;
 return <section id="cg05-internal-review" className="cg05-approval-panel" style={{border:"1px solid var(--cg-border)",borderRadius:12,padding:16,display:"grid",gap:10}}><h3>Approval Workflow</h3><p>Internal project review · separate from publishing and project status.</p><strong role="status">{state?label(state.status):"Review not confirmed"}</strong>{state?.caseNumber&&<small>Case: {state.caseNumber}</small>}
 {state?.canSubmit&&<button className="cg05-forward-button" type="button" disabled={locked} onClick={()=>void perform({path:path+"/submit",body:{requestKey:crypto.randomUUID(),expectedVersion:project.version}})}>Forward for Approval</button>}
 {state?.canReview&&<fieldset disabled={locked} style={{display:"grid",gap:8}}><legend>Independent review</legend><label>Remarks<textarea maxLength={500} value={remarks} onChange={e=>setRemarks(e.target.value)}/></label><label>Current password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><div style={{display:"flex",gap:8,flexWrap:"wrap"}}>{(["APPROVE","RETURN","REJECT"] as const).map(a=><button type="button" key={a} disabled={password.length<8||a!=="APPROVE"&&remarks.trim().length<3} style={{background:a==="APPROVE"?"#059669":a==="RETURN"?"#d97706":"#dc2626",color:"#fff",padding:"8px 14px",border:0,borderRadius:8}} onClick={()=>void perform({path:"cases/"+state.caseRef+"/decide",body:{requestKey:crypto.randomUUID(),expectedRevision:state.revision,action:a,remarks,currentPassword:password}})}>{a==="RETURN"?"Send Back":label(a)}</button>)}</div></fieldset>}
 {state&&["RETURNED","REJECTED"].includes(state.status)&&<p>Edit and save the corrected project before submitting another revision.</p>}
 {state?.history.length?<details><summary>View approval history</summary>{state.history.map((e,i)=><p key={e.caseNumber+":"+e.at+":"+i}>{label(e.action)} · {e.actor} · {new Date(e.at).toLocaleString()} <small>({e.caseNumber}, revision {e.projectVersion})</small></p>)}</details>:<p>No approval steps yet.</p>}
 {error&&<p role="alert">{error}</p>}{pending&&<button type="button" disabled={busy} onClick={()=>void perform()}>Retry original request</button>}{!pending&&<button type="button" disabled={busy} onClick={()=>{setError("");refresh(x=>x+1);}}>Refresh approval</button>}</section>;
}
