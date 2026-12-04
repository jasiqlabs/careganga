import test from "node:test";
import assert from "node:assert/strict";
import {collectRegisterRows} from "../../web/src/shared/admin-register-export";
test("collect every filtered page in order",async()=>{const calls:number[]=[];assert.deepEqual(await collectRegisterRows(async offset=>{calls.push(offset);return offset===0?{rows:[1,2],nextOffset:2}:{rows:[3],nextOffset:null};}),[1,2,3]);assert.deepEqual(calls,[0,2]);});
test("empty register is a complete export",async()=>assert.deepEqual(await collectRegisterRows(async()=>({rows:[],nextOffset:null})),[]));
test("reject repeated offset",async()=>assert.rejects(collectRegisterRows(async()=>({rows:[1],nextOffset:0}))));
test("reject an empty non-final page",async()=>assert.rejects(collectRegisterRows(async()=>({rows:[],nextOffset:1}))));
test("enforce the maximum export size",async()=>assert.rejects(collectRegisterRows(async()=>({rows:[1,2,3],nextOffset:null}),2)));
test("never silently export a truncated register",async()=>assert.rejects(collectRegisterRows(async()=>({rows:[1,2],nextOffset:2}),2)));
