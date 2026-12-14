CREATE TABLE IF NOT EXISTS jailbreak_clips (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL,
  creator_name TEXT NOT NULL,
  channel TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL,
  hearts INTEGER NOT NULL DEFAULT 0,
  views INTEGER NOT NULL DEFAULT 0,
  watch_ms BIGINT NOT NULL DEFAULT 0,
  completions INTEGER NOT NULL DEFAULT 0,
  quick_skips INTEGER NOT NULL DEFAULT 0,
  score DOUBLE PRECISION NOT NULL DEFAULT 0.2,
  buried BOOLEAN NOT NULL DEFAULT FALSE,
  video_url TEXT NOT NULL,
  content_type TEXT NOT NULL,
  byte_size BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS jailbreak_clips_feed_idx
  ON jailbreak_clips (created_at DESC)
  WHERE buried = FALSE;

CREATE INDEX IF NOT EXISTS jailbreak_clips_expiry_idx
  ON jailbreak_clips (expires_at);
