import {ForbiddenException,Injectable,NotFoundException} from "@nestjs/common";
import {createHash,randomUUID} from "node:crypto";
import type {PoolClient} from "pg";
import type {VerifiedFoundationActor} from "../../cg-01-identity-access/public-api";
import {SessionService} from "../../cg-01-identity-access/application/session.service";
import {FoundationStructureIdentityFacade} from "../../cg-01-identity-access/application/foundation-structure-identity.facade";
import {ProtectedAccessOwnerService} from "../../cg-01-identity-access/application/protected-access-owner.service";
import {ProjectsService} from "../../cg-05-projects-field-operations/application/projects.service";
import {clean,fields,ref,version,choice,invalid,stale} from "../../cg-05-projects-field-operations/domain/project-input";
type Snapshot={id:string;project_id:string;project_version:number;source_digest:string;submitted_by:string;snapshot:Record<string,unknown>};
type Case={id:string;case_number:string;proposer_id:string;project_internal_ref:string;project_internal_id:string;project_internal_version:number;project_internal_digest:string;status:string;revision:number;process_id:string;current_step:number};
const hash=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const editable=(s:string)=>!["COMPLETED","CANCELLED"].includes(s);
const pending=(s:string)=>["SUBMITTED","IN_REVIEW"].includes(s);
@Injectable()
export class ProjectInternalReviewService{
 constructor(private readonly projects:ProjectsService,private readonly sessions:SessionService,private readonly identity:FoundationStructureIdentityFacade,private readonly owner:ProtectedAccessOwnerService){}
 private async event(tx:PoolClient,a:VerifiedFoundationActor,id:string,action:string){
  await tx.query("INSERT INTO cg03_case_event(realm_id,case_id,actor_id,action,step_ordinal,correlation_ref) VALUES($1,$2,$3,$4,1,$5)",[a.realmId,id,a.accountId,action,randomUUID()]);
 }
 async submit(token:string,projectRef:string,raw:unknown){
  const target=ref(projectRef),x=fields(raw,["requestKey","expectedVersion"]),key=ref(x.requestKey),expected=version(x.expectedVersion);
  return this.projects.run(token,"projects.manage",async(tx,a)=>{
   await tx.query("SELECT id FROM access_realm WHERE id=$1 AND realm_key='FOUNDATION_ROOT' FOR UPDATE",[a.realmId]);
   const p=await this.projects.guardCover(tx,a,target,expected,true);
   const prior=(await tx.query<Snapshot>("SELECT * FROM project_internal_review WHERE root_realm_id=$1 AND request_key=$2 FOR SHARE",[a.realmId,key])).rows[0];
   if(prior){
    if(prior.project_id!==target||prior.project_version!==expected||prior.submitted_by!==a.accountId)throw stale();
    const c=(await tx.query<Case>("SELECT * FROM cg03_case WHERE realm_id=$1 AND project_internal_ref=$2 AND case_kind='PROJECT_INTERNAL_REVIEW'",[a.realmId,prior.id])).rows[0];
    if(!c)throw stale();return {caseNumber:c.case_number,status:c.status,replayed:true};
   }
   if((await tx.query("SELECT 1 FROM project_internal_review WHERE root_realm_id=$1 AND project_id=$2 AND project_version=$3",[a.realmId,target,expected])).rowCount)throw stale();
   const original=(await tx.query<{snapshot:Record<string,unknown>;title:string}>("SELECT to_jsonb(p) AS snapshot,p.title FROM project p WHERE p.root_realm_id=$1 AND p.id=$2",[a.realmId,target])).rows[0];
   if(!original)throw stale();
   const digest=hash([target,expected,original.snapshot]);
   await this.owner.requireDistinctFinalReviewer(tx,a.realmId,a.accountId);
   let process=(await tx.query<{process_id:string}>("SELECT process_id FROM cg03_project_internal_process_current WHERE realm_id=$1 FOR SHARE",[a.realmId])).rows[0]?.process_id;
   if(!process){
    process=(await tx.query<{id:string}>("INSERT INTO cg03_process(realm_id,version,first_reviewer_capability,configured_by,process_kind) SELECT $1,COALESCE(MAX(version),0)+1,NULL,$2,'PROJECT_INTERNAL_REVIEW' FROM cg03_process WHERE realm_id=$1 RETURNING id",[a.realmId,a.accountId])).rows[0].id;
    await tx.query("INSERT INTO cg03_process_step(process_id,ordinal,capability_key,protected_root_required) VALUES($1,1,'approvals.review',true)",[process]);
    await tx.query("INSERT INTO cg03_project_internal_process_current(realm_id,process_id) VALUES($1,$2)",[a.realmId,process]);
   }
   const s=(await tx.query<{id:string}>("INSERT INTO project_internal_review(root_realm_id,project_id,project_version,source_digest,snapshot,submitted_by,request_key) VALUES($1,$2,$3,$4,$5::jsonb,$6,$7) RETURNING id",[a.realmId,p.id,p.version,digest,JSON.stringify(original.snapshot),a.accountId,key])).rows[0];
   const c=(await tx.query<Case>("INSERT INTO cg03_case(realm_id,case_number,process_id,process_version,proposer_id,target_account_id,target_role_id,account_name_snapshot,role_name_snapshot,expected_access_version,expected_role_revision,proposal_revision,proposal_digest,request_digest,request_key,case_kind,project_internal_ref,project_internal_id,project_internal_version,project_internal_digest) SELECT $1,'CG-AP-'||lpad(nextval('cg03_public_case_sequence')::text,6,'0'),p.id,p.version,$2,NULL,NULL,$3,'Project internal review',NULL,NULL,$4,$5,$6,$7,'PROJECT_INTERNAL_REVIEW',$8,$9,$4,$5 FROM cg03_process p WHERE p.id=$10 AND p.realm_id=$1 AND p.process_kind='PROJECT_INTERNAL_REVIEW' RETURNING *",[a.realmId,a.accountId,original.title,expected,digest,hash([target,key,digest]),key,s.id,target,process])).rows[0];
   if(!c)throw stale();await this.event(tx,a,c.id,"SUBMITTED");
   return {caseNumber:c.case_number,status:c.status,replayed:false};
  });
 }
 async detail(token:string,projectRef:string){
  return this.projects.run(token,"projects.view",async(tx,a)=>{
   const p=await this.projects.guardCover(tx,a,projectRef,null,false);
   const cases=(await tx.query<Case>("SELECT * FROM cg03_case WHERE realm_id=$1 AND case_kind='PROJECT_INTERNAL_REVIEW' AND project_internal_id=$2 ORDER BY project_internal_version DESC LIMIT 50",[a.realmId,p.id])).rows;
   const c=cases.find(v=>v.project_internal_version===p.version);
   let canSubmit=false,canReview=false;
   if(editable(p.status)){
    if(!c){const detail=await this.projects.detailInTx(tx,a,p.id);canSubmit=detail.canManage;}
    if(c&&pending(c.status)&&c.proposer_id!==a.accountId)try{await this.owner.verifyReviewer(tx,a,"approvals.review",true);canReview=true;}catch(e){if(!(e instanceof ForbiddenException))throw e;}
   }
   const history=(await tx.query(`SELECT h."caseNumber",h."projectVersion",h.status,h.action,h.at,h.actor FROM (
    SELECT c.case_number AS "caseNumber",c.project_internal_version AS "projectVersion",c.status,'SUBMITTED' AS action,s.submitted_at AS at,a.display_name AS actor
    FROM cg03_case c JOIN project_internal_review s ON s.root_realm_id=c.realm_id AND s.id=c.project_internal_ref JOIN account a ON a.realm_id=s.root_realm_id AND a.id=s.submitted_by
    WHERE c.realm_id=$1 AND c.case_kind='PROJECT_INTERNAL_REVIEW' AND c.project_internal_id=$2
    UNION ALL SELECT c.case_number,c.project_internal_version,c.status,d.action,d.created_at,a.display_name
    FROM cg03_case c JOIN cg03_case_decision d ON d.realm_id=c.realm_id AND d.case_id=c.id JOIN account a ON a.realm_id=d.realm_id AND a.id=d.actor_id
    WHERE c.realm_id=$1 AND c.case_kind='PROJECT_INTERNAL_REVIEW' AND c.project_internal_id=$2
   ) h ORDER BY h.at DESC LIMIT 50`,[a.realmId,p.id])).rows;
   return {status:c?c.status==="OWNER_COMPLETED"?"APPROVED":c.status:cases.length?"REVISION_CHANGED":"NOT_SUBMITTED",caseRef:canReview?c?.id:null,caseNumber:c?.case_number??null,revision:c?.revision??null,canSubmit,canReview,history};
  },true);
 }
 async decide(token:string,caseRef:string,raw:unknown){
  const target=ref(caseRef),x=fields(raw,["requestKey","expectedRevision","action","remarks","currentPassword"]);
  const key=ref(x.requestKey),expected=version(x.expectedRevision),action=choice(x.action,["APPROVE","RETURN","REJECT"] as const),remarks=clean(x.remarks??"",action==="APPROVE"?0:3,500),password=x.currentPassword;
  if(typeof password!=="string"||password.length<8||Buffer.byteLength(password)>1024)throw invalid();
  const digest=hash([target,expected,action,remarks]);
  const a=await this.sessions.requireAction(token,"approvals.review");await this.sessions.limitFoundationRootProof(a);
  return this.projects.run(token,"approvals.review",async(tx,actor)=>{
   await this.identity.assertCurrent(tx,actor,"projects.view");await this.owner.verifyReviewer(tx,actor,"approvals.review",true);
   const found=(await tx.query<Case>("SELECT * FROM cg03_case WHERE realm_id=$1 AND id=$2 AND case_kind='PROJECT_INTERNAL_REVIEW'",[actor.realmId,target])).rows[0];
   if(!found)throw new NotFoundException("Project review unavailable");
   const p=await this.projects.guardCover(tx,actor,found.project_internal_id,found.project_internal_version,false);
   if(!editable(p.status))throw stale();
   const c=(await tx.query<Case>("SELECT * FROM cg03_case WHERE realm_id=$1 AND id=$2 AND case_kind='PROJECT_INTERNAL_REVIEW' FOR UPDATE",[actor.realmId,target])).rows[0];
   if(!c||c.proposer_id===actor.accountId)throw new ForbiddenException("A different authorized reviewer must decide");
   const prior=(await tx.query<{actor_id:string;request_digest:string}>("SELECT actor_id,request_digest FROM cg03_case_decision WHERE realm_id=$1 AND case_id=$2 AND request_key=$3",[actor.realmId,target,key])).rows[0];
   if(prior){if(prior.actor_id!==actor.accountId||prior.request_digest!==digest)throw stale();return {status:c.status,replayed:true};}
   if(c.revision!==expected||!pending(c.status))throw stale();
   if(!(await tx.query("SELECT 1 FROM cg03_process_step WHERE process_id=$1 AND ordinal=$2 AND capability_key='approvals.review' AND protected_root_required=true FOR SHARE",[c.process_id,c.current_step])).rowCount)throw stale();
   if(!(await tx.query("SELECT 1 FROM project_internal_review WHERE root_realm_id=$1 AND id=$2 AND project_id=$3 AND project_version=$4 AND source_digest=$5 FOR SHARE",[actor.realmId,c.project_internal_ref,p.id,p.version,c.project_internal_digest])).rowCount)throw stale();
   await this.sessions.requireFreshFoundationRootProof(tx,actor,password);
   const next=action==="APPROVE"?"PENDING_OWNER":action==="RETURN"?"RETURNED":"REJECTED";
   await tx.query("UPDATE cg03_case SET status=$3,revision=revision+1,updated_at=now() WHERE realm_id=$1 AND id=$2",[actor.realmId,target,next]);
   await tx.query("INSERT INTO cg03_case_decision(realm_id,case_id,actor_id,action,step_ordinal,expected_case_revision,accepted_case_revision,request_key,request_digest,safe_remarks,fresh_password_verified_at) VALUES($1,$2,$3,$4,1,$5,$6,$7,$8,$9,now())",[actor.realmId,target,action,expected,expected+1,key,digest,remarks]);
   await this.event(tx,actor,target,action==="APPROVE"?"FINAL_APPROVED":next);
   if(action==="APPROVE"){await tx.query("UPDATE cg03_case SET status='OWNER_COMPLETED',revision=revision+1,updated_at=now() WHERE realm_id=$1 AND id=$2",[actor.realmId,target]);await this.event(tx,actor,target,"OWNER_COMPLETED");}
   // Review acknowledges this exact internal record; does not change status, publish, or post finance.
   return {status:action==="APPROVE"?"APPROVED":next,replayed:false};
  });
 }
 async inbox(token:string){
  return this.projects.run(token,"projects.view",async(tx,a)=>{
   const scope=await this.projects.branchScopeInTx(tx,a);
   let reviewer=false;try{await this.owner.verifyReviewer(tx,a,"approvals.review",false);reviewer=true;}catch(e){if(!(e instanceof ForbiddenException))throw e;}
   const q=await tx.query<{caseRef:string;caseNumber:string;targetRef:string;code:string;title:string;status:string;revision:number;submittedAt:string;branchName:string;proposerId:string;projectStatus:string}>(`
    SELECT c.id AS "caseRef",c.case_number AS "caseNumber",p.id AS "targetRef",p.code_norm AS code,p.title,c.status,c.revision,c.submitted_at::text AS "submittedAt",COALESCE(b.name,'Foundation') AS "branchName",c.proposer_id AS "proposerId",p.status AS "projectStatus"
    FROM cg03_case c JOIN project p ON p.root_realm_id=c.realm_id AND p.id=c.project_internal_id
    LEFT JOIN branch b ON b.root_realm_id=p.root_realm_id AND b.id=p.branch_ref
    WHERE c.realm_id=$1 AND c.case_kind='PROJECT_INTERNAL_REVIEW'
     AND ((p.branch_ref IS NULL AND ($2::boolean OR p.owner_account_ref=$4)) OR (b.status='ACTIVE' AND p.branch_ref=ANY($3::uuid[])))
    ORDER BY (c.status IN('SUBMITTED','IN_REVIEW')) DESC,c.submitted_at DESC,c.id DESC LIMIT 50`,
    [a.realmId,scope.all,scope.branches.map(b=>b.value),a.accountId]);
   return {items:q.rows.map(r=>({caseRef:r.caseRef,caseNumber:r.caseNumber,targetRef:r.targetRef,code:r.code,title:r.title,status:r.status,revision:r.revision,submittedAt:r.submittedAt,branchName:r.branchName,canDecide:reviewer&&pending(r.status)&&editable(r.projectStatus)&&r.proposerId!==a.accountId}))};
  },true);
 }
}
