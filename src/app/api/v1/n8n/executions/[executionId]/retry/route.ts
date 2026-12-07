import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse,createRequestId,internalApiErrorResponse} from "@/lib/api-response";
import {getWebsiteWorkspaceContext} from "@/lib/websites/access";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {claimApiIdempotency,releaseApiIdempotencyClaim} from "@/lib/api-idempotency";
import {n8nExecutionRetrySchema} from "@/lib/n8n/validation";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
export const runtime="nodejs";
export const dynamic="force-dynamic";

async function getN8nWorkspaceContext(){
 const context=await getWebsiteWorkspaceContext();
 if(!context)return null;
 if(!hasMinimumWorkspaceRole(context.membership.role,"MEMBER"))return null;
 return context;
}

export async function POST(request:Request,{params}:{params:Promise<{executionId:string}>}){
 const requestId=createRequestId();
 let idempotencyRecordId:string|null=null;
 let idempotencyLeaseToken:string|null=null;
 let idempotencyWorkspaceId:string|null=null;
 try{
  const {executionId}=await params;
  const bearer=request.headers.get("authorization")?.startsWith("Bearer ")??false;
  let workspaceId:string;
  let userId:string|null=null;
  if(bearer){
   const auth=await authenticateApiKey(request,"n8n:write");
   if(!auth.context)return auth.response;
   workspaceId=auth.context.workspaceId;
  }else{
   const context=await getN8nWorkspaceContext();
   if(!context)return apiErrorResponse("UNAUTHENTICATED","Authentication required.",401,requestId);
   if(!hasMinimumWorkspaceRole(context.membership.role,"ADMIN"))return apiErrorResponse("FORBIDDEN","Workspace administrator access is required.",403,requestId);
   workspaceId=context.workspace.id;userId=context.userId;
  }
  let parsedBody:unknown;
  try{parsedBody=await request.json();}catch{return apiErrorResponse("VALIDATION_ERROR","A valid JSON request body is required.",400,requestId);}
  n8nExecutionRetrySchema.safeParse(parsedBody);
  if(bearer){
   const idempotencyKey=request.headers.get("idempotency-key");
   if(!idempotencyKey||!/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey))return apiErrorResponse("VALIDATION_ERROR","A valid Idempotency-Key header is required.",400,requestId);
   const claim=await claimApiIdempotency({workspaceId,idempotencyKey,method:"POST",route:`/api/v1/n8n/executions/${executionId}/retry`,requestBody:JSON.stringify(parsedBody)});
   if(claim.kind==="CONFLICT")return apiErrorResponse("CONFLICT","Idempotency key was already used with a different request.",409,requestId);
   if(claim.kind==="IN_PROGRESS")return apiErrorResponse("CONFLICT","A request with this idempotency key is still processing.",409,requestId);
   if(claim.kind==="REPLAY")return NextResponse.json(claim.body,{status:claim.statusCode,headers:{"Cache-Control":"no-store","Idempotency-Replayed":"true"}});
   idempotencyRecordId=claim.recordId;
   idempotencyLeaseToken=claim.leaseToken;
   idempotencyWorkspaceId=workspaceId;
  }
  const execution=await db.n8nExecutionSnapshot.findFirst({where:{executionId,workspaceId},select:{id:true,workflowId:true,integrationId:true,status:true}});
  if(!execution)return apiErrorResponse("NOT_FOUND","Execution not found in this workspace.",404,requestId);
  if(execution.status!=="error")return apiErrorResponse("VALIDATION_ERROR","Only failed executions can be retried.",400,requestId);
  const integration=await db.integration.findFirst({where:{id:execution.integrationId,workspaceId,provider:"n8n",status:"CONNECTED"},select:{id:true,credentialsEncrypted:true}});
  if(!integration?.credentialsEncrypted)return apiErrorResponse("NOT_FOUND","Connected n8n integration not found.",404,requestId);
  const {decryptIntegrationCredentials}=await import("@/lib/integration-crypto");
  let credentials:{baseUrl:string;apiKey:string};
  try{credentials=decryptIntegrationCredentials(integration.credentialsEncrypted,workspaceId,integration.id) as {baseUrl:string;apiKey:string};}catch{return apiErrorResponse("VALIDATION_ERROR","Could not decrypt n8n credentials.",400,requestId);}
  const {retryN8nExecution}=await import("@/lib/n8n-client");
  let result:{id:string;retryOf:string;workflowId:string;status:string};
  try{result=await retryN8nExecution(credentials.baseUrl,credentials.apiKey,executionId);}catch(error){
   const message=error instanceof Error?error.message:"";
   if(message==="N8N_AUTH_FAILED")return apiErrorResponse("VALIDATION_ERROR","n8n rejected the API key.",400,requestId);
   if(message==="N8N_EXECUTION_NOT_FOUND")return apiErrorResponse("NOT_FOUND","Execution not found in n8n.",404,requestId);
   if(message==="N8N_EXECUTION_NOT_RETRYABLE")return apiErrorResponse("VALIDATION_ERROR","Only failed executions can be retried.",400,requestId);
   if(message==="N8N_PROVIDER_RATE_LIMITED")return apiErrorResponse("VALIDATION_ERROR","n8n rate-limited the request.",400,requestId);
   if(message==="N8N_PROVIDER_UNAVAILABLE")return apiErrorResponse("PROVIDER_ERROR","n8n is unavailable.",502,requestId);
   if(message==="N8N_RETRY_OUTCOME_UNKNOWN"){
    await db.activityLog.create({data:{workspaceId,userId,action:"integration.n8n_execution_retry_unconfirmed",entityType:"n8n_execution",entityId:executionId,metadata:{integrationId:integration.id,workflowId:execution.workflowId,confirmed:false}}});
    return apiErrorResponse("PROVIDER_ERROR","n8n may have accepted the retry but GrowthManager could not verify the response.",502,requestId);
   }
   return apiErrorResponse("PROVIDER_ERROR","Could not retry this execution.",502,requestId);
  }
  await db.activityLog.create({data:{workspaceId,userId,action:"integration.n8n_execution_retried",entityType:"n8n_execution",entityId:executionId,metadata:{integrationId:integration.id,workflowId:result.workflowId,retryExecutionId:result.id,providerStatus:result.status}}});
  if(idempotencyRecordId){
   const responseBody={data:{id:result.id,retryOf:result.retryOf,workflowId:result.workflowId,status:result.status},request_id:requestId};
   await db.apiIdempotencyRecord.updateMany({where:{id:idempotencyRecordId,workspaceId,status:"PROCESSING",leaseToken:idempotencyLeaseToken},data:{status:"COMPLETED",responseStatus:200,responseBody}});
  }
  return NextResponse.json({data:{id:result.id,retryOf:result.retryOf,workflowId:result.workflowId,status:result.status},request_id:requestId},{headers:{"Cache-Control":"no-store","X-Request-Id":requestId}});
 }catch(e){
  if(idempotencyRecordId&&idempotencyWorkspaceId){try{await releaseApiIdempotencyClaim({recordId:idempotencyRecordId,workspaceId:idempotencyWorkspaceId,leaseToken:idempotencyLeaseToken});}catch{}}
  return internalApiErrorResponse(requestId);
 }
}
