import {BadRequestException,ConflictException,ForbiddenException,Inject,Injectable,NotFoundException} from "@nestjs/common";
import {createHash} from "node:crypto";
import type {Pool,PoolClient} from "pg";
import {DATABASE} from "../../../core/infrastructure/database.module";
import {SessionService} from "../../cg-01-identity-access/application/session.service";
import {FoundationStructureIdentityFacade} from "../../cg-01-identity-access/application/foundation-structure-identity.facade";
import type {VerifiedFoundationActor as Actor} from "../../cg-01-identity-access/public-api";
import {BranchSourceFacade} from "../../cg-02-foundation-structure/application/branch-source.facade";
import {CampaignLinkSourceFacade} from "../../cg-05-projects-field-operations/application/campaign-link-source.facade";
import {conflict,nextCursor,optionalRef,parseChange,parseLink,parseListQuery,parseProfile,ageOnDate,profileAgeGroup,parseRevoke,parseUnlink,ref,type BenefitItemInput} from "../domain/beneficiary-input";

type Row={
 id:string;root_realm_id:string;branch_scope_id:string|null;display_ref:string;
 private_name:string;contact_mobile:string|null;representative_name:string|null;
 representative_contact:string|null;state_ref:string;district_ref:string|null;block_ref:string|null;beneficiary_category:string|null;
 beneficiary_type:string;gender:string;age_group:string;consent_kind:string;
 consent_purpose:string;consent_acknowledged_at:Date;consent_revoked_at:Date|null;
 verification_state:string;lifecycle_state:string;profile_revision:number;
 verification_case_ref:string|null;alternate_mobile:string|null;private_email:string|null;village_label:string|null;private_address:string|null;guardian_name:string|null;mother_name:string|null;guardian_occupation:string|null;annual_family_income:string|null;income_group:string|null;remarks:string|null;benefit_scheme:string|null;assistance_type:string|null;planned_benefit_amount_minor:string|null;date_of_birth:string|null;identity_proof_type:string|null;identity_proof_last_four:string|null;created_by:string;created_at:Date;updated_at:Date;
};
type Scope={all:boolean;branches:{value:string;label:string}[]};
const digest=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const summaryColumns="id,root_realm_id,branch_scope_id,display_ref,private_name,contact_mobile,representative_name,"+
 "representative_contact,state_ref,district_ref,block_ref,beneficiary_category,beneficiary_type,gender,age_group,consent_kind,"+
 "consent_purpose,consent_acknowledged_at,consent_revoked_at,verification_state,lifecycle_state,"+
 "profile_revision,verification_case_ref,created_by,created_at,updated_at";
const columns=summaryColumns+",alternate_mobile,private_email,village_label,private_address,guardian_name,mother_name,guardian_occupation,annual_family_income,income_group,remarks,benefit_scheme,assistance_type,planned_benefit_amount_minor::text AS planned_benefit_amount_minor,date_of_birth::text AS date_of_birth,identity_proof_type,identity_proof_last_four";
@Injectable()
export class BeneficiariesService{
 constructor(@Inject(DATABASE)private readonly db:Pool,private readonly sessions:SessionService,
  private readonly identity:FoundationStructureIdentityFacade,
  private readonly branches:BranchSourceFacade,
  private readonly projects:CampaignLinkSourceFacade){}
 private async run<T>(token:string,action:string,work:(tx:PoolClient,a:Actor)=>Promise<T>,snapshot=false):Promise<T>{
  const a=await this.sessions.requireAction(token,action),tx=await this.db.connect();
  try{
   await tx.query(snapshot?"BEGIN ISOLATION LEVEL REPEATABLE READ":"BEGIN");await this.identity.assertCurrent(tx,a,action);
   const result=await work(tx,a);await tx.query("COMMIT");return result;
  }catch(e){
   try{await tx.query("ROLLBACK");}catch{/* Preserve first error. */}
   const code=e&&typeof e==="object"&&"code" in e?String(e.code):"";
   if(["23505","40001","40P01","55P03","23514","23503"].includes(code))
    throw conflict();
   throw e;
  }finally{tx.release();}
 }
 private async scope(tx:PoolClient,a:Actor):Promise<Scope>{
  return this.branches.projectBranchScope(tx,a);
 }
 private async row(tx:PoolClient,a:Actor,id:string,write=false):Promise<Row>{
  const source=(await tx.query<Row>("SELECT "+columns+" FROM beneficiary WHERE root_realm_id=$1 AND id=$2 "+
   (write?"FOR UPDATE":"FOR SHARE"),[a.realmId,ref(id)])).rows[0];
  if(!source)throw new NotFoundException("Beneficiary unavailable");
  const allowed=await this.scope(tx,a);
  if(source.branch_scope_id===null?!allowed.all:
   !allowed.all&&!allowed.branches.some(b=>b.value===source.branch_scope_id))
   throw new NotFoundException("Beneficiary unavailable");
  if(write)await this.branches.projectBranch(tx,a,source.branch_scope_id);
  return source;
 }
 private view(r:Row){
  const revoked=r.consent_revoked_at!==null;
  return {ref:r.id,reference:r.display_ref,name:revoked?"Consent withdrawn":r.private_name,
   contactMobile:revoked?null:r.contact_mobile,
   representativeName:revoked?null:r.representative_name,
   representativeContact:revoked?null:r.representative_contact,
   branchRef:r.branch_scope_id,stateRef:revoked?"":r.state_ref,districtRef:revoked?null:r.district_ref,blockRef:revoked?null:r.block_ref,beneficiaryCategory:revoked?null:r.beneficiary_category,
   beneficiaryType:revoked?"Restricted":r.beneficiary_type,gender:revoked?"NOT_SPECIFIED":r.gender,ageGroup:revoked?"NOT_SPECIFIED":r.age_group,
   consentKind:revoked?"NOT_SPECIFIED":r.consent_kind,consentPurpose:revoked?null:r.consent_purpose,
   consentAcknowledgedAt:revoked?null:r.consent_acknowledged_at,consentRevoked:revoked,
   verification:r.verification_state,lifecycle:r.lifecycle_state,
   revision:r.profile_revision,createdAt:r.created_at,updatedAt:r.updated_at};
 }
 private privateExtras(r:Row){
  const revoked=r.consent_revoked_at!==null;
  return {identityProofType:revoked?null:r.identity_proof_type??null,identityProofLastFour:revoked?null:r.identity_proof_last_four??null,dateOfBirth:revoked?null:r.date_of_birth??null,alternateMobile:revoked?null:r.alternate_mobile??null,email:revoked?null:r.private_email??null,village:revoked?null:r.village_label??null,address:revoked?null:r.private_address??null,guardianName:revoked?null:r.guardian_name??null,motherName:revoked?null:r.mother_name??null,guardianOccupation:revoked?null:r.guardian_occupation??null,annualFamilyIncome:revoked?null:r.annual_family_income??null,incomeGroup:revoked?null:r.income_group??null,remarks:revoked?null:r.remarks??null,benefitScheme:revoked?null:r.benefit_scheme??null,assistanceType:revoked?null:r.assistance_type??null,plannedBenefitAmountMinor:revoked?null:r.planned_benefit_amount_minor??null};
 }
 private async readBenefitItems(tx:PoolClient,r:Row){
  if(r.consent_revoked_at!==null)return [];
  return (await tx.query<{ref:string;lineOrder:number;itemLabel:string;quantity:string;unitAmountMinor:string;totalAmountMinor:string}>(
   'SELECT id AS ref,line_order AS "lineOrder",item_label AS "itemLabel",quantity::text,unit_amount_minor::text AS "unitAmountMinor",total_amount_minor::text AS "totalAmountMinor" FROM beneficiary_benefit_item WHERE root_realm_id=$1 AND beneficiary_id=$2 ORDER BY line_order ASC',
   [r.root_realm_id,r.id])).rows;
 }
 private async saveBenefitItems(tx:PoolClient,rootRealmId:string,beneficiaryId:string,items:readonly BenefitItemInput[]){
  await tx.query("DELETE FROM beneficiary_benefit_item WHERE root_realm_id=$1 AND beneficiary_id=$2",[rootRealmId,beneficiaryId]);
  for(const item of items){
   await tx.query(
    "INSERT INTO beneficiary_benefit_item(root_realm_id,beneficiary_id,line_order,item_label,quantity,unit_amount_minor,total_amount_minor) VALUES($1,$2,$3,$4,$5,$6,$7)",
    [rootRealmId,beneficiaryId,item.lineOrder,item.itemLabel,item.quantity,item.unitAmountMinor,item.totalAmountMinor]);
  }
 }
 private async area(tx:PoolClient,a:Actor,branch:string|null,state:string,district:string|null,block:string|null){
  await this.branches.beneficiaryBlock(tx,a,state,district,block);
  await this.branches.projectBranch(tx,a,branch);
  if(!branch)return;
  // A staff-assigned branch may not attach a person to an unrelated state/district.
  const result=(await tx.query<{level:string;id:string}>(
   "WITH RECURSIVE path AS (SELECT g.id,g.parent_area_id,g.level,1 AS depth "+
   "FROM branch b JOIN geography_area g ON g.id=b.geography_area_id AND g.root_realm_id=b.root_realm_id "+
   "WHERE b.root_realm_id=$1 AND b.id=$2 AND b.status='ACTIVE' "+
   "UNION ALL SELECT g.id,g.parent_area_id,g.level,p.depth+1 FROM path p "+
   "JOIN geography_area g ON g.id=p.parent_area_id AND g.root_realm_id=$1 AND g.status='ACTIVE' "+
   "WHERE p.depth<8) SELECT id,level FROM path", [a.realmId,branch])).rows;
  if(!result.some(x=>x.id===state)||
   result.some(x=>x.level==="DISTRICT")&&!!district&&!result.some(x=>x.id===district)||
   result.some(x=>x.level==="BLOCK")&&!!block&&!result.some(x=>x.id===block))
   throw new ForbiddenException("Choose a beneficiary area within the assigned branch");
 }
 private async original(tx:PoolClient,a:Actor,key:string,action:string,hash:string,target?:string){
  await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",
   ["CG06:"+a.realmId+":"+a.accountId+":"+key]);
  const prev=(await tx.query<{beneficiary_id:string;result_revision:number;payload_digest:string;action:string}>(
   "SELECT beneficiary_id,result_revision,payload_digest,action FROM beneficiary_command "+
   "WHERE root_realm_id=$1 AND actor_ref=$2 AND request_key=$3",
   [a.realmId,a.accountId,key])).rows[0];
  if(!prev)return null;
  if(prev.action!==action||prev.payload_digest!==hash||target&&target!==prev.beneficiary_id)
   throw conflict();
  await this.row(tx,a,prev.beneficiary_id);
  return {ref:prev.beneficiary_id,revision:prev.result_revision,replayed:true,status:"CONFIRMED"};
 }
 private async recorded(tx:PoolClient,a:Actor,key:string,action:string,hash:string,row:Row,reason=""){
  await tx.query("INSERT INTO beneficiary_command(root_realm_id,actor_ref,request_key,action,payload_digest,beneficiary_id,result_revision,reason) "+
   "VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
   [a.realmId,a.accountId,key,action,hash,row.id,row.profile_revision,reason]);
  return {ref:row.id,reference:row.display_ref,revision:row.profile_revision,replayed:false,status:"CONFIRMED"};
 }
 async options(token:string,stateInput:unknown,districtInput?:unknown){
  const state=optionalRef(stateInput),district=optionalRef(districtInput);
  return this.run(token,"beneficiaries.view",async(tx,a)=>{
   const scope=await this.scope(tx,a);
   let canFilterProjects=false;
   try{await this.identity.assertCurrent(tx,a,"projects.view");canFilterProjects=true;}catch(e){if(!(e instanceof ForbiddenException))throw e;}
   return {canManageFoundation:scope.all,canFilterProjects,branches:scope.branches.map(({value,label})=>({value,label})),
    states:await this.branches.projectGeographyOptions(tx,a,null),
    districts:state?await this.branches.projectGeographyOptions(tx,a,state):[],
    blocks:district?await this.branches.beneficiaryBlockOptions(tx,a,state,district):[]};
  });
 }
 async projectFilterOptions(token:string,branchInput:unknown,searchInput:unknown){
  const branch=optionalRef(branchInput),q=searchInput??"";
  if(typeof q!=="string"||q.length>80)throw new BadRequestException("Check project search");
  return this.run(token,"beneficiaries.view",async(tx,a)=>this.projects.beneficiaryProjectFilterOptions(tx,a,branch,q.trim()));
 }
 async projectOptions(token:string,branchInput:unknown,searchInput:unknown){
  const branch=optionalRef(branchInput);
  if(searchInput!==undefined&&typeof searchInput!=="string")
   throw new BadRequestException("Check project search");
  const q=(searchInput??"") as string;
  if(q.length>80)throw new BadRequestException("Narrow project search");
  return this.run(token,"beneficiaries.projects.manage",async(tx,a)=>{
   await this.identity.assertCurrent(tx,a,"beneficiaries.view");
   await this.identity.assertCurrent(tx,a,"projects.view");
   const result=await this.projects.options(tx,a,branch,q);
   return result.projects;
  });
 }
 /** Advisory only: two people may share a phone, and there is never an auto-merge. */
 async duplicateSuggestions(token:string,input:{branchRef?:unknown;name?:unknown;contactMobile?:unknown;excludeRef?:unknown}){
  const branch=optionalRef(input.branchRef),exclude=optionalRef(input.excludeRef);
  const name=input.name===undefined?"":input.name;
  const mobile=input.contactMobile===undefined?"":input.contactMobile;
  if(typeof name!=="string"||name.length>80||typeof mobile!=="string"||mobile.length>16)
   throw new BadRequestException("Check beneficiary search details");
  const q=name.trim().length>=3?name.trim().toLowerCase():"",phone=mobile.trim();
  if(phone.length&& !/^[+][1-9][0-9]{7,14}$/.test(phone))
   throw new BadRequestException("Check the contact including country code");
  return this.run(token,"beneficiaries.manage",async(tx,a)=>{
   await this.identity.assertCurrent(tx,a,"beneficiaries.view");
   await this.branches.projectBranch(tx,a,branch);
   if(q.length<3&&phone.length===0)return {items:[],advisory:true,hasMore:false};
   const rows=(await tx.query<{id:string;display_ref:string;private_name:string;beneficiary_type:string;contact_mobile:string|null}>(`
    SELECT id,display_ref,private_name,beneficiary_type,contact_mobile
    FROM beneficiary WHERE root_realm_id=$1
      AND branch_scope_id IS NOT DISTINCT FROM $2::uuid
      AND consent_revoked_at IS NULL
      AND ($3::uuid IS NULL OR id<>$3)
      AND (($4<>'' AND strpos(lower(private_name),$4)>0) OR ($5<>'' AND contact_mobile=$5))
    ORDER BY created_at DESC,id DESC LIMIT 6`,
    [a.realmId,branch,exclude,q,phone])).rows;
   const mask=(value:string)=>value.split(/\s+/).map(part=>part.slice(0,1)+"•••").join(" ");
   return {advisory:true,items:rows.slice(0,5).map(row=>({
    reference:row.display_ref,maskedName:mask(row.private_name),
    beneficiaryType:row.beneficiary_type,contactMatches:phone.length>0&&row.contact_mobile===phone
   })),hasMore:rows.length>5};
  });
 }
 async create(token:string,raw:unknown){
  const v=parseProfile(raw,true),hash=digest(v);
  return this.run(token,"beneficiaries.manage",async(tx,a)=>{
   await this.identity.assertCurrent(tx,a,"beneficiaries.view");
   const past=await this.original(tx,a,v.key,"CREATE",hash);if(past)return past;
   await this.area(tx,a,v.branch,v.state,v.district,v.block);
   const initialProjects=v.initialProjectRefs??[];
   if(initialProjects.length){
    await this.identity.assertCurrent(tx,a,"beneficiaries.projects.manage");
    for(const project of initialProjects)await this.projects.requireCurrent(tx,a,v.branch,project,null);
   }
   const display=(await tx.query<{code:string}>(
    "SELECT 'BEN-'||lpad(nextval('cg06_beneficiary_display_seq')::text,7,'0') AS code")).rows[0].code;
   const r=(await tx.query<Row>("INSERT INTO beneficiary "+
    "(root_realm_id,branch_scope_id,display_ref,private_name,contact_mobile,representative_name,"+
    "representative_contact,state_ref,district_ref,block_ref,beneficiary_category,beneficiary_type,gender,age_group,consent_kind,"+
    "consent_purpose,consent_acknowledged_at,created_by,updated_by,alternate_mobile,private_email,village_label,private_address,guardian_name,mother_name,guardian_occupation,annual_family_income,income_group,remarks,benefit_scheme,assistance_type,planned_benefit_amount_minor,date_of_birth,identity_proof_type,identity_proof_last_four) "+
    "VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,clock_timestamp(),$17,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33) RETURNING "+columns,
    [a.realmId,v.branch,display,v.name,v.contact,v.representative,v.representativeContact,v.state,v.district,
     v.block,v.category,v.beneficiaryType,v.gender,profileAgeGroup(v,v.dateOfBirth),v.consentKind,v.purpose,a.accountId,v.alternateMobile??null,v.email??null,v.village??null,v.address??null,v.guardianName??null,v.motherName??null,v.guardianOccupation??null,v.annualFamilyIncome??null,v.incomeGroup??null,v.remarks??null,v.benefitScheme??null,v.assistanceType??null,v.plannedBenefitAmountMinor??null,v.dateOfBirth??null,v.identityProofType??null,v.identityProofLastFour??null])).rows[0];
   if(v.benefitItems?.length)await this.saveBenefitItems(tx,a.realmId,r.id,v.benefitItems);
   for(const project of initialProjects)await tx.query("INSERT INTO beneficiary_project_link(root_realm_id,beneficiary_id,project_ref,"+
    "branch_scope_id,linked_by,source_revision) VALUES($1,$2,$3,$4,$5,$6)",
    [a.realmId,r.id,project,v.branch,a.accountId,r.profile_revision]);
   return this.recorded(tx,a,v.key,"CREATE",hash,r);
  });
 }
 async edit(token:string,id:string,raw:unknown){
  const target=ref(id),v=parseProfile(raw,false),hash=digest([target,v]);
  return this.run(token,"beneficiaries.manage",async(tx,a)=>{
   await this.identity.assertCurrent(tx,a,"beneficiaries.view");
   const past=await this.original(tx,a,v.key,"EDIT",hash,target);if(past)return past;
   const before=await this.row(tx,a,target,true);
   if(before.profile_revision!==v.expected||before.consent_revoked_at||before.lifecycle_state!=="ACTIVE")
    throw conflict();
   await this.area(tx,a,before.branch_scope_id,v.state,v.district,v.block);
   const r=(await tx.query<Row>("UPDATE beneficiary SET private_name=$3,contact_mobile=$4,representative_name=$5,"+
    "representative_contact=$6,state_ref=$7,district_ref=$8,beneficiary_type=$9,gender=$10,age_group=$11,block_ref=$16,beneficiary_category=$17,"+
    "alternate_mobile=CASE WHEN $18::boolean THEN $19::text ELSE alternate_mobile END,private_email=CASE WHEN $20::boolean THEN $21::text ELSE private_email END,village_label=CASE WHEN $22::boolean THEN $23::text ELSE village_label END,private_address=CASE WHEN $24::boolean THEN $25::text ELSE private_address END,mother_name=CASE WHEN $26::boolean THEN $27::text ELSE mother_name END,guardian_occupation=CASE WHEN $28::boolean THEN $29::text ELSE guardian_occupation END,annual_family_income=CASE WHEN $30::boolean THEN $31::numeric ELSE annual_family_income END,income_group=CASE WHEN $32::boolean THEN $33::text ELSE income_group END,date_of_birth=CASE WHEN $34::boolean THEN $35::date ELSE date_of_birth END,identity_proof_type=CASE WHEN $36::boolean THEN $37::text ELSE identity_proof_type END,identity_proof_last_four=CASE WHEN $36::boolean THEN $38::text ELSE identity_proof_last_four END,"+
    "guardian_name=CASE WHEN $39::boolean THEN $40::text ELSE guardian_name END,remarks=CASE WHEN $41::boolean THEN $42::text ELSE remarks END,benefit_scheme=CASE WHEN $43::boolean THEN $44::text ELSE benefit_scheme END,assistance_type=CASE WHEN $45::boolean THEN $46::text ELSE assistance_type END,planned_benefit_amount_minor=CASE WHEN $47::boolean THEN $48::bigint ELSE planned_benefit_amount_minor END,"+
    "consent_kind=$12,consent_purpose=$13,consent_acknowledged_at=clock_timestamp(),"+
    "verification_state='DRAFT',verification_case_ref=NULL,profile_revision=profile_revision+1,"+
    "updated_by=$14,updated_at=clock_timestamp() WHERE root_realm_id=$1 AND id=$2 AND profile_revision=$15 "+
    "RETURNING "+columns,[a.realmId,target,v.name,v.contact,v.representative,v.representativeContact,
    v.state,v.district,v.beneficiaryType,v.gender,profileAgeGroup(v,v.dateOfBirth===undefined?before.date_of_birth:v.dateOfBirth),v.consentKind,v.purpose,a.accountId,v.expected,v.block,v.category,v.alternateMobile!==undefined,v.alternateMobile??null,v.email!==undefined,v.email??null,v.village!==undefined,v.village??null,v.address!==undefined,v.address??null,v.motherName!==undefined,v.motherName??null,v.guardianOccupation!==undefined,v.guardianOccupation??null,v.annualFamilyIncome!==undefined,v.annualFamilyIncome??null,v.incomeGroup!==undefined,v.incomeGroup??null,v.dateOfBirth!==undefined,v.dateOfBirth??null,v.identityProofType!==undefined,v.identityProofType??null,v.identityProofLastFour!==undefined?v.identityProofLastFour??null:null,v.guardianName!==undefined,v.guardianName??null,v.remarks!==undefined,v.remarks??null,v.benefitScheme!==undefined,v.benefitScheme??null,v.assistanceType!==undefined,v.assistanceType??null,v.plannedBenefitAmountMinor!==undefined,v.plannedBenefitAmountMinor??null])).rows[0];
   if(!r)throw conflict();
   if(v.benefitItems!==undefined)await this.saveBenefitItems(tx,a.realmId,r.id,v.benefitItems);
   return this.recorded(tx,a,v.key,"EDIT",hash,r);
  });
 }
 async changeLifecycle(token:string,id:string,raw:unknown){
  const target=ref(id),v=parseChange(raw),hash=digest([target,v]);
  return this.run(token,"beneficiaries.lifecycle.manage",async(tx,a)=>{
   await this.identity.assertCurrent(tx,a,"beneficiaries.view");
   const past=await this.original(tx,a,v.key,"LIFECYCLE",hash,target);if(past)return past;
   const before=await this.row(tx,a,target,true);
   if(before.profile_revision!==v.expected||before.lifecycle_state===v.lifecycle||before.consent_revoked_at)throw conflict();
   const r=(await tx.query<Row>("UPDATE beneficiary SET lifecycle_state=$3,"+
    "verification_state=CASE WHEN verification_state='SUBMITTED' THEN 'DRAFT' ELSE verification_state END,"+
    "verification_case_ref=CASE WHEN verification_state='SUBMITTED' THEN NULL ELSE verification_case_ref END,"+
    "profile_revision=profile_revision+1,"+
    "updated_by=$4,updated_at=clock_timestamp() WHERE root_realm_id=$1 AND id=$2 "+
    "RETURNING "+columns,[a.realmId,target,v.lifecycle,a.accountId])).rows[0];
   return this.recorded(tx,a,v.key,"LIFECYCLE",hash,r,v.reason);
  });
 }
 async revokeConsent(token:string,id:string,raw:unknown){
  const target=ref(id),v=parseRevoke(raw),hash=digest([target,v]);
  return this.run(token,"beneficiaries.consent.revoke",async(tx,a)=>{
   await this.identity.assertCurrent(tx,a,"beneficiaries.view");
   const past=await this.original(tx,a,v.key,"REVOKE_CONSENT",hash,target);if(past)return past;
   const before=await this.row(tx,a,target,true);
   if(before.profile_revision!==v.expected||before.consent_revoked_at)throw conflict();
   const r=(await tx.query<Row>("UPDATE beneficiary SET consent_revoked_at=clock_timestamp(),"+
    "verification_state='DRAFT',verification_case_ref=NULL,profile_revision=profile_revision+1,"+
    "updated_by=$3,updated_at=clock_timestamp() WHERE root_realm_id=$1 AND id=$2 RETURNING "+columns,
    [a.realmId,target,a.accountId])).rows[0];
   return this.recorded(tx,a,v.key,"REVOKE_CONSENT",hash,r,v.reason);
  });
 }
 async link(token:string,id:string,raw:unknown){
  const target=ref(id),v=parseLink(raw),hash=digest([target,v]);
  return this.run(token,"beneficiaries.projects.manage",async(tx,a)=>{
   await this.identity.assertCurrent(tx,a,"beneficiaries.view");
   const past=await this.original(tx,a,v.key,"LINK_PROJECT",hash,target);if(past)return past;
   const b=await this.row(tx,a,target,true);
   if(b.profile_revision!==v.expected||b.consent_revoked_at||b.lifecycle_state!=="ACTIVE")
    throw conflict();
   await this.projects.requireCurrent(tx,a,b.branch_scope_id,v.project,null);
   const already=await tx.query("SELECT id FROM beneficiary_project_link WHERE root_realm_id=$1 "+
    "AND beneficiary_id=$2 AND project_ref=$3 AND ended_at IS NULL",
    [a.realmId,b.id,v.project]);
   if(already.rowCount)throw new ConflictException("Project already linked");
   await tx.query("INSERT INTO beneficiary_project_link(root_realm_id,beneficiary_id,project_ref,"+
    "branch_scope_id,linked_by,source_revision) VALUES($1,$2,$3,$4,$5,$6)",
    [a.realmId,b.id,v.project,b.branch_scope_id,a.accountId,b.profile_revision+1]);
   const updated=(await tx.query<Row>("UPDATE beneficiary SET verification_state=CASE WHEN verification_state='SUBMITTED' THEN 'DRAFT' ELSE verification_state END,"+
    "verification_case_ref=CASE WHEN verification_state='SUBMITTED' THEN NULL ELSE verification_case_ref END,"+
    "profile_revision=profile_revision+1,"+
    "updated_at=clock_timestamp(),updated_by=$3 WHERE root_realm_id=$1 AND id=$2 RETURNING "+columns,
    [a.realmId,b.id,a.accountId])).rows[0];
   return this.recorded(tx,a,v.key,"LINK_PROJECT",hash,updated);
  });
 }
 async unlink(token:string,id:string,raw:unknown){
  const target=ref(id),v=parseUnlink(raw),hash=digest([target,v]);
  return this.run(token,"beneficiaries.projects.manage",async(tx,a)=>{
   await this.identity.assertCurrent(tx,a,"beneficiaries.view");
   await this.identity.assertCurrent(tx,a,"projects.view");
   const past=await this.original(tx,a,v.key,"UNLINK_PROJECT",hash,target);if(past)return past;
   const b=await this.row(tx,a,target,true);
   if(b.profile_revision!==v.expected||b.consent_revoked_at)throw conflict();
   const permitted=await tx.query(
    "SELECT l.id FROM beneficiary_project_link l JOIN project p ON p.id=l.project_ref AND p.root_realm_id=l.root_realm_id "+
    "WHERE l.root_realm_id=$1 AND l.beneficiary_id=$2 AND l.id=$3 AND l.ended_at IS NULL "+
    "AND p.branch_ref IS NOT DISTINCT FROM $4::uuid FOR SHARE OF l,p",
    [a.realmId,b.id,v.link,b.branch_scope_id]);
   if(!permitted.rowCount)throw new NotFoundException("Active project link unavailable");
   const link=await tx.query("UPDATE beneficiary_project_link SET ended_at=clock_timestamp(),ended_by=$4 "+
    "WHERE root_realm_id=$1 AND beneficiary_id=$2 AND id=$3 AND ended_at IS NULL RETURNING id",
    [a.realmId,b.id,v.link,a.accountId]);
   if(!link.rowCount)throw new NotFoundException("Active project link unavailable");
   const updated=(await tx.query<Row>("UPDATE beneficiary SET verification_state=CASE WHEN verification_state='SUBMITTED' THEN 'DRAFT' ELSE verification_state END,"+
    "verification_case_ref=CASE WHEN verification_state='SUBMITTED' THEN NULL ELSE verification_case_ref END,"+
    "profile_revision=profile_revision+1,"+
    "updated_at=clock_timestamp(),updated_by=$3 WHERE root_realm_id=$1 AND id=$2 RETURNING "+columns,
    [a.realmId,b.id,a.accountId])).rows[0];
   return this.recorded(tx,a,v.key,"UNLINK_PROJECT",hash,updated);
  });
 }
 async detail(token:string,id:string){
  return this.run(token,"beneficiaries.view",async(tx,a)=>{
   const r=await this.row(tx,a,id);
   let links:{ref:string;projectRef:string;projectName:string}[]=[];
   try{
    if(r.consent_revoked_at!==null)return {...this.view(r),...this.privateExtras(r),age:null,registeredBy:null,lastSubmittedBy:null,lastSubmittedAt:null,stateName:null,districtName:null,blockName:null,branchName:null,benefitItems:[],projectLinks:[]};
    await this.identity.assertCurrent(tx,a,"projects.view");
    links=(await tx.query<{ref:string;projectRef:string;projectName:string}>(
     "SELECT l.id AS ref,l.project_ref AS \"projectRef\",p.title AS \"projectName\" "+
     "FROM beneficiary_project_link l JOIN project p ON p.root_realm_id=l.root_realm_id AND p.id=l.project_ref "+
     "WHERE l.root_realm_id=$1 AND l.beneficiary_id=$2 AND l.ended_at IS NULL "+
     "AND p.branch_ref IS NOT DISTINCT FROM $3::uuid ORDER BY p.title,l.id LIMIT 100",
     [a.realmId,r.id,r.branch_scope_id])).rows;
   }catch(e){if(!(e instanceof ForbiddenException))throw e;}
   const benefitItems=await this.readBenefitItems(tx,r);
   const geo=(await tx.query<{stateName:string|null;districtName:string|null;blockName:string|null;branchName:string|null}>(
    `SELECT (SELECT display_name FROM geography_area WHERE root_realm_id=$1 AND id=$2) AS "stateName",
     (SELECT display_name FROM geography_area WHERE root_realm_id=$1 AND id=$3) AS "districtName",
     (SELECT display_name FROM geography_area WHERE root_realm_id=$1 AND id=$4) AS "blockName",
     (SELECT name FROM branch WHERE root_realm_id=$1 AND id=$5) AS "branchName"`,
    [a.realmId,r.state_ref,r.district_ref,r.block_ref,r.branch_scope_id])).rows[0];
   const actors=(await tx.query<{registeredBy:string|null;lastSubmittedBy:string|null;lastSubmittedAt:Date|null}>(`SELECT (SELECT display_name FROM account WHERE realm_id=$1 AND id=$3) AS "registeredBy",
    (SELECT a.display_name FROM cg06_beneficiary_review_snapshot s JOIN account a ON a.realm_id=s.root_realm_id AND a.id=s.submitted_by WHERE s.root_realm_id=$1 AND s.beneficiary_id=$2 ORDER BY s.source_revision DESC LIMIT 1) AS "lastSubmittedBy",
    (SELECT s.submitted_at FROM cg06_beneficiary_review_snapshot s WHERE s.root_realm_id=$1 AND s.beneficiary_id=$2 ORDER BY s.source_revision DESC LIMIT 1) AS "lastSubmittedAt"`,[a.realmId,r.id,r.created_by])).rows[0];
   return {...this.view(r),...this.privateExtras(r),age:r.date_of_birth?ageOnDate(r.date_of_birth):null,...geo,...actors,benefitItems,projectLinks:links};
  });
 }
 /** CG-06 original source read/transition for CG-03. Never author an approval here. */
 private async fingerprint(tx:PoolClient,row:Row){
  const extras=this.privateExtras(row);
  const items=await this.readBenefitItems(tx,row);
  return digest([row.id,row.profile_revision,row.branch_scope_id,row.private_name,row.contact_mobile,
   row.representative_name,row.representative_contact,row.state_ref,row.district_ref,row.block_ref,row.beneficiary_category,
   row.beneficiary_type,row.gender,row.age_group,row.consent_kind,row.consent_purpose,
   row.consent_acknowledged_at.toISOString(),row.consent_revoked_at?.toISOString()??null,
   ...(Object.values(extras).some(v=>v!==null)?[extras]:[]),
   ...(items.length>0?[items.map(i=>({itemLabel:i.itemLabel,quantity:i.quantity,unitAmountMinor:i.unitAmountMinor,totalAmountMinor:i.totalAmountMinor}))]:[])]);
 }
 /** Original CG06 access check for CG19, including fresh consent and active branch. */
 async guardEvidence(tx:PoolClient,a:Actor,id:string,expected:number|null,write:boolean){
  await this.identity.assertCurrent(tx,a,"beneficiaries.view");
  const row=await this.row(tx,a,id,write);
  if(write){try{await this.identity.assertCurrent(tx,a,"beneficiaries.manage");}catch(e){if(!(e instanceof ForbiddenException))throw e;await this.identity.assertCurrent(tx,a,"beneficiaries.assistance.deliver");if(row.verification_state!=="VERIFIED"||!(await tx.query("SELECT 1 FROM assistance_case WHERE root_realm_id=$1 AND beneficiary_id=$2 AND state='APPROVED' AND branch_ref IS NOT DISTINCT FROM $3::uuid LIMIT 1",[a.realmId,row.id,row.branch_scope_id])).rowCount)throw new ForbiddenException("Approved assistance evidence required");}}
  await this.branches.projectBranch(tx,a,row.branch_scope_id);
  if(row.consent_revoked_at||row.lifecycle_state!=="ACTIVE")throw new NotFoundException("Beneficiary evidence unavailable");
  if(expected!==null&&expected!==row.profile_revision)throw conflict();
  return {id:row.id,version:row.profile_revision};
 }
 async guardVerificationSource(tx:PoolClient,a:Actor,id:string,write:boolean){
  await this.identity.assertCurrent(tx,a,"beneficiaries.view");
  const row=await this.row(tx,a,id,write);
  return {ref:row.id,reference:row.display_ref,branchRef:row.branch_scope_id,
   creatorRef:row.created_by,revision:row.profile_revision,verification:row.verification_state,
   lifecycle:row.lifecycle_state,consentRevoked:row.consent_revoked_at!==null,
   digest:await this.fingerprint(tx,row),updatedAt:row.updated_at};
 }
 async submitVerificationSource(tx:PoolClient,a:Actor,id:string,key:string,expected:number){
  await this.identity.assertCurrent(tx,a,"beneficiaries.manage");
  const before=await this.row(tx,a,id,true);
  if(before.profile_revision!==expected||before.lifecycle_state!=="ACTIVE"||
    before.consent_revoked_at||!["DRAFT","RETURNED","REJECTED"].includes(before.verification_state))
   throw conflict();
  const row=(await tx.query<Row>(
   "UPDATE beneficiary SET verification_state='SUBMITTED',verification_case_ref=NULL,"+
   "profile_revision=profile_revision+1,updated_by=$3,updated_at=clock_timestamp() "+
   "WHERE root_realm_id=$1 AND id=$2 AND profile_revision=$4 RETURNING "+columns,
   [a.realmId,before.id,a.accountId,expected])).rows[0];
  if(!row)throw conflict();
  const hash=digest(["SUBMIT_VERIFICATION",before.id,expected]);
  await this.recorded(tx,a,key,"SUBMIT_VERIFICATION",hash,row);
  const proof=await this.fingerprint(tx,row);
  await tx.query("INSERT INTO beneficiary_verification_event("+
   "root_realm_id,beneficiary_id,source_revision,decision,source_digest,actor_ref) "+
   "VALUES($1,$2,$3,'SUBMITTED',$4,$5)",
   [a.realmId,row.id,row.profile_revision,proof,a.accountId]);
  return {ref:row.id,reference:row.display_ref,branchRef:row.branch_scope_id,
   revision:row.profile_revision,sourceDigest:proof};
 }
 async applyVerificationDecision(tx:PoolClient,a:Actor,id:string,expected:number,
  sourceDigest:string,caseRef:string,decision:"APPROVED"|"RETURNED"|"REJECTED"){
  await this.identity.assertCurrent(tx,a,"beneficiaries.view");
  const current=await this.row(tx,a,id,true);
  if(current.profile_revision!==expected||current.verification_state!=="SUBMITTED"||
    current.consent_revoked_at||current.lifecycle_state!=="ACTIVE"||
    (await this.fingerprint(tx,current))!==sourceDigest)
   throw conflict();
  const next=decision==="APPROVED"?"VERIFIED":decision;
  const row=(await tx.query<Row>("UPDATE beneficiary SET verification_state=$3,"+
   "verification_case_ref=$4,profile_revision=profile_revision+1,"+
   "updated_by=$5,updated_at=clock_timestamp() "+
   "WHERE root_realm_id=$1 AND id=$2 AND profile_revision=$6 RETURNING "+columns,
   [a.realmId,current.id,next,caseRef,a.accountId,expected])).rows[0];
  if(!row)throw conflict();
  await tx.query("INSERT INTO beneficiary_verification_event("+
   "root_realm_id,beneficiary_id,source_revision,decision,case_ref,source_digest,actor_ref) "+
   "VALUES($1,$2,$3,$4,$5,$6,$7)",
   [a.realmId,current.id,expected,decision,caseRef,sourceDigest,a.accountId]);
  return {revision:row.profile_revision,verification:row.verification_state};
 }
 async history(token:string,id:string){
  return this.run(token,"beneficiaries.view",async(tx,a)=>{
   const b=await this.row(tx,a,id);
   const q=await tx.query<{action:string;result_revision:number;reason:string;occurred_at:Date}>(
    "SELECT action,result_revision,reason,occurred_at FROM beneficiary_command "+
    "WHERE root_realm_id=$1 AND beneficiary_id=$2 ORDER BY occurred_at DESC,id DESC LIMIT 100",
    [a.realmId,b.id]);
   // Consent withdrawal makes original sensitive notes unavailable to normal readers.
   return {items:q.rows.map(x=>({action:x.action,revision:x.result_revision,
    reason:b.consent_revoked_at?null:x.reason,at:x.occurred_at}))};
  });
 }
 async verificationHistory(token:string,id:string){
  return this.run(token,"beneficiaries.view",async(tx,a)=>{
   const b=await this.row(tx,a,id);
   const q=await tx.query<{source_revision:number;decision:string;at:Date}>(
    "SELECT source_revision,decision,at FROM beneficiary_verification_event "+
    "WHERE root_realm_id=$1 AND beneficiary_id=$2 ORDER BY at DESC,id DESC LIMIT 100",
    [a.realmId,b.id]);
   return {items:q.rows.map(x=>({sourceRevision:x.source_revision,
    decision:x.decision,at:x.at}))};
  });
 }
 async list(token:string,query:Record<string,unknown>){
  const q=parseListQuery(query);
  return this.run(token,"beneficiaries.view",async(tx,a)=>{
   const {where,params}=await this.reportScope(tx,a,q);
   const baseScope=q.status||q.lifecycle?await this.reportScope(tx,a,{...q,status:"",lifecycle:""}):{where,params};
   const counts=(await tx.query<{total:number;male:number;female:number;children:number;active:number;verified:number}>(
    "SELECT count(*)::int AS total, "+
    "count(*) FILTER (WHERE b.consent_revoked_at IS NULL AND b.gender='MALE')::int AS male, "+
    "count(*) FILTER (WHERE b.consent_revoked_at IS NULL AND b.gender='FEMALE')::int AS female, "+
    "count(*) FILTER (WHERE b.consent_revoked_at IS NULL AND b.age_group='CHILD')::int AS children, "+
    "count(*) FILTER (WHERE b.consent_revoked_at IS NULL AND b.lifecycle_state='ACTIVE')::int AS active, "+
    "count(*) FILTER (WHERE b.consent_revoked_at IS NULL AND b.verification_state='VERIFIED')::int AS verified"+where,params)).rows[0];
   const tabCounts=(await tx.query<{all:number;active:number;inactive:number;verified:number;pending:number;draft:number;submitted:number;underReview:number;returned:number;rejected:number}>(
    "SELECT count(*)::int AS all, "+
    "count(*) FILTER (WHERE b.lifecycle_state='ACTIVE')::int AS active, "+
    "count(*) FILTER (WHERE b.lifecycle_state='INACTIVE')::int AS inactive, "+
    "count(*) FILTER (WHERE b.verification_state='VERIFIED')::int AS verified, "+
    "count(*) FILTER (WHERE b.verification_state IN ('DRAFT','SUBMITTED','UNDER_REVIEW','RETURNED'))::int AS pending, "+
    "count(*) FILTER (WHERE b.verification_state='DRAFT')::int AS draft, "+
    "count(*) FILTER (WHERE b.verification_state='SUBMITTED')::int AS submitted, "+
    "count(*) FILTER (WHERE b.verification_state='UNDER_REVIEW')::int AS \"underReview\", "+
    "count(*) FILTER (WHERE b.verification_state='RETURNED')::int AS returned, "+
    "count(*) FILTER (WHERE b.verification_state='REJECTED')::int AS rejected"+baseScope.where,baseScope.params)).rows[0];
   let projectBreakdown:{projectRef:string;projectCode:string;projectName:string;beneficiaries:number}[]|null=null;
   try{
    await this.identity.assertCurrent(tx,a,"projects.view");
    projectBreakdown=(await tx.query<{projectRef:string;projectCode:string;projectName:string;beneficiaries:number}>(
     "SELECT prj.id AS \"projectRef\",prj.code_norm AS \"projectCode\",prj.title AS \"projectName\",count(DISTINCT b.id)::int AS beneficiaries "+
     where.replace(" FROM beneficiary b "," FROM beneficiary b JOIN beneficiary_project_link bpl ON bpl.root_realm_id=b.root_realm_id AND bpl.beneficiary_id=b.id AND bpl.ended_at IS NULL AND bpl.branch_scope_id IS NOT DISTINCT FROM b.branch_scope_id JOIN project prj ON prj.root_realm_id=bpl.root_realm_id AND prj.id=bpl.project_ref ")+
     "AND b.consent_revoked_at IS NULL AND prj.status='ACTIVE' AND prj.branch_ref IS NOT DISTINCT FROM b.branch_scope_id "+
     "GROUP BY prj.id,prj.code_norm,prj.title ORDER BY count(DISTINCT b.id) DESC,prj.title,prj.id LIMIT 12",params)).rows;
   }catch(e){if(!(e instanceof ForbiddenException))throw e;}
   const rows=(await tx.query<Row>("SELECT "+summaryColumns+where+
    "AND ($19::timestamptz IS NULL OR (b.created_at,b.id)<($19::timestamptz,$20::uuid)) "+
    "ORDER BY b.created_at DESC,b.id DESC LIMIT 31",[...params,q.before?.date??null,q.before?.id??null])).rows;
   const items=rows.slice(0,30);
   return {summary:counts,tabCounts,projectBreakdown,items:items.map(r=>({...this.view(r),contactMobile:null,representativeName:null,representativeContact:null,consentPurpose:null})),hasMore:rows.length>30,
    nextCursor:rows.length>30&&items.length?nextCursor(items[items.length-1].created_at,items[items.length-1].id):null};
  },true);
 }
 async recentActivities(token:string,query:Record<string,unknown>){
  const branch=optionalRef(query.branchRef);
  const rawLimit=query.limit===undefined||query.limit===null||query.limit===""?10:Number(query.limit);
  if(!Number.isSafeInteger(rawLimit)||rawLimit<1||rawLimit>30)throw new BadRequestException("Invalid activity limit");
  return this.run(token,"beneficiaries.view",async(tx,a)=>{
   const scope=await this.scope(tx,a);
   if(branch&&!scope.branches.some(x=>x.value===branch))throw new ForbiddenException("Branch unavailable");
   const allowed=scope.branches.map(x=>x.value);
   const rows=(await tx.query<{beneficiaryRef:string;reference:string;privateName:string;consentRevokedAt:Date|null;action:string;revision:number;reason:string;actorName:string|null;at:Date}>(
    `SELECT b.id AS "beneficiaryRef",b.display_ref AS reference,b.private_name AS "privateName",
     b.consent_revoked_at AS "consentRevokedAt",c.action,c.result_revision AS revision,
     c.reason,act.display_name AS "actorName",c.occurred_at AS at
     FROM beneficiary_command c
     JOIN beneficiary b ON b.root_realm_id=c.root_realm_id AND b.id=c.beneficiary_id
     LEFT JOIN account act ON act.realm_id=c.root_realm_id AND act.id=c.actor_ref
     WHERE c.root_realm_id=$1
       AND (($2::boolean AND b.branch_scope_id IS NULL) OR b.branch_scope_id=ANY($3::uuid[]))
       AND ($4::uuid IS NULL OR b.branch_scope_id=$4)
     ORDER BY c.occurred_at DESC,c.id DESC LIMIT $5`,
    [a.realmId,scope.all,allowed,branch,rawLimit])).rows;
   return {items:rows.map(x=>({
    beneficiaryRef:x.beneficiaryRef,
    reference:x.reference,
    beneficiaryName:x.consentRevokedAt?"Consent withdrawn":x.privateName,
    action:x.action,
    revision:x.revision,
    reason:x.consentRevokedAt?null:(x.reason||null),
    actorName:x.actorName??"Staff",
    at:x.at
   }))};
  },true);
 }
 async reportBranchOptions(tx:PoolClient,a:Actor){
  await this.identity.assertCurrent(tx,a,"beneficiaries.view");
  await this.identity.assertCurrent(tx,a,"beneficiaries.assistance.view");
  const scope=await this.scope(tx,a);
  return {branches:scope.branches.map(({value,label})=>({ref:value,name:label}))};
 }
 async reportScope(tx:PoolClient,a:Actor,q:ReturnType<typeof parseListQuery>){
  await this.identity.assertCurrent(tx,a,"beneficiaries.view");
   if(q.project)await this.projects.requireCurrentProjectForFilter(tx,a,q.project);
   if(q.state||q.district||q.block)await this.branches.beneficiaryBlock(tx,a,q.state,q.district,q.block);
   const scope=await this.scope(tx,a);
   if(q.branch&&!scope.branches.some(x=>x.value===q.branch))
    throw new ForbiddenException("Branch unavailable");
   const allowed=scope.branches.map(x=>x.value);
   if(q.campaign){
    await this.identity.assertCurrent(tx,a,"beneficiaries.assistance.view");await this.identity.assertCurrent(tx,a,"campaigns.view");
    if(!(await tx.query("SELECT 1 FROM campaign WHERE root_realm_id=$1 AND id=$2 AND ((branch_ref IS NULL AND $3::boolean) OR branch_ref=ANY($4::uuid[])) AND ($5::uuid IS NULL OR branch_ref=$5) AND ($6::uuid IS NULL OR project_source_ref=$6) AND source_status IN('APPROVED','PUBLISHED','PAUSED','CLOSED')",[a.realmId,q.campaign,scope.all,allowed,q.branch,q.project])).rowCount)throw new ForbiddenException("Campaign unavailable");
   }
   const where=" FROM beneficiary b WHERE b.root_realm_id=$1 "+
    "AND (($2::boolean AND b.branch_scope_id IS NULL) OR b.branch_scope_id=ANY($3::uuid[])) "+
    "AND ($4::uuid IS NULL OR b.branch_scope_id=$4) "+
    "AND ($5::uuid IS NULL OR (b.consent_revoked_at IS NULL AND b.state_ref=$5)) AND ($6::uuid IS NULL OR (b.consent_revoked_at IS NULL AND b.district_ref=$6)) "+
    "AND ($7='' OR ($7='PENDING' AND b.verification_state IN ('DRAFT','SUBMITTED','UNDER_REVIEW','RETURNED')) OR b.verification_state=$7) "+
     "AND ($8='' OR b.lifecycle_state=$8) "+
    "AND ($9='' OR (b.consent_revoked_at IS NULL AND lower(b.beneficiary_type)=lower($9))) "+
    "AND ($10='' OR strpos(lower(b.display_ref),lower($10))>0 OR "+
    "(b.consent_revoked_at IS NULL AND (strpos(lower(b.private_name),lower($10))>0 OR strpos(lower(COALESCE(b.contact_mobile,'')),lower($10))>0 OR strpos(lower(COALESCE(b.village_label,'')),lower($10))>0 OR strpos(lower(COALESCE(b.private_address,'')),lower($10))>0))) "+
    "AND ($11::uuid IS NULL OR (b.consent_revoked_at IS NULL AND EXISTS (SELECT 1 FROM beneficiary_project_link l "+
    "WHERE l.root_realm_id=b.root_realm_id AND l.beneficiary_id=b.id AND l.project_ref=$11 AND l.ended_at IS NULL))) "+
    "AND ($12='' OR (b.consent_revoked_at IS NULL AND b.gender=$12)) AND ($13='' OR (b.consent_revoked_at IS NULL AND b.age_group=$13)) "+
    "AND ($14::date IS NULL OR b.created_at>=($14::date::timestamp AT TIME ZONE 'Asia/Kolkata')) "+
    "AND ($15::date IS NULL OR b.created_at<(($15::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata')) "+
    "AND ($16::uuid IS NULL OR (b.consent_revoked_at IS NULL AND b.block_ref=$16)) "+
    "AND ($17='' OR (b.consent_revoked_at IS NULL AND lower(b.beneficiary_category)=lower($17))) "+
    "AND ($18::uuid IS NULL OR (b.consent_revoked_at IS NULL AND EXISTS(SELECT 1 FROM assistance_case ac WHERE ac.root_realm_id=b.root_realm_id AND ac.beneficiary_id=b.id AND ac.branch_ref IS NOT DISTINCT FROM b.branch_scope_id AND ac.campaign_ref=$18))) ";
   const params=[a.realmId,scope.all,allowed,q.branch,q.state,q.district,q.status,q.lifecycle,q.type,q.q,
    q.project,q.gender,q.ageGroup,q.from,q.to,q.block,q.category,q.campaign];
   return {where,params};
 }
}
