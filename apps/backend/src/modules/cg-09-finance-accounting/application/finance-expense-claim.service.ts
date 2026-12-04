import {BadRequestException,ConflictException,Inject,Injectable} from "@nestjs/common";
import {createHash} from "node:crypto";
import {currentHrAllowanceOrigin,assertOwnClaimOrigin} from "../../cg-10-human-resources/application/hr-allowance-origin";
import {requireCurrentVolunteer} from "../../cg-04-membership-volunteers/application/current-volunteer-source";
import {BranchSourceFacade} from "../../cg-02-foundation-structure/application/branch-source.facade";
import type {Pool} from "pg";
import {FinanceClaimApprovalService} from "../../cg-03-registration-approvals/application/finance-claim-approval.service";
import {FinanceClaimEvidenceService} from "../../cg-19-documents-notifications/application/finance-claim-evidence.service";
import {FinanceClaimBillSourceFacade} from "../../cg-19-documents-notifications/application/finance-claim-bill-source.facade";
import {DATABASE} from "../../../core/infrastructure/database.module";
import {SessionService} from "../../cg-01-identity-access/application/session.service";
import {FoundationStructureIdentityFacade} from "../../cg-01-identity-access/application/foundation-structure-identity.facade";

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function invalid(code:string,field?:string):never{
 throw new BadRequestException({code,...(field?{field}:{})});
}
function keyOf(value:unknown):string{
 if(typeof value!=="string"||!UUID.test(value))
  return invalid("FINANCE_CLAIM_REQUEST_KEY_INVALID","requestKey");
 return value;
}
function label(value:unknown,field:"purpose"|"category",min:number,max:number):string{
 if(typeof value!=="string"||value.trim().length<min||value.trim().length>max)
  return invalid(field==="purpose"?"FINANCE_CLAIM_PURPOSE_INVALID":"FINANCE_CLAIM_CATEGORY_INVALID",field);
 return value.trim().replace(/\s+/g," ");
}
function dateOnly(value:unknown):string{
 if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))
  return invalid("FINANCE_CLAIM_DATE_INVALID","expenseDate");
 const date=new Date(value+"T00:00:00Z");
 if(Number.isNaN(date.getTime())||date.toISOString().slice(0,10)!==value)
  return invalid("FINANCE_CLAIM_DATE_INVALID","expenseDate");
 return value;
}
function amount(value:unknown):string{
 if(typeof value!=="string"||!/^([1-9][0-9]{0,11}|0)(\.[0-9]{1,2})?$/.test(value))
  return invalid("FINANCE_CLAIM_AMOUNT_INVALID","amount");
 const [r,p=""]=value.split(".");
 const minor=BigInt(r)*100n+BigInt((p+"00").slice(0,2));
 if(minor<=0n||minor>99999999999999n)
  return invalid("FINANCE_CLAIM_AMOUNT_INVALID","amount");
 return minor.toString();
}
// The original B51 description is free text. Store it in the same immutable claim/revision
// purpose and digest so every reviewer sees it; it never creates a second amount or ledger.
export function allowancePurpose(purpose:unknown,breakdown:unknown):string{
 const title=label(purpose,"purpose",3,180);
 if(title.includes(" | Breakdown: "))return invalid("FINANCE_CLAIM_PURPOSE_INVALID","purpose");
 if(breakdown===undefined||breakdown==="")return title;
 if(typeof breakdown!=="string"||breakdown.trim().length>300||/[\u0000-\u001f\u007f]/.test(breakdown.replace(/[\n\r\t]/g,""))||breakdown.includes(" | Breakdown: "))
  return invalid("FINANCE_CLAIM_BREAKDOWN_INVALID","breakdown");
 const detail=breakdown.trim().replace(/\s+/g," ");
 return detail?title+" | Breakdown: "+detail:title;
}
type Normal={key:string;purpose:string;category:string;expenseDate:string;amountMinor:string;sourceKind:"GENERAL"|"HR_ALLOWANCE";
 volunteerRef:string|null;volunteerProjectRef:string|null;volunteerMethod:"BANK_TRANSFER"|"UPI"|"CASH"|"OTHER"|null;volunteerUtr:string|null};
export function parseFinanceClaimDraft(input:unknown):Normal{
 if(!input||typeof input!=="object"||Array.isArray(input))return invalid("FINANCE_CLAIM_FORM_INVALID");
 const v=input as Record<string,unknown>;
 if(Object.keys(v).some(k=>!["requestKey","purpose","category","expenseDate","amount","sourceKind","breakdown",
  "volunteerRef","volunteerProjectRef","paymentMethod","utr"].includes(k)))
  return invalid("FINANCE_CLAIM_FORM_INVALID");
 if(v.sourceKind!==undefined&&v.sourceKind!=="GENERAL"&&v.sourceKind!=="HR_ALLOWANCE")return invalid("FINANCE_CLAIM_FORM_INVALID");
 if(v.sourceKind!=="HR_ALLOWANCE"&&v.breakdown!==undefined)return invalid("FINANCE_CLAIM_FORM_INVALID");
 const volunteerRef=v.volunteerRef===null||v.volunteerRef===undefined||v.volunteerRef===""?null:keyOf(v.volunteerRef);
 const volunteerProjectRef=v.volunteerProjectRef===null||v.volunteerProjectRef===undefined||v.volunteerProjectRef===""?
  null:keyOf(v.volunteerProjectRef);
 const methodOptions=["BANK_TRANSFER","UPI","CASH","OTHER"] as const;
 const method=v.paymentMethod;
 const volunteerMethod=methodOptions.find(m=>m===method)??null;
 const rawUtr=v.utr;
 const volunteerUtr=rawUtr===null||rawUtr===undefined||rawUtr===""?null:
   typeof rawUtr==="string"&&/^[A-Za-z0-9._/: -]{4,100}$/.test(rawUtr.trim())?rawUtr.trim():
    invalid("FINANCE_CLAIM_FORM_INVALID","utr");
 if(volunteerRef){
  if(v.sourceKind==="HR_ALLOWANCE"||!volunteerMethod||method!==volunteerMethod)
   return invalid("FINANCE_CLAIM_FORM_INVALID","paymentMethod");
 }else if(volunteerProjectRef||volunteerMethod||volunteerUtr||method!==undefined||rawUtr!==undefined)
  return invalid("FINANCE_CLAIM_FORM_INVALID");
 return {sourceKind:v.sourceKind==="HR_ALLOWANCE"?"HR_ALLOWANCE":"GENERAL",key:keyOf(v.requestKey),
  purpose:v.sourceKind==="HR_ALLOWANCE"?allowancePurpose(v.purpose,v.breakdown):label(v.purpose,"purpose",3,500),
  category:label(v.category,"category",2,80),expenseDate:dateOnly(v.expenseDate),amountMinor:amount(v.amount),
  volunteerRef,volunteerProjectRef,volunteerMethod,volunteerUtr};
}
type Claim={id:string;status:string;version:number;create_digest:string};
@Injectable()
export class FinanceExpenseClaimService{
 constructor(@Inject(DATABASE)private readonly db:Pool,
  private readonly sessions:SessionService,
  private readonly identity:FoundationStructureIdentityFacade,
  private readonly branches:BranchSourceFacade,
  private readonly approvals:FinanceClaimApprovalService,
  private readonly evidence:FinanceClaimEvidenceService,
  private readonly billSource:FinanceClaimBillSourceFacade){}
 /** Real CG-01 Foundation requester; never invent an HR employee/volunteer. */
 async create(bearer:string,input:unknown){
  const actor=await this.sessions.requireAction(bearer,"finance.claims.create");
  const v=parseFinanceClaimDraft(input);
  const client=await this.db.connect();
  try{
   await client.query("BEGIN");
   await this.identity.assertCurrent(client,actor,"finance.claims.create");
   const origin=v.sourceKind==="HR_ALLOWANCE"?await currentHrAllowanceOrigin(client,actor):null;
   let volunteer:{id:string;branch_ref:string|null}|null=null;
   if(v.volunteerRef){
    // The form permission is not enough: direct CG09 requests must carry the same
    // current CG04 roster capability and CG02 branch scope as the volunteer screen.
    await this.identity.assertCurrent(client,actor,"volunteers.view");
    const scope=await this.branches.projectBranchScope(client,actor);
    const candidate=(await client.query<{branch_ref:string|null}>(
     "SELECT branch_ref FROM volunteer WHERE root_realm_id=$1 AND id=$2 FOR SHARE",
     [actor.realmId,v.volunteerRef])).rows[0];
    if(!candidate||!(scope.all||candidate.branch_ref&&scope.branches.some(b=>b.value===candidate.branch_ref)))
     throw new ConflictException({code:"FINANCE_CLAIM_SOURCE_INVALID"});
    volunteer=await requireCurrentVolunteer(client,actor.realmId,v.volunteerRef,candidate.branch_ref);
    if(v.volunteerProjectRef){
     const permitted=(await client.query("SELECT 1 FROM project WHERE root_realm_id=$1 AND id=$2 AND branch_ref IS NOT DISTINCT FROM $3::uuid AND status NOT IN('COMPLETED','CANCELLED') FOR SHARE",
       [actor.realmId,v.volunteerProjectRef,volunteer.branch_ref])).rowCount;
     if(!permitted)throw new ConflictException({code:"FINANCE_CLAIM_SOURCE_INVALID"});
    }
   }
   const digest=createHash("sha256").update(JSON.stringify(origin?
    ["CG09_HR_ALLOWANCE_V1",v.purpose,v.category,v.expenseDate,v.amountMinor,origin.hr_employee_id,origin.hr_assignment_id,origin.hr_branch_id]:
    volunteer?["CG09_VOLUNTEER_CLAIM_V1",v.purpose,v.category,v.expenseDate,v.amountMinor,volunteer.id,
     volunteer.branch_ref,v.volunteerProjectRef,v.volunteerMethod,v.volunteerUtr]:
    ["CG09_CLAIM_DRAFT_V1",v.purpose,v.category,v.expenseDate,v.amountMinor])).digest("hex");
   const created=await client.query<Claim>(
    "INSERT INTO expense_claim(root_realm_id,requested_by,category_label,purpose,"+
    " expense_date,amount_minor,create_request_key,create_digest,current_digest,source_kind,hr_employee_id,hr_assignment_id,hr_branch_id,volunteer_ref,volunteer_branch_ref,volunteer_project_ref,volunteer_requested_method,volunteer_entered_utr) "+
    " VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) "+
    " ON CONFLICT(root_realm_id,requested_by,create_request_key) DO NOTHING "+
    " RETURNING id,status,version,create_digest",
    [actor.realmId,actor.accountId,v.category,v.purpose,v.expenseDate,
     v.amountMinor,v.key,digest,digest,v.sourceKind,origin?.hr_employee_id??null,origin?.hr_assignment_id??null,origin?.hr_branch_id??null,
     volunteer?.id??null,volunteer?.branch_ref??null,v.volunteerProjectRef,v.volunteerMethod,v.volunteerUtr]);
   let row=created.rows[0],replayed=false;
   if(!row){
    const found=await client.query<Claim>(
     "SELECT id,status,version,create_digest FROM expense_claim "+
     "WHERE root_realm_id=$1 AND requested_by=$2 AND create_request_key=$3 FOR SHARE",
     [actor.realmId,actor.accountId,v.key]);
    row=found.rows[0];
    if(row)await assertOwnClaimOrigin(client,actor,row.id);
    if(!row||row.create_digest!==digest)
     throw new ConflictException({code:"FINANCE_CLAIM_REPLAY_CONFLICT",field:"requestKey"});
    replayed=true;
   }else{
    await client.query(
     "INSERT INTO expense_claim_revision(root_realm_id,claim_id,version,current_digest,"+
     "category_label,purpose,expense_date,amount_minor,recorded_by) "+
     "VALUES($1,$2,1,$3,$4,$5,$6,$7,$8)",
     [actor.realmId,row.id,digest,v.category,v.purpose,v.expenseDate,v.amountMinor,actor.accountId]);
    await client.query(
     "INSERT INTO finance_event(root_realm_id,actor_ref,entity_kind,entity_ref,action,request_key) "+
     "VALUES($1,$2,'CLAIM',$3,'CLAIM_DRAFT_CREATED',$4)",
     [actor.realmId,actor.accountId,row.id,v.key]);
   }
   await client.query("COMMIT");
   return {confirmed:true,claimRef:row.id,status:row.status,version:row.version,
    replayed,nextStep:"VERIFIED_BILL_REQUIRED_BEFORE_SUBMISSION"};
  }catch(e){await client.query("ROLLBACK");throw e;}finally{client.release();}
 }
 async mine(bearer:string,offsetInput?:string,sourceInput?:string,statusInput?:string,queryInput?:string){
  if(sourceInput!==undefined&&sourceInput!=="GENERAL"&&sourceInput!=="HR_ALLOWANCE")return invalid("FINANCE_CLAIM_FILTER_INVALID");
  const source=sourceInput??"GENERAL";
  const status=statusInput??"ALL",search=queryInput??"";
  if(!["ALL","DRAFT","SUBMITTED","APPROVED","PAYABLE","PAYMENT_REQUESTED","PAYMENT_VERIFIED_UNPOSTED","PAID_VERIFIED","RETURNED","REJECTED"].includes(status)||typeof search!=="string"||search.length>80||/[\u0000-\u001f\u007f]/.test(search))return invalid("FINANCE_CLAIM_FILTER_INVALID");
  const actor=await this.sessions.requireAction(bearer,"finance.claims.view");
  if(offsetInput!==undefined&&!/^(0|[1-9][0-9]{0,4})$/.test(offsetInput))
   return invalid("FINANCE_CLAIM_FILTER_INVALID","offset");
  const offset=Number(offsetInput??"0");
  const client=await this.db.connect();
  try{
   await client.query("BEGIN");
   await this.identity.assertCurrent(client,actor,"finance.claims.view");
   const origin=source==="HR_ALLOWANCE"?await currentHrAllowanceOrigin(client,actor):null;
   type ClaimRow={claimRef:string;claimNumber:string;category:string;purpose:string;expenseDate:string;amountMinor:string;status:string;version:number;createdAt:Date;paymentState:string};
   const scopedSql="SELECT id AS \"claimRef\",claim_number AS \"claimNumber\",category_label AS category,purpose, "+
    "expense_date::text AS \"expenseDate\",amount_minor::text AS \"amountMinor\", "+
    "status,version,created_at AS \"createdAt\", "+
    "CASE WHEN status<>'APPROVED' THEN 'NOT_PAYABLE' "+
    "WHEN EXISTS(SELECT 1 FROM expense_claim_voucher_link l JOIN finance_voucher v ON v.id=l.voucher_id AND v.root_realm_id=l.root_realm_id AND v.status='POSTED' JOIN finance_voucher_payment_verification p ON p.voucher_id=v.id AND p.root_realm_id=v.root_realm_id AND p.status='VERIFIED' WHERE l.root_realm_id=expense_claim.root_realm_id AND l.claim_id=expense_claim.id AND l.link_kind='PAYOUT' AND p.voucher_revision=v.version AND v.expense_claim_id=expense_claim.id AND v.expense_claim_version=expense_claim.version AND NOT EXISTS(SELECT 1 FROM finance_manual_journal_reversal rev WHERE rev.root_realm_id=l.root_realm_id AND rev.original_journal_id=l.ledger_journal_id)) THEN 'PAID_VERIFIED' "+
    "WHEN EXISTS(SELECT 1 FROM finance_voucher v JOIN finance_voucher_payment_verification p ON p.voucher_id=v.id AND p.root_realm_id=v.root_realm_id AND p.voucher_revision=v.version AND p.status='VERIFIED' WHERE v.root_realm_id=expense_claim.root_realm_id AND v.expense_claim_id=expense_claim.id AND v.expense_claim_version=expense_claim.version AND v.voucher_type='PAYMENT' AND v.status='PAID_VERIFIED') THEN 'PAYMENT_VERIFIED_UNPOSTED' "+
    "WHEN EXISTS(SELECT 1 FROM finance_voucher v WHERE v.root_realm_id=expense_claim.root_realm_id AND v.expense_claim_id=expense_claim.id AND v.expense_claim_version=expense_claim.version AND v.voucher_type='PAYMENT' AND v.status='PAYMENT_REQUESTED') THEN 'PAYMENT_REQUESTED' "+
    "WHEN EXISTS(SELECT 1 FROM expense_claim_voucher_link l JOIN finance_voucher v ON v.id=l.voucher_id AND v.root_realm_id=l.root_realm_id AND v.status='POSTED' WHERE l.root_realm_id=expense_claim.root_realm_id AND l.claim_id=expense_claim.id AND l.link_kind='PAYABLE' AND NOT EXISTS(SELECT 1 FROM finance_manual_journal_reversal rev WHERE rev.root_realm_id=l.root_realm_id AND rev.original_journal_id=l.ledger_journal_id)) THEN 'PAYABLE' ELSE 'APPROVED_UNPOSTED' END AS \"paymentState\" FROM expense_claim "+
    "WHERE root_realm_id=$1 AND requested_by=$2 AND source_kind=$4 "+
    "AND ($4='GENERAL' OR (hr_employee_id=$5::uuid AND hr_assignment_id=$6::uuid AND hr_branch_id=$7::uuid)) ";
   const params=[actor.realmId,actor.accountId,offset,source,origin?.hr_employee_id??null,origin?.hr_assignment_id??null,origin?.hr_branch_id??null];
   if(source==="GENERAL"){
    const result=await client.query<ClaimRow>(`WITH scoped AS (${scopedSql}) SELECT * FROM scoped
     WHERE ($8='ALL' OR (CASE WHEN status='APPROVED' AND "paymentState" IN('PAYABLE','PAID_VERIFIED','PAYMENT_REQUESTED','PAYMENT_VERIFIED_UNPOSTED') THEN "paymentState" ELSE status END)=$8)
     AND ($9='' OR strpos(lower("claimNumber"||' '||category||' '||purpose),$9)>0)
     ORDER BY "createdAt" DESC,"claimRef" DESC LIMIT 31 OFFSET $3`,[...params,status,search.trim().toLowerCase()]);
    await client.query("COMMIT");
    return {claims:result.rows.slice(0,30),nextOffset:result.rows.length>30?offset+30:null};
   }
   const result=await client.query<{page:ClaimRow[];overview:{requestedMinor:string;pendingMinor:string;paidMinor:string;rejectedMinor:string;total:number}}>(
    `WITH scoped AS (${scopedSql}), page AS (
      SELECT * FROM scoped WHERE ($8='ALL' OR (CASE WHEN status='APPROVED' AND "paymentState" IN('PAYABLE','PAID_VERIFIED','PAYMENT_REQUESTED','PAYMENT_VERIFIED_UNPOSTED') THEN "paymentState" ELSE status END)=$8)
      AND ($9='' OR strpos(lower("claimNumber"||' '||category||' '||purpose),$9)>0)
      ORDER BY "createdAt" DESC,"claimRef" DESC LIMIT 31 OFFSET $3
    ) SELECT (SELECT COALESCE(jsonb_agg(to_jsonb(page) ORDER BY "createdAt" DESC,"claimRef" DESC),'[]'::jsonb) FROM page) AS page,
      (SELECT jsonb_build_object(
       'requestedMinor',COALESCE(SUM("amountMinor"::numeric) FILTER(WHERE status<>'DRAFT'),0)::text,
       'pendingMinor',COALESCE(SUM("amountMinor"::numeric) FILTER(WHERE status='SUBMITTED'),0)::text,
       'paidMinor',COALESCE(SUM("amountMinor"::numeric) FILTER(WHERE status='APPROVED' AND "paymentState"='PAID_VERIFIED'),0)::text,
       'rejectedMinor',COALESCE(SUM("amountMinor"::numeric) FILTER(WHERE status='REJECTED'),0)::text,
       'total',COUNT(*)::integer) FROM scoped) AS overview`,[...params,status,search.trim().toLowerCase()]);
   const row=result.rows[0],page=row?.page??[];
   await client.query("COMMIT");
   return {claims:page.slice(0,30),nextOffset:page.length>30?offset+30:null,overview:row?.overview??null};
  }catch(e){await client.query("ROLLBACK");throw e;}finally{client.release();}
 }
 /** Lost-response check: same actor and request key, no second draft. */
 async command(bearer:string,keyInput:string){
  const actor=await this.sessions.requireAction(bearer,"finance.claims.create");
  const key=keyOf(keyInput);
  const client=await this.db.connect();
  try{
   await client.query("BEGIN");
   await this.identity.assertCurrent(client,actor,"finance.claims.create");
   const result=await client.query<{id:string;status:string;version:number}>(
    "SELECT id,status,version FROM expense_claim "+
    "WHERE root_realm_id=$1 AND requested_by=$2 AND create_request_key=$3",
    [actor.realmId,actor.accountId,key]);
   if(result.rows[0])await assertOwnClaimOrigin(client,actor,result.rows[0].id);
   await client.query("COMMIT");
   return result.rows[0]?{confirmed:true,claimRef:result.rows[0].id,
    status:result.rows[0].status,version:result.rows[0].version}:
    {confirmed:false,status:"NOT_FOUND"};
  }catch(e){await client.query("ROLLBACK");throw e;}finally{client.release();}
 }

 /** Every original claim transition is keyed by the authenticated actor and
  * request digest. The result is persisted in the SAME transaction as the source.
  */
 /** Correct only a genuinely returned CG03 case, preserving the SAME claim
  * business reference and all immutable old bill/case revisions.
  */
 async correctReturned(bearer:string,claimInput:string,value:unknown){
  const actor=await this.sessions.requireAction(bearer,"finance.claims.create");
  const claimRef=keyOf(claimInput);
  if(!value||typeof value!=="object"||Array.isArray(value))
   return invalid("FINANCE_CLAIM_FORM_INVALID");
  const body=value as Record<string,unknown>;
  if(Object.keys(body).some(k=>!["requestKey","expectedVersion","purpose","category","expenseDate","amount","breakdown"].includes(k)))
   return invalid("FINANCE_CLAIM_FORM_INVALID");
  const key=keyOf(body.requestKey);
  if(!Number.isSafeInteger(body.expectedVersion)||Number(body.expectedVersion)<1)
   return invalid("FINANCE_CLAIM_STALE","expectedVersion");
  const expected=Number(body.expectedVersion);
  const v={purpose:body.breakdown!==undefined?allowancePurpose(body.purpose,body.breakdown):label(body.purpose,"purpose",3,500),
   category:label(body.category,"category",2,80),
   expenseDate:dateOnly(body.expenseDate),amountMinor:amount(body.amount)};
  const revision=expected+1;
  const hash=createHash("sha256").update(JSON.stringify([
   "CG09_CLAIM_CORRECTED_V1",claimRef,revision,v.purpose,v.category,
   v.expenseDate,v.amountMinor])).digest("hex");
  const digest=createHash("sha256").update(JSON.stringify([
   "CORRECT_CLAIM",claimRef,expected,hash])).digest("hex");
  const tx=await this.db.connect();
  try{
   await tx.query("BEGIN");
   await this.identity.assertCurrent(tx,actor,"finance.claims.create");
   await assertOwnClaimOrigin(tx,actor,claimRef,true);
   const existing=await tx.query<{request_digest:string;result_status:string}>(
    "SELECT request_digest,result_status FROM expense_claim_command "+
    "WHERE root_realm_id=$1 AND actor_ref=$2 AND request_key=$3 FOR SHARE",
    [actor.realmId,actor.accountId,key]);
   if(existing.rows[0]){
    if(existing.rows[0].request_digest!==digest)
     throw new ConflictException({code:"FINANCE_CLAIM_REPLAY_CONFLICT"});
    await tx.query("COMMIT");
    return {confirmed:true,claimRef,status:"DRAFT",
     version:revision,replayed:true};
   }
   const current=await tx.query<{id:string;version:number;status:string;requested_by:string;source_kind:string;
    approval_case_id:string|null}>(
    "SELECT id,version,status,requested_by,source_kind,approval_case_id FROM expense_claim "+
    "WHERE root_realm_id=$1 AND id=$2 FOR UPDATE",[actor.realmId,claimRef]);
   const row=current.rows[0];
   if(body.breakdown!==undefined&&row?.source_kind!=="HR_ALLOWANCE")return invalid("FINANCE_CLAIM_FORM_INVALID");
   if(!row||row.requested_by!==actor.accountId||row.status!=="RETURNED"||
      row.version!==expected||!row.approval_case_id)
    throw new ConflictException({code:"FINANCE_CLAIM_STALE"});
   const decision=await tx.query(
    "SELECT c.id FROM cg03_case c JOIN cg03_case_decision d "+
    "ON d.case_id=c.id AND d.realm_id=c.realm_id "+
    "WHERE c.id=$1 AND c.realm_id=$2 AND c.case_kind='FINANCE_REIMBURSEMENT' "+
    "AND c.finance_claim_id=$3 AND c.finance_claim_revision=$4 "+
    "AND c.status='RETURNED' AND d.action='RETURN' "+
    "AND d.fresh_password_verified_at IS NOT NULL FOR SHARE OF c,d",
    [row.approval_case_id,actor.realmId,claimRef,expected]);
   if(!decision.rowCount)
    throw new ConflictException({code:"FINANCE_CLAIM_REVIEW_UNAVAILABLE"});
   await tx.query(
    "INSERT INTO expense_claim_revision(root_realm_id,claim_id,version,current_digest,"+
    "category_label,purpose,expense_date,amount_minor,recorded_by) "+
    "VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",
    [actor.realmId,claimRef,revision,hash,v.category,v.purpose,v.expenseDate,
     v.amountMinor,actor.accountId]);
   const changed=await tx.query(
    "UPDATE expense_claim SET category_label=$3,purpose=$4,expense_date=$5,"+
    "amount_minor=$6,version=$7,current_digest=$8,status='DRAFT',"+
    "bill_file_id=NULL,bill_file_version=NULL,approval_case_id=NULL "+
    "WHERE id=$1 AND root_realm_id=$2 AND status='RETURNED' AND version=$9 RETURNING id",
    [claimRef,actor.realmId,v.category,v.purpose,v.expenseDate,v.amountMinor,
     revision,hash,expected]);
   if(changed.rowCount!==1)throw new ConflictException({code:"FINANCE_CLAIM_STALE"});
   await tx.query(
    "INSERT INTO expense_claim_command(root_realm_id,claim_id,actor_ref,request_key,"+
    "action,request_digest,result_status,case_id) "+
    "VALUES($1,$2,$3,$4,'CORRECT',$5,'DRAFT',$6)",
    [actor.realmId,claimRef,actor.accountId,key,digest,row.approval_case_id]);
   await tx.query(
    "INSERT INTO finance_event(root_realm_id,actor_ref,entity_kind,entity_ref,action,request_key) "+
    "VALUES($1,$2,'CLAIM',$3,'CLAIM_CORRECTED_AFTER_RETURN',$4)",
    [actor.realmId,actor.accountId,claimRef,key]);
   await tx.query("COMMIT");
   return {confirmed:true,claimRef,status:"DRAFT",version:revision,replayed:false};
  }catch(e){
   await tx.query("ROLLBACK");
   if(e&&typeof e==="object"&&"code" in e&&e.code==="P0919")
    throw new ConflictException({code:"FINANCE_CLAIM_STALE"});
   throw e;
  }finally{tx.release();}
 }
 async submit(bearer:string,claimInput:string,payload:unknown){
  const actor=await this.sessions.requireAction(bearer,"finance.claims.create");
  await this.sessions.requireAction(bearer,"documents.files.view");
  const claimRef=keyOf(claimInput);
  if(!payload||typeof payload!=="object"||Array.isArray(payload))
   return invalid("FINANCE_CLAIM_FORM_INVALID");
  const body=payload as Record<string,unknown>;
  if(Object.keys(body).some(k=>!["requestKey","expectedVersion","billFileRef","billVersion"].includes(k)))
   return invalid("FINANCE_CLAIM_FORM_INVALID");
  const requestKey=keyOf(body.requestKey),fileRef=keyOf(body.billFileRef);
  if(!Number.isSafeInteger(body.expectedVersion)||Number(body.expectedVersion)<1||
     !Number.isSafeInteger(body.billVersion)||Number(body.billVersion)<1)
   return invalid("FINANCE_CLAIM_STALE","expectedVersion");
  const version=Number(body.expectedVersion),fileVersion=Number(body.billVersion);
  const digest=createHash("sha256").update(JSON.stringify([
   "CG09_CLAIM_SUBMIT_V1",claimRef,version,fileRef,fileVersion
  ])).digest("hex");
  const tx=await this.db.connect();
  try{
   await tx.query("BEGIN");
   await this.identity.assertCurrent(tx,actor,"finance.claims.create");
   await assertOwnClaimOrigin(tx,actor,claimRef,true);
   const existing=await tx.query<{request_digest:string;result_status:string;case_id:string}>(
    "SELECT request_digest,result_status,case_id FROM expense_claim_command "+
    "WHERE root_realm_id=$1 AND actor_ref=$2 AND request_key=$3 FOR SHARE",
    [actor.realmId,actor.accountId,requestKey]);
   if(existing.rows[0]){
    if(existing.rows[0].request_digest!==digest)
     throw new ConflictException({code:"FINANCE_CLAIM_REPLAY_CONFLICT"});
    await tx.query("COMMIT");
    return {confirmed:true,claimRef,caseRef:existing.rows[0].case_id,
     status:existing.rows[0].result_status,replayed:true};
   }
   const found=await tx.query<{
    id:string;requested_by:string;version:number;status:string;current_digest:string;
    category_label:string}>(
    "SELECT id,requested_by,version,status,current_digest,category_label "+
    "FROM expense_claim WHERE id=$1 AND root_realm_id=$2 FOR UPDATE",
    [claimRef,actor.realmId]);
   const claim=found.rows[0];
   if(!claim||claim.requested_by!==actor.accountId||claim.version!==version||
      claim.status!=="DRAFT")
    throw new ConflictException({code:"FINANCE_CLAIM_STALE"});
   await this.evidence.guardVerifiedBill(tx,actor,claimRef,version,fileRef,fileVersion);
   const created=await this.approvals.createCase(tx,actor,{
    claimRef,version,digest:claim.current_digest,fileRef,fileVersion,
    requestKey,categoryLabel:claim.category_label
   });
   const change=await tx.query(
    "UPDATE expense_claim SET status='SUBMITTED',bill_file_id=$3,bill_file_version=$4,"+
    "approval_case_id=$5 WHERE id=$1 AND root_realm_id=$2 AND status='DRAFT' "+
    "AND version=$6 RETURNING id",
    [claimRef,actor.realmId,fileRef,fileVersion,created.caseRef,version]);
   if(change.rowCount!==1)throw new ConflictException({code:"FINANCE_CLAIM_STALE"});
   await tx.query(
    "INSERT INTO expense_claim_command(root_realm_id,claim_id,actor_ref,request_key,"+
    "action,request_digest,result_status,case_id) "+
    "VALUES($1,$2,$3,$4,'SUBMIT',$5,'SUBMITTED',$6)",
    [actor.realmId,claimRef,actor.accountId,requestKey,digest,created.caseRef]);
   await tx.query(
    "INSERT INTO finance_event(root_realm_id,actor_ref,entity_kind,entity_ref,action,request_key) "+
    "VALUES($1,$2,'CLAIM',$3,'CLAIM_SUBMITTED',$4)",
    [actor.realmId,actor.accountId,claimRef,requestKey]);
   await tx.query("COMMIT");
   return {confirmed:true,claimRef,caseRef:created.caseRef,
    status:"SUBMITTED",replayed:false};
  }catch(e){
   await tx.query("ROLLBACK");
   if(e&&typeof e==="object"&&"code" in e&&e.code==="P0919")
    throw new ConflictException({code:"FINANCE_CLAIM_BILL_CONFLICT"});
   throw e;
  }finally{tx.release();}
 }
 /** Independently reconcile a protected CG03 decision. No posting or payment. */
 async reconcile(bearer:string,claimInput:string,payload:unknown){
  const actor=await this.sessions.requireAction(bearer,"finance.claims.manage");
  await this.sessions.requireAction(bearer,"documents.files.view");
  const claimRef=keyOf(claimInput);
  if(!payload||typeof payload!=="object"||Array.isArray(payload))
   return invalid("FINANCE_CLAIM_FORM_INVALID");
  const body=payload as Record<string,unknown>;
  if(Object.keys(body).some(k=>!["caseRef","requestKey"].includes(k)))
   return invalid("FINANCE_CLAIM_FORM_INVALID");
  const caseRef=keyOf(body.caseRef),requestKey=keyOf(body.requestKey);
  const digest=createHash("sha256").update(JSON.stringify([
   "CG09_RECONCILE_CLAIM",claimRef,caseRef
  ])).digest("hex");
  const tx=await this.db.connect();
  try{
   await tx.query("BEGIN");
   await this.identity.assertCurrent(tx,actor,"finance.claims.manage");
   const previous=await tx.query<{request_digest:string;result_status:string}>(
    "SELECT request_digest,result_status FROM expense_claim_command "+
    "WHERE root_realm_id=$1 AND actor_ref=$2 AND request_key=$3 FOR SHARE",
    [actor.realmId,actor.accountId,requestKey]);
   if(previous.rows[0]){
    if(previous.rows[0].request_digest!==digest)
     throw new ConflictException({code:"FINANCE_CLAIM_REPLAY_CONFLICT"});
    await tx.query("COMMIT");
    return {confirmed:true,claimRef,status:previous.rows[0].result_status,replayed:true};
   }
   const result=await tx.query<{status:string;version:number;current_digest:string;
    bill_file_id:string|null;bill_file_version:number|null;approval_case_id:string|null}>(
    "SELECT status,version,current_digest,bill_file_id,bill_file_version,"+
    "approval_case_id FROM expense_claim WHERE id=$1 AND root_realm_id=$2 FOR UPDATE",
    [claimRef,actor.realmId]);
   const claim=result.rows[0];
   if(!claim||claim.approval_case_id!==caseRef||!claim.bill_file_id||
      !claim.bill_file_version)
    throw new ConflictException({code:"FINANCE_CLAIM_STALE"});
   const outcome=await this.approvals.outcome(tx,actor,claimRef,claim.version,
    claim.current_digest,claim.bill_file_id,claim.bill_file_version,caseRef);
   const status=["PENDING_OWNER","OWNER_COMPLETED"].includes(outcome.status)?
    "APPROVED":outcome.status;
   if(status==="APPROVED"){
    await this.billSource.guardForReviewer(tx,actor,{
     claimRef,claimVersion:claim.version,fileRef:claim.bill_file_id,
     fileVersion:claim.bill_file_version});
   }
   if(claim.status==="SUBMITTED"){
    const changed=await tx.query(
     "UPDATE expense_claim SET status=$3 WHERE id=$1 AND root_realm_id=$2 "+
     "AND status='SUBMITTED' RETURNING id",[claimRef,actor.realmId,status]);
    if(changed.rowCount!==1)throw new ConflictException({code:"FINANCE_CLAIM_STALE"});
   }else if(claim.status!==status)
    throw new ConflictException({code:"FINANCE_CLAIM_STALE"});
   if(status==="APPROVED")await this.approvals.finish(tx,actor,caseRef);
   await tx.query(
    "INSERT INTO expense_claim_command(root_realm_id,claim_id,actor_ref,"+
    "request_key,action,request_digest,result_status,case_id) "+
    "VALUES($1,$2,$3,$4,'RECONCILE',$5,$6,$7)",
    [actor.realmId,claimRef,actor.accountId,requestKey,digest,status,caseRef]);
   await tx.query(
    "INSERT INTO finance_event(root_realm_id,actor_ref,entity_kind,entity_ref,action,request_key) "+
    "VALUES($1,$2,'CLAIM',$3,$4,$5)",
    [actor.realmId,actor.accountId,claimRef,"CLAIM_REVIEW_"+status,requestKey]);
   await tx.query("COMMIT");
   return {confirmed:true,claimRef,status,replayed:false};
  }catch(e){await tx.query("ROLLBACK");throw e;}finally{tx.release();}
 }
 /** An original expense voucher posts once. A separate paid-verified PAYMENT
  * voucher relieves that same liability. No second expense or shadow ledger.
  */
 async linkVoucher(bearer:string,claimInput:string,payload:unknown){
  const actor=await this.sessions.requireAction(bearer,"finance.claims.manage");
  await this.sessions.requireAction(bearer,"finance.vouchers.view");
  const claimRef=keyOf(claimInput);
  if(!payload||typeof payload!=="object"||Array.isArray(payload))
   return invalid("FINANCE_CLAIM_FORM_INVALID");
  const body=payload as Record<string,unknown>;
  if(Object.keys(body).some(k=>!["voucherRef","linkKind","requestKey"].includes(k)))
   return invalid("FINANCE_CLAIM_FORM_INVALID");
  const voucherRef=keyOf(body.voucherRef),requestKey=keyOf(body.requestKey),
   kind=body.linkKind;
  if(kind!=="PAYABLE"&&kind!=="PAYOUT")
   return invalid("FINANCE_CLAIM_FORM_INVALID");
  const digest=createHash("sha256").update(JSON.stringify([
   "CG09_CLAIM_VOUCHER_LINK",claimRef,voucherRef,kind
  ])).digest("hex");
  const tx=await this.db.connect();
  try{
   await tx.query("BEGIN");
   await this.identity.assertCurrent(tx,actor,"finance.claims.manage");
   const existing=await tx.query<{request_digest:string;result_status:string}>(
    "SELECT request_digest,result_status FROM expense_claim_command "+
    "WHERE root_realm_id=$1 AND actor_ref=$2 AND request_key=$3 FOR SHARE",
    [actor.realmId,actor.accountId,requestKey]);
   if(existing.rows[0]){
    if(existing.rows[0].request_digest!==digest)
     throw new ConflictException({code:"FINANCE_CLAIM_REPLAY_CONFLICT"});
    await tx.query("COMMIT");
    return {confirmed:true,claimRef,voucherRef,linkKind:kind,replayed:true};
   }
   const claim=await tx.query(
    "SELECT id FROM expense_claim WHERE root_realm_id=$1 AND id=$2 "+
    "AND status='APPROVED' FOR SHARE",[actor.realmId,claimRef]);
   if(!claim.rowCount)
    throw new ConflictException({code:"FINANCE_CLAIM_REVIEW_UNAVAILABLE"});
   const voucher=await tx.query<{id:string;journal_id:string}>(
    "SELECT v.id,p.journal_id FROM finance_voucher v "+
    "JOIN finance_voucher_posting p ON p.root_realm_id=v.root_realm_id "+
    "AND p.voucher_id=v.id WHERE v.root_realm_id=$1 AND v.id=$2 "+
    "AND v.status='POSTED' FOR SHARE OF v,p",
    [actor.realmId,voucherRef]);
   if(!voucher.rows[0])
    throw new ConflictException({code:"FINANCE_CLAIM_VOUCHER_INVALID"});
   await tx.query(
    "INSERT INTO expense_claim_voucher_link(root_realm_id,claim_id,voucher_id,"+
    "link_kind,ledger_journal_id,actor_ref,request_key) "+
    "VALUES($1,$2,$3,$4,$5,$6,$7)",
    [actor.realmId,claimRef,voucherRef,kind,voucher.rows[0].journal_id,
     actor.accountId,requestKey]);
   await tx.query(
    "INSERT INTO expense_claim_command(root_realm_id,claim_id,actor_ref,request_key,"+
    "action,request_digest,result_status,voucher_id) "+
    "VALUES($1,$2,$3,$4,$5,$6,'CONFIRMED',$7)",
    [actor.realmId,claimRef,actor.accountId,requestKey,
     kind==="PAYABLE"?"LINK_PAYABLE":"LINK_PAYMENT",digest,voucherRef]);
   await tx.query(
    "INSERT INTO finance_event(root_realm_id,actor_ref,entity_kind,entity_ref,"+
    "action,request_key) VALUES($1,$2,'CLAIM',$3,$4,$5)",
    [actor.realmId,actor.accountId,claimRef,
     kind==="PAYABLE"?"CLAIM_PAYABLE_POSTED":"CLAIM_PAYMENT_VERIFIED",requestKey]);
   await tx.query("COMMIT");
   return {confirmed:true,claimRef,voucherRef,linkKind:kind,replayed:false};
  }catch(e){
   await tx.query("ROLLBACK");
   if(e&&typeof e==="object"&&"code" in e&&
       ["23505","P0920","23503"].includes(String(e.code)))
    throw new ConflictException({code:"FINANCE_CLAIM_VOUCHER_INVALID"});
   throw e;
  }finally{tx.release();}
 }
 async detail(bearer:string,claimInput:string){
  const actor=await this.sessions.requireAction(bearer,"finance.claims.view");
  const claimRef=keyOf(claimInput);
  const tx=await this.db.connect();
  try{await tx.query("BEGIN");await this.identity.assertCurrent(tx,actor,"finance.claims.view");
  await assertOwnClaimOrigin(tx,actor,claimRef);
  const rows=await tx.query<{
   claimRef:string;claimNumber:string;category:string;purpose:string;expenseDate:string;amountMinor:string;
   status:string;version:number;caseRef:string|null;billFileRef:string|null;
   billVersion:number|null;payableVoucherNumber:string|null;
   payoutVoucherNumber:string|null}>(
   "SELECT c.id AS \"claimRef\",c.claim_number AS \"claimNumber\",c.category_label AS category,c.purpose,"+
   "c.expense_date::text AS \"expenseDate\",c.amount_minor::text AS \"amountMinor\","+
   "c.status,c.version,c.approval_case_id AS \"caseRef\",c.bill_file_id AS \"billFileRef\","+
   "c.bill_file_version AS \"billVersion\",pv.voucher_number AS \"payableVoucherNumber\","+
   "mv.voucher_number AS \"payoutVoucherNumber\" FROM expense_claim c "+
   "LEFT JOIN expense_claim_voucher_link pl ON pl.root_realm_id=c.root_realm_id "+
   "AND pl.claim_id=c.id AND pl.link_kind='PAYABLE' "+
   "LEFT JOIN finance_voucher pv ON pv.id=pl.voucher_id AND pv.root_realm_id=c.root_realm_id "+
   "LEFT JOIN expense_claim_voucher_link ml ON ml.root_realm_id=c.root_realm_id "+
   "AND ml.claim_id=c.id AND ml.link_kind='PAYOUT' "+
   "LEFT JOIN finance_voucher mv ON mv.id=ml.voucher_id AND mv.root_realm_id=c.root_realm_id "+
   "WHERE c.root_realm_id=$1 AND c.id=$2 AND c.requested_by=$3",
   [actor.realmId,claimRef,actor.accountId]);
  if(!rows.rows[0])throw new ConflictException({code:"FINANCE_CLAIM_SOURCE_INVALID"});
  await tx.query("COMMIT");return rows.rows[0];
  }catch(e){await tx.query("ROLLBACK");throw e;}finally{tx.release();}
 }
 async workflowCommand(bearer:string,requestInput:string){
  const actor=await this.sessions.verifySession(bearer);
  const key=keyOf(requestInput);
  const tx=await this.db.connect();
  try{await tx.query("BEGIN");await this.identity.assertPatientSessionCurrent(tx,actor);
  const rows=await tx.query<{result_status:string;claim_id:string;action:string}>(
   "SELECT result_status,claim_id,action FROM expense_claim_command "+
   "WHERE root_realm_id=$1 AND actor_ref=$2 AND request_key=$3",
   [actor.realmId,actor.accountId,key]);
  const result=rows.rows[0];
  if(result&&["RECONCILE","LINK_PAYABLE","LINK_PAYMENT"].includes(result.action))await this.identity.assertCurrent(tx,actor,"finance.claims.manage");
  else if(result){await this.identity.assertCurrent(tx,actor,"finance.claims.create");await assertOwnClaimOrigin(tx,actor,result.claim_id);}
  else{try{await this.identity.assertCurrent(tx,actor,"finance.claims.create");}catch{await this.identity.assertCurrent(tx,actor,"finance.claims.manage");}}
  await tx.query("COMMIT");return {confirmed:!!rows.rows[0],status:rows.rows[0]?.result_status??null};
  }catch(e){await tx.query("ROLLBACK");throw e;}finally{tx.release();}
 }


 /** Business-labelled claim options, for finance operator linking a new voucher
  * to the approved source. No unrestricted staff/volunteer directory. */
 async approvedOptions(bearer:string,queryInput?:string){
  const actor=await this.sessions.requireAction(bearer,"finance.claims.manage");
  await this.sessions.requireAction(bearer,"finance.vouchers.manage");
  if(queryInput!==undefined&&(typeof queryInput!=="string"||queryInput.length>80))
   return invalid("FINANCE_CLAIM_FILTER_INVALID","search");
  const query=(queryInput??"").trim();
  const pattern="%"+query.replace(/[\\%_]/g,v=>"\\"+v)+"%";
  const rows=await this.db.query<{claimRef:string;claimNumber:string;version:number;
   category:string;purpose:string;amountMinor:string}>(
   "SELECT id AS \"claimRef\",claim_number AS \"claimNumber\",version,"+
   "category_label AS category,purpose,amount_minor::text AS \"amountMinor\" "+
   "FROM expense_claim WHERE root_realm_id=$1 AND status='APPROVED' "+
   "AND (claim_number ILIKE $2 ESCAPE '\\' OR category_label ILIKE $2 ESCAPE '\\' "+
   "OR purpose ILIKE $2 ESCAPE '\\') "+
   "ORDER BY created_at DESC,id DESC LIMIT 31",
   [actor.realmId,pattern]);
  return {claims:rows.rows.slice(0,30),hasMore:rows.rows.length>30};
 }


 /** Foundation finance register: real claims, current case and posted-voucher
  * links only; purpose is visible to explicitly authorized claim managers. */
 /** U41 dashboard: real root-scoped claim facts only, not posted ledger totals. */
 async dashboard(bearer:string,source="ALL",month=""){
  const actor=await this.sessions.requireAction(bearer,"finance.claims.manage");
  if(!["ALL","HR_ALLOWANCE"].includes(source))return invalid("FINANCE_CLAIM_FILTER_INVALID","source");
  if(month&&!/^[1-9][0-9]{3}-(0[1-9]|1[0-2])$/.test(month))return invalid("FINANCE_CLAIM_FILTER_INVALID","month");
  const period=month?month+"-01":null;
  const dateScope=" AND ($3::date IS NULL OR (expense_date >= $3::date AND expense_date < ($3::date + interval '1 month')))";
  const [totals,months,categories]=await Promise.all([
   this.db.query<{total:number;draft:number;pending:number;approved:number;
    returned:number;rejected:number;claimedMinor:string;approvedMinor:string;pendingMinor:string;rejectedMinor:string;payableMinor:string}>(
    "SELECT COUNT(*)::int AS total,"+
    "COUNT(*) FILTER (WHERE status='DRAFT')::int AS draft,"+
    "COUNT(*) FILTER (WHERE status='SUBMITTED')::int AS pending,"+
    "COUNT(*) FILTER (WHERE status='APPROVED')::int AS approved,"+
    "COUNT(*) FILTER (WHERE status='RETURNED')::int AS returned,"+
    "COUNT(*) FILTER (WHERE status='REJECTED')::int AS rejected,"+
    "COALESCE(SUM(amount_minor),0)::text AS \"claimedMinor\","+
    "COALESCE(SUM(amount_minor) FILTER (WHERE status='APPROVED'),0)::text "+
    "AS \"approvedMinor\",COALESCE(SUM(amount_minor) FILTER (WHERE status='SUBMITTED'),0)::text AS \"pendingMinor\",COALESCE(SUM(amount_minor) FILTER (WHERE status='REJECTED'),0)::text AS \"rejectedMinor\", "+
    "COALESCE(SUM(amount_minor) FILTER (WHERE status='APPROVED' AND EXISTS(SELECT 1 FROM expense_claim_voucher_link l JOIN finance_voucher v ON v.id=l.voucher_id AND v.root_realm_id=l.root_realm_id AND v.status='POSTED' WHERE l.root_realm_id=expense_claim.root_realm_id AND l.claim_id=expense_claim.id AND l.link_kind='PAYABLE' AND NOT EXISTS(SELECT 1 FROM finance_manual_journal_reversal rev WHERE rev.root_realm_id=l.root_realm_id AND rev.original_journal_id=l.ledger_journal_id)) AND NOT EXISTS(SELECT 1 FROM expense_claim_voucher_link l JOIN finance_voucher v ON v.id=l.voucher_id AND v.root_realm_id=l.root_realm_id AND v.status='POSTED' JOIN finance_voucher_payment_verification p ON p.voucher_id=v.id AND p.root_realm_id=v.root_realm_id AND p.status='VERIFIED' WHERE l.root_realm_id=expense_claim.root_realm_id AND l.claim_id=expense_claim.id AND l.link_kind='PAYOUT' AND p.voucher_revision=v.version AND v.expense_claim_id=expense_claim.id AND v.expense_claim_version=expense_claim.version AND NOT EXISTS(SELECT 1 FROM finance_manual_journal_reversal rev WHERE rev.root_realm_id=l.root_realm_id AND rev.original_journal_id=l.ledger_journal_id))),0)::text AS \"payableMinor\" FROM expense_claim WHERE root_realm_id=$1 AND ($2::text='ALL' OR source_kind=$2)"+dateScope,
    [actor.realmId,source,period]),
   this.db.query<{month:string;count:number;amountMinor:string}>(
    "SELECT to_char(date_trunc('month',created_at),'YYYY-MM') AS month,"+
    "COUNT(*)::int AS count,COALESCE(SUM(amount_minor),0)::text AS \"amountMinor\" "+
    "FROM expense_claim WHERE root_realm_id=$1 AND ($2::text='ALL' OR source_kind=$2) "+
    "AND created_at>=date_trunc('month',now())-interval '11 months' "+
    "GROUP BY date_trunc('month',created_at) "+
    "ORDER BY date_trunc('month',created_at) LIMIT 12",
    [actor.realmId,source]),
   this.db.query<{category:string;count:number;amountMinor:string}>(
    "SELECT category_label AS category,COUNT(*)::int AS count,"+
    "COALESCE(SUM(amount_minor),0)::text AS \"amountMinor\" "+
    "FROM expense_claim WHERE root_realm_id=$1 AND ($2::text='ALL' OR source_kind=$2) "+
    dateScope+" GROUP BY category_label ORDER BY SUM(amount_minor) DESC,category_label LIMIT 100",
    [actor.realmId,source,period])
  ]);
  return {cards:totals.rows[0],monthly:months.rows,categories:categories.rows,month:month||null,
   explanation:"Claim request totals include drafts. They do not represent posted expenses or verified payments."};
 }
 async managed(bearer:string,offsetInput?:string,status="ALL",q="",source="ALL",month="",category="",onlyRef?:string){
  const actor=await this.sessions.requireAction(bearer,"finance.claims.manage");
  if(offsetInput!==undefined&&!/^(0|[1-9][0-9]{0,4})$/.test(offsetInput))
   return invalid("FINANCE_CLAIM_FILTER_INVALID","offset");
  if(!["ALL","HR_ALLOWANCE"].includes(source)||!["ALL","DRAFT","SUBMITTED","APPROVED","RETURNED","REJECTED"].includes(status)||typeof q!=="string"||q.length>80)return invalid("FINANCE_CLAIM_FILTER_INVALID");
  if(month&&!/^[1-9][0-9]{3}-(0[1-9]|1[0-2])$/.test(month)||typeof category!=="string"||category.length>80)return invalid("FINANCE_CLAIM_FILTER_INVALID");
  const period=month?month+"-01":null;
  const offset=Number(offsetInput??"0");
  const rows=await this.db.query<{
   claimRef:string;claimNumber:string;category:string;purpose:string;expenseDate:string;
   amountMinor:string;status:string;version:number;approvalCaseRef:string|null;
   payableVoucherNumber:string|null;payoutVoucherNumber:string|null}>(
   "SELECT c.id AS \"claimRef\",c.claim_number AS \"claimNumber\","+
   "c.category_label AS category,c.purpose,c.expense_date::text AS \"expenseDate\","+
   "c.amount_minor::text AS \"amountMinor\",c.status,c.version,"+
   "c.approval_case_id AS \"approvalCaseRef\","+
   "pv.voucher_number AS \"payableVoucherNumber\","+
   "mv.voucher_number AS \"payoutVoucherNumber\" "+
   "FROM expense_claim c LEFT JOIN expense_claim_voucher_link pl "+
   "ON pl.root_realm_id=c.root_realm_id AND pl.claim_id=c.id AND pl.link_kind='PAYABLE' "+
   "LEFT JOIN finance_voucher pv ON pv.id=pl.voucher_id AND pv.root_realm_id=c.root_realm_id "+
   "LEFT JOIN expense_claim_voucher_link ml ON ml.root_realm_id=c.root_realm_id "+
   "AND ml.claim_id=c.id AND ml.link_kind='PAYOUT' "+
   "LEFT JOIN finance_voucher mv ON mv.id=ml.voucher_id AND mv.root_realm_id=c.root_realm_id "+
   "WHERE c.root_realm_id=$1 AND ($3::text='ALL' OR c.status::text=$3) AND ($5::text='ALL' OR c.source_kind=$5) "+
   "AND ($4::text='' OR strpos(lower(c.claim_number||' '||c.category_label||' '||c.purpose),lower($4))>0) AND ($6::date IS NULL OR (c.expense_date >= $6::date AND c.expense_date < ($6::date + interval '1 month'))) AND ($7::text='' OR c.category_label=$7) AND ($8::uuid IS NULL OR c.id=$8) ORDER BY c.created_at DESC,c.id DESC LIMIT 31 OFFSET $2",
   [actor.realmId,offset,status,q.trim(),source,period,category,onlyRef??null]);
  return {claims:rows.rows.slice(0,30),nextOffset:rows.rows.length>30?offset+30:null};
 }

 async managedDetail(bearer:string,claimInput:string){
  const result=await this.managed(bearer,"0","ALL","","ALL","","",keyOf(claimInput));
  if(result.claims.length!==1)throw new ConflictException({code:"FINANCE_CLAIM_SOURCE_INVALID"});
  return result.claims[0];
 }
 async eligibleVouchers(bearer:string,claimInput:string){
  const actor=await this.sessions.requireAction(bearer,"finance.claims.manage");
  await this.sessions.requireAction(bearer,"finance.vouchers.view");
  const claimRef=keyOf(claimInput);
  const claim=await this.db.query(
   "SELECT id FROM expense_claim WHERE id=$1 AND root_realm_id=$2 "+
   "AND status='APPROVED'",[claimRef,actor.realmId]);
  if(!claim.rowCount)
   throw new ConflictException({code:"FINANCE_CLAIM_REVIEW_UNAVAILABLE"});
  const rows=await this.db.query<{voucherRef:string;voucherNumber:string;type:string;
   totalMinor:string;kind:string|null;postedAt:Date}>(
   "SELECT v.id AS \"voucherRef\",v.voucher_number AS \"voucherNumber\","+
   "v.voucher_type AS type,v.total_minor::text AS \"totalMinor\","+
   "l.link_kind AS kind,p.posted_at AS \"postedAt\" "+
   "FROM finance_voucher v JOIN finance_voucher_posting p "+
   "ON p.voucher_id=v.id AND p.root_realm_id=v.root_realm_id "+
   "LEFT JOIN expense_claim_voucher_link l ON l.voucher_id=v.id "+
   "AND l.root_realm_id=v.root_realm_id "+
   "WHERE v.root_realm_id=$1 AND v.expense_claim_id=$2 AND v.status='POSTED' "+
   "ORDER BY p.posted_at DESC,v.id DESC LIMIT 60",
   [actor.realmId,claimRef]);
  return {vouchers:rows.rows};
 }

}
