import {BadRequestException,ConflictException,ForbiddenException,Injectable,NotFoundException} from "@nestjs/common";
import {createHash} from "node:crypto";
import type {PoolClient} from "pg";
import type {VerifiedFoundationActor} from "../../cg-01-identity-access/public-api";
import {FoundationStructureIdentityFacade} from "../../cg-01-identity-access/application/foundation-structure-identity.facade";
import {BranchSourceFacade} from "../../cg-02-foundation-structure/application/branch-source.facade";
import {leaveDate,leaveId} from "./hr-leave-source.facade";
const KINDS=["APPOINTMENT","OFFER","JOINING","EXPERIENCE","RELIEVING","MEMO","EMPLOYEE_ID"] as const;
export type HrDocumentKind=typeof KINDS[number];
const sha=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
/** Letter-specific correspondence metadata, not a change to the employee, assignment or access role.
 * Canonical field order is required when reconstructing a digest from JSONB. */
export function parseHrLetterDetails(raw:unknown,kind:HrDocumentKind){
 if(raw===undefined)return undefined;
 if(kind==="EMPLOYEE_ID"||!raw||typeof raw!=="object"||Array.isArray(raw)||Object.keys(raw).some(k=>!["subject","area","district","state","address","effectiveFrom","validUntil","terms","remarks"].includes(k)))throw new BadRequestException("Check the letter information");
 const x=raw as Record<string,unknown>;
 const plain=(key:string,max:number,required=false,multiline=false)=>{
  const v=x[key]??"";
  if(typeof v!=="string"||v.length>max||(required&&!v.trim())||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)||(!multiline&&/[\r\n]/.test(v))||/<[\s/]*[a-z][^>]*>/i.test(v)||v.split(/\r?\n/).some(line=>line.startsWith("[card-fields] ")))throw new BadRequestException("Check the "+key+" in the letter");
  return v.trim();
 };
 const effectiveFrom=x.effectiveFrom===undefined||x.effectiveFrom===null||x.effectiveFrom===""?null:leaveDate(x.effectiveFrom);
 const validUntil=x.validUntil===undefined||x.validUntil===null||x.validUntil===""?null:leaveDate(x.validUntil);
 if(validUntil&&(!effectiveFrom||validUntil<effectiveFrom))throw new BadRequestException("Choose valid letter effective and end dates");
 return {subject:plain("subject",160,true),area:plain("area",100),district:plain("district",100),state:plain("state",100),address:plain("address",300,false,true),effectiveFrom,validUntil,terms:plain("terms",1200,false,true),...(x.remarks!==undefined?{remarks:plain("remarks",600,false,true)}:{})};
}
export function parseHrDocumentDraft(raw:unknown){
 if(!raw||typeof raw!=="object"||Array.isArray(raw)||Object.keys(raw).some(k=>!["kind","subjectReference","templateId","templateVersion","issueDate","expiryDate","requestKey","letterBody","letterDetails"].includes(k)))
  throw new BadRequestException("Check the document request");
 const x=raw as Record<string,unknown>;
 if(typeof x.kind!=="string"||!KINDS.some(k=>k===x.kind)||typeof x.subjectReference!=="string"||!Number.isSafeInteger(x.templateVersion)||Number(x.templateVersion)<1)
  throw new BadRequestException("Choose an eligible document subject and template");
 const kind=x.kind as HrDocumentKind,reference=x.subjectReference;
 if(!(kind==="OFFER"?/^CG-HR-APP-[0-9]{6,}$/:/^CG-HR-EMP-[0-9]{6,}$/).test(reference))throw new BadRequestException("Choose the original eligible employee or pending application");
 const issueDate=leaveDate(x.issueDate),expiryDate=x.expiryDate===undefined||x.expiryDate===null||x.expiryDate===""?null:leaveDate(x.expiryDate);
 if(kind==="EMPLOYEE_ID"?(!expiryDate||expiryDate<=issueDate):expiryDate!==null)throw new BadRequestException("Check the ID card expiry date");
 const letterBody=x.letterBody;
 if(letterBody!==undefined&&(kind==="EMPLOYEE_ID"||typeof letterBody!=="string"||letterBody.trim().length<20||letterBody.length>1200||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(letterBody)||letterBody.split(/\r?\n/).some(line=>line.startsWith("[card-fields] "))))throw new BadRequestException("Check the letter body and terms");
 const letterDetails=parseHrLetterDetails(x.letterDetails,kind);
 return {kind,subjectReference:reference,templateId:leaveId(x.templateId),templateVersion:Number(x.templateVersion),issueDate,expiryDate,requestKey:leaveId(x.requestKey),...(typeof letterBody==="string"?{letterBody}:{}),...(letterDetails?{letterDetails}:{})};
}
type Input=ReturnType<typeof parseHrDocumentDraft>;
export type HrRegisterQuery={offset:number;limit:number;family:string;kind:string;department:string;from:string|null;to:string|null;status:string;search:string};
type Subject={employee_id:string|null;application_id:string|null;application_revision_id:string|null;application_revision_no:number|null;application_source_digest:string|null;assignment_id:string|null;assignment_version:number|null;employee_version:number|null;exit_change_id:string|null;branch_ref:string;recipient:string;designation:string;branch:string;department:string|null;hire_date:string;last_working_date:string|null;account_ref:string|null;today:string};
type Template={id:string;version:number;title:string;body:string;content_sha256:string};
export type HrDocumentRow={id:string;root_realm_id:string;reference:string;kind:HrDocumentKind;employee_id:string|null;application_id:string|null;source_branch_ref:string;created_by:string;status:string;revision:number;case_ref:string|null;source_digest:string;request_digest:string;template_id:string;template_version:number;source_snapshot:Record<string,unknown>;decision_ref:string|null;issue_date:string;expiry_date:string|null};
const scope=(parameter:number)=>`(b.manager_account_ref=$2 OR b.id=ANY($${parameter}::uuid[]) OR EXISTS(SELECT 1 FROM account_role ar JOIN role r ON r.id=ar.role_id AND r.realm_id=ar.realm_id AND r.active
 LEFT JOIN role_grant g ON g.role_id=r.id AND g.capability_key='foundation.branches.admin'
 WHERE ar.realm_id=$1 AND ar.account_id=$2 AND ar.revoked_at IS NULL AND (r.is_protected OR g.role_id IS NOT NULL)))`;
@Injectable()
export class HrDocumentSourceFacade{
 constructor(private readonly identity:FoundationStructureIdentityFacade,
  private readonly branches:BranchSourceFacade){}
 async subject(tx:PoolClient,actor:VerifiedFoundationActor,kind:HrDocumentKind,ref:string){
  await this.identity.assertCurrent(tx,actor,"hr.documents.manage");
  const permitted=await this.branches.currentStaffBranchRefs(tx,actor.realmId,actor.accountId);
  const q=kind==="OFFER"?await tx.query<Subject>(`SELECT NULL::uuid AS employee_id,a.id AS application_id,v.id AS application_revision_id,v.revision_no AS application_revision_no,v.source_digest AS application_source_digest,
    NULL::uuid AS assignment_id,NULL::int AS assignment_version,NULL::int AS employee_version,NULL::uuid AS exit_change_id,
    b.id AS branch_ref,a.legal_name AS recipient,a.designation,b.name AS branch,d.name AS department,to_char(a.hire_date,'YYYY-MM-DD') AS hire_date,
    NULL::text AS last_working_date,a.applicant_account_ref AS account_ref,to_char(CURRENT_DATE,'YYYY-MM-DD') AS today
   FROM hr_employee_application a JOIN hr_application_revision v ON v.root_realm_id=a.root_realm_id AND v.application_id=a.id AND v.revision_no=a.revision_no AND v.source_digest=a.submitted_digest
   JOIN cg03_case c ON c.realm_id=a.root_realm_id AND c.id=a.cg03_case_ref AND c.hr_application_id=a.id AND c.hr_revision_id=v.id AND c.hr_source_digest=v.source_digest
   JOIN branch b ON b.id=a.proposed_branch_ref AND b.root_realm_id=a.root_realm_id AND b.status='ACTIVE'
   LEFT JOIN department d ON d.id=a.department_ref AND d.root_realm_id=a.root_realm_id
   WHERE a.root_realm_id=$1 AND a.application_no=$3 AND a.state IN('SUBMITTED','IN_REVIEW') AND c.status IN('SUBMITTED','IN_REVIEW')
    AND NOT EXISTS(SELECT 1 FROM hr_employee e WHERE e.root_realm_id=a.root_realm_id AND e.application_id=a.id) AND ${scope(4)}
   FOR SHARE OF a,v,c,b`,[actor.realmId,actor.accountId,ref,permitted]):
   await tx.query<Subject>(`SELECT e.id AS employee_id,NULL::uuid AS application_id,NULL::uuid AS application_revision_id,NULL::int AS application_revision_no,NULL::text AS application_source_digest,
    a.id AS assignment_id,a.assignment_version,e.status_version AS employee_version,h.id AS exit_change_id,
    b.id AS branch_ref,app.legal_name AS recipient,a.designation,b.name AS branch,d.name AS department,to_char(app.hire_date,'YYYY-MM-DD') AS hire_date,
    to_char(h.last_working_date,'YYYY-MM-DD') AS last_working_date,e.account_ref,to_char(CURRENT_DATE,'YYYY-MM-DD') AS today
   FROM hr_employee e JOIN hr_employee_application app ON app.id=e.application_id AND app.root_realm_id=e.root_realm_id
   JOIN hr_employment_assignment a ON a.employee_id=e.id AND a.root_realm_id=e.root_realm_id
   JOIN branch b ON b.id=a.branch_ref AND b.root_realm_id=e.root_realm_id
   LEFT JOIN department d ON d.id=a.department_ref AND d.root_realm_id=e.root_realm_id
   LEFT JOIN hr_employment_change h ON $4='RELIEVING' AND h.root_realm_id=e.root_realm_id AND h.employee_id=e.id AND h.prior_assignment_id=a.id
    AND h.kind IN('RESIGNATION','EXIT') AND h.status='APPLIED' AND h.decision_ref IS NOT NULL
   WHERE e.root_realm_id=$1 AND e.employee_code=$3 AND ${scope(5)}
   AND (($4='RELIEVING' AND e.status='EXITED' AND h.id IS NOT NULL AND a.valid_to=h.effective_date)
     OR ($4<>'RELIEVING' AND e.status IN('ACTIVE','PROBATION') AND a.valid_from<=CURRENT_DATE AND a.valid_to IS NULL AND b.status='ACTIVE'))
   FOR SHARE OF e,a,b`,[actor.realmId,actor.accountId,ref,kind,permitted]);
  if(q.rows.length!==1)throw new ForbiddenException("The original eligible subject is unavailable for your current branch");
  return q.rows[0];
 }
 async subjects(tx:PoolClient,actor:VerifiedFoundationActor,kindInput:unknown,searchInput:unknown){
  await this.identity.assertCurrent(tx,actor,"hr.documents.manage");
  if(typeof kindInput!=="string"||!KINDS.some(k=>k===kindInput)||typeof searchInput!=="string"||searchInput.length>80)throw new BadRequestException("Choose a supported document kind and employee search");
  const kind=kindInput as HrDocumentKind,search=searchInput.trim().toLowerCase();
  const permitted=await this.branches.currentStaffBranchRefs(tx,actor.realmId,actor.accountId);
  const q=kind==="OFFER"?await tx.query<{reference:string;label:string;designation:string;branch:string;department:string|null;hireDate:string;lastWorkingDate?:string|null}>(`
   SELECT a.application_no AS reference,a.legal_name AS label,a.designation,b.name AS branch,d.name AS department,to_char(a.hire_date,'YYYY-MM-DD') AS "hireDate"
   FROM hr_employee_application a JOIN hr_application_revision v ON v.root_realm_id=a.root_realm_id AND v.application_id=a.id AND v.revision_no=a.revision_no AND v.source_digest=a.submitted_digest
   JOIN cg03_case c ON c.realm_id=a.root_realm_id AND c.id=a.cg03_case_ref AND c.hr_application_id=a.id AND c.hr_revision_id=v.id
   JOIN branch b ON b.id=a.proposed_branch_ref AND b.root_realm_id=a.root_realm_id AND b.status='ACTIVE'
   LEFT JOIN department d ON d.id=a.department_ref AND d.root_realm_id=a.root_realm_id
   WHERE a.root_realm_id=$1 AND a.state IN('SUBMITTED','IN_REVIEW') AND c.status IN('SUBMITTED','IN_REVIEW')
   AND NOT EXISTS(SELECT 1 FROM hr_employee e WHERE e.root_realm_id=a.root_realm_id AND e.application_id=a.id) AND ${scope(4)}
   AND ($3='' OR strpos(lower(a.legal_name),$3)>0 OR strpos(lower(a.application_no),$3)>0)
   ORDER BY a.legal_name,a.id LIMIT 51`,[actor.realmId,actor.accountId,search,permitted]):
   await tx.query<{reference:string;label:string;designation:string;branch:string;department:string|null;hireDate:string;lastWorkingDate?:string|null}>(`
   SELECT e.employee_code AS reference,app.legal_name AS label,a.designation,b.name AS branch,d.name AS department,to_char(app.hire_date,'YYYY-MM-DD') AS "hireDate", CASE WHEN $4='RELIEVING' THEN (SELECT to_char(h.last_working_date,'YYYY-MM-DD') FROM hr_employment_change h WHERE h.root_realm_id=e.root_realm_id AND h.employee_id=e.id AND h.prior_assignment_id=a.id AND h.kind IN('RESIGNATION','EXIT') AND h.status='APPLIED' AND h.decision_ref IS NOT NULL AND h.effective_date=a.valid_to ORDER BY h.id LIMIT 1) ELSE NULL END AS "lastWorkingDate"
   FROM hr_employee e JOIN hr_employee_application app ON app.id=e.application_id AND app.root_realm_id=e.root_realm_id
   JOIN hr_employment_assignment a ON a.employee_id=e.id AND a.root_realm_id=e.root_realm_id
   JOIN branch b ON b.id=a.branch_ref AND b.root_realm_id=e.root_realm_id
   LEFT JOIN department d ON d.id=a.department_ref AND d.root_realm_id=e.root_realm_id
   WHERE e.root_realm_id=$1 AND ${scope(5)}
    AND (($4='RELIEVING' AND e.status='EXITED' AND EXISTS(SELECT 1 FROM hr_employment_change h WHERE h.root_realm_id=e.root_realm_id AND h.employee_id=e.id AND h.prior_assignment_id=a.id AND h.kind IN('RESIGNATION','EXIT') AND h.status='APPLIED' AND h.decision_ref IS NOT NULL AND h.effective_date=a.valid_to))
    OR ($4<>'RELIEVING' AND e.status IN('ACTIVE','PROBATION') AND a.valid_from<=CURRENT_DATE AND a.valid_to IS NULL AND b.status='ACTIVE'))
    AND ($3='' OR strpos(lower(app.legal_name),$3)>0 OR strpos(lower(e.employee_code),$3)>0)
   ORDER BY app.legal_name,e.id LIMIT 51`,[actor.realmId,actor.accountId,search,kind,permitted]);
  return {items:q.rows.slice(0,50),hasMore:q.rows.length>50};
 }
 /** Only the immutable portrait selected in the actually approved enrollment revision.
  * No public-media fallback or editable draft file may enter an employee card. */
 async cardPortrait(tx:PoolClient,realm:string,employee:string){
  const q=await tx.query<{sha256:string;mime:string;object_key:string;object_version:string;size_bytes:string}>(`
   SELECT f.verified_sha256 AS sha256,f.original_mime AS mime,f.object_key,f.object_version,f.verified_size_bytes::text AS size_bytes
   FROM hr_employee e JOIN hr_employee_application a ON a.root_realm_id=e.root_realm_id AND a.id=e.application_id
   JOIN hr_application_revision v ON v.root_realm_id=a.root_realm_id AND v.application_id=a.id AND v.revision_no=a.revision_no AND v.source_digest=a.submitted_digest AND v.cg03_case_ref=a.cg03_case_ref
   JOIN hr_application_proof p ON p.root_realm_id=v.root_realm_id AND p.application_id=v.application_id AND p.revision_no=v.revision_no AND p.classification='HR_PORTRAIT'
   JOIN cg19_stored_file f ON f.realm_id=p.root_realm_id AND f.id=p.file_ref AND f.revision=p.file_version
     AND f.hr_application_id=p.application_id AND f.hr_source_version=p.revision_no
   JOIN cg19_upload_intent i ON i.realm_id=f.realm_id AND i.id=f.upload_intent_id AND i.classification='HR_PORTRAIT'
   WHERE e.root_realm_id=$1 AND e.id=$2 AND f.owner_kind='CG10_DRAFT' AND f.scan_status='CLEAN_VERIFIED' AND f.revoked_at IS NULL
     AND i.status='VALIDATED' AND f.original_mime IN('image/jpeg','image/png') AND f.verified_size_bytes BETWEEN 1 AND 10485760
   FOR SHARE OF e,a,v,p,f,i`,[realm,employee]);
  if(q.rows.length!==1)throw new ConflictException({code:"CG10_CARD_PORTRAIT_REQUIRED"});
  return q.rows[0];
 }
 async template(tx:PoolClient,realm:string,x:Input){
  const q=await tx.query<Template>("SELECT id,version,title,body,content_sha256 FROM cg19_document_template WHERE realm_id=$1 AND id=$2 AND version=$3 AND template_kind=$4 AND status='APPROVED' AND hr_signatory_name IS NOT NULL AND cg19_hr_template_assets_ready(realm_id,hr_signature_file_ref,hr_seal_file_ref) FOR SHARE",[realm,x.templateId,x.templateVersion,"HR_"+x.kind]);
  if(!q.rows[0])throw new ConflictException({code:"CG10_TEMPLATE_ASSETS_REQUIRED"});
  return q.rows[0];
 }
 async create(tx:PoolClient,actor:VerifiedFoundationActor,raw:unknown){
  const x=parseHrDocumentDraft(raw);
  const s=await this.subject(tx,actor,x.kind,x.subjectReference),t=await this.template(tx,actor.realmId,x),requestDigest=sha(x);
  if(x.issueDate>s.today||x.expiryDate&&x.expiryDate<=s.today)throw new BadRequestException("Choose a current issue date and future card expiry");
  const previous=(await tx.query<HrDocumentRow>("SELECT * FROM hr_document_request WHERE root_realm_id=$1 AND created_by=$2 AND request_key=$3",[actor.realmId,actor.accountId,x.requestKey])).rows[0];
  if(previous){if(previous.request_digest!==requestDigest)throw new ConflictException("The original request key belongs to different document details");return this.summary(previous);}
  const portrait=x.kind==="EMPLOYEE_ID"?await this.cardPortrait(tx,actor.realmId,s.employee_id!):null;
  const snapshot={kind:x.kind,subjectReference:x.subjectReference,recipient:s.recipient,designation:s.designation,branch:s.branch,department:s.department,
   hireDate:s.hire_date,lastWorkingDate:s.last_working_date,issueDate:x.issueDate,expiryDate:x.expiryDate,templateVersion:t.version,templateHash:t.content_sha256,
   salaryStatus:"NOT_APPLICABLE",sourceVersion:s.employee_version??s.application_revision_no,assignmentVersion:s.assignment_version,...(portrait?{portraitSha256:portrait.sha256}:{}),...(x.letterBody!==undefined?{letterBody:x.letterBody}:{}),...(x.letterDetails?{letterDetails:x.letterDetails}:{})};
  const sourceDigest=sha([s.employee_id,s.application_id,s.application_revision_id,s.assignment_id,s.exit_change_id,t.id,snapshot]);
  const q=await tx.query<HrDocumentRow>(`INSERT INTO hr_document_request(root_realm_id,kind,employee_id,application_id,application_revision_id,application_revision_no,application_source_digest,
   assignment_id,assignment_version,employee_version,exit_change_id,source_branch_ref,template_id,template_version,issue_date,expiry_date,source_snapshot,source_digest,request_key,request_digest,created_by)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb,$18,$19,$20,$21) ON CONFLICT DO NOTHING RETURNING *`,
   [actor.realmId,x.kind,s.employee_id,s.application_id,s.application_revision_id,s.application_revision_no,s.application_source_digest,s.assignment_id,s.assignment_version,s.employee_version,s.exit_change_id,s.branch_ref,t.id,t.version,x.issueDate,x.expiryDate,JSON.stringify(snapshot),sourceDigest,x.requestKey,requestDigest,actor.accountId]);
  if(!q.rows[0]){
   const concurrent=(await tx.query<HrDocumentRow>("SELECT * FROM hr_document_request WHERE root_realm_id=$1 AND created_by=$2 AND request_key=$3",[actor.realmId,actor.accountId,x.requestKey])).rows[0];
   if(concurrent){if(concurrent.request_digest!==requestDigest)throw new ConflictException("The original request key belongs to different document details");return this.summary(concurrent);}
   throw new ConflictException("An identical document intent already exists. Refresh before retrying.");
  }
  return this.summary(q.rows[0]);
 }
 summary(row:HrDocumentRow){return {reference:row.reference,kind:row.kind,status:row.status,revision:row.revision,snapshot:row.source_snapshot};}
 async original(tx:PoolClient,realm:string,id:string,lock=false){
  const q=await tx.query<HrDocumentRow>("SELECT * FROM hr_document_request WHERE root_realm_id=$1 AND id=$2"+(lock?" FOR UPDATE":""),[realm,id]);
  if(!q.rows[0])throw new NotFoundException("Document request unavailable");return q.rows[0];
 }
 async requester(tx:PoolClient,actor:VerifiedFoundationActor,ref:string,lock=false){
  if(!/^CG-HR-DOC-[0-9]{6,}$/.test(ref))throw new BadRequestException("Choose the original document request");
  const q=await tx.query<HrDocumentRow>("SELECT * FROM hr_document_request WHERE root_realm_id=$1 AND reference=$2 AND created_by=$3"+(lock?" FOR UPDATE":""),[actor.realmId,ref,actor.accountId]);
  if(!q.rows[0])throw new NotFoundException("Document request unavailable");return q.rows[0];
 }
 async authorizedHistory(tx:PoolClient,actor:VerifiedFoundationActor,ref:string,own=false){
  if(!/^CG-HR-DOC-[0-9]{6,}$/.test(ref))throw new BadRequestException("Choose the original document");
  const q=await this.history(tx,actor,own,0,ref);
  if(q.length!==1)throw new NotFoundException("Employee document unavailable");return q[0];
 }
 private async historyScope(tx:PoolClient,actor:VerifiedFoundationActor,own:boolean,offset:number,reference:string|null){
  if(own)await this.identity.assertPatientSessionCurrent(tx,actor);
  else await this.identity.assertCurrent(tx,actor,"hr.documents.manage");
  const permitted=own?[]:await this.branches.currentStaffBranchRefs(
   tx,actor.realmId,actor.accountId);
  const selection=`SELECT h.* FROM hr_document_request h JOIN branch b ON b.id=h.source_branch_ref AND b.root_realm_id=h.root_realm_id
   LEFT JOIN hr_employee e ON e.id=h.employee_id AND e.root_realm_id=h.root_realm_id
   WHERE h.root_realm_id=$1 AND ($3::text IS NULL OR h.reference=$3)
    AND (${own?`e.account_ref=$2 AND e.status IN('ACTIVE','PROBATION') AND h.status='APPROVED' AND EXISTS(SELECT 1 FROM hr_employment_assignment current_assignment JOIN branch current_branch ON current_branch.id=current_assignment.branch_ref AND current_branch.root_realm_id=current_assignment.root_realm_id AND current_branch.status='ACTIVE' WHERE current_assignment.root_realm_id=e.root_realm_id AND current_assignment.employee_id=e.id AND current_assignment.valid_from<=CURRENT_DATE AND current_assignment.valid_to IS NULL) AND EXISTS(
     SELECT 1 FROM cg19_generated_document d WHERE d.realm_id=h.root_realm_id AND d.case_id=h.case_ref AND d.state IN('ISSUED','REVOKED'))`:`${scope(5)} AND (
     (h.employee_id IS NULL AND EXISTS(SELECT 1 FROM hr_employee_application ap WHERE ap.root_realm_id=h.root_realm_id AND ap.id=h.application_id AND ap.proposed_branch_ref=h.source_branch_ref)) OR EXISTS(SELECT 1 FROM hr_employment_assignment a WHERE a.root_realm_id=h.root_realm_id AND a.employee_id=h.employee_id
      AND a.branch_ref=h.source_branch_ref AND a.valid_from<=CURRENT_DATE AND (a.valid_to IS NULL OR (e.status='EXITED' AND a.id=h.assignment_id)))
     OR EXISTS(SELECT 1 FROM account_role ar JOIN role r ON r.id=ar.role_id AND r.realm_id=ar.realm_id AND r.active AND r.is_protected WHERE ar.realm_id=$1 AND ar.account_id=$2 AND ar.revoked_at IS NULL))
     AND (h.status<>'DRAFT' OR h.created_by=$2)`})`;
  return {selection,params:[actor.realmId,actor.accountId,reference,offset,...(own?[]:[permitted])]};
 }
 async history(tx:PoolClient,actor:VerifiedFoundationActor,own:boolean,offset:number,reference:string|null=null){
  const {selection,params}=await this.historyScope(tx,actor,own,offset,reference);
  return (await tx.query<HrDocumentRow>(selection+" ORDER BY h.created_at DESC,h.id DESC LIMIT 26 OFFSET $4",params)).rows;
 }
 /** Management register: reuse the exact root, current assignment, branch and own-draft scope.
  * The summary contains aggregate counts and department labels only, never raw rows outside the page.
  */
 async register(tx:PoolClient,actor:VerifiedFoundationActor,options:HrRegisterQuery){
  const {selection,params}=await this.historyScope(tx,actor,false,options.offset,null);
  const base=`WITH scoped AS (${selection}), projected AS (
   SELECT h.*,d.state AS document_state,
    CASE WHEN d.id IS NULL THEN NULL
     WHEN EXISTS(SELECT 1 FROM cg19_upload_intent i JOIN cg19_stored_file f ON f.realm_id=i.realm_id AND f.upload_intent_id=i.id AND f.revoked_at IS NULL AND f.scan_status='CLEAN_VERIFIED'
      WHERE i.realm_id=h.root_realm_id AND i.hr_receipt_document_ref=d.id AND i.classification='HR_RECEIVED_COPY' AND i.status='VALIDATED') THEN 'RECEIVED_COPY_VERIFIED'
     WHEN EXISTS(SELECT 1 FROM cg19_document_event ev WHERE ev.realm_id=h.root_realm_id AND ev.document_id=d.id AND ev.event_key='ACKNOWLEDGED') THEN 'ACKNOWLEDGED'
     ELSE 'AWAITING_ACKNOWLEDGEMENT' END AS receipt_state,
    EXISTS(SELECT 1 FROM cg19_notification n WHERE n.realm_id=h.root_realm_id AND n.hr_document_ref=d.id AND n.source_kind='CG10_DOCUMENT_READY' AND n.state IN('IN_APP','SENT_TO_PROVIDER','DELIVERED')) AS dispatched
   FROM scoped h LEFT JOIN LATERAL (
    SELECT id,state FROM cg19_generated_document d WHERE d.realm_id=h.root_realm_id AND d.case_id=h.case_ref ORDER BY d.issue_revision DESC LIMIT 1
   ) d ON true
  ), family AS (
   SELECT * FROM projected WHERE ($6::text='ALL' OR ($6='LETTERS' AND kind<>'EMPLOYEE_ID') OR kind=$6)
    AND ($7::text='ALL' OR kind=$7)
  ), filtered AS (
   SELECT * FROM family WHERE ($8::text='' OR source_snapshot->>'department'=$8)
    AND ($9::date IS NULL OR issue_date >= $9) AND ($10::date IS NULL OR issue_date <= $10)
    AND ($11::text='ALL' OR ($11='DISPATCHED' AND document_state='ISSUED' AND dispatched) OR status=$11 OR document_state=$11 OR receipt_state=$11)
    AND ($12::text='' OR position(lower($12) in lower(concat_ws(' ',reference,replace(kind,'_',' '),source_snapshot #>> '{letterDetails,subject}',source_snapshot->>'recipient',source_snapshot->>'department',source_snapshot->>'branch'))) > 0)
  )`;
  const args=[...params,options.family,options.kind,options.department,options.from,options.to,options.status,options.search,options.limit];
  const q=await tx.query<{rows:HrDocumentRow[];summary:{total:number;pending:number;issued:number;awaiting:number;received:number;this_month:number;filtered:number;departments:string[]}}>(base+`, totals AS (
SELECT
   count(*)::int AS total,
   count(*) FILTER(WHERE status='SUBMITTED')::int AS pending,
   count(*) FILTER(WHERE document_state='ISSUED')::int AS issued,
   count(*) FILTER(WHERE document_state='ISSUED' AND receipt_state='AWAITING_ACKNOWLEDGEMENT')::int AS awaiting,
   count(*) FILTER(WHERE receipt_state='RECEIVED_COPY_VERIFIED')::int AS received,
   count(*) FILTER(WHERE document_state='ISSUED' AND to_char(issue_date,'YYYY-MM')=to_char(now() AT TIME ZONE 'Asia/Kolkata','YYYY-MM'))::int AS this_month,
   (SELECT count(*)::int FROM filtered) AS filtered,
   COALESCE(array_agg(DISTINCT source_snapshot->>'department' ORDER BY source_snapshot->>'department') FILTER(WHERE nullif(source_snapshot->>'department','') IS NOT NULL),ARRAY[]::text[]) AS departments
   FROM family
   ), page AS (
    SELECT * FROM filtered ORDER BY created_at DESC,id DESC LIMIT ($13::int+1) OFFSET $4
   ) SELECT (SELECT row_to_json(totals) FROM totals) AS summary,
    COALESCE((SELECT json_agg(page ORDER BY created_at DESC,id DESC) FROM page),'[]'::json) AS rows`,args);
  if(!q.rows[0])throw new ConflictException("Document register could not be verified");
  return q.rows[0];
 }
 async verifyCurrent(tx:PoolClient,actor:VerifiedFoundationActor,row:HrDocumentRow){
  const snapshot=row.source_snapshot;
  let letterDetails:ReturnType<typeof parseHrLetterDetails>;
  try{letterDetails=parseHrLetterDetails(snapshot.letterDetails,row.kind);}catch{throw new ConflictException("Original letter information is invalid");}
  if(snapshot.letterBody!==undefined&&(row.kind==="EMPLOYEE_ID"||typeof snapshot.letterBody!=="string"||snapshot.letterBody.length>1200||snapshot.letterBody.trim().length<20||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(snapshot.letterBody)||snapshot.letterBody.split(/\r?\n/).some(line=>line.startsWith("[card-fields] "))))throw new ConflictException("Original letter content is invalid");
  if(typeof snapshot.subjectReference!=="string")throw new ConflictException("Original document subject unavailable");
  const s=await this.subject(tx,actor,row.kind,snapshot.subjectReference);
  if(typeof snapshot.expiryDate==="string"&&snapshot.expiryDate<=s.today)throw new ConflictException("Employee card expiry has passed; create a new request");
  const t=await this.template(tx,actor.realmId,{kind:row.kind,templateId:row.template_id,templateVersion:row.template_version,subjectReference:snapshot.subjectReference,issueDate:String(snapshot.issueDate),expiryDate:typeof snapshot.expiryDate==="string"?snapshot.expiryDate:null,requestKey:row.id});
  const portrait=row.kind==="EMPLOYEE_ID"?await this.cardPortrait(tx,actor.realmId,s.employee_id!):null;
  if(s.employee_id!==row.employee_id||s.application_id!==row.application_id||s.branch_ref!==row.source_branch_ref||
   sha([s.employee_id,s.application_id,s.application_revision_id,s.assignment_id,s.exit_change_id,t.id,{
    kind:row.kind,subjectReference:snapshot.subjectReference,recipient:s.recipient,designation:s.designation,branch:s.branch,department:s.department,
    hireDate:s.hire_date,lastWorkingDate:s.last_working_date,issueDate:snapshot.issueDate,expiryDate:snapshot.expiryDate,templateVersion:t.version,templateHash:t.content_sha256,
    salaryStatus:"NOT_APPLICABLE",sourceVersion:s.employee_version??s.application_revision_no,assignmentVersion:s.assignment_version,...(portrait?{portraitSha256:portrait.sha256}:{}),...(typeof snapshot.letterBody==="string"?{letterBody:snapshot.letterBody}:{}),...(letterDetails?{letterDetails}:{})}])!==row.source_digest)
   throw new ConflictException("The original employee, assignment or approved template changed");
  return s;
 }
}
