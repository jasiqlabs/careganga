import {BadRequestException} from "@nestjs/common";
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG=/^cg-camp-[0-9]{8}$/;
const unsafe=/[<>\u0000-\u001f\u007f]/;
const invalid=()=>new BadRequestException({code:"CG07_DONATION_INPUT_INVALID",message:"Check the donation amount and contact details."});
export type DonationSupport=Readonly<{type:"GENERAL"|"SPECIFIC_CAMPAIGN"|"PROJECT_SUPPORT"|"CSR_INSTITUTIONAL"|"OTHER";source:"INDIVIDUAL"|"CORPORATE"|"INSTITUTIONAL"|"OTHER";projectRef:string|null}>;
export type DonationIntentInput=Readonly<{
 requestKey:string;campaignSlug:string|null;amountMinor:string;consent:true;support?:DonationSupport;
 donor:Readonly<{name:string;mobile:string;email:string;pan:string;address:string;geography:string;remarks:string;recurringIntent:boolean;paymentReferenceNote:string;anonymousPublic?:true;panName?:string}>;
}>;
export const donationUuid=(x:unknown):string=>{
 if(typeof x!=="string"||!ID.test(x))throw invalid();
 return x.toLowerCase();
};
const text=(v:unknown,max:number)=>{
 if(v===null||v===undefined||v==="")return "";
 if(typeof v!=="string"||v.trim().length>max||unsafe.test(v))throw invalid();
 return v.trim();
};
export function parseDonationIntent(raw:unknown):DonationIntentInput{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw invalid();
 const data=raw as Record<string,unknown>;
 if(Object.keys(data).some(k=>!["requestKey","campaignSlug","amount","consent","donor"].includes(k))||
  data.consent!==true||typeof data.amount!=="string"||
  !/^(0|[1-9][0-9]{0,11})(\.[0-9]{1,2})?$/.test(data.amount))
  throw invalid();
 const [units,frac=""]=data.amount.split(".");
 const minor=BigInt(units)*100n+BigInt(frac.padEnd(2,"0"));
 if(minor<100n||minor>99999999999999n)throw invalid();
 const campaignSlug=data.campaignSlug===null||data.campaignSlug===undefined||data.campaignSlug===""?
  null:data.campaignSlug;
 if(campaignSlug!==null&&(typeof campaignSlug!=="string"||!SLUG.test(campaignSlug)))throw invalid();
 if(!data.donor||typeof data.donor!=="object"||Array.isArray(data.donor))throw invalid();
 const donor=data.donor as Record<string,unknown>;
 if(Object.keys(donor).some(k=>!["name","mobile","email","pan","address","geography","remarks","recurringIntent","paymentReferenceNote","anonymousPublic"].includes(k)))throw invalid();
 const name=text(donor.name,120),mobile=text(donor.mobile,20),email=text(donor.email,254).toLowerCase();
 const pan=text(donor.pan,10).toUpperCase(),address=text(donor.address,300);
 const geography=text(donor.geography,100),remarks=text(donor.remarks,300);
 const paymentReferenceNote=text(donor.paymentReferenceNote,100);
 const recurringIntent=donor.recurringIntent===undefined?false:donor.recurringIntent;
 if(typeof recurringIntent!=="boolean"||(donor.anonymousPublic!==undefined&&typeof donor.anonymousPublic!=="boolean"))throw invalid();
 // This is an unverified donor note, NEVER an authenticated bank proof.
 if(paymentReferenceNote&&!/^[A-Za-z0-9][A-Za-z0-9 ._\/-]{3,99}$/.test(paymentReferenceNote))throw invalid();
 if(mobile&&!/^[+]?[0-9]{8,15}$/.test(mobile))throw invalid();
 if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw invalid();
 if(pan&&!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan))throw invalid();
 if(!name&&!mobile&&!email&&!pan&&!address){/* Truly anonymous general donation is supported. */}
 return {requestKey:donationUuid(data.requestKey),campaignSlug,amountMinor:minor.toString(),
  consent:true,donor:{name,mobile,email,pan,address,geography,remarks,recurringIntent,paymentReferenceNote,...(donor.anonymousPublic===true?{anonymousPublic:true as const}:{})}};
}

/** The staff reference requires a named donor and contact/address evidence.
 * Do not tighten the existing public anonymous donation contract. */
export function parseStaffDonationIntent(raw:unknown):DonationIntentInput{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw invalid();
 const {support,panName,...legacy}=raw as Record<string,unknown>;
 const value=parseDonationIntent(legacy);
 if(!value.donor.name||!value.donor.mobile||!value.donor.email||!value.donor.address)
  throw new BadRequestException("Enter the donor name, mobile, email and address with their consent.");
 const suppliedPanName=text(panName,120);
 if(suppliedPanName&&!value.donor.pan)throw invalid();
 if(support===undefined)return suppliedPanName?{...value,donor:{...value.donor,panName:suppliedPanName}}:value;
 if(!support||typeof support!=="object"||Array.isArray(support))throw invalid();
 const x=support as Record<string,unknown>;
 if(Object.keys(x).some(k=>!["type","source","projectRef"].includes(k))||
  typeof x.type!=="string"||!["GENERAL","SPECIFIC_CAMPAIGN","PROJECT_SUPPORT","CSR_INSTITUTIONAL","OTHER"].includes(x.type)||
  typeof x.source!=="string"||!["INDIVIDUAL","CORPORATE","INSTITUTIONAL","OTHER"].includes(x.source))throw invalid();
 const projectRef=x.projectRef===undefined||x.projectRef===null||x.projectRef===""?null:donationUuid(x.projectRef);
 if(x.type==="PROJECT_SUPPORT"&&!projectRef||x.type==="GENERAL"&&value.campaignSlug||x.type==="SPECIFIC_CAMPAIGN"&&!value.campaignSlug)throw invalid();
 return {...value,donor:{...value.donor,...(suppliedPanName?{panName:suppliedPanName}:{})},
  support:{type:x.type as DonationSupport["type"],source:x.source as DonationSupport["source"],projectRef}};
}
