import {BadRequestException,ForbiddenException,Injectable,NotFoundException} from "@nestjs/common";
import {createHash} from "node:crypto";
import type {PoolClient} from "pg";
import type {VerifiedFoundationActor} from "../../cg-01-identity-access/public-api";
import {FoundationStructureIdentityFacade} from "../../cg-01-identity-access/application/foundation-structure-identity.facade";
import {BranchSourceFacade} from "../../cg-02-foundation-structure/application/branch-source.facade";
import {currentVolunteerPredicate,requireCurrentVolunteer} from "../../cg-04-membership-volunteers/application/current-volunteer-source";
import {currentTaskEmployee,taskEmployeeFrom} from "../../cg-10-human-resources/application/hr-project-task-source";
import {ProjectsService} from "./projects.service";
import {choice,clean,date,invalid,optionalRef,ref,stale} from "../domain/project-input";
import {activityInputError,activityKinds,activityStatuses,activityTransition,parseActivityCreate,parseActivityEdit,parseActivityStatus,type ActivityStatus} from "../domain/activity-input";
type Actor=VerifiedFoundationActor;
type ActivityRow={id:string;project_id:string|null;branch_ref:string|null;owner_account_ref:string|null;owner_volunteer_ref:string|null;kind:"ACTIVITY"|"EVENT";status:ActivityStatus;version:number;scheduled_start:Date;scheduled_end:Date};
type Project={id:string;branch_ref:string|null;owner_account_ref:string;status:string;planned_start:string|null;planned_end:string|null};
type Work=ReturnType<typeof parseActivityCreate>|ReturnType<typeof parseActivityEdit>;
const hash=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const closed=(s:string)=>s==="COMPLETED"||s==="CANCELLED";
const csv=(v:unknown)=>{let x=String(v??"").replace(/[\u0000-\u001f\u007f]/g," ");if(/^\s*[=+\-@]/.test(x))x="'"+x;return '"'+x.replaceAll('"','""')+'"';};
const grant=(a:string,k:string)=>`EXISTS(SELECT 1 FROM account_role ar JOIN role r ON r.id=ar.role_id AND r.realm_id=ar.realm_id AND r.active WHERE ar.account_id=${a}.id AND ar.realm_id=${a}.realm_id AND ar.revoked_at IS NULL AND (r.is_protected OR EXISTS(SELECT 1 FROM role_grant g WHERE g.role_id=r.id AND g.capability_key='${k}')))`;
const eligible=(a:string)=>`${a}.status='ACTIVE' AND ${grant(a,"projects.activities.view")} AND (${grant(a,"projects.activities.progress")} OR ${grant(a,"projects.activities.manage")})`;
const effectiveBranch="CASE WHEN x.project_id IS NULL THEN x.branch_ref ELSE p.branch_ref END";
const joins=` FROM project_activity x LEFT JOIN project p ON p.root_realm_id=x.root_realm_id AND p.id=x.project_id
 LEFT JOIN branch b ON b.root_realm_id=x.root_realm_id AND b.id=(${effectiveBranch})
 LEFT JOIN account a ON a.realm_id=x.root_realm_id AND a.id=x.owner_account_ref
 LEFT JOIN geography_area st ON st.root_realm_id=x.root_realm_id AND st.id=x.state_ref
 LEFT JOIN geography_area dt ON dt.root_realm_id=x.root_realm_id AND dt.id=x.district_ref LEFT JOIN geography_area bl ON bl.root_realm_id=x.root_realm_id AND bl.id=x.block_ref`;
const ownerCurrent=`(a.id IS NOT NULL AND ${eligible("a")} AND x.branch_ref IS NOT DISTINCT FROM (${effectiveBranch})
 AND ((x.owner_volunteer_ref IS NOT NULL AND NOT EXISTS(SELECT 1 FROM hr_employee hv WHERE hv.root_realm_id=x.root_realm_id AND hv.account_ref=a.id) AND EXISTS(SELECT 1 FROM volunteer v WHERE v.root_realm_id=x.root_realm_id AND v.id=x.owner_volunteer_ref AND ${currentVolunteerPredicate("v","a.id","x.branch_ref")})) OR (x.owner_volunteer_ref IS NULL AND ((NOT EXISTS(SELECT 1 FROM hr_employee h0 WHERE h0.root_realm_id=x.root_realm_id AND h0.account_ref=a.id)
 AND (x.branch_ref IS NULL OR b.manager_account_ref=a.id OR p.owner_account_ref=a.id OR ${grant("a","foundation.branches.admin")}))
 OR EXISTS(SELECT 1 FROM ${taskEmployeeFrom} WHERE e.root_realm_id=x.root_realm_id AND e.account_ref=a.id AND (x.branch_ref IS NULL OR h.branch_ref=x.branch_ref) AND ${currentTaskEmployee})))))`;
const select=`x.id AS ref,x.activity_code AS code,x.project_id AS "projectRef",p.title AS project,x.kind,x.title,x.category,x.activity_type AS "activityType",x.description,x.program_label AS program,x.branch_ref AS "branchRef",b.name AS branch,x.state_ref AS "stateRef",st.display_name AS state,x.district_ref AS "districtRef",dt.display_name AS district,x.block_ref AS "blockRef",bl.display_name AS block,x.beneficiary_target AS "beneficiaryTarget",x.beneficiaries_reached AS "beneficiariesReached",x.venue_label AS venue,COALESCE(a.display_name,'Unassigned (Open Roster)') AS owner,COALESCE(x.owner_account_ref::text,'') AS "ownerRef",x.owner_volunteer_ref AS "volunteerRef",CASE WHEN x.owner_account_ref IS NULL THEN 'UNASSIGNED' WHEN x.owner_volunteer_ref IS NOT NULL THEN 'VOLUNTEER' ELSE 'STAFF' END AS "ownerKind",x.scheduled_start AS "scheduledStart",x.scheduled_end AS "scheduledEnd",x.actual_start AS "actualStart",x.actual_end AS "actualEnd",x.outcome,x.status,x.version,x.updated_at AS "updatedAt",(${ownerCurrent}) AS "ownerCurrent",x.branch_ref IS DISTINCT FROM (${effectiveBranch}) AS "scopeChanged"`;
@Injectable()
export class ProjectActivitiesService{
 constructor(private readonly projects:ProjectsService,private readonly identity:FoundationStructureIdentityFacade,private readonly branches:BranchSourceFacade){}
 private async has(tx:PoolClient,a:Actor,key:string){try{await this.identity.assertCurrent(tx,a,key);return true;}catch(e){if(e instanceof ForbiddenException)return false;throw e;}}
 private async parent(tx:PoolClient,a:Actor,key:string|null){
  if(!key)return null;
  const p=(await tx.query<Project>("SELECT id,branch_ref,owner_account_ref,status,planned_start::text,planned_end::text FROM project WHERE root_realm_id=$1 AND id=$2 FOR SHARE",[a.realmId,key])).rows[0];
  if(!p)throw new NotFoundException("Project unavailable");
  return p;
 }
 private async validOwner(tx:PoolClient,a:Actor,owner:string,branch:string|null,p:Project|null,volunteer:string|null=null){
  await this.identity.eligibleOfficeholder(tx,a,owner);
  if(!(await tx.query(`SELECT 1 FROM account aa WHERE aa.realm_id=$1 AND aa.id=$2 AND ${eligible("aa")}`,[a.realmId,owner])).rowCount)throw new ForbiddenException("Choose an eligible current activity owner");
  if(volunteer){await requireCurrentVolunteer(tx,a.realmId,volunteer,branch,owner);if((await tx.query("SELECT 1 FROM hr_employee WHERE root_realm_id=$1 AND account_ref=$2",[a.realmId,owner])).rowCount)throw new ForbiddenException("Choose the original employee assignment.");return;}
  const employee=await tx.query<{id:string}>("SELECT id FROM hr_employee WHERE root_realm_id=$1 AND account_ref=$2 FOR SHARE",[a.realmId,owner]);
  if(employee.rowCount){
   const e=await tx.query(`SELECT e.id FROM ${taskEmployeeFrom} WHERE e.root_realm_id=$1 AND e.id=$2 AND ($3::uuid IS NULL OR h.branch_ref=$3) AND ${currentTaskEmployee} FOR SHARE OF e,h,b`,[a.realmId,employee.rows[0].id,branch]);
   if(e.rows.length!==1)throw new ForbiddenException("Choose a current employee in the activity branch");
  }else if(branch){
   const q=await tx.query(`SELECT 1 FROM branch br JOIN account aa ON aa.realm_id=br.root_realm_id AND aa.id=$3 WHERE br.root_realm_id=$1 AND br.id=$2 AND br.status='ACTIVE' AND (br.manager_account_ref=aa.id OR aa.id=$4::uuid OR ${grant("aa","foundation.branches.admin")}) FOR SHARE OF br`,[a.realmId,branch,owner,p?.owner_account_ref??null]);
   if(!q.rowCount)throw new ForbiddenException("Choose a current branch operator");
  }
 }
 private async validate(tx:PoolClient,a:Actor,v:Work,previous?:ActivityRow){
  const p=await this.parent(tx,a,v.project).catch(e=>{if(e instanceof NotFoundException)throw activityInputError("projectRef","CG05_ACTIVITY_PROJECT_INVALID");throw e;});
  if(p&&(p.branch_ref!==v.branch||closed(p.status)))throw activityInputError("projectRef","CG05_ACTIVITY_PROJECT_INVALID");
  try{await this.branches.projectBranch(tx,a,v.branch);}catch(e){if(e instanceof ForbiddenException||e instanceof BadRequestException||e instanceof NotFoundException)throw activityInputError("branchRef","CG05_ACTIVITY_BRANCH_INVALID");throw e;}
  try{await this.branches.beneficiaryBlock(tx,a,v.state,v.district,v.block??null);}catch(e){if(e instanceof ForbiddenException||e instanceof BadRequestException||e instanceof NotFoundException)throw activityInputError("districtRef","CG05_ACTIVITY_GEOGRAPHY_INVALID");throw e;}
  if(p&&!(await tx.query("SELECT 1 WHERE ($1::date IS NULL OR ($3::timestamptz AT TIME ZONE 'Asia/Kolkata')::date >= $1) AND ($2::date IS NULL OR ($4::timestamptz AT TIME ZONE 'Asia/Kolkata')::date <= $2)",[p.planned_start,p.planned_end,v.start,v.end])).rowCount)throw activityInputError("scheduledEnd","CG05_ACTIVITY_PROJECT_DATES");
  try{
   const ownerKind="ownerKind" in v?v.ownerKind:undefined;
   let owner=v.owner,volunteer=ownerKind==="VOLUNTEER"&&"volunteer" in v?v.volunteer??null:null;
   if(ownerKind===undefined&&previous?.owner_volunteer_ref&&owner===previous.owner_account_ref)volunteer=previous.owner_volunteer_ref;
   if(volunteer)owner=(await requireCurrentVolunteer(tx,a.realmId,volunteer,v.branch,owner??undefined)).account_ref;
   if(owner)await this.validOwner(tx,a,owner,v.branch,p,volunteer);
   return {owner,volunteer};
  }catch(e){if(e instanceof ForbiddenException||e instanceof BadRequestException||e instanceof NotFoundException)throw activityInputError("ownerRef","CG05_ACTIVITY_OWNER_INVALID");throw e;}
 }
 private async get(tx:PoolClient,a:Actor,key:string,write=false){
  const x=(await tx.query<ActivityRow>("SELECT * FROM project_activity WHERE root_realm_id=$1 AND id=$2 "+(write?"FOR UPDATE":"FOR SHARE"),[a.realmId,ref(key)])).rows[0];
  if(!x)throw new NotFoundException("Activity unavailable");
  const p=await this.parent(tx,a,x.project_id),branch=p?p.branch_ref:x.branch_ref,scope=await this.branches.projectBranchScope(tx,a);
  const scoped=branch?scope.branches.some(b=>b.value===branch):scope.all;
  let owner=false;
  if(x.owner_account_ref===a.accountId&&branch===x.branch_ref){try{await this.validOwner(tx,a,a.accountId,branch,p,x.owner_volunteer_ref);owner=true;}catch(e){if(!(e instanceof ForbiddenException))throw e;}}
  if(!scoped&&!owner)throw new NotFoundException("Activity unavailable");
  const canManage=scoped&&!closed(x.status)&&await this.has(tx,a,"projects.activities.manage");
  const currentScope=branch===x.branch_ref&&(!p||!closed(p.status));
  const canProgress=x.owner_account_ref!==null&&!closed(x.status)&&currentScope&&(canManage||owner&&await this.has(tx,a,"projects.activities.progress"));
  const canAttachEvidence=x.status!=="CANCELLED"&&branch===x.branch_ref&&(scoped&&await this.has(tx,a,"projects.activities.manage")||owner&&await this.has(tx,a,"projects.activities.progress"));
  const canReleaseEvent=x.owner_account_ref!==null&&x.kind==="EVENT"&&["SCHEDULED","ONGOING","COMPLETED"].includes(x.status)&&p?.status!=="CANCELLED"&&branch===x.branch_ref&&scoped&&await this.has(tx,a,"projects.activities.manage");
  return {x,p,branch,canManage,canProgress,canAttachEvidence,canReleaseEvent,scopeChanged:branch!==x.branch_ref};
 }
 /** CG19 reads/writes are authorized against the original current activity, not caller-supplied branch or file identity. */
 async guardEvidence(tx:PoolClient,a:Actor,key:string,expected:number|null,write:boolean){
  await this.identity.assertCurrent(tx,a,"projects.activities.view");
  const {x,scopeChanged,canAttachEvidence}=await this.get(tx,a,key,write);
  if(scopeChanged||expected!==null&&x.version!==expected)throw stale();
  if(write&&!canAttachEvidence)throw new ForbiddenException("Current activity evidence permission required");
  return {id:x.id,version:x.version};
 }
 /** Public release is a distinct coordinator operation, even after completion. */
 async guardPublicEvent(tx:PoolClient,a:Actor,key:string,expected:number|null,write:boolean){
  await this.identity.assertCurrent(tx,a,"projects.activities.view");
  const {x,p,branch,scopeChanged}=await this.get(tx,a,key,write);
  if(x.kind!=="EVENT"||!x.owner_account_ref||scopeChanged||expected!==null&&x.version!==expected)throw stale();
  if(write){
   await this.identity.assertCurrent(tx,a,"projects.activities.manage");
   await this.branches.projectBranch(tx,a,branch);
  }
  if(branch!==null&&!(await tx.query("SELECT 1 FROM branch WHERE root_realm_id=$1 AND id=$2 AND status='ACTIVE' FOR SHARE",[a.realmId,branch])).rowCount)throw stale();
  if(p?.status==="CANCELLED")throw stale();
  return {id:x.id,version:x.version,status:x.status};
 }
 private async replay(tx:PoolClient,a:Actor,key:string,digest:string,action:string,target?:string){
  await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",[a.realmId+":CG05:ACTIVITY:"+key]);
  const e=(await tx.query<{activity_id:string;actor_ref:string;payload_digest:string;action:string;result_version:number}>("SELECT activity_id,actor_ref,payload_digest,action,result_version FROM project_activity_event WHERE root_realm_id=$1 AND event_key=$2",[a.realmId,key])).rows[0];
  if(!e)return null;
  if(e.actor_ref!==a.accountId||e.payload_digest!==digest||e.action!==action||target&&e.activity_id!==target)throw stale();
  await this.get(tx,a,e.activity_id);
  return {ref:e.activity_id,version:e.result_version,replayed:true};
 }
 private async record(tx:PoolClient,a:Actor,x:ActivityRow,key:string,digest:string,action:string,prior:ActivityStatus|null,reason=""){
  await tx.query("INSERT INTO project_activity_event(root_realm_id,activity_id,event_key,payload_digest,action,actor_ref,owner_account_ref,prior_status,resulting_status,result_version,reason,owner_volunteer_ref) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)",[a.realmId,x.id,key,digest,action,a.accountId,x.owner_account_ref,prior,x.status,x.version,reason,x.owner_volunteer_ref]);
  return {ref:x.id,version:x.version,replayed:false};
 }
 async create(token:string,raw:unknown){
  const v=parseActivityCreate(raw),digest=hash(v);
  return this.projects.run(token,"projects.activities.manage",async(tx,a)=>{
   await this.identity.assertCurrent(tx,a,"projects.activities.view");
   const old=await this.replay(tx,a,v.key,digest,"CREATE");if(old)return old;const assignment=await this.validate(tx,a,v);
   const x=(await tx.query<ActivityRow>("INSERT INTO project_activity(root_realm_id,project_id,kind,title,category,activity_type,description,program_label,branch_ref,state_ref,district_ref,venue_label,owner_account_ref,scheduled_start,scheduled_end,status,created_by,block_ref,beneficiary_target,owner_volunteer_ref) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16, $17,$18,$19,$20) RETURNING *",[a.realmId,v.project,v.kind,v.title,v.category,v.activityType,v.description,v.program,v.branch,v.state,v.district,v.venue,assignment.owner,v.start,v.end,v.status,a.accountId,v.block??null,v.beneficiaryTarget??null,assignment.volunteer])).rows[0];
   return this.record(tx,a,x,v.key,digest,"CREATE",null);
  });
 }
 async edit(token:string,key:string,raw:unknown){
  const target=ref(key),v=parseActivityEdit(raw),digest=hash([target,v]);
  return this.projects.run(token,"projects.activities.manage",async(tx,a)=>{
   await this.identity.assertCurrent(tx,a,"projects.activities.view");const old=await this.replay(tx,a,v.key,digest,"EDIT",target);if(old)return old;
   const {x,canManage}=await this.get(tx,a,target,true);
   if(!canManage)throw new ForbiddenException("Activity editing unavailable");
   if(x.version!==v.expected)throw stale();
   const assignment=await this.validate(tx,a,v,x);
   if(x.status==="ONGOING"&&(v.project!==x.project_id||v.kind!==x.kind||assignment.owner!==x.owner_account_ref||assignment.volunteer!==x.owner_volunteer_ref))throw stale();
   const next=(await tx.query<ActivityRow>("UPDATE project_activity SET project_id=$3,kind=$4,title=$5,category=$6,activity_type=$7,description=$8,program_label=$9,branch_ref=$10,state_ref=$11,district_ref=$12,venue_label=$13,owner_account_ref=$14,scheduled_start=$15,scheduled_end=$16,block_ref=CASE WHEN $18::boolean THEN $19::uuid WHEN state_ref IS DISTINCT FROM $11::uuid OR district_ref IS DISTINCT FROM $12::uuid THEN NULL ELSE block_ref END,beneficiary_target=CASE WHEN $20::boolean THEN $21::int ELSE beneficiary_target END,owner_volunteer_ref=$22,version=version+1,updated_at=now() WHERE root_realm_id=$1 AND id=$2 AND version=$17 RETURNING *",[a.realmId,target,v.project,v.kind,v.title,v.category,v.activityType,v.description,v.program,v.branch,v.state,v.district,v.venue,assignment.owner,v.start,v.end,v.expected,v.block!==undefined,v.block??null,v.beneficiaryTarget!==undefined,v.beneficiaryTarget??null,assignment.volunteer])).rows[0];
   if(!next)throw stale();return this.record(tx,a,next,v.key,digest,"EDIT",x.status);
  });
 }
 async status(token:string,key:string,raw:unknown){
  const target=ref(key),v=parseActivityStatus(raw),digest=hash([target,v]);
  return this.projects.run(token,"projects.activities.view",async(tx,a)=>{
   if(!await this.has(tx,a,"projects.activities.manage")&&!await this.has(tx,a,"projects.activities.progress"))throw new ForbiddenException("Activity update unavailable");
   const old=await this.replay(tx,a,v.key,digest,"STATUS",target);if(old)return old;
   const {x,p,branch,canManage,canProgress}=await this.get(tx,a,target,true);
   if(v.status==="SCHEDULED"||v.status==="CANCELLED"){if(!canManage)throw new ForbiddenException("Coordinator permission required");}
   else if(!canProgress)throw new ForbiddenException("Current activity progress unavailable");
   if(x.version!==v.expected||!activityTransition(x.status,v.status)||branch!==x.branch_ref)throw stale();
   if(v.status!=="CANCELLED"){if(p&&closed(p.status))throw stale();if(x.owner_account_ref)await this.validOwner(tx,a,x.owner_account_ref,branch,p,x.owner_volunteer_ref);else if(v.status!=="SCHEDULED")throw stale();}
   const next=(await tx.query<ActivityRow>("UPDATE project_activity SET status=$3,actual_start=CASE WHEN $3='ONGOING' THEN now() ELSE actual_start END,actual_end=CASE WHEN $3='COMPLETED' THEN now() ELSE NULL END,outcome=CASE WHEN $3='COMPLETED' THEN $4 ELSE outcome END,beneficiaries_reached=CASE WHEN $3='COMPLETED' AND $6::boolean THEN $7::int ELSE beneficiaries_reached END,version=version+1,updated_at=now() WHERE root_realm_id=$1 AND id=$2 AND version=$5 RETURNING *",[a.realmId,target,v.status,v.outcome,v.expected,v.beneficiariesReached!==undefined,v.beneficiariesReached??null])).rows[0];
   if(!next)throw stale();return this.record(tx,a,next,v.key,digest,"STATUS",x.status,v.reason);
  });
 }
 async detail(token:string,key:string){
  return this.projects.run(token,"projects.activities.view",async(tx,a)=>{
   const {x,canManage,canProgress,canAttachEvidence,canReleaseEvent}=await this.get(tx,a,key);
   const row=(await tx.query("SELECT "+select+joins+" WHERE x.root_realm_id=$1 AND x.id=$2",[a.realmId,x.id])).rows[0];
   const history=(await tx.query("SELECT e.action,e.prior_status AS \"priorStatus\",e.resulting_status AS status,e.reason,e.occurred_at AS at,actor.display_name AS actor,COALESCE(owner.display_name,'Unassigned (Open Roster)') AS owner FROM project_activity_event e JOIN account actor ON actor.realm_id=e.root_realm_id AND actor.id=e.actor_ref LEFT JOIN account owner ON owner.realm_id=e.root_realm_id AND owner.id=e.owner_account_ref WHERE e.root_realm_id=$1 AND e.activity_id=$2 ORDER BY e.result_version DESC LIMIT 50",[a.realmId,x.id])).rows;
   return {...row,history,canManage,canProgress,canAttachEvidence,canReleaseEvent};
  },true);
 }

 async geography(token:string,stateInput:unknown){const state=optionalRef(stateInput);return this.projects.run(token,"projects.activities.view",async(tx,a)=>this.branches.projectGeographyOptions(tx,a,state),true);}
 async options(token:string,query:Record<string,unknown>){
  const project=optionalRef(query.projectRef),state=optionalRef(query.stateRef),district=optionalRef(query.districtRef),selected=query.branchRef!==undefined,q=clean(query.q??"",0,80).toLowerCase();
  return this.projects.run(token,"projects.activities.manage",async(tx,a)=>{
   await this.identity.assertCurrent(tx,a,"projects.activities.view");
   const s=await this.branches.projectBranchScope(tx,a),p=await this.parent(tx,a,project),branch=p?p.branch_ref:optionalRef(query.branchRef);
   const projects=(await tx.query("SELECT id AS value,code_norm||' · '||title AS label,branch_ref AS \"branchRef\" FROM project WHERE root_realm_id=$1 AND status NOT IN('COMPLETED','CANCELLED') AND ((branch_ref IS NULL AND $2::boolean) OR branch_ref=ANY($3::uuid[])) ORDER BY title,id LIMIT 100",[a.realmId,s.all,s.branches.map(b=>b.value)])).rows;
   let owners:{value:string;label:string}[]=[],volunteers:{value:string;label:string}[]=[];
   if(p||selected&&(branch!==null||s.all)){
    const scoped=await this.branches.projectBranch(tx,a,branch);
    owners=(await tx.query<{value:string;label:string}>(`SELECT aa.id AS value,aa.display_name AS label FROM account aa
     WHERE aa.realm_id=$1 AND ${eligible("aa")} AND ($2='' OR strpos(lower(aa.display_name),$2)>0)
     AND ((NOT EXISTS(SELECT 1 FROM hr_employee h0 WHERE h0.root_realm_id=aa.realm_id AND h0.account_ref=aa.id)
     AND ($3::uuid IS NULL OR aa.id=$4::uuid OR aa.id=$5::uuid OR ${grant("aa","foundation.branches.admin")}))
     OR EXISTS(SELECT 1 FROM ${taskEmployeeFrom} WHERE e.root_realm_id=aa.realm_id AND e.account_ref=aa.id AND ($3::uuid IS NULL OR h.branch_ref=$3) AND ${currentTaskEmployee}))
     ORDER BY aa.display_name,aa.id LIMIT 100`,[a.realmId,q,branch,scoped.managerRef,p?.owner_account_ref??null])).rows;
    volunteers=(await tx.query<{value:string;label:string}>(`SELECT v.id AS value,v.volunteer_no||' · '||v.display_name AS label FROM volunteer v JOIN account aa ON aa.realm_id=v.root_realm_id AND aa.id=v.account_ref WHERE v.root_realm_id=$1 AND ($2='' OR strpos(lower(v.display_name),$2)>0 OR strpos(lower(v.volunteer_no),$2)>0) AND ${eligible("aa")} AND ${currentVolunteerPredicate("v","aa.id","$3::uuid")} AND NOT EXISTS(SELECT 1 FROM hr_employee e WHERE e.root_realm_id=v.root_realm_id AND e.account_ref=aa.id) ORDER BY v.display_name,v.id LIMIT 100`,[a.realmId,q,branch])).rows;
   }
   return {projects,branches:s.branches.map(({value,label})=>({value,label})),canManageFoundation:s.all,selectedBranch:branch,owners,volunteers,states:await this.branches.projectGeographyOptions(tx,a,null),districts:state?await this.branches.projectGeographyOptions(tx,a,state):[],blocks:district?await this.branches.beneficiaryBlockOptions(tx,a,state,district):[]};
  },true);
 }
 async list(token:string,query:Record<string,unknown>,mine=false,exporting=false){
  return this.projects.run(token,exporting?"projects.activities.export":"projects.activities.view",(tx,a)=>this.listInTx(tx,a,query,mine,exporting),true);
 }
 async listInTx(tx:PoolClient,a:Actor,query:Record<string,unknown>,mine=false,exporting=false,summaryOnly=false){
  await this.identity.assertCurrent(tx,a,exporting?"projects.activities.export":"projects.activities.view");
  if(exporting)await this.identity.assertCurrent(tx,a,"projects.activities.view");
  const q=clean(query.q??"",0,100).toLowerCase(),project=optionalRef(query.projectRef),kind=choice(query.kind??"ALL",["ALL",...activityKinds]),type=clean(query.activityType??"",0,80),category=clean(query.category??"",0,80),
   status=choice(query.status??"ALL",["ALL",...activityStatuses]),tab=choice(query.tab??"ALL",["ALL","COMPLETED","ONGOING","UPCOMING","CANCELLED","MY"] as const),state=optionalRef(query.stateRef),district=optionalRef(query.districtRef),branch=optionalRef(query.branchRef),owner=clean(query.owner??"",0,100).toLowerCase(),location=clean(query.location??"",0,100).toLowerCase(),from=date(query.from),to=date(query.to),offset=Number(query.offset??0);
  if(!Number.isSafeInteger(offset)||offset<0||offset>10000||from&&to&&from>to||district&&!state)throw invalid();

   if(state||district)await this.branches.projectGeography(tx,a,state,district);
   const s=await this.branches.projectBranchScope(tx,a);
   const scope=`x.root_realm_id=$1 AND ((${effectiveBranch}) IS NULL OR b.status='ACTIVE') AND
    ((NOT $5::boolean AND (((${effectiveBranch}) IS NULL AND $2::boolean) OR (${effectiveBranch})=ANY($3::uuid[]))) OR (x.owner_account_ref=$4 AND ${ownerCurrent}))`;
   const vals=[a.realmId,s.all,s.branches.map(v=>v.value),a.accountId,mine,project,q,kind,type,category,status,state,district,branch,owner,location,from,to];
   const filters=` AND ($6::uuid IS NULL OR x.project_id=$6) AND ($7='' OR strpos(lower(x.title),$7)>0 OR strpos(lower(x.description),$7)>0 OR strpos(lower(x.activity_code),$7)>0 OR strpos(lower(x.program_label),$7)>0)
    AND ($8='ALL' OR x.kind=$8) AND ($9='' OR lower(x.activity_type)=lower($9)) AND ($10='' OR lower(x.category)=lower($10)) AND ($11='ALL' OR x.status=$11)
    AND ($12::uuid IS NULL OR x.state_ref=$12) AND ($13::uuid IS NULL OR x.district_ref=$13) AND ($14::uuid IS NULL OR (${effectiveBranch})=$14)
    AND ($15='' OR strpos(lower(COALESCE(a.display_name,'Unassigned (Open Roster)')),$15)>0) AND ($16='' OR strpos(lower(x.venue_label),$16)>0)
    AND ($17::date IS NULL OR x.scheduled_start>=($17::date::timestamp AT TIME ZONE 'Asia/Kolkata')) AND ($18::date IS NULL OR x.scheduled_start<(($18::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata'))`;
   const where=" WHERE "+scope+filters,upcoming="x.status='SCHEDULED' AND x.scheduled_start>=now()";
   const tabFilter=tab==="UPCOMING"?" AND "+upcoming:tab==="MY"?" AND x.owner_account_ref=$4 AND "+ownerCurrent:["COMPLETED","ONGOING","CANCELLED"].includes(tab)?" AND x.status='"+tab+"'":"";
   const page=summaryOnly&&!exporting?{rows:[]}:await tx.query("SELECT "+select+joins+where+tabFilter+" ORDER BY x.scheduled_start ASC,x.id LIMIT $19 OFFSET $20",[...vals,exporting?501:26,offset]);
   const items=page.rows.slice(0,exporting?500:25);
   if(exporting){await this.projects.auditExport(tx,a,"ACTIVITIES",mine,items.length,query);const columns=["code","title","kind","project","program","category","activityType","venue","branch","state","district","scheduledStart","scheduledEnd","owner","status","block","beneficiaryTarget","beneficiariesReached","ownerKind"];return {csv:[columns,...items.map(row=>columns.map(k=>row[k]))].map(row=>row.map(csv).join(",")).join("\r\n"),rows:items.length,hasMore:page.rows.length>500};}
   const counts=(await tx.query(`SELECT count(*)::int AS total,count(*) FILTER(WHERE x.status='COMPLETED')::int AS completed,count(*) FILTER(WHERE x.status='ONGOING')::int AS ongoing,count(*) FILTER(WHERE ${upcoming})::int AS upcoming,count(*) FILTER(WHERE x.status='CANCELLED')::int AS cancelled,count(*) FILTER(WHERE x.owner_account_ref=$4 AND ${ownerCurrent})::int AS mine`+joins+where,vals)).rows[0];
   const categories=summaryOnly?[]:(await tx.query("SELECT x.category AS label,count(*)::int AS count"+joins+where+" GROUP BY x.category ORDER BY count DESC,label LIMIT 8",vals)).rows;
   const statuses=summaryOnly?[]:(await tx.query("SELECT x.status AS label,count(*)::int AS count"+joins+where+" GROUP BY x.status ORDER BY x.status",vals)).rows;
   const recent=(await tx.query("SELECT x.id AS ref,x.activity_code AS code,x.title,e.action,e.resulting_status AS status,e.occurred_at AS at,actor.display_name AS actor"+joins+" JOIN project_activity_event e ON e.root_realm_id=x.root_realm_id AND e.activity_id=x.id JOIN account actor ON actor.realm_id=e.root_realm_id AND actor.id=e.actor_ref"+where+" ORDER BY e.occurred_at DESC,e.id DESC LIMIT 8",vals)).rows;
   const choices=summaryOnly?{projects:[],branches:[],categories:[],types:[],owners:[],locations:[]}:(await tx.query(`WITH allowed AS(SELECT p.id AS project_id,p.title AS project,x.category,x.activity_type,x.venue_label,COALESCE(a.display_name,'Unassigned (Open Roster)') AS owner,(${effectiveBranch}) AS branch_id,b.name AS branch`+joins+" WHERE "+scope+`)
    SELECT (SELECT COALESCE(jsonb_agg(v),'[]'::jsonb) FROM (SELECT DISTINCT project_id AS value,project AS label FROM allowed WHERE project_id IS NOT NULL ORDER BY project,project_id LIMIT 100) v) AS projects,
    (SELECT COALESCE(jsonb_agg(v),'[]'::jsonb) FROM (SELECT DISTINCT branch_id AS value,branch AS label FROM allowed WHERE branch_id IS NOT NULL ORDER BY branch,branch_id LIMIT 100) v) AS branches,
    (SELECT COALESCE(jsonb_agg(v.category),'[]'::jsonb) FROM (SELECT DISTINCT category FROM allowed ORDER BY category LIMIT 100) v) AS categories,
    (SELECT COALESCE(jsonb_agg(v.activity_type),'[]'::jsonb) FROM (SELECT DISTINCT activity_type FROM allowed ORDER BY activity_type LIMIT 100) v) AS types,
    (SELECT COALESCE(jsonb_agg(v.owner),'[]'::jsonb) FROM (SELECT DISTINCT owner FROM allowed ORDER BY owner LIMIT 100) v) AS owners,
    (SELECT COALESCE(jsonb_agg(v.venue_label),'[]'::jsonb) FROM (SELECT DISTINCT venue_label FROM allowed ORDER BY venue_label LIMIT 100) v) AS locations`,vals.slice(0,5))).rows[0];
   return {items,counts,categories,statuses,recent,filterOptions:choices,offset,hasMore:page.rows.length>25};
 }
}
