import {BadRequestException,ConflictException,ForbiddenException,Inject,Injectable} from "@nestjs/common";
import {createHash} from "node:crypto";
import {financeSqlFailure} from "./finance-sql-error";
import {inventoryFinanceReceipt,listInventoryFinanceReceipts} from "../../cg-12-inventory-suppliers/application/inventory-finance-receipt-source";
import type {Pool,PoolClient} from "pg";
import {DATABASE} from "../../../core/infrastructure/database.module";
import {SessionService} from "../../cg-01-identity-access/application/session.service";
import {FoundationStructureIdentityFacade} from "../../cg-01-identity-access/application/foundation-structure-identity.facade";
import {BranchSourceFacade} from "../../cg-02-foundation-structure/application/branch-source.facade";
import type {VerifiedFoundationActor} from "../../cg-01-identity-access/public-api";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Stage="INFO"|"ITEMS"|"PAYMENT";
type Draft={info?:{
 financialYearRef:string;branchRef:string|null;branchVersion:number|null;
 invoiceDate:string;dueDate:string;category:string;purpose:string;
 counterpartyName:string;counterpartyAddress:string|null;replacesInvoiceRef?:string|null;inventoryReceiptRef?:string;inventoryReceiptNumber?:string;inventorySupplierRef?:string;inventorySupplierName?:string};
 items?:{rows:{description:string;quantity:number;unitRateMinor:string;
  lineTotalMinor:string;unit?:string;category?:string}[];grossMinor:string;taxMinor:string;chargesMinor:string;
  totalMinor:string};
 payment?:{receivableAccountRef:string;incomeAccountRef:string;
  taxAccountRef:string|null;terms:string;notes:string|null;expectedPaymentMethod?:"BANK_TRANSFER"|"UPI"|"CASH"|"CHEQUE"|"OTHER"}};
type Stored={id:string;root_realm_id:string;created_by:string;version:number;
 current_digest:string;invoice_number:string;status:string;draft_payload:Draft};
type Previous={request_digest:string;invoice_id:string;source_version:number;result_status:string};
const reject=(code:string,field?:string):never=>{
 throw new BadRequestException({code,...(field?{field}:{})});
};
const ref=(v:unknown,field:string):string=>{
 if(typeof v!=="string"||!UUID.test(v))
  return reject("FINANCE_INVOICE_SOURCE_INVALID",field);
 return v;
};
const text=(v:unknown,field:string,min:number,max:number):string=>{
 if(typeof v!=="string"||v.trim().length<min||v.trim().length>max||
    /[\u0000-\u001f\u007f]/.test(v))
  return reject("FINANCE_INVOICE_TEXT_INVALID",field);
 return v.trim().replace(/\s+/g," ");
};
const day=(v:unknown,field:string):string=>{
 if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))
  return reject("FINANCE_INVOICE_DATE_INVALID",field);
 const date=new Date(v+"T00:00:00Z");
 if(Number.isNaN(date.getTime())||date.toISOString().slice(0,10)!==v)
  return reject("FINANCE_INVOICE_DATE_INVALID",field);
 return v;
};
const money=(v:unknown,field:string,positive=false):bigint=>{
 if(typeof v!=="string"||!/^([1-9][0-9]{0,11}|0)(\.[0-9]{1,2})?$/.test(v))
  return reject("FINANCE_INVOICE_AMOUNT_INVALID",field);
 const [whole,fract=""]=v.split(".");
 const n=BigInt(whole)*100n+BigInt((fract+"00").slice(0,2));
 if(n>99999999999999n||(positive&&n<=0n))
  return reject("FINANCE_INVOICE_AMOUNT_INVALID",field);
 return n;
};
const valid=(body:unknown,keys:string[]):Record<string,unknown>=>{
 if(!body||typeof body!=="object"||Array.isArray(body)||
    Object.keys(body).some(k=>!keys.includes(k)))
  return reject("FINANCE_INVOICE_FORM_INVALID");
 return body as Record<string,unknown>;
};
export function parseStage(stage:Stage,input:unknown):Draft[keyof Draft]{
 if(stage==="INFO"){
  const v=valid(input,["financialYearRef","branchRef","branchVersion",
   "invoiceDate","dueDate","category","purpose","counterpartyName","counterpartyAddress",
   "replacesInvoiceRef","inventoryReceiptRef"]);
  const branch=v.branchRef?ref(v.branchRef,"branchRef"):null;
  const version=branch?v.branchVersion:null;
  if(branch&&(!Number.isSafeInteger(version)||Number(version)<1))
   return reject("FINANCE_BRANCH_STALE","branchRef");
  const date=day(v.invoiceDate,"invoiceDate"),due=day(v.dueDate,"dueDate");
  if(due<date)return reject("FINANCE_INVOICE_DATE_INVALID","dueDate");
  return {financialYearRef:ref(v.financialYearRef,"financialYearRef"),
   branchRef:branch,branchVersion:branch?Number(version):null,
   invoiceDate:date,dueDate:due,
   replacesInvoiceRef:v.replacesInvoiceRef?ref(v.replacesInvoiceRef,"replacesInvoiceRef"):null,
   ...(v.inventoryReceiptRef?{inventoryReceiptRef:ref(v.inventoryReceiptRef,"inventoryReceiptRef")}:{ }),
   category:text(v.category,"category",2,80),purpose:text(v.purpose,"purpose",3,500),
   counterpartyName:text(v.counterpartyName,"counterpartyName",2,150),
   counterpartyAddress:v.counterpartyAddress?text(v.counterpartyAddress,
    "counterpartyAddress",2,250):null};
 }
 if(stage==="ITEMS"){
  const v=valid(input,["rows","tax","charges"]);
  if(!Array.isArray(v.rows)||v.rows.length<1||v.rows.length>40)
   return reject("FINANCE_INVOICE_ITEMS_INVALID","rows");
  let gross=0n;
  const rows=v.rows.map((raw:unknown)=>{
   const x=valid(raw,["description","quantity","unitRate","unit","category"]);
   if(!Number.isSafeInteger(x.quantity)||Number(x.quantity)<1||Number(x.quantity)>1000000)
    return reject("FINANCE_INVOICE_ITEMS_INVALID","rows");
   const rate=money(x.unitRate,"rows",true),quantity=Number(x.quantity);
   const subtotal=rate*BigInt(quantity);gross+=subtotal;
   if(subtotal>99999999999999n||gross>99999999999999n)
    return reject("FINANCE_INVOICE_AMOUNT_INVALID","rows");
   return {description:text(x.description,"rows",2,180),
    quantity,unitRateMinor:rate.toString(),lineTotalMinor:subtotal.toString(),...(x.unit?{unit:text(x.unit,"unit",1,40)}:{}),...(x.category?{category:text(x.category,"category",2,80)}:{})};
  });
  const tax=money(v.tax??"0","tax"),charges=money(v.charges??"0","charges");
  const total=gross+tax+charges;
  if(!gross||total>99999999999999n)
   return reject("FINANCE_INVOICE_AMOUNT_INVALID","rows");
  return {rows,grossMinor:gross.toString(),taxMinor:tax.toString(),
   chargesMinor:charges.toString(),totalMinor:total.toString()};
 }
 const v=valid(input,["receivableAccountRef","incomeAccountRef","taxAccountRef","terms","notes","expectedPaymentMethod"]);
 const asset=ref(v.receivableAccountRef,"receivableAccountRef"),
  income=ref(v.incomeAccountRef,"incomeAccountRef");
 const tax=v.taxAccountRef?ref(v.taxAccountRef,"taxAccountRef"):null;
 if(asset===income||asset===tax||income===tax)
  return reject("FINANCE_INVOICE_ACCOUNT_INVALID","receivableAccountRef");
 const method=["BANK_TRANSFER","UPI","CASH","CHEQUE","OTHER"].find(x=>x===v.expectedPaymentMethod) as NonNullable<NonNullable<Draft["payment"]>["expectedPaymentMethod"]>|undefined;
 if(v.expectedPaymentMethod!==undefined&&v.expectedPaymentMethod!==""&&!method)return reject("FINANCE_INVOICE_FORM_INVALID","expectedPaymentMethod");
 return {receivableAccountRef:asset,incomeAccountRef:income,...(method?{expectedPaymentMethod:method}:{}),
  taxAccountRef:tax,terms:text(v.terms??"Payment due per invoice",
    "terms",3,300),
  notes:v.notes?text(v.notes,"notes",2,500):null};
}
function stageOf(v:unknown):Stage{
 if(v==="INFO"||v==="ITEMS"||v==="PAYMENT")return v;
 return reject("FINANCE_INVOICE_STAGE_INVALID","stage");
}
const digest=(x:unknown)=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
@Injectable()
export class FinanceInvoiceDraftService{
 constructor(@Inject(DATABASE)private readonly db:Pool,
  private readonly sessions:SessionService,
  private readonly identity:FoundationStructureIdentityFacade,
  private readonly branches:BranchSourceFacade){}
 private async owner(bearer:string,write=false){
  return this.sessions.requireAction(bearer,
   write?"finance.invoices.manage":"finance.invoices.view");
 }
 async options(bearer:string){
  const actor=await this.owner(bearer);
  const years=await this.db.query<{yearRef:string;name:string;startOn:string;
    endOn:string;status:string}>(
   "SELECT id AS \"yearRef\",name,start_on::text AS \"startOn\","+
   "end_on::text AS \"endOn\",status FROM financial_year "+
   "WHERE root_realm_id=$1 ORDER BY start_on DESC,id DESC LIMIT 30",[actor.realmId]);
  const branches=await this.branches.financeBranches(bearer,"finance.invoices.view");
  const scope=await this.branches.financeReportScope(bearer,"finance.invoices.view");
  const corrected=await this.db.query<{invoiceRef:string;invoiceNumber:string;
   counterpartyName:string;branchRef:string|null}>(
   "SELECT i.id AS \"invoiceRef\",i.invoice_number AS \"invoiceNumber\","+
   "i.counterparty_name AS \"counterpartyName\",i.branch_id AS \"branchRef\" "+
   "FROM finance_invoice_credit_note c JOIN finance_invoice i "+
   "ON i.id=c.invoice_id AND i.root_realm_id=c.root_realm_id "+
   "WHERE c.root_realm_id=$1 "+
   "AND ($2::boolean OR i.branch_id=ANY($3::uuid[])) "+
   " "+
   "AND NOT EXISTS(SELECT 1 FROM finance_invoice_reissue_link l "+
   "JOIN finance_invoice replacement ON replacement.id=l.replacement_invoice_id "+
   "AND replacement.root_realm_id=l.root_realm_id "+
   "WHERE l.root_realm_id=c.root_realm_id AND l.original_invoice_id=i.id "+
   "AND replacement.status<>'REJECTED') "+
   "ORDER BY c.created_at DESC LIMIT 50",
   [actor.realmId,scope.all,scope.branchRefs]);
  const inventoryReceipts=await listInventoryFinanceReceipts(this.db,actor.realmId,scope.all,scope.branchRefs);
  return {years:years.rows,branches,allBranches:scope.all,correctedInvoices:corrected.rows,inventoryReceipts};
 }
 async accounts(bearer:string,searchInput?:string){
  const actor=await this.owner(bearer);
  if(searchInput!==undefined&&(typeof searchInput!=="string"||searchInput.length>80))
   return reject("FINANCE_INVOICE_FILTER_INVALID","search");
  const allowed=await this.branches.financeBranches(bearer,"finance.invoices.view");
  const branches=allowed.map(b=>b.branchRef);
  const labels=new Map(allowed.map(b=>[b.branchRef,b.name]));
  const q=(searchInput??"").trim();
  const pattern="%"+q.replace(/[\\%_]/g,x=>"\\"+x)+"%";
  const rows=await this.db.query<{accountRef:string;name:string;code:string;
   category:string;branchRef:string|null;branchName:string|null}>(
   "SELECT a.id AS \"accountRef\",a.name,a.code,g.category,"+
   "a.branch_id AS \"branchRef\" "+
   "FROM finance_account a JOIN account_group g ON g.id=a.group_id "+
   "AND g.root_realm_id=a.root_realm_id "+
   "WHERE a.root_realm_id=$1 AND a.status='ACTIVE' "+
   "AND g.category IN('ASSET','INCOME','LIABILITY') "+
   "AND (a.branch_id IS NULL OR a.branch_id=ANY($3::uuid[])) "+
   "AND (a.name ILIKE $2 ESCAPE '\\' OR a.code ILIKE $2 ESCAPE '\\') "+
   "ORDER BY a.name,a.id LIMIT 51",
   [actor.realmId,pattern,branches]);
  return {accounts:rows.rows.slice(0,50).map(a=>({...a,
    branchName:a.branchRef?labels.get(a.branchRef)??null:null})),
    hasMore:rows.rows.length>50};
 }
 private async validateInfo(tx:PoolClient,actor:VerifiedFoundationActor,
  info:NonNullable<Draft["info"]>){
  await this.identity.assertCurrent(tx,actor,"finance.invoices.manage");
  const fy=await tx.query<{start_on:string;end_on:string;status:string}>(
   "SELECT start_on::text,end_on::text,status FROM financial_year "+
   "WHERE id=$1 AND root_realm_id=$2 FOR SHARE",
   [info.financialYearRef,actor.realmId]);
  const y=fy.rows[0];
  if(!y||y.status!=="OPEN"||info.invoiceDate<y.start_on||
     info.invoiceDate>y.end_on)
   throw new ConflictException({code:"FINANCE_YEAR_CLOSED",field:"financialYearRef"});
  if(info.branchRef)
   await this.branches.requireFinanceBranchVersion(tx,actor,info.branchRef,
    info.branchVersion??0,"finance.invoices.manage");
  if(info.replacesInvoiceRef){
   const referenced=await tx.query(
    "SELECT c.id FROM finance_invoice_credit_note c "+
    "JOIN finance_invoice original ON original.id=c.invoice_id "+
    "AND original.root_realm_id=c.root_realm_id "+
    "WHERE original.id=$1 AND original.root_realm_id=$2 "+
    "AND original.status='ISSUED' "+
    "AND original.branch_id IS NOT DISTINCT FROM $3::uuid FOR SHARE OF c,original",
    [info.replacesInvoiceRef,actor.realmId,info.branchRef]);
   if(!referenced.rows[0])
    throw new ConflictException({code:"FINANCE_INVOICE_REISSUE_CONFLICT",
     field:"replacesInvoiceRef"});
  }
 }
 private async validatePayment(tx:PoolClient,actor:VerifiedFoundationActor,
  data:Draft){
  const info=data.info,payment=data.payment;
  if(!payment||!info)return;
  const rows=await tx.query<{id:string;category:string;account_kind:string;branch_id:string|null}>(
   "SELECT a.id,g.category,a.account_kind,a.branch_id FROM finance_account a "+
   "JOIN account_group g ON g.id=a.group_id AND g.root_realm_id=a.root_realm_id "+
   "WHERE a.root_realm_id=$1 AND a.status='ACTIVE' "+
   "AND a.id=ANY($2::uuid[]) FOR SHARE OF a,g",
   [actor.realmId,[payment.receivableAccountRef,payment.incomeAccountRef,
    ...(payment.taxAccountRef?[payment.taxAccountRef]:[])]]);
  const found=new Map(rows.rows.map(r=>[r.id,r]));
  const eligible=(ref:string,cat:string)=>{
   const account=found.get(ref);
   return account?.category===cat&&(cat!=="ASSET"||account.account_kind==="GENERAL")&&
    (account.branch_id===null||account.branch_id===info.branchRef);
  };
  if(!eligible(payment.receivableAccountRef,"ASSET")||
     !eligible(payment.incomeAccountRef,"INCOME")||
     (payment.taxAccountRef&&!eligible(payment.taxAccountRef,"LIABILITY")))
   throw new ConflictException({code:"FINANCE_INVOICE_ACCOUNT_INVALID",
    field:"receivableAccountRef"});
 }
 async save(bearer:string,input:unknown,invoiceInput?:string){
  const actor=await this.owner(bearer,true);
  const body=valid(input,["stage","data","requestKey","expectedVersion"]);
  const stage=stageOf(body.stage),normalized=parseStage(stage,body.data);
  const key=ref(body.requestKey,"requestKey");
  const target=invoiceInput?ref(invoiceInput,"invoiceRef"):null;
  const expected=body.expectedVersion;
  if(target&&(!Number.isSafeInteger(expected)||Number(expected)<1))
   return reject("FINANCE_INVOICE_STALE","expectedVersion");
  if(!target&&expected!==undefined&&expected!==null)
   return reject("FINANCE_INVOICE_FORM_INVALID");
  const fingerprint=digest(["INVOICE_DRAFT_SAVE",stage,normalized,target,expected??null]);
  const tx=await this.db.connect();
  try{
   await tx.query("BEGIN");
   await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",
    [actor.realmId+":"+actor.accountId+":"+key]);
   await this.identity.assertCurrent(tx,actor,"finance.invoices.manage");
   const prior=await tx.query<Previous>(
    "SELECT request_digest,invoice_id,source_version,result_status "+
    "FROM finance_invoice_command "+
    "WHERE root_realm_id=$1 AND actor_ref=$2 AND request_key=$3 FOR SHARE",
    [actor.realmId,actor.accountId,key]);
   if(prior.rows[0]){
    const row=prior.rows[0];
    if(row.request_digest!==fingerprint)
     throw new ConflictException({code:"FINANCE_INVOICE_REPLAY_CONFLICT"});
    const num=await tx.query<{invoice_number:string}>(
     "SELECT invoice_number FROM finance_invoice WHERE id=$1 AND root_realm_id=$2",
     [row.invoice_id,actor.realmId]);
    await tx.query("COMMIT");
    return {confirmed:true,invoiceRef:row.invoice_id,invoiceNumber:num.rows[0]?.invoice_number??null,
     version:row.source_version,status:row.result_status,replayed:true};
   }
   let invoice:Stored|undefined;
   if(target){
    const found=await tx.query<Stored>(
     "SELECT * FROM finance_invoice WHERE id=$1 AND root_realm_id=$2 FOR UPDATE",
     [target,actor.realmId]);
    invoice=found.rows[0];
    if(!invoice||invoice.created_by!==actor.accountId||
       !["DRAFT","RETURNED"].includes(invoice.status)||invoice.version!==expected)
     throw new ConflictException({code:"FINANCE_INVOICE_STALE"});
   }
   const payload:Draft={...(invoice?.draft_payload??{}),[stage.toLowerCase()]:normalized};
   const rights=await this.branches.financeReportScope(bearer,"finance.invoices.manage");
   if(payload.info&&!rights.all&&
      (!payload.info.branchRef||!rights.branchRefs.includes(payload.info.branchRef)))
    throw new ForbiddenException("Select an active branch assigned to your account");
   if(payload.info){
    await this.validateInfo(tx,actor,payload.info);
    if(payload.info.inventoryReceiptRef){
     const source=await inventoryFinanceReceipt(tx,actor.realmId,payload.info.branchRef,payload.info.inventoryReceiptRef);
     if(stage==="INFO")payload.info={...payload.info,inventoryReceiptNumber:source.receiptNumber,inventorySupplierRef:source.supplierRef,inventorySupplierName:source.supplierName};
     else if(payload.info.inventorySupplierRef!==source.supplierRef||payload.info.inventoryReceiptNumber!==source.receiptNumber)
      throw new ConflictException({code:"FINANCE_INVOICE_SOURCE_INVALID",field:"inventoryReceiptRef"});
    }
   }
   if(payload.info&&payload.payment)await this.validatePayment(tx,actor,payload);
   const version=invoice?invoice.version+1:1;
   const sourceDigest=digest(["CG09_INVOICE_REVISION_V1",target??"NEW",version,payload]);
   // A first draft's persisted ID is itself a source fact; digest is actor-bound
   // and version-bound, never a posted financial event key.
   let id=target;
   if(invoice){
    const updated=await tx.query(
     "UPDATE finance_invoice SET version=$3,draft_payload=$4::jsonb,"+
     "current_digest=$5,status='DRAFT',approval_case_id=NULL,"+
     "financial_year_id=NULL,branch_id=NULL,invoice_date=NULL,due_date=NULL,"+
     "category_label=NULL,purpose=NULL,counterparty_name=NULL,counterparty_address=NULL,"+
     "gross_minor=NULL,tax_minor=NULL,charges_minor=NULL,total_minor=NULL,"+
     "receivable_account_id=NULL,income_account_id=NULL,tax_account_id=NULL,updated_at=now() "+
     "WHERE id=$1 AND root_realm_id=$2 AND status IN('DRAFT','RETURNED') "+
     "AND version=$6 RETURNING id",
     [id,actor.realmId,version,JSON.stringify(payload),sourceDigest,invoice.version]);
    if(updated.rowCount!==1)throw new ConflictException({code:"FINANCE_INVOICE_STALE"});
   }else{
    const created=await tx.query<{id:string;invoice_number:string}>(
     "INSERT INTO finance_invoice(root_realm_id,version,draft_payload,current_digest,created_by) "+
     "VALUES($1,$2,$3::jsonb,$4,$5) RETURNING id,invoice_number",
     [actor.realmId,version,JSON.stringify(payload),sourceDigest,actor.accountId]);
    id=created.rows[0].id;
   }
   await tx.query(
    "INSERT INTO finance_invoice_revision(root_realm_id,invoice_id,version,"+
    "payload_digest,draft_payload,actor_ref) "+
    "VALUES($1,$2,$3,$4,$5::jsonb,$6)",
    [actor.realmId,id,version,sourceDigest,JSON.stringify(payload),actor.accountId]);
   await tx.query(
    "INSERT INTO finance_invoice_command(root_realm_id,actor_ref,request_key,invoice_id,"+
    "action,request_digest,result_status,source_version) "+
    "VALUES($1,$2,$3,$4,'DRAFT_SAVE',$5,'DRAFT',$6)",
    [actor.realmId,actor.accountId,key,id,fingerprint,version]);
   await tx.query(
    "INSERT INTO finance_event(root_realm_id,actor_ref,entity_kind,entity_ref,action,request_key) "+
    "VALUES($1,$2,'INVOICE',$3,'INVOICE_DRAFT_SAVED',$4)",
    [actor.realmId,actor.accountId,id,key]);
   const result=await tx.query<{invoice_number:string}>(
    "SELECT invoice_number FROM finance_invoice WHERE id=$1 AND root_realm_id=$2",
    [id,actor.realmId]);
   await tx.query("COMMIT");
   return {confirmed:true,invoiceRef:id,invoiceNumber:result.rows[0].invoice_number,
    version,status:"DRAFT",replayed:false};
  }catch(e){await tx.query("ROLLBACK");financeSqlFailure(e,"invoice");}finally{tx.release();}
 }
 async dashboard(bearer:string){
  const actor=await this.owner(bearer);
  const scope=await this.branches.financeReportScope(bearer,"finance.invoices.view");
  const rows=await this.db.query<{total:number;drafts:number;pending:number;
   approved:number;issued:number;rejected:number;returned:number;
   paidVerified:number;partiallyPaid:number;faceValueMinor:string;issuedMinor:string;
   receivedVerifiedMinor:string;createdLast24h:number;postedOrIssued:number}>(
   "WITH receipt_sums AS (SELECT invoice_id,root_realm_id,"+
   "SUM(amount_minor) AS paid_minor FROM finance_invoice_receipt "+
   "WHERE root_realm_id=$1 GROUP BY invoice_id,root_realm_id) "+
   "SELECT COUNT(i.id)::int AS total,"+
   "COUNT(i.id) FILTER(WHERE i.status='DRAFT')::int AS drafts,"+
   "COUNT(i.id) FILTER(WHERE i.created_at>=now()-interval '24 hours')::int AS \"createdLast24h\","+
   "COUNT(i.id) FILTER(WHERE i.status IN('POSTED','ISSUED') AND c.invoice_id IS NULL AND n.invoice_id IS NULL)::int AS \"postedOrIssued\","+
   "COUNT(i.id) FILTER(WHERE i.status='SUBMITTED')::int AS pending,"+
   "COUNT(i.id) FILTER(WHERE i.status IN('APPROVED','POSTED') "+
   "AND c.invoice_id IS NULL)::int AS approved,"+
   "COUNT(i.id) FILTER(WHERE i.status='ISSUED')::int AS issued,"+
   "COUNT(i.id) FILTER(WHERE i.status='REJECTED')::int AS rejected,"+
   "COUNT(i.id) FILTER(WHERE i.status='RETURNED')::int AS returned,"+
   "COUNT(i.id) FILTER(WHERE i.status='ISSUED' AND i.total_minor>0 "+
   "AND COALESCE(r.paid_minor,0)=i.total_minor)::int AS \"paidVerified\","+
   "COUNT(i.id) FILTER(WHERE i.status='ISSUED' "+
   "AND COALESCE(r.paid_minor,0)>0 AND r.paid_minor<i.total_minor)::int AS \"partiallyPaid\","+
   "COALESCE(SUM(i.total_minor) FILTER(WHERE c.invoice_id IS NULL),0)::text AS \"faceValueMinor\","+
   "COALESCE(SUM(i.total_minor) FILTER(WHERE i.status='ISSUED'),0)::text AS \"issuedMinor\","+
   "COALESCE(SUM(r.paid_minor),0)::text AS \"receivedVerifiedMinor\" "+
   "FROM finance_invoice i LEFT JOIN receipt_sums r "+
   "ON r.invoice_id=i.id AND r.root_realm_id=i.root_realm_id "+
   "LEFT JOIN finance_invoice_posted_cancellation c "+
   "ON c.invoice_id=i.id AND c.root_realm_id=i.root_realm_id "+
   "LEFT JOIN finance_invoice_credit_note n "+
   "ON n.invoice_id=i.id AND n.root_realm_id=i.root_realm_id "+
   "WHERE i.root_realm_id=$1 "+
   "AND ($2::boolean OR i.branch_id=ANY($3::uuid[])) "+
   "",
   [actor.realmId,scope.all,scope.branchRefs]);
  const monthly=await this.db.query<{month:string;count:number;issuedMinor:string}>(
   "SELECT to_char(date_trunc('month',created_at),'YYYY-MM') AS month,"+
   "COUNT(*)::int AS count,"+
   "COALESCE(SUM(total_minor) FILTER(WHERE status='ISSUED'),0)::text AS \"issuedMinor\" "+
   "FROM finance_invoice WHERE root_realm_id=$1 "+
   "AND ($2::boolean OR branch_id=ANY($3::uuid[])) "+
   " "+
   "AND created_at>=date_trunc('month',now())-interval '11 months' "+
   "GROUP BY date_trunc('month',created_at) "+
   "ORDER BY date_trunc('month',created_at) LIMIT 12",
   [actor.realmId,scope.all,scope.branchRefs]);
  return {cards:rows.rows[0],monthly:monthly.rows,
   explanation:"Invoice face value is not paid income. Verified receipts are separately linked to original reconciled bank journals."};
 }
 async list(bearer:string,offsetInput?:string,statusInput?:string,q="",filters:{branchRef?:string;from?:string;to?:string;paymentStatus?:string}={}){
  const actor=await this.owner(bearer);
  const scope=await this.branches.financeReportScope(bearer,"finance.invoices.view");
  if(offsetInput!==undefined&&!/^(0|[1-9][0-9]{0,4})$/.test(offsetInput))
   return reject("FINANCE_INVOICE_FILTER_INVALID","offset");
  const validStatus=new Set(["ALL","DRAFT","SUBMITTED","RETURNED","REJECTED",
   "APPROVED","POSTED","ISSUED","REVERSED","CREDITED"]);
  if(statusInput!==undefined&&!validStatus.has(statusInput))
   return reject("FINANCE_INVOICE_FILTER_INVALID","status");
  if(typeof q!=="string"||q.length>80)return reject("FINANCE_INVOICE_FILTER_INVALID","q");
  const chosen=statusInput&&statusInput!=="ALL"?statusInput:null;
  const branch=filters.branchRef?ref(filters.branchRef,"branchRef"):null;
  const from=filters.from?day(filters.from,"from"):null,to=filters.to?day(filters.to,"to"):null;
  const payment=filters.paymentStatus||null;
  if((from&&to&&from>to)||(payment&&!["UNPAID","PARTIAL","PAID"].includes(payment)))return reject("FINANCE_INVOICE_FILTER_INVALID");
  const offset=Number(offsetInput??"0");
  const rows=await this.db.query<{invoiceRef:string;invoiceNumber:string;
   createdAt:Date;invoiceDate:string|null;dueDate:string|null;category:string|null;
   counterpartyName:string|null;totalMinor:string|null;status:string;version:number;receivedMinor:string;paymentStatus:string}>(
   "SELECT i.id AS \"invoiceRef\",i.invoice_number AS \"invoiceNumber\","+
   "i.created_at AS \"createdAt\",i.invoice_date::text AS \"invoiceDate\","+
   "i.due_date::text AS \"dueDate\",i.category_label AS category,"+
   "i.counterparty_name AS \"counterpartyName\",i.total_minor::text AS \"totalMinor\","+
   "CASE WHEN c.invoice_id IS NOT NULL THEN 'REVERSED' "+
   "WHEN n.invoice_id IS NOT NULL THEN 'CREDITED' ELSE i.status END AS status,"+
   "i.version,COALESCE(r.paid_minor,0)::text AS \"receivedMinor\", "+
   "CASE WHEN i.status<>'ISSUED' OR c.invoice_id IS NOT NULL OR n.invoice_id IS NOT NULL THEN 'NOT_APPLICABLE' WHEN COALESCE(r.paid_minor,0)=0 THEN 'UNPAID' WHEN r.paid_minor=i.total_minor THEN 'PAID' WHEN r.paid_minor<i.total_minor THEN 'PARTIAL' ELSE 'REVIEW_REQUIRED' END AS \"paymentStatus\" FROM finance_invoice i "+
   "LEFT JOIN LATERAL (SELECT SUM(amount_minor) AS paid_minor FROM finance_invoice_receipt WHERE root_realm_id=i.root_realm_id AND invoice_id=i.id) r ON true "+
   "LEFT JOIN finance_invoice_posted_cancellation c "+
   "ON c.invoice_id=i.id AND c.root_realm_id=i.root_realm_id "+
   "LEFT JOIN finance_invoice_credit_note n "+
   "ON n.invoice_id=i.id AND n.root_realm_id=i.root_realm_id "+
   "WHERE i.root_realm_id=$1 "+
   "AND ($4::boolean OR i.branch_id=ANY($5::uuid[])) "+
   " "+
   "AND ($3::text IS NULL OR "+
   "($3='REVERSED' AND c.invoice_id IS NOT NULL) OR "+
   "($3='CREDITED' AND n.invoice_id IS NOT NULL) OR "+
   "($3 NOT IN('REVERSED','CREDITED') AND i.status=$3 "+
   "AND c.invoice_id IS NULL AND n.invoice_id IS NULL)) "+
   "AND ($6::text='' OR strpos(lower(i.invoice_number),lower($6))>0 OR strpos(lower(COALESCE(i.counterparty_name,'')),lower($6))>0 OR strpos(lower(COALESCE(i.category_label,'')),lower($6))>0) "+
   "AND ($7::uuid IS NULL OR i.branch_id=$7) AND ($8::date IS NULL OR i.invoice_date>=$8) AND ($9::date IS NULL OR i.invoice_date<=$9) "+
   "AND ($10::text IS NULL OR (i.status='ISSUED' AND c.invoice_id IS NULL AND n.invoice_id IS NULL AND (($10='UNPAID' AND COALESCE(r.paid_minor,0)=0) OR ($10='PARTIAL' AND r.paid_minor>0 AND r.paid_minor<i.total_minor) OR ($10='PAID' AND i.total_minor>0 AND r.paid_minor=i.total_minor)))) "+
   "ORDER BY i.created_at DESC,i.id DESC LIMIT 41 OFFSET $2",
   [actor.realmId,offset,chosen,scope.all,scope.branchRefs,q.trim(),branch,from,to,payment]);
  return {invoices:rows.rows.slice(0,40),nextOffset:rows.rows.length>40?offset+40:null};
 }
 async detail(bearer:string,invoiceInput:string){
  const actor=await this.owner(bearer);
  const scope=await this.branches.financeReportScope(bearer,"finance.invoices.view");
  const id=ref(invoiceInput,"invoiceRef");
  const rows=await this.db.query<{invoiceRef:string;invoiceNumber:string;
   createdBy:string;version:number;status:string;draft:Draft;sourceDigest:string}>(
   "SELECT i.id AS \"invoiceRef\",i.invoice_number AS \"invoiceNumber\","+
   "i.created_by AS \"createdBy\",i.version,"+
   "CASE WHEN c.invoice_id IS NOT NULL THEN 'REVERSED' "+
   "WHEN n.invoice_id IS NOT NULL THEN 'CREDITED' ELSE i.status END AS status,"+
   "i.draft_payload AS draft,i.current_digest AS \"sourceDigest\" "+
   "FROM finance_invoice i LEFT JOIN finance_invoice_posted_cancellation c "+
   "ON c.invoice_id=i.id AND c.root_realm_id=i.root_realm_id "+
   "LEFT JOIN finance_invoice_credit_note n "+
   "ON n.invoice_id=i.id AND n.root_realm_id=i.root_realm_id "+
   "WHERE i.id=$1 AND i.root_realm_id=$2 "+
   "AND ($3::boolean OR i.branch_id=ANY($4::uuid[])) "+
   "",
   [id,actor.realmId,scope.all,scope.branchRefs]);
  if(!rows.rows[0])throw new ConflictException({code:"FINANCE_INVOICE_SOURCE_INVALID"});
  return rows.rows[0];
 }
 async command(bearer:string,keyInput:string){
  const actor=await this.owner(bearer);
  const key=ref(keyInput,"requestKey");
  const rows=await this.db.query<{invoice_id:string;result_status:string;
   source_version:number}>(
   "SELECT invoice_id,result_status,source_version FROM finance_invoice_command "+
   "WHERE root_realm_id=$1 AND actor_ref=$2 AND request_key=$3",
   [actor.realmId,actor.accountId,key]);
  return rows.rows[0]?{confirmed:true,invoiceRef:rows.rows[0].invoice_id,
   status:rows.rows[0].result_status,version:rows.rows[0].source_version}:
   {confirmed:false,status:"NOT_FOUND"};
 }
}
