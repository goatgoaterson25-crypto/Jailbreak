CREATE TABLE IF NOT EXISTS jailbreak_competition_rate_limits (
  user_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('credit', 'follow')),
  window_started_at BIGINT NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  PRIMARY KEY (user_id, action)
);
