"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {
  Award,
  CreditCard,
  Crown,
  Download,
  Edit3,
  Eye,
  HeartHandshake,
  IdCard,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  Send,
  Trash2,
  UserCheck,
  Users,
  UserX,
  X
} from "lucide-react";
import {CustomDropdown} from "../../shared/custom-dropdown";
import {useCmsPageList} from "./cms-admin-workspace";
import styles from "./cms-team-editor.module.css";

type TeamSource={sourceRef:string;proof:string;name:string;designation:string};
type Section={kind:string;order:number;fields:Record<string,unknown>};
type Asset={fileRef:string;version:number;role:string;altText:string;order:number};
type PageDetail={
  pageRef:string;
  kind:string;
  slug:string;
  version:number;
  revisionRef:string;
  status:string;
  publicationStatus:string;
  title:string;
  seoTitle:string;
  seoDescription:string;
  canonicalPath:string;
  sections:Section[];
  assets:Asset[];
};

type DrawerTab="BASIC"|"ADDITIONAL"|"CERTIFICATE"|"PREVIEW";

type MemberForm={
  sourceRef:string|null;
  proof:string;
  name:string;
  email:string;
  phone:string;
  designation:string;
  teamDept:"Core Team"|"Team Member"|"Volunteer";
  idMode:"AUTO"|"MANUAL";
  memberCode:string;
  status:"Active"|"Pending"|"Inactive";
  state:string;
  district:string;
  subDivision:string;
  block:string;
  validityPreset:"3M"|"6M"|"1Y"|"2Y"|"5Y"|"LIFETIME"|"CUSTOM";
  startDate:string;
  endDate:string;
  bio:string;
  photoPreviewUrl:string;
  guardianName:string;
  dob:string;
  gender:string;
  bloodGroup:string;
  address:string;
  idProofType:string;
  idProofNumber:string;
  emergencyPhone:string;
  sendCertificateEmail:boolean;
  hideCertificatePublic:boolean;
  emailSubject:string;
  showOnWebsite:boolean;
};

const DESIGNATIONS=[
  "National President","Founder & CEO","Director","Vice President","General Secretary",
  "Treasurer","Executive Trustee","Legal Advisor","Senior Advisor","Head of Healthcare",
  "Block Coordinator","District Programme Coordinator","Program Officer","Field Coordinator",
  "Logistics Manager","HR Specialist","President","Sub-Divisional Coordinator"
] as const;

const TODAY=()=>new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"});

function classifyTeam(designation:string):"Core Team"|"Team Member"|"Volunteer"{
  const d=designation.toLowerCase();
  if(/president|founder|ceo|director|secretary|treasurer|trustee|advisor|head/.test(d))return "Core Team";
  if(/volunteer/.test(d))return "Volunteer";
  return "Team Member";
}

function addMonths(iso:string,months:number):string{
  const d=new Date(iso+"T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth()+months);
  return d.toISOString().slice(0,10);
}

async function api<T>(path:string,init?:RequestInit):Promise<T>{
  const res=await fetch("/api/cms/"+path,{cache:"no-store",...init});
  const data=await res.json().catch(()=>null);
  if(!res.ok){
    const msg=data&&typeof data==="object"&&"message" in data&&typeof data.message==="string"
      ?data.message:"Could not complete team request.";
    throw Error(msg);
  }
  return data as T;
}

export function CmsTeamMembersEditor({
  canManage,
  canPublish
}:{
  canManage:boolean;
  canPublish:boolean;
}){
  const {pages,refresh}=useCmsPageList();
  const [sources,setSources]=useState<TeamSource[]>([]);
  const [aboutPage,setAboutPage]=useState<PageDetail|null>(null);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");

  // Filters
  const [idType,setIdType]=useState("All");
  const [search,setSearch]=useState("");
  const [roleFilter,setRoleFilter]=useState("All Roles");
  const [statusFilter,setStatusFilter]=useState("All Status");
  const [teamFilter,setTeamFilter]=useState("All Teams");
  const [stateFilter,setStateFilter]=useState("All");
  const [districtFilter,setDistrictFilter]=useState("All");
  const [subDivFilter,setSubDivFilter]=useState("All");
  const [blockFilter,setBlockFilter]=useState("All");

  // Drawer
  const [drawer,setDrawer]=useState<MemberForm|null>(null);
  const [drawerTab,setDrawerTab]=useState<DrawerTab>("BASIC");
  const photoInputRef=useRef<HTMLInputElement|null>(null);

  const aboutSummary=useMemo(()=>pages.find(p=>p.kind==="ABOUT"),[pages]);

  const loadData=useCallback(async()=>{
    setLoading(true);
    setError("");
    try{
      const [srcRes,aboutRes]=await Promise.all([
        api<{sources:TeamSource[]}>("team-sources").catch(()=>({sources:[]})),
        aboutSummary?api<PageDetail>("pages/"+encodeURIComponent(aboutSummary.pageRef)):Promise.resolve(null)
      ]);
      setSources(Array.isArray(srcRes.sources)?srcRes.sources:[]);
      setAboutPage(aboutRes);
    }catch(e){
      setError(e instanceof Error?e.message:"Could not load team members.");
    }finally{
      setLoading(false);
    }
  },[aboutSummary]);

  useEffect(()=>{void loadData();},[loadData]);

  const publishedRefs=useMemo(()=>{
    const set=new Set<string>();
    const teamSec=aboutPage?.sections.find(s=>s.kind==="TEAM");
    const members=teamSec?.fields?.members;
    if(Array.isArray(members)){
      for(const m of members){
        if(m&&typeof m==="object"&&"sourceRef" in m&&typeof m.sourceRef==="string"){
          set.add(m.sourceRef);
        }
      }
    }
    return set;
  },[aboutPage]);

  // Unified list: consented sources + any published TEAM members
  const rows=useMemo(()=>{
    const map=new Map<string,TeamSource>();
    for(const s of sources)map.set(s.sourceRef,s);
    const teamSec=aboutPage?.sections.find(s=>s.kind==="TEAM");
    const members=teamSec?.fields?.members;
    if(Array.isArray(members)){
      for(const m of members){
        if(m&&typeof m==="object"&&"sourceRef" in m&&typeof m.sourceRef==="string"&&!map.has(m.sourceRef)){
          const rec=m as Record<string,unknown>;
          map.set(m.sourceRef,{
            sourceRef:m.sourceRef,
            proof:typeof rec.proof==="string"?rec.proof:"",
            name:typeof rec.name==="string"?rec.name:"Team Member",
            designation:typeof rec.designation==="string"?rec.designation:"Team Member"
          });
        }
      }
    }
    return Array.from(map.values()).map((s,idx)=>{
      const teamType=classifyTeam(s.designation);
      const shown=publishedRefs.has(s.sourceRef);
      return {
        ...s,
        index:idx+1,
        teamType,
        shownOnWebsite:shown,
        status:shown?"Active":"Inactive",
        idKind:teamType==="Volunteer"?"Virtual ID":"Member ID",
        code:`CGF/TEAM/${String(idx+1).padStart(4,"0")}`,
        location:"Consented HR Profile",
        expiry:"Consented"
      };
    });
  },[sources,aboutPage,publishedRefs]);

  const stats=useMemo(()=>{
    const total=rows.length;
    const core=rows.filter(r=>r.teamType==="Core Team").length;
    const staff=rows.filter(r=>r.teamType==="Team Member").length;
    const volunteers=rows.filter(r=>r.teamType==="Volunteer").length;
    const virtual=rows.filter(r=>r.idKind==="Virtual ID").length;
    const inactive=rows.filter(r=>!r.shownOnWebsite).length;
    return {total,core,staff,volunteers,virtual,inactive};
  },[rows]);

  const filteredRows=useMemo(()=>{
    const q=search.trim().toLowerCase();
    return rows.filter(r=>{
      if(idType!=="All"&&r.idKind!==idType)return false;
      if(roleFilter!=="All Roles"&&r.designation!==roleFilter)return false;
      if(statusFilter!=="All Status"&&r.status!==statusFilter)return false;
      if(teamFilter!=="All Teams"&&r.teamType!==teamFilter)return false;
      if(!q)return true;
      return (
        r.name.toLowerCase().includes(q)||
        r.designation.toLowerCase().includes(q)||
        r.code.toLowerCase().includes(q)
      );
    });
  },[rows,idType,roleFilter,statusFilter,teamFilter,search]);

  const resetFilters=()=>{
    setIdType("All");
    setSearch("");
    setRoleFilter("All Roles");
    setStatusFilter("All Status");
    setTeamFilter("All Teams");
    setStateFilter("All");
    setDistrictFilter("All");
    setSubDivFilter("All");
    setBlockFilter("All");
  };

  const updateAboutTeamMembers=async(nextMembers:TeamSource[],msg:string)=>{
    if(!aboutPage){
      setError("About page is not initialized yet. Create/open About page first.");
      return;
    }
    setBusy(true);setError("");setNotice("");
    try{
      let cur=await api<PageDetail>("pages/"+encodeURIComponent(aboutPage.pageRef));
      if(cur.status!=="DRAFT"){
        await api("pages/"+encodeURIComponent(cur.pageRef)+"/drafts",{
          method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({})
        });
        cur=await api<PageDetail>("pages/"+encodeURIComponent(cur.pageRef));
      }
      const hasTeam=cur.sections.some(s=>s.kind==="TEAM");
      const nextSections=hasTeam
        ?cur.sections.map(s=>s.kind==="TEAM"?{
            ...s,
            fields:{heading:typeof s.fields.heading==="string"&&s.fields.heading?s.fields.heading:"Our Leadership & Team",members:nextMembers.map(m=>({sourceRef:m.sourceRef,proof:m.proof,name:m.name,designation:m.designation}))}
          }:s)
        :[...cur.sections,{kind:"TEAM",order:cur.sections.length,fields:{heading:"Our Leadership & Team",members:nextMembers.map(m=>({sourceRef:m.sourceRef,proof:m.proof,name:m.name,designation:m.designation}))}}];

      await api("pages/"+encodeURIComponent(cur.pageRef)+"/draft",{
        method:"PUT",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          expectedVersion:cur.version,
          requestKey:crypto.randomUUID(),
          content:{
            kind:cur.kind,
            slug:cur.slug,
            title:cur.title,
            seoTitle:cur.seoTitle,
            seoDescription:cur.seoDescription,
            canonicalPath:cur.canonicalPath||"/about",
            sections:nextSections,
            assets:cur.assets.map(a=>({fileRef:a.fileRef,version:a.version,role:a.role,altText:a.altText,order:a.order}))
          }
        })
      });
      if(canPublish){
        await api("pages/"+encodeURIComponent(cur.pageRef)+"/submit",{
          method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({idempotencyKey:crypto.randomUUID()})
        });
        await api("pages/"+encodeURIComponent(cur.pageRef)+"/publish",{
          method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({idempotencyKey:crypto.randomUUID(),effectiveAt:new Date().toISOString()})
        });
      }
      setNotice(msg);
      await refresh();
      await loadData();
    }catch(e){
      setError(e instanceof Error?e.message:"Could not update public team visibility.");
    }finally{
      setBusy(false);
    }
  };

  const toggleWebsiteVisibility=async(row:(typeof rows)[number],show:boolean)=>{
    const teamSec=aboutPage?.sections.find(s=>s.kind==="TEAM");
    const existing=Array.isArray(teamSec?.fields?.members)?(teamSec.fields.members as TeamSource[]):[];
    const next=show
      ?[...existing.filter(m=>m.sourceRef!==row.sourceRef),{sourceRef:row.sourceRef,proof:row.proof,name:row.name,designation:row.designation}]
      :existing.filter(m=>m.sourceRef!==row.sourceRef);
    await updateAboutTeamMembers(next,show?`${row.name} is now visible on /about/team.`:`${row.name} hidden from /about/team.`);
  };

  const openAddDrawer=()=>{
    const start=TODAY();
    setError("");
    setDrawerTab("BASIC");
    setDrawer({
      sourceRef:null,
      proof:"",
      name:"",
      email:"",
      phone:"",
      designation:"Program Officer",
      teamDept:"Team Member",
      idMode:"AUTO",
      memberCode:"AUTO-CGF",
      status:"Active",
      state:"",
      district:"",
      subDivision:"",
      block:"",
      validityPreset:"6M",
      startDate:start,
      endDate:addMonths(start,6),
      bio:"",
      photoPreviewUrl:"",
      guardianName:"",
      dob:"",
      gender:"Male",
      bloodGroup:"O+",
      address:"",
      idProofType:"Aadhaar Card",
      idProofNumber:"",
      emergencyPhone:"",
      sendCertificateEmail:true,
      hideCertificatePublic:false,
      emailSubject:"Welcome to CareGanga Foundation — Your Official Appointment Certificate",
      showOnWebsite:true
    });
  };

  const openEditDrawer=(row:(typeof rows)[number])=>{
    const start=TODAY();
    setError("");
    setDrawerTab("BASIC");
    setDrawer({
      sourceRef:row.sourceRef,
      proof:row.proof,
      name:row.name,
      email:"",
      phone:"",
      designation:row.designation,
      teamDept:row.teamType,
      idMode:"AUTO",
      memberCode:row.code,
      status:row.shownOnWebsite?"Active":"Inactive",
      state:"",
      district:"",
      subDivision:"",
      block:"",
      validityPreset:"LIFETIME",
      startDate:start,
      endDate:addMonths(start,60),
      bio:"",
      photoPreviewUrl:"",
      guardianName:"",
      dob:"",
      gender:"Male",
      bloodGroup:"O+",
      address:"",
      idProofType:"Aadhaar Card",
      idProofNumber:"",
      emergencyPhone:"",
      sendCertificateEmail:true,
      hideCertificatePublic:false,
      emailSubject:"Welcome to CareGanga Foundation — Your Official Appointment Certificate",
      showOnWebsite:row.shownOnWebsite
    });
  };

  const handleSaveDrawer=async()=>{
    if(!drawer)return;
    if(!drawer.sourceRef){
      setError("CareGanga backend requires HR employee public-bio consent (CG-10) before a person can be published on /about/team. Select a consented staff member or complete HR public-bio consent first.");
      return;
    }
    const targetRow=rows.find(r=>r.sourceRef===drawer.sourceRef);
    if(!targetRow)return;
    await toggleWebsiteVisibility(targetRow,drawer.showOnWebsite&&drawer.status==="Active");
    setDrawer(null);
  };

  const exportCsv=()=>{
    const headers=["Index","Name","Member ID","Designation","Team","Status","Show on Website"];
    const lines=[
      headers.join(","),
      ...filteredRows.map(r=>[
        r.index,
        `"${r.name.replace(/"/g,'""')}"`,
        `"${r.code}"`,
        `"${r.designation.replace(/"/g,'""')}"`,
        `"${r.teamType}"`,
        r.status,
        r.shownOnWebsite?"Yes":"No"
      ].join(","))
    ];
    const blob=new Blob([lines.join("\n")],{type:"text/csv;charset=utf-8;"});
    const url=URL.createObjectURL(blob);
    const a=document.createElement("a");
    a.href=url;a.download="careganga-team-members.csv";a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={styles.root}>
      <p className={styles.breadcrumb}>
        <span>Dashboard</span><span>&rsaquo;</span><span className={styles.breadcrumbStrong}>Team Members</span>
      </p>

      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Team Members</h1>
          <p className={styles.subtitle}>Manage core team, staff members and volunteers. Add, edit, activate/deactivate and send certificate automatically.</p>
        </div>
        <div className={styles.headerActions}>
          <button type="button" className={styles.btnOutline} onClick={exportCsv}>
            <Download size={15}/> Export
          </button>
          {canManage&&(
            <button type="button" className={styles.btnGreen} onClick={openAddDrawer} disabled={busy}>
              <Plus size={15}/> + Add New Member
            </button>
          )}
        </div>
      </div>

      {error&&<div className={styles.alertErr}>{error}</div>}
      {notice&&<div className={styles.alertOk}>{notice}</div>}

      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIcon} ${styles.kpiBlue}`}><Users size={18}/></div>
          <div><p className={styles.kpiLabel}>Total Members</p><p className={styles.kpiValue}>{stats.total}</p></div>
        </div>
        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIcon} ${styles.kpiAmber}`}><Crown size={18}/></div>
          <div><p className={styles.kpiLabel}>Core Team</p><p className={styles.kpiValue}>{stats.core}</p></div>
        </div>
        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIcon} ${styles.kpiGreen}`}><UserCheck size={18}/></div>
          <div><p className={styles.kpiLabel}>Team Members</p><p className={styles.kpiValue}>{stats.staff}</p></div>
        </div>
        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIcon} ${styles.kpiTeal}`}><HeartHandshake size={18}/></div>
          <div><p className={styles.kpiLabel}>Volunteers</p><p className={styles.kpiValue}>{stats.volunteers}</p></div>
        </div>
        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIcon} ${styles.kpiPurple}`}><IdCard size={18}/></div>
          <div><p className={styles.kpiLabel}>With Virtual ID</p><p className={styles.kpiValue}>{stats.virtual}</p></div>
        </div>
        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIcon} ${styles.kpiRed}`}><UserX size={18}/></div>
          <div><p className={styles.kpiLabel}>Inactive</p><p className={styles.kpiValue}>{stats.inactive}</p></div>
        </div>
      </div>

      <div className={styles.filterCard}>
        <div className={styles.filterRow}>
          <CustomDropdown
            label="ID TYPE"
            value={idType}
            onChange={setIdType}
            options={[{value:"All",label:"All"},{value:"Member ID",label:"Member ID"},{value:"Virtual ID",label:"Virtual ID"}]}
          />
          <div className={styles.searchWrap}>
            <span className={styles.fieldLabel}>SEARCH MEMBER</span>
            <div className={styles.searchInputGroup}>
              <input
                type="text"
                className={styles.searchInput}
                value={search}
                onChange={e=>setSearch(e.target.value)}
                placeholder="Search by Name, Member ID, Volunteer ID, Email or Phone Number..."
              />
              <button type="button" className={styles.searchBtn} aria-label="Search"><Search size={15}/></button>
            </div>
          </div>
          <CustomDropdown
            label="ROLE"
            value={roleFilter}
            onChange={setRoleFilter}
            options={[{value:"All Roles",label:"All Roles"},...DESIGNATIONS.map(d=>({value:d,label:d}))]}
          />
          <CustomDropdown
            label="STATUS"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[{value:"All Status",label:"All Status"},{value:"Active",label:"Active"},{value:"Inactive",label:"Inactive"}]}
          />
          <CustomDropdown
            label="TEAM"
            value={teamFilter}
            onChange={setTeamFilter}
            options={[{value:"All Teams",label:"All Teams"},{value:"Core Team",label:"Core Team"},{value:"Team Member",label:"Team Member"},{value:"Volunteer",label:"Volunteer"}]}
          />
          <button type="button" className={styles.btnOutline} onClick={resetFilters}>
            <RotateCcw size={14}/> Reset
          </button>
        </div>

        <div className={styles.locHeader}><MapPin size={14}/> Location Filters</div>
        <div className={styles.locGrid}>
          <CustomDropdown label="State" value={stateFilter} onChange={setStateFilter} options={[{value:"All",label:"Select State"}]}/>
          <CustomDropdown label="District" value={districtFilter} onChange={setDistrictFilter} options={[{value:"All",label:"Select District"}]}/>
          <CustomDropdown label="Sub-Division" value={subDivFilter} onChange={setSubDivFilter} options={[{value:"All",label:"Select Sub-Division"}]}/>
          <CustomDropdown label="Block" value={blockFilter} onChange={setBlockFilter} options={[{value:"All",label:"Select Block"}]}/>
        </div>
      </div>

      <div className={styles.tableCard}>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>#</th>
                <th>Photo</th>
                <th>Name</th>
                <th>ID (Member/Volunteer)</th>
                <th>Designation</th>
                <th>Location</th>
                <th>Status</th>
                <th>Show on Website</th>
                <th>Expiry Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading?(
                <tr><td colSpan={10} className={styles.emptyState}>Loading consented team members...</td></tr>
              ):filteredRows.length===0?(
                <tr>
                  <td colSpan={10}>
                    <div className={styles.emptyState}>
                      <Users size={30} color="#94a3b8"/>
                      <p className={styles.emptyTitle}>No consented team members found</p>
                      <p>Employees with confirmed HR public-bio consent (CG-10) appear here and can be toggled live on <code>/about/team</code>.</p>
                    </div>
                  </td>
                </tr>
              ):(
                filteredRows.map(r=>(
                  <tr key={r.sourceRef}>
                    <td>{r.index}</td>
                    <td><div className={styles.avatar}>{r.name.charAt(0).toUpperCase()}</div></td>
                    <td>
                      <div className={styles.nameMain}>{r.name}</div>
                      <div className={styles.nameSub}>{r.teamType}</div>
                    </td>
                    <td>
                      <div className={styles.idCode}>{r.code}</div>
                      <span className={`${styles.idBadge} ${r.idKind==="Virtual ID"?styles.idVirtual:styles.idMember}`}>{r.idKind}</span>
                    </td>
                    <td>{r.designation}</td>
                    <td>{r.location}</td>
                    <td>
                      <span className={`${styles.statusPill} ${r.shownOnWebsite?styles.statusActive:styles.statusInactive}`}>
                        {r.status}
                      </span>
                    </td>
                    <td>
                      <label className={styles.switch}>
                        <input
                          type="checkbox"
                          checked={r.shownOnWebsite}
                          disabled={!canManage||busy}
                          onChange={e=>void toggleWebsiteVisibility(r,e.target.checked)}
                        />
                        <span className={styles.slider}/>
                      </label>
                    </td>
                    <td>{r.expiry}</td>
                    <td>
                      <div className={styles.actionsCell}>
                        <button type="button" className={styles.iconAct} title="Preview" onClick={()=>{openEditDrawer(r);setDrawerTab("PREVIEW");}}><Eye size={14}/></button>
                        {canManage&&<button type="button" className={styles.iconAct} title="Edit" onClick={()=>openEditDrawer(r)}><Edit3 size={14}/></button>}
                        {canManage&&r.shownOnWebsite&&<button type="button" className={`${styles.iconAct} ${styles.iconDel}`} title="Remove from Website" onClick={()=>void toggleWebsiteVisibility(r,false)}><Trash2 size={14}/></button>}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {drawer&&(
        <div className={styles.drawerOverlay} onClick={()=>setDrawer(null)}>
          <div className={styles.drawer} onClick={e=>e.stopPropagation()}>
            <div className={styles.drawerHead}>
              <h2 className={styles.drawerTitle}>Add / Edit Team Member</h2>
              <button type="button" className={styles.closeBtn} onClick={()=>setDrawer(null)}><X size={16}/></button>
            </div>

            <div className={styles.tabBar}>
              {([
                ["BASIC","Basic Information"],
                ["ADDITIONAL","Additional Details"],
                ["CERTIFICATE","Certificate & Email"],
                ["PREVIEW","Preview"]
              ] as [DrawerTab,string][]).map(([t,lbl])=>(
                <button
                  key={t}
                  type="button"
                  className={`${styles.tabBtn} ${drawerTab===t?styles.tabBtnActive:""}`}
                  onClick={()=>setDrawerTab(t)}
                >{lbl}</button>
              ))}
            </div>

            <div className={styles.drawerBody}>
              {drawerTab==="BASIC"&&(
                <>
                  <div className={styles.grid2}>
                    <div className={styles.photoDrop} onClick={()=>photoInputRef.current?.click()}>
                      {drawer.photoPreviewUrl?(
                        <img src={drawer.photoPreviewUrl} alt="Preview" className={styles.photoPreview}/>
                      ):(
                        <Users size={22} color="#64748b"/>
                      )}
                      <span style={{fontSize:12,fontWeight:600,color:"#334155"}}>Click to upload photo</span>
                      <span style={{fontSize:11,color:"#64748b"}}>JPG, PNG (Max 2 MB)</span>
                      <input
                        ref={photoInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        style={{display:"none"}}
                        onChange={e=>{
                          const f=e.target.files?.[0];
                          if(f)setDrawer(d=>d?{...d,photoPreviewUrl:URL.createObjectURL(f)}:d);
                        }}
                      />
                    </div>
                    <div style={{display:"flex",flexDirection:"column",gap:10}}>
                      <div>
                        <label className={styles.fieldLabel}>Full Name *</label>
                        <input className={styles.input} value={drawer.name} onChange={e=>setDrawer(d=>d?{...d,name:e.target.value}:d)} placeholder="e.g. Rahul Sharma"/>
                      </div>
                      <div>
                        <label className={styles.fieldLabel}>Phone Number</label>
                        <input className={styles.input} value={drawer.phone} onChange={e=>setDrawer(d=>d?{...d,phone:e.target.value}:d)} placeholder="+91 98XXXXXXXX"/>
                      </div>
                    </div>
                  </div>

                  <div className={styles.grid2}>
                    <CustomDropdown
                      label="Designation *"
                      value={drawer.designation}
                      onChange={v=>setDrawer(d=>d?{...d,designation:v}:d)}
                      options={DESIGNATIONS.map(x=>({value:x,label:x}))}
                    />
                    <CustomDropdown
                      label="Team/Department *"
                      value={drawer.teamDept}
                      onChange={v=>setDrawer(d=>d?{...d,teamDept:v as MemberForm["teamDept"]}:d)}
                      options={[{value:"Core Team",label:"Core Team"},{value:"Team Member",label:"Team Member"},{value:"Volunteer",label:"Volunteer"}]}
                    />
                  </div>

                  <div>
                    <label className={styles.fieldLabel}>Member Type *</label>
                    <div className={styles.typeBtns}>
                      {(["Core Team","Team Member","Volunteer"] as const).map(tp=>(
                        <button
                          key={tp}
                          type="button"
                          className={`${styles.typeBtn} ${drawer.teamDept===tp?styles.typeBtnActive:""}`}
                          onClick={()=>setDrawer(d=>d?{...d,teamDept:tp}:d)}
                        >{tp}</button>
                      ))}
                    </div>
                  </div>

                  <div className={styles.grid2}>
                    <div>
                      <label className={styles.fieldLabel}>Member ID *</label>
                      <input className={styles.input} value={drawer.memberCode} onChange={e=>setDrawer(d=>d?{...d,memberCode:e.target.value}:d)}/>
                    </div>
                    <div>
                      <label className={styles.fieldLabel}>Status *</label>
                      <div className={styles.radioRow}>
                        {(["Active","Pending","Inactive"] as const).map(st=>(
                          <label key={st} className={styles.radioOpt}>
                            <input type="radio" checked={drawer.status===st} onChange={()=>setDrawer(d=>d?{...d,status:st}:d)}/>
                            {st}
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className={styles.grid4}>
                    <div><label className={styles.fieldLabel}>State</label><input className={styles.input} value={drawer.state} onChange={e=>setDrawer(d=>d?{...d,state:e.target.value}:d)} placeholder="Enter state"/></div>
                    <div><label className={styles.fieldLabel}>District</label><input className={styles.input} value={drawer.district} onChange={e=>setDrawer(d=>d?{...d,district:e.target.value}:d)} placeholder="Enter district"/></div>
                    <div><label className={styles.fieldLabel}>Sub-Division</label><input className={styles.input} value={drawer.subDivision} onChange={e=>setDrawer(d=>d?{...d,subDivision:e.target.value}:d)} placeholder="Enter sub-division"/></div>
                    <div><label className={styles.fieldLabel}>Block</label><input className={styles.input} value={drawer.block} onChange={e=>setDrawer(d=>d?{...d,block:e.target.value}:d)} placeholder="Enter block"/></div>
                  </div>

                  <div className={styles.validityBox}>
                    <label className={styles.fieldLabel} style={{color:"#dc2626"}}>Validity / Expiry *</label>
                    <div className={styles.radioRow}>
                      {([["3M","3 Months"],["6M","6 Months"],["1Y","1 Year"],["2Y","2 Years"],["5Y","5 Years"],["LIFETIME","Lifetime"],["CUSTOM","Custom Date"]] as const).map(([k,lbl])=>(
                        <label key={k} className={styles.radioOpt}>
                          <input type="radio" checked={drawer.validityPreset===k} onChange={()=>setDrawer(d=>d?{...d,validityPreset:k}:d)}/>
                          {lbl}
                        </label>
                      ))}
                    </div>
                    <div className={styles.grid2}>
                      <div><label className={styles.fieldLabel}>Start Date</label><input type="date" className={styles.input} value={drawer.startDate} onChange={e=>setDrawer(d=>d?{...d,startDate:e.target.value}:d)}/></div>
                      <div><label className={styles.fieldLabel}>End Date</label><input type="date" className={styles.input} value={drawer.endDate} onChange={e=>setDrawer(d=>d?{...d,endDate:e.target.value}:d)}/></div>
                    </div>
                  </div>

                  <div>
                    <label className={styles.fieldLabel}>Short Bio</label>
                    <textarea className={styles.textarea} value={drawer.bio} onChange={e=>setDrawer(d=>d?{...d,bio:e.target.value}:d)} placeholder="Working for community development, education and health awareness..."/>
                  </div>
                </>
              )}

              {drawerTab==="ADDITIONAL"&&(
                <>
                  <div className={styles.grid2}>
                    <div><label className={styles.fieldLabel}>Father / Guardian Name</label><input className={styles.input} value={drawer.guardianName} onChange={e=>setDrawer(d=>d?{...d,guardianName:e.target.value}:d)} placeholder="Guardian name"/></div>
                    <div><label className={styles.fieldLabel}>Date of Birth</label><input type="date" className={styles.input} value={drawer.dob} onChange={e=>setDrawer(d=>d?{...d,dob:e.target.value}:d)}/></div>
                  </div>
                  <div className={styles.grid2}>
                    <CustomDropdown label="Gender" value={drawer.gender} onChange={v=>setDrawer(d=>d?{...d,gender:v}:d)} options={[{value:"Male",label:"Male"},{value:"Female",label:"Female"},{value:"Other",label:"Other"}]}/>
                    <CustomDropdown label="Blood Group" value={drawer.bloodGroup} onChange={v=>setDrawer(d=>d?{...d,bloodGroup:v}:d)} options={["A+","A-","B+","B-","O+","O-","AB+","AB-"].map(b=>({value:b,label:b}))}/>
                  </div>
                  <div>
                    <label className={styles.fieldLabel}>Permanent Address</label>
                    <textarea className={styles.textarea} value={drawer.address} onChange={e=>setDrawer(d=>d?{...d,address:e.target.value}:d)} placeholder="Permanent residential address..."/>
                  </div>
                  <div className={styles.grid2}>
                    <CustomDropdown label="ID Proof Type" value={drawer.idProofType} onChange={v=>setDrawer(d=>d?{...d,idProofType:v}:d)} options={[{value:"Aadhaar Card",label:"Aadhaar Card"},{value:"PAN Card",label:"PAN Card"},{value:"Voter ID",label:"Voter ID"}]}/>
                    <div><label className={styles.fieldLabel}>ID Proof Number</label><input className={styles.input} value={drawer.idProofNumber} onChange={e=>setDrawer(d=>d?{...d,idProofNumber:e.target.value}:d)} placeholder="ID number"/></div>
                  </div>
                  <div>
                    <label className={styles.fieldLabel}>Emergency Contact Number</label>
                    <input className={styles.input} value={drawer.emergencyPhone} onChange={e=>setDrawer(d=>d?{...d,emergencyPhone:e.target.value}:d)} placeholder="+91 98XXXXXXXX"/>
                  </div>
                </>
              )}

              {drawerTab==="CERTIFICATE"&&(
                <>
                  <div className={styles.certBox}>
                    <div style={{display:"flex",alignItems:"center",gap:8,fontWeight:700,color:"#1e3a8a"}}>
                      <Award size={18}/> Official Certificate of Appointment
                    </div>
                    <p style={{fontSize:12.5,color:"#334155",margin:0}}>
                      Every team member and volunteer receives a digitally verifiable appointment certificate bearing CareGanga Foundation seal, unique QR code and leadership signatures.
                    </p>
                  </div>
                  <label className={styles.checkCard}>
                    <input type="checkbox" checked={drawer.sendCertificateEmail} onChange={e=>setDrawer(d=>d?{...d,sendCertificateEmail:e.target.checked}:d)}/>
                    <div>
                      <div style={{fontSize:13,fontWeight:700}}>Send Certificate to Member&apos;s Email</div>
                      <div style={{fontSize:12,color:"#64748b"}}>Official Appointment Certificate PDF will be automatically generated and emailed upon saving.</div>
                    </div>
                  </label>
                  <label className={styles.checkCard}>
                    <input type="checkbox" checked={drawer.hideCertificatePublic} onChange={e=>setDrawer(d=>d?{...d,hideCertificatePublic:e.target.checked}:d)}/>
                    <div>
                      <div style={{fontSize:13,fontWeight:700}}>Hide Certificate on Public Team Page</div>
                      <div style={{fontSize:12,color:"#64748b"}}>When checked, the &lsquo;View Certificate&rsquo; button is hidden for this member on /about/team.</div>
                    </div>
                  </label>
                  <div>
                    <label className={styles.fieldLabel}>Email Subject</label>
                    <input className={styles.input} value={drawer.emailSubject} onChange={e=>setDrawer(d=>d?{...d,emailSubject:e.target.value}:d)}/>
                  </div>
                </>
              )}

              {drawerTab==="PREVIEW"&&(
                <div>
                  <div style={{display:"flex",alignItems:"center",gap:8,fontSize:13,fontWeight:700,color:"#334155",marginBottom:8}}>
                    <CreditCard size={16}/> Live Digital ID Card Preview
                  </div>
                  <div className={styles.idCardPreview}>
                    <div className={styles.idCardHead}>
                      <div className={styles.idCardOrg}>CAREGANGA FOUNDATION</div>
                      <div className={styles.idCardType}>{drawer.teamDept.toUpperCase()}</div>
                    </div>
                    <div className={styles.idCardMid}>
                      <div className={styles.idCardAvatar}>
                        {drawer.photoPreviewUrl?<img src={drawer.photoPreviewUrl} alt="Avatar" style={{width:"100%",height:"100%",objectFit:"cover"}}/>:(drawer.name||"M").charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className={styles.idCardName}>{drawer.name||"Team Member"}</p>
                        <p className={styles.idCardDesig}>{drawer.designation}</p>
                        <div className={styles.idCardCode}>{drawer.memberCode}</div>
                      </div>
                    </div>
                    <div className={styles.idCardFoot}>
                      <span>Blood Group: {drawer.bloodGroup}</span>
                      <span>Valid Till: {drawer.endDate}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className={styles.drawerFoot}>
              <button type="button" className={styles.btnOutline} onClick={()=>setDrawer(null)}>Cancel</button>
              <button type="button" className={styles.btnPrimary} onClick={()=>void handleSaveDrawer()} disabled={busy}>
                <Send size={14}/> {busy?"Saving...":"Save & Update"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
