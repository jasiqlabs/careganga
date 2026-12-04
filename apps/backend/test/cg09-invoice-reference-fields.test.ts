import test from "node:test";
import assert from "node:assert/strict";
import {parseStage} from "../src/modules/cg-09-finance-accounting/application/finance-invoice-draft.service";
const id=(n:number)=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
test("invoice item category and unit persist without changing exact accounting totals",()=>{
 const raw=parseStage("ITEMS",{rows:[{description:"Education materials",quantity:3,unitRate:"10.01",unit:"Pcs",category:"Education material"}],tax:"1.25",charges:"0.10"});
 assert.deepEqual(raw,{rows:[{description:"Education materials",quantity:3,unitRateMinor:"1001",lineTotalMinor:"3003",unit:"Pcs",category:"Education material"}],grossMinor:"3003",taxMinor:"125",chargesMinor:"10",totalMinor:"3138"});
});
test("legacy item requests still normalize to exactly the same original payload",()=>{
 assert.deepEqual(parseStage("ITEMS",{rows:[{description:"Materials",quantity:2,unitRate:"12.50"}]}),{rows:[{description:"Materials",quantity:2,unitRateMinor:"1250",lineTotalMinor:"2500"}],grossMinor:"2500",taxMinor:"0",chargesMinor:"0",totalMinor:"2500"});
});
test("invoice expected method is validated metadata, not a receipt or payment status",()=>{
 const input={receivableAccountRef:id(1),incomeAccountRef:id(2),terms:"Full payment",expectedPaymentMethod:"UPI"};
 assert.deepEqual(parseStage("PAYMENT",input),{receivableAccountRef:id(1),incomeAccountRef:id(2),expectedPaymentMethod:"UPI",taxAccountRef:null,terms:"Full payment",notes:null});
 assert.throws(()=>parseStage("PAYMENT",{...input,expectedPaymentMethod:"PAID_VERIFIED"}));
 assert.throws(()=>parseStage("PAYMENT",{...input,receiptStatus:"PAID"}));
});
test("invalid metadata, invalid unit rate and unrecognized item keys remain rejected",()=>{
 const base={description:"Materials",quantity:1,unitRate:"12.50"};
 for(const patch of [{unit:"X".repeat(41)},{category:"X".repeat(81)},{category:"x"},{unitRate:"0"},{status:"APPROVED"}])
 assert.throws(()=>parseStage("ITEMS",{rows:[{...base,...patch}]}));
});
