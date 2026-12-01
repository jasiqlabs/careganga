import {publishedCmsPage} from "../../../features/cms-public-content/cms-public-source";
import {MemberSelfService} from "../../../features/membership/member-self-service";
export const dynamic="force-dynamic";
export const metadata={title:"Apply for Membership | CareGanga Foundation",robots:{index:false,follow:false}};
export default async function Page(){const policySlugs=["mandatory-declaration","terms-and-conditions","privacy-policy","refund-and-cancellation","membership-policy"];const pages=await Promise.all(policySlugs.map(async slug=>({slug,available:await publishedCmsPage(slug).then(p=>p.state==="PUBLISHED"&&p.page.kind==="POLICY").catch(()=>false)})));return <main id="main-content" className="cg-membership-page"><MemberSelfService policies={pages}/></main>;}
