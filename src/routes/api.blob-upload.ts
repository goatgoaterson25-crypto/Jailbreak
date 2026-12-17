import { createFileRoute } from "@tanstack/react-router";
import { handleUpload } from "@vercel/blob/client";
import { getSql } from "@/lib/db";
import { assertSameSiteRequest } from "@/lib/auth/isolation.server";
import { getSessionUser } from "@/lib/auth/verify.server";
import { verifyGuestIdentity } from "@/lib/guest-identity.server";

const MAX_BYTES = 150 * 1024 * 1024;
const DAY_MS = 24 * 60 * 60 * 1000;

type UploadPayload = {
  id: string;
  creatorId: string;
  creatorName: string;
  channel: string;
  createdAt: number;
  expiresAt: number;
  byteSize: number;
};


export const Route = createFileRoute("/api/blob-upload")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await request.json();
          const isUploadCompleted = body?.type === "blob.upload-completed";
          let verifiedCreatorId: string | null = null;

          // Completion callbacks are authenticated by handleUpload's Vercel signature check.
          // Browser token-generation requests still require a verified session or guest cookie.
          if (!isUploadCompleted) {
            assertSameSiteRequest();
            const sessionUser = await getSessionUser();
            const guestId = sessionUser ? null : verifyGuestIdentity(request);
            verifiedCreatorId = sessionUser?.id ?? guestId;

            if (!verifiedCreatorId) {
              return Response.json(
                { error: "Verify your guest identity before uploading" },
                { status: 401 },
              );
            }
          }

          const result = await handleUpload({
            request,
            body,
            onBeforeGenerateToken: async (pathname, clientPayload) => {
              const creatorIdForToken = verifiedCreatorId;
              if (!creatorIdForToken) {
                throw new Error("Unauthorized: verified creator identity required");
              }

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

              // Creator ownership always comes from a verified session or signed guest cookie.
              const creatorId = creatorIdForToken;

              if (data.creatorId !== creatorId) {
                throw new Error("Invalid creator identity");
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
                callbackUrl: new URL(request.url).origin + new URL(request.url).pathname,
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
