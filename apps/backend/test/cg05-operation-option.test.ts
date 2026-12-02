import test from "node:test";
import assert from "node:assert/strict";
import {optionKind,optionLabel} from "../src/modules/cg-05-projects-field-operations/domain/operation-option";
test("catalogue kinds are bounded, labels trimmed and domain lengths enforced",()=>{
 assert.equal(optionKind("projectCategory"),"projectCategory");
 assert.equal(optionLabel("  Health   Camp  ","activityType"),"Health Camp");
 for(const v of ["__proto__","constructor","status","role"])assert.throws(()=>optionKind(v));
 for(const v of ["","x","<script>","a\nb","x".repeat(61),null])assert.throws(()=>optionLabel(v,"beneficiaryType"));
});
