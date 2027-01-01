import { createFileRoute } from "@tanstack/react-router";
import { getSql } from "@/lib/db";
import { assertSameSiteRequest } from "@/lib/auth/isolation.server";
import { getSessionUser } from "@/lib/auth/verify.server";

const PRIVATE_HEADERS = { "Cache-Control": "private, no-store" };

function jsonError(error: string, status: number) {
  return Response.json({ error }, { status, headers: PRIVATE_HEADERS });
}

async function enforceCompetitionLimit(
  sql: Awaited<ReturnType<typeof getSql>>,
  userId: string,
  action: "credit" | "follow",
  now: number,
): Promise<boolean> {
  const windowMs = action === "credit" ? 10 * 60 * 1000 : 60 * 60 * 1000;
  const maximum = action === "credit" ? 120 : 60;
  const rows = await sql.query(
    `INSERT INTO jailbreak_competition_rate_limits (
       user_id, action, window_started_at, request_count
     )
     VALUES ($1, $2, $3, 1)
     ON CONFLICT (user_id, action)
     DO UPDATE SET
       window_started_at = CASE
         WHEN jailbreak_competition_rate_limits.window_started_at <= $3 - $4
         THEN $3
         ELSE jailbreak_competition_rate_limits.window_started_at
       END,
       request_count = CASE
         WHEN jailbreak_competition_rate_limits.window_started_at <= $3 - $4
         THEN 1
         ELSE LEAST(jailbreak_competition_rate_limits.request_count + 1, $5)
       END
     RETURNING request_count AS "requestCount"`,
    [userId, action, now, windowMs, maximum + 1],
  );
  return Number(rows[0]?.requestCount ?? 0) <= maximum;
}

export const Route = createFileRoute("/api/competition")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const user = await getSessionUser();
          const sql = await getSql();
          const now = Date.now();
          const week = 7 * 24 * 60 * 60 * 1000;

          // Public creator room preview. Return display-only room decor,
          // gated below by the creator showcase visibility toggles.
          const requestedCreatorId = new URL(request.url).searchParams.get("creatorId")?.trim();
          if (requestedCreatorId) {
            if (requestedCreatorId.length > 200) {
              return jsonError("Invalid creator profile", 400);
            }
            const profiles = await sql.query(
              `SELECT
                 p.user_id AS "creatorId",
                 p.display_name AS "displayName",
                 p.role AS "role",
                 p.name_drop AS "nameDrop",
                 p.name_style AS "nameStyle",
                 p.name_effect AS "nameEffect",
                 p.name_ornaments AS "nameOrnaments",
                 p.background AS "background",
                 p.aura AS "aura",
                 p.butterflies AS "butterflies",
                 p.sparkles AS "sparkles",
                 p.pet_enabled AS "petEnabled",
                 p.pet_id AS "petId",
                 p.pet_name AS "petName",
                 p.pet_level AS "petLevel",
                 COALESCE(a.avatar_url, p.avatar_url) AS "avatarUrl",
                 (SELECT COUNT(*) FROM jailbreak_creator_follows f
                  WHERE f.creator_id = p.user_id AND f.active = TRUE) AS "followerCount",
                 (SELECT COUNT(*) FROM jailbreak_creator_follows f
                  WHERE f.follower_id = p.user_id AND f.active = TRUE) AS "followingCount",
                 COALESCE((SELECT total_hearts FROM jailbreak_creator_heart_totals h
                  WHERE h.creator_id = p.user_id LIMIT 1), 0) AS "careerLikes",
                 EXISTS (
                   SELECT 1 FROM jailbreak_creator_follows f
                   WHERE f.follower_id = $2
                     AND f.creator_id = p.user_id
                     AND f.active = TRUE
                 ) AS "isFollowing",
                 p.showcase_visibility AS "showcaseVisibility"
               FROM jailbreak_user_profiles p
               LEFT JOIN jailbreak_profiles a ON a.creator_id = p.user_id
               WHERE p.user_id = $1
               LIMIT 1`,
              [requestedCreatorId, user?.id ?? ""],
            );
            if (!profiles.length) {
              return jsonError("That creator profile could not be found", 404);
            }
            const rawProfile = profiles[0] as Record<string, unknown>;
            let showcase: Record<string, unknown> | null = null;
            if (typeof rawProfile.showcaseVisibility === "string") {
              try {
                showcase = JSON.parse(rawProfile.showcaseVisibility) as Record<string, unknown>;
              } catch {
                showcase = null;
              }
            } else if (rawProfile.showcaseVisibility && typeof rawProfile.showcaseVisibility === "object") {
              showcase = rawProfile.showcaseVisibility as Record<string, unknown>;
            }
            const show = (key: string) => !showcase || showcase[key] !== false;
            const { showcaseVisibility: _showcaseVisibility, ...publicProfile } = rawProfile;
            return Response.json(
              {
                profile: {
                  ...publicProfile,
                  followerCount: show("followers") ? rawProfile.followerCount : null,
                  followingCount: show("following") ? rawProfile.followingCount : null,
                  careerLikes: show("careerLikes") ? rawProfile.careerLikes : null,
                  petEnabled: show("pet") ? rawProfile.petEnabled : false,
                  petId: show("pet") ? rawProfile.petId : null,
                  petName: show("pet") ? rawProfile.petName : null,
                  petLevel: show("pet") ? rawProfile.petLevel : null,
                  isSelf: Boolean(user && user.id === requestedCreatorId),
                },
              },
              { headers: PRIVATE_HEADERS },
            );
          }

          const mostLiked = await sql.query(
            `SELECT
               credits.creator_id AS "creatorId",
               COALESCE(p.display_name, p.handle, c.creator_name, 'Creator') AS "creatorName",
               credits.supporter_count AS "supporterCount",
               credits.credit_count AS "creditCount"
             FROM (
               SELECT creator_id,
                      COUNT(DISTINCT supporter_id) AS supporter_count,
                      COUNT(*) AS credit_count
               FROM jailbreak_supporter_credits
               GROUP BY creator_id
             ) credits
             LEFT JOIN jailbreak_user_profiles p
               ON p.user_id = credits.creator_id
             LEFT JOIN LATERAL (
               SELECT creator_name
               FROM jailbreak_clips
               WHERE creator_id = credits.creator_id
               ORDER BY created_at DESC
               LIMIT 1
             ) c ON TRUE
             ORDER BY credits.supporter_count DESC,
                      credits.credit_count DESC
             LIMIT 50`,
          );

          const mostFollowed = await sql.query(
            `SELECT
               follows.creator_id AS "creatorId",
               COALESCE(p.display_name, p.handle, c.creator_name, 'Creator') AS "creatorName",
               follows.follower_count AS "followerCount"
             FROM (
               SELECT creator_id, COUNT(*) AS follower_count
               FROM jailbreak_creator_follows
               WHERE active = TRUE
               GROUP BY creator_id
             ) follows
             LEFT JOIN jailbreak_user_profiles p
               ON p.user_id = follows.creator_id
             LEFT JOIN LATERAL (
               SELECT creator_name
               FROM jailbreak_clips
               WHERE creator_id = follows.creator_id
               ORDER BY created_at DESC
               LIMIT 1
             ) c ON TRUE
             ORDER BY follows.follower_count DESC
             LIMIT 50`,
          );

          const longestFollowing = await sql.query(
            `SELECT
               f.creator_id AS "creatorId",
               COALESCE(creator.display_name, creator.handle, c.creator_name) AS "creatorName",
               f.follower_id AS "supporterId",
               COALESCE(supporter.display_name, supporter.handle, 'Jailbreak member') AS "supporterName",
               f.first_followed_at AS "firstFollowedAt"
             FROM jailbreak_creator_follows f
             LEFT JOIN jailbreak_user_profiles creator
               ON creator.user_id = f.creator_id
             LEFT JOIN jailbreak_user_profiles supporter
               ON supporter.user_id = f.follower_id
             LEFT JOIN LATERAL (
               SELECT creator_name
               FROM jailbreak_clips
               WHERE creator_id = f.creator_id
               ORDER BY created_at DESC
               LIMIT 1
             ) c ON TRUE
             WHERE f.active = TRUE
             ORDER BY f.first_followed_at ASC
             LIMIT 100`,
          );

          const risingCreators = await sql.query(
            `WITH activity AS (
               SELECT
                 creator_id,
                 COUNT(DISTINCT supporter_id) FILTER (WHERE created_at >= $1) AS recent_supporters,
                 COUNT(DISTINCT supporter_id) FILTER (
                   WHERE created_at >= $2 AND created_at < $1
                 ) AS previous_supporters
               FROM jailbreak_supporter_credits
               WHERE created_at >= $2
               GROUP BY creator_id
             )
             SELECT
               a.creator_id AS "creatorId",
               COALESCE(p.display_name, p.handle, c.creator_name) AS "creatorName",
               a.recent_supporters AS "recentSupporters",
               a.previous_supporters AS "previousSupporters",
               (a.recent_supporters - a.previous_supporters) AS "supporterGrowth"
             FROM activity a
             LEFT JOIN jailbreak_user_profiles p
               ON p.user_id = a.creator_id
             LEFT JOIN LATERAL (
               SELECT creator_name
               FROM jailbreak_clips
               WHERE creator_id = a.creator_id
               ORDER BY created_at DESC
               LIMIT 1
             ) c ON TRUE
             WHERE a.recent_supporters > 0
             ORDER BY a.recent_supporters DESC,
                      (a.recent_supporters - a.previous_supporters) DESC
             LIMIT 50`,
            [now - week, now - 2 * week],
          );

          const likedClips = user
            ? await sql.query(
                `SELECT
                   sc.clip_id AS "clipId",
                   sc.creator_id AS "creatorId",
                   sc.created_at AS "creditedAt"
                 FROM jailbreak_supporter_credits sc
                 WHERE sc.supporter_id = $1
                 ORDER BY sc.created_at DESC
                 LIMIT 200`,
                [user.id],
              )
            : [];

          const myFollows = user
            ? await sql.query(
                `SELECT creator_id AS "creatorId",
                        first_followed_at AS "firstFollowedAt"
                 FROM jailbreak_creator_follows
                 WHERE follower_id = $1 AND active = TRUE`,
                [user.id],
              )
            : [];

          // Real accounts following the signed-in creator.
          const myFollowers = user
            ? await sql.query(
                `SELECT
                   f.follower_id AS "followerId",
                   COALESCE(p.display_name, a.creator_name, 'Jailbreak member') AS "followerName",
                   COALESCE(a.avatar_url, p.avatar_url) AS "avatarUrl",
                   f.first_followed_at AS "firstFollowedAt"
                 FROM jailbreak_creator_follows f
                 LEFT JOIN jailbreak_user_profiles p
                   ON p.user_id = f.follower_id
                 LEFT JOIN jailbreak_profiles a
                   ON a.creator_id = f.follower_id
                 WHERE f.creator_id = $1 AND f.active = TRUE
                 ORDER BY f.first_followed_at DESC
                 LIMIT 100`,
                [user.id],
              )
            : [];

          return Response.json(
            {
              mostLiked,
              mostFollowed,
              longestFollowing,
              risingCreators,
              likedClips,
              myFollows,
              myFollowers,
              risingWindow: {
                recent: "Last 7 days",
                comparison: "Previous 7 days",
                calculation: "Recent distinct supporters minus previous-period distinct supporters",
              },
            },
            { headers: PRIVATE_HEADERS },
          );
        } catch (error) {
          console.error("[api/competition] GET failed", error);
          return jsonError("Could not load competition standings", 500);
        }
      },

      POST: async ({ request }) => {
        try {
          assertSameSiteRequest();

          const user = await getSessionUser();
          if (!user) return jsonError("Sign in to participate in competition", 401);

          let parsedBody: unknown;
          try {
            parsedBody = await request.json();
          } catch {
            return jsonError("Request body must be valid JSON", 400);
          }
          if (
            typeof parsedBody !== "object" ||
            parsedBody === null ||
            Array.isArray(parsedBody)
          ) {
            return jsonError("Request body must be a JSON object", 400);
          }
          const body = parsedBody as Record<string, unknown>;
          const action = body.action;
          const sql = await getSql();
          const now = Date.now();

          if (action === "follow" || action === "unfollow") {
            const creatorId =
              typeof body.creatorId === "string" ? body.creatorId.trim() : "";

            if (!creatorId || creatorId.length > 200) {
              return jsonError("A valid creator is required", 400);
            }
            if (creatorId === user.id) {
              return jsonError("You cannot follow yourself", 400);
            }

            if (action === "follow") {
              const exists = await sql.query(
                `SELECT user_id FROM jailbreak_user_profiles
                 WHERE user_id = $1 LIMIT 1`,
                [creatorId],
              );
              if (!exists.length) {
                return jsonError("That creator profile could not be found", 404);
              }

              const allowed = await enforceCompetitionLimit(
                sql, user.id, "follow", now,
              );
              if (!allowed) {
                return jsonError("Too many follow actions. Try again later.", 429);
              }

              await sql.query(
                `INSERT INTO jailbreak_creator_follows (
                   follower_id, creator_id, first_followed_at,
                   last_followed_at, active
                 )
                 VALUES ($1, $2, $3, $3, TRUE)
                 ON CONFLICT (follower_id, creator_id)
                 DO UPDATE SET
                   last_followed_at = EXCLUDED.last_followed_at,
                   active = TRUE`,
                [user.id, creatorId, now],
              );

              return Response.json(
                { ok: true, following: true },
                { headers: PRIVATE_HEADERS },
              );
            }

            const allowed = await enforceCompetitionLimit(
              sql, user.id, "follow", now,
            );
            if (!allowed) {
              return jsonError("Too many follow actions. Try again later.", 429);
            }

            await sql.query(
              `UPDATE jailbreak_creator_follows
               SET active = FALSE
               WHERE follower_id = $1 AND creator_id = $2`,
              [user.id, creatorId],
            );

            return Response.json(
              { ok: true, following: false },
              { headers: PRIVATE_HEADERS },
            );
          }

          if (action === "credit") {
            const clipId =
              typeof body.clipId === "string" ? body.clipId.trim() : "";

            if (!clipId || clipId.length > 200) {
              return jsonError("A valid clip is required", 400);
            }

            const clips = await sql.query(
              `SELECT creator_id AS "creatorId"
               FROM jailbreak_clips
               WHERE id = $1
                 AND buried = FALSE
                 AND expires_at > $2
               LIMIT 1`,
              [clipId, now],
            );

            if (!clips.length) {
              return jsonError("That clip is no longer available", 404);
            }

            const creatorId = String(clips[0].creatorId);
            if (creatorId === user.id) {
              return jsonError("You cannot credit your own clip", 400);
            }

            const allowed = await enforceCompetitionLimit(
              sql, user.id, "credit", now,
            );
            if (!allowed) {
              return jsonError("Too many like credits. Try again later.", 429);
            }

            const inserted = await sql.query(
              `INSERT INTO jailbreak_supporter_credits (
                 clip_id, creator_id, supporter_id, created_at
               )
               VALUES ($1, $2, $3, $4)
               ON CONFLICT (clip_id, supporter_id) DO NOTHING
               RETURNING clip_id AS "clipId"`,
              [clipId, creatorId, user.id, now],
            );

            return Response.json(
              { ok: true, credited: inserted.length > 0 },
              { headers: PRIVATE_HEADERS },
            );
          }

          return jsonError("Unsupported competition action", 400);
        } catch (error) {
          const message = error instanceof Error ? error.message : "Competition action failed";
          const status = message.includes("cross-site") ? 403 : 500;
          console.error("[api/competition] POST failed", message);
          return jsonError(
            status === 403 ? "Cross-site request blocked" : "Competition action failed",
            status,
          );
        }
      },
    },
  },
});
