ALTER TABLE jailbreak_user_profiles
  ADD COLUMN IF NOT EXISTS avatar_id TEXT NOT NULL DEFAULT 'boy-milo-happy',
  ADD COLUMN IF NOT EXISTS avatar_url TEXT NOT NULL DEFAULT '/avatars/milo-happy.png';
