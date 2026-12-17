import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const video = readFileSync("src/routes/api.blob-upload.ts", "utf8");
const avatar = readFileSync("src/routes/api.avatar-upload.ts", "utf8");

test("video completion callback bypasses browser auth but token generation does not", () => {
  assert.ok(video.indexOf("const body = await request.json()") < video.indexOf("assertSameSiteRequest()"));
  assert.match(video, /body\?\.type === "blob\.upload-completed"/);
  assert.match(video, /if \(!isUploadCompleted\) \{\s*assertSameSiteRequest\(\)/);
  assert.match(video, /if \(!creatorIdForToken\)\s*\{\s*throw new Error\("Unauthorized:/);
  assert.match(video, /const creatorId = creatorIdForToken/);
});

test("avatar completion callback bypasses browser auth but token generation requires a session", () => {
  assert.ok(avatar.indexOf("const body = await request.json()") < avatar.indexOf("assertSameSiteRequest()", avatar.indexOf('POST: async')));
  assert.match(avatar, /body\?\.type === "blob\.upload-completed"/);
  assert.match(avatar, /if \(!isUploadCompleted\) \{\s*assertSameSiteRequest\(\)/);
  assert.match(avatar, /onBeforeGenerateToken: async[\s\S]*?if \(!sessionUser\)\s*\{\s*throw new Error\("Unauthorized:/);
});
