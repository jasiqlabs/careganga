import {readVerifiedBrandAsset} from "./verified-brand-asset";
import {BadRequestException,ConflictException,ForbiddenException,Inject,Injectable,NotFoundException,ServiceUnavailableException} from "@nestjs/common";
import {createHash,createHmac,randomUUID} from "node:crypto";
import {PDFDocument} from "pdf-lib";
import {selectVolunteerCardSide} from "./volunteer-card-side";
import type {Pool,PoolClient} from "pg";
import {DATABASE} from "../../../core/infrastructure/database.module";
import {SessionService} from "../../cg-01-identity-access/application/session.service";
import {FoundationStructureIdentityFacade} from "../../cg-01-identity-access/application/foundation-structure-identity.facade";
import type {VerifiedFoundationActor as Actor} from "../../cg-01-identity-access/public-api";
import {PrivateObjectStorage} from "../infrastructure/private-object-storage";
import {object,uuid} from "../../cg-04-membership-volunteers/domain/tier-input";
import type {BrandConfig,BrandAsset} from "./member-brand.service";
import {renderVolunteerCard,renderVolunteerPackDocument,volunteerValidity,type VolunteerCardSource,type VerifiedVolunteerBrand} from "./volunteer-card-renderer";
const hash=(s:Buffer|string)=>createHash("sha256").update(s).digest("hex");
const conflict=()=>new ConflictException("Original approved volunteer, Foundation branding or official card changed. Refresh the current record.");
const key=()=>{
 const secret=Buffer.from(process.env.CG19_MEMBER_QR_KEY??"","base64");
 if(secret.length!==32)throw new ServiceUnavailableException("Official volunteer verification is not configured.");
 return secret;
};
const makeToken=(root:string,cardId:string,digest:string)=>
 "CGV-"+createHmac("sha256",key()).update("CAREGANGA-VOLUNTEER-V1:"+root+":"+cardId+":"+digest).digest("hex").slice(0,24).toUpperCase();
type Portrait={fileId:string;revision:number;sha256:string;objectKey:string;objectVersion:string;mime:string;sizeBytes:number};
type Kind="CERTIFICATE"|"WELCOME";
const kinds:Kind[]=["CERTIFICATE","WELCOME"];
type IssueActor=Pick<Actor,"realmId"|"accountId">;
type DocumentProof={kind:Kind;object_key:string;object_version:string;content_sha256:string};
type Source=VolunteerCardSource&{portrait?:Portrait|null}&{volunteerId:string;volunteerVersion:number;rootRealmId:string};
type Card={id:string;root_realm_id:string;volunteer_id:string;brand_version:number;issue_revision:number;issue_key:string;
 issued_by:string;source_snapshot:Source;source_digest:string;qr_token_digest:string;state:string;
 claim_token:string|null;claim_expires_at:Date|null;attempt_count:number;object_key:string;
 object_version:string|null;content_sha256:string|null;created_at:Date;issued_at:Date|null};
type Brand={config:BrandConfig;assets:Record<"SIGNATURE"|"SEAL"|"LOGO",BrandAsset>};
const outward=(v:Card)=>({cardRef:v.id,status:v.state,revision:v.issue_revision,layoutVersion:v.source_snapshot.layoutVersion??0,volunteerNumber:v.source_snapshot.volunteerNumber,issuedAt:v.issued_at?.toISOString()??null,canDownload:v.state==="ISSUED",
 canRetry:v.attempt_count<5&&(["PENDING","UNKNOWN"].includes(v.state)||(v.state==="VERIFYING"&&!!v.claim_expires_at&&v.claim_expires_at.getTime()<=Date.now()))});
@Injectable()
export class VolunteerCardService{
 constructor(@Inject(DATABASE)private readonly db:Pool,private readonly sessions:SessionService,
 private readonly identity:FoundationStructureIdentityFacade,private readonly objects:PrivateObjectStorage){}
 private async run<T>(work:(tx:PoolClient)=>Promise<T>){
  const tx=await this.db.connect();
  try{await tx.query("BEGIN");await tx.query("SET LOCAL lock_timeout='3s'");const result=await work(tx);await tx.query("COMMIT");return result;}
  catch(e){try{await tx.query("ROLLBACK");}catch{}throw e;}finally{tx.release();}
 }
 private async issuer(token:string){
  return this.sessions.requireAction(token,"volunteers.documents.issue");
 }
 private async authorized(tx:PoolClient,a:Actor){
  await this.identity.assertCurrent(tx,a,"volunteers.documents.issue");
  if(!(await tx.query("SELECT 1 FROM access_realm WHERE id=$1 AND realm_key='FOUNDATION_ROOT'",[a.realmId])).rowCount)
   throw new ForbiddenException("Protected Foundation volunteer card authority unavailable.");
 }
 private async source(tx:PoolClient,realm:string,volunteerId:string,layout:0|2|3|4|5=5):Promise<Source>{
  const v=(await tx.query<{volunteerId:string;volunteerVersion:number;volunteerNumber:string;name:string;
   branch:string|null;department:string;joinedOn:string}>(`SELECT v.id AS "volunteerId",v.version AS "volunteerVersion",
    v.volunteer_no AS "volunteerNumber",v.display_name AS name,b.name AS branch,d.name AS department,
    (v.created_at AT TIME ZONE 'Asia/Kolkata')::date::text AS "joinedOn"
   FROM volunteer v
   JOIN volunteer_application app ON app.root_realm_id=v.root_realm_id AND app.id=v.original_application_id AND app.status='APPROVED'
   JOIN volunteer_approval_effect effect ON effect.root_realm_id=v.root_realm_id AND effect.volunteer_id=v.id AND effect.application_id=app.id
   JOIN cg03_case review ON review.realm_id=effect.root_realm_id AND review.id=effect.case_id AND review.case_kind='VOLUNTEER_APPLICATION' AND review.status='OWNER_COMPLETED'
   JOIN account actor ON actor.realm_id=v.root_realm_id AND actor.id=v.account_ref AND actor.status='ACTIVE'
    AND actor.contact_phone=app.contact_mobile AND ((NOT actor.volunteer_guest AND lower(actor.normalized_email) IS NOT DISTINCT FROM lower(app.contact_email))
     OR (actor.volunteer_guest AND actor.normalized_email IS NULL AND EXISTS(SELECT 1 FROM volunteer_guest_session g WHERE g.root_realm_id=actor.realm_id AND g.account_id=actor.id AND lower(g.claimed_email)=lower(app.contact_email))))
   JOIN department d ON d.root_realm_id=v.root_realm_id AND d.id=v.department_ref AND d.active AND d.kind='DEPARTMENT'
   LEFT JOIN branch b ON b.root_realm_id=v.root_realm_id AND b.id=v.branch_ref AND b.status='ACTIVE'
   WHERE v.root_realm_id=$1 AND v.id=$2 AND v.status='ACTIVE'
    AND (v.branch_ref IS NULL OR b.id IS NOT NULL)
    AND ((d.scope_kind='FOUNDATION' AND (v.branch_ref IS NULL OR EXISTS(
       SELECT 1 FROM branch_department_link link WHERE link.root_realm_id=v.root_realm_id AND link.branch_id=v.branch_ref
        AND link.foundation_department_id=d.id AND link.ended_at IS NULL)))
      OR (d.scope_kind='BRANCH' AND d.branch_id=v.branch_ref))
    AND EXISTS(SELECT 1 FROM cg19_volunteer_private_file proof
      JOIN volunteer_review_file frozen ON frozen.root_realm_id=proof.realm_id AND frozen.file_id=proof.id
      JOIN cg03_case cg03 ON cg03.realm_id=frozen.root_realm_id AND cg03.volunteer_review_ref=frozen.snapshot_id
      WHERE proof.realm_id=v.root_realm_id AND proof.application_id=app.id AND cg03.id=review.id
       AND frozen.classification='VOLUNTEER_IDENTITY_PROOF' AND proof.scan_status='CLEAN_VERIFIED'
       AND proof.revoked_at IS NULL AND proof.revision=frozen.file_version AND proof.sha256=frozen.sha256)
   LIMIT 1`,[realm,volunteerId])).rows[0];
  if(!v)throw conflict();
  const legacy={...v,rootRealmId:realm};
  if(layout===0)return legacy;
  const location=(await tx.query<{mobile:string;state:string|null;district:string|null;block:string|null}>(`SELECT app.contact_mobile AS mobile,st.display_name AS state,di.display_name AS district,app.reference_profile->>'blockMunicipality' AS block
   FROM volunteer v JOIN volunteer_application app ON app.root_realm_id=v.root_realm_id AND app.id=v.original_application_id
   LEFT JOIN geography_area st ON st.root_realm_id=app.root_realm_id AND st.id=app.state_ref LEFT JOIN geography_area di ON di.root_realm_id=app.root_realm_id AND di.id=app.district_ref
   WHERE v.root_realm_id=$1 AND v.id=$2`,[realm,volunteerId])).rows[0];if(!location)throw conflict();
  const portrait=(await tx.query<Portrait>(`SELECT d.id AS "fileId",d.revision,d.sha256,d.object_key AS "objectKey",d.object_version AS "objectVersion",d.mime,d.size_bytes::int AS "sizeBytes"
   FROM volunteer_approval_effect e JOIN cg03_case c ON c.realm_id=e.root_realm_id AND c.id=e.case_id AND c.status='OWNER_COMPLETED'
   JOIN volunteer_review_file f ON f.root_realm_id=c.realm_id AND f.snapshot_id=c.volunteer_review_ref AND f.application_id=e.application_id AND f.classification='VOLUNTEER_PORTRAIT'
   JOIN cg19_volunteer_private_file d ON d.realm_id=f.root_realm_id AND d.id=f.file_id AND d.application_id=f.application_id
   JOIN cg19_volunteer_file_intent i ON i.realm_id=d.realm_id AND i.id=d.intent_id
   WHERE e.root_realm_id=$1 AND e.volunteer_id=$2 AND d.classification='VOLUNTEER_PORTRAIT' AND d.revoked_at IS NULL AND d.scan_status='CLEAN_VERIFIED' AND d.revision=f.file_version AND d.sha256=f.sha256 AND i.status='VALIDATED'`,[realm,volunteerId])).rows[0]??null;
  const foundation=layout>=4?(await tx.query<{foundationContact:string|null;foundationAddress:string|null;foundationRegistration:string|null}>('SELECT official_contact AS "foundationContact",postal_address AS "foundationAddress",legal_registration_ref AS "foundationRegistration" FROM foundation_profile WHERE root_realm_id=$1',[realm])).rows[0]??{foundationContact:null,foundationAddress:null,foundationRegistration:null}:{};
  return {...legacy,layoutVersion:layout,...location,portrait,...foundation};
 }
 private async brand(tx:PoolClient,root:string):Promise<Brand>{
  const config=(await tx.query<BrandConfig>("SELECT * FROM cg19_member_brand_config WHERE root_realm_id=$1 AND status='APPROVED'",[root])).rows[0];
  if(!config)throw new ConflictException("A genuine Foundation logo, signature and seal must be approved before issuing volunteer cards.");
  if(!config.signature_asset_id||!config.seal_asset_id||!config.logo_asset_id)throw new ConflictException("Complete the official logo, signature and seal before issuing credentials.");
  const items=(await tx.query<BrandAsset>("SELECT * FROM cg19_member_brand_asset WHERE root_realm_id=$1 AND id=ANY($2::uuid[]) AND status='VALIDATED' FOR SHARE",[root,[config.logo_asset_id,config.signature_asset_id,config.seal_asset_id]])).rows;
  const lookup=new Map(items.map(v=>[v.id,v]));
  const logo=lookup.get(config.logo_asset_id),signature=lookup.get(config.signature_asset_id),seal=lookup.get(config.seal_asset_id);
  if(!logo||!signature||!seal||logo.kind!=="LOGO"||signature.kind!=="SIGNATURE"||seal.kind!=="SEAL")
   throw conflict();
  return {config,assets:{LOGO:logo,SIGNATURE:signature,SEAL:seal}};
 }
 private async actual(tx:PoolClient,root:string,ref:string,lock=false){
  const c=(await tx.query<Card>("SELECT * FROM cg19_volunteer_card WHERE root_realm_id=$1 AND id=$2"+(lock?" FOR UPDATE":""),[root,uuid(ref)])).rows[0];
  if(!c)throw new NotFoundException("Official volunteer card unavailable.");
  return c;
 }
 private async check(tx:PoolClient,c:Card){
  const v=await this.source(tx,c.root_realm_id,c.volunteer_id,c.source_snapshot.layoutVersion??0),brand=await this.brand(tx,c.root_realm_id);
  if(brand.config.version!==c.brand_version||hash(JSON.stringify([v,brand.config.version]))!==c.source_digest)throw conflict();
  if(c.source_snapshot.layoutVersion&&volunteerValidity(c.created_at)<=new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Kolkata"}))throw new ConflictException("Official volunteer documents have expired. Renew the current credential.");
  return {v,brand};
 }
 private async present(tx:PoolClient,c:Card){
  const documents=(await tx.query<{kind:Kind}>("SELECT kind FROM cg19_volunteer_pack_document WHERE root_realm_id=$1 AND card_id=$2 ORDER BY kind",[c.root_realm_id,c.id])).rows.map(v=>v.kind);
  const status={...outward(c),documents};
  // Check all currently offered actions, including recovery of an expired VERIFYING claim.
  if(!status.canDownload&&!status.canRetry)return status;
  try{await this.check(tx,c);return status;}
  catch(e){
   // The historical card remains ISSUED/PENDING; current eligibility must never be implied by its status.
   if(e instanceof ConflictException)return {...status,canDownload:false,canRetry:false};
   throw e;
  }
 }
 private async asset(row:BrandAsset){
  if(row.status!=="VALIDATED"||!row.object_version)throw conflict();
  return readVerifiedBrandAsset(this.objects,row);
 }
 async issue(token:string,ref:string,raw:unknown){
  const a=await this.issuer(token),volunteerId=uuid(ref),x=object(raw,["requestKey","currentPassword","replaceCardRef"]),requestKey=uuid(x.requestKey),replaceCardRef=x.replaceCardRef===undefined?null:uuid(x.replaceCardRef);
  if(typeof x.currentPassword!=="string"||x.currentPassword.length<8||Buffer.byteLength(x.currentPassword)>1024)
   throw new BadRequestException("Enter your current Foundation password before issuing an original volunteer card.");
  key();await this.sessions.limitFoundationRootProof(a);
  const p=await this.run(async tx=>{
   await this.authorized(tx,a);await this.sessions.requireFreshFoundationRootProof(tx,a,x.currentPassword as string);
   await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",["CG19:VOLUNTEERCARD:"+a.realmId+":"+volunteerId]);
   const source=await this.source(tx,a.realmId,volunteerId),brand=await this.brand(tx,a.realmId);
   const replay=(await tx.query<Card>("SELECT * FROM cg19_volunteer_card WHERE root_realm_id=$1 AND issued_by=$2 AND issue_key=$3 FOR UPDATE",[a.realmId,a.accountId,requestKey])).rows[0];
   if(replay){if(replay.volunteer_id!==volunteerId)throw conflict();await this.check(tx,replay);return replay;}
   const prior=(await tx.query<Card>("SELECT * FROM cg19_volunteer_card WHERE root_realm_id=$1 AND volunteer_id=$2 ORDER BY issue_revision DESC LIMIT 1 FOR UPDATE",[a.realmId,volunteerId])).rows[0];
   if(replaceCardRef){
    if(!prior||prior.id!==replaceCardRef||prior.state!=="ISSUED"||(prior.source_snapshot.layoutVersion??0)>=5)throw new ConflictException("The current volunteer document revision has changed. Refresh before updating.");
    // Revoke and reserve atomically. A failed reservation rolls back the revocation.
    await tx.query("UPDATE cg19_volunteer_card SET state='REVOKED',revoked_at=now(),claim_token=NULL,claim_expires_at=NULL WHERE root_realm_id=$1 AND id=$2",[a.realmId,prior.id]);
    await tx.query("INSERT INTO cg19_volunteer_card_event(root_realm_id,card_id,actor_ref,action) VALUES($1,$2,$3,'REVOKED')",[a.realmId,prior.id,a.accountId]);
   }else if(prior&&prior.state!=="REVOKED")throw new ConflictException("The original volunteer card already exists; refresh its issued status before retrying.");
   return this.reserve(tx,a,source,brand,requestKey,prior?.issue_revision??0);
  });
  return this.reconcile(token,p.id);
 }
 private async reserve(tx:PoolClient,a:IssueActor,source:Source,brand:Brand,requestKey:string,previousRevision:number){
  const volunteerId=source.volunteerId,digest=hash(JSON.stringify([source,brand.config.version]));
   const cardId=randomUUID(),revision=previousRevision+1,qr=makeToken(a.realmId,cardId,digest);
   const row=(await tx.query<Card>(`INSERT INTO cg19_volunteer_card(root_realm_id,id,volunteer_id,brand_version,issue_revision,issue_key,issued_by,
    source_snapshot,source_digest,qr_token_digest,object_key)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11) RETURNING *`,
    [a.realmId,cardId,volunteerId,brand.config.version,revision,requestKey,a.accountId,JSON.stringify(source),digest,hash(qr),
     "careganga/private/cg19/"+a.realmId+"/volunteer-cards/"+cardId+"/CARD"])).rows[0];
   await tx.query("INSERT INTO cg19_volunteer_card_event(root_realm_id,card_id,actor_ref,action) VALUES($1,$2,$3,'PENDING')",[a.realmId,cardId,a.accountId]);
   return row;

 }
 private async assertAutomatic(tx:PoolClient,a:IssueActor,volunteerId:string){
  if(!(await tx.query(`SELECT 1 FROM volunteer_approval_effect e JOIN volunteer v ON v.root_realm_id=e.root_realm_id AND v.id=e.volunteer_id AND v.account_ref=e.actor_ref AND v.status='ACTIVE'
   JOIN cg03_case c ON c.realm_id=e.root_realm_id AND c.id=e.case_id AND c.status='OWNER_COMPLETED'
   JOIN access_realm r ON r.id=e.root_realm_id AND r.realm_key='FOUNDATION_ROOT'
   WHERE e.root_realm_id=$1 AND e.volunteer_id=$2 AND e.actor_ref=$3`,[a.realmId,volunteerId,a.accountId])).rowCount)throw conflict();
 }
 async automaticCandidates(){
  try{key();}catch{return [];}
  return (await this.db.query<{realmId:string;accountId:string;volunteerId:string}>(`SELECT e.root_realm_id AS "realmId",e.actor_ref AS "accountId",e.volunteer_id AS "volunteerId"
   FROM volunteer_approval_effect e JOIN volunteer v ON v.root_realm_id=e.root_realm_id AND v.id=e.volunteer_id AND v.status='ACTIVE' AND v.account_ref=e.actor_ref
   JOIN cg03_case c ON c.realm_id=e.root_realm_id AND c.id=e.case_id AND c.status='OWNER_COMPLETED'
   JOIN cg19_member_brand_config b ON b.root_realm_id=e.root_realm_id AND b.status='APPROVED' AND b.logo_asset_id IS NOT NULL AND b.signature_asset_id IS NOT NULL AND b.seal_asset_id IS NOT NULL
   LEFT JOIN LATERAL(SELECT p.*,COALESCE((SELECT max(ev.occurred_at) FROM cg19_volunteer_card_event ev WHERE ev.root_realm_id=p.root_realm_id AND ev.card_id=p.id),p.created_at) AS updated_at FROM cg19_volunteer_card p WHERE p.root_realm_id=e.root_realm_id AND p.volunteer_id=e.volunteer_id ORDER BY issue_revision DESC LIMIT 1) p ON true
   WHERE p.id IS NULL OR (p.issued_by=e.actor_ref AND p.attempt_count<5 AND (p.state='PENDING' OR p.state='UNKNOWN' AND p.updated_at<=now()-interval '2 minutes' OR p.state='VERIFYING' AND p.claim_expires_at<=now()))
   ORDER BY COALESCE(p.attempt_count,0),e.volunteer_id LIMIT 20`)).rows;
 }
 async autoIssueActivated(realmId:string,accountId:string,volunteerId:string){
  const a={realmId,accountId},authorize=(tx:PoolClient)=>this.assertAutomatic(tx,a,volunteerId);key();
  const p=await this.run(async tx=>{await authorize(tx);
   await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",["CG19:VOLUNTEERCARD:"+realmId+":"+volunteerId]);
   const prior=(await tx.query<Card>("SELECT * FROM cg19_volunteer_card WHERE root_realm_id=$1 AND volunteer_id=$2 ORDER BY issue_revision DESC LIMIT 1 FOR UPDATE",[realmId,volunteerId])).rows[0];
   if(prior)return prior.issued_by===accountId&&["PENDING","VERIFYING","UNKNOWN"].includes(prior.state)&&prior.attempt_count<5?prior:null;
   return this.reserve(tx,a,await this.source(tx,realmId,volunteerId),await this.brand(tx,realmId),randomUUID(),0);
  });
  return p?this.reconcileAs(a,p.id,authorize):null;
 }
 async status(token:string,ref:string){
  const a=await this.issuer(token),id=uuid(ref);
  return this.run(async tx=>{await this.authorized(tx,a);
   if(!(await tx.query("SELECT 1 FROM volunteer WHERE root_realm_id=$1 AND id=$2",[a.realmId,id])).rowCount)
    throw new NotFoundException("Volunteer unavailable.");
   const p=(await tx.query<Card>("SELECT * FROM cg19_volunteer_card WHERE root_realm_id=$1 AND volunteer_id=$2 ORDER BY issue_revision DESC LIMIT 1",[a.realmId,id])).rows[0];
   return {card:p?await this.present(tx,p):null};
  });
 }
 async info(token:string,ref:string){
  const a=await this.issuer(token);
  return this.run(async tx=>{await this.authorized(tx,a);return this.present(tx,await this.actual(tx,a.realmId,ref));});
 }
 async mine(token:string){
  const a=await this.sessions.verifyVolunteerSession(token);
  return this.run(async tx=>{
   await this.identity.volunteerApplicant(tx,a);
   const rows=(await tx.query<Card>(`SELECT card.* FROM cg19_volunteer_card card
    JOIN volunteer v ON v.root_realm_id=card.root_realm_id AND v.id=card.volunteer_id
    WHERE card.root_realm_id=$1 AND v.account_ref=$2 ORDER BY card.created_at DESC,card.id DESC LIMIT 26`,[a.realmId,a.accountId])).rows;
   const items=[];
   for(const card of rows.slice(0,25))items.push(await this.present(tx,card));
   return {items,hasMore:rows.length>25};
  });
 }
 async reconcile(token:string,ref:string){
  const a=await this.issuer(token);return this.reconcileAs(a,uuid(ref),tx=>this.authorized(tx,a));
 }
 private async reconcileAs(a:IssueActor,id:string,authorize:(tx:PoolClient)=>Promise<void>){
  const claim=randomUUID();
  const state=await this.run(async tx=>{
   await authorize(tx);
   const p=await this.actual(tx,a.realmId,id,true);
   if(p.state==="REVOKED"||p.state==="ISSUED")return {card:p,claim:false};
   if(p.state==="VERIFYING"&&p.claim_expires_at&&p.claim_expires_at.getTime()>Date.now())return {card:p,claim:false};
   if(p.attempt_count>=5)throw new ConflictException("Official volunteer card issuance needs Foundation support before further attempts.");
   await this.check(tx,p);
   const updated=(await tx.query<Card>(`UPDATE cg19_volunteer_card SET state='VERIFYING',claim_token=$3,claim_expires_at=now()+interval '2 minutes',
    attempt_count=attempt_count+1 WHERE root_realm_id=$1 AND id=$2 RETURNING *`,[a.realmId,id,claim])).rows[0];
   return {card:updated,claim:true};
  });
  if(!state.claim)return this.run(async tx=>{
   await authorize(tx);
   return this.present(tx,await this.actual(tx,a.realmId,id));
  });
  const p=state.card;
  try{
   const proof=await this.run(async tx=>{
    await authorize(tx);
    const c=await this.actual(tx,a.realmId,p.id);
    if(c.claim_token!==claim||c.state!=="VERIFYING")throw conflict();
    return this.check(tx,c);
   });
   const [logo,signature,seal]=await Promise.all([
    this.asset(proof.brand.assets.LOGO),this.asset(proof.brand.assets.SIGNATURE),this.asset(proof.brand.assets.SEAL)]);
   const brand:VerifiedVolunteerBrand={displayName:proof.brand.config.display_name,signatoryName:proof.brand.config.signatory_name,
    logo,signature,seal};
   const qr=makeToken(p.root_realm_id,p.id,p.source_digest);
   const subject="CG19-VOLUNTEER:"+p.id+":"+p.source_digest+":CARD";
   let verified:{objectVersion:string;sha256:string}|null=null;
   try{
    const existing=await this.objects.reconcileIssuedPrivateDocument({objectKey:p.object_key,maxBytes:10485760});
    const bytes=await this.objects.readVerifiedPrivateObject({objectKey:p.object_key,objectVersion:existing.objectVersion,maxBytes:10485760});
    const pdf=await PDFDocument.load(bytes,{updateMetadata:false});
    if(hash(bytes)!==existing.sha256||pdf.getSubject()!==subject)throw conflict();
    verified=existing;
   }catch(e){if(e instanceof ConflictException)throw e;}
   if(!verified){
    const bytes=p.source_snapshot.layoutVersion?await renderVolunteerPackDocument({kind:"CARD",source:p.source_snapshot,brand,portrait:await this.portrait(p.source_snapshot),code:qr,cardRef:p.id,sourceDigest:p.source_digest,createdAt:p.created_at,issueRevision:p.issue_revision}):await renderVolunteerCard({source:p.source_snapshot,brand,code:qr,cardRef:p.id,sourceDigest:p.source_digest,createdAt:p.created_at});
    const sha=hash(bytes);
    try{
     const stored=await this.objects.writeVerifiedPrivateDocument({objectKey:p.object_key,bytes,sha256:sha});
     if(stored.sha256!==sha||!stored.objectVersion)throw conflict();
     verified=stored;
    }catch{
     const recovered=await this.objects.reconcileIssuedPrivateDocument({objectKey:p.object_key,maxBytes:10485760});
     const old=await this.objects.readVerifiedPrivateObject({objectKey:p.object_key,objectVersion:recovered.objectVersion,maxBytes:10485760});
     const pdf=await PDFDocument.load(old,{updateMetadata:false});
     if(recovered.sha256!==hash(old)||pdf.getSubject()!==subject)throw conflict();
     verified=recovered;
    }
   }
   if(!verified)throw conflict();
   const verifiedDocument=verified;
   const companions=p.source_snapshot.layoutVersion?await this.prepareCompanions(p,brand):[];
   return await this.run(async tx=>{
    await authorize(tx);
    const current=await this.actual(tx,a.realmId,p.id,true);
    if(current.state!=="VERIFYING"||current.claim_token!==claim||!current.claim_expires_at||current.claim_expires_at.getTime()<=Date.now())throw conflict();
    await this.check(tx,current);
    const done=(await tx.query<Card>(`UPDATE cg19_volunteer_card SET state='ISSUED',issued_at=now(),object_version=$3,content_sha256=$4,
     claim_token=NULL,claim_expires_at=NULL WHERE root_realm_id=$1 AND id=$2 AND state='VERIFYING' RETURNING *`,
     [a.realmId,p.id,verifiedDocument.objectVersion,verifiedDocument.sha256])).rows[0];
    await tx.query("INSERT INTO cg19_volunteer_card_event(root_realm_id,card_id,actor_ref,action) VALUES($1,$2,$3,'ISSUED')",[a.realmId,p.id,a.accountId]);
    for(const doc of companions)await this.recordDocument(tx,a,done,doc);
    return this.present(tx,done);
   });
  }catch{
   return this.run(async tx=>{
    await authorize(tx);
    const latest=(await tx.query<Card>(`UPDATE cg19_volunteer_card SET state='UNKNOWN',claim_token=NULL,claim_expires_at=NULL
     WHERE root_realm_id=$1 AND id=$2 AND state='VERIFYING' AND claim_token=$3 RETURNING *`,[a.realmId,p.id,claim])).rows[0];
    if(latest){await tx.query("INSERT INTO cg19_volunteer_card_event(root_realm_id,card_id,actor_ref,action) VALUES($1,$2,$3,'UNKNOWN')",[a.realmId,p.id,a.accountId]);return outward(latest);}
    return outward(await this.actual(tx,a.realmId,p.id));
   });
  }
 }
 private async portrait(source:Source){
  const f=source.portrait;if(!f)return undefined;
  const bytes=await this.objects.readVerifiedPrivateObject({objectKey:f.objectKey,objectVersion:f.objectVersion,maxBytes:f.sizeBytes});
  if(bytes.length!==f.sizeBytes||hash(bytes)!==f.sha256)throw conflict();return {bytes,mime:f.mime};
 }
 private async prepareCompanions(p:Card,brand:VerifiedVolunteerBrand):Promise<DocumentProof[]>{
  const result:DocumentProof[]=[];
  for(const kind of kinds){
   const object_key=p.object_key.replace(/\/CARD$/,"/"+kind),subject="CG19-VOLUNTEER:"+p.id+":"+p.source_digest+":"+kind;
   if(object_key===p.object_key)throw conflict();
   const recover=async()=>{const r=await this.objects.reconcileIssuedPrivateDocument({objectKey:object_key,maxBytes:10485760});
    const bytes=await this.objects.readVerifiedPrivateObject({objectKey:object_key,objectVersion:r.objectVersion,maxBytes:10485760});
    if(hash(bytes)!==r.sha256||(await PDFDocument.load(bytes,{updateMetadata:false})).getSubject()!==subject)throw conflict();return r;};
   let proof:{objectVersion:string;sha256:string};
   try{proof=await recover();}catch(e){if(e instanceof ConflictException)throw e;
    const bytes=await renderVolunteerPackDocument({kind,source:p.source_snapshot,brand,...((p.source_snapshot.layoutVersion??0)>=3&&kind==="WELCOME"?{portrait:await this.portrait(p.source_snapshot)}:{}),code:makeToken(p.root_realm_id,p.id,p.source_digest),cardRef:p.id,sourceDigest:p.source_digest,createdAt:p.created_at,issueRevision:p.issue_revision});
    const sha=hash(bytes);try{proof=await this.objects.writeVerifiedPrivateDocument({objectKey:object_key,bytes,sha256:sha});if(proof.sha256!==sha||!proof.objectVersion)throw conflict();}catch{proof=await recover();}
   }
   result.push({kind,object_key,object_version:proof.objectVersion,content_sha256:proof.sha256});
  }
  return result;
 }
 private async recordDocument(tx:PoolClient,a:IssueActor,p:Card,doc:DocumentProof){
  await tx.query("INSERT INTO cg19_volunteer_pack_document(root_realm_id,card_id,kind,object_key,object_version,content_sha256,generated_by) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(root_realm_id,card_id,kind) DO NOTHING",[p.root_realm_id,p.id,doc.kind,doc.object_key,doc.object_version,doc.content_sha256,a.accountId]);
  const recorded=(await tx.query<DocumentProof>("SELECT kind,object_key,object_version,content_sha256 FROM cg19_volunteer_pack_document WHERE root_realm_id=$1 AND card_id=$2 AND kind=$3",[p.root_realm_id,p.id,doc.kind])).rows[0];
  if(!recorded||recorded.object_version!==doc.object_version||recorded.content_sha256!==doc.content_sha256||recorded.object_key!==doc.object_key)throw conflict();
 }
 /** Extend a legacy issued card without changing its existing bytes or verification code. */
 async generateCompanions(token:string,ref:string,raw:unknown){
  const a=await this.issuer(token),id=uuid(ref),x=object(raw,["currentPassword"]);
  if(typeof x.currentPassword!=="string"||x.currentPassword.length<8||Buffer.byteLength(x.currentPassword)>1024)throw new BadRequestException("Enter your current Foundation password.");
  await this.sessions.limitFoundationRootProof(a);
  const proof=await this.run(async tx=>{await this.authorized(tx,a);await this.sessions.requireFreshFoundationRootProof(tx,a,x.currentPassword as string);const p=await this.actual(tx,a.realmId,id);if(p.state!=="ISSUED")throw conflict();return {p,...await this.check(tx,p)};});
  const [logo,signature,seal]=await Promise.all([this.asset(proof.brand.assets.LOGO),this.asset(proof.brand.assets.SIGNATURE),this.asset(proof.brand.assets.SEAL)]);
  const documents=await this.prepareCompanions(proof.p,{displayName:proof.brand.config.display_name,signatoryName:proof.brand.config.signatory_name,logo,signature,seal});
  return this.run(async tx=>{await this.authorized(tx,a);const p=await this.actual(tx,a.realmId,id,true);if(p.state!=="ISSUED")throw conflict();await this.check(tx,p);for(const doc of documents)await this.recordDocument(tx,a,p,doc);return this.present(tx,p);});
 }
 async revoke(token:string,ref:string,raw:unknown){
  const a=await this.issuer(token),x=object(raw,["currentPassword"]),id=uuid(ref);
  if(typeof x.currentPassword!=="string"||x.currentPassword.length<8||Buffer.byteLength(x.currentPassword)>1024)
   throw new BadRequestException("Enter current Foundation password to revoke original volunteer card.");
  await this.sessions.limitFoundationRootProof(a);
  return this.run(async tx=>{
   await this.authorized(tx,a);await this.sessions.requireFreshFoundationRootProof(tx,a,x.currentPassword as string);
   const p=await this.actual(tx,a.realmId,id,true);
   if(p.state==="REVOKED")return outward(p);
   if(p.state==="VERIFYING"&&p.claim_expires_at&&p.claim_expires_at.getTime()>Date.now())throw new ConflictException("Original card verification is underway; check current status.");
   const done=(await tx.query<Card>(`UPDATE cg19_volunteer_card SET state='REVOKED',revoked_at=now(),claim_token=NULL,claim_expires_at=NULL
    WHERE root_realm_id=$1 AND id=$2 RETURNING *`,[a.realmId,id])).rows[0];
   await tx.query("INSERT INTO cg19_volunteer_card_event(root_realm_id,card_id,actor_ref,action) VALUES($1,$2,$3,'REVOKED')",[a.realmId,id,a.accountId]);
   return outward(done);
  });
 }
 async notificationPack(realm:string,caseId:string,email:string|null){
  const proof=()=>this.run(async tx=>{
   const row=(await tx.query<Card&{recipient_matches:boolean}>(`SELECT card.*,COALESCE($3 IS NOT NULL AND lower(trim(app.contact_email))=lower(trim($3)) AND lower(trim(snap.source_snapshot->'record'->>'contact_email'))=lower(trim($3)) AND (a.email_verified_at IS NULL OR lower(trim(a.normalized_email))=lower(trim($3))),false) AS recipient_matches
    FROM volunteer_approval_effect e JOIN cg03_case c ON c.realm_id=e.root_realm_id AND c.id=e.case_id AND c.status='OWNER_COMPLETED'
    JOIN volunteer_application app ON app.root_realm_id=c.realm_id AND app.id=c.volunteer_application_id AND app.applicant_account_ref=c.proposer_id AND app.submitted_digest=c.volunteer_review_digest
    JOIN volunteer_review_snapshot snap ON snap.root_realm_id=c.realm_id AND snap.id=c.volunteer_review_ref AND snap.application_id=app.id AND snap.application_version=c.volunteer_application_version AND snap.source_digest=c.volunteer_review_digest AND snap.submitted_by=c.proposer_id
    JOIN volunteer v ON v.root_realm_id=e.root_realm_id AND v.id=e.volunteer_id AND v.account_ref=c.proposer_id
    JOIN account a ON a.realm_id=v.root_realm_id AND a.id=v.account_ref AND a.status='ACTIVE'
    JOIN cg19_volunteer_card card ON card.root_realm_id=v.root_realm_id AND card.volunteer_id=v.id AND card.state='ISSUED'
    WHERE e.root_realm_id=$1 AND e.case_id=$2 ORDER BY card.issue_revision DESC LIMIT 1`,[realm,caseId,email])).rows[0];
   if(!row||!row.object_version||!row.content_sha256)return null;
   await this.check(tx,row);
   const companions=(await tx.query<DocumentProof>("SELECT kind,object_key,object_version,content_sha256 FROM cg19_volunteer_pack_document WHERE root_realm_id=$1 AND card_id=$2 ORDER BY kind",[realm,row.id])).rows;
   if(kinds.some(k=>!companions.some(f=>f.kind===k)))return null;
   const files=[{kind:"CARD",object_key:row.object_key,object_version:row.object_version,content_sha256:row.content_sha256},...companions];
   return {row,files};
  });
  const first=await proof();if(!first)return null;
  const attachments:{filename:string;content:Buffer;contentType:string}[]=[];
  if(email&&!first.row.recipient_matches)throw new ForbiddenException("Document recipient does not match the original application email.");
  if(email){
   for(const f of first.files){const bytes=await this.objects.readVerifiedPrivateObject({objectKey:f.object_key,objectVersion:f.object_version,maxBytes:10485760});if(hash(bytes)!==f.content_sha256)throw conflict();attachments.push({filename:"CareGanga-Volunteer-"+f.kind.toLowerCase()+".pdf",content:bytes,contentType:"application/pdf"});}
   const after=await proof();if(!after?.row.recipient_matches||after.row.id!==first.row.id||JSON.stringify(after.files)!==JSON.stringify(first.files))throw conflict();
  }
  const row=first.row;
  return {memberNumber:row.source_snapshot.volunteerNumber,issueDate:row.issued_at??row.created_at,startsOn:row.source_snapshot.joinedOn,expiresOn:row.source_snapshot.layoutVersion?volunteerValidity(row.created_at):null,attachments};
 }
 async download(token:string,ref:string,kind:string="CARD"){
  if(!["CARD",...kinds].includes(kind))throw new NotFoundException("Official volunteer document unavailable.");
  const actor=await this.sessions.verifyVolunteerSession(token),id=uuid(ref);
  const current=async()=>{
   return this.run(async tx=>{
    const p=await this.actual(tx,actor.realmId,id);
    if(!p.object_version||!p.content_sha256||p.state!=="ISSUED")throw new NotFoundException("Official volunteer card was not issued.");
    const own=(await tx.query("SELECT 1 FROM volunteer WHERE root_realm_id=$1 AND id=$2 AND account_ref=$3",[actor.realmId,p.volunteer_id,actor.accountId])).rowCount;
    if(own)await this.identity.volunteerApplicant(tx,actor);else {if(actor.volunteerGuest)throw new NotFoundException("Official volunteer document unavailable.");await this.authorized(tx,actor);}
    await this.check(tx,p);
    if(kind==="CARD")return {object_key:p.object_key,object_version:p.object_version,content_sha256:p.content_sha256};
    const doc=(await tx.query<DocumentProof>("SELECT kind,object_key,object_version,content_sha256 FROM cg19_volunteer_pack_document WHERE root_realm_id=$1 AND card_id=$2 AND kind=$3",[actor.realmId,p.id,kind])).rows[0];
    if(!doc)throw new NotFoundException("Official volunteer document has not been generated.");return doc;
   });
  };
  const before=await current();
  const bytes=await this.objects.readVerifiedPrivateObject({objectKey:before.object_key,objectVersion:before.object_version!,maxBytes:10485760});
  if(hash(bytes)!==before.content_sha256)throw new ServiceUnavailableException("Original issued volunteer card bytes changed.");
  const after=await current();
  if(after.object_version!==before.object_version||after.content_sha256!==before.content_sha256)throw conflict();
  return bytes;
 }
 async downloadSide(token:string,ref:string,side:string){
  if(side!=="front"&&side!=="back")throw new NotFoundException("Volunteer card side unavailable.");
  // Every derived view is made only from the original authorized, integrity-checked PDF.
  const bytes=await this.download(token,ref,"CARD");
  const result=await selectVolunteerCardSide(bytes,side);
  // Recheck after processing, including current authorization and credential validity.
  const current=await this.download(token,ref,"CARD");if(hash(current)!==hash(bytes))throw conflict();
  return result;
 }
 async verify(code:string){
  if(!/^CGV-[A-F0-9]{24}$/.test(code))return {valid:false,status:"NOT_VALID"};
  key(); // An unavailable QR signing key is a service outage, not an invalid volunteer.
  const digest=hash(code);
  try{
   const valid=await this.run(async tx=>{
    const card=(await tx.query<Card>("SELECT * FROM cg19_volunteer_card WHERE qr_token_digest=$1 AND state='ISSUED' LIMIT 1",[digest])).rows[0];
    if(!card||makeToken(card.root_realm_id,card.id,card.source_digest)!==code)return false;
    await this.check(tx,card);
    return !!card.object_version&&!!card.content_sha256;
   });
   return valid?{valid:true,status:"ACTIVE"}:{valid:false,status:"NOT_VALID"};
  }catch(e){
   if(e instanceof ConflictException||e instanceof NotFoundException)return {valid:false,status:"NOT_VALID"};
   throw new ServiceUnavailableException("Current official volunteer verification is temporarily unavailable.");
  }
 }
}
