import {BadRequestException,ConflictException,Inject,Injectable,NotFoundException,HttpException,HttpStatus} from "@nestjs/common";
import {createHash} from "node:crypto";
import type {Pool,PoolClient} from "pg";
import {DATABASE} from "../../../core/infrastructure/database.module";
import type {VerifiedFoundationActor} from "../../cg-01-identity-access/public-api";
import {SessionService} from "../../cg-01-identity-access/application/session.service";
import {FoundationStructureIdentityFacade} from "../../cg-01-identity-access/application/foundation-structure-identity.facade";
import {BranchSourceFacade} from "../../cg-02-foundation-structure/application/branch-source.facade";
import {conflict,object,plain,uuid} from "../domain/tier-input";
import {prepareMembershipCheckout,readMembershipProvider,saveMembershipProvider} from "../../cg-09-finance-accounting/infrastructure/membership-razorpay";
import {parseApplicationDraft,parseDraftCancel,parseRegistrationContact,matchesRegistrationContact} from "../domain/member-application-input";
type Actor=VerifiedFoundationActor;
type Contact={name:string;mobile:string;email:string|null};
const hash=(x:unknown)=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const projection='m.id AS ref,m.application_ref AS "applicationNumber",m.version,m.status,m.display_name AS name,m.contact_mobile AS mobile,m.contact_email AS email,m.date_of_birth::text AS "dateOfBirth",m.gender,m.block_municipality AS "blockMunicipality",m.identity_proof_type AS "identityProofType",m.address_text AS address,m.city,m.pin_code AS "pinCode",m.state_ref AS "stateRef",s.display_name AS state,m.district_ref AS "districtRef",d.display_name AS district,m.branch_ref AS "branchRef",b.name AS branch,m.referral_input AS referral,m.consent_version AS "consentVersion",t.plan_code AS "planCode",v.version_no AS "offerRevision",v.name AS plan,m.accepted_fee_minor::text AS "feeMinor",m.currency,v.duration_unit AS "durationUnit",v.duration_count AS "durationCount",(t.version=v.version_no AND t.status=\'ACTIVE\' AND v.status=\'ACTIVE\' AND v.published_at<=now()) AS "currentOffer",EXISTS(SELECT 1 FROM finance_membership_collection fee WHERE fee.root_realm_id=m.root_realm_id AND fee.application_id=m.id) AS "feeRecorded",m.updated_at AS "updatedAt",review.case_number AS "reviewReference",review.status AS "reviewStatus",review.remarks AS "reviewRemarks"';
const joins=" FROM membership_application m JOIN membership_tier_version v ON v.root_realm_id=m.root_realm_id AND v.id=m.tier_version_id JOIN membership_tier t ON t.root_realm_id=v.root_realm_id AND t.id=v.tier_id JOIN geography_area s ON s.root_realm_id=m.root_realm_id AND s.id=m.state_ref JOIN geography_area d ON d.root_realm_id=m.root_realm_id AND d.id=m.district_ref LEFT JOIN branch b ON b.root_realm_id=m.root_realm_id AND b.id=m.branch_ref LEFT JOIN LATERAL(SELECT c.case_number,c.status,(SELECT d.safe_remarks FROM cg03_case_decision d WHERE d.realm_id=c.realm_id AND d.case_id=c.id ORDER BY d.accepted_case_revision DESC LIMIT 1) AS remarks FROM cg03_case c WHERE c.realm_id=m.root_realm_id AND c.case_kind=\'MEMBER_APPLICATION\' AND c.membership_application_id=m.id ORDER BY c.membership_application_version DESC LIMIT 1) review ON true";
@Injectable()
export class MembershipApplicationsService{
 constructor(@Inject(DATABASE)private readonly db:Pool,private readonly sessions:SessionService,private readonly identity:FoundationStructureIdentityFacade,private readonly branches:BranchSourceFacade){}
 private async run<T>(token:string,fn:(tx:PoolClient,a:Actor,contact:Contact)=>Promise<T>,read=false){
  const a=await this.sessions.verifyMembershipSession(token),tx=await this.db.connect();
  try{await tx.query(read?"BEGIN ISOLATION LEVEL REPEATABLE READ":"BEGIN");const contact=await this.identity.membershipApplicant(tx,a);const result=await fn(tx,a,contact);await tx.query("COMMIT");return result;}
  catch(e){try{await tx.query("ROLLBACK");}catch{}if(e&&typeof e==="object"&&"code" in e){if(e.code==="23505")throw new ConflictException({code:"CG04_APPLICATION_EXISTING",message:"An application or request already exists. Open your current application to continue."});if(["40001","40P01","55P03","23503","23514","P0001"].includes(String(e.code)))throw new ConflictException({code:"CG04_APPLICATION_CHANGED",message:"The application or selected plan changed. Refresh and review your current application."});}throw e;}finally{tx.release();}
 }
 private async self(tx:PoolClient,a:Actor,id:string,lock=false){
  const row=(await tx.query("SELECT "+projection+joins+" WHERE m.root_realm_id=$1 AND m.applicant_account_ref=$2 AND m.id=$3"+(lock?" FOR UPDATE OF m":""),[a.realmId,a.accountId,id])).rows[0];
  if(!row)throw new NotFoundException("Your membership application is not available.");return row;
 }
 private async lock(tx:PoolClient,a:Actor){await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",["CG04:APPLICATION:"+a.realmId+":"+a.accountId]);}
 private async replay(tx:PoolClient,a:Actor,key:string,digest:string,action:string,target:string|null){
  const cmd=(await tx.query<{actor_ref:string;application_id:string;payload_digest:string;action:string}>("SELECT actor_ref,application_id,payload_digest,action FROM membership_application_command WHERE root_realm_id=$1 AND request_key=$2",[a.realmId,key])).rows[0];if(!cmd)return null;
  if(cmd.actor_ref!==a.accountId||cmd.payload_digest!==digest||cmd.action!==action||target!==null&&cmd.application_id!==target)return conflict();
  return {record:await this.self(tx,a,cmd.application_id),replayed:true};
 }
 private async audit(tx:PoolClient,a:Actor,id:string,version:number,key:string,digest:string,action:string){await tx.query("INSERT INTO membership_application_command(root_realm_id,request_key,application_id,result_version,actor_ref,action,payload_digest) VALUES($1,$2,$3,$4,$5,$6,$7)",[a.realmId,key,id,version,a.accountId,action,digest]);}
 async options(token:string,raw:unknown){
  const q=object(raw,["stateRef"]),state=q.stateRef===undefined||q.stateRef===""?null:uuid(q.stateRef);
  return this.run(token,async(tx,a,contact)=>({contact,branches:await this.branches.membershipApplicantBranches(tx,a),states:await this.branches.projectGeographyOptions(tx,a,null),districts:state?await this.branches.projectGeographyOptions(tx,a,state):[]}),true);
 }
 async publicOptions(raw:unknown){
  const q=object(raw,["stateRef"]),state=q.stateRef===undefined||q.stateRef===""?null:uuid(q.stateRef);
  const result=await this.db.query<{value:string;label:string;level:string}>(`SELECT g.id AS value,g.display_name AS label,g.level FROM geography_area g JOIN access_realm r ON r.id=g.root_realm_id AND r.realm_key=\'FOUNDATION_ROOT\' WHERE g.status=\'ACTIVE\' AND (g.level=\'STATE\' OR (g.level=\'DISTRICT\' AND g.parent_area_id=$1 AND EXISTS(SELECT 1 FROM geography_area p WHERE p.root_realm_id=g.root_realm_id AND p.id=$1 AND p.level=\'STATE\' AND p.status=\'ACTIVE\'))) ORDER BY g.display_name,g.id LIMIT 400`,[state]);
  return {states:result.rows.filter(x=>x.level==="STATE").map(({value,label})=>({value,label})),districts:result.rows.filter(x=>x.level==="DISTRICT").map(({value,label})=>({value,label})),branches:[]};
 }
 async postalLookup(token:string,pin:unknown){
  if(typeof pin!=="string"||! /^[1-9][0-9]{5}$/.test(pin))throw new BadRequestException("Enter a valid six-digit PIN code.");
  await this.run(token,async()=>true,true);
  return this.lookupPostal(pin,()=>this.run(token,async(tx,a)=>this.branches.projectGeographyOptions(tx,a,null),true),state=>this.run(token,async(tx,a)=>this.branches.projectGeographyOptions(tx,a,state),true));
 }
 async publicPostalLookup(pin:unknown,remote:string){
  if(typeof pin!=="string"||! /^[1-9][0-9]{5}$/.test(pin))throw new BadRequestException("Enter a valid six-digit PIN code.");
  // Bound anonymous provider traffic using the existing database rate-limit ledger.
  const bucket=hash(["CG04:PUBLIC_POSTAL",remote]),count=await this.db.query<{attempt_count:number}>(`INSERT INTO auth_login_attempt(key_digest,window_started_at,attempt_count) VALUES($1,now(),1) ON CONFLICT(key_digest) DO UPDATE SET attempt_count=CASE WHEN auth_login_attempt.window_started_at<now()-interval '1 minute' THEN 1 ELSE LEAST(auth_login_attempt.attempt_count+1,2147483647) END,window_started_at=CASE WHEN auth_login_attempt.window_started_at<now()-interval '1 minute' THEN now() ELSE auth_login_attempt.window_started_at END RETURNING attempt_count`,[bucket]);
  if((count.rows[0]?.attempt_count??121)>120)return {matches:[],status:"UNAVAILABLE"};
  return this.lookupPostal(pin,async()=>(await this.publicOptions({})).states,async state=>(await this.publicOptions({stateRef:state})).districts);
 }
 private async lookupPostal(pin:string,loadStates:()=>Promise<{value:string;label:string}[]>,loadDistricts:(state:string)=>Promise<{value:string;label:string}[]>){
  let pairs:{state:string;district:string}[]=[];
  try{
   const response=await fetch("https://api.postalpincode.in/pincode/"+pin,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(5000)});
   if(!response.ok)return {matches:[],status:"UNAVAILABLE"};
   const raw:unknown=await response.json();
   if(!Array.isArray(raw)||raw.length!==1||raw[0]?.Status!=="Success"||!Array.isArray(raw[0]?.PostOffice)||raw[0].PostOffice.length>500)return {matches:[],status:"NO_MATCH"};
   const unique=new Map<string,{state:string;district:string}>();
   for(const x of raw[0].PostOffice){
    if(String(x?.Pincode??"")!==pin||typeof x.State!=="string"||typeof x.District!=="string"||x.State.length>100||x.District.length>100)continue;
    const state=x.State.trim(),district=x.District.trim();if(state&&district)unique.set(state.toLowerCase()+"|"+district.toLowerCase(),{state,district});
   }
   pairs=[...unique.values()];
   if(pairs.length>1)return {matches:[],status:"AMBIGUOUS"};
  }catch{return {matches:[],status:"UNAVAILABLE"};}
  try{
   const matches:{stateRef:string;districtRef:string;state:string;district:string}[]=[];
   const states=await loadStates();
   for(const pair of pairs){
    const candidates=states.filter(x=>x.label.trim().toLowerCase()===pair.state.toLowerCase());
    if(candidates.length!==1)continue;
    const state=candidates[0],districts=await loadDistricts(state.value);
    const ds=districts.filter(x=>x.label.trim().toLowerCase()===pair.district.toLowerCase());
    if(ds.length===1)matches.push({stateRef:state.value,districtRef:ds[0].value,state:state.label,district:ds[0].label});
   }
   return {matches,status:matches.length===1?"MATCH":matches.length>1?"AMBIGUOUS":"NO_MATCH"};
  }catch{return {matches:[],status:"UNAVAILABLE"};}
 }
 async list(token:string){
  return this.run(token,async(tx,a)=>({items:(await tx.query("SELECT "+projection+joins+" WHERE m.root_realm_id=$1 AND m.applicant_account_ref=$2 ORDER BY m.created_at DESC,m.id DESC LIMIT 20",[a.realmId,a.accountId])).rows}),true);
 }
 async detail(token:string,raw:unknown){const id=uuid(raw);return this.run(token,(tx,a)=>this.self(tx,a,id),true);}
 async startGuest(raw:unknown,remote:string){
  const body=object(raw,["contact","draft","sessionKey"]),contact=parseRegistrationContact(body.contact);
  parseApplicationDraft(body.draft,false);
  if(contact.name.length>160||typeof body.sessionKey!=="string"||!/^mg_[a-f0-9]{64}$/.test(body.sessionKey))throw new BadRequestException("Check the applicant details.");
  const token=body.sessionKey,digest=createHash("sha256").update(token).digest("hex");
  const key=hash(["CG04:GUEST_START",remote]);
  const limit=await this.db.query<{attempt_count:number}>(`INSERT INTO auth_login_attempt(key_digest,window_started_at,attempt_count) VALUES($1,now(),1)
   ON CONFLICT(key_digest) DO UPDATE SET attempt_count=CASE WHEN auth_login_attempt.window_started_at<now()-interval '1 hour' THEN 1 ELSE LEAST(auth_login_attempt.attempt_count+1,2147483647) END,
   window_started_at=CASE WHEN auth_login_attempt.window_started_at<now()-interval '1 hour' THEN now() ELSE auth_login_attempt.window_started_at END RETURNING attempt_count`,[key]);
  if((limit.rows[0]?.attempt_count??121)>120)throw new HttpException({code:"CG04_GUEST_LIMIT",message:"Too many application attempts. Please retry later."},HttpStatus.TOO_MANY_REQUESTS);
  const tx=await this.db.connect();
  try{
   await tx.query("BEGIN");
   await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",["CG04:GUEST:"+digest]);
   const previous=(await tx.query<{name:string;mobile:string;email:string;valid:boolean}>(`SELECT a.display_name AS name,a.contact_phone AS mobile,g.claimed_email AS email,(g.expires_at>now() AND g.revoked_at IS NULL AND a.status='ACTIVE' AND a.membership_guest) AS valid
    FROM membership_guest_session g JOIN account a ON a.id=g.account_id AND a.realm_id=g.root_realm_id WHERE g.token_digest=$1 FOR SHARE OF a,g`,[digest])).rows[0];
   if(previous){if(!previous.valid||!matchesRegistrationContact(contact,previous))throw new ConflictException("This private application session is no longer available.");}
   else{
    const root=(await tx.query<{id:string}>("SELECT id FROM access_realm WHERE realm_key='FOUNDATION_ROOT' FOR SHARE")).rows[0];if(!root)throw new ConflictException("Membership registration is unavailable.");
    // The submitted phone/email are claims, never login identifiers and never verified.
    const a=(await tx.query<{id:string}>("INSERT INTO account(realm_id,display_name,contact_phone,status,membership_guest) VALUES($1,$2,$3,'ACTIVE',true) RETURNING id",[root.id,contact.name,contact.mobile])).rows[0];
    await tx.query("INSERT INTO membership_guest_session(root_realm_id,account_id,token_digest,claimed_email) VALUES($1,$2,$3,$4)",[root.id,a.id,digest,contact.email]);
   }
   await tx.query("COMMIT");
  }catch(e){await tx.query("ROLLBACK").catch(()=>{});throw e;}finally{tx.release();}
  return this.save("Bearer "+token,body.draft,undefined,contact);
 }
 async guestStatus(token:string){const a=await this.sessions.verifyMembershipSession(token);if(!a.membershipGuest)throw new BadRequestException("This is not a guest application session.");return {guest:true};}
 async endGuest(token:string){const a=await this.sessions.verifyMembershipSession(token);if(!a.membershipGuest)throw new BadRequestException("This is not a guest application session.");await this.db.query("UPDATE membership_guest_session SET revoked_at=now() WHERE id=$1 AND account_id=$2 AND revoked_at IS NULL",[a.activeSessionId,a.accountId]);return {signedOut:true};}
 async registerDraft(token:string,raw:unknown){const body=object(raw,["contact","draft"]);return this.save(token,body.draft,undefined,parseRegistrationContact(body.contact));}
 async save(token:string,raw:unknown,target?:string,expectedContact?:ReturnType<typeof parseRegistrationContact>){
  const id=target===undefined?null:uuid(target),d=parseApplicationDraft(raw,id!==null),kind=id?"EDIT":"CREATE",digest=hash([id,d]);
  return this.run(token,async(tx,a,contact)=>{
   if(expectedContact&&!matchesRegistrationContact(expectedContact,contact))throw new ConflictException({code:"CG04_REGISTRATION_CONTACT_CHANGED",message:"Your verified account contact changed. Sign in to the correct account before continuing."});
   await this.lock(tx,a);const prior=await this.replay(tx,a,d.key,digest,kind,id);if(prior)return prior;
   if(id){const old=await this.self(tx,a,id,true);if(old.version!==d.expected||!["DRAFT","RETURNED"].includes(old.status))return conflict();
    if(old.identityProofType&&d.identityProofType&&old.identityProofType!==d.identityProofType&&(await tx.query("SELECT 1 FROM cg19_membership_private_file WHERE realm_id=$1 AND application_id=$2 AND classification IN(\'MEMBER_IDENTITY_PROOF\',\'MEMBER_IDENTITY_BACK\') AND revoked_at IS NULL LIMIT 1",[a.realmId,id])).rowCount)throw new ConflictException({code:"CG04_PROOF_TYPE_CHANGED",message:"Remove the previous identity proof files before changing their document type."});}
   const offer=(await tx.query<{id:string;fee_minor:string;currency:string}>(`SELECT v.id,v.fee_minor::text,v.currency FROM membership_tier_version v JOIN membership_tier t ON t.root_realm_id=v.root_realm_id AND t.id=v.tier_id 
    WHERE t.root_realm_id=$1 AND t.plan_code=$2 AND v.version_no=$3 AND ((t.version=v.version_no AND t.status='ACTIVE' AND v.status='ACTIVE' AND v.published_at<=now()) OR EXISTS(SELECT 1 FROM membership_application app JOIN finance_membership_collection m ON m.root_realm_id=app.root_realm_id AND m.application_id=app.id WHERE app.root_realm_id=t.root_realm_id AND app.id=$4 AND app.applicant_account_ref=$5 AND app.tier_version_id=v.id AND m.amount_minor=app.accepted_fee_minor AND m.branch_id IS NOT DISTINCT FROM app.branch_ref)) FOR SHARE OF t`,[a.realmId,d.planCode,d.offerRevision,id,a.accountId])).rows[0];
   if(!offer)throw new ConflictException({code:"CG04_OFFER_CHANGED",message:"This membership plan or price changed. Choose the current plan and confirm the new details."});
   await this.branches.membershipApplicantBranch(tx,a,d.branch);await this.branches.projectGeography(tx,a,d.state,d.district);
   plain(contact.name,2,200,"account name");const name=contact.name;
   const values=[d.branch,offer.id,offer.fee_minor,offer.currency,name,contact.mobile,contact.email,d.address,d.city,d.pin,d.state,d.district,d.referral,d.consentVersion,d.dateOfBirth??null,d.gender??null,d.blockMunicipality??null,d.identityProofType??null];
   let result:{id:string;version:number};
   if(id){result=(await tx.query<{id:string;version:number}>(`UPDATE membership_application SET branch_ref=$4,tier_version_id=$5,accepted_fee_minor=$6,currency=$7,display_name=$8,contact_mobile=$9,contact_email=$10,address_text=$11,city=$12,pin_code=$13,state_ref=$14,district_ref=$15,referral_input=$16,consent_version=$17,date_of_birth=COALESCE($18::date,date_of_birth),gender=COALESCE($19,gender),block_municipality=COALESCE($20,block_municipality),identity_proof_type=COALESCE($21,identity_proof_type),consented_at=now(),status=\'DRAFT\',submitted_at=NULL,submitted_digest=NULL,version=version+1,updated_at=now()
    WHERE root_realm_id=$1 AND applicant_account_ref=$2 AND id=$3 AND status IN('DRAFT','RETURNED') AND version=$22 RETURNING id,version`,[a.realmId,a.accountId,id,...values,d.expected])).rows[0];}
   else{result=(await tx.query<{id:string;version:number}>(`INSERT INTO membership_application(root_realm_id,applicant_account_ref,branch_ref,tier_version_id,accepted_fee_minor,currency,display_name,contact_mobile,contact_email,address_text,city,pin_code,state_ref,district_ref,referral_input,consent_version,date_of_birth,gender,block_municipality,identity_proof_type,status,version) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,'DRAFT',1) RETURNING id,version`,[a.realmId,a.accountId,...values])).rows[0];}
   if(!result)return conflict();await this.audit(tx,a,result.id,result.version,d.key,digest,kind);return {record:await this.self(tx,a,result.id),replayed:false};
  });
 }
 async checkout(token:string,ref:string,create:boolean,kind:"LINK"|"ORDER"="LINK"){
  const id=uuid(ref);
  const reserved=await this.run(token,async(tx,a)=>{
   const row=await this.self(tx,a,id,true);
   return {realm:a.realmId,...await prepareMembershipCheckout(tx,a.realmId,a.accountId,{id,version:row.version,status:row.status,fee:row.feeMinor,digest:(await tx.query<{submitted_digest:string|null}>("SELECT submitted_digest FROM membership_application WHERE root_realm_id=$1 AND id=$2",[a.realmId,id])).rows[0]?.submitted_digest??null},create,kind)};
  });
  if(!reserved.attempt||!reserved.merchant)return reserved.result;
  const result=await readMembershipProvider(reserved.attempt,reserved.merchant,reserved.fresh);
  return this.run(token,async(tx,a)=>{const row=await this.self(tx,a,id,true);if(a.realmId!==reserved.realm||row.version!==reserved.attempt!.application_version||row.status!=="SUBMITTED")return {available:false,status:"UNKNOWN",checkoutUrl:null,paymentReference:null};return saveMembershipProvider(tx,a.realmId,a.accountId,id,reserved.attempt!,result,true);});
 }
 async cancel(token:string,ref:string,raw:unknown){
  const id=uuid(ref),d=parseDraftCancel(raw),digest=hash([id,d]);return this.run(token,async(tx,a)=>{await this.lock(tx,a);const prior=await this.replay(tx,a,d.key,digest,"CANCEL",id);if(prior)return prior;
   const old=await this.self(tx,a,id,true);if(old.version!==d.expected||old.status!=="DRAFT")return conflict();
   const v=(await tx.query<{version:number}>("UPDATE membership_application SET status='CANCELLED',version=version+1,updated_at=now() WHERE root_realm_id=$1 AND applicant_account_ref=$2 AND id=$3 AND version=$4 AND status IN('DRAFT','RETURNED') RETURNING version",[a.realmId,a.accountId,id,d.expected])).rows[0];if(!v)return conflict();await this.audit(tx,a,id,v.version,d.key,digest,"CANCEL");return {record:await this.self(tx,a,id),replayed:false};});
 }
}
