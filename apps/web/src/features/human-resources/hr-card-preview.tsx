"use client";
import {useState} from "react";
import {hrCardPreview,type CardPreviewSubject} from "../../../../../packages/design-tokens/src/hr-card-preview";
import "./hr-card-preview.css";
export function HrCardPreview({person,body,issueDate,expiry,blocked,onPdf}:{person?:CardPreviewSubject;body?:string;issueDate:string;expiry:string;blocked:boolean;onPdf:()=>void}){
 const [side,setSide]=useState<"both"|"front"|"back">("both");
 const card=person&&body!==undefined?hrCardPreview(person,body,issueDate,expiry):null;
 return <section className="cg-hr-card-preview" aria-label="Official photo ID card preview">
 <header><div><h3>Official Photo ID Card Preview</h3><small>{card?.format??"CR80 portrait"} · Draft</small></div><div role="group" aria-label="Preview sides">{(["both","front","back"] as const).map(s=><button key={s} type="button" aria-pressed={side===s} onClick={()=>setSide(s)}>{s==="both"?"Both sides":s==="front"?"Front":"Back"}</button>)}</div></header>
 {card?<div className="cg-hr-card-stage">
 {side!=="back"&&<article className="cg-hr-card-side" aria-label="Front"><div className="cg-hr-card-brand">CAREGANGA FOUNDATION<small>EMPLOYEE IDENTIFICATION</small></div><div className="cg-hr-card-inner"><div className="cg-hr-card-portrait">{card.portrait}</div><strong>{card.name}</strong>{card.designation&&<span className="cg-hr-card-role">{card.designation}</span>}<dl>{card.fields.map(f=><div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl></div><footer>{card.status}</footer></article>}
 {side!=="front"&&<article className="cg-hr-card-side" aria-label="Back"><div className="cg-hr-card-brand">CAREGANGA FOUNDATION<small>EMPLOYEE IDENTIFICATION</small></div><div className="cg-hr-card-inner"><strong>VERIFY EMPLOYEE CARD</strong><div className="cg-hr-card-qr">{card.verification}</div><small>Signature and seal only after issue.</small><small>Authorized signatory</small></div><footer>{card.status}</footer></article>}
 </div>:<p role="status">Choose an eligible employee and an approved template to preview both sides.</p>}
 <div className="cg-hr-card-actions"><small>Exact portrait and print geometry are available in the protected PDF. This layout is not an issued card.</small><button type="button" disabled={blocked||!card} onClick={onPdf}>Save Draft &amp; Open PDF</button></div></section>;
}
