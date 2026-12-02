import {HealthcarePublicChrome} from "../../shared/healthcare-public-chrome";
import Link from "next/link";
import type {Metadata} from "next";
import {ArrowRight,Heart} from "lucide-react";
import styles from "../../features/campaigns/campaign-discovery.module.css";
import {publishedCampaigns} from "../../features/campaigns/campaign-public-source";
import {CampaignPublicCards} from "../../features/campaigns/campaign-public-cards";
export const dynamic="force-dynamic";
export async function generateMetadata():Promise<Metadata>{
 const r=await publishedCampaigns();
 return {title:"Campaigns | CareGanga Foundation",
  description:"Independently published CareGanga Foundation campaigns.",
  robots:{index:r.state==="PUBLISHED",follow:r.state==="PUBLISHED"},
  alternates:{canonical:"/campaigns"}};
}
export default async function CampaignsPage(){
 const r=await publishedCampaigns();
 return <HealthcarePublicChrome><main className="cg-site-content cg-public-campaign-list" id="main-content">
  <header className={"cg-public-campaign-heading "+styles.heading}><span className={styles.kicker}><Heart size={15} aria-hidden="true"/> Give with purpose</span><h1>Our Campaigns</h1><p className="cg-public-campaign-summary">Find a cause that speaks to you. Every donation to CareGanga Foundation helps write a new story of hope.</p></header>
  {r.state==="UNAVAILABLE"?<div className={styles.empty} role="alert"><h2>Campaigns temporarily unavailable</h2><p>Please check again in a moment.</p><a href="/campaigns">Try again</a></div>:
   <CampaignPublicCards searchable cards={r.cards} donationsEnabled={r.donationsEnabled}/>}
  <aside className={styles.general}><div><h2>Every contribution matters</h2><p>Support CareGanga Foundation and help make a difference beyond a single campaign.</p></div><div className={styles.generalActions}>{r.donationsEnabled?<Link className="cg-public-campaign-primary" href="/donate"><Heart size={17} aria-hidden="true"/> Make a general donation</Link>:<p role="status">Online donations are currently unavailable.</p>}<Link className="cg-public-campaign-secondary" href="/">Back to CareGanga <ArrowRight size={16} aria-hidden="true"/></Link></div></aside>
 </main></HealthcarePublicChrome>;
}