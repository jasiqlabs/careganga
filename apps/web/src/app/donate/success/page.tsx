import {HealthcarePublicChrome} from "../../../shared/healthcare-public-chrome";
import {DonationPaymentResult} from "../../../features/campaigns/donation-payment-result";
export const dynamic="force-dynamic";
export const metadata={title:"Donation payment status | CareGanga Foundation",robots:{index:false,follow:false},referrer:"no-referrer" as const};
export default async function DonationSuccessPage({searchParams}:{searchParams:Promise<{razorpay_payment_link_id?:string|string[];ref?:string|string[]}>}){
 const params=await searchParams,raw=params.ref??params.razorpay_payment_link_id;
 const linkId=typeof raw==="string"&&/^(?:plink|order)_[A-Za-z0-9]{8,}$/.test(raw)?raw:undefined;
 return <HealthcarePublicChrome><main className="cg-site-content cg-public-donate"><DonationPaymentResult linkId={linkId} invalidReturn={raw!==undefined&&!linkId}/></main></HealthcarePublicChrome>;
}
