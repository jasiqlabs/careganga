import {BadRequestException,Body,Controller,Get,Header,Headers,Param,Patch,Post,Query,Req} from "@nestjs/common";
import type {CareGangaRequest} from "../../../core/observability/request-correlation";
import {VolunteerApplicationsService} from "../application/volunteer-applications.service";
import {VolunteerApprovalService} from "../../cg-03-registration-approvals/application/volunteer-approval.service";
import {VolunteerActivationService} from "../application/volunteer-activation.service";
import {VolunteerEvidenceService} from "../../cg-19-documents-notifications/application/volunteer-evidence.service";
const scoped=(staff:string,key:string)=>{if(typeof staff!=="string"||!/^Bearer \S+$/.test(staff)||typeof key!=="string"||!/^vg_[a-f0-9]{64}$/.test(key))throw new BadRequestException("Resume the current staff registration.");return "Bearer vs_"+key+"."+staff.slice(7);};
@Controller("api/v1/volunteers/applications")
export class VolunteerApplicationsController{
 constructor(private readonly apps:VolunteerApplicationsService,private readonly reviews:VolunteerApprovalService,private readonly activation:VolunteerActivationService,private readonly evidence:VolunteerEvidenceService){}
 @Post("staff-registration") @Header("Cache-Control","private, no-store")
 staffRegistration(@Headers("authorization")token:string,@Body()body:unknown){return this.apps.startStaff(token,body);}
 @Post("staff-registration/intents") @Header("Cache-Control","private, no-store")
 staffIntent(@Headers("authorization")token:string,@Headers("x-volunteer-registration")key:string,@Body()body:unknown){return this.evidence.initiate(scoped(token,key),body);}
 @Post("staff-registration/intents/:ref/confirm") @Header("Cache-Control","private, no-store")
 staffConfirm(@Headers("authorization")token:string,@Headers("x-volunteer-registration")key:string,@Param("ref")ref:string){return this.evidence.confirm(scoped(token,key),ref);}
 @Post("staff-registration/:ref/submit") @Header("Cache-Control","private, no-store")
 staffSubmit(@Headers("authorization")token:string,@Headers("x-volunteer-registration")key:string,@Param("ref")ref:string,@Body()body:unknown){return this.reviews.submit(scoped(token,key),ref,body);}
 @Post("guest-registration") @Header("Cache-Control","private, no-store")
 guestRegistration(@Body()body:unknown,@Req()req:CareGangaRequest){return this.apps.startGuest(body,req.ip??"unknown");}
 @Get("registration-options") @Header("Cache-Control","no-store")
 publicOptions(@Query("stateRef")stateRef?:string){return this.apps.publicOptions({stateRef:stateRef??""});}
 @Get("registration-postal-lookup") @Header("Cache-Control","no-store")
 publicPostal(@Query("pin")pin:string,@Req()req:CareGangaRequest){return this.apps.publicPostalLookup(pin,req.ip??"unknown");}
 @Get("options") @Header("Cache-Control","private, no-store")
 options(@Headers("authorization")token:string,@Query("stateRef")stateRef?:string,@Query("branchRef")branchRef?:string){
  return this.apps.options(token,{stateRef:stateRef??"",branchRef:branchRef??""});
 }
 @Get() @Header("Cache-Control","private, no-store")
 list(@Headers("authorization")token:string){return this.apps.list(token);}
 @Get(":ref") @Header("Cache-Control","private, no-store")
 detail(@Headers("authorization")token:string,@Param("ref")ref:string){return this.apps.detail(token,ref);}
 @Post() @Header("Cache-Control","private, no-store")
 create(@Headers("authorization")token:string,@Body()body:unknown){return this.apps.save(token,body);}
 @Patch(":ref") @Header("Cache-Control","private, no-store")
 update(@Headers("authorization")token:string,@Param("ref")ref:string,@Body()body:unknown){return this.apps.save(token,body,ref);}
 @Post(":ref/submit") @Header("Cache-Control","private, no-store")
 submit(@Headers("authorization")token:string,@Param("ref")ref:string,@Body()body:unknown){return this.reviews.submit(token,ref,body);}
 @Post(":ref/activate") @Header("Cache-Control","private, no-store")
 activate(@Headers("authorization")token:string,@Param("ref")ref:string,@Body()body:unknown){return this.activation.activate(token,ref,body);}
 @Post(":ref/cancel") @Header("Cache-Control","private, no-store")
 cancel(@Headers("authorization")token:string,@Param("ref")ref:string,@Body()body:unknown){return this.apps.cancel(token,ref,body);}
}
