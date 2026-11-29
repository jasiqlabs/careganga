"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {hrLetterBlocks,appendLetterBlock,updateLetterBlock,hrCardVisibleFields,setHrCardField,hrCardFields,type HrLetterKind} from "../../../../../packages/design-tokens/src/hr-letter-format";
import {hrRegisterTabs,hrRegisterCards,hrRegisterMonth,hrRegisterMatches,hrRegisterDatesValid,hrDateValid,hrRegisterDefaults,hrRegisterQuery,readHrRegisterSummary,hrRegisterServerCards,hrBusinessDocumentNo,hrRegisterCsv,type HrRegisterFilters,type HrRegisterSummary} from "../../../../../packages/design-tokens/src/hr-document-register";
import {HrDocumentRegisterView} from "./hr-document-register-view";
import {validHrDocumentDetail,hrDetailDate,hrHistoryLabel,type HrDocumentDetailFields,type HrDocumentDispatchEntry} from "../../../../../packages/design-tokens/src/hr-document-detail";
import {HrDocumentDetailCards,HrDocumentDetailDrawer} from "./hr-document-detail-view";
import {emptyHrLetterDetails,hrLetterDetailsValid,hrFinancialYear,hrLetterFacts,type HrLetterDetails,type HrLetterDetailsSnapshot} from "../../../../../packages/design-tokens/src/hr-letter-details";
import "./hr-letter-create.css";
import {HrCardPreview} from "./hr-card-preview";
type Mode="own"|"manage"|"review";
type Template={templateId:string;kind:string;version:number;title:string;body:string;assetsReady:boolean;signatoryName?:string|null};
type Subject={reference:string;label:string;designation:string;branch:string;department?:string|null;hireDate?:string;lastWorkingDate?:string|null};
type Snapshot={recipient:string;designation:string;branch:string;department?:string|null;hireDate:string;issueDate:string;expiryDate?:string|null;lastWorkingDate?:string|null;templateVersion:number;letterBody?:string;letterDetails?:HrLetterDetailsSnapshot};
type DocumentStatus={documentRef:string;status:string;issueRevision:number;canDownload:boolean;canRetry:boolean;receiptStatus:string;canDownloadReceipt?:boolean;dispatch:HrDocumentDispatchEntry[];issuedAt?:string|null};
type Row=HrDocumentDetailFields&{reference:string;caseRef?:string;kind:string;status:string;revision:number;recipient?:string;snapshot?:Snapshot;document?:DocumentStatus|null;canSubmit?:boolean;canReview?:boolean};
const historyKinds=[{value:"ALL",label:"All documents"},{value:"LETTERS",label:"Letters & memos"},{value:"EMPLOYEE_ID",label:"Employee ID cards"}];
const inKind=(row:Row,k:string)=>k==="ALL"||(k==="LETTERS"?row.kind!=="EMPLOYEE_ID":row.kind===k);
const kinds=["APPOINTMENT","OFFER","JOINING","EXPERIENCE","RELIEVING","MEMO","EMPLOYEE_ID"];
const title=(s:string)=>({EMPLOYEE_ID:"Employee ID card",SENT_TO_PROVIDER:"Accepted by provider, delivery pending",IN_APP:"Available in app",RECEIVED_COPY_VERIFIED:"Received copy scan-verified",UNKNOWN_PROVIDER:"Provider outcome uncertain"} as Record<string,string>)[s]??s.toLowerCase().replaceAll("_"," ").replace(/\b\w/g,c=>c.toUpperCase());
const known=(e:unknown)=>!!e&&typeof e==="object"&&"status" in e&&typeof e.status==="number"&&e.status>=400&&e.status<500;
type Command={path:string;body:Record<string,unknown>;proof:boolean;afterDraft?:"submit"|"preview"};

const panel={border:"1px solid var(--cg-border)",borderRadius:14,padding:16,background:"#fff",display:"grid",gap:10} as const;
const field={width:"100%",border:"1px solid var(--cg-border)",borderRadius:8,padding:10,boxSizing:"border-box"} as const;
async function api<T>(path:string,body?:object):Promise<T>{
 const r=await fetch("/api/hr/"+path,{cache:"no-store",credentials:"same-origin",...(body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
 const v=await r.json().catch(()=>null);if(!r.ok)throw Object.assign(new Error(typeof v?.message==="string"?v.message:"Document unavailable"),{status:r.status});if(!v||typeof v!=="object")throw Error("Original result unconfirmed");return v as T;
}
function Select({label,value,options,onChange,disabled=false}:{label:string;value:string;options:{value:string;label:string}[];onChange:(v:string)=>void;disabled?:boolean}){return <label>{label}<select style={field} value={value} disabled={disabled} onChange={e=>onChange(e.target.value)}>{options.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select></label>;}
const formatOptions=[{"key":"paragraph","label":"Text"},{"key":"heading","label":"Heading"},{"key":"bullet","label":"Bullet"},{"key":"numbered","label":"Numbered list"},{"key":"center","label":"Centered"},{"key":"underline","label":"Underlined"}] as const;
const cardLabels={designation:"Designation",branch:"Branch",issueDate:"Issue date"};
function LetterBodyPreview({value}:{value:string}){
 let number=0;
 return <div style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{hrLetterBlocks(value).map((b,i)=>{if(b.kind==="numbered")number++;else number=0;return <p key={i} style={{margin:"4px 0",minHeight:b.text?undefined:12,fontSize:b.kind==="heading"?16:13,fontWeight:b.kind==="heading"?700:400,color:b.kind==="heading"?"var(--cg-accent)":"inherit",paddingLeft:b.kind==="bullet"||b.kind==="numbered"?16:0,textAlign:b.kind==="center"?"center":"left",textDecoration:b.kind==="underline"?"underline":"none"}}>{b.kind==="bullet"?"• ":b.kind==="numbered"?number+". ":""}{b.text}</p>})}</div>;
}
function LetterEditor({value,onChange,disabled}:{value:string;onChange:(v:string)=>void;disabled:boolean}){
 const [structured,setStructured]=useState(true);
 return <div style={{display:"grid",gap:8}}><div style={{display:"flex",gap:8,alignItems:"center"}}><strong>Letter body and terms</strong><button type="button" disabled={disabled} onClick={()=>setStructured(v=>!v)}>{structured?"Edit source text":"Edit formatted blocks"}</button></div>
 {structured?<div style={{display:"grid",gap:8}}>{hrLetterBlocks(value).map((b,i)=><div key={i} style={{border:"1px solid var(--cg-border)",padding:8,borderRadius:8,display:"grid",gap:5}}><label>Format <select disabled={disabled} value={b.kind} onChange={e=>onChange(updateLetterBlock(value,i,e.target.value as HrLetterKind,b.text))}>{formatOptions.map(f=><option key={f.key} value={f.key}>{f.label}</option>)}</select></label><input aria-label={"Letter block "+(i+1)} disabled={disabled} value={b.text} onChange={e=>onChange(updateLetterBlock(value,i,b.kind,e.target.value))} style={{...field,fontWeight:b.kind==="heading"?700:400,textAlign:b.kind==="center"?"center":"left",textDecoration:b.kind==="underline"?"underline":"none"}}/></div>)}
 <div style={{display:"flex",flexWrap:"wrap",gap:6}}>{formatOptions.map(f=><button key={f.key} type="button" disabled={disabled} onClick={()=>onChange(appendLetterBlock(value,f.key))}>Add {f.label.toLowerCase()}</button>)}</div></div>:<textarea aria-label="Letter body source text" rows={7} maxLength={1200} style={field} disabled={disabled} value={value} onChange={e=>onChange(e.target.value)}/>}
 <small>{value.length}/1200 characters · approved formatting is identical in the protected PDF.</small></div>;
}
function ReceiptUpload({id,onVerified,disabled,assetType,onClear,staff=false}:{id?:string;onVerified:(fileRef?:string)=>void;disabled:boolean;assetType?:"SIGNATURE"|"SEAL";onClear?:()=>void;staff?:boolean}){
 const [file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const original=useRef<{key:string;hash:string;upload?:string}|null>(null);
 const upload=async()=>{
  if(!file||busy||disabled)return;
  if(!(assetType?["image/jpeg","image/png"]:["application/pdf","image/jpeg","image/png"]).includes(file.type)||file.size<1||file.size>(assetType?2097152:10485760)){setMessage(assetType?"Choose a JPEG or PNG under 2 MB.":"Choose a PDF, JPEG or PNG under 10 MB.");return;}
  setBusy(true);setMessage("");
  try{
   const bytes=await file.arrayBuffer(),digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
   const cmd:{key:string;hash:string;upload?:string}=original.current?.hash===digest?original.current:{key:crypto.randomUUID(),hash:digest};original.current=cmd;
   const path=assetType?"document-templates/assets":(staff?"issued-documents/":"me/documents/")+id+"/receipt-uploads";
   if(cmd.upload){const status=await api<{cleanVerified:boolean;fileRef?:string}>(path+"/"+cmd.upload);if(status.cleanVerified&&(!assetType||status.fileRef)){onVerified(status.fileRef);setMessage("Secure file scan verified.");return;}
    const oldState=(status as {status?:string}).status;
    if(oldState==="REJECTED"||oldState==="EXPIRED"){original.current=null;setMessage("The previous secure file request ended. Choose the file again.");return;}
    const recovered=await api<{cleanVerified:boolean;fileRef?:string;status?:string}>(path+"/"+cmd.upload+"/confirm",{});
    if(recovered.cleanVerified&&(!assetType||recovered.fileRef)){onVerified(recovered.fileRef);setMessage("Secure file scan verified.");return;}
    if(recovered.status==="EXPIRED_OR_REJECTED"||recovered.status==="REJECTED"){original.current=null;setMessage("The previous secure file request ended. Choose the file again.");return;}
   }
   const grant=await api<{uploadRef:string;status:string;cleanVerified:boolean;fileRef?:string;uploadUrl?:string;uploadHeaders?:Record<string,string>}>(path,{requestKey:cmd.key,mime:file.type,sizeBytes:file.size,sha256:digest,...(assetType?{assetType}:{})});
   cmd.upload=grant.uploadRef;if(grant.cleanVerified&&(!assetType||grant.fileRef)){onVerified(grant.fileRef);setMessage("Secure file scan verified.");return;}
   if(grant.status!=="UPLOAD_READY"||!grant.uploadUrl||!grant.uploadHeaders||!grant.uploadUrl.startsWith("https://"))throw Error("Secure upload unavailable. No copy was accepted.");
   const sent=await fetch(grant.uploadUrl,{method:"PUT",body:bytes,headers:grant.uploadHeaders,credentials:"omit",cache:"no-store"});
   const checked=await api<{cleanVerified:boolean;fileRef?:string}>(path+"/"+cmd.upload+"/confirm",{});if(!checked.cleanVerified)throw Error(!sent.ok?"Transfer unconfirmed. Retry the same file.":"The original scan has not verified the received copy.");
   if(assetType&&!checked.fileRef)throw Error("Original asset reference was not confirmed.");onVerified(checked.fileRef);setMessage("Secure file scan verified.");
  }catch(e){setMessage(e&&typeof e==="object"&&"status" in e&&e.status===401?"Sign in again.":e&&typeof e==="object"&&"status" in e&&e.status===403?"Your current document permission does not allow this file.":"Secure file outcome unconfirmed. Retry the same selected file or refresh.");}finally{setBusy(false);}
 };
 return <div style={panel}><label>{assetType?title(assetType)+" image":"Upload signed received copy"}<input type="file" accept={assetType?"image/jpeg,image/png":"application/pdf,image/jpeg,image/png"} disabled={busy||disabled} onChange={e=>{setFile(e.target.files?.[0]??null);original.current=null;onClear?.();setMessage("");}}/></label>
 <button disabled={!file||busy||disabled} onClick={()=>void upload()}>{busy?"Checking private file…":assetType?"Upload and verify "+title(assetType):"Upload and verify received copy"}</button>{message&&<p role="alert">{message}</p>}</div>;
}
export function HrDocuments({mode,canIssue=false,canApproveTemplate=false,canRevoke=false,family="ALL",initialWorkspace="register",fixedKind}:{mode:Mode;canIssue?:boolean;canApproveTemplate?:boolean;canRevoke?:boolean;family?:"ALL"|"LETTERS"|"EMPLOYEE_ID";initialWorkspace?:"register"|"create";fixedKind?:"APPOINTMENT"|"OFFER"|"JOINING"|"EXPERIENCE"|"RELIEVING"}){

 const route=mode==="own"?"me/documents":mode==="manage"?"document-requests":"document-reviews";
 const [workspace,setWorkspace]=useState<"register"|"create"|"template">(mode==="manage"?initialWorkspace:"register"),[historyKind,setHistoryKind]=useState<string>(family);
 const [rows,setRows]=useState<Row[]>([]),[templates,setTemplates]=useState<Template[]>([]),[people,setPeople]=useState<Subject[]>([]);
 const [kind,setKind]=useState<string>(fixedKind??(family==="EMPLOYEE_ID"?"EMPLOYEE_ID":"APPOINTMENT")),[search,setSearch]=useState(""),[subject,setSubject]=useState(""),[template,setTemplate]=useState("");
 const [issueDate,setIssueDate]=useState(""),[expiry,setExpiry]=useState(""),[heading,setHeading]=useState(""),[terms,setTerms]=useState(""),[password,setPassword]=useState("");
 const [letterBody,setLetterBody]=useState<string|null>(null);
 const [pdfPreviewRef,setPdfPreviewRef]=useState<string|null>(null);
 const [letterDetails,setLetterDetails]=useState<HrLetterDetails>(emptyHrLetterDetails),[attachTerms,setAttachTerms]=useState(false);
 const [signatoryName,setSignatoryName]=useState(""),[signatureRef,setSignatureRef]=useState(""),[sealRef,setSealRef]=useState("");
 const [selected,setSelected]=useState<Row|null>(null),[offset,setOffset]=useState(0),[more,setMore]=useState(false),[filter,setFilter]=useState("ALL"),[historySearch,setHistorySearch]=useState("");
 const [previewOpen,setPreviewOpen]=useState(false);
 const [detailPanel,setDetailPanel]=useState<"view"|"upload"|"dispatch"|null>(null);
 const [registerType,setRegisterType]=useState("ALL"),[department,setDepartment]=useState("ALL"),[dateFrom,setDateFrom]=useState(""),[dateTo,setDateTo]=useState("");
 useEffect(()=>{setPreviewOpen(false);setDetailPanel(null);},[selected?.reference,selected?.document?.documentRef]);
 useEffect(()=>{if(detailPanel){const id=detailPanel==="view"?"cg-hr-view-letter":detailPanel==="upload"?"cg-hr-upload-copy":"cg-hr-dispatch-actions";const node=document.getElementById(id);if(node){node.scrollIntoView({block:"nearest"});node.focus({preventScroll:true});}}},[detailPanel]);
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[locked,setLocked]=useState(false),[message,setMessage]=useState("");
 const [registerReadFailed,setRegisterReadFailed]=useState(false);
 const [registerSummary,setRegisterSummary]=useState<HrRegisterSummary|null>(null),[pageSize,setPageSize]=useState(10);
 const [applied,setApplied]=useState<HrRegisterFilters>(hrRegisterDefaults);
 const [exporting,setExporting]=useState(false);
 const serverMode=mode==="manage",limit=serverMode?pageSize:25;
 const pending=useRef<Command|null>(null),running=useRef(false),generation=useRef(0),personRead=useRef(0);
 const request=useCallback(<T,>(p:string,v?:object)=>api<T>(p,v),[]);
 const fail=useCallback((e:unknown)=>{setMessage(e instanceof Error?e.message:"Original outcome unconfirmed");},[]);
 const refresh=useCallback(async()=>{const g=++generation.current;setRows([]);setMore(false);setLoading(true);setRegisterReadFailed(false);
  try{const suffix=serverMode?hrRegisterQuery(offset,limit,historyKind,fixedKind,applied):"?offset="+offset;
   const v=await request<{items:Row[];hasMore:boolean;register?:unknown}>(route+suffix);
   const summary=serverMode?readHrRegisterSummary(v.register):null;
   if(!Array.isArray(v.items)||v.items.length>limit||(serverMode&&!summary))throw Error("Document history unavailable");
   if(g===generation.current){setRows(v.items);setMore(v.hasMore===true);setRegisterSummary(summary);}}
  catch(e){if(g===generation.current){setRegisterReadFailed(true);setRegisterSummary(null);setSelected(null);fail(e);}}finally{if(g===generation.current)setLoading(false);}
 },[route,offset,request,fail,serverMode,limit,historyKind,fixedKind,applied]);
 useEffect(()=>{void refresh();return()=>{generation.current++;};},[refresh]);
 useEffect(()=>{setSelected(null);},[mode]);
 const loadTemplates=useCallback(async()=>{if(mode!=="manage")return;try{const v=await request<{items:Template[]}>("document-templates");setTemplates(v.items);}catch(e){fail(e);}},[mode,request,fail]);
 useEffect(()=>{void loadTemplates();},[loadTemplates]);
 const loadPeople=useCallback(async(k:string,q:string)=>{if(mode!=="manage")return;const g=++personRead.current;setPeople([]);
  try{const v=await request<{items:Subject[]}>("document-subjects?kind="+encodeURIComponent(k)+"&search="+encodeURIComponent(q));if(!Array.isArray(v.items))throw Error("Eligible recipients could not be verified.");if(g===personRead.current){setPeople(v.items);setSubject(old=>v.items.some(x=>x.reference===old)?old:"");}}catch(e){if(g===personRead.current)fail(e);}
 },[mode,request,fail]);
 useEffect(()=>{void loadPeople(kind,"");return()=>{personRead.current++;};},[kind,loadPeople]);
 const current=templates.find(x=>x.kind===kind),chosen=templates.find(x=>x.templateId===template&&x.kind===kind&&x.assetsReady),person=people.find(x=>x.reference===subject);
 useEffect(()=>{if(mode==="manage"&&current?.assetsReady&&!chosen)setTemplate(current.templateId);},[mode,current,chosen]);
 useEffect(()=>{setLetterBody(null);},[kind,template]);
 useEffect(()=>{setLetterDetails({...emptyHrLetterDetails});setAttachTerms(false);setLetterBody(null);},[kind,subject]);
 const draftDetails:HrLetterDetails={...letterDetails,subject:letterDetails.subject.trim()||chosen?.title||"",terms:attachTerms?letterDetails.terms:""};
 const validDraft=!!person&&!!chosen&&hrDateValid(issueDate)&&(kind==="EMPLOYEE_ID"?hrDateValid(expiry)&&expiry>issueDate:hrLetterDetailsValid(draftDetails)&&(!attachTerms||!!draftDetails.terms.trim())&&(letterBody===null||letterBody.trim().length>=20));
 const editLetterDetail=(key:keyof HrLetterDetails,value:string)=>setLetterDetails(old=>({...old,[key]:value}));
 const allowedKinds=kinds.filter(k=>(!fixedKind||k===fixedKind)&&(family==="ALL"||(family==="LETTERS"?k!=="EMPLOYEE_ID":k==="EMPLOYEE_ID")));
 const matchesDocument=(row:Row)=>inKind(row,historyKind)&&(!fixedKind||row.kind===fixedKind);
 const changeKind=(v:string)=>{if(!allowedKinds.includes(v))return;setKind(v);setSubject("");setTemplate("");setPeople([]);setSearch("");setHeading("");setTerms("");setExpiry("");setSignatoryName("");setSignatureRef("");setSealRef("");};
 const readDetail=async(ref:string)=>{if(!hrBusinessDocumentNo(ref))throw Error("Choose the original document.");const v=await request<Row>("document-requests/"+encodeURIComponent(ref));if(!validHrDocumentDetail(v,ref))throw Error("Document details could not be verified.");return v;};
 const run=async(path?:string,body?:Record<string,unknown>,proof=false,afterDraft?:"submit"|"preview")=>{
  if(running.current)return;let cmd=pending.current;
  if(!cmd){if(!path||!body)return;if(proof&&password.length<8){setMessage("Confirm current password.");return;}cmd={path,body,proof,afterDraft};pending.current=cmd;}
  if(cmd.proof&&password.length<8){setMessage("Confirm current password.");return;}
  running.current=true;setBusy(true);setMessage("");
  try{const v=await request<Record<string,unknown>>(cmd.path,{...cmd.body,...(cmd.proof?{currentPassword:password}:{})});
   if(!v.reference&&!v.status&&!v.documentRef&&!v.confirmed)throw Error("Original outcome unconfirmed");
   if(cmd.path==="document-requests"&&(!hrBusinessDocumentNo(v.reference)||v.kind!==cmd.body.kind||v.status!=="DRAFT"||!Number.isSafeInteger(v.revision)||Number(v.revision)<1||!v.snapshot||typeof v.snapshot!=="object"))throw Error("Original draft outcome unconfirmed");
   const previous=selected?.reference;
   pending.current=null;setLocked(false);setPassword("");setSelected(null);await refresh();await loadTemplates();
   if(cmd.path==="document-requests"&&typeof v.reference==="string"&&v.kind===kind&&v.status==="DRAFT"&&Number.isInteger(v.revision)&&v.snapshot&&typeof v.snapshot==="object"){
    // Original server-confirmed draft: guide directly into preview/submit, with no duplicate save.
    setSelected({...v,canSubmit:true} as Row);setWorkspace("register");setHistoryKind(family);setFilter("ALL");setRegisterType("ALL");setDepartment("ALL");setDateFrom("");setDateTo("");setHistorySearch("");setApplied(hrRegisterDefaults);setOffset(0);setMessage("Draft saved. Open the private preview, then submit for review.");
    if(cmd.afterDraft==="submit"){
     const submission:Command={path:"document-requests/"+v.reference+"/submit",body:{requestKey:crypto.randomUUID(),expectedRevision:Number(v.revision)},proof:false};
     pending.current=submission;
     const submitted=await request<Record<string,unknown>>(submission.path,submission.body);
     if(typeof submitted.status!=="string"||!["SUBMITTED","APPROVED","RETURNED","REJECTED"].includes(submitted.status))throw Error("The original submission outcome could not be confirmed.");
     pending.current=null;setLocked(false);setSelected(null);await refresh();setMessage("Recorded outcome: "+title(submitted.status));
    }
   }else setMessage("Recorded outcome: "+title(String(v.status??"Confirmed")));
   const detailRef=mode==="manage"?(cmd.path==="document-requests"&&typeof v.reference==="string"?v.reference:previous):undefined;
   if(detailRef){try{const detail=await readDetail(detailRef);setSelected(detail);if(cmd.afterDraft==="preview"&&detail.status==="DRAFT")setPdfPreviewRef(detail.reference);}catch{setMessage("The command was recorded. Document details could not be refreshed; reopen the register to verify.");}}
  }catch(e){fail(e);setPassword("");if(!locked&&known(e)){pending.current=null;setLocked(false);}else setLocked(true);}
  finally{running.current=false;setBusy(false);}
 };
 const save=(submit=false,previewPdf=false)=>{if(!allowedKinds.includes(kind))return;if(!validDraft||!person||!chosen){setMessage("Choose an eligible recipient, approved template, valid dates and letter information.");return;}
  void run("document-requests",{requestKey:crypto.randomUUID(),kind,subjectReference:subject,templateId:chosen.templateId,templateVersion:chosen.version,issueDate,...(kind==="EMPLOYEE_ID"?{expiryDate:expiry}:{...(letterBody===null?{}:{letterBody}),letterDetails:draftDetails})},false,submit?"submit":previewPdf?"preview":undefined);};
 const leaveCreate=()=>{if((subject||issueDate||letterBody!==null||Object.values(letterDetails).some(Boolean))&&!window.confirm("Discard the unsaved letter changes?"))return false;setSubject("");setSearch("");setIssueDate("");setExpiry("");setLetterBody(null);setLetterDetails({...emptyHrLetterDetails});setAttachTerms(false);setWorkspace("register");return true;};
 const approveTemplate=()=>void run("document-templates/approve",{kind,title:heading,body:terms,signatoryName,signatureFileRef:signatureRef,sealFileRef:sealRef,expectedVersion:current?.version??0,requestKey:crypto.randomUUID()},true);
 const open=async(x:Row)=>{if(running.current||locked)return;if(mode==="own"){setSelected(x);return;}if(mode==="review"&&!x.caseRef)return;running.current=true;setBusy(true);setSelected(null);setPassword("");
  try{setSelected(mode==="manage"?await readDetail(x.reference):await request<Row>(route+"/"+x.caseRef));}catch(e){fail(e);}finally{running.current=false;setBusy(false);}};
 const blocked=busy||locked||exporting;
 const registerRows=rows.filter(matchesDocument);
 const departments=serverMode?registerSummary?.departments??[]:Array.from(new Set(registerRows.map(x=>x.snapshot?.department).filter((x):x is string=>typeof x==="string"&&!!x.trim()))).sort();
 const invalidDates=!hrRegisterDatesValid(dateFrom,dateTo);
 const visible=serverMode?registerRows:registerRows.filter(x=>hrRegisterMatches(x,{type:registerType,department,from:dateFrom,to:dateTo,status:filter,search:historySearch},title(x.kind)));
 const cards=serverMode&&registerSummary?hrRegisterServerCards(registerSummary):hrRegisterCards(registerRows,hrRegisterMonth());
 const applyFilters=()=>{if(invalidDates||blocked)return;setSelected(null);setOffset(0);setApplied({type:registerType,department,from:dateFrom,to:dateTo,status:filter,search:historySearch});};
 const exportRegister=async(selection:Row[]=[])=>{if(!serverMode||blocked||running.current||loading||registerReadFailed||!registerSummary)return;
  const expected=selection.length||registerSummary.filtered;
  if(expected===0){setMessage("No matching documents to export.");return;}
  if(expected>1000){setMessage("Narrow the filters to 1,000 documents or fewer before exporting.");return;}
  running.current=true;setExporting(true);setMessage("");
  
  try{const collected:Row[]=[],seen=new Set<string>();let more=true;
   if(selection.length){
    const selectedRefs=new Set(selection.map(x=>hrBusinessDocumentNo(x.reference)));
    const page=await request<{items:Row[];hasMore:boolean;register?:unknown}>(route+hrRegisterQuery(offset,limit,historyKind,fixedKind,applied));
    const totals=readHrRegisterSummary(page.register);
    if(!totals||!Array.isArray(page.items)||totals.filtered!==registerSummary.filtered||selectedRefs.has(""))throw Error("The register changed. Refresh and try again.");
    collected.push(...page.items.filter(row=>selectedRefs.has(hrBusinessDocumentNo(row.reference))));
    more=false;
   }else for(let pos=0;more&&pos<1000;pos+=50){
    const page=await request<{items:Row[];hasMore:boolean;register?:unknown}>(route+hrRegisterQuery(pos,50,historyKind,fixedKind,applied));
    const totals=readHrRegisterSummary(page.register);
    if(!totals||totals.filtered!==expected||!Array.isArray(page.items)||page.items.length>50)throw Error("The register changed. Refresh and try again.");
    for(const row of page.items){const ref=hrBusinessDocumentNo(row.reference);if(!ref||seen.has(ref))throw Error("The register changed. Refresh and try again.");seen.add(ref);collected.push(row);}
    more=page.hasMore===true;if(more&&page.items.length!==50)throw Error("Export could not be verified.");
   }
   if(more||collected.length!==expected)throw Error("The register changed. Refresh and try again.");
   const csv=hrRegisterCsv(collected,title);
   const url=URL.createObjectURL(new Blob(["\\uFEFF",csv],{type:"text/csv;charset=utf-8"}));try{const a=document.createElement("a");a.href=url;a.download="careganga-document-register.csv";document.body.appendChild(a);a.click();a.remove();}finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
   setMessage("Export prepared for "+collected.length+" authorized matching documents.");
  }catch(e){fail(e);}finally{running.current=false;setExporting(false);}
 };
 const act=(path:string,proof=false,body:Record<string,unknown>={})=>void run(path,body,proof);
 const key=()=>crypto.randomUUID();
 
 const focusDetail=(id:string)=>{const node=document.getElementById(id);if(node){node.scrollIntoView({block:"nearest"});node.focus({preventScroll:true});}};
 const detailActions=selected&&<article style={mode==="manage"?{display:"grid",gap:8,minWidth:0}:panel}>{mode!=="manage"&&<><h3>{title(selected.kind)}</h3><p>{title(selected.status)}</p></>}
   {mode!=="manage"&&selected.snapshot?.letterDetails&&<article style={panel}><strong>Frozen letter information</strong>{hrLetterFacts(selected.snapshot.letterDetails).map(([label,value])=><p key={label}>{label}: {value}</p>)}{selected.snapshot.letterDetails.terms&&<><strong>Terms &amp; Conditions</strong><LetterBodyPreview value={selected.snapshot.letterDetails.terms}/></>}</article>}
   {mode!=="manage"&&selected.snapshot?.letterBody!==undefined&&<article style={panel}><strong>Exact requested letter body — frozen for review</strong><LetterBodyPreview value={selected.snapshot.letterBody}/></article>}
   {mode!=="manage"&&selected.snapshot&&<><p>{selected.snapshot.recipient} · {selected.snapshot.designation} · {selected.snapshot.branch}</p><p>Joining: {selected.snapshot.hireDate} · Issue: {selected.snapshot.issueDate}</p>{selected.snapshot.expiryDate&&<p>Expiry: {selected.snapshot.expiryDate}</p>}{selected.snapshot.lastWorkingDate&&<p>Last working date: {selected.snapshot.lastWorkingDate}</p>}</>}
   {mode==="manage"&&!blocked&&["DRAFT","SUBMITTED","APPROVED"].includes(selected.status)&&!selected.document?.canDownload&&<div id="cg-hr-view-letter" tabIndex={-1} hidden={mode==="manage"&&detailPanel!=="view"}><button type="button" aria-expanded={previewOpen} onClick={()=>setPreviewOpen(v=>!v)}>{previewOpen?"Close preview":selected.kind==="EMPLOYEE_ID"?"Preview front and back":"Preview actual A4 draft"}</button><a target="_blank" rel="noopener noreferrer" href={"/api/hr/document-requests/"+encodeURIComponent(selected.reference)+"/preview"}>Open private watermarked draft PDF</a>{previewOpen&&<iframe title="Private watermarked document preview" src={"/api/hr/document-requests/"+encodeURIComponent(selected.reference)+"/preview"} style={{width:"100%",height:selected.kind==="EMPLOYEE_ID"?390:650,border:"1px solid var(--cg-border)"}} referrerPolicy="no-referrer"/>}</div>}
   {mode==="manage"&&selected.canSubmit&&<button disabled={blocked} onClick={()=>act("document-requests/"+selected.reference+"/submit",false,{requestKey:key(),expectedRevision:selected.revision})}>Submit for review</button>}
   {mode==="review"&&selected.canReview&&<><label>Current password<input style={field} type="password" value={password} onChange={e=>setPassword(e.target.value)}/></label>{["APPROVE","RETURN","REJECT"].map(action=><button key={action} disabled={blocked||password.length<8} onClick={()=>act("document-reviews/"+selected.caseRef+"/decide",true,{requestKey:key(),expectedRevision:selected.revision,action})}>{title(action)}</button>)}</>}
   {selected.document&&<>{mode!=="manage"&&<><p>File: {title(selected.document.status)} · Version {selected.document.issueRevision}</p><p>Receipt: {title(selected.document.receiptStatus)}</p>{selected.document.dispatch.map(x=><p key={x.channel}>{title(x.channel)}: {title(x.status)}</p>)}</>}
    {selected.document.canDownload&&!blocked&&<div id="cg-hr-view-letter" tabIndex={-1} hidden={mode==="manage"&&detailPanel!=="view"}><a target="_blank" rel="noopener noreferrer" href={"/api/hr/"+(mode==="own"?"me/documents/":"issued-documents/")+selected.document.documentRef+"/file?view=1"}>View / print verified PDF</a><a href={"/api/hr/"+(mode==="own"?"me/documents/":"issued-documents/")+selected.document.documentRef+"/file"}>Download verified PDF</a></div>}
    {selected.document.canDownloadReceipt&&!blocked&&(mode!=="manage"||detailPanel==="view")&&<a href={"/api/hr/"+(mode==="own"?"me/documents/":"issued-documents/")+selected.document.documentRef+"/receipt-file"}>Download scan-verified received copy</a>}
    {mode==="own"&&selected.document.canDownload&&selected.document.receiptStatus==="AWAITING_ACKNOWLEDGEMENT"&&<button disabled={blocked} onClick={()=>act("me/documents/"+selected.document!.documentRef+"/acknowledge")}>Acknowledge receipt</button>}
    {(mode==="own"||(mode==="manage"&&canIssue))&&selected.document.canDownload&&selected.document.receiptStatus!=="RECEIVED_COPY_VERIFIED"&&<div id="cg-hr-upload-copy" tabIndex={-1} hidden={mode==="manage"&&detailPanel!=="upload"}><ReceiptUpload key={selected.document.documentRef} staff={mode==="manage"} id={selected.document.documentRef} disabled={blocked} onVerified={()=>{setSelected(null);setMessage("Received copy accepted after secure file and malware verification.");void refresh();}}/></div>}
    {mode==="manage"&&canIssue&&selected.document.canRetry&&<button disabled={blocked} onClick={()=>act("issued-documents/"+selected.document!.documentRef+"/reconcile")}>Check original issuance</button>}
    {mode==="manage"&&canIssue&&selected.document.canDownload&&<div id="cg-hr-dispatch-actions" tabIndex={-1} style={{display:detailPanel==="dispatch"?"grid":"none",gap:6}}>{["IN_APP","EMAIL","SMS"].map(channel=><button key={channel} disabled={blocked||selected.document!.dispatch.some(x=>x.channel===channel)} onClick={()=>act("issued-documents/"+selected.document!.documentRef+"/dispatch",false,{channel})}>Dispatch {title(channel)}</button>)}</div>}
    {mode==="manage"&&canRevoke&&selected.document.canDownload&&<details><summary>Document administration</summary><label>Current password<input style={field} type="password" value={password} onChange={e=>setPassword(e.target.value)}/></label><button disabled={blocked||password.length<8} onClick={()=>act("issued-documents/"+selected.document!.documentRef+"/revoke",true)}>Revoke</button></details>}</>}
   {mode==="manage"&&canIssue&&selected.status==="APPROVED"&&(!selected.document||["REVOKED","FAILED"].includes(selected.document.status))&&<><label>Current password<input style={field} type="password" value={password} onChange={e=>setPassword(e.target.value)}/></label><button disabled={blocked||password.length<8} onClick={()=>act("document-requests/"+selected.reference+"/issue",true,{requestKey:key()})}>{selected.document?"Reissue":"Issue approved document"}</button></>}
  {mode!=="manage"&&<button type="button" disabled={blocked} onClick={()=>{setSelected(null);setPreviewOpen(false);setPassword("");}}>Close details</button>}</article>;
 return <section style={serverMode&&workspace==="register"?{...panel,border:0,padding:0,background:"transparent",minWidth:0}:panel}><h2>{mode==="own"?"My documents & ID":mode==="manage"?(family==="LETTERS"?"Letter & Memo Management":family==="EMPLOYEE_ID"?"Employee ID Management":"Employee letters, memos & ID cards"):"Employee document approvals"}</h2>
  {serverMode&&workspace==="register"&&historyKind==="LETTERS"&&<p style={{margin:0,color:"#64748b",fontSize:13}}>Create, verify, issue, dispatch and archive official letters.</p>}
  <button disabled={blocked||loading} onClick={()=>{setSelected(null);void refresh();}}>Refresh</button>
  {message&&<p role="status">{message}</p>}
  {mode==="manage"&&<div role="group" aria-label="Document workspace" style={{display:"flex",flexWrap:"wrap",gap:8}}>{([{key:"register",label:"Document register"},{key:"create",label:"Create letter / ID"},...(canApproveTemplate?[{key:"template",label:"Template approval"}]:[])] as {key:"register"|"create"|"template";label:string}[]).map(x=><button type="button" key={x.key} aria-pressed={workspace===x.key} disabled={blocked} onClick={()=>{setWorkspace(x.key);setSelected(null);setMessage("");}}>{x.label}</button>)}</div>}
  {mode==="manage"&&<fieldset hidden={workspace!=="create"} style={{...panel,display:workspace==="create"?"grid":"none"}} disabled={blocked}><legend>{kind==="EMPLOYEE_ID"?"New document":"Create Letter"}</legend>{kind==="EMPLOYEE_ID"?<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,285px),1fr))",gap:14,alignItems:"start"}}><section style={{display:"grid",gap:10}}>
   <Select label="Document type" value={kind} options={allowedKinds.map(k=>({value:k,label:title(k)}))} onChange={changeKind}/>
   <label>Search eligible recipient<input style={field} value={search} maxLength={80} onChange={e=>setSearch(e.target.value)}/></label><button onClick={()=>void loadPeople(kind,search)}>Search</button>
   <Select label="Recipient" value={subject} options={[{value:"",label:"Choose recipient"},...people.map(x=>({value:x.reference,label:x.label+" · "+x.designation+" · "+x.branch}))]} onChange={setSubject}/>
   <Select label="Approved template" value={template} options={[{value:"",label:"Choose template"},...templates.filter(x=>x.kind===kind&&x.assetsReady).map(x=>({value:x.templateId,label:x.title+" · Version "+x.version}))]} onChange={setTemplate}/>
   {!current?.assetsReady&&<p>No issue-ready template for this document. {canApproveTemplate?"Approve the template and verified signature/seal below first.":"Ask an authorized template approver to complete it."}</p>}
   <label>Issue date<input style={field} type="date" value={issueDate} onChange={e=>setIssueDate(e.target.value)}/></label>{kind==="EMPLOYEE_ID"&&<><label>Expiry date<input style={field} type="date" min={issueDate||undefined} value={expiry} onChange={e=>setExpiry(e.target.value)}/></label>{expiry&&issueDate&&expiry<=issueDate&&<p role="alert">Expiry date must be after issue date.</p>}</>}
   {chosen&&kind!=="EMPLOYEE_ID"&&<><LetterEditor value={letterBody??chosen.body} onChange={setLetterBody} disabled={blocked}/><button type="button" disabled={blocked} onClick={()=>setLetterBody(null)}>Restore approved template text</button><small>Customized terms are frozen with the request and independently approved before issue.</small></>}
   <section style={{...panel,boxShadow:"none"}} aria-label="Cardholder profile"><h3>Cardholder Profile</h3><label>Full name<input readOnly style={field} value={person?.label??""}/></label><label>Role / title<input readOnly style={field} value={person?.designation??""}/></label><label>Department<input readOnly style={field} value={person?.department??""}/></label><label>Branch<input readOnly style={field} value={person?.branch??""}/></label><label>Employee number<input readOnly style={field} value={person?.reference??""}/></label><label>Card standard<input readOnly style={field} value="CR80 PVC · 54 × 85.60 mm (portrait)"/></label><p>Card number is allocated on saving the draft. The approved enrollment portrait is used by the server; sample or arbitrary replacement photos are not used.</p>{chosen&&<div><strong>Display fields (approved template)</strong>{hrCardFields.map(k=><label key={k} style={{display:"block"}}><input type="checkbox" checked={hrCardVisibleFields(chosen.body).includes(k)} disabled/> {cardLabels[k]}</label>)}{canApproveTemplate&&<button type="button" disabled={blocked} onClick={()=>setWorkspace("template")}>Manage approved display fields</button>}</div>}</section>
   <button type="button" disabled={!validDraft||blocked} onClick={()=>save()}>Save Draft</button><button type="button" disabled={!validDraft||blocked} onClick={()=>save(true)}>Submit for Approval</button></section><section aria-label="Draft layout preview"><HrCardPreview person={person} body={chosen?.body} issueDate={issueDate} expiry={expiry} blocked={blocked||!validDraft} onPdf={()=>save(false,true)}/></section></div>:<div className="cg-hr-letter-create">
   <div className="cg-hr-letter-create-grid">
    <section className="cg-hr-letter-create-card" aria-label="Letter information">
     <h3><span aria-hidden="true">▤</span> {kind==="APPOINTMENT"||kind==="RELIEVING"?"1. Select Employee":"Letter Information"}</h3>
     <div className="cg-hr-letter-info-grid">
      <Select label="Letter type" value={kind} options={allowedKinds.map(k=>({value:k,label:title(k)}))} onChange={changeKind}/>
      <label>Department<input readOnly value={person?.department??""} placeholder="Select recipient"/></label>
      <label>Financial year<input readOnly value={hrFinancialYear(issueDate)}/></label>
      <label>Issue date *<input type="date" value={issueDate} onChange={e=>setIssueDate(e.target.value)}/></label>
      <div className="cg-hr-letter-full" style={{display:"grid",gap:6}}><label>Search eligible recipient<input value={search} maxLength={80} onChange={e=>setSearch(e.target.value)} placeholder="Search name or employee number"/></label><button type="button" onClick={()=>void loadPeople(kind,search)}>Search</button><Select label="Recipient *" value={subject} options={[{value:"",label:"Choose recipient"},...people.map(x=>({value:x.reference,label:x.label+" · "+x.designation+" · "+x.branch}))]} onChange={setSubject}/></div>
      <label>Recipient name<input readOnly value={person?.label??""}/></label><label>Designation<input readOnly value={person?.designation??""}/></label><label>Branch<input readOnly value={person?.branch??""}/></label>{(kind==="APPOINTMENT"||kind==="RELIEVING")&&<><label>Joining date<input readOnly value={person?.hireDate??""}/></label><label>Place of posting<input readOnly value={person?.branch??""}/></label>{kind==="RELIEVING"&&<label>Approved last working date<input readOnly value={person?.lastWorkingDate??""}/></label>}<p className="cg-hr-letter-full">Employment dates and posting come from the eligible employee's approved record. Salary, probation terms and reporting manager are not supplied by this document source.</p><h3 className="cg-hr-letter-full">2. {kind==="APPOINTMENT"?"Appointment":"Relieving"} Letter Details</h3><label className="cg-hr-letter-full">Remarks (optional)<textarea rows={3} maxLength={600} value={letterDetails.remarks??""} onChange={e=>editLetterDetail("remarks",e.target.value)}/></label></>}
      <label>Block / area<input maxLength={100} value={letterDetails.area} onChange={e=>editLetterDetail("area",e.target.value)}/></label>
      <label>District<input maxLength={100} value={letterDetails.district} onChange={e=>editLetterDetail("district",e.target.value)}/></label>
      <label>State<input maxLength={100} value={letterDetails.state} onChange={e=>editLetterDetail("state",e.target.value)}/></label>
      <label className="cg-hr-letter-full">Correspondence address<textarea rows={2} maxLength={300} value={letterDetails.address} onChange={e=>editLetterDetail("address",e.target.value)}/></label>
      <label>Effective from<input type="date" value={letterDetails.effectiveFrom} onChange={e=>editLetterDetail("effectiveFrom",e.target.value)}/></label><label>Valid until<input type="date" min={letterDetails.effectiveFrom||undefined} value={letterDetails.validUntil} onChange={e=>editLetterDetail("validUntil",e.target.value)}/></label><label>Subject *<input maxLength={160} value={letterDetails.subject} placeholder={chosen?.title??"Letter subject"} onChange={e=>editLetterDetail("subject",e.target.value)}/></label>
      <div className="cg-hr-letter-full"><Select label="Approved template *" value={template} options={[{value:"",label:"Choose template"},...templates.filter(x=>x.kind===kind&&x.assetsReady).map(x=>({value:x.templateId,label:x.title+" · Version "+x.version}))]} onChange={setTemplate}/></div>
     </div>
     {(!current?.assetsReady)&&<p role="status">No issue-ready template. {canApproveTemplate?"Approve the template and verified signature/seal first.":"Ask an authorized template approver to complete it."}</p>}
     <div className="cg-hr-letter-memo"><div><strong>Memo Number</strong><span className="cg-hr-letter-draft-tag">Draft</span></div><b>—</b><small>The business reference is allocated by the server when the draft is saved. Issuance requires separate approval.</small></div>
     <h3><span aria-hidden="true">▤</span> Letter Body</h3>
     {chosen?<><LetterEditor value={letterBody??chosen.body} onChange={setLetterBody} disabled={blocked}/><button type="button" onClick={()=>setLetterBody(null)}>Restore approved template text</button></>:<p>Choose an approved template to edit its letter body.</p>}
     {(kind==="APPOINTMENT"||kind==="RELIEVING")&&<h3>3. Additional Options</h3>}<div className="cg-hr-letter-terms"><label><input type="checkbox" checked={attachTerms} onChange={e=>setAttachTerms(e.target.checked)}/> Attach Terms &amp; Conditions</label>{attachTerms&&<textarea aria-label="Terms and conditions" rows={4} maxLength={1200} value={letterDetails.terms} onChange={e=>editLetterDetail("terms",e.target.value)}/>}</div>
     <h3><span aria-hidden="true">✎</span> Signature &amp; Seal</h3>
     <div className="cg-hr-letter-assets"><article><strong>Signature</strong><small>{chosen?.assetsReady?chosen.signatoryName||"Approved signatory":"No approved signature selected"}</small></article><article><strong>Seal / Stamp</strong><small>{chosen?.assetsReady?"Approved template seal":"No approved seal selected"}</small></article></div>
     {canApproveTemplate&&<button type="button" onClick={()=>setWorkspace("template")}>Manage approved signature and seal</button>}
     <small>Verified signatory assets are pinned to the approved template. Reusable signature and seal images are withheld from draft previews.</small>
     {letterDetails.validUntil&&(!letterDetails.effectiveFrom||letterDetails.validUntil<letterDetails.effectiveFrom)&&<p role="alert">Valid until must be on or after the effective date.</p>}
    </section>
    <section id="cg-hr-letter-live-preview" tabIndex={-1} className="cg-hr-letter-preview-card" aria-label="Letterhead preview A4"><header><h3><span aria-hidden="true">◉</span> {kind==="APPOINTMENT"?"4. Preview Appointment Letter":kind==="RELIEVING"?"4. Preview Relieving Letter":"Letterhead Preview (A4)"}</h3><button type="button" disabled={blocked||!validDraft} onClick={()=>save(false,true)}>Save Draft &amp; Open PDF</button></header>
     <article className="cg-hr-letter-preview"><div className="cg-hr-letterhead">CareGanga Foundation</div><h4>{chosen?.title||"Letter preview"}</h4><p>Ref. No.: — · Date: {issueDate||"—"}</p><p>To: <strong>{person?.label||"Choose recipient"}</strong></p>
      <dl>{[["Designation",person?.designation],["Department",person?.department],["Branch",person?.branch],["Joining date",person?.hireDate],...(kind==="RELIEVING"?[["Approved last working date",person?.lastWorkingDate]]:[]),...hrLetterFacts(draftDetails)].filter(([,value])=>!!value).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {chosen?<LetterBodyPreview value={letterBody??chosen.body}/>:<p>Select an approved template to see the letter body.</p>}{attachTerms&&draftDetails.terms&&<><h4>Terms &amp; Conditions</h4><LetterBodyPreview value={draftDetails.terms}/></>}
      <div className="cg-hr-letter-signature-note">Authorized signatory: {chosen?.signatoryName||"Not selected"}<p>Signature and seal withheld until protected issuance.</p></div><p className="cg-hr-letter-watermark">DRAFT — NOT VALID FOR OFFICIAL USE</p>
     </article><small>The exact server-rendered, watermarked PDF is available after saving the draft. No issued PDF is generated from unsaved fields.</small>
    </section>
   </div>
   <section className="cg-hr-letter-register-small"><h3><span aria-hidden="true">▤</span> Letter Register</h3><small>Current authorized register page</small><div style={{overflowX:"auto",maxWidth:"100%"}}><table><thead><tr>{["Memo No.","Recipient","Type","Date","Status","Action"].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead><tbody>{registerRows.filter(row=>row.kind!=="EMPLOYEE_ID").map(row=><tr key={row.reference}><td>{hrBusinessDocumentNo(row.reference)||"—"}</td><td>{row.snapshot?.recipient??row.recipient??"—"}</td><td>{title(row.kind)}</td><td>{row.snapshot?.issueDate??"—"}</td><td>{title(row.document?.status??row.status)}</td><td><button type="button" onClick={()=>{if(leaveCreate())void open(row);}}>Open</button></td></tr>)}</tbody></table></div>{loading?<small>Loading documents…</small>:registerReadFailed?<p role="status">Document register unavailable.</p>:!registerRows.some(row=>row.kind!=="EMPLOYEE_ID")?<small>No letters in this view.</small>:null}</section>
   <footer className="cg-hr-letter-footer"><button type="button" disabled={!validDraft||blocked} onClick={()=>save()}>▤ Save Draft</button><button type="button" onClick={()=>focusDetail("cg-hr-letter-live-preview")}>◉ Preview Letter</button><button type="button" className="cg-hr-letter-primary" disabled={!validDraft||blocked} onClick={()=>save(true)}>↗ Submit for Approval</button><button type="button" onClick={()=>{leaveCreate();}}>× Cancel</button>{(kind==="APPOINTMENT"||kind==="RELIEVING")&&<button type="button" disabled={blocked} onClick={()=>{if(window.confirm("Reset unsaved letter fields?")){setIssueDate("");setLetterBody(null);setLetterDetails({...emptyHrLetterDetails});setAttachTerms(false);}}}>Reset</button>}</footer>
  </div>}
  </fieldset>}
  {mode==="manage"&&canApproveTemplate&&<fieldset hidden={workspace!=="template"} style={{...panel,display:workspace==="template"?"grid":"none"}} disabled={blocked}><legend>Approve template — {title(kind)}</legend><p>Current version: {current?.version??0}</p>{current&&<button onClick={()=>{setHeading(current.title);setTerms(current.body);setSignatoryName(current.signatoryName??"");}}>Load current template</button>}
   <label>Heading<input style={field} maxLength={100} value={heading} onChange={e=>setHeading(e.target.value)}/></label>{kind==="EMPLOYEE_ID"?<><label>Approved card template notes<textarea style={field} rows={4} maxLength={1200} value={terms} onChange={e=>setTerms(e.target.value)}/></label><fieldset><legend>Optional card display fields</legend>{hrCardFields.map(k=><label key={k} style={{display:"block"}}><input type="checkbox" checked={hrCardVisibleFields(terms).includes(k)} onChange={e=>setTerms(v=>setHrCardField(v,k,e.target.checked))}/> {cardLabels[k]}</label>)}<small>Photo, employee name/code, validity and verification remain required. No new personal data is exposed.</small></fieldset></>:<LetterEditor value={terms} onChange={setTerms} disabled={blocked}/>} <article style={panel}><strong>Draft template preview</strong><h3>{heading||"Letter heading"}</h3>{kind==="EMPLOYEE_ID"?<p>Identity and validity required · Optional: {hrCardVisibleFields(terms).map(k=>cardLabels[k]).join(", ")||"None"}</p>:<LetterBodyPreview value={terms}/>}<small>Signature, seal and final recipient are applied only through the protected issue workflow.</small></article><label>Authorized signatory name<input style={field} maxLength={100} value={signatoryName} onChange={e=>setSignatoryName(e.target.value)}/></label>
   <p>Only use signature and seal images you are authorized to approve. No example image is accepted.</p>
   <ReceiptUpload key={kind+"-signature"} assetType="SIGNATURE" disabled={blocked} onClear={()=>setSignatureRef("")} onVerified={ref=>setSignatureRef(ref??"")}/>
   <ReceiptUpload key={kind+"-seal"} assetType="SEAL" disabled={blocked} onClear={()=>setSealRef("")} onVerified={ref=>setSealRef(ref??"")}/>
   <label>Current password<input type="password" autoComplete="current-password" style={field} value={password} onChange={e=>setPassword(e.target.value)}/></label><button disabled={heading.trim().length<10||terms.trim().length<20||signatoryName.trim().length<2||!signatureRef||!sealRef||password.length<8} onClick={approveTemplate}>Approve version</button></fieldset>}
  <section style={{display:mode==="manage"&&workspace!=="register"?"none":"grid",gap:10}} aria-label="Document register"><div className="cg-hr-detail-grid" data-detail={mode==="manage"&&!!selected}><div className="cg-hr-detail-main"><div role="group" aria-label="Document family" style={{display:"flex",flexWrap:"wrap",gap:8}}>{historyKinds.filter(k=>family==="ALL"||k.value===family).map(k=><button type="button" key={k.value} disabled={blocked} aria-pressed={historyKind===k.value} onClick={()=>{setHistoryKind(k.value);setRegisterType("ALL");setDepartment("ALL");setOffset(0);setApplied(f=>({...f,type:"ALL",department:"ALL"}));setSelected(null);}}>{k.label}</button>)}</div>
  {serverMode?<HrDocumentRegisterView rows={visible} summary={registerSummary} cards={cards} filters={{type:registerType,department,from:dateFrom,to:dateTo,status:filter,search:historySearch}} appliedStatus={applied.status} family={historyKind} kinds={allowedKinds} departments={departments} offset={offset} limit={limit} hasMore={more} loading={loading} failed={registerReadFailed} blocked={blocked} exporting={exporting} invalidDates={invalidDates} label={title}
   onFilters={patch=>{if(patch.type!==undefined)setRegisterType(patch.type);if(patch.department!==undefined)setDepartment(patch.department);if(patch.from!==undefined)setDateFrom(patch.from);if(patch.to!==undefined)setDateTo(patch.to);if(patch.status!==undefined)setFilter(patch.status);if(patch.search!==undefined)setHistorySearch(patch.search);}}
   onApply={applyFilters}
   onClear={()=>{setRegisterType("ALL");setDepartment("ALL");setDateFrom("");setDateTo("");setFilter("ALL");setHistorySearch("");setOffset(0);setApplied(hrRegisterDefaults);setSelected(null);}}
   onTab={status=>{setFilter(status);setApplied(f=>({...f,status}));setOffset(0);setSelected(null);}}
   onCreate={()=>{if(historyKind==="EMPLOYEE_ID"&&allowedKinds.includes("EMPLOYEE_ID"))changeKind("EMPLOYEE_ID");else if(historyKind==="LETTERS"&&kind==="EMPLOYEE_ID")changeKind(allowedKinds[0]??"APPOINTMENT");setWorkspace("create");setSelected(null);}}
   onExport={rows=>void exportRegister(rows)} onOpen={row=>void open(row)}
   onPage={next=>{setSelected(null);setOffset(next);}} onLimit={next=>{setPageSize(next);setOffset(0);setSelected(null);}} onRetry={()=>void refresh()}/>:<>
  {mode!=="review"&&<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,130px),1fr))",gap:8}}>{cards.map((k,i)=><article key={k.label} style={{...panel,padding:10,gap:4}}><span aria-hidden="true" style={{color:["#2563EB","#6941C6","#059669","#D97706","#16A34A","#9333EA"][i]}}>{["▤","◷","↗","⌛","✓","▦"][i]}</span><small>{historyKind==="LETTERS"?k.label.replace("documents","letters"):k.label}{serverMode?"":" · current page"}</small><strong>{loading||registerReadFailed||(serverMode&&!registerSummary)?"—":k.count}</strong></article>)}</div>}
  <div style={{...panel,gap:10}}>
   <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10,flexWrap:"wrap"}}><h3 style={{margin:0}}>{historyKind==="LETTERS"?"Memo Register":"Document Register"}</h3></div>
   <div role="group" aria-label="Document lifecycle" style={{display:"flex",gap:6,flexWrap:"wrap",borderBottom:"1px solid var(--cg-border)"}}>{hrRegisterTabs.map(t=><button type="button" key={t.value} disabled={blocked} aria-pressed={filter===t.value} style={{background:"transparent",border:0,borderBottom:filter===t.value?"2px solid #2563EB":"2px solid transparent",color:filter===t.value?"#1D4ED8":"inherit",padding:"10px 8px",fontWeight:filter===t.value?700:500}} onClick={()=>{setFilter(t.value);setApplied(f=>({...f,status:t.value}));setOffset(0);setSelected(null);}}>{t.value==="ALL"&&historyKind!=="LETTERS"?"All documents":t.label}</button>)}</div>
  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,155px),1fr))",gap:10}}>
  <label>{serverMode?"Search memo number, recipient or subject":"Search current document page"}<input style={field} maxLength={80} value={historySearch} disabled={blocked} onChange={e=>setHistorySearch(e.target.value)}/></label>
  <Select label="Document type" value={registerType} options={[{value:"ALL",label:"All types"},...allowedKinds.map(k=>({value:k,label:title(k)}))]} disabled={blocked} onChange={v=>{setRegisterType(v);setSelected(null);}}/>
  <Select label={serverMode?"Department":"Department (current page)"} value={department} options={[{value:"ALL",label:"All departments"},...departments.map(d=>({value:d,label:d}))]} disabled={blocked} onChange={v=>{setDepartment(v);setSelected(null);}}/>
  <label>Issue date from<input style={field} type="date" disabled={blocked} value={dateFrom} onChange={e=>{setDateFrom(e.target.value);setSelected(null);}}/></label>
  <label>Issue date to<input style={field} type="date" disabled={blocked} value={dateTo} onChange={e=>{setDateTo(e.target.value);setSelected(null);}}/></label>
  <button type="button" disabled={blocked} onClick={()=>{setRegisterType("ALL");setDepartment("ALL");setDateFrom("");setDateTo("");setFilter("ALL");setHistorySearch("");setOffset(0);setApplied(hrRegisterDefaults);setSelected(null);}}>Clear filters</button></div>
  {invalidDates&&<p role="alert">End date must not be earlier than the start date.</p>}
  <Select label={serverMode?"Document status":"Filter current page"} value={filter} options={["ALL","DRAFT","SUBMITTED","APPROVED","PENDING","ISSUED","REVOKED","UNKNOWN","RETURNED","REJECTED","DISPATCHED","ACKNOWLEDGED","RECEIVED_COPY_VERIFIED"].map(s=>({value:s,label:title(s)}))} onChange={setFilter} disabled={blocked}/>
  {loading?<p role="status">Loading documents…</p>:registerReadFailed?<div role="alert"><p>Document history could not be verified. Refresh to retry.</p><button type="button" disabled={blocked} onClick={()=>void refresh()}>Retry document history</button></div>:!visible.length&&<p>No documents in this view.</p>}
  <div style={{overflowX:"auto"}}><table style={{width:"100%",minWidth:760,borderCollapse:"collapse",textAlign:"left"}}><thead><tr>{["#","Memo No.","Subject","Department","Recipient","Issue date","Status","Action"].map(k=><th key={k} scope="col" style={{padding:8,background:"#F8FAFC"}}>{k}</th>)}</tr></thead><tbody>{visible.map((x,i)=><tr key={x.reference} style={{borderTop:"1px solid var(--cg-border)"}}><td>{offset+i+1}</td><td style={{padding:8}}>{hrBusinessDocumentNo(x.reference)||"Not available"}</td><td><strong>{title(x.kind)}</strong></td><td>{x.snapshot?.department??"Not available"}</td><td>{x.snapshot?.recipient??x.recipient}</td><td>{x.snapshot?.issueDate??"Not available"}</td><td>{title(x.document?.status??x.status)}</td><td><button disabled={blocked} onClick={()=>void open(x)}>View details</button></td></tr>)}</tbody></table></div>
  </div>
  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,flexWrap:"wrap"}}>
   
   <div style={{display:"flex",gap:8,alignItems:"center"}}>{offset>0&&<button disabled={blocked||loading} onClick={()=>{setSelected(null);setOffset(v=>Math.max(0,v-limit));}}>Previous</button>}{more&&<button disabled={blocked||loading} onClick={()=>{setSelected(null);setOffset(v=>v+limit);}}>Next</button>}</div>
  </div>
  </>}
  {mode==="manage"&&selected&&<HrDocumentDetailCards row={selected} label={title} canIssue={canIssue} blocked={blocked} onDispatch={()=>{setDetailPanel("dispatch");if(detailPanel==="dispatch")focusDetail("cg-hr-dispatch-actions");}} onUpload={()=>{setDetailPanel("upload");if(detailPanel==="upload")focusDetail("cg-hr-upload-copy");}}/>}
  </div>
  {mode==="manage"&&selected?<HrDocumentDetailDrawer row={selected} label={title} blocked={blocked} canIssue={canIssue} onClose={()=>{setSelected(null);setPreviewOpen(false);setPassword("");}} onView={()=>{setDetailPanel("view");if(!selected.document?.canDownload)setPreviewOpen(true);if(detailPanel==="view")focusDetail("cg-hr-view-letter");}} onUpload={()=>{setDetailPanel("upload");if(detailPanel==="upload")focusDetail("cg-hr-upload-copy");}} onDispatch={()=>{setDetailPanel("dispatch");if(detailPanel==="dispatch")focusDetail("cg-hr-dispatch-actions");}} onHistory={()=>focusDetail("cg-hr-approval-history")}>{detailActions}</HrDocumentDetailDrawer>:detailActions}
  </div>
  </section>
  {pdfPreviewRef&&<section role="dialog" aria-modal="false" aria-label="Private draft PDF" style={{...panel,position:"fixed",inset:"4vh max(12px,8vw)",zIndex:1000,overflow:"auto",boxShadow:"0 12px 60px #0005"}}><div style={{display:"flex",justifyContent:"space-between",gap:10,flexWrap:"wrap"}}><strong>Draft PDF — not valid for official use</strong><a href={"/api/hr/document-requests/"+encodeURIComponent(pdfPreviewRef)+"/preview"} target="_blank" rel="noopener noreferrer">Open PDF to print / download</a><button type="button" onClick={()=>setPdfPreviewRef(null)}>Close</button></div><iframe title="Exact private draft PDF" src={"/api/hr/document-requests/"+encodeURIComponent(pdfPreviewRef)+"/preview"} referrerPolicy="no-referrer" style={{width:"100%",height:"72vh",border:0}}/></section>}
  {locked&&<div role="alert"><p>Original outcome uncertain. Retry the same command.</p>{pending.current?.proof&&<input aria-label="Current password" type="password" style={field} value={password} onChange={e=>setPassword(e.target.value)}/>}<button disabled={busy||!!pending.current?.proof&&password.length<8} onClick={()=>void run()}>Retry original command</button></div>}
 </section>;
}
