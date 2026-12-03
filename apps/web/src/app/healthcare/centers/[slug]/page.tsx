import {HealthcarePublicChrome} from "../../../../shared/healthcare-public-chrome";
import type {Metadata} from "next";
import {notFound} from "next/navigation";
import {directory,publicPartnerOffers,type PublicDoctor} from "../../../../features/health-network/public-directory-source";
import {publicLabOffers} from "../../../../features/diagnostics/public-lab-offers";
import {currentConsultationBenefits,formatRupees}
 from "../../../../features/healthcare-assistance/public-consultation-benefits";
import {CenterDetailClient} from "./center-detail-client";
export const dynamic="force-dynamic";
type Params={params:Promise<{slug:string}>};
type Center={
 centerName:string;providerName:string;type:string;
 address:string;pinCode:string;publicPhone:string|null;
 timeZone:string;latitude:number|null;longitude:number|null;
 hours:{weekday:number;opens:string;closes:string;service:string}[];
 declaredServices:string[];notice:string;
 approvedPresentation:null|{description:string;services:string[];facilities:string[];
  hoursNote:string;publicEmail:string;faqs:{question:string;answer:string}[];
  media:{fileRef:string;altText:string}[]};
};
const days=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const format=(value:string)=>value.replaceAll("_"," ").toLowerCase().replace(/\b\w/g,letter=>letter.toUpperCase());
async function current(slug:string):Promise<Center|null>{
 if(!/^[a-z0-9][a-z0-9-]{2,79}$/.test(slug))return null;
 const backend=process.env.BACKEND_URL;
 if(!backend)return null;
 try{
  const r=await fetch(new URL("/api/v1/public/health-network/centers/"+
    encodeURIComponent(slug),backend),{
    cache:"no-store",signal:AbortSignal.timeout(9000)
  });
  if(!r.ok)return null;
  const value:unknown=await r.json();
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const v=value as Record<string,unknown>;
  const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
  const strings=(x:unknown)=>Array.isArray(x)&&x.every(y=>typeof y==="string");
  const clock=(x:unknown)=>typeof x==="string"&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x);
  const validMedia=(x:unknown)=>record(x)&&typeof x.fileRef==="string"&&
   /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(x.fileRef)&&typeof x.altText==="string";
  if(!["centerName","providerName","type","address","pinCode","timeZone","notice"].every(k=>typeof v[k]==="string")||
   !(v.publicPhone===null||typeof v.publicPhone==="string"&&/^[+0-9 ()-]{7,24}$/.test(v.publicPhone))||
   !Array.isArray(v.hours)||!v.hours.every(h=>record(h)&&typeof h.weekday==="number"&&
    Number.isInteger(h.weekday)&&h.weekday>=0&&h.weekday<=6&&clock(h.opens)&&clock(h.closes)&&typeof h.service==="string")||
   !strings(v.declaredServices))return null;
  const p=v.approvedPresentation;
  if(p!==null&&(!record(p)||typeof p.description!=="string"||
   !strings(p.services)||!strings(p.facilities)||typeof p.hoursNote!=="string"||
   typeof p.publicEmail!=="string"||!!p.publicEmail&&!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(p.publicEmail)||
   !Array.isArray(p.faqs)||!p.faqs.every(q=>record(q)&&typeof q.question==="string"&&typeof q.answer==="string")||
   !Array.isArray(p.media)||!p.media.every(validMedia)))return null;
  return value as Center;
 }catch{return null;}
}
export async function generateMetadata({params}:Params):Promise<Metadata>{
 const {slug}=await params,c=await current(slug);
 if(!c)return {title:"Healthcare center unavailable | CareGanga",
   robots:{index:false,follow:false}};
 const title=c.centerName+" | CareGanga Healthcare";
 return {title,description:c.providerName+" — verified healthcare center in CareGanga.",
  alternates:{canonical:"/healthcare/centers/"+encodeURIComponent(slug)},
  robots:{index:true,follow:true}};
}
export default async function VerifiedCenterPage({params}:Params){
 const {slug}=await params;
 const c=await current(slug);
 if(!c)notFound();
 const serviceNames=c.declaredServices.map(format);
 const [doctors,labs,benefits,partnerOffers]=await Promise.all([
  directory<PublicDoctor>("doctors",new URLSearchParams({center:slug})),
  publicLabOffers(new URLSearchParams({center:slug})),
  currentConsultationBenefits({centerSlug:slug}),
  publicPartnerOffers(slug)
 ]);

 const centerData={
  slug,
  centerName:c.centerName,
  providerName:c.providerName,
  typeLabel:format(c.type),
  address:c.address,
  pinCode:c.pinCode,
  publicPhone:c.publicPhone,
  timeZone:c.timeZone,
  latitude:c.latitude,
  longitude:c.longitude,
  notice:c.notice,
  hours:c.hours.map(h=>({
   weekdayName:days[h.weekday]??"Day",
   opens:h.opens,
   closes:h.closes,
   service:h.service==="GENERAL"?"Consultation":format(h.service),
  })),
  serviceNames,
  heroPhotoUrl:c.approvedPresentation?.media[0]
   ?"/healthcare/centers/"+encodeURIComponent(slug)+"/photos/"+encodeURIComponent(c.approvedPresentation.media[0].fileRef)
   :null,
  heroPhotoAlt:c.approvedPresentation?.media[0]?.altText??c.centerName,
  description:c.approvedPresentation?.description??null,
  facilities:c.approvedPresentation?.facilities??[],
  publicEmail:c.approvedPresentation?.publicEmail||null,
  hoursNote:c.approvedPresentation?.hoursNote||null,
  faqs:c.approvedPresentation?.faqs??[],
 };

 const doctorItems=doctors.state==="READY"
  ?doctors.items.map(d=>({
    doctorRef:d.doctorRef,
    doctorName:d.doctorName,
    qualifications:d.qualifications,
    specialties:d.specialties,
    experienceYears:d.experienceYears,
    feeMinor:d.fee?d.fee.amountMinor:null,
   }))
  :[];

 const benefitItems=benefits.state==="READY"
  ?benefits.items.map(item=>{
    const feeMinor=item.feeMinor!==null?Number(item.feeMinor):null;
    let supportLabel="";
    let payableMinor:number|null=null;
    if(item.mode==="PERCENT"&&item.percentBasisPoints!==null){
     const pct=Math.round(item.percentBasisPoints/100);
     supportLabel=`${pct}% Foundation share (max ${formatRupees(item.maximumSupportMinor)})`;
     if(feeMinor!==null){
      const raw=Math.round((feeMinor*item.percentBasisPoints)/10000);
      const maxCap=Number(item.maximumSupportMinor);
      const support=Number.isFinite(maxCap)?Math.min(raw,maxCap):raw;
      payableMinor=Math.max(0,feeMinor-support);
     }
    }else{
     const fixed=Number(item.fixedSupportMinor??"0");
     supportLabel=`Upto ${formatRupees(item.fixedSupportMinor??"0")} Contribution`;
     if(feeMinor!==null&&Number.isFinite(fixed)){
      payableMinor=Math.max(0,feeMinor-Math.min(fixed,feeMinor));
     }
    }
    return {
     title:item.doctorName?`Doctor Consultation (${item.doctorName})`:"Doctor Consultation",
     mode:item.mode,
     supportLabel,
     feeMinor,
     payableMinor,
    };
   })
  :[];

 const labItems=labs.state==="READY"
  ?labs.items.map(item=>({
    offerRef:item.offerRef,
    name:item.name,
    basePriceMinor:item.basePriceMinor,
    patientPriceMinor:item.patientPriceMinor,
   }))
  :[];

 const partnerItems=partnerOffers.state==="READY"
  ?partnerOffers.items.map(item=>({
    serviceKind:item.serviceKind,
    name:item.name,
    indicativePriceMinor:item.indicativePriceMinor,
    description:item.description,
   }))
  :[];

 return <HealthcarePublicChrome><main className="cg-public-shell">
  <CenterDetailClient
   center={centerData}
   doctors={doctorItems}
   benefits={benefitItems}
   labs={labItems}
   partnerOffers={partnerItems}
   partnerCaution={partnerOffers.state==="READY"?partnerOffers.caution:""}
  />
 </main></HealthcarePublicChrome>;
}
