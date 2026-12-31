import { createFileRoute } from "@tanstack/react-router";
import { getSql } from "@/lib/db";
import { assertSameSiteRequest } from "@/lib/auth/isolation.server";
import { getSessionUser } from "@/lib/auth/verify.server";

const PETS = new Set([
  "microduck-classic",
  "microduck-cloud",
  "microduck-shadow",
  "microduck-neon",
  "puppy-miya",
  "kitten-kita",
  "mochi",
  "baby-t-rex",
  "pastel-idol",
  "unicorn",
  "penguin",
  "dragonling",
  "robo-pup",
  "neon-fox",
  "shadow-cat",
  "cyber_bunny",
]);
const OUTFITS = new Set([
  "street-black",
  "cloud-runner",
  "neon-night",
  "royal-glow",
]);
const AURAS = new Set(["pink", "gold", "blue"]);
const BACKGROUNDS = new Set(["galaxy", "clouds", "neon", "black", "white", "cyberpunk"]);
const NAME_STYLES = new Set(["clean", "hailey-serif", "graffiti", "bubble", "chrome", "neon", "marker"]);
const NAME_EFFECTS = new Set(["none", "soft-glow", "outline", "gradient", "subtle-shadow"]);
const DEFAULT_SHOWCASE = {
  careerLikes: true, followers: true, following: true, topVideos: true,
  topFollowers: true, likedVideos: true, topCreators: true, pet: true,
};

function parseJsonValue(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try { return JSON.parse(value); } catch { return null; }
}

function normalizeOrnaments(value: unknown): string[] {
  const parsed = parseJsonValue(value);
  if (!Array.isArray(parsed)) return [];
  return [...new Set(
    parsed.filter((item): item is string =>
      typeof item === "string" && /^[a-z0-9_-]{1,24}$/i.test(item)
    ).map((item) => item.toLowerCase())
  )].slice(0, 3);
}

function normalizeShowcase(value: unknown): typeof DEFAULT_SHOWCASE {
  const parsed = parseJsonValue(value);
  const input = parsed && typeof parsed === "object" && !Array.isArray(parsed)
    ? parsed as Record<string, unknown>
    : {};
  return Object.fromEntries(
    Object.entries(DEFAULT_SHOWCASE).map(([key, fallback]) => [
      key, typeof input[key] === "boolean" ? input[key] : fallback,
    ]),
  ) as typeof DEFAULT_SHOWCASE;
}
const AVATARS: Record<string, string> = {
  "boy-milo-happy": "/avatars/milo-happy.png",
  "boy-milo-wink": "/avatars/milo-wink.png",
  "boy-milo-laugh": "/avatars/milo-laugh.png",
  "boy-milo-in-love": "/avatars/milo-in-love.png",
  "boy-milo-sleepy": "/avatars/milo-sleepy.png",
  "girl-mimi-happy": "/avatars/mimi-happy.png",
  "girl-mimi-wink": "/avatars/mimi-wink.png",
  "girl-mimi-laugh": "/avatars/mimi-laugh.png",
  "girl-mimi-in-love": "/avatars/mimi-in-love.png",
  "girl-mimi-sleepy": "/avatars/mimi-sleepy.png",
};

function cleanText(value: unknown, fallback: string, max: number) {
  return typeof value === "string"
    ? value.trim().replace(/[<>]/g, "").slice(0, max) || fallback
    : fallback;
}

function generatedHandle(userId: string) {
  const suffix = userId.toLowerCase().replace(/[^a-z0-9]/g, "").slice(-8);
  return `member_${suffix.padStart(8, "0")}`;
}

export const Route = createFileRoute("/api/profile")({
  server: {
    handlers: {
      GET: async () => {
        try {
          const user = await getSessionUser();
          if (!user) {
            return Response.json(
              { error: "Sign in to load your profile" },
              { status: 401 },
            );
          }

          const sql = await getSql();
          const rows = await sql.query(
            `SELECT
              user_id AS "userId",
              handle,
              display_name AS "displayName",
              role,
              pet_enabled AS "petEnabled",
              pet_id AS "petId",
              pet_name AS "petName",
              pet_level AS "petLevel",
              pet_xp AS "petXp",
              outfit_id AS "outfitId",
              aura,
              background,
              butterflies,
              sparkles,
              name_drop AS "nameDrop",
              name_style AS "nameStyle",
              name_effect AS "nameEffect",
              name_ornaments AS "nameOrnaments",
              showcase_visibility AS "showcaseVisibility",
              avatar_id AS "avatarId",
              avatar_url AS "avatarUrl"
             FROM jailbreak_user_profiles
             WHERE user_id = $1
             LIMIT 1`,
            [user.id],
          );

          const heartRows = await sql.query(
            `SELECT total_hearts AS "creatorHearts"
             FROM jailbreak_creator_heart_totals
             WHERE creator_id = $1
             LIMIT 1`,
            [user.id],
          );

          return Response.json(
            {
              profile: rows[0] ?? null,
              creatorHearts: Number(heartRows[0]?.creatorHearts ?? 0),
            },
            { headers: { "Cache-Control": "private, no-store" } },
          );
        } catch (error) {
          console.error("[api/profile] GET failed", error);
          return Response.json(
            { error: "Could not load profile" },
            { status: 500 },
          );
        }
      },

      POST: async ({ request }) => {
        try {
          assertSameSiteRequest();
          const user = await getSessionUser();
          if (!user) {
            return Response.json(
              { error: "Sign in to save your profile" },
              { status: 401 },
            );
          }

          const body = await request.json() as Record<string, unknown>;
          const sql = await getSql();

          const existing = await sql.query(
            `SELECT
              handle, display_name, role, pet_enabled, pet_id, pet_name,
              pet_level, pet_xp, outfit_id, aura, background, butterflies,
              sparkles, name_drop, name_style, name_effect,
              name_ornaments, showcase_visibility, avatar_id, avatar_url
             FROM jailbreak_user_profiles
             WHERE user_id = $1
             LIMIT 1`,
            [user.id],
          );
          const existingProfile = existing[0] as Record<string, unknown> | undefined;
          const supplied = (key: string) =>
            Object.prototype.hasOwnProperty.call(body, key);

          const displayName = cleanText(
            supplied("displayName") ? body.displayName : existingProfile?.display_name,
            user.name || "Jailbreak member",
            32,
          );
          const role = supplied("role")
            ? (body.role === "creator" ? "creator" : "discoverer")
            : existingProfile?.role === "creator" ? "creator" : "discoverer";
          const petEnabled = supplied("petEnabled")
            ? body.petEnabled !== false
            : existingProfile?.pet_enabled !== false;

          const requestedPetId = supplied("petId")
            ? String(body.petId)
            : String(existingProfile?.pet_id ?? "microduck-classic");
          const petId = PETS.has(requestedPetId)
            ? requestedPetId
            : "microduck-classic";

          const defaultPetName =
            petId === "shadow-cat" ? "Shadow" :
            petId === "neon-fox" ? "Neon" :
            petId === "robo-pup" ? "Bolt" :
            petId === "dragonling" ? "Ember" :
            petId === "penguin" ? "Pebble" :
            petId === "baby-t-rex" ? "Rexy" :
            petId === "pastel-idol" ? "Lumi" :
            petId === "unicorn" ? "Nova" :
            petId === "mochi" ? "Mochi" :
            petId === "puppy-miya" ? "Miya" :
            petId === "kitten-kita" ? "Kita" :
            petId === "microduck-cloud" ? "Cloud" :
            petId === "microduck-shadow" ? "Shadow" :
            petId === "microduck-neon" ? "Voltage" :
            petId === "cyber_bunny" ? "Glitch" : "Microduck";

          const petName = cleanText(
            supplied("petName") ? body.petName : existingProfile?.pet_name,
            defaultPetName,
            18,
          );
          const petLevel = Math.max(
            1,
            Math.min(999, Math.floor(Number(
              supplied("petLevel") ? body.petLevel : existingProfile?.pet_level
            ) || 1)),
          );
          const petXp = Math.max(
            0,
            Math.min(999999, Math.floor(Number(
              supplied("petXp") ? body.petXp : existingProfile?.pet_xp
            ) || 0)),
          );

          const requestedOutfit = supplied("outfitId")
            ? String(body.outfitId)
            : String(existingProfile?.outfit_id ?? "street-black");
          const outfitId = OUTFITS.has(requestedOutfit)
            ? requestedOutfit
            : "street-black";

          const requestedAura = supplied("aura")
            ? String(body.aura)
            : String(existingProfile?.aura ?? "pink");
          const aura = AURAS.has(requestedAura) ? requestedAura : "pink";

          const requestedBackground = supplied("background")
            ? String(body.background)
            : String(existingProfile?.background ?? "galaxy");
          const background = BACKGROUNDS.has(requestedBackground)
            ? requestedBackground
            : "galaxy";

          const butterflies = supplied("butterflies")
            ? body.butterflies !== false
            : existingProfile?.butterflies !== false;
          const sparkles = supplied("sparkles")
            ? body.sparkles !== false
            : existingProfile?.sparkles !== false;
          const nameDrop = cleanText(
            supplied("nameDrop") ? body.nameDrop : existingProfile?.name_drop,
            "",
            80,
          );

          const requestedNameStyle = supplied("nameStyle")
            ? String(body.nameStyle)
            : String(existingProfile?.name_style ?? "clean");
          const nameStyle = NAME_STYLES.has(requestedNameStyle) ? requestedNameStyle : "clean";

          const requestedNameEffect = supplied("nameEffect")
            ? String(body.nameEffect)
            : String(existingProfile?.name_effect ?? "none");
          const nameEffect = NAME_EFFECTS.has(requestedNameEffect) ? requestedNameEffect : "none";

          const nameOrnaments = normalizeOrnaments(
            supplied("nameOrnaments") ? body.nameOrnaments : existingProfile?.name_ornaments
          );
          const showcaseVisibility = normalizeShowcase(
            supplied("showcaseVisibility")
              ? body.showcaseVisibility
              : existingProfile?.showcase_visibility
          );

          const requestedAvatarId = supplied("avatarId")
            ? String(body.avatarId ?? "")
            : String(existingProfile?.avatar_id ?? "boy-milo-happy");
          const avatarId = Object.prototype.hasOwnProperty.call(AVATARS, requestedAvatarId)
            ? requestedAvatarId
            : "boy-milo-happy";
          const avatarUrl = supplied("avatarId")
            ? AVATARS[avatarId]
            : String(existingProfile?.avatar_url ?? AVATARS[avatarId]);

          const suppliedHandle =
            typeof body.handle === "string" && body.handle.trim()
              ? body.handle.trim().toLowerCase()
              : null;

          const existingHandle =
            typeof existingProfile?.handle === "string"
              ? existingProfile.handle
              : null;

          const handle = suppliedHandle ||
            existingHandle ||
            generatedHandle(user.id);

          if (!/^[a-z0-9_]{3,20}$/.test(handle)) {
            return Response.json(
              {
                error:
                  "Handle must be 3–20 characters using only letters, numbers, and underscores.",
              },
              { status: 400 },
            );
          }

          const collision = await sql.query(
            `SELECT user_id FROM jailbreak_user_profiles
             WHERE LOWER(handle) = LOWER($1) AND user_id <> $2
             LIMIT 1`,
            [handle, user.id],
          );

          if (collision.length) {
            return Response.json(
              { error: "That handle is already taken. Try another one." },
              { status: 409 },
            );
          }

          const now = Date.now();

          await sql.query(
            `INSERT INTO jailbreak_user_profiles (
              user_id, handle, display_name, role, pet_enabled, pet_id,
              pet_name, pet_level, pet_xp, outfit_id, aura, background,
              butterflies, sparkles, name_drop, name_style, name_effect,
              name_ornaments, showcase_visibility, avatar_id, avatar_url, created_at, updated_at
            )
            VALUES (
              $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,
              $16,$17,$18::jsonb,$19::jsonb,$20,$21,$22,$22
            )
            ON CONFLICT (user_id) DO UPDATE SET
              handle = EXCLUDED.handle,
              display_name = EXCLUDED.display_name,
              role = EXCLUDED.role,
              pet_enabled = EXCLUDED.pet_enabled,
              pet_id = EXCLUDED.pet_id,
              pet_name = EXCLUDED.pet_name,
              pet_level = EXCLUDED.pet_level,
              pet_xp = EXCLUDED.pet_xp,
              outfit_id = EXCLUDED.outfit_id,
              aura = EXCLUDED.aura,
              background = EXCLUDED.background,
              butterflies = EXCLUDED.butterflies,
              sparkles = EXCLUDED.sparkles,
              name_drop = EXCLUDED.name_drop,
              name_style = EXCLUDED.name_style,
              name_effect = EXCLUDED.name_effect,
              name_ornaments = EXCLUDED.name_ornaments,
              showcase_visibility = EXCLUDED.showcase_visibility,
              avatar_id = EXCLUDED.avatar_id,
              avatar_url = EXCLUDED.avatar_url,
              updated_at = EXCLUDED.updated_at`,
            [
              user.id, handle, displayName, role, petEnabled, petId,
              petName, petLevel, petXp, outfitId, aura, background,
              butterflies, sparkles, nameDrop, nameStyle, nameEffect,
              JSON.stringify(nameOrnaments), JSON.stringify(showcaseVisibility),
              avatarId, avatarUrl, now,
            ],
          );

          return Response.json(
            { ok: true, userId: user.id, handle },
            { headers: { "Cache-Control": "private, no-store" } },
          );
        } catch (error) {
          const message = error instanceof Error
            ? error.message
            : "Profile save failed";
          const isUniqueConflict =
            message.toLowerCase().includes("unique") ||
            message.toLowerCase().includes("duplicate");

          const status = message.includes("cross-site")
            ? 403
            : isUniqueConflict
              ? 409
              : 500;

          console.error("[api/profile] POST failed", message);
          return Response.json(
            {
              error: isUniqueConflict
                ? "That handle is already taken. Try another one."
                : message,
            },
            { status },
          );
        }
      },
    },
  },
});
