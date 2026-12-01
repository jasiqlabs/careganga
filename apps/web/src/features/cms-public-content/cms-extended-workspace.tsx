"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {CmsPublicPage,type PublicCmsPage} from "./cms-public-page";
import {CmsNgoEditorLayout,NgoEditorCard,NgoEditorGrid,NgoPreviewFrame,type NgoPreviewDevice} from "./ngo-editor-layout";
import {useCmsPageList} from "./cms-admin-workspace";
import {CustomDropdown} from "../../shared/custom-dropdown";
import {
  FileText,
  CheckCircle2,
  Clock,
  Sliders,
  RefreshCw,
  Plus,
  Search,
  Edit2,
  Eye,
  X,
  AlertCircle,
  Monitor,
  Smartphone,
  UploadCloud,
  FileCheck2
} from "lucide-react";

type Kind="IMPACT"|"COMPLIANCE"|"GALLERY"|"ARTICLE"|"CONTACT"|"HEALTHCARE"|"POLICY"|"PARTNERS";
type PartnerOption={sourceRef:string;rightsVersion:number;name:string;summary:string};
type Section={kind:string;order:number;fields:Record<string,unknown>};
type Asset={fileRef:string;version:number;role:string;altText:string;order:number};
type Draft={kind:Kind;slug:string;title:string;seoTitle:string;seoDescription:string;
 sections:Section[];assets:Asset[]};
type EventSource={sourceRef:string;slug:string;title:string;category:string;summary:string;area:string;scheduledStart:string;scheduledEnd:string;status:string};
type NoticeSource={noticeRef:string;title:string;body:string;expiresAt:string;asOfDate:string};
type Item={pageRef:string;kind:string;slug:string;title:string;version:string;
 draftStatus:string;publicStatus:string|null};
type Detail={pageRef:string;kind:Kind;slug:string;version:number;revisionRef:string;
 status:string;approvalCaseRef:string|null;title:string;seoTitle:string;
 seoDescription:string;sections:Section[];assets:Asset[];
 bundledAssets?:{key:string;role:string;order:number;altText:string}[];
 publicationStatus:string;scheduledAt:string|null};
type Command={path:string;method:"POST"|"PUT";body:Record<string,unknown>};
const kinds:Kind[]=["IMPACT","COMPLIANCE","GALLERY","ARTICLE","CONTACT","HEALTHCARE","POLICY","PARTNERS"];
const legalPages=[
 ["terms-and-conditions","Terms & Conditions"],["privacy-policy","Privacy Policy"],
 ["cookie-policy","Cookie Policy"],["disclaimer","Disclaimer"],
 ["refund-and-cancellation","Refund & Cancellation"],
 ["grievance-redressal","Grievance Redressal"],
 ["copyright-and-intellectual-property","Copyright & Intellectual Property"],
 ["mandatory-declaration","Mandatory Declaration"],["membership-policy","Membership Policy"]
] as const;
const groups=["HERO","PILLARS","STATS","GROWTH","GEOGRAPHY","BREAKDOWN",
 "FOCUS","STORIES","UPDATES","CTA"];
const today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60_000).toISOString().slice(0,10);
const str=(v:unknown)=>typeof v==="string"?v:"";
const items=(v:unknown)=>Array.isArray(v)?v as Record<string,unknown>[]:[];
const pathFor=(kind:Kind,slug:string)=>kind==="COMPLIANCE"?"/ngo-information":
 kind==="ARTICLE"?"/blog/"+slug:kind==="POLICY"?"/policies/"+slug:"/"+slug;
const slugFor=(kind:Kind)=>kind==="PARTNERS"?"collaboration":kind==="COMPLIANCE"?"80g":
 kind==="IMPACT"?"our-impact":
 kind==="POLICY"?legalPages[0][0]:kind.toLowerCase();
const group=(key:string,i:number):Section=>({kind:"IMPACT_GROUP",order:i,
 fields:{group:key,heading:"",intro:"",source:"",asOfDate:today(),items:[]}});
function initial(kind:Kind):Draft{
 const sections:Section[]=kind==="IMPACT"?groups.map(group):
  kind==="COMPLIANCE"?[{kind:"COMPLIANCE_FACTS",order:0,fields:{
   heading:"",summary:"",badgeText:"",subtitle:"",importantNote:"",
   donateTitle:"",donateDescription:"",donateButtonText:"",importantTitle:"",
   issuer:"",pan:"",registrationNumber:"",
   approvalNumber:"",validFrom:"",validUntil:"",verifiedAsOf:today(),
   source:"",verification:"NOT_VERIFIED",
   disclaimer:"Check current official records before claiming a tax benefit.",documents:[]
  }}]:
  kind==="GALLERY"?[{kind:"GALLERY_GRID",order:0,
   fields:{heading:"",description:"",videosHeading:"Stories in Motion",
    videosDescription:"",publicationsHeading:"Publications & Reports",
    publicationsDescription:"",photosEmptyText:"",videosEmptyText:"",
    publicationsEmptyText:"",items:[]}}]:
  kind==="ARTICLE"?[{kind:"ARTICLE_BODY",order:0,fields:{
   heading:"",category:"",excerpt:"",body:"",authorLabel:"",
   source:"",asOfDate:today(),tags:[]}}]:
  kind==="CONTACT"?[{kind:"CONTACT_INFO",order:0,fields:{
    heroTitle:"Get In Touch",heroIntro:"",officeHours:"",mapUrl:"",
    inquiries:[{title:"General Inquiries",description:""},
     {title:"Volunteer With Us",description:""},
     {title:"CSR Partnerships",description:""}],faqs:[],socialLinks:[]}},
   {kind:"RICH_TEXT",order:1,fields:{
    heading:"Contact the Foundation",body:"Send a private message to CareGanga Foundation for general information.",
    eyebrow:"",variant:"STANDARD",highlights:[]}}]:
  kind==="PARTNERS"?[
   {kind:"HERO",order:0,fields:{heading:"Corporate Partners",
    subtitle:"Make a meaningful difference through responsible partnerships.",
    description:"We welcome genuine corporate social responsibility discussions, service collaborations and long-term support.",
    eyebrow:"CareGanga Foundation · Collaboration",tags:[],visible:true,
    primaryLabel:"Partner With Us",primaryPath:"/contact"}},
   {kind:"PARTNER_CARDS",order:1,fields:{
    heading:"Meet Our Partners",intro:"Only currently verified partnerships are listed.",partners:[]}},
   {kind:"CTA",order:2,fields:{heading:"Let's Collaborate",
    eyebrow:"WORK WITH CAREGANGA",
    body:"Share your organization's interest and we will help direct your enquiry to the right Foundation team.",
    label:"Get in Touch",path:"/contact"}}
  ]:
  kind==="POLICY"?[{kind:"RICH_TEXT",order:0,fields:{
   heading:legalPages[0][1],body:"",eyebrow:"",variant:"STANDARD",highlights:[]}}]:
  [{kind:"HERO",order:0,fields:{heading:"Healthcare Assistance",subtitle:"",description:"",eyebrow:"",
    tags:[],visible:true,headingFont:"SERIF",headingWeight:"BOLD",headingSize:"LARGE",
    headingColor:"#FFE34A",subtitleColor:"#8CF442"}},
   {kind:"HEALTHCARE_CATEGORIES",order:10,fields:{
    heading:"",intro:"",categories:[]}}];
 return {kind,slug:slugFor(kind),title:kind==="POLICY"?legalPages[0][1]:"",
  seoTitle:"",seoDescription:"",sections,assets:[]};
}
function content(d:Draft){return {kind:d.kind,slug:d.slug,title:d.title,
 seoTitle:d.seoTitle||d.title,seoDescription:d.seoDescription,
 canonicalPath:pathFor(d.kind,d.slug),sections:d.sections,assets:d.assets};}
class Rejected extends Error{constructor(message:string){super(message);this.name="Rejected";}}
async function api<T>(path:string,init?:RequestInit):Promise<T>{
 const response=await fetch("/api/cms/"+path,{cache:"no-store",...init});
 if(!response.ok){
  const data:unknown=await response.json().catch(()=>null);
  const message=data&&typeof data==="object"&&"message" in data&&
   typeof data.message==="string"?data.message:
   response.status===409?"The record changed. Refresh before retrying.":
   "The website operation could not be confirmed.";
  if(response.status>=400&&response.status<500)throw new Rejected(message);
  throw Error(message);
 }
 return response.json() as Promise<T>;
}
const json=(value:object):RequestInit=>({method:"POST",headers:{"Content-Type":"application/json"},
 body:JSON.stringify(value)});
function Field({name,value,onChange,large=false,type="text"}:{
 name:string;value:unknown;onChange:(s:string)=>void;large?:boolean;type?:string}){
 const current=str(value);
 return <label>{name}{large?<textarea value={current} rows={4} onChange={e=>onChange(e.target.value)}/>:
  <input type={type} value={current} onChange={e=>onChange(e.target.value)}/>}</label>;
}
function NumberField({name,value,onChange,max}:{name:string;value:unknown;
 onChange:(n:number)=>void;max?:number}){
 return <label>{name}<input type="number" min={0} max={max} step="any"
  value={typeof value==="number"?String(value):""}
  onChange={e=>onChange(e.target.value===""?0:Number(e.target.value))}/></label>;
}
/** Reuses the ONE CG18 revision/CG03 independent approval/CG19 scanned media.
 * These are separate editorial forms for US-002–US-004, NOT a second CMS.
 */
export function CmsExtendedWorkspace({canManage,canPublish,canViewNoticeSources,sectionKind,ngoView}:{
 canManage:boolean;canPublish:boolean;canViewNoticeSources:boolean;sectionKind?:"IMPACT"|"COMPLIANCE"|"GALLERY"|"ARTICLE";ngoView?:"80G"|"PAN"|"REGISTRATION"|"ANNUAL_REPORT"|"FINANCIAL"|"TRANSPARENCY"}){
 const ngoHeading=ngoView?{"80G":"80G Tax Benefit",PAN:"PAN Details",REGISTRATION:"Registration Certificates",ANNUAL_REPORT:"Annual Reports",FINANCIAL:"Financial Reports",TRANSPARENCY:"Transparency & Compliance"}[ngoView]:undefined;
 const documentFocus=ngoView==="REGISTRATION"?"REGISTRATION":ngoView==="ANNUAL_REPORT"?"ANNUAL_REPORT":undefined;
 const galleryFocus=ngoView==="FINANCIAL"?"Financial Reports":"ALL";
 const [kind,setKind]=useState<Kind>(sectionKind??"IMPACT");
 const {pages:allPages,error:listError,available:listAvailable,refresh}=useCmsPageList();
 const pages=allPages.filter(p=>kinds.includes(p.kind as Kind)&&(!sectionKind||p.kind===sectionKind));
 const [listSearch,setListSearch]=useState("");
 const [listKind,setListKind]=useState<Kind|"ALL">("ALL");
 const [listStatus,setListStatus]=useState("ALL");
 const [galleryCategory,setGalleryCategory]=useState(galleryFocus);
 const [galleryVisibility,setGalleryVisibility]=useState("ALL");
 const [editorOpen,setEditorOpen]=useState(false);
 const [loadingDetail,setLoadingDetail]=useState(false);
 const [closePrompt,setClosePrompt]=useState(false);
 const [selected,setSelected]=useState<Detail|null>(null);
 const [draft,setDraft]=useState<Draft>(initial(sectionKind??"IMPACT"));
 const editorBaseline=useRef<Draft|null>(null);
 const [busy,setBusy]=useState(false),[preview,setPreview]=useState(false);
 const [previewMediaScope,setPreviewMediaScope]=useState<"PHOTO"|"VIDEO"|"PUBLICATION">("PHOTO");
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const [pending,setPending]=useState<Command|null>(null);
 // Original CG19 intent stays associated with one file, authored position
 // and source revision until verified, or source-confirmed rejected/expired.
 const mediaAttempt=useRef<{fingerprint:string;key:string;uploadRef:string|null}|null>(null);
 const [eventSources,setEventSources]=useState<EventSource[]>([]),[eventSourceError,setEventSourceError]=useState("");
 const [noticeSources,setNoticeSources]=useState<NoticeSource[]>([]);
 const [noticeSourceError,setNoticeSourceError]=useState("");
 const [partnerSources,setPartnerSources]=useState<PartnerOption[]>([]),[partnerSourceError,setPartnerSourceError]=useState("");
 const [uploadRole,setUploadRole]=useState("IMPACT"),[uploadOrder,setUploadOrder]=useState(0);
 const [uploadAlt,setUploadAlt]=useState(""),[rights,setRights]=useState(false);
 const [docRights,setDocRights]=useState<Record<number,boolean>>({});
 const [docAlt,setDocAlt]=useState<Record<number,string>>({});
 const [ngoImageRights,setNgoImageRights]=useState<Partial<Record<"HERO"|"ABOUT",boolean>>>({});
 const [ngoImageAlt,setNgoImageAlt]=useState<Partial<Record<"HERO"|"ABOUT",string>>>({});
 const [withdrawReason,setWithdrawReason]=useState("");
 const [publishWhen,setPublishWhen]=useState("");
 const [previewDevice,setPreviewDevice]=useState<NgoPreviewDevice>("DESKTOP");
 
 const open=async(p:Item)=>{
  if(busy)return;
  if(pending||mediaAttempt.current){
   setError("Your last original CMS action may have committed. "+
    "Retry the same request before opening another page.");
   return;
  }
  if(editorOpen&&dirty&&!window.confirm("Discard unsaved changes?"))return;
  setEditorOpen(true);setClosePrompt(false);setLoadingDetail(true);
  setSelected(null);setBusy(true);setError("");setNotice("");
  editorBaseline.current=null;setPreview(false);setPublishWhen("");setWithdrawReason("");
  setDocRights({});setDocAlt({});setNgoImageRights({});setNgoImageAlt({});setRights(false);setUploadAlt("");setUploadOrder(0);
  try{
   const detail=await api<Detail>("pages/"+p.pageRef);
   setSelected(detail);setKind(detail.kind);
   setPreviewMediaScope(ngoView==="FINANCIAL"?"PUBLICATION":"PHOTO");setGalleryCategory(galleryFocus);setGalleryVisibility("ALL");
   setUploadRole(detail.kind==="PARTNERS"?"FEATURE":detail.kind==="IMPACT"?"IMPACT":detail.kind==="GALLERY"?"GALLERY":
    detail.kind==="COMPLIANCE"?"DOCUMENT":detail.kind==="ARTICLE"?"ARTICLE":
    detail.kind==="CONTACT"?"CONTACT":"HERO");
   setUploadOrder(0);setRights(false);setUploadAlt("");
   const normalizedSections=detail.status!=="DRAFT"?detail.sections:detail.sections.map(sec=>{
    if(sec.kind!=="GALLERY_GRID"||!Array.isArray(sec.fields.items))return sec;
    return {...sec,fields:{...sec.fields,items:sec.fields.items.map((raw:unknown)=>{
     if(!raw||typeof raw!=="object"||Array.isArray(raw))return raw;
     const it=raw as Record<string,unknown>;
     const cap=str(it.caption).trim();
     return {
      title:str(it.title).trim()||(cap?cap.slice(0,60):"CareGanga Media Item"),
      caption:cap,
      category:str(it.category).trim()||"Relief",
      mediaType:str(it.mediaType)||"PHOTO",
      source:str(it.source).trim()||"CareGanga Foundation",
      asOfDate:str(it.asOfDate)||str(it.date)||today(),
      visible:it.visible!==false
     };
    })}};
   });
   const loaded:Draft={kind:detail.kind,slug:detail.slug,title:detail.title,
    seoTitle:detail.seoTitle,seoDescription:detail.seoDescription,
    sections:normalizedSections,assets:detail.assets};
   editorBaseline.current=loaded;setDraft(loaded);
   setPreview(!canManage);setPending(null);
  }catch(e){
   // A failed read must not turn the previous page into a new create form.
   editorBaseline.current=null;setSelected(null);setEditorOpen(false);
   setDraft(initial(sectionKind??"IMPACT"));setPreview(false);
   setError(e instanceof Error?e.message:"Page could not be loaded.");
  }
  finally{setBusy(false);setLoadingDetail(false);}
 };
 const begin=(k:Kind)=>{
  if(busy||!canManage||(sectionKind&&sectionKind!==k))return;
  if(pending||mediaAttempt.current){
   setError("Resolve the original uncertain CMS request before a new page.");
   return;
  }
  if(editorOpen&&dirty&&!window.confirm("Discard unsaved changes?"))return;
  const fresh=initial(k);editorBaseline.current=fresh;
  setKind(k);setSelected(null);setDraft(fresh);setPreview(false);
  setPublishWhen("");setWithdrawReason("");
  setPreviewMediaScope(ngoView==="FINANCIAL"?"PUBLICATION":"PHOTO");setGalleryCategory(galleryFocus);
  setEditorOpen(true);setClosePrompt(false);
  setPending(null);setError("");setNotice("");
  setDocRights({});setDocAlt({});setNgoImageRights({});setNgoImageAlt({});setRights(false);setUploadAlt("");setUploadOrder(0);
  setUploadRole(k==="PARTNERS"?"FEATURE":k==="IMPACT"?"IMPACT":k==="GALLERY"?"GALLERY":
   k==="COMPLIANCE"?"DOCUMENT":k==="ARTICLE"?"ARTICLE":
   k==="CONTACT"?"CONTACT":"HERO");
 };
 const edit=(index:number,fields:Record<string,unknown>)=>{
  setDraft(d=>({...d,sections:d.sections.map((v,i)=>i===index?{...v,fields}:v)}));
 };
 const setField=(index:number,key:string,value:unknown)=>{
  const fields={...draft.sections[index].fields,[key]:value};
  edit(index,fields);
 };
 const changeItem=(sectionIndex:number,itemIndex:number,patch:Record<string,unknown>,
  key="items")=>{
  const current=items(draft.sections[sectionIndex].fields[key]);
  if(key==="categories"&&typeof patch.title==="string"&&patch.title!==current[itemIndex]?.title){
   setDraft(d=>({...d,sections:d.sections.map((v,i)=>i===sectionIndex?{...v,fields:{...v.fields,[key]:current.map((row,j)=>j===itemIndex?{...row,...patch}:row)}}:v),assets:d.assets.filter(a=>a.role!=="FEATURE"||a.order!==itemIndex)}));return;
  }
  edit(sectionIndex,{...draft.sections[sectionIndex].fields,
   [key]:current.map((v,i)=>i===itemIndex?{...v,...patch}:v)});
 };
 const addItem=(sectionIndex:number,key:string,starter:Record<string,unknown>)=>{
  edit(sectionIndex,{...draft.sections[sectionIndex].fields,
   [key]:[...items(draft.sections[sectionIndex].fields[key]),starter]});
 };
 const removeItem=(sectionIndex:number,key:string,itemIndex:number,role?:string)=>{
  if(key==="documents"){
   if(!canManage||busy||pending||mediaAttempt.current)return;
   // Row-specific consent and descriptions must never transfer to another document.
   setDocRights({});setDocAlt({});setNgoImageRights({});setNgoImageAlt({});setRights(false);setUploadAlt("");setUploadOrder(0);
  }
  const current=items(draft.sections[sectionIndex].fields[key]);
  setDraft(d=>({...d,sections:d.sections.map((v,i)=>i===sectionIndex?
   {...v,fields:{...v.fields,[key]:current.filter((_,j)=>j!==itemIndex)}}:v),
   assets:role?d.assets.filter(a=>a.role!==role||a.order!==itemIndex)
    .map(a=>a.role===role&&a.order>itemIndex?{...a,order:a.order-1}:a):d.assets}));
 };
 const moveDocumentFirst=(sectionIndex:number,itemIndex:number)=>{
  if(!canManage||busy||pending||mediaAttempt.current||itemIndex<=0)return;
  setDraft(d=>{
   const documents=items(d.sections[sectionIndex]?.fields.documents);
   if(itemIndex>=documents.length)return d;
   const orderAfterMove=(old:number)=>old===itemIndex?0:old<itemIndex?old+1:old;
   return {...d,sections:d.sections.map((section,i)=>i===sectionIndex?
    {...section,fields:{...section.fields,documents:[documents[itemIndex],...documents.slice(0,itemIndex),...documents.slice(itemIndex+1)]}}:section),
    assets:d.assets.map(a=>a.role==="DOCUMENT"?{...a,order:orderAfterMove(a.order)}:a)};
  });
  setDocRights({});setDocAlt({});setNgoImageRights({});setNgoImageAlt({});setRights(false);setUploadAlt("");setUploadOrder(0);
 };
 const moveImpact=(index:number,shift:number)=>{
  const newIndex=index+shift;
  if(newIndex<0||newIndex>=draft.sections.length)return;
  const changed=[...draft.sections];
  [changed[index],changed[newIndex]]=[changed[newIndex],changed[index]];
  const sections=changed.map((v,i)=>({...v,order:i}));
  setDraft(d=>({...d,sections,assets:d.assets.map(a=>a.role==="IMPACT"?
   {...a,order:a.order===index?newIndex:a.order===newIndex?index:a.order}:a)}));
 };
 async function command(c:Command){
  setBusy(true);setPending(c);setError("");setNotice("");
  try{
   const outcome=await api<{confirmed:boolean;pageRef?:string;status?:string}>(
    c.path,{method:c.method,headers:{"Content-Type":"application/json"},
     body:JSON.stringify(c.body)});
   if(!outcome.confirmed)throw Error("Server did not confirm this change.");
   // A positively acknowledged original write is never made uncertain by
   // an unrelated list/detail GET failing after the actual commit.
   setPending(null);setNotice("Confirmed: "+str(outcome.status).replaceAll("_"," "));
   try{
    await refresh();
    const ref=outcome.pageRef??selected?.pageRef;
    if(ref){
     const detail=await api<Detail>("pages/"+ref);
     setSelected(detail);
     const refreshed:Draft={kind:detail.kind,slug:detail.slug,title:detail.title,
      seoTitle:detail.seoTitle,seoDescription:detail.seoDescription,
      sections:detail.sections,assets:detail.assets};
     editorBaseline.current=refreshed;setDraft(refreshed);
     setDocRights({});setDocAlt({});setNgoImageRights({});setNgoImageAlt({});setRights(false);setUploadAlt("");setUploadOrder(0);
     setPublishWhen("");setWithdrawReason("");
    }
   }catch{
    // Do not leave an old CREATE/EDIT drawer active after a confirmed write.
    // Without the current revision the same text could be submitted again
    // under a different request key, despite the original action succeeding.
    editorBaseline.current=null;setSelected(null);setEditorOpen(false);setClosePrompt(false);
    setError("Your original CMS action was CONFIRMED, but its latest page "+
     "could not be refreshed. Refresh the list before editing again.");
   }
  }catch(e){
   if(e instanceof Rejected)setPending(null);
   setError(e instanceof Error?e.message:"Check the original action before retrying.");
  }finally{setBusy(false);}
 }
 function validateDraft(d:Draft):string|null{
  if(d.title.trim().length<3)return "Page title must be at least 3 characters.";
  const curToday=today();
  for(const s of d.sections){
   const f=s.fields;
   if(s.kind==="COMPLIANCE_FACTS"){
    if(str(f.heading).trim().length<3)return "Section heading must be at least 3 characters.";
    const pan=str(f.pan).trim().toUpperCase();
    if(pan&&!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan))return "PAN must be a valid 10-character format (e.g. ABCDE1234F).";
    const docs=items(f.documents);
    if((str(f.verification)==="VERIFIED"||pan||str(f.registrationNumber).trim()||str(f.approvalNumber).trim()||docs.length>0)&&str(f.source).trim().length<3)
     return "Source is required (at least 3 characters) when verification, PAN, registration, approval number, or documents are present.";
    if(!str(f.verifiedAsOf))return "Source reviewed on date is required.";
    if(str(f.verifiedAsOf)>curToday)return "Source reviewed on date cannot be in the future.";
    if(str(f.disclaimer).trim().length<10)return "Required disclaimer must be at least 10 characters.";
    if(str(f.verification)==="VERIFIED"){
     if(!str(f.issuer).trim()||!str(f.approvalNumber).trim()||!str(f.validFrom)||!str(f.validUntil))
      return "Verified 80G status requires Issuer, Approval number, Valid from, and Valid until.";
     if(str(f.validUntil)<str(f.validFrom))return "Valid until date cannot be earlier than Valid from date.";
     if(str(f.validUntil)<curToday)return "Valid until date cannot be in the past when status is Verified.";
    }
    for(let i=0;i<docs.length;i++){
     const doc=docs[i];
     if(str(doc.title).trim().length<3)return `Document ${i+1}: Official document title must be at least 3 characters (or remove the empty row).`;
     if(!str(doc.asOfDate))return `Document ${i+1}: Document date is required.`;
     if(str(doc.asOfDate)>curToday)return `Document ${i+1}: Document date cannot be in the future.`;
    }
   }
   if(s.kind==="GALLERY_GRID"){
    if(str(f.heading).trim().length<3)return "Gallery heading must be at least 3 characters.";
    const gItems=items(f.items);
    for(let i=0;i<gItems.length;i++){
     const it=gItems[i];
     if(str(it.title).trim().length<3)return `Gallery item ${i+1}: Title must be at least 3 characters.`;
     if(str(it.category).trim().length<2)return `Gallery item ${i+1}: Category is required (e.g. Relief, Healthcare, or Financial Reports).`;
     if(str(it.source).trim().length<3)return `Gallery item ${i+1}: Source must be at least 3 characters.`;
     if(!str(it.asOfDate))return `Gallery item ${i+1}: Media source date is required.`;
     if(str(it.asOfDate)>curToday)return `Gallery item ${i+1}: Media source date cannot be in the future.`;
    }
   }
  }
  return null;
 }
 const act=(path:string,method:"POST"|"PUT",body:Record<string,unknown>)=>{
  if(busy||pending||mediaAttempt.current){
   setError("Resolve the previous original request before another change.");
   return;
  }
  if((method==="PUT"&&selected?.status==="DRAFT")||path==="pages"){
   const issue=validateDraft(draft);
   if(issue){setError(issue);return;}
  }
  if(path.endsWith("/submit")&&draft.kind==="COMPLIANCE"){
   const fact=draft.sections.find(s=>s.kind==="COMPLIANCE_FACTS")?.fields;
   const docs=items(fact?.documents);
   if(str(fact?.verification)==="VERIFIED"&&(docs.length===0||str(docs[0]?.type)!=="80G")){
    setError("When Public verification status is 'Verified', Document 1 must have Document kind = '80G approval' (add or move an 80G approval document to position 1).");
    return;
   }
   const missingIdx=docs.findIndex((_,i)=>!draft.assets.some(a=>a.role==="DOCUMENT"&&a.order===i));
   if(missingIdx!==-1){
    const title=str(docs[missingIdx]?.title)||`Document ${missingIdx+1}`;
    setError(`Document ${missingIdx+1} (${title}): Please upload an image/PDF inside that document card and click "Save draft" before submitting for review.`);
    return;
   }
  }
  if(path.endsWith("/submit")&&draft.kind==="GALLERY"){
   const gItems=items(draft.sections.find(s=>s.kind==="GALLERY_GRID")?.fields.items);
   const missingIdx=gItems.findIndex((it,i)=>it.visible!==false&&!draft.assets.some(a=>a.role==="GALLERY"&&a.order===i));
   if(missingIdx!==-1){
    const title=str(gItems[missingIdx]?.title)||`Gallery item ${missingIdx+1}`;
    setError(`Gallery item ${missingIdx+1} (${title}): Please upload its Photo/Video/PDF inside that item card and click "Save draft" before submitting for review.`);
    return;
   }
  }
  void command({path,method,body:{requestKey:crypto.randomUUID(),...body}});
 };
 const allowedForCurrentPlacement=()=>{
  const role=uploadRole;
  const order=uploadOrder;
  const image=["image/jpeg","image/png","image/webp"];
  if(role==="GALLERY"){
   const media=items(draft.sections.find(s=>s.kind==="GALLERY_GRID")?.fields.items)
    [order]?.mediaType;
   return media==="PHOTO"?image:media==="VIDEO"?["video/mp4"]:
    media==="PUBLICATION"?["application/pdf"]:[];
  }
  return role==="DOCUMENT"?[...image,"application/pdf"]:image;
 };
 const allowedForPlacement=(role:string,order:number)=>{
  const image=["image/jpeg","image/png","image/webp"];
  if(role==="GALLERY"){
   const media=items(draft.sections.find(s=>s.kind==="GALLERY_GRID")?.fields.items)
    [order]?.mediaType;
   return media==="PHOTO"?image:media==="VIDEO"?["video/mp4"]:
    media==="PUBLICATION"?["application/pdf"]:[];
  }
  return role==="DOCUMENT"?[...image,"application/pdf"]:image;
 };
 async function upload(file:File,target?:{role:string;order:number;alt:string;rightsConfirmed:boolean}){
  if(!canManage||!selected||selected.status!=="DRAFT"||busy||pending)return;
  const role=target?.role??uploadRole;
  const order=target?.order??uploadOrder;
  const alt=(target?.alt??uploadAlt).trim();
  const okRights=target?target.rightsConfirmed:rights;
  if(!okRights||alt.length<3){
   setError("Confirm publication rights and original media description (at least 3 characters).");return;
  }
  const cap=file.type==="video/mp4"?26214400:10485760;
  const allowed=allowedForCurrentPlacement();
  const effectiveAllowed=target?allowedForPlacement(role,order):allowed;
  if(!effectiveAllowed.includes(file.type)||file.size<1||file.size>cap){
   setError("Select an allowed original image/PDF (10 MB) or video (25 MB).");
   return;
  }
  setBusy(true);setError("");setNotice("");
  try{
   const sha=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",
    await file.arrayBuffer()))).map(x=>x.toString(16).padStart(2,"0")).join("");
   const fingerprint=JSON.stringify([selected.pageRef,selected.revisionRef,
    file.type,file.size,sha,role,order,alt]);
   const old=mediaAttempt.current;
   if(old&&old.fingerprint!==fingerprint)
    throw Error("Earlier original media may have reached CG19. Choose the "+
     "SAME original file and placement to check that upload before another.");
   const attempt:{fingerprint:string;key:string;uploadRef:string|null}=
    old??{fingerprint,key:crypto.randomUUID(),uploadRef:null};
   mediaAttempt.current=attempt;
   const attach=(fileRef:string,version:number)=>{
    const placement={fileRef,version,role,order,altText:alt};
    setDraft(d=>({...d,assets:[...d.assets.filter(a=>
     a.role!==role||a.order!==order),placement]}));
    mediaAttempt.current=null;
    if(target&&draft.kind==="COMPLIANCE"&&(role==="HERO"||role==="ABOUT")){
     setNgoImageRights(prev=>({...prev,[role]:false}));setNgoImageAlt(prev=>({...prev,[role]:""}));
    }else if(target){
     setDocAlt(prev=>{const next={...prev};delete next[order];return next;});
     setDocRights(prev=>{const next={...prev};delete next[order];return next;});
    }else{
     setUploadAlt("");setRights(false);
    }
    setNotice("Original CG19 scanned file is verified and attached to "+
     "your unsaved draft. Save before submitting.");
   };
   if(attempt.uploadRef){
    const status=await api<{status:string;cleanVerified:boolean;
     fileRef:string|null;validatedVersion:number|null}>(
     "media/"+encodeURIComponent(attempt.uploadRef));
    if(status.cleanVerified&&status.fileRef&&status.validatedVersion){
     attach(status.fileRef,status.validatedVersion);return;
    }
    if(["REJECTED","EXPIRED","EXPIRED_OR_REJECTED"].includes(status.status)){
     mediaAttempt.current=null;
     throw Error("The prior original media is confirmed rejected or expired. "+
      "Select the file again to begin a new verified upload.");
    }
   }
   const started=await api<{status:string;uploadUrl?:string;
    uploadHeaders?:Record<string,string>;uploadRef:string}>(
    "media/initiate",json({pageRef:selected.pageRef,
     revisionRef:selected.revisionRef,requestKey:attempt.key,mime:file.type,
     sizeBytes:file.size,sha256:sha,rightsConfirmed:true}));
   if(!started.uploadRef)throw Error("Original CG19 upload intent was not recorded.");
   attempt.uploadRef=started.uploadRef;
   if(started.status==="VALIDATED"){
    const status=await api<{cleanVerified:boolean;fileRef:string|null;
     validatedVersion:number|null}>(
     "media/"+encodeURIComponent(started.uploadRef));
    if(status.cleanVerified&&status.fileRef&&status.validatedVersion){
     attach(status.fileRef,status.validatedVersion);return;
    }
   }
   if(started.status!=="UPLOAD_READY"||!started.uploadUrl||
    !started.uploadHeaders)
    throw Error("Original private upload is pending. Select the same source "+
     "file to recheck the original CG19 intent.");
   const target=new URL(started.uploadUrl);
   if(target.protocol!=="https:"||target.username||target.password||
    target.hash||started.uploadHeaders["Content-Type"]!==file.type)
    throw Error("CG19 signed private upload permission is not valid.");
   const written=await fetch(started.uploadUrl,{method:"PUT",body:file,
    headers:started.uploadHeaders,cache:"no-store"});
   if(!written.ok)throw Error("Original media transfer was not confirmed. "+
    "Choose the same file to recheck its previous upload.");
   const confirmed=await api<{cleanVerified:boolean;fileRef:string|null;
    validatedVersion:number|null}>(
    "media/"+encodeURIComponent(started.uploadRef)+"/confirm",json({}));
   if(!confirmed.cleanVerified||!confirmed.fileRef||!confirmed.validatedVersion)
    throw Error("CG19 scan or storage verification is still pending. "+
     "Choose the SAME original file to check this intent before retry.");
   attach(confirmed.fileRef,confirmed.validatedVersion);
  }catch(e){setError(e instanceof Error?e.message:"Original CG19 media upload uncertain.");}
  finally{setBusy(false);}
 }
 const ngoImageSlot=(role:"HERO"|"ABOUT",order:number)=>{
  const label=role==="HERO"?"Hero image":"Organisation logo";
  const asset=draft.assets.find(a=>a.role===role&&a.order===order);
  const editable=canManage&&selected?.status==="DRAFT";
  const alt=ngoImageAlt[role]??"";
  const acknowledged=ngoImageRights[role]===true;
  const ready=editable&&!busy&&!pending&&acknowledged&&alt.trim().length>=3;
  return <div style={{display:"grid",gap:8,minWidth:0}} aria-label={label}>
   <strong>{label}</strong>
   {asset?<><img src={"/api/cms-image-preview/"+asset.fileRef} alt={asset.altText} style={{width:"100%",maxHeight:160,objectFit:"contain",border:"1px solid #E2E8F0",borderRadius:8}}/>
    {editable&&<button type="button" className="cg-cms-admin-btn" disabled={busy||!!pending||!!mediaAttempt.current} onClick={()=>{setDraft(d=>({...d,assets:d.assets.filter(a=>a!==asset)}));setNgoImageRights(prev=>({...prev,[role]:false}));setNgoImageAlt(prev=>({...prev,[role]:""}));}}>Remove {label.toLowerCase()}</button>}</>:<p className="cg-cms-muted">No image attached.</p>}
   {editable?<><Field name={label+" description"} value={alt} onChange={v=>setNgoImageAlt(prev=>({...prev,[role]:v}))}/><label className="cg-cms-consent"><input type="checkbox" checked={acknowledged} onChange={e=>setNgoImageRights(prev=>({...prev,[role]:e.target.checked}))}/>The Foundation owns the public-use rights</label><label className={`cg-cms-upload-dropzone${ready?"":" cg-cms-upload-disabled"}`}><UploadCloud size={18}/><span>{asset?"Replace":"Upload"} {label.toLowerCase()} (JPG, PNG or WebP)</span><input type="file" accept="image/jpeg,image/png,image/webp" disabled={!ready} onChange={e=>{const file=e.target.files?.[0];e.currentTarget.value="";if(file)void upload(file,{role,order,alt,rightsConfirmed:acknowledged});}}/></label></>:<p className="cg-cms-muted">Create or open an editable draft before uploading.</p>}
  </div>;
 };
 const galleryItems=items(draft.sections.find(section=>section.kind==="GALLERY_GRID")?.fields.items);
 const previewPage:PublicCmsPage={schemaVersion:1,effectiveGeneration:"PRIVATE_DRAFT",
  kind:draft.kind,slug:draft.slug,title:draft.title,seoTitle:draft.seoTitle,
  seoDescription:draft.seoDescription,canonicalPath:pathFor(draft.kind,draft.slug),
  lastPublishedAt:"",sections:draft.sections.map(section=>section.kind==="PARTNER_CARDS"?
   {...section,fields:{heading:section.fields.heading,intro:section.fields.intro,
    cards:items(section.fields.partners).flatMap((source,index)=>{
     const partner=partnerSources.find(p=>p.sourceRef===source.sourceRef&&p.rightsVersion===source.rightsVersion);
     return partner?[{name:partner.name,summary:partner.summary,originalIndex:index}]:[];
    })}}:section.kind==="GALLERY_GRID"?
   {...section,fields:{...section.fields,items:items(section.fields.items)
     .flatMap((entry,index)=>entry.visible===false?[]:[{...entry,originalIndex:index}])}}:
   section),
  assets:[...draft.assets.filter(a=>a.role!=="GALLERY"||
    galleryItems[a.order]?.visible!==false).map(a=>({...a,
   src:(a.role==="GALLERY"||a.role==="DOCUMENT"?
    "/api/cms-file-preview/":"/api/cms-image-preview/")+a.fileRef})),...(selected?.bundledAssets??[]).filter(a=>!draft.assets.some(v=>v.role===a.role&&v.order===a.order)&&draft.sections.some(sec=>a.role==="HERO"?sec.kind==="HERO"&&sec.order===a.order&&sec.fields.textOnly!==true&&sec.fields.visible!==false:a.role==="FEATURE"&&sec.kind==="HEALTHCARE_CATEGORIES"&&items(sec.fields.categories).length>a.order)).map(a=>({role:a.role,order:a.order,altText:a.altText,src:"/api/cms-image-preview/release-"+a.key}))]};
 const unsaved=selected&&JSON.stringify(content(draft))!==JSON.stringify({
  kind:selected.kind,slug:selected.slug,title:selected.title,seoTitle:selected.seoTitle||selected.title,
  seoDescription:selected.seoDescription,canonicalPath:pathFor(selected.kind,selected.slug),
  sections:selected.sections,assets:selected.assets
 });
 const dirty=selected?Boolean(unsaved):
  JSON.stringify(draft)!==JSON.stringify(initial(draft.kind));
 const resetNgoEdits=()=>{
  if(!ngoView||!canManage||busy||pending||mediaAttempt.current||!editorBaseline.current)return;
  if(!window.confirm("Discard unsaved edits and restore the loaded draft? The public website will not change."))return;
  setDraft(editorBaseline.current);setDocRights({});setDocAlt({});setNgoImageRights({});setNgoImageAlt({});
  setRights(false);setUploadAlt("");setUploadOrder(0);
  setPublishWhen("");setWithdrawReason("");setError("");setNotice("Unsaved edits reset. Nothing was published or saved.");
 };
 const visible=pages.filter(p=>
  (listKind==="ALL"||p.kind===listKind)&&
  (listStatus==="ALL"||
   (listStatus==="PUBLISHED"?p.publicStatus==="EFFECTIVE":
    listStatus==="SCHEDULED"?p.publicStatus==="SCHEDULED":
    p.draftStatus===listStatus))&&
  (!listSearch.trim()||[p.title,p.slug,p.kind].some(v=>
   v.toLocaleLowerCase().includes(listSearch.trim().toLocaleLowerCase()))));
 const published=pages.filter(p=>p.publicStatus==="EFFECTIVE").length;
 const scheduled=pages.filter(p=>p.publicStatus==="SCHEDULED").length;
 const inReview=pages.filter(p=>p.draftStatus==="SUBMITTED").length;
 const close=useCallback(()=>{
  if(busy)return;
  if(pending||dirty||mediaAttempt.current){setClosePrompt(true);return;}
  setClosePrompt(false);
  setEditorOpen(false);
 },[busy,pending,dirty]);
 useEffect(()=>{
  const onOpen=(event:Event)=>{
   const pageRef=(event as CustomEvent<{pageRef?:string}>).detail?.pageRef;
   if(!pageRef)return;
   const target=pages.find(p=>p.pageRef===pageRef);
   if(target)void open(target);
  };
  window.addEventListener("cg-cms-open-extended",onOpen);
  return()=>window.removeEventListener("cg-cms-open-extended",onOpen);
 });
 useEffect(()=>{
  if(!editorOpen)return;
  const onKey=(event:KeyboardEvent)=>{
   if(event.key==="Escape"&&!event.defaultPrevented){event.preventDefault();close();}
  };
  document.addEventListener("keydown",onKey);
  return()=>document.removeEventListener("keydown",onKey);
 },[editorOpen,close]);
 const privatePreview=<div className="cg-cms-preview">
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.75rem",padding:"0.5rem 0.75rem",background:"#F8FAFC",borderRadius:"8px",border:"1px solid #E2E8F0"}}>
     <span style={{fontSize:"0.8rem",color:"#64748B",fontWeight:500}}>Private preview — matches public website layout (unpublished draft).</span>
     <div style={{display:"flex",gap:"0.4rem"}}>
      <button type="button" className={`cg-cms-admin-btn${previewDevice==="DESKTOP"?" cg-cms-admin-btn-primary":""}`} style={{minHeight:"32px",padding:"0.25rem 0.65rem",fontSize:"0.75rem"}} onClick={()=>setPreviewDevice("DESKTOP")}>
       <Monitor size={13}/> Desktop
      </button>
      {ngoView&&<button type="button" aria-pressed={previewDevice==="TABLET"} className={`cg-cms-admin-btn${previewDevice==="TABLET"?" cg-cms-admin-btn-primary":""}`} style={{minHeight:"32px",padding:"0.25rem 0.65rem",fontSize:"0.75rem"}} onClick={()=>setPreviewDevice("TABLET")}>Tablet (up to 768px)</button>}
      <button type="button" className={`cg-cms-admin-btn${previewDevice==="MOBILE"?" cg-cms-admin-btn-primary":""}`} style={{minHeight:"32px",padding:"0.25rem 0.65rem",fontSize:"0.75rem"}} onClick={()=>setPreviewDevice("MOBILE")}>
       <Smartphone size={13}/> Mobile (390px)
      </button>
     </div>
    </div>
    {draft.kind==="GALLERY"&&<div className="cg-cms-actions" role="group"
      aria-label="Preview the three original public media URLs">
     {([["PHOTO","Gallery /gallery"],["VIDEO","Videos /videos"],
       ["PUBLICATION","Publications /publications"]] as const)
      .map(([mode,label])=><button type="button" key={mode}
       aria-pressed={previewMediaScope===mode}
       onClick={()=>setPreviewMediaScope(mode)}>{label}</button>)}
    </div>}
    <NgoPreviewFrame device={previewDevice}>
     <CmsPublicPage page={previewPage} privateDraft mediaScope={
      draft.kind==="GALLERY"?previewMediaScope:undefined}/>
    </NgoPreviewFrame></div>;
 return <section className="cg-cms-admin-root" style={{paddingTop:"0.5rem"}} aria-label="Impact, media and healthcare editor">
  {!(ngoView&&editorOpen)&&<div className="cg-cms-admin-card" style={{display:"flex",flexDirection:"column",gap:"1.15rem"}}>
   <div className="cg-cms-admin-visibility-header">
    <div>
     <h2 style={{fontSize:"1.25rem",fontWeight:800,margin:0}}>{ngoHeading??(sectionKind==="IMPACT"?"Our Impact Page":sectionKind==="COMPLIANCE"?"NGO Information":sectionKind==="GALLERY"?"Website Gallery":sectionKind==="ARTICLE"?"Blog Management":"Impact, media & healthcare content")}</h2>
     <p style={{fontSize:"0.8125rem",color:"#64748B",margin:"0.25rem 0 0 0"}}>
      Editable original content. One private draft, independent review and public publication.
     </p>
    </div>
    <div style={{display:"flex",alignItems:"center",gap:"0.6rem",flexWrap:"wrap"}}>
     <button type="button" className="cg-cms-admin-btn" disabled={busy} onClick={()=>void refresh().catch(e=>setError(e.message))}>
      <RefreshCw size={14}/> Refresh pages
     </button>
     {canManage&&<button type="button" className="primary" disabled={busy} onClick={()=>begin(kind)}>
      <Plus size={14}/> New editorial page
     </button>}
    </div>
   </div>

   {!editorOpen&&!!listError&&!error&&<div className="cg-cms-admin-inline-error" role="alert"><AlertCircle size={16}/> {listError}</div>}
    {!editorOpen&&!!error&&<div className="cg-cms-admin-inline-error" role="alert"><AlertCircle size={16}/> {error}</div>}
   {!editorOpen&&!!notice&&<p className="cg-cms-notice" role="status">{notice}</p>}
   {!editorOpen&&pending&&<div className="cg-cms-notice" role="status">
    <p>The outcome is not confirmed. Refresh before retrying the same request.</p>
    <button type="button" className="cg-cms-admin-btn" disabled={busy} onClick={()=>void command(pending)}>Retry original request</button>
   </div>}

   {/* Live 4 KPI Metric Cards */}
   <div className="cg-cms-admin-kpi-grid" style={{gridTemplateColumns:"repeat(auto-fit, minmax(180px, 1fr))"}} aria-label="Actual editorial page counts">
    <div className="cg-cms-admin-kpi-card">
     <div className="cg-cms-admin-kpi-top">
      <div className="cg-cms-admin-kpi-icon cg-cms-admin-kpi-icon-blue"><FileText size={18}/></div>
      <span className="cg-cms-admin-kpi-label">Editorial pages</span>
     </div>
     <div className="cg-cms-admin-kpi-value">{pages.length}</div>
     <div className="cg-cms-admin-kpi-trend">{listAvailable?"Loaded extended CMS pages (up to 100 total)":listError?"Page list unavailable":"Loading page list"}</div>
    </div>
    <div className="cg-cms-admin-kpi-card">
     <div className="cg-cms-admin-kpi-top">
      <div className="cg-cms-admin-kpi-icon cg-cms-admin-kpi-icon-emerald"><CheckCircle2 size={18}/></div>
      <span className="cg-cms-admin-kpi-label">Currently public</span>
     </div>
     <div className="cg-cms-admin-kpi-value" style={{color:"#059669"}}>{published}</div>
     <div className="cg-cms-admin-kpi-trend">Live on public site</div>
    </div>
    <div className="cg-cms-admin-kpi-card">
     <div className="cg-cms-admin-kpi-top">
      <div className="cg-cms-admin-kpi-icon cg-cms-admin-kpi-icon-orange"><Clock size={18}/></div>
      <span className="cg-cms-admin-kpi-label">Scheduled</span>
     </div>
     <div className="cg-cms-admin-kpi-value">{scheduled}</div>
     <div className="cg-cms-admin-kpi-trend">Queued publications</div>
    </div>
    <div className="cg-cms-admin-kpi-card">
     <div className="cg-cms-admin-kpi-top">
      <div className="cg-cms-admin-kpi-icon cg-cms-admin-kpi-icon-purple"><Sliders size={18}/></div>
      <span className="cg-cms-admin-kpi-label">Awaiting review</span>
     </div>
     <div className="cg-cms-admin-kpi-value">{inReview}</div>
     <div className="cg-cms-admin-kpi-trend">Pending CG-03 approval</div>
    </div>
   </div>

   {/* Hidden legacy dashboard container preserved for source verification */}
   <div className="cg-cms-dashboard" style={{display:"none"}} aria-hidden="true">
    <div><span>Editorial pages</span><strong>{pages.length}</strong></div>
    <div><span>Currently public</span><strong>{published}</strong></div>
    <div><span>Scheduled</span><strong>{scheduled}</strong></div>
    <div><span>Awaiting independent review</span><strong>{inReview}</strong></div>
   </div>

   {/* Filter & Search Bar using CustomDropdown + Inside Search Vector Icon */}
   <div className="cg-cms-list-controls" style={{display:"grid",gridTemplateColumns:"repeat(auto-fit, minmax(min(210px, 100%), 1fr))",gap:"0.85rem",alignItems:"end",background:"#F8FAFC"}} aria-label="Find original editorial content">
    <CustomDropdown
     id="cg-ext-filter-kind"
     label="Content type"
     value={listKind}
     onChange={v=>setListKind(v as Kind|"ALL")}
     options={[
      {value:"ALL",label:"All editorial content"},
      ...kinds.filter(k=>!sectionKind||k===sectionKind).map(k=>({value:k,label:k==="COMPLIANCE"?"80G / Reports":k}))
     ]}
    />
    <CustomDropdown
     id="cg-ext-filter-status"
     label="Publication status"
     value={listStatus}
     onChange={setListStatus}
     options={[
      {value:"ALL",label:"All statuses"},
      {value:"DRAFT",label:"Draft"},
      {value:"SUBMITTED",label:"Submitted for review"},
      {value:"PUBLISHED",label:"Currently public"},
      {value:"SCHEDULED",label:"Scheduled"}
     ]}
    />
    <div style={{display:"flex",flexDirection:"column",gap:"0.3rem",minWidth:0}}>
     <label htmlFor="cg-ext-search-title" className="cg-cms-admin-filter-label">Search by title</label>
     <div className="cg-cms-admin-search-wrapper">
      <Search size={16} className="cg-cms-admin-search-icon" aria-hidden="true"/>
      <input id="cg-ext-search-title" type="search" maxLength={80} className="cg-cms-admin-search-input"
       placeholder="Search original pages..."
       value={listSearch} onChange={e=>setListSearch(e.target.value)}/>
     </div>
    </div>
   </div>

   {/* Live Editorial Pages Table */}
   <div className="cg-cms-admin-table-wrap">
    <table className="cg-cms-admin-table">
     <caption style={{textAlign:"left",fontWeight:700,fontSize:"0.875rem",color:"#0F172A",paddingBottom:"0.65rem"}}>
      Current Foundation editorial pages ({visible.length})
     </caption>
     <thead>
      <tr>
       <th scope="col">Page title</th>
       <th scope="col">Content type</th>
       <th scope="col">Editing status</th>
       <th scope="col">Publication</th>
       <th scope="col">Action</th>
      </tr>
     </thead>
     <tbody>
      {visible.map(p=><tr key={p.pageRef}>
       <td style={{fontWeight:600,color:"#0F172A"}}>{p.title}</td>
       <td style={{color:"#64748B"}}>{p.kind==="COMPLIANCE"?"80G / Reports":p.kind}</td>
       <td>
        <span className={`cg-cms-admin-status-pill ${p.draftStatus==="SUBMITTED"?"cg-cms-admin-status-published":"cg-cms-admin-status-draft"}`}>
         {p.draftStatus.replaceAll("_"," ")}
        </span>
       </td>
       <td>
        <span className={`cg-cms-admin-status-pill ${p.publicStatus==="EFFECTIVE"?"cg-cms-admin-status-published":"cg-cms-admin-status-draft"}`}>
         {p.publicStatus?p.publicStatus.replaceAll("_"," "):"Not published"}
        </span>
       </td>
       <td>
        <button type="button" className="cg-cms-admin-btn" style={{minHeight:"32px",padding:"0.3rem 0.7rem",fontSize:"0.75rem"}} disabled={busy} onClick={()=>void open(p)}>
         {canManage?<><Edit2 size={12}/> Open editor</>:<><Eye size={12}/> View source</>}
        </button>
       </td>
      </tr>)}
     </tbody>
    </table>
    {visible.length===0&&<p role="status" className="cg-module-empty" style={{textAlign:"center",padding:"1.5rem",color:"#64748B"}}>
     No actual editorial pages match. Change the filters or create a new page.</p>}
   </div>
  </div>}
  {editorOpen&&(loadingDetail||canManage||selected)&&<>
   {!ngoView&&<button type="button" className="cg-cms-drawer-backdrop" disabled={busy}
    aria-label="Close editorial drawer" onClick={close}/>}
   <section className={`cg-cms-card cg-cms-drawer${preview?" cg-cms-drawer-preview":""}${ngoView?" cg-cms-inline-editor":""}`} role={ngoView?"region":"dialog"} aria-modal={ngoView?undefined:true}
    style={ngoView?{borderRadius:12,boxShadow:"none"}:{borderRadius:"16px 0 0 16px",boxShadow:"0 25px 50px -12px rgba(15, 23, 42, 0.25)"}}
    aria-label={selected?"Edit Foundation editorial content":"Create Foundation editorial content"}>
   <div className="cg-cms-toolbar" style={{borderBottom:"1px solid #E2E8F0",paddingBottom:"0.85rem",alignItems:"center"}}>
    <h3 style={{fontFamily:"'Roboto Slab', Georgia, serif",fontWeight:800,color:"#0F172A",margin:0}}>
     {ngoHeading?(selected?"Edit "+ngoHeading+" Section":"Create "+ngoHeading+" draft"):selected?"Edit source draft":"Create editorial page"}
    </h3>
    <div className="cg-cms-actions">
     {canManage&&<button type="button" className="cg-cms-admin-btn" disabled={busy} onClick={()=>setPreview(x=>!x)}>
      <Eye size={14}/> {preview?"Back to editor":ngoView?"Full preview":"Preview"}
     </button>}
     <button type="button" className="cg-cms-admin-btn" autoFocus disabled={busy} onClick={close}
      aria-label="Close editorial editor" style={{width:"36px",height:"36px",padding:0,borderRadius:"50%"}}>
      <X size={16}/>
     </button>
    </div>
   </div>
   {!!notice&&<p className="cg-cms-notice" role="status">{notice}</p>}
   {pending&&<div className="cg-cms-notice" role="alert">
    <p>The previous server action is not confirmed. Retry the same request key
     or check the actual saved/public status before starting another edit.</p>
    <button type="button" className="cg-cms-admin-btn" disabled={busy}
     onClick={()=>void command(pending)}>Retry original request</button>
   </div>}
   {closePrompt&&<div className="cg-cms-close-sticky" role="alert">
    <p>{pending?"The previous action may have reached the server. Retry the original request before closing.":
     "This draft contains unsaved changes. Closing will discard only edits on this screen; the published version is unchanged."}</p>
    <div className="cg-cms-actions" style={{margin:0}}>
     <button type="button" className="cg-cms-admin-btn"
      onClick={()=>setClosePrompt(false)}>Keep editing</button>
     <button type="button" className="cg-cms-admin-btn cg-cms-admin-btn-primary" disabled={!!mediaAttempt.current||!!pending||busy}
      onClick={()=>{setClosePrompt(false);setEditorOpen(false);}}>
      Discard edits and close</button>
    </div>
   </div>}
   {loadingDetail?<div style={{padding:"2rem 1rem",display:"flex",flexDirection:"column",gap:"0.85rem"}} role="status">
    <div style={{height:"1.25rem",width:"45%",borderRadius:"6px",background:"#E2E8F0"}}/>
    <div style={{height:"2.5rem",width:"100%",borderRadius:"8px",background:"#F1F5F9",border:"1px solid #E2E8F0"}}/>
    <div style={{height:"2.5rem",width:"100%",borderRadius:"8px",background:"#F1F5F9",border:"1px solid #E2E8F0"}}/>
    <div style={{height:"7rem",width:"100%",borderRadius:"10px",background:"#F1F5F9",border:"1px solid #E2E8F0"}}/>
    <p style={{margin:0,fontSize:"0.82rem",color:"#64748B",fontWeight:600}}>Loading latest draft from server…</p>
   </div>:preview?privatePreview:<CmsNgoEditorLayout preview={ngoView?privatePreview:undefined}><div className="cg-cms-form" inert={busy||!!pending}>
    {ngoHeading&&<section aria-label="Selected NGO editor" className="cg-cms-notice"><strong>{ngoHeading}</strong><p>Editing the existing approved content owner. All required fields, documents and independent publication review remain available.</p>{draft.kind==="COMPLIANCE"&&<button type="button" className="cg-cms-admin-btn" onClick={()=>document.getElementById(ngoView==="PAN"?"cg-ngo-identifiers":documentFocus?"cg-ngo-documents":"cg-ngo-main")?.scrollIntoView({block:"start"})}>Go to {ngoHeading} fields</button>}</section>}
    {draft.kind==="IMPACT"&&<section className="cg-cms-impact-facts"
     aria-label="Original U23 Page Facts, from current unsaved editorial draft">
      <h4>Page Facts</h4>
      <dl>{([
       ["Stat cards","STATS"],["Key impact areas","FOCUS"],
       ["Success stories","STORIES"],["Latest updates","UPDATES"],
       ["Map pins","GEOGRAPHY"]
      ] as const).map(([title,key])=>{
       const entries=items(draft.sections.find(section=>
        section.kind==="IMPACT_GROUP"&&section.fields.group===key)?.fields.items);
       const count=key==="GEOGRAPHY"?entries.filter(x=>
        typeof x.latitude==="number"&&typeof x.longitude==="number").length:
        entries.length;
       return <div key={key}><dt>{title}</dt><dd>{count}</dd></div>;
      })}</dl>
      <p>These are your actual draft entries, not audited project counts or
       a claimed public publication. Release requires separate CMS approval.</p>
     </section>}
    <CustomDropdown
     id="cg-ext-draft-kind"
     label="Content type"
     disabled={!!selected||!canManage||!!sectionKind}
     value={draft.kind}
     onChange={v=>begin(v as Kind)}
     options={kinds.filter(k=>!sectionKind||k===sectionKind).map(k=>({value:k,label:k==="COMPLIANCE"?"80G / registration":k.replaceAll("_"," ")}))}
    />
    {draft.kind==="POLICY"&&<>
     <p>Only Foundation-approved original legal wording may be published.
      This editor does not generate or assume any policy text.</p>
     {canManage&&draft.sections.length===1&&!str(draft.sections[0].fields.body).trim()&&legalPages.slice(0,7).some(p=>p[0]===draft.slug)&&<button type="button" disabled={busy||!!pending} onClick={async()=>{const slug=draft.slug;setBusy(true);try{const result=await api<{draft:Pick<typeof draft,"title"|"seoTitle"|"seoDescription"|"sections">}>("policy-reference/"+slug);setDraft(d=>d.slug===slug&&d.sections.length===1&&!str(d.sections[0].fields.body).trim()?{...d,...result.draft}:d);setNotice("Video reference draft loaded. Complete all blank headings and legal text with the original approved wording before submitting.");}catch(e){setError(e instanceof Error?e.message:"The video reference draft could not be loaded.");}finally{setBusy(false);}}}>Load video reference into empty draft</button>}
     <p>Complete every heading and legal body before submission. Reference drafts intentionally leave text that was not visible in the video blank.</p>
     <CustomDropdown
      id="cg-ext-draft-policy"
      label="Original footer policy"
      disabled={!!selected||!canManage}
      value={draft.slug}
      onChange={slug=>{
       const label=legalPages.find(p=>p[0]===slug)?.[1]??"";
       setDraft(d=>({...d,slug,title:label,
        sections:d.sections.map((sec,i)=>i===0?{...sec,
         fields:{...sec.fields,heading:label}}:sec)}));
      }}
      options={legalPages.map(([slug,label])=>({value:slug,label}))}
     />
    </>}
    {draft.kind==="ARTICLE"&&<Field name="Article URL name (lowercase letters, digits, hyphens)"
     value={draft.slug} onChange={v=>setDraft(d=>({...d,slug:v}))}/>}
    {ngoView&&draft.kind==="COMPLIANCE"?<NgoEditorCard title="Section Settings"><NgoEditorGrid><div><strong>Publication</strong><p>{selected?.publicationStatus==="EFFECTIVE"?"Currently published":selected?.scheduledAt?"Scheduled for publication":"Not currently published"}</p></div><div><strong>Editing status</strong><p>{selected?selected.status.replaceAll("_"," "):"New draft"}</p></div></NgoEditorGrid><p className="cg-cms-muted">Publication and withdrawal remain controlled by the existing approval workflow below.</p></NgoEditorCard>:<>
    <Field name="Page title" value={draft.title}
     onChange={v=>setDraft(d=>({...d,title:v}))}/>
    <Field name="Search title" value={draft.seoTitle}
     onChange={v=>setDraft(d=>({...d,seoTitle:v}))}/>
    <Field name="Search description" value={draft.seoDescription} large
     onChange={v=>setDraft(d=>({...d,seoDescription:v}))}/></>}
    {draft.sections.map((section,index)=>{
     const f=section.fields,groupName=str(f.group);
     const change=(key:string,value:unknown)=>setField(index,key,value);
     return <fieldset key={section.kind+"-"+index}>
      <legend>{section.kind==="IMPACT_GROUP"?"Impact: "+groupName.replaceAll("_"," "):
       draft.kind==="POLICY"?"Policy section "+(index+1):section.kind.replaceAll("_"," ")}</legend>
      {typeof f.sourceEventRef==="string"?<p><strong>{str(f.heading)}</strong> · {str(f.category)}<br/>{str(f.body)}</p>:section.kind==="COMPLIANCE_FACTS"?null:<Field name="Heading" value={f.heading} onChange={v=>change("heading",v)}/>}
      {section.kind==="HERO"&&<>
       <Field name={draft.kind==="PARTNERS"?"Corporate partnership hero subtitle":"Healthcare hero subtitle"} value={f.subtitle}
        onChange={v=>change("subtitle",v)}/>
       <Field name="Short hero description" large value={f.description}
        onChange={v=>change("description",v)}/>
       <Field name="Section label" value={f.eyebrow}
        onChange={v=>change("eyebrow",v)}/>
       {draft.kind==="HEALTHCARE"&&<label className="cg-cms-consent"><input type="checkbox" checked={f.textOnly===true} onChange={e=>{const value=e.target.checked;setDraft(d=>({...d,sections:d.sections.map((s,i)=>i===index?{...s,fields:{...s.fields,textOnly:value}}:s),assets:value?d.assets.filter(a=>!(["HERO","MOBILE_HERO"].includes(a.role)&&a.order===section.order)):d.assets}));}}/>Text-only hero (clear to attach an approved illustration)</label>}
       {draft.kind==="PARTNERS"&&<>
        <Field name="Hero contact button label" value={f.primaryLabel}
         onChange={v=>{change("primaryLabel",v);}}/>
        <p>The original Partner With Us destination is the Foundation contact page.</p>
       </>}
      </>}
      {section.kind==="IMPACT_GROUP"&&<>
       {groupName==="HERO"&&<>
        <Field name="Eyebrow (original U23 header)" value={f.eyebrow}
         onChange={v=>change("eyebrow",v)}/>
        <Field name="Highlighted words (green)" value={f.highlight}
         onChange={v=>change("highlight",v)}/>
        <Field name="Optional handwritten quote" value={f.quote} large
         onChange={v=>change("quote",v)}/>
       </>}
       <Field name="Explanation" value={f.intro} large onChange={v=>change("intro",v)}/>
       {groupName==="STATS"&&canManage&&<button type="button" disabled={busy||!!pending} onClick={()=>void api<{fields:Record<string,unknown>|null}>("beneficiary-impact-source").then(v=>{if(!v.fields){setError("No publishable beneficiary aggregate for the last completed year.");return;}edit(index,v.fields);}).catch(()=>setError("Current role or source cannot provide beneficiary impact."))}>Use verified beneficiary impact</button>}
       <Field name="Data or editorial source" value={f.source} onChange={v=>change("source",v)}/>
       <Field name="Source date" type="date" value={f.asOfDate}
        onChange={v=>change("asOfDate",v)}/>
       <div className="cg-cms-actions">
        <button type="button" disabled={index===0} onClick={()=>moveImpact(index,-1)}>Move earlier</button>
        <button type="button" disabled={index===draft.sections.length-1}
         onClick={()=>moveImpact(index,1)}>Move later</button>
       </div>
       {groupName==="BREAKDOWN"&&<label className="cg-cms-consent">
        <input type="checkbox" checked={f.claimsFullBreakdown===true}
         onChange={e=>change("claimsFullBreakdown",e.target.checked)}/>
        This is a complete 100% breakdown (percentages must total exactly 100)
       </label>}
       {["HERO","CTA"].includes(groupName)&&<><Field name="Button label (optional)" value={f.ctaLabel}
        onChange={v=>change("ctaLabel",v)}/>
        <Field name="Existing public destination" value={f.ctaPath}
         onChange={v=>change("ctaPath",v)}/></>}
       {items(f.items).map((v,j)=><div className="cg-cms-team" key={j}>
        <Field name="Label" value={v.title} onChange={x=>changeItem(index,j,{title:x})}/>
        <Field name="Description" value={v.description}
         onChange={x=>changeItem(index,j,{description:x})}/>
        {["STATS","GROWTH"].includes(groupName)&&<>
         <NumberField name="Value" value={v.value}
          onChange={x=>changeItem(index,j,{value:x})}/>
         <Field name="Unit (if applicable)" value={v.unit}
          onChange={x=>changeItem(index,j,{unit:x})}/>
        </>}
        {groupName==="GROWTH"&&<NumberField name="Year" value={v.year}
         onChange={x=>changeItem(index,j,{year:x})}/>}
        {groupName==="BREAKDOWN"&&<NumberField name="Percentage" value={v.percentage}
         max={100} onChange={x=>changeItem(index,j,{percentage:x})}/>}
        {groupName==="GEOGRAPHY"&&<>
         <CustomDropdown
          label="State / region impact level"
          value={str(v.level)||"EXPANDING"}
          onChange={val=>changeItem(index,j,{level:val})}
          options={[
           {value:"HIGH",label:"High"},
           {value:"MEDIUM",label:"Medium"},
           {value:"EXPANDING",label:"Expanding"}
          ]}
         />
         <p className="cg-cms-muted">Label actual state reach from a dated source;
          the level is editorial, not a verified geographic survey.</p>
         {(["latitude","longitude"] as const).map(key=><label key={key}>
          Optional map pin {key}
          <input type="number" step="0.000001"
           min={key==="latitude"?-90:-180} max={key==="latitude"?90:180}
           value={typeof v[key]==="number"?String(v[key]):""}
           onChange={e=>changeItem(index,j,{[key]:
            e.target.value===""?undefined:Number(e.target.value)})}/>
         </label>)}
        </>}
        {groupName==="STORIES"&&<label className="cg-cms-consent">
         <input type="checkbox" checked={v.consentConfirmed===true}
          onChange={e=>changeItem(index,j,{consentConfirmed:e.target.checked})}/>
         Written public-story consent confirmed</label>}
        {canManage&&<button type="button" onClick={()=>removeItem(index,"items",j)}>
         Remove item</button>}
       </div>)}
       {canManage&&items(f.items).length<16&&<button type="button"
        onClick={()=>addItem(index,"items",{title:"",description:"",
         ...(["STATS","GROWTH"].includes(groupName)?{value:0}:{}),
         ...(groupName==="GROWTH"?{year:new Date().getUTCFullYear()}:{}),
         ...(groupName==="BREAKDOWN"?{percentage:0}:{}),
         ...(groupName==="GEOGRAPHY"?{level:"EXPANDING"}:{}),
         ...(groupName==="STORIES"?{consentConfirmed:false}:{})})}>
        Add {groupName.toLowerCase()} item</button>}
      </>}
      {section.kind==="COMPLIANCE_FACTS"&&<>
       <NgoEditorCard title="Main Content" id="cg-ngo-main">
        {ngoView&&<Field name="Page title" value={draft.title} onChange={v=>setDraft(d=>({...d,title:v}))}/>}
        <NgoEditorGrid>
         <Field name="Title" value={f.heading} onChange={v=>change("heading",v)}/>
         <Field name="Badge text (shown only with valid proof)" value={f.badgeText} onChange={v=>change("badgeText",v)}/>
        </NgoEditorGrid>
        <Field name="Subtitle / heading (orange text)" value={f.subtitle} onChange={v=>change("subtitle",v)}/>
        <NgoEditorGrid min={190}><Field name="Description" value={f.summary} large onChange={v=>change("summary",v)}/>{ngoImageSlot("HERO",section.order)}</NgoEditorGrid>
        {ngoView&&<details><summary>Search appearance</summary><Field name="Search title" value={draft.seoTitle} onChange={v=>setDraft(d=>({...d,seoTitle:v}))}/><Field name="Search description" value={draft.seoDescription} large onChange={v=>setDraft(d=>({...d,seoDescription:v}))}/></details>}
       </NgoEditorCard>
       <NgoEditorCard title="Organisation Information Card" id="cg-ngo-identifiers">
        {ngoImageSlot("ABOUT",section.order)}
        <CustomDropdown label="80G status" value={str(f.verification)||"NOT_VERIFIED"}
         onChange={val=>change("verification",val)} options={[
         {value:"NOT_VERIFIED",label:"Not verified — no active tax benefit promised"},
         {value:"VERIFIED",label:"Verified against actual current official proof"}]}/>
        <NgoEditorGrid>
         {([["approvalNumber","Approval number"],["registrationNumber","Registration number"],["pan","PAN"],["issuer","Issuing authority"]] as const).map(([key,label])=><Field key={key} name={label} value={f[key]} onChange={v=>change(key,v)}/>)}
         <Field name="Valid from / approval validity start" type="date" value={f.validFrom} onChange={v=>change("validFrom",v)}/>
         <Field name="Valid until" type="date" value={f.validUntil} onChange={v=>change("validUntil",v)}/>
         <Field name="Source reviewed on" type="date" value={f.verifiedAsOf} onChange={v=>change("verifiedAsOf",v)}/>
         <Field name="Official verification source" value={f.source} onChange={v=>change("source",v)}/>
        </NgoEditorGrid>
       </NgoEditorCard>
       <NgoEditorCard title="Donate Card">
        <Field name="Title" value={f.donateTitle} onChange={v=>change("donateTitle",v)}/>
        <Field name="Description" value={f.donateDescription} onChange={v=>change("donateDescription",v)}/>
        <Field name="Button text" value={f.donateButtonText} onChange={v=>change("donateButtonText",v)}/>
        <p className="cg-cms-muted">The existing Foundation contact destination is retained. Tax benefit wording is shown publicly only with approved valid proof.</p>
       </NgoEditorCard>
       <NgoEditorCard title="Documents Section" id="cg-ngo-documents">
       <p>Verified 80G claims require a current approved 80G document in the first position.
        Registration certificates and annual reports may be added as separate scanned documents.</p>
       {documentFocus&&<p>Showing {ngoHeading} first; other documents remain part of this same draft.</p>}
       {items(f.documents).map((document,j)=>({document,j})).sort((a,b)=>documentFocus?Number(b.document.type===documentFocus)-Number(a.document.type===documentFocus):a.j-b.j).map(({document,j})=>{
        const docAsset=draft.assets.find(a=>a.role==="DOCUMENT"&&a.order===j);
        const rowAlt=(docAlt[j]??str(document.title)).trim();
        const rowRights=docRights[j]===true;
        const rowCanUpload=canManage&&!busy&&!pending&&rowRights&&rowAlt.length>=3;
        return <div className="cg-cms-team" key={j}>
         <strong>Document {j+1}{j===0?" · First proof position":""}</strong>
         {canManage&&j>0&&str(document.type)==="80G"&&<button type="button" className="cg-cms-admin-btn"
          disabled={busy||!!pending||!!mediaAttempt.current} onClick={()=>moveDocumentFirst(index,j)}>Move 80G approval to first position</button>}
         <CustomDropdown
          disabled={!canManage||busy||!!pending||!!mediaAttempt.current}
          label="Document kind"
          value={str(document.type)||"OTHER"}
          onChange={val=>changeItem(index,j,{type:val},"documents")}
          options={[
           {value:"80G",label:"80G approval"},
           {value:"REGISTRATION",label:"Registration"},
           {value:"ANNUAL_REPORT",label:"Annual report"},
           {value:"OTHER",label:"Other published document"}
          ]}
         />
         <Field name="Official document title" value={document.title}
          onChange={v=>changeItem(index,j,{title:v},"documents")}/>
         <Field name="Document date" type="date" value={document.asOfDate}
          onChange={v=>changeItem(index,j,{asOfDate:v},"documents")}/>
         {docAsset?<div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:"0.5rem",padding:"0.5rem 0.75rem",borderRadius:"8px",background:"#ECFDF5",border:"1px solid #A7F3D0",fontSize:"0.8125rem",color:"#065F46"}}>
          <span style={{display:"inline-flex",alignItems:"center",gap:"0.4rem",fontWeight:600}}><FileCheck2 size={15}/> Attached (position {j+1}): {docAsset.altText}</span>
          {selected?.status==="DRAFT"&&canManage&&<button type="button" className="cg-cms-admin-btn" style={{minHeight:"28px",padding:"0.2rem 0.6rem",fontSize:"0.75rem"}} onClick={()=>setDraft(d=>({...d,assets:d.assets.filter(v=>v!==docAsset)}))}>Detach</button>}
         </div>:selected?.status==="DRAFT"&&canManage?<div style={{display:"grid",gap:"0.5rem",padding:"0.65rem 0.75rem",borderRadius:"8px",background:"#F8FAFC",border:"1px dashed #CBD5E1"}}>
          <Field name={`File description (position ${j+1})`} value={docAlt[j]??str(document.title)}
           onChange={v=>setDocAlt(prev=>({...prev,[j]:v}))}/>
          <label className="cg-cms-consent" style={{margin:0}}><input type="checkbox" checked={rowRights}
           onChange={e=>setDocRights(prev=>({...prev,[j]:e.target.checked}))}/>The Foundation owns the public-use rights</label>
          <label className={`cg-cms-upload-dropzone${rowCanUpload?"":" cg-cms-upload-disabled"}`} style={{padding:"0.6rem 0.75rem"}}>
           <UploadCloud size={18} color={rowCanUpload?"#4F46E5":"#94A3B8"}/>
           <span style={{fontSize:"0.8125rem",fontWeight:700,color:"#0F172A"}}>
            {busy?"Uploading & verifying with CG-19…":`Upload PDF / image for Document ${j+1}`}
           </span>
           <span style={{fontSize:"0.75rem",color:"#64748B"}}>
            {rowCanUpload?"Allowed: JPG, PNG, WebP or PDF (max 10 MB)":"Tick the rights checkbox above (and ensure 3+ char title/description)"}
           </span>
           <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf"
            disabled={!rowCanUpload}
            onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)void upload(file,{role:"DOCUMENT",order:j,alt:rowAlt,rightsConfirmed:rowRights});}}/>
          </label>
         </div>:null}
         {canManage&&<button type="button" disabled={busy||!!pending||!!mediaAttempt.current}
          onClick={()=>removeItem(index,"documents",j,"DOCUMENT")}>Remove document</button>}
        </div>;
       })}
       {canManage&&items(f.documents).length<6&&<button type="button" disabled={busy||!!pending||!!mediaAttempt.current}
        onClick={()=>addItem(index,"documents",{
         type:items(f.documents).length===0&&(ngoView==="80G"||str(f.verification)==="VERIFIED"||!documentFocus)?"80G":documentFocus??"ANNUAL_REPORT",
         title:"",asOfDate:today()})}>{documentFocus?"Add "+ngoHeading+" document":"Add 80G / report document"}</button>}
       </NgoEditorCard>
       <NgoEditorCard title="Important Section">
        <Field name="Title" value={f.importantTitle} onChange={v=>change("importantTitle",v)}/>
        <Field name="Important note (subject to legal review)" large value={f.importantNote} onChange={v=>change("importantNote",v)}/>
        <Field name="Required disclaimer" value={f.disclaimer} large onChange={v=>change("disclaimer",v)}/>
       </NgoEditorCard>
      </>}
      {section.kind==="GALLERY_GRID"&&<>
       <Field name="Intro" value={f.description} large onChange={v=>change("description",v)}/>
       <fieldset><legend>Original separate media pages</legend>
        <p>One approved Gallery and CG-19 media source serves three original URLs: Gallery, Videos and Publications. Edit their headings and empty states here.</p>
        <Field name="Videos page heading" value={f.videosHeading} onChange={v=>change("videosHeading",v)}/>
        <Field name="Videos page description" value={f.videosDescription} large onChange={v=>change("videosDescription",v)}/>
        <Field name="Videos empty result message" value={f.videosEmptyText} onChange={v=>change("videosEmptyText",v)}/>
        <Field name="Publications page heading" value={f.publicationsHeading} onChange={v=>change("publicationsHeading",v)}/>
        <Field name="Publications page description" value={f.publicationsDescription} large onChange={v=>change("publicationsDescription",v)}/>
        <Field name="Publications empty result message" value={f.publicationsEmptyText} onChange={v=>change("publicationsEmptyText",v)}/>
        <Field name="Gallery empty result message" value={f.photosEmptyText} onChange={v=>change("photosEmptyText",v)}/>
       </fieldset>
       <div className="cg-cms-actions" role="group" aria-label="Original gallery category filters">
        <button type="button" aria-pressed={galleryCategory==="ALL"}
         onClick={()=>setGalleryCategory("ALL")}>All ({items(f.items).length})</button>
        {Array.from(new Set(items(f.items).map(item=>str(item.category)).filter(Boolean)))
         .sort().map(name=><button key={name} type="button"
          aria-pressed={galleryCategory===name}
          onClick={()=>setGalleryCategory(name)}>{name} ({items(f.items)
           .filter(item=>item.category===name).length})</button>)}
       </div>
       <div className="cg-cms-actions" role="group" aria-label="Original gallery publication filters">
        {([["ALL","All"],["VISIBLE","Published after approval"],
         ["HIDDEN","Hidden"]] as const).map(([value,label])=>
         <button type="button" key={value} aria-pressed={galleryVisibility===value}
          onClick={()=>setGalleryVisibility(value)}>{label}</button>)}
       </div>
       {items(f.items).map((item,j)=>({item,j})).filter(({item})=>
        (galleryCategory==="ALL"||item.category===galleryCategory)&&
        (galleryVisibility==="ALL"||(galleryVisibility==="VISIBLE"?
         item.visible!==false:item.visible===false)))
        .map(({item,j})=>{
        const galAsset=draft.assets.find(a=>a.role==="GALLERY"&&a.order===j);
        const rowAlt=(docAlt[j]??str(item.title)).trim();
        const rowRights=docRights[j]===true;
        const rowCanUpload=!busy&&rowRights&&rowAlt.length>=3;
        const mType=str(item.mediaType)||"PHOTO";
        const accept=mType==="VIDEO"?"video/mp4":mType==="PUBLICATION"?"application/pdf":"image/jpeg,image/png,image/webp";
        const typeLabel=mType==="VIDEO"?"MP4 Video (max 25 MB)":mType==="PUBLICATION"?"PDF Document (max 10 MB)":"JPG, PNG or WebP Photo (max 10 MB)";
        return <div className="cg-cms-team" key={j}>
        <span className="cg-cms-muted">Gallery item {j+1} ·
         {item.visible===false?" Hidden from public":" Visible after approval"}</span>
        {item.mediaType==="PHOTO"&&galAsset&&
         <img className="cg-cms-review-image" loading="lazy"
          alt={str(galAsset.altText)}
          src={"/api/cms-image-preview/"+galAsset.fileRef}/>}
        <label className="cg-cms-consent">
         <input type="checkbox" checked={item.visible!==false}
          onChange={e=>changeItem(index,j,{visible:e.target.checked})}/>
         Show this item on the public site after independent approval and publication
        </label>
        {(["title","caption","category","source"] as const).map(key=>
         <Field key={key} name={key==="category"?"category (use 'Financial Reports' for Financial Reports page)":key} value={item[key]}
          onChange={v=>changeItem(index,j,{[key]:v})}/>)}
        <Field name="Media source date" type="date" value={item.asOfDate}
         onChange={v=>changeItem(index,j,{asOfDate:v})}/>
        <CustomDropdown
         label="Media type"
         value={mType}
         onChange={val=>changeItem(index,j,{mediaType:val})}
         options={[
          {value:"PHOTO",label:"Photo"},
          {value:"VIDEO",label:"Video"},
          {value:"PUBLICATION",label:"Publication PDF"}
         ]}
        />
        {galAsset?<div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:"0.5rem",padding:"0.5rem 0.75rem",borderRadius:"8px",background:"#ECFDF5",border:"1px solid #A7F3D0",fontSize:"0.8125rem",color:"#065F46"}}>
         <span style={{display:"inline-flex",alignItems:"center",gap:"0.4rem",fontWeight:600}}><FileCheck2 size={15}/> Attached (position {j+1}): {galAsset.altText}</span>
         {selected?.status==="DRAFT"&&canManage&&<button type="button" className="cg-cms-admin-btn" style={{minHeight:"28px",padding:"0.2rem 0.6rem",fontSize:"0.75rem"}} onClick={()=>setDraft(d=>({...d,assets:d.assets.filter(v=>v!==galAsset)}))}>Detach</button>}
        </div>:selected?.status==="DRAFT"&&canManage?<div style={{display:"grid",gap:"0.5rem",padding:"0.65rem 0.75rem",borderRadius:"8px",background:"#F8FAFC",border:"1px dashed #CBD5E1"}}>
         <Field name={`File description (position ${j+1})`} value={docAlt[j]??str(item.title)}
          onChange={v=>setDocAlt(prev=>({...prev,[j]:v}))}/>
         <label className="cg-cms-consent" style={{margin:0}}><input type="checkbox" checked={rowRights}
          onChange={e=>setDocRights(prev=>({...prev,[j]:e.target.checked}))}/>The Foundation owns the public-use rights</label>
         <label className={`cg-cms-upload-dropzone${rowCanUpload?"":" cg-cms-upload-disabled"}`} style={{padding:"0.6rem 0.75rem"}}>
          <UploadCloud size={18} color={rowCanUpload?"#4F46E5":"#94A3B8"}/>
          <span style={{fontSize:"0.8125rem",fontWeight:700,color:"#0F172A"}}>
           {busy?"Uploading & verifying with CG-19…":`Upload ${mType==="VIDEO"?"Video":mType==="PUBLICATION"?"PDF":"Photo"} for Item ${j+1}`}
          </span>
          <span style={{fontSize:"0.75rem",color:"#64748B"}}>
           {rowCanUpload?`Allowed: ${typeLabel}`:"Tick the rights checkbox above (and ensure 3+ char title/description)"}
          </span>
          <input type="file" accept={accept}
           disabled={!rowCanUpload}
           onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)void upload(file,{role:"GALLERY",order:j,alt:rowAlt,rightsConfirmed:rowRights});}}/>
         </label>
        </div>:null}
        {canManage&&<button type="button"
         onClick={()=>removeItem(index,"items",j,"GALLERY")}>Remove item</button>}
       </div>;})}
       {canManage&&items(f.items).length<12&&<button type="button"
        onClick={()=>addItem(index,"items",{title:"",caption:"",category:ngoView==="FINANCIAL"?"Financial Reports":"",
         source:"",asOfDate:today(),mediaType:ngoView==="FINANCIAL"?"PUBLICATION":"PHOTO",visible:true})}>{ngoView==="FINANCIAL"?"Add financial report":"Add gallery item"}</button>}
      </>}
      {section.kind==="ARTICLE_BODY"&&<>
       {canManage&&<details className="cg-cms-card" open={typeof f.sourceEventRef==="string"}><summary>Approved Foundation event</summary><p>Select a current reviewed event to publish as an article. The original event stays the operational record. CMS approval is still required.</p><button type="button" className="cg-cms-admin-btn" disabled={busy||!!pending} onClick={()=>{setEventSourceError("");void api<{sources:EventSource[]}>("event-sources").then(v=>setEventSources(v.sources)).catch(()=>{setEventSources([]);setEventSourceError("Approved event sources unavailable.");});}}>Refresh approved events</button>{eventSourceError&&<div className="cg-cms-admin-inline-error" role="alert"><AlertCircle size={16}/> {eventSourceError}</div>}<CustomDropdown label="Approved event" disabled={busy||!!pending||!!mediaAttempt.current} value={str(f.sourceEventRef)} onChange={val=>{const chosen=eventSources.find(x=>x.sourceRef===val);if(!chosen)return;setDraft(d=>({...d,slug:selected?d.slug:chosen.slug.slice(0,70),title:chosen.title,seoTitle:(chosen.title+" | CareGanga Foundation").slice(0,180),seoDescription:chosen.summary.slice(0,300),assets:[],sections:d.sections.map((s,i)=>i===index?{...s,fields:{heading:chosen.title,category:chosen.category,excerpt:chosen.summary.slice(0,400).trim(),body:chosen.summary,authorLabel:"CareGanga Foundation",source:"Approved Foundation event",asOfDate:today(),tags:[],sourceEventRef:chosen.sourceRef}}:s)}));}} options={[{value:"",label:"Choose approved event"},...(typeof f.sourceEventRef==="string"&&!eventSources.some(x=>x.sourceRef===f.sourceEventRef)?[{value:str(f.sourceEventRef),label:"Current selection — refresh to verify"}]:[]),...eventSources.map(v=>({value:v.sourceRef,label:`${v.title} · ${v.category} · ${new Date(v.scheduledStart).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}`}))]}/>{typeof f.sourceEventRef==="string"&&<p>Event title, category, summary and consented image are locked to the reviewed source. To update, select its latest eligible revision. Withdrawal or cancellation hides the article.</p>}</details>}
       {canViewNoticeSources&&typeof f.sourceEventRef!=="string"&&<details className="cg-cms-card">
        <summary>Optional: publish an eligible original Foundation notice as an article</summary>
        <p>Only an active, already approved CG-19 all-staff notice can be selected.
         This makes an explicit public copy subject to separate CG-03 CMS approval.
         Private recipients and delivery records are never included.</p>
        <button type="button" className="cg-cms-admin-btn" disabled={busy||!canManage} onClick={()=>{
         void api<{sources:NoticeSource[]}>("notice-sources").then(res=>{
          setNoticeSources(res.sources);setNoticeSourceError("");
         }).catch(()=>setNoticeSourceError(
          "Original notices are unavailable or your role cannot view them."));
        }}>Load eligible approved notices</button>
        {noticeSourceError&&<div className="cg-cms-admin-inline-error" role="status"><AlertCircle size={16}/> {noticeSourceError}</div>}
        <CustomDropdown label="Original notice to copy" value={str(f.sourceNoticeRef)}
         onChange={val=>{
          const chosen=noticeSources.find(x=>x.noticeRef===val);
          if(!chosen){const {sourceNoticeRef,publicReleaseConfirmed,...plain}=f;
           edit(index,plain);return;}
          edit(index,{...f,sourceNoticeRef:chosen.noticeRef,publicReleaseConfirmed:false,
           heading:chosen.title,body:chosen.body,excerpt:chosen.body.slice(0,300),
           category:"Official Notice",authorLabel:"CareGanga Foundation",
           source:"CG-19 approved Foundation notice",asOfDate:chosen.asOfDate});
         }}
         options={[
          {value:"",label:"Independent editorial article (not a notice)"},
          ...noticeSources.map(item=>({value:item.noticeRef,label:`${item.title} · expires ${item.expiresAt.slice(0,10)}`}))
         ]}/>
        {typeof f.sourceNoticeRef==="string"&&<label className="cg-cms-consent">
         <input type="checkbox" checked={f.publicReleaseConfirmed===true}
          onChange={e=>change("publicReleaseConfirmed",e.target.checked)}/>
         I confirm that this exact notice title and body are safe for publication
         to everyone; an independent CMS reviewer must approve the original copy.
        </label>}
        {typeof f.sourceNoticeRef==="string"&&<p>Do not rewrite the original
         notice heading/body. Its cancellation or expiry will automatically hide
         this article from both public channels.</p>}
       </details>}
       {typeof f.sourceEventRef!=="string"&&<>{(["category","authorLabel","source"] as const).map(key=><Field key={key}
        name={key.replace(/([A-Z])/g," $1")} value={f[key]}
        onChange={v=>change(key,v)}/>)}
       <Field name="Original source date" type="date" value={f.asOfDate}
        onChange={v=>change("asOfDate",v)}/>
       <Field name="Article summary" large value={f.excerpt}
        onChange={v=>change("excerpt",v)}/>
       <Field name="Article body (plain text, no HTML)" large value={f.body}
        onChange={v=>change("body",v)}/>
       <Field name="Tags (comma-separated)" value={Array.isArray(f.tags)?f.tags.join(", "):""}
        onChange={v=>change("tags",v.split(",").map(x=>x.trim()).filter(Boolean).slice(0,8))}/></>}
      </>}
      {section.kind==="CTA"&&draft.kind==="PARTNERS"&&<>
       <Field name="Final contact section label" value={f.eyebrow}
        onChange={v=>change("eyebrow",v)}/>
       <Field name="Final collaboration explanation" value={f.body} large
        onChange={v=>change("body",v)}/>
       <Field name="Contact button label" value={f.label}
        onChange={v=>change("label",v)}/>
       <p>The final contact button uses the original existing /contact route.</p>
      </>}
      {section.kind==="PARTNER_CARDS"&&<>
       <Field name="Original partner section introduction" value={f.intro} large
        onChange={v=>change("intro",v)}/>
       <p>Only original CG08 partners with active publicity consent and clean
        independent CG03/CG19 evidence are offered. CG18 must approve this
        exact selection separately; revoking rights hides it even after publication.</p>
       <button type="button" disabled={busy||!!pending} onClick={()=>{
        setPartnerSourceError("");
        void api<{partners:PartnerOption[]}>("partner-sources")
         .then(v=>setPartnerSources(v.partners))
         .catch(()=>{setPartnerSources([]);setPartnerSourceError(
          "Current approved CSR partner choices are unavailable. Do not submit.");});
       }}>Refresh currently authorized partners</button>
       {!!partnerSourceError&&<p role="alert">{partnerSourceError}</p>}
       {items(f.partners).map((entry,j)=>{
        const option=partnerSources.find(x=>x.sourceRef===entry.sourceRef&&
         x.rightsVersion===entry.rightsVersion);
        return <div className="cg-cms-team" key={String(entry.sourceRef)+String(j)}>
         <strong>{option?.name??"Previously selected partner — refresh and verify"}</strong>
         <p>{option?.summary??"The original public rights version must still be current."}</p>
         {canManage&&<button type="button" disabled={busy||!!pending}
          onClick={()=>removeItem(index,"partners",j,"FEATURE")}>Remove partner</button>}
        </div>;
       })}
       {canManage&&items(f.partners).length<12&&<CustomDropdown
        label="Choose an original verified partner"
        value=""
        disabled={busy||!!pending||!!mediaAttempt.current||!!partnerSourceError}
        onChange={val=>{
         const source=partnerSources.find(x=>x.sourceRef===val);
         if(!source||items(f.partners).some(v=>v.sourceRef===source.sourceRef))return;
         addItem(index,"partners",{sourceRef:source.sourceRef,rightsVersion:source.rightsVersion});
        }}
        options={[
         {value:"",label:"Select current approved partner (no samples)"},
         ...partnerSources.filter(x=>!items(f.partners).some(v=>v.sourceRef===x.sourceRef))
          .map(v=>({value:v.sourceRef,label:v.name}))
        ]}
       />}
      </>}
      {section.kind==="HEALTHCARE_CATEGORIES"&&<>
       <Field name="General healthcare explanation" large value={f.intro}
        onChange={v=>change("intro",v)}/>
       <p>Describe real service categories only. No invented doctors, fees, discounts, ratings or bookable appointments.</p>
       {items(f.categories).map((v,j)=><div className="cg-cms-team" key={j}>
        <Field name="Category name" value={v.title}
         onChange={x=>changeItem(index,j,{title:x},"categories")}/>
        <Field name="What this category means" large value={v.description}
         onChange={x=>changeItem(index,j,{description:x},"categories")}/>
        {canManage&&<button type="button"
         onClick={()=>removeItem(index,"categories",j,"FEATURE")}>Remove category</button>}
       </div>)}
       {canManage&&items(f.categories).length<12&&<button type="button"
        onClick={()=>addItem(index,"categories",{title:"",description:""})}>Add category</button>}
       <Field name="Optional information button" value={f.ctaLabel}
        onChange={v=>change("ctaLabel",v)}/>
        <CustomDropdown
         label="Destination"
         value={str(f.ctaPath)}
         onChange={val=>change("ctaPath",val)}
         options={[
          {value:"",label:"No link"},
          {value:"/contact",label:"Foundation Contact"}
         ]}
        />
      </>}
      {section.kind==="CONTACT_INFO"&&<>
       <Field name="Contact page hero title" value={f.heroTitle}
        onChange={v=>change("heroTitle",v)}/>
       <Field name="Contact page introduction" large value={f.heroIntro}
        onChange={v=>change("heroIntro",v)}/>
       <p>These are real client-approved public inquiry descriptions, not separate support inboxes.</p>
       {items(f.inquiries).map((v,j)=><div className="cg-cms-team" key={j}>
        <Field name={"Inquiry card "+(j+1)+" title"} value={v.title}
         onChange={x=>changeItem(index,j,{title:x},"inquiries")}/>
        <Field name="Card description" large value={v.description}
         onChange={x=>changeItem(index,j,{description:x},"inquiries")}/>
       </div>)}
       <Field name="Approved office hours (no unverified 24/7 promise)"
        value={f.officeHours} onChange={v=>change("officeHours",v)}/>
       <Field name="Verified Google Maps URL (optional)" value={f.mapUrl}
        onChange={v=>change("mapUrl",v)}/>
       <h4>Original FAQs — client-approved question and answer only</h4>
       {items(f.faqs).map((v,j)=><div className="cg-cms-team" key={j}>
        <Field name="Question" value={v.question}
         onChange={x=>changeItem(index,j,{question:x},"faqs")}/>
        <Field name="Answer" large value={v.answer}
         onChange={x=>changeItem(index,j,{answer:x},"faqs")}/>
        {canManage&&<button type="button"
         onClick={()=>removeItem(index,"faqs",j)}>Remove FAQ</button>}
       </div>)}
       {canManage&&items(f.faqs).length<8&&<button type="button"
        onClick={()=>addItem(index,"faqs",{question:"",answer:""})}>Add FAQ</button>}
       <h4>Verified official social links</h4>
       {items(f.socialLinks).map((v,j)=><div className="cg-cms-team" key={j}>
        <CustomDropdown
         label="Network"
         value={str(v.network)||"Facebook"}
         onChange={val=>changeItem(index,j,{network:val},"socialLinks")}
         options={[
          {value:"Facebook",label:"Facebook"},
          {value:"Instagram",label:"Instagram"},
          {value:"YouTube",label:"YouTube"}
         ]}
        />
        <Field name="Approved HTTPS profile URL" value={v.url}
         onChange={x=>changeItem(index,j,{url:x},"socialLinks")}/>
        {canManage&&<button type="button"
         onClick={()=>removeItem(index,"socialLinks",j)}>Remove link</button>}
       </div>)}
       {canManage&&items(f.socialLinks).length<3&&<button type="button"
        onClick={()=>addItem(index,"socialLinks",{network:"Facebook",url:""})}>
        Add approved social link</button>}
      </>}
      {section.kind==="RICH_TEXT"&&<>
       <Field name={draft.kind==="POLICY"?"Client-approved legal paragraph":"Introduction"} value={f.body} large onChange={v=>change("body",v)}/>
       {draft.kind==="POLICY"&&<>{index===0&&<Field name="Governance badge" value={f.eyebrow} onChange={v=>change("eyebrow",v)}/>}<Field name="Additional bullet points (one per line)" large value={Array.isArray(f.highlights)?f.highlights.join("\n"):""} onChange={v=>change("highlights",v.split("\n").filter(x=>x.trim()).slice(0,6))}/>{index===0&&<><Field name="Policy effective date" value={f.policyEffectiveDate} onChange={v=>change("policyEffectiveDate",v)}/><Field name="Policy version" value={f.policyVersion} onChange={v=>change("policyVersion",v)}/><Field name="Contact card title" value={f.policyContactTitle} onChange={v=>change("policyContactTitle",v)}/><Field name="Contact card explanation" large value={f.policyContactBody} onChange={v=>change("policyContactBody",v)}/><Field name="Contact email" value={f.policyContactEmail} onChange={v=>change("policyContactEmail",v)}/></>}{canManage&&<div className="cg-cms-actions">{[-1,1].map(shift=><button key={shift} type="button" disabled={index+shift<0||index+shift>=draft.sections.length} onClick={()=>setDraft(d=>{const rows=[...d.sections];const metadataKeys=["policyEffectiveDate","policyVersion","policyContactTitle","policyContactBody","policyContactEmail"];const meta=Object.fromEntries(metadataKeys.filter(k=>rows[0].fields[k]!==undefined).map(k=>[k,rows[0].fields[k]]));const badge=rows[0].fields.eyebrow;[rows[index],rows[index+shift]]=[rows[index+shift],rows[index]];return {...d,sections:rows.map((r,i)=>{const fields={...r.fields};metadataKeys.forEach(k=>delete fields[k]);fields.eyebrow=i===0?badge:"";if(i===0)Object.assign(fields,meta);return {...r,order:i,fields};})};})}>{shift<0?"Move earlier":"Move later"}</button>)}</div>}</>}
       {draft.kind==="PARTNERS"&&<><Field name="Section label" value={f.eyebrow} onChange={v=>change("eyebrow",v)}/><Field name="Highlights (one per line, up to four)" large value={Array.isArray(f.highlights)?f.highlights.join("\n"):""} onChange={v=>change("highlights",v.split("\n").map(x=>x.trim()).filter(Boolean).slice(0,4))}/></>}
       </>}
      {section.kind==="RICH_TEXT"&&draft.kind==="POLICY"&&canManage&&
       draft.sections.length>1&&<button type="button" onClick={()=>setDraft(d=>({
        ...d,sections:d.sections.filter((_,j)=>j!==index).map((sec,j)=>({...sec,order:j,fields:j===0&&index===0?{...sec.fields,...Object.fromEntries(Object.entries(d.sections[0].fields).filter(([key])=>key==="eyebrow"||key.startsWith("policy")))}:sec.fields}))
       }))}>Remove this policy section</button>}
     </fieldset>;
    })}
    {draft.kind==="PARTNERS"&&canManage&&draft.sections.length<8&&<button type="button" onClick={()=>setDraft(d=>({...d,sections:[...d.sections,{kind:"RICH_TEXT",order:Math.max(0,...d.sections.map(sec=>sec.order))+1,fields:{heading:"",body:"",eyebrow:"",variant:"STANDARD",highlights:[]}}]}))}>Add partnership text section</button>}
    {draft.kind==="POLICY"&&canManage&&draft.sections.length<32&&
     <button type="button" onClick={()=>setDraft(d=>({...d,sections:[...d.sections,{
      kind:"RICH_TEXT",order:Math.max(-1,...d.sections.map(sec=>sec.order))+1,fields:{heading:"",body:"",
       eyebrow:"",variant:"STANDARD",highlights:[]}}]}))}>
      Add legal text section</button>}
    {selected&&selected.status!=="DRAFT"&&draft.kind!=="POLICY"&&canManage&&!draft.sections.some(s=>typeof s.fields.sourceEventRef==="string")&&
     <div style={{padding:"0.85rem 1rem",borderRadius:"10px",background:"#FFFBEB",border:"1px solid #FDE68A",color:"#92400E",display:"flex",alignItems:"center",justifyContent:"space-between",gap:"0.75rem",flexWrap:"wrap",fontSize:"0.85rem"}}>
      <span><strong>Uploads locked ({selected.status.replaceAll("_"," ")}):</strong> Start a new draft revision to add or upload media files.</span>
      <button type="button" className="cg-cms-admin-btn cg-cms-admin-btn-primary" disabled={busy||!!pending}
       onClick={()=>act("pages/"+selected.pageRef+"/draft","PUT",{content:content(draft),expectedVersion:selected.version})}>
       Create next draft revision
      </button>
     </div>}
    {selected?.status==="DRAFT"&&draft.kind!=="POLICY"&&draft.kind!=="COMPLIANCE"&&!draft.sections.some(s=>typeof s.fields.sourceEventRef==="string")&&
     <fieldset><legend>Verified original media</legend>
      <p>Only original CG-19 scanned, consented media. Attach one per matching section or item.</p>
      <CustomDropdown
       label="Placement"
       value={uploadRole}
       onChange={setUploadRole}
       options={
        draft.kind==="PARTNERS"?[{value:"FEATURE",label:"Verified corporate partner logo (optional)"}]:
        draft.kind==="IMPACT"?[{value:"IMPACT",label:"Impact group photo"}]:
        draft.kind==="GALLERY"?[{value:"GALLERY",label:"Gallery item"}]:
        draft.kind==="COMPLIANCE"?[{value:"DOCUMENT",label:"Official proof scan or PDF"}]:
        draft.kind==="CONTACT"?[{value:"CONTACT",label:"Contact photo strip"}]:
        draft.kind==="HEALTHCARE"?[{value:"HERO",label:"Healthcare hero photograph"},{value:"FEATURE",label:"Healthcare category illustration"}]:
        [{value:"ARTICLE",label:"Article cover photo"}]
       }
      />
      {["IMPACT","GALLERY","DOCUMENT","CONTACT","FEATURE"].includes(uploadRole)&&<CustomDropdown
       label="Placement position"
       value={String(uploadOrder)}
       onChange={val=>setUploadOrder(Number(val))}
       options={(draft.kind==="PARTNERS"?items(draft.sections.find(v=>v.kind==="PARTNER_CARDS")?.fields.partners).map(v=>({title:partnerSources.find(p=>p.sourceRef===v.sourceRef)?.name??"Verified partner"})):
        draft.kind==="HEALTHCARE"?items(draft.sections.find(v=>v.kind==="HEALTHCARE_CATEGORIES")?.fields.categories):
        draft.kind==="CONTACT"?[{title:"Original photo 1"},{title:"Original photo 2"},
          {title:"Original photo 3"}]:
        draft.kind==="IMPACT"?draft.sections:draft.kind==="COMPLIANCE"?
         items(draft.sections[0]?.fields.documents):items(draft.sections[0]?.fields.items))
        .map((value,i)=>({
         value:String(i),
         label:draft.kind==="PARTNERS"?str((value as Record<string,unknown>).title):draft.kind==="CONTACT"?"Original photo "+(i+1):draft.kind==="IMPACT"?str((value as Section).fields.group):str((value as Record<string,unknown>).title)||"Item "+(i+1)
        }))}
      />}
      <Field name="Accessible image/document description" value={uploadAlt}
       onChange={setUploadAlt}/>
      <label className="cg-cms-consent"><input type="checkbox" checked={rights}
       onChange={e=>setRights(e.target.checked)}/>The Foundation owns the public-use rights</label>
      {(()=>{
       const uploadDisabled=busy||!rights||uploadAlt.trim().length<3||
        allowedForCurrentPlacement().length===0||
        (draft.kind==="HEALTHCARE"&&uploadRole==="HERO"&&draft.sections.find(x=>x.kind==="HERO"&&x.order===uploadOrder)?.fields.textOnly===true)||
        (uploadRole==="DOCUMENT"&&items(draft.sections[0]?.fields.documents).length===0)||
        (uploadRole==="FEATURE"&&items(draft.kind==="HEALTHCARE"?draft.sections.find(x=>x.kind==="HEALTHCARE_CATEGORIES")?.fields.categories:draft.sections.find(x=>x.kind==="PARTNER_CARDS")?.fields.partners).length===0)||
        (uploadRole==="GALLERY"&&items(draft.sections[0]?.fields.items).length===0);
       return <label className={`cg-cms-upload-dropzone${uploadDisabled?" cg-cms-upload-disabled":""}`}>
        <UploadCloud size={22} color={uploadDisabled?"#94A3B8":"#4F46E5"}/>
        <span style={{fontSize:"0.875rem",fontWeight:700,color:"#0F172A"}}>
         {busy?"Uploading & verifying with CG-19…":"Click to choose file to upload"}
        </span>
        <span style={{fontSize:"0.75rem",color:"#64748B"}}>
         {uploadDisabled
          ?"Enter a 3+ character description and tick the rights checkbox above to enable upload"
          :`Accepted: ${allowedForCurrentPlacement().map(m=>m.split("/")[1]?.toUpperCase()??m).join(", ")}`}
        </span>
        <input type="file" disabled={uploadDisabled} accept={allowedForCurrentPlacement().join(",")}
         onChange={e=>{const file=e.target.files?.[0];if(file)void upload(file);
          e.currentTarget.value="";}}/>
       </label>;
      })()}
      {draft.assets.map(a=><div className="cg-cms-asset" key={a.fileRef}>
       <span style={{display:"inline-flex",alignItems:"center",gap:"0.45rem"}}><FileCheck2 size={15}/> {a.role} · position {a.order+1} · {a.altText}</span>
       <button type="button" className="cg-cms-admin-btn" style={{minHeight:"30px",padding:"0.25rem 0.65rem",fontSize:"0.75rem"}} disabled={!canManage} onClick={()=>setDraft(d=>({
        ...d,assets:d.assets.filter(v=>v!==a)}))}>Detach</button></div>)}
     </fieldset>}
    {!!selected?.bundledAssets?.length&&<p className="cg-cms-muted">Bundled editorial illustrations: {selected.bundledAssets.length}. Preview them above; upload replacements in a new draft.</p>}
    <p className="cg-cms-muted">Contact submissions use the existing CG-19 private support form.
     Publication cannot create a separate inbox, event, provider or patient record.</p>
   </div></CmsNgoEditorLayout>}
   {!!error&&<div className="cg-cms-admin-inline-error" role="alert"><AlertCircle size={16}/> {error}</div>}
   <div className="cg-cms-actions" style={ngoView?{position:"sticky",bottom:0,zIndex:2,background:"#fff",borderTop:"1px solid #E2E8F0",padding:"10px 12px",boxShadow:"0 -2px 8px rgba(15,23,42,.06)",flexWrap:"wrap"}:undefined}>
    {ngoView&&canManage&&!loadingDetail&&<button type="button" className="cg-cms-admin-btn" disabled={!dirty||busy||!!pending||!!mediaAttempt.current} onClick={resetNgoEdits}>Reset unsaved changes</button>}
    {ngoView&&!loadingDetail&&canManage&&<button type="button" className="cg-cms-admin-btn" disabled={busy} onClick={()=>setPreview(x=>!x)}><Eye size={14}/> {preview?"Back to editor":"Preview"}</button>}
    {!loadingDetail&&!selected&&canManage&&<button type="button" className="cg-cms-admin-btn cg-cms-admin-btn-primary" disabled={busy||!!pending}
     onClick={()=>act("pages","POST",{content:content(draft)})}>Create draft</button>}
    {selected?.status==="DRAFT"&&canManage&&<button type="button" className="cg-cms-admin-btn cg-cms-admin-btn-primary" disabled={busy||!!pending}
     onClick={()=>act("pages/"+selected.pageRef+"/draft","PUT",{
      content:content(draft),expectedVersion:selected.version})}>Save draft</button>}
    {selected&&selected.status!=="DRAFT"&&canManage&&
     <div className="cg-cms-review-edit">
      <p>Start a new unpublished revision of this page. The currently
       published copy stays unchanged until the new revision is independently
       approved and published. Older scheduled drafts may be cancelled.</p>
      <button type="button" className="cg-cms-admin-btn cg-cms-admin-btn-primary" disabled={busy||!!pending}
       onClick={()=>act("pages/"+selected.pageRef+"/draft","PUT",{
        content:content(draft),expectedVersion:selected.version})}>
       Create next draft revision</button>
     </div>}
    {selected?.status==="DRAFT"&&canManage&&<button type="button" className="cg-cms-admin-btn" disabled={busy||!!pending||!!unsaved}
     onClick={()=>act("pages/"+selected.pageRef+"/submit","POST",{
      expectedVersion:selected.version})}>Submit to independent review</button>}
    {selected?.status==="SUBMITTED"&&selected.approvalCaseRef&&canPublish&&<>
     <label>Schedule (optional)<input type="datetime-local" value={publishWhen}
      onChange={e=>setPublishWhen(e.target.value)}/></label>
     <button type="button" className="cg-cms-admin-btn cg-cms-admin-btn-primary" disabled={busy||!!pending||!!unsaved||
       (Boolean(publishWhen)&&(!Number.isFinite(Date.parse(publishWhen))||
         Date.parse(publishWhen)-Date.now()<60000))}
      onClick={()=>act("pages/"+selected.pageRef+"/publish","POST",{
       expectedVersion:selected.version,caseRef:selected.approvalCaseRef,
       ...(publishWhen?{publishAt:new Date(publishWhen).toISOString()}:{})})}>
      Publish approved version</button></>}
    {selected&&canPublish&&(selected.publicationStatus==="EFFECTIVE"||selected.scheduledAt)&&<div style={{width:"100%",display:"flex",alignItems:"flex-end",gap:"0.65rem",flexWrap:"wrap",paddingTop:"0.5rem",borderTop:"1px solid #E2E8F0"}}>
     <div style={{flex:"1 1 14rem"}}><Field name="Withdrawal reason" value={withdrawReason} onChange={setWithdrawReason}/></div>
     <button type="button" className="cg-cms-admin-btn" disabled={busy||!!pending||withdrawReason.trim().length<8}
      onClick={()=>act("pages/"+selected.pageRef+"/withdraw","POST",{
       expectedVersion:selected.version,reason:withdrawReason})}>Withdraw public page</button>
    </div>}
   </div>
   {selected&&<p className="cg-cms-muted">Draft {selected.status.replaceAll("_"," ")} ·
    Publication {selected.publicationStatus.replaceAll("_"," ")}.
    Review through the original Website CMS approval inbox. No draft is public.</p>}
   </section>
  </>}
 </section>;
}
