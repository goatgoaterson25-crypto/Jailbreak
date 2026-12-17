import { createHash } from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";
import { handleUpload } from "@vercel/blob/client";
import { getSql } from "@/lib/db";
import { assertSameSiteRequest } from "@/lib/auth/isolation.server";
import { getSessionUser } from "@/lib/auth/verify.server";

const MAX_BYTES = 2 * 1024 * 1024;
const HOUR_MS = 60 * 60 * 1000;
const MAX_UPLOADS_PER_HOUR = 5;

type AvatarPayload = {
  creatorId: string;
  creatorName: string;
};

async function enforceAvatarLimit(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = request.headers.get("x-real-ip")?.trim() || forwarded || "unknown";
  const secret =
    process.env.BLOB_READ_WRITE_TOKEN ||
    process.env.BETTER_AUTH_SECRET ||
    "jailbreak-avatar-rate-limit";
  const ipHash = createHash("sha256").update(`${secret}:${ip}`).digest("hex");
  const sql = await getSql();
  const now = Date.now();

  const result = await sql.query(
    `INSERT INTO jailbreak_avatar_upload_limits (
       ip_hash, window_started_at, upload_count
     )
     VALUES ($1, $2, 1)
     ON CONFLICT (ip_hash) DO UPDATE SET
       window_started_at = CASE
         WHEN jailbreak_avatar_upload_limits.window_started_at <= $2 - $3
         THEN $2
         ELSE jailbreak_avatar_upload_limits.window_started_at
       END,
       upload_count = CASE
         WHEN jailbreak_avatar_upload_limits.window_started_at <= $2 - $3
         THEN 1
         ELSE jailbreak_avatar_upload_limits.upload_count + 1
       END
     RETURNING upload_count AS "uploadCount"`,
    [ipHash, now, HOUR_MS],
  );

  if (Number(result[0]?.uploadCount ?? 0) > MAX_UPLOADS_PER_HOUR) {
    throw new Error("Avatar upload limit reached. Try again in an hour.");
  }
}

export const Route = createFileRoute("/api/avatar-upload")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const creatorId = new URL(request.url).searchParams.get("creatorId")?.trim() ?? "";
          if (!/^[a-zA-Z0-9_-]{1,80}$/.test(creatorId)) {
            return Response.json({ error: "Invalid creator ID" }, { status: 400 });
          }

          const sql = await getSql();
          const rows = await sql.query(
            `SELECT avatar_url AS "avatarUrl"
             FROM jailbreak_profiles
             WHERE creator_id = $1
             LIMIT 1`,
            [creatorId],
          );
          return Response.json({ avatarUrl: rows[0]?.avatarUrl ?? null });
        } catch (error) {
          console.error("[api/avatar-upload] lookup failed", error);
          return Response.json({ error: "Could not load profile photo" }, { status: 500 });
        }
      },

      DELETE: async () => {
        try {
          assertSameSiteRequest();
          const sessionUser = await getSessionUser();
          if (!sessionUser) {
            return Response.json({ error: "Sign in to remove a profile photo" }, { status: 401 });
          }
          const sql = await getSql();
          await sql.query(
            "DELETE FROM jailbreak_profiles WHERE creator_id = $1",
            [sessionUser.id],
          );
          return Response.json({ ok: true });
        } catch (error) {
          const message = error instanceof Error ? error.message : "Could not remove profile photo";
          const status = message.includes("cross-site") ? 403 : 500;
          console.error("[api/avatar-upload] remove failed", message);
          return Response.json({ error: message }, { status });
        }
      },

      POST: async ({ request }) => {
        try {
          const body = await request.json();
          const isUploadCompleted = body?.type === "blob.upload-completed";
          let sessionUser: Awaited<ReturnType<typeof getSessionUser>> = null;

          // Vercel completion callbacks have no browser session; handleUpload verifies
          // their Vercel signature. Token generation remains session-authenticated.
          if (!isUploadCompleted) {
            assertSameSiteRequest();
            sessionUser = await getSessionUser();
            if (!sessionUser) {
              return Response.json(
                { error: "Sign in to save a profile photo" },
                { status: 401 },
              );
            }
          }

          const result = await handleUpload({
            request,
            body,
            onBeforeGenerateToken: async (pathname, clientPayload) => {
              if (!sessionUser) {
                throw new Error("Unauthorized: signed-in creator required");
              }
              if (!clientPayload) throw new Error("Missing upload metadata");

              const data = JSON.parse(clientPayload) as {
                creatorId?: string;
                creatorName?: string;
                byteSize?: number;
              };

              // The authenticated session, not clientPayload, owns this path.
              const creatorId = sessionUser.id;
              const creatorName = typeof data.creatorName === "string"
                ? data.creatorName.trim().slice(0, 40)
                : sessionUser.name?.slice(0, 40) ?? "Jailbreak creator";

              if (
                !creatorName ||
                pathname !== `avatars/${creatorId}` ||
                !Number.isSafeInteger(data.byteSize) ||
                !data.byteSize ||
                data.byteSize > MAX_BYTES
              ) {
                throw new Error("Invalid avatar metadata");
              }

              await enforceAvatarLimit(request);

              const payload: AvatarPayload = { creatorId, creatorName };
              return {
                allowedContentTypes: ["image/jpeg"],
                maximumSizeInBytes: MAX_BYTES,
                validUntil: Date.now() + 10 * 60 * 1000,
                addRandomSuffix: true,
                tokenPayload: JSON.stringify(payload),
              };
            },

            onUploadCompleted: async ({ blob, tokenPayload }) => {
              if (!tokenPayload || !blob.url || blob.contentType !== "image/jpeg") {
                throw new Error("Invalid completed avatar upload");
              }

              const payload = JSON.parse(tokenPayload) as AvatarPayload;
              const sql = await getSql();

              await sql.query(
                `INSERT INTO jailbreak_profiles (
                   creator_id, creator_name, avatar_url, updated_at
                 )
                 VALUES ($1, $2, $3, $4)
                 ON CONFLICT (creator_id) DO UPDATE SET
                   creator_name = EXCLUDED.creator_name,
                   avatar_url = EXCLUDED.avatar_url,
                   updated_at = EXCLUDED.updated_at`,
                [payload.creatorId, payload.creatorName, blob.url, Date.now()],
              );
            },
          });

          return Response.json(result);
        } catch (error) {
          const message = error instanceof Error ? error.message : "Avatar upload failed";
          const status =
            message.includes("Unauthorized") ? 401 :
            message.includes("upload limit reached") ? 429 :
            message.includes("cross-site") ? 403 :
            message.includes("Invalid") || message.includes("Missing") ? 400 :
            500;

          console.error("[api/avatar-upload]", message);
          return Response.json({ error: message }, { status });
        }
      },
    },
  },
});
