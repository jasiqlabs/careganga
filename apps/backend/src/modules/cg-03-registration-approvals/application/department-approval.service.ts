import {BadRequestException,ConflictException,ForbiddenException,Inject,Injectable,NotFoundException} from "@nestjs/common";
import {createHash,randomUUID} from "node:crypto";
import type {Pool,PoolClient} from "pg";
import {DATABASE} from "../../../core/infrastructure/database.module";
import {SessionService} from "../../cg-01-identity-access/application/session.service";
import {FoundationStructureIdentityFacade} from "../../cg-01-identity-access/application/foundation-structure-identity.facade";
import {ProtectedAccessOwnerService} from "../../cg-01-identity-access/application/protected-access-owner.service";
import {FoundationStructureService} from "../../cg-02-foundation-structure/application/foundation-structure.service";
import type {VerifiedFoundationActor as Actor} from "../../cg-01-identity-access/public-api";
const uuid=(v:unknown)=>{if(typeof v!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v))throw new BadRequestException("Choose an available application");return v;};
const version=(v:unknown)=>{if(typeof v!=="number"||!Number.isSafeInteger(v)||v<1||v>=2147483647)throw new BadRequestException("Refresh the application");return v;};
const fields=(v:unknown,keys:string[])=>{if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))throw new BadRequestException("Check the department application");return v as Record<string,unknown>;};
const hash=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const stale=()=>new ConflictException("The department application changed. Refresh before trying again.");
type Case={id:string;case_number:string;status:string;revision:number;proposer_id:string;department_draft_id:string;department_source_revision:number;department_source_digest:string;request_digest:string};
@Injectable()
export class DepartmentApprovalService{
 constructor(@Inject(DATABASE)private readonly db:Pool,private readonly sessions:SessionService,private readonly identity:FoundationStructureIdentityFacade,private readonly reviewer:ProtectedAccessOwnerService,private readonly source:FoundationStructureService){}
 private async run<T>(token:string,permission:string,work:(tx:PoolClient,a:Actor)=>Promise<T>){
  const actor=await this.sessions.requireAction(token,permission),tx=await this.db.connect();
  try{await tx.query("BEGIN");await this.identity.assertCurrent(tx,actor,permission);const v=await work(tx,actor);await tx.query("COMMIT");return v;}
  catch(e){try{await tx.query("ROLLBACK");}catch{}if(e&&typeof e==="object"&&"code" in e&&["23505","23503","23514","40001","40P01"].includes(String(e.code)))throw stale();throw e;}finally{tx.release();}
 }
 private async event(tx:PoolClient,a:Actor,id:string,action:string,remarks=""){
  await tx.query("INSERT INTO cg03_case_event(realm_id,case_id,actor_id,action,step_ordinal,correlation_ref,safe_remarks) VALUES($1,$2,$3,$4,1,$5,$6)",[a.realmId,id,a.accountId,action,randomUUID(),remarks]);
 }
 async list(token:string,offset=0){
  if(!Number.isSafeInteger(offset)||offset<0||offset>10000)throw new BadRequestException("Check the application page");
  return this.run(token,"foundation.departments.view",async(tx,a)=>{
   let canReview=false;try{await this.identity.assertCurrent(tx,a,"approvals.review");await this.identity.assertCurrent(tx,a,"foundation.departments.manage");await this.reviewer.verifyReviewer(tx,a,"approvals.review",true);canReview=true;}catch(e){if(!(e instanceof ForbiddenException))throw e;}
   const rows=await tx.query<{draftRef:string;creatorRef:string;version:number;status:string;payload:Record<string,unknown>;caseRef:string|null;caseNumber:string|null;caseRevision:number|null;departmentRef:string|null}>(`
    SELECT d.id AS "draftRef",d.creator_ref AS "creatorRef",d.version,d.status,r.payload,d.department_ref AS "departmentRef",
      c.id AS "caseRef",c.case_number AS "caseNumber",c.revision AS "caseRevision"
    FROM cg02_department_draft d JOIN cg02_department_draft_revision r ON r.root_realm_id=d.root_realm_id AND r.draft_id=d.id AND r.version=d.version
    LEFT JOIN cg03_case c ON c.realm_id=d.root_realm_id AND c.department_draft_id=d.id AND c.department_source_revision=d.version AND c.case_kind='DEPARTMENT_CREATION'
    WHERE d.root_realm_id=$1 AND (d.creator_ref=$2 OR ($3::boolean AND d.status IN('SUBMITTED','APPROVED','RETURNED','REJECTED')))
    ORDER BY d.updated_at DESC,d.id DESC LIMIT 26 OFFSET $4`,[a.realmId,a.accountId,canReview,offset]);
   return {items:rows.rows.slice(0,25).map(({creatorRef,...r})=>({...r,canEdit:creatorRef===a.accountId&&["DRAFT","RETURNED","REJECTED"].includes(r.status),canSubmit:creatorRef===a.accountId&&r.status==="DRAFT",canReview:canReview&&creatorRef!==a.accountId&&r.status==="SUBMITTED"})),nextOffset:rows.rows.length>25?offset+25:null};
  });
 }
 async submit(token:string,draftRef:string,raw:unknown){
  const target=uuid(draftRef),x=fields(raw,["requestKey","expectedVersion"]),key=uuid(x.requestKey),expected=version(x.expectedVersion),requestDigest=hash([target,expected]);
  return this.run(token,"foundation.departments.manage",async(tx,a)=>{
   await tx.query("SELECT id FROM access_realm WHERE id=$1 AND realm_key='FOUNDATION_ROOT' FOR UPDATE",[a.realmId]);
   const d=await this.source.guardDepartmentDraft(tx,a,target,true);
   if(d.creator_ref!==a.accountId)throw new ForbiddenException("Only the draft creator may submit");
   const prior=(await tx.query<Case>("SELECT * FROM cg03_case WHERE realm_id=$1 AND proposer_id=$2 AND request_key=$3 AND case_kind='DEPARTMENT_CREATION'",[a.realmId,a.accountId,key])).rows[0];
   if(prior){if(prior.department_draft_id!==target||prior.request_digest!==requestDigest)throw stale();return {status:prior.status,caseNumber:prior.case_number};}
   await this.reviewer.requireDistinctFinalReviewer(tx,a.realmId,a.accountId);
   const source=await this.source.submitDepartmentDraftSource(tx,a,target,expected);
   let process=(await tx.query<{id:string;version:number}>("SELECT id,version FROM cg03_process WHERE realm_id=$1 AND process_kind='DEPARTMENT_CREATION' ORDER BY version DESC LIMIT 1 FOR SHARE",[a.realmId])).rows[0];
   if(!process){
    process=(await tx.query<{id:string;version:number}>(`INSERT INTO cg03_process(realm_id,version,first_reviewer_capability,configured_by,process_kind)
      SELECT $1,COALESCE(MAX(version),0)+1,NULL,$2,'DEPARTMENT_CREATION' FROM cg03_process WHERE realm_id=$1 RETURNING id,version`,[a.realmId,a.accountId])).rows[0];
    await tx.query("INSERT INTO cg03_process_step(process_id,ordinal,capability_key,protected_root_required) VALUES($1,1,'approvals.review',true)",[process.id]);
   }
   const prev=(await tx.query<{id:string}>("SELECT id FROM cg03_case WHERE realm_id=$1 AND department_draft_id=$2 AND case_kind='DEPARTMENT_CREATION' AND status IN('RETURNED','REJECTED') ORDER BY department_source_revision DESC LIMIT 1",[a.realmId,target])).rows[0]?.id??null;
   const created=(await tx.query<Case>(`INSERT INTO cg03_case(realm_id,case_number,process_id,process_version,proposer_id,target_account_id,target_role_id,account_name_snapshot,role_name_snapshot,expected_access_version,expected_role_revision,proposal_revision,proposal_digest,request_digest,request_key,case_kind,department_draft_id,department_source_revision,department_source_digest,previous_case_id)
    VALUES($1,'CG-AP-'||lpad(nextval('cg03_public_case_sequence')::text,6,'0'),$2,$3,$4,NULL,NULL,$5,'Department creation',NULL,NULL,$6,$7,$8,$9,'DEPARTMENT_CREATION',$10,$6,$7,$11) RETURNING *`,[a.realmId,process.id,process.version,a.accountId,source.payload.name,expected,source.source_digest,requestDigest,key,target,prev])).rows[0];
   await this.event(tx,a,created.id,prev?"CORRECTED":"SUBMITTED");
   return {status:created.status,caseNumber:created.case_number};
  });
 }
 async decide(token:string,caseRef:string,raw:unknown){
  const target=uuid(caseRef),x=fields(raw,["requestKey","expectedRevision","action","remarks","currentPassword"]),key=uuid(x.requestKey),expected=version(x.expectedRevision);
  if(x.action!=="APPROVE"&&x.action!=="RETURN"&&x.action!=="REJECT")throw new BadRequestException("Choose a decision");
  const action=x.action;
  if(typeof x.remarks!=="string"||x.remarks.length>500||(/[\u0000-\u001f\u007f]/.test(x.remarks))||(action!=="APPROVE"&&x.remarks.trim().length<3)||typeof x.currentPassword!=="string"||x.currentPassword.length<8||Buffer.byteLength(x.currentPassword,"utf8")>1024)throw new BadRequestException("Check remarks and current password");
  const remarks=x.remarks.trim(),password=x.currentPassword,requestDigest=hash([target,expected,action,remarks]);
  const actor=await this.sessions.requireAction(token,"approvals.review");await this.sessions.limitFoundationRootProof(actor);
  return this.run(token,"approvals.review",async(tx,a)=>{
   await this.reviewer.verifyReviewer(tx,a,"approvals.review",true);
   await this.identity.assertCurrent(tx,a,"foundation.departments.manage");
   await tx.query("SELECT id FROM access_realm WHERE id=$1 AND realm_key='FOUNDATION_ROOT' FOR UPDATE",[a.realmId]);
   const c=(await tx.query<Case>("SELECT * FROM cg03_case WHERE realm_id=$1 AND id=$2 AND case_kind='DEPARTMENT_CREATION' FOR UPDATE",[a.realmId,target])).rows[0];
   if(!c)throw new NotFoundException("Department approval unavailable");
   if(c.proposer_id===a.accountId)throw new ForbiddenException("Another protected reviewer must decide");
   const prior=(await tx.query<{actor_id:string;request_digest:string}>("SELECT actor_id,request_digest FROM cg03_case_decision WHERE realm_id=$1 AND case_id=$2 AND request_key=$3",[a.realmId,target,key])).rows[0];
   if(prior){if(prior.actor_id!==a.accountId||prior.request_digest!==requestDigest)throw stale();return {status:c.status};}
   if(c.status!=="SUBMITTED"||c.revision!==expected)throw stale();
   if(!(await tx.query("SELECT 1 FROM cg03_process_step WHERE process_id=(SELECT process_id FROM cg03_case WHERE id=$1) AND ordinal=1 AND capability_key='approvals.review' AND protected_root_required FOR SHARE",[target])).rowCount)throw stale();
   await this.sessions.requireFreshFoundationRootProof(tx,a,password);
   const status=action==="APPROVE"?"PENDING_OWNER":action==="RETURN"?"RETURNED":"REJECTED";
   await tx.query("UPDATE cg03_case SET status=$3,revision=revision+1,updated_at=now() WHERE realm_id=$1 AND id=$2",[a.realmId,target,status]);
   await tx.query("INSERT INTO cg03_case_decision(realm_id,case_id,actor_id,action,step_ordinal,expected_case_revision,accepted_case_revision,request_key,request_digest,safe_remarks,fresh_password_verified_at) VALUES($1,$2,$3,$4,1,$5,$6,$7,$8,$9,now())",[a.realmId,target,a.accountId,action,expected,expected+1,key,requestDigest,remarks]);
   await this.event(tx,a,target,status==="PENDING_OWNER"?"FINAL_APPROVED":status,remarks);
   const departmentRef=await this.source.applyDepartmentDraftDecision(tx,a,c.department_draft_id,c.department_source_revision,c.department_source_digest,c.id,action);
   if(status==="PENDING_OWNER"){await tx.query("UPDATE cg03_case SET status='OWNER_COMPLETED',revision=revision+1,updated_at=now() WHERE realm_id=$1 AND id=$2",[a.realmId,target]);await this.event(tx,a,target,"OWNER_COMPLETED");}
   return {status:status==="PENDING_OWNER"?"OWNER_COMPLETED":status,departmentRef};
  });
 }
}
