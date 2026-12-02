"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {CenterSupportAttachments} from "./center-support-attachments";

type Case={caseRef:string;ticketNumber:string;subject:string;status:string;revision:number;updatedAt:string};
type Detail={caseRef:string;ticketNumber:string;subject:string;message:string;status:string;revision:number;
 replies:{message:string;createdAt:string}[]};
async function request<T>(path:string,init?:RequestInit):Promise<T>{
 const response=await fetch("/api/support/"+path,{...init,cache:"no-store",
  credentials:"same-origin"});
 const result:unknown=await response.json().catch(()=>null);
 if(!response.ok)throw Error(result&&typeof result==="object"&&"message" in result&&
  typeof result.message==="string"?result.message:
  "Your current support case could not be confirmed.");
 return result as T;
}
export function CenterSupportDesk({centerRef}:{centerRef:string}){
 const [items,setItems]=useState<Case[]>([]),[detail,setDetail]=useState<Detail|null>(null);
 const [subject,setSubject]=useState(""),[message,setMessage]=useState("");
 const [reply,setReply]=useState(""),[busy,setBusy]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const createKey=useRef(""),replyKey=useRef(""),epoch=useRef(0);
 const prefix="centers/"+encodeURIComponent(centerRef)+"/cases";
 const list=useCallback(async()=>{
  const seq=++epoch.current;
  try{
   const result=await request<{cases:Case[]}>(prefix);
   if(seq===epoch.current)setItems(result.cases);
  }catch(e){if(seq===epoch.current)setError(
   e instanceof Error?e.message:"Current center support unavailable");}
 },[prefix]);
 useEffect(()=>{setItems([]);setDetail(null);void list();
  return()=>{epoch.current++;};},[list]);
 async function open(ref:string){
  const seq=++epoch.current;setDetail(null);setError("");setNotice("");
  try{
   const result=await request<Detail>(prefix+"/"+encodeURIComponent(ref));
   if(seq===epoch.current){setDetail(result);replyKey.current="";}
  }catch(e){if(seq===epoch.current)setError(
   e instanceof Error?e.message:"This support case is unavailable.");}
 }
 async function create(){
  if(busy||subject.trim().length<5||message.trim().length<10)return;
  if(!createKey.current)createKey.current=crypto.randomUUID();
  setBusy(true);setError("");setNotice("");
  try{
   const result=await request<{caseRef:string;ticketNumber:string;replayed:boolean}>(prefix,{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({requestKey:createKey.current,subject:subject.trim(),
      message:message.trim()})
   });
   createKey.current="";setSubject("");setMessage("");
   await list();await open(result.caseRef);
   setNotice(result.replayed?`Recovered support ticket ${result.ticketNumber}.`:
    `Your support ticket ${result.ticketNumber} was submitted to the Foundation.`);
  }catch(e){setError(e instanceof Error?e.message:
   "The request outcome is uncertain. Refresh your original cases before creating another.");}
  finally{setBusy(false);}
 }
 async function submitReply(){
  if(busy||!detail||reply.trim().length<2)return;
  if(!replyKey.current)replyKey.current=crypto.randomUUID();
  setBusy(true);setError("");setNotice("");
  try{
   const saved=detail.caseRef;
   await request(prefix+"/"+encodeURIComponent(saved)+"/reply",{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({requestKey:replyKey.current,
      expectedRevision:detail.revision,message:reply.trim()})
   });
   replyKey.current="";setReply("");await open(saved);await list();
   setNotice("Your message was added to the original Foundation support case.");
  }catch(e){setError(e instanceof Error?e.message:
   "Reply outcome not confirmed. Recheck the case before retrying.");}
  finally{setBusy(false);}
 }
 return <div className="cg14-subbox" aria-labelledby="center-support-heading">
  <div className="cg14-subbox-head">
    <div>
      <h4 id="center-support-heading">Center support &amp; help</h4>
      <p className="muted">Ask CareGanga Foundation about this center. All messages stay in the
       Foundation helpdesk and are private to current authorized center staff.</p>
    </div>
  </div>
  {!!error&&<p role="alert" className="notice error">{error}</p>}
  {!!notice&&<p role="status" className="notice">{notice}</p>}
  <div className="cg14-form-grid-2">
   <label className="cg14-field">Request subject
    <input value={subject} onChange={e=>{setSubject(e.target.value);createKey.current="";}}
     maxLength={140} placeholder="What do you need help with?"/></label>
   <label className="cg14-field">Message
    <textarea value={message} onChange={e=>{setMessage(e.target.value);createKey.current="";}}
     maxLength={2000} rows={3} placeholder="Explain your question for the Foundation"/>
   </label>
  </div>
  <div className="toolbar" style={{gap:"10px",marginTop:"12px",marginBottom:"14px",flexWrap:"wrap"}}>
   <button type="button" className="cg14-btn-green" disabled={busy||subject.trim().length<5||message.trim().length<10}
    onClick={()=>void create()}>{busy?"Saving…":"Send support request"}</button>
   <button type="button" className="cg-hbtn-outline" disabled={busy} onClick={()=>{void list();if(detail)void open(detail.caseRef);}}>
    Recheck current support cases</button>
  </div>
  <h4 style={{marginBottom:"8px"}}>My center support cases</h4>
  {items.length===0&&<p className="muted">No cases currently available to this center.</p>}
  <div className="toolbar" style={{flexWrap:"wrap",gap:"8px"}}>
   {items.map(item=><button type="button" key={item.caseRef}
    className={item.caseRef===detail?.caseRef?"cg14-btn-green":"cg-hbtn-outline"}
    aria-pressed={item.caseRef===detail?.caseRef}
    onClick={()=>void open(item.caseRef)}>{item.ticketNumber} · {item.subject} · {item.status}</button>)}
  </div>
  {detail&&<article className="cg14-subbox" style={{marginTop:"14px"}}>
   <div className="cg14-subbox-head">
     <div>
       <h4>{detail.subject}</h4>
       <span className="muted">Ticket number: <strong>{detail.ticketNumber}</strong></span>
     </div>
     <span className="cg-hbadge cg-hbadge--pending">{detail.status.replaceAll("_"," ")}</span>
   </div>
   <p>{detail.message}</p>
   <CenterSupportAttachments key={detail.caseRef} centerRef={centerRef}
    caseRef={detail.caseRef} caseRevision={detail.revision}
    closed={["CLOSED","RESOLVED"].includes(detail.status)}/>
   <h4 style={{marginTop:"12px"}}>Conversation</h4>
   {detail.replies.length===0&&<p className="muted">The Foundation has not yet replied.</p>}
   {detail.replies.map((item,i)=><p key={i}>{item.message}</p>)}
   {!["CLOSED","RESOLVED"].includes(detail.status)&&<div style={{marginTop:"10px"}}>
    <label className="cg14-field">Write a reply
     <textarea value={reply} onChange={e=>{setReply(e.target.value);replyKey.current="";}}
      rows={3} maxLength={2400}/></label>
    <div className="toolbar" style={{marginTop:"10px"}}>
      <button type="button" className="cg14-btn-green" disabled={busy||reply.trim().length<2}
       onClick={()=>void submitReply()}>{busy?"Saving…":"Save reply to this case"}</button>
    </div>
   </div>}
  </article>}
 </div>;
}
