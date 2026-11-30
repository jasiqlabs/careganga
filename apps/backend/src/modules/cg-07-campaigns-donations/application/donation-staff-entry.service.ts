import {Inject,Injectable} from "@nestjs/common";
import {randomUUID} from "node:crypto";
import type {Pool,PoolClient} from "pg";
import {DATABASE} from "../../../core/infrastructure/database.module";
import {SessionService} from "../../cg-01-identity-access/application/session.service";
import {BranchSourceFacade} from "../../cg-02-foundation-structure/application/branch-source.facade";
import {DonationIntentsService} from "./donation-intents.service";
import {DonationOnlineService} from "./donation-online.service";
import {publicCampaignSources,onlineDonationReady} from "./campaign-public-source";
import type {StaffDonationContext} from "./staff-donation-context";

@Injectable()
export class DonationStaffEntryService{
 constructor(@Inject(DATABASE)private readonly db:Pool,private readonly sessions:SessionService,
  private readonly branches:BranchSourceFacade,private readonly intents:DonationIntentsService,
  private readonly online:DonationOnlineService){}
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
  const rows=await this.db.query<{slug:string}>(
   "SELECT lower(code_norm) AS slug FROM campaign WHERE root_realm_id=$1 "+
   "AND ($2::boolean OR branch_ref=ANY($3::uuid[])) AND source_status='APPROVED'",
   [ctx.actor.realmId,scope.all,scope.branchRefs]);
  const allowed=new Set(rows.rows.map(row=>row.slug));
  const campaigns=(await publicCampaignSources(this.db)).filter(row=>allowed.has(row.slug))
   .map(({slug,title})=>({value:slug,label:title}));
  const onlineReady=await onlineDonationReady(this.db);
  // Recheck the actual scope before returning even these public campaign names.
  const latest=await this.branches.financeReportScope(bearer,"finance.journals.post");
  if(scope.all&&!latest.all||!latest.all&&scope.branchRefs.some(ref=>!latest.branchRefs.includes(ref)))
   return {generalAllowed:false,campaigns:[],onlineReady:false};
  return {generalAllowed:scope.all,campaigns,onlineReady};
 }
 async create(bearer:string,body:unknown){return this.intents.createForStaff(body,await this.context(bearer));}
 async link(bearer:string,body:unknown){return this.online.linkForStaff(body,await this.context(bearer));}
}
