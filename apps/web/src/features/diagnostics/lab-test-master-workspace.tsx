"use client";
import {useCallback,useEffect,useRef,useState,type FormEvent} from "react";
import Link from "next/link";
import {ArrowLeft,CheckCircle2,Download,FlaskConical,FolderTree,IndianRupee,Package,Plus,RefreshCw,RotateCcw,Save,Search,Tag} from "lucide-react";
import {HealthSelect} from "../health-network/health-select";
import {
 diagnosticsCall,writeUncertain,moneyMinor,formatRupees,localDateTimeToUtc,toLocalDateTime,
 type DiagnosticCategory,type DiagnosticTest,type DiagnosticPackage,
 type DiagnosticCenter,type DiagnosticMapping,type DiagnosticPrice
} from "./diagnostic-api";
type Props={canManage:boolean;canViewPricing:boolean;
 canManagePricing:boolean;canApprovePricing:boolean};
type Summary={totalTests:number;activeTests:number;categories:number;packages:number;
 publishedOffers:number;averagePublishedPatientPriceMinor:string|null};
const samples=["BLOOD","URINE","STOOL","SALIVA","SWAB","TISSUE","OTHER","NOT_APPLICABLE"];
const label=(s:string)=>s.replaceAll("_"," ").toLowerCase().replace(/\b\w/g,x=>x.toUpperCase());
function csvCell(raw:unknown){
 const s=String(raw??"");
 return '"'+(/^[\s]*[=+\-@]/.test(s)?"'"+s:s).replaceAll('"','""')+'"';
}
export function LabTestMasterWorkspace({canManage,canViewPricing,
 canManagePricing,canApprovePricing}:Props){
 const [summary,setSummary]=useState<Summary|null>(null);
 const [categories,setCategories]=useState<DiagnosticCategory[]>([]);
 const [tests,setTests]=useState<DiagnosticTest[]>([]);
 const [packages,setPackages]=useState<DiagnosticPackage[]>([]);
 const [centers,setCenters]=useState<DiagnosticCenter[]>([]);
 const [mappings,setMappings]=useState<DiagnosticMapping[]>([]);
 const [prices,setPrices]=useState<DiagnosticPrice[]>([]);
 const priceFilter=useRef({status:"",offset:0});
 const [nextPriceOffset,setNextPriceOffset]=useState<number|null>(null),[priceLoading,setPriceLoading]=useState(false);
 const [centerRef,setCenterRef]=useState("");
 const [selectedRef,setSelectedRef]=useState("");
 const [mainTab,setMainTab]=useState<"TESTS"|"CATEGORIES"|"PRICING">("TESTS");
 const [tab,setTab]=useState("Test Information");
 const [search,setSearch]=useState("");
 const [filterCategory,setFilterCategory]=useState(""),[filterSample,setFilterSample]=useState(""),[filterStatus,setFilterStatus]=useState("");
 const [testOffset,setTestOffset]=useState(0),[nextTestOffset,setNextTestOffset]=useState<number|null>(null);
 const [testLoading,setTestLoading]=useState(false);
 const testEpoch=useRef(0),appliedTests=useRef({q:"",categoryRef:"",sampleType:"",status:"",offset:0});
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const [uncertain,setUncertain]=useState(false);
 const keys=useRef<Record<string,string>>({});
 const centerEpoch=useRef(0);
 const [showForm,setShowForm]=useState(false),[editRef,setEditRef]=useState("");
 const editVersion=useRef<number|null>(null);
 const [catCode,setCatCode]=useState(""),[catName,setCatName]=useState("");
 const [testCode,setTestCode]=useState(""),[testName,setTestName]=useState("");
 const [testFrom,setTestFrom]=useState(""),[testUntil,setTestUntil]=useState("");
 const [categoryRef,setCategoryRef]=useState(""),[sampleType,setSampleType]=useState("BLOOD");
 const [description,setDescription]=useState(""),[parameters,setParameters]=useState("");
 const [pkgCode,setPkgCode]=useState(""),[pkgName,setPkgName]=useState("");
 const [pkgDescription,setPkgDescription]=useState("");
 const [pkgFrom,setPkgFrom]=useState(""),[pkgUntil,setPkgUntil]=useState("");
 const [pkgTests,setPkgTests]=useState<{testRef:string;quantity:number}[]>([]);
 const [addTest,setAddTest]=useState("");
 const [kind,setKind]=useState<"TEST"|"PACKAGE">("TEST"),[itemRef,setItemRef]=useState("");
 const [mappingRef,setMappingRef]=useState("");
 const [basePrice,setBasePrice]=useState(""),[patientPrice,setPatientPrice]=useState("");
 const [from,setFrom]=useState(""),[to,setTo]=useState("");
 const [discountReason,setDiscountReason]=useState("");
 const [reviewPassword,setReviewPassword]=useState("");
 const [rejectReviewRef,setRejectReviewRef]=useState("");

 const loadTests=useCallback(async()=>{
  const epoch=++testEpoch.current,filter=appliedTests.current;
  setTestLoading(true);
  try{
   const query=new URLSearchParams({offset:String(filter.offset)});
   if(filter.q)query.set("q",filter.q);if(filter.categoryRef)query.set("categoryRef",filter.categoryRef);
   if(filter.sampleType)query.set("sampleType",filter.sampleType);if(filter.status)query.set("status",filter.status);
   const result=await diagnosticsCall<{tests:DiagnosticTest[];nextOffset:number|null}>("tests?"+query.toString());
   if(epoch!==testEpoch.current)return;
   if(!Array.isArray(result.tests)||result.tests.length>100)throw Error("The test list could not be verified.");
   setTests(result.tests);setTestOffset(filter.offset);setNextTestOffset(result.nextOffset??null);
  }catch(e){if(epoch===testEpoch.current){setTests([]);setNextTestOffset(null);}throw e;}
  finally{if(epoch===testEpoch.current)setTestLoading(false);}
 },[]);
 const reload=useCallback(async()=>{
  const [overview,cat,,p,lab]=await Promise.all([
   diagnosticsCall<Summary>("catalog/admin"),
   diagnosticsCall<{categories:DiagnosticCategory[]}>("categories"),
   loadTests(),
   diagnosticsCall<{packages:DiagnosticPackage[]}>("packages"),
   canViewPricing?diagnosticsCall<{centers:DiagnosticCenter[]}>("centers/eligible"):Promise.resolve({centers:[]})
  ]);
  setSummary(overview);setCategories(cat.categories??[]);
  setPackages(p.packages??[]);
  setCenters(lab.centers??[]);
 },[loadTests,canViewPricing]);
 const reloadCenter=useCallback(async(ref:string)=>{
  const epoch=++centerEpoch.current;
  setPrices([]);setNextPriceOffset(null);
  if(!ref){setMappings([]);setPriceLoading(false);return;}
  setPriceLoading(true);
  const filter=priceFilter.current;
  try{const [a,p]=await Promise.all([
   diagnosticsCall<{mappings:DiagnosticMapping[]}>(
    "centers/"+encodeURIComponent(ref)+"/tests"),
   diagnosticsCall<{prices:DiagnosticPrice[];nextOffset:number|null}>(
    "centers/"+encodeURIComponent(ref)+"/test-prices?"+new URLSearchParams({priceStatus:filter.status,offset:String(filter.offset)}).toString())
  ]);
  if(epoch===centerEpoch.current){
   setMappings(a.mappings??[]);setPrices(p.prices??[]);setNextPriceOffset(p.nextOffset??null);
  }}finally{if(epoch===centerEpoch.current)setPriceLoading(false);}
 },[]);
 useEffect(()=>{
  let mounted=true;
  void reload().catch(e=>{if(mounted)setError(e instanceof Error?e.message:
   "Current lab catalogue records are unavailable.");}).finally(()=>{
   if(mounted)setLoading(false);
  });
  return()=>{mounted=false;++centerEpoch.current;++testEpoch.current;};
 },[reload]);
 useEffect(()=>{
  if(!canViewPricing)return;
  priceFilter.current={status:"",offset:0};setNextPriceOffset(null);setMappings([]);setPrices([]);setItemRef("");setMappingRef("");
  void reloadCenter(centerRef).catch(e=>setError(e instanceof Error?e.message:
   "Center test mappings cannot be confirmed."));
 },[centerRef,canViewPricing,reloadCenter]);
 function filterPrices(status:string,offset=0){
  if(!centerRef||busy||uncertain||priceLoading)return;
  priceFilter.current={status,offset};setReviewPassword("");setRejectReviewRef("");setError("");
  void reloadCenter(centerRef).catch(e=>setError(e instanceof Error?e.message:"The current prices are unavailable."));
 }
 const selected=testLoading?null:tests.find(t=>t.testRef===selectedRef)??null;
 const visible=testLoading?[]:tests;
 function searchTests(reset=false,offset=0,paging=false){
  if(busy||uncertain||showForm||testLoading)return;
  appliedTests.current=paging?{...appliedTests.current,offset}:reset?{q:"",categoryRef:"",sampleType:"",status:"",offset:0}:{q:search.trim(),categoryRef:filterCategory,sampleType:filterSample,status:filterStatus,offset:0};
  setSelectedRef("");setTests([]);setNextTestOffset(null);setError("");
  void loadTests().catch(e=>setError(e instanceof Error?e.message:"The test list is unavailable."));
 }
 async function change(operation:string,path:string,method:"POST"|"PATCH",
  fields:Record<string,unknown>,success:string,refreshCenter=true){
  if(busy||uncertain)return;
  const requestKey=keys.current[operation]??crypto.randomUUID();
  keys.current[operation]=requestKey;
  setBusy(true);setError("");setNotice("");
  try{
   await diagnosticsCall(path,method,{requestKey,...fields});
   delete keys.current[operation];
   if(operation==="test-edit"||operation==="test-create"){setShowForm(false);setEditRef("");editVersion.current=null;}
   // A confirmed commit must not become an "uncertain write" just because
   // a later list refresh fails or the network goes offline.
   setNotice(success);
   try{
    await reload();
    if(refreshCenter&&canViewPricing&&centerRef)await reloadCenter(centerRef);
   }catch(e){
    setError("Saved successfully, but the latest list could not be refreshed. "+
     "Use Refresh before making another change.");
   }
  }catch(e){
   setError(e instanceof Error?e.message:"This change could not be confirmed.");
   if(writeUncertain(e))setUncertain(true);
   else delete keys.current[operation];
  }finally{setBusy(false);}
 }
 function openForm(record?:DiagnosticTest,copy=false){
  setEditRef(record&&!copy?record.testRef:"");editVersion.current=record&&!copy?record.revision:null;
  setTestCode(record&&!copy?record.code:"");
  setTestName(record?(copy?record.name+" copy":record.name):"");
  setCategoryRef(record?.categoryRef??"");
  setSampleType(record?.sampleType??"BLOOD");
  setDescription(record?.clinicalDescription??"");
  setParameters(record?.parametersDescription??"");
  setTestFrom(record&&!copy?toLocalDateTime(record.activeFromUtc):"");
  setTestUntil(record&&!copy?toLocalDateTime(record.activeToUtc):"");
  setShowForm(true);
 }
 function saveCategory(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  void change("category","categories","POST",{code:catCode,name:catName},
   "Category created in the Foundation catalogue.",false);
 }
 function saveTest(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  try{
   const activeFromUtc=testFrom?localDateTimeToUtc(testFrom,"test start"):null;
   const activeToUtc=testUntil?localDateTimeToUtc(testUntil,"test end"):null;
   if(activeToUtc&&activeFromUtc&&activeToUtc<=activeFromUtc)
    throw Error("Test availability must end after it starts.");
   const record=tests.find(x=>x.testRef===editRef);
   if(editRef&&(!record||record.revision!==editVersion.current))throw Error("The test has changed or is unavailable. Reopen the current record before saving.");
   const fields={testCode,name:testName,categoryRef,sampleType,
    clinicalDescription:description,parametersDescription:parameters,
    activeFromUtc,activeToUtc};
   if(record)void change("test-edit","tests/"+encodeURIComponent(record.testRef),
    "PATCH",{...fields,expectedVersion:record.revision,status:record.status},
    "Test details updated. Previously approved revisions remain in the audit.",false);
   else void change("test-create","tests","POST",fields,
    "Diagnostic test created with source-backed availability.",false);
  }catch(e){setError(e instanceof Error?e.message:"Check the test availability dates.");}
 }
 function savePackage(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  try{
   const activeFromUtc=pkgFrom?localDateTimeToUtc(pkgFrom,"package start"):null;
   const activeToUtc=pkgUntil?localDateTimeToUtc(pkgUntil,"package end"):null;
   if(activeToUtc&&activeFromUtc&&activeToUtc<=activeFromUtc||
     activeToUtc&&new Date(activeToUtc).getTime()<=Date.now())
    throw Error("Package end must be after its start and in the future.");
   void change("package","packages","POST",
    {packageCode:pkgCode,name:pkgName,description:pkgDescription,
     tests:pkgTests,activeFromUtc,activeToUtc},
    "Package created with frozen test versions and a source validity window.",false);
  }catch(e){setError(e instanceof Error?e.message:"Check the package dates.");}
 }
 function saveMapping(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(!centerRef)return;
  void change("mapping","centers/"+encodeURIComponent(centerRef)+"/tests","POST",
   {kind,itemRef},"Test or package mapped to this verified lab.");
 }
 function savePrice(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  const found=mappings.find(m=>m.mappingRef===mappingRef);
  if(!found||found.status!=="ACTIVE"){setError("Choose an active mapped test.");return;}
  try{
   const base=moneyMinor(basePrice),patient=moneyMinor(patientPrice);
   if(patient>base)throw Error("The patient commercial price cannot exceed the base price.");
   const effectiveFromUtc=localDateTimeToUtc(from,"start time");
   const effectiveToUtc=to?localDateTimeToUtc(to,"end time"):null;
   if(effectiveToUtc&&effectiveToUtc<=effectiveFromUtc)
    throw Error("The end time must be after the start time.");
   void change("price","centers/"+encodeURIComponent(centerRef)+"/test-prices","POST",
    {mappingRef,expectedMappingVersion:found.revision,effectiveFromUtc,effectiveToUtc,
     basePriceMinor:base,patientPriceMinor:patient,currency:"INR",discountReason},
    "Commercial price proposed. Another authorized reviewer must approve it.");
  }catch(e){setError(e instanceof Error?e.message:"Check the proposed price.");}
 }
 function reviewPrice(p:DiagnosticPrice,action:"APPROVE"|"REJECT"){
  if(!p.reviewCaseRef||!p.reviewCaseRevision||
    !["SUBMITTED","IN_REVIEW"].includes(p.reviewStatus??"")){
   setError("The original price review cannot be confirmed. Refresh before deciding.");
   return;
  }
  if(reviewPassword.length<8){
   setError("Enter your current Foundation password to review this proposed price.");
   return;
  }
  const currentPassword=reviewPassword;
  setReviewPassword("");setRejectReviewRef("");
  const approved=action==="APPROVE";
  void change((approved?"approval:":"rejection:")+p.priceRef,
   "test-prices/"+encodeURIComponent(p.priceRef)+(approved?"/approve":"/reject"),"POST",
   {expectedVersion:p.version,expectedCaseRevision:p.reviewCaseRevision,currentPassword},
   approved?"Original Foundation approval completed. No payment was collected.":
    "Price proposal rejected through the original Foundation review. No published price was created.");
 }
 function deactivate(){
  if(!selected||busy||uncertain||selected.status!=="ACTIVE")return;
  void change("deactivate:"+selected.testRef,
   "tests/"+encodeURIComponent(selected.testRef),"PATCH",
   {testCode:selected.code,name:selected.name,categoryRef:selected.categoryRef,
    sampleType:selected.sampleType,parametersDescription:selected.parametersDescription,
    clinicalDescription:selected.clinicalDescription,status:"INACTIVE",
    expectedVersion:selected.revision,activeFromUtc:selected.activeFromUtc,
    activeToUtc:selected.activeToUtc},
   "Test deactivated. Original approved price records remain preserved.");
 }
 async function exportVisible(){
  if(!visible.length||busy||uncertain)return;
  setBusy(true);setError("");
  try{
   const response=await diagnosticsCall<{tests:{
    testRef:string;code:string;name:string;category:string;
    sampleType:string;status:string
   }[];exportedCount:number}>("tests/export","POST",
    {testRefs:visible.map(t=>t.testRef)});
   if(!Array.isArray(response.tests)||response.tests.length!==visible.length||response.exportedCount!==visible.length||new Set(response.tests.map(t=>t.testRef)).size!==visible.length||response.tests.some(t=>!visible.some(v=>v.testRef===t.testRef)))
    throw Error("Refresh this page before exporting the currently permitted tests.");
   const rows=[["Test code","Test name","Category","Sample type","Status"],
    ...response.tests.map(t=>[t.code,t.name,t.category,label(t.sampleType),t.status])];
   const blob=new Blob(["\uFEFF"+rows.map(r=>r.map(csvCell).join(",")).join("\r\n")],
    {type:"text/csv;charset=utf-8"});
   const url=URL.createObjectURL(blob);
   const link=document.createElement("a");
   link.href=url;link.download="diagnostic-tests-visible.csv";link.click();
   URL.revokeObjectURL(url);
   setNotice("Exported "+response.tests.length+" currently authorized diagnostic tests.");
  }catch(e){
   setError(e instanceof Error?e.message:"Test export could not be confirmed.");
  }finally{setBusy(false);}
 }
 return <section className="role-workspace cg-health-workspace cg-diagnostics" aria-label="Lab Test Master & Pricing">
  <style>{`
   .cg16-kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px;margin-bottom:10px}
   .cg16-kpi{min-width:0;overflow:hidden;border-radius:10px;padding:9px 10px;border:1px solid #E2E8F0;display:flex;align-items:center;gap:7px;box-shadow:0 1px 3px rgba(10,59,44,.04)}
   .cg16-kpi--emerald{background:linear-gradient(135deg,#F0FDF4 0%,#DCFCE7 100%);border-color:#BBF7D0;color:#16A34A}
   .cg16-kpi--blue{background:linear-gradient(135deg,#EFF6FF 0%,#DBEAFE 100%);border-color:#BFDBFE;color:#2563EB}
   .cg16-kpi--purple{background:linear-gradient(135deg,#F5F3FF 0%,#EDE9FE 100%);border-color:#DDD6FE;color:#7C3AED}
   .cg16-kpi--indigo{background:linear-gradient(135deg,#EEF2FF 0%,#E0E7FF 100%);border-color:#C7D2FE;color:#4F46E5}
   .cg16-kpi--amber{background:linear-gradient(135deg,#FFFBEB 0%,#FEF3C7 100%);border-color:#FDE68A;color:#D97706}
   .cg16-kpi--red{background:linear-gradient(135deg,#FEF2F2 0%,#FEE2E2 100%);border-color:#FECACA;color:#DC2626}
   .cg16-kpi-icon{width:26px;height:26px;border-radius:7px;display:grid;place-items:center;flex-shrink:0}
   .cg16-kpi-body{min-width:0;flex:1}
   .cg16-kpi span{display:block;font-size:clamp(.63rem,.76vw,.73rem);font-weight:600;color:#4B5563;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
   .cg16-kpi strong{display:block;color:#111827;font-size:1.12rem;line-height:1.2;font-variant-numeric:tabular-nums;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
   .cg16-main-tabs{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:4px}
   .cg16-main-tab{display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:.4rem .9rem;border:1px solid #E2E8F0;border-radius:10px;background:#FFFFFF;color:#1F2937;font-size:.81rem;font-weight:600;cursor:pointer}
   .cg16-main-tab:hover{border-color:#86EFAC;background:#F0FDF4}
   .cg16-main-tab.is-active{background:linear-gradient(90deg,#15803D 0%,#0B4F28 100%);color:#FFFFFF;border-color:#0D5C2E;font-weight:700;box-shadow:0 2px 6px rgba(11,79,40,.18)}
   .cg16-split{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,.95fr);gap:14px;align-items:start}
   .cg16-subtabs{display:flex;flex-wrap:wrap;gap:6px}
   .cg16-subtab{padding:5px 10px;border-radius:8px;border:1px solid #E2E8F0;background:#FFFFFF;color:#374151;font-size:.76rem;font-weight:600;cursor:pointer}
   .cg16-subtab[aria-pressed="true"]{background:#DCFCE7;border-color:#0F6E38;color:#0B3D24;font-weight:700}
   @media(max-width:1023px){.cg16-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}.cg16-split{grid-template-columns:minmax(0,1fr)}}
   @media(max-width:640px){.cg16-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.cg16-main-tab{flex:1 1 100%;justify-content:center}}
  `}</style>
  <header className="topbar">
   <div>
    <p className="cg-health-eyebrow" style={{color:"#0F6E38"}}>Diagnostics &amp; Lab</p>
    <h1><FlaskConical size={22} aria-hidden="true" style={{verticalAlign:"-4px",marginRight:"8px",color:"#0F6E38"}}/>Lab Test Master &amp; Pricing</h1>
    <p>Maintain real tests, categories, packages and prices at approved laboratories.</p>
   </div>
   <div className="cg-htopbar-actions">
    <button type="button" className="cg-hbtn-outline" disabled={busy||testLoading||showForm} onClick={()=>void reload().catch(e=>
     setError(e instanceof Error?e.message:"Catalogue cannot be refreshed."))}><RefreshCw size={14} aria-hidden="true"/> Refresh</button>
    <button type="button" className="cg-hbtn-outline" disabled={!visible.length||busy||uncertain} onClick={()=>void exportVisible()}>
     <Download size={14} aria-hidden="true"/> Export ({visible.length})</button>
    {canManage&&<button type="button" className="cg14-btn-green" disabled={busy||uncertain||testLoading||showForm} onClick={()=>openForm()}>
     <Plus size={15} aria-hidden="true"/> Add New Test</button>}
    <Link className="cg-hback-btn" href="/admin/health-network" aria-label="Back to Healthcare Providers" title="Back to Healthcare Providers"><ArrowLeft size={18} aria-hidden="true"/></Link>
   </div>
  </header>
  {loading&&<p role="status" className="cg-module-loading">Checking original diagnostic records…</p>}
  {!!error&&<p role="alert" className="notice error">{error}</p>}
  {!!notice&&<p role="status" className="notice">{notice}</p>}
  {uncertain&&<div className="notice error" role="alert">
   The result may already be saved. Refresh the original records before another change.
   <button type="button" className="cg-hbtn-outline" disabled={busy} onClick={()=>void Promise.all([
    reload(),canViewPricing?reloadCenter(centerRef):Promise.resolve()
   ]).then(()=>{keys.current={};setUncertain(false);setError("");
     setNotice("Current records refreshed. Review what was saved before another change.");})
    .catch(e=>setError(e instanceof Error?e.message:"Records are unavailable."))}>
    Check current records</button></div>}

  {summary&&<div className="cg16-kpis" aria-label="Source-backed diagnostic totals">
   <article className="cg16-kpi cg16-kpi--emerald">
    <div className="cg16-kpi-icon"><FlaskConical size={16} aria-hidden="true"/></div>
    <div className="cg16-kpi-body"><span>Total Tests</span><strong>{summary.totalTests.toLocaleString("en-IN")}</strong></div>
   </article>
   <article className="cg16-kpi cg16-kpi--blue">
    <div className="cg16-kpi-icon"><CheckCircle2 size={16} aria-hidden="true"/></div>
    <div className="cg16-kpi-body"><span>Active Tests</span><strong>{summary.activeTests.toLocaleString("en-IN")}</strong></div>
   </article>
   <article className="cg16-kpi cg16-kpi--purple">
    <div className="cg16-kpi-icon"><FolderTree size={16} aria-hidden="true"/></div>
    <div className="cg16-kpi-body"><span>Categories</span><strong>{summary.categories.toLocaleString("en-IN")}</strong></div>
   </article>
   <article className="cg16-kpi cg16-kpi--indigo">
    <div className="cg16-kpi-icon"><Package size={16} aria-hidden="true"/></div>
    <div className="cg16-kpi-body"><span>Packages</span><strong>{summary.packages.toLocaleString("en-IN")}</strong></div>
   </article>
   <article className="cg16-kpi cg16-kpi--amber">
    <div className="cg16-kpi-icon"><Tag size={16} aria-hidden="true"/></div>
    <div className="cg16-kpi-body"><span>Published Offers</span><strong>{summary.publishedOffers.toLocaleString("en-IN")}</strong></div>
   </article>
   <article className="cg16-kpi cg16-kpi--red">
    <div className="cg16-kpi-icon"><IndianRupee size={16} aria-hidden="true"/></div>
    <div className="cg16-kpi-body"><span>Avg Patient Price</span><strong>{summary.averagePublishedPatientPriceMinor===null?"—":formatRupees(summary.averagePublishedPatientPriceMinor)}</strong></div>
   </article>
  </div>}

  {canManage&&showForm&&<section className="cg14-reg-card">
   <div className="cg14-reg-head">
    <h3><Plus size={16} aria-hidden="true"/> {editRef?"Edit diagnostic test":"Add diagnostic test"}</h3>
   </div>
   <form className="cg14-reg-body" onSubmit={saveTest}>
    <div className="cg14-form-grid-4">
     <label className="cg14-field"><span>Test code *</span><input required maxLength={24} value={testCode}
      placeholder="E.g. LAB-CBC-001" disabled={!!editRef} onChange={e=>setTestCode(e.target.value)}/></label>
     <label className="cg14-field"><span>Test name *</span><input required maxLength={160} value={testName}
      placeholder="Complete Blood Count" onChange={e=>setTestName(e.target.value)}/></label>
     <div className="cg14-field"><span>Category *</span>
      <HealthSelect size="sm" ariaLabel="Category" value={categoryRef}
       options={[{value:"",label:"Select active category"},...categories.filter(c=>c.status==="ACTIVE").map(c=>({value:c.categoryRef,label:c.name}))]}
       onChange={setCategoryRef}/>
     </div>
     <div className="cg14-field"><span>Sample type</span>
      <HealthSelect size="sm" ariaLabel="Sample type" value={sampleType}
       options={samples.map(s=>({value:s,label:label(s)}))}
       onChange={setSampleType}/>
     </div>
     <label className="cg14-field"><span>Available from (blank = now)</span>
      <input type="datetime-local" value={testFrom} onChange={e=>setTestFrom(e.target.value)}/></label>
     <label className="cg14-field"><span>Available until (optional)</span>
      <input type="datetime-local" value={testUntil} onChange={e=>setTestUntil(e.target.value)}/></label>
     <label className="cg14-field"><span>General description</span><input maxLength={2000} value={description}
      placeholder="Short description" onChange={e=>setDescription(e.target.value)}/></label>
     <label className="cg14-field"><span>Test parameters</span><input maxLength={2000} value={parameters}
      placeholder="Parameters included" onChange={e=>setParameters(e.target.value)}/></label>
    </div>
    <div className="toolbar">
     <button className="cg14-btn-green" type="submit" disabled={busy||uncertain}>
      <Save size={14} aria-hidden="true"/> {busy?"Saving…":editRef?"Save test details":"Create test"}</button>
     <button type="button" className="cg-hbtn-outline" disabled={busy||uncertain} onClick={()=>{if(window.confirm("Discard unsaved test changes?"))setShowForm(false);}}>Cancel</button>
    </div>
   </form>
  </section>}

  <div className="cg16-main-tabs" role="tablist" aria-label="Diagnostics sections">
   <button type="button" role="tab" aria-selected={mainTab==="TESTS"} className={`cg16-main-tab${mainTab==="TESTS"?" is-active":""}`} onClick={()=>setMainTab("TESTS")}>
    <FlaskConical size={15} aria-hidden="true"/> Tests &amp; Details ({visible.length})</button>
   {canManage&&<button type="button" role="tab" aria-selected={mainTab==="CATEGORIES"} className={`cg16-main-tab${mainTab==="CATEGORIES"?" is-active":""}`} onClick={()=>setMainTab("CATEGORIES")}>
    <Package size={15} aria-hidden="true"/> Categories &amp; Packages ({packages.length})</button>}
   {canViewPricing&&<button type="button" role="tab" aria-selected={mainTab==="PRICING"} className={`cg16-main-tab${mainTab==="PRICING"?" is-active":""}`} onClick={()=>setMainTab("PRICING")}>
    <IndianRupee size={15} aria-hidden="true"/> Lab Pricing &amp; Approvals</button>}
  </div>

  {mainTab==="TESTS"&&<div className="cg16-split">
   <section className="cg14-reg-card">
    <div className="cg14-reg-head">
     <h3><Search size={15} aria-hidden="true"/> Lab Test Master List</h3>
     <span style={{fontSize:".75rem",opacity:.9}}>Page {Math.floor(testOffset/100)+1}</span>
    </div>
    <div className="cg14-reg-body">
     <form onSubmit={e=>{e.preventDefault();searchTests();}} style={{display:"grid",gap:"8px"}}>
      <div className="cg14-form-grid-4">
       <label className="cg14-field"><span>Search tests</span><input type="search" value={search} maxLength={80} placeholder="Test name or code" onChange={e=>setSearch(e.target.value)}/></label>
       <div className="cg14-field"><span>Category</span>
        <HealthSelect size="sm" ariaLabel="Filter category" value={filterCategory}
         options={[{value:"",label:"All categories"},...categories.map(c=>({value:c.categoryRef,label:c.name}))]}
         onChange={setFilterCategory}/>
       </div>
       <div className="cg14-field"><span>Sample type</span>
        <HealthSelect size="sm" ariaLabel="Filter sample" value={filterSample}
         options={[{value:"",label:"All samples"},...samples.map(v=>({value:v,label:label(v)}))]}
         onChange={setFilterSample}/>
       </div>
       <div className="cg14-field"><span>Status</span>
        <HealthSelect size="sm" ariaLabel="Filter status" value={filterStatus}
         options={[{value:"",label:"All statuses"},{value:"ACTIVE",label:"Active"},{value:"INACTIVE",label:"Inactive"}]}
         onChange={setFilterStatus}/>
       </div>
      </div>
      <div className="toolbar">
       <button className="cg14-btn-green" type="submit" disabled={testLoading||busy||uncertain||showForm}><Search size={14} aria-hidden="true"/> Search</button>
       <button type="button" className="cg-hbtn-outline" disabled={testLoading||busy||uncertain||showForm} onClick={()=>{setSearch("");setFilterCategory("");setFilterSample("");setFilterStatus("");searchTests(true);}}><RotateCcw size={14} aria-hidden="true"/> Reset</button>
      </div>
     </form>
     {testLoading&&<p role="status" style={{margin:0}}>Loading tests…</p>}
     {!loading&&!testLoading&&!visible.length&&!error&&<p role="status" className="cg-module-empty">No matching lab tests were found.</p>}
     {!!visible.length&&<div className="table-wrap"><table className="role-table">
      <thead><tr><th>Test</th><th>Category</th><th>Sample</th><th>Status</th><th>Details</th></tr></thead>
      <tbody>{visible.map(t=><tr key={t.testRef}>
       <td><strong>{t.name}</strong><div style={{fontSize:".74rem",color:"#6B7280"}}>{t.code}</div></td>
       <td>{t.category}</td><td>{label(t.sampleType)}</td>
       <td><span className={`cg-hbadge ${t.status==="ACTIVE"?"cg-hbadge--verified":"cg-hbadge--pending"}`}>{t.status!=="ACTIVE"?"Inactive":
        new Date(t.activeFromUtc).getTime()>Date.now()?"Scheduled":
        t.activeToUtc&&new Date(t.activeToUtc).getTime()<=Date.now()?
        "Expired":"Available"}</span></td>
       <td><button type="button" className="cg-hbtn-outline" disabled={busy||uncertain||showForm} aria-pressed={selectedRef===t.testRef}
        onClick={()=>{setSelectedRef(t.testRef);setTab("Test Information");setShowForm(false);}}>
        View</button></td>
      </tr>)}</tbody></table></div>}
     <nav className="toolbar" aria-label="Test catalogue pages"><button type="button" className="cg-hbtn-outline" disabled={testLoading||busy||uncertain||showForm||testOffset===0} onClick={()=>searchTests(false,Math.max(0,testOffset-100),true)}>Previous</button><span style={{fontSize:".8rem",fontWeight:600}}>Page {Math.floor(testOffset/100)+1}</span><button type="button" className="cg-hbtn-outline" disabled={testLoading||busy||uncertain||showForm||nextTestOffset===null} onClick={()=>{if(nextTestOffset!==null)searchTests(false,nextTestOffset,true);}}>Next</button></nav>
    </div>
   </section>
   <section className="cg14-reg-card cg-diagnostics-detail">
    <div className="cg14-reg-head">
     <h3><FlaskConical size={15} aria-hidden="true"/> Test Details</h3>
    </div>
    <div className="cg14-reg-body">
     {selected?<><div className="cg14-subbox">
       <strong style={{fontSize:".95rem",color:"#0B3D24"}}>{selected.name}</strong>
       <span style={{fontSize:".76rem",color:"#4B5563"}}>{selected.code} · {label(selected.status)}</span>
      </div>
      <div className="cg16-subtabs" role="group" aria-label="Test information sections">
       {["Test Information","Pricing & Discount","Lab Mapping","Report & Settings"].map(name=>
        <button key={name} type="button" className="cg16-subtab" aria-pressed={tab===name}
         onClick={()=>setTab(name)}>{name}</button>)}
      </div>
      {tab==="Test Information"&&<dl className="cg-diagnostics-facts" style={{margin:0}}>
       <div><dt>Category</dt><dd>{selected.category}</dd></div>
       <div><dt>Sample type</dt><dd>{label(selected.sampleType)}</dd></div>
       <div><dt>Available from</dt><dd>{new Date(selected.activeFromUtc).toLocaleString("en-IN")}</dd></div>
       <div><dt>Available until</dt><dd>{selected.activeToUtc?new Date(selected.activeToUtc).toLocaleString("en-IN"):"No scheduled end"}</dd></div>
       <div><dt>Clinical description</dt><dd>{selected.clinicalDescription||"Not recorded"}</dd></div>
       <div><dt>Parameters</dt><dd>{selected.parametersDescription||"Not recorded"}</dd></div>
      </dl>}
      {tab==="Pricing & Discount"&&<p style={{margin:0,fontSize:".82rem"}}>Open the <strong>Lab Pricing &amp; Approvals</strong> tab to view or propose verified commercial prices.</p>}
      {tab==="Lab Mapping"&&<p style={{margin:0,fontSize:".82rem"}}>Each verified lab independently maps active tests under <strong>Lab Pricing &amp; Approvals</strong>.</p>}
      {tab==="Report & Settings"&&<p style={{margin:0,fontSize:".82rem"}}>A test definition is not a patient clinical report. Sample processing requires approved Lab ERP readiness.</p>}
      {canManage&&<div className="toolbar">
       <button type="button" className="cg14-btn-green" disabled={busy||uncertain||testLoading||showForm} onClick={()=>openForm(selected)}>Edit details</button>
       <button type="button" className="cg-hbtn-outline" disabled={busy||uncertain||testLoading||showForm} onClick={()=>openForm(selected,true)}>Duplicate</button>
       {selected.status==="ACTIVE"&&<button type="button" className="cg-hbtn-outline" disabled={busy||uncertain||testLoading||showForm}
        onClick={deactivate}>Deactivate</button>}
      </div>}</>:<p className="cg-module-empty" style={{margin:0}}>Choose a test from the list to view its details.</p>}
    </div>
   </section>
  </div>}

  {mainTab==="CATEGORIES"&&canManage&&<div className="cg16-split">
   <section className="cg14-reg-card">
    <div className="cg14-reg-head"><h3><FolderTree size={15} aria-hidden="true"/> Category Master</h3></div>
    <div className="cg14-reg-body">
     <form className="cg14-form-grid-4" style={{gridTemplateColumns:"repeat(auto-fit,minmax(160px,1fr))"}} onSubmit={saveCategory}>
      <label className="cg14-field"><span>Category code *</span><input required maxLength={24}
       placeholder="E.g. HEMA" value={catCode} onChange={e=>setCatCode(e.target.value)}/></label>
      <label className="cg14-field"><span>Category name *</span><input required maxLength={100}
       placeholder="Haematology" value={catName} onChange={e=>setCatName(e.target.value)}/></label>
      <div><button type="submit" className="cg14-btn-green" disabled={busy||uncertain}>
       <Plus size={14} aria-hidden="true"/> {busy?"Saving…":"Add category"}</button></div>
     </form>
     {!categories.length?<p className="cg-module-empty" style={{margin:0}}>No categories have been recorded.</p>:
      <div className="cg14-subbox"><p style={{margin:0,fontSize:".8rem"}}>{categories.map(c=>c.name+" ("+c.code+")").join(" · ")}</p></div>}
    </div>
   </section>
   <section className="cg14-reg-card">
    <div className="cg14-reg-head"><h3><Package size={15} aria-hidden="true"/> Diagnostic Packages</h3></div>
    <div className="cg14-reg-body">
     <form onSubmit={savePackage} style={{display:"grid",gap:"10px"}}>
      <div className="cg14-form-grid-4" style={{gridTemplateColumns:"repeat(auto-fit,minmax(160px,1fr))"}}>
       <label className="cg14-field"><span>Package code *</span><input required maxLength={24} value={pkgCode}
        placeholder="E.g. PKG-FULL" onChange={e=>setPkgCode(e.target.value)}/></label>
       <label className="cg14-field"><span>Package name *</span><input required maxLength={160} value={pkgName}
        placeholder="Full Body Checkup" onChange={e=>setPkgName(e.target.value)}/></label>
       <label className="cg14-field"><span>Description</span><input maxLength={2000} value={pkgDescription}
        placeholder="Package summary" onChange={e=>setPkgDescription(e.target.value)}/></label>
       <label className="cg14-field"><span>Available from</span>
        <input type="datetime-local" value={pkgFrom} onChange={e=>setPkgFrom(e.target.value)}/></label>
       <label className="cg14-field"><span>Available until</span>
        <input type="datetime-local" value={pkgUntil} onChange={e=>setPkgUntil(e.target.value)}/></label>
      </div>
      <div style={{display:"flex",flexWrap:"wrap",gap:"8px",alignItems:"end"}}>
       <div className="cg14-field" style={{flex:"1 1 220px"}}><span>Include an active test</span>
        <HealthSelect size="sm" ariaLabel="Include an active test" value={addTest}
         options={[{value:"",label:"Select a test"},...tests.filter(t=>t.status==="ACTIVE"&&!pkgTests.some(p=>p.testRef===t.testRef)).map(t=>({value:t.testRef,label:t.name+" ("+t.code+")"}))]}
         onChange={setAddTest}/>
       </div>
       <button type="button" className="cg-hbtn-outline" disabled={!addTest||busy} onClick={()=>{
        setPkgTests(prev=>[...prev,{testRef:addTest,quantity:1}]);setAddTest("");}}>
        <Plus size={14} aria-hidden="true"/> Include test</button>
      </div>
      {pkgTests.map(p=><div key={p.testRef} className="cg14-subbox" style={{display:"flex",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",gap:"8px"}}>
       <strong style={{fontSize:".82rem"}}>{tests.find(t=>t.testRef===p.testRef)?.name??"Selected test"}</strong>
       <div style={{display:"flex",alignItems:"center",gap:"8px"}}>
        <label className="cg14-field" style={{width:"80px"}}><span>Qty</span><input type="number" min={1} max={100}
         value={p.quantity} onChange={e=>setPkgTests(prev=>prev.map(x=>
          x.testRef===p.testRef?{...x,quantity:Number(e.target.value)}:x))}/></label>
        <button type="button" className="cg-hbtn-outline" onClick={()=>setPkgTests(prev=>prev.filter(x=>x.testRef!==p.testRef))}>Remove</button>
       </div>
      </div>)}
      <div><button type="submit" className="cg14-btn-green" disabled={!pkgTests.length||busy||uncertain}>
       <Save size={14} aria-hidden="true"/> Save package</button></div>
     </form>
     {!packages.length?<p className="cg-module-empty" style={{margin:0}}>No diagnostic packages recorded.</p>:
      <div className="table-wrap"><table className="role-table"><thead><tr><th>Package</th><th>Tests</th><th>Availability</th></tr></thead>
       <tbody>{packages.map(p=><tr key={p.packageRef}>
        <td><strong>{p.name}</strong> ({p.code})</td><td>{p.testCount}</td>
        <td><span className="cg-hbadge cg-hbadge--verified">{p.status!=="ACTIVE"?"Inactive":
         new Date(p.activeFromUtc).getTime()>Date.now()?"Scheduled":
         p.activeToUtc&&new Date(p.activeToUtc).getTime()<=Date.now()?"Expired":"Available"}</span>
        </td>
       </tr>)}</tbody></table></div>}
    </div>
   </section>
  </div>}

  {mainTab==="PRICING"&&canViewPricing&&<section className="cg14-reg-card">
   <div className="cg14-reg-head"><h3><IndianRupee size={15} aria-hidden="true"/> Center-Specific Lab Pricing &amp; Approvals</h3></div>
   <div className="cg14-reg-body">
    <div className="cg14-form-grid-4">
     <div className="cg14-field" style={{gridColumn:"span 2"}}>
      <span>Verified laboratory</span>
      <HealthSelect size="sm" ariaLabel="Verified laboratory" value={centerRef} disabled={busy||uncertain}
       options={[{value:"",label:"Select a current lab location"},...centers.map(c=>({value:c.centerRef,label:c.name+" — "+c.providerName+" ("+c.code+")"}))]}
       onChange={setCenterRef}/>
     </div>
    </div>
    {!!centerRef&&(()=>{
     const current=centers.find(c=>c.centerRef===centerRef);
     return current?.publicationState==="PUBLISHED"&&current.publicSlug?
      <p style={{margin:0,fontSize:".8rem"}}><a href={"/health-network/lab-tests?center="+encodeURIComponent(current.publicSlug)}
       target="_blank" rel="noopener noreferrer">
       Preview this lab’s currently published tests and approved prices</a>
       {" · Live source is rechecked on the public page."}</p>:
      <p className="cg-diagnostics-note" style={{margin:0}}>
       This lab is not currently published in the public directory. Pricing stays private until approved.</p>;
    })()}
    {!centerRef&&<p className="cg-module-empty" style={{margin:0}}>Select a lab above to review mappings and prices.</p>}
    {!!centerRef&&<div className="cg16-split">
     <div style={{display:"grid",gap:"12px"}}>
      <div className="cg14-subbox">
       <div className="cg14-subbox-head"><span>Mapped Tests &amp; Packages</span></div>
       {!mappings.length?<p style={{margin:0,fontSize:".8rem",color:"#6B7280"}}>No tests mapped to this lab.</p>:
        <div className="table-wrap"><table className="role-table"><thead><tr><th>Item</th><th>Status</th></tr></thead>
         <tbody>{mappings.map(m=><tr key={m.mappingRef}>
          <td>{m.name} ({m.code})</td><td>{label(m.status)}</td>
         </tr>)}</tbody></table></div>}
       {canManage&&<form onSubmit={saveMapping} style={{display:"grid",gap:"8px",paddingTop:"6px"}}>
        <div className="cg14-form-grid-4" style={{gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))"}}>
         <div className="cg14-field"><span>Item type</span>
          <HealthSelect size="sm" ariaLabel="Item type" value={kind}
           options={[{value:"TEST",label:"Individual test"},{value:"PACKAGE",label:"Package"}]}
           onChange={v=>{setKind(v as "TEST"|"PACKAGE");setItemRef("");}}/>
         </div>
         <div className="cg14-field"><span>Active test or package</span>
          <HealthSelect size="sm" ariaLabel="Active test or package" value={itemRef}
           options={[{value:"",label:"Choose an item"},...(kind==="TEST"?tests.filter(t=>t.status==="ACTIVE").map(t=>({value:t.testRef,label:t.name+" ("+t.code+")"})):packages.filter(p=>p.status==="ACTIVE").map(p=>({value:p.packageRef,label:p.name+" ("+p.code+")"})))]}
           onChange={setItemRef}/>
         </div>
        </div>
        <div><button type="submit" className="cg14-btn-green" disabled={!itemRef||busy||uncertain}>Map to lab</button></div>
       </form>}
      </div>
      {canManagePricing&&<form className="cg14-subbox" onSubmit={savePrice}>
       <div className="cg14-subbox-head"><span>Propose Commercial Price</span></div>
       <div className="cg14-form-grid-4" style={{gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))"}}>
        <div className="cg14-field"><span>Mapped item *</span>
         <HealthSelect size="sm" ariaLabel="Mapped item" value={mappingRef}
          options={[{value:"",label:"Select mapped test"},...mappings.filter(m=>m.status==="ACTIVE").map(m=>({value:m.mappingRef,label:m.name+" ("+m.code+")"}))]}
          onChange={setMappingRef}/>
        </div>
        <label className="cg14-field"><span>Base price (₹) *</span><input required inputMode="decimal"
         value={basePrice} onChange={e=>setBasePrice(e.target.value)}/></label>
        <label className="cg14-field"><span>Patient price (₹) *</span><input required inputMode="decimal"
         value={patientPrice} onChange={e=>setPatientPrice(e.target.value)}/></label>
        <label className="cg14-field"><span>Effective from *</span><input required type="datetime-local" value={from}
         onChange={e=>setFrom(e.target.value)}/></label>
        <label className="cg14-field"><span>Effective until</span><input type="datetime-local" value={to}
         onChange={e=>setTo(e.target.value)}/></label>
        <label className="cg14-field"><span>Discount reason</span><input maxLength={240}
         value={discountReason} onChange={e=>setDiscountReason(e.target.value)}/></label>
       </div>
       <div><button type="submit" className="cg14-btn-green" disabled={busy||uncertain}>Propose price</button></div>
      </form>}
     </div>
     <div className="cg14-subbox">
      <div className="cg14-subbox-head"><span>Price Proposals &amp; History</span></div>
      <div className="cg14-field" style={{maxWidth:"260px"}}><span>Price status</span>
       <HealthSelect size="sm" ariaLabel="Price status" value={priceFilter.current.status} disabled={busy||uncertain||priceLoading}
        options={[
         {value:"",label:"All statuses"},{value:"PROPOSED",label:"Pending review"},
         {value:"APPROVED",label:"Approved (all dates)"},{value:"CURRENT",label:"Approved, currently effective"},
         {value:"UPCOMING",label:"Approved, upcoming"},{value:"EXPIRED",label:"Approved, expired"},
         {value:"REJECTED",label:"Rejected"}
        ]}
        onChange={v=>filterPrices(v)}/>
      </div>
      {priceLoading&&<p role="status" style={{margin:0}}>Checking this lab’s prices…</p>}
      {canApprovePricing&&prices.some(p=>p.status==="PROPOSED")&&
       <div className="cg14-field" style={{maxWidth:"340px"}} aria-label="Protected Foundation price decision">
        <span>Your current Foundation password *</span>
        <input type="password" autoComplete="new-password" placeholder="Min 8 characters"
         minLength={8} maxLength={1024}
         value={reviewPassword} onChange={e=>setReviewPassword(e.target.value)}
         aria-label="Current password for independent price approval"/>
       </div>}
      {priceLoading?null:!prices.length?<p style={{margin:0,fontSize:".8rem",color:"#6B7280"}}>No prices match the current filter.</p>:
       <div className="table-wrap"><table className="role-table"><thead><tr><th>Item</th><th>Price</th>
        <th>Period</th><th>Status</th><th>Review</th></tr></thead>
        <tbody>{prices.map(p=><tr key={p.priceRef}>
         <td><strong>{mappings.find(m=>m.mappingRef===p.mappingRef)?.name??"Mapped item"}</strong></td>
         <td>{formatRupees(p.patientPriceMinor)}<div style={{fontSize:".73rem",color:"#6B7280"}}>Base {formatRupees(p.basePriceMinor)}</div></td>
         <td style={{fontSize:".76rem"}}>{new Date(p.effectiveFromUtc).toLocaleDateString("en-IN")}{p.effectiveToUtc?" – "+new Date(p.effectiveToUtc).toLocaleDateString("en-IN"):" onward"}</td>
         <td><span className="cg-hbadge cg-hbadge--pending">{label(p.status)}</span>
          {p.reviewReference&&<div style={{fontSize:".72rem"}}>{p.reviewReference} · {label(p.reviewStatus??"Pending")}</div>}
         </td><td>
          {canApprovePricing&&p.status==="PROPOSED"&&p.reviewCaseRevision&&
           ["SUBMITTED","IN_REVIEW"].includes(p.reviewStatus??"")?
           <div className="toolbar">
            <button type="button" className="cg14-btn-green" disabled={busy||uncertain||reviewPassword.length<8}
             onClick={()=>reviewPrice(p,"APPROVE")}>Approve</button>
            {rejectReviewRef===p.priceRef?<>
             <button type="button" className="cg-hbtn-outline" disabled={busy||uncertain||reviewPassword.length<8}
              onClick={()=>reviewPrice(p,"REJECT")}>Confirm Reject</button>
             <button type="button" className="cg-hbtn-outline" onClick={()=>setRejectReviewRef("")}>Cancel</button>
            </>:<button type="button" className="cg-hbtn-outline" disabled={busy||uncertain}
             onClick={()=>setRejectReviewRef(p.priceRef)}>Reject</button>}
           </div>:"—"}</td>
        </tr>)}</tbody></table></div>}
      <div className="toolbar"><button type="button" className="cg-hbtn-outline" disabled={busy||uncertain||priceLoading||priceFilter.current.offset===0} onClick={()=>filterPrices(priceFilter.current.status,Math.max(0,priceFilter.current.offset-100))}>Previous prices</button><button type="button" className="cg-hbtn-outline" disabled={busy||uncertain||priceLoading||nextPriceOffset===null} onClick={()=>{if(nextPriceOffset!==null)filterPrices(priceFilter.current.status,nextPriceOffset);}}>Next prices</button></div>
     </div>
    </div>}
   </div>
  </section>}
  <p className="cg-diagnostics-note">The optional Lab ERP is separate. Catalogue changes do not create patient bookings, clinical reports or payment records.</p>
 </section>;
}
