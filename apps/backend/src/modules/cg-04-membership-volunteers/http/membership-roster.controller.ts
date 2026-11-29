import {Body,Controller,Get,Header,Headers,Param,Post,Query} from "@nestjs/common";
import {MembershipRosterService} from "../application/membership-roster.service";
@Controller("api/v1/membership/members")
export class MembershipRosterController{
 constructor(private readonly members:MembershipRosterService){}
 @Get() @Header("Cache-Control","private, no-store")
 list(@Headers("authorization")token:string,@Query()query:Record<string,unknown>){return this.members.list(token,query);}
 @Get("export") @Header("Cache-Control","private, no-store")
 export(@Headers("authorization")token:string,@Query()query:Record<string,unknown>){return this.members.export(token,query);}
 @Get("overview") @Header("Cache-Control","private, no-store")
 overview(@Headers("authorization")token:string){return this.members.summary(token);}
 @Post("notes") @Header("Cache-Control","private, no-store")
 addNote(@Headers("authorization")token:string,@Body()body:unknown){return this.members.addNote(token,body);}
 @Post("lifecycle") @Header("Cache-Control","private, no-store")
 lifecycle(@Headers("authorization")token:string,@Body()body:unknown){return this.members.lifecycle(token,body);}
 @Post("intake/preview") @Header("Cache-Control","private, no-store")
 preview(@Headers("authorization")token:string,@Body()body:unknown){return this.members.previewImport(token,body);}
 @Post("intake") @Header("Cache-Control","private, no-store")
 intake(@Headers("authorization")token:string,@Body()body:unknown){return this.members.importDrafts(token,body);}
 @Get("intake/drafts") @Header("Cache-Control","private, no-store")
 drafts(@Headers("authorization")token:string){return this.members.intakeDrafts(token);}
 @Get(":ref") @Header("Cache-Control","private, no-store")
 detail(@Headers("authorization")token:string,@Param("ref")ref:string){return this.members.detail(token,ref);}
}
