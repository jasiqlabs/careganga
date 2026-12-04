"use client";
import {collectRegisterRows,downloadRegisterCsv} from "../../shared/admin-register-export";
import {AdminDataTable,AdminTablePagination,AdminStatus} from "../../shared/admin-data-table";
import {useCallback,useEffect,useState,useRef} from "react";
import {useRouter} from "next/navigation";
import {budgetUtilization} from "../../../../../packages/api-contracts/src/finance-preview";
type Year={yearRef:string;name:string;startOn:string;endOn:string;status:string};
type ProjectChoice={value:string;label:string;branchRef:string|null};
type Branch={branchRef:string;name:string;version:number};
type Budget={budgetRef:string;budgetNumber:string;name:string;category:string;status:string;
 ceilingMinor:string;version:number;periodStart:string;periodEnd:string;projectLabel?:string|null;departmentName?:string|null;fundingNote?:string|null;utilizedMinor?:string;committedOutstandingMinor?:string;availableMinor?:string};
type Detail={budgetRef:string;budgetNumber:string;name:string;status:string;version:number;
 category:string;ceilingMinor:string;financialYearRef:string;branchRef:string|null;projectRef?:string|null;projectLabel?:string|null;
 start:string;end:string;fundingNote?:string;allocatedMinor:string;committedOutstandingMinor:string;
 utilizedMinor:string;availableMinor:string;overBudgetMinor:string;releasedMinor:string;
 items:{description:string;quantityMilli:string;unitRateMinor:string;totalMinor:string}[];
 events:{kind:string;amountMinor:string;recordedAt:string}[]};
type Dashboard={departmentTotals?:{label:string;ceilingMinor:string;utilizedMinor:string}[];topProjects?:{label:string;ceilingMinor:string;utilizedMinor:string}[];cards:{total:number;drafts:number;submitted:number;approved:number;
 returned:number;rejected:number;archived:number;totalCeilingMinor:string;
 allocatedMinor:string;committedOutstandingMinor:string;utilizedMinor:string;
 availableMinor:string;overBudgetMinor:string};explanation:string};
type Expense={journalRef:string;voucherNumber:string;postedDate:string;amountMinor:string};
type Form={budgetName:string;financialYearRef:string;branchRef:string;branchVersion:number|null;projectRef:string;
 category:string;periodStart:string;periodEnd:string;fundingNote:string;ceiling:string;
 items:{description:string;quantity:string;unitRate:string}[]};
const clean=():Form=>({budgetName:"",financialYearRef:"",branchRef:"",
 branchVersion:null,projectRef:"",category:"",periodStart:"",periodEnd:"",
 fundingNote:"Foundation budget authorization",ceiling:"",items:[]});
const currency=(value:string)=>{try{
 const n=BigInt(value),a=n<0n?-n:n;return (n<0n?"−":"")+"₹"+(a/100n).toLocaleString("en-IN")+
 "."+(a%100n).toString().padStart(2,"0");
}catch{return "Not available";}};
const rupees=(v:string)=>(BigInt(v)/100n).toString()+"."+
 (BigInt(v)%100n).toString().padStart(2,"0");
async function failure(res:Response){
 const body:unknown=await res.json().catch(()=>null);
 if(body&&typeof body==="object"&&!Array.isArray(body)&&"message" in body&&
    typeof body.message==="string"&&body.message.length<=300)return body.message;
 return res.status===409?"Budget changed or capacity is insufficient. Refresh first.":
  res.status===403?"Your current role cannot manage this budget.":
  "The original budget command cannot be confirmed. Check its status.";
}
export function FinanceBudgetWorkspace({canManage,canRecordExpense=false,initialProjectRef,initialCreate=false,initialRef,dedicatedRoutes=false}:{canManage:boolean;canRecordExpense?:boolean;initialProjectRef?:string;initialCreate?:boolean;initialRef?:string;dedicatedRoutes?:boolean}){
 const router=useRouter();
 const dedicatedEditor=initialCreate||Boolean(initialRef);
 const [years,setYears]=useState<Year[]>([]);
 const [optionsReady,setOptionsReady]=useState(false);
 const [branches,setBranches]=useState<Branch[]>([]),[projects,setProjects]=useState<ProjectChoice[]>([]);
 const [departments,setDepartments]=useState<{ref:string;label:string}[]>([]);
 const [categories,setCategories]=useState<{code:string;name:string}[]>([]);
 const [budgets,setBudgets]=useState<Budget[]>([]);
 const [overview,setOverview]=useState<Dashboard|null>(null);
 const [refreshTick,setRefreshTick]=useState(0);
 const [selected,setSelected]=useState<Detail|null>(null);
 const [editorOpen,setEditorOpen]=useState(initialCreate&&canManage),[listLoading,setListLoading]=useState(false);
 const [expenses,setExpenses]=useState<Expense[]>([]);
 const [form,setForm]=useState<Form>(clean());
 const [stage,setStage]=useState(0);
 const [offset,setOffset]=useState(0);
 const [exporting,setExporting]=useState(false);
 const [query,setQuery]=useState(""),[appliedQuery,setAppliedQuery]=useState("");
 const listGeneration=useRef(0);
 const [statusFilter,setStatusFilter]=useState("ALL");
 const [selection,setSelectionFilters]=useState({yearRef:"",branchRef:"",projectRef:"",departmentRef:"",category:"",min:"",max:""});
 const [selectionDraft,setSelectionDraft]=useState(selection);
 const updateFilter=(key:keyof typeof selection,value:string)=>setSelectionDraft(v=>({...v,[key]:value,...(key==="branchRef"?{projectRef:""}:{})}));
 const [next,setNext]=useState<number|null>(null);
 const [eventKind,setEventKind]=useState("ALLOCATE");
 const [eventAmount,setEventAmount]=useState("");
 const [expenseRef,setExpenseRef]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [pending,setPending]=useState<{key:string;path:string;method:string;body:Record<string,unknown>}|null>(null);
 const list=useCallback(async()=>{
  if(dedicatedEditor)return;
  const generation=++listGeneration.current;setError("");setListLoading(true);
  try{
   const response=await fetch("/api/finance/budgets/list?"+new URLSearchParams({offset:String(offset),status:statusFilter,q:appliedQuery,...selection}),{cache:"no-store"});
   if(!response.ok)throw Error(await failure(response));
   const value=await response.json() as {budgets?:Budget[];nextOffset?:number|null};
   if(!Array.isArray(value.budgets))throw Error("The original budget list is unavailable.");
   if(generation===listGeneration.current){setBudgets(value.budgets);setNext(value.nextOffset??null);}
  }catch(e){if(generation===listGeneration.current){setBudgets([]);setNext(null);setError(e instanceof Error?e.message:"Budget list is unavailable.");}}
  finally{if(generation===listGeneration.current)setListLoading(false);}
 },[offset,statusFilter,appliedQuery,selection,dedicatedEditor]);
 useEffect(()=>{if(!editorOpen)void list();return()=>{listGeneration.current++;};},[list,editorOpen]);
 useEffect(()=>{
  if(dedicatedEditor||editorOpen)return;
  let live=true;
  void(async()=>{try{
   const r=await fetch("/api/finance/budgets/dashboard?"+new URLSearchParams(selection),{cache:"no-store"});
   if(!r.ok)throw Error(await failure(r));
   const data=await r.json() as Dashboard;
   if(!data?.cards)throw Error("Original budget totals cannot be confirmed.");
   if(live)setOverview(data);
  }catch(e){if(live)setError(e instanceof Error?e.message:"Budget totals unavailable.");}})();
  return()=>{live=false;};
 },[refreshTick,selection,dedicatedEditor,editorOpen]);
 useEffect(()=>{let mounted=true;
  void(async()=>{
   try{
    const r=await fetch("/api/finance/budgets/options",{cache:"no-store"});
    if(!r.ok)throw Error(await failure(r));
    const d=await r.json() as {years?:Year[];branches?:Branch[];categories?:{code:string;name:string}[];projects?:ProjectChoice[];departments?:{ref:string;label:string}[]};
    if(!Array.isArray(d.years)||!Array.isArray(d.branches)||!Array.isArray(d.categories))throw Error("Invalid budget options");
    if(mounted){
      setYears(d.years);setBranches(d.branches);setOptionsReady(true);setCategories(d.categories);const eligible=Array.isArray(d.projects)?d.projects:[];setProjects(eligible);setDepartments(Array.isArray(d.departments)?d.departments:[]);
      if(canManage&&initialProjectRef){
        const project=eligible.find(p=>p.value===initialProjectRef),branch=project?.branchRef?d.branches.find(b=>b.branchRef===project.branchRef):undefined;
        if(project&&(!project.branchRef||branch)){
          setForm(v=>v.projectRef||v.budgetName?v:{...v,projectRef:project.value,branchRef:project.branchRef??"",branchVersion:branch?.version??null});
          setEditorOpen(true);
          setNotice("Mapped project selected. Complete the existing budget authorization workflow.");
        }else setError("This project is not currently eligible for budget creation in your scope. Choose a permitted project.");
      }
    }
   }catch(e){if(mounted)setError(e instanceof Error?e.message:"Budget scope unavailable.");}
  })();return()=>{mounted=false;};
 },[initialProjectRef,canManage]);
 async function open(ref:string){
  setBusy(true);setError("");setNotice("");
  try{
   const d=await fetch("/api/finance/budgets/"+ref,{cache:"no-store"});
   if(!d.ok)throw Error(await failure(d));
   const info=await d.json() as Detail;
   if(!info.budgetNumber)throw Error("The original budget could not be confirmed.");
   setSelected(info);setStage(0);setEditorOpen(true);
   setExpenses([]);
   setExpenseRef("");
   if(["DRAFT","RETURNED"].includes(info.status)){
    const branch=branches.find(x=>x.branchRef===info.branchRef);
    setForm({budgetName:info.name,financialYearRef:info.financialYearRef,
     branchRef:info.branchRef??"",branchVersion:branch?.version??null,projectRef:info.projectRef??"",
     category:info.category,periodStart:info.start,periodEnd:info.end,
     fundingNote:info.fundingNote??"",ceiling:rupees(info.ceilingMinor),
     items:(info.items??[]).map(x=>({
      description:x.description,quantity:(BigInt(x.quantityMilli)/1000n).toString()+
       (BigInt(x.quantityMilli)%1000n===0n?"":"."+String(BigInt(x.quantityMilli)%1000n).padStart(3,"0").replace(/0+$/,"")),
      unitRate:rupees(x.unitRateMinor)}))});
   }
  }catch(e){setError(e instanceof Error?e.message:"Budget details unavailable.");}
  finally{setBusy(false);}
 }
 useEffect(()=>{if(initialRef&&optionsReady)void open(initialRef);},[initialRef,optionsReady]);
 useEffect(()=>{if(!canManage||selected?.status!=="APPROVED"||eventKind!=="UTILIZE")return;let live=true;setExpenses([]);void(async()=>{try{const r=await fetch("/api/finance/budgets/"+selected.budgetRef+"/eligible-expenses",{cache:"no-store"});if(!r.ok)throw Error(await failure(r));const data=await r.json() as {expenses?:Expense[]};if(live)setExpenses(data.expenses??[]);}catch(e){if(live)setError(e instanceof Error?e.message:"Eligible expenses unavailable.");}})();return()=>{live=false;};},[canManage,selected?.budgetRef,selected?.status,selected?.version,eventKind]);
 async function execute(path:string,method:"POST"|"PATCH",content:Record<string,unknown>){
  if(busy||pending)return;
  const key=crypto.randomUUID();
  const data={key,path,method,body:{...content,requestKey:key}};
  setPending(data);setBusy(true);setError("");setNotice("");
  try{
   const r=await fetch("/api/finance/budgets/"+path,{method,
    headers:{"Content-Type":"application/json"},body:JSON.stringify(data.body)});
   if(!r.ok)throw Error(await failure(r));
   const result=await r.json() as {confirmed?:boolean;status?:string;budgetRef?:string};
   if(!result.confirmed)throw Error("The original budget outcome is unconfirmed.");
   setPending(null);setNotice("Budget source confirmed: "+result.status+
    ". Allocation is not cash received or money paid.");
   if(result.budgetRef)await open(result.budgetRef);
   else if(selected)await open(selected.budgetRef);
   void list();
  }catch(e){setError(e instanceof Error?e.message:"The original budget command is unconfirmed.");}
  finally{setBusy(false);}
 }
 async function verify(){
  if(!pending||busy)return;
  setBusy(true);setError("");
  try{
   const r=await fetch("/api/finance/budgets/commands/"+pending.key,{cache:"no-store"});
   if(!r.ok)throw Error(await failure(r));
   const data=await r.json() as {confirmed:boolean;status:string};
   if(data.confirmed){setNotice("Original budget request confirmed: "+data.status);setPending(null);
    if(selected)void open(selected.budgetRef);void list();}
   else setError("The previous request is not confirmed. Retry the exact same request only.");
  }catch(e){setError(e instanceof Error?e.message:"Cannot verify the original request.");}
  finally{setBusy(false);}
 }
 function save(){
  if(form.projectRef&&!projects.some(p=>p.value===form.projectRef&&(p.branchRef??"")===form.branchRef)){setError("Choose a currently available project or remove the optional project association.");return;}
  void execute(selected&&["DRAFT","RETURNED"].includes(selected.status)?
   "drafts/"+selected.budgetRef:"drafts",selected&&["DRAFT","RETURNED"].includes(selected.status)?"PATCH":"POST",{
   ...form,branchRef:form.branchRef||null,
   ...(selected&&["DRAFT","RETURNED"].includes(selected.status)?{expectedVersion:selected.version}:{})});
 }
 function update(key:keyof Form,value:string){setForm(v=>({...v,[key]:value}));setNotice("");}
 const meter=selected?Math.max(0,Number(selected.ceilingMinor)):1;
 const utilization=overview?budgetUtilization(overview.cards.utilizedMinor,overview.cards.totalCeilingMinor):null;
 async function exportRegister(){if(exporting||listLoading)return;setExporting(true);setNotice("");try{const data=await collectRegisterRows<Budget>(async offset=>{const r=await fetch("/api/finance/budgets/list?"+new URLSearchParams({offset:String(offset),status:statusFilter,q:appliedQuery,...selection}),{cache:"no-store"});if(!r.ok)throw Error(await failure(r));const p=await r.json();return {rows:p.budgets,nextOffset:p.nextOffset};});downloadRegisterCsv("CareGanga-budgets.csv",["Budget","Name","Category","Project","Department","Start","End","Ceiling (minor units)","Utilized (minor units)","Committed (minor units)","Available (minor units)","Status"],data,v=>[v.budgetNumber,v.name,v.category,v.projectLabel,v.departmentName,v.periodStart,v.periodEnd,v.ceilingMinor,v.utilizedMinor,v.committedOutstandingMinor,v.availableMinor,v.status]);setNotice("Filtered budget register exported.");}catch(e){setNotice(e instanceof Error?e.message:"Export unavailable.");}finally{setExporting(false);}}
 return <section className="cg-fin-manual cg-budget-reference">
  <div className="cg-fin-toolbar"><div><h1>{dedicatedEditor?(initialCreate?"Create Project Budget":"Budget Details"):"Budgets Overview"}</h1>
   <p>Original approved ceilings and source-backed commitments. A budget is not cash received.</p></div>
   <div className="cg-fin-toolbar-actions">{!dedicatedEditor&&<button type="button" disabled={listLoading} onClick={()=>{setRefreshTick(v=>v+1);void list();}}>Refresh</button>}{canManage&&!editorOpen&&!dedicatedEditor&&<button className="primary" type="button" disabled={busy||Boolean(pending)} onClick={()=>{if(dedicatedRoutes)router.push("/admin/finance/budgets/new");else{setSelected(null);setForm(clean());setStage(0);setEditorOpen(true);}}}>+ Create Project Budget</button>}{(editorOpen||dedicatedEditor)&&<button type="button" disabled={busy||Boolean(pending)} onClick={()=>{if(dedicatedEditor)router.push("/admin/finance/budgets");else{setSelected(null);setEditorOpen(false);}}}>Back to Budgets</button>}</div></div>
  {error&&<p role="alert" className="cg-fin-notice">{error}</p>}
  {notice&&<p role="status" className="cg-fin-notice">{notice}</p>}
  {pending&&<div className="cg-fin-card"><p>A financial command is unconfirmed. Check it before retrying.</p>
   <button type="button" disabled={busy} onClick={()=>void verify()}>Check original budget request</button></div>}
  {!dedicatedEditor&&!editorOpen&&overview&&<div className="cg-fin-voucher-dashboard">
   <div className="cg-fin-voucher-tiles">
    {[
     ["Total approved budget",currency(overview.cards.totalCeilingMinor)],
     ["Total utilized",currency(overview.cards.utilizedMinor)],
     ["Total committed",currency(overview.cards.committedOutstandingMinor)],
     ["Total available",currency(overview.cards.availableMinor)],
     ["Over budget",currency(overview.cards.overBudgetMinor)],
     ["Budget utilization",utilization===null?"—":utilization+"%"]
    ].map(([k,v],i)=><article key={k} className="cg-fin-voucher-tile"><span aria-hidden="true" className="cg-fin-reference-metric-symbol" data-color={i}>{["▣","◔","▤","▣","⊗","▥"][i]}</span>
      <div><p className="cg-fin-tile-label">{k}</p><strong>{v}</strong></div>
    </article>)}
   </div><details className="cg-fin-voucher-chart"><summary>Budget status and allocations</summary><div className="cg-fin-voucher-tiles">{[["All budgets",String(overview.cards.total)],["Awaiting approval",String(overview.cards.submitted)],["Approved",String(overview.cards.approved)],["Rejected / returned",String(overview.cards.rejected+overview.cards.returned)],["Allocated earmarks",currency(overview.cards.allocatedMinor)]].map(([label,value])=><div key={label} className="cg-fin-voucher-tile"><div><p>{label}</p><strong>{value}</strong></div></div>)}</div></details>
  </div>}
  {selected&&<div className="cg-fin-card"><h3>{selected.name}</h3><p>Project: {selected.projectLabel??"General budget"}</p><p>Period: {selected.start} to {selected.end} · {selected.status}</p></div>}
  <div className="cg-fin-voucher-tiles">
   {(selected?[
    ["Approved ceiling",selected.ceilingMinor],["Allocated (earmarked)",selected.allocatedMinor],
    ["Committed outstanding",selected.committedOutstandingMinor],["Utilized from posted expenses",selected.utilizedMinor],
    ["Available",selected.availableMinor],["Over-budget",selected.overBudgetMinor]
   ]:[]).map(([title,value])=><article className="cg-fin-voucher-tile" key={title}>
    <div><p>{title}</p><strong>{currency(value)}</strong></div></article>)}
  </div>
  {initialRef&&!selected&&!error&&<p role="status">Loading budget details…</p>}
  {initialRef&&!selected&&error&&<button type="button" disabled={busy||!optionsReady} onClick={()=>void open(initialRef)}>Retry details</button>}
  {!dedicatedEditor&&!editorOpen&&<><div className="cg-fin-register-grid"><div className="cg-fin-register-main"><details open className="cg-fin-reference-filter-card"><summary>Advanced Filters</summary><form className="cg-fin-filters" onSubmit={e=>{e.preventDefault();setOffset(0);setAppliedQuery(query.trim());setSelectionFilters({...selectionDraft});}}><label className="cg-fin-field">Search budgets<input type="search" maxLength={80} value={query} onChange={e=>setQuery(e.target.value)}/></label><label className="cg-fin-field">Status<select value={statusFilter} onChange={e=>{setOffset(0);setStatusFilter(e.target.value);}}>{["ALL","DRAFT","SUBMITTED","APPROVED","RETURNED","REJECTED","ARCHIVED","OVER_BUDGET"].map(v=><option key={v} value={v}>{v==="ALL"?"All":v==="OVER_BUDGET"?"Over Budget":v[0]+v.slice(1).toLowerCase()}</option>)}</select></label><label className="cg-fin-field">Financial year<select value={selectionDraft.yearRef} onChange={e=>updateFilter("yearRef",e.target.value)}><option value="">All</option>{years.map(x=><option key={x.yearRef} value={x.yearRef}>{x.name}</option>)}</select></label><label className="cg-fin-field">Branch<select value={selectionDraft.branchRef} onChange={e=>updateFilter("branchRef",e.target.value)}><option value="">All</option>{branches.map(x=><option key={x.branchRef} value={x.branchRef}>{x.name}</option>)}</select></label><label className="cg-fin-field">Project<select value={selectionDraft.projectRef} onChange={e=>updateFilter("projectRef",e.target.value)}><option value="">All</option>{projects.filter(x=>!selectionDraft.branchRef||x.branchRef===selectionDraft.branchRef).map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select></label><label className="cg-fin-field">Department<select value={selectionDraft.departmentRef} onChange={e=>updateFilter("departmentRef",e.target.value)}><option value="">All departments</option>{departments.map(d=><option key={d.ref} value={d.ref}>{d.label}</option>)}</select></label><label className="cg-fin-field">Expense category<select value={selectionDraft.category} onChange={e=>updateFilter("category",e.target.value)}><option value="">All</option>{categories.map(x=><option key={x.code} value={x.code}>{x.name}</option>)}</select></label>{(["min","max"] as const).map(k=><label key={k} className="cg-fin-field">{k==="min"?"Min budget (₹)":"Max budget (₹)"}<input inputMode="decimal" maxLength={15} value={selectionDraft[k]} onChange={e=>updateFilter(k,e.target.value)}/></label>)}<div className="cg-fin-toolbar-actions"><button type="submit" className="primary">Search</button><button type="button" onClick={()=>{setOffset(0);setQuery("");setAppliedQuery("");setStatusFilter("ALL");setSelectionFilters({yearRef:"",branchRef:"",projectRef:"",departmentRef:"",category:"",min:"",max:""});setSelectionDraft({yearRef:"",branchRef:"",projectRef:"",departmentRef:"",category:"",min:"",max:""});}}>Reset</button></div></form></details>
  <div className="cg-fin-toolbar-actions" role="group" aria-label="Budget status">{["ALL","DRAFT","SUBMITTED","APPROVED","RETURNED","REJECTED","ARCHIVED","OVER_BUDGET"].map(v=><button key={v} type="button" aria-current={statusFilter===v?"page":undefined} onClick={()=>{setStatusFilter(v);setOffset(0);}}>{v==="ALL"?"All budgets":v==="OVER_BUDGET"?"Over Budget":v==="SUBMITTED"?"Pending approval":v[0]+v.slice(1).toLowerCase()}</button>)}</div>
  <div className="cg-fin-table-wrap"><div className="cg-fin-toolbar"><h3>Budget Register</h3><button type="button" disabled={listLoading||exporting} onClick={()=>void exportRegister()}>{exporting?"Exporting…":"Export"}</button></div>
   <AdminDataTable label="Budget register" empty={!listLoading&&!budgets.length&&!error} emptyMessage="No budgets match the selected filters."><thead><tr><th>Code</th><th>Project / budget name</th><th>Category</th>
    <th>Department</th><th>Funding note</th><th>Period</th><th>Ceiling</th><th>Utilized</th><th>Committed</th><th>Available</th><th>Utilization</th><th>Status</th><th>Action</th></tr></thead><tbody>
    {!listLoading&&budgets.map(b=><tr key={b.budgetRef}><td><button className="cg-fin-link" type="button" disabled={busy||Boolean(pending)} onClick={()=>{if(dedicatedRoutes)router.push("/admin/finance/budgets/"+encodeURIComponent(b.budgetRef));else void open(b.budgetRef);}}>{b.budgetNumber}</button></td><td><strong>{b.name}</strong><small className="cg-fin-help">{b.projectLabel??"General budget"}</small></td>
     <td>{categories.find(c=>c.code===b.category)?.name??b.category}</td><td>{b.departmentName??"Unmapped"}</td><td>{b.fundingNote??"—"}</td><td>{b.periodStart} to {b.periodEnd}</td>
     <td>{currency(b.ceilingMinor)}</td><td>{b.utilizedMinor==null?"Unavailable":currency(b.utilizedMinor)}</td><td>{b.committedOutstandingMinor==null?"Unavailable":currency(b.committedOutstandingMinor)}</td><td>{b.availableMinor==null?"Unavailable":currency(b.availableMinor)}</td><td>{b.utilizedMinor==null||budgetUtilization(b.utilizedMinor,b.ceilingMinor)===null?"—":budgetUtilization(b.utilizedMinor,b.ceilingMinor)+"%"}</td><td><AdminStatus tone={b.status==="APPROVED"?"success":b.status==="REJECTED"?"danger":b.status==="DRAFT"||b.status==="RETURNED"?"warning":"info"}>{b.status.replaceAll("_"," ")}</AdminStatus></td>
     <td><button type="button" disabled={busy||Boolean(pending)} onClick={()=>{if(dedicatedRoutes)router.push("/admin/finance/budgets/"+encodeURIComponent(b.budgetRef));else void open(b.budgetRef);}}>View</button></td></tr>)}
   </tbody></AdminDataTable>
   {listLoading&&<p role="status">Loading budgets…</p>}
   <AdminTablePagination offset={offset} count={budgets.length} pageSize={40} nextOffset={next} busy={listLoading} onPage={setOffset}/>
  </div></div><aside className="cg-fin-register-side"><article className="cg-fin-voucher-chart"><h4>Quick Actions</h4><div className="cg-fin-reference-quick-panel">{canManage&&<button type="button" className="primary" disabled={busy||Boolean(pending)} onClick={()=>{if(dedicatedRoutes)router.push("/admin/finance/budgets/new");else{setSelected(null);setForm(clean());setStage(0);setEditorOpen(true);}}}>+ New Project Budget</button>}{canRecordExpense&&<button type="button" onClick={()=>router.push("/admin/finance/claims/new")}>Record Expense Claim</button>}<button type="button" disabled={listLoading||exporting} onClick={()=>void exportRegister()}>Export CSV</button></div></article>{overview&&<><article className="cg-fin-voucher-chart"><h4>Budget Summary</h4><dl>{[["Approved ceiling",overview.cards.totalCeilingMinor],["Allocated",overview.cards.allocatedMinor],["Committed",overview.cards.committedOutstandingMinor],["Utilized",overview.cards.utilizedMinor],["Available",overview.cards.availableMinor]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{currency(value)}</dd></div>)}</dl></article><article className="cg-fin-voucher-chart"><h4>Budget Alerts</h4><p>{overview.cards.submitted} awaiting approval</p><p>{currency(overview.cards.overBudgetMinor)} over budget</p><button type="button" onClick={()=>{setStatusFilter("OVER_BUDGET");setOffset(0);}}>View Over-Budget Records</button></article></>}</aside></div>{overview&&<><div className="cg-fin-voucher-charts">   <article className="cg-fin-voucher-chart"><h4>Budget vs Utilization</h4>{utilization!==null?<><progress aria-label="Posted budget utilization" value={Math.min(100,utilization)} max={100}/><p>{currency(overview.cards.utilizedMinor)} utilized of {currency(overview.cards.totalCeilingMinor)} approved</p></>:<p>No valid approved ceiling.</p>}</article>
   <article className="cg-fin-voucher-chart"><h4>Top Projects by Approved Budget</h4>{overview.topProjects?.length?overview.topProjects.map((x,i)=><div key={i}><strong>{x.label}</strong><p>{currency(x.ceilingMinor)} approved · {currency(x.utilizedMinor)} utilized</p></div>):<p>No approved linked project budgets in this selection.</p>}</article>
   <article className="cg-fin-voucher-chart"><h4>Budget by Department</h4>{overview.departmentTotals?.length?overview.departmentTotals.map((x,i)=><div key={i}><strong>{x.label}</strong><p>{currency(x.ceilingMinor)} approved · {currency(x.utilizedMinor)} utilized</p><progress aria-label={x.label+" utilization"} value={Math.max(0,Math.min(100,budgetUtilization(x.utilizedMinor,x.ceilingMinor)??0))} max={100}/></div>):<p>No approved department budgets in this selection.</p>}<p className="cg-fin-help">Based on the current project-to-department mapping; unmapped budgets remain separate.</p></article>
</div>   <p className="cg-fin-help">{overview.explanation} Overview reflects year, branch, project, category and amount filters; search and status refine the register only.</p>
</>}</>}
  {editorOpen&&(canManage||selected)&&<section className="cg-fin-card cg-budget-editor">
   <div className="cg-fin-toolbar"><h3>{selected?selected.budgetNumber:"Create Budget"}</h3>
    {canManage&&<button type="button" disabled={busy||Boolean(pending)}
     onClick={()=>{if(initialRef)router.push("/admin/finance/budgets/new");else{setSelected(null);setForm(clean());setStage(0);setError("");}}}>
     New budget</button>}</div>
   {canManage&&(!selected||["DRAFT","RETURNED"].includes(selected.status))&&<div className="cg-fin-toolbar-actions">
    {["Budget Information","Fund Allocation","Notes","Review & Submit"].map((name,i)=>
     <button type="button" key={name} aria-current={stage===i?"step":undefined}
      onClick={()=>setStage(i)}>{i+1}. {name}</button>)}
   </div>}
   {canManage&&(!selected||["DRAFT","RETURNED"].includes(selected.status))&&<>
    {stage===0&&<div className="cg-fin-form cg-budget-stage" data-stage="0">
     <label className="cg-fin-field">Budget name
      <input maxLength={160} value={form.budgetName} onChange={e=>update("budgetName",e.target.value)}/></label>
     <label className="cg-fin-field">Financial year
      <select value={form.financialYearRef} onChange={e=>update("financialYearRef",e.target.value)}>
       <option value="">Select open financial year</option>
       {years.filter(y=>y.status==="OPEN").map(y=><option key={y.yearRef} value={y.yearRef}>{y.name}</option>)}
      </select></label>
     <label className="cg-fin-field">Branch
      <select value={form.branchRef} onChange={e=>{
       const b=branches.find(v=>v.branchRef===e.target.value);
       setForm(v=>({...v,branchRef:b?.branchRef??"",branchVersion:b?.version??null,projectRef:""}));}}>
       <option value="">Foundation root — no branch</option>
       {branches.map(b=><option key={b.branchRef} value={b.branchRef}>{b.name}</option>)}
      </select></label>
     <label className="cg-fin-field">Project (optional)<select value={form.projectRef} onChange={e=>update("projectRef",e.target.value)}><option value="">No project — general budget</option>{projects.filter(p=>(p.branchRef??"")===form.branchRef).map(p=><option key={p.value} value={p.value}>{p.label}</option>)}{form.projectRef&&!projects.some(p=>p.value===form.projectRef&&(p.branchRef??"")===form.branchRef)&&<option value={form.projectRef} disabled>Previous project unavailable — choose again</option>}</select></label>
     <label className="cg-fin-field">Expense account group
      <select value={form.category} onChange={e=>update("category",e.target.value)}>
       <option value="">Select an existing expense group</option>
       {categories.map(c=><option key={c.code} value={c.code}>{c.name} ({c.code})</option>)}
      </select></label>
     {(["periodStart","periodEnd"] as const).map(k=><label className="cg-fin-field" key={k}>
      {k==="periodStart"?"Period begins":"Period ends"}
      <input type="date" value={form[k]} onChange={e=>update(k,e.target.value)}/></label>)}
    </div>}
    {stage===1&&<div className="cg-fin-form cg-budget-stage" data-stage="1">
     <label className="cg-fin-field">Approved budget ceiling in rupees
      <input inputMode="decimal" value={form.ceiling} onChange={e=>update("ceiling",e.target.value)}/></label>
     <p className="cg-fin-help">Ceiling is the requested authorization amount.
      Allocated, committed and utilized amounts are recorded separately only after protected approval.</p>
     <div className="cg-fin-toolbar"><h4>Budget item breakdown</h4>
      <button type="button" disabled={form.items.length>=30}
       onClick={()=>setForm(v=>({...v,items:[...v.items,{description:"",quantity:"1",unitRate:""}]}))}>Add budget line</button>
     </div>
     {form.items.map((line,i)=><div key={i} className="cg-fin-form cg-budget-item">
      <label className="cg-fin-field">Item description
       <input maxLength={200} value={line.description}
        onChange={e=>setForm(v=>({...v,items:v.items.map((x,j)=>
         j===i?{...x,description:e.target.value}:x)}))}/></label>
      <label className="cg-fin-field">Quantity (up to 3 decimals)
       <input inputMode="decimal" value={line.quantity}
        onChange={e=>setForm(v=>({...v,items:v.items.map((x,j)=>
         j===i?{...x,quantity:e.target.value}:x)}))}/></label>
      <label className="cg-fin-field">Unit rate in INR
       <input inputMode="decimal" value={line.unitRate}
        onChange={e=>setForm(v=>({...v,items:v.items.map((x,j)=>
         j===i?{...x,unitRate:e.target.value}:x)}))}/></label>
      <button type="button" onClick={()=>setForm(v=>({...v,
       items:v.items.filter((_,j)=>j!==i)}))}>Remove line</button>
     </div>)}
     <p className="cg-fin-help">When itemized, the sum of quantity × unit rate
      must equal the approved ceiling. Unrecorded quantities are never inferred.</p>
    </div>}
    {stage===2&&<div className="cg-fin-form cg-budget-stage" data-stage="2">
     <label className="cg-fin-field">Funding note (not proof of received cash)
      <textarea maxLength={250} value={form.fundingNote}
       onChange={e=>update("fundingNote",e.target.value)}/></label>
     <p>Project and donor funding options appear only when their original source modules exist.</p>
    </div>}
    {stage===3&&<div className="cg-fin-card"><h4>Review budget information</h4><p>{form.budgetName} · {categories.find(c=>c.code===form.category)?.name??form.category} · {form.periodStart} to {form.periodEnd}</p>
     <p>Requested ceiling: {form.ceiling} rupees</p>
     <button className="primary" type="button" disabled={busy||Boolean(pending)}
      onClick={save}>Save original budget draft</button>
     {selected?.status==="DRAFT"&&<button type="button" disabled={busy||Boolean(pending)}
      onClick={()=>void execute(selected.budgetRef+"/submit","POST",
       {expectedVersion:selected.version})}>Submit for protected budget approval</button>}
    </div>}
    <div className="cg-fin-form-actions"><button type="button" disabled={busy||Boolean(pending)||stage===0} onClick={()=>setStage(v=>Math.max(0,v-1))}>Previous</button>{stage<3&&<button className="primary" type="button" disabled={busy||Boolean(pending)} onClick={()=>setStage(v=>Math.min(3,v+1))}>Next: {["Budget Information","Fund Allocation","Notes","Review & Submit"][stage+1]}</button>}</div>
   </>}
   {canManage&&selected?.status==="SUBMITTED"&&<button type="button" disabled={busy||Boolean(pending)}
    onClick={()=>void execute(selected.budgetRef+"/reconcile","POST",{})}>
    Confirm original protected reviewer outcome</button>}
   {canManage&&selected?.status==="APPROVED"&&<div className="cg-fin-form">
    <h4>Actual budget movements</h4>
    <label className="cg-fin-field">Movement type
     <select value={eventKind} onChange={e=>setEventKind(e.target.value)}>
      <option value="ALLOCATE">Allocate / earmark amount</option>
      <option value="COMMIT">Record outstanding commitment</option>
      <option value="RELEASE">Release existing commitment</option>
      <option value="UTILIZE">Utilize a posted original expense</option>
     </select></label>
    <label className="cg-fin-field">Amount in rupees
     <input inputMode="decimal" value={eventAmount}
      onChange={e=>setEventAmount(e.target.value)}/></label>
    {eventKind==="UTILIZE"&&<label className="cg-fin-field">
     Real original posted expense voucher
     <select value={expenseRef} onChange={e=>{
      setExpenseRef(e.target.value);
      const line=expenses.find(x=>x.journalRef===e.target.value);
      if(line)setEventAmount(rupees(line.amountMinor));
     }}>
      <option value="">Select one matching posted expense</option>
      {expenses.map(e=><option key={e.journalRef} value={e.journalRef}>
       {e.voucherNumber} · {e.postedDate} · {currency(e.amountMinor)}</option>)}
     </select></label>}
    <button className="primary" type="button" disabled={busy||Boolean(pending)||
      !eventAmount||(eventKind==="UTILIZE"&&!expenseRef)}
     onClick={()=>void execute(selected.budgetRef+"/events","POST",{
      kind:eventKind,amount:eventAmount,
      ...(eventKind==="UTILIZE"?{journalRef:expenseRef}:{})})}>
     Confirm original budget movement</button>
    <p className="cg-fin-help">Utilization requires an actual posted and matching expense voucher.
     Approval and commitments do not transfer bank funds.</p>
   </div>}
   {canManage&&selected?.status==="APPROVED"&&<div className="cg-fin-toolbar-actions">
    <button type="button" disabled={busy||Boolean(pending)}
     onClick={()=>void execute(selected.budgetRef+"/archive","POST",
      {expectedVersion:selected.version})}>Archive approved budget (retain history)</button>
   </div>}
   {selected&&<div className="cg-fin-table-wrap"><h4>Original Finance budget items</h4>
    {selected.items?.length?<table className="cg-fin-table">
     <thead><tr><th>Description</th><th>Quantity</th><th>Unit rate</th><th>Amount</th></tr></thead>
     <tbody>{selected.items.map((line,i)=><tr key={i}><td>{line.description}</td>
      <td>{(BigInt(line.quantityMilli)/1000n).toString()+
       "."+String(BigInt(line.quantityMilli)%1000n).padStart(3,"0")}</td>
      <td>{currency(line.unitRateMinor)}</td><td>{currency(line.totalMinor)}</td></tr>)}</tbody></table>:
     <p>No item breakdown is recorded in this original approved budget.</p>}
   </div>}
   {selected&&<div className="cg-fin-table-wrap"><h4>Immutable budget history</h4>
    <table className="cg-fin-table"><thead><tr><th>Date</th><th>Event</th><th>Amount</th></tr></thead>
     <tbody>{selected.events.map((e,i)=><tr key={i}><td>{e.recordedAt.slice(0,10)}</td>
      <td>{e.kind}</td><td>{currency(e.amountMinor)}</td></tr>)}</tbody></table></div>}
  </section>}
 </section>;
}
