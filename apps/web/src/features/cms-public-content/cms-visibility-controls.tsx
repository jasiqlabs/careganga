import type {VisibilityValues} from "./cms-visibility-draft";
import styles from "./cms-visibility-controls.module.css";

type PublicVisibility = {login?:{visible?:boolean};memberJoin?:{visible?:boolean};volunteerJoin?:{visible?:boolean}} | null;
type Props = {published:PublicVisibility;draft:VisibilityValues|null;editable:boolean;canOpen:boolean;openDisabled:boolean;onOpen:()=>void;onToggle:(key:keyof VisibilityValues)=>void};
function Icon({name}:{name:"globe"|"login"|"member"|"volunteer"|"external"}){
 return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
  {name==="globe"?<><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></>:
   name==="login"?<><path d="M14 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-5M3 12h12m-4-4 4 4-4 4"/></>:
   name==="member"?<><circle cx="9" cy="7" r="4"/><path d="M2 21v-2a7 7 0 0 1 14 0v2M19 8v6m-3-3h6"/></>:
   name==="volunteer"?<><path d="M20 5c-2.4-2-5.7-1-8 1.6C9.7 4 6.4 3 4 5c-5 4.6 1.8 11 8 15 6.2-4 13-10.4 8-15Z"/><path d="m8 11 2 2 4-4"/></>:
   <path d="M13 4h7v7m0-7-9 9m-2-9H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>}
 </svg>;
}
export function CmsVisibilityControls({published,draft,editable,canOpen,openDisabled,onOpen,onToggle}:Props){
 const rows=[
  {key:"loginDesired",label:"Frontend Login Button",description:"Show or hide the Member Profile & Login button in the website header and mobile drawer.",icon:"login",value:published?.login?.visible,on:"Login Button Visible",off:"Login Button Hidden"},
  {key:"memberJoinDesired",label:"Member Join & Registration",description:'Show or hide "Become a Member" in the Join menu and request membership registration visibility.',icon:"member",value:published?.memberJoin?.visible,on:"Membership Open",off:"Membership Closed"},
  {key:"volunteerJoinDesired",label:"Volunteer Join & Registration",description:'Show or hide "Become a Volunteer" in the Join menu and request volunteer application visibility.',icon:"volunteer",value:published?.volunteerJoin?.visible,on:"Volunteer Open",off:"Volunteer Closed"}
 ] as const;
 return <section id="website-visibility-controls" className={styles.card} aria-label="Frontend Website Visibility Controls">
  <header className={styles.header}><div className={styles.heading}><span className={styles.globe}><Icon name="globe"/></span><div>
   <div className={styles.titleRow}><h3>Frontend Website Visibility Controls</h3><span className={styles.live}>Published status</span></div>
   <p>Manage login, member join and volunteer join visibility. Save and submit the Home draft for approval before publication.</p>
  </div></div><a className={styles.action} href="/" target="_blank" rel="noopener noreferrer"><Icon name="external"/> Preview Website</a></header>
  {canOpen&&<div><button className={styles.action} type="button" disabled={openDisabled} onClick={onOpen}>Open Home draft</button></div>}
  <div className={styles.grid}>{rows.map(row=>{
   const publishedKnown=typeof row.value==="boolean";
   const value=draft?draft[row.key]:publishedKnown?row.value:undefined;
   return <article key={row.key} className={styles.item}>
    <div className={styles.itemTop}><span className={styles[row.icon]}><Icon name={row.icon}/></span><span className={row.value===true?styles.pillOn:styles.pillOff}>{publishedKnown?(row.value?row.on:row.off):"Public status unavailable"}</span></div>
    <div><h4>{row.label}</h4><p>{row.description}</p></div>
    <div className={styles.bottom}><span>{draft?"Draft: "+(value?"Requested visible":"Requested hidden"):publishedKnown?"Status: "+(value?"Visible":"Off"):"Status unavailable"}</span>
     {typeof value==="boolean"&&<button type="button" className={styles.toggle} role="switch" aria-label={row.label} aria-checked={value} disabled={!editable} onClick={()=>{if(editable)onToggle(row.key);}}><span aria-hidden="true"/></button>}
    </div>
   </article>;
  })}</div>
 </section>;
}
