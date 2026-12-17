from pathlib import Path
from datetime import datetime
import shutil
import sys

ROOT = Path.cwd()
stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
changes = {}

def read(rel):
    p = ROOT / rel
    if not p.is_file():
        raise RuntimeError(f"Missing file: {rel}")
    return p.read_text()

def replace_once(text, old, new, label):
    count = text.count(old)
    if count != 1:
        raise RuntimeError(f"{label}: expected 1 anchor, found {count}")
    return text.replace(old, new, 1)

# ---------- STORE ----------
p = "src/lib/store.ts"
s = read(p)

s = replace_once(
    s,
    "  avatar: string | null;\n",
    "  avatar: string | null;\n  defaultAvatarUrl: string;\n",
    "store state avatar",
)
s = replace_once(
    s,
    "  setAvatar: (image: Blob) => Promise<void>;\n",
    "  setAvatar: (image: Blob) => Promise<void>;\n"
    "  setDefaultAvatarUrl: (url: string) => void;\n"
    "  clearUploadedAvatar: () => Promise<void>;\n",
    "store avatar actions",
)
s = replace_once(
    s,
    "  avatar?: string | null;\n",
    "  avatar?: string | null;\n  defaultAvatarUrl?: string;\n",
    "saved avatar",
)
s = replace_once(
    s,
    "    avatar: s.avatar,\n",
    "    avatar: s.avatar,\n    defaultAvatarUrl: s.defaultAvatarUrl,\n",
    "persist avatar",
)
s = replace_once(
    s,
    "const STORAGE_KEY = \"jailbreak-v1\";",
    "const DEFAULT_AVATAR_URLS = new Set([\n"
    '  "/avatars/milo-happy.png", "/avatars/milo-wink.png",\n'
    '  "/avatars/milo-laugh.png", "/avatars/milo-in-love.png",\n'
    '  "/avatars/milo-sleepy.png", "/avatars/mimi-happy.png",\n'
    '  "/avatars/mimi-wink.png", "/avatars/mimi-laugh.png",\n'
    '  "/avatars/mimi-in-love.png", "/avatars/mimi-sleepy.png",\n'
    "]);\n\nconst STORAGE_KEY = \"jailbreak-v1\";",
    "default avatar allowlist",
)
# First avatar:null is the initial state; later account-switch values are handled separately.
s = replace_once(
    s,
    "  avatar: null,\n  toasts: [],\n",
    '  avatar: null,\n  defaultAvatarUrl: "/avatars/milo-happy.png",\n  toasts: [],\n',
    "initial default avatar",
)
s = replace_once(
    s,
    '      avatar: typeof saved?.avatar === "string" ? saved.avatar : current.avatar,\n',
    '      avatar: typeof saved?.avatar === "string" ? saved.avatar : current.avatar,\n'
    '      defaultAvatarUrl: typeof saved?.defaultAvatarUrl === "string" && DEFAULT_AVATAR_URLS.has(saved.defaultAvatarUrl)\n'
    '        ? saved.defaultAvatarUrl : "/avatars/milo-happy.png",\n',
    "hydrate default avatar",
)
s = replace_once(
    s,
    "          avatar: s.accountId === userId ? s.avatar : null,\n",
    '          avatar: s.accountId === userId ? s.avatar : null,\n'
    '          defaultAvatarUrl: s.accountId === userId ? s.defaultAvatarUrl : "/avatars/milo-happy.png",\n',
    "account switch default avatar",
)
s = replace_once(
    s,
    "        avatar: null,\n      };\n    }),\n",
    '        avatar: null,\n        defaultAvatarUrl: "/avatars/milo-happy.png",\n      };\n    }),\n',
    "guest switch default avatar",
)
s = replace_once(
    s,
    "  setAvatar: async (image) => {",
    '  setDefaultAvatarUrl: (url) => set({\n'
    '    defaultAvatarUrl: DEFAULT_AVATAR_URLS.has(url) ? url : "/avatars/milo-happy.png",\n'
    '  }),\n'
    '  clearUploadedAvatar: async () => {\n'
    '    const current = get();\n'
    '    if (!current.accountId) throw new Error("Sign in to remove a profile photo");\n'
    '    const response = await fetch("/api/avatar-upload", {\n'
    '      method: "DELETE", credentials: "same-origin",\n'
    '    });\n'
    '    const result = await response.json().catch(() => ({}));\n'
    '    if (!response.ok) throw new Error(result.error || "Could not remove profile photo");\n'
    '    set({ avatar: null });\n'
    '  },\n'
    '  setAvatar: async (image) => {',
    "avatar store actions",
)
changes[p] = s

# ---------- PROFILE ACCOUNT HUB ----------
p = "src/components/jailbreak/profile-account-hub.tsx"
s = read(p)

s = replace_once(
    s,
    "type SavedProfile = {\n",
    'type AvatarChoice = { id: string; url: string; label: string };\n'
    'const AVATAR_CHOICES: AvatarChoice[] = [\n'
    '  { id: "boy-milo-happy", url: "/avatars/milo-happy.png", label: "Milo happy" },\n'
    '  { id: "boy-milo-wink", url: "/avatars/milo-wink.png", label: "Milo wink" },\n'
    '  { id: "boy-milo-laugh", url: "/avatars/milo-laugh.png", label: "Milo laugh" },\n'
    '  { id: "boy-milo-in-love", url: "/avatars/milo-in-love.png", label: "Milo in love" },\n'
    '  { id: "boy-milo-sleepy", url: "/avatars/milo-sleepy.png", label: "Milo sleepy" },\n'
    '  { id: "girl-mimi-happy", url: "/avatars/mimi-happy.png", label: "Mimi happy" },\n'
    '  { id: "girl-mimi-wink", url: "/avatars/mimi-wink.png", label: "Mimi wink" },\n'
    '  { id: "girl-mimi-laugh", url: "/avatars/mimi-laugh.png", label: "Mimi laugh" },\n'
    '  { id: "girl-mimi-in-love", url: "/avatars/mimi-in-love.png", label: "Mimi in love" },\n'
    '  { id: "girl-mimi-sleepy", url: "/avatars/mimi-sleepy.png", label: "Mimi sleepy" },\n'
    '];\n\n'
    'type SavedProfile = {\n'
    '  avatarId: string;\n'
    '  avatarUrl: string;\n',
    "profile avatar choices and fields",
)
s = replace_once(
    s,
    'const STARTER: SavedProfile = {\n',
    'const STARTER: SavedProfile = {\n'
    '  avatarId: "boy-milo-happy",\n'
    '  avatarUrl: "/avatars/milo-happy.png",\n',
    "starter avatar",
)
s = replace_once(
    s,
    '  const petXp = useJail((s) => s.petXp);\n',
    '  const petXp = useJail((s) => s.petXp);\n'
    '  const uploadedAvatar = useJail((s) => s.avatar);\n'
    '  const setDefaultAvatarUrl = useJail((s) => s.setDefaultAvatarUrl);\n'
    '  const clearUploadedAvatar = useJail((s) => s.clearUploadedAvatar);\n',
    "hub avatar store selectors",
)
s = replace_once(
    s,
    '          setProfile({ ...STARTER, ...saved, displayName: saved.displayName || user.displayName || name });\n',
    '          setProfile({ ...STARTER, ...saved, displayName: saved.displayName || user.displayName || name });\n'
    '          setDefaultAvatarUrl(saved.avatarUrl || STARTER.avatarUrl);\n',
    "load saved avatar",
)
s = replace_once(
    s,
    '        } else {\n          setPetProfile({',
    '        } else {\n          setDefaultAvatarUrl(STARTER.avatarUrl);\n          setPetProfile({',
    "new profile default avatar",
)
s = replace_once(
    s,
    '      setName(payload.displayName);\n      pushToast("Profile saved to your account ✨");',
    '      setName(payload.displayName);\n      setDefaultAvatarUrl(profile.avatarUrl);\n      pushToast("Profile saved to your account ✨");',
    "save selected avatar",
)
s = replace_once(
    s,
    '        <>\n          <div className="jb-section-title">Your lane</div>',
    '''        <>
          <div className="jb-avatar-picker">
            <div className="jb-section-title">Profile picture</div>
            <p className="jb-muted">No profile picture? Pick Milo or Mimi instead.</p>
            <div className="jb-avatar-preview">
              <div className="jb-avatar-preview-image">
                <img
                  src={profile.avatarUrl || "/avatars/milo-happy.png"}
                  alt={profile.avatarId || "Selected profile avatar"}
                  onError={(event) => {
                    event.currentTarget.hidden = true;
                    event.currentTarget.parentElement?.classList.add("is-broken");
                  }}
                />
              </div>
              <div><b>{AVATAR_CHOICES.find((choice) => choice.id === profile.avatarId)?.label || "Milo happy"}</b>
                <small>{uploadedAvatar ? "Your uploaded photo is currently displayed." : "This is your profile picture."}</small>
              </div>
            </div>
            <div className="jb-avatar-grid">
              {AVATAR_CHOICES.map((choice) => (
                <button
                  type="button"
                  key={choice.id}
                  aria-label={`Choose ${choice.label}`}
                  aria-pressed={profile.avatarId === choice.id}
                  className={profile.avatarId === choice.id ? "jb-avatar-choice selected" : "jb-avatar-choice"}
                  onClick={() => {
                    update("avatarId", choice.id);
                    update("avatarUrl", choice.url);
                    setDefaultAvatarUrl(choice.url);
                  }}
                >
                  <span className="jb-avatar-choice-image">
                    <img
                      src={choice.url}
                      alt={choice.label}
                      loading="lazy"
                      onError={(event) => {
                        event.currentTarget.hidden = true;
                        event.currentTarget.parentElement?.classList.add("is-broken");
                      }}
                    />
                  </span>
                  <small>{choice.label.replace("Milo ", "").replace("Mimi ", "")}</small>
                </button>
              ))}
            </div>
            {uploadedAvatar ? (
              <button
                type="button"
                className="ghost jb-avatar-remove"
                onClick={async () => {
                  try {
                    await clearUploadedAvatar();
                    pushToast("Uploaded photo removed. Your selected avatar is showing.");
                  } catch (error) {
                    pushToast(error instanceof Error ? error.message : "Could not remove photo");
                  }
                }}
              >Remove uploaded photo</button>
            ) : null}
          </div>
          <div className="jb-section-title">Your lane</div>''',
    "insert avatar picker",
)
changes[p] = s

# ---------- PROFILE API ----------
p = "src/routes/api.profile.ts"
s = read(p)

s = replace_once(
    s,
    'const BACKGROUNDS = new Set(["galaxy", "clouds", "neon"]);\n',
    'const BACKGROUNDS = new Set(["galaxy", "clouds", "neon"]);\n'
    'const AVATARS: Record<string, string> = {\n'
    '  "boy-milo-happy": "/avatars/milo-happy.png",\n'
    '  "boy-milo-wink": "/avatars/milo-wink.png",\n'
    '  "boy-milo-laugh": "/avatars/milo-laugh.png",\n'
    '  "boy-milo-in-love": "/avatars/milo-in-love.png",\n'
    '  "boy-milo-sleepy": "/avatars/milo-sleepy.png",\n'
    '  "girl-mimi-happy": "/avatars/mimi-happy.png",\n'
    '  "girl-mimi-wink": "/avatars/mimi-wink.png",\n'
    '  "girl-mimi-laugh": "/avatars/mimi-laugh.png",\n'
    '  "girl-mimi-in-love": "/avatars/mimi-in-love.png",\n'
    '  "girl-mimi-sleepy": "/avatars/mimi-sleepy.png",\n'
    '};\n',
    "API avatar map",
)
s = replace_once(
    s,
    '              name_drop AS "nameDrop"\n',
    '              name_drop AS "nameDrop",\n'
    '              avatar_id AS "avatarId",\n'
    '              avatar_url AS "avatarUrl"\n',
    "profile GET avatar fields",
)
s = replace_once(
    s,
    '          const nameDrop = cleanText(body.nameDrop, "", 80);\n',
    '          const nameDrop = cleanText(body.nameDrop, "", 80);\n'
    '          const requestedAvatarId = String(body.avatarId ?? "");\n'
    '          const avatarId = Object.prototype.hasOwnProperty.call(AVATARS, requestedAvatarId)\n'
    '            ? requestedAvatarId : "boy-milo-happy";\n'
    '          const avatarUrl = AVATARS[avatarId];\n',
    "profile POST avatar validation",
)
old_insert = (
    "              butterflies, sparkles, name_drop, created_at, updated_at\n"
    "            )\n"
    "            VALUES (\n"
    "              $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$16\n"
)
new_insert = (
    "              butterflies, sparkles, name_drop, avatar_id, avatar_url, created_at, updated_at\n"
    "            )\n"
    "            VALUES (\n"
    "              $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$18\n"
)
s = replace_once(s, old_insert, new_insert, "profile INSERT columns and values")
s = replace_once(
    s,
    '              name_drop = EXCLUDED.name_drop,\n'
    '              updated_at = EXCLUDED.updated_at',
    '              name_drop = EXCLUDED.name_drop,\n'
    '              avatar_id = EXCLUDED.avatar_id,\n'
    '              avatar_url = EXCLUDED.avatar_url,\n'
    '              updated_at = EXCLUDED.updated_at',
    "profile UPSERT avatar",
)
s = replace_once(
    s,
    '              butterflies, sparkles, nameDrop, now,\n',
    '              butterflies, sparkles, nameDrop, avatarId, avatarUrl, now,\n',
    "profile SQL avatar values",
)
changes[p] = s

# ---------- AVATAR UPLOAD DELETE ----------
p = "src/routes/api.avatar-upload.ts"
s = read(p)
s = replace_once(
    s,
    '      POST: async ({ request }) => {',
    '''      DELETE: async () => {
        try {
          assertSameSiteRequest();
          const sessionUser = await getSessionUser();
          if (!sessionUser) {
            return Response.json({ error: "Sign in to remove a profile photo" }, { status: 401 });
          }
          const sql = await getSql();
          await sql.query(
            "DELETE FROM jailbreak_profiles WHERE creator_id = $1",
            [sessionUser.id],
          );
          return Response.json({ ok: true });
        } catch (error) {
          const message = error instanceof Error ? error.message : "Could not remove profile photo";
          const status = message.includes("cross-site") ? 403 : 500;
          console.error("[api/avatar-upload] remove failed", message);
          return Response.json({ error: message }, { status });
        }
      },

      POST: async ({ request }) => {''',
    "avatar DELETE handler",
)
changes[p] = s

# ---------- PROFILE DISPLAY ----------
p = "src/components/jailbreak/profile.tsx"
s = read(p)
s = replace_once(
    s,
    '  const ownAvatar = useJail((s) => s.avatar);\n',
    '  const ownAvatar = useJail((s) => s.avatar);\n  const defaultAvatarUrl = useJail((s) => s.defaultAvatarUrl);\n',
    "profile default avatar selector",
)
s = replace_once(
    s,
    '  const avatar = avatarUrl === undefined ? ownAvatar : avatarUrl;\n',
    '  const avatar = avatarUrl === undefined ? (ownAvatar || defaultAvatarUrl) : avatarUrl;\n',
    "profile avatar priority",
)
changes[p] = s

# ---------- FEED / FOLLOWERS ----------
p = "src/routes/api.clips.ts"
s = read(p)
s = replace_once(
    s,
    '              profiles.avatar_url AS "avatarUrl"',
    '              COALESCE(profiles.avatar_url, user_profiles.avatar_url) AS "avatarUrl"',
    "feed avatar fallback",
)
changes[p] = s

p = "src/routes/api.competition.ts"
s = read(p)
old = 'a.avatar_url AS "avatarUrl",'
new = 'COALESCE(a.avatar_url, p.avatar_url) AS "avatarUrl",'
count = s.count(old)
if count != 2:
    raise RuntimeError(f"Expected exactly 2 competition avatar fields, found {count}")
s = s.replace(old, new)
changes[p] = s

# ---------- CSS ----------
p = "src/styles.css"
s = read(p)
css = '''

/* Milo + Mimi profile avatar picker */
.jb-avatar-picker{margin:.85rem 0;padding:.8rem;border:1px solid rgba(255,255,255,.14);border-radius:16px;background:rgba(255,255,255,.035)}
.jb-avatar-picker .jb-muted{margin:.2rem 0 .7rem}
.jb-avatar-preview{display:flex;align-items:center;gap:.7rem;margin:.55rem 0 .8rem}
.jb-avatar-preview-image{position:relative;flex:0 0 68px;width:68px;height:68px;border-radius:18px;overflow:hidden;background:rgba(255,255,255,.09);display:grid;place-items:center}
.jb-avatar-preview-image img{width:100%;height:100%;object-fit:cover}
.jb-avatar-preview-image.is-broken:after,.jb-avatar-choice-image.is-broken:after{content:"🐥";font-size:1.7rem}
.jb-avatar-preview>div:last-child{display:grid;gap:.25rem;min-width:0}
.jb-avatar-preview b{font-size:.82rem}
.jb-avatar-preview small{font-size:.67rem;opacity:.7;line-height:1.35}
.jb-avatar-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:.4rem}
.jb-avatar-choice{min-width:0;display:grid;gap:.25rem;justify-items:center;padding:.3rem .12rem;border:1px solid rgba(255,255,255,.13);border-radius:11px;background:rgba(255,255,255,.045);color:inherit;cursor:pointer}
.jb-avatar-choice.selected{border-color:#d6a5ff;background:rgba(180,115,255,.18);box-shadow:inset 0 0 0 1px rgba(214,165,255,.3)}
.jb-avatar-choice-image{position:relative;width:100%;aspect-ratio:1;overflow:hidden;border-radius:8px;background:rgba(255,255,255,.08);display:grid;place-items:center}
.jb-avatar-choice-image img{width:100%;height:100%;object-fit:cover}
.jb-avatar-choice-image.is-broken:after{content:"🐥";font-size:1.2rem}
.jb-avatar-choice small{font-size:.56rem;line-height:1.1;opacity:.8;overflow-wrap:anywhere;text-align:center}
.jb-avatar-remove{display:block;margin-top:.6rem;font-size:.7rem}
'''

if "/* Milo + Mimi profile avatar picker */" in s:
    raise RuntimeError("Avatar picker CSS already exists; refusing duplicate insertion")
s += css
changes[p] = s

# ---------- MIGRATION ----------
migration = ROOT / "migrations/0010_user_profile_default_avatars.sql"
if migration.exists():
    raise RuntimeError("Migration 0010 already exists; refusing to overwrite it")
migration_text = """ALTER TABLE jailbreak_user_profiles
  ADD COLUMN IF NOT EXISTS avatar_id TEXT NOT NULL DEFAULT 'boy-milo-happy',
  ADD COLUMN IF NOT EXISTS avatar_url TEXT NOT NULL DEFAULT '/avatars/milo-happy.png';
"""

# Validate avatar assets before any write.
assets = [
    "milo-happy.png", "milo-wink.png", "milo-laugh.png",
    "milo-in-love.png", "milo-sleepy.png", "mimi-happy.png",
    "mimi-wink.png", "mimi-laugh.png", "mimi-in-love.png",
    "mimi-sleepy.png",
]
for asset in assets:
    f = ROOT / "public/avatars" / asset
    if not f.is_file() or f.stat().st_size == 0:
        raise RuntimeError(f"Avatar asset missing or empty: {f}")

# All anchors and assets passed. Back up every file before writing any changes.
for rel, content in changes.items():
    source = ROOT / rel
    backup = source.with_name(source.name + f".before-milo-mimi-{stamp}")
    shutil.copy2(source, backup)

for rel, content in changes.items():
    (ROOT / rel).write_text(content)

migration.write_text(migration_text)

print("\nPATCH APPLIED:")
for rel in list(changes) + ["migrations/0010_user_profile_default_avatars.sql"]:
    print("  OK", rel)
print("\nTimestamped backups created for all modified source files.")
