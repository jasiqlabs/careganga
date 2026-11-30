import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import type { Pool } from "pg";
import { DATABASE } from "../../../core/infrastructure/database.module";
import { SessionService } from "./session.service";

export type AuditQuery={limit?:number;cursor?:string;action?:string;from?:string;to?:string;targetRef?:string;roleRef?:string};
type AuditRow={id:string;occurred_at:Date;actor_display:string|null;target_display:string|null;
  action_key:string;outcome:string;safe_context:unknown};
const labels:Readonly<Record<string,string>>={
  "identity.root.bootstrap":"Protected account created",
  "identity.session.login":"Account signed in",
  "identity.password.recovery":"Password recovered",
  "identity.role.create":"Role created",
  "identity.role.edit":"Role updated",
  "identity.role.copy":"Role copied",
  "identity.role.retire":"Role retired",
  "identity.account.assign":"Staff role assigned",
  "identity.account.assign_approved":"Protected staff role approved and assigned",
  "identity.account.revoke":"Staff role revoked",
  "identity.account.status":"Account status changed",
  "identity.security-policy.update":"Security policy updated",
  "cg07.donation.staff.create":"Staff donation request recorded",
  "cg07.donation.staff.link":"Staff payment link requested"
};
function cursorKey():Buffer{
  const b=Buffer.from(process.env.IDENTITY_ENCRYPTION_KEY??"","base64");
  if(b.length!==32)throw new Error("Missing identity protection key");
  return b;
}
function seal(time:Date,id:string):string{
  const nonce=randomBytes(12);
  const cipher=createCipheriv("aes-256-gcm",cursorKey(),nonce);
  const data=Buffer.concat([
    cipher.update(JSON.stringify({at:time.toISOString(),id}),"utf8"),
    cipher.final()
  ]);
  return Buffer.concat([nonce,cipher.getAuthTag(),data]).toString("base64url");
}
function unseal(token:string):{at:Date;id:string}{
  if(typeof token!=="string"||token.length>300)throw new BadRequestException("Invalid page");
  try{
    const blob=Buffer.from(token,"base64url");
    if(blob.length<29)throw new Error("Invalid cursor");
    const decipher=createDecipheriv("aes-256-gcm",cursorKey(),blob.subarray(0,12));
    decipher.setAuthTag(blob.subarray(12,28));
    const json=Buffer.concat([decipher.update(blob.subarray(28)),decipher.final()])
      .toString("utf8");
    const decoded=JSON.parse(json) as {at:unknown;id:unknown};
    const at=new Date(String(decoded.at));
    if(!Number.isFinite(at.getTime())||
      typeof decoded.id!=="string"||!/^[0-9a-f-]{36}$/i.test(decoded.id))
      throw new Error("Invalid cursor");
    return {at,id:decoded.id};
  }catch{throw new BadRequestException("Invalid page");}
}
function parseRange(from?:string,to?:string):{start:Date;end:Date}{
  const end=to?new Date(to):new Date();
  const start=from?new Date(from):new Date(end.getTime()-30*24*60*60*1000);
  if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||
    start>end||end.getTime()-start.getTime()>90*24*60*60*1000)
    throw new BadRequestException("Invalid date range");
  return {start,end};
}
function displayTarget(context:unknown,fallback:string|null):string{
  if(context&&typeof context==="object"&&!Array.isArray(context)&&"targetDisplay" in context){
    const val=(context as {targetDisplay:unknown}).targetDisplay;
    if(typeof val==="string"&&val.length<=80)return val;
  }
  return fallback??"Protected record";
}
@Injectable()
export class AccessAuditReader {
  constructor(@Inject(DATABASE)private readonly db:Pool,private readonly sessions:SessionService){}
  async listAccessAudit(bearer:string,query:AuditQuery={}){
    const actor=await this.sessions.requireAction(bearer,"access.audit.view");
    const limit=query.limit??20;
    if(!Number.isInteger(limit)||limit<1||limit>50)throw new BadRequestException();
    if(query.targetRef!==undefined&&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(query.targetRef))
      throw new BadRequestException("Invalid account reference");
    if(query.roleRef!==undefined&&(typeof query.roleRef!=="string"||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(query.roleRef)||query.targetRef!==undefined))throw new BadRequestException("Invalid role reference");
    if(query.roleRef)await this.sessions.requireAction(bearer,"roles.view");
    if(query.action!==undefined&&!Object.hasOwn(labels,query.action))
      throw new BadRequestException("Invalid history filter");
    const {start,end}=parseRange(query.from,query.to);
    const before=query.cursor?unseal(query.cursor):null;
    const result=await this.db.query<AuditRow>(`
      SELECT au.id,au.occurred_at,au.action_key,au.outcome,au.safe_context,
        actor.display_name AS actor_display,target.display_name AS target_display
      FROM access_audit au
      LEFT JOIN account actor ON actor.id=au.actor_account_id AND actor.realm_id=au.realm_id
      LEFT JOIN account target ON target.id=au.target_account_id AND target.realm_id=au.realm_id
      WHERE au.realm_id=$1 AND au.occurred_at >=$2 AND au.occurred_at <=$3
        AND ($4::text IS NULL OR au.action_key=$4)
        AND ($5::timestamptz IS NULL OR (au.occurred_at,au.id)<($5::timestamptz,$6::uuid))
        AND ($8::uuid IS NULL OR au.target_account_id=$8::uuid)
        AND ($9::text IS NULL OR (au.action_key LIKE 'identity.role.%' AND au.safe_context->>'roleRef'=$9 AND EXISTS(SELECT 1 FROM role r WHERE r.realm_id=au.realm_id AND r.id::text=$9)))
      ORDER BY au.occurred_at DESC,au.id DESC LIMIT $7`,
      [actor.realmId,start,end,query.action??null,before?.at??null,before?.id??null,limit+1,query.targetRef??null,query.roleRef??null]);
    const page=result.rows.slice(0,limit);
    return {
      events:page.map(r=>({
        eventRef:createHmac("sha256",cursorKey()).update("event:"+r.id).digest("base64url").slice(0,24),
        occurredAt:r.occurred_at.toISOString(),
        actorDisplay:r.actor_display??"System",
        actionLabel:labels[r.action_key]??"Account security event",
        targetDisplay:displayTarget(r.safe_context,r.target_display),
        outcome:r.outcome==="SUCCESS"?"Confirmed":r.outcome==="DENIED"?"Denied":"Pending",
        source:"CG-01" as const
      })),
      nextCursor:result.rows.length>limit&&page.length
        ?seal(page[page.length-1].occurred_at,page[page.length-1].id):null,
      coverage:"COMPLETE" as const
    };
  }
  /**
   * CG-01-owned private facade for CG-21's read-only merged audit. This returns
   * a bounded page of already redacted facts; CG-21 never imports access_audit
   * repositories/tables or mutates identity security history.
   * ownerEventId stays server-side for encrypted composite cursors/detail refs.
   */
  async listPlatformProjection(bearer:string,range:{
    from:Date;to:Date;after?:{at:string;id:string}|null;limit:number
  }){
    const actor=await this.sessions.requireAction(bearer,"platform.audit.view");
    if(!Number.isInteger(range.limit)||range.limit<1||range.limit>101||
      !(range.from instanceof Date)||!(range.to instanceof Date)||
      !Number.isFinite(range.from.getTime())||!Number.isFinite(range.to.getTime())||
      range.to<range.from||range.to.getTime()-range.from.getTime()>90*86400000)
      throw new BadRequestException("Invalid audit range");
    const after=range.after??null;
    if(after&&(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(after.at)||
      !Number.isFinite(Date.parse(after.at))||
      !/^[a-f0-9-]{36}$/i.test(after.id)))throw new BadRequestException("Invalid audit page");
    const rows=await this.db.query<AuditRow & {exact_at:string}>(`
      SELECT au.id,au.occurred_at,au.action_key,au.outcome,au.safe_context,
        to_char(au.occurred_at AT TIME ZONE 'UTC',
          'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS exact_at,
        actor.display_name AS actor_display,target.display_name AS target_display
      FROM access_audit au
      LEFT JOIN account actor ON actor.id=au.actor_account_id AND actor.realm_id=au.realm_id
      LEFT JOIN account target ON target.id=au.target_account_id AND target.realm_id=au.realm_id
      WHERE au.realm_id=$1 AND au.occurred_at>=$2 AND au.occurred_at<=$3
        AND ($4::timestamptz IS NULL OR
          (au.occurred_at,au.id)<($4::timestamptz,$5::uuid))
      ORDER BY au.occurred_at DESC,au.id DESC LIMIT $6
    `,[actor.realmId,range.from,range.to,after?.at??null,after?.id??null,range.limit]);
    return rows.rows.map(row=>({
      ownerEventId:row.id,source:"CG-01" as const,
      occurredAt:row.exact_at,
      actionLabel:labels[row.action_key]??"Account security event",
      actorDisplay:row.actor_display??"System",
      targetDisplay:displayTarget(row.safe_context,row.target_display),
      outcome:row.outcome==="SUCCESS"?"Confirmed":row.outcome==="DENIED"?"Denied":"Pending"
    }));
  }
  async readPlatformProjectionEvent(bearer:string,ownerEventId:string){
    const actor=await this.sessions.requireAction(bearer,"platform.audit.view");
    if(!/^[a-f0-9-]{36}$/i.test(ownerEventId))throw new BadRequestException("Invalid audit event");
    const rows=await this.db.query<AuditRow & {exact_at:string}>(`
      SELECT au.id,au.occurred_at,au.action_key,au.outcome,au.safe_context,
        to_char(au.occurred_at AT TIME ZONE 'UTC',
          'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS exact_at,
        actor.display_name AS actor_display,target.display_name AS target_display
      FROM access_audit au
      LEFT JOIN account actor ON actor.id=au.actor_account_id AND actor.realm_id=au.realm_id
      LEFT JOIN account target ON target.id=au.target_account_id AND target.realm_id=au.realm_id
      WHERE au.realm_id=$1 AND au.id=$2
    `,[actor.realmId,ownerEventId]);
    const row=rows.rows[0];
    if(!row)return null;
    return {source:"CG-01" as const,occurredAt:row.exact_at,
      actionLabel:labels[row.action_key]??"Account security event",
      actorDisplay:row.actor_display??"System",
      targetDisplay:displayTarget(row.safe_context,row.target_display),
      outcome:row.outcome==="SUCCESS"?"Confirmed":row.outcome==="DENIED"?"Denied":"Pending"};
  }

}
