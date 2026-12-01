import {Body,Controller,Get,Header,Headers,Param,Patch,Post,Query,Req} from "@nestjs/common";
import type {CareGangaRequest} from "../../../core/observability/request-correlation";
import {MembershipApprovalService} from "../../cg-03-registration-approvals/application/membership-approval.service";
import {MembershipApplicationsService} from "../application/membership-applications.service";
@Controller("api/v1/membership/applications")
export class MembershipApplicationsController{
 constructor(private readonly applications:MembershipApplicationsService,private readonly reviews:MembershipApprovalService){}
 @Get() @Header("Cache-Control","private, no-store") list(@Headers("authorization")token:string){return this.applications.list(token);}
 @Get("registration-postal-lookup") @Header("Cache-Control","no-store") publicPostal(@Query("pin")pin:string,@Req()req:CareGangaRequest){return this.applications.publicPostalLookup(pin,req.ip??"unknown");}
 @Get("registration-options") @Header("Cache-Control","no-store") publicOptions(@Query()q:Record<string,unknown>){return this.applications.publicOptions(q);}
 @Get("options") @Header("Cache-Control","private, no-store") options(@Headers("authorization")token:string,@Query()q:Record<string,unknown>){return this.applications.options(token,q);}
 @Get("postal-lookup") @Header("Cache-Control","private, no-store") postal(@Headers("authorization")token:string,@Query("pin")pin:string){return this.applications.postalLookup(token,pin);}
 @Get("guest-session") @Header("Cache-Control","private, no-store") guestStatus(@Headers("authorization")token:string){return this.applications.guestStatus(token);}
 @Get(":ref") @Header("Cache-Control","private, no-store") detail(@Headers("authorization")token:string,@Param("ref")ref:string){return this.applications.detail(token,ref);}
 @Post("guest-registration") @Header("Cache-Control","private, no-store") guestRegistration(@Body()body:unknown,@Req()req:CareGangaRequest){return this.applications.startGuest(body,req.ip??"unknown");}
 @Post("guest-logout") @Header("Cache-Control","private, no-store") endGuest(@Headers("authorization")token:string){return this.applications.endGuest(token);}
 @Post("registration") @Header("Cache-Control","private, no-store") registerDraft(@Headers("authorization")token:string,@Body()body:unknown){return this.applications.registerDraft(token,body);}
 @Post() @Header("Cache-Control","private, no-store") create(@Headers("authorization")token:string,@Body()body:unknown){return this.applications.save(token,body);}
 @Patch(":ref") @Header("Cache-Control","private, no-store") edit(@Headers("authorization")token:string,@Param("ref")ref:string,@Body()body:unknown){return this.applications.save(token,body,ref);}
 @Post(":ref/checkout") @Header("Cache-Control","private, no-store") checkout(@Headers("authorization")token:string,@Param("ref")ref:string,@Body()body:unknown){return this.applications.checkout(token,ref,true,body&&typeof body==="object"&&"checkoutKind" in body&&body.checkoutKind==="ORDER"?"ORDER":"LINK");}
 @Get(":ref/checkout") @Header("Cache-Control","private, no-store") checkoutStatus(@Headers("authorization")token:string,@Param("ref")ref:string){return this.applications.checkout(token,ref,false);}
 @Post(":ref/submit") @Header("Cache-Control","private, no-store") submit(@Headers("authorization")token:string,@Param("ref")ref:string,@Body()body:unknown){return this.reviews.submit(token,ref,body);}
 @Post(":ref/cancel") @Header("Cache-Control","private, no-store") cancel(@Headers("authorization")token:string,@Param("ref")ref:string,@Body()body:unknown){return this.applications.cancel(token,ref,body);}
}
