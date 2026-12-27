CREATE TABLE IF NOT EXISTS jailbreak_creator_heart_totals (
  creator_id TEXT PRIMARY KEY,
  total_hearts BIGINT NOT NULL DEFAULT 0,
  updated_at BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS jailbreak_heart_batches (
  batch_id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL,
  clip_id TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount > 0 AND amount <= 1000),
  created_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS jailbreak_heart_batches_actor_created_idx
  ON jailbreak_heart_batches (actor_id, created_at DESC);

INSERT INTO jailbreak_creator_heart_totals (
  creator_id, total_hearts, updated_at
)
SELECT
  creator_id,
  COALESCE(SUM(hearts), 0)::BIGINT,
  COALESCE(MAX(created_at), 0)
FROM jailbreak_clips
GROUP BY creator_id
ON CONFLICT (creator_id) DO NOTHING;
