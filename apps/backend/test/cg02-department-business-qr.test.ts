import test from "node:test";
import assert from "node:assert/strict";
import {businessQr} from "../src/core/infrastructure/business-qr";
import {opaqueAppointmentQr} from "../src/modules/cg-19-documents-notifications/application/cg19-appointment-qr";
test("department code QR has bounded deterministic local matrix",()=>{
  const code="CGF/DPT/100000";
  const first=businessQr(code);
  assert.equal(first.length,29);
  assert.ok(first.every(row=>row.length===29&&row.every(cell=>typeof cell==="boolean")));
  assert.deepEqual(first,businessQr(code));
  assert.notDeepEqual(first,businessQr("CGF/DPT/100001"));
  assert.throws(()=>businessQr("x".repeat(54)));
  assert.throws(()=>businessQr("डिपार्टमेंट"));
});
test("appointment wrapper retains its strict opaque token contract",()=>{
  const token="CGV-0123456789ABCDEF01234567";
  assert.deepEqual(opaqueAppointmentQr(token),businessQr(token));
  assert.throws(()=>opaqueAppointmentQr("CGF/DPT/100000"));
});
