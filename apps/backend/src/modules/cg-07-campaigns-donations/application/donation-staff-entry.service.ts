import {BadRequestException,ForbiddenException,Inject,Injectable,NotFoundException} from "@nestjs/common";
import {randomUUID} from "node:crypto";
import type {Pool,PoolClient} from "pg";
import {DATABASE} from "../../../core/infrastructure/database.module";
import {SessionService} from "../../cg-01-identity-access/application/session.service";
import {BranchSourceFacade} from "../../cg-02-foundation-structure/application/branch-source.facade";
import {DonationIntentsService} from "./donation-intents.service";
import {DonationOnlineService} from "./donation-online.service";
import {publicCampaignSources,onlineDonationReady} from "./campaign-public-source";
import type {StaffDonationContext} from "./staff-donation-context";
import {FoundationStructureIdentityFacade} from "../../cg-01-identity-access/application/foundation-structure-identity.facade";
import {readPrivateDonor} from "./donation-receipt-source.facade";

@Injectable()
export class DonationStaffEntryService{
 constructor(@Inject(DATABASE)private readonly db:Pool,private readonly sessions:SessionService,
  private readonly branches:BranchSourceFacade,private readonly intents:DonationIntentsService,
  private readonly online:DonationOnlineService,private readonly identity:FoundationStructureIdentityFacade){}
 private async context(bearer:string):Promise<StaffDonationContext>{
  const actor=await this.sessions.requireAction(bearer,"finance.journals.post");
  return {actor,assertScope:async(tx,branch)=>{
   if(branch===null)await this.branches.requireFinanceRootScope(tx,actor,"finance.journals.post");
   else await this.branches.requireFinanceActiveBranch(tx,actor,branch,"finance.journals.post");
  },audit:async(tx:PoolClient,action,number)=>{
   await tx.query("INSERT INTO access_audit(realm_id,actor_account_id,action_key,outcome,safe_context,correlation_ref) "+
    "VALUES($1,$2,$3,'PENDING',$4::jsonb,$5)",
    [actor.realmId,actor.accountId,"cg07.donation.staff."+action,JSON.stringify({targetDisplay:number}),randomUUID()]);
  }};
 }
 async options(bearer:string){
  const ctx=await this.context(bearer);
  const scope=await this.branches.financeReportScope(bearer,"finance.journals.post");
  const rows=await this.db.query<{slug:string;branchRef:string|null}>(
   'SELECT lower(code_norm) AS slug,branch_ref AS "branchRef" FROM campaign WHERE root_realm_id=$1 '+
   "AND ($2::boolean OR branch_ref=ANY($3::uuid[])) AND source_status='APPROVED'",
   [ctx.actor.realmId,scope.all,scope.branchRefs]);
  const allowed=new Map(rows.rows.map(row=>[row.slug,row]));
  const campaigns=(await publicCampaignSources(this.db)).filter(row=>allowed.has(row.slug))
   .map(({slug,title})=>({value:slug,label:title,branchRef:allowed.get(slug)!.branchRef}));
  let projects:{value:string;label:string;branchRef:string|null}[]=[];
  const tx=await this.db.connect();
  try{await tx.query("BEGIN ISOLATION LEVEL REPEATABLE READ");await this.identity.assertCurrent(tx,ctx.actor,"projects.view");
   const projectScope=await this.branches.projectBranchScope(tx,ctx.actor);
   const permitted=projectScope.branches.map(b=>b.value).filter(v=>scope.all||scope.branchRefs.includes(v));
   projects=(await tx.query<{value:string;label:string;branchRef:string|null}>(`SELECT p.id AS value,p.code_norm||' · '||p.title AS label,p.branch_ref AS "branchRef" FROM project p WHERE p.root_realm_id=$1 AND p.status='ACTIVE' AND (($2::boolean AND p.branch_ref IS NULL) OR p.branch_ref=ANY($3::uuid[])) ORDER BY p.title,p.id LIMIT 200`,[ctx.actor.realmId,scope.all&&projectScope.all,permitted])).rows;
   await tx.query("COMMIT");
  }catch(e){try{await tx.query("ROLLBACK");}catch{}if(!(e instanceof ForbiddenException))throw e;}finally{tx.release();}
  const onlineReady=await onlineDonationReady(this.db);
  // Recheck the actual scope before returning even these public campaign names.
  const latest=await this.branches.financeReportScope(bearer,"finance.journals.post");
  if(scope.all&&!latest.all||!latest.all&&scope.branchRefs.some(ref=>!latest.branchRefs.includes(ref)))
   return {generalAllowed:false,campaigns:[],onlineReady:false};
  return {generalAllowed:scope.all,campaigns,projects,onlineReady};
 }
 /** Explicit staff-attested donor consent; no public donor identity search. */
 async lookup(bearer:string,raw:unknown){
  const ctx=await this.context(bearer);
  if(!raw||typeof raw!=="object"||Array.isArray(raw)||Object.keys(raw).some(k=>!["source","query","consent","select"].includes(k)))
   throw new BadRequestException("Check the donor lookup details.");
  const input=raw as Record<string,unknown>;
  const source=input.source,q=typeof input.query==="string"?input.query.trim():"";
  if(typeof source!=="string"||!["DONATION","MEMBER","BENEFICIARY"].includes(source)||q.length<3||q.length>100||/[<>\u0000-\u001f\u007f]/.test(q)||input.consent!==true||
     typeof input.select!=="boolean")throw new BadRequestException("Enter a donor reference or search and confirm their consent.");
  const scope=await this.branches.financeReportScope(bearer,"finance.journals.post");
  const tx=await this.db.connect();
  const safe=(value:string|null|undefined,max:number)=>typeof value==="string"&&value.length<=max?value:"";
  const mask=(name:string)=>name.split(/\s+/).map(x=>x.slice(0,1)+"•••").join(" ");
  const maskedPhone=(phone:string|null)=>phone?"••••"+phone.slice(-4):"";
  try{
   await tx.query("BEGIN ISOLATION LEVEL REPEATABLE READ");
   await this.identity.assertCurrent(tx,ctx.actor,"finance.journals.post");
   if(source==="DONATION"){
    await this.identity.assertCurrent(tx,ctx.actor,"finance.reports.view");
    await this.identity.assertCurrent(tx,ctx.actor,"documents.files.view");
    if(!/^CG-DON-[0-9]{8}$/i.test(q))throw new BadRequestException("Enter the original donation number to find an encrypted donor record.");
    const row=(await tx.query<{number:string;cipher:string;branch:string|null}>(
     "SELECT donation_number AS number,donor_private_ciphertext AS cipher,branch_ref AS branch FROM donation WHERE root_realm_id=$1 AND donation_number=$2 AND ($3::boolean OR branch_ref=ANY($4::uuid[])) FOR SHARE",
     [ctx.actor.realmId,q.toUpperCase(),scope.all,scope.branchRefs])).rows[0];
    if(!row)throw new NotFoundException("No accessible donor matches this reference.");
    await ctx.assertScope(tx,row.branch);
    const donor=readPrivateDonor(row.cipher);
    await ctx.audit(tx,"lookup",row.number);
    await tx.query("COMMIT");
    return {items:[{reference:row.number,name:mask(donor.name||"Anonymous"),contact:maskedPhone(donor.mobile)}],
     donor:input.select?{name:donor.name,mobile:donor.mobile,email:donor.email,address:donor.address,city:"",state:"",pin:""}:null};
   }
   const projectScope=await this.branches.projectBranchScope(tx,ctx.actor);
   const allowed=projectScope.branches.map(x=>x.value).filter(ref=>scope.all||scope.branchRefs.includes(ref));
   const foundation=scope.all&&projectScope.all;
   if(source==="MEMBER"){
    await this.identity.assertCurrent(tx,ctx.actor,"membership.members.view");
    const rows=(await tx.query<{reference:string;name:string;mobile:string;email:string|null;address:string;city:string;state:string;pin:string;branch:string|null}>(`
     SELECT m.member_no AS reference,m.display_name AS name,a.contact_mobile AS mobile,a.contact_email AS email,a.address_text AS address,
      a.city,g.display_name AS state,a.pin_code AS pin,m.branch_ref AS branch
     FROM member m JOIN membership_application a ON a.root_realm_id=m.root_realm_id AND a.id=m.original_application_id
      AND a.status='APPROVED' AND a.applicant_account_ref=m.account_ref AND a.consented_at IS NOT NULL
     JOIN geography_area g ON g.root_realm_id=a.root_realm_id AND g.id=a.state_ref
     WHERE m.root_realm_id=$1 AND (($2::boolean AND m.branch_ref IS NULL) OR m.branch_ref=ANY($3::uuid[]))
      AND m.status='ACTIVE' AND CASE WHEN $5::boolean THEN lower(m.member_no)=$4 ELSE lower(m.member_no)=$4
       OR strpos(lower(m.display_name),$4)>0 OR lower(a.contact_mobile)=$4 OR lower(coalesce(a.contact_email,''))=$4
       OR (length($4)=10 AND right(a.contact_mobile,10)=$4) END
     ORDER BY m.member_no LIMIT 11 FOR SHARE OF m,a`,[ctx.actor.realmId,foundation,allowed,q.toLowerCase(),input.select])).rows;
    const row=input.select?rows[0]:null;
    if(input.select&&(!row||rows.length!==1))throw new NotFoundException("No accessible member matches this reference.");
    if(row){await ctx.assertScope(tx,row.branch);await ctx.audit(tx,"lookup",row.reference);}
    await tx.query("COMMIT");
    return {items:rows.slice(0,10).map(x=>({reference:x.reference,name:mask(x.name),contact:maskedPhone(x.mobile)})),
     hasMore:rows.length>10,donor:row?{name:safe(row.name,120),mobile:safe(row.mobile,20),email:safe(row.email,254),address:safe(row.address,300),city:safe(row.city,40),state:safe(row.state,40),pin:safe(row.pin,6)}:null};
   }
   await this.identity.assertCurrent(tx,ctx.actor,"beneficiaries.view");
   // Assistance consent is not consent to publish or use child/representative contacts.
   // Staff must separately attest this adult's authorization for the donation lookup.
   const rows=(await tx.query<{reference:string;name:string;mobile:string|null;branch:string|null}>(`
    SELECT display_ref AS reference,private_name AS name,contact_mobile AS mobile,branch_scope_id AS branch
    FROM beneficiary WHERE root_realm_id=$1 AND (($2::boolean AND branch_scope_id IS NULL) OR branch_scope_id=ANY($3::uuid[]))
     AND verification_state='VERIFIED' AND lifecycle_state='ACTIVE' AND consent_revoked_at IS NULL
     AND consent_kind='SELF' AND age_group IN('ADULT','SENIOR')
     AND CASE WHEN $5::boolean THEN lower(display_ref)=$4 ELSE lower(display_ref)=$4 OR strpos(lower(private_name),$4)>0 OR contact_mobile=$4 END
    ORDER BY display_ref LIMIT 11 FOR SHARE`,[ctx.actor.realmId,foundation,allowed,q.toLowerCase(),input.select])).rows;
   const row=input.select?rows[0]:null;
   if(input.select&&(!row||rows.length!==1))throw new NotFoundException("No accessible consenting adult beneficiary matches this reference.");
   if(row){await ctx.assertScope(tx,row.branch);await ctx.audit(tx,"lookup",row.reference);}
   await tx.query("COMMIT");
   return {items:rows.slice(0,10).map(x=>({reference:x.reference,name:mask(x.name),contact:maskedPhone(x.mobile)})),hasMore:rows.length>10,
    donor:row?{name:safe(row.name,120),mobile:safe(row.mobile,20),email:"",address:"",city:"",state:"",pin:""}:null};
  }catch(e){try{await tx.query("ROLLBACK");}catch{}throw e;}finally{tx.release();}
 }
 async create(bearer:string,body:unknown){return this.intents.createForStaff(body,await this.context(bearer));}
 async link(bearer:string,body:unknown){return this.online.linkForStaff(body,await this.context(bearer));}
}
