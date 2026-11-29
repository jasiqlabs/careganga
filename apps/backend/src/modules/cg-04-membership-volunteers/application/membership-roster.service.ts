import {BadRequestException,ConflictException,ForbiddenException,Inject,Injectable,NotFoundException} from "@nestjs/common";
import {createHash} from "node:crypto";
import type {Pool,PoolClient} from "pg";
import {DATABASE} from "../../../core/infrastructure/database.module";
import {SessionService} from "../../cg-01-identity-access/application/session.service";
import {FoundationStructureIdentityFacade} from "../../cg-01-identity-access/application/foundation-structure-identity.facade";
import type {VerifiedFoundationActor as Actor} from "../../cg-01-identity-access/public-api";
import {BranchSourceFacade} from "../../cg-02-foundation-structure/application/branch-source.facade";
import {MembershipApprovalService} from "../../cg-03-registration-approvals/application/membership-approval.service";
import {MembershipFeesService} from "../../cg-09-finance-accounting/application/membership-fees.service";
import {memberReferralSummary} from "../../cg-13-referrals-rewards/application/committed-referral.source";
import {object,plain,uuid} from "../domain/tier-input";
import {parseMemberLifecycle,nextMemberStatus} from "../domain/member-lifecycle-input";
import {parseMemberStaffIntake} from "../domain/member-staff-intake-input";
import {rosterCsvCell} from "../domain/roster-csv-cell";
type Filter={includeApplications:boolean;q:string;status:string;category:string;feeClass:string;joinedFrom:string|null;joinedTo:string|null;branch:string|null;tier:string;state:string;at:string|null;id:string|null};
type Row={recordKind?:"MEMBER"|"APPLICATION";reviewReference?:string|null;version:number|null;ref:string;memberNumber:string;name:string;email:string|null;mobile:string;plan:string;category:string;joinedOn:string;expiresOn:string|null;status:string;city:string;district:string;state:string;branch:string|null;createdAt:string};
const categories=["ALL","ANNUAL","LIFETIME","HONORARY","STUDENT","OTHER"];
const statuses=["ALL","ACTIVE","EXPIRED","SUSPENDED","CANCELLED","PENDING"];
const feeClasses=["ALL","GENERAL","PAID"];
function joinDate(value:unknown,label:string):string|null{
 if(value===undefined||value===null||value==="")return null;
 if(typeof value!=="string"||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value))throw new BadRequestException("Choose a valid "+label+" date.");
 const d=new Date(value+"T00:00:00.000Z");
 if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==value)throw new BadRequestException("Choose a valid "+label+" date.");
 return value;
}
function read(raw:unknown):Filter{
 const x=object(raw,["q","status","category","feeClass","joinedFrom","joinedTo","branch","tier","state","cursor","includeApplications"]),status=x.status??"ALL",category=x.category??"ALL",feeClass=x.feeClass??"ALL";
 if(typeof status!=="string"||!statuses.includes(status))throw new BadRequestException("Choose a valid membership status.");
 if(typeof category!=="string"||!categories.includes(category))throw new BadRequestException("Choose a valid membership category.");
 if(typeof feeClass!=="string"||!feeClasses.includes(feeClass))throw new BadRequestException("Choose a valid general or paid membership filter.");
 const joinedFrom=joinDate(x.joinedFrom,"start"),joinedTo=joinDate(x.joinedTo,"end");
 if(joinedFrom&&joinedTo&&joinedFrom>joinedTo)throw new BadRequestException("The start date cannot be after the end date.");
 let at:string|null=null,id:string|null=null;
 if(x.cursor!==undefined&&x.cursor!==""){
  if(typeof x.cursor!=="string"||x.cursor.length>256)throw new BadRequestException("Reset the membership roster filters.");
  try{const d=JSON.parse(Buffer.from(x.cursor,"base64url").toString()) as {at?:string;id?:string};
   if(typeof d.at!=="string"||!Number.isFinite(Date.parse(d.at))||typeof d.id!=="string")throw Error();
   at=d.at;id=uuid(d.id);
  }catch{throw new BadRequestException("Reset the membership roster filters.");}
 }
 if(x.includeApplications!==undefined&&x.includeApplications!=="1"&&x.includeApplications!=="0")throw new BadRequestException("Choose a valid member directory mode.");
 return {includeApplications:x.includeApplications==="1",q:plain(x.q??"",0,100,"member search").toLowerCase(),status,category,feeClass,joinedFrom,joinedTo,branch:x.branch?uuid(x.branch):null,tier:plain(x.tier??"",0,100,"membership tier"),state:plain(x.state??"",0,200,"state"),at,id};
}
const cols=[
 'm.version,m.id AS ref,m.member_no AS "memberNumber",m.display_name AS name',
 'a.contact_email AS email,a.contact_mobile AS mobile,v.name AS plan,v.category',
 "((m.created_at AT TIME ZONE 'Asia/Kolkata')::date)::text AS \"joinedOn\",t.expires_on::text AS \"expiresOn\"",
 "CASE WHEN m.status<>'ACTIVE' THEN m.status WHEN t.expires_on<=(now() AT TIME ZONE 'Asia/Kolkata')::date THEN 'EXPIRED' ELSE 'ACTIVE' END AS status",
 'a.city,g.display_name AS district,st.display_name AS state,b.name AS branch,m.created_at AS "createdAt"'
].join(",");
const joins=[
 ' FROM member m JOIN membership_application a ON a.root_realm_id=m.root_realm_id AND a.id=m.original_application_id',
 ' JOIN geography_area g ON g.root_realm_id=a.root_realm_id AND g.id=a.district_ref',
 ' JOIN geography_area st ON st.root_realm_id=a.root_realm_id AND st.id=a.state_ref',
 " JOIN LATERAL (SELECT x.* FROM membership_term x WHERE x.root_realm_id=m.root_realm_id AND x.member_id=m.id AND x.starts_on<=(now() AT TIME ZONE 'Asia/Kolkata')::date ORDER BY x.starts_on DESC,x.id DESC LIMIT 1) t ON true",
 ' JOIN membership_tier_version v ON v.root_realm_id=t.root_realm_id AND v.id=t.tier_version_id',
 ' LEFT JOIN branch b ON b.root_realm_id=m.root_realm_id AND b.id=m.branch_ref'
].join("");
const where=[
 ' WHERE m.root_realm_id=$1 AND ($3::boolean OR m.branch_ref=ANY($2::uuid[]))',
 ' AND ($7::uuid IS NULL OR m.branch_ref=$7)',
 " AND ($4='ALL' OR (CASE WHEN m.status<>'ACTIVE' THEN m.status WHEN t.expires_on<=(now() AT TIME ZONE 'Asia/Kolkata')::date THEN 'EXPIRED' ELSE 'ACTIVE' END)=$4)",
 " AND ($5='ALL' OR v.category=$5)",
 " AND ($6='' OR strpos(lower(m.member_no),$6)>0 OR strpos(lower(m.display_name),$6)>0 OR strpos(lower(a.contact_mobile),$6)>0 OR strpos(lower(coalesce(a.contact_email,'')),$6)>0)",
 " AND ($8='ALL' OR ($8='GENERAL' AND t.fee_minor=0) OR ($8='PAID' AND t.fee_minor>0))",
 " AND ($9::date IS NULL OR m.created_at>=($9::date::timestamp AT TIME ZONE 'Asia/Kolkata'))",
 " AND ($10::date IS NULL OR m.created_at < (($10::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata'))",
 " AND ($11=\'\' OR v.name=$11) AND ($12=\'\' OR st.display_name=$12)"
].join("");
@Injectable()
export class MembershipRosterService{
 constructor(@Inject(DATABASE)private readonly db:Pool,private readonly sessions:SessionService,
  private readonly identity:FoundationStructureIdentityFacade,private readonly branches:BranchSourceFacade,private readonly fees:MembershipFeesService,private readonly approval:MembershipApprovalService){}
 private async run<T>(token:string,permission:string,fn:(tx:PoolClient,a:Actor)=>Promise<T>,readOnly:boolean){
  const a=await this.sessions.requireAction(token,permission),tx=await this.db.connect();
  try{await tx.query(readOnly?"BEGIN ISOLATION LEVEL REPEATABLE READ":"BEGIN");
   await this.identity.assertCurrent(tx,a,permission);const v=await fn(tx,a);await tx.query("COMMIT");return v;
  }catch(e){try{await tx.query("ROLLBACK");}catch{}throw e;}finally{tx.release();}
 }
 private async rows(tx:PoolClient,a:Actor,f:Filter,exporting:boolean){
  const scope=await this.branches.projectBranchScope(tx,a),allowed=scope.branches.map(v=>v.value);
  if(f.branch&&!scope.all&&!allowed.includes(f.branch))throw new ForbiddenException("That branch is outside your membership scope.");
  const args=[a.realmId,allowed,scope.all,f.status,f.category,f.q,f.branch,f.feeClass,f.joinedFrom,f.joinedTo,f.tier,f.state];
  const canReviewApplications=!exporting&&f.includeApplications&&scope.all&&await this.approval.directoryAccessInTx(tx,a);
  if(f.status==="PENDING"&&!canReviewApplications)throw new ForbiddenException("Protected Foundation application review authority is required.");
  let rs;
  if(canReviewApplications){
   const pending=`SELECT version,ref,"memberNumber",name,email,mobile,plan,category,"joinedOn","expiresOn",status,city,district,state,branch,"createdAt","recordKind","reviewReference"
    FROM (${this.approval.directoryPendingSource()}) p
    WHERE ($4='ALL' OR $4='PENDING') AND ($5='ALL' OR category=$5)
     AND ($6='' OR strpos(lower("memberNumber"),$6)>0 OR strpos(lower(name),$6)>0 OR strpos(lower(mobile),$6)>0 OR strpos(lower(coalesce(email,'')),$6)>0 OR strpos(lower("reviewReference"),$6)>0)
     AND ($7::uuid IS NULL OR "branchRef"=$7)
     AND ($8='ALL' OR ($8='GENERAL' AND "feeMinor"=0) OR ($8='PAID' AND "feeMinor">0))
     AND ($9::date IS NULL OR "createdAt">=($9::date::timestamp AT TIME ZONE 'Asia/Kolkata'))
     AND ($10::date IS NULL OR "createdAt"<(($10::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata'))
     AND ($11='' OR plan=$11) AND ($12='' OR state=$12)`;
   rs=await tx.query<Row>(`SELECT * FROM (SELECT ${cols},'MEMBER'::text AS "recordKind",NULL::text AS "reviewReference"${joins}${where} UNION ALL ${pending}) d
    WHERE ($13::timestamptz IS NULL OR ("createdAt",ref)<($13::timestamptz,$14::uuid))
    ORDER BY "createdAt" DESC,ref DESC LIMIT 26`,[...args,f.at,f.id]);
  }else{
   const order=" ORDER BY m.created_at DESC,m.id DESC LIMIT "+(exporting?"501":"26");
   const extra=exporting?"":" AND ($13::timestamptz IS NULL OR (m.created_at,m.id)<($13::timestamptz,$14::uuid))";
   rs=await tx.query<Row>("SELECT "+cols+joins+where+extra+order,exporting?args:[...args,f.at,f.id]);
  }
  const rows=rs.rows.slice(0,exporting?501:25),last=rows.at(-1);
  const nextCursor=!exporting&&rs.rows.length>25&&last?Buffer.from(JSON.stringify({at:last.createdAt,id:last.ref})).toString("base64url"):null;
  return {rows,nextCursor,hasMore:rs.rows.length>25&&!exporting,canReviewApplications,branchOptions:scope.branches.map(({value,label})=>({value,label}))};
 }
 private async overview(tx:PoolClient,a:Actor){
  const scope=await this.branches.projectBranchScope(tx,a);
  const args=[a.realmId,scope.all,scope.branches.map(x=>x.value)];
  const scoped=" WHERE m.root_realm_id=$1 AND ($2::boolean OR m.branch_ref=ANY($3::uuid[]))";
  const q=await tx.query<{status:string;category:string;plan:string;tier_ref:string;total:number;new_month:number;prior_month:number}>([
   "SELECT state.status,v.category,v.name AS plan,v.tier_id AS tier_ref,count(*)::integer AS total,",
   "count(*) FILTER(WHERE (m.created_at AT TIME ZONE 'Asia/Kolkata') >= date_trunc('month',now() AT TIME ZONE 'Asia/Kolkata'))::integer AS new_month,",
   "count(*) FILTER(WHERE (m.created_at AT TIME ZONE 'Asia/Kolkata') >= date_trunc('month',now() AT TIME ZONE 'Asia/Kolkata')-interval '1 month' AND (m.created_at AT TIME ZONE 'Asia/Kolkata') < date_trunc('month',now() AT TIME ZONE 'Asia/Kolkata'))::integer AS prior_month",
   joins,
   "CROSS JOIN LATERAL (SELECT CASE WHEN m.status<>'ACTIVE' THEN m.status WHEN t.expires_on<=(now() AT TIME ZONE 'Asia/Kolkata')::date THEN 'EXPIRED' ELSE 'ACTIVE' END AS status) state",
   scoped,
   "GROUP BY state.status,v.category,v.name,v.tier_id"
  ].join(" "),args);
  const stateRows=await tx.query<{name:string}>("SELECT DISTINCT st.display_name AS name"+joins+scoped+" ORDER BY name",args);
  const byCategory:Record<string,number>={},byTier:Record<string,number>=Object.create(null),byTierRef:Record<string,number>=Object.create(null);
  let total=0,active=0,expired=0,cancelled=0,suspended=0,newThisMonth=0,previousMonth=0;
  for(const item of q.rows){const n=Number(item.total);total+=n;byCategory[item.category]=(byCategory[item.category]??0)+n;byTier[item.plan]=(byTier[item.plan]??0)+n;byTierRef[item.tier_ref]=(byTierRef[item.tier_ref]??0)+n;
   newThisMonth+=Number(item.new_month);previousMonth+=Number(item.prior_month);
   if(item.status==="ACTIVE")active+=n;
   else if(item.status==="EXPIRED")expired+=n;
   else if(item.status==="CANCELLED")cancelled+=n;
   else if(item.status==="SUSPENDED")suspended+=n;
  }
  return {total,active,expired,cancelled,suspended,byCategory,byTier,byTierRef,newThisMonth,previousMonth,stateOptions:stateRows.rows.map(x=>x.name)};
 }
 /** MIS scope comes from the owner, not finance or an arbitrary request UUID. */
 async misOptions(token:string){
  return this.run(token,"membership.members.view",async(tx,a)=>{
   const scope=await this.branches.projectBranchScope(tx,a);
   return {branches:scope.branches.map(({value,label})=>({ref:value,name:label}))};
  },true);
 }
 /** Aggregate only; original approved enrollment and consent, no private roster rows. */
 async misCounts(token:string,branch?:string,from?:string,to?:string){
  const f=read({branch,joinedFrom:from,joinedTo:to});
  if(Boolean(f.joinedFrom)!==Boolean(f.joinedTo)||f.joinedFrom&&f.joinedTo&&Date.parse(f.joinedTo)-Date.parse(f.joinedFrom)>366*86400000)throw new BadRequestException("Choose a bounded enrollment date range.");
  return this.run(token,"membership.members.view",async(tx,a)=>{
   const scope=await this.branches.projectBranchScope(tx,a);
   if(f.branch)await this.branches.projectBranch(tx,a,f.branch);
   const rows=(await tx.query<{status:string;total:number}>(`
    SELECT CASE WHEN m.status<>'ACTIVE' THEN m.status
     WHEN term.expires_on<=(now() AT TIME ZONE 'Asia/Kolkata')::date THEN 'EXPIRED' ELSE 'ACTIVE' END status,count(*)::int total
    FROM member m
    JOIN membership_application app ON app.root_realm_id=m.root_realm_id AND app.id=m.original_application_id
     AND app.applicant_account_ref=m.account_ref AND app.status='APPROVED'
     AND app.consent_version='MEMBERSHIP_V1' AND app.consented_at IS NOT NULL
    JOIN LATERAL (SELECT t.expires_on FROM membership_term t WHERE t.root_realm_id=m.root_realm_id AND t.member_id=m.id
     AND t.starts_on<=(now() AT TIME ZONE 'Asia/Kolkata')::date ORDER BY t.starts_on DESC,t.id DESC LIMIT 1) term ON true
    WHERE m.root_realm_id=$1 AND (($2::boolean AND m.branch_ref IS NULL) OR m.branch_ref=ANY($3::uuid[]))
     AND ($4::uuid IS NULL OR m.branch_ref=$4)
     AND ($5::date IS NULL OR m.created_at>=($5::date::timestamp AT TIME ZONE 'Asia/Kolkata'))
     AND ($6::date IS NULL OR m.created_at<(($6::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata'))
    GROUP BY 1`,[a.realmId,scope.all,scope.branches.map(x=>x.value),f.branch,f.joinedFrom,f.joinedTo])).rows;
   const result={total:0,active:0,expired:0,cancelled:0,suspended:0};
   for(const row of rows){
    const key=row.status.toLowerCase();
    if(!["active","expired","cancelled","suspended"].includes(key)||!Number.isSafeInteger(row.total)||row.total<0)throw Error("Invalid roster count");
    result[key as "active"|"expired"|"cancelled"|"suspended"]+=row.total;result.total+=row.total;
   }
   return {...result,sourceAsOf:(await tx.query<{at:Date}>("SELECT transaction_timestamp() AS at")).rows[0].at.toISOString()};
  },true);
 }
 async summary(token:string){return this.run(token,"membership.members.view",(tx,a)=>this.overview(tx,a),true);}
 private async canManage(tx:PoolClient,a:Actor){
  try{
   await this.identity.assertCurrent(tx,a,"membership.applications.review");
   await this.intakeAuthority(tx,a);
   return !!(await tx.query("SELECT 1 FROM account_role ar JOIN role r ON r.realm_id=ar.realm_id AND r.id=ar.role_id AND r.active AND r.is_protected WHERE ar.realm_id=$1 AND ar.account_id=$2 AND ar.revoked_at IS NULL",[a.realmId,a.accountId])).rowCount;
  }catch(e){if(e instanceof ForbiddenException)return false;throw e;}
 }
 async detail(token:string,rawRef:string){
  const ref=uuid(rawRef);
  return this.run(token,"membership.members.view",async(tx,a)=>{
   const scope=await this.branches.projectBranchScope(tx,a);
   const row=(await tx.query<Row&{applicationNumber:string;currentApplicationNumber:string;currentApplicationRef:string;validFrom:string;feeMinor:string;currency:string}>(
    "SELECT "+cols+',a.application_ref AS "applicationNumber",term_app.application_ref AS "currentApplicationNumber",term_app.id AS "currentApplicationRef",t.starts_on::text AS "validFrom",t.fee_minor::text AS "feeMinor",t.currency'+joins+
    " JOIN membership_application term_app ON term_app.root_realm_id=t.root_realm_id AND term_app.id=t.original_application_id"+
    " WHERE m.root_realm_id=$1 AND ($2::boolean OR m.branch_ref=ANY($3::uuid[])) AND m.id=$4",
    [a.realmId,scope.all,scope.branches.map(x=>x.value),ref])).rows[0];
   if(!row)throw new NotFoundException("Member record unavailable.");
   const {createdAt,currentApplicationRef,...detail}=row;
   const canManage=await this.canManage(tx,a);
   const [terms,activity]=await Promise.all([
    tx.query(`SELECT v.name AS plan,v.category,t.fee_minor::text AS "feeMinor",t.currency,t.starts_on::text AS "startsOn",t.expires_on::text AS "expiresOn",app.application_ref AS "applicationNumber",t.created_at AS "recordedAt"
     FROM membership_term t JOIN membership_tier_version v ON v.root_realm_id=t.root_realm_id AND v.id=t.tier_version_id
     JOIN membership_application app ON app.root_realm_id=t.root_realm_id AND app.id=t.original_application_id
     WHERE t.root_realm_id=$1 AND t.member_id=$2 ORDER BY t.starts_on DESC,t.id DESC LIMIT 26`,[a.realmId,ref]),
    tx.query(`SELECT kind,"occurredAt" FROM (
      SELECT effect_kind AS kind,applied_at AS "occurredAt" FROM membership_application_effect WHERE root_realm_id=$1 AND member_id=$2
      UNION ALL SELECT batch.action,batch.created_at FROM member_lifecycle_event e JOIN member_lifecycle_batch batch ON batch.root_realm_id=e.root_realm_id AND batch.request_key=e.request_key
      WHERE e.root_realm_id=$1 AND e.member_id=$2
     ) history ORDER BY "occurredAt" DESC LIMIT 25`,[a.realmId,ref])
   ]);
   let profile:null|{dateOfBirth:string|null;gender:string|null;bloodGroup:string|null;address:string;pinCode:string;blockMunicipality:string|null}=null;
   let notes:{ref:string;note:string;author:string;createdAt:string}[]=[];
   if(canManage){
    profile=(await tx.query<{dateOfBirth:string|null;gender:string|null;bloodGroup:string|null;address:string;pinCode:string;blockMunicipality:string|null}>(`SELECT app.date_of_birth::text AS "dateOfBirth",app.gender,app.blood_group AS "bloodGroup",app.address_text AS address,app.pin_code AS "pinCode",app.block_municipality AS "blockMunicipality"
     FROM membership_term term JOIN membership_application app ON app.root_realm_id=term.root_realm_id AND app.id=term.original_application_id
     WHERE term.root_realm_id=$1 AND term.member_id=$2 AND term.starts_on<=(now() AT TIME ZONE 'Asia/Kolkata')::date ORDER BY term.starts_on DESC,term.id DESC LIMIT 1`,[a.realmId,ref])).rows[0]??null;
    notes=(await tx.query<{ref:string;note:string;author:string;createdAt:string}>(`SELECT n.id AS ref,n.note,acc.display_name AS author,n.created_at AS "createdAt" FROM member_staff_note n JOIN account acc ON acc.realm_id=n.root_realm_id AND acc.id=n.actor_ref
     WHERE n.root_realm_id=$1 AND n.member_id=$2 ORDER BY n.created_at DESC,n.id DESC LIMIT 25`,[a.realmId,ref])).rows;
   }
   const payment=canManage?await this.fees.statusInTx(tx,a.realmId,currentApplicationRef):null;
   const referrals=canManage?await memberReferralSummary(tx,a.realmId,ref):null;
   return {...detail,canManage,profile,notes,payment,referrals,terms:terms.rows.slice(0,25),termsHasMore:terms.rows.length>25,activity:activity.rows};
  },true);
 }
 private async recentActivity(tx:PoolClient,a:Actor){
  const scope=await this.branches.projectBranchScope(tx,a);
  const result=await tx.query<{memberNumber:string;name:string;kind:"ACTIVATE"|"RENEW";occurredAt:Date}>(`
   SELECT m.member_no AS "memberNumber",m.display_name AS name,e.effect_kind AS kind,e.applied_at AS "occurredAt"
   FROM membership_application_effect e
   JOIN member m ON m.root_realm_id=e.root_realm_id AND m.id=e.member_id
   WHERE m.root_realm_id=$1 AND ($2::boolean OR m.branch_ref=ANY($3::uuid[]))
   ORDER BY e.applied_at DESC,e.application_id DESC LIMIT 5`,[a.realmId,scope.all,scope.branches.map(x=>x.value)]);
  return result.rows.map(row=>({...row,occurredAt:row.occurredAt.toISOString()}));
 }
 async list(token:string,raw:unknown){
  const filter=read(raw);
  return this.run(token,"membership.members.view",async(tx,a)=>{
   const page=await this.rows(tx,a,filter,false);
   const overview=await this.overview(tx,a);
   const pending=page.canReviewApplications?(await tx.query<{total:number}>("SELECT count(*)::integer AS total FROM ("+this.approval.directoryPendingSource()+") p",[a.realmId])).rows[0].total:undefined;
   return {items:page.rows.map(({createdAt,...r})=>r),nextCursor:page.nextCursor,hasMore:page.hasMore,branchOptions:page.branchOptions,overview:{...overview,pending},recentActivity:await this.recentActivity(tx,a),canManage:await this.canManage(tx,a),canReviewApplications:page.canReviewApplications};
  },true);
 }
 private async intakeAuthority(tx:PoolClient,a:Actor){
  await this.identity.assertCurrent(tx,a,"membership.members.view");
  await this.identity.assertCurrent(tx,a,"approvals.review");
  const scope=await this.branches.projectBranchScope(tx,a);
  if(!scope.all)throw new ForbiddenException("Only Foundation-wide member managers may intake unassigned candidates.");
  if(!(await tx.query("SELECT 1 FROM access_realm WHERE id=$1 AND realm_key='FOUNDATION_ROOT'",[a.realmId])).rowCount)
   throw new ForbiddenException("Only current Foundation authority may intake member drafts.");
 }
 private async knownIntakeContacts(tx:PoolClient,realm:string,contacts:string[]){
  const found=await tx.query<{contact_mobile:string}>(`SELECT contact_mobile FROM member_staff_intake_draft
    WHERE root_realm_id=$1 AND contact_mobile=ANY($2::text[]) AND (linked_application_id IS NOT NULL OR expires_at>now())
    UNION SELECT contact_mobile FROM membership_application
    WHERE root_realm_id=$1 AND contact_mobile=ANY($2::text[])`,[realm,contacts]);
  return new Set(found.rows.map(r=>r.contact_mobile));
 }
 async previewImport(token:string,raw:unknown){
  const rows=parseMemberStaffIntake(raw);
  return this.run(token,"membership.applications.review",async(tx,a)=>{
   await this.intakeAuthority(tx,a);
   const known=await this.knownIntakeContacts(tx,a.realmId,rows.map(r=>r.mobile));
   return {rows:rows.map(r=>({...r,alreadyImported:known.has(r.mobile)})),
    rowCount:rows.length,newCount:rows.length-known.size,alreadyImported:known.size,
    message:"Preview only. Candidates are unverified and cannot receive approval, a role or a card."};
  },true);
 }
 async importDrafts(token:string,raw:unknown){
  const rows=parseMemberStaffIntake(raw);
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw new BadRequestException("Check original import request.");
  const requestKey=uuid((raw as Record<string,unknown>).requestKey);
  const digest=createHash("sha256").update(JSON.stringify(["CG04_MEMBER_STAFF_DRAFT_V1",rows])).digest("hex");
  return this.run(token,"membership.applications.review",async(tx,a)=>{
   await this.intakeAuthority(tx,a);
   await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",["CG04:MEMBER_STAFF_INTAKE:"+a.realmId]);
   // Serialize same-contact self-registration versus staff import; sort to prevent deadlock.
   for(const mobile of rows.map(r=>r.mobile).sort())await tx.query(
    "SELECT pg_advisory_xact_lock(hashtextextended($1,0))",["CG04:MEMBER_PHONE:"+a.realmId+":"+mobile]);
   const prior=(await tx.query<{payload_digest:string;row_count:number;imported_count:number}>(
    "SELECT payload_digest,row_count,imported_count FROM member_staff_import_batch WHERE root_realm_id=$1 AND actor_ref=$2 AND request_key=$3",
    [a.realmId,a.accountId,requestKey])).rows[0];
   if(prior){
    if(prior.payload_digest!==digest)throw new ConflictException("The original import request was used for different candidates. Refresh first.");
    return {confirmed:true,replayed:true,rowCount:prior.row_count,importedCount:prior.imported_count,skippedCount:prior.row_count-prior.imported_count};
   }
   // A previously consented application is never replaced by an unverified staff draft.
   // Reclaim expired unlinked intake contacts only; immutable batch history is retained.
   await tx.query(`DELETE FROM member_staff_intake_draft WHERE root_realm_id=$1
    AND linked_application_id IS NULL AND expires_at<=now()`,[a.realmId]);
   const known=await this.knownIntakeContacts(tx,a.realmId,rows.map(r=>r.mobile));
   const fresh=rows.filter(r=>!known.has(r.mobile));
   const batch=(await tx.query<{id:string}>(`INSERT INTO member_staff_import_batch
    (root_realm_id,actor_ref,request_key,payload_digest,row_count,imported_count)
    VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,
    [a.realmId,a.accountId,requestKey,digest,rows.length,fresh.length])).rows[0];
   for(const candidate of fresh)await tx.query(`INSERT INTO member_staff_intake_draft
    (root_realm_id,batch_id,first_name,last_name,contact_mobile,city)
    VALUES($1,$2,$3,$4,$5,$6)`,[a.realmId,batch.id,candidate.firstName,candidate.lastName,candidate.mobile,candidate.city]);
   return {confirmed:true,replayed:false,rowCount:rows.length,importedCount:fresh.length,skippedCount:rows.length-fresh.length};
  },false);
 }
 async intakeDrafts(token:string){
  return this.run(token,"membership.applications.review",async(tx,a)=>{
   await this.intakeAuthority(tx,a);
   const rows=(await tx.query<{ref:string;firstName:string;lastName:string;mobile:string;city:string;createdAt:Date}>(`
    SELECT id AS ref,first_name AS "firstName",last_name AS "lastName",
     contact_mobile AS mobile,city,created_at AS "createdAt"
    FROM member_staff_intake_draft
    WHERE root_realm_id=$1 AND linked_application_id IS NULL AND expires_at>now()
    ORDER BY created_at DESC,id DESC LIMIT 100`,[a.realmId])).rows;
   return {items:rows,status:"UNVERIFIED_DRAFT",hasMore:rows.length===100};
  },true);
 }

 async addNote(token:string,raw:unknown){
  const x=object(raw,["memberRef","requestKey","note"]),memberRef=uuid(x.memberRef),key=uuid(x.requestKey),note=plain(x.note,3,500,"staff note");
  return this.run(token,"membership.applications.review",async(tx,a)=>{
   if(!await this.canManage(tx,a))throw new ForbiddenException("Protected Foundation member authority required.");
   if(!(await tx.query("SELECT 1 FROM member WHERE root_realm_id=$1 AND id=$2 AND account_ref<>$3 FOR SHARE",[a.realmId,memberRef,a.accountId])).rowCount)throw new NotFoundException("Member record unavailable.");
   const inserted=await tx.query("INSERT INTO member_staff_note(root_realm_id,member_id,actor_ref,request_key,note) VALUES($1,$2,$3,$4,$5) ON CONFLICT(root_realm_id,actor_ref,request_key) DO NOTHING RETURNING id",[a.realmId,memberRef,a.accountId,key,note]);
   if(!inserted.rowCount){const previous=(await tx.query<{member_id:string;note:string}>("SELECT member_id,note FROM member_staff_note WHERE root_realm_id=$1 AND actor_ref=$2 AND request_key=$3",[a.realmId,a.accountId,key])).rows[0];if(previous?.member_id!==memberRef||previous.note!==note)throw new ConflictException("The original note request changed. Refresh before retrying.");}
   return {confirmed:true,replayed:!inserted.rowCount};
  },false);
 }
 async lifecycle(token:string,raw:unknown){
  const d=parseMemberLifecycle(raw),actor=await this.sessions.requireAction(token,"membership.applications.review");
  await this.sessions.limitFoundationRootProof(actor);
  const digest=createHash("sha256").update(JSON.stringify([d.action,d.reason,d.members])).digest("hex");
  return this.run(token,"membership.applications.review",async(tx,a)=>{
   await this.intakeAuthority(tx,a);
   await this.sessions.requireFreshFoundationRootProof(tx,a,d.currentPassword);
   await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",["CG04:MEMBER_LIFECYCLE:"+a.realmId+":"+d.requestKey]);
   const prior=(await tx.query<{actor_ref:string;payload_digest:string;row_count:number}>("SELECT actor_ref,payload_digest,row_count FROM member_lifecycle_batch WHERE root_realm_id=$1 AND request_key=$2",[a.realmId,d.requestKey])).rows[0];
   if(prior){if(prior.actor_ref!==a.accountId||prior.payload_digest!==digest)throw new ConflictException("This action changed. Refresh and check the original request.");return {confirmed:true,replayed:true,updated:prior.row_count};}
   const rows=(await tx.query<{id:string;account_ref:string;status:string;version:number}>("SELECT id,account_ref,status,version FROM member WHERE root_realm_id=$1 AND id=ANY($2::uuid[]) ORDER BY id FOR UPDATE",[a.realmId,d.members.map(m=>m.ref)])).rows;
   if(rows.length!==d.members.length||rows.some(row=>row.account_ref===a.accountId||row.version!==d.members.find(m=>m.ref===row.id)?.expectedVersion||!nextMemberStatus(row.status,d.action)))throw new ConflictException("One or more selected memberships changed or cannot use this action. Refresh the list.");
   await tx.query("INSERT INTO member_lifecycle_batch(root_realm_id,request_key,actor_ref,payload_digest,action,reason,row_count) VALUES($1,$2,$3,$4,$5,$6,$7)",[a.realmId,d.requestKey,a.accountId,digest,d.action,d.reason,rows.length]);
   for(const row of rows){
    const next=nextMemberStatus(row.status,d.action)!;
    await tx.query("INSERT INTO member_lifecycle_event(root_realm_id,member_id,request_key,prior_version,result_version,prior_status,next_status) VALUES($1,$2,$3,$4,$5,$6,$7)",[a.realmId,row.id,d.requestKey,row.version,row.version+1,row.status,next]);
    await tx.query("UPDATE member SET status=$3,version=version+1 WHERE root_realm_id=$1 AND id=$2 AND version=$4",[a.realmId,row.id,next,row.version]);
   }
   return {confirmed:true,replayed:false,updated:rows.length};
  },false);
 }
 async export(token:string,raw:unknown){
  const filter=read(raw);if(filter.status==="PENDING"||filter.includeApplications)throw new BadRequestException("Export approved members separately from protected applications.");if(filter.at)throw new BadRequestException("Export the filtered roster without a page cursor.");
  await this.sessions.requireAction(token,"membership.members.view");
  return this.run(token,"membership.members.export",async(tx,a)=>{
   await this.identity.assertCurrent(tx,a,"membership.members.view");
   const page=await this.rows(tx,a,filter,true);
   if(page.rows.length>500)throw new BadRequestException("More than 500 members. Narrow filters before export.");
   const header=["Member number","Name","Email","Mobile","Plan","Category","Joined","Expires","Status","City","District","Branch"];
   const rows=page.rows.map(x=>[x.memberNumber,x.name,x.email,x.mobile,x.plan,x.category,x.joinedOn,x.expiresOn,x.status,x.city,x.district,x.branch].map(rosterCsvCell).join(","));
   const csv=[header.map(rosterCsvCell).join(","),...rows].join("\r\n");
   const scopeDigest=createHash("sha256").update(JSON.stringify([a.realmId,a.accountId,filter.q,filter.status,filter.category,filter.feeClass,filter.joinedFrom,filter.joinedTo,filter.branch,filter.tier,filter.state])).digest("hex");
   await tx.query("INSERT INTO membership_member_export_audit(root_realm_id,actor_ref,exported_rows,scope_digest) VALUES($1,$2,$3,$4)",[a.realmId,a.accountId,page.rows.length,scopeDigest]);
   return {csv,rows:page.rows.length};
  },false);
 }
}
