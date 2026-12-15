CREATE TABLE IF NOT EXISTS jailbreak_upload_limits (
  ip_hash TEXT PRIMARY KEY,
  window_started_at BIGINT NOT NULL,
  upload_count INTEGER NOT NULL DEFAULT 0
);
