"use client";
import {FormEvent,useCallback,useEffect,useRef,useState} from "react";
import Link from "next/link";
import {AdminDataTable,AdminTablePagination,AdminStatus} from "../../shared/admin-data-table";
import {useRouter} from "next/navigation";
import {FinanceVoucherSubmissionTools,type VoucherWorkflowRow} from "./finance-voucher-submission-tools";
import {FinanceVoucherPaymentTools} from "./finance-voucher-payment-tools";
import {FinanceVoucherDashboard,type VoucherDashboardTotals} from "./finance-voucher-dashboard";
import {voucherPreview,voucherAmountWords} from "../../../../../packages/api-contracts/src/finance-preview";

type Year={yearRef:string;name:string;startOn:string;endOn:string;status:string};
type Branch={branchRef:string;name:string;code:string;version:number};
type Voucher=VoucherWorkflowRow&{type:string;postingDate:string;
 payeeName:string;purpose:string;totalMinor:string;version:number;projectLabel?:string|null;expenseCategory?:string|null;createdBy?:string|null;preparedBy?:string|null};
type Item={description:string;quantity:string;unitRate:string;unit:string};
type ClaimOption={claimRef:string;claimNumber:string;version:number;category:string;purpose:string;amountMinor:string};
type VoucherEmployee={name:string;employeeCode:string;department:string|null;designation:string};
type ProjectChoice={value:string;label:string;branchRef:string|null;code?:string};
type Detail={voucherRef:string;voucherNumber:string;version:number;status:string;
 header:{preparedByEmployee?:{name:string;employeeCode:string;department:string|null;designation:string};details?:{vendorType?:string;gstNumber?:string;vendorAddress?:string;referenceNumber?:string;invoiceNumber?:string;referenceDate?:string;remarks?:string;taxPercent?:string};financialYearRef?:string;branchRef?:string|null;type?:string;projectRef?:string|null;projectLabel?:string|null;
  postingDate?:string;payeeName?:string;purpose?:string;paymentAccountRef?:string|null;
  debitAccountRef?:string|null;creditAccountRef?:string|null;
  expenseClaimRef?:string|null;expenseClaimVersion?:number|null};
 lines:{description:string;quantity:number;unitRateMinor:string;unit?:string;lineTotalMinor:string}[];
 taxMinor:string;chargesMinor:string;grossMinor:string;totalMinor:string};
type Pending={key:string;path:string;method:"POST"|"PATCH";payload:Record<string,unknown>};
function money(minor:string){
 try{const n=BigInt(minor),abs=n<0n?-n:n;
  return (n<0n?"−":"")+"₹"+(abs/100n).toLocaleString("en-IN")+"."+
   (abs%100n).toString().padStart(2,"0");}
 catch{return "Amount unavailable";}
}
function decimal(minor:string){
 try{let n=BigInt(minor);return (n/100n).toString()+"."+
  (n%100n).toString().padStart(2,"0");}
 catch{return "0.00";}
}
async function failure(res:Response):Promise<string>{
 const body:unknown=await res.json().catch(()=>null);
 const obj=body&&typeof body==="object"&&!Array.isArray(body)?body as Record<string,unknown>:{};
 if(typeof obj.code==="string"&&obj.code.startsWith("FINANCE_")&&
   typeof obj.message==="string"&&obj.message.length<=300)return obj.message;
 return res.status===403?"Your role cannot save Finance vouchers. Ask the Administrator.":
  res.status===401?"Your session expired. Sign in again.":
  res.status===409?"The voucher or financial period changed. Refresh its current details before editing.":
  res.status===400?"Review the voucher fields, quantities and amounts before saving.":
  "The save outcome could not be confirmed. Check the original request before retrying.";
}
const item=():Item=>({description:"",quantity:"1",unitRate:"",unit:""});
const initial=()=>({type:"EXPENSE",financialYearRef:"",branchRef:"",projectRef:"",
 postingDate:"",payeeName:"",purpose:"",paymentAccountRef:"",
 debitAccountRef:"",creditAccountRef:"",expenseClaimRef:"",expenseClaimVersion:"",tax:"0",charges:"0",vendorType:"",gstNumber:"",vendorAddress:"",referenceNumber:"",invoiceNumber:"",referenceDate:"",remarks:"",taxPercent:""});
export function FinanceVoucherDraftWorkspace({years,branches,initialOptions,initialCreate=false,dedicatedRoutes=false,canManage,canLinkClaims=false,canViewEvidence=false,canUploadEvidence=false,canPost=false,canVerifyPayment=false,canViewBudget=false,canReview=false}:{
 years:readonly Year[];branches:readonly Branch[];initialOptions?:{projects?:ProjectChoice[];expenseGroups?:{ref:string;label:string;code?:string;parentRef?:string|null}[];employee?:VoucherEmployee|null;creatorName?:string};initialCreate?:boolean;dedicatedRoutes?:boolean;canManage:boolean;canLinkClaims?:boolean;
 canViewEvidence?:boolean;canUploadEvidence?:boolean;canPost?:boolean;canVerifyPayment?:boolean;canViewBudget?:boolean;canReview?:boolean
}){
 const [data,setData]=useState<Voucher[]>([]);
 const [focused,setFocused]=useState<Voucher|null>(null),[actionLocked,setActionLocked]=useState(false);
 const [reviewComplete,setReviewComplete]=useState(false);
 const [offset,setOffset]=useState(0);
 const [statusFilter,setStatusFilter]=useState("ALL");
 const [typeFilter,setTypeFilter]=useState("ALL");
 const [registerFilters,setRegisterFilters]=useState({branchRef:"",projectRef:"",groupRef:""});
 const [expenseGroups,setExpenseGroups]=useState<{ref:string;label:string;code?:string;parentRef?:string|null}[]>(initialOptions?.expenseGroups??[]);
 const filterRegister=(key:keyof typeof registerFilters,value:string)=>{setOffset(0);setRegisterFilters(v=>({...v,[key]:value,...(key==="branchRef"?{projectRef:""}:{})}));};
 const [searchInput,setSearchInput]=useState("");
 const [search,setSearch]=useState("");
 const listGeneration=useRef(0);
 const [dashboardRevision,setDashboardRevision]=useState(0);
 const [totals,setTotals]=useState<VoucherDashboardTotals|null>(null);
 const [exporting,setExporting]=useState(false);
 const [selectedRows,setSelectedRows]=useState<string[]>([]);
 const [nextOffset,setNextOffset]=useState<number|null>(null);
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState("");
 const [success,setSuccess]=useState("");
 const [editing,setEditing]=useState(initialCreate&&canManage);
 const router=useRouter();
 const [loadingDraft,setLoadingDraft]=useState(false);
 const [target,setTarget]=useState<{ref:string;number:string;version:number}|null>(null);
 const fresh=()=>{const date=new Date(Date.now()+19800000).toISOString().slice(0,10);const open=years.filter(y=>y.status==="OPEN"&&y.startOn<=date&&y.endOn>=date);return {...initial(),postingDate:date,financialYearRef:open.length===1?open[0].yearRef:""};};
 const [form,setForm]=useState(fresh);
 const selectedAccountRefs=useRef<string[]>([]);selectedAccountRefs.current=[form.debitAccountRef,form.creditAccountRef,form.paymentAccountRef].filter(Boolean);
 const [expenseGroup,setExpenseGroup]=useState("");
 const [plannedMode,setPlannedMode]=useState("");
 const [claimExpanded,setClaimExpanded]=useState(false);
 const [budget,setBudget]=useState<string|null>(null);
 const [saved,setSaved]=useState<VoucherWorkflowRow|null>(null);
 const [submitNext,setSubmitNext]=useState(false);
 const submitIntent=useRef(false),saveLock=useRef(false);
 const [items,setItems]=useState<Item[]>([item()]);
 const preview=voucherPreview(items,form.tax,form.charges,form.taxPercent);
 const [claimOptions,setClaimOptions]=useState<ClaimOption[]>([]);
 const [claimSearch,setClaimSearch]=useState("");
 const [claimError,setClaimError]=useState("");
 const [paymentAccounts,setPaymentAccounts]=useState<Array<{accountRef:string;name:string;code:string;kind:string;branchRef:string|null;branchName:string|null}>>([]);
 const [paymentSearch,setPaymentSearch]=useState("");
 const [accountSearch,setAccountSearch]=useState("");
 const [accounts,setAccounts]=useState<Array<{accountRef:string;name:string;code:string;kind:string;category:string;groupRef?:string;groupName?:string;branchRef:string|null;branchName:string|null}>>([]);
 const [accountError,setAccountError]=useState("");
 const [creatorName,setCreatorName]=useState(initialOptions?.creatorName??"");
 const [employee,setEmployee]=useState<VoucherEmployee|null>(initialOptions?.employee??null),[employeeSourceReady,setEmployeeSourceReady]=useState(Boolean(initialOptions));
 const [projects,setProjects]=useState<ProjectChoice[]>(initialOptions?.projects??[]),[projectError,setProjectError]=useState("");
 useEffect(()=>{if(initialOptions)return;let live=true;setProjects([]);setEmployee(null);setEmployeeSourceReady(false);setProjectError("");void fetch("/api/finance/vouchers/options",{cache:"no-store"}).then(async r=>{if(!r.ok)throw Error("Project options unavailable.");const v=await r.json();if(!Array.isArray(v.projects))throw Error("Project options unavailable.");if(live){setProjects(v.projects);setCreatorName(typeof v.creatorName==="string"?v.creatorName:"");setEmployee(v.employee??null);setEmployeeSourceReady(true);setExpenseGroups(Array.isArray(v.expenseGroups)?v.expenseGroups:[]);}}).catch(e=>{if(live)setProjectError(e.message);});return()=>{live=false;};},[initialOptions]);
 const [accountMore,setAccountMore]=useState(false);
 const [paymentError,setPaymentError]=useState("");
 const [paymentMore,setPaymentMore]=useState(false);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const [pending,setPending]=useState<Pending|null>(null);
 const [notFound,setNotFound]=useState(false);
 const refresh=useCallback(async()=>{
  const generation=++listGeneration.current;
  setLoading(true);setError("");
  try{
   const params=new URLSearchParams({offset:String(offset),status:statusFilter,type:typeFilter,q:search,...registerFilters});
   const res=await fetch("/api/finance/vouchers/drafts?"+params,{cache:"no-store"});
   if(!res.ok)throw Error(await failure(res));
   const raw:unknown=await res.json();
   if(!raw||typeof raw!=="object"||!("vouchers" in raw)||!Array.isArray(raw.vouchers)||
     !("nextOffset" in raw)||!(raw.nextOffset===null||typeof raw.nextOffset==="number"))
    throw Error("Voucher records could not be verified. Refresh and try again.");
   if(generation===listGeneration.current){setData(raw.vouchers as Voucher[]);setNextOffset(raw.nextOffset);setSelectedRows([]);}
  }catch(e){if(generation===listGeneration.current){setData([]);setNextOffset(null);setError(e instanceof Error?e.message:
   "Cannot load voucher drafts. Check your connection and retry.");}}
  finally{if(generation===listGeneration.current)setLoading(false);}
 },[offset,statusFilter,typeFilter,search,registerFilters]);
 useEffect(()=>{if(!editing&&!initialCreate&&!submitNext)void refresh();return()=>{listGeneration.current++;};},[refresh,editing,initialCreate,submitNext]);
 useEffect(()=>{
  if(!editing)return;
  let live=true;const controller=new AbortController();
  const timer=setTimeout(async()=>{
   try{
    const r=await fetch("/api/finance/vouchers/posting-accounts?q="+
      encodeURIComponent(accountSearch),{cache:"no-store",signal:controller.signal});
    if(!r.ok)throw Error(await failure(r));
    const raw:unknown=await r.json();
    if(!raw||typeof raw!=="object"||!("accounts" in raw)||!Array.isArray(raw.accounts)||
      !("hasMore" in raw)||typeof raw.hasMore!=="boolean")
     throw Error("The permitted debit and credit accounts could not be verified.");
    if(live){const choices=raw.accounts as typeof accounts;setAccounts(old=>[...choices,...old.filter(a=>selectedAccountRefs.current.includes(a.accountRef)&&!choices.some(x=>x.accountRef===a.accountRef))]);setAccountMore(raw.hasMore);setAccountError("");}
   }catch(e){if(live){setAccounts([]);setAccountMore(false);setAccountError(
     e instanceof Error?e.message:"Account choices are unavailable. Check again.");}}
  },accountSearch?250:0);
  return()=>{live=false;clearTimeout(timer);controller.abort();};
 },[editing,accountSearch]);
 useEffect(()=>{
  if(!editing)return;
  let live=true;const controller=new AbortController();
  const timer=setTimeout(async()=>{
   try{
    const response=await fetch("/api/finance/vouchers/payment-accounts?q="+
      encodeURIComponent(paymentSearch),{cache:"no-store",signal:controller.signal});
    if(!response.ok)throw Error(await failure(response));
    const raw:unknown=await response.json();
    if(!raw||typeof raw!=="object"||!("accounts" in raw)||!Array.isArray(raw.accounts)||
      !("hasMore" in raw)||typeof raw.hasMore!=="boolean")
     throw Error("Cash and bank account choices could not be verified.");
    if(live){const choices=raw.accounts as typeof paymentAccounts;setPaymentAccounts(old=>[...choices,...old.filter(a=>selectedAccountRefs.current.includes(a.accountRef)&&!choices.some(x=>x.accountRef===a.accountRef))]);setPaymentMore(raw.hasMore);setPaymentError("");}
   }catch(e){if(live){setPaymentAccounts([]);setPaymentMore(false);
    setPaymentError(e instanceof Error?e.message:
     "Cash and bank accounts are unavailable. Refresh the selector.");}}
  },paymentSearch?250:0);
  return()=>{live=false;clearTimeout(timer);controller.abort();};
 },[editing,paymentSearch]);

 useEffect(()=>{
  if(!editing||!canLinkClaims||!claimExpanded)return;
  let live=true;const controller=new AbortController();
  const timer=setTimeout(async()=>{
   try{
    const response=await fetch("/api/finance/claims/approved-options?q="+
      encodeURIComponent(claimSearch),{cache:"no-store",signal:controller.signal});
    if(!response.ok)throw Error(await failure(response));
    const raw:unknown=await response.json();
    if(!raw||typeof raw!=="object"||!("claims" in raw)||!Array.isArray(raw.claims))
     throw Error("Approved claim choices could not be verified.");
    if(live){setClaimOptions(raw.claims);setClaimError("");}
   }catch(e){if(live){setClaimOptions([]);setClaimError(
    e instanceof Error?e.message:"Approved claim choices are unavailable.");}}
  },claimSearch?250:0);
  return()=>{live=false;clearTimeout(timer);controller.abort();};
 },[editing,canLinkClaims,claimSearch,claimExpanded]);
 useEffect(()=>{setBudget(null);if(!editing||!canViewBudget||!form.projectRef||!form.financialYearRef)return;let live=true;const controller=new AbortController();const q=new URLSearchParams({projectRef:form.projectRef,yearRef:form.financialYearRef});if(form.branchRef)q.set("branchRef",form.branchRef);void fetch("/api/finance/budgets/dashboard?"+q,{cache:"no-store",signal:controller.signal}).then(async r=>{if(!r.ok)throw Error("Unavailable");const d=await r.json();if(live&&typeof d.cards?.availableMinor==="string"&&d.cards.approved>0)setBudget(d.cards.availableMinor);}).catch(()=>{});return()=>{live=false;controller.abort();};},[editing,canViewBudget,form.projectRef,form.financialYearRef,form.branchRef]);
 function leaveEditor(){if(busy||pending)return;if(initialCreate)router.push("/admin/finance/vouchers");else setEditing(false);}
 function start(){
  if(!canManage||busy||pending)return;
  setEditing(true);setTarget(null);setNotice("");setPending(null);setNotFound(false);
  setForm(fresh());setItems([item()]);setSuccess("");setExpenseGroup("");setPlannedMode("");setClaimExpanded(false);setSaved(null);setSubmitNext(false);setReviewComplete(false);
 }
 async function edit(draft:Voucher){
  if(!canManage||busy||pending||loadingDraft||!["DRAFT","RETURNED"].includes(draft.status))return;
  setLoadingDraft(true);setNotice("");
  try{
   const res=await fetch("/api/finance/vouchers/drafts/"+draft.voucherRef,{cache:"no-store"});
   if(!res.ok)throw Error(await failure(res));
   const raw=await res.json() as Detail;
   if(!raw||!["DRAFT","RETURNED"].includes(raw.status)||
     !Array.isArray(raw.lines)||!raw.header)
     throw Error("The voucher is no longer a draft. Refresh its review status.");
   setTarget({ref:raw.voucherRef,number:raw.voucherNumber,version:raw.version});setExpenseGroup("");setPlannedMode("");setClaimExpanded(Boolean(raw.header.expenseClaimRef));
   setForm({type:raw.header.type??"EXPENSE",financialYearRef:raw.header.financialYearRef??"",
    branchRef:raw.header.branchRef??"",projectRef:raw.header.projectRef??"",postingDate:raw.header.postingDate??"",
    payeeName:raw.header.payeeName??"",purpose:raw.header.purpose??"",
    paymentAccountRef:raw.header.paymentAccountRef??"",
    debitAccountRef:raw.header.debitAccountRef??"",
    creditAccountRef:raw.header.creditAccountRef??"",
    expenseClaimRef:raw.header.expenseClaimRef??"",
    expenseClaimVersion:String(raw.header.expenseClaimVersion??""),
    tax:decimal(raw.taxMinor),charges:decimal(raw.chargesMinor),vendorType:raw.header.details?.vendorType??"",gstNumber:raw.header.details?.gstNumber??"",vendorAddress:raw.header.details?.vendorAddress??"",referenceNumber:raw.header.details?.referenceNumber??"",invoiceNumber:raw.header.details?.invoiceNumber??"",referenceDate:raw.header.details?.referenceDate??"",remarks:raw.header.details?.remarks??"",taxPercent:raw.header.details?.taxPercent??""});
   setItems(raw.lines.map(l=>({description:l.description,quantity:String(l.quantity),
    unitRate:decimal(l.unitRateMinor),unit:l.unit??""})));
   setPending(null);setNotFound(false);setEditing(true);setSuccess("");
  }catch(e){setNotice(e instanceof Error?e.message:"The draft cannot be opened. Refresh and retry.");}
  finally{setLoadingDraft(false);}
 }
 function field(name:keyof ReturnType<typeof initial>,value:string){
  if(busy||pending)return;
  if(name==="branchRef"||name==="type"){setExpenseGroup("");setPlannedMode("");}
  setForm(v=>({...v,[name]:value,...(name==="branchRef"||name==="type"?{projectRef:"",debitAccountRef:"",creditAccountRef:"",paymentAccountRef:""}:{}),...(name==="postingDate"?{financialYearRef:years.filter(y=>y.status==="OPEN"&&y.startOn<=value&&y.endOn>=value).length===1?years.find(y=>y.status==="OPEN"&&y.startOn<=value&&y.endOn>=value)!.yearRef:v.financialYearRef}:{})}));setNotice("");
 }
 function updateItem(index:number,field:keyof Item,value:string){
  if(busy||pending)return;
  setItems(v=>v.map((l,i)=>i===index?{...l,[field]:value}:l));setNotice("");
 }
 function requestBody(){
  const branch=branches.find(x=>x.branchRef===form.branchRef);
  return {
   financialYearRef:form.financialYearRef,voucherType:form.type,
   postingDate:form.postingDate,payeeName:form.payeeName,purpose:form.purpose,
   paymentAccountRef:form.paymentAccountRef,
   debitAccountRef:form.debitAccountRef,
   creditAccountRef:["PAYMENT","CONTRA"].includes(form.type)?
     form.paymentAccountRef:form.creditAccountRef,
   ...(form.branchRef?{branchRef:form.branchRef,branchVersion:branch?.version}:{}),
   ...(form.type==="EXPENSE"&&form.projectRef?{projectRef:form.projectRef}:{}),
   lines:items.map(l=>({description:l.description,
     quantity:Number(l.quantity),unitRate:l.unitRate,...(l.unit.trim()?{unit:l.unit.trim()}:{})})),
   ...(form.taxPercent.trim()?{taxPercent:form.taxPercent.trim()}:{tax:form.tax}),charges:form.charges,
   ...(form.vendorType.trim()?{vendorType:form.vendorType.trim()}:{}),
   ...(form.gstNumber.trim()?{gstNumber:form.gstNumber.trim()}:{}),
   ...(form.vendorAddress.trim()?{vendorAddress:form.vendorAddress.trim()}:{}),
   ...(form.referenceNumber.trim()?{referenceNumber:form.referenceNumber.trim()}:{}),
   ...(form.invoiceNumber.trim()?{invoiceNumber:form.invoiceNumber.trim()}:{}),
   ...(form.referenceDate.trim()?{referenceDate:form.referenceDate.trim()}:{}),
   ...(form.remarks.trim()?{remarks:form.remarks.trim()}:{}),
   ...(form.expenseClaimRef?{expenseClaimRef:form.expenseClaimRef,
      expenseClaimVersion:Number(form.expenseClaimVersion)}:{}),
   ...(target?{expectedVersion:target.version}:{})
  };
 }
 async function save(original:Pending){
  if(saveLock.current)return;saveLock.current=true;setBusy(true);setNotice("");setNotFound(false);
  try{
   const res=await fetch("/api/finance/"+original.path,{
    method:original.method,headers:{"Content-Type":"application/json"},
    body:JSON.stringify({...original.payload,requestKey:original.key})});
   if(!res.ok){
    setNotice(await failure(res));
    setPending(res.status>=500?original:null);return;
   }
   const raw:unknown=await res.json().catch(()=>null);
   if(!raw||typeof raw!=="object"||!("confirmed" in raw)||raw.confirmed!==true||
     !("voucherNumber" in raw)||typeof raw.voucherNumber!=="string"||!("voucherRef" in raw)||typeof raw.voucherRef!=="string"||!("version" in raw)||typeof raw.version!=="number")
    throw Error("UNCONFIRMED");
   setSaved({voucherRef:raw.voucherRef,voucherNumber:raw.voucherNumber,version:raw.version,status:"DRAFT",approvalCaseRef:null,type:form.type,paymentAccountKind:(paymentAccounts.find(a=>a.accountRef===form.paymentAccountRef)?.kind==="CASH"?"CASH":paymentAccounts.find(a=>a.accountRef===form.paymentAccountRef)?.kind==="BANK"?"BANK":null)});
   setSubmitNext(submitIntent.current);setDashboardRevision(n=>n+1);setPending(null);setEditing(false);
   setSuccess("Voucher "+raw.voucherNumber+" saved as Draft. It is not approved, posted or paid.");
  }catch{
   setPending(original);
   setNotice("The voucher save outcome could not be confirmed. Check the original request before trying again.");
  }finally{saveLock.current=false;setBusy(false);}
 }
 function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!canManage||busy||pending)return;
  if(form.expenseClaimRef&&(!canLinkClaims||!["EXPENSE","PAYMENT"].includes(form.type))){setNotice("A linked reimbursement requires an expense or payment voucher and claim management permission.");return;}
  if(form.projectRef&&!projects.some(p=>p.value===form.projectRef&&(p.branchRef??"")===form.branchRef)){setNotice("Choose a currently available project or clear it.");return;}
  const invalid=items.some(l=>!/^([1-9][0-9]{0,5}|1000000)$/.test(l.quantity));
  if(invalid){setNotice("Enter each item's whole-unit quantity between 1 and 1,000,000.");return;}
  if(preview.total===null){setNotice("Enter valid item quantities, rates, tax and charges.");return;}
  if(["PAYMENT","CONTRA"].includes(form.type)&&!form.paymentAccountRef){
   setNotice("Select an active cash or bank account for this payment voucher.");return;
  }
  submitIntent.current=(event.nativeEvent as SubmitEvent).submitter?.getAttribute("data-submit-intent")==="review";
  const payload=requestBody();
  void save({key:crypto.randomUUID(),
   path:target?"vouchers/drafts/"+target.ref:"vouchers/drafts",
   method:target?"PATCH":"POST",payload});
 }
 async function verify(){
  if(!pending||busy)return;
  setBusy(true);setNotice("");
  try{
   const res=await fetch("/api/finance/vouchers/draft-commands/"+pending.key,{cache:"no-store"});
   if(!res.ok){setNotice(await failure(res));return;}
   const raw:unknown=await res.json();
   if(!raw||typeof raw!=="object"||!("confirmed" in raw)||
     typeof raw.confirmed!=="boolean")throw Error("UNVERIFIED");
   if(raw.confirmed){
    if("voucherRef" in raw&&typeof raw.voucherRef==="string"&&"voucherNumber" in raw&&typeof raw.voucherNumber==="string"&&"version" in raw&&typeof raw.version==="number"){setSaved({voucherRef:raw.voucherRef,voucherNumber:raw.voucherNumber,version:raw.version,status:"DRAFT",approvalCaseRef:null,type:form.type,paymentAccountKind:null});setSubmitNext(submitIntent.current);}
    setDashboardRevision(n=>n+1);setPending(null);setEditing(false);
    setSuccess("The original voucher draft was saved. This is not an approval or payment.");
   }else{
    setNotFound(true);
    setNotice("No completed change was found for this request. Retry the same request only.");
   }
  }catch{
   setNotice("The original voucher save cannot be confirmed. Check again before retrying.");
  }finally{setBusy(false);}
 }
 async function exportRows(){
  if(exporting||loading)return;setExporting(true);setNotice("");
  try{
   const rows:Voucher[]=[];let page=0;
   if(selectedRows.length){rows.push(...data.filter(v=>selectedRows.includes(v.voucherRef)));}
   else while(true){
    const res=await fetch("/api/finance/vouchers/drafts?"+new URLSearchParams({offset:String(page),status:statusFilter,type:typeFilter,q:search,...registerFilters}),{cache:"no-store"});
    if(!res.ok)throw Error(await failure(res));
    const v=await res.json() as {vouchers:Voucher[];nextOffset:number|null};
    if(!Array.isArray(v.vouchers))throw Error("Voucher export unavailable.");
    rows.push(...v.vouchers);if(rows.length>2000)throw Error("Narrow your filters to export up to 2,000 vouchers.");
    if(v.nextOffset===null)break;
    if(typeof v.nextOffset!=="number"||!Number.isSafeInteger(v.nextOffset)||v.nextOffset<=page)throw Error("Voucher export page unavailable.");
    page=v.nextOffset;
   }
   const csv=(v:unknown)=>{const s=String(v??"").replace(/[\r\n]/g," ").replace(/"/g,'""');return '"'+(/^\s*[=+\-@]/.test(s)?"'"+s:s)+'"';};
   const lines=[["Voucher No.","Date","Type","Vendor / Payee","Expense Category","Project / Campaign","Amount (INR)","Status","Created By"],...rows.map(v=>[v.voucherNumber,v.postingDate,v.type,v.payeeName,v.expenseCategory,v.projectLabel,decimal(v.totalMinor),v.status,v.createdBy??v.preparedBy])].map(r=>r.map(csv).join(",")).join("\r\n");
   const url=URL.createObjectURL(new Blob(["\uFEFF"+lines],{type:"text/csv;charset=utf-8"})),a=document.createElement("a");a.href=url;a.download="CareGanga-vouchers.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setSuccess("Voucher export downloaded.");
  }catch(e){setNotice(e instanceof Error?e.message:"Voucher export could not be verified.");}finally{setExporting(false);}
 }
 const statusCounts:Record<string,number|undefined>={ALL:totals?.total,DRAFT:totals?.draft,SUBMITTED:totals?.pending,APPROVED:totals?.approvedOnly,RETURNED:totals?.returned,REJECTED:totals?.rejected,PAYMENT_REQUESTED:totals?.paymentRequested,PAID_VERIFIED:totals?.paidOnly,POSTED:totals?.posted};
 return <section className="cg-fin-manual cg-fin-voucher-workspace">
  {!editing&&saved&&submitNext&&<div className="cg-approval-page"><header className="cg-approval-heading"><div><small>Voucher Entry & Approval / Submit</small><h1>{reviewComplete?"Voucher submitted":"Submit for Approval"}</h1><p>{saved.voucherNumber} · {form.payeeName}</p></div><button type="button" disabled={actionLocked} onClick={()=>router.push("/admin/finance/vouchers")}>Back to Vouchers</button></header><div className="cg-approval-grid"><div>{reviewComplete?<section className="cg-approval-next"><h2>Submitted successfully</h2><p>Your voucher is awaiting an authorized reviewer. No payment or posting has occurred.</p>{canReview&&<Link href="/admin/finance/voucher-approvals">Open approval queue</Link>} <Link href="/admin/finance/vouchers">Return to vouchers</Link></section>:<FinanceVoucherSubmissionTools voucher={saved} canViewEvidence={canViewEvidence} canUploadEvidence={canUploadEvidence} onLockChange={setActionLocked} onUpdated={()=>{setReviewComplete(true);setDashboardRevision(n=>n+1);}}/>}</div><aside className="cg-approval-summary"><h3>Voucher summary</h3><AdminStatus tone={reviewComplete?"info":"warning"}>{reviewComplete?"Pending approval":"Draft saved"}</AdminStatus><dl>{[["Voucher",saved.voucherNumber],["Payee",form.payeeName],["Type",form.type],["Date",form.postingDate],["Draft total (preview)",preview.total===null?"—":money(String(preview.total))]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><h3>What happens next?</h3><p>Verify evidence, submit, then an independent reviewer decides. Payment verification and ledger posting remain separate.</p></aside></div></div>}
  {initialCreate&&!editing&&!submitNext&&<div className="cg-fin-card"><h2>Voucher draft saved</h2><p role="status">{success}</p>{saved&&<Link href={"/admin/finance/vouchers/"+encodeURIComponent(saved.voucherRef)}>View voucher</Link>} <Link href="/admin/finance/vouchers">Back to vouchers</Link></div>}
  {!initialCreate&&<div className="cg-fin-reference-register" hidden={editing||submitNext}>
  <div className="cg-fin-toolbar"><div><h1>Voucher Management Dashboard</h1>
   <p>Create, manage and track all vouchers with approval workflow and financial summary.</p></div>
   <div className="cg-fin-toolbar-actions">
    <button type="button" disabled={loading} onClick={()=>{setDashboardRevision(n=>n+1);void refresh();}}>Refresh</button>
    {canManage&&(dedicatedRoutes?<Link className="primary cg-fin-create-link" href="/admin/finance/vouchers/new">+ Create New Voucher</Link>:<button className="primary" onClick={start} type="button">+ Create New Voucher</button>)}
   </div></div>
  {canReview&&<div className="cg-approval-queue-link"><span><strong>Review vouchers</strong><small>Open the authorized approval queue to approve, return or reject submissions.</small></span><Link className="primary cg-fin-create-link" href="/admin/finance/voucher-approvals">Open Approval Queue</Link></div>}
  <FinanceVoucherDashboard onTotals={setTotals} refreshKey={dashboardRevision} onRefresh={()=>{setDashboardRevision(n=>n+1);void refresh();}}/>
  <form className="cg-fin-filters" onSubmit={e=>{e.preventDefault();setOffset(0);setSearch(searchInput.trim());}}>
   <label className="cg-fin-field">Branch<select value={registerFilters.branchRef} onChange={e=>filterRegister("branchRef",e.target.value)}><option value="">All permitted branches</option>{branches.map(b=><option key={b.branchRef} value={b.branchRef}>{b.name}</option>)}</select></label>
   <label className="cg-fin-field">Project / Campaign<select value={registerFilters.projectRef} onChange={e=>filterRegister("projectRef",e.target.value)}><option value="">All projects</option>{projects.filter(p=>!registerFilters.branchRef||p.branchRef===registerFilters.branchRef).map(p=><option key={p.value} value={p.value}>{p.label}</option>)}</select></label>
   <label className="cg-fin-field">Expense category<select value={registerFilters.groupRef} onChange={e=>filterRegister("groupRef",e.target.value)}><option value="">All categories</option>{expenseGroups.map(g=><option key={g.ref} value={g.ref}>{g.label}</option>)}</select></label>{projectError&&<p role="alert">{projectError}</p>}
   <label className="cg-fin-field">Status<select value={statusFilter} onChange={e=>{setOffset(0);setStatusFilter(e.target.value);}}>{Object.keys(statusCounts).map(v=><option key={v} value={v}>{v==="ALL"?"All statuses":v.replaceAll("_"," ").toLowerCase()}</option>)}</select></label>
   <label className="cg-fin-field">Search vouchers<input type="search" maxLength={80} value={searchInput} onChange={e=>setSearchInput(e.target.value)} placeholder="Search by voucher, vendor, remarks"/></label>
   <div className="cg-fin-toolbar-actions"><button type="submit" className="primary">Search</button><button type="button" onClick={()=>{setOffset(0);setSearchInput("");setSearch("");setStatusFilter("ALL");setTypeFilter("ALL");setRegisterFilters({branchRef:"",projectRef:"",groupRef:""});}}>Reset</button></div>
  </form>
  <details className="cg-voucher-additional-filter"><summary>Additional filters</summary><label className="cg-fin-field">Voucher type<select value={typeFilter} onChange={e=>{setOffset(0);setTypeFilter(e.target.value);}}>{["ALL","PAYMENT","EXPENSE","CONTRA","GENERAL"].map(v=><option key={v} value={v}>{v==="ALL"?"All types":v==="GENERAL"?"Journal":v}</option>)}</select></label></details>
  <div className="cg-fin-toolbar-actions" role="group" aria-label="Voucher status filters">{[["ALL","All vouchers"],["DRAFT","Draft"],["SUBMITTED","Pending approval"],["APPROVED","Approved"],["RETURNED","Returned"],["REJECTED","Rejected"],["PAYMENT_REQUESTED","Payment requested"],["PAID_VERIFIED","Payment verified"],["POSTED","Posted"]].map(([value,label])=><button type="button" key={value} aria-pressed={statusFilter===value} className={statusFilter===value?"primary":undefined} onClick={()=>{setOffset(0);setStatusFilter(value);}}>{label}{statusCounts[value]!==undefined?" ("+statusCounts[value]+")":""}</button>)}<button className="cg-voucher-export" type="button" disabled={exporting||loading} onClick={()=>void exportRows()}>{exporting?"Exporting…":selectedRows.length?"Export selected ("+selectedRows.length+")":"Export"}</button></div>
  {success&&<p role="status" className="cg-fin-success">{success}</p>}
  {(error||(!editing&&notice))&&<div className="cg-fin-notice" role="alert">
   <p>{error||notice}</p><button type="button" onClick={()=>void refresh()}>Retry</button></div>}
  {loadingDraft&&<p role="status" className="cg-fin-empty cg-module-loading">Opening the latest voucher revision…</p>}
  {loading&&<p role="status" className="cg-fin-empty cg-module-loading">Loading real voucher drafts…</p>}
  {!loading&&!error&&<div className="cg-fin-table-wrap">
   <AdminDataTable label="Voucher register" empty={!data.length} emptyMessage="No vouchers match the selected filters."><thead><tr>
    <th><input aria-label="Select displayed vouchers" type="checkbox" checked={data.length>0&&data.every(v=>selectedRows.includes(v.voucherRef))} onChange={e=>setSelectedRows(e.target.checked?data.map(v=>v.voucherRef):[])}/></th><th>#</th><th>Voucher No.</th><th>Date</th><th>Type</th><th>Vendor / Payee</th>
    <th>Expense Category</th><th>Project / Campaign</th><th>Amount (₹)</th><th>Status</th><th>Created By</th>{(canManage||canVerifyPayment||canPost)&&<th>Action</th>}</tr></thead>
    <tbody>{data.map((v,i)=><tr key={v.voucherRef}><td><input type="checkbox" aria-label={"Select "+v.voucherNumber} checked={selectedRows.includes(v.voucherRef)} onChange={e=>setSelectedRows(old=>e.target.checked?[...old,v.voucherRef]:old.filter(x=>x!==v.voucherRef))}/></td><td>{offset+i+1}</td>
     <td>{dedicatedRoutes?<Link prefetch={false} href={"/admin/finance/vouchers/"+encodeURIComponent(v.voucherRef)}>{v.voucherNumber}</Link>:<strong>{v.voucherNumber}</strong>}</td><td>{v.postingDate}</td><td>{v.type==="GENERAL"?"Journal":v.type}</td><td title={v.purpose}>{v.payeeName}</td><td>{v.expenseCategory??"—"}</td><td>{v.projectLabel??"—"}</td>
     <td className="cg-fin-money">{money(v.totalMinor)}</td>
     <td><AdminStatus tone={v.status==="DRAFT"||v.status==="RETURNED"?"warning":v.status==="REJECTED"?"danger":v.status==="APPROVED"||v.status==="POSTED"||v.status==="PAID_VERIFIED"?"success":"info"}>{({DRAFT:"Draft",SUBMITTED:"Pending approval",APPROVED:"Approved",RETURNED:"Returned",REJECTED:"Rejected",PAYMENT_REQUESTED:"Payment requested",PAID_VERIFIED:"Payment verified",POSTED:"Posted"} as Record<string,string>)[v.status]??v.status}</AdminStatus></td><td>{v.createdBy??v.preparedBy??"—"}</td>
     {(canManage||canVerifyPayment||canPost)&&<td><div className="cg-admin-row-actions">
      {canManage&&["DRAFT","RETURNED"].includes(v.status)&&<button type="button" disabled={loadingDraft||busy} onClick={()=>void edit(v)}>{v.status==="RETURNED"?"Correct":"Edit"}</button>}
      {canManage&&v.status==="DRAFT"&&<button type="button" className="primary" onClick={()=>setFocused(v)}>Submit for Approval</button>}
      {canManage&&v.status==="SUBMITTED"&&<button type="button" onClick={()=>setFocused(v)}>Check decision</button>}
      {v.status==="SUBMITTED"&&canReview&&<Link className="cg-admin-action-link" href="/admin/finance/voucher-approvals">Review queue</Link>}
      {["APPROVED","PAYMENT_REQUESTED","PAID_VERIFIED","POSTED"].includes(v.status)&&<button type="button" onClick={()=>setFocused(v)}>{v.status==="POSTED"?"Posting details":v.status==="PAID_VERIFIED"?"Posting":"Payment actions"}</button>}
      {v.status==="REJECTED"&&<span className="cg-fin-help">Read only</span>}
     </div></td>}
    </tr>)}</tbody>
   </AdminDataTable>
   <AdminTablePagination offset={offset} count={data.length} total={totals&&statusFilter==="ALL"&&typeFilter==="ALL"&&!search&&!Object.values(registerFilters).some(Boolean)?totals.total:null} pageSize={40} nextOffset={nextOffset} busy={loading} onPage={setOffset}/>
  </div>}
  {totals&&<div className="cg-voucher-footer-totals">{[["Total Amount (All Vouchers)",money(totals.totalMinor)],["Pending Amount",money(totals.pendingMinor)],["Approved Amount",money(totals.approvedMinor)],["Verified Payment Amount",money(totals.paidMinor)],["Last Updated",totals.lastUpdated?new Date(totals.lastUpdated).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"}):"—"]].map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>}
  </div>}
  {focused&&<div className="drawer-backdrop"><section className="role-drawer cg-fin-drawer cg-approval-drawer" role="dialog" aria-modal="true" aria-label="Voucher actions"><header className="cg-approval-heading"><div><small>Voucher workflow</small><h2>{focused.voucherNumber}</h2><p>{focused.payeeName} · {money(focused.totalMinor)}</p></div><button type="button" disabled={actionLocked} aria-label="Close voucher actions" onClick={()=>setFocused(null)}>×</button></header>{["DRAFT","SUBMITTED"].includes(focused.status)?<FinanceVoucherSubmissionTools voucher={focused} canViewEvidence={canViewEvidence} canUploadEvidence={canUploadEvidence} onLockChange={setActionLocked} onUpdated={()=>{setFocused(null);setDashboardRevision(n=>n+1);void refresh();}}/>:<FinanceVoucherPaymentTools voucher={focused} canManage={canManage} canUploadProof={canUploadEvidence} canPost={canPost} canVerify={canVerifyPayment} onLockChange={setActionLocked} onUpdated={()=>{setFocused(null);setDashboardRevision(n=>n+1);void refresh();}}/>}{focused.status==="SUBMITTED"&&canReview&&<Link href="/admin/finance/voucher-approvals">Open approval queue</Link>}</section></div>}
  {editing&&<section aria-labelledby="cg-fin-voucher-title" className="cg-fin-reference-editor cg-voucher-full-editor">
    <div className="cg-fin-drawer-header"><div><p>Finance Management / Voucher</p>
     <h2 id="cg-fin-voucher-title">{target?"Edit "+target.number:"Create New Voucher"}</h2></div>
     <button type="button" aria-label="Back to vouchers" disabled={busy||Boolean(pending)}
      onClick={leaveEditor}>Back to vouchers</button></div>
    <p className="cg-fin-description">Voucher number is generated automatically. Enter the original finance details and verified expense items.
     Saving creates only a draft; evidence verification and approval are separate.</p>
    <form className="cg-fin-form cg-voucher-full-form" onSubmit={submit}><fieldset disabled={busy||Boolean(pending)} className="cg-voucher-form-grid">
     <section className="cg-fin-editor-group cg-voucher-number"><h3>Voucher No.</h3><div className="cg-voucher-number-line"><input aria-label="Voucher number" readOnly value={target?.number??"Assigned on save"}/><small>Auto Generated</small></div></section>
     <section className="cg-fin-editor-group cg-voucher-date"><h3>Date</h3><input aria-label="Posting date" type="date" required value={form.postingDate} onChange={e=>field("postingDate",e.target.value)}/></section>
     <section className="cg-fin-editor-group cg-voucher-type"><h3>Voucher Type</h3><div className="cg-voucher-type-buttons" role="group" aria-label="Voucher type">{[["PAYMENT","Payment"],["EXPENSE","Expense"],["GENERAL","Journal"],["CONTRA","Contra"]].map(([value,label])=><button key={value} type="button" aria-pressed={form.type===value} onClick={()=>field("type",value)}>{label}</button>)}</div></section>
     <section className="cg-fin-editor-group cg-voucher-employee"><h3>Employee / Created By</h3>
     <label className="cg-fin-field">Employee ID<input readOnly value={employee?.employeeCode??""} placeholder="Not assigned"/></label><label className="cg-fin-field">Employee Name<input readOnly value={employee?.name??creatorName} placeholder="Unavailable"/></label><label className="cg-fin-field">Department<input readOnly value={employee?.department??"—"}/></label><label className="cg-fin-field">Designation<input readOnly value={employee?.designation??"—"}/></label>
     <small className="cg-fin-help">{employeeSourceReady?"Verified signed-in account; HR assignment if available.":"Employee information unavailable."}</small></section>
     <section className="cg-fin-editor-group cg-voucher-project"><h3>ITPA Code</h3>
     <label className="cg-fin-field">Scope<select value={form.branchRef} onChange={e=>field("branchRef",e.target.value)}><option value="">Foundation-wide</option>{branches.map(b=><option key={b.branchRef} value={b.branchRef}>{b.name} — {b.code}</option>)}</select></label>
     {form.type==="EXPENSE"&&<label className="cg-fin-field">Project code<select value={form.projectRef} onChange={e=>field("projectRef",e.target.value)}><option value="">Select project code</option>{projects.filter(p=>(p.branchRef??"")===form.branchRef).map(p=><option key={p.value} value={p.value}>{p.code??p.label} · {p.label}</option>)}{form.projectRef&&!projects.some(p=>p.value===form.projectRef&&(p.branchRef??"")===form.branchRef)&&<option value={form.projectRef} disabled>Previous project unavailable</option>}</select></label>}
     <label className="cg-fin-field">ITPA / Project Name<input readOnly value={projects.find(p=>p.value===form.projectRef)?.label??"—"}/></label><label className="cg-fin-field">Project / Campaign<input readOnly value={projects.find(p=>p.value===form.projectRef)?.label??"—"}/></label><label className="cg-fin-field">Available Budget<input readOnly value={budget===null?"—":money(budget)}/></label>{projectError&&<small role="alert">{projectError}</small>}<small className="cg-fin-help">Project budget from approved budget records, if permitted. Separate ITPA/campaign mapping is not inferred.</small></section>
     <section className="cg-fin-editor-group"><h3>Vendor / Payee Details</h3>
<label className="cg-fin-field">Vendor Type<input maxLength={60} value={form.vendorType} placeholder="Vendor / Payee" onChange={e=>field("vendorType",e.target.value)}/></label>
<label className="cg-fin-field">Vendor / Payee *<input required minLength={2} maxLength={150} value={form.payeeName} placeholder="Vendor or payee name" onChange={e=>field("payeeName",e.target.value)}/></label>
<label className="cg-fin-field">GST No. (optional)<input maxLength={15} value={form.gstNumber} onChange={e=>field("gstNumber",e.target.value)}/></label>
<label className="cg-fin-field">Address (optional)<input maxLength={250} value={form.vendorAddress} onChange={e=>field("vendorAddress",e.target.value)}/></label>

     </section>
     <section className="cg-fin-editor-group"><h3>Expense Details</h3>
     {["EXPENSE","PAYMENT"].includes(form.type)&&<label className="cg-fin-field">Expense Category<select value={expenseGroup||accounts.find(a=>a.accountRef===form.debitAccountRef)?.groupRef||""} onChange={e=>{setExpenseGroup(e.target.value);field("debitAccountRef","");}}><option value="">Select expense category</option>{expenseGroups.map(g=><option key={g.ref} value={g.ref}>{g.label}</option>)}</select></label>}
     <label className="cg-fin-field">Financial year *<select required value={form.financialYearRef} onChange={e=>field("financialYearRef",e.target.value)}><option value="">Choose an open year</option>{years.filter(y=>y.status==="OPEN").map(y=><option key={y.yearRef} value={y.yearRef}>{y.name}</option>)}</select></label>
     <div className="cg-fin-field">
      <label htmlFor="cg-fin-account-search">Find posting accounts</label>
      <input id="cg-fin-account-search" value={accountSearch} maxLength={80}
       placeholder="Search current permitted accounts"
       onChange={e=>setAccountSearch(e.target.value)}/>
      {accountError&&<p role="alert">{accountError}</p>}
      <label htmlFor="cg-fin-debit-account">{form.type==="EXPENSE"?"Sub Category / Expense account *":"Debit account *"}</label>
      <select id="cg-fin-debit-account" value={form.debitAccountRef} required
       onChange={e=>field("debitAccountRef",e.target.value)}>
       <option value="">Select which account receives the debit</option>{form.debitAccountRef&&!accounts.some(a=>a.accountRef===form.debitAccountRef)&&<option value={form.debitAccountRef}>Previously selected debit account</option>}
       {accounts.filter(a=>(!a.branchRef||a.branchRef===form.branchRef)&&
        (form.type==="EXPENSE"?a.category==="EXPENSE":
         form.type==="CONTRA"?["BANK","CASH"].includes(a.kind):form.type==="PAYMENT"?["EXPENSE","LIABILITY","ASSET"].includes(a.category):true)&&(!expenseGroup||a.groupRef===expenseGroup))
        .map(a=><option key={a.accountRef} value={a.accountRef}>
         {a.name} · {a.code}{a.branchName?" ("+a.branchName+")":""}</option>)}
      </select>
      {["PAYMENT","CONTRA"].includes(form.type)?
       <p className="cg-fin-help">Credit account is the cash/bank account you select below.</p>:
       <><label htmlFor="cg-fin-credit-account">Credit account *</label>
        <select id="cg-fin-credit-account" value={form.creditAccountRef} required
         onChange={e=>field("creditAccountRef",e.target.value)}>
         <option value="">Select the balancing credit account</option>{form.creditAccountRef&&!accounts.some(a=>a.accountRef===form.creditAccountRef)&&<option value={form.creditAccountRef}>Previously selected credit account</option>}
         {accounts.filter(a=>(!a.branchRef||a.branchRef===form.branchRef)&&
          (form.type==="EXPENSE"?a.category==="LIABILITY":true))
          .map(a=><option key={a.accountRef} value={a.accountRef}>
           {a.name} · {a.code}{a.branchName?" ("+a.branchName+")":""}</option>)}
        </select></>}
      {accountMore&&<p className="cg-fin-help">More permitted accounts exist. Refine the search.</p>}
 
     </div>
     <label className="cg-fin-field">Payment Mode<select value={plannedMode||paymentAccounts.find(a=>a.accountRef===form.paymentAccountRef)?.kind||""} onChange={e=>{setPlannedMode(e.target.value);field("paymentAccountRef","");}}><option value="">Select planned mode</option><option value="BANK">Bank account</option><option value="CASH">Cash</option></select></label>
     <div className="cg-fin-field">
      <label htmlFor="cg-fin-payments-search">Find cash or bank account by name / code</label>
      <input id="cg-fin-payments-search" value={paymentSearch} maxLength={80}
       placeholder="Search permitted Foundation or branch accounts"
       onChange={e=>setPaymentSearch(e.target.value)}/>
      {paymentError&&<p role="alert">{paymentError}</p>}
      <label htmlFor="cg-fin-payments-account">{plannedMode==="BANK"?"Bank Account":plannedMode==="CASH"?"Cash Account":"Cash or bank account"}
       {["PAYMENT","CONTRA"].includes(form.type)?" *":" (optional)"}</label>
      <select id="cg-fin-payments-account" value={form.paymentAccountRef}
       required={["PAYMENT","CONTRA"].includes(form.type)}
       onChange={e=>field("paymentAccountRef",e.target.value)}>
       <option value="">Choose a real permitted cash/bank account</option>{form.paymentAccountRef&&!paymentAccounts.some(a=>a.accountRef===form.paymentAccountRef)&&<option value={form.paymentAccountRef}>Previously selected payment account</option>}
       {paymentAccounts.filter(a=>(!a.branchRef||a.branchRef===form.branchRef)&&(!plannedMode||a.kind===plannedMode))
        .map(a=><option key={a.accountRef} value={a.accountRef}>
         {a.name} · {a.kind} · {a.code}{a.branchName?" ("+a.branchName+")":""}
        </option>)}
      </select>
      {paymentMore&&<p className="cg-fin-help">More accounts exist. Refine the search to find the right one.</p>}
      <small className="cg-fin-help">Account selection is not payment verification.</small>
     </div>
     </section>
     <section className="cg-fin-editor-group"><h3>Reference Details</h3>
<label className="cg-fin-field">Reference No. (optional)<input maxLength={80} value={form.referenceNumber} onChange={e=>field("referenceNumber",e.target.value)}/></label>
<label className="cg-fin-field">Invoice No. (optional)<input maxLength={80} value={form.invoiceNumber} onChange={e=>field("invoiceNumber",e.target.value)}/></label>
<label className="cg-fin-field">Reference date (optional)<input type="date" value={form.referenceDate} onChange={e=>field("referenceDate",e.target.value)}/></label>
     {canLinkClaims&&(["EXPENSE","PAYMENT"].includes(form.type)||!!form.expenseClaimRef)&&
      <details open={claimExpanded} onToggle={e=>setClaimExpanded(e.currentTarget.open)}><summary>Link approved reimbursement (optional)</summary><div className="cg-fin-field">
       <label htmlFor="cg-fin-claim-search">Original approved reimbursement (optional)</label>
       <input id="cg-fin-claim-search" maxLength={80} value={claimSearch}
        placeholder="Search by claim number, category or purpose"
        onChange={e=>setClaimSearch(e.target.value)}/>
       <label htmlFor="cg-fin-original-claim">Link this voucher to an approved claim</label>
       <select id="cg-fin-original-claim" value={form.expenseClaimRef}
        onChange={e=>{
         if(e.target.value===form.expenseClaimRef)return;
         if(target&&form.expenseClaimRef){setNotice("The original claim source cannot be changed after saving.");return;}
         const option=claimOptions.find(x=>x.claimRef===e.target.value);
         setForm(v=>({...v,expenseClaimRef:option?.claimRef??"",
          expenseClaimVersion:option?String(option.version):""}));
         setNotice("");
        }}>
        <option value="">Independent voucher — no reimbursement claim</option>
        {form.expenseClaimRef&&!claimOptions.some(x=>x.claimRef===form.expenseClaimRef)&&
         <option value={form.expenseClaimRef}>Previously selected approved claim</option>}
        {claimOptions.map(x=><option key={x.claimRef} value={x.claimRef}>
         {x.claimNumber} · {x.category} · {money(x.amountMinor)}</option>)}
       </select>
       {claimError&&<p role="alert">{claimError}</p>}
       <p className="cg-fin-help">The selected claim and voucher total must match exactly.
        Once saved, the original claim source cannot be changed. Approval and actual payment remain separate.</p>
      </div></details>}</section>
     <section className="cg-fin-editor-group"><h3>Purpose / Description</h3>
     <label className="cg-fin-field">Purpose *
      <textarea placeholder="What is this payment for?" required minLength={3} maxLength={500} rows={5}
       value={form.purpose} onChange={e=>field("purpose",e.target.value)}/></label>
     </section>
     <section className="cg-fin-editor-group cg-fin-editor-items cg-fin-item-register"><div className="cg-fin-item-heading"><h3>Item Details</h3>{items.length<40&&<button className="primary" type="button" onClick={()=>setItems(v=>[...v,item()])}>+ Add item</button>}</div>
     <datalist id="cg-voucher-unit-options">{["Pcs","Nos","Kg","Litre","Hours","Days","Set","Box"].map(v=><option key={v} value={v}/>)}</datalist><div className="cg-voucher-item-table"><table><thead><tr><th>#</th><th>Description *</th><th>Qty</th><th>Unit</th><th>Rate (₹)</th><th>Amount (₹)</th><th>Action</th></tr></thead><tbody>{items.map((it,index)=><tr key={index}><td>{index+1}</td><td><input aria-label={"Item "+(index+1)+" description"} placeholder="Item description" required minLength={2} maxLength={180} value={it.description} onChange={e=>updateItem(index,"description",e.target.value)}/></td><td><input aria-label={"Item "+(index+1)+" quantity"} required inputMode="numeric" maxLength={7} value={it.quantity} onChange={e=>updateItem(index,"quantity",e.target.value)}/></td><td><input aria-label={"Item "+(index+1)+" unit"} maxLength={30} value={it.unit} onChange={e=>updateItem(index,"unit",e.target.value)} placeholder="Pcs" list="cg-voucher-unit-options"/></td><td><input aria-label={"Item "+(index+1)+" rate"} required inputMode="decimal" maxLength={16} value={it.unitRate} onChange={e=>updateItem(index,"unitRate",e.target.value)} placeholder="0.00"/></td><td>{preview.lines[index]===null?"—":money(String(preview.lines[index]))}</td><td><button type="button" aria-label={"Remove item "+(index+1)} disabled={items.length===1} onClick={()=>setItems(v=>v.filter((_,i)=>i!==index))}>×</button></td></tr>)}</tbody></table></div></section>
     <section className="cg-fin-editor-group cg-fin-editor-summary"><h3>Amount Summary</h3>
     <div className="cg-fin-journal-amounts">
      <label className="cg-fin-field">Tax (GST %)<input aria-label="Tax percentage" inputMode="decimal" list="cg-voucher-tax-options" maxLength={6} value={form.taxPercent} onChange={e=>field("taxPercent",e.target.value)} placeholder="0"/></label><datalist id="cg-voucher-tax-options">{["0","5","12","18","28"].map(v=><option key={v} value={v}/>)}</datalist>
      <label className="cg-fin-field">Tax amount (₹)
       <input value={form.taxPercent?(preview.taxMinor===null?"":decimal(String(preview.taxMinor))):form.tax} disabled={!!form.taxPercent} maxLength={16} inputMode="decimal"
        onChange={e=>field("tax",e.target.value)}/></label>
      <label className="cg-fin-field">Other charges (₹)
       <input value={form.charges} maxLength={16} inputMode="decimal"
        onChange={e=>field("charges",e.target.value)}/></label>
     </div>
     <section className="cg-fin-card" aria-label="Calculated amount summary"><dl>{[["Subtotal",preview.gross],["Tax",preview.taxMinor],["Other charges",preview.chargesMinor],["Total amount",preview.total]].map(([label,value])=><div key={String(label)}><dt>{String(label)}</dt><dd>{value===null?"Enter valid amounts":money(String(value))}</dd></div>)}</dl><label className="cg-fin-field">Amount in Words<textarea readOnly rows={2} value={voucherAmountWords(preview.total??(items.every(i=>!i.description&&!i.unitRate) ?0n:null))}/></label><small className="cg-fin-help">Preview only. Finance recalculates the final amount when saving.</small></section></section>
     <section className="cg-fin-editor-group cg-fin-editor-remarks"><h3>Remarks</h3><label className="cg-fin-field">Remarks (optional)<textarea rows={2} placeholder="Enter additional remarks here…" maxLength={500} value={form.remarks} onChange={e=>field("remarks",e.target.value)}/></label></section>
     <div className="cg-fin-form-actions cg-voucher-editor-actions"><button type="button" onClick={leaveEditor}>Cancel</button><button type="submit" className="cg-voucher-save">{busy?"Saving…":"Save as Draft"}</button><button className="primary" type="submit" data-submit-intent="review" disabled={!canViewEvidence}>Submit for Approval</button></div>
     </fieldset><p className="cg-fin-help">Submission requires verified evidence and protected reviewer approval. Saving does not post or release money.</p>
     {notice&&<div className="cg-fin-notice" role="alert"><p>{notice}</p></div>}
     {pending&&<div className="cg-fin-pending">
      <p>The previous draft save has an unconfirmed result. Check the same request before retrying.</p>
      <button type="button" disabled={busy} onClick={()=>void verify()}>Check original save</button>
      {notFound&&<button type="button" disabled={busy}
        onClick={()=>void save(pending)}>Retry same request</button>}
     </div>}
    </form>
  </section>}
 </section>;
}
