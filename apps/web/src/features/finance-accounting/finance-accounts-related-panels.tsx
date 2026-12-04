"use client";
import {useEffect,useState} from "react";
import {payrollDashboardPanel} from "../../../../../packages/api-contracts/src/finance-payroll-preview";
type Panel={title:string;fields:{label:string;value:string}[];links:{label:string;href:string}[];note?:string;failed?:boolean};
export type AccountRelatedAccess={voucher:boolean;invoice:boolean;claims:boolean;budget:boolean;payroll:boolean;reports:boolean};
const money=(v:string)=>{const n=BigInt(v),a=n<0n?-n:n;return (n<0n?"−":"")+"₹"+(a/100n).toLocaleString("en-IN")+"."+(a%100n).toString().padStart(2,"0");};
const value=(v:unknown,amount=false)=>{if(typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&!amount)return String(v);if(typeof v==="string"&&/^-?\d+$/.test(v))return amount?money(v):v;throw Error("Source unavailable");};
async function read(path:string,signal:AbortSignal){const r=await fetch(path,{cache:"no-store",signal});if(!r.ok)throw Error("Source unavailable");return r.json();}
export function FinanceAccountsRelatedPanels({access,year,branch,revision,canPost,canManageVouchers,onJournal,onBank}:{access:AccountRelatedAccess;year:string;branch:string;revision:number;canPost:boolean;canManageVouchers:boolean;onJournal:()=>void;onBank:()=>void}){
 const [panels,setPanels]=useState<Panel[]>([]);
 const [loading,setLoading]=useState(true);
 const {voucher,invoice,claims,budget,payroll,reports}=access;
 useEffect(()=>{let live=true;const ctrl=new AbortController(),signal=ctrl.signal;setLoading(true);setPanels([]);
  const params=new URLSearchParams();if(year)params.set("yearRef",year);if(branch)params.set("branchRef",branch);
  const payrollParams=new URLSearchParams(branch?{branchRef:branch}:{});
  const safely=async(title:string,links:Panel["links"],fn:()=>Promise<Panel["fields"]>,note?:string):Promise<Panel>=>{try{return {title,links,fields:await fn(),note};}catch{return {title,links,fields:[],failed:true,note};}};
  const tasks:Promise<Panel>[]=[];
  if(voucher||invoice||claims)tasks.push((async()=>{
   const sources:[string,string,string][]=[...(voucher?[["Vouchers","/api/finance/vouchers/dashboard","pending"],["Payments to release","/api/finance/vouchers/dashboard","paymentRequested"]] as [string,string,string][]:[]),...(invoice?[["Invoices","/api/finance/invoices/dashboard","pending"]] as [string,string,string][]:[]),...(claims?[["Expense claims","/api/finance/claims/dashboard","pending"]] as [string,string,string][]:[])];
   const requests=new Map<string,Promise<unknown>>();for(const [,path] of sources)if(!requests.has(path))requests.set(path,read(path,signal));
   const fields=await Promise.all(sources.map(async([label,path,key])=>{try{const raw=await requests.get(path) as {cards?:Record<string,unknown>};return {label,value:value(raw.cards?.[key])};}catch{return {label,value:"Unavailable"};}}));
   return {title:"Pending Approvals",fields,links:[...(voucher?[{label:"Vouchers",href:"/admin/finance/vouchers"}]:[]),...(invoice?[{label:"Invoices",href:"/admin/finance/invoices"}]:[]),...(claims?[{label:"Expenses",href:"/admin/finance/claims"}]:[])],note:"Current owner queues, not ledger period totals."};
  })());
  if(payroll)tasks.push(safely("Salary Summary",[{label:"Manage Payroll",href:"/admin/payroll"}],async()=>payrollDashboardPanel(await read("/api/payroll/runs/dashboard?"+payrollParams,signal),money).fields,"Current payroll month."));
  if(budget)tasks.push(safely("Budget vs Actual",[{label:"View Budgets",href:"/admin/finance/budgets"}],async()=>{const d=await read("/api/finance/budgets/dashboard?"+params,signal);return [["Approved ceiling","totalCeilingMinor"],["Utilized","utilizedMinor"],["Outstanding commitments","committedOutstandingMinor"]].map(([label,key])=>({label,value:value(d.cards?.[key],true)}));}));
  if(reports)tasks.push(safely("Ledger Summary",[{label:"Open Ledger",href:"/admin/finance/reports?view=general-ledger"}],async()=>{const d=await read("/api/finance/reports/general-ledger?"+params,signal);return [["Posted lines","lineCount"],["Journals","journalCount"],["Today (IST)","todayCount"]].map(([label,key])=>({label,value:value(d.totals?.[key])}));}));
  void Promise.all(tasks).then(p=>{if(live){setPanels(p);setLoading(false);}});return()=>{live=false;ctrl.abort();};
 },[voucher,invoice,claims,budget,payroll,reports,year,branch,revision]);
 return <><div className="cg-accounts-related">{loading&&<p role="status">Loading connected finance summaries…</p>}{panels.map(p=><article className="cg-fin-rail-card" key={p.title}><h2>{p.title}</h2>{p.failed?<p>Source unavailable.</p>:p.fields.map(f=><div className="cg-fd-field-row" key={f.label}><span>{f.label}</span><strong>{f.value}</strong></div>)}{p.note&&<small>{p.note}</small>}{p.links.map(l=><a className="cg-fd-bottom-link" key={l.href} href={l.href}>{l.label}</a>)}</article>)}{reports&&<article className="cg-fin-rail-card"><h2>Reports Center</h2><a className="cg-fd-bottom-link" href="/admin/finance/reports?view=general-ledger">Transaction Ledger</a><a className="cg-fd-bottom-link" href="/admin/finance/reports">Financial Reports</a>{voucher&&<a className="cg-fd-bottom-link" href="/admin/finance/vouchers">Vouchers & Approvals</a>}{payroll&&<a className="cg-fd-bottom-link" href="/admin/payroll">Payroll Register</a>}</article>}</div>
 <article className="cg-fin-rail-card"><h2>Quick Actions</h2><div className="cg-accounts-quick-actions">{canPost&&<button type="button" onClick={onJournal}>Add Ledger Entry</button>}{voucher&&canManageVouchers&&<a href="/admin/finance/vouchers/new">Create Voucher</a>}{payroll&&<a href="/admin/payroll">Payroll</a>}<button type="button" onClick={onBank}>Cash & Bank Accounts</button>{reports&&<a href="/admin/finance/reports">Financial Reports</a>}</div></article></>;
}
