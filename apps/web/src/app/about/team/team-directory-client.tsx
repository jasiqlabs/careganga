"use client";
import {useMemo,useState} from "react";
import {
  Filter,
  GraduationCap,
  Heart,
  Info,
  Leaf,
  Puzzle,
  RotateCcw,
  Search,
  Sprout,
  User,
  Users
} from "lucide-react";
import {CustomDropdown} from "../../../shared/custom-dropdown";
import styles from "./team-directory.module.css";

export type PublicTeamPerson={
  name:string;
  designation:string;
  location?:string;
  bio?:string;
};

function isCoreRole(designation:string){
  const d=designation.toLowerCase();
  return /president|founder|ceo|director|secretary|treasurer|trustee|advisor|head/.test(d);
}

export function TeamDirectoryClient({
  people,
  heroSrc,
  heroAlt,
  subtitle,
  togetherBody,
  incomplete
}:{
  people:PublicTeamPerson[];
  heroSrc?:string|null;
  heroAlt?:string;
  subtitle?:string;
  togetherBody?:string;
  incomplete?:boolean;
}){
  const [query,setQuery]=useState("");
  const [stateFilter,setStateFilter]=useState("");
  const [districtFilter,setDistrictFilter]=useState("");
  const [subDivFilter,setSubDivFilter]=useState("");
  const [blockFilter,setBlockFilter]=useState("");
  const [desigFilter,setDesigFilter]=useState("");
  const [searched,setSearched]=useState(false);

  const coreTeam=useMemo(()=>{
    const core=people.filter(p=>isCoreRole(p.designation));
    return core.length>0?core:people.slice(0,3);
  },[people]);

  const designations=useMemo(
    ()=>Array.from(new Set(people.map(p=>p.designation).filter(Boolean))).sort(),
    [people]
  );

  // Extract dynamic location options if present in designation/location strings (never hardcoded!)
  const dynamicLocations=useMemo(()=>{
    const states=new Set<string>();
    const districts=new Set<string>();
    for(const p of people){
      const text=`${p.location||""} ${p.designation}`;
      const m=text.match(/\(([^,]+),\s*([^)]+)\)/);
      if(m){
        districts.add(m[1].trim());
        states.add(m[2].trim());
      }
    }
    return {
      states:Array.from(states).sort(),
      districts:Array.from(districts).sort()
    };
  },[people]);

  const filtered=useMemo(()=>{
    const q=query.trim().toLowerCase();
    return people.filter(p=>{
      if(desigFilter&&p.designation!==desigFilter)return false;
      const locText=`${p.location||""} ${p.designation}`.toLowerCase();
      if(stateFilter&&!locText.includes(stateFilter.toLowerCase()))return false;
      if(districtFilter&&!locText.includes(districtFilter.toLowerCase()))return false;
      if(subDivFilter&&!locText.includes(subDivFilter.toLowerCase()))return false;
      if(blockFilter&&!locText.includes(blockFilter.toLowerCase()))return false;
      if(q&&!p.name.toLowerCase().includes(q)&&!p.designation.toLowerCase().includes(q))return false;
      return true;
    });
  },[people,query,desigFilter,stateFilter,districtFilter,subDivFilter,blockFilter]);

  const handleReset=()=>{
    setQuery("");
    setStateFilter("");
    setDistrictFilter("");
    setSubDivFilter("");
    setBlockFilter("");
    setDesigFilter("");
    setSearched(false);
  };

  const hasActiveFilter=Boolean(query.trim()||stateFilter||districtFilter||subDivFilter||blockFilter||desigFilter);

  return (
    <div className={styles.root}>
      {/* 1. Hero Split Banner */}
      <section className={styles.heroWrap} aria-label="Leadership Directory">
        <div className={styles.heroGrid}>
          <div className={styles.heroLeft}>
            <h1 className={styles.heroTitle}>
              Leadership<br/>
              <span className={styles.heroTitleGreen}>
                Directory <Leaf size={26} color="#16a34a" aria-hidden="true"/>
              </span>
            </h1>
            <p className={styles.heroSub}>{subtitle||"Find your team by location and designation"}</p>
            <div className={styles.pillarRow}>
              <div className={styles.pillarItem}>
                <span className={`${styles.pillarCircle} ${styles.pGreen}`}><Sprout size={20}/></span>
                <span>People</span>
              </div>
              <div className={styles.pillarItem}>
                <span className={`${styles.pillarCircle} ${styles.pBlue}`}><Heart size={20}/></span>
                <span>Health</span>
              </div>
              <div className={styles.pillarItem}>
                <span className={`${styles.pillarCircle} ${styles.pOrange}`}><GraduationCap size={20}/></span>
                <span>Education</span>
              </div>
              <div className={styles.pillarItem}>
                <span className={`${styles.pillarCircle} ${styles.pPurple}`}><Users size={20}/></span>
                <span>Better Society</span>
              </div>
            </div>
          </div>
          {heroSrc&&(
            <div className={styles.heroRight}>
              <img src={heroSrc} alt={heroAlt||"CareGanga Leadership Team"}/>
              <div className={styles.heroFade} aria-hidden="true"/>
              <p className={styles.heroTagline}>
                <span>Together</span>
                <span>for a Better Society</span>
              </p>
            </div>
          )}
        </div>
      </section>

      {/* 2. Meet Our Core Team */}
      <section className={styles.section} aria-label="Meet Our Core Team">
        <div className={styles.sectionHead}>
          <h2 className={styles.sectionTitle}>
            <Leaf size={20} color="#16a34a" aria-hidden="true"/>
            <span>Meet Our <span className={styles.accentGreen}>Core Team</span></span>
            <Leaf size={20} color="#16a34a" aria-hidden="true"/>
          </h2>
          <p className={styles.kicker}>EXPERIENCED. DEDICATED. COMPASSIONATE.</p>
        </div>

        {coreTeam.length===0?(
          <div className={styles.emptyBox}>
            <Users size={28} color="#94a3b8"/>
            <p className={styles.emptyTitle}>No core team profiles published yet</p>
            <p className={styles.emptySub}>Approved and published leadership profiles will appear here.</p>
          </div>
        ):(
          <div className={styles.coreGrid}>
            {coreTeam.map((p,idx)=>(
              <article key={`${p.name}-${idx}`} className={styles.coreCard}>
                <div className={styles.coreCorner} aria-hidden="true"/>
                <div className={styles.coreTop}>
                  <span className={styles.corePill}><User size={12}/> {p.designation}</span>
                </div>
                <div className={styles.coreBody}>
                  <div className={styles.coreAvatar} aria-hidden="true">
                    {p.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <h3 className={styles.coreName}>{p.name}</h3>
                    <p className={styles.coreDesig}>{p.designation}</p>
                    <div className={styles.coreRule}/>
                    <p className={styles.coreBio}>
                      {p.bio||"Working for community development, education and health awareness. Passionate about creating positive change in society."}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* 3. Team Directory */}
      <section className={styles.section} style={{paddingTop:12}} aria-label="Team Directory">
        <div className={styles.sectionHead}>
          <h2 className={styles.sectionTitle}>
            <span>Team <span className={styles.accentGreen}>Directory</span></span>
          </h2>
          <div className={styles.underlineBar}/>
          <p className={styles.subText}>Find our team by location and designation.</p>
        </div>

        <div className={styles.filterCard}>
          <div className={styles.filterPill}>
            <Filter size={14}/> Search Team Members
          </div>

          <div className={styles.searchWrap}>
            <Search size={16} className={styles.searchIcon}/>
            <input
              type="text"
              className={styles.searchInput}
              value={query}
              onChange={e=>setQuery(e.target.value)}
              placeholder="Search by name or member ID"
              aria-label="Search by name or member ID"
            />
          </div>

          <div className={styles.filterRow5}>
            <div>
              <CustomDropdown
                label="State"
                value={stateFilter}
                onChange={v=>{setStateFilter(v);setDistrictFilter("");setSubDivFilter("");setBlockFilter("");}}
                options={[{value:"",label:"All States"},...dynamicLocations.states.map(s=>({value:s,label:s}))]}
              />
            </div>
            <div>
              <CustomDropdown
                label="District"
                value={districtFilter}
                onChange={v=>{setDistrictFilter(v);setSubDivFilter("");setBlockFilter("");}}
                options={[{value:"",label:"All Districts"},...dynamicLocations.districts.map(d=>({value:d,label:d}))]}
              />
              <p className={styles.helperText}>District options change with the selected State.</p>
            </div>
            <div>
              <CustomDropdown
                label="Sub-Division"
                value={subDivFilter}
                onChange={v=>{setSubDivFilter(v);setBlockFilter("");}}
                options={[{value:"",label:"All Sub-Divisions"}]}
              />
              <p className={styles.helperText}>Sub-Division options change with the selected District.</p>
            </div>
            <div>
              <CustomDropdown
                label="Block"
                value={blockFilter}
                onChange={setBlockFilter}
                options={[{value:"",label:"All Blocks"}]}
              />
            </div>
            <div>
              <CustomDropdown
                label="Designation"
                value={desigFilter}
                onChange={setDesigFilter}
                options={[{value:"",label:"All Designations"},...designations.map(d=>({value:d,label:d}))]}
              />
            </div>
          </div>

          <div className={styles.actionRow}>
            <button type="button" className={styles.btnGreen} onClick={()=>setSearched(true)}>
              <Search size={15}/> Search
            </button>
            <button type="button" className={styles.btnReset} onClick={handleReset}>
              <RotateCcw size={15}/> Reset
            </button>
          </div>
        </div>

        {incomplete&&(
          <div className={styles.infoBar} role="status">
            <Info size={16} color="#15803d"/>
            <span>Some approved team information could not be verified. Only currently available approved profiles are shown.</span>
          </div>
        )}

        {!searched&&!hasActiveFilter?(
          <div className={styles.emptyBox}>
            <Search size={28} color="#94a3b8"/>
            <p className={styles.emptyTitle}>Search to find team members</p>
            <p className={styles.emptySub}>Enter a name or member ID, or pick a location or designation, then press Search.</p>
          </div>
        ):filtered.length===0?(
          <div className={styles.emptyBox}>
            <Search size={28} color="#94a3b8"/>
            <p className={styles.emptyTitle}>No matching team members found</p>
            <p className={styles.emptySub}>Try adjusting your search or filter criteria.</p>
          </div>
        ):(
          <div className={styles.resultsGrid}>
            {filtered.map((p,idx)=>(
              <article key={`${p.name}-${idx}`} className={styles.resultCard}>
                <div className={styles.resultAvatar}>{p.name.charAt(0).toUpperCase()}</div>
                <div>
                  <h3 className={styles.resultName}>{p.name}</h3>
                  <p className={styles.resultDesig}>{p.designation}</p>
                </div>
              </article>
            ))}
          </div>
        )}

        <div className={styles.infoBar}>
          <Info size={16} color="#15803d"/>
          <span>Only approved and published profiles are shown.</span>
        </div>

        {/* 4. Why We Work Together */}
        <div className={styles.togetherCard}>
          <div className={styles.togetherLeft}>
            <span className={styles.togetherCircle} aria-hidden="true"><Users size={22}/></span>
            <div>
              <h3 className={styles.togetherTitle}>Why We Work Together</h3>
              <p className={styles.togetherText}>
                {togetherBody||"We believe that teamwork, trust, and transparency are the foundation of real change. Together, we create a stronger, better tomorrow."}
              </p>
            </div>
          </div>
          <span className={styles.togetherPuzzle} aria-hidden="true"><Puzzle size={22}/></span>
        </div>
      </section>
    </div>
  );
}
