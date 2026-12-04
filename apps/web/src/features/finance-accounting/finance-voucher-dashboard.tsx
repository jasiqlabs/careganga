"use client";
import {useEffect,useState} from "react";
type Counts={total:number;pending:number;approved:number;rejected:number;paid:number;posted:number;draft:number;returned:number;approvedOnly:number;paymentRequested:number;paidOnly:number;totalMinor:string};
export type VoucherDashboardTotals=Counts&{pendingMinor:string;approvedMinor:string;paidMinor:string;lastUpdated?:string|null};
type Month={month:string;count:number;totalMinor:string};
type Category={category:string;count:number;totalMinor:string};
type Dashboard={cards:VoucherDashboardTotals;monthly:Month[];calendarMonthly?:Month[];categories:Category[];periods?:(Counts&{period:string})[];categoryPeriods?:(Category&{period:string})[]};
const validMinor=(v:unknown):v is string=>typeof v==="string"&&/^\d+$/.test(v);
export const formatVoucherAmount=(value:string)=>{
 try{if(!validMinor(value))return "Unavailable";const n=BigInt(value);return "₹"+(n/100n).toLocaleString("en-IN")+"."+(n%100n).toString().padStart(2,"0");}catch{return "Unavailable";}
};
const blank:Counts={total:0,pending:0,approved:0,rejected:0,paid:0,posted:0,draft:0,returned:0,approvedOnly:0,paymentRequested:0,paidOnly:0,totalMinor:"0"};
const countKeys=["total","pending","approved","rejected","paid","posted","draft","returned","approvedOnly","paymentRequested","paidOnly"] as const;
const validCounts=(v:Counts)=>!!v&&countKeys.every(k=>Number.isSafeInteger(v[k])&&v[k]>=0)&&validMinor(v.totalMinor);
const palette=["#f4a443","#35995e","#e34854","#2462e8","#94a3b8","#8c67c9","#199bb4","#166534"];
const compact=(n:number)=>new Intl.NumberFormat("en-IN",{notation:"compact",maximumFractionDigits:1}).format(n);
export function FinanceVoucherDashboard({onRefresh,refreshKey=0,onTotals}:{onRefresh?:()=>void;refreshKey?:number;onTotals?:(value:VoucherDashboardTotals|null)=>void}){
 const [data,setData]=useState<Dashboard|null>(null),[loading,setLoading]=useState(true),[issue,setIssue]=useState(""),[revision,setRevision]=useState(0);
 const [statusPeriod,setStatusPeriod]=useState("month"),[categoryPeriod,setCategoryPeriod]=useState("month"),[trendPeriod,setTrendPeriod]=useState("year");
 useEffect(()=>{
  let live=true;const controller=new AbortController();setLoading(true);setIssue("");
  void(async()=>{try{
   const response=await fetch("/api/finance/vouchers/dashboard",{cache:"no-store",signal:controller.signal});
   if(!response.ok)throw Error("Original voucher totals are unavailable.");
   const raw=await response.json() as Dashboard;
   if(!raw||!validCounts(raw.cards)||!["pendingMinor","approvedMinor","paidMinor"].every(k=>validMinor(raw.cards[k as "pendingMinor"|"approvedMinor"|"paidMinor"]))||!Array.isArray(raw.monthly)||!Array.isArray(raw.categories))throw Error("Voucher totals could not be verified.");
   if(live){setData(raw);onTotals?.(raw.cards);}
  }catch(e){if(live){setData(null);onTotals?.(null);setIssue(e instanceof Error?e.message:"Voucher totals unavailable.");}}
  finally{if(live)setLoading(false);}})();
  return()=>{live=false;controller.abort();};
 },[revision,refreshKey,onTotals]);
 const now=new Date(Date.now()+19800000),year=now.getUTCFullYear(),month=now.toISOString().slice(0,7),previous=new Date(Date.UTC(year,now.getUTCMonth()-1,1)).toISOString().slice(0,7);
 const totals=data?.cards;
 const period=(key:string)=>data?.periods?.find(p=>p.period===key)??blank;
 const cur=period(month),prev=period(previous);
 const st=statusPeriod==="all"?totals:Array.isArray(data?.periods)?period(statusPeriod==="month"?month:previous):undefined;
 const categories=(categoryPeriod==="all"?data?.categories:Array.isArray(data?.categoryPeriods)?data.categoryPeriods.filter(p=>p.period===(categoryPeriod==="month"?month:previous)):undefined)?.filter(c=>validMinor(c.totalMinor))??[];
 const categoryReady=categoryPeriod==="all"||Array.isArray(data?.categoryPeriods);
 const statusSlices=st?[{label:"Pending Approval",count:st.pending,color:palette[0]},{label:"Approved",count:st.approvedOnly,color:palette[1]},{label:"Rejected",count:st.rejected,color:palette[2]},{label:"Payment verified",count:st.paidOnly,color:palette[3]},{label:"Draft",count:st.draft,color:palette[4]},{label:"Returned",count:st.returned,color:palette[5]},{label:"Payment requested",count:st.paymentRequested,color:palette[6]},{label:"Posted",count:st.posted,color:palette[7]}]:[];
 const validStatus=!!st&&validCounts(st)&&statusSlices.reduce((n,s)=>n+s.count,0)===st.total;
 let position=0;const segments=validStatus&&st!.total>0?statusSlices.filter(s=>s.count>0).map(s=>{const start=position;position+=s.count*100/st!.total;return s.color+" "+start+"% "+position+"%";}).join(","):"";
 const categoriesTotal=categories.reduce((n,c)=>n+Number(c.totalMinor),0);
 let catPosition=0;const catStops=categoriesTotal>0?categories.map((c,i)=>{const a=catPosition;catPosition+=Number(c.totalMinor)*100/categoriesTotal;return palette[i%palette.length]+" "+a+"% "+catPosition+"%";}).join(","):"";
 const trendYear=trendPeriod==="previous"?year-1:year;
 const trendReady=Array.isArray(data?.calendarMonthly);
 const trend=Array.from({length:12},(_,i)=>{const key=trendYear+"-"+String(i+1).padStart(2,"0");const m=data?.calendarMonthly?.find(x=>x.month===key);return {month:key,count:m?.count??0,totalMinor:m?.totalMinor??"0"};});
 const maxCount=Math.max(1,...trend.map(m=>m.count)),maxAmount=Math.max(1,...trend.map(m=>Number(m.totalMinor)/100));
 const x=(i:number)=>30+i*270/11,y=(v:number,max:number)=>139-v/max*113;
 const tiles:[string,string,keyof Counts][] = totals?[["Total Vouchers",String(totals.total),"total"],["Pending Approval",String(totals.pending),"pending"],["Approved Vouchers",String(totals.approved),"approved"],["Rejected Vouchers",String(totals.rejected),"rejected"],["Payment Verified",String(totals.paid),"paid"],["Total Amount",formatVoucherAmount(totals.totalMinor),"totalMinor"]]:[];
 const change=(key:keyof Counts)=>{if(!Array.isArray(data?.periods))return "Comparison unavailable";const a=Number(cur[key]),b=Number(prev[key]);if(b===0)return a===0?"0% from last month":"New this month";const n=(a-b)/b*100;return (n>0?"+":"")+n.toFixed(1)+"% from last month";};
 const periodOptions=<><option value="month">This Month</option><option value="previous">Last Month</option><option value="all">All Time</option></>;
 return <section className="cg-fin-voucher-dashboard" aria-label="Voucher financial overview">
 {loading&&!data&&<p role="status">Loading voucher totals…</p>}
 {issue&&<p role="alert">{issue} <button type="button" onClick={()=>{if(onRefresh)onRefresh();else setRevision(n=>n+1);}}>Retry</button></p>}
 {totals&&<>
 <div className="cg-fin-voucher-tiles">{tiles.map(([name,value,key],i)=><article className="cg-fin-voucher-tile" key={key}><span className="cg-fin-tile-symbol" aria-hidden="true">{["▣","◷","✓","×","₹","▤"][i]}</span><div><p className="cg-fin-tile-label">{name}</p><strong>{value}</strong><small className="cg-voucher-period-change">{change(key)}</small></div></article>)}</div>
 <div className="cg-fin-voucher-charts">
 <article className="cg-fin-voucher-chart"><div className="cg-voucher-chart-title"><h4>Voucher Status Overview</h4><select aria-label="Voucher status period" value={statusPeriod} onChange={e=>setStatusPeriod(e.target.value)}>{periodOptions}</select></div>
 {validStatus&&st?<div className="cg-fin-donut-detail"><div className="cg-fin-donut" style={{background:segments?"conic-gradient("+segments+")":"transparent"}}><div><strong>{st.total}</strong><span>Total Vouchers</span></div></div><div className="cg-fin-chart-legend">{statusSlices.filter((s,i)=>i<4||s.count>0).map(s=><p key={s.label}><span style={{color:s.color}} aria-hidden="true">● </span>{s.label}<strong>{s.count} ({st.total?Math.round(100*s.count/st.total):0}%)</strong></p>)}</div></div>:<p>Period breakdown unavailable.</p>}</article>
 <article className="cg-fin-voucher-chart"><div className="cg-voucher-chart-title"><h4>Monthly Voucher Trend</h4><select aria-label="Voucher trend period" value={trendPeriod} onChange={e=>setTrendPeriod(e.target.value)}><option value="year">This Year</option><option value="previous">Last Year</option></select></div>
 {trendReady?<><div className="cg-voucher-trend-legend"><span style={{color:"#2462e8"}}>■ Voucher Count</span><span style={{color:"#35995e"}}>■ Amount (₹)</span></div><svg viewBox="0 0 332 166" width="100%" role="img" aria-label="Monthly voucher count and amount, separate scales">
 {[0,1,2].map(i=>{const v=i/2;return <g key={i}><line x1="30" x2="300" y1={y(v,1)} y2={y(v,1)} stroke="#e7e9ee"/><text x="24" y={y(v,1)+3} textAnchor="end" fontSize="8">{compact(v*maxCount)}</text><text x="305" y={y(v,1)+3} fontSize="8">{compact(v*maxAmount)}</text></g>})}
 {([["count","#2462e8",maxCount],["totalMinor","#35995e",maxAmount]] as const).map(([k,color,max])=><g key={k}><polyline points={trend.map((m,i)=>x(i)+","+y(k==="count"?m.count:Number(m.totalMinor)/100,max)).join(" ")} fill="none" stroke={color} strokeWidth="2"/>{trend.map((m,i)=><circle key={m.month} cx={x(i)} cy={y(k==="count"?m.count:Number(m.totalMinor)/100,max)} r="2.6" fill={color}><title>{m.month+" · "+(k==="count"?m.count:formatVoucherAmount(m.totalMinor))}</title></circle>)}</g>)}
 {trend.map((m,i)=><text key={m.month} x={x(i)} y="154" textAnchor="middle" fontSize="8">{new Date(Date.UTC(trendYear,i,1)).toLocaleDateString("en-IN",{month:"short",timeZone:"UTC"})}</text>)}</svg></>:<p>Calendar-year trend unavailable.</p>}</article>
 <article className="cg-fin-voucher-chart"><div className="cg-voucher-chart-title"><h4>Expense Category Wise</h4><select aria-label="Expense category period" value={categoryPeriod} onChange={e=>setCategoryPeriod(e.target.value)}>{periodOptions}</select></div>{!categoryReady?<p>Period breakdown unavailable.</p>:categoriesTotal>0?<><div className="cg-fin-category-pie" role="img" aria-label="Voucher expense category amounts" style={{background:"conic-gradient("+catStops+")"}}/><div className="cg-fin-chart-legend">{categories.slice(0,8).map((v,i)=><p key={v.category+"-"+i}>{v.category}<strong>{formatVoucherAmount(v.totalMinor)}</strong></p>)}</div></>:<p className="cg-voucher-chart-empty">No vouchers in this period.</p>}</article>
 </div><small className="cg-fin-help">Totals cover all permitted vouchers; period charts use posting dates and current recorded statuses. Approval, payment verification and ledger posting remain distinct.</small>
 </>}
 </section>;
}
