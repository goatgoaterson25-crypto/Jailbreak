ALTER TABLE jailbreak_user_profiles
  DROP CONSTRAINT IF EXISTS jailbreak_user_profiles_background_check;

ALTER TABLE jailbreak_user_profiles
  ADD CONSTRAINT jailbreak_user_profiles_background_check
  CHECK (background IN ('galaxy', 'clouds', 'neon', 'black', 'white', 'cyberpunk'));
