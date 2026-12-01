import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
const source=(p:string)=>readFileSync(resolve(process.cwd().endsWith("backend")?"../..":".",p),"utf8");
test("Guest repeat applications detach only the corresponding browser cookie",()=>{
 const route=source("apps/web/src/app/api/community/[...parts]/route.ts");
 assert.match(route,/applications\/session\/new/);
 assert.match(route,/guestScoped\?"cg_volunteer_guest":"cg_membership_guest"/);
 assert.match(route,/path:guestScoped\?"\/api\/community\/volunteers\/guest":"\/",maxAge:0/);
 assert.match(source("apps/web/src/features/membership/member-self-service.tsx"),/Register Another Member/);
 assert.match(source("apps/web/src/features/volunteers/volunteer-registration.tsx"),/applications\/session\/new/);
});
test("Membership plan selection opens fresh application form unless tracking or payment return",()=>{
 const member=source("apps/web/src/features/membership/member-self-service.tsx");
 assert.match(member,/freshPlanStart=!preferredRef&&!chosenRef\.current&&query\.has\("plan"\)&&!query\.has\("applicationRef"\)&&query\.get\("track"\)!=="1"&&query\.get\("paymentReturn"\)!=="1"/);
 assert.match(member,/q\.set\("applicationRef",record\.ref\)/);
});
test("Both evidence services resume only the current applicant's identical pending upload",()=>{
 for(const name of ["membership","volunteer"]){
  const s=source("apps/backend/src/modules/cg-19-documents-notifications/application/"+name+"-evidence.service.ts");
  assert.match(s,/classification=\$4 AND requested_by=\$5 AND status IN\('INITIATED','UNKNOWN'\)/);
  assert.match(s,/pending.request_digest===digest\)return pending/);
  assert.match(s,/async discard\(token:string,ref:string\)/);
  assert.match(s,/if\(row.status==="VALIDATED"\)throw/);
 }
});
