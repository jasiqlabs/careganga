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
const stagePermissions=["foundation.departments.manage","finance.budgets.review","approvals.review"] as const;
const stageLabels=["Program Head (Initial Review)","Finance Head (Budget & Resource Review)","COO / Director (Final Review & Approval)"] as const;
type Stage={ordinal:number;capability_key:string;protected_root_required:boolean;department_reviewer_role_id:string|null;roleName:string|null};
type Case={id:string;case_number:string;status:string;revision:number;proposer_id:string;process_id:string;current_step:number;department_draft_id:string;department_source_revision:number;department_source_digest:string;request_digest:string};
@Injectable()
export class DepartmentApprovalService{
 constructor(@Inject(DATABASE)private readonly db:Pool,private readonly sessions:SessionService,private readonly identity:FoundationStructureIdentityFacade,private readonly reviewer:ProtectedAccessOwnerService,private readonly source:FoundationStructureService){}
 private async run<T>(token:string,permission:string,work:(tx:PoolClient,a:Actor)=>Promise<T>){
  const actor=await this.sessions.requireAction(token,permission),tx=await this.db.connect();
  try{await tx.query("BEGIN");await this.identity.assertCurrent(tx,actor,permission);const v=await work(tx,actor);await tx.query("COMMIT");return v;}
  catch(e){try{await tx.query("ROLLBACK");}catch{}if(e&&typeof e==="object"&&"code" in e&&["23505","23503","23514","40001","40P01"].includes(String(e.code)))throw stale();throw e;}finally{tx.release();}
 }
 private async event(tx:PoolClient,a:Actor,id:string,action:string,remarks="",step=1){
  await tx.query("INSERT INTO cg03_case_event(realm_id,case_id,actor_id,action,step_ordinal,correlation_ref,safe_remarks) VALUES($1,$2,$3,$4,$5,$6,$7)",[a.realmId,id,a.accountId,action,step,randomUUID(),remarks]);
 }
 private async route(tx:PoolClient,a:Actor){
  const process=(await tx.query<{id:string;version:number}>(`SELECT p.id,p.version FROM cg03_process p WHERE p.realm_id=$1 AND p.process_kind='DEPARTMENT_CREATION'
   AND (SELECT count(*) FROM cg03_process_step s WHERE s.process_id=p.id AND s.department_reviewer_role_id IS NOT NULL)=3
   ORDER BY p.version DESC LIMIT 1`,[a.realmId])).rows[0];
  if(!process)return null;
  const stages=(await tx.query<Stage>(`SELECT s.ordinal,s.capability_key,s.protected_root_required,s.department_reviewer_role_id,r.name AS "roleName"
   FROM cg03_process_step s JOIN role r ON r.id=s.department_reviewer_role_id AND r.realm_id=$2 WHERE s.process_id=$1 ORDER BY s.ordinal`,[process.id,a.realmId])).rows;
  if(stages.length!==3||stages.some((v,i)=>v.ordinal!==i+1||v.capability_key!==stagePermissions[i]||v.protected_root_required!==(i===2)))throw stale();
  return {...process,stages};
 }
 private async roleEligible(tx:PoolClient,a:Actor,roleRef:string,step:number){
  const permission=stagePermissions[step-1];
  const found=(await tx.query<{id:string}>(`SELECT r.id FROM role r WHERE r.id=$1 AND r.realm_id=$2 AND r.active
    AND (r.is_protected OR EXISTS(SELECT 1 FROM role_grant g WHERE g.role_id=r.id AND g.capability_key=$3))
    AND (r.is_protected OR EXISTS(SELECT 1 FROM role_grant g WHERE g.role_id=r.id AND g.capability_key='foundation.departments.view'))
    AND ($4::boolean=false OR r.is_protected) FOR SHARE OF r`,[roleRef,a.realmId,permission,step===3])).rows[0];
  if(!found)throw new BadRequestException("Choose an active eligible reviewer role for each stage");
  return found.id;
 }
 private async checkReviewer(tx:PoolClient,a:Actor,stage:Stage){
  await this.identity.assertCurrent(tx,a,"foundation.departments.view");
  await this.identity.assertCurrent(tx,a,stage.capability_key);
  if(stage.protected_root_required)await this.reviewer.verifyReviewer(tx,a,"approvals.review",true);
  if(!stage.department_reviewer_role_id){
    // Only previously frozen single-step cases can have no named role.
    if(!stage.protected_root_required)throw stale();
    return;
  }
  const grant=await tx.query(`SELECT 1 FROM account_role ar JOIN role r ON r.id=ar.role_id AND r.realm_id=ar.realm_id
   WHERE ar.realm_id=$1 AND ar.account_id=$2 AND ar.role_id=$3 AND ar.revoked_at IS NULL AND r.active
    AND cg01_role_area_ready(ar.realm_id,ar.account_id,r.area_level)
    AND (r.is_protected OR EXISTS(SELECT 1 FROM role_grant g WHERE g.role_id=r.id AND g.capability_key=$4))
    AND ($5::boolean=false OR r.is_protected) FOR SHARE OF ar,r`,[a.realmId,a.accountId,stage.department_reviewer_role_id,stage.capability_key,stage.protected_root_required]);
  if(!grant.rowCount)throw new ForbiddenException("Your role is not assigned to this approval stage");
 }
 async guardDraftEvidence(tx:PoolClient,a:Actor,ref:string,expected:number|null,write:boolean){
  const draft=await this.source.guardDepartmentDraft(tx,a,ref,write);
  if(write){
   await this.identity.assertCurrent(tx,a,"foundation.departments.manage");
   if(draft.creator_ref!==a.accountId||draft.status!=="DRAFT"||expected!==draft.version)throw new ForbiddenException("Only the current editable draft owner may attach documents");
  }else if(draft.creator_ref!==a.accountId){
   if(draft.status==="APPROVED"&&draft.department_ref){
    await this.source.guardDepartmentEvidence(tx,a,draft.department_ref,null,false);
   }else{
    let root=false;
    try{await this.identity.assertCurrent(tx,a,"approvals.review");await this.reviewer.verifyReviewer(tx,a,"approvals.review",true);root=true;}catch(e){if(!(e instanceof ForbiddenException))throw e;}
    if(!root){
     const stage=(await tx.query<Stage>(`SELECT s.ordinal,s.capability_key,s.protected_root_required,s.department_reviewer_role_id FROM cg03_case c
      JOIN cg03_process_step s ON s.process_id=c.process_id AND s.ordinal=c.current_step
      WHERE c.realm_id=$1 AND c.department_draft_id=$2 AND c.department_source_revision=$3 AND c.case_kind='DEPARTMENT_CREATION' AND c.status IN('SUBMITTED','IN_REVIEW')`,[a.realmId,draft.id,draft.version])).rows[0];
     if(!stage)throw new ForbiddenException("Department application documents unavailable");
     await this.checkReviewer(tx,a,stage);
    }
   }
  }
  return {id:draft.id,version:draft.version};
 }
 async configure(token:string,raw:unknown){
  const x=fields(raw,["requestKey","roles","currentPassword"]),key=uuid(x.requestKey);
  if(!Array.isArray(x.roles)||x.roles.length!==3||typeof x.currentPassword!=="string"||x.currentPassword.length<8||Buffer.byteLength(x.currentPassword,"utf8")>1024)throw new BadRequestException("Choose the three reviewer roles and enter your current password");
  const roles=x.roles.map(uuid),password=x.currentPassword,requestDigest=hash(["DEPARTMENT_CREATION",roles]);
  if(new Set(roles).size!==3)throw new BadRequestException("Choose a distinct role for each approval stage");
  const auth=await this.sessions.requireAction(token,"approvals.review");
  await this.sessions.limitFoundationRootProof(auth);
  return this.run(token,"approvals.review",async(tx,a)=>{
   await this.reviewer.verifyReviewer(tx,a,"approvals.review",true);
   await tx.query("SELECT id FROM access_realm WHERE id=$1 AND realm_key='FOUNDATION_ROOT' FOR UPDATE",[a.realmId]);
   const prior=(await tx.query<{request_digest:string;process_id:string}>("SELECT request_digest,process_id FROM cg03_process_command WHERE realm_id=$1 AND actor_id=$2 AND request_key=$3",[a.realmId,a.accountId,key])).rows[0];
   if(prior){if(prior.request_digest!==requestDigest)throw stale();return {status:"CONFIRMED"};}
   await this.sessions.requireFreshFoundationRootProof(tx,a,password);
   for(let i=0;i<roles.length;i++)await this.roleEligible(tx,a,roles[i],i+1);
   const process=(await tx.query<{id:string}>(`INSERT INTO cg03_process(realm_id,version,first_reviewer_capability,configured_by,process_kind)
      SELECT $1,COALESCE(MAX(version),0)+1,NULL,$2,'DEPARTMENT_CREATION' FROM cg03_process WHERE realm_id=$1 RETURNING id`,[a.realmId,a.accountId])).rows[0];
   for(let i=0;i<roles.length;i++)await tx.query("INSERT INTO cg03_process_step(process_id,ordinal,capability_key,protected_root_required,department_reviewer_role_id,department_realm_id) VALUES($1,$2,$3,$4,$5,$6)",[process.id,i+1,stagePermissions[i],i===2,roles[i],a.realmId]);
   await tx.query("INSERT INTO cg03_process_command(realm_id,actor_id,request_key,request_digest,process_id) VALUES($1,$2,$3,$4,$5)",[a.realmId,a.accountId,key,requestDigest,process.id]);
   return {status:"CONFIRMED"};
  });
 }
 async history(token:string,departmentRef:string){
  const target=uuid(departmentRef);
  return this.run(token,"foundation.departments.view",async(tx,a)=>{
   await this.source.guardDepartmentEvidence(tx,a,target,null,false);
   const rows=await tx.query<{caseNumber:string;stage:number;action:string;remarks:string;revision:number;roleName:string|null;status:string}>(`
    SELECT c.case_number AS "caseNumber",v.step_ordinal AS stage,v.action,v.safe_remarks AS remarks,
      v.accepted_case_revision AS revision,r.name AS "roleName",c.status
    FROM cg02_department_draft d
    JOIN cg03_case c ON c.realm_id=d.root_realm_id AND c.department_draft_id=d.id AND c.case_kind='DEPARTMENT_CREATION'
    JOIN cg03_case_decision v ON v.realm_id=c.realm_id AND v.case_id=c.id
    LEFT JOIN cg03_process_step st ON st.process_id=c.process_id AND st.ordinal=v.step_ordinal
    LEFT JOIN role r ON r.id=st.department_reviewer_role_id AND r.realm_id=c.realm_id
    WHERE d.root_realm_id=$1 AND d.department_ref=$2 AND d.status='APPROVED'
    ORDER BY c.department_source_revision DESC,v.accepted_case_revision DESC LIMIT 100`,[a.realmId,target]);
   return {items:rows.rows.map(r=>({...r,stageLabel:r.roleName?stageLabels[r.stage-1]??"Review":"Protected final review"}))};
  });
 }
 async creationOptions(token:string){
  return this.run(token,"foundation.departments.view",async(tx,a)=>{
   const route=await this.route(tx,a);
   let canBranches=false,canProjects=false;
   try{await this.identity.assertCurrent(tx,a,"foundation.branches.view");canBranches=true;}catch(e){if(!(e instanceof ForbiddenException))throw e;}
   try{await this.identity.assertCurrent(tx,a,"projects.view");await this.identity.assertCurrent(tx,a,"projects.manage");canProjects=true;}catch(e){if(!(e instanceof ForbiddenException))throw e;}
   const branches=canBranches?(await tx.query<{value:string;label:string;code:string}>(
    `SELECT id AS value,name AS label,branch_code AS code FROM branch WHERE root_realm_id=$1 AND status='ACTIVE' ORDER BY name,id LIMIT 100`,
    [a.realmId])).rows:[];
   const projects=canProjects?(await tx.query<{value:string;label:string;code:string;plannedBudgetMinor:string;status:string}>(
    `SELECT id AS value,title AS label,code_norm AS code,planned_budget_minor::text AS "plannedBudgetMinor",status
     FROM project WHERE root_realm_id=$1 AND department_ref IS NULL AND status NOT IN('COMPLETED','CANCELLED')
     ORDER BY title,id LIMIT 100`,[a.realmId])).rows:[];
   const stageReviewerOptions:{value:string;label:string}[][]=[[],[],[]];
   if(route){
    for(let i=0;i<route.stages.length;i++){
     const st=route.stages[i];
     stageReviewerOptions[i]=(await tx.query<{value:string;label:string}>(
      `SELECT DISTINCT acc.id AS value,acc.display_name AS label
       FROM account acc JOIN account_role ar ON ar.account_id=acc.id AND ar.realm_id=acc.realm_id AND ar.revoked_at IS NULL
       JOIN role rr ON rr.id=ar.role_id AND rr.realm_id=ar.realm_id AND rr.active
       WHERE acc.realm_id=$1 AND acc.id<>$2 AND acc.status='ACTIVE' AND ar.role_id=$3
         AND cg01_role_area_ready(ar.realm_id,ar.account_id,rr.area_level)
       ORDER BY acc.display_name,acc.id LIMIT 100`,
      [a.realmId,a.accountId,st.department_reviewer_role_id])).rows;
    }
   }
   return {eligibleBranches:branches,eligibleProjects:projects,stageReviewerOptions};
  });
 }
 async list(token:string,offset=0){
  if(!Number.isSafeInteger(offset)||offset<0||offset>10000)throw new BadRequestException("Check the application page");
  return this.run(token,"foundation.departments.view",async(tx,a)=>{
   let canConfigure=false;try{await this.identity.assertCurrent(tx,a,"approvals.review");await this.reviewer.verifyReviewer(tx,a,"approvals.review",true);canConfigure=true;}catch(e){if(!(e instanceof ForbiddenException))throw e;}
   const route=await this.route(tx,a);
   const roleOptions=canConfigure?(await tx.query<{value:string;label:string;protected:boolean;grants:string[]}>(`
     SELECT r.id AS value,r.name AS label,r.is_protected AS protected,ARRAY(SELECT g.capability_key FROM role_grant g WHERE g.role_id=r.id) AS grants
     FROM role r WHERE r.realm_id=$1 AND r.active ORDER BY r.name,r.id LIMIT 200`,[a.realmId])).rows:[];
   const rows=await tx.query<{draftRef:string;creatorRef:string;version:number;status:string;payload:Record<string,unknown>;caseRef:string|null;caseNumber:string|null;caseRevision:number|null;departmentRef:string|null;caseStatus:string|null;currentStep:number|null;stageRole:string|null;canReview:boolean;requiresPassword:boolean}>(`
    SELECT d.id AS "draftRef",d.creator_ref AS "creatorRef",d.version,d.status,r.payload,d.department_ref AS "departmentRef",
      c.id AS "caseRef",c.case_number AS "caseNumber",c.revision AS "caseRevision",c.status AS "caseStatus",c.current_step AS "currentStep",
      sr.name AS "stageRole",COALESCE(st.protected_root_required,false) AS "requiresPassword",
      (d.creator_ref<>$2 AND d.status='SUBMITTED' AND c.status IN('SUBMITTED','IN_REVIEW')
       AND NOT EXISTS(SELECT 1 FROM cg03_case_decision prior WHERE prior.case_id=c.id AND prior.actor_id=$2)
       AND (NULLIF(r.payload->'stageReviewers'->>(c.current_step-1),'') IS NULL OR (r.payload->'stageReviewers'->>(c.current_step-1))::uuid=$2)
       AND (st.department_reviewer_role_id IS NULL AND $3::boolean OR EXISTS(SELECT 1 FROM account_role ar JOIN role role_row ON role_row.id=ar.role_id AND role_row.realm_id=ar.realm_id
        WHERE ar.realm_id=$1 AND ar.account_id=$2 AND ar.revoked_at IS NULL AND role_row.active AND ar.role_id=st.department_reviewer_role_id
        AND cg01_role_area_ready(ar.realm_id,ar.account_id,role_row.area_level)
        AND (role_row.is_protected OR EXISTS(SELECT 1 FROM role_grant g WHERE g.role_id=role_row.id AND g.capability_key=st.capability_key))
        AND (NOT st.protected_root_required OR role_row.is_protected)))) AS "canReview"
    FROM cg02_department_draft d JOIN cg02_department_draft_revision r ON r.root_realm_id=d.root_realm_id AND r.draft_id=d.id AND r.version=d.version
    LEFT JOIN cg03_case c ON c.realm_id=d.root_realm_id AND c.department_draft_id=d.id AND c.department_source_revision=d.version AND c.case_kind='DEPARTMENT_CREATION'
    LEFT JOIN cg03_process_step st ON st.process_id=c.process_id AND st.ordinal=c.current_step
    LEFT JOIN role sr ON sr.id=st.department_reviewer_role_id AND sr.realm_id=d.root_realm_id
    WHERE d.root_realm_id=$1 AND (d.creator_ref=$2 OR ($3::boolean AND d.status IN('SUBMITTED','APPROVED','RETURNED','REJECTED'))
      OR (d.status='SUBMITTED' AND EXISTS(SELECT 1 FROM account_role ar JOIN role rr ON rr.id=ar.role_id AND rr.realm_id=ar.realm_id
          WHERE ar.realm_id=$1 AND ar.account_id=$2 AND ar.revoked_at IS NULL AND rr.active AND ar.role_id=st.department_reviewer_role_id AND cg01_role_area_ready(ar.realm_id,ar.account_id,rr.area_level))))
    ORDER BY d.updated_at DESC,d.id DESC LIMIT 26 OFFSET $4`,[a.realmId,a.accountId,canConfigure,offset]);
   const slice=rows.rows.slice(0,25);
   const accRefs=new Set<string>(),brRefs=new Set<string>(),prRefs=new Set<string>();
   for(const item of slice){
    const p=item.payload as {headRef?:string|null;teamMembers?:{accountRef:string}[];branchRefs?:string[];projectAllocations?:{projectRef:string}[];stageReviewers?:(string|null)[]};
    if(p.headRef)accRefs.add(p.headRef);
    for(const m of p.teamMembers??[])accRefs.add(m.accountRef);
    for(const rv of p.stageReviewers??[])if(rv)accRefs.add(rv);
    for(const b of p.branchRefs??[])brRefs.add(b);
    for(const pr of p.projectAllocations??[])prRefs.add(pr.projectRef);
   }
   const accLabels=accRefs.size?await this.identity.accountLabels(tx,a,[...accRefs]):{};
   const brRows=brRefs.size?(await tx.query<{id:string;name:string;branch_code:string}>("SELECT id,name,branch_code FROM branch WHERE root_realm_id=$1 AND id=ANY($2::uuid[])",[a.realmId,[...brRefs]])).rows:[];
   const brMap=Object.fromEntries(brRows.map(b=>[b.id,{name:b.name,branchCode:b.branch_code}]));
   const prRows=prRefs.size?(await tx.query<{id:string;title:string;code_norm:string}>("SELECT id,title,code_norm FROM project WHERE root_realm_id=$1 AND id=ANY($2::uuid[])",[a.realmId,[...prRefs]])).rows:[];
   const prMap=Object.fromEntries(prRows.map(p=>[p.id,{title:p.title,code:p.code_norm}]));
   return {items:slice.map(({creatorRef,...r})=>{
    const p=r.payload as {headRef?:string|null;teamMembers?:{accountRef:string;officeRole:string}[];branchRefs?:string[];projectAllocations?:{projectRef:string;allocatedBudgetMinor:string|null}[];stageReviewers?:(string|null)[]};
    return {...r,
     headDisplayName:p.headRef?accLabels[p.headRef]??null:null,
     teamMemberLabels:(p.teamMembers??[]).map(m=>({accountRef:m.accountRef,displayName:accLabels[m.accountRef]??"Staff account",officeRole:m.officeRole})),
     branchLabels:(p.branchRefs??[]).map(b=>({branchRef:b,name:brMap[b]?.name??"Branch",branchCode:brMap[b]?.branchCode??""})),
     projectLabels:(p.projectAllocations??[]).map(pr=>({projectRef:pr.projectRef,title:prMap[pr.projectRef]?.title??"Project",code:prMap[pr.projectRef]?.code??"",allocatedBudgetMinor:pr.allocatedBudgetMinor})),
     reviewerLabels:(p.stageReviewers??[null,null,null]).map(rv=>rv?accLabels[rv]??"Assigned reviewer":null),
     stageLabel:r.currentStep?stageLabels[r.currentStep-1]??"Review":null,
     canEdit:creatorRef===a.accountId&&["DRAFT","RETURNED","REJECTED"].includes(r.status),
     canSubmit:creatorRef===a.accountId&&r.status==="DRAFT",
     canReview:r.canReview===true
    };
   }),nextOffset:rows.rows.length>25?offset+25:null,canConfigure,route:route?.stages.map(st=>({roleRef:st.department_reviewer_role_id,roleName:st.roleName,label:stageLabels[st.ordinal-1]}))??null,roleOptions:stagePermissions.map((permission,i)=>roleOptions.filter(r=>(r.protected||r.grants.includes(permission)&&r.grants.includes("foundation.departments.view"))&&(i!==2||r.protected)).map(({value,label})=>({value,label})))};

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
   const process=await this.route(tx,a);
   if(!process)throw new ConflictException("Configure the three department approval stages before submitting");
   const candidates:string[][]=[];
   for(const stage of process.stages){
    await this.roleEligible(tx,a,stage.department_reviewer_role_id!,stage.ordinal);
    const users=(await tx.query<{id:string}>(`SELECT DISTINCT acc.id FROM account acc JOIN account_role ar ON ar.account_id=acc.id AND ar.realm_id=acc.realm_id AND ar.revoked_at IS NULL
       JOIN role rr ON rr.id=ar.role_id AND rr.realm_id=ar.realm_id AND rr.active
       WHERE acc.realm_id=$1 AND acc.id<>$2 AND acc.status='ACTIVE' AND ar.role_id=$3 AND cg01_role_area_ready(ar.realm_id,ar.account_id,rr.area_level) LIMIT 101`,[a.realmId,a.accountId,stage.department_reviewer_role_id])).rows;
    candidates.push(users.map(x=>x.id));
   }
   // Source row is locked: CG19 cannot confirm more draft evidence once submitted.
   if((await tx.query("SELECT 1 FROM cg19_upload_intent WHERE realm_id=$1 AND department_draft_id=$2 AND owner_kind='CG02_DEPARTMENT_DRAFT' AND status IN('INITIATED','VERIFYING','UNKNOWN') AND reserved_until>now() LIMIT 1",[a.realmId,target])).rowCount)
    throw new ConflictException("Finish verification of the original document upload before submitting");
   const source=await this.source.submitDepartmentDraftSource(tx,a,target,expected);
   const assigned=source.payload.stageReviewers??[null,null,null];
   for(let i=0;i<3;i++){
    if(assigned[i]&&!candidates[i].includes(assigned[i]!))
     throw new ConflictException("Assigned reviewer for "+stageLabels[i]+" is not currently eligible");
   }
   if(!candidates[0].some(r0=>(!assigned[0]||r0===assigned[0])&&candidates[1].some(r1=>r1!==r0&&(!assigned[1]||r1===assigned[1])&&candidates[2].some(r2=>r2!==r0&&r2!==r1&&(!assigned[2]||r2===assigned[2])))))
    throw new ConflictException("Three different eligible reviewers besides the submitter must be available");
   const prev=(await tx.query<{id:string}>("SELECT id FROM cg03_case WHERE realm_id=$1 AND department_draft_id=$2 AND case_kind='DEPARTMENT_CREATION' AND status IN('RETURNED','REJECTED') ORDER BY department_source_revision DESC LIMIT 1",[a.realmId,target])).rows[0]?.id??null;
   const created=(await tx.query<Case>(`INSERT INTO cg03_case(realm_id,case_number,process_id,process_version,proposer_id,target_account_id,target_role_id,account_name_snapshot,role_name_snapshot,expected_access_version,expected_role_revision,proposal_revision,proposal_digest,request_digest,request_key,case_kind,department_draft_id,department_source_revision,department_source_digest,previous_case_id)
    VALUES($1,'CG-AP-'||lpad(nextval('cg03_public_case_sequence')::text,6,'0'),$2,$3,$4,NULL,NULL,$5,'Department creation',NULL,NULL,$6,$7,$8,$9,'DEPARTMENT_CREATION',$10,$6,$7,$11) RETURNING *`,[a.realmId,process.id,process.version,a.accountId,source.payload.name,expected,source.source_digest,requestDigest,key,target,prev])).rows[0];
   await this.event(tx,a,created.id,prev?"CORRECTED":"SUBMITTED");
   return {status:created.status,caseNumber:created.case_number};
  });
 }
 async decide(token:string,caseRef:string,raw:unknown){
  const target=uuid(caseRef),x=fields(raw,["requestKey","expectedRevision","action","remarks","currentPassword"]),key=uuid(x.requestKey),expected=version(x.expectedRevision);
  if(x.action!=="APPROVE"&&x.action!=="RETURN"&&x.action!=="REJECT"&&x.action!=="FORWARD")throw new BadRequestException("Choose a decision");
  const action=x.action;
  if(typeof x.remarks!=="string"||x.remarks.length>500||(/[\u0000-\u001f\u007f]/.test(x.remarks))||(action!=="APPROVE"&&x.remarks.trim().length<3)||typeof x.currentPassword!=="string"||Buffer.byteLength(x.currentPassword,"utf8")>1024)throw new BadRequestException("Check the decision and remarks");
  const remarks=x.remarks.trim(),password=x.currentPassword,requestDigest=hash([target,expected,action,remarks]);
  return this.run(token,"foundation.departments.view",async(tx,a)=>{
   await tx.query("SELECT id FROM access_realm WHERE id=$1 AND realm_key='FOUNDATION_ROOT' FOR UPDATE",[a.realmId]);
   const c=(await tx.query<Case>("SELECT * FROM cg03_case WHERE realm_id=$1 AND id=$2 AND case_kind='DEPARTMENT_CREATION' FOR UPDATE",[a.realmId,target])).rows[0];
   if(!c)throw new NotFoundException("Department approval unavailable");
   if(c.proposer_id===a.accountId)throw new ForbiddenException("A reviewer must differ from the submitter");
   const prior=(await tx.query<{actor_id:string;request_digest:string;step_ordinal:number}>("SELECT actor_id,request_digest,step_ordinal FROM cg03_case_decision WHERE realm_id=$1 AND case_id=$2 AND request_key=$3",[a.realmId,target,key])).rows[0];
   const stage=(await tx.query<Stage>("SELECT ordinal,capability_key,protected_root_required,department_reviewer_role_id FROM cg03_process_step WHERE process_id=$1 AND ordinal=$2 FOR SHARE",[c.process_id,prior?.step_ordinal??c.current_step])).rows[0];
   if(!stage)throw stale();
   await this.checkReviewer(tx,a,stage);
   const draftRow=await this.source.guardDepartmentDraft(tx,a,c.department_draft_id,false);
   const pinnedReviewer=draftRow.payload.stageReviewers?.[stage.ordinal-1]??null;
   if(pinnedReviewer&&pinnedReviewer!==a.accountId)throw new ForbiddenException("This approval stage is assigned to another reviewer");
   if(prior){if(prior.actor_id!==a.accountId||prior.request_digest!==requestDigest)throw stale();return {status:c.status};}
   if(!["SUBMITTED","IN_REVIEW"].includes(c.status)||c.revision!==expected)throw stale();
   if((await tx.query("SELECT 1 FROM cg03_case_decision WHERE case_id=$1 AND actor_id=$2 LIMIT 1",[target,a.accountId])).rowCount)throw new ForbiddenException("A different reviewer must decide each stage");
   if(stage.protected_root_required){
    if(action==="FORWARD")throw new BadRequestException("The final reviewer must approve, return or reject");
    if(password.length<8)throw new BadRequestException("Enter your current Foundation password");
    await this.sessions.limitFoundationRootProof(a);
    await this.sessions.requireFreshFoundationRootProof(tx,a,password);
   }
   const status=action==="RETURN"?"RETURNED":action==="REJECT"?"REJECTED":stage.protected_root_required?"PENDING_OWNER":"IN_REVIEW";
   const nextStep=status==="IN_REVIEW"?c.current_step+1:c.current_step;
   if(status==="IN_REVIEW"&&!(await tx.query("SELECT 1 FROM cg03_process_step WHERE process_id=$1 AND ordinal=$2",[c.process_id,nextStep])).rowCount)throw stale();
   await tx.query("UPDATE cg03_case SET status=$3,revision=revision+1,updated_at=now(),current_step=$4 WHERE realm_id=$1 AND id=$2",[a.realmId,target,status,nextStep]);
   await tx.query("INSERT INTO cg03_case_decision(realm_id,case_id,actor_id,action,step_ordinal,expected_case_revision,accepted_case_revision,request_key,request_digest,safe_remarks,fresh_password_verified_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,CASE WHEN $11::boolean THEN now() ELSE NULL END)",[a.realmId,target,a.accountId,action,c.current_step,expected,expected+1,key,requestDigest,remarks,stage.protected_root_required]);
   await this.event(tx,a,target,status==="PENDING_OWNER"?"FINAL_APPROVED":status==="IN_REVIEW"?(action==="FORWARD"?"FORWARDED":"APPROVED"):status,remarks,c.current_step);
   let departmentRef:string|null=null;
   if(status!=="IN_REVIEW"&&action!=="FORWARD")departmentRef=await this.source.applyDepartmentDraftDecision(tx,a,c.department_draft_id,c.department_source_revision,c.department_source_digest,c.id,action);
   if(status==="PENDING_OWNER"){await tx.query("UPDATE cg03_case SET status='OWNER_COMPLETED',revision=revision+1,updated_at=now() WHERE realm_id=$1 AND id=$2",[a.realmId,target]);await this.event(tx,a,target,"OWNER_COMPLETED","",c.current_step);}
   return {status:status==="PENDING_OWNER"?"OWNER_COMPLETED":status,departmentRef};
  });
 }
}
