export type CountSourceState="AVAILABLE"|"EMPTY"|"SUPPRESSED";
type CountMetric={key:string;label:string;unit:"COUNT";value:string};
const safeCount=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=0;
function metric(key:string,label:string,value:number):CountMetric{return {key,label,unit:"COUNT",value:String(value)};}
/** Keep the existing roster MIS small-cell suppression, including status cells. */
export function rosterDashboardMetrics(input:Record<string,unknown>,member:boolean):{state:CountSourceState;metrics:CountMetric[]}{
 const keys=member?["active","suspended","expired","cancelled"]:["active","suspended","inactive"];
 const total=input.total,counts=keys.map(k=>input[k]);
 if(!safeCount(total)||!counts.every(safeCount)||counts.reduce((a,b)=>a+b,0)!==total)throw Error("Roster aggregate unavailable");
 if([total,...counts].some(n=>n>0&&n<5))return {state:"SUPPRESSED",metrics:[]};
 return {state:total===0?"EMPTY":"AVAILABLE",metrics:total===0?[]:[metric("total",member?"Total members":"Total volunteers",total)]};
}
/** The beneficiary owner already applies small-group and complement suppression. */
export function beneficiaryDashboardMetrics(input:{state:string;rows:Record<string,unknown>[]}):{state:CountSourceState;metrics:CountMetric[]}{
 if(input.state==="SUPPRESSED"||input.state==="EMPTY")return {state:input.state,metrics:[]};
 if(input.state!=="READY"||input.rows.length!==1)throw Error("Beneficiary aggregate unavailable");
 const row=input.rows[0],keys=["total","male","female","other","children"] as const;
 const counts=keys.map(k=>typeof row[k]==="string"&&/^\d+$/.test(row[k] as string)?Number(row[k]):NaN);
 if(!counts.every(safeCount)||counts[0]===0||counts[1]+counts[2]+counts[3]!==counts[0]||counts[4]>counts[0])throw Error("Beneficiary aggregate unavailable");
 if([...counts,counts[0]-counts[4]].some(n=>n>0&&n<5))return {state:"SUPPRESSED",metrics:[]};
 return {state:"AVAILABLE",metrics:keys.map((key,i)=>metric(key,["Consented beneficiaries","Male","Female","Other or not specified","Children"][i],counts[i]))};
}
export function campaignDashboardMetrics(input:{total:unknown;active:unknown}):{state:CountSourceState;metrics:CountMetric[]}{
 const {total,active}=input;
 if(!safeCount(total)||!safeCount(active)||active>total)throw Error("Campaign aggregate unavailable");
 return {state:total===0?"EMPTY":"AVAILABLE",metrics:total===0?[]:[metric("active","Active campaigns",active)]};
}
