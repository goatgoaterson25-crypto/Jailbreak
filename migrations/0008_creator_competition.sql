CREATE TABLE IF NOT EXISTS jailbreak_creator_follows (
  follower_id TEXT NOT NULL,
  creator_id TEXT NOT NULL,
  first_followed_at BIGINT NOT NULL,
  last_followed_at BIGINT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (follower_id, creator_id),
  CHECK (follower_id <> creator_id)
);

CREATE INDEX IF NOT EXISTS jailbreak_creator_follows_active_creator_idx
  ON jailbreak_creator_follows (creator_id, first_followed_at)
  WHERE active = TRUE;

CREATE INDEX IF NOT EXISTS jailbreak_creator_follows_active_follower_idx
  ON jailbreak_creator_follows (follower_id, creator_id)
  WHERE active = TRUE;

CREATE TABLE IF NOT EXISTS jailbreak_supporter_credits (
  clip_id TEXT NOT NULL,
  creator_id TEXT NOT NULL,
  supporter_id TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  PRIMARY KEY (clip_id, supporter_id),
  CHECK (supporter_id <> creator_id)
);

CREATE INDEX IF NOT EXISTS jailbreak_supporter_credits_creator_idx
  ON jailbreak_supporter_credits (creator_id, created_at);

CREATE INDEX IF NOT EXISTS jailbreak_supporter_credits_supporter_idx
  ON jailbreak_supporter_credits (supporter_id, created_at);
