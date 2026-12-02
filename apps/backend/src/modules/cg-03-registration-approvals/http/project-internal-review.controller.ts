import {Body,Controller,Get,Header,Headers,Param,Post} from "@nestjs/common";
import {ProjectInternalReviewService} from "../application/project-internal-review.service";
@Controller("api/v1/project-internal-review")
export class ProjectInternalReviewController{
 constructor(private readonly service:ProjectInternalReviewService){}
 @Get("inbox") @Header("Cache-Control","private, no-store") inbox(@Headers("authorization")t:string){return this.service.inbox(t);}
 @Get("projects/:ref") @Header("Cache-Control","private, no-store") detail(@Headers("authorization")t:string,@Param("ref")r:string){return this.service.detail(t,r);}
 @Post("projects/:ref/submit") @Header("Cache-Control","private, no-store") submit(@Headers("authorization")t:string,@Param("ref")r:string,@Body()v:unknown){return this.service.submit(t,r,v);}
 @Post("cases/:ref/decide") @Header("Cache-Control","private, no-store") decide(@Headers("authorization")t:string,@Param("ref")r:string,@Body()v:unknown){return this.service.decide(t,r,v);}
}
