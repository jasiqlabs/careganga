import {ForbiddenException} from "@nestjs/common";
import type {PoolClient} from "pg";
import type {VerifiedFoundationActor as Actor} from "../../cg-01-identity-access/public-api";
import {FoundationStructureIdentityFacade} from "../../cg-01-identity-access/application/foundation-structure-identity.facade";
import {campaignRef} from "../domain/campaign-draft-input";
type Choice={value:string;label:string};
type Group="employeeRefs"|"memberRefs"|"volunteerRefs";
const groups:Group[]=["employeeRefs","memberRefs","volunteerRefs"];
const permissions:Record<Group,string>={employeeRefs:"hr.employees.view",memberRefs:"membership.members.view",volunteerRefs:"volunteers.view"};
// Fixed owner-backed current source predicates, not a new people/role master.
const queries:Record<Group,{select:string;id:string;label:string;lock:string}>={
 employeeRefs:{select:`FROM hr_employee e JOIN hr_employee_application app ON app.root_realm_id=e.root_realm_id AND app.id=e.application_id
  JOIN hr_employment_assignment h ON h.root_realm_id=e.root_realm_id AND h.employee_id=e.id
  JOIN branch b ON b.root_realm_id=h.root_realm_id AND b.id=h.branch_ref AND b.status='ACTIVE'
  WHERE e.root_realm_id=$1 AND e.status IN('ACTIVE','PROBATION')
  AND h.valid_from<=(now() AT TIME ZONE 'Asia/Kolkata')::date
  AND (h.valid_to IS NULL OR h.valid_to>(now() AT TIME ZONE 'Asia/Kolkata')::date)
  AND ($2::uuid IS NULL OR h.branch_ref=$2)`,id:"e.id",label:"app.legal_name||' · '||e.employee_code",lock:"e,h"},
 memberRefs:{select:`FROM member m JOIN membership_application app ON app.root_realm_id=m.root_realm_id AND app.id=m.original_application_id
  AND app.applicant_account_ref=m.account_ref AND app.status='APPROVED'
  AND app.consent_version='MEMBERSHIP_V1' AND app.consented_at IS NOT NULL
  JOIN account a ON a.realm_id=m.root_realm_id AND a.id=m.account_ref AND a.status='ACTIVE'
  JOIN LATERAL (SELECT t.expires_on FROM membership_term t WHERE t.root_realm_id=m.root_realm_id AND t.member_id=m.id
   AND t.starts_on<=(now() AT TIME ZONE 'Asia/Kolkata')::date ORDER BY t.starts_on DESC,t.id DESC LIMIT 1) term ON true
  WHERE m.root_realm_id=$1 AND m.status='ACTIVE' AND (term.expires_on IS NULL OR term.expires_on>(now() AT TIME ZONE 'Asia/Kolkata')::date)
  AND m.branch_ref IS NOT DISTINCT FROM $2::uuid`,id:"m.id",label:"m.display_name||' · '||m.member_no",lock:"m,app,a"},
 volunteerRefs:{select:`FROM volunteer v WHERE v.root_realm_id=$1
  AND cg04_current_volunteer(v.root_realm_id,v.id,v.account_ref,$2::uuid)`,id:"v.id",label:"v.display_name||' · '||v.volunteer_no",lock:"v"}
};
export async function campaignAdditionalTeamOptions(tx:PoolClient,identity:FoundationStructureIdentityFacade,a:Actor,branch:string|null,q:string){
 const out:{employees:Choice[];members:Choice[]}={employees:[],members:[]};
 for(const [group,key] of [["employeeRefs","employees"],["memberRefs","members"]] as const){
  try{await identity.assertCurrent(tx,a,permissions[group]);}catch(e){if(e instanceof ForbiddenException)continue;throw e;}
  const x=queries[group];
  out[key]=(await tx.query<Choice>(`SELECT ${x.id} AS value,${x.label} AS label ${x.select}
   AND ($3='' OR strpos(lower(${x.label}),lower($3))>0) ORDER BY label,value LIMIT 80`,[a.realmId,branch,q])).rows;
 }
 return out;
}
export async function requireCampaignAdditionalTeam(tx:PoolClient,root:string,branch:string|null,team:Record<string,unknown>,authorization?:{identity:FoundationStructureIdentityFacade;actor:Actor}){
 for(const group of groups){
  const raw=team[group];if(raw===undefined)continue;
  if(!Array.isArray(raw)||raw.length>20)throw new ForbiddenException("Campaign team assignment is invalid.");
  const refs=raw.map(campaignRef);if(new Set(refs).size!==refs.length)throw new ForbiddenException("Campaign team contains duplicates.");
  if(!refs.length)continue;
  if(authorization)await authorization.identity.assertCurrent(tx,authorization.actor,permissions[group]);
  const x=queries[group];
  const result=await tx.query<{id:string}>(`SELECT ${x.id} AS id ${x.select} AND ${x.id}=ANY($3::uuid[]) FOR SHARE OF ${x.lock}`,[root,branch,refs]);
  if(new Set(result.rows.map(r=>r.id)).size!==refs.length)throw new ForbiddenException("A selected campaign team member is no longer active in the campaign scope.");
 }
}
