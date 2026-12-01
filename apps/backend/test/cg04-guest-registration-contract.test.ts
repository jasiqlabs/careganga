import test from "node:test";
import assert from "node:assert/strict";
import {parseRegistrationContact,matchesRegistrationContact} from "../src/modules/cg-04-membership-volunteers/domain/member-application-input";
test("guest registration contact is bound to the same verified account",()=>{
 const expected=parseRegistrationContact({name:"Example  Applicant",mobile:"+919876543210",email:"EXAMPLE@example.org"});
 const actual={name:"Example Applicant",mobile:"+919876543210",email:"example@example.org"};
 assert.equal(matchesRegistrationContact(expected,actual),true);
 for(const other of [{...actual,name:"Another Applicant"},{...actual,mobile:"+919876543211"},{...actual,email:"other@example.org"},{...actual,email:null}])assert.equal(matchesRegistrationContact(expected,other),false);
});
test("guest registration rejects malformed expected contact and unexpected identity fields",()=>{
 const base={name:"Example Applicant",mobile:"+919876543210",email:"example@example.org"};
 for(const fields of [{mobile:"123"},{email:"invalid"},{name:""},{accountId:"untrusted"}])assert.throws(()=>parseRegistrationContact({...base,...fields}));
});
