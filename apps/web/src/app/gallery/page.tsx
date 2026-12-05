import type {Metadata} from "next";
import {CmsEditorialRoute,editorialMetadata} from "../../features/cms-public-content/cms-editorial-route";
export const revalidate=60;
export async function generateMetadata():Promise<Metadata>{return editorialMetadata("gallery");}
export default function EditorialPage(){return <CmsEditorialRoute slug="gallery"/>;}
