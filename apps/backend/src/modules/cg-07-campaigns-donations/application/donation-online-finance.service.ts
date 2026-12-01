import {BadRequestException,ConflictException,ForbiddenException,Inject,Injectable,NotFoundException,
 ServiceUnavailableException} from "@nestjs/common";
import {createHash} from "node:crypto";
import type {Pool,PoolClient} from "pg";
import {DATABASE} from "../../../core/infrastructure/database.module";
import {SessionService} from "../../cg-01-identity-access/application/session.service";
import {FoundationStructureIdentityFacade} from "../../cg-01-identity-access/application/foundation-structure-identity.facade";
import {ProtectedAccessOwnerService} from "../../cg-01-identity-access/application/protected-access-owner.service";
import {BranchSourceFacade} from "../../cg-02-foundation-structure/application/branch-source.facade";
import {DonationFinancePostingFacade} from "../../cg-09-finance-accounting/application/donation-finance-posting.facade";
import type {VerifiedFoundationActor as Actor} from "../../cg-01-identity-access/public-api";
const ID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const NUMBER=/^CG-DON-[0-9]{8}$/;
const digest=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const bad=()=>new ConflictException("The verified payment or finance posting changed. Refresh before retrying.");
const body=(v:unknown,keys:string[])=>{
 if(!v||typeof v!=="object"||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))
  throw new BadRequestException("Check the Foundation gateway finance confirmation.");
 return v as Record<string,unknown>;
};
type PostingPolicy={version:number;enabled:boolean;approved_by:string;approved_access_version:string;clearing_account_ref:string|null;income_account_ref:string|null;max_amount_minor:string|null;merchant_reference:string|null;credential_revision:string|null;request_key:string};
type Online={id:string;root_realm_id:string;branch_ref:string|null;amount_minor:string;
 source_status:string;donation_number:string};
@Injectable()
export class DonationOnlineFinanceService{
 constructor(@Inject(DATABASE)private readonly db:Pool,private readonly sessions:SessionService,
  private readonly identity:FoundationStructureIdentityFacade,
  private readonly branches:BranchSourceFacade,
  private readonly owner:ProtectedAccessOwnerService,
  private readonly finance:DonationFinancePostingFacade){}
 private async run<T>(token:string,fn:(tx:PoolClient,a:Actor)=>Promise<T>){
  const a=await this.sessions.requireAction(token,"finance.journals.post");
  const tx=await this.db.connect();
  try{await tx.query("BEGIN");await this.identity.assertCurrent(tx,a,"finance.journals.post");
   const out=await fn(tx,a);await tx.query("COMMIT");return out;
  }catch(e){try{await tx.query("ROLLBACK");}catch{}throw e;}finally{tx.release();}
 }
 private async scope(tx:PoolClient,a:Actor,branch:string|null){
  if(branch===null)await this.branches.requireFinanceRootScope(tx,a,"finance.journals.post");
  else await this.branches.requireFinanceActiveBranch(tx,a,branch,"finance.journals.post");
 }
 private async current(tx:PoolClient,a:Actor,n:string){
  const d=(await tx.query<Online>("SELECT id,root_realm_id,branch_ref,amount_minor::text,"+
   "source_status,donation_number FROM donation WHERE root_realm_id=$1 "+
   "AND donation_number=$2 FOR UPDATE",[a.realmId,n])).rows[0];
  if(!d)throw new NotFoundException("This donation is unavailable to current Foundation finance.");
  await this.scope(tx,a,d.branch_ref);
  return d;
 }
 private async verified(tx:PoolClient,a:Pick<Actor,"realmId">,donation:string){
  const q=await tx.query<{id:string;external_reference:string;merchant_reference:string;
   amount_minor:string;immutable_digest:string;verified_date:string}>(
   "SELECT a.id,a.external_reference,a.merchant_reference,d.amount_minor::text,"+
   "p.immutable_digest,(p.signed_verified_at AT TIME ZONE 'Asia/Kolkata')::date::text AS verified_date FROM donation_payment_attempt a "+
   "JOIN donation d ON d.root_realm_id=a.root_realm_id AND d.id=a.donation_id "+
   "JOIN donation_payment_event p ON p.root_realm_id=a.root_realm_id AND p.attempt_id=a.id "+
   "AND p.donation_id=d.id AND p.provider=a.provider "+
   "AND p.merchant_reference=a.merchant_reference "+
   "WHERE d.root_realm_id=$1 AND d.id=$2 AND a.method='ONLINE' "+
   "AND a.provider='razorpay' AND a.status IN('VERIFIED_EXTERNAL','RECONCILIATION_PENDING','RECEIVED_POSTED') "+
   "AND p.outcome='SUCCESS' AND p.amount_minor=d.amount_minor AND p.currency='INR' AND p.signed_verified_at IS NOT NULL AND p.provider_payment_id IS NOT NULL "+
   "AND EXISTS(SELECT 1 FROM integration_connection c "+
    "WHERE c.foundation_realm_id=d.root_realm_id AND c.scope_kind='FOUNDATION' "+
    "AND c.provider='razorpay' AND c.purpose='donations' "+
    "AND c.verification_status='VERIFIED' "+
    "AND c.last_checked_credential_revision=c.credential_revision "+
    "AND c.secret_reference=$3) ORDER BY p.recorded_at DESC LIMIT 2 FOR SHARE OF a,d,p",
   [a.realmId,donation,process.env.CG07_RAZORPAY_SECRET_REF??""]);
  if(q.rows.length!==1)throw new ConflictException("Provider confirmation is not uniquely and independently verified.");
  if(q.rows[0].merchant_reference!==process.env.CG07_RAZORPAY_KEY_ID)
   throw new ConflictException("Foundation provider merchant configuration changed.");
  return q.rows[0];
 }
 /** Visible, bounded reconciliation queue. An externally paid link is not
  * received finance until an original signed SUCCESS event and CG09 posting. */
 async reconciliationQueue(token:string){
  return this.run(token,async(tx,a)=>{
   const scope=await this.branches.financeReportScope(token,"finance.journals.post");
   const rows=await tx.query<{donationNumber:string;amountMinor:string;providerStatus:string;
      signedVerified:boolean;createdAt:Date}>(`
    SELECT d.donation_number AS "donationNumber",d.amount_minor::text AS "amountMinor",
     a.status AS "providerStatus",d.created_at AS "createdAt",
     EXISTS(SELECT 1 FROM donation_payment_event p
      WHERE p.root_realm_id=a.root_realm_id AND p.attempt_id=a.id
       AND p.donation_id=d.id AND p.outcome='SUCCESS'
       AND p.amount_minor=d.amount_minor AND p.currency='INR') AS "signedVerified"
    FROM donation d JOIN donation_payment_attempt a
     ON a.root_realm_id=d.root_realm_id AND a.donation_id=d.id
    WHERE d.root_realm_id=$1 AND ($2::boolean OR d.branch_ref=ANY($3::uuid[]))
     AND a.method='ONLINE' AND a.provider='razorpay'
     AND d.source_status IN('VERIFIED_EXTERNAL','RECONCILIATION_PENDING')
     AND a.status IN('VERIFIED_EXTERNAL','RECONCILIATION_PENDING')
     AND NOT EXISTS(SELECT 1 FROM donation_finance_effect e
       WHERE e.root_realm_id=d.root_realm_id AND e.donation_id=d.id AND e.status='POSTED')
    ORDER BY d.created_at DESC,d.id DESC LIMIT 101`,
    [a.realmId,scope.all,scope.branchRefs]);
   return {items:rows.rows.slice(0,100),hasMore:rows.rows.length>100,
    message:"A provider readback is not a receipt. Signed event and original CG09 posting remain mandatory."};
  });
 }
 async options(token:string,raw:unknown){
  const x=body(raw,["donationNumber"]);
  if(typeof x.donationNumber!=="string"||!NUMBER.test(x.donationNumber))
   throw new BadRequestException("Enter a valid Foundation donation number.");
  return this.run(token,async(tx,a)=>{
   const d=await this.current(tx,a,String(x.donationNumber));
   if(!["VERIFIED_EXTERNAL","RECONCILIATION_PENDING"].includes(d.source_status))throw bad();
   await this.verified(tx,a,d.id);
   return {donationNumber:d.donation_number,amountMinor:d.amount_minor,
    ...await this.finance.providerOptions(tx,a,d.branch_ref)};
  });
 }
 async post(token:string,raw:unknown){
  const x=body(raw,["donationNumber","requestKey","clearingAccountRef",
   "incomeAccountRef","financialYearRef","postingDate","currentPassword"]);
  if(typeof x.donationNumber!=="string"||!NUMBER.test(x.donationNumber)||
   typeof x.requestKey!=="string"||!ID.test(x.requestKey)||
   typeof x.clearingAccountRef!=="string"||!ID.test(x.clearingAccountRef)||
   typeof x.incomeAccountRef!=="string"||!ID.test(x.incomeAccountRef)||
   typeof x.financialYearRef!=="string"||!ID.test(x.financialYearRef)||
   typeof x.postingDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(x.postingDate)||
   typeof x.currentPassword!=="string"||x.currentPassword.length<8||
   Buffer.byteLength(x.currentPassword)>1024)
   throw new BadRequestException("Check the actual verified provider finance posting details.");
  const actor=await this.sessions.requireAction(token,"finance.journals.post");
  await this.sessions.limitFoundationRootProof(actor);
  return this.run(token,async(tx,a)=>{
   await this.owner.verifyReviewer(tx,a,"approvals.review",true);
   const d=await this.current(tx,a,String(x.donationNumber));
   const eventKey=String(x.requestKey),entryDigest=digest(["CG07_PROVIDER_SETTLEMENT",d.id,
    x.clearingAccountRef,x.incomeAccountRef,x.financialYearRef,x.postingDate,d.amount_minor]);
   const prior=(await tx.query<{source_event_key:string;immutable_digest:string;status:string}>(
    "SELECT source_event_key,immutable_digest,status FROM donation_finance_effect "+
    "WHERE root_realm_id=$1 AND donation_id=$2 FOR SHARE",[a.realmId,d.id])).rows[0];
   if(prior){
    if(prior.source_event_key!==eventKey||prior.immutable_digest!==entryDigest||
     prior.status!=="POSTED")throw bad();
    return {status:"RECEIVED_POSTED",donationNumber:d.donation_number,replayed:true};
   }
   if(!["VERIFIED_EXTERNAL","RECONCILIATION_PENDING"].includes(d.source_status))throw bad();
   const proof=await this.verified(tx,a,d.id);
   await this.sessions.requireFreshFoundationRootProof(tx,a,String(x.currentPassword));
   await this.recordVerified(tx,a,d,proof,{eventKey,entryDigest,yearRef:String(x.financialYearRef),postingDate:String(x.postingDate),clearingAccountRef:String(x.clearingAccountRef),incomeAccountRef:String(x.incomeAccountRef)});
   return {status:"RECEIVED_POSTED",donationNumber:d.donation_number,replayed:false};
  });
 }
 private async recordVerified(tx:PoolClient,a:Pick<Actor,"realmId"|"accountId">,d:Online,proof:Awaited<ReturnType<DonationOnlineFinanceService["verified"]>>,x:{eventKey:string;entryDigest:string;yearRef:string;postingDate:string;clearingAccountRef:string;incomeAccountRef:string}){
  const journal=await this.finance.postProvider(tx,a,{donationRef:d.id,branchRef:d.branch_ref,amountMinor:d.amount_minor,eventKey:x.eventKey,digest:x.entryDigest,
    yearRef:x.yearRef,postingDate:x.postingDate,clearingAccountRef:x.clearingAccountRef,incomeAccountRef:x.incomeAccountRef,paymentReference:proof.external_reference});
  await tx.query("INSERT INTO donation_finance_effect(root_realm_id,donation_id,source_event_key,immutable_digest,journal_id,status) VALUES($1,$2,$3,$4,$5,'POSTED')",[a.realmId,d.id,x.eventKey,x.entryDigest,journal]);
  await tx.query("UPDATE donation_payment_attempt SET status='RECEIVED_POSTED' WHERE root_realm_id=$1 AND id=$2",[a.realmId,proof.id]);
  await tx.query("UPDATE donation SET source_status='RECEIVED_POSTED',version=version+1,updated_at=now() WHERE root_realm_id=$1 AND id=$2 AND source_status IN('VERIFIED_EXTERNAL','RECONCILIATION_PENDING')",[a.realmId,d.id]);
 }

 private async policy(tx:PoolClient,realm:string){
  return (await tx.query<PostingPolicy>("SELECT * FROM cg07_online_posting_policy WHERE root_realm_id=$1 ORDER BY version DESC LIMIT 1",[realm])).rows[0]??null;
 }
 private async verifiedMerchant(tx:PoolClient,realm:string){
  const merchant=process.env.CG07_RAZORPAY_KEY_ID,secretRef=process.env.CG07_RAZORPAY_SECRET_REF;
  if(!merchant||!secretRef)throw new ConflictException("Verify the Foundation Razorpay configuration first.");
  const rows=await tx.query<{revision:string}>(`SELECT credential_revision::text AS revision FROM integration_connection
   WHERE foundation_realm_id=$1 AND scope_kind='FOUNDATION' AND provider='razorpay' AND purpose='donations'
   AND verification_status='VERIFIED' AND last_checked_credential_revision=credential_revision AND secret_reference=$2 FOR SHARE`,[realm,secretRef]);
  if(rows.rows.length!==1)throw new ConflictException("The original Foundation merchant configuration is not verified.");
  return {merchant,revision:rows.rows[0].revision};
 }
 private async rootAccounts(tx:PoolClient,realm:string){
  const rows=await tx.query<{value:string;label:string;category:string}>(`SELECT f.id AS value,f.name AS label,g.category FROM finance_account f JOIN account_group g ON g.root_realm_id=f.root_realm_id AND g.id=f.group_id WHERE f.root_realm_id=$1 AND f.status='ACTIVE' AND f.branch_id IS NULL AND f.account_kind='GENERAL' AND g.category IN('ASSET','INCOME') ORDER BY f.name,f.id LIMIT 101 FOR SHARE OF f,g`,[realm]);
  if(rows.rows.length>100)throw new ConflictException("Review Foundation-wide gateway account choices.");
  return {clearingAccounts:rows.rows.filter(r=>r.category==="ASSET"),incomeAccounts:rows.rows.filter(r=>r.category==="INCOME")};
 }
 async automationSettings(token:string){
  return this.run(token,async(tx,a)=>{
   await this.owner.verifyReviewer(tx,a,"approvals.review",true);
   const policy=await this.policy(tx,a.realmId);
   return {enabled:policy?.enabled??false,version:policy?.version??0,clearingAccountRef:policy?.clearing_account_ref??null,incomeAccountRef:policy?.income_account_ref??null,maxAmountMinor:policy?.max_amount_minor??null,...await this.rootAccounts(tx,a.realmId)};
  });
 }
 async configureAutomation(token:string,raw:unknown){
  const x=body(raw,["enabled","clearingAccountRef","incomeAccountRef","maxAmountMinor","expectedVersion","requestKey","currentPassword"]);
  if(typeof x.enabled!=="boolean"||typeof x.requestKey!=="string"||!ID.test(x.requestKey)||typeof x.expectedVersion!=="number"||!Number.isSafeInteger(x.expectedVersion)||x.expectedVersion<0||typeof x.currentPassword!=="string"||x.currentPassword.length<8||Buffer.byteLength(x.currentPassword)>1024)throw new BadRequestException("Confirm the automatic posting policy with your current password.");
  if(x.enabled&&(typeof x.clearingAccountRef!=="string"||!ID.test(x.clearingAccountRef)||typeof x.incomeAccountRef!=="string"||!ID.test(x.incomeAccountRef)||x.clearingAccountRef===x.incomeAccountRef||typeof x.maxAmountMinor!=="string"||!(/^[1-9][0-9]{0,13}$/).test(x.maxAmountMinor)))throw new BadRequestException("Choose the Foundation-wide accounts and a positive per-donation limit.");
  const actor=await this.sessions.requireAction(token,"finance.journals.post");
  await this.sessions.limitFoundationRootProof(actor);
  return this.run(token,async(tx,a)=>{
   await this.owner.verifyReviewer(tx,a,"approvals.review",true);
   await this.sessions.requireFreshFoundationRootProof(tx,a,String(x.currentPassword));
   await tx.query("SELECT id FROM access_realm WHERE id=$1 AND realm_key='FOUNDATION_ROOT' FOR UPDATE",[a.realmId]);
   const current=await this.policy(tx,a.realmId);
   const prior=(await tx.query<PostingPolicy>("SELECT * FROM cg07_online_posting_policy WHERE root_realm_id=$1 AND request_key=$2",[a.realmId,x.requestKey])).rows[0];
   const clearing=x.enabled?String(x.clearingAccountRef):null,income=x.enabled?String(x.incomeAccountRef):null,limit=x.enabled?String(x.maxAmountMinor):null;
   if(prior){if(prior.enabled!==x.enabled||prior.clearing_account_ref!==clearing||prior.income_account_ref!==income||prior.max_amount_minor!==limit||prior.version!==Number(x.expectedVersion)+1||prior.approved_by!==a.accountId)throw bad();return {enabled:current?.enabled??false,version:current?.version??0};}
   if((current?.version??0)!==x.expectedVersion)throw bad();
   const merchant=x.enabled?await this.verifiedMerchant(tx,a.realmId):null;
   if(x.enabled){const opts=await this.rootAccounts(tx,a.realmId);if(!opts.clearingAccounts.some(v=>v.value===clearing)||!opts.incomeAccounts.some(v=>v.value===income))throw bad();}
   const account=(await tx.query<{version:string}>("SELECT access_version::text AS version FROM account WHERE id=$1 AND realm_id=$2 AND status='ACTIVE' FOR SHARE",[a.accountId,a.realmId])).rows[0];if(!account)throw bad();
   const next=(current?.version??0)+1;
   await tx.query(`INSERT INTO cg07_online_posting_policy(root_realm_id,version,enabled,approved_by,approved_access_version,clearing_account_ref,income_account_ref,max_amount_minor,merchant_reference,credential_revision,request_key) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,[a.realmId,next,x.enabled,a.accountId,account.version,clearing,income,limit,merchant?.merchant??null,merchant?.revision??null,x.requestKey]);
   return {enabled:x.enabled,version:next};
  });
 }
 /** Worker-only execution. The immutable policy, not a fabricated session, authorizes the same balanced CG09 transaction. */
 async postAutomatically(realm:string,donation:string){
  const tx=await this.db.connect();
  try{
   await tx.query("BEGIN");await tx.query("SET LOCAL lock_timeout='3s'");
   const root=await tx.query("SELECT id FROM access_realm WHERE id=$1 AND realm_key='FOUNDATION_ROOT' FOR SHARE",[realm]);if(!root.rowCount)throw bad();
   const policy=await this.policy(tx,realm);
   if(!policy?.enabled||!policy.clearing_account_ref||!policy.income_account_ref||!policy.max_amount_minor)throw bad();
   await this.owner.assertDonationPostingPolicyOwner(tx,realm,policy.approved_by,policy.approved_access_version);
   const merchant=await this.verifiedMerchant(tx,realm);
   if(merchant.merchant!==policy.merchant_reference||merchant.revision!==policy.credential_revision)throw bad();
   const d=(await tx.query<Online>("SELECT id,root_realm_id,branch_ref,amount_minor::text,source_status,donation_number FROM donation WHERE root_realm_id=$1 AND id=$2 FOR UPDATE",[realm,donation])).rows[0];
   if(!d)throw bad();
   if(d.source_status==="RECEIVED_POSTED"){await tx.query("COMMIT");return true;}
   if(d.source_status!=="VERIFIED_EXTERNAL"||BigInt(d.amount_minor)>BigInt(policy.max_amount_minor))throw bad();
   if(d.branch_ref&&!(await tx.query("SELECT id FROM branch WHERE root_realm_id=$1 AND id=$2 AND status='ACTIVE' FOR SHARE",[realm,d.branch_ref])).rowCount)throw bad();
   if((await tx.query("SELECT 1 FROM donation_finance_effect WHERE root_realm_id=$1 AND donation_id=$2 FOR SHARE",[realm,donation])).rowCount)throw bad();
   const accounts=await this.rootAccounts(tx,realm);
   if(!accounts.clearingAccounts.some(v=>v.value===policy.clearing_account_ref)||!accounts.incomeAccounts.some(v=>v.value===policy.income_account_ref))throw bad();
   const a={realmId:realm,accountId:policy.approved_by},proof=await this.verified(tx,a,donation);
   const years=await tx.query<{id:string}>("SELECT id FROM financial_year WHERE root_realm_id=$1 AND status='OPEN' AND $2::date BETWEEN start_on AND end_on FOR SHARE",[realm,proof.verified_date]);
   if(years.rows.length!==1)throw bad();
   const eventKey=donation,entryDigest=digest(["CG07_PROVIDER_SETTLEMENT",donation,policy.clearing_account_ref,policy.income_account_ref,years.rows[0].id,proof.verified_date,d.amount_minor]);
   await this.recordVerified(tx,a,d,proof,{eventKey,entryDigest,yearRef:years.rows[0].id,postingDate:proof.verified_date,clearingAccountRef:policy.clearing_account_ref,incomeAccountRef:policy.income_account_ref});
   await tx.query("INSERT INTO cg07_automatic_posting_audit(root_realm_id,donation_id,policy_version) VALUES($1,$2,$3)",[realm,donation,policy.version]);
   await tx.query("COMMIT");return true;
  }catch(e){try{await tx.query("ROLLBACK");}catch{}throw e;}finally{tx.release();}
 }

}
