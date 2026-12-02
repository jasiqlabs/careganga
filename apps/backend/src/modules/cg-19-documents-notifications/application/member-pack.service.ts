import {readVerifiedBrandAsset} from "./verified-brand-asset";
import {BadRequestException,ConflictException,ForbiddenException,Inject,Injectable,Logger,NotFoundException,ServiceUnavailableException} from "@nestjs/common";
import {createHash,createHmac,randomUUID} from "node:crypto";
import {PDFDocument} from "pdf-lib";
import type {Pool,PoolClient} from "pg";
import {DATABASE} from "../../../core/infrastructure/database.module";
import {SessionService} from "../../cg-01-identity-access/application/session.service";
import {ProtectedAccessOwnerService} from "../../cg-01-identity-access/application/protected-access-owner.service";
import {FoundationStructureIdentityFacade} from "../../cg-01-identity-access/application/foundation-structure-identity.facade";
import type {VerifiedFoundationActor as Actor} from "../../cg-01-identity-access/public-api";
import {object,uuid} from "../../cg-04-membership-volunteers/domain/tier-input";
import {MemberBrandService,type BrandAsset,type BrandConfig} from "./member-brand.service";
import {PrivateObjectStorage} from "../infrastructure/private-object-storage";
import {renderMemberPackDocument,renderMembershipPaymentSlip,type MembershipPaymentSlipSource,type MemberDocumentKind,type MemberPackSource,type VerifiedMemberBrand} from "./member-pack-renderer";

const hash=(input:string|Buffer)=>createHash("sha256").update(input).digest("hex");
const kinds=["CARD","CERTIFICATE","WELCOME"] as const;
const changed=()=>new ConflictException("The original membership eligibility or approved documents changed. Refresh before continuing.");
type PortraitProof={fileId:string;revision:number;sha256:string;objectKey:string;objectVersion:string;mime:string;sizeBytes:number};
type MemberSource=MemberPackSource&{memberId:string;termId:string;memberVersion:number;realmId:string;layoutVersion?:2|3|4|5|6;portrait?:PortraitProof|null};
type IssueActor={realmId:string;accountId:string};
type Pack={id:string;root_realm_id:string;member_id:string;term_id:string;brand_version:number;issue_revision:number;issue_key:string;issued_by:string;source_snapshot:MemberSource;source_digest:string;qr_token_digest:string;state:string;claim_token:string|null;claim_expires_at:Date|null;attempt_count:number;created_at:Date;issued_at:Date|null};
type Document={kind:MemberDocumentKind;object_key:string;object_version:string|null;content_sha256:string|null;state:string};
type BrandRow=BrandConfig&{signature:BrandAsset;seal:BrandAsset;logo:BrandAsset};
type BrandProof={config:BrandConfig;assets:Record<"SIGNATURE"|"SEAL"|"LOGO",BrandAsset>};
const qrKey=()=>{
 const key=Buffer.from(process.env.CG19_MEMBER_QR_KEY??"","base64");
 if(key.length!==32)throw new ServiceUnavailableException("Official member card verification has not been configured.");
 return key;
};
const makeToken=(realm:string,packId:string,digest:string)=>{
 return "CGV-"+createHmac("sha256",qrKey()).update("CAREGANGA-MEMBER-V1:"+realm+":"+packId+":"+digest).digest("hex").slice(0,24).toUpperCase();
};
const outward=(p:Pack)=>({packRef:p.id,status:p.state,issueRevision:p.issue_revision,issuedAt:p.issued_at?.toISOString()??null,canDownload:p.state==="ISSUED",canRetry:["PENDING","UNKNOWN"].includes(p.state)});

@Injectable()
export class MemberPackService{
 constructor(@Inject(DATABASE)private readonly db:Pool,private readonly sessions:SessionService,
  private readonly identity:FoundationStructureIdentityFacade,private readonly brandService:MemberBrandService,
  private readonly objects:PrivateObjectStorage,private readonly protectedOwner:ProtectedAccessOwnerService){}
 private async transaction<T>(fn:(tx:PoolClient)=>Promise<T>){
  const tx=await this.db.connect();
  try{await tx.query("BEGIN");await tx.query("SET LOCAL lock_timeout='3s'");const result=await fn(tx);await tx.query("COMMIT");return result;}
  catch(e){try{await tx.query("ROLLBACK");}catch{}throw e;}finally{tx.release();}
 }
 private async issuer(token:string){
  const actor=await this.brandService.actor(token);
  return actor;
 }
 private async authorizedIssuer(tx:PoolClient,a:Actor){
  await this.identity.assertCurrent(tx,a,"membership.documents.issue");
  if(!(await tx.query("SELECT 1 FROM access_realm WHERE id=$1 AND realm_key='FOUNDATION_ROOT'",[a.realmId])).rowCount)
   throw new ForbiddenException("Authorized Foundation documents are not available.");
 }
 private async source(tx:PoolClient,realm:string,memberId:string,layout:0|2|3|4|5|6=6):Promise<MemberSource>{
  const row=(await tx.query<{
   memberId:string;termId:string;memberVersion:number;memberNumber:string;name:string;
   branch:string|null;plan:string;category:string;feeMinor:string;currency:"INR";
   startsOn:string;expiresOn:string|null;
  }>([
   'SELECT m.id AS "memberId",t.id AS "termId",m.version AS "memberVersion",m.member_no AS "memberNumber",',
   'm.display_name AS name,b.name AS branch,v.name AS plan,v.category,t.fee_minor::text AS "feeMinor",',
   't.currency,t.starts_on::text AS "startsOn",t.expires_on::text AS "expiresOn"',
   'FROM member m',
   'JOIN membership_term t ON t.root_realm_id=m.root_realm_id AND t.member_id=m.id',
   'JOIN membership_tier_version v ON v.root_realm_id=t.root_realm_id AND v.id=t.tier_version_id',
   'JOIN membership_application_effect eff ON eff.root_realm_id=t.root_realm_id AND eff.term_id=t.id AND eff.member_id=m.id',
   "JOIN cg03_case c ON c.realm_id=eff.root_realm_id AND c.id=eff.case_id AND c.status='OWNER_COMPLETED'",
   'LEFT JOIN branch b ON b.root_realm_id=m.root_realm_id AND b.id=m.branch_ref',
   "WHERE m.root_realm_id=$1 AND m.id=$2 AND m.status='ACTIVE'",
   "AND t.starts_on<=(now() AT TIME ZONE 'Asia/Kolkata')::date",
   "AND (t.expires_on IS NULL OR t.expires_on>(now() AT TIME ZONE 'Asia/Kolkata')::date)",
   "AND (t.fee_minor=0 OR EXISTS(SELECT 1 FROM finance_membership_verified_collection paid",
   "WHERE paid.root_realm_id=t.root_realm_id AND paid.application_id=t.original_application_id AND paid.amount_minor=t.fee_minor))",
   "AND NOT EXISTS(SELECT 1 FROM finance_membership_verified_refund refund",
   "WHERE refund.root_realm_id=t.root_realm_id AND refund.application_id=t.original_application_id)",
   "ORDER BY t.starts_on DESC,t.id DESC LIMIT 1"
  ].join(" "),[realm,memberId])).rows[0];
  if(!row)throw changed();
  const legacy={...row,realmId:realm};
  if(layout===0)return legacy;
  const location=(await tx.query<{mobile:string;state:string|null;district:string|null;block:string|null}>(
   'SELECT app.contact_mobile AS mobile,st.display_name AS state,di.display_name AS district,app.block_municipality AS block FROM membership_term term JOIN membership_application app ON app.root_realm_id=term.root_realm_id AND app.id=term.original_application_id LEFT JOIN geography_area st ON st.root_realm_id=app.root_realm_id AND st.id=app.state_ref LEFT JOIN geography_area di ON di.root_realm_id=app.root_realm_id AND di.id=app.district_ref WHERE term.root_realm_id=$1 AND term.id=$2',[realm,row.termId])).rows[0];
  if(!location)throw changed();
  if(layout===2)return {...legacy,layoutVersion:2,...location};
  const portrait=(await tx.query<PortraitProof>(`SELECT d.id AS "fileId",d.revision,d.sha256,d.object_key AS "objectKey",d.object_version AS "objectVersion",d.mime,d.size_bytes::int AS "sizeBytes"
   FROM membership_application_effect e JOIN cg03_case c ON c.realm_id=e.root_realm_id AND c.id=e.case_id
   JOIN membership_review_file f ON f.root_realm_id=c.realm_id AND f.snapshot_id=c.membership_review_ref AND f.application_id=e.application_id AND f.classification='MEMBER_PORTRAIT'
   JOIN cg19_membership_private_file d ON d.realm_id=f.root_realm_id AND d.id=f.file_id AND d.application_id=f.application_id
   JOIN cg19_membership_file_intent i ON i.realm_id=d.realm_id AND i.id=d.intent_id
   WHERE e.root_realm_id=$1 AND e.term_id=$2 AND e.member_id=$3 AND c.status='OWNER_COMPLETED' AND d.classification='MEMBER_PORTRAIT' AND d.revoked_at IS NULL AND d.scan_status='CLEAN_VERIFIED' AND d.revision=f.file_version AND d.sha256=f.sha256 AND i.status='VALIDATED'`,[realm,row.termId,memberId])).rows[0]??null;
  const foundation=layout>=5?(await tx.query<{foundationContact:string|null;foundationAddress:string|null;foundationRegistration:string|null}>('SELECT official_contact AS "foundationContact",postal_address AS "foundationAddress",legal_registration_ref AS "foundationRegistration" FROM foundation_profile WHERE root_realm_id=$1',[realm])).rows[0]??{foundationContact:null,foundationAddress:null,foundationRegistration:null}:{};
  return {...legacy,layoutVersion:layout,...location,portrait,...foundation};
 }
 private async brand(tx:PoolClient,realm:string):Promise<BrandProof>{
  const b=(await tx.query<BrandConfig>(
   "SELECT * FROM cg19_member_brand_config WHERE root_realm_id=$1 AND status='APPROVED'",
   [realm])).rows[0];
  if(!b)throw new ConflictException("Approve genuine Foundation logo, signature and seal before issuing documents.");
  if(!b.signature_asset_id||!b.seal_asset_id||!b.logo_asset_id)throw new ConflictException("Complete the official logo, signature and seal before issuing credentials.");
  const list=(await tx.query<BrandAsset>(
   "SELECT * FROM cg19_member_brand_asset WHERE root_realm_id=$1 AND id=ANY($2::uuid[]) AND status='VALIDATED' FOR SHARE",
   [realm,[b.signature_asset_id,b.seal_asset_id,b.logo_asset_id]])).rows;
  const lookup=new Map(list.map(row=>[row.id,row]));
  const signature=lookup.get(b.signature_asset_id),seal=lookup.get(b.seal_asset_id),logo=lookup.get(b.logo_asset_id);
  if(!signature||!seal||!logo||signature.kind!=="SIGNATURE"||seal.kind!=="SEAL"||logo.kind!=="LOGO")
   throw new ConflictException("The approved Foundation brand assets are not verified.");
  return {config:b,assets:{SIGNATURE:signature,SEAL:seal,LOGO:logo}};
 }
 private async pack(tx:PoolClient,realm:string,ref:string,lock=false):Promise<Pack>{
  const p=(await tx.query<Pack>(
   "SELECT * FROM cg19_member_pack WHERE root_realm_id=$1 AND id=$2"+(lock?" FOR UPDATE":""),
   [realm,uuid(ref)])).rows[0];
  if(!p)throw new NotFoundException("Official member document is unavailable.");
  return p;
 }
 private async checkCurrent(tx:PoolClient,p:Pack){
  const source=await this.source(tx,p.root_realm_id,p.member_id,p.source_snapshot.layoutVersion??0);
  const brand=await this.brand(tx,p.root_realm_id);
  if(source.termId!==p.term_id||brand.config.version!==p.brand_version||hash(JSON.stringify([source,brand.config.version]))!==p.source_digest)
   throw changed();
  return {source,brand};
 }
 async issue(token:string,ref:string,raw:unknown){
  const a=await this.issuer(token),id=uuid(ref),x=object(raw,["requestKey","currentPassword"]),key=uuid(x.requestKey);
  if(typeof x.currentPassword!=="string"||x.currentPassword.length<8||Buffer.byteLength(x.currentPassword)>1024)
   throw new BadRequestException("Enter your current Foundation password to issue official documents.");
  qrKey();
  await this.sessions.limitFoundationRootProof(a);
  const pack=await this.transaction(async tx=>{
   await this.authorizedIssuer(tx,a);
   await this.sessions.requireFreshFoundationRootProof(tx,a,x.currentPassword as string);
   await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",["CG19:MEMBERPACK:"+a.realmId+":"+id]);
   const member=await this.source(tx,a.realmId,id),brand=await this.brand(tx,a.realmId);
   const existing=(await tx.query<Pack>(
    "SELECT * FROM cg19_member_pack WHERE root_realm_id=$1 AND issued_by=$2 AND issue_key=$3 FOR UPDATE",
    [a.realmId,a.accountId,key])).rows[0];
   if(existing){const original=existing.source_snapshot.layoutVersion===6?member:await this.source(tx,a.realmId,id,existing.source_snapshot.layoutVersion??0);if(existing.member_id!==id||existing.source_digest!==hash(JSON.stringify([original,brand.config.version])))throw changed();return existing;}
   const previous=(await tx.query<Pack>(
    "SELECT * FROM cg19_member_pack WHERE root_realm_id=$1 AND member_id=$2 AND term_id=$3 ORDER BY issue_revision DESC LIMIT 1 FOR UPDATE",
    [a.realmId,id,member.termId])).rows[0];
   if(previous&&previous.state!=="REVOKED")throw new ConflictException("An original member document pack already exists. Open or retry the current issue instead.");
   return this.reservePack(tx,a,member,brand,key,previous?.issue_revision??0);
  });
  return this.reconcile(token,pack.id);
 }
 private async reservePack(tx:PoolClient,a:IssueActor,member:MemberSource,brand:BrandProof,key:string,previousRevision:number){
   const id=member.memberId,digest=hash(JSON.stringify([member,brand.config.version]));
   const rev=previousRevision+1,packId=randomUUID();
   const tokenQr=makeToken(a.realmId,packId,digest);
   const row=(await tx.query<Pack>(
    'INSERT INTO cg19_member_pack(root_realm_id,id,member_id,term_id,brand_version,issue_revision,issue_key,issued_by,source_snapshot,source_digest,qr_token_digest) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11) RETURNING *',
    [a.realmId,packId,id,member.termId,brand.config.version,rev,key,a.accountId,JSON.stringify(member),digest,hash(tokenQr)])).rows[0];
   for(const kind of kinds)await tx.query(
    'INSERT INTO cg19_member_pack_document(root_realm_id,pack_id,kind,object_key) VALUES($1,$2,$3,$4)',
    [a.realmId,packId,kind,"careganga/private/cg19/"+a.realmId+"/member-packs/"+packId+"/"+kind]);
   await tx.query("INSERT INTO cg19_member_pack_event(root_realm_id,pack_id,actor_ref,action) VALUES($1,$2,$3,'PENDING')",[a.realmId,packId,a.accountId]);
   return row;
 }
 /** Internal policy: an activated, paid/zero-fee membership plus approved
  * Foundation branding authorizes automatic initial issuance. The original
  * activation actor is recorded for audit; no reviewer permission is granted. */
 private async assertAutomaticSource(tx:PoolClient,a:IssueActor,memberId:string,termId:string){
  const row=await tx.query(`SELECT 1 FROM membership_application_effect e JOIN cg03_case c ON c.realm_id=e.root_realm_id AND c.id=e.case_id AND c.status='OWNER_COMPLETED'
   JOIN member m ON m.root_realm_id=e.root_realm_id AND m.id=e.member_id AND m.account_ref=e.actor_ref AND m.status='ACTIVE'
   JOIN access_realm r ON r.id=e.root_realm_id AND r.realm_key='FOUNDATION_ROOT'
   WHERE e.root_realm_id=$1 AND e.member_id=$2 AND e.term_id=$3 AND e.actor_ref=$4`,[a.realmId,memberId,termId,a.accountId]);
  if(!row.rowCount)throw changed();
 }
 async autoIssueActivated(realmId:string,accountId:string,memberId:string,termId:string){
  qrKey();const a={realmId,accountId};
  const authorize=(tx:PoolClient)=>this.assertAutomaticSource(tx,a,memberId,termId);
  const pack=await this.transaction(async tx=>{
   await authorize(tx);
   await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",["CG19:MEMBERPACK:"+realmId+":"+memberId]);
   const member=await this.source(tx,realmId,memberId);
   if(member.termId!==termId)return null;
   const prior=(await tx.query<Pack>("SELECT * FROM cg19_member_pack WHERE root_realm_id=$1 AND member_id=$2 AND term_id=$3 ORDER BY issue_revision DESC LIMIT 1 FOR UPDATE",[realmId,memberId,termId])).rows[0];
   // Never automatically replace a revoked pack or retry a manually created issue.
   if(prior)return prior.issued_by===accountId&&["PENDING","VERIFYING","UNKNOWN"].includes(prior.state)&&prior.attempt_count<5?prior:null;
   const brand=await this.brand(tx,realmId);
   return this.reservePack(tx,a,member,brand,randomUUID(),0);
  });
  if(!pack)return null;
  return this.reconcileAs(a,pack.id,authorize);
 }
 async automaticCandidates(){
  try{qrKey();}catch{return [];}
  return (await this.db.query<{realmId:string;accountId:string;memberId:string;termId:string}>(`SELECT e.root_realm_id AS "realmId",e.actor_ref AS "accountId",e.member_id AS "memberId",e.term_id AS "termId"
   FROM membership_application_effect e JOIN member m ON m.root_realm_id=e.root_realm_id AND m.id=e.member_id AND m.status='ACTIVE' AND m.account_ref=e.actor_ref
   JOIN membership_term t ON t.root_realm_id=e.root_realm_id AND t.id=e.term_id AND t.starts_on<=(now() AT TIME ZONE 'Asia/Kolkata')::date AND (t.expires_on IS NULL OR t.expires_on>(now() AT TIME ZONE 'Asia/Kolkata')::date)
   JOIN cg03_case c ON c.realm_id=e.root_realm_id AND c.id=e.case_id AND c.status='OWNER_COMPLETED'
   JOIN cg19_member_brand_config b ON b.root_realm_id=e.root_realm_id AND b.status='APPROVED' AND b.logo_asset_id IS NOT NULL AND b.signature_asset_id IS NOT NULL AND b.seal_asset_id IS NOT NULL
   LEFT JOIN LATERAL (SELECT p.state,p.issued_by,p.attempt_count,p.claim_expires_at,COALESCE((SELECT max(ev.occurred_at) FROM cg19_member_pack_event ev WHERE ev.root_realm_id=p.root_realm_id AND ev.pack_id=p.id),p.created_at) AS updated_at FROM cg19_member_pack p WHERE p.root_realm_id=e.root_realm_id AND p.member_id=e.member_id AND p.term_id=e.term_id ORDER BY p.issue_revision DESC LIMIT 1) p ON true
   WHERE (p.state IS NULL OR (p.issued_by=e.actor_ref AND p.attempt_count<5 AND (p.state='PENDING' OR (p.state='UNKNOWN' AND p.updated_at<=now()-interval '2 minutes') OR (p.state='VERIFYING' AND p.claim_expires_at<=now()))))
   AND (t.fee_minor=0 OR EXISTS(SELECT 1 FROM finance_membership_verified_collection f WHERE f.root_realm_id=e.root_realm_id AND f.application_id=e.application_id AND f.amount_minor=t.fee_minor))
   AND NOT EXISTS(SELECT 1 FROM finance_membership_verified_refund f WHERE f.root_realm_id=e.root_realm_id AND f.application_id=e.application_id)
   ORDER BY COALESCE(p.attempt_count,0),e.term_id LIMIT 20`)).rows;
 }
 /** Explicit, password-confirmed replacement; a revoked credential never becomes valid again. */
 async regenerate(token:string,ref:string,raw:unknown){
  const a=await this.issuer(token),id=uuid(ref),x=object(raw,["requestKey","currentPassword"]),key=uuid(x.requestKey);
  if(typeof x.currentPassword!=="string"||x.currentPassword.length<8||Buffer.byteLength(x.currentPassword)>1024)throw new BadRequestException("Enter your current Foundation password.");
  qrKey();
  await this.sessions.limitFoundationRootProof(a);
  const next=await this.transaction(async tx=>{
   await this.authorizedIssuer(tx,a);await this.sessions.requireFreshFoundationRootProof(tx,a,x.currentPassword as string);
   const old=await this.pack(tx,a.realmId,id);
   await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",["CG19:MEMBERPACK:"+a.realmId+":"+old.member_id]);
   const prior=await this.pack(tx,a.realmId,id,true);
   const member=await this.source(tx,a.realmId,prior.member_id),brand=await this.brand(tx,a.realmId);
   const replay=(await tx.query<Pack>("SELECT * FROM cg19_member_pack WHERE root_realm_id=$1 AND issued_by=$2 AND issue_key=$3 FOR UPDATE",[a.realmId,a.accountId,key])).rows[0];
   if(replay){if(replay.member_id!==prior.member_id||replay.term_id!==prior.term_id||replay.issue_revision!==prior.issue_revision+1||replay.source_digest!==hash(JSON.stringify([member,brand.config.version])))throw changed();return replay;}
   if(member.termId!==prior.term_id||prior.state!=="ISSUED")throw changed();
   const latest=(await tx.query<Pack>("SELECT * FROM cg19_member_pack WHERE root_realm_id=$1 AND member_id=$2 AND term_id=$3 ORDER BY issue_revision DESC LIMIT 1 FOR UPDATE",[a.realmId,member.memberId,member.termId])).rows[0];
   if(latest?.id!==prior.id)throw changed();
   await tx.query("UPDATE cg19_member_pack SET state='REVOKED',revoked_at=now(),claim_token=NULL,claim_expires_at=NULL WHERE root_realm_id=$1 AND id=$2",[a.realmId,prior.id]);
   await tx.query("INSERT INTO cg19_member_pack_event(root_realm_id,pack_id,actor_ref,action) VALUES($1,$2,$3,'REVOKED')",[a.realmId,prior.id,a.accountId]);
   return this.reservePack(tx,a,member,brand,key,prior.issue_revision);
  });
  return this.reconcile(token,next.id);
 }
 async info(token:string,ref:string){
  const a=await this.issuer(token);
  return this.transaction(async tx=>{await this.authorizedIssuer(tx,a);const p=await this.pack(tx,a.realmId,ref);return outward(p);});
 }
 async memberStatus(token:string,ref:string){
  const a=await this.issuer(token),id=uuid(ref);
  return this.transaction(async tx=>{
   await this.authorizedIssuer(tx,a);
   if(!(await tx.query("SELECT 1 FROM member WHERE root_realm_id=$1 AND id=$2",[a.realmId,id])).rowCount)
    throw new NotFoundException("Member unavailable.");
   const p=(await tx.query<Pack>(
    "SELECT * FROM cg19_member_pack WHERE root_realm_id=$1 AND member_id=$2 ORDER BY created_at DESC,id DESC LIMIT 1",
    [a.realmId,id])).rows[0];
   return {pack:p?outward(p):null};
  });
 }
 async mine(token:string){
  const a=await this.sessions.verifyMembershipSession(token);
  return this.transaction(async tx=>{
   await this.identity.membershipApplicant(tx,a);
   const rows=(await tx.query<Pack>(
    "SELECT p.* FROM cg19_member_pack p JOIN member m ON m.root_realm_id=p.root_realm_id AND m.id=p.member_id WHERE p.root_realm_id=$1 AND m.account_ref=$2 ORDER BY p.created_at DESC,p.id DESC LIMIT 26",
    [a.realmId,a.accountId])).rows;
   return {items:rows.slice(0,25).map(outward),hasMore:rows.length>25};
  });
 }
 async paymentSlip(token:string,ref:string,mode:"review"|"self"){
  const id=uuid(ref);
  const a=mode==="review"?await this.sessions.requireAction(token,"approvals.review"):await this.sessions.verifyMembershipSession(token);
  if(mode==="review")await this.sessions.requireAction(token,"membership.applications.review");
  return this.renderPaymentSlip(a.realmId,id,a.accountId,mode,async tx=>{
   if(mode==="review"){
    await this.protectedOwner.verifyReviewer(tx,a,"approvals.review",true);
    await this.identity.assertCurrent(tx,a,"membership.applications.review");
    await this.identity.assertCurrent(tx,a,"documents.files.view");
   }else await this.identity.membershipApplicant(tx,a);
  });
 }
 /** Notification only: send the slip to the frozen application email. */
 async notificationPaymentSlip(realm:string,caseId:string,email:string){
  const verify=async(tx:PoolClient)=>{
   const r=await tx.query(`SELECT 1 FROM cg03_case c JOIN account a ON a.realm_id=c.realm_id AND a.id=c.proposer_id
    JOIN membership_application m ON m.root_realm_id=c.realm_id AND m.id=c.membership_application_id AND m.applicant_account_ref=a.id AND m.submitted_digest=c.membership_review_digest
    JOIN membership_review_snapshot snap ON snap.root_realm_id=c.realm_id AND snap.id=c.membership_review_ref AND snap.application_id=m.id AND snap.application_version=c.membership_application_version AND snap.source_digest=c.membership_review_digest AND snap.submitted_by=c.proposer_id
    WHERE c.realm_id=$1 AND c.id=$2 AND c.case_kind='MEMBER_APPLICATION' AND a.status='ACTIVE' AND lower(trim(m.contact_email))=lower(trim($3)) AND lower(trim(snap.source_snapshot->'record'->>'contact_email'))=lower(trim($3)) AND (a.email_verified_at IS NULL OR lower(trim(a.normalized_email))=lower(trim($3)))`,[realm,caseId,email]);
   if(!r.rowCount)throw new ForbiddenException("Original application email required.");
  };
  try{return await this.renderPaymentSlip(realm,caseId,caseId,"review",verify);}catch(e){if(e instanceof ForbiddenException)return null;throw e;}
 }
 private async renderPaymentSlip(realm:string,id:string,accountId:string,mode:"review"|"self",authorize:(tx:PoolClient)=>Promise<void>){
  const load=()=>this.transaction(async tx=>{
   await authorize(tx);
   const row=(await tx.query<MembershipPaymentSlipSource>(`
    SELECT m.application_ref AS "applicationNumber",m.display_name AS name,
     m.address_text AS address,m.contact_mobile AS mobile,m.contact_email AS email,v.name AS plan,
     m.accepted_fee_minor::text AS "feeMinor",
     COALESCE(paid.statement_date,(g.updated_at AT TIME ZONE 'Asia/Kolkata')::date,(m.submitted_at AT TIME ZONE 'Asia/Kolkata')::date)::text AS "paymentDate",
     COALESCE(g.provider_payment_id,bank.bank_item_ref) AS "bankReference",
     CASE WHEN g.id IS NOT NULL THEN 'RAZORPAY' ELSE 'BANK' END AS "paymentMode",
     COALESCE(p.legal_name,'') AS "legalName",COALESCE(p.official_contact,'') AS "officialContact",COALESCE(p.postal_address,'') AS "postalAddress",
     p.legal_registration_ref AS "registrationRef",p.registration_authority AS "registrationAuthority"
    FROM membership_application m
    JOIN cg03_case c ON c.realm_id=m.root_realm_id AND c.membership_application_id=m.id
      AND c.case_kind='MEMBER_APPLICATION' AND c.membership_review_digest=m.submitted_digest
      AND ((m.status='SUBMITTED' AND c.status IN('SUBMITTED','PENDING_OWNER') AND m.version=c.membership_application_version)
        OR (m.status='APPROVED' AND c.status='OWNER_COMPLETED'))
    JOIN membership_review_snapshot snap ON snap.root_realm_id=c.realm_id AND snap.id=c.membership_review_ref
      AND snap.application_id=m.id AND snap.application_version=c.membership_application_version AND snap.source_digest=c.membership_review_digest
    JOIN membership_tier_version v ON v.root_realm_id=m.root_realm_id AND v.id=m.tier_version_id
    LEFT JOIN foundation_profile p ON p.root_realm_id=m.root_realm_id
    LEFT JOIN finance_membership_collection fc ON fc.root_realm_id=m.root_realm_id AND fc.application_id=m.id
      AND fc.submitted_digest=m.submitted_digest AND fc.submitted_version=c.membership_application_version
    LEFT JOIN finance_membership_verified_collection paid ON paid.root_realm_id=fc.root_realm_id
      AND paid.application_id=fc.application_id AND paid.amount_minor=m.accepted_fee_minor AND paid.journal_id=fc.journal_id
    LEFT JOIN finance_bank_reconciliation bank ON bank.root_realm_id=paid.root_realm_id AND bank.id=paid.reconciliation_id
    LEFT JOIN membership_online_attempt g ON g.root_realm_id=m.root_realm_id AND g.application_id=m.id AND g.status='CAPTURED' AND g.amount_minor=m.accepted_fee_minor AND g.source_digest=m.submitted_digest AND g.application_version=c.membership_application_version
    WHERE m.root_realm_id=$1 AND (($4='review' AND c.id=$2) OR ($4='self' AND m.id=$2 AND m.applicant_account_ref=$3))
      AND (m.accepted_fee_minor=0 OR paid.application_id IS NOT NULL OR g.id IS NOT NULL)
      AND NOT EXISTS(SELECT 1 FROM finance_membership_refund_request f WHERE f.root_realm_id=m.root_realm_id AND f.application_id=m.id)
    LIMIT 1`,[realm,id,accountId,mode])).rows[0];
   if(!row)throw new NotFoundException("A current verified membership payment slip is unavailable.");
   // Payment acknowledgement is not a signed membership credential.
   const brand=(await tx.query<{version:number;display_name:string;logo:BrandAsset}>(
    "SELECT c.version,c.display_name,row_to_json(l) AS logo FROM cg19_member_brand_config c JOIN cg19_member_brand_asset l ON l.root_realm_id=c.root_realm_id AND l.id=c.logo_asset_id AND l.kind='LOGO' AND l.status='VALIDATED' WHERE c.root_realm_id=$1 AND c.status='APPROVED'",[realm])).rows[0]??null;
   return {row,brand};
  });
  const first=await load();
  let logo:Awaited<ReturnType<MemberPackService["readAsset"]>>|undefined;
  if(first.brand){try{logo=await this.readAsset(first.brand.logo);}catch{new Logger(MemberPackService.name).warn("Payment slip generated without unavailable branding image.");}}
  const brand={displayName:first.brand?.display_name||first.row.legalName||"CareGanga Foundation",logo};
  const out=await renderMembershipPaymentSlip(first.row,brand);
  const latest=await load();
  if(hash(JSON.stringify(first.row))!==hash(JSON.stringify(latest.row))||first.brand?.version!==latest.brand?.version)throw changed();
  return out;
 }
 private async readAsset(row:BrandAsset){
  if(row.status!=="VALIDATED"||!row.object_version)throw changed();
  return readVerifiedBrandAsset(this.objects,row);
 }
 async reconcile(token:string,ref:string){
  const a=await this.issuer(token);return this.reconcileAs(a,uuid(ref),tx=>this.authorizedIssuer(tx,a));
 }
 private async reconcileAs(a:IssueActor,id:string,authorize:(tx:PoolClient)=>Promise<void>){
  const claim=randomUUID();
  const state=await this.transaction(async tx=>{
   await authorize(tx);
   const p=await this.pack(tx,a.realmId,id,true);
   if(p.state==="REVOKED"||p.state==="ISSUED")return {p,claimed:false};
   if(p.state==="VERIFYING"&&p.claim_expires_at&&p.claim_expires_at.getTime()>Date.now())return {p,claimed:false};
   if(p.attempt_count>=5)throw new ConflictException("Official document needs Foundation support review before further retries.");
   await this.checkCurrent(tx,p);
   const updated=(await tx.query<Pack>(
    "UPDATE cg19_member_pack SET state='VERIFYING',claim_token=$3,claim_expires_at=now()+interval '2 minutes',attempt_count=attempt_count+1 WHERE root_realm_id=$1 AND id=$2 RETURNING *",
    [a.realmId,id,claim])).rows[0];
   return {p:updated,claimed:true};
  });
  if(!state.claimed)return outward(state.p);
  const p=state.p;
  try{
   const proof=await this.transaction(async tx=>{
    await authorize(tx);const current=await this.pack(tx,a.realmId,p.id);
    if(current.claim_token!==claim||current.state!=="VERIFYING")throw changed();
    const {brand}=await this.checkCurrent(tx,current);
    const docs=(await tx.query<Document>(
     "SELECT kind,object_key,object_version,content_sha256,state FROM cg19_member_pack_document WHERE root_realm_id=$1 AND pack_id=$2 ORDER BY kind",
     [a.realmId,p.id])).rows;
    if(docs.length!==3||kinds.some(k=>!docs.some(d=>d.kind===k)))throw changed();
    return {brand,docs};
   });
   const logo=await this.readAsset(proof.brand.assets.LOGO),signature=await this.readAsset(proof.brand.assets.SIGNATURE),seal=await this.readAsset(proof.brand.assets.SEAL);
   const source=p.source_snapshot;
   const visible:MemberPackSource={memberNumber:source.memberNumber,name:source.name,plan:source.plan,category:source.category,branch:source.branch,startsOn:source.startsOn,expiresOn:source.expiresOn,feeMinor:source.feeMinor,currency:source.currency,mobile:source.mobile,state:source.state,district:source.district,block:source.block,foundationContact:source.foundationContact,foundationAddress:source.foundationAddress,foundationRegistration:source.foundationRegistration};
   const brand:VerifiedMemberBrand={displayName:proof.brand.config.display_name,signatoryName:proof.brand.config.signatory_name,logo,signature,seal};
   let portrait:{bytes:Buffer;mime:string}|undefined;
   if(source.portrait){const f=source.portrait;const bytes=await this.objects.readVerifiedPrivateObject({objectKey:f.objectKey,objectVersion:f.objectVersion,maxBytes:f.sizeBytes});if(bytes.length!==f.sizeBytes||hash(bytes)!==f.sha256)throw changed();portrait={bytes,mime:f.mime};}
   const tokenQr=makeToken(a.realmId,p.id,p.source_digest);
   if(hash(tokenQr)!==p.qr_token_digest)throw changed();
   const output:Array<{kind:MemberDocumentKind;objectVersion:string;sha256:string}>=[];
   for(const kind of kinds){
    const doc=proof.docs.find(d=>d.kind===kind)!;
    const subject="CG19-MEMBER:"+p.id+":"+p.source_digest+":"+kind;
    let verified:{objectVersion:string;sha256:string;sizeBytes?:number}|null=null;
    try{
     const prior=await this.objects.reconcileIssuedPrivateDocument({objectKey:doc.object_key,maxBytes:10485760});
     const bytes=await this.objects.readVerifiedPrivateObject({objectKey:doc.object_key,objectVersion:prior.objectVersion,maxBytes:10485760});
     const pdf=await PDFDocument.load(bytes,{updateMetadata:false});
     if(prior.sha256!==hash(bytes)||pdf.getSubject()!==subject)throw changed();
     verified=prior;
    }catch(e){if(e instanceof ConflictException)throw e;}
    if(!verified){
     const bytes=await renderMemberPackDocument({kind,source:visible,brand,portrait,...(source.layoutVersion===6?{referenceLayout:"CLIENT_V3" as const}:source.layoutVersion===5?{referenceLayout:"CLIENT_V2" as const}:source.layoutVersion===4?{referenceLayout:true as const}:{}),token:tokenQr,packRef:p.id,sourceDigest:p.source_digest,issueRevision:p.issue_revision,createdAt:p.created_at});
     const digest=hash(bytes);
     try{const written=await this.objects.writeVerifiedPrivateDocument({objectKey:doc.object_key,bytes,sha256:digest});
      if(written.sha256!==digest||!written.objectVersion)throw changed();
      verified=written;
     }catch{
      const recovered=await this.objects.reconcileIssuedPrivateDocument({objectKey:doc.object_key,maxBytes:10485760});
      const data=await this.objects.readVerifiedPrivateObject({objectKey:doc.object_key,objectVersion:recovered.objectVersion,maxBytes:10485760});
      const pdf=await PDFDocument.load(data,{updateMetadata:false});
      if(recovered.sha256!==hash(data)||pdf.getSubject()!==subject)throw changed();
      verified=recovered;
     }
    }
    output.push({kind,objectVersion:verified.objectVersion,sha256:verified.sha256});
   }
   return await this.transaction(async tx=>{
    await authorize(tx);const current=await this.pack(tx,a.realmId,p.id,true);
    if(current.state!=="VERIFYING"||current.claim_token!==claim||!current.claim_expires_at||current.claim_expires_at.getTime()<=Date.now())throw changed();
    await this.checkCurrent(tx,current);
    for(const proof of output)await tx.query(
     "UPDATE cg19_member_pack_document SET state='ISSUED',object_version=$4,content_sha256=$5 WHERE root_realm_id=$1 AND pack_id=$2 AND kind=$3 AND state='PENDING'",
     [a.realmId,p.id,proof.kind,proof.objectVersion,proof.sha256]);
    const count=(await tx.query<{n:string}>("SELECT count(*)::text AS n FROM cg19_member_pack_document WHERE root_realm_id=$1 AND pack_id=$2 AND state='ISSUED'",[a.realmId,p.id])).rows[0];
    if(Number(count.n)!==3)throw changed();
    const done=(await tx.query<Pack>(
     "UPDATE cg19_member_pack SET state='ISSUED',issued_at=now(),claim_token=NULL,claim_expires_at=NULL WHERE root_realm_id=$1 AND id=$2 RETURNING *",
     [a.realmId,p.id])).rows[0];
    await tx.query("INSERT INTO cg19_member_pack_event(root_realm_id,pack_id,actor_ref,action) VALUES($1,$2,$3,'ISSUED')",[a.realmId,p.id,a.accountId]);
    return outward(done);
   });
  }catch{
   return this.transaction(async tx=>{
    await authorize(tx);
    const updated=(await tx.query<Pack>(
     "UPDATE cg19_member_pack SET state='UNKNOWN',claim_token=NULL,claim_expires_at=NULL WHERE root_realm_id=$1 AND id=$2 AND state='VERIFYING' AND claim_token=$3 RETURNING *",
     [a.realmId,p.id,claim])).rows[0];
    if(updated){await tx.query("INSERT INTO cg19_member_pack_event(root_realm_id,pack_id,actor_ref,action) VALUES($1,$2,$3,'UNKNOWN')",[a.realmId,p.id,a.accountId]);return outward(updated);}
    return outward(await this.pack(tx,a.realmId,p.id));
   });
  }
 }
 async revoke(token:string,ref:string,raw:unknown){
  const a=await this.issuer(token),id=uuid(ref),x=object(raw,["currentPassword"]);
  if(typeof x.currentPassword!=="string"||x.currentPassword.length<8||Buffer.byteLength(x.currentPassword)>1024)throw new BadRequestException("Enter your current password.");
  await this.sessions.limitFoundationRootProof(a);
  return this.transaction(async tx=>{
   await this.authorizedIssuer(tx,a);await this.sessions.requireFreshFoundationRootProof(tx,a,x.currentPassword as string);
   const p=await this.pack(tx,a.realmId,id,true);
   if(p.state==="REVOKED")return outward(p);
   if(p.state==="VERIFYING"&&p.claim_expires_at&&p.claim_expires_at.getTime()>Date.now())throw new ConflictException("An official issue is being verified. Refresh before revoking.");
   const updated=(await tx.query<Pack>("UPDATE cg19_member_pack SET state='REVOKED',revoked_at=now(),claim_token=NULL,claim_expires_at=NULL WHERE root_realm_id=$1 AND id=$2 RETURNING *",[a.realmId,p.id])).rows[0];
   await tx.query("INSERT INTO cg19_member_pack_event(root_realm_id,pack_id,actor_ref,action) VALUES($1,$2,$3,'REVOKED')",[a.realmId,p.id,a.accountId]);
   return outward(updated);
  });
 }
 /** Internal delivery projection; never exposed as an unauthenticated endpoint.
  * Attach only to the original submitted application email, with current recipient and ownership checks. */
 async notificationPack(realm:string,caseId:string,email:string|null){
  const proof=()=>this.transaction(async tx=>{
   const row=(await tx.query<Pack&{recipient_matches:boolean}>(`SELECT p.*,COALESCE($3 IS NOT NULL AND lower(trim(app.contact_email))=lower(trim($3)) AND lower(trim(snap.source_snapshot->'record'->>'contact_email'))=lower(trim($3)) AND (a.email_verified_at IS NULL OR lower(trim(a.normalized_email))=lower(trim($3))),false) AS recipient_matches
    FROM membership_application_effect e JOIN cg03_case c ON c.realm_id=e.root_realm_id AND c.id=e.case_id AND c.status='OWNER_COMPLETED'
    JOIN membership_application app ON app.root_realm_id=c.realm_id AND app.id=c.membership_application_id AND app.applicant_account_ref=c.proposer_id AND app.submitted_digest=c.membership_review_digest
    JOIN membership_review_snapshot snap ON snap.root_realm_id=c.realm_id AND snap.id=c.membership_review_ref AND snap.application_id=app.id AND snap.application_version=c.membership_application_version AND snap.source_digest=c.membership_review_digest AND snap.submitted_by=c.proposer_id
    JOIN member m ON m.root_realm_id=e.root_realm_id AND m.id=e.member_id AND m.account_ref=c.proposer_id
    JOIN account a ON a.realm_id=m.root_realm_id AND a.id=m.account_ref AND a.status='ACTIVE'
    JOIN cg19_member_pack p ON p.root_realm_id=e.root_realm_id AND p.member_id=e.member_id AND p.term_id=e.term_id AND p.state='ISSUED'
    WHERE e.root_realm_id=$1 AND e.case_id=$2 ORDER BY p.issue_revision DESC LIMIT 1`,[realm,caseId,email])).rows[0];
   if(!row)return null;
   await this.checkCurrent(tx,row);
   const files=(await tx.query<Document>("SELECT kind,object_key,object_version,content_sha256,state FROM cg19_member_pack_document WHERE root_realm_id=$1 AND pack_id=$2 AND state='ISSUED' ORDER BY kind",[realm,row.id])).rows;
   if(files.length!==3||kinds.some(k=>!files.some(f=>f.kind===k&&f.object_version&&f.content_sha256)))return null;
   return {row,files};
  });
  const first=await proof();if(!first)return null;
  const attachments:{filename:string;content:Buffer;contentType:string}[]=[];
  if(email&&!first.row.recipient_matches)throw new ForbiddenException("Document recipient does not match the original application email.");
  if(email){
   for(const f of first.files){const bytes=await this.objects.readVerifiedPrivateObject({objectKey:f.object_key,objectVersion:f.object_version!,maxBytes:10485760});if(hash(bytes)!==f.content_sha256)throw changed();attachments.push({filename:"CareGanga-Membership-"+f.kind.toLowerCase()+".pdf",content:bytes,contentType:"application/pdf"});}
   const after=await proof();if(!after?.row.recipient_matches||after.row.id!==first.row.id||JSON.stringify(after.files)!==JSON.stringify(first.files))throw changed();
  }
  const row=first.row;
  return {memberNumber:row.source_snapshot.memberNumber,issueDate:row.issued_at??row.created_at,startsOn:row.source_snapshot.startsOn,expiresOn:row.source_snapshot.expiresOn,attachments};
 }
 async download(token:string,ref:string,rawKind:string){
  const id=uuid(ref);
  if(!kinds.includes(rawKind as MemberDocumentKind))throw new NotFoundException("Official document unavailable.");
  const kind=rawKind as MemberDocumentKind,actor=await this.sessions.verifyMembershipSession(token);
  const fetchProof=async()=>{
   return this.transaction(async tx=>{
    let own=false;
    try{await this.identity.membershipApplicant(tx,actor);own=true;}catch{}
    if(!own)await this.authorizedIssuer(tx,actor);
    const p=await this.pack(tx,actor.realmId,id);
    if(own){
     if(!(await tx.query("SELECT 1 FROM member WHERE root_realm_id=$1 AND id=$2 AND account_ref=$3",[actor.realmId,p.member_id,actor.accountId])).rowCount)
      throw new NotFoundException("Official document unavailable.");
    }
    if(p.state!=="ISSUED")throw new NotFoundException("Official document not issued.");
    await this.checkCurrent(tx,p);
    const doc=(await tx.query<Document>("SELECT kind,object_key,object_version,content_sha256,state FROM cg19_member_pack_document WHERE root_realm_id=$1 AND pack_id=$2 AND kind=$3",[actor.realmId,id,kind])).rows[0];
    if(!doc||doc.state!=="ISSUED"||!doc.object_version||!doc.content_sha256)throw new NotFoundException("Verified official document unavailable.");
    return doc;
   });
  };
  const doc=await fetchProof();
  const bytes=await this.objects.readVerifiedPrivateObject({objectKey:doc.object_key,objectVersion:doc.object_version!,maxBytes:10485760});
  if(hash(bytes)!==doc.content_sha256)throw new ServiceUnavailableException("Official document bytes could not be verified.");
  const latest=await fetchProof();
  if(latest.content_sha256!==doc.content_sha256||latest.object_version!==doc.object_version)throw changed();
  return bytes;
 }
 async verify(rawToken:string){
  if(!/^CGV-[A-F0-9]{24}$/.test(rawToken))return {valid:false,status:"NOT_VALID"};
  const digest=hash(rawToken);
  try{
   const value=await this.transaction(async tx=>{
    const p=(await tx.query<Pack>(
     "SELECT * FROM cg19_member_pack WHERE qr_token_digest=$1 AND state='ISSUED' LIMIT 1",
     [digest])).rows[0];
    if(!p||makeToken(p.root_realm_id,p.id,p.source_digest)!==rawToken)return false;
    // Current source checks include the genuine current term, protected approval,
    // original verified fee and absence of a verified refund, plus active branding.
    await this.checkCurrent(tx,p);
    const docs=(await tx.query<{count:string}>(
     "SELECT count(*)::text AS count FROM cg19_member_pack_document WHERE root_realm_id=$1 AND pack_id=$2 AND state='ISSUED'",
     [p.root_realm_id,p.id])).rows[0];
    return Number(docs?.count)===3;
   });
   return value?{valid:true,status:"ACTIVE"}:{valid:false,status:"NOT_VALID"};
  }catch{return {valid:false,status:"NOT_VALID"};}
 }
}
