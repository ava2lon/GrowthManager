import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse,createRequestId,internalApiErrorResponse} from "@/lib/api-response";
import {getWebsiteWorkspaceContext} from "@/lib/websites/access";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {claimApiIdempotency,releaseApiIdempotencyClaim} from "@/lib/api-idempotency";
import {n8nWorkflowSyncSchema,n8nQuerySchema} from "@/lib/n8n/validation";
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
  const query=n8nQuerySchema.safeParse(Object.fromEntries(url.searchParams));
  if(!query.success)return apiErrorResponse("VALIDATION_ERROR","Invalid query parameters.",400,requestId);
  const {page,limit,search,sortBy,sortOrder}=query.data;
  const where:{workspaceId:string;integrationId?:string;name?:{contains:string;mode:"insensitive"};active?:boolean}={workspaceId};
  if(query.data.integrationId)where.integrationId=query.data.integrationId;
  if(search)where.name={contains:search,mode:"insensitive"};
  if(query.data.active!==undefined)where.active=query.data.active;
  const orderBy=sortBy?{[sortBy]:sortOrder}:{lastSyncedAt:"desc" as const};
  const [workflows,total]=await Promise.all([
   db.n8nWorkflow.findMany({where,orderBy,skip:(page-1)*limit,take:limit,select:{id:true,externalId:true,name:true,active:true,tags:true,nodeCount:true,connectionCount:true,createdAt:true,updatedAt:true,lastSyncedAt:true}}),
   db.n8nWorkflow.count({where}),
  ]);
  return NextResponse.json({data:workflows,meta:{page,limit,total,totalPages:Math.ceil(total/limit)},request_id:requestId},{headers:{"Cache-Control":"no-store","X-Request-Id":requestId}});
 }catch{return internalApiErrorResponse(requestId);}
}

export async function POST(request:Request){
 const requestId=createRequestId();
 let idempotencyRecordId:string|null=null;
 let idempotencyLeaseToken:string|null=null;
 let idempotencyWorkspaceId:string|null=null;
 try{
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
  const parsed=n8nWorkflowSyncSchema.safeParse(parsedBody);
  if(!parsed.success)return apiErrorResponse("VALIDATION_ERROR","Invalid sync request.",400,requestId);
  if(bearer){
   const idempotencyKey=request.headers.get("idempotency-key");
   if(!idempotencyKey||!/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey))return apiErrorResponse("VALIDATION_ERROR","A valid Idempotency-Key header is required.",400,requestId);
   const claim=await claimApiIdempotency({workspaceId,idempotencyKey,method:"POST",route:"/api/v1/n8n/workflows",requestBody:JSON.stringify(parsedBody)});
   if(claim.kind==="CONFLICT")return apiErrorResponse("CONFLICT","Idempotency key was already used with a different request.",409,requestId);
   if(claim.kind==="IN_PROGRESS")return apiErrorResponse("CONFLICT","A request with this idempotency key is still processing.",409,requestId);
   if(claim.kind==="REPLAY")return NextResponse.json(claim.body,{status:claim.statusCode,headers:{"Cache-Control":"no-store","Idempotency-Replayed":"true"}});
   idempotencyRecordId=claim.recordId;
   idempotencyLeaseToken=claim.leaseToken;
   idempotencyWorkspaceId=workspaceId;
  }
  const integration=await db.integration.findFirst({where:{id:parsed.data.integrationId,workspaceId,provider:"n8n",status:"CONNECTED"},select:{id:true,credentialsEncrypted:true}});
  if(!integration?.credentialsEncrypted)return apiErrorResponse("NOT_FOUND","Connected n8n integration not found.",404,requestId);
  const {decryptIntegrationCredentials}=await import("@/lib/integration-crypto");
  let credentials:{baseUrl:string;apiKey:string};
  try{credentials=decryptIntegrationCredentials(integration.credentialsEncrypted,workspaceId,integration.id) as {baseUrl:string;apiKey:string};}catch{return apiErrorResponse("VALIDATION_ERROR","Could not decrypt n8n credentials.",400,requestId);}
  const {listN8nWorkflows}=await import("@/lib/n8n-client");
  let result:{workflows:{id:string;name:string;active:boolean;updatedAt:string|null}[];hasMore:boolean};
  try{result=await listN8nWorkflows(credentials.baseUrl,credentials.apiKey);}catch(error){
   const message=error instanceof Error?error.message:"";
   if(message==="N8N_AUTH_FAILED")return apiErrorResponse("VALIDATION_ERROR","n8n rejected the API key.",400,requestId);
   if(message==="N8N_PROVIDER_RATE_LIMITED")return apiErrorResponse("VALIDATION_ERROR","n8n rate-limited the request.",400,requestId);
   return apiErrorResponse("VALIDATION_ERROR","Could not list n8n workflows.",400,requestId);
  }
  const now=new Date();
  const operations=result.workflows.map((w)=>db.n8nWorkflow.upsert({
   where:{workspaceId_integrationId_externalId:{workspaceId,integrationId:integration.id,externalId:w.id}},
   create:{workspaceId,integrationId:integration.id,externalId:w.id,name:w.name,active:w.active,tags:[],nodeCount:0,connectionCount:0,lastSyncedAt:now,syncedById:userId},
   update:{name:w.name,active:w.active,lastSyncedAt:now,syncedById:userId},
  }));
  if(operations.length)await db.$transaction(operations);
  await db.integration.update({where:{id:integration.id},data:{lastExecutionSyncAt:now}});
  await db.activityLog.create({data:{workspaceId,userId,action:"integration.n8n_workflows_synced",entityType:"integration",entityId:integration.id,metadata:{provider:"n8n",count:result.workflows.length}}});
  if(idempotencyRecordId){
   const responseBody={data:{synced:result.workflows.length,hasMore:result.hasMore},request_id:requestId};
   await db.apiIdempotencyRecord.updateMany({where:{id:idempotencyRecordId,workspaceId,status:"PROCESSING",leaseToken:idempotencyLeaseToken},data:{status:"COMPLETED",responseStatus:200,responseBody}});
  }
  return NextResponse.json({data:{synced:result.workflows.length,hasMore:result.hasMore},request_id:requestId},{headers:{"Cache-Control":"no-store","X-Request-Id":requestId}});
 }catch(e){
  if(idempotencyRecordId&&idempotencyWorkspaceId){try{await releaseApiIdempotencyClaim({recordId:idempotencyRecordId,workspaceId:idempotencyWorkspaceId,leaseToken:idempotencyLeaseToken});}catch{}}
  return internalApiErrorResponse(requestId);
 }
}
