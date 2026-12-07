import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse,createRequestId,internalApiErrorResponse} from "@/lib/api-response";
import {getWebsiteWorkspaceContext} from "@/lib/websites/access";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
export const runtime="nodejs";
export const dynamic="force-dynamic";

async function getN8nWorkspaceContext(){
 const context=await getWebsiteWorkspaceContext();
 if(!context)return null;
 if(!hasMinimumWorkspaceRole(context.membership.role,"MEMBER"))return null;
 return context;
}

export async function GET(request:Request,{params}:{params:Promise<{workflowId:string}>}){
 const requestId=createRequestId();
 try{
  const {workflowId}=await params;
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
  const workflow=await db.n8nWorkflow.findFirst({where:{id:workflowId,workspaceId},select:{id:true,externalId:true,name:true,active:true,tags:true,nodeCount:true,connectionCount:true,createdAt:true,updatedAt:true,lastSyncedAt:true,integrationId:true}});
  if(!workflow)return apiErrorResponse("NOT_FOUND","Workflow not found in this workspace.",404,requestId);
  const integration=await db.integration.findFirst({where:{id:workflow.integrationId,workspaceId,provider:"n8n"},select:{id:true,status:true,credentialsEncrypted:true}});
  return NextResponse.json({data:{...workflow,integrationStatus:integration?.status??null},request_id:requestId},{headers:{"Cache-Control":"no-store","X-Request-Id":requestId}});
 }catch{return internalApiErrorResponse(requestId);}
}
