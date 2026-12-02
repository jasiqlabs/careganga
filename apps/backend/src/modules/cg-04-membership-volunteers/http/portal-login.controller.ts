import {Body,Controller,Get,Header,Headers,Param,Post,HttpCode} from "@nestjs/common";
import {PortalLoginService} from "../application/portal-login.service";

@Controller("api/v1/membership/reviews")
export class MemberPortalLoginController{
 constructor(private readonly login:PortalLoginService){}
 @Get(":ref/portal-login") @Header("Cache-Control","private, no-store")
 status(@Headers("authorization")token:string,@Param("ref")ref:string){return this.login.status(token,ref,"MEMBER");}
 @Post(":ref/portal-login") @HttpCode(200) @Header("Cache-Control","private, no-store")
 update(@Headers("authorization")token:string,@Param("ref")ref:string,@Body()raw:unknown){return this.login.update(token,ref,"MEMBER",raw);}
}
@Controller("api/v1/volunteers/reviews")
export class VolunteerPortalLoginController{
 constructor(private readonly login:PortalLoginService){}
 @Get(":ref/portal-login") @Header("Cache-Control","private, no-store")
 status(@Headers("authorization")token:string,@Param("ref")ref:string){return this.login.status(token,ref,"VOLUNTEER");}
 @Post(":ref/portal-login") @HttpCode(200) @Header("Cache-Control","private, no-store")
 update(@Headers("authorization")token:string,@Param("ref")ref:string,@Body()raw:unknown){return this.login.update(token,ref,"VOLUNTEER",raw);}
}
