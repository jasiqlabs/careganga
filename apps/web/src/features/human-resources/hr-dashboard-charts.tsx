import type {CSSProperties} from "react";

type Count = {label:string;count:number};
type Month = {month:string;count:number};
type MonthlyAttendance = {recordedWorkingDays:number;presentDays:number;absentDays:number;leaveDays:number;recordedAttendanceRate:number|null};
const palette=["#1762B8","#16A119","#5134A2","#D95432","#D7A526","#0E938B","#6B7280"];
const statusPalette:Record<string,string>={PROBATION:"#1762B8",ACTIVE:"#16A119",PENDING_ACCESS:"#D7A526",ON_HOLD:"#5134A2",EXITED:"#D95432"};
const panel:CSSProperties={background:"var(--cg-surface,#fff)",border:"1px solid var(--cg-border,#E1E5EA)",borderRadius:12,padding:16,minWidth:0};
const muted:CSSProperties={color:"var(--cg-muted,#64748B)",fontSize:12,margin:"4px 0 12px"};
const title:CSSProperties={fontSize:15,fontWeight:700,margin:"0 0 12px"};
const valid=(n:unknown):n is number=>typeof n==="number"&&Number.isFinite(n)&&n>=0;
const format=(n:number)=>n.toLocaleString("en-IN",{maximumFractionDigits:1});

function DonutCard({heading,rows,colors}:{heading:string;rows:Count[];colors?:string[]}){
 const known=rows.every(r=>typeof r.label==="string"&&valid(r.count));
 const total=known?rows.reduce((sum,r)=>sum+r.count,0):0;
 const color=(i:number)=>colors?.[i]??palette[i%palette.length];
 let position=0;
 const segments=total>0?rows.flatMap((r,i)=>{if(!r.count)return [];const start=position;position+=r.count/total*100;return [color(i)+" "+start+"% "+position+"%"]; }):[];
 return <article style={panel} aria-label={heading}>
  <h3 style={title}>{heading}</h3>
  {!known?<p role="status" style={muted}>Chart data unavailable.</p>:!rows.length||!total?<p style={muted}>No recorded employees in your permitted scope.</p>:<div style={{display:"flex",alignItems:"center",gap:18,flexWrap:"wrap"}}>
   <div role="img" aria-label={`${format(total)} employees; ${rows.map(r=>r.label+": "+format(r.count)).join(", ")}`} style={{width:124,height:124,borderRadius:"50%",flexShrink:0,background:"conic-gradient("+segments.join(",")+")",display:"grid",placeItems:"center"}}>
    <div style={{width:88,height:88,borderRadius:"50%",background:"var(--cg-surface,#fff)",display:"grid",placeContent:"center",textAlign:"center"}}><strong style={{fontSize:22}}>{format(total)}</strong><small style={muted}>Total</small></div>
   </div>
   <div style={{display:"grid",gap:10,flex:"1 1 118px",minWidth:0}}>{rows.map((r,i)=><div key={i} style={{display:"grid",gridTemplateColumns:"10px minmax(0,1fr) auto",alignItems:"center",gap:7,fontSize:12}}><span aria-hidden="true" style={{width:8,height:8,borderRadius:"50%",background:color(i)}}/><span style={{overflowWrap:"anywhere"}}>{r.label}</span><strong>{format(r.count)} ({format(100*r.count/total)}%)</strong></div>)}</div>
  </div>}
 </article>;
}

function JoiningTrend({joiners}:{joiners:Month[]}){
 const known=joiners.every(r=>typeof r.month==="string"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(r.month)&&valid(r.count));
 const rows=known?[...joiners].sort((a,b)=>a.month.localeCompare(b.month)):[];
 const max=Math.max(1,...rows.map(r=>r.count));
 const ceiling=Math.max(1,Math.ceil(max/4)*4),left=38,right=358,top=16,bottom=132;
 const x=(i:number)=>rows.length===1?(left+right)/2:left+(right-left)*i/Math.max(1,rows.length-1);
 const y=(n:number)=>bottom-(bottom-top)*n/ceiling;
 const points=rows.map((r,i)=>`${x(i)},${y(r.count)}`).join(" ");
 return <article style={panel} aria-label="Employees Trend">
  <h3 style={title}>Employees Trend</h3><p style={muted}>Joining month of current employees · last six months</p>
  {!known?<p role="status" style={muted}>Chart data unavailable.</p>:!rows.length?<p style={muted}>No employee data available.</p>:<>
   <div style={{display:"flex",justifyContent:"center",alignItems:"center",gap:6,fontSize:11}}><span aria-hidden="true" style={{width:9,height:9,borderRadius:"50%",background:"#16A119"}}/>New employees</div>
   <svg viewBox="0 0 374 160" style={{width:"100%",display:"block"}} role="img" aria-label={rows.map(r=>r.month+": "+format(r.count)+" current employees joined").join("; ")}>
    {[0,1,2,3,4].map(i=><g key={i}><line x1={left} x2={right} y1={y(ceiling*i/4)} y2={y(ceiling*i/4)} stroke="var(--cg-border,#D9DEE7)" strokeWidth="0.8"/><text x={left-6} y={y(ceiling*i/4)+4} textAnchor="end" fontSize="10" fill="var(--cg-muted,#64748B)">{format(ceiling*i/4)}</text></g>)}
    <polyline points={points} fill="none" stroke="#16A119" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"/>
    {rows.map((r,i)=><g key={i}><circle cx={x(i)} cy={y(r.count)} r="3.5" fill="#16A119"><title>{r.month}: {r.count}</title></circle><text x={x(i)} y="149" fontSize="9.5" textAnchor="middle" fill="var(--cg-muted,#64748B)">{r.month.slice(5)}/{r.month.slice(2,4)}</text></g>)}
   </svg>
  </>}
 </article>;
}

/** Presentation only: use original authorized CG-10 summary, never invent historic totals. */
export function HrDashboardCharts({departments,joiners,statuses}:{departments:Count[];joiners:Month[];statuses:Record<string,number>}){
 const entries=Object.entries(statuses);
 return <div aria-label="Employee dashboard charts" style={{gridColumn:"1 / -1",display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,250px),1fr))",gap:12,minWidth:0}}>
  <DonutCard heading="Employees by Department" rows={departments}/>
  <JoiningTrend joiners={joiners}/>
  <DonutCard heading="Employee Status" rows={entries.map(([label,count])=>({label:label.replaceAll("_"," ").toLowerCase(),count}))} colors={entries.map(([k],i)=>statusPalette[k]??palette[i%palette.length])}/>
 </div>;
}
export function HrAttendanceOverview({attendance}:{attendance:MonthlyAttendance}){
 const rate=attendance.recordedAttendanceRate;
 const rateKnown=valid(rate)&&rate<=100;
 const entries=[{label:"Recorded working days",value:attendance.recordedWorkingDays,color:"#5134A2"},{label:"Present days",value:attendance.presentDays,color:"#16A119"},{label:"Absent days",value:attendance.absentDays,color:"#D95432"},{label:"Leave days",value:attendance.leaveDays,color:"#1762B8"}];
 return <article style={panel} aria-label="Attendance Overview">
  <h3 style={title}>Attendance Overview</h3><p style={muted}>This month · recorded working days only; unrecorded days excluded.</p>
  <div style={{display:"flex",gap:18,flexWrap:"wrap",alignItems:"center"}}><div style={{display:"grid",gap:12,flex:"1 1 120px"}}>{entries.map(r=><div key={r.label} style={{display:"grid",gridTemplateColumns:"30px minmax(0,1fr)",alignItems:"center",gap:9}}><span aria-hidden="true" style={{width:30,height:30,borderRadius:8,background:r.color+"18",color:r.color,display:"grid",placeItems:"center"}}>●</span><div><small style={{color:"var(--cg-muted,#64748B)"}}>{r.label}</small><strong style={{display:"block"}}>{valid(r.value)?format(r.value):"—"}</strong></div></div>)}</div>
  <div role="img" aria-label={rateKnown?`Recorded attendance rate ${format(rate)} percent`:"Recorded attendance rate unavailable"} style={{width:124,height:124,borderRadius:"50%",flexShrink:0,display:"grid",placeItems:"center",background:rateKnown?`conic-gradient(#16A119 ${rate}%, #E4E8E3 0%)`:"#E4E8E3"}}><div style={{width:100,height:100,borderRadius:"50%",background:"var(--cg-surface,#fff)",display:"grid",placeContent:"center",textAlign:"center"}}><small>Attendance rate</small><strong style={{fontSize:20}}>{rateKnown?format(rate)+"%":"—"}</strong></div></div></div>
 </article>;
}
