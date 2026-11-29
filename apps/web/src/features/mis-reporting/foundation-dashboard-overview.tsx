import type { CSSProperties } from "react";
import {ApprovalRouteOverview} from "../registration-approvals/approval-route-overview";

type Metric = { key:string; label:string; unit:string; value:string };
type Trend = { state:string; windowLabel:string; points:{month:string;incomeMinor:string;expenseMinor:string}[] };
export type DashboardSource = {sourceKey:string;state:string;metrics:Metric[];trend?:Trend};
type PublicVisibility = {login?:{visible?:boolean};memberJoin?:{visible?:boolean};volunteerJoin?:{visible?:boolean}} | null;
const panel:CSSProperties={background:"var(--cg-surface,#fff)",border:"1px solid var(--cg-border,#e1e5ea)",borderRadius:12,padding:14,minWidth:0};
const grid=(min:number):CSSProperties=>({display:"grid",gridTemplateColumns:`repeat(auto-fit,minmax(min(100%,${min}px),1fr))`,gap:12,minWidth:0});
const muted:CSSProperties={fontSize:12,color:"var(--cg-muted,#64748b)",margin:"5px 0"};
const title:CSSProperties={fontSize:15,margin:"0 0 12px",fontWeight:700};
const integer=(v:unknown,signed=false):bigint|null=>typeof v==="string"&&(signed?/^-?\d+$/:/^\d+$/).test(v)?BigInt(v):null;
const numberLabel=(n:bigint)=>n.toLocaleString("en-IN");
const money=(n:bigint)=>{const a=n<0n?-n:n;return (n<0n?"−":"")+"₹"+(a/100n).toLocaleString("en-IN")+"."+(a%100n).toString().padStart(2,"0");};
const get=(s:DashboardSource|undefined,key:string,unit:string,byLabel=false)=>s?.state==="AVAILABLE"?integer(s.metrics.find(m=>(byLabel?m.label:m.key)===key&&m.unit===unit)?.value,unit==="INR_MINOR"):null;
const colors=["#16a34a","#0284c7","#f97316","#eab308","#ef4444"];
function ProjectChart({source}:{source:DashboardSource}){
 const total=get(source,"Projects · Total","COUNT",true);
 const rows=["Completed","Active","Planned or draft","On hold","Cancelled"].map((label,i)=>({label,color:colors[i],value:get(source,"Projects · "+label,"COUNT",true)}));
 const complete=total!==null&&total>0n&&rows.every(r=>r.value!==null)&&rows.reduce((a,r)=>a+(r.value??0n),0n)===total;
 let start=0;
 const pct=(n:bigint)=>total&&total>0n?Number(n*10000n/total)/100:0;
 const segments=complete?rows.filter(r=>r.value!>0n).map(r=>{const from=start;start+=pct(r.value!);return `${r.color} ${from}% ${start}%`;}):[];
 return <article style={{...panel,flex:"1 1 230px"}}><h3 style={title}>Project Overview</h3>{complete?<div style={{display:"flex",alignItems:"center",gap:14,flexWrap:"wrap"}}><div role="img" aria-label={`Projects: ${numberLabel(total!)}; ${rows.map(r=>r.label+": "+numberLabel(r.value!)).join(", ")}`} style={{width:118,height:118,flexShrink:0,borderRadius:"50%",background:`conic-gradient(${segments.join(",")})`,display:"grid",placeItems:"center"}}><div style={{width:79,height:79,borderRadius:"50%",background:"var(--cg-surface,#fff)",display:"grid",placeContent:"center",textAlign:"center"}}><strong>{numberLabel(total!)}</strong><small>Total Projects</small></div></div><div style={{flex:"1 1 100px",display:"grid",gap:8,minWidth:0}}>{rows.map(r=><div key={r.label} style={{display:"flex",justifyContent:"space-between",gap:8,fontSize:12}}><span><span aria-hidden="true" style={{color:r.color}}>● </span>{r.label}</span><strong>{numberLabel(r.value!)} <small style={{fontWeight:400,color:"var(--cg-muted,#64748b)"}}>({pct(r.value!).toFixed(1)}%)</small></strong></div>)}</div></div>:<p role="status" style={muted}>Project status distribution is not available for this permitted scope.</p>}</article>;
}
function FinanceChart({source}:{source:DashboardSource}){
 const metrics=[{key:"income",label:"Income",color:"#15803d"},{key:"expense",label:"Expenses",color:"#dc2626"},{key:"surplus",label:"Net Balance",color:"#2563eb"}];
 const income=get(source,"income","INR_MINOR"),expense=get(source,"expense","INR_MINOR");
 const ratio=income!==null&&income>0n&&expense!==null&&expense>=0n?Number(expense*1000n/income)/10:null;
 const points=source.state==="AVAILABLE"&&source.trend?.state==="AVAILABLE"&&Array.isArray(source.trend.points)?source.trend.points:[];
 const valid=points.length>0&&points.every(p=>/^\d{4}-(0[1-9]|1[0-2])$/.test(p.month)&&integer(p.incomeMinor,true)!==null&&integer(p.expenseMinor,true)!==null);
 const all=valid?points.flatMap(p=>[integer(p.incomeMinor,true)!,integer(p.expenseMinor,true)!]):[];
 const low=all.reduce((a,b)=>a<b?a:b,0n),high=all.reduce((a,b)=>a>b?a:b,0n),range=high-low||1n;
 const x=(i:number)=>26+ (points.length===1?132:264*i/Math.max(1,points.length-1));
 const y=(n:bigint)=>110-Number((n-low)*9000n/range)/100;
 return <article style={{...panel,flex:"1.35 1 290px"}}><h3 style={title}>Financial Overview</h3><p style={muted}>Posted journals · permitted scope</p><div style={grid(85)}>{metrics.map(m=>{const v=get(source,m.key,"INR_MINOR");return <div key={m.key} style={{border:"1px solid var(--cg-border,#e1e5ea)",borderRadius:7,padding:8,minWidth:0}}><small>{m.label}</small><strong style={{display:"block",color:m.color,fontSize:12,overflowWrap:"anywhere"}}>{v===null?"—":money(v)}</strong></div>})}</div><p style={muted}>Expense / income: {ratio!==null&&Number.isFinite(ratio)?ratio.toLocaleString("en-IN",{maximumFractionDigits:1})+"%":"—"}</p>{valid?<><p style={muted}>{source.trend!.windowLabel} · <span style={{color:"#15803d"}}>● Income</span> <span style={{color:"#dc2626"}}>● Expenses</span></p><svg viewBox="0 0 316 132" role="img" aria-label="Posted income and expenses by month" style={{width:"100%",display:"block"}}><line x1="26" x2="290" y1={y(0n)} y2={y(0n)} stroke="#cbd5e1"/>{(["incomeMinor","expenseMinor"] as const).map((key,i)=><g key={key}><polyline points={points.map((p,j)=>`${x(j)},${y(integer(p[key],true)!)}`).join(" ")} stroke={i?"#dc2626":"#15803d"} fill="none" strokeWidth="2"/>{points.map((p,j)=><circle key={j} cx={x(j)} cy={y(integer(p[key],true)!)} r="2.6" fill={i?"#dc2626":"#15803d"}><title>{p.month}: {money(integer(p[key],true)!)}</title></circle>)}</g>)}{points.map((p,j)=><text key={j} x={x(j)} y="126" textAnchor="middle" fontSize="9" fill="#64748b">{p.month.slice(5)}/{p.month.slice(2,4)}</text>)}</svg></>:<p style={muted}>Monthly finance trend unavailable or empty.</p>}</article>;
}
function BeneficiaryChart({source}:{source:DashboardSource}){
 const total=get(source,"total","COUNT");
 const rows=[{label:"Male",key:"male",color:"#2563eb"},{label:"Female",key:"female",color:"#ec4899"},{label:"Other / not specified",key:"other",color:"#8b5cf6"}].map(r=>({...r,value:get(source,r.key,"COUNT")}));
 const children=get(source,"children","COUNT");
 const valid=total!==null&&total>0n&&rows.every(r=>r.value!==null)&&rows.reduce((a,r)=>a+(r.value??0n),0n)===total&&children!==null&&children<=total;
 let start=0;
 const percent=(n:bigint)=>total&&total>0n?Number(n*10000n/total)/100:0;
 const wedges=valid?rows.filter(r=>r.value!>0n).map(r=>{const from=start;start+=percent(r.value!);return `${r.color} ${from}% ${start}%`;}):[];
 return <article style={{...panel,flex:"1 1 220px"}}><h3 style={title}>Beneficiary Overview</h3>{valid?<><div style={{display:"flex",alignItems:"center",gap:12,flexWrap:"wrap"}}><div role="img" aria-label={`Beneficiaries: ${numberLabel(total!)}; ${rows.map(r=>r.label+": "+numberLabel(r.value!)).join(", ")}`} style={{width:112,height:112,borderRadius:"50%",background:`conic-gradient(${wedges.join(",")})`,display:"grid",placeItems:"center",flexShrink:0}}><div style={{width:76,height:76,borderRadius:"50%",background:"var(--cg-surface,#fff)",display:"grid",placeContent:"center",textAlign:"center"}}><strong>{numberLabel(total!)}</strong><small>Beneficiaries</small></div></div><div style={{flex:"1 1 100px",minWidth:0,display:"grid",gap:7}}>{rows.map(r=><div key={r.key} style={{display:"flex",justifyContent:"space-between",gap:6,fontSize:12}}><span><span aria-hidden="true" style={{color:r.color}}>● </span>{r.label}</span><strong>{numberLabel(r.value!)}</strong></div>)}</div></div><p style={muted}>Children: {numberLabel(children!)} ({percent(children!).toFixed(1)}%) · overlaps gender groups.</p></>:<p role="status" style={muted}>{source.state==="SUPPRESSED"?"Small groups hidden to protect privacy.":source.state==="EMPTY"?"No eligible beneficiary records.":"Beneficiary distribution unavailable."}</p>}</article>;
}
function DonationsChart({source}:{source:DashboardSource}){
 const total=get(source,"net","INR_MINOR");
 const general=get(source,"generalNet","INR_MINOR"),campaign=get(source,"campaignNet","INR_MINOR");
 const valid=total!==null&&total>0n&&general!==null&&campaign!==null&&general>=0n&&campaign>=0n&&general+campaign===total;
 const percentage=valid?Number(general!*10000n/total!)/100:0;
 return <article style={{...panel,flex:"1 1 230px"}}><h3 style={title}>Donations Overview</h3>{valid?<><div style={{display:"flex",gap:12,alignItems:"center",flexWrap:"wrap"}}><div role="img" aria-label={`Verified net donations: General ${money(general!)}; Campaign-linked ${money(campaign!)}`} style={{width:112,height:112,flexShrink:0,borderRadius:"50%",background:`conic-gradient(#2563eb ${percentage}%, #0d9488 0%)`,display:"grid",placeItems:"center"}}><div style={{width:78,height:78,borderRadius:"50%",background:"var(--cg-surface,#fff)",display:"grid",placeContent:"center",textAlign:"center",padding:5,boxSizing:"border-box"}}><strong title={money(total!)} style={{fontSize:11,overflowWrap:"anywhere"}}>{money(total!)}</strong><small style={{fontSize:9}}>Net donations</small></div></div><div style={{flex:"1 1 100px",minWidth:0,display:"grid",gap:9,fontSize:12}}>{[{label:"General",value:general!,color:"#2563eb"},{label:"Campaign-linked",value:campaign!,color:"#0d9488"}].map(r=><div key={r.label}><span><span aria-hidden="true" style={{color:r.color}}>● </span>{r.label}</span><strong style={{display:"block",overflowWrap:"anywhere"}}>{money(r.value)}</strong></div>)}</div></div><p style={muted}>Verified net receipts by campaign association.</p></>:<p role="status" style={muted}>Verified donation breakdown unavailable or empty.</p>}{[{label:"Verified posted donations",key:"received"},{label:"Pending donations",key:"pending"}].map(m=>{const v=get(source,m.key,"COUNT");return <div key={m.key} style={{display:"flex",justifyContent:"space-between",gap:8,padding:"7px 0",borderBottom:"1px solid var(--cg-border,#e1e5ea)",fontSize:12}}><span>{m.label}</span><strong>{v===null?"—":numberLabel(v)}</strong></div>})}</article>;
}
export function FoundationDashboardOverview({sources}:{sources:DashboardSource[]}){
 const find=(key:string)=>sources.find(s=>s.sourceKey===key);
 const operations=find("CG05_PROJECT_OPERATIONS");
 const project=operations?.state==="AVAILABLE"&&operations.metrics.some(m=>m.label==="Projects · Total")?operations:undefined,finance=find("CG09_POSTED_FINANCE"),donations=find("CG07_DONATION_RECONCILIATION"),health=find("CG15_APPOINTMENT_STATES");
 const members=find("CG04_MEMBERSHIP_ROSTER"),volunteers=find("CG04_VOLUNTEER_ROSTER"),beneficiaries=find("CG06_BENEFICIARY_SUMMARY"),campaigns=find("CG07_CAMPAIGN_SUMMARY");
 const count=(source:DashboardSource|undefined,key:string)=>source?.state==="EMPTY"?0n:get(source,key,"COUNT");
 const cards=[{source:members,label:"Total Members",value:count(members,"total"),color:"#2563eb",symbol:"♙",format:numberLabel},{source:volunteers,label:"Total Volunteers",value:count(volunteers,"total"),color:"#16a34a",symbol:"♧",format:numberLabel},{source:project,label:"Total Projects",value:get(project,"Projects · Total","COUNT",true),color:"#763ae4",symbol:"▤",format:numberLabel},{source:beneficiaries,label:"Total Beneficiaries",value:count(beneficiaries,"total"),color:"#0891b2",symbol:"♡",format:numberLabel},{source:donations,label:"Verified Net Donations",value:get(donations,"net","INR_MINOR"),color:"#087e82",symbol:"₹",format:money},{source:health,label:"Healthcare Appointments",value:get(health,"bookings","COUNT"),color:"#07899e",symbol:"✚",format:numberLabel},{source:campaigns,label:"Active Campaigns",value:count(campaigns,"active"),color:"#ea580c",symbol:"⚑",format:numberLabel}].filter(c=>c.source);
 return <section aria-label="Operational dashboard overview" style={{display:"grid",gap:12,minWidth:0}}>{cards.length>0&&<div style={grid(148)}>{cards.map(c=><article key={c.label} style={{...panel,display:"flex",alignItems:"center",gap:8,padding:10}}><span aria-hidden="true" style={{width:32,height:32,flexShrink:0,borderRadius:"50%",display:"grid",placeItems:"center",background:c.color,color:"white",fontSize:20}}>{c.symbol}</span><div style={{minWidth:0}}><small style={muted}>{c.label}</small><strong style={{display:"block",fontSize:17,overflowWrap:"anywhere"}}>{c.value===null?"—":c.format(c.value)}</strong><small style={muted}>{c.value===null?"Not available":"Verified source"}</small></div></article>)}</div>}
 <div style={{display:"flex",flexWrap:"wrap",gap:12,minWidth:0}}>{finance&&<FinanceChart source={finance}/>} {project&&<ProjectChart source={project}/>} {beneficiaries&&<BeneficiaryChart source={beneficiaries}/>} {donations&&<DonationsChart source={donations}/>}</div>
 </section>;
}
export function FoundationDashboardVisibility({navigation,canManage}:{navigation:PublicVisibility;canManage:boolean}){
 const rows=[{label:"Frontend Login Button",value:navigation?.login?.visible,desc:"Member profile and login in the website header."},{label:"Member Join & Registration",value:navigation?.memberJoin?.visible,desc:"Become a Member in the public Join menu."},{label:"Volunteer Join & Registration",value:navigation?.volunteerJoin?.visible,desc:"Become a Volunteer in the public Join menu."}];
 return <section aria-label="Frontend Website Visibility Controls" style={{...panel,marginBlock:16}}><header style={{display:"flex",alignItems:"start",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}><div><h2 style={{...title,marginBottom:4}}>Frontend Website Visibility Controls <span style={{fontSize:10,color:"#15803d",background:"#dcfce7",borderRadius:12,padding:"3px 7px"}}>Published status</span></h2><p style={muted}>Current published visibility. Changes require the existing Home draft, approval and publication.</p></div><a href="/" target="_blank" rel="noopener noreferrer">Preview Website ↗</a></header><div style={grid(180)}>{rows.map(r=><article key={r.label} style={{...panel,padding:12}}><h3 style={{fontSize:13,margin:"0 0 6px"}}>{r.label}</h3><p style={muted}>{r.desc}</p><strong style={{fontSize:12,color:r.value===true?"#15803d":"var(--cg-muted,#64748b)"}}>{r.value===true?"● Visible":r.value===false?"Hidden":"Status unavailable"}</strong></article>)}</div>{canManage&&<p style={{marginBottom:0}}><a href="/admin/website#website-visibility-controls">Edit visibility controls in Home draft</a></p>}</section>;
}
export function FoundationDashboardQuickActions({actions}:{actions:readonly string[]}){
 const has=(key:string)=>actions.includes(key);
 const canApprovals=has("approvals.view")||has("approvals.propose");
 const links=[
  {label:"Members",href:"/admin/membership?view=members",symbol:"♙",visible:has("membership.members.view")||has("membership.documents.issue")||["membership.applications.review","approvals.review","documents.files.view"].every(has)},
  {label:"Registration & Approval",href:"/admin/approvals",symbol:"✓",visible:canApprovals},
  {label:"Projects",href:"/admin/projects",symbol:"▤",visible:has("projects.view")},
  {label:"Donations",href:"/admin/donations",symbol:"₹",visible:has("finance.reports.view")||has("finance.journals.post")},
  {label:"Field Visits",href:"/admin/field-visits",symbol:"◎",visible:has("projects.visits.view")},
  {label:"Volunteers",href:"/admin/volunteers",symbol:"♧",visible:has("volunteers.view")||["volunteers.applications.review","approvals.review","documents.files.view"].every(has)},
  {label:"Create Campaign",href:"/admin/campaigns?view=create",symbol:"+",visible:has("campaigns.view")&&has("campaigns.manage")},
  {label:"Generate Report",href:"/admin/mis",symbol:"▥",visible:has("mis.reports.view")},
  {label:"Reports & MIS",href:"/admin/mis",symbol:"▥",visible:has("mis.dashboard.view")&&!has("mis.reports.view")},
  {label:"System Backup",href:"/admin/backup-recovery",symbol:"▤",visible:has("platform.recovery.view")},
  {label:"Notices & Notifications",href:"/admin/communications",symbol:"♧",visible:has("communications.notifications.view")||has("communications.notices.manage")||has("communications.delivery.view")},
  {label:"Roles & Permissions",href:"/admin/roles",symbol:"⚿",visible:has("roles.view")},
  {label:"Users Management",href:"/admin/accounts",symbol:"♙",visible:has("accounts.view")||(has("accounts.create")&&has("roles.assign"))},
  {label:"Audit Logs",href:"/admin/audit",symbol:"▤",visible:has("platform.audit.view")},
  {label:"My Account",href:"/admin",symbol:"○",visible:true}
 ].filter(x=>x.visible);
 return <section aria-label="Dashboard actions" style={{display:"flex",flexWrap:"wrap",gap:12,alignItems:"stretch",marginBlock:16}}>{canApprovals&&<article style={{...panel,flex:"3 1 360px"}}><h2 style={title}>Approval Workflow &amp; Hierarchy Flow</h2><ApprovalRouteOverview/><p style={muted}>Authority and pending requests depend on your current scope.</p><a href="/admin/approvals">Open Registration &amp; Approval</a></article>}<article style={{...panel,flex:"1 1 280px"}}><h2 style={title}>Quick Actions</h2><div style={{...grid(76),gap:6}}>{links.map((x,i)=><a key={x.href} href={x.href} style={{display:"grid",placeItems:"center",alignContent:"center",gap:4,padding:7,minHeight:64,border:"1px solid var(--cg-border,#e1e5ea)",borderRadius:8,textDecoration:"none",textAlign:"center",fontSize:12,minWidth:0,overflowWrap:"anywhere",color:"var(--cg-text,#172033)"}}><span aria-hidden="true" style={{fontSize:19,color:["#2563eb","#059669","#7c3aed","#c27803"][i%4]}}>{x.symbol}</span>{x.label}</a>)}</div></article></section>;
}
