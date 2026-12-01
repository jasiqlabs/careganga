import {BadRequestException,Body,Controller,Get,Headers,Param,Post,Query} from "@nestjs/common";
import {DepartmentApprovalService} from "../application/department-approval.service";
@Controller("api/foundation-structure/department-approvals")
export class DepartmentApprovalController{
 constructor(private readonly service:DepartmentApprovalService){}
 @Get() list(@Headers("authorization")t:string,@Query("offset")offset?:string){if(offset!==undefined&&!/^(0|[1-9][0-9]{0,4})$/.test(offset))throw new BadRequestException("Check application page");return this.service.list(t,offset?Number(offset):0);}
 @Get("creation-options") creationOptions(@Headers("authorization")t:string){return this.service.creationOptions(t);}
 @Get("departments/:ref/history") history(@Headers("authorization")t:string,@Param("ref")ref:string){return this.service.history(t,ref);}
 @Post("route") configure(@Headers("authorization")t:string,@Body()v:unknown){return this.service.configure(t,v);}
 @Post("drafts/:ref/submit") submit(@Headers("authorization")t:string,@Param("ref")ref:string,@Body()v:unknown){return this.service.submit(t,ref,v);}
 @Post("cases/:ref/decide") decide(@Headers("authorization")t:string,@Param("ref")ref:string,@Body()v:unknown){return this.service.decide(t,ref,v);}
}
