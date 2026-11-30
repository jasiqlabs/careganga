import {int,invalid,object,pick,plain,uuid} from "./tier-input";
export function parseApplicationDraft(raw:unknown,editing:boolean){
 const x=object(raw,["requestKey","expectedVersion","planCode","offerRevision","address","city","pinCode","stateRef","districtRef","branchRef","referral","consent","dateOfBirth","gender","blockMunicipality","identityProofType"]);
 if(typeof x.planCode!=="string"||!/^MEM-[0-9A-F]{32}$/.test(x.planCode))return invalid("plan","Select an available membership plan.");
 if(typeof x.pinCode!=="string"||! /^[1-9][0-9]{5}$/.test(x.pinCode.trim()))return invalid("PIN code","Enter a valid six-digit PIN code.");
 if(x.consent!==true)return invalid("consent","Confirm that your information may be used to process this membership application.");
 if(!editing&&x.expectedVersion!==undefined)return invalid("form","Start a new membership application without an existing version.");
 const date=x.dateOfBirth;
 if(date!==undefined&&(typeof date!=="string"||! /^(19|20|21)\d{2}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+"T00:00:00Z"))||new Date(date+"T00:00:00Z").toISOString().slice(0,10)!==date||date>new Date().toISOString().slice(0,10)))return invalid("date of birth","Enter a valid date of birth.");
 const profile={...(date!==undefined?{dateOfBirth:date as string}:{}),...(x.gender!==undefined?{gender:pick(x.gender,["MALE","FEMALE","OTHER"] as const,"gender")}:{}),...(x.blockMunicipality!==undefined?{blockMunicipality:plain(x.blockMunicipality,0,120,"block or municipality")}:{}),...(x.identityProofType!==undefined?{identityProofType:pick(x.identityProofType,["AADHAAR","VOTER_ID","PAN","PASSPORT","DRIVING_LICENCE","RATION_CARD","OTHER"] as const,"identity proof type")}:{})};
 return {key:uuid(x.requestKey),expected:editing?int(x.expectedVersion,1,2147483646,"application revision"):null,planCode:x.planCode,offerRevision:int(x.offerRevision,1,2147483647,"current membership offer"),address:plain(x.address,5,1000,"address"),city:plain(x.city,2,120,"city"),pin:x.pinCode.trim(),state:uuid(x.stateRef),district:uuid(x.districtRef),branch:x.branchRef===undefined||x.branchRef===null||x.branchRef===""?null:uuid(x.branchRef),referral:plain(x.referral??"",0,100,"referral"),consentVersion:"MEMBERSHIP_V1" as const,...profile};
}
export function parseDraftCancel(raw:unknown){const x=object(raw,["requestKey","expectedVersion"]);return {key:uuid(x.requestKey),expected:int(x.expectedVersion,1,2147483646,"application revision")};}

/** Expected contact binds the guest form to the verified account, never grants identity. */
export function parseRegistrationContact(raw:unknown){
 const x=object(raw,["name","mobile","email"]);
 const name=plain(x.name,2,200,"legal name").replace(/\s+/g," ");
 if(typeof x.mobile!=="string"||!/^\+91[6-9][0-9]{9}$/.test(x.mobile))return invalid("mobile","Enter a verified mobile number.");
 if(typeof x.email!=="string"||x.email.length>254||!/^\S+@\S+\.\S+$/.test(x.email))return invalid("email","Enter your email address.");
 return {name,mobile:x.mobile,email:x.email.trim().toLowerCase()};
}
export function matchesRegistrationContact(expected:ReturnType<typeof parseRegistrationContact>,actual:{name:string;mobile:string;email:string|null}){
 return expected.name===actual.name.trim().replace(/\s+/g," ")&&expected.mobile===actual.mobile&&expected.email===actual.email?.trim().toLowerCase();
}
