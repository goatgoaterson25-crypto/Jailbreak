import { createFileRoute } from "@tanstack/react-router";
import { getSql } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/verify.server";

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
                '@' || NULLIF(user_profiles.handle, ''),
                jailbreak_clips.creator_name
              ) AS "creatorName",
              jailbreak_clips.channel AS channel,
              jailbreak_clips.created_at AS "createdAt",
              jailbreak_clips.expires_at AS "expiresAt",
              jailbreak_clips.hearts AS hearts,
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
            WHERE jailbreak_clips.buried = FALSE
              AND jailbreak_clips.expires_at > $1
            ORDER BY jailbreak_clips.created_at DESC
            LIMIT 200`,
            [now],
          );

          const user = await getSessionUser().catch(() => null);
          return Response.json({
            clips: clips.map((clip) => ({
              ...clip,
              isMine: Boolean(user && user.id === clip.creatorId),
            })),
          });
        } catch (error) {
          console.error("[api/clips] feed failed", error);
          return Response.json(
            { error: "Could not load the public feed" },
            { status: 500 },
          );
        }
      },
    },
  },
});
