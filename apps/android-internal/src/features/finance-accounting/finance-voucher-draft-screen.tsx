import {useCallback,useEffect,useRef,useState} from "react";
import {ActivityIndicator,BackHandler,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from "react-native";
import * as Crypto from "expo-crypto";
import {SafeAreaView} from "react-native-safe-area-context";
import {careGangaTheme as t} from "../../../../../packages/design-tokens/src/index";
import {identityRequest} from "../identity-access/http-client";
import {FinanceVoucherNativeEvidence} from "./finance-voucher-native-evidence";
import {FinanceVoucherNativePayment} from "./finance-voucher-native-payment";
import {voucherPreview,voucherAmountWords} from "../../../../../packages/api-contracts/src/finance-preview";
import type {FinanceYear,FinanceBranch} from "./finance-setup-editor";
import {NativeCustomDropdown} from "../../shared/native-custom-dropdown";
type Voucher={voucherRef:string;voucherNumber:string;type:string;postingDate:string;payeeName:string;
 purpose:string;totalMinor:string;version:number;status:string;approvalCaseRef:string|null;
 paymentAccountKind:"CASH"|"BANK"|null;projectLabel?:string|null;expenseCategory?:string|null};
type Line={description:string;quantity:string;unitRate:string;unit:string};
type VoucherEmployee={name:string;employeeCode:string;department:string|null;designation:string};
type ProjectChoice={value:string;label:string;branchRef:string|null;code?:string};
type ClaimChoice={claimRef:string;claimNumber:string;category:string;amountMinor:string;version:number};
type Draft={voucherRef:string;voucherNumber:string;version:number;status:string;
 header:{preparedByEmployee?:{name:string;employeeCode:string;department:string|null;designation:string};details?:{vendorType?:string;gstNumber?:string;vendorAddress?:string;referenceNumber?:string;invoiceNumber?:string;referenceDate?:string;remarks?:string;taxPercent?:string};financialYearRef?:string;branchRef?:string|null;type?:string;projectRef?:string|null;projectLabel?:string|null;
 postingDate?:string;payeeName?:string;purpose?:string;paymentAccountRef?:string|null;
 debitAccountRef?:string|null;creditAccountRef?:string|null;expenseClaimRef?:string|null;expenseClaimVersion?:number|null};
 lines:{description:string;quantity:number;unitRateMinor:string;unit?:string}[];
 taxMinor:string;chargesMinor:string};
type Pending={key:string;path:string;method:"POST"|"PATCH";payload:Record<string,unknown>};
type Props={token:string;years:readonly FinanceYear[];branches:readonly FinanceBranch[];
 canManage:boolean;canLinkClaims?:boolean;canViewEvidence:boolean;canUploadEvidence:boolean;
 canPost:boolean;canVerifyPayment:boolean;
 onClose:()=>void;onExpired:()=>void};
const line=():Line=>({description:"",quantity:"1",unitRate:"",unit:""});
const empty=()=>({type:"EXPENSE",financialYearRef:"",branchRef:"",projectRef:"",postingDate:"",payeeName:"",
 purpose:"",paymentAccountRef:"",debitAccountRef:"",creditAccountRef:"",expenseClaimRef:"",expenseClaimVersion:"",tax:"0",charges:"0",vendorType:"",gstNumber:"",vendorAddress:"",referenceNumber:"",invoiceNumber:"",referenceDate:"",remarks:"",taxPercent:""});
function money(v:string){try{const n=BigInt(v),x=n<0n?-n:n;return(n<0n?"−":"")+"₹"+
 (x/100n).toLocaleString("en-IN")+"."+(x%100n).toString().padStart(2,"0");}catch{return"Amount unavailable";}}
function decimal(v:string){try{const n=BigInt(v);return(n/100n).toString()+"."+(n%100n).toString().padStart(2,"0");}catch{return"0.00";}}
async function reason(res:Response){
 const raw:unknown=await res.json().catch(()=>null);
 const x=raw&&typeof raw==="object"&&!Array.isArray(raw)?raw as Record<string,unknown>:{};
 if(typeof x.code==="string"&&x.code.startsWith("FINANCE_")&&typeof x.message==="string"&&x.message.length<=300)
  return x.message;
 return res.status===401?"Your session expired. Sign in again.":
 res.status===403?"Your role cannot manage voucher drafts. Ask the Foundation Administrator.":
 res.status===409?"This voucher or financial period changed. Refresh its current details before editing.":
 res.status===400?"Check the voucher details, item quantities and amounts, then try again.":
 "The result could not be confirmed. Check the original save before retrying.";
}
function TextField({label,value,update,placeholder,maxLength=140}:{label:string;value:string;
 update:(v:string)=>void;placeholder?:string;maxLength?:number}){
 return <View style={s.field}><Text style={s.label}>{label}</Text>
  <TextInput style={s.input} value={value} onChangeText={update} maxLength={maxLength}
   placeholder={placeholder} placeholderTextColor={t.mutedText} autoCorrect={false}
   accessibilityLabel={label}/></View>;
}
function Select({label,value,options,onChange}:{label:string;value:string;
 options:{value:string;label:string}[];onChange:(v:string)=>void}){
 return <NativeCustomDropdown label={label} value={value} options={options} onChange={onChange}
  searchable={options.length>7} placeholder={value?"Previously selected option":"Select…"}/>;
}
export function FinanceVoucherDraftScreen({token,years,branches,canManage,canLinkClaims=false,canViewEvidence,canUploadEvidence,canPost,canVerifyPayment,onClose,onExpired}:Props){
 const [drafts,setDrafts]=useState<Voucher[]>([]);
 const [dashboard,setDashboard]=useState<{total:number;pending:number;approved:number;rejected:number;paid:number;posted:number;totalMinor:string}|null>(null);
 const [workflowRef,setWorkflowRef]=useState("");
 const [offset,setOffset]=useState(0);
 const [statusFilter,setStatusFilter]=useState("ALL");
 const [typeFilter,setTypeFilter]=useState("ALL");
 const [registerFilters,setRegisterFilters]=useState({branchRef:"",projectRef:"",groupRef:""});
 const [expenseGroups,setExpenseGroups]=useState<{ref:string;label:string}[]>([]);
 const filterRegister=(key:keyof typeof registerFilters,value:string)=>{setOffset(0);setRegisterFilters(v=>({...v,[key]:value,...(key==="branchRef"?{projectRef:""}:{})}));};
 const [searchInput,setSearchInput]=useState("");
 const [search,setSearch]=useState("");
 const listGeneration=useRef(0);
 const [nextOffset,setNextOffset]=useState<number|null>(null);
 const [loading,setLoading]=useState(true);
 const [problem,setProblem]=useState("");
 const [success,setSuccess]=useState("");
 const [editing,setEditing]=useState(false);
 const [busy,setBusy]=useState(false);
 const [target,setTarget]=useState<{ref:string;number:string;version:number}|null>(null);
 const fresh=()=>{const date=new Date(Date.now()+19800000).toISOString().slice(0,10);const open=years.filter(y=>y.status==="OPEN"&&y.startOn<=date&&y.endOn>=date);return {...empty(),postingDate:date,financialYearRef:open.length===1?open[0].yearRef:""};};
 const [form,setForm]=useState(fresh);
 const [expenseGroup,setExpenseGroup]=useState(""),[plannedMode,setPlannedMode]=useState("");
 const [creatorName,setCreatorName]=useState("");
 const [claimExpanded,setClaimExpanded]=useState(false);
 const selectedAccountRefs=useRef<string[]>([]);selectedAccountRefs.current=[form.debitAccountRef,form.creditAccountRef,form.paymentAccountRef].filter(Boolean);
 const [items,setItems]=useState<Line[]>([line()]);
 const preview=voucherPreview(items,form.tax,form.charges,form.taxPercent);
 const [paymentSearch,setPaymentSearch]=useState("");
 const [accountSearch,setAccountSearch]=useState("");
 const [accounts,setAccounts]=useState<Array<{accountRef:string;name:string;code:string;kind:string;category:string;groupRef?:string;groupName?:string;branchRef:string|null;branchName:string|null}>>([]);
 const [accountError,setAccountError]=useState("");
 const [employee,setEmployee]=useState<VoucherEmployee|null>(null),[employeeSourceReady,setEmployeeSourceReady]=useState(false);
 const [projects,setProjects]=useState<ProjectChoice[]>([]),[projectError,setProjectError]=useState("");
 useEffect(()=>{let live=true;setProjects([]);setEmployee(null);setEmployeeSourceReady(false);setProjectError("");void identityRequest("/api/finance-accounting/vouchers/options",{cache:"no-store",headers:{Authorization:"Bearer "+token}}).then(async r=>{if(r.status===401){onExpired();return;}if(!r.ok)throw Error("Project options unavailable.");const v=await r.json();if(!Array.isArray(v.projects))throw Error("Project options unavailable.");if(live){setProjects(v.projects);setCreatorName(typeof v.creatorName==="string"?v.creatorName:"");setEmployee(v.employee??null);setEmployeeSourceReady(true);setExpenseGroups(Array.isArray(v.expenseGroups)?v.expenseGroups:[]);}}).catch(e=>{if(live)setProjectError(e.message);});return()=>{live=false;};},[token,onExpired]);
 const [claimOptions,setClaimOptions]=useState<ClaimChoice[]>([]);
 const [claimSearch,setClaimSearch]=useState("");
 const [claimError,setClaimError]=useState("");
 useEffect(()=>{
  if(!editing||!canLinkClaims||!claimExpanded)return;
  let live=true;
  const timer=setTimeout(async()=>{try{
   const res=await identityRequest("/api/finance-accounting/claims/approved-options?q="+encodeURIComponent(claimSearch),{headers:{Authorization:"Bearer "+token},cache:"no-store"});
   if(res.status===401){onExpired();return;}
   if(!res.ok)throw Error(await reason(res));
   const raw=await res.json();
   if(!Array.isArray(raw?.claims))throw Error("Approved claim choices are unavailable.");
   if(live){setClaimOptions(raw.claims);setClaimError("");}
  }catch(e){if(live){setClaimOptions([]);setClaimError(e instanceof Error?e.message:"Approved claim choices are unavailable.");}}},claimSearch?250:0);
  return()=>{live=false;clearTimeout(timer);};
 },[editing,canLinkClaims,claimSearch,token,onExpired,claimExpanded]);
 const [accountMore,setAccountMore]=useState(false);
 const [paymentAccounts,setPaymentAccounts]=useState<Array<{accountRef:string;name:string;code:string;kind:string;branchRef:string|null;branchName:string|null}>>([]);
 const [paymentError,setPaymentError]=useState("");
 const [paymentMore,setPaymentMore]=useState(false);
 const [pending,setPending]=useState<Pending|null>(null);
 const [retryAllowed,setRetryAllowed]=useState(false);
 const fetchDrafts=useCallback(async()=>{
  const generation=++listGeneration.current;
  setLoading(true);setProblem("");
  try{
   const res=await identityRequest("/api/finance-accounting/vouchers/drafts?"+new URLSearchParams({offset:String(offset),status:statusFilter,type:typeFilter,q:search,...registerFilters}),
    {headers:{Authorization:"Bearer "+token},cache:"no-store"});
   if(res.status===401){onExpired();return;}
   if(!res.ok)throw Error(await reason(res));
   const val:unknown=await res.json();
   if(!val||typeof val!=="object"||!("vouchers" in val)||!Array.isArray(val.vouchers)||
      !("nextOffset" in val)||!(val.nextOffset===null||typeof val.nextOffset==="number"))
    throw Error("Voucher list could not be verified. Refresh and retry.");
   if(generation!==listGeneration.current)return;
   setDrafts(val.vouchers);setNextOffset(val.nextOffset);


  }catch(e){if(generation===listGeneration.current){setDrafts([]);setNextOffset(null);setProblem(e instanceof Error?e.message:"Cannot load vouchers. Check the connection.");}}
  finally{if(generation===listGeneration.current)setLoading(false);}
 },[token,offset,statusFilter,typeFilter,search,registerFilters,onExpired]);
 useEffect(()=>{if(!editing)void fetchDrafts();return()=>{listGeneration.current++;};},[fetchDrafts,editing]);
 const [dashboardRevision,setDashboardRevision]=useState(0);
 useEffect(()=>{if(editing)return;let live=true;void(async()=>{try{const res=await identityRequest("/api/finance-accounting/vouchers/dashboard",{cache:"no-store",headers:{Authorization:"Bearer "+token}});if(res.status===401){if(live)onExpired();return;}if(!res.ok)throw Error("Dashboard unavailable");const raw=await res.json();if(live)setDashboard(raw.cards??null);}catch{if(live)setDashboard(null);}})();return()=>{live=false;};},[token,onExpired,dashboardRevision,editing]);
 useEffect(()=>{
  if(!editing)return;
  let active=true;
  const timer=setTimeout(async()=>{
   try{
    const r=await identityRequest("/api/finance-accounting/vouchers/posting-accounts?q="+
     encodeURIComponent(accountSearch),{cache:"no-store",
      headers:{Authorization:"Bearer "+token}});
    if(r.status===401){onExpired();return;}
    if(!r.ok)throw Error(await reason(r));
    const raw:unknown=await r.json();
    if(!raw||typeof raw!=="object"||!("accounts" in raw)||!Array.isArray(raw.accounts)||
     !("hasMore" in raw)||typeof raw.hasMore!=="boolean")
     throw Error("The permitted debit and credit accounts could not be verified.");
    if(active){const choices=raw.accounts as typeof accounts;setAccounts(old=>[...choices,...old.filter(a=>selectedAccountRefs.current.includes(a.accountRef)&&!choices.some(x=>x.accountRef===a.accountRef))]);setAccountMore(raw.hasMore);setAccountError("");}
   }catch(e){if(active){setAccounts([]);setAccountMore(false);setAccountError(
     e instanceof Error?e.message:"The balancing account choices are unavailable.");}}
  },accountSearch?250:0);
  return()=>{active=false;clearTimeout(timer);};
 },[editing,accountSearch,token,onExpired]);
 useEffect(()=>{
  if(!editing)return;
  let active=true;
  const timer=setTimeout(async()=>{
   try{
    const r=await identityRequest("/api/finance-accounting/vouchers/payment-accounts?q="+
     encodeURIComponent(paymentSearch),{headers:{Authorization:"Bearer "+token},cache:"no-store"});
    if(r.status===401){onExpired();return;}
    if(!r.ok)throw Error(await reason(r));
    const raw:unknown=await r.json();
    if(!raw||typeof raw!=="object"||!("accounts" in raw)||!Array.isArray(raw.accounts)||
     !("hasMore" in raw)||typeof raw.hasMore!=="boolean")
     throw Error("Permitted bank/cash accounts could not be verified.");
    if(active){const choices=raw.accounts as typeof paymentAccounts;setPaymentAccounts(old=>[...choices,...old.filter(a=>selectedAccountRefs.current.includes(a.accountRef)&&!choices.some(x=>x.accountRef===a.accountRef))]);setPaymentError("");setPaymentMore(raw.hasMore);}
   }catch(e){if(active){setPaymentAccounts([]);setPaymentMore(false);
    setPaymentError(e instanceof Error?e.message:
     "Bank and cash choices are unavailable. Check the connection and retry.");}}
  },paymentSearch?250:0);
  return()=>{active=false;clearTimeout(timer);};
 },[editing,paymentSearch,token,onExpired]);

 useEffect(()=>{
  const subscription=BackHandler.addEventListener("hardwareBackPress",()=>{
   if(busy||pending)return true;
   if(editing)setEditing(false);else if(workflowRef)setWorkflowRef("");else onClose();
   return true;
  });
  return()=>subscription.remove();
 },[editing,busy,pending,workflowRef,onClose]);
 const update=(k:keyof ReturnType<typeof empty>,v:string)=>{if(busy||pending)return;if(k==="branchRef"||k==="type"){setExpenseGroup("");setPlannedMode("");}setForm(f=>({...f,[k]:v,...(k==="branchRef"||k==="type"?{projectRef:"",debitAccountRef:"",creditAccountRef:"",paymentAccountRef:""}:{}),...(k==="postingDate"?{financialYearRef:years.filter(y=>y.status==="OPEN"&&y.startOn<=v&&y.endOn>=v).length===1?years.find(y=>y.status==="OPEN"&&y.startOn<=v&&y.endOn>=v)!.yearRef:f.financialYearRef}:{})}));setProblem("");};
 const itemField=(i:number,k:keyof Line,v:string)=>{setItems(old=>old.map((row,j)=>i===j?{...row,[k]:v}:row));setProblem("");};
 function start(){
  if(!canManage)return;
  setEditing(true);setTarget(null);setForm(fresh());setItems([line()]);setExpenseGroup("");setPlannedMode("");setClaimExpanded(false);
  setPending(null);setRetryAllowed(false);setProblem("");setSuccess("");
 }
 async function edit(v:Voucher){
  if(!canManage||!["DRAFT","RETURNED"].includes(v.status))return;
  setBusy(true);setProblem("");
  try{
   const res=await identityRequest("/api/finance-accounting/vouchers/drafts/"+v.voucherRef,
    {headers:{Authorization:"Bearer "+token},cache:"no-store"});
   if(res.status===401){onExpired();return;}
   if(!res.ok)throw Error(await reason(res));
   const d=await res.json() as Draft;
   if(!d||!["DRAFT","RETURNED"].includes(d.status)||!Array.isArray(d.lines))
    throw Error("This voucher is no longer editable. Refresh its latest status.");
   if(d.header.expenseClaimRef&&!canLinkClaims)throw Error("A finance claim manager must revise this linked voucher.");
   setTarget({ref:d.voucherRef,number:d.voucherNumber,version:d.version});setExpenseGroup("");setPlannedMode("");setClaimExpanded(Boolean(d.header.expenseClaimRef));
   setForm({type:d.header.type??"EXPENSE",financialYearRef:d.header.financialYearRef??"",
    branchRef:d.header.branchRef??"",projectRef:d.header.projectRef??"",postingDate:d.header.postingDate??"",
    payeeName:d.header.payeeName??"",purpose:d.header.purpose??"",
    paymentAccountRef:d.header.paymentAccountRef??"",
    debitAccountRef:d.header.debitAccountRef??"",creditAccountRef:d.header.creditAccountRef??"",expenseClaimRef:d.header.expenseClaimRef??"",expenseClaimVersion:String(d.header.expenseClaimVersion??""),
    tax:decimal(d.taxMinor),charges:decimal(d.chargesMinor),vendorType:d.header.details?.vendorType??"",gstNumber:d.header.details?.gstNumber??"",vendorAddress:d.header.details?.vendorAddress??"",referenceNumber:d.header.details?.referenceNumber??"",invoiceNumber:d.header.details?.invoiceNumber??"",referenceDate:d.header.details?.referenceDate??"",remarks:d.header.details?.remarks??"",taxPercent:d.header.details?.taxPercent??""});
   setItems(d.lines.map(l=>({description:l.description,quantity:String(l.quantity),
    unitRate:decimal(l.unitRateMinor),unit:l.unit??""})));
   setPending(null);setRetryAllowed(false);setEditing(true);
  }catch(e){setProblem(e instanceof Error?e.message:"This voucher could not be opened.");}
  finally{setBusy(false);}
 }
 function payload(){
  const b=branches.find(x=>x.branchRef===form.branchRef);
  return {financialYearRef:form.financialYearRef,voucherType:form.type,postingDate:form.postingDate,
   payeeName:form.payeeName,purpose:form.purpose,...(form.taxPercent.trim()?{taxPercent:form.taxPercent.trim()}:{tax:form.tax}),charges:form.charges,
   ...(form.vendorType.trim()?{vendorType:form.vendorType.trim()}:{}),
   ...(form.gstNumber.trim()?{gstNumber:form.gstNumber.trim()}:{}),
   ...(form.vendorAddress.trim()?{vendorAddress:form.vendorAddress.trim()}:{}),
   ...(form.referenceNumber.trim()?{referenceNumber:form.referenceNumber.trim()}:{}),
   ...(form.invoiceNumber.trim()?{invoiceNumber:form.invoiceNumber.trim()}:{}),
   ...(form.referenceDate.trim()?{referenceDate:form.referenceDate.trim()}:{}),
   ...(form.remarks.trim()?{remarks:form.remarks.trim()}:{}),
   paymentAccountRef:form.paymentAccountRef,debitAccountRef:form.debitAccountRef,
   creditAccountRef:["PAYMENT","CONTRA"].includes(form.type)?
    form.paymentAccountRef:form.creditAccountRef,
   lines:items.map(it=>({description:it.description,quantity:Number(it.quantity),unitRate:it.unitRate,...(it.unit.trim()?{unit:it.unit.trim()}:{})})),
   ...(form.branchRef?{branchRef:form.branchRef,branchVersion:b?.version}:{}),
   ...(form.type==="EXPENSE"&&form.projectRef?{projectRef:form.projectRef}:{}),
   ...(form.expenseClaimRef?{expenseClaimRef:form.expenseClaimRef,expenseClaimVersion:Number(form.expenseClaimVersion)}:{}),
   ...(target?{expectedVersion:target.version}:{})};
 }
 async function save(original:Pending){
  setBusy(true);setProblem("");setRetryAllowed(false);
  try{
   const res=await identityRequest("/api/finance-accounting/"+original.path,{
    method:original.method,headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
    body:JSON.stringify({...original.payload,requestKey:original.key})
   });
   if(res.status===401){onExpired();return;}
   if(!res.ok){setProblem(await reason(res));setPending(res.status>=500?original:null);return;}
   const raw:unknown=await res.json();
   if(!raw||typeof raw!=="object"||!("confirmed" in raw)||raw.confirmed!==true||
     !("voucherNumber" in raw)||typeof raw.voucherNumber!=="string")
    throw Error("UNCONFIRMED");
   setPending(null);setEditing(false);
   setSuccess("Voucher "+raw.voucherNumber+" saved as Draft. Not approved, posted or paid.");
   await fetchDrafts();
  }catch{
   setPending(original);
   setProblem("The draft save could not be confirmed. Check the original request before retrying.");
  }finally{setBusy(false);}
 }
 function submit(){
  if(busy||pending||!canManage)return;
  if(form.expenseClaimRef&&(!canLinkClaims||!["EXPENSE","PAYMENT"].includes(form.type))){setProblem("A linked reimbursement requires an expense or payment voucher and claim management permission.");return;}
  if(form.projectRef&&!projects.some(p=>p.value===form.projectRef&&(p.branchRef??"")===form.branchRef)){setProblem("Choose a currently available project or clear it.");return;}
  if(preview.total===null){setProblem("Enter valid item quantities, rates, tax and charges.");return;}
  if(items.some(it=>!/^([1-9][0-9]{0,5}|1000000)$/.test(it.quantity))){
   setProblem("Enter each item quantity as a whole number between 1 and 1,000,000.");return;
  }
  if(["PAYMENT","CONTRA"].includes(form.type)&&!form.paymentAccountRef){
   setProblem("Choose an active permitted cash or bank account before saving.");return;
  }
  void save({key:Crypto.randomUUID(),method:target?"PATCH":"POST",
   path:target?"vouchers/drafts/"+target.ref:"vouchers/drafts",payload:payload()});
 }
 async function check(){
  if(!pending||busy)return;
  setBusy(true);setProblem("");
  try{
   const res=await identityRequest("/api/finance-accounting/vouchers/draft-commands/"+
    pending.key,{headers:{Authorization:"Bearer "+token},cache:"no-store"});
   if(res.status===401){onExpired();return;}
   if(!res.ok){setProblem(await reason(res));return;}
   const raw:unknown=await res.json();
   if(!raw||typeof raw!=="object"||!("confirmed" in raw)||
     typeof raw.confirmed!=="boolean")throw Error("UNVERIFIED");
   if(raw.confirmed){setPending(null);setEditing(false);
    setSuccess("The original voucher draft was saved. It is not approved or paid.");
    await fetchDrafts();
   }else{setRetryAllowed(true);setProblem(
    "No completed draft save was found. Retry only the same request to prevent duplicates.");}
  }catch{setProblem("The original save is not confirmed. Check again before retrying.");}
  finally{setBusy(false);}
 }
 return <SafeAreaView style={s.safe} edges={["left","right"]}>
  <View style={s.header}><Pressable style={s.back} accessibilityRole="button"
   disabled={busy||Boolean(pending)} onPress={()=>editing?setEditing(false):onClose()}>
   <Text style={s.link}>‹ Back</Text></Pressable>
   <View style={s.heading}><Text style={s.eyebrow}>CAREGANGA / FINANCE</Text>
    <Text style={s.title}>{editing?(target?"Edit "+target.number:"Create New Voucher"):"Voucher Entry & Approval"}</Text></View>
  </View>
  <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
   {!editing&&<>
    <Text style={s.hint}>Real current vouchers; approval, payment verification and balanced ledger posting are separate.</Text>
    {dashboard&&<View style={s.card}>
     <Text style={s.bold}>Voucher Management Dashboard</Text>
     <View style={s.metrics}>{[["Total vouchers",String(dashboard.total)],["Pending approval",String(dashboard.pending)],["Approved / in progress",String(dashboard.approved)],["Rejected",String(dashboard.rejected)],["Payment verified",String(dashboard.paid)],["Total voucher amount",money(dashboard.totalMinor)]].map(([label,value])=><View style={s.metric} key={label}><Text style={s.hint}>{label}</Text><Text style={s.money}>{value}</Text></View>)}</View>
     <Text style={s.hint}>Posted journals: {dashboard.posted}</Text>
    </View>}
    <View style={s.actions}>
     <Pressable style={s.button} onPress={()=>{setDashboardRevision(n=>n+1);void fetchDrafts();}}><Text style={s.plain}>Refresh</Text></Pressable>
     {canManage&&<Pressable style={[s.button,s.primary]} onPress={start}>
      <Text style={s.primaryText}>+ Create New Voucher</Text></Pressable>}
    </View>
    <View style={s.card}><TextField label="Search vouchers" value={searchInput} update={setSearchInput} maxLength={80} placeholder="Voucher number, payee or purpose"/>
     <Select label="Voucher type" value={typeFilter} options={["ALL","PAYMENT","EXPENSE","CONTRA","GENERAL"].map(value=>({value,label:value==="ALL"?"All types":value[0]+value.slice(1).toLowerCase()}))} onChange={value=>{setOffset(0);setTypeFilter(value);}}/>
     <Select label="Branch" value={registerFilters.branchRef} options={[{value:"",label:"All permitted"},...branches.map(b=>({value:b.branchRef,label:b.name}))]} onChange={v=>filterRegister("branchRef",v)}/>
     <Select label="Project / Program" value={registerFilters.projectRef} options={[{value:"",label:"All projects"},...projects.filter(p=>!registerFilters.branchRef||p.branchRef===registerFilters.branchRef).map(p=>({value:p.value,label:p.label}))]} onChange={v=>filterRegister("projectRef",v)}/>
     <Select label="Expense category" value={registerFilters.groupRef} options={[{value:"",label:"All categories"},...expenseGroups.map(g=>({value:g.ref,label:g.label}))]} onChange={v=>filterRegister("groupRef",v)}/>
     {!!projectError&&<Text style={s.hint}>{projectError}</Text>}
     <Select label="Voucher status" value={statusFilter} options={[["ALL","All vouchers"],["DRAFT","Draft"],["SUBMITTED","Pending approval"],["APPROVED","Approved"],["RETURNED","Returned"],["REJECTED","Rejected"],["PAYMENT_REQUESTED","Payment requested"],["PAID_VERIFIED","Payment verified"],["POSTED","Posted"]].map(([value,label])=>({value,label}))} onChange={value=>{setOffset(0);setStatusFilter(value);}}/>
     <View style={s.actions}><Pressable accessibilityRole="button" style={[s.button,s.primary]} onPress={()=>{setOffset(0);setSearch(searchInput.trim());}}><Text style={s.primaryText}>Search</Text></Pressable><Pressable accessibilityRole="button" style={s.button} onPress={()=>{setOffset(0);setSearchInput("");setSearch("");setTypeFilter("ALL");setStatusFilter("ALL");setRegisterFilters({branchRef:"",projectRef:"",groupRef:""});}}><Text style={s.plain}>Reset</Text></Pressable></View></View>
    {loading&&<ActivityIndicator color={t.primary}/>}
    {!loading&&!drafts.length&&<Text style={s.hint}>No vouchers match the selected filters.</Text>}
    {!loading&&drafts.map(v=><View key={v.voucherRef} style={s.card}>
     <Text style={s.bold}>{v.voucherNumber} · {v.type}</Text>
     <Text style={s.hint}>{v.payeeName} · {v.postingDate}</Text>
     <Text style={s.hint}>{v.purpose}</Text><Text style={s.hint}>{v.projectLabel??"No project"} · {v.expenseCategory??"No expense category"}</Text>
     <Text style={s.money}>{money(v.totalMinor)}</Text>
     <Text style={s.hint}>{v.status==="DRAFT"?"Draft — not posted":v.status==="SUBMITTED"?
      "Submitted for review — not posted":v.status==="APPROVED"?"Approved — not paid":
      v.status==="RETURNED"?"Returned for correction":v.status==="REJECTED"?
      "Rejected":v.status==="PAYMENT_REQUESTED"?"Awaiting separate payment proof":
      v.status==="PAID_VERIFIED"?"Money independently verified — not posted":
      v.status==="POSTED"?"Original balanced journal posted":"Original status unverified"}</Text>
     {canManage&&["DRAFT","RETURNED"].includes(v.status)&&<Pressable accessibilityRole="button"
      style={s.button} onPress={()=>void edit(v)}>
      <Text style={s.plain}>{v.status==="RETURNED"?"Correct returned voucher":"Edit draft"}</Text></Pressable>}
     {(canManage||canVerifyPayment||canPost)&&["DRAFT","SUBMITTED","APPROVED","PAYMENT_REQUESTED","PAID_VERIFIED","POSTED"].includes(v.status)&&<Pressable accessibilityRole="button"
      style={s.button} onPress={()=>setWorkflowRef(w=>w===v.voucherRef?"":v.voucherRef)}>
      <Text style={s.plain}>Verified evidence & review</Text></Pressable>}
     {workflowRef===v.voucherRef&&canManage&&["DRAFT","SUBMITTED"].includes(v.status)&&
      <FinanceVoucherNativeEvidence token={token}
       voucher={v} canViewEvidence={canViewEvidence} canUploadEvidence={canUploadEvidence}
       onExpired={onExpired} onUpdated={()=>{setWorkflowRef("");setDashboardRevision(n=>n+1);void fetchDrafts();}}/>}
     {workflowRef===v.voucherRef&&["APPROVED","PAYMENT_REQUESTED","PAID_VERIFIED","POSTED"].includes(v.status)&&
      <FinanceVoucherNativePayment token={token} voucher={v} canManage={canManage}
       canPost={canPost} canUploadProof={canUploadEvidence} canVerifyPayment={canVerifyPayment}
       onExpired={onExpired} onUpdated={()=>{setWorkflowRef("");setDashboardRevision(n=>n+1);void fetchDrafts();}}/>}
    </View>)}
    <View style={s.actions}>
     <Pressable accessibilityRole="button" style={s.button}
      disabled={offset===0||loading} onPress={()=>setOffset(n=>Math.max(0,n-40))}>
      <Text style={s.plain}>Previous</Text></Pressable>
     <Text style={s.hint}>{drafts.length} on this page</Text>
     <Pressable accessibilityRole="button" style={s.button}
      disabled={nextOffset===null||loading} onPress={()=>setOffset(nextOffset??0)}>
      <Text style={s.plain}>Next</Text></Pressable>
    </View>
   </>}
   {editing&&<>
    <Text style={s.hint}>Stage 1: voucher details · Stage 2: item amounts. Saving does not post money.</Text>
    <Select label="Voucher type *" value={form.type}
     options={["PAYMENT","EXPENSE","CONTRA","GENERAL"].map(k=>({value:k,label:k.charAt(0)+k.slice(1).toLowerCase()}))}
     onChange={v=>update("type",v)}/>
    <Select label="Open financial year *" value={form.financialYearRef}
     options={years.filter(y=>y.status==="OPEN").map(y=>({value:y.yearRef,label:y.name}))}
     onChange={v=>update("financialYearRef",v)}/>
    <TextField label="Posting date YYYY-MM-DD *" maxLength={10} value={form.postingDate}
     update={v=>update("postingDate",v)}/>
    <Select label="Foundation or Active Branch" value={form.branchRef}
     options={[{value:"",label:"Foundation-wide"},...branches.map(b=>({value:b.branchRef,label:b.name+" · "+b.code}))]}
     onChange={v=>update("branchRef",v)}/>
    {form.type==="EXPENSE"&&<><Select label="Project / ITPA code (optional)" value={form.projectRef} options={[{value:"",label:"No project"},...projects.filter(p=>(p.branchRef??"")===form.branchRef).map(p=>({value:p.value,label:p.label}))]} onChange={v=>update("projectRef",v)}/>{!!form.projectRef&&!projects.some(p=>p.value===form.projectRef&&(p.branchRef??"")===form.branchRef)&&<Text accessibilityRole="alert">Previous project unavailable. Choose again.</Text>}{!!form.projectRef&&!!projects.find(p=>p.value===form.projectRef)?.code&&<Text style={s.label}>Project code: {projects.find(p=>p.value===form.projectRef)?.code}</Text>}{!!projectError&&<Text accessibilityRole="alert">{projectError}</Text>}</>}
    {["EXPENSE","PAYMENT"].includes(form.type)&&<Select label="Expense Category" value={expenseGroup||accounts.find(a=>a.accountRef===form.debitAccountRef)?.groupRef||""} options={[{value:"",label:"All permitted categories"},...expenseGroups.map(g=>({value:g.ref,label:g.label}))]} onChange={v=>{setExpenseGroup(v);update("debitAccountRef","");}}/>}
    <TextField label="Find debit and credit account" maxLength={80}
     value={accountSearch} update={setAccountSearch}
     placeholder="Search permitted account name or code"/>
    {!!accountError&&<Text accessibilityRole="alert" style={s.hint}>{accountError}</Text>}
    <Select label={form.type==="EXPENSE"?"Sub Category / Expense account *":"Debit account *"} value={form.debitAccountRef}
     options={[{value:"",label:"Choose which account is debited"},
      ...accounts.filter(a=>(!a.branchRef||a.branchRef===form.branchRef)&&
       (form.type==="EXPENSE"?a.category==="EXPENSE":
        form.type==="CONTRA"?["CASH","BANK"].includes(a.kind):form.type==="PAYMENT"?["EXPENSE","LIABILITY","ASSET"].includes(a.category):true)&&(!expenseGroup||a.groupRef===expenseGroup))
       .map(a=>({value:a.accountRef,label:a.name+" · "+a.code+
        (a.branchName?" ("+a.branchName+")":"")}))]}
     onChange={v=>update("debitAccountRef",v)}/>
    {["PAYMENT","CONTRA"].includes(form.type)?
     <Text style={s.hint}>Credit side is the chosen cash or bank account below.</Text>:
     <Select label="Credit account *" value={form.creditAccountRef}
      options={[{value:"",label:"Choose balancing credit account"},
       ...accounts.filter(a=>(!a.branchRef||a.branchRef===form.branchRef)&&
        (form.type==="EXPENSE"?a.category==="LIABILITY":true))
        .map(a=>({value:a.accountRef,label:a.name+" · "+a.code+
         (a.branchName?" ("+a.branchName+")":"")}))]}
      onChange={v=>update("creditAccountRef",v)}/>}
    {accountMore&&<Text style={s.hint}>More accounts exist. Search by name or code.</Text>}
    <Text style={s.hint}>Posting is separately controlled; this form does not transfer money.</Text>
    <Select label="Payment Mode" value={plannedMode||paymentAccounts.find(a=>a.accountRef===form.paymentAccountRef)?.kind||""} options={[{value:"",label:"Select planned mode"},{value:"BANK",label:"Bank account"},{value:"CASH",label:"Cash"}]} onChange={v=>{setPlannedMode(v);update("paymentAccountRef","");}}/>
    <TextField label="Search permitted cash/bank account" maxLength={80}
     value={paymentSearch} update={setPaymentSearch}
     placeholder="Search by account name or code"/>
    {!!paymentError&&<Text accessibilityRole="alert" style={s.hint}>{paymentError}</Text>}
    <Select label={["PAYMENT","CONTRA"].includes(form.type)?
      "Cash or bank account *":"Cash or bank account (optional)"}
     value={form.paymentAccountRef}
     options={[{value:"",label:"Choose a permitted account"},...paymentAccounts
      .filter(a=>(!a.branchRef||a.branchRef===form.branchRef)&&(!plannedMode||a.kind===plannedMode))
      .map(a=>({value:a.accountRef,label:a.name+" · "+a.kind+
       (a.branchName?" ("+a.branchName+")":"")}))]}
     onChange={v=>update("paymentAccountRef",v)}/>
    {paymentMore&&<Text style={s.hint}>More accounts exist. Refine the search.</Text>}
    <Text style={s.hint}>This account choice does not confirm a payment or transfer.</Text>
    <View style={s.card}><Text style={s.bold}>Employee / Created By</Text>{employee?<><Text style={s.label}>{employee.name} · {employee.employeeCode}</Text><Text style={s.label}>Department: {employee.department??"Not assigned"}</Text><Text style={s.label}>Designation: {employee.designation}</Text></>:<Text style={s.label}>{employeeSourceReady?(creatorName||"Signed-in account")+" · No active HR assignment":"Employee information unavailable."}</Text>}<Text style={s.label}>Recorded from the signed-in account for this revision.</Text></View>
    <View style={s.card}><Text style={s.bold}>Vendor / Payee Details</Text>
<TextField label="Vendor type (optional)" maxLength={60} value={form.vendorType} update={v=>update("vendorType",v)}/>
<TextField label="GST No. (optional)" maxLength={15} value={form.gstNumber} update={v=>update("gstNumber",v)}/>
<TextField label="Address (optional)" maxLength={250} value={form.vendorAddress} update={v=>update("vendorAddress",v)}/>
    <TextField label="Payee or counterparty *" maxLength={150} value={form.payeeName}
     update={v=>update("payeeName",v)}/></View>
    <View style={s.card}><Text style={s.bold}>Reference Details</Text>
<TextField label="Reference No. (optional)" maxLength={80} value={form.referenceNumber} update={v=>update("referenceNumber",v)}/>
<TextField label="Invoice No. (optional)" maxLength={80} value={form.invoiceNumber} update={v=>update("invoiceNumber",v)}/>
<TextField label="Reference date YYYY-MM-DD (optional)" maxLength={10} value={form.referenceDate} update={v=>update("referenceDate",v)}/>
    {canLinkClaims&&(["EXPENSE","PAYMENT"].includes(form.type)||!!form.expenseClaimRef)&&<><Pressable style={s.button} disabled={busy||Boolean(pending)} onPress={()=>setClaimExpanded(v=>!v)}><Text style={s.plain}>{claimExpanded?"Hide reimbursement link":"Link approved reimbursement"}</Text></Pressable>{claimExpanded&&<>
     <TextField label="Find approved reimbursement" maxLength={80} value={claimSearch} update={setClaimSearch} placeholder="Claim number, category or purpose"/>
     <Select label="Original approved claim (optional)" value={form.expenseClaimRef}
      options={[{value:"",label:"Independent voucher — no claim"},...(form.expenseClaimRef&&!claimOptions.some(c=>c.claimRef===form.expenseClaimRef)?[{value:form.expenseClaimRef,label:"Previously selected approved claim"}]:[]),...claimOptions.map(c=>({value:c.claimRef,label:c.claimNumber+" · "+c.category+" · "+money(c.amountMinor)}))]}
      onChange={v=>{if(v===form.expenseClaimRef)return;if(target&&form.expenseClaimRef){setProblem("The original claim source cannot be changed after saving.");return;}const c=claimOptions.find(x=>x.claimRef===v);setForm(old=>({...old,expenseClaimRef:c?.claimRef??"",expenseClaimVersion:c?String(c.version):""}));setProblem("");}}/>
     {!!claimError&&<Text accessibilityRole="alert" style={s.hint}>{claimError}</Text>}
     <Text style={s.hint}>The voucher amount must match the approved claim exactly. Approval and payment are separate.</Text>
    </>}</>}</View>
    <TextField label="Voucher purpose *" maxLength={500} value={form.purpose}
     update={v=>update("purpose",v)}/>
    <Text style={s.bold}>Item Details</Text>
    {items.map((it,i)=><View key={i} style={s.card}>
     <View style={s.actions}><Text style={s.bold}>Item {i+1}</Text><Text style={s.money}>{preview.lines[i]===null?"Amount pending":money(String(preview.lines[i]))}</Text>
      {items.length>1&&<Pressable accessibilityRole="button"
       onPress={()=>setItems(v=>v.filter((_,n)=>n!==i))}><Text style={s.link}>Remove</Text></Pressable>}
     </View>
     <TextField label="Description *" maxLength={180} value={it.description}
      update={v=>itemField(i,"description",v)}/>
     <TextField label="Quantity, whole units *" maxLength={7} value={it.quantity}
      update={v=>itemField(i,"quantity",v)}/>
     <TextField label="Unit (optional)" maxLength={30} value={it.unit} update={v=>itemField(i,"unit",v)}/>
     <TextField label="Unit rate (₹) *" maxLength={16} value={it.unitRate}
      update={v=>itemField(i,"unitRate",v)}/>
    </View>)}
    {items.length<40&&<Pressable style={s.button}
     onPress={()=>setItems(v=>[...v,line()])}><Text style={s.plain}>+ Add voucher item</Text></Pressable>}
    <TextField label="Tax percentage (optional)" maxLength={6} value={form.taxPercent} update={v=>update("taxPercent",v)}/>
    {!form.taxPercent&&<TextField label="Tax amount (₹)" maxLength={16} value={form.tax} update={v=>update("tax",v)}/>}
    <TextField label="Other charges (₹)" maxLength={16} value={form.charges} update={v=>update("charges",v)}/>
    <View style={s.card}><Text style={s.bold}>Amount Summary</Text>{[["Subtotal",preview.gross],["Tax",preview.taxMinor],["Other charges",preview.chargesMinor],["Total amount",preview.total]].map(([label,value])=><View key={String(label)} style={s.actions}><Text style={s.hint}>{String(label)}</Text><Text style={s.money}>{value===null?"Enter valid amounts":money(String(value))}</Text></View>)}<Text style={s.label}>Amount in Words</Text><Text style={s.hint}>{voucherAmountWords(preview.total??(items.every(i=>!i.description&&!i.unitRate)?0n:null))}</Text><Text style={s.hint}>Preview only; Finance recalculates on save.</Text></View>
    <TextField label="Remarks (optional)" maxLength={500} value={form.remarks} update={v=>update("remarks",v)}/>
    <Text style={s.hint}>A saved draft is not an approved financial voucher or verified payment.</Text>
   </>}
   {!!problem&&<View style={s.notice} accessibilityRole="alert"><Text style={s.noticeText}>{problem}</Text></View>}
   {!!success&&<View style={s.notice}><Text style={s.noticeText}>{success}</Text></View>}
   {pending&&<View style={s.notice}>
    <Text style={s.noticeText}>This save has an unknown result. Verify it before retrying.</Text>
    <Pressable style={s.button} disabled={busy} onPress={()=>void check()}>
     <Text style={s.plain}>Check original save</Text></Pressable>
    {retryAllowed&&<Pressable style={s.button} disabled={busy}
     onPress={()=>void save(pending)}><Text style={s.plain}>Retry same request</Text></Pressable>}
   </View>}
   {editing&&<View style={s.actions}>
    <Pressable style={s.button} disabled={busy||Boolean(pending)}
     onPress={()=>setEditing(false)}><Text style={s.plain}>Cancel</Text></Pressable>
    <Pressable style={[s.button,s.primary]} disabled={busy||Boolean(pending)}
     onPress={submit}><Text style={s.primaryText}>{busy?"Saving…":"Save Draft"}</Text></Pressable>
   </View>}
  </ScrollView>
 </SafeAreaView>;
}
const s=StyleSheet.create({
 safe:{flex:1,backgroundColor:t.adminCanvas},
 header:{flexDirection:"row",gap:10,padding:14,alignItems:"center",
  backgroundColor:t.surface,borderBottomWidth:1,borderBottomColor:t.border},
 heading:{flex:1},eyebrow:{fontSize:10,color:t.mutedText},
 title:{fontSize:18,fontWeight:"700",color:t.text},
 back:{minHeight:48,justifyContent:"center"},
 link:{color:t.primary,fontWeight:"600"},
 body:{padding:14,paddingBottom:96,gap:13},
 hint:{color:t.mutedText,fontSize:13,lineHeight:21},
 card:{borderWidth:1,borderColor:t.border,borderRadius:14,backgroundColor:t.surface,padding:14,gap:7,
    shadowColor:t.sidebar,shadowOpacity:0.045,
    shadowOffset:{width:0,height:2},shadowRadius:8,elevation:1},
 metrics:{flexDirection:"row",flexWrap:"wrap",gap:8},
 metric:{flexBasis:"46%",flexGrow:1,borderWidth:1,borderColor:t.border,borderRadius:10,padding:10,gap:4},
 bold:{fontSize:15,fontWeight:"700",color:t.text},
 money:{fontSize:17,fontWeight:"700",color:t.text},
 actions:{flexDirection:"row",justifyContent:"space-between",flexWrap:"wrap",alignItems:"center",gap:9},
 button:{minHeight:48,borderRadius:12,borderWidth:1,borderColor:t.border,
   backgroundColor:t.surface,paddingHorizontal:12,justifyContent:"center"},
 primary:{backgroundColor:t.primary,borderColor:t.primary},
 plain:{fontWeight:"600",color:t.text},
 primaryText:{fontWeight:"700",color:t.primaryText},
 field:{gap:5},
 label:{color:t.text,fontWeight:"600",fontSize:13},
 input:{backgroundColor:t.surface,borderColor:t.border,borderWidth:1,
  borderRadius:10,minHeight:48,paddingHorizontal:11,color:t.text},
 choices:{flexDirection:"row",flexWrap:"wrap",gap:7},
 chip:{backgroundColor:t.surface,borderWidth:1,borderColor:t.border,
  minHeight:45,borderRadius:12,paddingHorizontal:11,justifyContent:"center"},
 chipSelected:{backgroundColor:t.selectedSurface,borderColor:t.primary},
 selected:{color:t.primary,fontWeight:"700"},
 notice:{backgroundColor:t.surface,padding:12,borderWidth:1,borderRadius:8,
  borderColor:t.border,gap:8},
 noticeText:{color:t.text,fontSize:13,lineHeight:20}
});
