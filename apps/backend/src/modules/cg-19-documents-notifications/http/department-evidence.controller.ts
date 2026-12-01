import {Body,Controller,Get,Headers,Param,Post,StreamableFile,Header} from "@nestjs/common";
import {DepartmentEvidenceService} from "../application/department-evidence.service";
const EXT:Record<string,string>={
 "image/jpeg":"jpg","image/png":"png","image/webp":"webp","application/pdf":"pdf",
 "application/msword":"doc",
 "application/vnd.openxmlformats-officedocument.wordprocessingml.document":"docx",
 "application/vnd.ms-excel":"xls",
 "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":"xlsx",
 "text/csv":"csv","text/plain":"txt"
};
@Controller("api/v1/department-evidence")
export class DepartmentEvidenceController{
 constructor(private readonly evidence:DepartmentEvidenceService){}
 @Get("departments/:ref") @Header("Cache-Control","private, no-store") list(@Headers("authorization")t:string,@Param("ref")ref:string){return this.evidence.list(t,ref);}
 @Get("drafts/:ref") @Header("Cache-Control","private, no-store") draftList(@Headers("authorization")t:string,@Param("ref")ref:string){return this.evidence.list(t,ref,true);}
 @Post("intents") @Header("Cache-Control","private, no-store") initiate(@Headers("authorization")t:string,@Body()v:unknown){return this.evidence.initiate(t,v);}
 @Get("intents/:ref") @Header("Cache-Control","private, no-store") status(@Headers("authorization")t:string,@Param("ref")ref:string){return this.evidence.status(t,ref);}
 @Post("intents/:ref/confirm") @Header("Cache-Control","private, no-store") confirm(@Headers("authorization")t:string,@Param("ref")ref:string){return this.evidence.confirm(t,ref);}
 @Get("files/:ref") @Header("Cache-Control","private, no-store") @Header("X-Content-Type-Options","nosniff")
 async preview(@Headers("authorization")t:string,@Param("ref")ref:string){const v=await this.evidence.preview(t,ref);const ext=EXT[v.mime]??"bin";return new StreamableFile(v.bytes,{type:v.mime,disposition:v.mime.startsWith("image/")?"inline":`attachment; filename="Department-document.${ext}"`});}
}
