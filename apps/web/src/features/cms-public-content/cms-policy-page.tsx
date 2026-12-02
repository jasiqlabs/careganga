"use client";
import {useState,useRef} from "react";
import Link from "next/link";
import {ChevronDown,FileText,ShieldCheck,Info,LockKeyhole,Users,Mail,Globe,Scale,CheckCircle2} from "lucide-react";
import type {PublicCmsPage} from "./cms-public-page";
import styles from "./cms-policy-page.module.css";
const text=(v:unknown)=>typeof v==="string"?v:"";
const icons=[FileText,Info,ShieldCheck,LockKeyhole,Users,Globe,Scale,CheckCircle2];
const accents=["amber","pink","green","blue","purple","orange"] as const;
export const isFooterPolicy=(slug:string)=>["terms-and-conditions","privacy-policy","cookie-policy","disclaimer","refund-and-cancellation","grievance-redressal","copyright-and-intellectual-property"].includes(slug);
const titleTone=(slug:string)=>slug==="cookie-policy"?"blue":slug==="copyright-and-intellectual-property"?"purple":slug==="disclaimer"?"amber":"green";
export function CmsPolicyPage({page}:{page:PublicCmsPage}){
 const sections=page.sections.filter(s=>s.kind==="RICH_TEXT").sort((a,b)=>a.order-b.order);
 const meta=sections[0]?.fields??{};
 const [active,setActive]=useState<number|null>(sections[0]?.order??null);
 const refs=useRef<Record<number,HTMLElement|null>>({});
 const jump=(order:number)=>{setActive(order);requestAnimationFrame(()=>refs.current[order]?.scrollIntoView({block:"start",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"}));};
 const email=text(meta.policyContactEmail);
 return <div className={styles.root} data-tone={titleTone(page.slug)}>
  <header className={styles.hero}><div className={styles.inner}>
   <nav className={styles.crumb} aria-label="Breadcrumb"><Link href="/">Home</Link><span aria-hidden="true"> › </span><span>Legal</span><span aria-hidden="true"> › </span><span aria-current="page">{page.title}</span></nav>
   <div className={styles.heroRow}><div>
    <p className={styles.badge}><ShieldCheck size={13} aria-hidden="true"/>{text(meta.eyebrow)||"Policies & Legal"}</p>
    <h1><span>CareGanga</span><strong>{page.title}</strong></h1>
   </div><div className={styles.metadata}>
    {!!text(meta.policyEffectiveDate)&&<div><small>Effective date</small><b>{text(meta.policyEffectiveDate)}</b></div>}
    {!!text(meta.policyVersion)&&<div><small>Version</small><b>{text(meta.policyVersion)}</b></div>}
   </div></div>
  </div></header>
  <div className={styles.layout}>
   <aside className={styles.sidebar}><nav className={styles.contents} aria-label="Table of contents"><div className={styles.contentsTitle}><span>Table of contents</span><b>{sections.length} sections</b></div>
    {sections.map((s,i)=><button type="button" key={s.order} className={styles.tocButton} data-accent={accents[i%accents.length]} aria-current={active===s.order?"location":undefined} onClick={()=>jump(s.order)}><span>{i+1}</span>{text(s.fields.heading)}<span aria-hidden="true">›</span></button>)}
   </nav>
   {!!(text(meta.policyContactTitle)||text(meta.policyContactBody)||email)&&<section className={styles.contact}><Mail size={21} aria-hidden="true"/><h2>{text(meta.policyContactTitle)}</h2><p>{text(meta.policyContactBody)}</p>{email&&<a href={"mailto:"+email}>{email} →</a>}</section>}</aside>
   <div className={styles.cards}>{sections.map((s,i)=>{const opened=active===s.order;const Icon=icons[i%icons.length];const id="cg-policy-"+s.order;return <section key={s.order} ref={el=>{refs.current[s.order]=el;}} className={styles.card} data-accent={accents[i%accents.length]}>
    <h2><button type="button" aria-expanded={opened} aria-controls={id} onClick={()=>setActive(opened?null:s.order)}><span className={styles.number}>{String(i+1).padStart(2,"0")}</span><span className={styles.sectionIcon}><Icon size={16} aria-hidden="true"/></span><span className={styles.sectionTitle}>{i+1}. {text(s.fields.heading)}</span><span className={styles.chevron}><ChevronDown size={15} aria-hidden="true"/></span></button></h2>
    <div id={id} hidden={!opened} className={styles.body}>{text(s.fields.body).split(/\n\s*\n/).filter(Boolean).map((p,j)=><p key={j}>{p}</p>)}{Array.isArray(s.fields.highlights)&&s.fields.highlights.length>0&&<ul>{s.fields.highlights.filter(v=>typeof v==="string").map((v,j)=><li key={j}>{v}</li>)}</ul>}</div>
   </section>;})}</div>
  </div>
 </div>;
}
