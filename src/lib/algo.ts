export type ScoreInput = {
  hearts: number;
  views: number;
  watchMs: number;
  completions: number;
  quickSkips: number;
  buried: boolean;
};

export type Aura = "pink" | "gold" | "blue";
export type Background = "galaxy" | "clouds" | "neon" | "black" | "white" | "cyberpunk";

export type Rankable = {
  id: string;
  creatorId: string;
  createdAt: number;
  score: number;
  buried: boolean;
};

const DAY = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
const HOUR = 60 * 60 * 1000;

export function channelNow(date = new Date()): string {
  return DAY[date.getDay()] ?? "TONIGHT";
}

export function todayKey(date = new Date()): string {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

export function fmt(n: number): string {
  const v = Math.max(0, Math.floor(n));
  if (v >= 1_000_000) {
    const m = v / 1_000_000;
    const s = m >= 10 ? m.toFixed(0) : m.toFixed(1);
    return `${s.replace(/\.0$/, "")}M`;
  }
  if (v >= 10_000) return `${Math.round(v / 1000)}k`;
  if (v >= 1000) return `${(v / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(v);
}

/** Fair score: watch time, hearts per view, completion. No follower boost. */
export function computeScore(c: ScoreInput): number {
  const views = Math.max(c.views, 1);
  const avgSec = c.views === 0 ? 0 : c.watchMs / 1000 / c.views;
  const watchPart = Math.min(avgSec / 7, 1) * 0.5;
  const heartsPart = (c.hearts / views) * 0.3;
  const completionPart = (c.completions / views) * 0.2;
  return watchPart + heartsPart + completionPart;
}

/** Bury only after enough viewers, so one curious skip doesn't kill a loop. */
export function shouldBury(c: ScoreInput): boolean {
  if (c.views < 8) return false;
  const quick = c.quickSkips / c.views;
  const heartsPerView = c.hearts / c.views;
  return quick >= 0.7 || heartsPerView < 0.05;
}

export function rescore<T extends ScoreInput>(clip: T, allowBury: boolean): T {
  const buried = clip.buried || (allowBury && shouldBury(clip));
  return {
    ...clip,
    buried,
    score: buried ? 0 : computeScore(clip),
  };
}

export function electPatch(clips: Rankable[], meId: string, isQueen: boolean, queenCount: number) {
  const since = Date.now() - HOUR;
  const pool = clips.filter((c) => !c.buried && c.createdAt >= since);
  if (!pool.length) return { isQueen: false, queenClipId: null as string | null, queenCount };
  const best = pool.reduce((lead, clip) => {
    if (clip.score > lead.score + 0.0001) return clip;
    if (Math.abs(clip.score - lead.score) < 0.0001 && clip.createdAt > lead.createdAt) return clip;
    return lead;
  });
  const nowQueen = best.creatorId === meId;
  return {
    isQueen: nowQueen,
    queenClipId: best.id,
    queenCount: nowQueen && !isQueen ? queenCount + 1 : queenCount,
  };
}

export function clampName(name: string): string {
  // Intentionally strip ASCII control characters from display names.
  // eslint-disable-next-line no-control-regex
  const clean = name.replace(/[\u0000-\u001F]/g, "");
  return Array.from(clean).slice(0, 24).join("");
}

export function initialOf(name: string): string {
  const chars = Array.from(name.trim());
  const letter = chars.find((ch) => /\p{L}|\p{N}/u.test(ch));
  return (letter ?? chars[0] ?? "J").toUpperCase();
}
