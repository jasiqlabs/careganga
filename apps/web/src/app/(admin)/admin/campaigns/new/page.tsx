import Page from "../page";
export const dynamic="force-dynamic";
export const metadata={title:"Create Campaign | CareGanga Foundation",robots:{index:false,follow:false}};
export default function NewPage(){return <Page searchParams={Promise.resolve({view:"create"})}/>;}
