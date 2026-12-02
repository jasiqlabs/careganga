import {HealthcarePublicChrome} from "../../shared/healthcare-public-chrome";
import Link from "next/link";
import {onlineDonationAvailability,publishedCampaigns} from "../../features/campaigns/campaign-public-source";
import {publishedCmsNavigation,publishedCmsPage} from "../../features/cms-public-content/cms-public-source";
import {PublicDonationForm} from "../../features/campaigns/public-donation-form";
export const dynamic="force-dynamic";
export const metadata={title:"Donate | CareGanga Foundation",robots:{index:false,follow:false}};
export default async function DonatePage({searchParams}:{searchParams:Promise<{campaign?:string}>}){
 const [available,navigation]=await Promise.all([onlineDonationAvailability(),publishedCmsNavigation()]);
 const policyChoices=[{label:"Refund Policy",slug:"refund-and-cancellation"},{label:"Terms & Conditions",slug:"terms-and-conditions"},{label:"Privacy Policy",slug:"privacy-policy"}];
 const availablePolicies=await Promise.all(policyChoices.map(async p=>{
  const href="/policies/"+p.slug;
  if(navigation?.publishedRoutes?.some(r=>r.kind==="POLICY"&&r.path===href))return {label:p.label,href};
  const page=await publishedCmsPage(p.slug);
  return page.state==="PUBLISHED"&&page.page.kind==="POLICY"&&page.page.canonicalPath===href?{label:p.label,href}:null;
 }));
 const policies=availablePolicies.filter((p):p is {label:string;href:string}=>p!==null);
 const raw=(await searchParams).campaign;
 const hasCampaign=raw!==undefined;
 const campaign=typeof raw==="string"&&/^cg-camp-[0-9]{8}$/.test(raw)?raw:null;
 const published=hasCampaign&&campaign?await publishedCampaigns(campaign):null;
 const eligible=!hasCampaign||(!!campaign&&published?.state==="PUBLISHED"&&published.cards.length===1&&published.cards[0].slug===campaign);
 return <HealthcarePublicChrome><main className="cg-site-content cg-public-donate" id="main-content">

  <nav aria-label="Breadcrumb" className="cg-public-campaign-breadcrumb"><Link href="/campaigns">← Back to Campaigns</Link></nav>
  <header className="cg-public-donate-heading"><h1>Make a Direct Impact</h1><p>Support CareGanga Foundation and its grassroots projects along the Ganga riverbanks.</p></header>
  {eligible&&<div className="cg-donate-fund"><span aria-hidden="true">♥</span><div><small>{hasCampaign?"Campaign contribution":"Direct NGO contribution"}</small><strong>{hasCampaign&&published?published.cards[0].title:"CareGanga Foundation General Fund"}</strong></div></div>}
  <div className="cg-public-donate-grid"><div className="cg-public-donate-panel">
  {!eligible?<p role="alert">This campaign is no longer available for new contributions. No donation request has been created.</p>:
   <PublicDonationForm campaignSlug={campaign} policies={policies} paymentAvailable={available}/>}
  </div></div>
 </main></HealthcarePublicChrome>;
}
