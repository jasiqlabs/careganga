"use client";
import {useMemo,useState} from "react";

type RecordFields=Record<string,unknown>;
type Asset={role:string;altText:string;src:string;order:number};
type GalleryFields={heading:unknown;description:unknown;items:unknown;
 photosEmptyText?:unknown;videosEmptyText?:unknown;publicationsEmptyText?:unknown};
export type CmsMediaType="PHOTO"|"VIDEO"|"PUBLICATION";
const text=(v:unknown)=>typeof v==="string"?v:"";
const records=(v:unknown):RecordFields[]=>Array.isArray(v)?
 v.filter(x=>x&&typeof x==="object"&&!Array.isArray(x)).slice(0,12):[];
const singular:Record<CmsMediaType,string>={PHOTO:"photo",VIDEO:"video",PUBLICATION:"publication"};
const labels:Record<CmsMediaType,string>={
 PHOTO:"photos",VIDEO:"videos",PUBLICATION:"publications"
};

/** Original /gallery, /videos and /publications are distinct public views
 * over one effective CG-18 Gallery revision and real CG-19 cleared originals.
 * Neither filters nor empty results create new or private media records.
 */
export function CmsGalleryGridClient({fields,assets,mediaType="PHOTO"}:{
 fields:GalleryFields;assets:Asset[];mediaType?:CmsMediaType}){
 const [category,setCategory]=useState("ALL");
 const [year,setYear]=useState("ALL");
 const [search,setSearch]=useState("");
 const entries=useMemo(()=>{
  const candidates=records(fields.items);
  return candidates.flatMap((item,index)=>{
   if(item.mediaType!==mediaType||!Number.isSafeInteger(item.originalIndex)||Number(item.originalIndex)<0||
    Number(item.originalIndex)>100||candidates.filter(v=>v.originalIndex===item.originalIndex).length!==1||
    !text(item.title).trim()||!text(item.source).trim())return [];
   const day=text(item.asOfDate),stamp=new Date(day+"T00:00:00Z");
   if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(stamp.getTime())||stamp.toISOString().slice(0,10)!==day||day>new Date().toISOString().slice(0,10))return [];
   const placements=assets.filter(a=>a&&a.role==="GALLERY"&&a.order===item.originalIndex);
   if(placements.length!==1)return [];
   const asset=placements[0];
   if(typeof asset.altText!=="string"||!asset.altText.trim()||typeof asset.src!=="string"||
    !/^\/api\/public\/content\/media\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(asset.src))return [];
   return [{item,index,asset}];
  });
 },[fields.items,assets,mediaType]);
 const categories=useMemo(()=>Array.from(new Set(entries.map(({item})=>
  text(item.category)).filter(Boolean))).sort((a,b)=>a.localeCompare(b)),[entries]);
 const years=useMemo(()=>Array.from(new Set(entries.map(({item})=>
  /^\d{4}-\d\d-\d\d$/.test(text(item.asOfDate))?
   text(item.asOfDate).slice(0,4):"").filter(Boolean)))
  .sort((a,b)=>b.localeCompare(a)),[entries]);
 const matches=entries.filter(({item})=>
  (category==="ALL"||item.category===category)&&
  (mediaType!=="PUBLICATION"||year==="ALL"||text(item.asOfDate).startsWith(year+"-"))&&
  (!search.trim()||[item.title,item.caption,item.category]
   .some(x=>text(x).toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))));
 const reset=()=>{setCategory("ALL");setYear("ALL");setSearch("");};
 const emptyKey=mediaType==="VIDEO"?"videosEmptyText":
  mediaType==="PUBLICATION"?"publicationsEmptyText":"photosEmptyText";
 const empty=entries.length===0?(text(fields[emptyKey])||"No approved "+labels[mediaType]+" published yet."):
  "No approved "+labels[mediaType]+" match these filters.";
 return <div className="cg-site-gallery-browser" data-media-type={mediaType.toLowerCase()}>
  <div className="cg-site-gallery-filters" aria-label={"Filter approved "+labels[mediaType]}>
   <label>Search {labels[mediaType]}
    <input type="search" value={search} maxLength={80}
     onChange={e=>setSearch(e.target.value)}
     placeholder={"Search "+labels[mediaType]}/>
   </label>
   {mediaType==="PUBLICATION"&&<label>Publication year
    <select value={year} onChange={e=>setYear(e.target.value)}>
     <option value="ALL">All years</option>
     {years.map(y=><option value={y} key={y}>{y}</option>)}
    </select>
   </label>}
   <button type="button" className="cg-site-filter-reset" onClick={reset}
    disabled={category==="ALL"&&year==="ALL"&&!search}
    aria-label="Reset media search and filters">Reset Filters</button>
  </div>
  {categories.length>0&&<div className="cg-site-gallery-tabs"
   role="group" aria-label={"Approved "+labels[mediaType]+" categories"}>
   <button type="button" aria-pressed={category==="ALL"}
    onClick={()=>setCategory("ALL")}>All</button>
   {categories.map(name=><button type="button" key={name}
    aria-pressed={category===name} onClick={()=>setCategory(name)}>
     {name}</button>)}
  </div>}
  <p className="cg-site-provenance" role="status" aria-live="polite">
   {matches.length} approved {matches.length===1?
    singular[mediaType]:labels[mediaType]} match
  </p>
  {matches.length===0?<div className="cg-site-gallery-empty">
   <span className="cg-site-gallery-empty-icon" aria-hidden="true">
    {mediaType==="VIDEO"?<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="3" y="6" width="12" height="12" rx="2"/><path d="m15 10 6-4v12l-6-4"/></svg>:
     mediaType==="PUBLICATION"?<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h6"/></svg>:
     <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 5-5 4 4 4-6 5 7"/></svg>}
   </span>
   <h2>{mediaType==="VIDEO"?"No Videos Found":mediaType==="PUBLICATION"?"No Publications Found":"No Photos Found"}</h2>
   <p>{empty}</p>
   <button type="button" onClick={reset}>Reset Filters</button>
  </div>:<div className="cg-site-gallery-grid">{matches.map(({item,index,asset})=>
   <article className="cg-site-gallery-card" key={index}>
    {mediaType==="PHOTO"?<img src={asset!.src} alt={asset!.altText}
     className="cg-site-gallery-photo" loading="lazy" decoding="async"/>:
     mediaType==="VIDEO"?<video src={asset!.src} controls preload="none"
      playsInline aria-label={asset!.altText}/>:
     <a href={asset!.src} download className="cg-site-action">
      View approved publication</a>}
    <p className="cg-site-eyebrow">{text(item.category)}</p>
    <h2>{text(item.title)}</h2>
    {text(item.caption)&&<p>{text(item.caption)}</p>}
    <p className="cg-site-provenance">Source: {text(item.source)}
     {" · "}{text(item.asOfDate)}</p>
   </article>)}</div>}
 </div>;
}
