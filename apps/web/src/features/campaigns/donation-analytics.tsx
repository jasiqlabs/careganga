"use client";
import styles from "./campaigns-reference-ui.module.css";
type Analytics={topCampaigns:{label:string;netMinor:string}[];paymentMethods:{method:string;requestedMinor:string}[]};
type Month={month:string;grossMinor:string;refundMinor:string;netMinor:string};
const valid=(n:string)=>/^-?\d{1,30}$/.test(n);
const palette=["#3679ed","#10b981","#f59e0b","#8b5cf6","#64748b","#ef4444"];
function ratio(value:bigint,total:bigint){return total>0n?Number(value*10000n/total)/100:0;}
export function DonationAnalytics({analytics,trend,verified,format}:{analytics:Analytics|null;trend:Month[];verified:boolean;format:(minor:string)=>string}){
 const top=analytics?.topCampaigns.filter(x=>valid(x.netMinor)&&BigInt(x.netMinor)>=0n)??[];
 const methods=analytics?.paymentMethods.filter(x=>valid(x.requestedMinor)&&BigInt(x.requestedMinor)>=0n)??[];
 const total=methods.reduce((sum,x)=>sum+BigInt(x.requestedMinor),0n);
 let cursor=0;const stops=methods.map((x,i)=>{const start=cursor;cursor+=ratio(BigInt(x.requestedMinor),total);return palette[i%palette.length]+" "+start+"% "+(i===methods.length-1?100:cursor)+"%";});
 const months=trend.filter(x=>/^\d{4}-\d{2}$/.test(x.month)&&valid(x.netMinor));
 const values=months.map(x=>Number(BigInt(x.netMinor)));const lo=Math.min(0,...values),hi=Math.max(0,...values);const span=hi-lo||1;
 const points=values.map((v,i)=>[(i+.5)*280/Math.max(1,values.length)+10,100-(v-lo)/span*85]);
 return <div className={styles.analyticsGrid}>
  <section className={styles.sideCard}><h3>Top Campaigns by Donations</h3>{!analytics?<p>Verified report unavailable.</p>:!top.length?<p>No verified donations in this scope.</p>:top.map((x,i)=><div key={x.label+"-"+i} className={styles.analyticsBar}><div><span>{x.label}</span><strong>{format(x.netMinor)}</strong></div><progress max={100} value={ratio(BigInt(x.netMinor),BigInt(top[0].netMinor))} aria-label={x.label+" relative net contributions"}/></div>)}<p>Verified net after confirmed refunds.</p></section>
  <section className={styles.sideCard}><h3>Payment Method Distribution</h3>{!analytics?<p>Report unavailable.</p>:!methods.length?<p>No donation requests in this scope.</p>:<><div className={styles.overviewDonut} style={{background:total>0n?`conic-gradient(${stops.join(",")})`:"#e5e7eb"}}><span>Requested<strong>{format(total.toString())}</strong></span></div><div className={styles.legend}>{methods.map((x,i)=><div key={x.method}><span><i style={{background:palette[i%palette.length]}}/>{x.method==="ONLINE"?"Razorpay":x.method==="NOT_SELECTED"?"Not selected":x.method}</span><strong>{format(x.requestedMinor)} ({ratio(BigInt(x.requestedMinor),total).toFixed(1)}%)</strong></div>)}</div></>}<p>Requested amounts, not verified income.</p></section>
  <section className={styles.sideCard}><h3>Monthly Trend (Last 12 Months)</h3>{!verified?<p>Verified trend unavailable.</p>:!months.length?<p>No verified posting activity in the last 12 months.</p>:<><svg viewBox="0 0 300 122" role="img" aria-label="Monthly verified net contributions" className={styles.trendChart}><line x1="10" x2="290" y1={100-(0-lo)/span*85} y2={100-(0-lo)/span*85} stroke="#cbd5e1"/><polyline fill="none" stroke="#3679ed" strokeWidth="2" points={points.map(p=>p.join(",")).join(" ")}/>{points.map(([x,y],i)=><g key={months[i].month}><circle cx={x} cy={y} r="3" fill="#3679ed"><title>{months[i].month}: {format(months[i].netMinor)}</title></circle><text x={x} y="116" textAnchor="middle" fontSize="8" fill="#64748b">{months[i].month.slice(5)}</text></g>)}</svg><details><summary>View monthly amounts</summary>{months.map(x=><p key={x.month}>{x.month}: {format(x.netMinor)}</p>)}</details></>}<p>Original CG09 verified posting and refund activity.</p></section>
 </div>;
}
