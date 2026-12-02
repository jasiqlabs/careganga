import test from "node:test";
import assert from "node:assert/strict";
import {ageOnDate,parseProfileExtras,profileAgeGroup} from "../src/modules/cg-06-beneficiaries-assistance/domain/beneficiary-input";
test("DOB calculates completed years and rejects impossible or future dates",()=>{assert.equal(ageOnDate("2008-12-03","2026-12-02"),17);assert.equal(ageOnDate("2008-12-02","2026-12-02"),18);for(const d of ["2026-02-30","2027-01-01","0000-01-01"])assert.throws(()=>ageOnDate(d,"2026-12-02"));assert.deepEqual(parseProfileExtras({dateOfBirth:""}),{dateOfBirth:null});assert.throws(()=>profileAgeGroup({ageGroup:"ADULT",consentKind:"SELF",representative:null},"2020-01-01"));assert.equal(profileAgeGroup({ageGroup:"ADULT",consentKind:"GUARDIAN",representative:"Guardian"},"2020-01-01"),"CHILD");});
