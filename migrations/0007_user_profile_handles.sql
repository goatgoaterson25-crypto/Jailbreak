ALTER TABLE jailbreak_user_profiles
  ADD COLUMN IF NOT EXISTS handle TEXT;

UPDATE jailbreak_user_profiles
SET handle = 'member_' || SUBSTRING(MD5(user_id), 1, 8)
WHERE handle IS NULL OR handle = '';

CREATE UNIQUE INDEX IF NOT EXISTS jailbreak_user_profiles_handle_unique_idx
  ON jailbreak_user_profiles (LOWER(handle))
  WHERE handle IS NOT NULL;
