import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { createHash } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { DATABASE } from "../../../core/infrastructure/database.module";
import { SessionService } from "./session.service";
import { assignableKeys, capabilitiesInUse } from "../domain/capability-catalog";
import type { VerifiedFoundationActor } from "../public-api";

type Row = {
  id:string;realm_id:string;name:string;normalized_name:string;description:string;
  color_key:string|null;area_level:AreaLevel;is_protected:boolean;active:boolean;revision:number;
};
type ListRow = Row & {assigned_count:string;grant_keys:string[]|null;created_at:Date;creator_display:string|null};
type AreaLevel="ORGANISATION"|"STATE"|"DISTRICT"|"SUBDIVISION"|"BLOCK";
const areaLevels=new Set<string>(["ORGANISATION","STATE","DISTRICT","SUBDIVISION","BLOCK"]);
type Change = {name:string;description?:string;colorKey?:string|null;areaLevel?:AreaLevel;actionKeys:unknown;requestKey:string;expectedRevision?:number};
type Outcome = {roleRef:string;revision:number;message:string};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Keep wire keys stable: values and visible labels live in packages/design-tokens.
const colorKeys=new Set(["default","blue","green","amber","orange","violet","pink","teal"]);
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");

function parseRef(value:string):string{
  if(typeof value!=="string"||!UUID.test(value))throw new BadRequestException();
  return value;
}
function normalName(value:unknown):{name:string;normalized:string}{
  if(typeof value!=="string")throw new BadRequestException();
  const name=value.trim().replace(/\s+/g," ");
  if(name.length<2||name.length>80)throw new BadRequestException();
  return {name,normalized:name.toLowerCase()};
}
function parseChange(input:Change):{name:string;normalized:string;description:string;colorKey:string|null;keys:string[];requestKey:string;areaLevel?:AreaLevel}{
  if(!input||typeof input!=="object")throw new BadRequestException();
  const {name,normalized}=normalName(input.name);
  if(input.description!==undefined&&typeof input.description!=="string")throw new BadRequestException();
  const description=(input.description??"").trim();
  if(description.length>350)throw new BadRequestException();
  const colorKey=input.colorKey??null;
  if(colorKey!==null && (typeof colorKey!=="string"||!colorKeys.has(colorKey)))throw new BadRequestException();
  if(typeof input.requestKey!=="string"||!UUID.test(input.requestKey))throw new BadRequestException();
  // Definition is restricted to currently protected root by authorizeWrite().
  // roles.manage may be defined on a custom role, but CG-01 direct assignment
  // remains forbidden and only the later approved CG-03 finalizer may grant it.
  let keys:string[];
  try{
    if(!Array.isArray(input.actionKeys)||new Set(input.actionKeys).size!==input.actionKeys.length)
      throw new Error("INVALID_CAPABILITIES");
    const hasSensitive=input.actionKeys.includes("roles.manage");
    keys=assignableKeys(input.actionKeys.filter((key:unknown)=>key!=="roles.manage"));
    if(hasSensitive)keys=[...keys,"roles.manage"].sort();
  }catch{throw new BadRequestException("Invalid permission selection");}
  if(input.areaLevel!==undefined&&(typeof input.areaLevel!=="string"||!areaLevels.has(input.areaLevel)))throw new BadRequestException("Choose a valid area level");
  return {name,normalized,description,colorKey,keys,requestKey:input.requestKey,...(input.areaLevel!==undefined?{areaLevel:input.areaLevel}:{})};
}
function revision(value:unknown):number{
  if(!Number.isInteger(value)||Number(value)<1||Number(value)>2147483647)throw new BadRequestException();
  return Number(value);
}
function toView(row:ListRow){
  return {
    roleRef:row.id,name:row.name,description:row.description,colorKey:row.color_key,areaLevel:row.area_level,
    protected:row.is_protected,active:row.active,revision:Number(row.revision),
    createdAt:row.created_at?.toISOString()??null,creatorDisplay:row.creator_display??null,
    assignedCount:Number(row.assigned_count),actionKeys:(row.grant_keys??[])
      .filter(k=>capabilitiesInUse().some(cap=>cap.key===k)).sort()
  };
}

@Injectable()
export class RolesService {
  constructor(@Inject(DATABASE) private readonly db:Pool,private readonly sessions:SessionService){}

  async catalog(bearer:string){
    await this.sessions.requireAction(bearer,"roles.view");
    return {groups:[...new Set(capabilitiesInUse().map(c=>c.group))].map(group=>({
      group,actions:capabilitiesInUse().filter(c=>c.group===group)
    }))};
  }
  async list(bearer:string,query:{search?:string;offset?:number;limit?:number;status?:"all"|"active"|"retired";type?:"all"|"system"|"custom";createdBy?:string;createdDate?:string;includeCreators?:string}={}){
    const actor=await this.sessions.requireAction(bearer,"roles.view");
    if(query.search!==undefined&&typeof query.search!=="string"||
       query.status!==undefined&&typeof query.status!=="string"||
       query.type!==undefined&&typeof query.type!=="string")
      throw new BadRequestException("Check the role search filters");
    const search=(query.search??"").trim();
    const offset=query.offset??0,limit=query.limit??20,status=query.status??"all",kind=query.type??"all";
    if(search.length>80||!["all","active","retired"].includes(status)||!["all","system","custom"].includes(kind)||!Number.isInteger(offset)||offset<0||offset>10000||
       !Number.isInteger(limit)||limit<1||limit>50)throw new BadRequestException();
    // Only original completed CREATE/COPY commands prove the role creator.
    const creator=query.createdBy??"all",date=query.createdDate??"";
    if(typeof creator!=="string"||!(["all","recorded","unrecorded"].includes(creator)||UUID.test(creator))||
       typeof date!=="string"||(date!==""&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<"0001-01-01"||
       !Number.isFinite(Date.parse(date+"T00:00:00Z"))||new Date(date+"T00:00:00Z").toISOString().slice(0,10)!==date))||
       (query.includeCreators!==undefined&&query.includeCreators!=="true"))
      throw new BadRequestException("Check the creator and creation date filters.");
    let canViewCreators=false;
    if(query.includeCreators==="true"||UUID.test(creator)){
      try{
        const viewer=await this.sessions.requireAction(bearer,"accounts.view");
        canViewCreators=viewer.realmId===actor.realmId&&viewer.accountId===actor.accountId;
      }catch(error){if(!(error instanceof ForbiddenException))throw error;}
      if(UUID.test(creator)&&!canViewCreators)throw new ForbiddenException();
    }
    // Same scoped predicate for both the rows and pagination count.
    const originFilter=(creatorParam:string,dateParam:string)=>`
      AND (${creatorParam}='all' OR (${creatorParam}='unrecorded' AND NOT EXISTS(
        SELECT 1 FROM role_command rc JOIN account ca ON ca.id=rc.actor_account_id AND ca.realm_id=r.realm_id
        WHERE rc.role_id=r.id AND rc.action IN ('CREATE','COPY') AND rc.result_revision IS NOT NULL
      )) OR EXISTS(
        SELECT 1 FROM role_command rc JOIN account ca ON ca.id=rc.actor_account_id AND ca.realm_id=r.realm_id
        WHERE rc.role_id=r.id AND rc.action IN ('CREATE','COPY') AND rc.result_revision IS NOT NULL
          AND (${creatorParam}='recorded' OR ca.id::text=${creatorParam})
      ))
      AND (${dateParam}::date IS NULL OR (r.created_at>= (${dateParam}::date::timestamp AT TIME ZONE 'Asia/Kolkata')
        AND r.created_at<((${dateParam}::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata')))`;
    const result=await this.db.query<ListRow>(`
      SELECT r.*,CASE WHEN $9::boolean THEN (SELECT ca.display_name FROM role_command rc JOIN account ca ON ca.id=rc.actor_account_id AND ca.realm_id=r.realm_id WHERE rc.role_id=r.id AND rc.action IN ('CREATE','COPY') AND rc.result_revision IS NOT NULL ORDER BY rc.id LIMIT 1) ELSE NULL END AS creator_display,
        coalesce(count(DISTINCT ar.id),0)::text AS assigned_count,
        coalesce(array_agg(DISTINCT rg.capability_key)
          FILTER(WHERE rg.capability_key IS NOT NULL),'{}'::text[]) AS grant_keys
      FROM role r
      LEFT JOIN account_role ar ON ar.role_id=r.id AND ar.revoked_at IS NULL
      LEFT JOIN role_grant rg ON rg.role_id=r.id
      WHERE r.realm_id=$1 AND ($2='' OR r.normalized_name LIKE $2)
        AND ($5='all' OR r.active=($5='active'))
        AND ($6='all' OR r.is_protected=($6='system'))
      ${originFilter('$7','$8')}
      GROUP BY r.id
      ORDER BY r.normalized_name,r.id
      LIMIT $3 OFFSET $4`,[actor.realmId,search?("%"+search.toLowerCase().replace(/[\\%_]/g,"\\$&")+"%"):"",limit,offset,status,kind,creator,date||null,canViewCreators]);
    const total=await this.db.query<{n:string}>(`
      SELECT count(*)::text AS n FROM role r WHERE r.realm_id=$1
      AND ($2='' OR r.normalized_name LIKE $2)
      AND ($3='all' OR r.active=($3='active'))
      AND ($4='all' OR r.is_protected=($4='system'))
      ${originFilter('$5','$6')}`,
      [actor.realmId,search?("%"+search.toLowerCase().replace(/[\\%_]/g,"\\$&")+"%"):"",status,kind,creator,date||null]);
    // Six factual Foundation-role summaries corresponding to the original U05/U06 KPI row.
    // This queries only CG-01 roles; do not invent future module permission counts.
    const overall=await this.db.query<{
      total_roles:string;active_roles:string;inactive_roles:string;
      system_roles:string;custom_roles:string;
    }>(`
      SELECT count(*)::text AS total_roles,
        count(*) FILTER (WHERE active)::text AS active_roles,
        count(*) FILTER (WHERE NOT active)::text AS inactive_roles,
        count(*) FILTER (WHERE is_protected)::text AS system_roles,
        count(*) FILTER (WHERE NOT is_protected)::text AS custom_roles
      FROM role WHERE realm_id=$1`,[actor.realmId]);
    const summary=overall.rows[0];
    const creatorRows=canViewCreators&&query.includeCreators==="true"?(await this.db.query<{id:string;display_name:string}>(`
      SELECT DISTINCT ca.id,ca.display_name FROM role_command rc
      JOIN role r ON r.id=rc.role_id AND r.realm_id=$1
      JOIN account ca ON ca.id=rc.actor_account_id AND ca.realm_id=r.realm_id
      WHERE rc.action IN ('CREATE','COPY') AND rc.result_revision IS NOT NULL
      ORDER BY ca.display_name,ca.id LIMIT 201`,[actor.realmId])).rows:[];
    return {creators:creatorRows.slice(0,200).map(row=>({value:row.id,label:row.display_name})),
      creatorsTruncated:creatorRows.length>200,roles:result.rows.map(toView),total:Number(total.rows[0].n),offset,limit,
      summary:{
        totalRoles:Number(summary.total_roles),
        implementedActions:capabilitiesInUse().length,
        activeRoles:Number(summary.active_roles),
        inactiveRoles:Number(summary.inactive_roles),
        customRoles:Number(summary.custom_roles),
        systemRoles:Number(summary.system_roles)
      }
    };
  }
  async options(bearer:string,search="",purpose?:string){
    let actor:VerifiedFoundationActor;
    try{actor=await this.sessions.requireAction(bearer,"roles.select");}
    catch(error){
      if(!(error instanceof ForbiddenException))throw error;
      try{actor=await this.sessions.requireAction(bearer,"accounts.create");}
      catch(second){
        if(!(second instanceof ForbiddenException))throw second;
        actor=await this.sessions.requireAction(bearer,"roles.assign");
      }
    }
    if(typeof search!=="string"||search.length>80)throw new BadRequestException();
    if(purpose!==undefined&&purpose!=="create-account")throw new BadRequestException("Choose a valid role lookup.");
    let includeRoot=false;
    if(purpose==="create-account"){
      await this.sessions.requireAction(bearer,"accounts.create");await this.sessions.requireAction(bearer,"roles.assign");
      const root=await this.db.query(`SELECT 1 FROM account_role ar JOIN role r ON r.id=ar.role_id AND r.realm_id=ar.realm_id JOIN access_realm realm ON realm.id=ar.realm_id WHERE ar.account_id=$1 AND ar.realm_id=$2 AND ar.revoked_at IS NULL AND r.active AND r.is_protected AND realm.realm_key=\'FOUNDATION_ROOT\'`,[actor.accountId,actor.realmId]);includeRoot=Boolean(root.rowCount);
    }
    const rows=await this.db.query<{id:string;name:string;area_level:AreaLevel;is_protected:boolean}>(`
      SELECT r.id,r.name,r.area_level,r.is_protected FROM role r WHERE r.realm_id=$1 AND r.active=true AND ((r.is_protected=false
      AND NOT EXISTS(
        SELECT 1 FROM role_grant g WHERE g.role_id=r.id
          AND g.capability_key IN ('roles.manage','identity.security-policy.manage')
      )) OR ($3::boolean AND r.is_protected AND r.normalized_name='super admin'))
      AND ($2='' OR r.normalized_name LIKE $2)
      ORDER BY r.is_protected DESC,r.normalized_name,r.id LIMIT 30`,
      [actor.realmId,search?("%"+search.trim().toLowerCase().replace(/[\\%_]/g,"\\$&")+"%"):"",includeRoot]);
    return {options:rows.rows.map(r=>({value:r.id,label:r.name,context:"Foundation",areaLevel:r.area_level,...(r.is_protected?{protected:true}:{})}))};
  }

  /** CG10 may freeze only an original active, non-protected role proposal;
   * HR never applies or manufactures a CG01 role grant.
   */
  async requireHrSelectableRole(tx:PoolClient,actor:VerifiedFoundationActor,ref:string){
    if(typeof ref!=="string"||!UUID.test(ref))
      throw new BadRequestException("Choose an eligible Foundation role");
    const rows=await tx.query(
      "SELECT r.id FROM role r WHERE r.id=$1 AND r.realm_id=$2 AND "+
      "r.active AND NOT r.is_protected AND NOT EXISTS("+
      "SELECT 1 FROM role_grant g WHERE g.role_id=r.id "+
      "AND g.capability_key IN('roles.manage','identity.security-policy.manage')) "+
      "FOR SHARE OF r",[ref,actor.realmId]);
    if(!rows.rowCount)throw new ForbiddenException(
      "The selected staff role is not eligible");
  }

  /** Self-consent does not create a grant. CG10 may only ask CG01 whether the
   * original proposed role is actually assigned and active, in the same root.
   */
  async currentHrRoleAssigned(tx:PoolClient,actor:VerifiedFoundationActor,
    proposedRole:string):Promise<boolean>{
    if(typeof proposedRole!=="string"||!UUID.test(proposedRole))
      throw new BadRequestException("Choose a current role proposal");
    const rows=await tx.query(
      "SELECT 1 FROM auth_session s JOIN account a ON a.id=s.account_id "+
      "AND a.realm_id=$1 AND a.status='ACTIVE' "+
      "AND a.access_version=s.account_access_version "+
      "JOIN account_role ar ON ar.account_id=a.id AND ar.realm_id=a.realm_id "+
      "AND ar.revoked_at IS NULL AND ar.role_id=$3 "+
      "JOIN role r ON r.id=ar.role_id AND r.realm_id=ar.realm_id AND r.active "+
      "WHERE s.id=$4 AND a.id=$2 AND s.revoked_at IS NULL "+
      "AND s.expires_at>now() AND s.password_authenticated_at IS NOT NULL "+
      "LIMIT 1 FOR SHARE OF s,a,ar,r",
      [actor.realmId,actor.accountId,proposedRole,actor.activeSessionId]);
    return Boolean(rows.rowCount);
  }

  private async authorizeWrite(client:PoolClient,actor:VerifiedFoundationActor):Promise<boolean>{
    // Lock actual session/account/assignment/role so security changes cannot race through a write.
    const q=await client.query<{is_protected:boolean;approved_sensitive:boolean}>(`
      SELECT r.is_protected,
        EXISTS(SELECT 1 FROM cg01_approved_sensitive_assignment eff
          WHERE eff.target_account_id=a.id AND eff.realm_id=a.realm_id
            AND eff.target_role_id=r.id AND eff.approved_role_revision=r.revision
            AND eff.resulting_access_version<=a.access_version
        ) AS approved_sensitive
      FROM auth_session s
      JOIN account a ON a.id=s.account_id AND a.status='ACTIVE'
        AND a.access_version=s.account_access_version
      JOIN account_role ar ON ar.account_id=a.id AND ar.realm_id=a.realm_id AND ar.revoked_at IS NULL
      JOIN role r ON r.id=ar.role_id AND r.active=true
        AND cg01_role_area_ready(ar.realm_id,ar.account_id,r.area_level)
      LEFT JOIN auth_security_policy policy ON policy.access_realm_id=a.realm_id
      WHERE s.id=$1 AND a.id=$2 AND a.realm_id=$3 AND s.revoked_at IS NULL
        AND s.expires_at>now()
        AND s.issued_at>now()-make_interval(secs=>COALESCE(policy.max_session_age_seconds,28800))
        AND s.last_seen_at>now()-make_interval(secs=>COALESCE(policy.idle_timeout_seconds,1800))
        AND s.password_authenticated_at IS NOT NULL
      FOR SHARE OF s,a,ar,r`,[actor.activeSessionId,actor.accountId,actor.realmId]);
    // Root may edit the sensitive definition; approved non-root staff may
    // manage ordinary roles only. Neither can bypass CG-03 sensitive assignment.
    if(!q.rowCount||(!q.rows[0].is_protected&&!q.rows[0].approved_sensitive))
      throw new ForbiddenException();
    return q.rows[0].is_protected;
  }
  private async startCommand(client:PoolClient,actor:VerifiedFoundationActor,action:string,
    requestKey:string,requestDigest:string):Promise<{id:string|null;replay:Outcome|null}>{
    const created=await client.query<{id:string}>(`
      INSERT INTO role_command(actor_account_id,action,request_key,request_digest)
      VALUES($1,$2,$3,$4) ON CONFLICT(actor_account_id,action,request_key) DO NOTHING
      RETURNING id`,[actor.accountId,action,requestKey,requestDigest]);
    if(created.rowCount)return {id:created.rows[0].id,replay:null};
    const old=await client.query<{role_id:string;result_revision:number;request_digest:string}>(`
      SELECT role_id,result_revision,request_digest FROM role_command WHERE actor_account_id=$1
      AND action=$2 AND request_key=$3 FOR SHARE`,[actor.accountId,action,requestKey]);
    if(!old.rowCount||!old.rows[0].role_id)throw new ConflictException({code:"REPLAY_CONFLICT"});
    if(old.rows[0].request_digest!==requestDigest)
      throw new ConflictException({code:"REPLAY_CONFLICT"});
    // Replays do not execute the command or re-send audit entries.
    return {id:null,replay:{roleRef:old.rows[0].role_id,revision:old.rows[0].result_revision,message:"Previously confirmed."}};
  }
  private async finishCommand(client:PoolClient,id:string,roleRef:string,rev:number){
    await client.query("UPDATE role_command SET role_id=$2,result_revision=$3 WHERE id=$1",[id,roleRef,rev]);
  }
  private async audit(client:PoolClient,actor:VerifiedFoundationActor,action:string,roleName:string,roleRef:string,correlationRef:string){
    await client.query(`INSERT INTO access_audit
      (realm_id,actor_account_id,action_key,outcome,safe_context,correlation_ref)
      VALUES($1,$2,$3,'SUCCESS',$4::jsonb,$5)`,
      [actor.realmId,actor.accountId,action,JSON.stringify({targetDisplay:roleName.slice(0,80),roleRef}),correlationRef]);
  }
  private async replaceGrants(client:PoolClient,roleRef:string,keys:string[]){
    await client.query("DELETE FROM role_grant WHERE role_id=$1",[roleRef]);
    for(const key of keys){
      await client.query("INSERT INTO role_grant(role_id,capability_key) VALUES($1,$2)",[roleRef,key]);
    }
  }
  private async revokeAssignedSessions(client:PoolClient,roleRef:string,realmRef:string){
    const affected=await client.query<{id:string}>(`
      UPDATE account SET access_version=access_version+1,updated_at=now()
      WHERE id IN (
        SELECT ar.account_id FROM account_role ar
        WHERE ar.role_id=$1 AND ar.realm_id=$2 AND ar.revoked_at IS NULL
      ) RETURNING id`,[roleRef,realmRef]);
    if(affected.rowCount){
      await client.query(`UPDATE auth_session SET revoked_at=now()
        WHERE account_id=ANY($1::uuid[]) AND revoked_at IS NULL`,
        [affected.rows.map(r=>r.id)]);
    }
  }
  private async perform(bearer:string,action:"CREATE"|"EDIT"|"COPY"|"RETIRE",
    requestKey:string,commandData:unknown,
    work:(client:PoolClient,actor:VerifiedFoundationActor,root:boolean)=>Promise<{roleRef:string;revision:number;name:string}>,
    correlationRef:string):Promise<Outcome>{
    const actor=await this.sessions.requireAction(bearer,"roles.manage");
    const client=await this.db.connect();
    try{
      await client.query("BEGIN");
      const root=await this.authorizeWrite(client,actor);
      const command=await this.startCommand(client,actor,action,requestKey,hash(JSON.stringify(commandData)));
      if(command.replay){
        await client.query("COMMIT");
        return command.replay;
      }
      const result=await work(client,actor,root);
      await this.audit(client,actor,"identity.role."+action.toLowerCase(),result.name,result.roleRef,correlationRef);
      await this.finishCommand(client,command.id!,result.roleRef,result.revision);
      await client.query("COMMIT");
      return {roleRef:result.roleRef,revision:result.revision,message:"Role change confirmed."};
    }catch(e){
      try{await client.query("ROLLBACK");}catch{ /* avoid masking original failure */ }
      if(e&&typeof e==="object"&&"code" in e&&e.code==="23505")
        throw new ConflictException({code:"DUPLICATE_ROLE"});
      throw e;
    }finally{client.release();}
  }
  async create(bearer:string,input:Change,correlationRef:string):Promise<Outcome>{
    const x=parseChange(input);
    return this.perform(bearer,"CREATE",x.requestKey,x,async(client,actor,root)=>{
      if(!root&&x.keys.includes("roles.manage"))throw new ForbiddenException();
      const result=await client.query<{id:string;revision:number}>(`
        INSERT INTO role(realm_id,name,normalized_name,description,color_key,area_level)
        VALUES($1,$2,$3,$4,$5,$6) RETURNING id,revision`,
        [actor.realmId,x.name,x.normalized,x.description,x.colorKey,x.areaLevel??"ORGANISATION"]);
      await this.replaceGrants(client,result.rows[0].id,x.keys);
      return {roleRef:result.rows[0].id,revision:result.rows[0].revision,name:x.name};
    },correlationRef);
  }
  async copy(bearer:string,sourceRef:string,input:Change,correlationRef:string):Promise<Outcome>{
    parseRef(sourceRef);
    const x=parseChange(input),expected=revision(input.expectedRevision);
    return this.perform(bearer,"COPY",x.requestKey,{...x,sourceRef,expected},async(client,actor,root)=>{
      if(!root&&x.keys.includes("roles.manage"))throw new ForbiddenException();
      const source=await client.query<Row>(`
        SELECT * FROM role WHERE id=$1 AND realm_id=$2 AND active=true FOR SHARE`,[sourceRef,actor.realmId]);
      if(!source.rowCount)throw new NotFoundException();
      if(source.rows[0].is_protected)throw new ForbiddenException();
      if(source.rows[0].revision!==expected)throw new ConflictException({code:"STALE_ROLE"});
      const original=await client.query<{capability_key:string}>(`
        SELECT capability_key FROM role_grant WHERE role_id=$1`,[sourceRef]);
      if(!root&&original.rows.some(entry=>entry.capability_key==="roles.manage"))
        throw new ForbiddenException("Protected role definitions require Foundation root");
      // Copy the permissions explicitly selected in the review form.
      // Protected managers may include roles.manage; non-root editors are denied.
      const safeKeys=x.keys;
      const result=await client.query<{id:string;revision:number}>(`
        INSERT INTO role(realm_id,name,normalized_name,description,color_key,area_level)
        VALUES($1,$2,$3,$4,$5,$6) RETURNING id,revision`,
        [actor.realmId,x.name,x.normalized,x.description,x.colorKey,x.areaLevel??source.rows[0].area_level]);
      await this.replaceGrants(client,result.rows[0].id,safeKeys);
      return {roleRef:result.rows[0].id,revision:result.rows[0].revision,name:x.name};
    },correlationRef);
  }
  async edit(bearer:string,roleRef:string,input:Change,correlationRef:string):Promise<Outcome>{
    parseRef(roleRef);
    const x=parseChange(input),expected=revision(input.expectedRevision);
    return this.perform(bearer,"EDIT",x.requestKey,{...x,roleRef,expected},async(client,actor,root)=>{
      if(!root&&x.keys.includes("roles.manage"))throw new ForbiddenException();
      const found=await client.query<Row>("SELECT * FROM role WHERE id=$1 AND realm_id=$2 FOR UPDATE",[roleRef,actor.realmId]);
      if(!found.rowCount)throw new NotFoundException();
      if(found.rows[0].is_protected)throw new ForbiddenException();
      if(!found.rows[0].active)throw new ConflictException({code:"ROLE_RETIRED"});
      if(!root){
        const sensitive=await client.query("SELECT 1 FROM role_grant WHERE role_id=$1 AND capability_key='roles.manage'",[roleRef]);
        if(sensitive.rowCount)throw new ForbiddenException("Protected role definitions require Foundation root");
      }
      if(found.rows[0].revision!==expected)throw new ConflictException({code:"STALE_ROLE"});
      const area=x.areaLevel??found.rows[0].area_level;
      if(area!==found.rows[0].area_level){
        const assigned=await client.query("SELECT 1 FROM account_role WHERE role_id=$1 AND revoked_at IS NULL LIMIT 1",[roleRef]);
        if(assigned.rowCount)throw new ConflictException({code:"ROLE_AREA_ASSIGNED",message:"Reassign current users before changing this role area level."});
      }
      const saved=await client.query<{revision:number}>(`
        UPDATE role SET name=$3,normalized_name=$4,description=$5,color_key=$6,area_level=$7,revision=revision+1
        WHERE id=$1 AND realm_id=$2 RETURNING revision`,
        [roleRef,actor.realmId,x.name,x.normalized,x.description,x.colorKey,area]);
      await this.replaceGrants(client,roleRef,x.keys);
      await this.revokeAssignedSessions(client,roleRef,actor.realmId);
      return {roleRef,revision:saved.rows[0].revision,name:x.name};
    },correlationRef);
  }
  async retire(bearer:string,roleRef:string,expectedRevision:number,requestKey:string,correlationRef:string):Promise<Outcome>{
    parseRef(roleRef);parseRef(requestKey);
    const expected=revision(expectedRevision);
    return this.perform(bearer,"RETIRE",requestKey,{roleRef,expected},async(client,actor,root)=>{
      const found=await client.query<Row>("SELECT * FROM role WHERE id=$1 AND realm_id=$2 FOR UPDATE",[roleRef,actor.realmId]);
      if(!found.rowCount)throw new NotFoundException();
      if(found.rows[0].is_protected)throw new ForbiddenException();
      if(!root){
        const sensitive=await client.query("SELECT 1 FROM role_grant WHERE role_id=$1 AND capability_key='roles.manage'",[roleRef]);
        if(sensitive.rowCount)throw new ForbiddenException("Protected role definitions require Foundation root");
      }
      if(!found.rows[0].active||found.rows[0].revision!==expected)throw new ConflictException({code:"STALE_ROLE"});
      const assigned=await client.query("SELECT 1 FROM account_role WHERE role_id=$1 AND revoked_at IS NULL LIMIT 1",[roleRef]);
      if(assigned.rowCount)throw new ConflictException({code:"ROLE_ASSIGNED"});
      const saved=await client.query<{revision:number}>(`
        UPDATE role SET active=false,revision=revision+1 WHERE id=$1 RETURNING revision`,[roleRef]);
      return {roleRef,revision:saved.rows[0].revision,name:found.rows[0].name};
    },correlationRef);
  }
}
