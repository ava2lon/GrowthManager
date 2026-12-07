import {NextResponse} from "next/server";
import {db} from "@/lib/db";
import {apiErrorResponse,createRequestId,internalApiErrorResponse} from "@/lib/api-response";
import {getWebsiteWorkspaceContext} from "@/lib/websites/access";
import {authenticateApiKey} from "@/lib/api-key-auth";
import {claimApiIdempotency,releaseApiIdempotencyClaim} from "@/lib/api-idempotency";
import {formFieldCreateSchema,formFieldPatchSchema} from "@/lib/crm/validation";
import {hasMinimumWorkspaceRole} from "@/lib/workspace-access";
import {Prisma} from "@prisma/client";
export const runtime="nodejs";
export const dynamic="force-dynamic";

const IDEMPOTENCY_KEY_PATTERN=/^[A-Za-z0-9._:-]{8,128}$/;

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
  const form=await db.cRMForm.findFirst({where:{id:formId,workspaceId}});
  if(!form)return apiErrorResponse("NOT_FOUND","Form not found.",404,requestId);
  const fields=await db.cRMFormField.findMany({where:{formId},orderBy:{order:"asc"}});
  return NextResponse.json({data:fields,request_id:requestId},{headers:{"Cache-Control":"no-store","X-Request-Id":requestId}});
 }catch{return internalApiErrorResponse(requestId);}
}

export async function POST(request:Request,{params}:{params:Promise<{formId:string}>}){
 const requestId=createRequestId();
 let idempotencyRecordId:string|null=null;
 let idempotencyLeaseToken:string|null=null;
 let idempotencyWorkspaceId:string|null=null;
 try{
  const {formId}=await params;
  const bearer=request.headers.get("authorization")?.startsWith("Bearer ")??false;
  let workspaceId:string;
  let userId:string|null=null;
  if(bearer){
   const auth=await authenticateApiKey(request,"crm:write");
   if(!auth.context)return auth.response;
   workspaceId=auth.context.workspaceId;
  }else{
   const context=await getCrmWorkspaceContext();
   if(!context)return apiErrorResponse("UNAUTHENTICATED","Authentication required.",401,requestId);
   if(!hasMinimumWorkspaceRole(context.membership.role,"ADMIN"))return apiErrorResponse("FORBIDDEN","Workspace administrator access is required.",403,requestId);
   workspaceId=context.workspace.id;userId=context.userId;
  }
  const form=await db.cRMForm.findFirst({where:{id:formId,workspaceId}});
  if(!form)return apiErrorResponse("NOT_FOUND","Form not found.",404,requestId);
  let parsedBody:unknown;
  try{parsedBody=await request.json();}catch{return apiErrorResponse("VALIDATION_ERROR","A valid JSON request body is required.",400,requestId);}
  const parsed=formFieldCreateSchema.safeParse(parsedBody);
  if(!parsed.success)return apiErrorResponse("VALIDATION_ERROR","Invalid field details.",400,requestId);
  if(bearer){
   const idempotencyKey=request.headers.get("idempotency-key");
   if(!idempotencyKey||!IDEMPOTENCY_KEY_PATTERN.test(idempotencyKey))return apiErrorResponse("VALIDATION_ERROR","A valid Idempotency-Key header (8–128 allowed characters) is required for API-key mutation requests.",400,requestId);
   const claim=await claimApiIdempotency({workspaceId,idempotencyKey,method:"POST",route:`/api/v1/crm/forms/${formId}/fields`,requestBody:JSON.stringify(parsedBody)});
   if(claim.kind==="CONFLICT")return apiErrorResponse("CONFLICT","Idempotency key was already used with a different request.",409,requestId);
   if(claim.kind==="IN_PROGRESS")return apiErrorResponse("CONFLICT","A request with this idempotency key is still processing.",409,requestId);
   if(claim.kind==="REPLAY")return NextResponse.json(claim.body,{status:claim.statusCode,headers:{"Cache-Control":"no-store","Idempotency-Replayed":"true"}});
   idempotencyRecordId=claim.recordId;
   idempotencyLeaseToken=claim.leaseToken;
   idempotencyWorkspaceId=workspaceId;
  }
  const field=await db.$transaction(async tx=>{
   const created=await tx.cRMFormField.create({data:{formId,...parsed.data} as unknown as Prisma.CRMFormFieldCreateInput});
   await tx.activityLog.create({data:{workspaceId,userId,action:"form_field.created",entityType:"CRMFormField",entityId:created.id,metadata:{formId,source:bearer?"api_key":"session"}}});
   if(idempotencyRecordId){
    const responseBody={data:{...created,createdAt:created.createdAt.toISOString()},request_id:requestId};
    const completed=await tx.apiIdempotencyRecord.updateMany({where:{id:idempotencyRecordId,workspaceId,status:"PROCESSING",leaseToken:idempotencyLeaseToken},data:{status:"COMPLETED",responseStatus:201,responseBody}});
    if(completed.count!==1)throw new Error("Idempotency claim was lost before commit.");
   }
   return created;
  });
  return NextResponse.json({data:field,request_id:requestId},{status:201,headers:{"Cache-Control":"no-store","X-Request-Id":requestId}});
 }catch(e){
  if(idempotencyRecordId&&idempotencyWorkspaceId){
   try{
    await releaseApiIdempotencyClaim({recordId:idempotencyRecordId,workspaceId:idempotencyWorkspaceId,leaseToken:idempotencyLeaseToken});
   }catch{
    // Preserve the original request failure; the processing lease remains the recovery boundary.
   }
  }
  if(typeof e==="object"&&e!==null&&"code" in e&&e.code==="P2002")return apiErrorResponse("CONFLICT","A field with this name already exists in the form.",409,requestId);
  return internalApiErrorResponse(requestId);
 }
}
