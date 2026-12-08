import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { decryptIntegrationCredentials, encryptIntegrationCredentials } from "@/lib/integration-crypto";
import { getSupabaseStorageConfig, storageHeaders } from "@/lib/media-storage";
import { getFreshYouTubeCredentials } from "@/lib/youtube-auth";
import { isYouTubeRetryableTransportError, parseYouTubeCommittedOffset, validateYouTubeMetadata, validateYouTubeSessionUrl } from "@/lib/youtube-upload-utils";

type Result = { status: "PUBLISHED" | "FAILED" | "UNKNOWN" | "SKIPPED" | "PROCESSING" | "SCHEDULED"; errorCode?: string; videoId?: string };

const MAX_VIDEO_BYTES = 128 * 1024 * 1024; // 128MB for YouTube
const CHUNK_BYTES = 8 * 1024 * 1024; // Google requires non-final chunks to be multiples of 256 KiB

async function failTarget(input: { targetId: string; workspaceId: string; code: string }): Promise<Result> {
  const now = new Date();
  await db.$transaction(async tx => {
    const target = await tx.socialPostTarget.findFirst({
      where: { id: input.targetId, workspaceId: input.workspaceId, provider: "YOUTUBE" },
      select: { contentPostId: true },
    });
    await tx.socialPostTarget.updateMany({
      where: { id: input.targetId, workspaceId: input.workspaceId, provider: "YOUTUBE", status: { in: ["PUBLISHING", "PROCESSING", "SCHEDULED", "DRAFT"] } },
      data: { status: "FAILED", errorCode: input.code, nextCheckAt: null, uploadSessionEncrypted: null },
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
      data: { workspaceId: input.workspaceId, action: "social_post.youtube_upload_failed",
        entityType: "SocialPostTarget", entityId: input.targetId,
        metadata: { provider: "YOUTUBE", errorCode: input.code } },
    });
  });
  return { status: "FAILED", errorCode: input.code };
}

async function claimTarget(input: { targetId: string; workspaceId: string; allowedStatuses: ("DRAFT" | "SCHEDULED")[]; leaseMinutes: number }) {
  const now = new Date();
  const leaseUntil = new Date(now.getTime() + input.leaseMinutes * 60_000);
  const target = await db.socialPostTarget.findFirst({
    where: { id: input.targetId, workspaceId: input.workspaceId, provider: "YOUTUBE", status: { in: input.allowedStatuses } },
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
      !target.socialAccount.credentialsEncrypted) throw new Error("YOUTUBE_TARGET_NOT_READY");
  if (!target.socialAccount.scopes.includes("https://www.googleapis.com/auth/youtube.upload")) {
    throw new Error("YOUTUBE_UPLOAD_SCOPE_MISSING");
  }
  const assets = target.contentPost.mediaAssets.map(x => x.mediaAsset);
  if (assets.length !== 1) throw new Error("YOUTUBE_REQUIRES_ONE_VIDEO");
  const asset = assets[0];
  const size = Number(asset.sizeBytes);
  if (asset.workspaceId !== input.workspaceId || asset.status !== "READY" ||
      (asset.brandId !== null && asset.brandId !== target.contentPost.brandId) ||
      !["video/mp4", "video/quicktime", "video/x-msvideo", "video/x-flv"].includes(asset.mimeType) ||
      !Number.isSafeInteger(size) || size < 1 || size > MAX_VIDEO_BYTES) {
    throw new Error("YOUTUBE_VIDEO_CONSTRAINTS");
  }
  const metadata = validateYouTubeMetadata(target.uploadMetadata, target.contentPost.title || target.contentPost.body.slice(0, 100));
  const attempt = await db.$transaction(async tx => {
    const claim = await tx.socialPostTarget.updateMany({
      where: { id: target.id, workspaceId: input.workspaceId, provider: "YOUTUBE", status: { in: input.allowedStatuses } },
      data: { status: "PUBLISHING", errorCode: null, uploadTotalBytes: BigInt(size), uploadOffset: 0n,
        nextCheckAt: leaseUntil, uploadSessionEncrypted: null },
    });
    if (claim.count !== 1) throw new Error("YOUTUBE_TARGET_ALREADY_CLAIMED");
    const previous = await tx.socialPublishAttempt.aggregate({
      where: { workspaceId: input.workspaceId, targetId: target.id }, _max: { attemptNumber: true },
    });
    return tx.socialPublishAttempt.create({ data: {
      workspaceId: input.workspaceId, targetId: target.id,
      attemptNumber: (previous._max.attemptNumber ?? 0) + 1,
      idempotencyKey: randomUUID(), status: "STARTED",
    }, select: { id: true } });
  });
  return { target, attempt, metadata, leaseUntil, asset, size };
}

export async function publishYouTubeTarget(input: { targetId: string; workspaceId: string; actorUserId?: string | null; allowedStatuses?: ("DRAFT" | "SCHEDULED")[] }): Promise<Result> {
  const allowed = input.allowedStatuses ?? ["DRAFT", "SCHEDULED"];
  try {
    const { target, attempt, metadata, leaseUntil, asset, size } = await claimTarget({ targetId: input.targetId, workspaceId: input.workspaceId, allowedStatuses: allowed, leaseMinutes: 5 });
    
    const { accessToken } = await getFreshYouTubeCredentials({
      workspaceId: input.workspaceId, accountId: target.socialAccount.id,
    });

    // Step 1: Initiate resumable upload
    const initiateUrl = "https://www.googleapis.com/upload/youtube/v3/videos?part=snippet,status&uploadType=resumable";
    const videoMetadata = {
      snippet: {
        title: metadata.title,
        description: metadata.description,
        tags: metadata.tags,
        categoryId: metadata.categoryId || "22",
        defaultLanguage: metadata.defaultLanguage,
        defaultAudioLanguage: metadata.defaultAudioLanguage,
      },
      status: {
        privacyStatus: metadata.privacyStatus || "private",
        embeddable: metadata.embeddable ?? true,
        license: metadata.license || "youtube",
        publicStatsViewable: metadata.publicStatsViewable ?? true,
        madeForKids: metadata.madeForKids ?? false,
        publishAt: metadata.publishAt ? new Date(metadata.publishAt as string).toISOString() : undefined,
      },
    };

    const initiateResponse = await fetch(initiateUrl, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": asset.mimeType,
        "X-Upload-Content-Length": String(size),
      },
      body: JSON.stringify(videoMetadata),
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(30000),
    });

    if (!initiateResponse.ok || initiateResponse.status !== 200) {
      const errorText = await initiateResponse.text().catch(() => "");
      if (initiateResponse.status === 401) return failTarget({ targetId: input.targetId, workspaceId: input.workspaceId, code: "YOUTUBE_AUTH_FAILED" });
      if (initiateResponse.status === 403) return failTarget({ targetId: input.targetId, workspaceId: input.workspaceId, code: "YOUTUBE_PERMISSION_DENIED" });
      if (initiateResponse.status === 429) return failTarget({ targetId: input.targetId, workspaceId: input.workspaceId, code: "YOUTUBE_RATE_LIMITED" });
      return failTarget({ targetId: input.targetId, workspaceId: input.workspaceId, code: "YOUTUBE_UPLOAD_INIT_FAILED" });
    }

    const sessionUrl = initiateResponse.headers.get("location");
    if (!sessionUrl || !validateYouTubeSessionUrl(sessionUrl)) {
      return failTarget({ targetId: input.targetId, workspaceId: input.workspaceId, code: "YOUTUBE_UPLOAD_SESSION_INVALID" });
    }

    // Encrypt and store session URL
    const encryptedSession = encryptIntegrationCredentials({ sessionUrl }, input.workspaceId, target.socialAccount.id);
    await db.socialPostTarget.update({
      where: { id: target.id },
      data: { uploadSessionEncrypted: encryptedSession, uploadOffset: 0n, nextCheckAt: new Date(Date.now() + 5 * 60_000) },
    });

    // Upload video in chunks
    const storage = getSupabaseStorageConfig();
    if (asset.bucket !== storage.bucket) return failTarget({ targetId: input.targetId, workspaceId: input.workspaceId, code: "YOUTUBE_MEDIA_STORAGE_MISMATCH" });
    
    const path = asset.objectPath.split("/").map(encodeURIComponent).join("/");
    const mediaUrl = `${storage.baseUrl}/storage/v1/object/sign/${encodeURIComponent(asset.bucket)}/${path}`;
    const signedResponse = await fetch(mediaUrl, {
      method: "POST", headers: { ...storageHeaders(storage.serviceKey), "Content-Type": "application/json" },
      body: JSON.stringify({ expiresIn: 3600 }), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
    });
    const signedData = await signedResponse.json().catch(() => null) as { signedURL?: string; signedUrl?: string } | null;
    const signedPath = signedData?.signedURL ?? signedData?.signedUrl;
    if (!signedResponse.ok || typeof signedPath !== "string") return failTarget({ targetId: input.targetId, workspaceId: input.workspaceId, code: "YOUTUBE_MEDIA_SIGNING_FAILED" });
    const normalized = signedPath.startsWith("/object/") ? "/storage/v1" + signedPath : signedPath;
    const downloadUrl = new URL(normalized, storage.baseUrl).toString();

    // Download video and upload to YouTube in chunks
    const videoResponse = await fetch(downloadUrl, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(300000) });
    if (!videoResponse.ok || !videoResponse.body) return failTarget({ targetId: input.targetId, workspaceId: input.workspaceId, code: "YOUTUBE_MEDIA_DOWNLOAD_FAILED" });

    let offset = 0;
    const reader = videoResponse.body.getReader();
    let videoId: string | null = null;
    let finished = false;

    while (!finished && offset < size) {
      const chunkSize = Math.min(CHUNK_BYTES, size - offset);
      const chunks: Uint8Array[] = [];
      let totalRead = 0;
      
      while (totalRead < chunkSize) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        totalRead += value.byteLength;
      }
      
      if (totalRead === 0) break;
      
      const chunkData = new Uint8Array(totalRead);
      let pos = 0;
      for (const chunk of chunks) {
        chunkData.set(chunk, pos);
        pos += chunk.length;
      }

      const end = offset + chunkSize - 1;
      const contentRange = `bytes ${offset}-${end}/${size}`;
      
      const uploadResponse = await fetch(sessionUrl, {
        method: "PUT",
        headers: {
          "Content-Range": contentRange,
          "Content-Type": asset.mimeType,
          "Content-Length": String(chunkSize),
        },
        body: chunkData,
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(120000),
      });

      if (uploadResponse.status === 200 || uploadResponse.status === 201) {
        const completed = await uploadResponse.json().catch(() => null) as { id?: string } | null;
        if (!completed?.id) return failTarget({ targetId: input.targetId, workspaceId: input.workspaceId, code: "YOUTUBE_UPLOAD_COMPLETION_UNCERTAIN" });
        videoId = completed.id;
        finished = true;
      } else if (uploadResponse.status === 308) {
        const committedRange = uploadResponse.headers.get("range");
        const committedOffset = parseYouTubeCommittedOffset(committedRange, size);
        if (committedOffset < offset) return failTarget({ targetId: input.targetId, workspaceId: input.workspaceId, code: "YOUTUBE_UPLOAD_RANGE_INVALID" });
        offset = committedOffset;
        await db.socialPostTarget.update({
          where: { id: target.id, workspaceId: input.workspaceId, status: "PUBLISHING" },
          data: { uploadOffset: BigInt(offset), nextCheckAt: new Date(Date.now() + 5 * 60_000) },
        });
      } else if (uploadResponse.status >= 500 || uploadResponse.status === 429) {
        // Retry later
        await db.socialPostTarget.update({
          where: { id: target.id, workspaceId: input.workspaceId, provider: "YOUTUBE", status: { in: ["PUBLISHING", "PROCESSING", "SCHEDULED"] } },
          data: { nextCheckAt: new Date(Date.now() + 5 * 60_000) },
        });
        return { status: "PROCESSING" };
      } else {
        return failTarget({ targetId: input.targetId, workspaceId: input.workspaceId, code: "YOUTUBE_CHUNK_UPLOAD_FAILED" });
      }
    }

    if (!videoId) {
      return { status: "PROCESSING" };
    }

    // Check if scheduled
    const rawMetadata = target.uploadMetadata && typeof target.uploadMetadata === "object" && !Array.isArray(target.uploadMetadata)
      ? target.uploadMetadata as Record<string, unknown> : {};
    const scheduledAt = typeof rawMetadata.publishAt === "string" ? new Date(rawMetadata.publishAt) : null;
    const isScheduled = !!scheduledAt && Number.isFinite(scheduledAt.getTime()) && scheduledAt.getTime() > new Date().getTime();
    const targetStatus = isScheduled ? "SCHEDULED" : "PUBLISHED";

    const finishedAt = new Date();
    await db.$transaction(async tx => {
      await tx.socialPostTarget.update({
        where: { id: target.id },
        data: { status: targetStatus, providerPostId: videoId, publishedAt: isScheduled ? null : finishedAt, nextCheckAt: isScheduled ? scheduledAt : null, errorCode: null, uploadSessionEncrypted: null, uploadOffset: BigInt(size) },
      });
      await tx.socialPublishAttempt.update({
        where: { id: attempt.id },
        data: { status: targetStatus, providerPostId: videoId, finishedAt, durationMs: Math.max(0, Date.now() - Date.now()) },
      });
      const remaining = await tx.socialPostTarget.count({
        where: { workspaceId: input.workspaceId, contentPostId: target.contentPostId, status: { notIn: ["PUBLISHED", "SCHEDULED"] } },
      });
      await tx.contentPost.update({
        where: { id: target.contentPostId },
        data: isScheduled ? { status: "SCHEDULED", scheduledAt } : { status: "PUBLISHED", publishedAt: finishedAt },
      });
      await tx.activityLog.create({ data: {
        workspaceId: input.workspaceId, userId: input.actorUserId ?? null,
        action: isScheduled ? "social_post.youtube_scheduled" : "social_post.youtube_published",
        entityType: "ContentPost", entityId: target.contentPostId,
        metadata: { provider: "YOUTUBE", targetId: target.id, videoId, ...(isScheduled ? { publishAt: scheduledAt!.toISOString() } : {}) },
      }});
    });

    return { status: targetStatus, videoId };
  } catch (error) {
    const code = error instanceof Error ? error.message : "YOUTUBE_UPLOAD_FAILED";
    if (["YOUTUBE_REFRESH_UNAVAILABLE", "YOUTUBE_PROVIDER_UNAVAILABLE", "YOUTUBE_UPLOAD_COMPLETION_UNCERTAIN", "YOUTUBE_VIDEO_STATUS_UNKNOWN"].includes(code) ||
        isYouTubeRetryableTransportError(error)) {
      await db.socialPostTarget.updateMany({
        where: { id: input.targetId, workspaceId: input.workspaceId, provider: "YOUTUBE", status: { in: ["PUBLISHING", "PROCESSING", "SCHEDULED"] } },
        data: { nextCheckAt: new Date(Date.now() + 5 * 60_000) },
      });
      return { status: "PROCESSING" };
    }
    return failTarget({ targetId: input.targetId, workspaceId: input.workspaceId, code });
  }
}
