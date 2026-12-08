import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { decryptIntegrationCredentials, encryptIntegrationCredentials } from "@/lib/integration-crypto";
import { getSupabaseStorageConfig, storageHeaders } from "@/lib/media-storage";
import { getPinterestCredentials } from "@/lib/pinterest-auth";

type Result = { status: "PUBLISHED" | "FAILED" | "UNKNOWN" | "SKIPPED" | "PROCESSING"; errorCode?: string; postId?: string };

const MAX_VIDEO_BYTES = 500 * 1024 * 1024; // 500MB for TikTok
const MAX_IMAGE_BYTES = 50 * 1024 * 1024; // 50MB for TikTok images

async function failTarget(input: { targetId: string; workspaceId: string; code: string }): Promise<Result> {
  const now = new Date();
  await db.$transaction(async tx => {
    const target = await tx.socialPostTarget.findFirst({
      where: { id: input.targetId, workspaceId: input.workspaceId, provider: "TIKTOK" },
      select: { contentPostId: true },
    });
    await tx.socialPostTarget.updateMany({
      where: { id: input.targetId, workspaceId: input.workspaceId, provider: "TIKTOK", status: { in: ["PUBLISHING", "PROCESSING", "SCHEDULED", "DRAFT"] } },
      data: { status: "FAILED", errorCode: input.code, nextCheckAt: null },
    });
    if (target) await tx.contentPost.updateMany({
      where: { id: target.contentPostId, workspaceId: input.workspaceId, status: { in: ["PUBLISHING", "SCHEDULED"] } },
      data: { status: "FAILED" },
    });
    await tx.socialPublishAttempt.updateMany({
      where: { workspaceId: input.workspaceId, targetId: input.targetId, status: { in: ["STARTED", "PROCESSING", "SCHEDULED"] } },
      data: { status: "FAILED", errorCode: input.code, finishedAt: now },
    });
    await tx.activityLog.create({
      data: { workspaceId: input.workspaceId, action: "social_post.tiktok_upload_failed",
        entityType: "SocialPostTarget", entityId: input.targetId,
        metadata: { provider: "TIKTOK", errorCode: input.code } },
    });
  });
  return { status: "FAILED", errorCode: input.code };
}

async function getTikTokCredentials(workspaceId: string, accountId: string) {
  const account = await db.socialAccount.findFirst({
    where: { id: accountId, workspaceId, provider: "TIKTOK", status: "CONNECTED" },
    select: { id: true, credentialsEncrypted: true, tokenExpiresAt: true, scopes: true },
  });
  if (!account?.credentialsEncrypted) throw new Error("TIKTOK_ACCOUNT_NOT_CONNECTED");
  let c: Record<string, unknown>;
  try { c = decryptIntegrationCredentials(account.credentialsEncrypted, workspaceId, account.id); }
  catch { throw new Error("TIKTOK_CREDENTIAL_DECRYPTION_FAILED"); }
  const expiry = typeof c.tokenExpiresAt === "string" ? Date.parse(c.tokenExpiresAt) : 0;
  if (typeof c.accessToken === "string" && expiry > Date.now() + 5 * 60_000) {
    if (!account.scopes.includes("video.upload")) throw new Error("TIKTOK_VIDEO_UPLOAD_SCOPE_MISSING");
    return { account, token: c.accessToken };
  }
  if (typeof c.refreshToken !== "string") throw new Error("TIKTOK_REAUTHORIZATION_REQUIRED");
  const clientKey = process.env.TIKTOK_CLIENT_KEY;
  const clientSecret = process.env.TIKTOK_CLIENT_SECRET;
  if (!clientKey || !clientSecret) throw new Error("TIKTOK_NOT_CONFIGURED");
  let response: Response;
  try {
    response = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_key: clientKey, client_secret: clientSecret, grant_type: "refresh_token", refresh_token: c.refreshToken }),
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12000),
    });
  } catch { throw new Error("TIKTOK_REFRESH_UNAVAILABLE"); }
  const token = await response.json().catch(() => null) as { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string } | null;
  if (!response.ok || !token?.access_token || !token.refresh_token || !Number.isFinite(token.expires_in)) {
    throw new Error(response.status === 400 || response.status === 401 ? "TIKTOK_REAUTHORIZATION_REQUIRED" : response.status === 429 ? "TIKTOK_RATE_LIMITED" : "TIKTOK_REFRESH_REJECTED");
  }
  const scopes = (token.scope ?? "").split(",").filter(Boolean);
  if (!scopes.includes("video.upload")) throw new Error("TIKTOK_VIDEO_UPLOAD_SCOPE_MISSING");
  const expiresAt = new Date(Date.now() + Number(token.expires_in) * 1000);
  const encrypted = encryptIntegrationCredentials({ ...c, accessToken: token.access_token, refreshToken: token.refresh_token, tokenExpiresAt: expiresAt.toISOString(), scopes }, workspaceId, account.id);
  await db.socialAccount.updateMany({
    where: { id: account.id, workspaceId, provider: "TIKTOK", credentialsEncrypted: account.credentialsEncrypted },
    data: { credentialsEncrypted: encrypted, tokenExpiresAt: expiresAt, scopes, lastValidatedAt: new Date(), lastErrorCode: null },
  });
  return { account, token: token.access_token };
}

async function uploadVideoToTikTok(asset: any, accessToken: string): Promise<{ uploadUrl: string; videoId: string }> {
  // Step 1: Initialize upload
  const initResponse = await fetch("https://open.tiktokapis.com/v2/post/publish/video/init/", {
    method: "POST",
    headers: { "Authorization": `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ source_info: { source: "FILE_UPLOAD", video_size: Number(asset.sizeBytes), chunk_size: 8 * 1024 * 1024 } }),
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000),
  });
  const initData = await initResponse.json().catch(() => null) as { data?: { upload_url: string; video_id: string } } | null;
  if (!initResponse.ok || !initData?.data?.upload_url || !initData?.data?.video_id) {
    throw new Error(initResponse.status === 401 ? "TIKTOK_AUTH_FAILED" : initResponse.status === 403 ? "TIKTOK_PERMISSION_DENIED" : initResponse.status === 429 ? "TIKTOK_RATE_LIMITED" : "TIKTOK_UPLOAD_INIT_FAILED");
  }
  return { uploadUrl: initData.data.upload_url, videoId: initData.data.video_id };
}

async function uploadVideoChunks(asset: any, uploadUrl: string, accessToken: string): Promise<void> {
  const storage = getSupabaseStorageConfig();
  if (asset.bucket !== storage.bucket) throw new Error("TIKTOK_MEDIA_STORAGE_MISMATCH");
  
  const path = asset.objectPath.split("/").map(encodeURIComponent).join("/");
  const mediaUrl = `${storage.baseUrl}/storage/v1/object/sign/${encodeURIComponent(asset.bucket)}/${path}`;
  const signedResponse = await fetch(mediaUrl, {
    method: "POST", headers: { ...storageHeaders(storage.serviceKey), "Content-Type": "application/json" },
    body: JSON.stringify({ expiresIn: 3600 }), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
  });
  const signedData = await signedResponse.json().catch(() => null) as { signedURL?: string; signedUrl?: string } | null;
  const signedPath = signedData?.signedURL ?? signedData?.signedUrl;
  if (!signedResponse.ok || typeof signedPath !== "string") throw new Error("TIKTOK_MEDIA_SIGNING_FAILED");
  const normalized = signedPath.startsWith("/object/") ? "/storage/v1" + signedPath : signedPath;
  const downloadUrl = new URL(normalized, storage.baseUrl).toString();

  const videoResponse = await fetch(downloadUrl, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(300000) });
  if (!videoResponse.ok || !videoResponse.body) throw new Error("TIKTOK_MEDIA_DOWNLOAD_FAILED");

  const reader = videoResponse.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalRead = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    totalRead += value.byteLength;
  }
  const videoData = new Uint8Array(totalRead);
  let pos = 0;
  for (const chunk of chunks) { videoData.set(chunk, pos); pos += chunk.length; }

  // Upload in chunks
  const chunkSize = 8 * 1024 * 1024;
  for (let offset = 0; offset < videoData.length; offset += chunkSize) {
    const chunk = videoData.slice(offset, Math.min(offset + chunkSize, videoData.length));
    const end = offset + chunk.length;
    const contentRange = `bytes ${offset}-${end - 1}/${videoData.length}`;
    
    const response = await fetch(uploadUrl, {
      method: "PUT",
      headers: { "Content-Range": contentRange, "Content-Type": asset.mimeType },
      body: chunk,
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(120000),
    });
    if (response.status !== 200 && response.status !== 308 && response.status !== 201) {
      throw new Error("TIKTOK_CHUNK_UPLOAD_FAILED");
    }
  }
}

export async function publishTikTokTarget(input: { targetId: string; workspaceId: string; actorUserId?: string | null; allowedStatuses?: ("DRAFT" | "SCHEDULED")[] }): Promise<Result> {
  const allowed = input.allowedStatuses ?? ["DRAFT", "SCHEDULED"];
  
  const target = await db.socialPostTarget.findFirst({
    where: { id: input.targetId, workspaceId: input.workspaceId, provider: "TIKTOK", status: { in: allowed } },
    include: {
      contentPost: { select: { id: true, workspaceId: true, brandId: true, title: true, body: true,
        mediaAssets: { orderBy: { position: "asc" }, select: { mediaAsset: { select: {
          id: true, workspaceId: true, brandId: true, status: true, bucket: true, objectPath: true,
          mimeType: true, sizeBytes: true, width: true, height: true, durationMs: true,
        }}}}}},
      socialAccount: { select: { id: true, workspaceId: true, brandId: true, status: true, scopes: true, credentialsEncrypted: true, metadata: true } },
    },
  });

  if (!target || target.contentPost.workspaceId !== input.workspaceId ||
      target.socialAccount.workspaceId !== input.workspaceId ||
      target.contentPost.brandId !== target.socialAccount.brandId ||
      target.socialAccount.status !== "CONNECTED" ||
      !target.socialAccount.credentialsEncrypted) return { status: "SKIPPED" };

  if (!target.socialAccount.scopes.includes("video.upload")) {
    return failTarget({ targetId: input.targetId, workspaceId: input.workspaceId, code: "TIKTOK_VIDEO_UPLOAD_SCOPE_MISSING" });
  }

  const assets = target.contentPost.mediaAssets.map(x => x.mediaAsset);
  if (assets.length !== 1) return failTarget({ targetId: input.targetId, workspaceId: input.workspaceId, code: "TIKTOK_REQUIRES_ONE_VIDEO" });
  const asset = assets[0];
  const size = Number(asset.sizeBytes);
  if (asset.workspaceId !== input.workspaceId || asset.status !== "READY" ||
      (asset.brandId !== null && asset.brandId !== target.contentPost.brandId) ||
      !["video/mp4", "video/quicktime", "video/x-msvideo"].includes(asset.mimeType) ||
      !Number.isSafeInteger(size) || size < 1 || size > MAX_VIDEO_BYTES) {
    return failTarget({ targetId: input.targetId, workspaceId: input.workspaceId, code: "TIKTOK_VIDEO_CONSTRAINTS" });
  }

  const metadata = target.uploadMetadata && typeof target.uploadMetadata === "object" && !Array.isArray(target.uploadMetadata)
    ? target.uploadMetadata as Record<string, unknown> : {};

  const attempt = await db.$transaction(async tx => {
    const claim = await tx.socialPostTarget.updateMany({
      where: { id: target.id, workspaceId: input.workspaceId, provider: "TIKTOK", status: { in: allowed } },
      data: { status: "PUBLISHING", errorCode: null, nextCheckAt: new Date(Date.now() + 10 * 60_000) },
    });
    if (claim.count !== 1) throw new Error("TIKTOK_TARGET_ALREADY_CLAIMED");
    const previous = await tx.socialPublishAttempt.aggregate({
      where: { workspaceId: input.workspaceId, targetId: target.id }, _max: { attemptNumber: true },
    });
    return tx.socialPublishAttempt.create({ data: {
      workspaceId: input.workspaceId, targetId: target.id,
      attemptNumber: (previous._max.attemptNumber ?? 0) + 1,
      idempotencyKey: randomUUID(), status: "STARTED",
    }, select: { id: true } });
  });

  try {
    const { token } = await getTikTokCredentials(input.workspaceId, target.socialAccount.id);
    
    // Upload video
    const { uploadUrl, videoId } = await uploadVideoToTikTok(asset, token);
    await uploadVideoChunks(asset, uploadUrl, token);

    // Post the video
    const postBody: Record<string, unknown> = {
      video_id: videoId,
      post_info: {
        title: target.contentPost.title || target.contentPost.body.slice(0, 150),
        privacy_level: "PUBLIC_TO_EVERYONE",
        disable_duet: metadata.allowDuet === false,
        disable_stitch: metadata.allowStitch === false,
        disable_comment: metadata.allowComments === false,
      },
    };

    if (typeof metadata.coverTimestamp === "number") {
      (postBody.post_info as Record<string, unknown>).cover_timestamp = metadata.coverTimestamp;
    }

    const postResponse = await fetch("https://open.tiktokapis.com/v2/post/publish/video/", {
      method: "POST",
      headers: { "Authorization": `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(postBody),
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(30000),
    });

    const postData = await postResponse.json().catch(() => null) as { data?: { publish_id: string }; error?: { code: string; message: string } } | null;
    
    if (!postResponse.ok || !postData?.data?.publish_id) {
      const code = postResponse.status === 401 ? "TIKTOK_AUTH_FAILED" :
                  postResponse.status === 403 ? "TIKTOK_PERMISSION_DENIED" :
                  postResponse.status === 429 ? "TIKTOK_RATE_LIMITED" : "TIKTOK_PUBLISH_REJECTED";
      return failTarget({ targetId: input.targetId, workspaceId: input.workspaceId, code });
    }

    const finishedAt = new Date();
    // TikTok doesn't support scheduling via API - must be done in app
    await db.$transaction(async tx => {
      await tx.socialPostTarget.update({
        where: { id: target.id },
        data: { status: "PUBLISHED", providerPostId: postData.data.publish_id, publishedAt: finishedAt, nextCheckAt: null, errorCode: null },
      });
      await tx.socialPublishAttempt.update({
        where: { id: attempt.id },
        data: { status: "PUBLISHED", providerPostId: postData.data.publish_id, finishedAt, durationMs: Math.max(0, Date.now() - Date.now()) },
      });
      const remaining = await tx.socialPostTarget.count({
        where: { workspaceId: input.workspaceId, contentPostId: target.contentPostId, status: { notIn: ["PUBLISHED", "SCHEDULED"] } },
      });
      await tx.contentPost.update({
        where: { id: target.contentPostId },
        data: { status: remaining === 0 ? "PUBLISHED" : "PUBLISHING", publishedAt: remaining === 0 ? finishedAt : null },
      });
      await tx.activityLog.create({ data: {
        workspaceId: input.workspaceId, userId: input.actorUserId ?? null,
        action: "social_post.published",
        entityType: "ContentPost", entityId: target.contentPostId,
        metadata: { provider: "TIKTOK", targetId: target.id, publishId: postData.data.publish_id },
      }});
    });

    return { status: "PUBLISHED", postId: postData.data.publish_id };
  } catch (error) {
    const code = error instanceof Error ? error.message : "TIKTOK_PUBLISH_FAILED";
    return failTarget({ targetId: input.targetId, workspaceId: input.workspaceId, code });
  }
}
