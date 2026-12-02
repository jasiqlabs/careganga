import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { DATABASE } from "../../../core/infrastructure/database.module";
import { SessionService } from "../../cg-01-identity-access/application/session.service";
import { FoundationStructureIdentityFacade } from "../../cg-01-identity-access/application/foundation-structure-identity.facade";
import type { VerifiedFoundationActor } from "../../cg-01-identity-access/public-api";
import {businessQr} from "../../../core/infrastructure/business-qr";

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const digest=(s:string)=>createHash("sha256").update(s).digest("hex");
const id=(v:unknown):string=>{
  if(typeof v!=="string"||!UUID.test(v))throw new BadRequestException("Choose an existing Foundation record");
  return v;
};
const positive=(v:unknown,allowZero=false):number=>{
  if(!Number.isSafeInteger(v)||Number(v)<(allowZero?0:1)||Number(v)>2147483647)
    throw new BadRequestException("Refresh the information before saving");
  return Number(v);
};
const text=(v:unknown,min:number,max:number):string=>{
  if(typeof v!=="string")throw new BadRequestException("Check the required information");
  const x=v.trim().replace(/\s+/g," ");
  if(x.length<min||x.length>max)throw new BadRequestException("Check the required information");
  return x;
};
const optional=(v:unknown,max:number):string|null=>{
  if(v===undefined||v===null||v==="")return null;
  return text(v,1,max);
};
const date=(v:unknown):string|null=>{
  if(v===undefined||v===null||v==="")return null;
  if(typeof v!=="string"||!/^(19|20|21)\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v)||
     new Date(v+"T00:00:00Z").toISOString().slice(0,10)!==v)
    throw new BadRequestException("Enter a valid date");
  return v;
};
const documentLegalDetails=(input:Profile)=>{
  const data:Record<string,string|null>={};
  const put=(key:keyof Profile,max:number,format?:RegExp)=>{
    if(input[key]===undefined)return;
    const value=optional(input[key],max);
    if(value&&format&&!format.test(value.toUpperCase()))throw new BadRequestException("Check the organization registration details.");
    data[key]=value&&format?value.toUpperCase():value;
  };
  put("organizationType",120);put("organizationPan",10,/^[A-Z]{5}[0-9]{4}[A-Z]$/);put("organizationTan",10,/^[A-Z]{4}[0-9]{5}[A-Z]$/);
  put("organizationGstin",15,/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/);
  put("registration12ab",120);put("registration80g",120);put("taxDeductionStatus",30);put("organizationWebsite",180);
  if(data.taxDeductionStatus&&!["NOT_GRANTED","GRANTED","NOT_CONFIGURED"].includes(data.taxDeductionStatus))throw new BadRequestException("Choose a valid tax registration status.");
  if(data.organizationWebsite){let u:URL;try{u=new URL(data.organizationWebsite);}catch{throw new BadRequestException("Enter a valid HTTPS website.");}
    if(u.protocol!=="https:"||u.username||u.password||u.search||u.hash)throw new BadRequestException("Enter a valid HTTPS website.");}
  return data;
};
const normal=(v:string)=>v.toLowerCase();
const levelParent:Record<string,readonly string[]>={
  STATE:[],DISTRICT:["STATE"],SUBDIVISION:["DISTRICT"],BLOCK:["DISTRICT","SUBDIVISION"]
};
type Outcome={recordRef:string;version:number;status:"CONFIRMED";message:string};
type CommandResult={id:string|null;replay:Outcome|null};
type Base={requestKey:string;expectedVersion?:number};
type Profile=Base&{legalName:string;officialContact?:string;postalAddress?:string;
  registrationRef?:string|null;registrationAuthority?:string|null;registrationDate?:string|null;
  organizationType?:string|null;organizationPan?:string|null;organizationTan?:string|null;
  organizationGstin?:string|null;registration12ab?:string|null;registration80g?:string|null;taxDeductionStatus?:string|null;organizationWebsite?:string|null};
type Area=Base&{level:string;name:string;parentRef?:string|null;code?:string|null;status?:string};
type DraftTeamInput={accountRef:string;officeRole:string};
type DraftProjectInput={projectRef:string;allocatedBudgetMinor?:string|null};
type Department=Base&{kind:string;name:string;description?:string;openingDate?:string|null;
  geographyRef?:string|null;parentRef?:string|null;headAccountRef?:string|null;active?:boolean;
  branchRefs?:string[];teamMembers?:DraftTeamInput[];projectAllocations?:DraftProjectInput[];
  stageReviewers?:(string|null)[]};
type Participant=Base&{accountRef:string;officeRole:string};
type DepartmentDraftFields={name:string;kind:string;description:string;openingDate:string|null;
  geographyRef:string|null;parentRef:string|null;headRef:string|null;
  branchRefs:string[];teamMembers:DraftTeamInput[];
  projectAllocations:{projectRef:string;allocatedBudgetMinor:string|null}[];
  stageReviewers:[string|null,string|null,string|null]};
type DepartmentDraftRow={id:string;creator_ref:string;status:string;version:number;payload:DepartmentDraftFields;department_ref:string|null;source_digest:string};

@Injectable()
export class FoundationStructureService {
  constructor(@Inject(DATABASE) private readonly db:Pool,
    private readonly sessions:SessionService,
    private readonly identity:FoundationStructureIdentityFacade){}
  private async actor(bearer:string,action:string){
    return this.sessions.requireAction(bearer,action);
  }
  private async command(client:PoolClient,actor:VerifiedFoundationActor,action:string,requestKey:string,
      payload:unknown):Promise<CommandResult>{
    id(requestKey);
    const requestDigest=digest(JSON.stringify(payload));
    const added=await client.query<{id:string}>(`
      INSERT INTO foundation_command(root_realm_id,actor_ref,action,request_key,request_digest)
      VALUES($1,$2,$3,$4,$5) ON CONFLICT(root_realm_id,actor_ref,action,request_key)
      DO NOTHING RETURNING id`,[actor.realmId,actor.accountId,action,requestKey,requestDigest]);
    if(added.rowCount)return {id:added.rows[0].id,replay:null};
    const old=await client.query<{request_digest:string;result_ref:string|null;result_version:number|null}>(`
      SELECT request_digest,result_ref,result_version FROM foundation_command
      WHERE root_realm_id=$1 AND actor_ref=$2 AND action=$3 AND request_key=$4 FOR SHARE`,
      [actor.realmId,actor.accountId,action,requestKey]);
    if(!old.rowCount||old.rows[0].request_digest!==requestDigest||!old.rows[0].result_ref||
      old.rows[0].result_version===null)throw new ConflictException("This change has already been submitted differently");
    return {id:null,replay:{recordRef:old.rows[0].result_ref,version:old.rows[0].result_version,
      status:"CONFIRMED",message:"Previously confirmed. Refresh to see current information."}};
  }
  private async perform(bearer:string,permission:string,action:string,requestKey:string,payload:unknown,
      kind:string,change:(client:PoolClient,actor:VerifiedFoundationActor)=>Promise<{id:string;version:number}>,
      lockRoot=false,commentText:string|null=null):Promise<Outcome>{
    const actor=await this.actor(bearer,permission);
    const client=await this.db.connect();
    let transactionOpen=false;
    try{
      await client.query("BEGIN");transactionOpen=true;
      await this.identity.assertCurrent(client,actor,permission);
      const command=await this.command(client,actor,action,requestKey,payload);
      if(command.replay){
        await client.query("COMMIT");transactionOpen=false;return command.replay;
      }
      if(lockRoot){
        const root=await client.query(`
          SELECT id FROM access_realm WHERE id=$1 AND realm_key='FOUNDATION_ROOT' FOR UPDATE`,[actor.realmId]);
        if(!root.rowCount)throw new ForbiddenException("Foundation access is unavailable");
      }
      const result=await change(client,actor);
      await client.query(`
        INSERT INTO foundation_event(root_realm_id,actor_ref,entity_kind,entity_ref,action,version,command_ref,comment_text)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
        [actor.realmId,actor.accountId,kind,result.id,action,result.version,command.id,commentText]);
      await client.query(`
        UPDATE foundation_command SET result_ref=$2,result_version=$3 WHERE id=$1`,
        [command.id,result.id,result.version]);
      await client.query("COMMIT");transactionOpen=false;
      return {recordRef:result.id,version:result.version,status:"CONFIRMED",message:"Foundation change confirmed."};
    }catch(error){
      if(transactionOpen)try{await client.query("ROLLBACK");}catch{}
      if(error&&typeof error==="object"&&"code" in error){
        if(error.code==="23505")throw new ConflictException("This name is already in use");
        if(error.code==="23503")throw new BadRequestException("Choose an existing eligible Foundation record");
      }
      throw error;
    }finally{client.release();}
  }
  async profile(bearer:string){
    const actor=await this.actor(bearer,"foundation.profile.view");
    const result=await this.db.query<{
      legal_name:string;official_contact:string;postal_address:string;
      legal_registration_ref:string|null;registration_authority:string|null;registration_date:string|null;
      version:number;updated_at:Date;document_legal_details:Record<string,string|null>;
    }>(`SELECT legal_name,official_contact,postal_address,legal_registration_ref,registration_authority,
         registration_date::text,version,updated_at,document_legal_details FROM foundation_profile WHERE root_realm_id=$1`,[actor.realmId]);
    const row=result.rows[0];
    return {profile:row?{
      legalName:row.legal_name,officialContact:row.official_contact,postalAddress:row.postal_address,
      registrationRef:row.legal_registration_ref,registrationAuthority:row.registration_authority,
      registrationDate:row.registration_date,
      organizationType:row.document_legal_details.organizationType??null,organizationPan:row.document_legal_details.organizationPan??null,
      organizationTan:row.document_legal_details.organizationTan??null,organizationGstin:row.document_legal_details.organizationGstin??null,
      registration12ab:row.document_legal_details.registration12ab??null,registration80g:row.document_legal_details.registration80g??null,
      taxDeductionStatus:row.document_legal_details.taxDeductionStatus??null,organizationWebsite:row.document_legal_details.organizationWebsite??null,
      version:row.version,updatedAt:row.updated_at.toISOString()
    }:null};
  }
  async saveProfile(bearer:string,input:Profile){
    if(!input||typeof input!=="object")throw new BadRequestException();
    const legal=documentLegalDetails(input);
    const x={legalName:text(input.legalName,2,180),officialContact:optional(input.officialContact,180)??"",
      postalAddress:optional(input.postalAddress,700)??"",registrationRef:optional(input.registrationRef,120),
      registrationAuthority:optional(input.registrationAuthority,180),registrationDate:date(input.registrationDate),
      expectedVersion:positive(input.expectedVersion,true),...(Object.keys(legal).length?{documentLegalDetails:legal}:{})};
    return this.perform(bearer,"foundation.profile.manage","PROFILE_SAVE",input.requestKey,x,"PROFILE",
      async(client,actor)=>{
        const existing=await client.query<{version:number}>(`
          SELECT version FROM foundation_profile WHERE root_realm_id=$1 FOR UPDATE`,[actor.realmId]);
        const old=existing.rows[0];
        if(!old&&x.expectedVersion!==0||old&&old.version!==x.expectedVersion)
          throw new ConflictException("Foundation profile changed. Refresh before saving.");
        if(!old){
          await client.query(`INSERT INTO foundation_profile
            (root_realm_id,legal_name,official_contact,postal_address,legal_registration_ref,
              registration_authority,registration_date,updated_by,document_legal_details)
            VALUES($1,$2,$3,$4,$5,$6,$7,$8,jsonb_strip_nulls($9::jsonb))`,
            [actor.realmId,x.legalName,x.officialContact,x.postalAddress,
              x.registrationRef,x.registrationAuthority,x.registrationDate,actor.accountId,JSON.stringify(legal)]);
          return {id:actor.realmId,version:1};
        }
        const updated=await client.query<{version:number}>(`
          UPDATE foundation_profile SET legal_name=$2,official_contact=$3,postal_address=$4,
            legal_registration_ref=$5,registration_authority=$6,registration_date=$7,
            updated_by=$8,version=version+1,updated_at=now(),
            document_legal_details=jsonb_strip_nulls(document_legal_details || $9::jsonb)
          WHERE root_realm_id=$1 RETURNING version`,
          [actor.realmId,x.legalName,x.officialContact,x.postalAddress,
            x.registrationRef,x.registrationAuthority,x.registrationDate,actor.accountId,JSON.stringify(legal)]);
        return {id:actor.realmId,version:updated.rows[0].version};
      });
  }
  async areas(bearer:string,level?:string,parentRef?:string,search="",offset=0){
    const actor=await this.actor(bearer,"foundation.geography.view");
    if(level!==undefined&&(typeof level!=="string"||!Object.hasOwn(levelParent,level))||
       typeof search!=="string"||search.length>80||
       (parentRef!==undefined&&(typeof parentRef!=="string"||!UUID.test(parentRef)))||
       !Number.isInteger(offset)||offset<0||offset>50000)
      throw new BadRequestException("Check geography filters");
    const term=search.trim().toLowerCase().replace(/[\\%_]/g,"\\$&");
    const result=await this.db.query<{
      id:string;level:string;parent_area_id:string|null;display_name:string;code:string|null;status:string;version:number;
    }>(`SELECT id,level,parent_area_id,display_name,code,status,version FROM geography_area
      WHERE root_realm_id=$1 AND ($2::text IS NULL OR level=$2)
        AND ($3::uuid IS NULL OR parent_area_id=$3)
        AND ($4='' OR normalized_name LIKE $4 ESCAPE '\\')
      ORDER BY level,display_name,id LIMIT 100 OFFSET $5`,
      [actor.realmId,level??null,parentRef??null,term?"%"+term+"%":"",offset]);
    return {areas:result.rows.map(x=>({
      areaRef:x.id,level:x.level,parentRef:x.parent_area_id,name:x.display_name,code:x.code,
      status:x.status,version:x.version
    })),limit:100,offset,nextOffset:result.rows.length===100?offset+100:null};
  }
  private async checkAreaParent(client:PoolClient,actor:VerifiedFoundationActor,
    level:string,parentRef:string|null,excludeRef?:string):Promise<void>{
    if(!Object.hasOwn(levelParent,level))throw new BadRequestException("Choose a supported geography level");
    if(level==="STATE"){
      if(parentRef)throw new BadRequestException("State cannot have a parent area");
      return;
    }
    if(!parentRef)throw new BadRequestException("Choose a valid parent geography");
    const p=await client.query<{level:string;status:string}>(`
      SELECT level,status FROM geography_area WHERE id=$1 AND root_realm_id=$2 FOR SHARE`,
      [parentRef,actor.realmId]);
    if(!p.rowCount||p.rows[0].status!=="ACTIVE"||!levelParent[level].includes(p.rows[0].level))
      throw new BadRequestException("Choose an active compatible parent area");
    if(excludeRef){
      const cycle=await client.query<{id:string}>(`
        WITH RECURSIVE descendants AS (
          SELECT id FROM geography_area WHERE id=$1 AND root_realm_id=$3
          UNION ALL
          SELECT child.id FROM geography_area child JOIN descendants d ON child.parent_area_id=d.id
            WHERE child.root_realm_id=$3
        ) SELECT id FROM descendants WHERE id=$2 LIMIT 1`,
        [excludeRef,parentRef,actor.realmId]);
      if(cycle.rowCount)throw new ConflictException("A geography area cannot contain itself");
    }
  }
  async createArea(bearer:string,input:Area){
    if(!input||typeof input!=="object")throw new BadRequestException();
    const x={level:text(input.level,3,20),name:text(input.name,2,100),
      parentRef:input.parentRef? id(input.parentRef):null,code:optional(input.code,24)};
    return this.perform(bearer,"foundation.geography.manage","AREA_CREATE",input.requestKey,x,"AREA",
      async(client,actor)=>{
        await this.checkAreaParent(client,actor,x.level,x.parentRef);
        const row=await client.query<{id:string;version:number}>(`
          INSERT INTO geography_area(root_realm_id,level,parent_area_id,display_name,
            normalized_name,code,updated_by)
          VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,version`,
          [actor.realmId,x.level,x.parentRef,x.name,normal(x.name),x.code,actor.accountId]);
        return row.rows[0];
      },true);
  }
  async updateArea(bearer:string,areaRef:string,input:Area){
    id(areaRef);
    if(!input||typeof input!=="object")throw new BadRequestException();
    const x={areaRef,expectedVersion:positive(input.expectedVersion),name:text(input.name,2,100),
      parentRef:input.parentRef? id(input.parentRef):null,code:optional(input.code,24),
      status:input.status??"ACTIVE"};
    if(!["ACTIVE","INACTIVE"].includes(x.status))throw new BadRequestException("Choose a valid status");
    return this.perform(bearer,"foundation.geography.manage","AREA_UPDATE",input.requestKey,x,"AREA",
      async(client,actor)=>{
        const old=await client.query<{level:string;version:number;status:string;parent_area_id:string|null}>(`
          SELECT level,version,status,parent_area_id FROM geography_area WHERE id=$1 AND root_realm_id=$2 FOR UPDATE`,
          [areaRef,actor.realmId]);
        if(!old.rowCount)throw new NotFoundException("Geography area is unavailable");
        if(old.rows[0].version!==x.expectedVersion)throw new ConflictException("Area was changed. Refresh first.");
        await this.checkAreaParent(client,actor,old.rows[0].level,x.parentRef,areaRef);
        // CG-02 US-002 introduces approved branches; a reparent of any
        // referenced ancestor must not silently relocate an active branch.
        if(old.rows[0].parent_area_id!==x.parentRef||x.status==="INACTIVE"){
          const inUse=await client.query(`
            WITH RECURSIVE subtree AS(
              SELECT id FROM geography_area WHERE id=$1 AND root_realm_id=$2
              UNION ALL
              SELECT g.id FROM geography_area g JOIN subtree s ON g.parent_area_id=s.id
              WHERE g.root_realm_id=$2)
            SELECT 1 FROM branch b JOIN subtree s ON s.id=b.geography_area_id
            WHERE b.root_realm_id=$2 AND b.status='ACTIVE' LIMIT 1
          `,[areaRef,actor.realmId]);
          if(inUse.rowCount)
            throw new ConflictException("An active branch uses this location. Reassign it first.");
        }
        if(x.status==="INACTIVE"){
          const active=await client.query(`SELECT 1 FROM geography_area
            WHERE parent_area_id=$1 AND root_realm_id=$2 AND status='ACTIVE' LIMIT 1`,
            [areaRef,actor.realmId]);
          const depts=await client.query(`SELECT 1 FROM department
            WHERE geography_area_id=$1 AND root_realm_id=$2 AND active LIMIT 1`,
            [areaRef,actor.realmId]);
          if(active.rowCount||depts.rowCount)throw new ConflictException("This area is still in use");
        }
        const updated=await client.query<{id:string;version:number}>(`
          UPDATE geography_area SET display_name=$3,normalized_name=$4,parent_area_id=$5,
            code=$6,status=$7,version=version+1,updated_by=$8,updated_at=now()
          WHERE id=$1 AND root_realm_id=$2 RETURNING id,version`,
          [areaRef,actor.realmId,x.name,normal(x.name),x.parentRef,x.code,x.status,actor.accountId]);
        return updated.rows[0];
      },true);
  }
  async departments(bearer:string,search="",kind?:string,offset=0,filters:{
    status?:string;parent?:string;head?:string;from?:string;to?:string;area?:string;state?:string;district?:string;branch?:string;recordRef?:string
  }={}){
    const actor=await this.actor(bearer,"foundation.departments.view");
    if(typeof search!=="string"||search.length>80||(kind!==undefined&&!["DEPARTMENT","COMMITTEE"].includes(kind))||
       !Number.isInteger(offset)||offset<0||offset>50000)
      throw new BadRequestException("Check department filters");
    if(filters.status!==undefined&&!["ACTIVE","INACTIVE"].includes(filters.status))
      throw new BadRequestException("Check department filters");
    const parent=filters.parent===undefined||filters.parent==="NONE"?null:id(filters.parent);
    const head=filters.head===undefined||filters.head==="NONE"?null:id(filters.head);
    const area=filters.area===undefined?null:id(filters.area);
    const state=filters.state===undefined?null:id(filters.state);
    const district=filters.district===undefined?null:id(filters.district);
    const branch=filters.branch===undefined?null:id(filters.branch);
    const recordRef=filters.recordRef===undefined?null:id(filters.recordRef);
    const from=date(filters.from),to=date(filters.to);
    if(from&&to&&from>to)throw new BadRequestException("Check department filters");
    const term=search.trim().toLowerCase().replace(/[\\%_]/g,"\\$&");
    const r=await this.db.query<{
      id:string;kind:string;name:string;description:string;active:boolean;version:number;
      parent_department_id:string|null;geography_area_id:string|null;geography_name:string|null;
      head_account_ref:string|null;opening_date:string|null;parent_name:string|null;
      assigned_count:string;staff_count:string;volunteer_count:string;project_count:string;branch_count:string;
      department_code:string;
    }>(`WITH RECURSIVE state_tree AS (
          SELECT id FROM geography_area WHERE $14::uuid IS NOT NULL AND id=$14 AND root_realm_id=$1
          UNION ALL
          SELECT g.id FROM geography_area g JOIN state_tree st ON g.parent_area_id=st.id WHERE g.root_realm_id=$1
        ), district_tree AS (
          SELECT id FROM geography_area WHERE $15::uuid IS NOT NULL AND id=$15 AND root_realm_id=$1
          UNION ALL
          SELECT g.id FROM geography_area g JOIN district_tree dt ON g.parent_area_id=dt.id WHERE g.root_realm_id=$1
        )
        SELECT d.id,d.department_code,d.kind,d.name,d.description,d.active,d.version,d.parent_department_id,
        d.geography_area_id,geo.display_name AS geography_name,d.head_account_ref,d.opening_date::text,parent.name AS parent_name,
        (SELECT count(DISTINCT assigned.account_ref)::text FROM (
          SELECT p.account_ref FROM department_participation p
          WHERE p.root_realm_id=d.root_realm_id AND p.department_id=d.id AND p.active_until IS NULL
          UNION SELECT d.head_account_ref WHERE d.head_account_ref IS NOT NULL
        ) assigned) AS assigned_count,
        (SELECT count(DISTINCT staff.member_key)::text FROM (
          SELECT 'acc:'||p.account_ref::text AS member_key FROM department_participation p
          WHERE p.root_realm_id=d.root_realm_id AND p.department_id=d.id AND p.active_until IS NULL
          UNION SELECT 'acc:'||d.head_account_ref::text WHERE d.head_account_ref IS NOT NULL
          UNION SELECT COALESCE('acc:'||e.account_ref::text,'emp:'||e.id::text)
            FROM hr_employment_assignment ha JOIN hr_employee e ON e.id=ha.employee_id AND e.root_realm_id=ha.root_realm_id
            WHERE ha.root_realm_id=d.root_realm_id AND ha.department_ref=d.id AND ha.valid_to IS NULL AND e.status IN('ACTIVE','PROBATION')
        ) staff) AS staff_count,
        (SELECT count(*)::text FROM volunteer v
          WHERE v.root_realm_id=d.root_realm_id AND v.department_ref=d.id AND v.status='ACTIVE') AS volunteer_count,
        (SELECT count(*)::text FROM project pr
          WHERE pr.root_realm_id=d.root_realm_id AND pr.department_ref=d.id AND pr.status<>'CANCELLED') AS project_count,
        (SELECT count(*)::text FROM branch_department_link bl
          WHERE bl.root_realm_id=d.root_realm_id AND bl.foundation_department_id=d.id AND bl.ended_at IS NULL) AS branch_count
        FROM department d
        LEFT JOIN department parent ON parent.id=d.parent_department_id
          AND parent.root_realm_id=d.root_realm_id AND parent.scope_kind='FOUNDATION'
        LEFT JOIN geography_area geo ON geo.id=d.geography_area_id AND geo.root_realm_id=d.root_realm_id
        WHERE d.root_realm_id=$1 AND d.scope_kind='FOUNDATION' AND ($2::text IS NULL OR d.kind=$2)
        AND ($3='' OR d.normalized_name LIKE $3 ESCAPE '\\' OR lower(d.description) LIKE $3 ESCAPE '\\' OR lower(d.department_code) LIKE $3 ESCAPE '\\')
        AND ($5::boolean IS NULL OR d.active=$5)
        AND (NOT $6::boolean OR d.parent_department_id IS NOT DISTINCT FROM $7::uuid)
        AND (NOT $8::boolean OR d.head_account_ref IS NOT DISTINCT FROM $9::uuid)
        AND ($10::date IS NULL OR d.opening_date >= $10)
        AND ($11::date IS NULL OR d.opening_date <= $11)
        AND ($12::uuid IS NULL OR d.geography_area_id=$12)
        AND ($13::uuid IS NULL OR d.id=$13)
        AND ($14::uuid IS NULL OR d.geography_area_id IN (SELECT id FROM state_tree))
        AND ($15::uuid IS NULL OR d.geography_area_id IN (SELECT id FROM district_tree))
        AND ($16::uuid IS NULL OR EXISTS(SELECT 1 FROM branch_department_link l WHERE l.root_realm_id=d.root_realm_id AND l.foundation_department_id=d.id AND l.branch_id=$16 AND l.ended_at IS NULL))
        ORDER BY d.name,d.id LIMIT 101 OFFSET $4`,
      [actor.realmId,kind??null,term?"%"+term+"%":"",offset,
       filters.status===undefined?null:filters.status==="ACTIVE",filters.parent!==undefined,parent,
       filters.head!==undefined,head,from,to,area,recordRef,state,district,branch]);
    const page=r.rows.slice(0,100);
    // Read-only CG-01 name projection; no account table imports into the CG-02 owner.
    const count=await this.db.query<{
      total:string;active:string;inactive:string;committees:string;
      assigned_count:string;staff_count:string;volunteer_count:string;project_count:string;
    }>(`
      SELECT count(*)::text AS total,
        count(*) FILTER (WHERE active)::text AS active,
        count(*) FILTER (WHERE NOT active)::text AS inactive,
        count(*) FILTER (WHERE kind='COMMITTEE')::text AS committees,
        (SELECT count(DISTINCT assigned.account_ref)::text FROM (
          SELECT p.account_ref FROM department_participation p JOIN department d
            ON d.id=p.department_id AND d.root_realm_id=p.root_realm_id
          WHERE p.root_realm_id=$1 AND d.scope_kind='FOUNDATION' AND p.active_until IS NULL
          UNION SELECT d.head_account_ref FROM department d
          WHERE d.root_realm_id=$1 AND d.scope_kind='FOUNDATION' AND d.head_account_ref IS NOT NULL
        ) assigned) AS assigned_count,
        (SELECT count(DISTINCT staff.member_key)::text FROM (
          SELECT 'acc:'||p.account_ref::text AS member_key FROM department_participation p JOIN department d
            ON d.id=p.department_id AND d.root_realm_id=p.root_realm_id
          WHERE p.root_realm_id=$1 AND d.scope_kind='FOUNDATION' AND p.active_until IS NULL
          UNION SELECT 'acc:'||d.head_account_ref::text FROM department d
          WHERE d.root_realm_id=$1 AND d.scope_kind='FOUNDATION' AND d.head_account_ref IS NOT NULL
          UNION SELECT COALESCE('acc:'||e.account_ref::text,'emp:'||e.id::text)
            FROM hr_employment_assignment ha JOIN hr_employee e ON e.id=ha.employee_id AND e.root_realm_id=ha.root_realm_id
            JOIN department d ON d.id=ha.department_ref AND d.root_realm_id=ha.root_realm_id
            WHERE ha.root_realm_id=$1 AND d.scope_kind='FOUNDATION' AND ha.valid_to IS NULL AND e.status IN('ACTIVE','PROBATION')
        ) staff) AS staff_count,
        (SELECT count(*)::text FROM volunteer v JOIN department d ON d.id=v.department_ref AND d.root_realm_id=v.root_realm_id
          WHERE v.root_realm_id=$1 AND d.scope_kind='FOUNDATION' AND v.status='ACTIVE') AS volunteer_count,
        (SELECT count(*)::text FROM project pr JOIN department d ON d.id=pr.department_ref AND d.root_realm_id=pr.root_realm_id
          WHERE pr.root_realm_id=$1 AND d.scope_kind='FOUNDATION' AND pr.status<>'CANCELLED') AS project_count
      FROM department WHERE root_realm_id=$1 AND scope_kind='FOUNDATION'`,[actor.realmId]);
    // Rank the entire permitted Foundation department directory, not a filtered or paginated client list.
    const ranked=recordRef?{rows:[]}:await this.db.query<{departmentRef:string;name:string;staffCount:number}>(`
      SELECT d.id AS "departmentRef",d.name,((SELECT count(DISTINCT staff.member_key)::text FROM (
          SELECT 'acc:'||p.account_ref::text AS member_key FROM department_participation p
          WHERE p.root_realm_id=d.root_realm_id AND p.department_id=d.id AND p.active_until IS NULL
          UNION SELECT 'acc:'||d.head_account_ref::text WHERE d.head_account_ref IS NOT NULL
          UNION SELECT COALESCE('acc:'||e.account_ref::text,'emp:'||e.id::text)
            FROM hr_employment_assignment ha JOIN hr_employee e ON e.id=ha.employee_id AND e.root_realm_id=ha.root_realm_id
            WHERE ha.root_realm_id=d.root_realm_id AND ha.department_ref=d.id AND ha.valid_to IS NULL AND e.status IN('ACTIVE','PROBATION')
        ) staff))::int AS "staffCount"
      FROM department d WHERE d.root_realm_id=$1 AND d.scope_kind='FOUNDATION'
      ORDER BY "staffCount" DESC,d.name,d.id LIMIT 5`,[actor.realmId]);
    const recent=recordRef?{rows:[]}:await this.db.query<{action:string;at:Date;department_name:string|null}>(`
      SELECT e.action,e.at,d.name AS department_name
      FROM foundation_event e
      LEFT JOIN department d ON d.id=e.entity_ref AND d.root_realm_id=e.root_realm_id AND d.scope_kind='FOUNDATION'
      WHERE e.root_realm_id=$1 AND e.entity_kind='DEPARTMENT'
      ORDER BY e.at DESC,e.id DESC LIMIT 6`,[actor.realmId]);
    const labelClient=await this.db.connect();
    let labels:Record<string,string>;
    try{
      labels=await this.identity.accountLabels(labelClient,actor,
        page.flatMap(d=>d.head_account_ref?[d.head_account_ref]:[]));
    }finally{labelClient.release();}
    return {departments:page.map(d=>({
      departmentRef:d.id,departmentCode:d.department_code,kind:d.kind,name:d.name,description:d.description,
      active:d.active,version:d.version,parentRef:d.parent_department_id,
      geographyRef:d.geography_area_id,geographyName:d.geography_name,headAccountRef:d.head_account_ref,
      headDisplayName:d.head_account_ref?labels[d.head_account_ref]??null:null,
      openingDate:d.opening_date,scope:"Foundation",
      parentName:d.parent_name,assignedOfficeholders:Number(d.assigned_count),
      staffCount:Number(d.staff_count),volunteerCount:Number(d.volunteer_count),
      projectCount:Number(d.project_count),branchCount:Number(d.branch_count)
    })),limit:100,offset,nextOffset:r.rows.length>100&&offset<50000?offset+100:null,summary:{
      total:Number(count.rows[0].total),active:Number(count.rows[0].active),
      inactive:Number(count.rows[0].inactive),committees:Number(count.rows[0].committees),
      assignedOfficeholders:Number(count.rows[0].assigned_count),
      staffCount:Number(count.rows[0].staff_count),
      volunteerCount:Number(count.rows[0].volunteer_count),
      projectCount:Number(count.rows[0].project_count),topDepartments:ranked.rows
    },recentActivities:recent.rows.map(x=>({
      action:x.action,departmentName:x.department_name??"Department",recordedAt:x.at.toISOString()
    }))};
  }
  async department(bearer:string,departmentRef:string){
    const result=await this.departments(bearer,"",undefined,0,{recordRef:id(departmentRef)});
    const department=result.departments[0];
    if(!department)throw new NotFoundException("Department is unavailable");
    const actor=await this.actor(bearer,"foundation.departments.view");
    const children=await this.db.query<{id:string;name:string;kind:string;active:boolean}>(`
      SELECT id,name,kind,active FROM department WHERE root_realm_id=$1
        AND scope_kind='FOUNDATION' AND parent_department_id=$2
      ORDER BY name,id LIMIT 101
    `,[actor.realmId,department.departmentRef]);
    const linkedBranches=await this.db.query<{branch_id:string;name:string;branch_code:string;status:string}>(`
      SELECT b.id AS branch_id,b.name,b.branch_code,b.status
      FROM branch_department_link l JOIN branch b ON b.id=l.branch_id AND b.root_realm_id=l.root_realm_id
      WHERE l.root_realm_id=$1 AND l.foundation_department_id=$2 AND l.ended_at IS NULL
      ORDER BY b.name,b.id LIMIT 50
    `,[actor.realmId,department.departmentRef]);
    return {department,qrMatrix:businessQr(department.departmentCode),
      subdepartments:children.rows.slice(0,100).map(d=>({departmentRef:d.id,name:d.name,kind:d.kind,active:d.active})),
      moreSubdepartments:children.rows.length>100,
      linkedBranches:linkedBranches.rows.map(b=>({branchRef:b.branch_id,branchName:b.name,branchCode:b.branch_code,status:b.status}))};
  }
  /** CG19 reads the current Foundation owner, not an upload-supplied identity. */
  async guardDepartmentEvidence(client:PoolClient,actor:VerifiedFoundationActor,departmentRef:string,expected:number|null,write:boolean){
    await this.identity.assertCurrent(client,actor,"foundation.departments.view");
    if(write)await this.identity.assertCurrent(client,actor,"foundation.departments.manage");
    const row=(await client.query<{id:string;version:number;active:boolean}>(`
      SELECT id,version,active FROM department WHERE root_realm_id=$1 AND id=$2 AND scope_kind='FOUNDATION' FOR SHARE
    `,[actor.realmId,id(departmentRef)])).rows[0];
    if(!row)throw new NotFoundException("Department unavailable");
    if(write&&(!row.active||expected!==row.version))throw new ConflictException("Refresh the active department before uploading.");
    return row;
  }
  private async departmentSources(client:PoolClient,actor:VerifiedFoundationActor,
    geographyRef:string|null,parentRef:string|null,headRef:string|null,excludeRef?:string){
    if(geographyRef){
      const area=await client.query(`SELECT 1 FROM geography_area WHERE id=$1
        AND root_realm_id=$2 AND status='ACTIVE' FOR SHARE`,[geographyRef,actor.realmId]);
      if(!area.rowCount)throw new BadRequestException("Choose an active Foundation location");
    }
    if(parentRef){
      const parent=await client.query(`SELECT 1 FROM department WHERE id=$1
        AND root_realm_id=$2 AND scope_kind='FOUNDATION' AND active=true FOR SHARE`,[parentRef,actor.realmId]);
      if(!parent.rowCount)throw new BadRequestException("Choose an active Foundation department");
      if(excludeRef){
        const found=await client.query(`
          WITH RECURSIVE descendants AS (
            SELECT id FROM department WHERE id=$1 AND root_realm_id=$3
            UNION ALL SELECT child.id FROM department child JOIN descendants d
              ON child.parent_department_id=d.id WHERE child.root_realm_id=$3)
          SELECT id FROM descendants WHERE id=$2 LIMIT 1`,
          [excludeRef,parentRef,actor.realmId]);
        if(found.rowCount)throw new ConflictException("A department cannot become its own parent");
      }
    }
    if(headRef)await this.identity.eligibleOfficeholder(client,actor,headRef);
  }
  private departmentDraftFields(input:Department):DepartmentDraftFields{
    if(!input||typeof input!=="object"||Array.isArray(input))throw new BadRequestException("Check department details");
    const branchRefs:string[]=[];
    if(input.branchRefs!==undefined){
      if(!Array.isArray(input.branchRefs)||input.branchRefs.length>20)throw new BadRequestException("Check selected branches");
      for(const b of input.branchRefs){const ref=id(b);if(!branchRefs.includes(ref))branchRefs.push(ref);}
    }
    const teamMembers:DraftTeamInput[]=[];
    if(input.teamMembers!==undefined){
      if(!Array.isArray(input.teamMembers)||input.teamMembers.length>30)throw new BadRequestException("Check staged team members");
      const seen=new Set<string>();
      for(const m of input.teamMembers){
        if(!m||typeof m!=="object"||Array.isArray(m))throw new BadRequestException("Check staged team member");
        const accountRef=id(m.accountRef),officeRole=text(m.officeRole,2,80);
        const key=accountRef+":"+officeRole.toLowerCase();
        if(seen.has(key))throw new BadRequestException("Duplicate team member role");
        seen.add(key);teamMembers.push({accountRef,officeRole});
      }
    }
    const projectAllocations:{projectRef:string;allocatedBudgetMinor:string|null}[]=[];
    if(input.projectAllocations!==undefined){
      if(!Array.isArray(input.projectAllocations)||input.projectAllocations.length>25)throw new BadRequestException("Check staged projects");
      const seen=new Set<string>();
      for(const p of input.projectAllocations){
        if(!p||typeof p!=="object"||Array.isArray(p))throw new BadRequestException("Check staged project");
        const projectRef=id(p.projectRef);
        if(seen.has(projectRef))throw new BadRequestException("Duplicate project selected");
        seen.add(projectRef);
        let allocatedBudgetMinor:string|null=null;
        if(p.allocatedBudgetMinor!==undefined&&p.allocatedBudgetMinor!==null&&p.allocatedBudgetMinor!==""){
          if(typeof p.allocatedBudgetMinor!=="string"||!/^[0-9]{1,14}$/.test(p.allocatedBudgetMinor))throw new BadRequestException("Check project budget allocation");
          allocatedBudgetMinor=p.allocatedBudgetMinor;
        }
        projectAllocations.push({projectRef,allocatedBudgetMinor});
      }
    }
    const stageReviewers:[string|null,string|null,string|null]=[null,null,null];
    if(input.stageReviewers!==undefined){
      if(!Array.isArray(input.stageReviewers)||input.stageReviewers.length!==3)throw new BadRequestException("Check assigned stage reviewers");
      for(let i=0;i<3;i++)stageReviewers[i]=input.stageReviewers[i]?id(input.stageReviewers[i]):null;
      const chosen=stageReviewers.filter((v):v is string=>v!==null);
      if(new Set(chosen).size!==chosen.length)throw new BadRequestException("Choose a distinct reviewer for each stage");
    }
    const x={name:text(input.name,2,100),kind:input.kind,description:optional(input.description,800)??"",
      openingDate:date(input.openingDate),geographyRef:input.geographyRef?id(input.geographyRef):null,
      parentRef:input.parentRef?id(input.parentRef):null,headRef:input.headAccountRef?id(input.headAccountRef):null,
      branchRefs,teamMembers,projectAllocations,stageReviewers};
    if(!["DEPARTMENT","COMMITTEE"].includes(x.kind))throw new BadRequestException("Select department or committee");
    return x;
  }
  private async validateDraftStaging(client:PoolClient,actor:VerifiedFoundationActor,x:DepartmentDraftFields,creatorRef?:string){
    if(x.headRef||x.teamMembers.length)await this.identity.assertCurrent(client,actor,"foundation.departments.assign");
    await this.departmentSources(client,actor,x.geographyRef,x.parentRef,x.headRef);
    for(const m of x.teamMembers)await this.identity.eligibleOfficeholder(client,actor,m.accountRef);
    if(x.branchRefs.length){
      await this.identity.assertCurrent(client,actor,"foundation.branches.manage");
      for(const b of x.branchRefs){
        const ok=await client.query(`SELECT 1 FROM branch WHERE id=$1 AND root_realm_id=$2 AND status='ACTIVE' FOR SHARE`,[b,actor.realmId]);
        if(!ok.rowCount)throw new BadRequestException("Choose active Foundation branches");
      }
    }
    if(x.projectAllocations.length){
      await this.identity.assertCurrent(client,actor,"projects.view");
      await this.identity.assertCurrent(client,actor,"projects.manage");
      for(const p of x.projectAllocations){
        const ok=await client.query(`SELECT 1 FROM project WHERE id=$1 AND root_realm_id=$2 AND department_ref IS NULL AND status NOT IN('COMPLETED','CANCELLED') FOR SHARE`,[p.projectRef,actor.realmId]);
        if(!ok.rowCount)throw new ConflictException("Selected project is unavailable or already mapped");
      }
    }
    const selfRef=creatorRef??actor.accountId;
    if(x.stageReviewers.some(r=>r===selfRef))throw new BadRequestException("The department creator cannot be assigned as a reviewer");
  }
  private async applyCreatedAssociations(client:PoolClient,actor:VerifiedFoundationActor,departmentId:string,departmentCode:string,x:DepartmentDraftFields){
    for(const m of x.teamMembers??[]){
      await this.identity.eligibleOfficeholder(client,actor,m.accountRef);
      await client.query(`INSERT INTO department_participation(root_realm_id,department_id,account_ref,office_role,created_by)
        VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,[actor.realmId,departmentId,m.accountRef,m.officeRole,actor.accountId]);
    }
    for(const b of x.branchRefs??[]){
      const br=await client.query(`SELECT 1 FROM branch WHERE id=$1 AND root_realm_id=$2 AND status='ACTIVE' FOR SHARE`,[b,actor.realmId]);
      if(!br.rowCount)throw new ConflictException("A selected branch is no longer active");
      await client.query(`INSERT INTO branch_department_link(root_realm_id,branch_id,foundation_department_id,linked_by)
        VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING`,[actor.realmId,b,departmentId,actor.accountId]);
    }
    for(const p of x.projectAllocations??[]){
      const pr=(await client.query<{id:string;status:string;version:number;department_ref:string|null}>(
        `SELECT id,status,version,department_ref FROM project WHERE root_realm_id=$1 AND id=$2 FOR UPDATE`,
        [actor.realmId,p.projectRef])).rows[0];
      if(!pr||pr.department_ref!==null||["COMPLETED","CANCELLED"].includes(pr.status))
        throw new ConflictException("A staged project is no longer available for mapping");
      const next=(await client.query<{version:number}>(
        `UPDATE project SET department_ref=$3,planned_budget_minor=COALESCE($4::bigint,planned_budget_minor),
           version=version+1,updated_at=clock_timestamp()
         WHERE root_realm_id=$1 AND id=$2 AND version=$5 RETURNING version`,
        [actor.realmId,p.projectRef,departmentId,p.allocatedBudgetMinor,pr.version])).rows[0];
      if(!next)throw new ConflictException("Project changed during department approval");
      const eventKey=randomUUID();
      await client.query(
        `INSERT INTO project_event(root_realm_id,project_id,actor_ref,request_key,payload_digest,action,result_version,prior_status,resulting_status,reason,prior_department_ref,resulting_department_ref)
         VALUES($1,$2,$3,$4,$5,'DEPARTMENT_CHANGE',$6,$7,$7,$8,NULL,$9)`,
        [actor.realmId,p.projectRef,actor.accountId,eventKey,digest(JSON.stringify({departmentId,p})),next.version,pr.status,"Mapped on department creation · "+departmentCode,departmentId]);
    }
  }
  private async createDepartmentRecord(client:PoolClient,actor:VerifiedFoundationActor,x:DepartmentDraftFields){
    if(x.headRef)await this.identity.assertCurrent(client,actor,"foundation.departments.assign");
    await this.departmentSources(client,actor,x.geographyRef,x.parentRef,x.headRef);
    const row=await client.query<{id:string;version:number;department_code:string}>(`
      INSERT INTO department(root_realm_id,kind,name,normalized_name,description,opening_date,
        geography_area_id,parent_department_id,head_account_ref,updated_by)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id,version,department_code`,
      [actor.realmId,x.kind,x.name,normal(x.name),x.description,x.openingDate,
       x.geographyRef,x.parentRef,x.headRef,actor.accountId]);
    await this.applyCreatedAssociations(client,actor,row.rows[0].id,row.rows[0].department_code,x);
    return {id:row.rows[0].id,version:row.rows[0].version};
  }
  async saveDepartmentDraft(bearer:string,draftRef:string|null,input:Department){
    if(draftRef)id(draftRef);
    const payload=this.departmentDraftFields(input),expected=draftRef?positive(input.expectedVersion):0;
    return this.perform(bearer,"foundation.departments.manage","DEPARTMENT_DRAFT_SAVE",input.requestKey,{draftRef,expected,payload},"DEPARTMENT_DRAFT",async(client,actor)=>{
      await this.validateDraftStaging(client,actor,payload);
      const fingerprint=digest(JSON.stringify(payload));
      let row:{id:string;version:number}|undefined;
      if(draftRef){
        row=(await client.query<{id:string;version:number}>(`UPDATE cg02_department_draft SET version=version+1,status='DRAFT',updated_at=now()
          WHERE root_realm_id=$1 AND id=$2 AND creator_ref=$3 AND version=$4 AND status IN('DRAFT','RETURNED','REJECTED') RETURNING id,version`,
          [actor.realmId,draftRef,actor.accountId,expected])).rows[0];
      }else{
        row=(await client.query<{id:string;version:number}>(`INSERT INTO cg02_department_draft(root_realm_id,creator_ref) VALUES($1,$2) RETURNING id,version`,[actor.realmId,actor.accountId])).rows[0];
      }
      if(!row)throw new ConflictException("Draft changed or cannot be edited.");
      await client.query(`INSERT INTO cg02_department_draft_revision(root_realm_id,draft_id,version,payload,source_digest)
        VALUES($1,$2,$3,$4::jsonb,$5)`,[actor.realmId,row.id,row.version,JSON.stringify(payload),fingerprint]);
      return row;
    },true);
  }
  async guardDepartmentDraft(client:PoolClient,actor:VerifiedFoundationActor,draftRef:string,write:boolean){
    await this.identity.assertCurrent(client,actor,"foundation.departments.view");
    const row=(await client.query<DepartmentDraftRow>(`SELECT d.id,d.creator_ref,d.status,d.version,d.department_ref,r.payload,r.source_digest
      FROM cg02_department_draft d JOIN cg02_department_draft_revision r ON r.root_realm_id=d.root_realm_id AND r.draft_id=d.id AND r.version=d.version
      WHERE d.root_realm_id=$1 AND d.id=$2 `+(write?"FOR UPDATE OF d":"FOR SHARE OF d"),[actor.realmId,id(draftRef)])).rows[0];
    if(!row)throw new NotFoundException("Department draft unavailable");
    return row;
  }
  async submitDepartmentDraftSource(client:PoolClient,actor:VerifiedFoundationActor,draftRef:string,expected:number){
    await this.identity.assertCurrent(client,actor,"foundation.departments.manage");
    const row=await this.guardDepartmentDraft(client,actor,draftRef,true);
    if(row.creator_ref!==actor.accountId||row.version!==expected||row.status!=="DRAFT")throw new ConflictException("Draft changed or cannot be submitted");
    const normalized:DepartmentDraftFields={
      ...row.payload,
      branchRefs:row.payload.branchRefs??[],
      teamMembers:row.payload.teamMembers??[],
      projectAllocations:row.payload.projectAllocations??[],
      stageReviewers:row.payload.stageReviewers??[null,null,null]
    };
    await this.validateDraftStaging(client,actor,normalized,row.creator_ref);
    await client.query("UPDATE cg02_department_draft SET status='SUBMITTED',updated_at=now() WHERE root_realm_id=$1 AND id=$2",[actor.realmId,row.id]);
    return {...row,payload:normalized};
  }
  async applyDepartmentDraftDecision(client:PoolClient,actor:VerifiedFoundationActor,draftRef:string,expected:number,fingerprint:string,caseRef:string,action:"APPROVE"|"RETURN"|"REJECT"){
    const row=await this.guardDepartmentDraft(client,actor,draftRef,true);
    if(row.status!=="SUBMITTED"||row.version!==expected||row.source_digest!==fingerprint||row.creator_ref===actor.accountId)throw new ConflictException("Original submitted draft changed");
    let departmentRef:string|null=null;
    if(action==="APPROVE"){
      await this.identity.assertCurrent(client,actor,"foundation.departments.manage");
      const created=await this.createDepartmentRecord(client,actor,row.payload);
      departmentRef=created.id;
      const cmd=await this.command(client,actor,"DEPARTMENT_CREATE",caseRef,{approvedDraft:draftRef,expected,fingerprint});
      if(!cmd.id||cmd.replay)throw new ConflictException("Original department creation changed");
      await client.query("INSERT INTO foundation_event(root_realm_id,actor_ref,entity_kind,entity_ref,action,version,command_ref) VALUES($1,$2,'DEPARTMENT',$3,'DEPARTMENT_CREATE',$4,$5)",[actor.realmId,actor.accountId,created.id,created.version,cmd.id]);
      await client.query("UPDATE foundation_command SET result_ref=$2,result_version=$3 WHERE id=$1",[cmd.id,created.id,created.version]);
    }
    await client.query("UPDATE cg02_department_draft SET status=$3,department_ref=$4,updated_at=now() WHERE root_realm_id=$1 AND id=$2",[actor.realmId,draftRef,action==="APPROVE"?"APPROVED":action==="RETURN"?"RETURNED":"REJECTED",departmentRef]);
    return departmentRef;
  }
  async createDepartment(bearer:string,input:Department){
    const x=this.departmentDraftFields(input);
    return this.perform(bearer,"foundation.departments.manage","DEPARTMENT_CREATE",input.requestKey,x,"DEPARTMENT",
      (client,actor)=>this.createDepartmentRecord(client,actor,x),true);
  }
  async updateDepartment(bearer:string,departmentRef:string,input:Department){
    id(departmentRef);
    if(!input||typeof input!=="object")throw new BadRequestException();
    const x={departmentRef,expectedVersion:positive(input.expectedVersion),name:text(input.name,2,100),
      kind:input.kind,description:optional(input.description,800)??"",
      openingDate:date(input.openingDate),geographyRef:input.geographyRef?id(input.geographyRef):null,
      parentRef:input.parentRef?id(input.parentRef):null,headRef:input.headAccountRef?id(input.headAccountRef):null,
      active:input.active??true};
    if(!["DEPARTMENT","COMMITTEE"].includes(x.kind)||typeof x.active!=="boolean")
      throw new BadRequestException("Check Foundation department details");
    return this.perform(bearer,"foundation.departments.manage","DEPARTMENT_UPDATE",input.requestKey,x,"DEPARTMENT",
      async(client,actor)=>{
        const old=await client.query<{version:number;head_account_ref:string|null}>(`
          SELECT version,head_account_ref FROM department WHERE id=$1 AND root_realm_id=$2 AND scope_kind='FOUNDATION' FOR UPDATE`,
          [departmentRef,actor.realmId]);
        if(!old.rowCount)throw new NotFoundException("Department is unavailable");
        if(old.rows[0].version!==x.expectedVersion)throw new ConflictException("Department was changed. Refresh.");
        if(x.headRef!==old.rows[0].head_account_ref)
          await this.identity.assertCurrent(client,actor,"foundation.departments.assign");
        await this.departmentSources(client,actor,x.geographyRef,x.parentRef,x.headRef,departmentRef);
        if(!x.active){
          const active=await client.query(`SELECT 1 FROM department
            WHERE root_realm_id=$1 AND scope_kind='FOUNDATION' AND parent_department_id=$2 AND active LIMIT 1`,
            [actor.realmId,departmentRef]);
          if(active.rowCount)throw new ConflictException("This department has active subdepartments");
        }
        const row=await client.query<{id:string;version:number}>(`
          UPDATE department SET name=$3,normalized_name=$4,kind=$5,description=$6,
            opening_date=$7,geography_area_id=$8,parent_department_id=$9,
            head_account_ref=$10,active=$11,version=version+1,updated_at=now(),updated_by=$12
          WHERE id=$1 AND root_realm_id=$2 RETURNING id,version`,
          [departmentRef,actor.realmId,x.name,normal(x.name),x.kind,x.description,x.openingDate,
            x.geographyRef,x.parentRef,x.headRef,x.active,actor.accountId]);
        return row.rows[0];
      },true);
  }
  async officeholderOptions(bearer:string,search=""){
    const actor=await this.actor(bearer,"foundation.departments.assign");
    if(typeof search!=="string"||search.length>80)throw new BadRequestException("Check the staff search");
    const client=await this.db.connect();
    try{
      await this.identity.assertCurrent(client,actor,"foundation.departments.assign");
      return {options:await this.identity.eligibleOfficeholderOptions(client,actor,search)};
    }finally{client.release();}
  }
  async addParticipant(bearer:string,departmentRef:string,input:Participant){
    id(departmentRef);
    if(!input||typeof input!=="object")throw new BadRequestException();
    const x={departmentRef,accountRef:id(input.accountRef),officeRole:text(input.officeRole,2,80)};
    return this.perform(bearer,"foundation.departments.assign","PARTICIPANT_ADD",input.requestKey,x,"PARTICIPANT",
      async(client,actor)=>{
        const dep=await client.query(`SELECT 1 FROM department WHERE root_realm_id=$1
          AND id=$2 AND scope_kind='FOUNDATION' AND active FOR SHARE`,[actor.realmId,departmentRef]);
        if(!dep.rowCount)throw new NotFoundException("This department is unavailable");
        await this.identity.eligibleOfficeholder(client,actor,x.accountRef);
        const row=await client.query<{id:string}>(`
          INSERT INTO department_participation(root_realm_id,department_id,account_ref,office_role,created_by)
          VALUES($1,$2,$3,$4,$5) RETURNING id`,
          [actor.realmId,departmentRef,x.accountRef,x.officeRole,actor.accountId]);
        return {id:row.rows[0].id,version:1};
      },true);
  }
  async participants(bearer:string,departmentRef:string){
    id(departmentRef);
    const actor=await this.actor(bearer,"foundation.departments.view");
    const exists=await this.db.query(`SELECT 1 FROM department WHERE root_realm_id=$1 AND id=$2 AND scope_kind='FOUNDATION'`,
      [actor.realmId,departmentRef]);
    if(!exists.rowCount)throw new NotFoundException("Department unavailable");
    const rows=await this.db.query<{id:string;account_ref:string;office_role:string;active_from:Date;active_until:Date|null}>(`
      SELECT id,account_ref,office_role,active_from,active_until FROM department_participation
      WHERE root_realm_id=$1 AND department_id=$2 ORDER BY active_from DESC,id DESC LIMIT 100`,
      [actor.realmId,departmentRef]);
    const labelClient=await this.db.connect();
    let labels:Record<string,string>;
    try{
      labels=await this.identity.accountLabels(labelClient,actor,
        rows.rows.map(row=>row.account_ref));
    }finally{labelClient.release();}
    return {participants:rows.rows.map(x=>({
      participationRef:x.id,accountRef:x.account_ref,displayName:labels[x.account_ref]??null,
      officeRole:x.office_role,
      activeFrom:x.active_from.toISOString(),activeUntil:x.active_until?.toISOString()??null
    })),limit:100};
  }
  async endParticipant(bearer:string,departmentRef:string,participationRef:string,requestKey:string){
    id(departmentRef);id(participationRef);
    return this.perform(bearer,"foundation.departments.assign","PARTICIPANT_END",requestKey,
      {departmentRef,participationRef},"PARTICIPANT",
      async(client,actor)=>{
        const dep=await client.query(`SELECT 1 FROM department
          WHERE id=$1 AND root_realm_id=$2 AND scope_kind='FOUNDATION' FOR SHARE`,[departmentRef,actor.realmId]);
        if(!dep.rowCount)throw new NotFoundException("Department is unavailable");
        const done=await client.query<{id:string}>(`
          UPDATE department_participation SET active_until=now()
          WHERE id=$1 AND root_realm_id=$2 AND department_id=$3 AND active_until IS NULL
          RETURNING id`,[participationRef,actor.realmId,departmentRef]);
        if(!done.rowCount)throw new ConflictException("This officeholder assignment has changed");
        return {id:done.rows[0].id,version:2};
      },true);
  }
  async departmentComments(bearer:string,departmentRef:string,offset=0){
    id(departmentRef);
    if(!Number.isInteger(offset)||offset<0||offset>50000)throw new BadRequestException("Check the comments page");
    const actor=await this.actor(bearer,"foundation.departments.view");
    const exists=await this.db.query(`SELECT 1 FROM department WHERE root_realm_id=$1 AND id=$2 AND scope_kind='FOUNDATION'`,[actor.realmId,departmentRef]);
    if(!exists.rowCount)throw new NotFoundException("Department unavailable");
    const result=await this.db.query<{id:string;actor_ref:string;comment_text:string;at:Date}>(`
      SELECT id,actor_ref,comment_text,at FROM foundation_event
      WHERE root_realm_id=$1 AND entity_kind='DEPARTMENT' AND entity_ref=$2 AND action='DEPARTMENT_COMMENT_ADD'
      ORDER BY at DESC,id DESC LIMIT 51 OFFSET $3`,[actor.realmId,departmentRef,offset]);
    const rows=result.rows.slice(0,50);
    const client=await this.db.connect();
    try{
      const labels=await this.identity.accountLabels(client,actor,rows.map(x=>x.actor_ref));
      return {comments:rows.map(x=>({commentRef:x.id,author:labels[x.actor_ref]??"Staff account",message:x.comment_text,recordedAt:x.at.toISOString()})),
        nextOffset:result.rows.length>50?offset+50:null};
    }finally{client.release();}
  }
  async addDepartmentComment(bearer:string,departmentRef:string,input:{requestKey:string;message:string}){
    id(departmentRef);
    if(!input||typeof input!=="object"||Array.isArray(input))throw new BadRequestException("Enter a comment");
    const message=text(input.message,1,2000);
    return this.perform(bearer,"foundation.departments.manage","DEPARTMENT_COMMENT_ADD",input.requestKey,
      {departmentRef,message},"DEPARTMENT",async(client,actor)=>{
        const row=await client.query<{id:string;version:number}>(`
          SELECT id,version FROM department WHERE root_realm_id=$1 AND id=$2 AND scope_kind='FOUNDATION' FOR SHARE`,[actor.realmId,departmentRef]);
        if(!row.rowCount)throw new NotFoundException("Department unavailable");
        return row.rows[0];
      },false,message);
  }
  async lookupChange(bearer:string,action:string,requestKey:string){
    id(requestKey);
    const actions:Record<string,string>={
      PROFILE_SAVE:"foundation.profile.manage",AREA_CREATE:"foundation.geography.manage",
      AREA_UPDATE:"foundation.geography.manage",DEPARTMENT_CREATE:"foundation.departments.manage",
      DEPARTMENT_UPDATE:"foundation.departments.manage",PARTICIPANT_ADD:"foundation.departments.assign",
      PARTICIPANT_END:"foundation.departments.assign",DEPARTMENT_COMMENT_ADD:"foundation.departments.manage",DEPARTMENT_DRAFT_SAVE:"foundation.departments.manage"
    };
    const permission=actions[action];
    if(!permission)throw new BadRequestException("This change type is not supported");
    const actor=await this.actor(bearer,permission);
    const rows=await this.db.query<{result_ref:string|null;result_version:number|null}>(`
      SELECT result_ref,result_version FROM foundation_command
      WHERE root_realm_id=$1 AND actor_ref=$2 AND action=$3 AND request_key=$4`,
      [actor.realmId,actor.accountId,action,requestKey]);
    const row=rows.rows[0];
    return {status:row?.result_ref&&row.result_version!==null?"CONFIRMED":"NOT_CONFIRMED",
      ...(row?.result_ref&&row.result_version!==null?
        {recordRef:row.result_ref,version:row.result_version}:{}),
      message:row?.result_ref?"The original change is recorded. Refresh the information.":
        "This change has not been confirmed. Refresh before trying again."};
  }

  async history(bearer:string,entityKind:string,entityRef:string){
    if(!(entityKind==="PROFILE"&&entityRef==="self"))id(entityRef);
    const grant:Record<string,string>={
      PROFILE:"foundation.profile.view",AREA:"foundation.geography.view",
      DEPARTMENT:"foundation.departments.view",PARTICIPANT:"foundation.departments.view"
    };
    const permission=grant[entityKind];
    if(!permission)throw new BadRequestException("Unsupported Foundation history");
    const actor=await this.actor(bearer,permission);
    if(entityKind==="PROFILE"&&entityRef!=="self")
      throw new BadRequestException("Choose a Foundation history item");
    const effectiveRef=entityKind==="PROFILE"?actor.realmId:entityRef;
    const records=await this.db.query<{action:string;version:number;at:Date}>(`
      SELECT action,version,at FROM foundation_event WHERE root_realm_id=$1
        AND entity_kind=$2 AND entity_ref=$3
      ORDER BY at DESC,id DESC LIMIT 60`,[actor.realmId,entityKind,effectiveRef]);
    return {events:records.rows.map(x=>({action:x.action,version:x.version,recordedAt:x.at.toISOString()})),limit:60};
  }
  async exportPage(bearer:string,kind:string,offset=0){
    if(!["AREAS","DEPARTMENTS"].includes(kind)||!Number.isInteger(offset)||offset<0||offset>50000)
      throw new BadRequestException("Choose an available Foundation export");
    const permission=kind==="AREAS"?"foundation.geography.view":"foundation.departments.view";
    const actor=await this.actor(bearer,permission);
    let heading:string[];
    let rows:string[][];
    if(kind==="AREAS"){
      const result=await this.db.query<{display_name:string;level:string;parent_name:string|null;status:string}>(`
        SELECT a.display_name,a.level,parent.display_name AS parent_name,a.status
        FROM geography_area a LEFT JOIN geography_area parent ON parent.id=a.parent_area_id
          AND parent.root_realm_id=a.root_realm_id
        WHERE a.root_realm_id=$1 ORDER BY a.level,a.display_name,a.id LIMIT 250 OFFSET $2`,
        [actor.realmId,offset]);
      heading=["Area","Level","Parent","Status"];
      rows=result.rows.map(x=>[x.display_name,x.level,x.parent_name??"Foundation",x.status]);
    }else{
      const result=await this.db.query<{
        department_code:string;name:string;kind:string;parent_name:string|null;active:boolean;
        staff_count:string;volunteer_count:string;project_count:string;opening_date:string|null;
      }>(`
        SELECT d.department_code,d.name,d.kind,parent.name AS parent_name,d.active,d.opening_date::text,
          (SELECT count(DISTINCT staff.member_key)::text FROM (
            SELECT 'acc:'||p.account_ref::text AS member_key FROM department_participation p
            WHERE p.root_realm_id=d.root_realm_id AND p.department_id=d.id AND p.active_until IS NULL
            UNION SELECT 'acc:'||d.head_account_ref::text WHERE d.head_account_ref IS NOT NULL
            UNION SELECT COALESCE('acc:'||e.account_ref::text,'emp:'||e.id::text)
              FROM hr_employment_assignment ha JOIN hr_employee e ON e.id=ha.employee_id AND e.root_realm_id=ha.root_realm_id
              WHERE ha.root_realm_id=d.root_realm_id AND ha.department_ref=d.id AND ha.valid_to IS NULL AND e.status IN('ACTIVE','PROBATION')
          ) staff) AS staff_count,
          (SELECT count(*)::text FROM volunteer v WHERE v.root_realm_id=d.root_realm_id AND v.department_ref=d.id AND v.status='ACTIVE') AS volunteer_count,
          (SELECT count(*)::text FROM project pr WHERE pr.root_realm_id=d.root_realm_id AND pr.department_ref=d.id AND pr.status<>'CANCELLED') AS project_count
        FROM department d
        LEFT JOIN department parent ON parent.id=d.parent_department_id
          AND parent.root_realm_id=d.root_realm_id
        WHERE d.root_realm_id=$1 AND d.scope_kind='FOUNDATION' ORDER BY d.name,d.id LIMIT 250 OFFSET $2`,
        [actor.realmId,offset]);
      heading=["Department Code","Name","Type","Parent","Status","Staff","Volunteers","Projects","Opening Date"];
      rows=result.rows.map(x=>[x.department_code,x.name,x.kind,x.parent_name??"Foundation",x.active?"Active":"Inactive",x.staff_count,x.volunteer_count,x.project_count,x.opening_date??""]);
    }
    const cell=(value:string)=>{
      const safe=/^[=+@\-\t\r]/.test(value)?"'"+value:value;
      return '"'+safe.replace(/"/g,'""')+'"';
    };
    const csv=[heading,...rows].map(row=>row.map(cell).join(",")).join("\r\n")+"\r\n";
    return {filename:kind==="AREAS"?"Foundation-areas.csv":"Foundation-departments.csv",
      csv,count:rows.length,limit:250,offset,nextOffset:rows.length===250?offset+250:null};
  }

}
