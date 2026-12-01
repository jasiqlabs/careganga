import {redirect} from "next/navigation";

const MAP:Record<string,string>={
 "organization-profile":"/admin/foundation",
 "80g-tax-benefit":"/admin/website?view=ngo",
 "pan-details":"/admin/website?view=pan",
 "registration-certificates":"/admin/website?view=registration-certificates",
 "annual-reports":"/admin/website?view=annual-reports",
 "financial-reports":"/admin/website?view=financial-reports",
 "transparency-compliance":"/admin/website?view=transparency"
};

export default async function NgoInfoRedirect({params}:{params:Promise<{section:string}>}){
 const {section}=await params;
 redirect(MAP[section]??"/admin/website?view=ngo");
}
