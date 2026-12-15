import { createHash } from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";
import { handleUpload } from "@vercel/blob/client";
import { getSql } from "@/lib/db";
import { assertSameSiteRequest } from "@/lib/auth/isolation.server";
import { getSessionUser } from "@/lib/auth/verify.server";
import { verifyGuestIdentity } from "@/lib/guest-identity.server";

const MAX_BYTES = 150 * 1024 * 1024;
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const MAX_UPLOADS_PER_HOUR = 10;

type UploadPayload = {
  id: string;
  creatorId: string;
  creatorName: string;
  channel: string;
  createdAt: number;
  expiresAt: number;
  byteSize: number;
};

async function enforceGuestUploadLimit(request: Request) {
  const forwarded = request.headers
    .get("x-forwarded-for")
    ?.split(",")[0]
    ?.trim();

  const ip = request.headers.get("x-real-ip")?.trim() || forwarded || "unknown";

  // Store only a keyed hash, never the raw IP address.
  const secret =
    process.env.BLOB_READ_WRITE_TOKEN ||
    process.env.BETTER_AUTH_SECRET ||
    "jailbreak-upload-rate-limit";

  const ipHash = createHash("sha256")
    .update(`${secret}:${ip}`)
    .digest("hex");

  const sql = await getSql();
  const now = Date.now();

  await sql.query(
    `DELETE FROM jailbreak_upload_limits
     WHERE window_started_at < $1`,
    [now - 24 * HOUR_MS],
  );

  const result = await sql.query(
    `INSERT INTO jailbreak_upload_limits (
       ip_hash, window_started_at, upload_count
     )
     VALUES ($1, $2, 1)
     ON CONFLICT (ip_hash) DO UPDATE SET
       window_started_at = CASE
         WHEN jailbreak_upload_limits.window_started_at <= $2 - $3
         THEN $2
         ELSE jailbreak_upload_limits.window_started_at
       END,
       upload_count = CASE
         WHEN jailbreak_upload_limits.window_started_at <= $2 - $3
         THEN 1
         ELSE jailbreak_upload_limits.upload_count + 1
       END
     RETURNING upload_count AS "uploadCount"`,
    [ipHash, now, HOUR_MS],
  );

  if (Number(result[0]?.uploadCount ?? 0) > MAX_UPLOADS_PER_HOUR) {
    throw new Error("Upload limit reached. Try again in an hour.");
  }
}

export const Route = createFileRoute("/api/blob-upload")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          assertSameSiteRequest();
          const sessionUser = await getSessionUser();
          // A public guest ID is not proof of ownership: require its signed cookie.
          const verifiedGuestId = sessionUser ? null : verifyGuestIdentity(request);

          const body = await request.json();

          const result = await handleUpload({
            request,
            body,
            onBeforeGenerateToken: async (pathname, clientPayload) => {
              if (!clientPayload) {
                throw new Error("Missing upload metadata");
              }

              const data = JSON.parse(clientPayload) as {
                id?: string;
                creatorId?: string;
                creatorName?: string;
                channel?: string;
                byteSize?: number;
              };

              if (
                !data.id ||
                !/^[0-9a-f-]{36}$/i.test(data.id) ||
                pathname !== `clips/${data.id}`
              ) {
                throw new Error("Invalid upload path");
              }

              // This is a guest profile ID, not an authenticated account ID.
              const suppliedCreatorId =
                typeof data.creatorId === "string" ? data.creatorId.trim() : "";
              // Authenticated uploads can never choose another account's ID.
              // Anonymous uploads keep their local guest identity.
              const creatorId = sessionUser?.id ?? suppliedCreatorId;

              if (
                !sessionUser &&
                (!verifiedGuestId || suppliedCreatorId !== verifiedGuestId)
              ) {
                throw new Error("Unauthorized: guest identity proof is missing or invalid");
              }

              const creatorName =
                typeof data.creatorName === "string"
                  ? data.creatorName.trim().slice(0, 40)
                  : "";

              const channel =
                typeof data.channel === "string"
                  ? data.channel.trim().slice(0, 40)
                  : "";

              if (
                !/^[a-zA-Z0-9_-]{1,80}$/.test(creatorId) ||
                !creatorName ||
                !channel ||
                !Number.isSafeInteger(data.byteSize) ||
                !data.byteSize ||
                data.byteSize > MAX_BYTES
              ) {
                throw new Error("Invalid creator metadata");
              }

              if (!sessionUser) {
                await enforceGuestUploadLimit(request);
              }

              const createdAt = Date.now();

              const payload: UploadPayload = {
                id: data.id,
                creatorId,
                creatorName,
                channel,
                createdAt,
                expiresAt: createdAt + DAY_MS,
                byteSize: data.byteSize,
              };

              return {
                allowedContentTypes: ["video/*"],
                maximumSizeInBytes: MAX_BYTES,
                validUntil: Date.now() + 10 * 60 * 1000,
                addRandomSuffix: false,
                ttlDays: 1,
                tokenPayload: JSON.stringify(payload),
              };
            },

            onUploadCompleted: async ({ blob, tokenPayload }) => {
              if (!tokenPayload) {
                throw new Error("Missing signed upload payload");
              }

              const payload = JSON.parse(tokenPayload) as UploadPayload;

              if (
                !payload.id ||
                !payload.creatorId ||
                !payload.createdAt ||
                !payload.expiresAt ||
                !blob.url ||
                !blob.contentType?.startsWith("video/")
              ) {
                throw new Error("Invalid completed upload");
              }

              const sql = await getSql();

              await sql.query(
                `INSERT INTO jailbreak_clips (
                  id, creator_id, creator_name, channel,
                  created_at, expires_at, video_url,
                  content_type, byte_size
                )
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
                ON CONFLICT (id) DO NOTHING`,
                [
                  payload.id,
                  payload.creatorId,
                  payload.creatorName,
                  payload.channel,
                  payload.createdAt,
                  payload.expiresAt,
                  blob.url,
                  blob.contentType,
                  payload.byteSize,
                ],
              );
            },
          });

          return Response.json(result);
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "Upload failed";

          const status =
            message.includes("Unauthorized") ? 401 :
            message.includes("Upload limit reached") ? 429 :
            message.includes("cross-site") ? 403 :
            message.includes("Invalid") || message.includes("Missing") ? 400 :
            500;

          console.error("[api/blob-upload]", message);

          return Response.json({ error: message }, { status });
        }
      },
    },
  },
});
