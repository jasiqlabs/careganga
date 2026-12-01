import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { createHash, createHmac } from "node:crypto";
import { hashPassword } from "../domain/secret-crypto";
import type { Pool, PoolClient } from "pg";
import { DATABASE } from "../../../core/infrastructure/database.module";
import { SessionService } from "./session.service";
import type { VerifiedFoundationActor } from "../public-api";

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const digest=(value:string)=>createHash("sha256").update(value).digest("hex");
const conflict=(code:string)=>new ConflictException({code});
const checkRef=(value:unknown):string=>{
  if(typeof value!=="string"||!UUID.test(value))throw new BadRequestException("Check the selected account or role");
  return value;
};
const checkRevision=(value:unknown):number=>{
  if(!Number.isSafeInteger(value)||Number(value)<1||Number(value)>2147483647)
    throw new BadRequestException("Refresh the account before saving");
  return Number(value);
};
type AccountRow={
  id:string;realm_id:string;display_name:string;normalized_email:string|null;contact_phone:string|null;status:string;
  revision:number;access_version:string;role_id:string|null;role_name:string|null;
  assigned_at:Date|null;delivery_status:string|null;is_protected:boolean|null;
};
type CommandResult={accountRef:string;revision:number;status:string;message:string};
type AccountChange={requestKey:string;expectedRevision:number};
@Injectable()
export class AccountsService {
  constructor(@Inject(DATABASE) private readonly db:Pool,
    private readonly sessions:SessionService){}

  private async actor(bearer:string,permission:string){
    return this.sessions.requireAction(bearer,permission);
  }
  async list(bearer:string,query:{search?:string;status?:string;roleRef?:string;accountRef?:string;offset?:number;limit?:number}={}){
    const actor=await this.actor(bearer,"accounts.view");
    if(query.search!==undefined&&typeof query.search!=="string"||
       query.status!==undefined&&typeof query.status!=="string"||
       query.roleRef!==undefined&&typeof query.roleRef!=="string")
      throw new BadRequestException("Check the account search filters");
    const search=(query.search??"").trim().toLowerCase();
    const status=query.status??"all",roleRef=query.roleRef??"",accountRef=query.accountRef??"";
    if(typeof accountRef!=="string"||(accountRef!==""&&!UUID.test(accountRef)))throw new BadRequestException("Choose a valid staff account");
    const offset=query.offset??0,limit=query.limit??20;
    if(search.length>80||!["all","ACTIVE","SUSPENDED","DEACTIVATED"].includes(status)
       ||(roleRef!==""&&!UUID.test(roleRef))||!Number.isInteger(offset)||offset<0||offset>10000
       ||!Number.isInteger(limit)||limit<1||limit>50)throw new BadRequestException();
    // Escape LIKE wildcards: user searches must not bypass bounded data projections.
    const term=search?"%"+search.replace(/[\\%_]/g,"\\$&")+"%":"";
    const conditions=String.raw`a.realm_id=$1 AND ($2='' OR lower(a.display_name) LIKE $2 OR a.normalized_email LIKE $2 OR a.normalized_mobile LIKE $2)
      AND ($3='all' OR a.status=$3)
      AND ($5::uuid IS NULL OR a.id=$5::uuid)
      AND ($4::uuid IS NULL OR EXISTS(SELECT 1 FROM account_role xr
         WHERE xr.account_id=a.id AND xr.realm_id=a.realm_id AND xr.role_id=$4::uuid AND xr.revoked_at IS NULL))`;
    const params=[actor.realmId,term,status,roleRef||null,accountRef||null];
    const records=await this.db.query<{
      id:string;display_name:string;normalized_email:string|null;contact_phone:string|null;status:string;revision:number;
      role_id:string|null;role_name:string|null;is_protected:boolean|null;assigned_at:Date|null;created_at:Date;
    }>(String.raw`
      SELECT a.id,a.display_name,a.normalized_email,a.contact_phone,a.status,a.revision,
        ar.role_id,r.name AS role_name,r.is_protected,ar.assigned_at,a.created_at
       FROM account a
      LEFT JOIN LATERAL(
        SELECT role_id,assigned_at FROM account_role
        WHERE account_id=a.id AND realm_id=a.realm_id AND revoked_at IS NULL
        LIMIT 1) ar ON true
      LEFT JOIN role r ON r.id=ar.role_id AND r.realm_id=a.realm_id
      WHERE ${conditions}
      ORDER BY a.display_name,a.id LIMIT $6 OFFSET $7`,[...params,limit,offset]);
    const count=await this.db.query<{n:string}>(String.raw`
      SELECT count(*)::text AS n FROM account a WHERE ${conditions} `,params);
    const summary=await this.db.query<{total:string;active:string;suspended:string;deactivated:string;assigned:string;new_this_month:string}>(String.raw`
      SELECT count(*)::text total,
       count(*) FILTER(WHERE status='ACTIVE')::text active,
       count(*) FILTER(WHERE status='SUSPENDED')::text suspended,
       count(*) FILTER(WHERE status='DEACTIVATED')::text deactivated,
       count(*) FILTER(WHERE created_at>= (date_trunc('month',now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata')
         AND created_at< ((date_trunc('month',now() AT TIME ZONE 'Asia/Kolkata')+interval '1 month') AT TIME ZONE 'Asia/Kolkata'))::text new_this_month,
       (SELECT count(*)::text FROM account_role ar WHERE ar.realm_id=$1 AND ar.revoked_at IS NULL) assigned
      FROM account WHERE realm_id=$1`,[actor.realmId]);
    // Read-only assigned-role choices are separate from mutation role selectors.
    const roleChoices=await this.db.query<{id:string;name:string}>(`SELECT r.id,r.name FROM role r WHERE r.realm_id=$1
      AND EXISTS(SELECT 1 FROM account_role ar JOIN account a ON a.id=ar.account_id AND a.realm_id=ar.realm_id
        WHERE ar.realm_id=r.realm_id AND ar.role_id=r.id AND ar.revoked_at IS NULL)
      ORDER BY r.name,r.id LIMIT 201`,[actor.realmId]);
    const m=summary.rows[0];
    return {filterRoles:roleChoices.rows.slice(0,200).map(x=>({value:x.id,label:x.name})),filterRolesTruncated:roleChoices.rows.length>200,accounts:records.rows.map(r=>({
      accountRef:r.id,displayName:r.display_name,email:r.normalized_email,phone:r.contact_phone,
      status:r.status,revision:Number(r.revision),
      roleRef:r.role_id,roleName:r.role_name,roleProtected:Boolean(r.is_protected),assignedAt:r.assigned_at?.toISOString()??null,createdAt:r.created_at.toISOString()
    })),total:Number(count.rows[0].n),offset,limit,summary:{
      total:Number(m.total),active:Number(m.active),
      suspended:Number(m.suspended),deactivated:Number(m.deactivated),assigned:Number(m.assigned),newThisMonth:Number(m.new_this_month)
    }};
  }
  async options(bearer:string,search=""){
    let actor:VerifiedFoundationActor;
    try{actor=await this.actor(bearer,"accounts.select");}
    catch(e){if(!(e instanceof ForbiddenException))throw e;actor=await this.actor(bearer,"roles.assign");}
    if(typeof search!=="string"||search.length>80)throw new BadRequestException();
    const term=search.trim().toLowerCase().replace(/[\\%_]/g,"\\$&");
    const result=await this.db.query<{id:string;display_name:string}>(String.raw`
      SELECT a.id,a.display_name FROM account a WHERE a.realm_id=$1 AND a.status='ACTIVE'
      AND NOT EXISTS(SELECT 1 FROM account_role ar JOIN role r ON r.id=ar.role_id
        WHERE ar.account_id=a.id AND ar.revoked_at IS NULL AND r.is_protected)
      AND ($2='' OR lower(a.display_name) LIKE $2)
      ORDER BY a.display_name,a.id LIMIT 30`,
      [actor.realmId,term?"%"+term+"%":""]);
    return {options:result.rows.map(x=>({value:x.id,label:x.display_name,context:"Foundation"}))};
  }

  private async authorize(client:PoolClient,actor:VerifiedFoundationActor,permission:string){
    const current=await client.query<{protected_role:boolean;has_grant:boolean}>(String.raw`
      SELECT r.is_protected AS protected_role,
        EXISTS(SELECT 1 FROM role_grant g WHERE g.role_id=r.id AND g.capability_key=$4) AS has_grant
      FROM auth_session s
      JOIN account a ON a.id=s.account_id AND a.status='ACTIVE'
        AND a.access_version=s.account_access_version AND a.realm_id=$3
      JOIN account_role ar ON ar.account_id=a.id AND ar.realm_id=a.realm_id AND ar.revoked_at IS NULL
      JOIN role r ON r.id=ar.role_id AND r.active
        AND cg01_role_area_ready(ar.realm_id,ar.account_id,r.area_level)
      LEFT JOIN auth_security_policy policy ON policy.access_realm_id=a.realm_id
      WHERE s.id=$1 AND a.id=$2 AND s.revoked_at IS NULL AND s.expires_at>now()
        AND s.issued_at>now()-make_interval(secs=>COALESCE(policy.max_session_age_seconds,28800))
        AND s.last_seen_at>now()-make_interval(secs=>COALESCE(policy.idle_timeout_seconds,1800))
        AND s.password_authenticated_at IS NOT NULL
      FOR SHARE OF s,a,ar,r`,[actor.activeSessionId,actor.accountId,actor.realmId,permission]);
    if(!current.rowCount||(!current.rows[0].protected_role&&!current.rows[0].has_grant))
      throw new ForbiddenException("Access is no longer available");
  }

  private async command(client:PoolClient,actor:VerifiedFoundationActor,action:"CREATE"|"ASSIGN"|"REVOKE"|"STATUS",
      requestKey:string,payload:unknown):Promise<{id:string|null;replay:CommandResult|null}>{
    const requestHash=digest(JSON.stringify(payload));
    const r=await client.query<{id:string}>(String.raw`
      INSERT INTO account_command(realm_id,actor_account_id,action,request_key,request_digest)
      VALUES($1,$2,$3,$4,$5)
      ON CONFLICT(actor_account_id,action,request_key) DO NOTHING
      RETURNING id`,[actor.realmId,actor.accountId,action,requestKey,requestHash]);
    if(r.rowCount)return {id:r.rows[0].id,replay:null};
    const old=await client.query<{target_account_id:string;result_revision:number;result_status:string;request_digest:string}>(String.raw`
      SELECT target_account_id,result_revision,result_status,request_digest
      FROM account_command WHERE actor_account_id=$1 AND action=$2 AND request_key=$3 FOR SHARE`,
      [actor.accountId,action,requestKey]);
    if(!old.rowCount||old.rows[0].request_digest!==requestHash||!old.rows[0].target_account_id)
      throw conflict("REPLAY_CONFLICT");
    return {id:null,replay:{accountRef:old.rows[0].target_account_id,
      revision:old.rows[0].result_revision,status:old.rows[0].result_status,
      message:"Previously confirmed. Check the latest account state."}};
  }
  private async audit(client:PoolClient,actor:VerifiedFoundationActor,target:string,action:string,
      displayName:string,correlationRef:string){
    await client.query(String.raw`
      INSERT INTO access_audit(realm_id,actor_account_id,target_account_id,action_key,outcome,
        safe_context,correlation_ref) VALUES($1,$2,$3,$4,'SUCCESS',$5::jsonb,$6)`,
      [actor.realmId,actor.accountId,target,action,JSON.stringify({targetDisplay:displayName.slice(0,160)}),correlationRef]);
  }
  private async perform(bearer:string,permission:string,action:"CREATE"|"ASSIGN"|"REVOKE"|"STATUS",
    requestKey:string,payload:unknown,correlationRef:string,
    work:(client:PoolClient,actor:VerifiedFoundationActor)=>Promise<{
      accountRef:string;revision:number;status:string;displayName:string;
    }>):Promise<CommandResult>{
    checkRef(requestKey);
    const actor=await this.actor(bearer,permission);
    const client=await this.db.connect();
    let committed:CommandResult|null=null;
    let transactionOpen=false;
    try{
      await client.query("BEGIN");transactionOpen=true;
      await this.authorize(client,actor,permission);
      const command=await this.command(client,actor,action,requestKey,payload);
      if(command.replay){await client.query("COMMIT");transactionOpen=false;committed=command.replay;}
      else {
      const result=await work(client,actor);
      await this.audit(client,actor,result.accountRef,"identity.account."+action.toLowerCase(),
        result.displayName,correlationRef);
      await client.query(String.raw`
        UPDATE account_command SET target_account_id=$2,result_revision=$3,result_status=$4 WHERE id=$1`,
        [command.id,result.accountRef,result.revision,result.status]);
      await client.query("COMMIT");transactionOpen=false;
      committed={accountRef:result.accountRef,revision:result.revision,status:result.status,
        message:"Account change confirmed."};
      }
    }catch(e){
      if(transactionOpen){try{await client.query("ROLLBACK");}catch{}}
      if(e&&typeof e==="object"&&"code" in e&&e.code==="23505")
        throw conflict("DUPLICATE_ACCOUNT_OR_ASSIGNMENT");
      throw e;
    }finally{client.release();}
    if(!committed)throw new Error("Account operation outcome missing");
    return committed;
  }

  private async eligibleRole(client:PoolClient,roleRef:string,realmId:string){
    const selected=await client.query<{id:string}>(String.raw`
      SELECT r.id FROM role r WHERE r.id=$1 AND r.realm_id=$2
        AND r.active AND NOT r.is_protected
        AND NOT EXISTS(SELECT 1 FROM role_grant g WHERE g.role_id=r.id
          AND g.capability_key IN ('roles.manage','identity.security-policy.manage'))
      FOR SHARE OF r`,[roleRef,realmId]);
    if(!selected.rowCount)throw new ForbiddenException("Choose an eligible custom role");
  }
  /** Greenfield: an authorized Admin directly creates an ACTIVE account with one eligible role. */
  async create(bearer:string,input:{displayName:string;mobile:string;email?:string|null;
    password:string;roleRef:string;requestKey:string;currentPassword?:string},correlationRef:string):Promise<CommandResult>{
    if(!input||typeof input!=="object")throw new BadRequestException("Check staff details");
    const displayName=typeof input.displayName==="string"?
      input.displayName.trim().replace(/\s+/g," "):"";
    const mobile=typeof input.mobile==="string"?input.mobile.trim():"";
    const email=typeof input.email==="string"?input.email.trim().toLowerCase():null;
    if(displayName.length<2||displayName.length>160||!/^[6-9][0-9]{9}$/.test(mobile)
      ||(email!==null&&(email.length>254||!EMAIL.test(email)))
      ||typeof input.password!=="string"||input.password.length<8
      ||Buffer.byteLength(input.password,"utf8")>1024)
      throw new BadRequestException("Check name, mobile, optional email and password");
    const roleRef=checkRef(input.roleRef);
    checkRef(input.requestKey);
    // Scope and role assignment are *both* checked before commit; do not let Admin UI dictate authority.
    const assignmentActor=await this.actor(bearer,"roles.assign");
    const selected=await this.db.query<{is_protected:boolean}>(`SELECT is_protected FROM role WHERE id=$1 AND realm_id=$2 AND active`,[roleRef,assignmentActor.realmId]);
    if(selected.rows[0]?.is_protected)await this.sessions.limitFoundationRootProof(assignmentActor);
    const key=Buffer.from(process.env.IDENTITY_ENCRYPTION_KEY??"","base64");
    if(key.length!==32)throw new Error("Protected identity key unavailable");
    const passwordProof=createHmac("sha256",key).update(input.password,"utf8").digest("hex");
    const passwordHash=await hashPassword(input.password);
    return this.perform(bearer,"accounts.create","CREATE",input.requestKey,
      {displayName,mobile,email,roleRef,passwordProof},correlationRef,async(client,actor)=>{
        await this.authorize(client,actor,"roles.assign");
        const selected=await client.query<{is_protected:boolean;normalized_name:string}>(`SELECT is_protected,normalized_name FROM role WHERE id=$1 AND realm_id=$2 AND active FOR SHARE`,[roleRef,actor.realmId]);
        if(selected.rows[0]?.is_protected){
          if(selected.rows[0].normalized_name!=="super admin")throw new ForbiddenException("Choose an eligible Foundation role");
          await this.sessions.requireFreshFoundationRootProof(client,actor,input.currentPassword??"");
        }else await this.eligibleRole(client,roleRef,actor.realmId);
        const created=await client.query<{id:string;revision:number}>(String.raw`
          INSERT INTO account(realm_id,display_name,normalized_mobile,normalized_email,
             contact_phone,status)
          VALUES($1,$2,$3,$4,$5,'ACTIVE') RETURNING id,revision`,
          [actor.realmId,displayName,mobile,email,"+91"+mobile]);
        const accountRef=created.rows[0].id;
        await client.query(
          "INSERT INTO identity_credential(account_id,password_hash) VALUES($1,$2)",
          [accountRef,passwordHash]);
        await client.query(String.raw`
          INSERT INTO account_role(account_id,role_id,realm_id,assigned_by)
          VALUES($1,$2,$3,$4)`,[accountRef,roleRef,actor.realmId,actor.accountId]);
        return {accountRef,revision:created.rows[0].revision,status:"ACTIVE",displayName};
      });
  }

  private async lockTarget(client:PoolClient,actor:VerifiedFoundationActor,targetRef:string){
    const r=await client.query<AccountRow>(String.raw`
      SELECT a.*,ar.role_id,r.name AS role_name,r.is_protected,ar.assigned_at
      FROM account a
      LEFT JOIN LATERAL(SELECT role_id,assigned_at FROM account_role
        WHERE account_id=a.id AND realm_id=a.realm_id AND revoked_at IS NULL LIMIT 1) ar ON true
      LEFT JOIN role r ON r.id=ar.role_id
      WHERE a.id=$1 AND a.realm_id=$2 FOR UPDATE OF a`,[targetRef,actor.realmId]);
    if(!r.rowCount)throw new NotFoundException("Account was not found");
    const row=r.rows[0];
    if(row.is_protected||row.id===actor.accountId)throw new ForbiddenException("Protected accounts cannot be changed here");
    return row;
  }
  async assign(bearer:string,targetRef:string,input:AccountChange&{roleRef:string},
    correlationRef:string):Promise<CommandResult>{
    if(!input||typeof input!=="object")throw new BadRequestException();
    const target=checkRef(targetRef),roleRef=checkRef(input.roleRef),expected=checkRevision(input.expectedRevision);
    return this.perform(bearer,"roles.assign","ASSIGN",input.requestKey,
      {target,roleRef,expected},correlationRef,async(client,actor)=>{
        const account=await this.lockTarget(client,actor,target);
        if(account.status==="DEACTIVATED")throw new ForbiddenException("Deactivated accounts cannot be assigned");
        if(account.revision!==expected)throw conflict("STALE_ACCOUNT");
        await this.eligibleRole(client,roleRef,actor.realmId);
        if(account.role_id===roleRef)throw conflict("ROLE_ALREADY_ASSIGNED");
        await client.query(String.raw`
          UPDATE account_role SET revoked_at=now(),revision=revision+1
          WHERE account_id=$1 AND realm_id=$2 AND revoked_at IS NULL`,[target,actor.realmId]);
        await client.query(String.raw`
          INSERT INTO account_role(account_id,role_id,realm_id,assigned_by)
          VALUES($1,$2,$3,$4)`,[target,roleRef,actor.realmId,actor.accountId]);
        const updated=await this.bump(client,target);
        return {accountRef:target,revision:updated,status:account.status,displayName:account.display_name};
      });
  }
  async revoke(bearer:string,targetRef:string,input:AccountChange,correlationRef:string){
    if(!input||typeof input!=="object")throw new BadRequestException();
    const target=checkRef(targetRef),expected=checkRevision(input.expectedRevision);
    return this.perform(bearer,"roles.assign","REVOKE",input.requestKey,
      {target,expected},correlationRef,async(client,actor)=>{
      const account=await this.lockTarget(client,actor,target);
      if(account.revision!==expected)throw conflict("STALE_ACCOUNT");
      if(!account.role_id)throw conflict("ROLE_ALREADY_REVOKED");
      await client.query(String.raw`
        UPDATE account_role SET revoked_at=now(),revision=revision+1
        WHERE account_id=$1 AND realm_id=$2 AND revoked_at IS NULL`,[target,actor.realmId]);
      const rev=await this.bump(client,target);
      return {accountRef:target,revision:rev,status:account.status,displayName:account.display_name};
    });
  }
  async status(bearer:string,targetRef:string,input:AccountChange&{status:string},
    correlationRef:string){
    if(!input||typeof input!=="object")throw new BadRequestException();
    const target=checkRef(targetRef),expected=checkRevision(input.expectedRevision);
    if(!["ACTIVE","SUSPENDED","DEACTIVATED"].includes(input.status))throw new BadRequestException();
    return this.perform(bearer,"accounts.status.manage","STATUS",input.requestKey,
      {target,expected,status:input.status},correlationRef,async(client,actor)=>{
      const account=await this.lockTarget(client,actor,target);
      if(account.revision!==expected)throw conflict("STALE_ACCOUNT");
      if(account.status==="DEACTIVATED"&&input.status!=="DEACTIVATED")
        throw new ForbiddenException("This account is not eligible for that status change");
      if(account.status===input.status)throw conflict("ACCOUNT_ALREADY_IN_STATUS");
      const update=await client.query<{revision:number}>(String.raw`
        UPDATE account SET status=$2,revision=revision+1,access_version=access_version+1,
          updated_at=now() WHERE id=$1 RETURNING revision`,[target,input.status]);
      await client.query("UPDATE auth_session SET revoked_at=now() WHERE account_id=$1 AND revoked_at IS NULL",[target]);
      return {accountRef:target,revision:update.rows[0].revision,
        status:input.status,displayName:account.display_name};
    });
  }
  private async bump(client:PoolClient,id:string):Promise<number>{
    const x=await client.query<{revision:number}>(String.raw`
      UPDATE account SET revision=revision+1,access_version=access_version+1,
        updated_at=now() WHERE id=$1 RETURNING revision`,[id]);
    await client.query("UPDATE auth_session SET revoked_at=now() WHERE account_id=$1 AND revoked_at IS NULL",[id]);
    return x.rows[0].revision;
  }
}
