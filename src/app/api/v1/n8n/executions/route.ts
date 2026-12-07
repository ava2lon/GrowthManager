import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse,createRequestId,internalApiErrorResponse} from "@/lib/api-response";
import {getWebsiteWorkspaceContext} from "@/lib/websites/access";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {n8nExecutionQuerySchema} from "@/lib/n8n/validation";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
export const runtime="nodejs";
export const dynamic="force-dynamic";

async function getN8nWorkspaceContext(){
 const context=await getWebsiteWorkspaceContext();
 if(!context)return null;
 if(!hasMinimumWorkspaceRole(context.membership.role,"MEMBER"))return null;
 return context;
}

export async function GET(request:Request){
 const requestId=createRequestId();
 try{
  const bearer=request.headers.get("authorization")?.startsWith("Bearer ")??false;
  let workspaceId:string;
  if(bearer){
   const auth=await authenticateApiKey(request,"n8n:read");
   if(!auth.context)return auth.response;
   workspaceId=auth.context.workspaceId;
  }else{
   const context=await getN8nWorkspaceContext();
   if(!context)return apiErrorResponse("UNAUTHENTICATED","Authentication required.",401,requestId);
   workspaceId=context.workspace.id;
  }
  const url=new URL(request.url);
  const query=n8nExecutionQuerySchema.safeParse(Object.fromEntries(url.searchParams));
  if(!query.success)return apiErrorResponse("VALIDATION_ERROR","Invalid query parameters.",400,requestId);
  const {page,limit,status,workflowId,integrationId,sortBy,sortOrder}=query.data;
  const where:{workspaceId:string;integrationId?:string;workflowId?:string;status?:string}={workspaceId};
  if(integrationId)where.integrationId=integrationId;
  if(workflowId)where.workflowId=workflowId;
  if(status)where.status=status;
  const orderBy=sortBy?{[sortBy]:sortOrder}:{startedAt:"desc" as const};
  const [executions,total]=await Promise.all([
   db.n8nExecutionSnapshot.findMany({where,orderBy,skip:(page-1)*limit,take:limit,select:{id:true,executionId:true,workflowId:true,status:true,mode:true,startedAt:true,stoppedAt:true,waitTill:true,retryOf:true,retrySuccessId:true,syncedAt:true,createdAt:true,updatedAt:true}}),
   db.n8nExecutionSnapshot.count({where}),
  ]);
  return NextResponse.json({data:executions,meta:{page,limit,total,totalPages:Math.ceil(total/limit)},request_id:requestId},{headers:{"Cache-Control":"no-store","X-Request-Id":requestId}});
 }catch{return internalApiErrorResponse(requestId);}
}
