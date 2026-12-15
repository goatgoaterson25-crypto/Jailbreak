CREATE TABLE IF NOT EXISTS jailbreak_profiles (
  creator_id TEXT PRIMARY KEY,
  creator_name TEXT NOT NULL,
  avatar_url TEXT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS jailbreak_avatar_upload_limits (
  ip_hash TEXT PRIMARY KEY,
  window_started_at BIGINT NOT NULL,
  upload_count INTEGER NOT NULL DEFAULT 0
);
