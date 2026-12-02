import {ConflictException,ForbiddenException,Inject,Injectable,NotFoundException,ServiceUnavailableException} from "@nestjs/common";
import {randomBytes,randomUUID} from "node:crypto";
import type {Pool,PoolClient} from "pg";
import {DATABASE} from "../../../core/infrastructure/database.module";
import {SessionService} from "../../cg-01-identity-access/application/session.service";
import {FoundationStructureIdentityFacade} from "../../cg-01-identity-access/application/foundation-structure-identity.facade";
import {RecoveryDelivery} from "../../cg-01-identity-access/infrastructure/recovery-delivery";
import {hashPassword} from "../../cg-01-identity-access/domain/secret-crypto";
import {BranchSourceFacade} from "../../cg-02-foundation-structure/application/branch-source.facade";
import {assertPortalLoginApproval,parsePortalLoginCommand} from "../domain/portal-login-policy";
import {uuid} from "../domain/tier-input";

type Kind="MEMBER"|"VOLUNTEER";
type Delivery="ACCEPTED"|"UNKNOWN"|"UNAVAILABLE"|"SKIPPED";
type Source={id:string;case_status:string;application_status:string;application_id:string;case_version:number;app_version:number;
 case_digest:string|null;app_digest:string|null;branch_ref:string|null;name:string;email:string|null;mobile:string;
 account_status:string;account_revision:number;membership_guest:boolean;volunteer_guest:boolean;normalized_email:string|null;
 normalized_mobile:string|null;contact_phone:string|null;role_name:string|null;credential:boolean;approved:boolean;completed:boolean;whatsapp_consent:boolean};
const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const mobilePattern=/^\+91[6-9]\d{9}$/;
const env=(key:string)=>process.env[key]?.trim()??"";
const changed=()=>new ConflictException("The login account or approval changed. Refresh and try again.");
const community="careganga community applicant";

/** Manage only the original applicant principal. Never link by an unverified matching phone/email,
 * overwrite an existing password, change a staff role, or bypass the payment/approval owners. */
@Injectable()
export class PortalLoginService{
 constructor(@Inject(DATABASE)private readonly db:Pool,private readonly sessions:SessionService,
  private readonly identity:FoundationStructureIdentityFacade,private readonly branches:BranchSourceFacade,
  private readonly smtp:RecoveryDelivery){}
 private permission(kind:Kind){return kind==="MEMBER"?"membership.applications.review":"volunteers.applications.review";}
 private async source(tx:PoolClient,realm:string,ref:string,kind:Kind,lock:boolean):Promise<Source>{
  const app=kind==="MEMBER"?"membership_application":"volunteer_application";
  const effect=kind==="MEMBER"?"membership_application_effect":"volunteer_approval_effect";
  const prefix=kind==="MEMBER"?"membership":"volunteer";
  const caseKind=kind==="MEMBER"?"MEMBER_APPLICATION":"VOLUNTEER_APPLICATION";
  const row=(await tx.query<Source>(`
   SELECT a.id,c.status AS case_status,p.status AS application_status,p.id AS application_id,
    c.${prefix}_application_version AS case_version,p.version AS app_version,
    c.${prefix}_review_digest AS case_digest,p.submitted_digest AS app_digest,p.branch_ref,
    a.display_name AS name,p.contact_email AS email,p.contact_mobile AS mobile,a.status AS account_status,
    a.revision AS account_revision,a.membership_guest,a.volunteer_guest,a.normalized_email,a.normalized_mobile,a.contact_phone,
    (SELECT r.normalized_name FROM account_role ar JOIN role r ON r.id=ar.role_id AND r.realm_id=ar.realm_id
      WHERE ar.account_id=a.id AND ar.realm_id=a.realm_id AND ar.revoked_at IS NULL AND r.active) AS role_name,
    EXISTS(SELECT 1 FROM identity_credential k WHERE k.account_id=a.id) AS credential,
    EXISTS(SELECT 1 FROM cg03_case_decision d WHERE d.realm_id=c.realm_id AND d.case_id=c.id
      AND d.action='APPROVE' AND d.step_ordinal=1 AND d.actor_id<>a.id AND d.fresh_password_verified_at IS NOT NULL
      AND d.accepted_case_revision=CASE WHEN c.status='OWNER_COMPLETED' THEN c.revision-1 ELSE c.revision END) AS approved,
    EXISTS(SELECT 1 FROM ${effect} e WHERE e.root_realm_id=p.root_realm_id AND e.application_id=p.id AND e.case_id=c.id) AS completed,
    COALESCE((SELECT n.whatsapp_opt_in FROM cg19_application_notification n WHERE n.realm_id=c.realm_id AND n.case_id=c.id
      AND n.event='SUBMITTED' AND n.channel='EMAIL'),false) AS whatsapp_consent
   FROM cg03_case c JOIN ${app} p ON p.root_realm_id=c.realm_id AND p.id=c.${prefix}_application_id
   JOIN account a ON a.realm_id=p.root_realm_id AND a.id=p.applicant_account_ref AND c.proposer_id=a.id
   WHERE c.realm_id=$1 AND c.id=$2 AND c.case_kind=$3
    AND NOT EXISTS(SELECT 1 FROM cg03_case later WHERE later.realm_id=c.realm_id AND later.case_kind=c.case_kind
      AND later.${prefix}_application_id=p.id AND later.${prefix}_application_version>c.${prefix}_application_version)
   ${lock?"FOR UPDATE OF c,p,a":"FOR SHARE OF c,p,a"}`,[realm,ref,caseKind])).rows[0];
  if(!row)throw new NotFoundException("Application not available.");
  return row;
 }
 private enabled(s:Source){return s.account_status==="ACTIVE"&&s.credential&&Boolean(s.role_name);}
 private async manage(token:string,ref:string,kind:Kind,raw?:unknown){
  const id=uuid(ref),command=raw===undefined?null:parsePortalLoginCommand(raw);
  const actor=await this.sessions.requireAction(token,this.permission(kind));
  await this.sessions.requireAction(token,"approvals.review");
  const tx=await this.db.connect();
  let notice:{source:Source;password:string|null}|null=null;
  let result:{enabled:boolean;changed:boolean;canManage:boolean};
  try{
   await tx.query("BEGIN");await tx.query("SET LOCAL lock_timeout='3s'");
   await this.identity.assertCurrent(tx,actor,this.permission(kind));
   await this.identity.assertCurrent(tx,actor,"approvals.review");
   const s=await this.source(tx,actor.realmId,id,kind,Boolean(command));
   const scope=await this.branches.projectBranchScope(tx,actor);
   if(!scope.all){
    const allowed=new Set(scope.branches.map(b=>b.value));
    const memberBranches=(await tx.query<{branch_ref:string|null}>("SELECT branch_ref FROM member WHERE root_realm_id=$1 AND account_ref=$2 FOR SHARE",[actor.realmId,s.id])).rows;
    const volunteerBranches=(await tx.query<{branch_ref:string|null}>("SELECT branch_ref FROM volunteer WHERE root_realm_id=$1 AND account_ref=$2 FOR SHARE",[actor.realmId,s.id])).rows;
    // Login is account-wide: do not let a branch reviewer suspend an identity
    // whose other enrollment is outside their scope. Completed cases use the
    // current enrollment's branch, rather than the original application branch.
    const current=kind==="MEMBER"?memberBranches:volunteerBranches;
    const scopes=[...memberBranches,...volunteerBranches];
    if(s.case_status!=="OWNER_COMPLETED"||!current.length)scopes.push({branch_ref:s.branch_ref});
    if(scopes.some(b=>!b.branch_ref||!allowed.has(b.branch_ref)))throw new ForbiddenException("This application or another enrollment is outside your branch scope.");
   }
   const guest=s.membership_guest||s.volunteer_guest;
   const prior=(await tx.query<{revision:string}>(`SELECT safe_context->>'revision' AS revision FROM access_audit
      WHERE realm_id=$1 AND target_account_id=$2 AND action_key='identity.community.portal.disable' AND outcome='SUCCESS'
      ORDER BY occurred_at DESC,id DESC LIMIT 1`,[actor.realmId,s.id])).rows[0];
   const suspendedByPortal=s.account_status==="SUSPENDED"&&prior?.revision===String(s.account_revision);
   const approval=s.approved&&((s.case_status==="PENDING_OWNER"&&s.application_status==="SUBMITTED"&&s.case_version===s.app_version&&s.case_digest===s.app_digest&&!!s.app_digest)
     ||(s.case_status==="OWNER_COMPLETED"&&s.application_status==="APPROVED"&&s.completed&&s.case_digest===s.app_digest&&s.app_version===s.case_version+1));
   const compatible=guest&&!s.credential&&!s.role_name&&s.account_status==="ACTIVE"
     ||!guest&&s.credential&&s.role_name===community&&(s.account_status==="ACTIVE"||suspendedByPortal);
   // Do not invalidate an in-flight guest membership checkout. The existing approved
   // source check includes verified fee, current approval and required evidence.
   let paymentReady=true;
   if(approval&&guest&&kind==="MEMBER"&&s.case_status==="PENDING_OWNER"){
    paymentReady=Boolean((await tx.query<{ready:boolean}>("SELECT cg04_member_approved_source($1,$2) AS ready",[actor.realmId,s.application_id])).rows[0]?.ready);
   }
   const canManage=approval&&compatible&&paymentReady&&s.id!==actor.accountId;
   result={enabled:this.enabled(s),changed:false,canManage};
   if(command){
    assertPortalLoginApproval(s.case_status,s.application_status);
    if(!approval)throw changed();
    if(!compatible||s.id===actor.accountId)throw new ConflictException("This identity cannot be managed from the applicant login column.");
    if(command.enabled&&!paymentReady)throw new ConflictException("Complete membership payment verification before enabling portal login.");
    if(command.enabled!==result.enabled){
     let revision:number;
     let password:string|null=null;
     if(command.enabled&&guest){
      if(!s.email||!emailPattern.test(s.email)||!mobilePattern.test(s.mobile)||s.contact_phone!==s.mobile)
       throw new ConflictException("A valid original applicant email and mobile are required.");
      if((await tx.query("SELECT 1 FROM account WHERE id<>$1 AND (normalized_mobile=$2 OR normalized_email=$3) LIMIT 1",[s.id,s.mobile.slice(3),s.email.toLowerCase()])).rowCount)
       throw new ConflictException("The applicant contact already belongs to another login. Resolve the identity through account management.");
      const role=(await tx.query<{id:string}>(`SELECT r.id FROM role r WHERE r.realm_id=$1 AND r.normalized_name=$2 AND r.active AND NOT r.is_protected
        AND NOT EXISTS(SELECT 1 FROM role_grant g WHERE g.role_id=r.id) FOR SHARE OF r`,[actor.realmId,community])).rows[0];
      if(!role)throw new ServiceUnavailableException("Community login is not configured.");
      if(!this.smtp.isConfigured()&&!(s.whatsapp_consent&&env("CG19_APPLICATION_WHATSAPP_ENABLED")==="1"&&env("CG19_AISENSY_API_KEY")&&env("CG19_AISENSY_"+kind+"_LOGIN_ENABLED_CAMPAIGN")))
       throw new ServiceUnavailableException("Configure credential delivery before enabling a new login.");
      password=randomBytes(24).toString("base64url");
      const hash=await hashPassword(password);
      revision=(await tx.query<{revision:number}>(`UPDATE account SET membership_guest=false,volunteer_guest=false,normalized_mobile=$2,
       normalized_email=$3,revision=revision+1,access_version=access_version+1,updated_at=now() WHERE id=$1 RETURNING revision`,[s.id,s.mobile.slice(3),s.email.toLowerCase()])).rows[0].revision;
      await tx.query("INSERT INTO identity_credential(account_id,password_hash) VALUES($1,$2)",[s.id,hash]);
      await tx.query("INSERT INTO account_role(account_id,role_id,realm_id,assigned_by) VALUES($1,$2,$3,$4)",[s.id,role.id,actor.realmId,actor.accountId]);
      await tx.query("UPDATE membership_guest_session SET revoked_at=now() WHERE account_id=$1 AND revoked_at IS NULL",[s.id]);
      await tx.query("UPDATE volunteer_guest_session SET revoked_at=now() WHERE account_id=$1 AND revoked_at IS NULL",[s.id]);
     }else{
      revision=(await tx.query<{revision:number}>(`UPDATE account SET status=$2,revision=revision+1,access_version=access_version+1,
       updated_at=now() WHERE id=$1 RETURNING revision`,[s.id,command.enabled?"ACTIVE":"SUSPENDED"])).rows[0].revision;
     }
     await tx.query("UPDATE auth_session SET revoked_at=now() WHERE account_id=$1 AND revoked_at IS NULL",[s.id]);
     await tx.query("UPDATE auth_challenge SET consumed_at=now() WHERE account_id=$1 AND consumed_at IS NULL",[s.id]);
     await tx.query(`INSERT INTO access_audit(realm_id,actor_account_id,target_account_id,action_key,outcome,safe_context,correlation_ref)
      VALUES($1,$2,$3,$4,'SUCCESS',$5::jsonb,$6)`,[actor.realmId,actor.accountId,s.id,command.enabled?"identity.community.portal.enable":"identity.community.portal.disable",JSON.stringify({revision,kind,caseRef:id,newCredential:Boolean(password)}),randomUUID()]);
     result={enabled:command.enabled,changed:true,canManage:true};
     if(command.enabled)notice={source:s,password};
    }
   }
   await tx.query("COMMIT");
  }catch(e){try{await tx.query("ROLLBACK");}catch{}
   if(e&&typeof e==="object"&&"code" in e&&["23505","23503","23514","40001","40P01","55P03","P0001"].includes(String(e.code)))throw changed();
   throw e;
  }finally{tx.release();}
  if(!notice)return result;
  // No password in API responses, audit entries, database outbox or application logs.
  // Provider acceptance is not proof of recipient delivery. Failed sends can be
  // recovered through the existing Forgot Password flow without resetting other users.
  const s=notice.source,password=notice.password;
  const username=password?s.mobile.slice(3):s.normalized_email??s.normalized_mobile??s.mobile.slice(3);
  const email=password?s.email:s.normalized_email;
  const mobile=password?s.mobile:s.contact_phone;
  const [emailDelivery,whatsappDelivery]=await Promise.all([
   (async():Promise<Delivery>=>{
    if(!email||!emailPattern.test(email))return "SKIPPED";
    const message="Your CareGanga portal login is enabled. Username: "+username+
      (password?"\\nPassword: "+password+"\\nChange this initial password using the password change or Forgot Password flow.":"\\nUse your existing password, or select Forgot Password to reset it.");
    const state=await this.smtp.send(email,"CareGanga portal login enabled",message.replaceAll("\\n","\n"));
    return state==="PROVIDER_ACCEPTED"?"ACCEPTED":state;
   })().catch(()=>"UNKNOWN" as const),
   (async():Promise<Delivery>=>{
    if(!s.whatsapp_consent||!mobile||mobile!==s.mobile||!mobilePattern.test(mobile))return "SKIPPED";
    const campaign=env("CG19_AISENSY_"+kind+"_LOGIN_ENABLED_CAMPAIGN");
    if(env("CG19_APPLICATION_WHATSAPP_ENABLED")!=="1"||!campaign||!env("CG19_AISENSY_API_KEY"))return "UNAVAILABLE";
    try{
     const response=await fetch("https://backend.aisensy.com/campaign/t1/api/v2",{method:"POST",signal:AbortSignal.timeout(12000),
      headers:{"Content-Type":"application/json"},body:JSON.stringify({apiKey:env("CG19_AISENSY_API_KEY"),campaignName:campaign,
       destination:mobile,userName:s.name,source:"CareGanga portal",templateParams:[username,password??"Use your existing password or Forgot Password"]})});
     if(!response.ok)return response.status>=500||response.status===429?"UNKNOWN":"UNAVAILABLE";
     const body=await response.json().catch(()=>null) as {success?:boolean;status?:string;messageId?:string;submitted_message_id?:string}|null;
     return body&&body.success!==false&&!["failed","error"].includes(String(body.status).toLowerCase())&&(body.success===true||Boolean(body.messageId||body.submitted_message_id))?"ACCEPTED":"UNKNOWN";
    }catch{return "UNKNOWN";}
   })()
  ]);
  // Record safe delivery results without pretending they were delivered.
  await this.db.query(`INSERT INTO access_audit(realm_id,actor_account_id,target_account_id,action_key,outcome,safe_context,correlation_ref)
   VALUES($1,$2,$3,'identity.community.portal.delivery',$4,$5::jsonb,$6)`,[actor.realmId,actor.accountId,s.id,emailDelivery==="ACCEPTED"&&whatsappDelivery==="ACCEPTED"?"SUCCESS":"PENDING",JSON.stringify({kind,caseRef:id,email:emailDelivery,whatsapp:whatsappDelivery}),randomUUID()]).catch(()=>{});
  return {...result,emailDelivery,whatsappDelivery};
 }
 status(token:string,ref:string,kind:Kind){return this.manage(token,ref,kind);}
 update(token:string,ref:string,kind:Kind,raw:unknown){return this.manage(token,ref,kind,parsePortalLoginCommand(raw));}
}
