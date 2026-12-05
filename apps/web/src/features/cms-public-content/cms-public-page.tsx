import {Cg19NewsletterForm} from "./cg19-newsletter-form";
import Link from "next/link";
import {Fragment,type ReactNode} from "react";
import type {PublicCmsNavigation} from "./cms-public-source";
import {CmsSiteHeader} from "./cms-site-header";
import {CmsPromoScrollSection,CmsScrollFlowerButton} from "./cms-scroll-flower";
import type {CmsMediaType} from "./cms-gallery-grid-client";
import {effectiveCmsCtaRoute} from "./cms-cta-route";
import {CmsHeroCarousel} from "./cms-hero-carousel";
import {CampaignPublicCards} from "../campaigns/campaign-public-cards";
import type {PublicCampaign} from "../campaigns/campaign-public-source";
import {CmsImpactGroup,CmsImpactPage,CmsCompliance,CmsGallery,CmsArticle,CmsHealthcare,CmsContactInfo} from "./cms-public-extended";
import {CheckCircle2,Mail,MapPin,Phone,ShieldCheck} from "lucide-react";
import {CmsAboutView} from "./cms-about-page";
import {CmsPolicyPage} from "./cms-policy-page";
const isFooterPolicy=(slug:string)=>["terms-and-conditions","privacy-policy","cookie-policy","disclaimer","refund-and-cancellation","grievance-redressal","copyright-and-intellectual-property"].includes(slug);

export type PublicCmsSection={kind:string;order:number;fields:Record<string,unknown>};
export type PublicCmsPage={schemaVersion:number;effectiveGeneration:string;
 kind:string;slug:string;title:string;seoTitle:string;seoDescription:string;
 canonicalPath:string;lastPublishedAt:string;
 sections:PublicCmsSection[];assets:{role:string;altText:string;src:string;order:number}[]};
type Asset=PublicCmsPage["assets"][number];
const text=(v:unknown)=>typeof v==="string"?v:"";
const list=(v:unknown)=>Array.isArray(v)?v.filter(x=>typeof x==="string").slice(0,6) as string[]:[];
function CmsAction({label,href,variant,navigation}:{label:unknown;href:unknown;variant?:string;navigation?:PublicCmsNavigation|null}){
 const dest=effectiveCmsCtaRoute(href,navigation);
 return dest&&text(label)?<Link className={"cg-site-action "+(variant??"")} href={dest}>
  {text(label)}</Link>:null;
}
function Photo({asset,className}:{asset?:Asset;className:string}){
 return asset?<img className={className} src={asset.src} alt={asset.altText} loading="lazy"/>:null;
}
const ABOUT_HAND_PATH="M320 27 233 32c-23 1-42-5-67-11-16-4-27-1-24 8l12 9c-27-4-55-10-75-8-13 1-15 11-2 15l39 9-57-4c-15-1-18 10-3 15l54 8-53 2c-15 1-17 11-3 15l55-2-42 12c-14 4-10 14 4 12 35-5 65-15 104-15l145 4z";
const ABOUT_HAND_TONES=["yellow","pale","green","yellow","pale","green","yellow"] as const;
function RichText({fields,asset,homePrimary}:{fields:Record<string,unknown>;asset?:Asset;homePrimary?:boolean}){
 const isSplitVariant=fields.variant==="SPLIT";
 const highlights=list(fields.highlights);
 if(homePrimary&&isSplitVariant){
  const paragraphs=text(fields.body).split(/\n+/).map(p=>p.trim()).filter(Boolean);
  return <section className={"cg-home-about-split"+(asset?" has-photo":"")}>
   <div className="cg-about-hands" aria-hidden="true">
    {ABOUT_HAND_TONES.map((tone,i)=><svg key={i} className={`cg-site-hand cg-site-hand--${tone}`} viewBox="0 0 320 110"><path d={ABOUT_HAND_PATH}/></svg>)}
   </div>
   <div className="cg-home-about-inner">
    {asset&&<div className="cg-home-about-media">
     <div className="cg-home-about-frame">
      <Photo asset={asset} className="cg-home-about-photo"/>
     </div>
     {asset.altText.match(/^(AI-generated illustration|Editorial illustration)/)&&<p className="cg-site-provenance">Illustration; not a photograph of Foundation activities.</p>}
    </div>}
    <div className="cg-home-about-copy">
     {text(fields.eyebrow)&&<p className="cg-home-about-pill"><ShieldCheck size={14} aria-hidden="true"/><span>{text(fields.eyebrow)}</span></p>}
     <h2>{text(fields.heading)}</h2>
     {paragraphs.map((p,i)=><p key={i} className="cg-home-about-body">{p}</p>)}
     {highlights.length>0&&<ul className="cg-home-about-list">
      {highlights.map((line,i)=><li key={i} className={i===1&&highlights.length>=3?"is-featured":""}>
       <CheckCircle2 size={17} className="cg-home-about-check" aria-hidden="true"/>
       <span>{line}</span>
      </li>)}
     </ul>}
    </div>
   </div>
  </section>;
 }
 if(isSplitVariant){
  return <section className={"cg-why-section cg-site-content"+(asset?" has-photo":"")}>
   <div className="cg-why-copy">
    {text(fields.eyebrow)&&<p className="cg-site-eyebrow">{text(fields.eyebrow)}</p>}
    <h2>{text(fields.heading)}</h2>
    {text(fields.body)&&<p className="cg-why-intro">{text(fields.body)}</p>}
    {highlights.length>0&&<ul className="cg-why-list">
     {highlights.map((line,i)=>{
      const colonIdx=line.indexOf(":");
      const hasDesc=colonIdx>0&&colonIdx<line.length-1;
      const title=hasDesc?line.slice(0,colonIdx).trim():line.trim();
      const desc=hasDesc?line.slice(colonIdx+1).trim():"";
      return <li key={i} className="cg-why-item">
       <span className="cg-why-check" aria-hidden="true"><CheckCircle2 size={18}/></span>
       <div>
        <strong>{title}</strong>
        {desc&&<p>{desc}</p>}
       </div>
      </li>;
     })}
    </ul>}
   </div>
   {asset&&<div className="cg-why-photo">
    <Photo asset={asset} className="cg-why-img"/>
    {asset.altText.match(/^(AI-generated illustration|Editorial illustration)/)&&<p className="cg-site-provenance">Illustration; not a photograph of Foundation activities.</p>}
   </div>}
  </section>;
 }
 return <section className={"cg-site-content cg-site-article"+(highlights.length?" cg-site-article-highlights":"")}>
  <div className="cg-site-copy">
   {text(fields.eyebrow)&&<p className="cg-site-eyebrow">{text(fields.eyebrow)}</p>}
   <h2>{text(fields.heading)}</h2>
   {text(fields.body)&&<p className="cg-site-body">{text(fields.body)}</p>}
   {highlights.length>0&&<ul className="cg-site-highlights">
    {highlights.map((line,i)=><li key={i}>{line}</li>)}
   </ul>}
  </div>
 </section>;
}
function Promo({fields,asset,navigation}:{fields:Record<string,unknown>;asset?:Asset;navigation?:PublicCmsNavigation|null}){
 return <CmsPromoScrollSection className={"cg-site-promo"+(asset?"":" cg-site-promo-text")}>
  <Photo asset={asset} className="cg-site-promo-img"/>
  <div className="cg-site-promo-inner">
   {!!text(fields.eyebrow)&&<p className="cg-site-eyebrow">{text(fields.eyebrow)}</p>}
   {!!text(fields.heading)&&<h2>{text(fields.heading)}</h2>}
   {!!text(fields.body)&&<p>{text(fields.body)}</p>}
   {asset?.altText.match(/^(AI-generated illustration|Editorial illustration)/)&&<p>Illustration; not a photograph of Foundation activities.</p>}
   <CmsAction label={fields.label} href={fields.path} navigation={navigation}/>
  </div>
 </CmsPromoScrollSection>;
}
function Features({fields,assets}:{fields:Record<string,unknown>;assets:Asset[]}){
 const cards=Array.isArray(fields.cards)?fields.cards.slice(0,3):[];
 return <section className="cg-site-features cg-site-content">
  {text(fields.eyebrow)&&<p className="cg-site-eyebrow">{text(fields.eyebrow)}</p>}
  <div className="cg-site-feature-title"><h2>{text(fields.heading)}</h2>
   {text(fields.body)&&<p>{text(fields.body)}</p>}</div>
  <div className="cg-site-feature-grid">{cards.map((value,i)=>{
   if(!value||typeof value!=="object"||Array.isArray(value))return null;
   const card=value as Record<string,unknown>;
   const image=assets.find(x=>x.role==="FEATURE"&&x.order===i);
   return <article className="cg-site-feature-card" key={i}>
    {image?<div className="cg-site-feature-image">
     <Photo asset={image} className="cg-site-card-img"/>
     {!!text(card.label)&&<span className="cg-site-card-tag">{text(card.label)}</span>}
    </div>:!!text(card.label)&&<p className="cg-site-eyebrow">{text(card.label)}</p>}
    <h3>{text(card.title)}</h3><p>{text(card.body)}</p>
    {image?.altText.match(/^(AI-generated illustration|Editorial illustration)/)&&<p className="cg-site-provenance">Illustration; not a photograph of Foundation activities.</p>}
   </article>;
  })}</div>
 </section>;
}
function JoinCards({fields,navigation}:{fields:Record<string,unknown>;navigation?:PublicCmsNavigation|null}){
 const joinLink=(type:"memberJoin"|"volunteerJoin")=>{
  const target=navigation?.[type];
  // No fictional registration screen: only actual owner-published destinations.
  const expected=type==="memberJoin"?"/membership":"/volunteer";
  return target?.visible===true&&target.path===expected?expected:null;
 };
 return <section className="cg-site-join-grid cg-site-content" aria-label="Join CareGanga">
  {(["volunteer","member"] as const).map(kind=>{
   const ownVolunteer=kind==="volunteer";
   const href=joinLink(ownVolunteer?"volunteerJoin":"memberJoin");
   return <article className={"cg-site-join-card "+(ownVolunteer?"volunteer":"member")} key={kind}>
    <span className="cg-site-join-icon" aria-hidden="true">{ownVolunteer?"♡":"♙"}</span>
    <h2>{text(fields[ownVolunteer?"volunteerTitle":"memberTitle"])}</h2>
    <p>{text(fields[ownVolunteer?"volunteerBody":"memberBody"])}</p>
    <ul>{list(fields[ownVolunteer?"volunteerBenefits":"memberBenefits"]).map((item,i)=>
     <li key={i}>{item}</li>)}</ul>
    {href&&<Link href={href} className="cg-site-action is-white">
     {ownVolunteer?"Start Volunteering":"Join as Member"}</Link>}
   </article>;
  })}
 </section>;
}
function Team({fields,assets}:{fields:Record<string,unknown>;assets:Asset[]}){
 const members=Array.isArray(fields.members)?fields.members.map((person,index)=>({person,index})).filter(({person})=>person&&typeof person==="object"&&!Array.isArray(person)&&person.consentConfirmed===true&&text(person.name).trim()&&text(person.designation).trim()):[];
 return <section className="cg-site-team cg-site-content">
  <h2>{text(fields.heading)||"Our team"}</h2>
  {!members.length?<div className="cg-site-empty" role="status"><strong>No public profiles yet</strong><p>Consented team profiles will appear here once published.</p></div>:<div className="cg-site-team-grid">{members.map(({person,index:i})=>{
   if(!person||typeof person!=="object"||Array.isArray(person)||
      person.consentConfirmed!==true)return null;
   const p=person as Record<string,unknown>;
   return <article className="cg-site-person" key={i}>
    <Photo asset={assets.find(x=>x.role==="TEAM"&&x.order===i)} className="cg-site-person-img"/>
    <h3>{text(p.name)}</h3><strong>{text(p.designation)}</strong>
    {!!text(p.bio)&&<p>{text(p.bio)}</p>}
   </article>;
  })}</div>}
 </section>;
}
export function SiteFooter({data,navigation}:{data:Record<string,unknown>;
 navigation?:PublicCmsNavigation|null}){
 const isPublished=(path:string)=>navigation?.publishedRoutes?.some(v=>v.path===path)===true;
 const phone=text(data.phone),email=text(data.email);
 const whatsapp=text(data.whatsappNumber);
 const number=/^\+?[1-9][0-9]{9,14}$/.test(whatsapp)?whatsapp.replace(/\D/g,""):"";
 const legal=[["Terms & Conditions","terms-and-conditions"],
  ["Privacy Policy","privacy-policy"],["Cookie Policy","cookie-policy"],
  ["Disclaimer","disclaimer"],["Refund & Cancellation","refund-and-cancellation"],
  ["Grievance Redressal","grievance-redressal"],
  ["Copyright & Intellectual Property","copyright-and-intellectual-property"]] as const;
 return <>
  <footer className="cg-site-footer">
   <div className="cg-site-footer-grid">
    <div className="cg-site-footer-brand-col"><Link href="/" className="cg-site-footer-brand">
     <img src="/careganga-mark.webp" width={46} height={46} alt=""/>
     <span className="cg-site-footer-brand-text"><strong>CareGanga</strong><small>FOUNDATION</small></span></Link>
     {!!text(data.mission)&&<p className="cg-site-footer-mission">{text(data.mission)}</p>}
     <address className="cg-site-footer-contact">
      {!!text(data.address)&&<span className="cg-site-footer-contact-row"><MapPin size={14} aria-hidden="true"/><span>{text(data.address)}</span></span>}
      {phone&&<a className="cg-site-footer-contact-row" href={"tel:"+phone.replace(/[^+0-9]/g,"")}><Phone size={14} aria-hidden="true"/><span>{phone}</span></a>}
      {email&&<a className="cg-site-footer-contact-row" href={"mailto:"+email}><Mail size={14} aria-hidden="true"/><span>{email}</span></a>}
     </address>
    </div>
    <div><h3>QUICK LINKS</h3>
     {isPublished("/about")?<Link href="/about">About Us</Link>:<span aria-disabled="true" className="cg-site-unavailable">About Us <small>Not published yet</small></span>}
     <Link href="/campaigns">Campaigns</Link>
     <Link href="/donate">Donate</Link>
     {isPublished("/our-impact")&&<Link href="/our-impact">Our Impact</Link>}
     {isPublished("/gallery")&&<Link href="/gallery">Media Gallery</Link>}
     <Link href={isPublished("/healthcare")?"/healthcare":"/health-network"}>Healthcare Assistance</Link>
     <Link href="/contact">Contact</Link></div>
    <div><h3>POLICIES & LEGAL</h3>
     {legal.map(([label,slug])=>isPublished("/policies/"+slug)?
      <Link key={slug} href={"/policies/"+slug}>{label}</Link>:
      <span key={slug} className="cg-site-unavailable" aria-disabled="true">{label}<small>Not published yet</small></span>)}
     {isPublished("/ngo-information")&&<Link href="/ngo-information">NGO Information &amp; 80G</Link>}</div>
    <div><h3>SUBSCRIBE TO NEWSLETTER</h3>
     {!!text(data.newsletterText)&&<p>{text(data.newsletterText)}</p>}
     <Cg19NewsletterForm/>
    </div>
   </div>
   <div className="cg-site-footer-bottom">
    <div className="cg-site-footer-copy">
     <span>© {new Date().getFullYear()} CareGanga Foundation. All rights reserved.</span>
     <span className="cg-site-footer-legal-inline">
      {isPublished("/policies/privacy-policy")&&<Link href="/policies/privacy-policy">Privacy Policy</Link>}
      {isPublished("/policies/privacy-policy")&&isPublished("/policies/terms-and-conditions")&&<span aria-hidden="true">·</span>}
      {isPublished("/policies/terms-and-conditions")&&<Link href="/policies/terms-and-conditions">Terms &amp; Conditions</Link>}
     </span>
    </div>
    <div className="cg-site-footer-socials">
     {typeof data.facebookUrl==="string"&&/^https?:\/\//.test(data.facebookUrl)?
      <a href={data.facebookUrl} target="_blank" rel="noopener noreferrer" aria-label="CareGanga Foundation on Facebook">
       <svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg>
      </a>:
      <span aria-label="Facebook — not configured" aria-disabled="true">
       <svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg>
      </span>}
     {typeof data.instagramUrl==="string"&&/^https?:\/\//.test(data.instagramUrl)?
      <a href={data.instagramUrl} target="_blank" rel="noopener noreferrer" aria-label="CareGanga Foundation on Instagram">
       <svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect width="20" height="20" x="2" y="2" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" x2="17.51" y1="6.5" y2="6.5"/></svg>
      </a>:
      <span aria-label="Instagram — not configured" aria-disabled="true">
       <svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect width="20" height="20" x="2" y="2" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" x2="17.51" y1="6.5" y2="6.5"/></svg>
      </span>}
     {typeof data.youtubeUrl==="string"&&/^https?:\/\//.test(data.youtubeUrl)?
      <a href={data.youtubeUrl} target="_blank" rel="noopener noreferrer" aria-label="CareGanga Foundation on YouTube">
       <svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17"/><path d="m10 15 5-3-5-3z"/></svg>
      </a>:
      <span aria-label="YouTube — not configured" aria-disabled="true">
       <svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17"/><path d="m10 15 5-3-5-3z"/></svg>
      </span>}
     {number.length>=10&&number.length<=15&&
      <a href={"https://wa.me/"+number} target="_blank" rel="noopener noreferrer" aria-label="CareGanga Foundation on WhatsApp">
       <svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11.5a8 8 0 0 1-8 8 8 8 0 0 1-3.3-.7L4 20l1.2-4.5A8 8 0 1 1 20 11.5Z"/><path d="M8.8 8.1c.6 3 2.1 4.5 5.1 5.7l1.2-1.2 1.7 1.2c-.4 1.4-1.2 2-2.4 1.8-3.4-.7-6.5-3.7-7.2-7.1-.2-1.1.3-2 1.7-2.4l1.2 1.7-1.3 1.3"/></svg>
      </a>}
    </div>
   </div>
  </footer>
  <div className="cg-site-floating">
   <Link className="cg-site-float-donate" href="/donate"
     aria-label="Donate to CareGanga Foundation">♥ &nbsp; DONATE NOW</Link>
   <div className="cg-site-float-right-stack">
    {number.length>=10&&number.length<=15&&
     <a className="cg-site-float-whatsapp" href={"https://wa.me/"+number}
      target="_blank" rel="noopener noreferrer" aria-label="Contact CareGanga on WhatsApp">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11.5a8 8 0 0 1-8 8 8 8 0 0 1-3.3-.7L4 20l1.2-4.5A8 8 0 1 1 20 11.5Z"/><path d="M8.8 8.1c.6 3 2.1 4.5 5.1 5.7l1.2-1.2 1.7 1.2c-.4 1.4-1.2 2-2.4 1.8-3.4-.7-6.5-3.7-7.2-7.1-.2-1.1.3-2 1.7-2.4l1.2 1.7-1.3 1.3"/></svg></a>}
    <CmsScrollFlowerButton/>
   </div>
  </div>
 </>;
}
/** Shared original public shell for genuine non-CMS owner projections.
 * This does not invent a second CMS page or reusable business master.
 */
export {RichText, Promo, Features, JoinCards, Team, CmsAction, Photo};
export function CmsPublicShell({children,navigation,siteFooter}:{children:ReactNode;
 navigation?:PublicCmsNavigation|null;siteFooter?:Record<string,unknown>|null}){
 const footer=siteFooter??{};
 return <main className="cg-site">
  <CmsSiteHeader navigation={navigation} contact={{
   address:text(footer.address),phone:text(footer.phone),email:text(footer.email),whatsappNumber:text(footer.whatsappNumber)}}/>
  {children}
  <SiteFooter data={footer} navigation={navigation}/>
 </main>;
}
/** Greenfield site uses the CLIENT-owned original gold/green public reference.
 * Only vetted CG-18 published DTO reaches this view; no private author data.
 * Admin blue design tokens are intentionally not used for public appearance.
 */
export function CmsPublicPage({page,navigation,siteFooter,children,mediaScope,sidebar,contactForm,projectFilters,projectCategory,privateDraft=false}:{
 page:PublicCmsPage;navigation?:PublicCmsNavigation|null;
 siteFooter?:Record<string,unknown>|null;children?:ReactNode;
 mediaScope?:CmsMediaType;sidebar?:ReactNode;contactForm?:ReactNode;projectFilters?:ReactNode;projectCategory?:string;privateDraft?:boolean}){
 const sections=[...page.sections].sort((a,b)=>a.order-b.order);
 const assets=page.assets??[];
 const ownFooter=sections.find(x=>x.kind==="SITE_FOOTER")?.fields;
 const footer=ownFooter??siteFooter??{};
 const heroes=sections.filter(x=>x.kind==="HERO"&&x.fields.visible!==false).map(section=>({
  section,hero:assets.find(x=>x.role==="HERO"&&x.order===section.order),
  mobile:assets.find(x=>x.role==="MOBILE_HERO"&&x.order===section.order)
 }));
 const effectiveHeroSlides=heroes;
 return <main className="cg-site">
  <CmsSiteHeader navigation={navigation} contact={{
   address:text(footer.address),phone:text(footer.phone),email:text(footer.email),whatsappNumber:text(footer.whatsappNumber)}}/>
  <div className={sidebar?"cg-site-ngo-layout":undefined}>
   {sidebar&&<aside className="cg-site-ngo-sidebar">{sidebar}</aside>}
   <div className={"cg-site-sections cg-site-page-"+page.kind.toLowerCase()}>
   {page.kind==="POLICY"&&isFooterPolicy(page.slug)?<CmsPolicyPage key={page.slug+":"+page.effectiveGeneration} page={page}/>:page.kind==="ABOUT"?<CmsAboutView page={page} navigation={navigation}/>:<>
   {!effectiveHeroSlides.length&&!["POLICY","IMPACT","COMPLIANCE","GALLERY","CONTACT","ARTICLE"].includes(page.kind)&&<header className="cg-site-content cg-site-page-heading"><p className="cg-site-eyebrow">CareGanga Foundation</p><h1>{page.title}</h1></header>}
   {page.kind==="POLICY"&&<header className="cg-site-content cg-site-policy-title"><Link href="/" className="cg-site-editorial-back">Return to homepage</Link><p className="cg-site-eyebrow">Policies &amp; Legal</p><h1>{page.title}</h1></header>}
   {effectiveHeroSlides.length>0&&<CmsHeroCarousel slides={effectiveHeroSlides} navigation={navigation}/>}
   {page.kind==="IMPACT"?<CmsImpactPage sections={sections} assets={assets} navigation={navigation}/>:sections.filter(x=>x.kind!=="HERO"&&x.kind!=="SITE_FOOTER"&&!(x.kind==="RICH_TEXT"&&x.fields.placement))
    .map((section,i)=>{
     const key=section.kind+"-"+section.order+"-"+i;
     if(section.kind==="RICH_TEXT"){
      if(page.kind==="HOME"&&/media gallery/i.test(text(section.fields.heading))&&children)return <Fragment key={key}>{children}</Fragment>;
      /* Hidden per owner instruction (2026-11-29): keep code & CMS data intact; do not render Accountability & Transparency on public Home until re-enabled. */
      if(page.kind==="HOME"&&/accountability\s*&\s*transparency/i.test(text(section.fields.heading)))return null;
      const isHomePrimary=page.kind==="HOME"&&(/about care\s*ganga/i.test(text(section.fields.eyebrow))||section.order===20);
      return <RichText key={key} fields={section.fields} homePrimary={isHomePrimary}
       asset={assets.find(x=>x.role==="ABOUT"&&x.order===section.order)}/>;
     }
     if(section.kind==="CTA"){
      const hasMediaRich=page.kind==="HOME"&&sections.some(s=>s.kind==="RICH_TEXT"&&/media gallery/i.test(text(s.fields.heading)));
      return <Fragment key={key}>{page.kind==="HOME"&&!hasMediaRich&&children}<Promo fields={section.fields} navigation={navigation}
       asset={assets.find(x=>x.role==="PROMO"&&x.order===section.order)}/></Fragment>;
     }
     if(section.kind==="FEATURE_CARDS")return <Features key={key}
      fields={section.fields} assets={assets}/>;
     if(section.kind==="JOIN_CARDS")return <JoinCards key={key}
      fields={section.fields} navigation={navigation}/>;
     if(section.kind==="TEAM")return <Team key={key}
      fields={section.fields} assets={assets}/>;
     if(section.kind==="IMPACT_GROUP")return <CmsImpactGroup key={key}
      section={section} assets={assets} navigation={navigation}/>;
     if(section.kind==="COMPLIANCE_FACTS")return <CmsCompliance key={key}
      section={section} assets={assets} privateDraft={privateDraft}/>;
     if(section.kind==="GALLERY_GRID")return <CmsGallery key={key}
      section={section} assets={assets} mediaScope={mediaScope} embedded={page.kind!=="GALLERY"}/>;
     if(section.kind==="ARTICLE_BODY")return <CmsArticle key={key}
      section={section} assets={assets}/>;
     if(section.kind==="HEALTHCARE_CATEGORIES")return <CmsHealthcare key={key}
      section={section} assets={assets}/>;
     if(section.kind==="PARTNER_CARDS"){
      const cards=Array.isArray(section.fields.cards)?section.fields.cards.flatMap((value,index)=>{
       if(!value||typeof value!=="object"||Array.isArray(value))return [];
       const x=value as Record<string,unknown>;
       if(typeof x.name!=="string"||typeof x.summary!=="string"||!Number.isSafeInteger(x.originalIndex))return [];
       return [{name:x.name,summary:x.summary,originalIndex:x.originalIndex as number,index}];
      }):[];
      return <section key={key} className="cg-site-content cg-site-partners" aria-label="Published Foundation partners">
       <h2>{text(section.fields.heading)||"Corporate Partners"}</h2>
       {text(section.fields.intro)&&<p>{text(section.fields.intro)}</p>}
       {cards.length===0?<p>Partner information will appear here when it is verified and published.</p>:
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))",gap:16}}>
         {cards.map(card=>{
          const logo=assets.find(v=>v.role==="FEATURE"&&v.order===card.originalIndex);
          return <article key={card.index} style={{border:"1px solid var(--cg-border,#dce6e2)",borderRadius:12,padding:20}}>
           {logo&&<Photo asset={logo} className="cg-site-about-img"/>}
           <h3>{card.name}</h3><p>{card.summary}</p>
          </article>;
         })}
        </div>}
      </section>;
     }
     if(section.kind==="CONTACT_INFO")return <CmsContactInfo key={key} section={section} assets={assets} form={section===sections.find(s=>s.kind==="CONTACT_INFO")?contactForm:undefined}/>;
     if(section.kind==="CAMPAIGN_TEASER"){
      const cards=Array.isArray(section.fields.cards)?
       section.fields.cards.filter(x=>x&&typeof x==="object"&&
        typeof (x as Record<string,unknown>).slug==="string"&&
        /^cg-camp-[0-9]{8}$/.test(String((x as Record<string,unknown>).slug))) as PublicCampaign[]:[];
      return <CampaignPublicCards key={key} heading={text(section.fields.heading)||"Campaigns"} cards={cards}/>;
     }
     if(section.kind==="PROJECT_TEASER"){if(page.kind==="HOME")return null;const cards=Array.isArray(section.fields.cards)?section.fields.cards:[];return <section key={key} className="cg-site-content cg-site-project-section">{(heroes.length>0||page.kind!=="PROJECTS"||(text(section.fields.heading)||"Projects").trim().toLowerCase()!==page.title.trim().toLowerCase())&&<h2>{text(section.fields.heading)||"Projects"}</h2>}{section===sections.find(s=>s.kind==="PROJECT_TEASER")&&projectFilters}{!cards.length?<div className="cg-site-empty" role="status"><strong>{projectCategory?"No projects match this category":"No projects to display yet"}</strong><p>{projectCategory?"Select another category to explore published projects.":"Published project updates will appear here."}</p>{projectCategory&&(page.slug==="our-work"||page.slug==="upcoming-projects")&&<Link href={"/"+page.slug} className="cg-site-project-reset">Show all projects</Link>}{page.slug==="home"&&navigation?.publishedRoutes?.some(v=>v.path==="/our-work")&&<Link href="/our-work" className="cg-site-action">Explore our work</Link>}</div>:cards.map((item,j)=>{if(!item||typeof item!=="object")return null;const p=item as Record<string,unknown>;return <article key={j} className="cg-site-project-card">{/^\/api\/public\/content\/media\/[a-f0-9-]{36}$/i.test(text(p.coverSrc))&&<img src={text(p.coverSrc)} alt={text(p.title)} loading="lazy" className="cg-site-project-cover"/>}<div className="cg-site-project-copy"><p className="cg-site-eyebrow">{text(p.category)} · {text(p.status)==="PLANNED"?"Planned":"Active"}</p><h3>{text(p.title)}</h3><p>{text(p.area)}</p><p>{text(p.summary)}</p>{text(p.launch)&&<p>Planned start: {text(p.launch)}</p>}</div></article>;})}</section>;}
     // Never infer operational projects from CMS-only teaser text.
     return null;
    })}</>}
   </div>
  </div>
  {page.kind!=="HOME"&&children}
  <SiteFooter data={footer} navigation={navigation}/>
 </main>;
}
