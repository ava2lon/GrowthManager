import {createCipheriv, createDecipheriv, randomBytes} from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const TOKEN_VERSION = "v1";

interface TokenPayload {
  workspaceId: string;
  contactId: string;
  listId?: string;
  type: "unsubscribe";
  issuedAt: number;
}

function getTokenKey(): Buffer {
  const key = process.env.EMAIL_TOKEN_ENCRYPTION_KEY;
  if (!key) throw new Error("EMAIL_TOKEN_ENCRYPTION_KEY not configured");
  const keyBuffer = Buffer.from(key, "base64");
  if (keyBuffer.length !== 32) throw new Error("EMAIL_TOKEN_ENCRYPTION_KEY must be 32 bytes");
  return keyBuffer;
}

export function generateUnsubscribeToken(workspaceId: string, contactId: string, listId?: string): string {
  const payload: TokenPayload = {
    workspaceId,
    contactId,
    listId,
    type: "unsubscribe",
    issuedAt: Date.now(),
  };

  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, getTokenKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(payload), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return [
    TOKEN_VERSION,
    iv.toString("base64url"),
    tag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(".");
}

export function verifyUnsubscribeToken(token: string): {workspaceId: string; contactId: string; listId?: string} | null {
  if (typeof token !== "string" || token.length > 5000) return null;

  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== TOKEN_VERSION) return null;

  const [, ivEncoded, tagEncoded, ciphertextEncoded] = parts;

  try {
    const iv = Buffer.from(ivEncoded, "base64url");
    const tag = Buffer.from(tagEncoded, "base64url");
    const ciphertext = Buffer.from(ciphertextEncoded, "base64url");

    if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) return null;

    const decipher = createDecipheriv(ALGORITHM, getTokenKey(), iv);
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    const payload = JSON.parse(plaintext) as TokenPayload;

    if (payload.type !== "unsubscribe") return null;

    return {
      workspaceId: payload.workspaceId,
      contactId: payload.contactId,
      listId: payload.listId,
    };
  } catch {
    return null;
  }
}

export function generateUnsubscribeUrl(baseUrl: string, token: string): string {
  return `${baseUrl}/unsubscribe?token=${encodeURIComponent(token)}`;
}
