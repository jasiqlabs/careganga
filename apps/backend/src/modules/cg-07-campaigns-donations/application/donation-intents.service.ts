import {BadRequestException,ConflictException,HttpException,HttpStatus,Inject,Injectable,
 NotFoundException,ServiceUnavailableException} from "@nestjs/common";
import {createCipheriv,createHash,createHmac,randomBytes} from "node:crypto";
import type {Pool,PoolClient} from "pg";
import {DATABASE} from "../../../core/infrastructure/database.module";
import {publicCampaignSources} from "./campaign-public-source";
import {DonationOnlineService} from "./donation-online.service";
import {parseDonationIntent,parseStaffDonationIntent} from "../domain/donation-input";
import {CampaignLinkSourceFacade} from "../../cg-05-projects-field-operations/application/campaign-link-source.facade";
import type {StaffDonationContext} from "./staff-donation-context";
import {verifiedDonationPeer} from "../domain/public-donation-ingress";
type DonationRow={id:string;request_digest:string;source_status:string;amount_minor:string;
 currency:string;campaign_id:string|null;branch_ref:string|null;donation_number:string;status_token_expires_at:Date;created_at:Date};
const digest=(x:unknown)=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const changed=()=>new ConflictException({code:"CG07_DONATION_REPLAY_CHANGED",
 message:"This donation request was already submitted with different details."});
const secret=()=>{
 const key=Buffer.from(process.env.IDENTITY_ENCRYPTION_KEY??"","base64");
 if(key.length!==32)throw new ServiceUnavailableException("Donation privacy service is temporarily unavailable.");
 return key;
};
const derived=(label:string)=>createHmac("sha256",secret()).update("careganga-cg07-"+label+"-v1").digest();
const tokenFor=(root:string,key:string)=>createHmac("sha256",derived("status-token"))
 .update(root+":"+key).digest("base64url");
function privateDonor(source:object):string{
 const nonce=randomBytes(12),cipher=createCipheriv("aes-256-gcm",derived("donor-private"),nonce);
 const payload=Buffer.from(JSON.stringify(source),"utf8");
 const encrypted=Buffer.concat([cipher.update(payload),cipher.final()]);
 return [nonce.toString("base64url"),cipher.getAuthTag().toString("base64url"),
  encrypted.toString("base64url")].join(".");
}
@Injectable()
export class DonationIntentsService{
 constructor(@Inject(DATABASE)private readonly db:Pool,
  private readonly online:DonationOnlineService,private readonly projectEvents:CampaignLinkSourceFacade){}
 private async limit(req:object,scope:"create"|"status"){
  return this.limitPeer(verifiedDonationPeer(req,scope),scope);
 }
 private async limitPeer(remote:string,scope:"create"|"status"){
  const bucket=createHmac("sha256",derived("public-throttle")).update(scope+":"+remote).digest("hex");
  const result=await this.db.query<{attempt_count:number}>(`
   INSERT INTO cg07_public_request_bucket(bucket_digest,window_started_at,attempt_count)
   VALUES($1,now(),1) ON CONFLICT(bucket_digest) DO UPDATE SET
    attempt_count=CASE WHEN cg07_public_request_bucket.window_started_at<now()-interval '60 seconds'
     THEN 1 ELSE LEAST(cg07_public_request_bucket.attempt_count+1,2147483647) END,
    window_started_at=CASE WHEN cg07_public_request_bucket.window_started_at<now()-interval '60 seconds'
     THEN now() ELSE cg07_public_request_bucket.window_started_at END RETURNING attempt_count`,[bucket]);
  if((result.rows[0]?.attempt_count??999)>(scope==="create"?60:240))
   throw new HttpException({code:"CG07_DONATION_RATE_LIMIT"},HttpStatus.TOO_MANY_REQUESTS);
 }
 private async tx<T>(work:(db:PoolClient)=>Promise<T>):Promise<T>{
  const client=await this.db.connect();
  try{await client.query("BEGIN");const value=await work(client);await client.query("COMMIT");return value;}
  catch(e){try{await client.query("ROLLBACK");}catch{}throw e;}finally{client.release();}
 }
 private async foundation(client:PoolClient):Promise<string>{
  const r=await client.query<{id:string}>(
   "SELECT id FROM access_realm WHERE realm_key='FOUNDATION_ROOT' LIMIT 2");
  if(r.rows.length!==1)throw new ServiceUnavailableException("Donation Foundation is not configured.");
  return r.rows[0].id;
 }
 async create(req:object,raw:unknown){
  const v=parseDonationIntent(raw);
  await this.limit(req,"create");
  return this.createIntent(v);
 }
 async createForStaff(raw:unknown,staff:StaffDonationContext){
  const v=parseStaffDonationIntent(raw);
  await this.limitPeer("staff:"+staff.actor.accountId,"create");
  return this.createIntent(v,staff);
 }
 private async createIntent(v:ReturnType<typeof parseDonationIntent>,staff?:StaffDonationContext){
  const reqDigest=staff?digest(["CG07_STAFF_DONATION_REQUEST_V1",staff.actor.accountId,v]):digest(["CG07_DONATION_REQUEST_V1",v]);
  return this.tx(async client=>{
   const root=await this.foundation(client);
   if(staff&&staff.actor.realmId!==root)throw new NotFoundException("Donation Foundation unavailable.");
   await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",
    ["CG07:PUBLIC:DONATION:"+root+":"+v.requestKey]);
   const statusToken=tokenFor(root,v.requestKey);
   const tokenDigest=createHash("sha256").update(statusToken).digest("hex");
   const old=(await client.query<DonationRow>(
    "SELECT id,request_digest,source_status,amount_minor::text,currency,campaign_id,branch_ref,donation_number,status_token_expires_at,created_at "+
    "FROM donation WHERE root_realm_id=$1 AND request_key=$2 FOR SHARE",
    [root,v.requestKey])).rows[0];
   if(old){
    if(staff)await staff.assertScope(client,old.branch_ref);
    if(old.request_digest!==reqDigest)throw changed();
    if(old.status_token_expires_at.getTime()<=Date.now())
     throw new ConflictException("Donation status proof has expired. Contact the Foundation for a protected lookup.");
    return {status:old.source_status,amountMinor:old.amount_minor,currency:old.currency,
      statusToken,expiresAt:old.status_token_expires_at.toISOString(),replayed:true,...(staff?{donationNumber:old.donation_number}:{})};
   }
   let campaignId:string|null=null,branchId:string|null=null;
   if(v.campaignSlug){
    // The original independently approved CG03 + effective CG18 campaign
    // must be current; an operational APPROVED campaign alone is insufficient.
    const visible=await publicCampaignSources(client,v.campaignSlug);
    if(visible.length!==1)throw new NotFoundException("This campaign is no longer accepting new contributions.");
    const campaign=(await client.query<{id:string;branch_ref:string|null}>(
     "SELECT id,branch_ref FROM campaign WHERE root_realm_id=$1 AND lower(code_norm)=$2 "+
     "AND source_status='APPROVED' FOR SHARE",[root,v.campaignSlug])).rows[0];
    if(!campaign)throw new NotFoundException("This campaign is no longer accepting new contributions.");
    // Revalidate after obtaining the campaign row lock; a withdrawn source
    // cannot be accepted merely because an earlier list was cached.
    if((await publicCampaignSources(client,v.campaignSlug)).length!==1)
     throw new NotFoundException("This campaign was withdrawn before your request.");
    campaignId=campaign.id;branchId=campaign.branch_ref;
   }
   if(staff)await staff.assertScope(client,branchId);
   if(v.support?.projectRef){if(!staff)throw new BadRequestException("Staff project support is required.");await this.projectEvents.requireCurrent(client,staff.actor,branchId,v.support.projectRef,null);}
   const snapshot=privateDonor(v.donor);
   const created=(await client.query<DonationRow>(
    "INSERT INTO donation(root_realm_id,request_key,request_digest,campaign_id,branch_ref,"+
    "donation_kind,amount_minor,donor_private_ciphertext,status_token_digest,status_token_expires_at) "+
    "VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,now()+interval '30 days') "+
    "RETURNING id,request_digest,source_status,amount_minor::text,currency,campaign_id,branch_ref,donation_number,"+
    "status_token_expires_at,created_at",
    [root,v.requestKey,reqDigest,campaignId,branchId,campaignId?"CAMPAIGN":"GENERAL",
      v.amountMinor,snapshot,tokenDigest])).rows[0];
   if(staff&&v.support)await client.query("INSERT INTO cg07_donation_support_context(root_realm_id,donation_id,support_type,donation_source,project_ref,created_by) VALUES($1,$2,$3,$4,$5,$6)",[root,created.id,v.support.type,v.support.source,v.support.projectRef,staff.actor.accountId]);
   if(staff)await staff.audit(client,"create",created.donation_number);
   return {status:created.source_status,amountMinor:created.amount_minor,currency:created.currency,
    statusToken,expiresAt:created.status_token_expires_at.toISOString(),replayed:false,...(staff?{donationNumber:created.donation_number}:{})};
  });
 }
 async status(req:object,raw:unknown){
  await this.limit(req,"status");
  if(!raw||typeof raw!=="object"||Array.isArray(raw)||
   Object.keys(raw).some(k=>k!=="statusToken"))
   throw new BadRequestException("Enter the original donation status proof.");
  const token=(raw as Record<string,unknown>).statusToken;
  if(typeof token!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(token))
   throw new NotFoundException("Donation status proof unavailable.");
  const tokenHash=createHash("sha256").update(token).digest("hex");
  // A donor-initiated check may reconcile a genuinely expired/cancelled link
  // or a provider-paid item awaiting signed webhook. Errors preserve the
  // existing truthful status rather than retrying or inventing payment.
  await this.online.refreshDonorStatus(token).catch(()=>undefined);
  const q=await this.db.query<{source_status:string;amount_minor:string;currency:string;
   created_at:Date;refunded_minor:string;pending_refund_minor:string;receipt_status:string;attempt_status:string|null;provider_refund_state:string|null;payment_verified:boolean}>(`
    SELECT d.source_status,d.amount_minor::text,d.currency,d.created_at,
      EXISTS(SELECT 1 FROM donation_payment_event p JOIN donation_payment_attempt a
       ON a.root_realm_id=p.root_realm_id AND a.id=p.attempt_id AND a.donation_id=p.donation_id
       WHERE p.root_realm_id=d.root_realm_id AND p.donation_id=d.id
        AND p.provider='razorpay' AND a.provider=p.provider AND a.method='ONLINE'
        AND a.merchant_reference=p.merchant_reference AND p.outcome='SUCCESS'
        AND p.amount_minor=d.amount_minor AND p.currency=d.currency
        AND p.signed_verified_at IS NOT NULL AND p.provider_payment_id IS NOT NULL
        AND a.status IN('VERIFIED_EXTERNAL','RECEIVED_POSTED')) AS payment_verified,
      (SELECT p.state FROM donation_provider_refund p
       JOIN donation_refund_request r ON r.root_realm_id=p.root_realm_id
        AND r.id=p.refund_request_id
       WHERE r.root_realm_id=d.root_realm_id AND r.donation_id=d.id AND r.status='REQUESTED'
       ORDER BY r.requested_at DESC,r.id DESC LIMIT 1) AS provider_refund_state,
      (SELECT a.status FROM donation_payment_attempt a
       WHERE a.root_realm_id=d.root_realm_id AND a.donation_id=d.id AND a.method='ONLINE'
       ORDER BY a.created_at DESC,a.id DESC LIMIT 1) AS attempt_status,
      coalesce((SELECT sum(r.amount_minor) FROM donation_refund_request r
        JOIN journal j ON j.root_realm_id=r.root_realm_id AND j.id=r.reversal_journal_ref
        WHERE r.root_realm_id=d.root_realm_id AND r.donation_id=d.id
        AND r.status='FINANCE_REVERSED' AND j.status='POSTED'
        AND j.source_ref=r.id),0)::text AS refunded_minor,
      coalesce((SELECT sum(r.amount_minor) FROM donation_refund_request r
       WHERE r.root_realm_id=d.root_realm_id AND r.donation_id=d.id AND r.status='REQUESTED'),0)::text
       AS pending_refund_minor,
      coalesce((SELECT rec.status FROM cg19_donation_receipt_document rec
        WHERE rec.root_realm_id=d.root_realm_id AND rec.donation_id=d.id),'NOT_ISSUED')
        AS receipt_status
    FROM donation d
    WHERE d.status_token_digest=$1 AND d.status_token_expires_at>now()
   `,[tokenHash]);
  const row=q.rows[0];
  if(!row)throw new NotFoundException("Donation status proof expired or unavailable.");
  const gross=BigInt(row.amount_minor),refunded=BigInt(row.refunded_minor);
  const pendingRefund=BigInt(row.pending_refund_minor);
  const posted=row.source_status==="RECEIVED_POSTED",net=posted?gross-refunded:0n;
  const uncertain=!posted&&row.source_status==="REQUESTED"&&row.attempt_status==="OUTCOME_UNKNOWN";
  const awaitingFinance=!posted&&row.source_status==="VERIFIED_EXTERNAL";
  const gatewayRefundPending=["RESERVED","OUTCOME_UNKNOWN","PROVIDER_PENDING","PROVIDER_PROCESSED"]
   .includes(row.provider_refund_state??"");
  const refundStatus=gatewayRefundPending?"REFUND_RECONCILIATION_PENDING":
   row.provider_refund_state==="PROVIDER_FAILED"?"REFUND_FAILED_REVIEW_REQUIRED":
   pendingRefund>0n?"REFUND_REQUESTED":
   refunded>0n?"REFUND_FINANCE_POSTED":"NO_REFUND";
  return {status:uncertain?"RECONCILIATION_PENDING":awaitingFinance?"RECONCILIATION_PENDING":!posted?row.source_status:refunded===0n?row.source_status:
    net===0n?"REFUNDED_FULL":"REFUNDED_PARTIAL",
   amountMinor:row.amount_minor,refundedMinor:row.refunded_minor,
   refundPendingMinor:pendingRefund.toString(),refundPending:pendingRefund>0n,
   refundStatus,netReceivedMinor:net.toString(),
   receiptStatus:row.receipt_status,currency:row.currency,received:posted,
   paymentVerified:row.payment_verified,
   createdAt:row.created_at.toISOString(),
   message:posted&&gatewayRefundPending?
    row.provider_refund_state==="PROVIDER_PROCESSED"?
     "Merchant confirms refund processed, but original CG09 reversal is pending. Verified net is unchanged.":
     "Original refund outcome is pending or unknown. Never issue a second payout; verified net is unchanged.":
    posted&&row.provider_refund_state==="PROVIDER_FAILED"?
     "Merchant refund failed; manual review required. Verified finance net is unchanged.":
    posted?"Confirmed finance received; only CG09-posted refunds reduce the verified amount.":
    uncertain?"Merchant response is unknown; keep the original payment request. Do not pay again.":
    awaitingFinance?"Signed payment is awaiting original Foundation finance reconciliation; no receipt issued yet.":
     "This donation is not yet confirmed as received."};
 }
 /** Accountless donor history: each 256-bit body-only status proof authorizes
  * exactly one transaction. Never infer ownership from a typed email/PAN. */
 async throttlePrivateDocumentRead(req:object){
  await this.limit(req,"status");
 }
 async ownHistory(req:object,raw:unknown){
  await this.limit(req,"status");
  if(!raw||typeof raw!=="object"||Array.isArray(raw)||
   Object.keys(raw).some(k=>k!=="statusTokens"))
   throw new BadRequestException("Provide your original private donation proofs.");
  const submitted=(raw as Record<string,unknown>).statusTokens;
  if(!Array.isArray(submitted)||submitted.length<1||submitted.length>20||
   submitted.some(x=>typeof x!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(x))||
   new Set(submitted).size!==submitted.length)
   throw new BadRequestException("Provide 1 to 20 distinct original private donation proofs.");
  const hashes=submitted.map(x=>createHash("sha256").update(x).digest("hex"));
  const records=await this.db.query<{
    donationNumber:string;amountMinor:string;currency:string;status:string;
    refundedMinor:string;receiptStatus:string;receiptNumber:string|null;
    createdAt:Date;tokenDigest:string}>(`
   SELECT d.status_token_digest::text AS "tokenDigest",d.donation_number AS "donationNumber",d.amount_minor::text AS "amountMinor",
    d.currency,d.source_status AS status,d.created_at AS "createdAt",
    coalesce((SELECT sum(r.amount_minor) FROM donation_refund_request r
     JOIN journal j ON j.root_realm_id=r.root_realm_id AND j.id=r.reversal_journal_ref
     WHERE r.root_realm_id=d.root_realm_id AND r.donation_id=d.id
       AND r.status='FINANCE_REVERSED' AND j.status='POSTED' AND j.source_ref=r.id),0)::text
      AS "refundedMinor",
    coalesce(rec.status,'NOT_ISSUED') AS "receiptStatus",
    CASE WHEN rec.status='ISSUED' THEN rec.receipt_number ELSE NULL END AS "receiptNumber"
   FROM donation d LEFT JOIN cg19_donation_receipt_document rec
    ON rec.root_realm_id=d.root_realm_id AND rec.donation_id=d.id
   WHERE d.status_token_digest=ANY($1::char(64)[])
    AND d.status_token_expires_at>now()
   ORDER BY d.created_at DESC,d.id DESC LIMIT 21`,[hashes]);
  const rows=records.rows.map(x=>{
   const received=x.status==="RECEIVED_POSTED";
   const remaining=received?BigInt(x.amountMinor)-BigInt(x.refundedMinor):0n;
   return {donationNumber:x.donationNumber,proofIndex:hashes.indexOf(x.tokenDigest),createdAt:x.createdAt.toISOString(),
    grossMinor:received?x.amountMinor:"0",refundedMinor:x.refundedMinor,
    netReceivedMinor:remaining.toString(),currency:x.currency,
    status:received?(remaining===0n?"REFUNDED_FULL":BigInt(x.refundedMinor)>0n?
     "REFUNDED_PARTIAL":"RECEIVED_POSTED"):x.status==="VERIFIED_EXTERNAL"?
      "RECONCILIATION_PENDING":x.status,
    receiptStatus:x.receiptStatus,receiptNumber:x.receiptNumber};
  });
  // A missing, expired or wrong-root proof never expands the result set.
  return {items:rows,submitted:hashes.length,matched:rows.length};
 }

}
