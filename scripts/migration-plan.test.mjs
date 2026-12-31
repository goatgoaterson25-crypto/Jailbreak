import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { isMigrationFile, migrationName, pendingMigrations } from "./migration-plan.mjs";
import { projectRoot } from "./with-app-env.mjs";

const AUTH_MIGRATION = "0001_auth.sql";

/**
 * The auth-on copy of the Better Auth schema and its source, or null when the
 * app has not turned sign-in on (the shipped state).
 */
function authSchemaCopy(root) {
  const copy = join(root, "migrations", AUTH_MIGRATION);
  const source = join(root, "migrations/auth", AUTH_MIGRATION);
  if (!existsSync(copy) || !existsSync(source)) return null;
  return { copy: readFileSync(copy, "utf8"), source: readFileSync(source, "utf8") };
}

test("_migrations keys on basename, not path", () => {
  assert.equal(migrationName("/migrations/0002_todos.sql"), "0002_todos.sql");
  assert.equal(migrationName("migrations/auth/0001_auth.sql"), "0001_auth.sql");
  assert.equal(migrationName("0001_auth.sql"), "0001_auth.sql");
});

test("a file already applied from another directory does not re-apply", () => {
  // The auth-on path copies migrations/auth/0001_auth.sql into the globbed
  // directory; a database that already has it must not run it twice.
  assert.deepEqual(pendingMigrations(["/migrations/0001_auth.sql"], ["0001_auth.sql"]), []);
});

test("pending migrations are returned in name order", () => {
  assert.deepEqual(
    pendingMigrations(
      ["/migrations/0003_c.sql", "/migrations/0001_a.sql", "/migrations/0002_b.sql"],
      ["0001_a.sql"],
    ),
    [
      { name: "0002_b.sql", path: "/migrations/0002_b.sql" },
      { name: "0003_c.sql", path: "/migrations/0003_c.sql" },
    ],
  );
});

test("non-.sql entries are dropped (readdir also yields the auth/ directory)", () => {
  assert.equal(isMigrationFile("auth"), false);
  assert.deepEqual(pendingMigrations(["auth", "README.md"], []), []);
});

test("the auth schema ships outside the globbed directory", () => {
  const migrationsDir = join(projectRoot(), "migrations");
  const topLevel = readdirSync(migrationsDir);
  assert.deepEqual(
    pendingMigrations(topLevel, []).map(({ name }) => name),
    [
      "0002_public_clips.sql",
      "0003_guest_upload_limits.sql",
      "0004_profile_avatars.sql",
      "0005_auth.sql",
      "0006_user_profiles_pets.sql",
      "0007_user_profile_handles.sql",
      '0008_creator_competition.sql',
      '0009_competition_rate_limits.sql',
      '0010_persistent_hearts.sql',
      '0010_user_profile_default_avatars.sql',
      '0011_profile_backgrounds.sql',
      '0012_profile_name_drip_showcase.sql',
    ],
  );
  assert.equal(topLevel.includes("0001_auth.sql"), false);
  assert.ok(readdirSync(join(migrationsDir, "auth")).includes("0001_auth.sql"));
});

test("this workspace's auth schema copy is byte-identical to its source", () => {
  // An edited copy diverges silently: basename keying skips it on a database
  // that already ran the original, and applies it on a fresh PGLite preview.
  const pair = authSchemaCopy(projectRoot());
  if (pair === null) return; // sign-in off — nothing has been copied up
  assert.equal(
    pair.copy,
    pair.source,
    "migrations/0001_auth.sql has been edited — it must stay a verbatim copy of migrations/auth/0001_auth.sql",
  );
});

test("the copy check reads both files and catches an edit", () => {
  const root = mkdtempSync(join(tmpdir(), "auth-schema-"));
  mkdirSync(join(root, "migrations/auth"), { recursive: true });
  writeFileSync(join(root, "migrations/auth", AUTH_MIGRATION), "create table t ();\n");
  assert.equal(authSchemaCopy(root), null);

  writeFileSync(join(root, "migrations", AUTH_MIGRATION), "create table t ();\n");
  const same = authSchemaCopy(root);
  assert.equal(same.copy, same.source);

  writeFileSync(join(root, "migrations", AUTH_MIGRATION), "create table t (x int);\n");
  const drifted = authSchemaCopy(root);
  assert.notEqual(drifted.copy, drifted.source);
});

test("competition rate-limit migration creates bounded per-account counters", () => {
  const migration = readFileSync(
    join(projectRoot(), "migrations", "0009_competition_rate_limits.sql"),
    "utf8",
  );
  assert.match(migration, /CREATE TABLE IF NOT EXISTS jailbreak_competition_rate_limits/);
  assert.match(migration, /PRIMARY KEY \(user_id, action\)/);
  assert.match(migration, /CHECK \(action IN \('credit', 'follow'\)\)/);
  assert.match(migration, /CHECK \(request_count >= 0\)/);
});


test("Name Drip migration defines validated profile fields", () => {
  const migration = readFileSync(
    join(projectRoot(), "migrations", "0012_profile_name_drip_showcase.sql"),
    "utf8",
  );
  assert.match(migration, /ADD COLUMN IF NOT EXISTS name_style/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS name_effect/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS name_ornaments JSONB/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS showcase_visibility JSONB/);
  assert.match(migration, /DROP CONSTRAINT IF EXISTS jailbreak_user_profiles_name_style_check/);
  assert.match(migration, /DROP CONSTRAINT IF EXISTS jailbreak_user_profiles_name_effect_check/);
  assert.match(migration, /jsonb_array_length\(name_ornaments\) <= 3/);
  assert.match(migration, /jsonb_typeof\(showcase_visibility\) = 'object'/);
});

test("profile background migration allows all six backgrounds", () => {
  const migration = readFileSync(
    join(projectRoot(), "migrations", "0011_profile_backgrounds.sql"),
    "utf8",
  );
  assert.match(migration, /DROP CONSTRAINT IF EXISTS jailbreak_user_profiles_background_check/);
  assert.match(
    migration,
    /CHECK \(background IN \('galaxy', 'clouds', 'neon', 'black', 'white', 'cyberpunk'\)\)/,
  );
});
