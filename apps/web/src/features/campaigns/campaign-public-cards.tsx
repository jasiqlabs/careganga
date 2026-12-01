"use client";
import {useState} from "react";
import Link from "next/link";
import {goalText,type PublicCampaign} from "./campaign-public-source";
export function CampaignPublicCards({cards,heading="Campaigns",donationsEnabled=false,searchable=false}:{cards:PublicCampaign[];heading?:string;donationsEnabled?:boolean;searchable?:boolean}){
 const [query,setQuery]=useState(""),[category,setCategory]=useState("All");
 const normalize=(v:string)=>v.trim().toLowerCase().replace(/[^a-z0-9]/g,"");
 const categories=["Education","Healthcare","Environment","Poverty","Disaster-Relief","Animal-Welfare","Other"];
 const extra=Array.from(new Set(cards.map(c=>c.category).filter(c=>c&&!categories.some(k=>normalize(k)===normalize(c)))));
 const visible=searchable?cards.filter(c=>(category==="All"||normalize(c.category)===normalize(category))&&[c.title,c.summary,c.category,c.area].some(v=>v.toLowerCase().includes(query.trim().toLowerCase()))):cards;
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
