// Source-only guard. Browser, device, API and PostgreSQL QA remain distinct.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const read=p=>readFileSync(resolve(root,p),"utf8");
const modules=[
 ["beneficiaries","BeneficiariesWorkspace","beneficiaries/beneficiaries-workspace","beneficiaries.view","choose"],
 ["projects","ProjectsWorkspace","projects/projects-workspace","projects.view","loadDetail"],
 ["tasks","TasksWorkspace","projects/tasks-workspace","projects.tasks.view","loadDetail"],
 ["activities","ActivitiesWorkspace","projects/activities-workspace","projects.activities.view","load"],
 ["field-visits","FieldVisitsWorkspace","projects/field-visits-workspace","projects.visits.view","load"]
];
for(const [slug,component,feature,permission,loader] of modules){
 const dir="apps/web/src/app/(admin)/admin/"+slug+"/";
 const list=read(dir+"page.tsx"),route=read(dir+"[ref]/page.tsx"),shared=read(dir+"workspace-page.tsx");
 const src=read("apps/web/src/features/"+feature+".tsx");
 assert.ok(list.includes("<WorkspacePage/>"),slug+" list");
 assert.ok(route.includes("notFound()")&&route.includes("initialRef={ref}"),slug+" validated detail route");
 assert.ok(shared.includes("cg_staff_session")&&shared.includes('actions.includes("'+permission+'")'),slug+" shared access gate");
 assert.ok(shared.includes("<"+component+" key={initialRef??\"list\"} initialRef={initialRef}"),slug+" keyed workspace");
 assert.ok(src.includes("if(initialRef)return;")&&src.includes("void "+loader+"(initialRef)"),slug+" isolated initial load");
 assert.ok(src.includes('href={"/admin/'+slug+'/"+'),slug+" detail link");
 assert.ok(src.includes('href="/admin/'+slug+'"')||src.includes('router.push("/admin/'+slug+'")'),slug+" return to list");
}
const beneficiary=read("apps/web/src/features/beneficiaries/beneficiaries-workspace.tsx");
assert.ok(beneficiary.includes("cg-beneficiary-sections")&&!beneficiary.includes("Select a beneficiary to view their protected details"));
for(const guard of ["canReviewVerification&&review.canReview","canReadEvidence&&!selected.consentRevoked","canViewAssistance&&!selected.consentRevoked"])assert.ok(beneficiary.includes(guard),guard);
const native=read("apps/android-internal/src/features/beneficiaries/native-beneficiaries-workspace.tsx");
assert.ok(native.includes("<Modal visible={detailOpen&&!mode}")&&native.includes("onRequestClose={closeDetails}"));
assert.ok(read("apps/web/src/features/projects/project-related-records.tsx").includes('current.href+"/"+encodeURIComponent(r.ref)'));
console.log("Five authorized detail routes, beneficiary isolation and project-related detail links verified (source only).");
