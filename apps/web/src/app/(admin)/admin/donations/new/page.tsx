import Page from "../page";
export const dynamic="force-dynamic";
export const metadata={title:"Add Donation | CareGanga Foundation",robots:{index:false,follow:false}};
export default function NewPage(){return <Page searchParams={Promise.resolve({view:"create"})}/>;}
