import {ForbiddenException,Injectable} from "@nestjs/common";
import type {PoolClient} from "pg";
import type {VerifiedFoundationActor} from "../../cg-01-identity-access/public-api";
import {FoundationStructureIdentityFacade} from "../../cg-01-identity-access/application/foundation-structure-identity.facade";
import {ProjectsService} from "./projects.service";
import {ProjectTasksService} from "./project-tasks.service";
import {ProjectActivitiesService} from "./project-activities.service";
import {FieldVisitsService} from "./field-visits.service";
import {invalid,ref} from "../domain/project-input";

type Recent={source:string;title:string;status:string;action:string;at:string};
type Metrics={label:string;value:number|string}[];
type Section={source:string;metrics:Metrics;recent:Recent[]};
const csv=(v:unknown)=>{let s=String(v??"").replace(/[\u0000-\u001f\u007f]/g," ");if(/^\s*[=+\-@]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
function metrics(counts:Record<string,unknown>,labels:Record<string,string>):Metrics{return Object.entries(labels).map(([key,label])=>{const value=counts[key];if(typeof value!=="number"||!Number.isSafeInteger(value)||value<0)throw Error("Operational metric unavailable");return {label,value};});}
function recent(source:string,rows:Record<string,unknown>[]):Recent[]{return rows.map(r=>({source,title:String(r.title??r.project??r.code??""),status:String(r.status??""),action:String(r.action??r.kind??""),at:new Date(String(r.at)).toISOString()}));}

@Injectable()
export class OperationsSummaryService{
 constructor(private readonly projects:ProjectsService,private readonly tasks:ProjectTasksService,private readonly activities:ProjectActivitiesService,private readonly visits:FieldVisitsService,private readonly identity:FoundationStructureIdentityFacade){}
 private async allowed(tx:PoolClient,a:VerifiedFoundationActor,key:string,exporting:boolean){
  try{await this.identity.assertCurrent(tx,a,key+".view");if(exporting)await this.identity.assertCurrent(tx,a,key+".export");return true;}catch(e){if(e instanceof ForbiddenException)return false;throw e;}
 }
 /** Individual project report: a single scoped database snapshot using the original owner projections. */
 async projectReport(token:string,id:string){
  const projectRef=ref(id);
  return this.projects.run(token,"projects.export",async(tx,a)=>{
   const p=await this.projects.detailInTx(tx,a,projectRef);
   const asOf=(await tx.query<{at:Date}>("SELECT transaction_timestamp() AS at")).rows[0].at.toISOString();
   const rows:unknown[][]=[["Report","Snapshot",asOf],["Project","Code",p.code],["Project","Name",p.title],["Project","Category",p.category],["Project","Status",p.status],["Project","Priority",p.priority],["Project","Manager",p.owner],["Project","Branch",p.branch??"Foundation-wide"],["Project","Department / Committee",p.department??"General"],["Project","Location",p.location],["Project","State",p.state],["Project","District",p.district],["Project","Block",p.block],["Project","Planned start",p.plannedStart],["Project","Planned end",p.plannedEnd],["Project","Funding source",p.fundingSource],["Project","Planned budget (minor units)",p.plannedBudgetMinor],["Project","Summary",p.summary],["Project","Description",p.description],["Project","Objectives",p.objectives],["Project","Expected outcomes",p.expectedOutcomes]];
   const restricted:string[]=[];
   const append=(source:string,m:Metrics)=>{for(const item of m)rows.push([source,item.label,item.value]);};
   if(await this.allowed(tx,a,"projects.tasks",true)){
    const r=await this.tasks.listInTx(tx,a,{projectRef},false,false,projectRef,true);
    if(!("counts" in r)||!r.counts)throw Error("Task projection unavailable");
    append("Tasks",metrics(r.counts,{total:"Total",completed:"Completed",inProgress:"In progress",overdue:"Overdue",upcoming:"Upcoming",cancelled:"Cancelled"}));
    rows.push(["Tasks","Measured progress percent",p.progressPercent??"Not measured"]);
    const roster=(await tx.query<{kind:string;count:number}>("SELECT kind,count(*)::int AS count FROM project_roster WHERE root_realm_id=$1 AND project_id=$2 AND project_branch_ref IS NOT DISTINCT FROM $3::uuid AND ended_at IS NULL GROUP BY kind",[a.realmId,projectRef,p.branchRef])).rows;
    for(const kind of ["ACCOUNT","EMPLOYEE","VOLUNTEER"])rows.push(["Project roster",kind+" open assignments",roster.find(x=>x.kind===kind)?.count??0]);
   }else restricted.push("Tasks and roster");
   if(await this.allowed(tx,a,"projects.activities",true)){
    const r=await this.activities.listInTx(tx,a,{projectRef},false,false,true);
    if(!("counts" in r)||!r.counts)throw Error("Activity projection unavailable");
    append("Activities",metrics(r.counts,{total:"Total",completed:"Completed",ongoing:"Ongoing",upcoming:"Upcoming",cancelled:"Cancelled"}));
   }else restricted.push("Activities");
   if(await this.allowed(tx,a,"projects.visits",true)){
    const r=await this.visits.listInTx(tx,a,{projectRef},false,true);
    if(!("counts" in r)||!r.counts)throw Error("Visit projection unavailable");
    rows.push(["Field visits","Total",r.total]);for(const v of r.counts)rows.push(["Field visits",v.status,v.count]);
   }else restricted.push("Field visits");
   if(await this.allowed(tx,a,"finance.reports",false)&&await this.allowed(tx,a,"finance.budgets",false)){
    rows.push(["Finance","Budget linkage",p.finance.status]);
    if(p.finance.status==="LINKED")rows.push(["Finance","Approved ceiling (minor units)",p.finance.ceilingMinor],["Finance","Allocated (minor units)",p.finance.allocatedMinor],["Finance","Utilised (minor units)",p.finance.utilizedMinor]);
   }else restricted.push("Finance");
   for(const e of p.history)rows.push(["Recent project history",e.action,e.at+" · "+e.actor+" · "+e.status]);
   rows.push(["Report","History scope","Latest 50 project lifecycle events; operational counts use current authorized records"]);
   // Never infer private beneficiary records or document access from an unrelated permission.
   rows.push(["Report","Beneficiaries and documents","See the original linked modules for their separately permissioned records"]);
   for(const source of restricted)rows.push(["Restricted",source,"Not included"]);
   await this.projects.auditExport(tx,a,"PROJECTS",false,rows.length,{projectRef,kind:"INDIVIDUAL_REPORT",restricted});
   return {csv:[["Section","Item","Value"],...rows].map(r=>r.map(csv).join(",")).join("\r\n"),rows:rows.length,restricted};
  },true);
 }
 async read(token:string,scope:unknown,exporting=false){
  if(scope!==undefined&&scope!=="MINE"&&scope!=="PERMITTED")throw invalid();
  const mine=scope==="MINE";
  return this.projects.run(token,exporting?"projects.operations.export":"projects.operations.view",async(tx,a)=>{
   if(exporting)await this.identity.assertCurrent(tx,a,"projects.operations.view");
   const asOf=(await tx.query<{at:Date}>("SELECT transaction_timestamp() AS at")).rows[0].at.toISOString();
   const sections:Section[]=[],restricted:string[]=[];
   let finance:unknown=null;
   if(await this.allowed(tx,a,"projects",exporting)){
    const r=await this.projects.listInTx(tx,a,{},mine,false,true);
    if(!("counts" in r)||!r.counts||!r.recent)throw Error("Project projection unavailable");
    sections.push({source:"Projects",metrics:metrics(r.counts,{total:"Total",active:"Active",hold:"On hold",completed:"Completed",cancelled:"Cancelled",planned:"Planned or draft"}),recent:recent("Projects",r.recent)});
    finance=r.finance;
   }else restricted.push("Projects");
   if(await this.allowed(tx,a,"projects.tasks",exporting)){
    const r=await this.tasks.listInTx(tx,a,{},mine,false,undefined,true);
    if(!("counts" in r)||!r.counts||!r.recent)throw Error("Task projection unavailable");
    sections.push({source:"Tasks",metrics:metrics(r.counts,{total:"Total",completed:"Completed",inProgress:"In progress",overdue:"Overdue",upcoming:"Upcoming",cancelled:"Cancelled"}),recent:recent("Tasks",r.recent)});
   }else restricted.push("Tasks");
   if(await this.allowed(tx,a,"projects.activities",exporting)){
    const r=await this.activities.listInTx(tx,a,{},mine,false,true);
    if(!("counts" in r)||!r.counts||!r.recent)throw Error("Activity projection unavailable");
    sections.push({source:"Activities",metrics:metrics(r.counts,{total:"Total",completed:"Completed",ongoing:"Ongoing",upcoming:"Upcoming",cancelled:"Cancelled"}),recent:recent("Activities",r.recent)});
   }else restricted.push("Activities");
   if(await this.allowed(tx,a,"projects.visits",exporting)){
    const r=await this.visits.listInTx(tx,a,mine?{tab:"MY"}:{},false,true);
    if(!("counts" in r)||!r.counts||!r.recent)throw Error("Visit projection unavailable");
    const counts={COMPLETED:0,PENDING_APPROVAL:0,REJECTED:0,IN_PROGRESS:0,PENDING_PROOF:0,RETURNED:0,CANCELLED:0,...Object.fromEntries(r.counts.map(v=>[v.status,v.count]))};
    sections.push({source:"Field visits",metrics:[{label:"Total",value:Number(r.total)},...metrics(counts,{COMPLETED:"Completed",PENDING_APPROVAL:"Pending approval",REJECTED:"Rejected",IN_PROGRESS:"In progress / checked in",PENDING_PROOF:"Pending proof",RETURNED:"Returned",CANCELLED:"Cancelled"})],recent:recent("Field visits",r.recent)});
   }else restricted.push("Field visits");
   if(!sections.length)throw new ForbiddenException({code:"CG05_SCOPE_DENIED",message:"Your current permissions do not allow access to operational reports."});
   if(exporting){
    const rows=sections.flatMap(s=>s.metrics.map(m=>[asOf,mine?"MINE":"PERMITTED",s.source,m.label,m.value]));
    await this.projects.auditExport(tx,a,"OPERATIONS",mine,rows.length,{scope:mine?"MINE":"PERMITTED",sources:sections.map(s=>s.source)});
    return {csv:[["Snapshot","Scope","Source","Metric","Value"],...rows].map(r=>r.map(csv).join(",")).join("\r\n"),rows:rows.length,restricted};
   }
   return {asOf,scope:mine?"MINE":"PERMITTED",sections:sections.map(({source,metrics})=>({source,metrics})),restricted,finance,recent:sections.flatMap(s=>s.recent).sort((x,y)=>y.at.localeCompare(x.at)).slice(0,16)};
  },true);
 }
}
