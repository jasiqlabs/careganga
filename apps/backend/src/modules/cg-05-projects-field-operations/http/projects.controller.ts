import {Body,Controller,Get,Headers,Param,Patch,Post,Query} from "@nestjs/common";
import {ProjectsService} from "../application/projects.service";
import {OperationsSummaryService} from "../application/operations-summary.service";
@Controller("api/v1/projects")
export class ProjectsController{
 constructor(private readonly projects:ProjectsService,private readonly operations:OperationsSummaryService){}
 @Get() list(@Headers("authorization")t:string,@Query()q:Record<string,unknown>){return this.projects.list(t,q);}
 @Get("me") mine(@Headers("authorization")t:string,@Query()q:Record<string,unknown>){return this.projects.list(t,q,true);}
 @Get("geography") geography(@Headers("authorization")t:string,@Query("stateRef")s?:string){return this.projects.geography(t,s);}
 @Get("options") options(@Headers("authorization")t:string,@Query()q:Record<string,unknown>){return this.projects.options(t,q);}
 @Get("export") export(@Headers("authorization")t:string,@Query()q:Record<string,unknown>){return this.projects.list(t,q,false,true);}
 @Post() create(@Headers("authorization")t:string,@Body()v:unknown){return this.projects.create(t,v);}
 @Get("classification-options/:kind") classificationOptions(@Headers("authorization")t:string,@Param("kind")k:string){return this.projects.operationOptions(t,k);}
 @Post("classification-options/:kind") addClassificationOption(@Headers("authorization")t:string,@Param("kind")k:string,@Body()v:unknown){return this.projects.addOperationOption(t,k,v);}
 @Get(":ref/comments") comments(@Headers("authorization")t:string,@Param("ref")r:string,@Query("offset")o?:string){return this.projects.comments(t,r,o);}
 @Post(":ref/comments") comment(@Headers("authorization")t:string,@Param("ref")r:string,@Body()v:unknown){return this.projects.comment(t,r,v);}
 @Get("qr") lookupQr(@Headers("authorization")t:string,@Query("token")v:string){return this.projects.lookupQr(t,v);}
 @Get(":ref/report") report(@Headers("authorization")t:string,@Param("ref")r:string){return this.operations.projectReport(t,r);}
 @Get(":ref") detail(@Headers("authorization")t:string,@Param("ref")r:string){return this.projects.detail(t,r);}
 @Patch(":ref") edit(@Headers("authorization")t:string,@Param("ref")r:string,@Body()v:unknown){return this.projects.edit(t,r,v);}
 @Post(":ref/change-status") status(@Headers("authorization")t:string,@Param("ref")r:string,@Body()v:unknown){return this.projects.status(t,r,v);}
 @Post(":ref/branch-change") branch(@Headers("authorization")t:string,@Param("ref")r:string,@Body()v:unknown){return this.projects.branchChange(t,r,v);}
}
