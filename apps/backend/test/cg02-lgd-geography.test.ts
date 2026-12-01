import test from "node:test";
import assert from "node:assert/strict";
import {lgdStates,lgdDistricts} from "../src/modules/cg-02-foundation-structure/infrastructure/india-lgd-geography";
test("LGD snapshot contains 36 states/UTs and linked unique districts",()=>{
 assert.equal(lgdStates.length,36);assert.ok(lgdDistricts.length>=750);
 assert.equal(new Set(lgdStates.map(x=>x.code)).size,lgdStates.length);
 assert.equal(new Set(lgdDistricts.map(x=>x.code)).size,lgdDistricts.length);
 assert.ok(lgdDistricts.every(x=>lgdStates.some(s=>s.code===x.stateCode)));
 const mp=lgdStates.find(s=>s.name==="Madhya Pradesh");assert.ok(mp);assert.ok(lgdDistricts.some(d=>d.name==="Singrauli"&&d.stateCode===mp.code));
});
