import {HealthcarePublicChrome} from "../../../shared/healthcare-public-chrome";
import {PrivateDonationHistory} from "../../../features/campaigns/private-donation-history";
export const dynamic="force-dynamic";
export const metadata={title:"Donation history | CareGanga Foundation",robots:{index:false,follow:false},referrer:"no-referrer" as const};
export default async function DonationHistoryPage({searchParams}:{searchParams:Promise<{ref?:string|string[]}>}){
 const ref=(await searchParams).ref,reference=typeof ref==="string"&&/^(?:plink|order)_[A-Za-z0-9]{8,}$/.test(ref)?ref:undefined;
 return <HealthcarePublicChrome><main className="cg-site-content cg-public-donate"><nav className="cg-public-campaign-breadcrumb"><a href="/donate">← Back to Donations</a></nav><PrivateDonationHistory reference={reference}/></main></HealthcarePublicChrome>;
}
