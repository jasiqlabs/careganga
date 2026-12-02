"use client";
import {useState} from "react";
import Link from "next/link";
import {ArrowRight,Heart,Image as ImageIcon,MapPin,Search,X} from "lucide-react";
import styles from "./campaign-discovery.module.css";
import {goalText,type PublicCampaign} from "./campaign-public-source";
export function CampaignPublicCards({cards,heading="Campaigns",donationsEnabled=false,searchable=false}:{cards:PublicCampaign[];heading?:string;donationsEnabled?:boolean;searchable?:boolean}){
 const [query,setQuery]=useState(""),[category,setCategory]=useState("All");
 const normalize=(v:string)=>v.trim().toLowerCase().replace(/[^a-z0-9]/g,"");
 const categories=["Education","Healthcare","Environment","Poverty","Disaster-Relief","Animal-Welfare","Other"];
 const extra=Array.from(new Set(cards.map(c=>c.category).filter(c=>c&&!categories.some(k=>normalize(k)===normalize(c)))));
 const visible=searchable?cards.filter(c=>(category==="All"||normalize(c.category)===normalize(category))&&[c.title,c.summary,c.category,c.area].some(v=>v.toLowerCase().includes(query.trim().toLowerCase()))):cards;
 if(searchable)return <section className={styles.discovery} aria-label="Published fundraising campaigns">
  <div className={styles.filters}>
   <label className={styles.search}><Search size={20} aria-hidden="true"/><input aria-label="Search campaigns" placeholder="Search by cause, campaign or location" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button type="button" aria-label="Clear search" onClick={()=>setQuery("")}><X size={18}/></button>}</label>
   <div className={styles.categories} role="group" aria-label="Campaign categories">
    {["All",...categories,...extra.filter(k=>normalize(k)!=="all")].map(k=><button key={k} type="button" aria-pressed={category===k} onClick={()=>setCategory(k)}>{k==="All"?"All causes":k.replaceAll("-"," ")}</button>)}
   </div>
  </div>
  <div className={styles.results}><div><h2>{category==="All"?"Explore our campaigns":category.replaceAll("-"," ")+" campaigns"}</h2><p role="status" aria-live="polite">{visible.length} campaign{visible.length===1?"":"s"} {query.trim()||category!=="All"?"found":"available"}</p></div>{(query||category!=="All")&&<button type="button" onClick={()=>{setQuery("");setCategory("All");}}>Reset filters <X size={15}/></button>}</div>
  {!visible.length?<div className={styles.empty}><Search size={30} aria-hidden="true"/><h3>{cards.length?"No matching campaigns":"No campaigns published yet"}</h3><p>{cards.length?"Try another search or choose a different cause.":"Please check back for new campaigns."}</p>{cards.length>0&&<button type="button" onClick={()=>{setQuery("");setCategory("All");}}>Show all campaigns</button>}</div>:
   <div className={styles.grid}>{visible.map(c=><DiscoveryCard key={c.slug} campaign={c} donationsEnabled={donationsEnabled}/>)}</div>}
  {visible.length>0&&<p className={styles.fundingNote}>Amounts raised reflect verified donations, less confirmed refunds. Pending payments are excluded.</p>}
 </section>;
 return <section className="cg-site-content cg-site-campaigns" aria-label="Published fundraising campaigns">
  {searchable?<div className="cg-campaign-discovery"><label className="cg-campaign-search"><span aria-hidden="true">⌕</span><input aria-label="Search campaigns" placeholder="Search campaigns..." value={query} onChange={e=>setQuery(e.target.value)}/></label><div className="cg-campaign-categories" aria-label="Campaign categories">{["All",...categories,...extra.filter(k=>normalize(k)!=="all")].map(k=><button key={k} type="button" aria-pressed={category===k} onClick={()=>setCategory(k)}>{k}</button>)}</div></div>:<h2>{heading}</h2>}
  {!visible.length?<div className="cg-site-empty" role="status">{searchable?<p>No campaigns found matching your search or filter.</p>:<><strong>No campaigns published yet</strong><p>Independently approved Foundation campaigns will appear here.</p></>}</div>:
   <div className="cg-site-campaign-grid">
    {visible.map(c=><article key={c.slug} className="cg-site-campaign-card">
     {(c.coverSrc||c.heroSrc)&&<img alt={c.heroAlt||c.title} src={c.coverSrc||c.heroSrc||""}
      loading="lazy" className="cg-site-campaign-image"/>}
     <span className="cg-site-eyebrow">{c.category}{c.organizer?" · "+c.organizer:""}</span>
     <h3 style={{margin:0}}>{c.title}</h3>
     {c.area&&<p style={{margin:0}}>{c.area}</p>}
     {c.summary&&<p style={{margin:0}}>{c.summary}</p>}
     {goalText(c.goalMinor)&&<p style={{margin:0}}><strong>Fundraising goal: {goalText(c.goalMinor)}</strong><small style={{display:"block"}}>Planned target, not money received</small></p>}
     <p style={{margin:0}}><strong>Raised: {goalText(c.raisedMinor)}</strong>
      <small style={{display:"block"}}>{c.donationCount!=null?`${c.donationCount} contribution${c.donationCount===1?"":"s"} · `:""}Verified donations, less confirmed refunds</small></p>
     <div className="cg-site-campaign-actions"><Link href={"/campaigns/"+c.slug}>Read about this campaign</Link>
     {donationsEnabled&&<Link href={"/donate?campaign="+encodeURIComponent(c.slug)}>Support this campaign</Link>}</div>
    </article>)}
   </div>}
 </section>;
}

function DiscoveryCard({campaign:c,donationsEnabled}:{campaign:PublicCampaign;donationsEnabled:boolean}){
 const media=c.coverSrc||c.heroSrc;
 const [failedMedia,setFailedMedia]=useState<string|null>(null);
 const goal=goalText(c.goalMinor),raised=goalText(c.raisedMinor);
 const pct=c.goalMinor&&BigInt(c.goalMinor)>0n?Number(BigInt(c.raisedMinor)*10000n/BigInt(c.goalMinor))/100:null;
 const organizer=c.organizer?.trim();
 const detailHref="/campaigns/"+c.slug;
 return <article className={styles.card}>
  <Link href={detailHref} className={styles.media} aria-label={"Read about "+c.title}>
   {media&&failedMedia!==media?<img src={media} alt={c.heroAlt||c.title} loading="lazy" decoding="async" onError={()=>setFailedMedia(media)}/>:<span className={styles.placeholder}><ImageIcon size={32} aria-hidden="true"/><span>{c.category}</span><small>Campaign image unavailable</small></span>}
   <span className={styles.categoryBadge}>{c.category}</span>
  </Link>
  <div className={styles.cardBody}>
   <div className={styles.intro}>
    {organizer&&<p className={styles.organizer}>{organizer}</p>}
    <h3><Link href={detailHref}>{c.title}</Link></h3>
    {c.area&&<p className={styles.location}><MapPin size={15} aria-hidden="true"/>{c.area}</p>}
    {c.summary&&<p className={styles.summary}>{c.summary}</p>}
   </div>
   <div className={styles.funding}>
    <div className={styles.fundingNumbers}><div><span>Raised</span><strong>{raised??"—"}</strong></div>{goal&&<div><span>Goal</span><strong>{goal}</strong></div>}</div>
    {pct!==null&&<><progress className={styles.progress} value={Math.max(0,Math.min(100,pct))} max={100} aria-label={"Fundraising progress for "+c.title}/><div className={styles.fundingMeta}><span>{pct.toLocaleString("en-IN",{maximumFractionDigits:1})}% of goal</span>{c.donationCount!=null&&<span>{c.donationCount} contribution{c.donationCount===1?"":"s"}</span>}</div></>}
    {pct===null&&c.donationCount!=null&&<p className={styles.fundingMeta}>{c.donationCount} contribution{c.donationCount===1?"":"s"}</p>}
   </div>
   <div className={styles.actions}>
    <Link className={styles.details} href={detailHref} aria-label={"Read about this campaign: "+c.title}>View details <ArrowRight size={15} aria-hidden="true"/></Link>
    {donationsEnabled&&<Link className={styles.support} href={"/donate?campaign="+encodeURIComponent(c.slug)} aria-label={"Support this campaign: "+c.title}><Heart size={16} aria-hidden="true"/> Donate</Link>}
   </div>
  </div>
 </article>;
}
