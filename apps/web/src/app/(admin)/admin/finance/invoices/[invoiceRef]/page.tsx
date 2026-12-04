import {notFound} from "next/navigation";
import {InvoicePageContent} from "../invoice-page-content";
export const dynamic="force-dynamic";
export default async function InvoiceDetailPage({params}:{params:Promise<{invoiceRef:string}>}){const {invoiceRef}=await params;if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(invoiceRef))notFound();return <InvoicePageContent invoiceRef={invoiceRef}/>;}
