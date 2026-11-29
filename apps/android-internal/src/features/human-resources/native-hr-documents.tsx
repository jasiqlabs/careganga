import {careGangaTheme as hrTheme} from "../../../../../packages/design-tokens/src/index";
import React,{useCallback,useEffect,useRef,useState} from "react";
import {View,Text,TextInput,Pressable,StyleSheet,ActivityIndicator,Modal,ScrollView} from "react-native";
import {File,Paths,UploadType} from "expo-file-system";
import * as DocumentPicker from "expo-document-picker";
import * as Crypto from "expo-crypto";
import {identityRequest} from "../identity-access/http-client";
import {hrLetterBlocks,appendLetterBlock,updateLetterBlock,hrCardVisibleFields,setHrCardField,hrCardFields,type HrLetterKind} from "../../../../../packages/design-tokens/src/hr-letter-format";
import {hrRegisterTabs,hrRegisterCards,hrRegisterMonth,hrRegisterMatches,hrRegisterDatesValid,hrDateValid,hrRegisterDefaults,hrRegisterQuery,readHrRegisterSummary,hrRegisterServerCards,hrBusinessDocumentNo,hrRegisterCsv,type HrRegisterFilters,type HrRegisterSummary} from "../../../../../packages/design-tokens/src/hr-document-register";
import {validHrDocumentDetail,hrDetailDate,hrHistoryLabel,type HrDocumentDetailFields,type HrDocumentDispatchEntry} from "../../../../../packages/design-tokens/src/hr-document-detail";
type Mode="own"|"manage"|"review";
type Template={templateId:string;kind:string;version:number;title:string;body:string;assetsReady:boolean;signatoryName?:string|null};
type Subject={reference:string;label:string;designation:string;branch:string};
type Snapshot={recipient:string;designation:string;branch:string;department?:string|null;hireDate:string;issueDate:string;expiryDate?:string|null;lastWorkingDate?:string|null;templateVersion:number;letterBody?:string};
type DocumentStatus={documentRef:string;status:string;issueRevision:number;canDownload:boolean;canRetry:boolean;receiptStatus:string;canDownloadReceipt?:boolean;dispatch:HrDocumentDispatchEntry[];issuedAt?:string|null};
type Row=HrDocumentDetailFields&{reference:string;caseRef?:string;kind:string;status:string;revision:number;recipient?:string;snapshot?:Snapshot;document?:DocumentStatus|null;canSubmit?:boolean;canReview?:boolean};
const historyKinds=[{value:"ALL",label:"All documents"},{value:"LETTERS",label:"Letters & memos"},{value:"EMPLOYEE_ID",label:"Employee ID cards"}];
const inKind=(row:Row,k:string)=>k==="ALL"||(k==="LETTERS"?row.kind!=="EMPLOYEE_ID":row.kind===k);
const kinds=["APPOINTMENT","OFFER","JOINING","EXPERIENCE","RELIEVING","MEMO","EMPLOYEE_ID"];
const title=(s:string)=>({EMPLOYEE_ID:"Employee ID card",SENT_TO_PROVIDER:"Accepted by provider, delivery pending",IN_APP:"Available in app",RECEIVED_COPY_VERIFIED:"Received copy scan-verified",UNKNOWN_PROVIDER:"Provider outcome uncertain"} as Record<string,string>)[s]??s.toLowerCase().replaceAll("_"," ").replace(/\b\w/g,c=>c.toUpperCase());
const known=(e:unknown)=>!!e&&typeof e==="object"&&"status" in e&&typeof e.status==="number"&&e.status>=400&&e.status<500;
type Command={path:string;body:Record<string,unknown>;proof:boolean};

async function api<T>(token:string,path:string,body?:object):Promise<T>{
 const r=await identityRequest("/api/hr/"+path,{method:body?"POST":"GET",cache:"no-store",headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
 if(!r.ok)throw Object.assign(new Error(r.status===401?"Sign in again.":r.status===403?"Current document permission unavailable.":r.status===409?"Original document or prerequisite changed.":r.status===400?"Check the details.":"Original outcome unconfirmed."),{status:r.status});const v=await r.json();if(!v||typeof v!=="object")throw Error("Original outcome unconfirmed");return v as T;
}
function Button({name,onPress,disabled=false}:{name:string;onPress:()=>void;disabled?:boolean}){return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={[styles.button,disabled&&{opacity:.5}]}><Text>{name}</Text></Pressable>;}
function Field({label,value,onChange,secure=false,multi=false,disabled=false}:{label:string;value:string;onChange:(v:string)=>void;secure?:boolean;multi?:boolean;disabled?:boolean}){return <View><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} editable={!disabled} secureTextEntry={secure} multiline={multi} style={styles.input} value={value} onChangeText={onChange} maxLength={1200}/></View>;}
function Select({label,value,options,onChange,disabled=false}:{label:string;value:string;options:{value:string;label:string}[];onChange:(v:string)=>void;disabled?:boolean}){return <View style={{gap:4}}><Text style={styles.label}>{label}</Text>{options.map(x=><Pressable key={x.value} accessibilityRole="radio" accessibilityState={{checked:x.value===value,disabled}} disabled={disabled} style={[styles.button,value===x.value&&{backgroundColor:"#D1FAE5"}]} onPress={()=>onChange(x.value)}><Text>{x.label}</Text></Pressable>)}</View>;}
const formatOptions=[{"key":"paragraph","label":"Text"},{"key":"heading","label":"Heading"},{"key":"bullet","label":"Bullet"},{"key":"numbered","label":"Numbered list"},{"key":"center","label":"Centered"},{"key":"underline","label":"Underlined"}] as const;
const cardLabels={designation:"Designation",branch:"Branch",issueDate:"Issue date"};
function LetterBodyPreview({value}:{value:string}){
 let number=0;return <View>{hrLetterBlocks(value).map((b,i)=>{if(b.kind==="numbered")number++;else number=0;return <Text key={i} style={{fontWeight:b.kind==="heading"?"700":"400",fontSize:b.kind==="heading"?16:13,color:b.kind==="heading"?hrTheme.primary:hrTheme.text,paddingLeft:b.kind==="bullet"||b.kind==="numbered"?14:0,textAlign:b.kind==="center"?"center":"left",textDecorationLine:b.kind==="underline"?"underline":"none",marginVertical:3}}>{b.kind==="bullet"?"• ":b.kind==="numbered"?number+". ":""}{b.text||" "}</Text>})}</View>;
}
function NativeLetterEditor({value,onChange,disabled}:{value:string;onChange:(v:string)=>void;disabled:boolean}){
 const [structured,setStructured]=useState(true);
 return <View style={{gap:8}}><Text style={styles.label}>Letter body and terms</Text><Button name={structured?"Edit source text":"Edit formatted blocks"} disabled={disabled} onPress={()=>setStructured(v=>!v)}/>
 {structured?<View style={{gap:8}}>{hrLetterBlocks(value).map((b,i)=><View key={i} style={styles.item}><View style={{flexDirection:"row",flexWrap:"wrap",gap:5}}>{formatOptions.map(f=><Pressable key={f.key} disabled={disabled} accessibilityRole="button" accessibilityState={{selected:b.kind===f.key,disabled}} style={[styles.button,{paddingHorizontal:8,backgroundColor:b.kind===f.key?hrTheme.primary:hrTheme.selectedSurface}]} onPress={()=>onChange(updateLetterBlock(value,i,f.key,b.text))}><Text style={{color:b.kind===f.key?hrTheme.primaryText:hrTheme.text}}>{f.label}</Text></Pressable>)}</View><Field label={"Letter block "+(i+1)} disabled={disabled} value={b.text} onChange={v=>onChange(updateLetterBlock(value,i,b.kind,v))}/></View>)}<View style={{flexDirection:"row",flexWrap:"wrap",gap:6}}>{formatOptions.map(f=><Button key={f.key} name={"Add "+f.label.toLowerCase()} disabled={disabled} onPress={()=>onChange(appendLetterBlock(value,f.key))}/>)}</View></View>:<Field label="Letter body source text" value={value} onChange={v=>onChange(v.slice(0,1200))} multi disabled={disabled}/>}
 <Text>{value.length}/1200 characters · exact approved formatting applied in protected PDF.</Text></View>;
}
function NativeReceiptUpload({token,id,disabled,onVerified,onExpired,assetType,onClear,staff=false}:{token:string;id?:string;disabled:boolean;onVerified:(fileRef?:string)=>void;onExpired:()=>void;assetType?:"SIGNATURE"|"SEAL";onClear?:()=>void;staff?:boolean}){
 const [picked,setPicked]=useState<{uri:string;mime:string;size:number;name:string}|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const original=useRef<{key:string;hash:string;upload?:string}|null>(null);
 useEffect(()=>()=>{if(picked)try{new File(picked.uri).delete();}catch{}},[picked]);
 const choose=async()=>{if(busy||disabled)return;try{const result=await DocumentPicker.getDocumentAsync({type:assetType?["image/jpeg","image/png"]:["application/pdf","image/jpeg","image/png"],multiple:false,copyToCacheDirectory:true});
  if(result.canceled)return;const f=result.assets[0];if(!f.mimeType||!(assetType?["image/jpeg","image/png"]:["application/pdf","image/jpeg","image/png"]).includes(f.mimeType)||!f.size||f.size>(assetType?2097152:10485760)){try{new File(f.uri).delete();}catch{}setMessage(assetType?"Choose a JPEG or PNG under 2 MB.":"Choose a PDF, JPEG or PNG under 10 MB.");return;}
  setPicked({uri:f.uri,mime:f.mimeType,size:f.size,name:f.name});original.current=null;onClear?.();setMessage("");
 }catch{setMessage("Private file picker unavailable.");}};
 const upload=async()=>{if(!picked||busy||disabled)return;setBusy(true);setMessage("");
  try{const file=new File(picked.uri),digest=await file.digest("SHA-256");if(!/^[a-f0-9]{64}$/.test(digest))throw Error("Original file checksum unavailable.");
   const cmd:{key:string;hash:string;upload?:string}=original.current?.hash===digest?original.current:{key:Crypto.randomUUID(),hash:digest};original.current=cmd;
   const path=assetType?"document-templates/assets":(staff?"issued-documents/":"me/documents/")+id+"/receipt-uploads";
   if(cmd.upload){const status=await api<{cleanVerified:boolean;fileRef?:string}>(token,path+"/"+cmd.upload);if(status.cleanVerified&&(!assetType||status.fileRef)){onVerified(status.fileRef);setMessage("Secure file scan verified.");return;}
    const oldState=(status as {status?:string}).status;
    if(oldState==="REJECTED"||oldState==="EXPIRED"){original.current=null;setMessage("The previous secure file request ended. Choose the file again.");return;}
    const recovered=await api<{cleanVerified:boolean;fileRef?:string;status?:string}>(token,path+"/"+cmd.upload+"/confirm",{});
    if(recovered.cleanVerified&&(!assetType||recovered.fileRef)){onVerified(recovered.fileRef);setMessage("Secure file scan verified.");return;}
    if(recovered.status==="EXPIRED_OR_REJECTED"||recovered.status==="REJECTED"){original.current=null;setMessage("The previous secure file request ended. Choose the file again.");return;}
   }
   const grant=await api<{uploadRef:string;status:string;cleanVerified:boolean;fileRef?:string;uploadUrl?:string;uploadHeaders?:Record<string,string>}>(token,path,{requestKey:cmd.key,mime:picked.mime,sizeBytes:picked.size,sha256:digest,...(assetType?{assetType}:{})});
   cmd.upload=grant.uploadRef;if(grant.cleanVerified&&(!assetType||grant.fileRef)){onVerified(grant.fileRef);setMessage("Secure file scan verified.");return;}
   if(grant.status!=="UPLOAD_READY"||!grant.uploadUrl||!grant.uploadHeaders||!grant.uploadUrl.startsWith("https://"))throw Error("Secure upload unavailable. No copy was accepted.");
   const task=file.createUploadTask(grant.uploadUrl,{httpMethod:"PUT",uploadType:UploadType.BINARY_CONTENT,mimeType:picked.mime,headers:grant.uploadHeaders,sessionType:"foreground"});
   let result;try{result=await task.uploadAsync();}finally{task.release();}
   const checked=await api<{cleanVerified:boolean;fileRef?:string}>(token,path+"/"+cmd.upload+"/confirm",{});if(!checked.cleanVerified)throw Error(result.status<200||result.status>=300?"Transfer unconfirmed. Retry the same file.":"The original scan has not verified the received copy.");
   if(assetType&&!checked.fileRef)throw Error("Original asset reference was not confirmed.");onVerified(checked.fileRef);setMessage("Secure file scan verified.");
  }catch(e){if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();setMessage(e&&typeof e==="object"&&"status" in e&&e.status===401?"Sign in again.":e&&typeof e==="object"&&"status" in e&&e.status===403?"Your current document permission does not allow this file.":"Secure file outcome unconfirmed. Retry the same selected file or refresh.");}finally{setBusy(false);}
 };
 return <View style={styles.item}><Button name={picked?"Chosen: "+picked.name:assetType?"Choose "+title(assetType)+" image":"Choose signed received copy"} disabled={busy||disabled} onPress={()=>void choose()}/>
 <Button name={busy?"Checking private file…":assetType?"Upload and verify "+title(assetType):"Upload and verify received copy"} disabled={!picked||busy||disabled} onPress={()=>void upload()}/>{!!message&&<Text accessibilityRole="alert">{message}</Text>}</View>;
}
export function NativeHrDocuments({token,onExpired,mode,canIssue=false,canApproveTemplate=false,canRevoke=false}:{token:string;onExpired:()=>void;mode:Mode;canIssue?:boolean;canApproveTemplate?:boolean;canRevoke?:boolean}){

 const route=mode==="own"?"me/documents":mode==="manage"?"document-requests":"document-reviews";
 const [workspace,setWorkspace]=useState<"register"|"create"|"template">("register"),[historyKind,setHistoryKind]=useState("ALL");
 const [rows,setRows]=useState<Row[]>([]),[templates,setTemplates]=useState<Template[]>([]),[people,setPeople]=useState<Subject[]>([]);
 const [kind,setKind]=useState("APPOINTMENT"),[search,setSearch]=useState(""),[subject,setSubject]=useState(""),[template,setTemplate]=useState("");
 const [issueDate,setIssueDate]=useState(""),[expiry,setExpiry]=useState(""),[heading,setHeading]=useState(""),[terms,setTerms]=useState(""),[password,setPassword]=useState("");
 const [letterBody,setLetterBody]=useState<string|null>(null);
 const [signatoryName,setSignatoryName]=useState(""),[signatureRef,setSignatureRef]=useState(""),[sealRef,setSealRef]=useState("");
 const [selected,setSelected]=useState<Row|null>(null),[offset,setOffset]=useState(0),[more,setMore]=useState(false),[filter,setFilter]=useState("ALL"),[historySearch,setHistorySearch]=useState("");
 const [registerType,setRegisterType]=useState("ALL"),[department,setDepartment]=useState("ALL"),[dateFrom,setDateFrom]=useState(""),[dateTo,setDateTo]=useState("");
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[locked,setLocked]=useState(false),[message,setMessage]=useState("");
 const [registerReadFailed,setRegisterReadFailed]=useState(false);
 const [registerSummary,setRegisterSummary]=useState<HrRegisterSummary|null>(null),[pageSize,setPageSize]=useState(10);
 const [applied,setApplied]=useState<HrRegisterFilters>(hrRegisterDefaults);
 const [exporting,setExporting]=useState(false);
 const [picked,setPicked]=useState<string[]>([]);
 const [detailPanel,setDetailPanel]=useState<"history"|"upload"|"dispatch"|null>(null);
 useEffect(()=>{setDetailPanel(null);},[selected?.reference,selected?.document?.documentRef]);
 const serverMode=mode==="manage",limit=serverMode?pageSize:25;
 const pending=useRef<Command|null>(null),running=useRef(false),generation=useRef(0),personRead=useRef(0);
 const request=useCallback(<T,>(p:string,v?:object)=>api<T>(token,p,v),[token]);
 const fail=useCallback((e:unknown)=>{if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();setMessage(e instanceof Error?e.message:"Original outcome unconfirmed");},[onExpired]);
 const refresh=useCallback(async()=>{const g=++generation.current;setRows([]);setMore(false);setLoading(true);setRegisterReadFailed(false);
  try{const suffix=serverMode?hrRegisterQuery(offset,limit,historyKind,undefined,applied):"?offset="+offset;
   const v=await request<{items:Row[];hasMore:boolean;register?:unknown}>(route+suffix);
   const summary=serverMode?readHrRegisterSummary(v.register):null;
   if(!Array.isArray(v.items)||v.items.length>limit||(serverMode&&!summary))throw Error("Document history unavailable");
   if(g===generation.current){setRows(v.items);setMore(v.hasMore===true);setRegisterSummary(summary);}}
  catch(e){if(g===generation.current){setRegisterReadFailed(true);setRegisterSummary(null);setSelected(null);fail(e);}}finally{if(g===generation.current)setLoading(false);}
 },[route,offset,request,fail,serverMode,limit,historyKind,applied]);
 useEffect(()=>{void refresh();return()=>{generation.current++;};},[refresh]);
 useEffect(()=>{setSelected(null);},[mode,token]);
 const loadTemplates=useCallback(async()=>{if(mode!=="manage")return;try{const v=await request<{items:Template[]}>("document-templates");setTemplates(v.items);}catch(e){fail(e);}},[mode,request,fail]);
 useEffect(()=>{void loadTemplates();},[loadTemplates]);
 const loadPeople=useCallback(async(k:string,q:string)=>{if(mode!=="manage")return;const g=++personRead.current;setPeople([]);
  try{const v=await request<{items:Subject[]}>("document-subjects?kind="+encodeURIComponent(k)+"&search="+encodeURIComponent(q));if(!Array.isArray(v.items))throw Error("Eligible recipients could not be verified.");if(g===personRead.current){setPeople(v.items);setSubject(old=>v.items.some(x=>x.reference===old)?old:"");}}catch(e){if(g===personRead.current)fail(e);}
 },[mode,request,fail]);
 useEffect(()=>{void loadPeople(kind,"");return()=>{personRead.current++;};},[kind,loadPeople]);
 const current=templates.find(x=>x.kind===kind),chosen=templates.find(x=>x.templateId===template&&x.kind===kind&&x.assetsReady),person=people.find(x=>x.reference===subject);
 useEffect(()=>{if(mode==="manage"&&current?.assetsReady&&!chosen)setTemplate(current.templateId);},[mode,current,chosen]);
 useEffect(()=>{setLetterBody(null);},[kind,template]);
 const changeKind=(v:string)=>{setKind(v);setSubject("");setTemplate("");setPeople([]);setSearch("");setHeading("");setTerms("");setExpiry("");setSignatoryName("");setSignatureRef("");setSealRef("");};
 const readDetail=async(ref:string)=>{if(!hrBusinessDocumentNo(ref))throw Error("Choose the original document.");const v=await request<Row>("document-requests/"+encodeURIComponent(ref));if(!validHrDocumentDetail(v,ref))throw Error("Document details could not be verified.");return v;};
 const run=async(path?:string,body?:Record<string,unknown>,proof=false)=>{
  if(running.current)return;let cmd=pending.current;
  if(!cmd){if(!path||!body)return;if(proof&&password.length<8){setMessage("Confirm current password.");return;}cmd={path,body,proof};pending.current=cmd;}
  if(cmd.proof&&password.length<8){setMessage("Confirm current password.");return;}
  running.current=true;setBusy(true);setMessage("");
  try{const v=await request<Record<string,unknown>>(cmd.path,{...cmd.body,...(cmd.proof?{currentPassword:password}:{})});
   if(!v.reference&&!v.status&&!v.documentRef&&!v.confirmed)throw Error("Original outcome unconfirmed");
   const previous=selected?.reference;
   pending.current=null;setLocked(false);setPassword("");setSelected(null);await refresh();await loadTemplates();
   if(cmd.path==="document-requests"&&typeof v.reference==="string"&&v.kind===kind&&v.status==="DRAFT"&&Number.isInteger(v.revision)&&v.snapshot&&typeof v.snapshot==="object"){
    // Original server-confirmed draft: guide directly into preview/submit, with no duplicate save.
    setSelected({...v,canSubmit:true} as Row);setWorkspace("register");setHistoryKind("ALL");setFilter("ALL");setRegisterType("ALL");setDepartment("ALL");setDateFrom("");setDateTo("");setHistorySearch("");setApplied(hrRegisterDefaults);setOffset(0);setMessage("Draft saved. Open the private preview, then submit for review.");
   }else setMessage("Recorded outcome: "+title(String(v.status??"Confirmed")));
   const detailRef=mode==="manage"?(cmd.path==="document-requests"&&typeof v.reference==="string"?v.reference:previous):undefined;
   if(detailRef){try{setSelected(await readDetail(detailRef));}catch{setMessage("The command was recorded. Document details could not be refreshed; reopen the register to verify.");}}
  }catch(e){fail(e);setPassword("");if(!locked&&known(e)){pending.current=null;setLocked(false);}else setLocked(true);}
  finally{running.current=false;setBusy(false);}
 };
 const save=()=>{if(!person||!chosen||!hrDateValid(issueDate)||(kind==="EMPLOYEE_ID"&&(!hrDateValid(expiry)||expiry<=issueDate))||(letterBody!==null&&kind!=="EMPLOYEE_ID"&&letterBody.trim().length<20)){setMessage("Choose recipient, approved template and dates.");return;}
  void run("document-requests",{requestKey:Crypto.randomUUID(),kind,subjectReference:subject,templateId:chosen.templateId,templateVersion:chosen.version,issueDate,...(kind==="EMPLOYEE_ID"?{expiryDate:expiry}:letterBody===null?{}:{letterBody})});};
 const approveTemplate=()=>void run("document-templates/approve",{kind,title:heading,body:terms,signatoryName,signatureFileRef:signatureRef,sealFileRef:sealRef,expectedVersion:current?.version??0,requestKey:Crypto.randomUUID()},true);
 const open=async(x:Row)=>{if(running.current||locked)return;if(mode==="own"){setSelected(x);return;}if(mode==="review"&&!x.caseRef)return;running.current=true;setBusy(true);setSelected(null);setPassword("");
  try{setSelected(mode==="manage"?await readDetail(x.reference):await request<Row>(route+"/"+x.caseRef));}catch(e){fail(e);}finally{running.current=false;setBusy(false);}};
 const blocked=busy||locked||exporting,registerRows=rows.filter(x=>inKind(x,historyKind));
 const departments=serverMode?registerSummary?.departments??[]:Array.from(new Set(registerRows.map(x=>x.snapshot?.department).filter((x):x is string=>typeof x==="string"&&!!x.trim()))).sort();
 const invalidDates=!hrRegisterDatesValid(dateFrom,dateTo);
 const visible=serverMode?registerRows:registerRows.filter(x=>hrRegisterMatches(x,{type:registerType,department,from:dateFrom,to:dateTo,status:filter,search:historySearch},title(x.kind)));
 const cards=serverMode&&registerSummary?hrRegisterServerCards(registerSummary):hrRegisterCards(registerRows,hrRegisterMonth());
 const visibleRefs=visible.map(row=>hrBusinessDocumentNo(row.reference)).filter(Boolean);
 const fingerprint=visibleRefs.join("|");
 useEffect(()=>{setPicked([]);},[fingerprint,offset,applied.status]);
 const chosen=visible.filter(row=>picked.includes(hrBusinessDocumentNo(row.reference)));
 const allPicked=visibleRefs.length>0&&visibleRefs.every(ref=>picked.includes(ref));
 const applyFilters=()=>{if(invalidDates||blocked)return;setSelected(null);setOffset(0);setApplied({type:registerType,department,from:dateFrom,to:dateTo,status:filter,search:historySearch});};
 const exportRegister=async(selection:Row[]=[])=>{if(!serverMode||blocked||running.current||loading||registerReadFailed||!registerSummary)return;
  const expected=selection.length||registerSummary.filtered;
  if(expected===0){setMessage("No matching documents to export.");return;}
  if(expected>1000){setMessage("Narrow the filters to 1,000 documents or fewer before exporting.");return;}
  running.current=true;setExporting(true);setMessage("");
  let file:File|undefined;
  try{const collected:Row[]=[],seen=new Set<string>();let more=true;
   if(selection.length){
    const selectedRefs=new Set(selection.map(x=>hrBusinessDocumentNo(x.reference)));
    const page=await request<{items:Row[];hasMore:boolean;register?:unknown}>(route+hrRegisterQuery(offset,limit,historyKind,undefined,applied));
    const totals=readHrRegisterSummary(page.register);
    if(!totals||!Array.isArray(page.items)||totals.filtered!==registerSummary.filtered||selectedRefs.has(""))throw Error("The register changed. Refresh and try again.");
    collected.push(...page.items.filter(row=>selectedRefs.has(hrBusinessDocumentNo(row.reference))));
    more=false;
   }else for(let pos=0;more&&pos<1000;pos+=50){
    const page=await request<{items:Row[];hasMore:boolean;register?:unknown}>(route+hrRegisterQuery(pos,50,historyKind,undefined,applied));
    const totals=readHrRegisterSummary(page.register);
    if(!totals||totals.filtered!==expected||!Array.isArray(page.items)||page.items.length>50)throw Error("The register changed. Refresh and try again.");
    for(const row of page.items){const ref=hrBusinessDocumentNo(row.reference);if(!ref||seen.has(ref))throw Error("The register changed. Refresh and try again.");seen.add(ref);collected.push(row);}
    more=page.hasMore===true;if(more&&page.items.length!==50)throw Error("Export could not be verified.");
   }
   if(more||collected.length!==expected)throw Error("The register changed. Refresh and try again.");
   const csv=hrRegisterCsv(collected,title);
   file=new File(Paths.cache,"careganga-document-register-"+Crypto.randomUUID()+".csv");file.create();await file.write(csv);await file.preview({title:"Private document register CSV"});
   setMessage("Export prepared for "+collected.length+" authorized matching documents.");
  }catch(e){fail(e);}finally{if(file)try{file.delete();}catch{}running.current=false;setExporting(false);}
 };
 const act=(path:string,proof=false,body:Record<string,unknown>={})=>void run(path,body,proof);
 const key=()=>Crypto.randomUUID();
 
 const preview=async(id:string,receipt=false,draft=false)=>{if(running.current||locked)return;running.current=true;setBusy(true);let file:File|undefined;
  try{const r=await identityRequest("/api/hr/"+(draft?"document-requests/":mode==="own"?"me/documents/":"issued-documents/")+id+(draft?"/preview":receipt?"/receipt-file":"/file"),{method:"GET",cache:"no-store",headers:{Authorization:"Bearer "+token}});
   if(!r.ok)throw Object.assign(new Error("Private document unavailable"),{status:r.status});const mime=r.headers.get("content-type")?.split(";")[0];if(!mime||!(receipt?["application/pdf","image/jpeg","image/png"]:["application/pdf"]).includes(mime))throw Error("Invalid original private file");
   const len=r.headers.get("content-length");if(len&&Number(len)>10485760)throw Error("PDF exceeds limit");const bytes=new Uint8Array(await r.arrayBuffer());if(bytes.length<1||bytes.length>10485760)throw Error("Private file exceeds limit");
   file=new File(Paths.cache,"careganga-employee-"+Crypto.randomUUID()+"."+(mime==="application/pdf"?"pdf":mime==="image/png"?"png":"jpg"));file.create();await file.write(bytes);await file.preview({title:draft?"Draft preview — not valid":receipt?"Private received copy":"Private employee document"});
  }catch(e){fail(e);}finally{try{file?.delete();}catch{}running.current=false;setBusy(false);}
 };
 return <View style={styles.card}><Text style={styles.title}>{mode==="own"?"My documents & ID":mode==="manage"?"Employee letters, memos & ID cards":"Employee document approvals"}</Text>
 <Button name="Refresh" disabled={blocked||loading} onPress={()=>{setSelected(null);void refresh();}}/>{!!message&&<Text accessibilityRole="alert">{message}</Text>}
 {mode==="manage"&&<View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>{([{key:"register",label:"Document register"},{key:"create",label:"Create letter / ID"},...(canApproveTemplate?[{key:"template",label:"Template approval"}]:[])] as {key:"register"|"create"|"template";label:string}[]).map(x=><Pressable key={x.key} accessibilityRole="button" accessibilityState={{selected:workspace===x.key,disabled:blocked}} disabled={blocked} onPress={()=>{setWorkspace(x.key);setSelected(null);setMessage("");}} style={[styles.button,{paddingHorizontal:12,backgroundColor:workspace===x.key?hrTheme.primary:hrTheme.selectedSurface}]}><Text style={{color:workspace===x.key?hrTheme.primaryText:hrTheme.text}}>{x.label}</Text></Pressable>)}</View>}
 {mode==="manage"&&<View style={[styles.item,{display:workspace==="create"?"flex":"none"}]}><Text style={styles.label}>New document</Text>
 <Select label="Document type" value={kind} options={kinds.map(k=>({value:k,label:title(k)}))} onChange={changeKind} disabled={blocked}/>
 <Field label="Search eligible recipient" value={search} onChange={setSearch} disabled={blocked}/><Button name="Search" disabled={blocked} onPress={()=>void loadPeople(kind,search)}/>
 <Select label="Recipient" value={subject} options={people.map(x=>({value:x.reference,label:x.label+" · "+x.designation+" · "+x.branch}))} onChange={setSubject} disabled={blocked}/>
 <Select label="Approved template" value={template} options={templates.filter(x=>x.kind===kind&&x.assetsReady).map(x=>({value:x.templateId,label:x.title+" · Version "+x.version}))} onChange={setTemplate} disabled={blocked}/>
 {!current?.assetsReady&&<Text>No issue-ready template. {canApproveTemplate?"Approve the template and verified signature/seal below first.":"Ask an authorized template approver to complete it."}</Text>}
 <Field label="Issue date (YYYY-MM-DD)" value={issueDate} onChange={setIssueDate} disabled={blocked}/>{kind==="EMPLOYEE_ID"&&<Field label="Expiry date (YYYY-MM-DD)" value={expiry} onChange={setExpiry} disabled={blocked}/>}
 {chosen&&kind!=="EMPLOYEE_ID"&&<><NativeLetterEditor value={letterBody??chosen.body} onChange={setLetterBody} disabled={blocked}/><Button name="Restore approved template text" disabled={blocked} onPress={()=>setLetterBody(null)}/><Text>Customized terms are frozen with the original request and independently approved.</Text></>}
 {person&&chosen&&<View style={styles.item}><Text style={styles.label}>CareGanga Foundation · Draft preview</Text><Text>{chosen.title}</Text><Text>{person.label} · {person.designation} · {person.branch}</Text><Text>{issueDate||"Date not selected"}</Text>{kind==="EMPLOYEE_ID"?<Text>Required identity and validity · Optional: {hrCardVisibleFields(chosen.body).map(k=>cardLabels[k]).join(", ")||"None"}</Text>:<LetterBodyPreview value={letterBody??chosen.body}/>}{kind==="EMPLOYEE_ID"&&<Text>Expiry: {expiry} · Back verification code after issue</Text>}<Text>Not an issued PDF.</Text></View>}
 <Button name="Save draft" disabled={blocked||!person||!chosen||!hrDateValid(issueDate)||(kind==="EMPLOYEE_ID"&&(!hrDateValid(expiry)||expiry<=issueDate))} onPress={save}/></View>}
 {mode==="manage"&&canApproveTemplate&&<View style={[styles.item,{display:workspace==="template"?"flex":"none"}]}><Text style={styles.label}>Approve template — {title(kind)}</Text><Text>Current version: {current?.version??0}</Text>{current&&<Button name="Load current template" disabled={blocked} onPress={()=>{setHeading(current.title);setTerms(current.body);setSignatoryName(current.signatoryName??"");}}/>}<Field label="Heading" value={heading} onChange={setHeading} disabled={blocked}/>{kind==="EMPLOYEE_ID"?<><Field label="Approved card template notes" value={terms} onChange={v=>setTerms(v.slice(0,1200))} multi disabled={blocked}/><Text style={styles.label}>Optional display fields</Text>{hrCardFields.map(k=><Pressable key={k} accessibilityRole="checkbox" accessibilityState={{checked:hrCardVisibleFields(terms).includes(k),disabled:blocked}} disabled={blocked} onPress={()=>setTerms(v=>setHrCardField(v,k,!hrCardVisibleFields(v).includes(k)))} style={styles.button}><Text>{hrCardVisibleFields(terms).includes(k)?"✓ ":"○ "}{cardLabels[k]}</Text></Pressable>)}<Text>Photo, employee name/code, validity and verification remain required.</Text></>:<NativeLetterEditor value={terms} onChange={setTerms} disabled={blocked}/>} <View style={styles.item}><Text style={styles.label}>Draft template preview</Text><Text>{heading||"Letter heading"}</Text>{kind==="EMPLOYEE_ID"?<Text>Identity and validity required · Optional: {hrCardVisibleFields(terms).map(k=>cardLabels[k]).join(", ")||"None"}</Text>:<LetterBodyPreview value={terms}/>}<Text>Signature, seal and final recipient appear only through protected issuance.</Text></View><Field label="Authorized signatory name" value={signatoryName} onChange={setSignatoryName} disabled={blocked}/><Text>Only use signature and seal images you are authorized to approve.</Text><NativeReceiptUpload key={kind+"-signature"} token={token} assetType="SIGNATURE" disabled={blocked} onExpired={onExpired} onClear={()=>setSignatureRef("")} onVerified={ref=>setSignatureRef(ref??"")}/><NativeReceiptUpload key={kind+"-seal"} token={token} assetType="SEAL" disabled={blocked} onExpired={onExpired} onClear={()=>setSealRef("")} onVerified={ref=>setSealRef(ref??"")}/><Field label="Current password" value={password} onChange={setPassword} secure disabled={blocked}/><Button name="Approve version" disabled={blocked||heading.trim().length<10||terms.trim().length<20||signatoryName.trim().length<2||!signatureRef||!sealRef||password.length<8} onPress={approveTemplate}/></View>}
 <View style={{display:mode==="manage"&&workspace!=="register"?"none":"flex",gap:10}}><View style={{flexDirection:"row",flexWrap:"wrap",gap:6}}>{historyKinds.map(k=><Pressable key={k.value} accessibilityRole="button" accessibilityState={{selected:historyKind===k.value,disabled:blocked}} disabled={blocked} onPress={()=>{setHistoryKind(k.value);setRegisterType("ALL");setDepartment("ALL");setOffset(0);setApplied(f=>({...f,type:"ALL",department:"ALL"}));setSelected(null);}} style={[styles.button,{paddingHorizontal:10,backgroundColor:historyKind===k.value?hrTheme.primary:hrTheme.selectedSurface}]}><Text style={{color:historyKind===k.value?hrTheme.primaryText:hrTheme.text}}>{k.label}</Text></Pressable>)}</View>
 {mode!=="review"&&<View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>{cards.map(k=><View key={k.label} style={[styles.card,{flexBasis:"46%",flexGrow:1,padding:10}]}><Text>{k.label}{serverMode?"":" · this page"}</Text><Text style={styles.title}>{loading||registerReadFailed||(serverMode&&!registerSummary)?"—":k.count}</Text></View>)}</View>}
 <View style={{flexDirection:"row",flexWrap:"wrap",gap:6}}>{hrRegisterTabs.map(t=><Pressable key={t.value} accessibilityRole="button" accessibilityState={{selected:filter===t.value,disabled:blocked}} disabled={blocked} style={[styles.button,filter===t.value&&{backgroundColor:hrTheme.selectedSurface}]} onPress={()=>{setFilter(t.value);setApplied(f=>({...f,status:t.value}));setOffset(0);setSelected(null);}}><Text>{t.value==="ALL"&&historyKind!=="LETTERS"?"All documents":t.label}</Text></Pressable>)}</View>
 <Field label={serverMode?"Search memo number, recipient or subject":"Search current document page"} value={historySearch} onChange={v=>setHistorySearch(v.slice(0,80))} disabled={blocked}/>
 <Select label="Document type" value={registerType} options={[{value:"ALL",label:"All types"},...kinds.filter(k=>historyKind==="ALL"||(historyKind==="LETTERS"?k!=="EMPLOYEE_ID":k==="EMPLOYEE_ID")).map(k=>({value:k,label:title(k)}))]} onChange={setRegisterType} disabled={blocked}/>
 <Select label={serverMode?"Department":"Department (current page)"} value={department} options={[{value:"ALL",label:"All departments"},...departments.map(d=>({value:d,label:d}))]} onChange={setDepartment} disabled={blocked}/>
 <Field label="Issue date from (YYYY-MM-DD)" value={dateFrom} onChange={v=>setDateFrom(v.slice(0,10))} disabled={blocked}/><Field label="Issue date to (YYYY-MM-DD)" value={dateTo} onChange={v=>setDateTo(v.slice(0,10))} disabled={blocked}/>{invalidDates&&<Text accessibilityRole="alert">Enter valid dates with the end on or after the start.</Text>}
 <Button name="Clear filters" disabled={blocked} onPress={()=>{setRegisterType("ALL");setDepartment("ALL");setDateFrom("");setDateTo("");setFilter("ALL");setHistorySearch("");setOffset(0);setApplied(hrRegisterDefaults);setSelected(null);}}/>
  <Select label={serverMode?"Document status":"Filter current page"} value={filter} options={["ALL","DRAFT","SUBMITTED","APPROVED","PENDING","ISSUED","REVOKED","UNKNOWN","RETURNED","REJECTED","DISPATCHED","ACKNOWLEDGED","RECEIVED_COPY_VERIFIED"].map(s=>({value:s,label:title(s)}))} onChange={setFilter} disabled={blocked}/>
 {serverMode&&<View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}><Button name="Filter" disabled={blocked||invalidDates} onPress={applyFilters}/><Button name={exporting?"Preparing export…":chosen.length?"Export ("+chosen.length+")":"Export"} disabled={blocked||loading||registerReadFailed||!registerSummary?.filtered} onPress={()=>void exportRegister(chosen)}/></View>}
 {loading?<ActivityIndicator/>:registerReadFailed?<View accessibilityRole="alert"><Text>Document history could not be verified. Refresh to retry.</Text><Button name="Retry document history" disabled={blocked} onPress={()=>void refresh()}/></View>:!visible.length&&<Text>No documents in this view.</Text>}
 {serverMode&&!loading&&!registerReadFailed&&visibleRefs.length>0&&<Pressable accessibilityRole="checkbox" accessibilityState={{checked:allPicked,disabled:blocked}} disabled={blocked} style={styles.button} onPress={()=>setPicked(allPicked?[]:visibleRefs)}><Text>{allPicked?"✓ ":"○ "}Select all on this page</Text></Pressable>}
 {visible.map(x=><View key={x.reference} style={styles.item}>{serverMode&&!!hrBusinessDocumentNo(x.reference)&&<Pressable accessibilityRole="checkbox" accessibilityState={{checked:picked.includes(x.reference),disabled:blocked}} disabled={blocked} onPress={()=>setPicked(old=>old.includes(x.reference)?old.filter(ref=>ref!==x.reference):[...old,x.reference])} style={styles.button}><Text>{picked.includes(x.reference)?"✓ ":"○ "}Select {hrBusinessDocumentNo(x.reference)}</Text></Pressable>}<Text style={styles.label}>{title(x.kind)} · {x.snapshot?.recipient??x.recipient}</Text>{!!hrBusinessDocumentNo(x.reference)&&<Text>{hrBusinessDocumentNo(x.reference)}</Text>}<Text>{x.snapshot?.department??"Department not available"} · {x.snapshot?.issueDate??"Date not available"} · {title(x.document?.status??x.status)}</Text><Button name="View details" disabled={blocked} onPress={()=>void open(x)}/></View>)}
 {serverMode&&registerSummary&&!loading&&!registerReadFailed&&<><Text>Showing {visible.length?offset+1:0}–{visible.length?offset+visible.length:0} of {registerSummary.filtered} records</Text><Select label="Records per page" value={String(pageSize)} options={[10,25,50].map(v=>({value:String(v),label:String(v)}))} disabled={blocked} onChange={v=>{setPageSize(Number(v));setOffset(0);setSelected(null);}}/></>}
 {offset>0&&<Button name="Previous" disabled={blocked||loading} onPress={()=>{setSelected(null);setOffset(v=>Math.max(0,v-limit));}}/>}{more&&<Button name="Next" disabled={blocked||loading} onPress={()=>{setSelected(null);setOffset(v=>v+limit);}}/>}
 </View><Modal visible={!!selected} animationType="slide" onRequestClose={()=>{if(!blocked&&!running.current)setSelected(null);}}><View style={{flex:1,backgroundColor:hrTheme.surface}}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:16,gap:10}}>{!!message&&<Text accessibilityRole="alert">{message}</Text>}{selected&&<View style={styles.item}><Text style={styles.title}>{selected.kind==="EMPLOYEE_ID"?"ID Card Details":"Memo Details"}</Text><Text style={{color:hrTheme.primary,fontWeight:"700"}}>{hrBusinessDocumentNo(selected.reference)||title(selected.kind)}</Text><Text>{title(selected.status)}</Text>
 {mode==="manage"&&<View style={[styles.card,{gap:8}]}><Text style={styles.label}>Quick Actions</Text>
 {selected.document?.canDownload&&canIssue&&selected.document.receiptStatus!=="RECEIVED_COPY_VERIFIED"&&<Button name="Upload Received Copy" disabled={blocked} onPress={()=>setDetailPanel("upload")}/>}
 {selected.document?.canDownload&&canIssue&&<Button name="Dispatch Letter" disabled={blocked} onPress={()=>setDetailPanel("dispatch")}/>}
 {(selected.document?.canDownload||["DRAFT","SUBMITTED","APPROVED"].includes(selected.status))&&<Button name="View Letter" disabled={blocked} onPress={()=>{if(selected.document?.canDownload)void preview(selected.document.documentRef);else void preview(selected.reference,false,true);}}/>}
 <Button name={detailPanel==="history"?"Close History":"View History"} disabled={blocked} onPress={()=>setDetailPanel(old=>old==="history"?null:"history")}/></View>}
 {selected.snapshot?.letterBody!==undefined&&<View style={styles.item}><Text style={styles.label}>Exact requested letter body — frozen for review</Text><LetterBodyPreview value={selected.snapshot.letterBody}/></View>}
 {selected.snapshot&&<><Text>{selected.snapshot.recipient} · {selected.snapshot.designation} · {selected.snapshot.branch}</Text><Text>Department: {selected.snapshot.department??"Not available"}</Text><Text>Joining: {hrDetailDate(selected.snapshot.hireDate)} · Issue: {hrDetailDate(selected.snapshot.issueDate)}</Text>{!!selected.snapshot.expiryDate&&<Text>Expiry: {selected.snapshot.expiryDate}</Text>}{!!selected.snapshot.lastWorkingDate&&<Text>Last working date: {selected.snapshot.lastWorkingDate}</Text>}</>}
 {mode==="manage"&&detailPanel==="history"&&<><View style={styles.card}><Text style={styles.label}>Approval History</Text>{selected.history===undefined?<Text>History has not been loaded.</Text>:selected.history.length?selected.history.map((e,i)=><View key={e.at+e.action+i} style={styles.item}><Text style={styles.label}>{hrHistoryLabel(e.action)}</Text><Text>{e.actor??"Actor unavailable"} · {hrDetailDate(e.at,true)}</Text></View>):<Text>No recorded approval events.</Text>}{selected.historyTruncated&&<Text>Additional history is not shown.</Text>}</View>
 <View style={styles.card}><Text style={styles.label}>Dispatch Details</Text>{selected.history===undefined?<Text>Dispatch history has not been loaded.</Text>:selected.document?.dispatch.length?selected.document.dispatch.map((e,i)=><View key={e.channel+i}><Text>{title(e.channel)} · {title(e.status)}</Text><Text>Requested: {hrDetailDate(e.requestedAt,true)} · {e.actor??"Actor unavailable"}</Text></View>):<Text>Not dispatched yet.</Text>}<Text>Provider acceptance is not proof of delivery. Tracking number: —</Text>{selected.dispatchTruncated&&<Text>Additional dispatch records are not shown.</Text>}</View>
 <View style={styles.card}><Text style={styles.label}>Received Copies</Text>{selected.receivedCopies===undefined?<Text>Received copies have not been loaded.</Text>:selected.receivedCopies.length?selected.receivedCopies.map((e,i)=><Text key={e.scannedAt+i}>{e.mime==="application/pdf"?"PDF":"Image"} · Scan verified {hrDetailDate(e.scannedAt,true)}</Text>):<Text>No received copies yet.</Text>}<Text>A scan-verified copy does not by itself confirm receipt by the recipient.</Text>{selected.receivedCopiesTruncated&&<Text>Additional received copies are not shown.</Text>}</View></>}

 {mode==="manage"&&selected.canSubmit&&<Button name="Submit for review" disabled={blocked} onPress={()=>act("document-requests/"+selected.reference+"/submit",false,{requestKey:key(),expectedRevision:selected.revision})}/>}
 {mode==="review"&&selected.canReview&&<><Field label="Current password" value={password} onChange={setPassword} secure disabled={blocked}/>{["APPROVE","RETURN","REJECT"].map(action=><Button key={action} name={title(action)} disabled={blocked||password.length<8} onPress={()=>act("document-reviews/"+selected.caseRef+"/decide",true,{requestKey:key(),expectedRevision:selected.revision,action})}/>)}</>}
 {selected.document&&<><Text>File: {title(selected.document.status)} · Version {selected.document.issueRevision}</Text><Text>Receipt: {title(selected.document.receiptStatus)}</Text>{selected.document.dispatch.map(x=><Text key={x.channel}>{title(x.channel)}: {title(x.status)}</Text>)}
 {mode!=="manage"&&selected.document.canDownload&&<Button name="View verified PDF" disabled={blocked} onPress={()=>void preview(selected.document!.documentRef)}/>}
 {selected.document.canDownloadReceipt&&<Button name="View scan-verified received copy" disabled={blocked} onPress={()=>void preview(selected.document!.documentRef,true)}/>}
 {mode==="own"&&selected.document.canDownload&&selected.document.receiptStatus==="AWAITING_ACKNOWLEDGEMENT"&&<Button name="Acknowledge receipt" disabled={blocked} onPress={()=>act("me/documents/"+selected.document!.documentRef+"/acknowledge")}/>}
 {(mode==="own"||(mode==="manage"&&canIssue))&&selected.document.canDownload&&selected.document.receiptStatus!=="RECEIVED_COPY_VERIFIED"&&<View style={{display:mode==="manage"&&detailPanel!=="upload"?"none":"flex"}}><NativeReceiptUpload key={selected.document.documentRef} staff={mode==="manage"} token={token} id={selected.document.documentRef} disabled={blocked} onExpired={onExpired} onVerified={()=>{setSelected(null);setMessage("Received copy accepted after secure file and malware verification.");void refresh();}}/></View>}
 {mode==="manage"&&canIssue&&selected.document.canRetry&&<Button name="Check original issuance" disabled={blocked} onPress={()=>act("issued-documents/"+selected.document!.documentRef+"/reconcile")}/>}
 {mode==="manage"&&canIssue&&selected.document.canDownload&&detailPanel==="dispatch"&&["IN_APP","EMAIL","SMS"].map(channel=><Button key={channel} name={"Dispatch "+title(channel)} disabled={blocked||selected.document!.dispatch.some(x=>x.channel===channel)} onPress={()=>act("issued-documents/"+selected.document!.documentRef+"/dispatch",false,{channel})}/>)}
 {mode==="manage"&&canRevoke&&selected.document.canDownload&&<><Field label="Current password" value={password} onChange={setPassword} secure disabled={blocked}/><Button name="Revoke" disabled={blocked||password.length<8} onPress={()=>act("issued-documents/"+selected.document!.documentRef+"/revoke",true)}/></>}</>}
 {mode==="manage"&&canIssue&&selected.status==="APPROVED"&&(!selected.document||["REVOKED","FAILED"].includes(selected.document.status))&&<><Field label="Current password" value={password} onChange={setPassword} secure disabled={blocked}/><Button name={selected.document?"Reissue":"Issue approved document"} disabled={blocked||password.length<8} onPress={()=>act("document-requests/"+selected.reference+"/issue",true,{requestKey:key()})}/></>}
 <Button name="Close details" disabled={blocked} onPress={()=>setSelected(null)}/></View>}
 {locked&&!!selected&&<View><Text accessibilityRole="alert">Original outcome uncertain. Retry the same command.</Text>{pending.current?.proof&&<Field label="Current password" value={password} onChange={setPassword} secure disabled={busy}/>}<Button name="Retry original command" disabled={busy||!!pending.current?.proof&&password.length<8} onPress={()=>void run()}/></View>}</ScrollView></View></Modal>
 {locked&&!selected&&<View><Text accessibilityRole="alert">Original outcome uncertain. Retry the same command.</Text>{pending.current?.proof&&<Field label="Current password" value={password} onChange={setPassword} secure disabled={busy}/>}<Button name="Retry original command" disabled={busy||!!pending.current?.proof&&password.length<8} onPress={()=>void run()}/></View>}
 </View>;
}
const styles=StyleSheet.create({card:{padding:14,borderRadius:14,borderWidth:1,borderColor:hrTheme.border,backgroundColor:hrTheme.surface,gap:10},title:{fontSize:17,fontWeight:"700",color:hrTheme.text},label:{fontWeight:"600",color:hrTheme.text},item:{borderTopWidth:1,borderColor:hrTheme.border,paddingTop:10,gap:8},input:{borderWidth:1,borderColor:hrTheme.border,borderRadius:9,padding:10,minHeight:44},button:{backgroundColor:"#F1F5F9",borderRadius:9,minHeight:44,alignItems:"center",justifyContent:"center",padding:8}});
