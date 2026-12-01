import {readFileSync} from "node:fs";
import {test} from "node:test";
import assert from "node:assert/strict";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const review="apps/backend/src/modules/cg-03-registration-approvals/application/";
const identity="apps/backend/src/modules/cg-01-identity-access/application/";
const web="apps/web/src/features/";
const mobile="apps/android-internal/src/features/";
const member=read(review+"membership-approval.service.ts"),volunteer=read(review+"volunteer-approval.service.ts");
test("both authoritative inboxes include latest application versions, real summaries and approved filter",()=>{
 for(const [s,kind] of [[member,"membership"],[volunteer,"volunteer"]]){
  assert.ok(s.includes("later."+kind+"_application_version>c."+kind+"_application_version"));
  assert.ok(s.includes("$3='APPROVED' AND c.status IN('PENDING_OWNER','OWNER_COMPLETED','FINAL_APPROVED')"));
  assert.ok(s.includes("registrationSummary"));
  assert.ok(s.includes("await this.authority(tx,a)"));
 }
});
test("web and native inboxes fetch both protected review sources and reuse original workflow screens",()=>{
 const w=read(web+"registration-approvals/registration-inbox.tsx"),n=read(mobile+"registration-approvals/native-registration-inbox.tsx");
 for(const [s,base] of [[w,"/api"],[n,"/api/v1"]]){
  assert.ok(s.includes(base+"/membership/reviews"));
  assert.ok(s.includes(base+"/volunteers/reviews"));
  assert.ok(s.includes("registrationSummary"));
  assert.ok(s.includes("canMember")&&s.includes("canVolunteer"));
 }
 assert.ok(w.includes("<ProposalWorkspace"));
 assert.ok(n.includes("<ProposalScreen")&&n.includes("<NativeMemberReview")&&n.includes("<NativeVolunteerStaff"));
});
test("Super Admin options are creation-only and protected creation requires fresh root password",()=>{
 const a=read(identity+"accounts.service.ts"),r=read(identity+"roles.service.ts");
 assert.ok(r.includes('purpose==="create-account"'));
 assert.ok(r.includes("r.is_protected AND r.normalized_name='super admin'"));
 assert.ok(r.includes('requireAction(bearer,"accounts.create")')&&r.includes('requireAction(bearer,"roles.assign")'));
 assert.ok(a.includes("await this.sessions.requireFreshFoundationRootProof(client,actor,input.currentPassword"));
 assert.ok(a.includes("await this.sessions.limitFoundationRootProof(assignmentActor)"));
 assert.ok(a.includes('selected.rows[0].normalized_name!=="super admin"'));
 assert.ok(a.includes("AND r.active AND NOT r.is_protected"));
 assert.ok(a.includes("await this.eligibleRole(client,roleRef,actor.realmId)"));
});
test("both account forms forward fresh proof, never ordinary assignment selectors",()=>{
 const w=read(web+"identity-access/accounts-panel.tsx"),n=read(mobile+"identity-access/accounts-screen.tsx");
 assert.ok(w.includes("{currentPassword}")&&n.includes("currentPassword:data.currentPassword"));
 assert.ok(w.includes("roles={roles.filter(r=>!r.protected)}"));
 assert.ok(n.includes("roles={roles.filter(r=>!r.protected)}"));
});
test("document navigation retains existing access conditions",()=>{
 const nav=read("apps/web/src/shared/foundation-admin-nav.tsx");
 assert.ok(nav.includes('every(key => currentActions.has(key)) && ["approvals.view", "approvals.propose"]'));
});
