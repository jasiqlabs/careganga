import test from 'node:test';
import assert from 'node:assert/strict';
import { voucherPreview, budgetUtilization } from '../packages/api-contracts/src/finance-preview.ts';
const line=(quantity,unitRate)=>({quantity,unitRate});
test('voucher preview uses minor units and adds tax and charges',()=>{
 const p=voucherPreview([line('2','10.01'),line('1','2.01')],'0.10','0.20');
 assert.equal(p.gross,2203n);assert.deepEqual(p.lines,[2002n,201n]);assert.equal(p.total,2233n);
});
test('voucher rejects invalid quantities',()=>assert.equal(voucherPreview([line('0','1')],'0','0').total,null));
test('voucher rejects fractional paise',()=>assert.equal(voucherPreview([line('1','0.001')],'0','0').total,null));
test('voucher rejects out-of-range line totals',()=>assert.equal(voucherPreview([line('1000000','999999999999')],'0','0').total,null));
test('voucher rejects negative tax',()=>assert.equal(voucherPreview([line('1','1')],'-1','0').total,null));
test('empty voucher has no valid total',()=>assert.equal(voucherPreview([],'0','0').total,null));
test('budget utilization derives percentage from minor units',()=>assert.equal(budgetUtilization('250','1000'),25));
test('over-budget percentage remains visible',()=>assert.equal(budgetUtilization('1100','1000'),110));
test('zero budget ceiling is unavailable',()=>assert.equal(budgetUtilization('0','0'),null));
test('invalid utilization input is unavailable',()=>assert.equal(budgetUtilization('bad','1000'),null));

test('percentage tax rounds to nearest paise',()=>{const p=voucherPreview([line('1','10.05')],'0','0','18');assert.equal(p.taxMinor,181n);assert.equal(p.total,1186n);});
test('zero and fractional tax percentage',()=>{assert.equal(voucherPreview([line('1','100')],'99','0','0').taxMinor,0n);assert.equal(voucherPreview([line('1','100')],'0','0','2.50').taxMinor,250n);});
test('invalid tax percentage is rejected',()=>{for(const v of ['101','-1','2.555','bad'])assert.equal(voucherPreview([line('1','100')],'0','0',v).total,null);});
