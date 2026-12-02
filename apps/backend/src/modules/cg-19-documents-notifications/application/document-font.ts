import {readFile} from "node:fs/promises";
import {isAbsolute,join} from "node:path";
import {ServiceUnavailableException} from "@nestjs/common";
export async function documentFont(){
 const configured=process.env.CG19_PDF_FONT_PATH?.trim();
 if(configured&&(!isAbsolute(configured)||configured.split(/[\\/]/).includes("..")))throw new ServiceUnavailableException("Configure an absolute PDF font path.");
 const paths=configured?[configured]:process.platform==="win32"?[join(process.env.SystemRoot??"C:\\Windows","Fonts","arial.ttf")]:["/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf","/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf","/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf"];
 for(const path of paths){try{const bytes=await readFile(path);if(bytes.length>=1000&&bytes.length<=10485760)return bytes;}catch{}}
 throw new ServiceUnavailableException("PDF font unavailable. Configure CG19_PDF_FONT_PATH on the backend.");
}
