CREATE TABLE IF NOT EXISTS jailbreak_user_profiles (
  user_id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL DEFAULT 'New creator',
  role TEXT NOT NULL DEFAULT 'discoverer'
    CHECK (role IN ('creator', 'discoverer')),
  pet_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  pet_id TEXT NOT NULL DEFAULT 'microduck-classic',
  pet_name TEXT NOT NULL DEFAULT 'Mochi',
  pet_level INTEGER NOT NULL DEFAULT 1,
  pet_xp INTEGER NOT NULL DEFAULT 0,
  outfit_id TEXT NOT NULL DEFAULT 'street-black',
  aura TEXT NOT NULL DEFAULT 'pink'
    CHECK (aura IN ('pink', 'gold', 'blue')),
  background TEXT NOT NULL DEFAULT 'galaxy'
    CHECK (background IN ('galaxy', 'clouds', 'neon')),
  butterflies BOOLEAN NOT NULL DEFAULT TRUE,
  sparkles BOOLEAN NOT NULL DEFAULT TRUE,
  name_drop TEXT NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS jailbreak_user_profiles_role_idx
  ON jailbreak_user_profiles(role);
