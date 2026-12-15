import {
  createHmac,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";

const COOKIE_NAME = "jailbreak_guest";
const GUEST_ID_RE =
  /^guest_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function signingSecret(): string {
  const secret =
    process.env.GUEST_ID_SECRET?.trim() ||
    process.env.BETTER_AUTH_SECRET?.trim() ||
    process.env.BLOB_READ_WRITE_TOKEN?.trim();

  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error("Guest identity signing secret is not configured");
  }
  return secret;
}

function signatureFor(id: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`jailbreak-guest-v1:${id}`)
    .digest("hex");
}

export function signGuestIdentity(id: string, secret: string): string {
  if (!GUEST_ID_RE.test(id)) throw new Error("Invalid guest identity");
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error("Guest identity signing secret must be at least 32 bytes");
  }
  return `${id}.${signatureFor(id, secret)}`;
}

export function verifyGuestIdentityToken(
  token: string,
  secret: string,
): string | null {
  const separator = token.lastIndexOf(".");
  if (separator < 0) return null;

  const id = token.slice(0, separator);
  const supplied = token.slice(separator + 1);

  if (
    !GUEST_ID_RE.test(id) ||
    !/^[0-9a-f]{64}$/i.test(supplied) ||
    !secret ||
    Buffer.byteLength(secret) < 32
  ) return null;

  const expectedBytes = Buffer.from(signatureFor(id, secret), "hex");
  const suppliedBytes = Buffer.from(supplied, "hex");

  if (
    expectedBytes.length !== suppliedBytes.length ||
    !timingSafeEqual(expectedBytes, suppliedBytes)
  ) return null;

  return id;
}

function getCookie(request: Request): string | null {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const entry = part.trim();
    if (entry.startsWith(`${COOKIE_NAME}=`)) {
      try {
        return decodeURIComponent(entry.slice(COOKIE_NAME.length + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function verifyGuestIdentity(request: Request): string | null {
  const token = getCookie(request);
  if (!token) return null;
  return verifyGuestIdentityToken(token, signingSecret());
}

export function createGuestIdentity(): {
  id: string;
  cookie: string;
} {
  const id = `guest_${randomUUID()}`;
  const token = signGuestIdentity(id, signingSecret());
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";

  return {
    id,
    cookie:
      `${COOKIE_NAME}=${encodeURIComponent(token)}` +
      `; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secure}`,
  };
}
