import {Controller,Get,Header,Headers,Param,Query} from "@nestjs/common";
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
 @Get(":ref") @Header("Cache-Control","private, no-store")
 detail(@Headers("authorization")token:string,@Param("ref")ref:string){return this.members.detail(token,ref);}
}
