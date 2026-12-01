import {ConflictException,Injectable,NotFoundException,ServiceUnavailableException} from "@nestjs/common";
import {createDecipheriv,createHmac} from "node:crypto";
import type {PoolClient} from "pg";
import {BranchSourceFacade} from "../../cg-02-foundation-structure/application/branch-source.facade";
import type {VerifiedFoundationActor} from "../../cg-01-identity-access/public-api";
type D={id:string;donation_number:string;amount_minor:string;currency:string;
 donor_private_ciphertext:string;branch_ref:string|null;source_digest:string;
 posting_date:string;posted_by:string;donation_kind:string;campaign_title:string|null;payment_method:string|null;payment_id:string|null;voucher_reference:string|null};
export type PrivateDonor=Readonly<{name:string;mobile:string;email:string;pan:string;address:string;geography:string;anonymousPublic?:true}>;
export function readPrivateDonor(ciphertext:string):PrivateDonor{
 const key=Buffer.from(process.env.IDENTITY_ENCRYPTION_KEY??"","base64");
 if(key.length!==32)throw new ServiceUnavailableException("Donation private identity key unavailable.");
 const [nonce,tag,payload]=ciphertext.split(".");
 if(!nonce||!tag||!payload)throw new ConflictException("Original donor source unavailable.");
 const derived=createHmac("sha256",key).update("careganga-cg07-donor-private-v1").digest();
 try{
  const decipher=createDecipheriv("aes-256-gcm",derived,Buffer.from(nonce,"base64url"));
  decipher.setAuthTag(Buffer.from(tag,"base64url"));
  const body:unknown=JSON.parse(Buffer.concat([decipher.update(Buffer.from(payload,"base64url")),
   decipher.final()]).toString("utf8"));
  if(!body||typeof body!=="object"||Array.isArray(body))throw Error();
  const fields=body as Record<string,unknown>;
  const read=(name:string,max:number)=>{
   const v=fields[name]??"";
   if(typeof v!=="string"||v.length>max)throw Error();
   return v;
  };
  return {name:read("name",120),mobile:read("mobile",20),
   email:read("email",254),pan:read("pan",10),
   address:read("address",300),geography:read("geography",100),...(fields.anonymousPublic===true?{anonymousPublic:true as const}:{})};
 }catch{throw new ConflictException("Original donor identity verification unavailable.");}
}
/** Original donation and CG09 ledger truth; CG19 owns the receipt bytes. */
@Injectable()
export class DonationReceiptSourceFacade{
 constructor(private readonly branches:BranchSourceFacade){}
 /** Payment capture acknowledgment is not an official ledger receipt. It
  * uses the original expiring donor capability and exact immutable capture. */
 async capturedWithProof(tx:PoolClient,proofDigest:string){
  if(!/^[a-f0-9]{64}$/.test(proofDigest))throw new NotFoundException("Original verified payment unavailable.");
  return this.capture(tx,proofDigest);
 }
 async capturedForStaff(tx:PoolClient,actor:VerifiedFoundationActor,ref:string){
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(ref))throw new NotFoundException("Original verified payment unavailable.");
  const d=(await tx.query<{branch_ref:string|null}>("SELECT branch_ref FROM donation WHERE root_realm_id=$1 AND id=$2 FOR SHARE",[actor.realmId,ref])).rows[0];
  if(!d)throw new NotFoundException("Original verified payment unavailable.");
  if(d.branch_ref===null)await this.branches.requireFinanceRootScope(tx,actor,"finance.journals.post");
  else await this.branches.requireFinanceActiveBranch(tx,actor,d.branch_ref,"finance.journals.post");
  return this.capture(tx,null,actor.realmId,ref);
 }
 private async capture(tx:PoolClient,proofDigest:string|null,realm:string|null=null,donation:string|null=null){
  const q=await tx.query<{donation_number:string;amount_minor:string;payment_id:string;verified_at:Date;source_digest:string;root_realm_id:string;donor_private_ciphertext:string;campaign_title:string|null;donation_kind:string}>(`
   SELECT d.donation_number,d.amount_minor::text,p.provider_payment_id AS payment_id,
    p.signed_verified_at AS verified_at,p.immutable_digest AS source_digest,d.root_realm_id,d.donor_private_ciphertext,c.title AS campaign_title,d.donation_kind
   FROM donation d JOIN donation_payment_event p ON p.root_realm_id=d.root_realm_id AND p.donation_id=d.id
   JOIN donation_payment_attempt a ON a.root_realm_id=p.root_realm_id AND a.id=p.attempt_id AND a.donation_id=d.id
   LEFT JOIN campaign c ON c.root_realm_id=d.root_realm_id AND c.id=d.campaign_id
   WHERE (($1::text IS NOT NULL AND d.status_token_digest=$1 AND d.status_token_expires_at>now()) OR ($1::text IS NULL AND d.root_realm_id=$2::uuid AND d.id=$3::uuid))
    AND d.currency='INR' AND d.source_status IN('VERIFIED_EXTERNAL','RECEIVED_POSTED')
    AND p.provider='razorpay' AND p.outcome='SUCCESS' AND p.currency=d.currency AND p.amount_minor=d.amount_minor
    AND p.provider_payment_id IS NOT NULL AND p.signed_verified_at IS NOT NULL AND a.method='ONLINE' AND a.provider=p.provider
    AND a.merchant_reference=p.merchant_reference AND a.status IN('VERIFIED_EXTERNAL','RECEIVED_POSTED')
   LIMIT 2 FOR SHARE OF d,p,a`,[proofDigest,realm,donation]);
  if(q.rows.length!==1)throw new NotFoundException("Original verified payment unavailable.");
  const {donor_private_ciphertext,...source}=q.rows[0];
  return {...source,donor:readPrivateDonor(donor_private_ciphertext)};
 }
 async original(tx:PoolClient,actor:VerifiedFoundationActor,ref:string){
  const v=await this.postedSource(tx,actor.realmId,ref);
  if(v.branch_ref===null)await this.branches.requireFinanceRootScope(tx,actor,"finance.journals.post");
  else await this.branches.requireFinanceActiveBranch(tx,actor,v.branch_ref,"finance.journals.post");
  return this.originalData(v);
 }
 /** Automatic receipts are based on the actual signed online payment and original committed journal. */
 async originalForAutomation(tx:PoolClient,realm:string,ref:string){
  const v=await this.postedSource(tx,realm,ref);
  const capture=await this.capture(tx,null,realm,ref);
  if(v.payment_method!=="ONLINE"||v.payment_id!==capture.payment_id||v.amount_minor!==capture.amount_minor)throw new ConflictException("Original posted online donation unavailable.");
  return {source:this.originalData(v),accountId:v.posted_by};
 }
 private async postedSource(tx:PoolClient,realm:string,ref:string){
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(ref))
   throw new NotFoundException("Donation is unavailable.");
  const q=await tx.query<D>(
   "SELECT d.id,d.donation_number,d.amount_minor::text,d.currency,d.donation_kind,"+
   "d.donor_private_ciphertext,d.branch_ref,e.immutable_digest AS source_digest,"+
   "j.posting_date::text,j.created_by AS posted_by,c.title AS campaign_title,pay.method AS payment_method,pay.payment_id,manual.voucher_reference FROM donation d JOIN donation_finance_effect e "+
   "ON e.root_realm_id=d.root_realm_id AND e.donation_id=d.id "+
   "JOIN journal j ON j.root_realm_id=e.root_realm_id AND j.id=e.journal_id "+
   "LEFT JOIN campaign c ON c.root_realm_id=d.root_realm_id AND c.id=d.campaign_id "+
   "LEFT JOIN LATERAL (SELECT a.method,p.provider_payment_id AS payment_id FROM donation_payment_attempt a LEFT JOIN donation_payment_event p ON p.root_realm_id=a.root_realm_id AND p.attempt_id=a.id AND p.donation_id=d.id AND p.outcome=\x27SUCCESS\x27 AND p.provider=a.provider AND p.merchant_reference=a.merchant_reference AND p.signed_verified_at IS NOT NULL AND p.amount_minor=d.amount_minor AND p.currency=d.currency WHERE a.root_realm_id=d.root_realm_id AND a.donation_id=d.id AND a.status IN(\x27VERIFIED_EXTERNAL\x27,\x27RECEIVED_POSTED\x27) ORDER BY (p.provider_payment_id IS NOT NULL) DESC,a.created_at DESC,a.id DESC LIMIT 1) pay ON true "+
   "LEFT JOIN LATERAL (SELECT m.voucher_reference FROM donation_manual_evidence m WHERE m.root_realm_id=d.root_realm_id AND m.donation_id=d.id LIMIT 1) manual ON true "+
   "WHERE d.root_realm_id=$1 AND d.id=$2 AND d.source_status='RECEIVED_POSTED' "+
   "AND e.status='POSTED' AND j.status='POSTED' AND j.source_ref=d.id "+
   "AND j.immutable_source_event_key=e.source_event_key "+
   "AND j.immutable_payload_digest=e.immutable_digest "+
   "FOR SHARE OF d,e,j",[realm,ref]);
  const v=q.rows[0];
  if(!v)throw new NotFoundException("Only a verified CG09-posted donation can be receipted.");
  return v;
 }
 private originalData(v:D){
  const donor=readPrivateDonor(v.donor_private_ciphertext);
  return {donationRef:v.id,donationNumber:v.donation_number,sourceDigest:v.source_digest,
   amountMinor:v.amount_minor,currency:v.currency,postingDate:v.posting_date,
   donationKind:v.donation_kind,donorName:donor.name,donor,campaignTitle:v.campaign_title,paymentMethod:v.payment_method,paymentId:v.payment_id,voucher:v.voucher_reference};
 }
}
