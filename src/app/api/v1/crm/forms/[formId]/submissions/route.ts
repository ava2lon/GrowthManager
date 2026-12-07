import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse,createRequestId,internalApiErrorResponse} from "@/lib/api-response";
import {getWebsiteWorkspaceContext} from "@/lib/websites/access";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {querySchema} from "@/lib/crm/validation";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
export const runtime="nodejs";
export const dynamic="force-dynamic";

async function getCrmWorkspaceContext(){
 const context=await getWebsiteWorkspaceContext();
 if(!context)return null;
 if(!hasMinimumWorkspaceRole(context.membership.role,"MEMBER"))return null;
 return context;
}

export async function GET(request:Request,{params}:{params:Promise<{formId:string}>}){
 const requestId=createRequestId();
 try{
  const {formId}=await params;
  const bearer=request.headers.get("authorization")?.startsWith("Bearer ")??false;
  let workspaceId:string;
  if(bearer){
   const auth=await authenticateApiKey(request,"crm:read");
   if(!auth.context)return auth.response;
   workspaceId=auth.context.workspaceId;
  }else{
   const context=await getCrmWorkspaceContext();
   if(!context)return apiErrorResponse("UNAUTHENTICATED","Authentication required.",401,requestId);
   workspaceId=context.workspace.id;
  }
  const url=new URL(request.url);
  const query=querySchema.safeParse(Object.fromEntries(url.searchParams));
  if(!query.success)return apiErrorResponse("VALIDATION_ERROR","Invalid query parameters.",400,requestId);
  const {page,limit,search,status,assignedToId,sourceId,pipelineId,stageId,sortBy,sortOrder}=query.data;
  const form=await db.cRMForm.findFirst({where:{id:formId,workspaceId}});
  if(!form)return apiErrorResponse("NOT_FOUND","Form not found.",404,requestId);
  const where:{workspaceId:string;formId:string;status?:string;OR?:Array<Record<string,unknown>>}={workspaceId,formId};
  if(search){
   where.OR=[
    {referrerUrl:{contains:search,mode:"insensitive"}},
    {landingPageUrl:{contains:search,mode:"insensitive"}},
   ];
  }
  if(status)where.status=status;
  const orderBy=sortBy?{[sortBy]:sortOrder}:{createdAt:"desc" as const};
  const [submissions,total]=await Promise.all([
   db.cRMFormSubmission.findMany({where,orderBy,skip:(page-1)*limit,take:limit,include:{
    contact:{select:{id:true,firstName:true,lastName:true,email:true,companyName:true}},
    lead:{select:{id:true,title:true,status:true}},
   }}),
   db.cRMFormSubmission.count({where}),
  ]);
  return NextResponse.json({data:submissions,meta:{page,limit,total,totalPages:Math.ceil(total/limit)},request_id:requestId},{headers:{"Cache-Control":"no-store","X-Request-Id":requestId}});
 }catch{return internalApiErrorResponse(requestId);}
}
