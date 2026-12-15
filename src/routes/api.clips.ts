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
              id,
              jailbreak_clips.creator_id AS "creatorId",
              COALESCE(
                '@' || NULLIF(user_profiles.handle, ''),
                jailbreak_clips.creator_name
              ) AS "creatorName",
              channel,
              created_at AS "createdAt",
              expires_at AS "expiresAt",
              hearts,
              views,
              watch_ms AS "watchMs",
              completions,
              quick_skips AS "quickSkips",
              score,
              buried,
              video_url AS "videoUrl",
              profiles.avatar_url AS "avatarUrl"
            FROM jailbreak_clips
            LEFT JOIN jailbreak_profiles AS profiles
              ON profiles.creator_id = jailbreak_clips.creator_id
            LEFT JOIN jailbreak_user_profiles AS user_profiles
              ON user_profiles.user_id = jailbreak_clips.creator_id
            WHERE buried = FALSE
              AND expires_at > $1
            ORDER BY created_at DESC
            LIMIT 200`,
            [now],
          );

          const user = await getSessionUser().catch(() => null);
          return Response.json({ clips: clips.map((clip) => ({
            ...clip,
            isMine: Boolean(user && user.id === clip.creatorId),
          })) });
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
