import {test} from "node:test";
import assert from "node:assert/strict";
import type {Pool} from "pg";
import {CmsEditorialService} from "../src/modules/cg-18-cms-public-content/application/cms-editorial.service";
import {initialEditorialRelease} from "../src/modules/cg-18-cms-public-content/application/cms-initial-editorial-release";
import {releaseIllustrations,verifyReleaseIllustrations} from "../src/modules/cg-18-cms-public-content/application/cms-release-illustrations";

// Exercises the actual initializer and content parser using a deterministic
// transaction harness. Database constraint/runtime tests are separate.
function fixture(existing:string[]=[],legacyPolicies:string[]=[],priorPublications:string[]=[]){
 const pages=new Set([...existing,...legacyPolicies]),writes:string[]=[],published:string[]=[],assets:string[]=[];
 const oldPolicyPages=new Set(legacyPolicies);
 const preservedDrafts=new Set(existing),revisionWrites:{slug:string;revision:number;recovery:boolean}[]=[];
 const historicalPublications=new Set(priorPublications);
 let installed=false,sequence=0;
 let activeSlug="";
 const tx={
  async query(sql:string,args:unknown[]=[]){
   if(sql==="BEGIN"||sql==="COMMIT"||sql==="ROLLBACK")return {rows:[],rowCount:0};
   if(sql.startsWith("INSERT INTO access_realm"))return {rows:[],rowCount:0};
   if(sql.startsWith("SELECT id FROM access_realm"))return {rows:[{id:"root"}],rowCount:1};
   if(sql.startsWith("SELECT 1 FROM cms_release_install"))return {rows:installed?[{}]:[],rowCount:installed?1:0};
   if(sql.startsWith("SELECT p.id,(p.kind=")){activeSlug=String(args[1]);return {rows:pages.has(activeSlug)?[{id:activeSlug,eligible:oldPolicyPages.has(activeSlug)&&!published.includes(activeSlug)&&!historicalPublications.has(activeSlug),recover_terms:activeSlug==="terms-and-conditions"&&preservedDrafts.has(activeSlug)&&!published.includes(activeSlug)&&!historicalPublications.has(activeSlug),next_revision:preservedDrafts.has(activeSlug)?4:2}]:[],rowCount:pages.has(activeSlug)?1:0};}
   if(sql.startsWith("SELECT 1 FROM cms_page WHERE"))return {rows:pages.has(String(args[1]))?[{}]:[],rowCount:pages.has(String(args[1]))?1:0};
   writes.push(sql);
   if(sql.startsWith("INSERT INTO cms_page(")){activeSlug=String(args[1]);pages.add(activeSlug);}
   if(sql.startsWith("INSERT INTO cms_page_revision(")&&sql.includes("terms_release_recovery"))revisionWrites.push({slug:activeSlug,revision:Number(args[2]),recovery:args[8]===true});
   if(sql.startsWith("INSERT INTO cms_publication(")){published.push(activeSlug);oldPolicyPages.delete(activeSlug);}
   if(sql.startsWith("INSERT INTO cms_release_asset("))assets.push(String(args[2]));
   if(sql.startsWith("INSERT INTO cms_release_install("))installed=true;
   if(sql.startsWith("SELECT COALESCE(MAX(revision_no)"))return {rows:[{revision_no:1}],rowCount:1};
   return {rows:[{id:String(++sequence)}],rowCount:1};
  },
  release(){}
 };
 const db={connect:async()=>tx,query:tx.query.bind(tx)} as unknown as Pool;
 const cms=new CmsEditorialService(db,null as never,null as never,null as never,null as never,null as never,null as never,null as never);
 return {cms,pages,writes,published,assets,revisionWrites};
}
test("bundled source-controlled artwork is exact and valid",async()=>{
 await verifyReleaseIllustrations();
 assert.equal(releaseIllustrations.length,16);
});
test("first installation publishes eight editorial pages and seven footer policies",async()=>{
 const x=fixture();
 await x.cms.initializeReleaseBaseline();
 assert.equal(x.pages.size,15);
 assert.deepEqual(x.published.sort(),["80g","about","collaboration","contact","cookie-policy","copyright-and-intellectual-property","disclaimer","gallery","grievance-redressal","healthcare","home","our-impact","privacy-policy","refund-and-cancellation","terms-and-conditions"]);
 assert.equal(x.assets.length,16);
 const count=x.writes.length;
 await x.cms.initializeReleaseBaseline();
 assert.equal(x.writes.length,count,"redeploy must not write CMS content");
});
test("existing CMS pages are preserved, including intentionally unpublished pages",async()=>{
 const x=fixture(["home","about"]);
 await x.cms.initializeReleaseBaseline();
 assert.equal(x.pages.size,15);
 assert.equal(x.published.length,13);
 assert.ok(!x.published.includes("home"));
 assert.ok(!x.published.includes("about"));
 assert.equal(x.assets.length,10,"do not attach default images to existing Home; initialize missing Healthcare");
});

test("new Home release follows the original volunteer then accountability section order",()=>{
 const home=initialEditorialRelease.find(page=>page.slug==="home");assert.ok(home);
 const sections=[...home.sections].sort((a,b)=>a.order-b.order);
 const promo=sections.findIndex(s=>s.kind==="CTA");
 const accountability=sections.findIndex(s=>s.kind==="RICH_TEXT"&&s.fields.heading==="Accountability & Transparency");
 const features=sections.findIndex(s=>s.kind==="FEATURE_CARDS");
 assert.ok(promo>=0&&promo<accountability&&accountability<features);
 assert.equal(sections[promo].order,30,"preserve existing bundled PROMO role/order");
 assert.equal(sections.find(s=>s.kind==="RICH_TEXT"&&s.fields.variant==="SPLIT")?.order,20,"preserve ABOUT media placement");
});

test("footer policy release has the reference section counts and complete default content",()=>{
 const policies=initialEditorialRelease.filter(page=>page.kind==="POLICY");
 assert.equal(policies.length,7);
 assert.deepEqual(policies.map(p=>p.sections.length),[29,29,16,22,23,26,23]);
 for(const policy of policies){
  assert.ok(policy.sections[0].fields.body);
  assert.ok(policy.sections.every(s=>typeof s.fields.heading==="string"&&s.fields.heading.trim().length>=3&&typeof s.fields.body==="string"&&s.fields.body.trim().length>=5));
  assert.equal(new Set(policy.sections.map(s=>s.order)).size,policy.sections.length);
 }
});

test("untouched legacy policy shells are upgraded once; staff-authored pages are preserved",async()=>{
 const x=fixture(["privacy-policy"],["terms-and-conditions"]);
 await x.cms.initializeReleaseBaseline();
 assert.ok(x.published.includes("terms-and-conditions"));
 assert.ok(!x.published.includes("privacy-policy"));
 const count=x.writes.length;
 await x.cms.initializeReleaseBaseline();
 assert.equal(x.writes.length,count);
});

test("Terms with a saved staff draft gets a separate initial publication without replacing the draft",async()=>{
 const x=fixture(["terms-and-conditions","privacy-policy"]);
 await x.cms.initializeReleaseBaseline();
 assert.ok(x.published.includes("terms-and-conditions"));
 assert.ok(!x.published.includes("privacy-policy"));
 assert.deepEqual(x.revisionWrites.find(r=>r.slug==="terms-and-conditions"),{slug:"terms-and-conditions",revision:4,recovery:true});
 assert.ok(!x.writes.some(sql=>sql.startsWith("UPDATE cms_page SET draft_revision_no=2")));
 const count=x.writes.length;await x.cms.initializeReleaseBaseline();assert.equal(x.writes.length,count);
});
test("Terms with prior publication history is never silently restored",async()=>{
 const x=fixture(["terms-and-conditions"],[],["terms-and-conditions"]);
 await x.cms.initializeReleaseBaseline();assert.ok(!x.published.includes("terms-and-conditions"));
});
