import { createFileRoute } from "@tanstack/react-router";
import { getSql } from "@/lib/db";
import { assertSameSiteRequest } from "@/lib/auth/isolation.server";
import { getSessionUser } from "@/lib/auth/verify.server";
import { verifyGuestIdentity } from "@/lib/guest-identity.server";

const PRIVATE_HEADERS = { "Cache-Control": "private, no-store" };

function jsonError(error: string, status: number) {
  return Response.json({ error }, { status, headers: PRIVATE_HEADERS });
}

export const Route = createFileRoute("/api/clips")({
  server: {
    handlers: {
      GET: async () => {
        try {
          const sql = await getSql();
          const now = Date.now();

          const clips = await sql.query(
            `SELECT
              jailbreak_clips.id AS id,
              jailbreak_clips.creator_id AS "creatorId",
              COALESCE(
                NULLIF(user_profiles.display_name, ''),
                NULLIF(jailbreak_clips.creator_name, ''),
                'Jailbreak creator'
              ) AS "creatorName",
              user_profiles.name_drop AS "nameDrop",
              user_profiles.name_style AS "nameStyle",
              user_profiles.name_effect AS "nameEffect",
              jailbreak_clips.channel AS channel,
              jailbreak_clips.created_at AS "createdAt",
              jailbreak_clips.expires_at AS "expiresAt",
              jailbreak_clips.hearts AS hearts,
              COALESCE(creator_totals.total_hearts, 0) AS "creatorHearts",
              jailbreak_clips.views AS views,
              jailbreak_clips.watch_ms AS "watchMs",
              jailbreak_clips.completions AS completions,
              jailbreak_clips.quick_skips AS "quickSkips",
              jailbreak_clips.score AS score,
              jailbreak_clips.buried AS buried,
              jailbreak_clips.video_url AS "videoUrl",
              COALESCE(profiles.avatar_url, user_profiles.avatar_url) AS "avatarUrl"
            FROM jailbreak_clips
            LEFT JOIN jailbreak_profiles AS profiles
              ON profiles.creator_id = jailbreak_clips.creator_id
            LEFT JOIN jailbreak_user_profiles AS user_profiles
              ON user_profiles.user_id = jailbreak_clips.creator_id
            LEFT JOIN jailbreak_creator_heart_totals AS creator_totals
              ON creator_totals.creator_id = jailbreak_clips.creator_id
            WHERE jailbreak_clips.buried = FALSE
              AND jailbreak_clips.expires_at > $1
            ORDER BY jailbreak_clips.created_at DESC
            LIMIT 200`,
            [now],
          );

          const user = await getSessionUser().catch(() => null);
          return Response.json(
            {
              clips: clips.map((clip) => ({
                ...clip,
                isMine: Boolean(user && user.id === clip.creatorId),
              })),
            },
            { headers: PRIVATE_HEADERS },
          );
        } catch (error) {
          console.error("[api/clips] feed failed", error);
          return jsonError("Could not load the public feed", 500);
        }
      },

      POST: async ({ request }) => {
        try {
          assertSameSiteRequest();

          const user = await getSessionUser().catch(() => null);
          const actorId = user?.id ?? verifyGuestIdentity(request);

          if (!actorId) {
            return jsonError("A valid Jailbreak session is required", 401);
          }

          let body: Record<string, unknown>;
          try {
            body = await request.json() as Record<string, unknown>;
          } catch {
            return jsonError("Invalid request body", 400);
          }

          const clipId =
            typeof body.clipId === "string" ? body.clipId.trim() : "";
          const batchId =
            typeof body.batchId === "string" ? body.batchId.trim() : "";
          const amount = Number(body.amount);

          if (!clipId || clipId.length > 200) {
            return jsonError("A valid clip is required", 400);
          }
          if (!/^[A-Za-z0-9_-]{16,100}$/.test(batchId)) {
            return jsonError("A valid heart batch ID is required", 400);
          }
          if (!Number.isSafeInteger(amount) || amount < 1 || amount > 1000) {
            return jsonError("Heart batch amount must be between 1 and 1000", 400);
          }

          const sql = await getSql();
          const now = Date.now();

          const applied = await sql.query<{
            clipId: string;
            creatorId: string;
            clipHearts: number;
            acceptedHearts: number;
            creatorHearts: number;
          }>(
            `WITH accepted AS (
              INSERT INTO jailbreak_heart_batches (
                batch_id, actor_id, clip_id, amount, created_at
              )
              SELECT $1, $2, clips.id, $4, $5
              FROM jailbreak_clips AS clips
              WHERE clips.id = $3
                AND clips.buried = FALSE
                AND clips.expires_at > $5
              ON CONFLICT (batch_id) DO NOTHING
              RETURNING clip_id, amount
            ),
            changed_clip AS (
              UPDATE jailbreak_clips AS clips
              SET hearts = clips.hearts + accepted.amount
              FROM accepted
              WHERE clips.id = accepted.clip_id
              RETURNING
                clips.id AS "clipId",
                clips.creator_id AS "creatorId",
                clips.hearts AS "clipHearts",
                accepted.amount AS "acceptedHearts"
            ),
            changed_creator AS (
              INSERT INTO jailbreak_creator_heart_totals (
                creator_id, total_hearts, updated_at
              )
              SELECT "creatorId", "acceptedHearts", $5
              FROM changed_clip
              ON CONFLICT (creator_id) DO UPDATE SET
                total_hearts =
                  jailbreak_creator_heart_totals.total_hearts
                  + EXCLUDED.total_hearts,
                updated_at = EXCLUDED.updated_at
              RETURNING
                creator_id AS "creatorId",
                total_hearts AS "creatorHearts"
            )
            SELECT
              changed_clip."clipId",
              changed_clip."creatorId",
              changed_clip."clipHearts",
              changed_clip."acceptedHearts",
              changed_creator."creatorHearts"
            FROM changed_clip
            INNER JOIN changed_creator
              ON changed_creator."creatorId" = changed_clip."creatorId"`,
            [batchId, actorId, clipId, amount, now],
          );

          if (applied.length) {
            return Response.json(
              { ok: true, duplicate: false, ...applied[0] },
              { headers: PRIVATE_HEADERS },
            );
          }

          const previous = await sql.query<{
            actorId: string;
            clipId: string;
            amount: number;
          }>(
            `SELECT
              actor_id AS "actorId",
              clip_id AS "clipId",
              amount
             FROM jailbreak_heart_batches
             WHERE batch_id = $1
             LIMIT 1`,
            [batchId],
          );

          if (previous.length) {
            const sameBatch =
              previous[0].actorId === actorId &&
              previous[0].clipId === clipId &&
              Number(previous[0].amount) === amount;

            if (!sameBatch) {
              return jsonError("Heart batch ID was already used", 409);
            }

            return Response.json(
              { ok: true, duplicate: true },
              { headers: PRIVATE_HEADERS },
            );
          }

          return jsonError("Clip is unavailable for hearts", 404);
        } catch (error) {
          const message = error instanceof Error ? error.message : "";
          const status = message.toLowerCase().includes("cross-site")
            ? 403
            : message.toLowerCase().includes("signing secret")
              ? 503
              : 500;

          console.error("[api/clips] heart batch failed", message || error);
          return jsonError(
            status === 403
              ? "Cross-site request rejected"
              : status === 503
                ? "Guest identity service is not configured"
                : "Could not save hearts",
            status,
          );
        }
      },
    },
  },
});
