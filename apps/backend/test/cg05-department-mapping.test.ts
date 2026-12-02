import test from "node:test";
import assert from "node:assert/strict";
import {parseDepartmentChange} from "../src/modules/cg-05-projects-field-operations/domain/project-input";
const key="11111111-1111-4111-8111-111111111111",dept="22222222-2222-4222-8222-222222222222";
test("department mapping and unlink are explicit, revision-bound commands",()=>{
 const map={requestKey:key,expectedVersion:2,departmentRef:dept,expectedDepartmentRef:null};
 assert.equal(parseDepartmentChange(map).department,dept);
 assert.equal(parseDepartmentChange({...map,departmentRef:null,expectedDepartmentRef:dept}).prior,dept);
 for(const bad of [{...map,expectedVersion:0},{...map,departmentRef:""},{...map,expectedDepartmentRef:dept},{...map,departmentRef:null},{...map,rootRealmId:key}]){
  assert.throws(()=>parseDepartmentChange(bad));
 }
 assert.throws(()=>parseDepartmentChange({requestKey:key,expectedVersion:2,departmentRef:dept}));
});
