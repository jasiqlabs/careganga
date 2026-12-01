import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {MembershipFeesService} from "../src/modules/cg-09-finance-accounting/application/membership-fees.service";
import {membershipPaymentReturn,parseMembershipWebhook,reconcileMembershipWebhook,readMembershipProvider,assertMembershipOnlineTransition} from "../src/modules/cg-09-finance-accounting/infrastructure/membership-razorpay";
import type {Pool,PoolClient} from "pg";
const id="11111111-1111-4111-8111-111111111111",merchant={id:"rzp_test_example123",secret:"not-a-real-secret-example",ref:"membership-test"};
const attempt:Parameters<typeof readMembershipProvider>[0]={id,root_realm_id:id,application_id:id,application_version:2,source_digest:"a".repeat(64),amount_minor:"99900",merchant_ref:merchant.ref,merchant_key_id:merchant.id,status:"RESERVED",provider_link_id:null,checkout_url:null,provider_payment_id:null,expires_at:new Date(Date.now()+30*60000)};
const link={id:"plink_example123",reference_id:id.replaceAll("-",""),currency:"INR",amount:99900,accept_partial:false,expire_by:Math.floor(attempt.expires_at.getTime()/1000),status:"created",amount_paid:0,short_url:"https://rzp.io/example"};
const response=(value:unknown)=>new Response(JSON.stringify(value),{status:200,headers:{"content-type":"application/json"}});
test("membership online checkout pins the exact amount and rejects substituted provider data",async t=>{
 let submitted:Record<string,unknown>|undefined;
 const m=t.mock.method(globalThis,"fetch",async(_url:unknown,init?:RequestInit)=>{submitted=JSON.parse(String(init?.body));return response(link);});
 const result=await readMembershipProvider(attempt,merchant,true);
 assert.equal(result.status,"LINK_READY");assert.equal(submitted?.amount,99900);assert.equal(submitted?.accept_partial,false);
 m.mock.mockImplementation(async()=>response({...link,amount:1}));assert.equal((await readMembershipProvider(attempt,merchant,true)).status,"UNKNOWN");
 m.mock.mockImplementation(async()=>response({...link,short_url:"https://rzp.io.evil.example/pay"}));assert.equal((await readMembershipProvider(attempt,merchant,true)).url,null);
 m.mock.mockImplementation(async()=>{throw Error("timeout")});assert.equal((await readMembershipProvider(attempt,merchant,true)).status,"UNKNOWN");
});
test("membership online capture requires exact link and captured payment readback",async t=>{
 const paid={...link,status:"paid",amount_paid:99900,payments:[{payment_id:"pay_example123"}]};
 const m=t.mock.method(globalThis,"fetch",async(url:unknown)=>response(String(url).includes("/payments/")?{id:"pay_example123",status:"captured",currency:"INR",amount:99900,amount_refunded:0}:{items:[paid]}));
 assert.equal((await readMembershipProvider(attempt,merchant)).status,"CAPTURED");
 m.mock.mockImplementation(async(url:unknown)=>response(String(url).includes("/payments/")?{id:"pay_example123",status:"authorized",currency:"INR",amount:99900,amount_refunded:0}:{items:[paid]}));
 assert.equal((await readMembershipProvider(attempt,merchant)).status,"UNKNOWN");
});
test("membership finance and rejection cannot bypass an unresolved gateway attempt",async()=>{
 const tx=(status:string,verified=false)=>({query:async(sql:string)=>sql.includes("finance_membership_verified_collection")?{rowCount:verified?1:0,rows:[]}:{rows:[{...attempt,status}]}}) as unknown as PoolClient;
 await assert.rejects(()=>assertMembershipOnlineTransition(tx("UNKNOWN"),id,id,"FINANCE"));
 await assert.rejects(()=>assertMembershipOnlineTransition(tx("CAPTURED"),id,id,"REVIEW"));
 await assertMembershipOnlineTransition(tx("CAPTURED",true),id,id,"REVIEW");
 await assertMembershipOnlineTransition(tx("CAPTURED"),id,id,"FINANCE");
 await assertMembershipOnlineTransition(tx("CLOSED"),id,id,"REVIEW");
});

test("membership webhook requires exact raw-body signature and original link reference",()=>{
 const secret="test-only-webhook-secret";
 const raw=Buffer.from(JSON.stringify({event:"payment_link.paid",payload:{payment_link:{entity:{id:link.id,reference_id:link.reference_id}}}}));
 const sign=(body:Buffer)=>createHmac("sha256",secret).update(body).digest("hex");
 assert.deepEqual(parseMembershipWebhook(raw,sign(raw),secret),{linkId:link.id,attemptId:id});
 assert.throws(()=>parseMembershipWebhook(Buffer.concat([raw,Buffer.from(" ")]),sign(raw),secret));
 assert.throws(()=>parseMembershipWebhook(raw,"0".repeat(64),secret));
 assert.throws(()=>parseMembershipWebhook(raw,sign(raw),undefined));
 const unrelated=Buffer.from(JSON.stringify({event:"payment.captured"}));
 assert.equal(parseMembershipWebhook(unrelated,sign(unrelated),secret),null);
});
test("captured membership fee is paid by gateway without pretending bank reconciliation occurred",async()=>{
 const service=Object.create(MembershipFeesService.prototype) as MembershipFeesService;
 const row={fee:"100",appStatus:"SUBMITTED",collection:false,verified:false,refundRequested:false,refundPosted:false,refunded:false,gatewayReference:"pay_example123",gatewayCapturedAt:new Date("2026-11-30T00:00:00Z")};
 const get=(overrides:Partial<typeof row>)=>service.statusInTx({query:async()=>({rows:[{...row,...overrides}]})} as unknown as PoolClient,id,id);
 const captured=await get({});assert.equal(captured.paymentStatus,"GATEWAY_CAPTURED");assert.equal(captured.gatewayCapturedMinor,"100");assert.equal(captured.verifiedMinor,"0");
 assert.equal((await get({collection:true})).paymentStatus,"GATEWAY_CAPTURED");
 assert.equal((await get({collection:true,verified:true})).paymentStatus,"VERIFIED");
 assert.equal((await get({refunded:true})).paymentStatus,"REFUNDED");
 assert.equal((await get({fee:"0"})).paymentStatus,"NOT_DUE");
});

test("duplicate signed paid webhook acknowledges the already captured attempt without a second write",async()=>{
 const prior=process.env.CG04_RAZORPAY_WEBHOOK_SECRET;const secret="test-only-webhook-secret";
 process.env.CG04_RAZORPAY_WEBHOOK_SECRET=secret;
 const raw=Buffer.from(JSON.stringify({event:"payment_link.paid",payload:{payment_link:{entity:{id:link.id,reference_id:link.reference_id}}}}));
 const sig=createHmac("sha256",secret).update(raw).digest("hex");
 const captured={...attempt,created_by:id,status:"CAPTURED",provider_link_id:link.id,provider_payment_id:"pay_example123"};
 let writes=0;
 const tx={query:async(sql:string)=>{
  if(sql.startsWith("SELECT id,status,version"))return {rows:[{id,status:"SUBMITTED",version:2,submitted_digest:attempt.source_digest,fee:attempt.amount_minor}]};
  if(sql.includes("SELECT *,amount_minor::text FROM membership_online_attempt"))return {rows:[captured]};
  if(sql.startsWith("UPDATE")||sql.startsWith("INSERT"))writes++;
  return {rows:[]};
 },release:()=>{}};
 const pool={query:async()=>({rows:[captured]}),connect:async()=>tx} as unknown as Pool;
 try{assert.deepEqual(await reconcileMembershipWebhook(pool,raw,sig),{received:true});assert.deepEqual(await reconcileMembershipWebhook(pool,raw,sig),{received:true});assert.equal(writes,0);}
 finally{if(prior===undefined)delete process.env.CG04_RAZORPAY_WEBHOOK_SECRET;else process.env.CG04_RAZORPAY_WEBHOOK_SECRET=prior;}
});

test("membership hosted link rejects captured payments belonging to another Razorpay order",async t=>{
 const paid={...link,status:"paid",amount_paid:99900,order_id:"order_original",payments:[{payment_id:"pay_example123"}]};
 const payment={id:"pay_example123",status:"captured",currency:"INR",amount:99900,amount_refunded:0,order_id:"order_other"};
 const m=t.mock.method(globalThis,"fetch",async(url:unknown)=>response(String(url).includes("/payments/")?payment:paid));
 const pinned={...attempt,provider_link_id:link.id,status:"LINK_READY" as const};
 assert.equal((await readMembershipProvider(pinned,merchant)).status,"UNKNOWN");
 m.mock.mockImplementation(async(url:unknown)=>response(String(url).includes("/payments/")?{...payment,order_id:"order_original"}:paid));
 assert.equal((await readMembershipProvider(pinned,merchant)).status,"CAPTURED");
 m.mock.mockImplementation(async()=>new Response("rate limited",{status:429}));
 assert.equal((await readMembershipProvider(pinned,merchant)).status,"UNKNOWN");
});

test("hosted membership return selects application without trusting callback payment parameters",()=>{
 assert.deepEqual(membershipPaymentReturn(id,"http://localhost:3000/membership/apply"),{});
 assert.deepEqual(membershipPaymentReturn(id,"https://example.org/other"),{});
 const result=membershipPaymentReturn(id,"https://example.org/membership/apply");
 assert.equal(result.callback_method,"get");
 const url=new URL(result.callback_url!);
 assert.equal(url.searchParams.get("applicationRef"),id);
 assert.equal(url.searchParams.get("paymentReturn"),"1");
 assert.equal(url.searchParams.has("razorpay_payment_id"),false);
});

test("standard checkout creates an exact server order and reuses it on status checks",async t=>{
 const order={id:"order_original",receipt:id.replaceAll("-",""),currency:"INR",amount:99900,amount_paid:0,amount_due:99900,status:"created"};
 const a={...attempt,checkout_kind:"ORDER" as const};
 let posted:unknown;
 const m=t.mock.method(globalThis,"fetch",async(url:unknown,init?:RequestInit)=>{assert.match(String(url),/\/orders$/);posted=JSON.parse(String(init?.body));return response(order);});
 const created=await readMembershipProvider(a,merchant,true);
 assert.equal(created.status,"LINK_READY");assert.equal(created.orderId,order.id);assert.equal(created.url,null);
 assert.deepEqual(posted,{amount:99900,currency:"INR",receipt:order.receipt,partial_payment:false});
 m.mock.mockImplementation(async(url:unknown)=>{assert.match(String(url),/\/orders\/order_original$/);return response(order);});
 const pinned={...a,provider_order_id:order.id,status:"LINK_READY" as const};
 assert.equal((await readMembershipProvider(pinned,merchant)).orderId,order.id);
 await assert.rejects(()=>readMembershipProvider(pinned,merchant,false,true));
});
test("standard order only captures an exact, unrefunded provider payment",async t=>{
 const order={id:"order_original",receipt:id.replaceAll("-",""),currency:"INR",amount:99900,amount_paid:99900,amount_due:0,status:"paid"};
 const a={...attempt,checkout_kind:"ORDER" as const,provider_order_id:order.id};
 const payment={id:"pay_original",order_id:order.id,currency:"INR",amount:99900,status:"captured",amount_refunded:0};
 const m=t.mock.method(globalThis,"fetch",async(url:unknown)=>response(String(url).endsWith("/payments")?{items:[payment]}:order));
 assert.equal((await readMembershipProvider(a,merchant)).status,"CAPTURED");
 m.mock.mockImplementation(async(url:unknown)=>response(String(url).endsWith("/payments")?{items:[{...payment,order_id:"order_other"}]}:order));
 assert.equal((await readMembershipProvider(a,merchant)).status,"UNKNOWN");
 m.mock.mockImplementation(async()=>response({...order,receipt:"other"}));
 assert.equal((await readMembershipProvider(a,merchant)).status,"UNKNOWN");
});
test("signed standard order.paid webhook resolves immutable receipt",()=>{
 const secret="test-only-webhook-secret";
 const raw=Buffer.from(JSON.stringify({event:"order.paid",payload:{order:{entity:{id:"order_original",receipt:id.replaceAll("-","")}}}}));
 assert.deepEqual(parseMembershipWebhook(raw,createHmac("sha256",secret).update(raw).digest("hex"),secret),{orderId:"order_original",attemptId:id});
});
