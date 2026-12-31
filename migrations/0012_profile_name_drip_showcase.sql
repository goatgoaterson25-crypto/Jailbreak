ALTER TABLE jailbreak_user_profiles
  ADD COLUMN IF NOT EXISTS name_style TEXT NOT NULL DEFAULT 'clean',
  ADD COLUMN IF NOT EXISTS name_effect TEXT NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS name_ornaments JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS showcase_visibility JSONB NOT NULL DEFAULT
    '{"careerLikes":true,"followers":true,"following":true,"topVideos":true,"topFollowers":true,"likedVideos":true,"topCreators":true,"pet":true}'::jsonb;

ALTER TABLE jailbreak_user_profiles
  DROP CONSTRAINT IF EXISTS jailbreak_user_profiles_name_style_check;
ALTER TABLE jailbreak_user_profiles
  ADD CONSTRAINT jailbreak_user_profiles_name_style_check
  CHECK (name_style IN ('clean', 'hailey-serif', 'graffiti', 'bubble', 'chrome', 'neon', 'marker'));

ALTER TABLE jailbreak_user_profiles
  DROP CONSTRAINT IF EXISTS jailbreak_user_profiles_name_effect_check;
ALTER TABLE jailbreak_user_profiles
  ADD CONSTRAINT jailbreak_user_profiles_name_effect_check
  CHECK (name_effect IN ('none', 'soft-glow', 'outline', 'gradient', 'subtle-shadow'));

ALTER TABLE jailbreak_user_profiles
  DROP CONSTRAINT IF EXISTS jailbreak_user_profiles_name_ornaments_check;
ALTER TABLE jailbreak_user_profiles
  ADD CONSTRAINT jailbreak_user_profiles_name_ornaments_check
  CHECK (
    CASE WHEN jsonb_typeof(name_ornaments) = 'array'
      THEN jsonb_array_length(name_ornaments) <= 3
      ELSE false
    END
  );

ALTER TABLE jailbreak_user_profiles
  DROP CONSTRAINT IF EXISTS jailbreak_user_profiles_showcase_visibility_check;
ALTER TABLE jailbreak_user_profiles
  ADD CONSTRAINT jailbreak_user_profiles_showcase_visibility_check
  CHECK (jsonb_typeof(showcase_visibility) = 'object');
