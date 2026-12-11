import "server-only";
import {Prisma} from "@prisma/client";

export class SocialDraftCreateError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409) {
    super(message);
    this.name = "SocialDraftCreateError";
  }
}

function readMetadata(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

export async function createLinkedInDraftInTransaction(
  tx: Prisma.TransactionClient,
  input: {workspaceId: string; actorUserId: string | null; accountIds: string[]; body: string},
) {
  if (input.accountIds.length < 1 || input.accountIds.length > 10 ||
      new Set(input.accountIds).size !== input.accountIds.length ||
      input.accountIds.some((id) => !id || id.length > 128)) {
    throw new SocialDraftCreateError("Select 1–10 distinct LinkedIn accounts.", 400);
  }
  const body = input.body.trim();
  if (!body || body.length > 3000) {
    throw new SocialDraftCreateError("LinkedIn post text must contain 1–3,000 characters.", 400);
  }

  const accounts = await tx.socialAccount.findMany({
    where: {
      id: {in: input.accountIds},
      workspaceId: input.workspaceId,
      provider: "LINKEDIN",
      status: "CONNECTED",
    },
    select: {id: true, brandId: true, scopes: true, metadata: true},
  });
  if (accounts.length !== input.accountIds.length) {
    throw new SocialDraftCreateError("One or more LinkedIn accounts are unavailable in this workspace.", 404);
  }
  if (new Set(accounts.map((account) => account.brandId)).size !== 1) {
    throw new SocialDraftCreateError("All selected LinkedIn accounts must belong to the same brand.", 400);
  }

  for (const account of accounts) {
    const metadata = readMetadata(account.metadata);
    const accountType = metadata.accountType;
    const requiredScope = accountType === "ORGANIZATION" ? "w_organization_social" : "w_member_social";
    if (!["MEMBER", "ORGANIZATION"].includes(String(accountType)) || !account.scopes.includes(requiredScope)) {
      throw new SocialDraftCreateError("Every LinkedIn account must have its matching publishing permission.", 400);
    }
    if (accountType === "ORGANIZATION" &&
        !["ADMINISTRATOR", "DIRECT_SPONSORED_CONTENT_POSTER", "CONTENT_ADMIN", "CONTENT_ADMINISTRATOR"].includes(String(metadata.organizationRole))) {
      throw new SocialDraftCreateError("A LinkedIn organization account is missing an eligible Page role.", 400);
    }
  }

  const brand = await tx.brand.findFirst({
    where: {id: accounts[0].brandId, workspaceId: input.workspaceId, status: "ACTIVE"},
    select: {id: true},
  });
  if (!brand) throw new SocialDraftCreateError("The selected LinkedIn accounts are not assigned to an active brand.", 409);

  const post = await tx.contentPost.create({
    data: {workspaceId: input.workspaceId, brandId: brand.id, body, status: "DRAFT"},
    select: {id: true, brandId: true, body: true, status: true, createdAt: true},
  });
  await tx.socialPostTarget.createMany({
    data: accounts.map((account) => ({
      workspaceId: input.workspaceId,
      contentPostId: post.id,
      socialAccountId: account.id,
      provider: "LINKEDIN",
      status: "DRAFT",
    })),
  });
  await tx.activityLog.create({
    data: {
      workspaceId: input.workspaceId,
      userId: input.actorUserId,
      action: "social_post.draft_created",
      entityType: "ContentPost",
      entityId: post.id,
      metadata: {
        provider: "LINKEDIN",
        targetCount: accounts.length,
        accountIds: accounts.map((account) => account.id),
        mediaCount: 0,
        source: input.actorUserId ? "dashboard" : "api_key",
      },
    },
  });
  return {...post, provider: "LINKEDIN", targetCount: accounts.length};
}
