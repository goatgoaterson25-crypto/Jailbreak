import { create } from "zustand";
import { channelNow, clampName, electPatch, rescore, todayKey, type Aura, type Background } from "@/lib/algo";
import { deleteBlob, getBlob } from "@/lib/idb";

export type { Aura, Background };

export type ClipMeta = {
  id: string;
  creatorId: string;
  creatorName: string;
  nameDrop?: string | null;
  nameStyle?: string | null;
  nameEffect?: string | null;
  channel: string;
  createdAt: number;
  expiresAt: number;
  hearts: number;
  creatorHearts?: number;
  views: number;
  watchMs: number;
  completions: number;
  quickSkips: number;
  score: number;
  buried: boolean;
  videoUrl?: string;
  avatarUrl?: string;
};

export type Toast = { id: number; text: string };

type Mode = "upload" | "feed";
export type OnboardingChoice = "creator" | "discoverer" | null;
export type PetMood = "idle" | "excited" | "celebrate" | "curious" | "sleepy" | "love" | "surprised" | "fire";
export type PetProfileState = {
  petEnabled?: boolean;
  petId?: string;
  petName?: string;
  petLevel?: number;
  petXp?: number;
};

export type JailState = {
  ready: boolean;
  mode: Mode;
  meId: string;
  accountId: string | null;
  name: string;
  aura: Aura;
  background: Background;
  butterflies: boolean;
  sparkles: boolean;
  filterUnlocked: boolean;
  filterOn: boolean;
  queenCount: number;
  isQueen: boolean;
  queenClipId: string | null;
  totalHearts: number;
  crowd: number;
  treats: number;
  heartsSinceTreat: number;
  moneyGun: boolean;
  postedDay: string | null;
  follows: string[];
  heartsSent: Record<string, number>;
  clips: ClipMeta[];
  urls: Record<string, string>;
  avatar: string | null;
  defaultAvatarUrl: string;
  toasts: Toast[];
  hydrated: boolean;
  scrollCount: number;
  onboardingDismissed: boolean;
  onboardingChoice: OnboardingChoice;
  petEnabled: boolean;
  petId: string;
  petName: string;
  petLevel: number;
  petXp: number;
  petMood: PetMood;
  petDismissed: boolean;
  publicLoaded: boolean;
  publicError: boolean;
  setPetProfile: (profile: PetProfileState) => void;
  awardPetXp: (amount: number) => void;
  reactPet: (mood: PetMood) => void;
  dismissPetSession: () => void;
  setPetMood: (mood: PetMood) => void;
  setAccountIdentity: (userId: string | null, displayName?: string | null) => void;
  recordSwipe: () => void;
  chooseOnboarding: (choice: Exclude<OnboardingChoice, null>) => void;
  dismissOnboarding: () => void;
  boot: () => Promise<void>;
  refreshPublicClips: () => Promise<ClipMeta[]>;
  setMode: (mode: Mode) => void;
  addFiles: (files: File[]) => Promise<void>;
  setName: (name: string) => void;
  addEmoji: (emoji: string) => void;
  setAura: (aura: Aura) => void;
  setBackground: (background: Background) => void;
  toggleButterflies: () => void;
  toggleSparkles: () => void;
  toggleFilter: () => void;
  setAvatar: (image: Blob) => Promise<void>;
  setDefaultAvatarUrl: (url: string) => void;
  clearUploadedAvatar: () => Promise<void>;
  spam: (clipId: string, n?: number) => void;
  followCreator: (creatorId: string) => void;
  unfollowCreator: (creatorId: string) => void;
  beginView: (clipId: string) => void;
  endView: (clipId: string, watchMs: number, completed: boolean) => void;
  pushToast: (text: string) => void;
  dismissToast: (id: number) => void;
};

const DEFAULT_AVATAR_URLS = new Set([
  "/avatars/milo-happy.png", "/avatars/milo-wink.png",
  "/avatars/milo-laugh.png", "/avatars/milo-in-love.png",
  "/avatars/milo-sleepy.png", "/avatars/mimi-happy.png",
  "/avatars/mimi-wink.png", "/avatars/mimi-laugh.png",
  "/avatars/mimi-in-love.png", "/avatars/mimi-sleepy.png",
]);

const STORAGE_KEY = "jailbreak-v1";
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_BYTES = 150 * 1024 * 1024;

let toastSeq = 1;

function nid(): number {
  toastSeq += 1;
  return toastSeq;
}

function toast(list: Toast[], text: string): Toast[] {
  return [...list, { id: nid(), text }].slice(-4);
}

type Saved = {
  meId?: string;
  accountId?: string | null;
  name?: string;
  aura?: Aura;
  background?: Background;
  butterflies?: boolean;
  sparkles?: boolean;
  filterUnlocked?: boolean;
  filterOn?: boolean;
  queenCount?: number;
  isQueen?: boolean;
  totalHearts?: number;
  crowd?: number;
  treats?: number;
  heartsSinceTreat?: number;
  moneyGun?: boolean;
  postedDay?: string | null;
  follows?: string[];
  heartsSent?: Record<string, number>;
  clips?: ClipMeta[];
  avatar?: string | null;
  defaultAvatarUrl?: string;
  mode?: Mode;
  scrollCount?: number;
  onboardingDismissed?: boolean;
  onboardingChoice?: OnboardingChoice;
  petEnabled?: boolean;
  petId?: string;
  petName?: string;
  petLevel?: number;
  petXp?: number;
};

const GUEST_ID_RE = /^guest_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function createGuestId(): string {
  return `guest_${crypto.randomUUID()}`;
}

function normalizeGuestId(value: unknown): string {
  return typeof value === "string" && GUEST_ID_RE.test(value)
    ? value
    : createGuestId();
}

function loadSaved(): Saved | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Saved;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function persist(s: JailState) {
  if (typeof localStorage === "undefined" || !s.ready) return;
  const data: Saved = {
    meId: s.meId,
    accountId: s.accountId,
    name: s.name,
    aura: s.aura,
    background: s.background,
    butterflies: s.butterflies,
    sparkles: s.sparkles,
    filterUnlocked: s.filterUnlocked,
    filterOn: s.filterOn,
    queenCount: s.queenCount,
    isQueen: s.isQueen,
    totalHearts: s.totalHearts,
    crowd: s.crowd,
    treats: s.treats,
    heartsSinceTreat: s.heartsSinceTreat,
    moneyGun: s.moneyGun,
    postedDay: s.postedDay,
    follows: s.follows,
    heartsSent: s.heartsSent,
    clips: s.clips,
    avatar: s.avatar,
    defaultAvatarUrl: s.defaultAvatarUrl,
    mode: s.mode,
    scrollCount: s.scrollCount,
    onboardingDismissed: s.onboardingDismissed,
    onboardingChoice: s.onboardingChoice,
    petEnabled: s.petEnabled,
    petId: s.petId,
    petName: s.petName,
    petLevel: s.petLevel,
    petXp: s.petXp,
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    /* quota — tonight still works in memory */
  }
}

function isVideo(file: File): boolean {
  if (file.type.startsWith("video/")) return true;
  return /\.(mp4|mov|webm|m4v|mkv|avi)$/i.test(file.name);
}

function asClip(value: unknown): ClipMeta | null {
  if (!value || typeof value !== "object") return null;
  const c = value as Partial<ClipMeta>;
  const createdAt = Number(c.createdAt);
  const expiresAt = Number(c.expiresAt);
  if (
    typeof c.id !== "string" ||
    !c.id ||
    !Number.isFinite(createdAt) ||
    !Number.isFinite(expiresAt)
  ) return null;
  return {
    id: c.id,
    creatorId: typeof c.creatorId === "string" ? c.creatorId : "me",
    creatorName: typeof c.creatorName === "string" ? c.creatorName : "anya 🦋✨",
    channel: typeof c.channel === "string" ? c.channel : "TONIGHT",
    createdAt,
    expiresAt,
    hearts: Number(c.hearts) || 0,
    creatorHearts: Number(c.creatorHearts) || 0,
    views: Number(c.views) || 0,
    watchMs: Number(c.watchMs) || 0,
    completions: Number(c.completions) || 0,
    quickSkips: Number(c.quickSkips) || 0,
    score: Number(c.score) || 0,
    buried: Boolean(c.buried),
    videoUrl: typeof c.videoUrl === "string" ? c.videoUrl : undefined,
    avatarUrl: typeof c.avatarUrl === "string" ? c.avatarUrl : undefined,
  };
}

function withUnlock(
  treats: number,
  moneyGun: boolean,
  filterUnlocked: boolean,
  filterOn: boolean,
  toasts: Toast[],
): { moneyGun: boolean; filterUnlocked: boolean; filterOn: boolean; toasts: Toast[] } {
  if (treats >= 3 && !moneyGun) {
    return {
      moneyGun: true,
      filterUnlocked: true,
      filterOn: true,
      toasts: toast(
        toast(toasts, "do good get treat — new filter unlocked"),
        "ugh i wanna be queen — UNLOCKED: money gun rain! Hold 2 fingers",
      ),
    };
  }
  return { moneyGun, filterUnlocked, filterOn, toasts };
}

function creatorLabel(s: JailState, clip: ClipMeta): string {
  return clip.creatorId === s.meId ? s.name : clip.creatorName;
}

async function hydrateClips(
  ids: string[],
  set: (partial: Partial<JailState> | ((s: JailState) => Partial<JailState>)) => void,
  get: () => JailState,
) {
  for (const id of ids) {
    try {
      const blob = await getBlob(id);
      if (!blob) {
        set((s) => ({ clips: s.clips.filter((c) => c.id !== id) }));
        continue;
      }
      const url = URL.createObjectURL(blob);
      if (!get().clips.some((c) => c.id === id)) {
        URL.revokeObjectURL(url);
        continue;
      }
      set((s) => ({ urls: { ...s.urls, [id]: url } }));
    } catch {
      set((s) => ({ clips: s.clips.filter((c) => c.id !== id) }));
    }
  }
}


async function refreshPublicClips(
  set: (partial: Partial<JailState> | ((s: JailState) => Partial<JailState>)) => void,
  get: () => JailState,
): Promise<ClipMeta[]> {
  try {
    const response = await fetch("/api/clips", { cache: "no-store" });
    if (!response.ok) {
      set({ publicLoaded: true, publicError: true });
      return [];
    }
    const data = await response.json() as { clips?: Array<ClipMeta & { isMine?: boolean }> };
    const state = get();
    const remote = (data.clips ?? [])
      .map((item) => asClip({
        ...item,
        creatorId: item.isMine || state.clips.some(
          (localClip) => localClip.id === item.id && localClip.creatorId === state.meId,
        ) ? state.meId : item.creatorId,
      }))
      .filter((clip): clip is ClipMeta => !!clip && !!clip.videoUrl);

    set((current) => {
      const ids = new Set(remote.map((clip) => clip.id));
      const clips = [...remote, ...current.clips.filter((clip) => !ids.has(clip.id))]
        .sort((a, b) => b.createdAt - a.createdAt);
      const urls = { ...current.urls };
      for (const clip of remote) urls[clip.id] = clip.videoUrl!;
      return {
        clips,
        urls,
        mode: clips.length && current.mode === "upload" ? "feed" : current.mode,
        publicLoaded: true,
        publicError: false,
      };
    });
    return remote;
  } catch (error) {
    console.error("[store] public feed refresh failed", error);
    set({ publicLoaded: true, publicError: true });
    return [];
  }
}

const seed: Omit<
  JailState,
  | "boot"
  | "recordSwipe"
  | "chooseOnboarding"
  | "dismissOnboarding"
  | "refreshPublicClips"
  | "setDefaultAvatarUrl"
  | "clearUploadedAvatar"
  | "setAccountIdentity"
  | "setMode"
  | "addFiles"
  | "setName"
  | "addEmoji"
  | "setAura"
  | "setBackground"
  | "toggleButterflies"
  | "toggleSparkles"
  | "toggleFilter"
  | "setAvatar"
  | "spam"
  | "followCreator"
  | "unfollowCreator"
  | "beginView"
  | "endView"
  | "pushToast"
  | "dismissToast"
  | "setPetProfile"
  | "awardPetXp"
  | "reactPet"
  | "dismissPetSession"
  | "setPetMood"
> = {
  ready: false,
  mode: "feed",
  meId: "local",
  accountId: null,
  name: "anya 🦋✨",
  aura: "pink",
  background: "galaxy",
  butterflies: false,
  sparkles: false,
  filterUnlocked: false,
  filterOn: false,
  queenCount: 0,
  isQueen: false,
  queenClipId: null,
  totalHearts: 0,
  crowd: 0,
  treats: 0,
  heartsSinceTreat: 0,
  moneyGun: false,
  postedDay: null,
  follows: [],
  heartsSent: {},
  clips: [],
  urls: {},
  avatar: null,
  defaultAvatarUrl: "/avatars/milo-happy.png",
  toasts: [],
  hydrated: false,
  scrollCount: 0,
  onboardingDismissed: false,
  onboardingChoice: null,
  petEnabled: false,
  petId: "microduck-classic",
  petName: "Mochi",
  petLevel: 1,
  petXp: 0,
  petMood: "idle",
  petDismissed: false,
  publicLoaded: false,
  publicError: false,
};

export const useJail = create<JailState>((set, get) => ({
  ...seed,
  ready: true,

  boot: () => {
    if (get().hydrated) return Promise.resolve();
    const saved = loadSaved();
    const savedAccountId = typeof saved?.accountId === "string" ? saved.accountId : null;
    const previousMeId = saved?.meId;
    const meId = savedAccountId || normalizeGuestId(previousMeId);
    const legacyGuestId = !savedAccountId && typeof previousMeId === "string" && previousMeId !== meId
      ? previousMeId
      : null;
    const now = Date.now();
    const parsed = (saved?.clips ?? [])
      .map(asClip)
      .filter((c): c is ClipMeta => !!c)
      .map((clip) => legacyGuestId && clip.creatorId === legacyGuestId
        ? { ...clip, creatorId: meId }
        : clip);
    const expired = parsed.filter((c) => c.expiresAt <= now);
    const fresh = parsed.filter((c) => c.expiresAt > now);
    for (const clip of expired) void deleteBlob(clip.id).catch(() => undefined);

    set((current) => {
      const extra = current.clips.filter((c) => !fresh.some((f) => f.id === c.id));
      const clips = [...extra, ...fresh];
      const queen = electPatch(clips, meId, Boolean(saved?.isQueen), Number(saved?.queenCount) || 0);
      const mode: Mode =
        clips.length === 0
          ? "feed"
          : extra.length
            ? current.mode
            : saved?.mode === "upload"
              ? "upload"
              : "feed";
      return {
        hydrated: true,
        ready: true,
        meId,
        accountId: typeof saved?.accountId === "string" ? saved.accountId : null,
        name: clampName(saved?.name || current.name) || "anya 🦋✨",
        aura: saved?.aura === "gold" || saved?.aura === "blue" || saved?.aura === "pink" ? saved.aura : current.aura,
        background:
          saved?.background === "clouds" || saved?.background === "neon" || saved?.background === "black" || saved?.background === "white" || saved?.background === "cyberpunk" || saved?.background === "galaxy"
            ? saved.background
            : current.background,
        butterflies: saved ? Boolean(saved.butterflies) : current.butterflies,
        sparkles: saved ? Boolean(saved.sparkles) : current.sparkles,
        filterUnlocked: saved ? Boolean(saved.filterUnlocked) : current.filterUnlocked,
        filterOn: saved ? Boolean(saved.filterOn) : current.filterOn,
        queenCount: queen.queenCount,
        isQueen: queen.isQueen,
        queenClipId: queen.queenClipId,
        totalHearts: Number(saved?.totalHearts) || current.totalHearts,
        crowd: Number(saved?.crowd) || current.crowd,
        treats: Math.min(3, Number(saved?.treats) || current.treats),
        heartsSinceTreat: Number(saved?.heartsSinceTreat) || current.heartsSinceTreat,
        moneyGun: saved ? Boolean(saved.moneyGun) : current.moneyGun,
        postedDay: saved?.postedDay ?? current.postedDay,
        follows: Array.isArray(saved?.follows) ? saved.follows.filter((id) => typeof id === "string") : current.follows,
        heartsSent: saved?.heartsSent && typeof saved.heartsSent === "object" ? saved.heartsSent : current.heartsSent,
        clips,
        urls: {
          ...current.urls,
          ...Object.fromEntries(
            fresh
              .filter((clip) => clip.videoUrl)
              .map((clip) => [clip.id, clip.videoUrl!]),
          ),
        },
        avatar: typeof saved?.avatar === "string" ? saved.avatar : current.avatar,
      defaultAvatarUrl: typeof saved?.defaultAvatarUrl === "string" && DEFAULT_AVATAR_URLS.has(saved.defaultAvatarUrl)
        ? saved.defaultAvatarUrl : "/avatars/milo-happy.png",
        toasts: current.toasts,
        mode,
        scrollCount: Math.max(0, Number(saved?.scrollCount) || 0),
        onboardingDismissed: Boolean(saved?.onboardingDismissed),
        onboardingChoice:
          saved?.onboardingChoice === "creator" || saved?.onboardingChoice === "discoverer"
            ? saved.onboardingChoice
            : null,
        petEnabled: Boolean(saved?.petEnabled),
        petId: typeof saved?.petId === "string" ? saved.petId : "microduck-classic",
        petName: typeof saved?.petName === "string" ? saved.petName : "Mochi",
        petLevel: Math.max(1, Number(saved?.petLevel) || 1),
        petXp: Math.max(0, Number(saved?.petXp) || 0),
        petDismissed: (() => {
          try { return sessionStorage.getItem("jailbreak.microduck-dismissed") === "1"; }
          catch { return false; }
        })(),
      };
    });

    const ids = fresh.filter((c) => !c.videoUrl).map((c) => c.id);
    if (ids.length) void hydrateClips(ids, set, get);
    void refreshPublicClips(set, get);
    return Promise.resolve();
  },

  refreshPublicClips: () => refreshPublicClips(set, get),

  setMode: (mode) => set({ mode }),

  setPetProfile: (profile) => set((s) => ({
    petEnabled: profile.petEnabled ?? s.petEnabled,
    petId: profile.petId ?? s.petId,
    petName: profile.petName ?? s.petName,
    petLevel: Math.max(1, profile.petLevel ?? s.petLevel),
    petXp: Math.max(0, profile.petXp ?? s.petXp),
  })),

  awardPetXp: (amount) => set((s) => {
    if (!s.petEnabled || !Number.isFinite(amount) || amount <= 0) return s;
    const petXp = s.petXp + Math.min(100, Math.floor(amount));
    return { petXp, petLevel: Math.max(s.petLevel, Math.floor(petXp / 100) + 1) };
  }),

  reactPet: (mood) => set({ petMood: mood }),

  setPetMood: (mood) => set({ petMood: mood }),

  dismissPetSession: () => {
    try { sessionStorage.setItem("jailbreak.microduck-dismissed", "1"); } catch { /* Storage may be unavailable in this browser context. */ }
    set({ petDismissed: true });
  },
  setAccountIdentity: (userId, displayName) =>
    set((s) => {
      if (userId) {
        if (s.accountId === userId && s.meId === userId) return s;
        return {
          accountId: userId,
          meId: userId,
          name: clampName(displayName || s.name) || s.name,
          avatar: s.accountId === userId ? s.avatar : null,
          defaultAvatarUrl: s.accountId === userId ? s.defaultAvatarUrl : "/avatars/milo-happy.png",
        };
      }
      if (!s.accountId) return s;
      return {
        accountId: null,
        meId: createGuestId(),
        avatar: null,
        defaultAvatarUrl: "/avatars/milo-happy.png",
      };
    }),
  recordSwipe: () => set((s) => {
    const petXp = s.petXp + (s.petEnabled ? 1 : 0);
    return {
      scrollCount: s.scrollCount + 1,
      ...(s.petEnabled ? { petXp, petLevel: Math.max(s.petLevel, Math.floor(petXp / 100) + 1) } : {}),
    };
  }),
  chooseOnboarding: (choice) => set({ onboardingChoice: choice }),
  dismissOnboarding: () => set({ onboardingDismissed: true }),

  addFiles: async (files) => {
    if (!get().accountId) {
      get().pushToast("Create an account before posting videos");
      return;
    }
    const videos = files.filter(isVideo);
    if (!videos.length) {
      get().pushToast("pick a video from your camera roll");
      return;
    }

    const ok = videos.filter((file) => file.size > 0 && file.size <= MAX_BYTES);
    if (ok.length !== videos.length) {
      get().pushToast("skipped an empty video or one over 150MB");
    }
    if (!ok.length) return;

    // Resolve the server-owned identity before creating upload metadata.
    let uploadIdentity: { creatorId: string; authenticated: boolean };
    try {
      const response = await fetch("/api/guest-identity", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });

      if (!response.ok) {
        throw new Error(`Identity service returned ${response.status}`);
      }

      const result = await response.json() as {
        creatorId?: unknown;
        authenticated?: unknown;
      };

      if (
        typeof result.creatorId !== "string" ||
        typeof result.authenticated !== "boolean"
      ) {
        throw new Error("Identity service returned invalid data");
      }

      uploadIdentity = {
        creatorId: result.creatorId,
        authenticated: result.authenticated,
      };
    } catch {
      get().pushToast("couldn't verify your upload identity — try again");
      return;
    }

    set({
      meId: uploadIdentity.creatorId,
      accountId: uploadIdentity.authenticated
        ? uploadIdentity.creatorId
        : null,
    });

    const s0 = get();
    const channel = channelNow();
    const made: ClipMeta[] = [];
    const urls = { ...s0.urls };

    for (const file of ok) {
      const id = crypto.randomUUID();
      const now = Date.now();

      try {

        const contentType = file.type || "video/mp4";
        const send = async (body: object) => {
          const r = await fetch("/api/tigris-upload", {
            method:"POST", credentials:"same-origin",
            headers:{"Content-Type":"application/json"},
            body:JSON.stringify(body)
          });
          const j = await r.json();
          if (!r.ok) throw new Error(j.error || "Tigris request failed");
          return j;
        };
        const metadata = {kind:"clip",id,creatorName:s0.name,channel,
          byteSize:file.size,contentType};
        const prepared = await send({...metadata,action:"prepare"});
        const uploaded = await fetch(prepared.uploadUrl,{
          method:"PUT",headers:{"Content-Type":contentType},body:file
        });
        if (!uploaded.ok) throw new Error("Tigris upload failed: "+uploaded.status);
        const completed = await send({...metadata,action:"complete"});
        const blob = {url:completed.videoUrl};

        const clip: ClipMeta = {
          id,
          creatorId: s0.meId,
          creatorName: s0.name,
          channel,
          createdAt: now,
          expiresAt: now + DAY_MS,
          hearts: 0,
          views: 0,
          watchMs: 0,
          completions: 0,
          quickSkips: 0,
          score: 0.2,
          buried: false,
          videoUrl: blob.url,
        };

        urls[id] = blob.url;
        made.push(clip);
      } catch (error) {
        console.error("[store] video upload failed", error);
        get().pushToast("upload failed — check your connection and try again");
      }
    }

    if (!made.length) return;

    set((state) => {
      let toasts = state.toasts;
      let treats = state.treats;
      let postedDay = state.postedDay;
      const day = todayKey();

      if (postedDay !== day && treats < 3) {
        treats += 1;
        postedDay = day;
        toasts = toast(toasts, "posted treat +1 🐾");
      } else if (postedDay !== day) {
        postedDay = day;
      }

      const unlocked = withUnlock(
        treats, state.moneyGun, state.filterUnlocked, state.filterOn, toasts,
      );
      const clips = [...made, ...state.clips];
      const queen = electPatch(clips, state.meId, state.isQueen, state.queenCount);
      let nextToasts = unlocked.toasts;

      if (queen.queenCount > state.queenCount) {
        nextToasts = toast(nextToasts, `you're queen of ${channel.toLowerCase()}`);
      }

      const petXp = state.petXp + (state.petEnabled ? 25 : 0);
      return {
        clips,
        petXp,
        petLevel: Math.max(state.petLevel, Math.floor(petXp / 100) + 1),
        petMood: state.petEnabled ? "celebrate" as const : state.petMood,
        urls: { ...state.urls, ...urls },
        mode: "feed" as Mode,
        treats,
        postedDay,
        toasts: nextToasts,
        moneyGun: unlocked.moneyGun,
        filterUnlocked: unlocked.filterUnlocked,
        filterOn: unlocked.filterOn,
        ...queen,
      };
    });

    // Wait for the server callback to register the uploaded clips.
    const uploadedIds = new Set(made.map((clip) => clip.id));
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const synced = await refreshPublicClips(set, get);
      if ([...uploadedIds].every((id) => synced.some((clip) => clip.id === id))) {
        break;
      }
      if (attempt < 9) {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }
  },

  setName: (name) => set({ name: clampName(name) }),

  addEmoji: (emoji) =>
    set((s) => {
      if (s.name.includes(emoji)) return s;
      return { name: clampName(`${s.name} ${emoji}`.trim()) };
    }),

  setAura: (aura) => set({ aura }),
  setBackground: (background) => set({ background }),
  toggleButterflies: () => set((s) => ({ butterflies: !s.butterflies })),
  toggleSparkles: () => set((s) => ({ sparkles: !s.sparkles })),
  toggleFilter: () =>
    set((s) => {
      if (!s.filterUnlocked) return s;
      return { filterOn: !s.filterOn };
    }),
  setDefaultAvatarUrl: (url) => set({
    defaultAvatarUrl: DEFAULT_AVATAR_URLS.has(url) ? url : "/avatars/milo-happy.png",
  }),
  clearUploadedAvatar: async () => {
    const current = get();
    if (!current.accountId) throw new Error("Sign in to remove a profile photo");
    const response = await fetch("/api/avatar-upload", {
      method: "DELETE", credentials: "same-origin",
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Could not remove profile photo");
    set({ avatar: null });
  },
  setAvatar: async (image) => {
    const current=get();
    if(!current.accountId) throw new Error("Sign in to save a profile photo");
    if(!image.size || image.size>2097152) throw new Error("Profile photo must be under 2 MB");
    const send=async(action:string)=>{
      const r=await fetch("/api/tigris-upload",{
        method:"POST",credentials:"same-origin",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action,kind:"avatar",creatorName:current.name,
          byteSize:image.size,contentType:"image/jpeg"})
      });
      const j=await r.json();
      if(!r.ok)throw new Error(j.error||"Avatar upload failed");
      return j;
    };
    const prepared=await send("prepare");
    const uploaded=await fetch(prepared.uploadUrl,{
      method:"PUT",headers:{"Content-Type":"image/jpeg"},body:image
    });
    if(!uploaded.ok)throw new Error("Tigris avatar upload failed");
    const completed=await send("complete");
    set({avatar:completed.avatarUrl});
  },

  spam: (clipId, n = 1) =>
    set((s) => {
      const clip = s.clips.find((c) => c.id === clipId);
      if (!clip || n <= 0) return s;
      const heartsSent = { ...s.heartsSent, [clip.creatorId]: (s.heartsSent[clip.creatorId] ?? 0) + n };
      let toasts = s.toasts;
      let treats = s.treats;
      let heartsSinceTreat = s.heartsSinceTreat + n;
      while (heartsSinceTreat >= 50 && treats < 3) {
        heartsSinceTreat -= 50;
        treats += 1;
        toasts = toast(toasts, "queen energy treat +1");
      }
      const unlocked = withUnlock(treats, s.moneyGun, s.filterUnlocked, s.filterOn, toasts);
      const clips = s.clips.map((c) => (
        c.id === clipId
          ? rescore({
              ...c,
              hearts: c.hearts + n,
              creatorHearts: (c.creatorHearts ?? 0) + n,
            }, false)
          : c
      ));
      const queen = electPatch(clips, s.meId, s.isQueen, s.queenCount);
      let nextToasts = unlocked.toasts;
      if (queen.queenCount > s.queenCount) {
        nextToasts = toast(nextToasts, `you're queen of ${channelNow().toLowerCase()}`);
      }
      return {
        clips,
        totalHearts: s.totalHearts + n,
        heartsSinceTreat,
        treats,
        heartsSent,
        toasts: nextToasts,
        moneyGun: unlocked.moneyGun,
        filterUnlocked: unlocked.filterUnlocked,
        filterOn: unlocked.filterOn,
        ...queen,
      };
    }),

  followCreator: (creatorId) =>
    set((s) => {
      if (!s.accountId || !creatorId || creatorId === s.meId || s.follows.includes(creatorId)) return s;
      const clip = s.clips.find((item) => item.creatorId === creatorId);
      const label = clip ? creatorLabel(s, clip) : "creator";
      const petXp = s.petXp + (s.petEnabled ? 10 : 0);
      return {
        follows: [...s.follows, creatorId],
        petXp,
        petLevel: Math.max(s.petLevel, Math.floor(petXp / 100) + 1),
        petMood: s.petEnabled ? "curious" as const : s.petMood,
        crowd: s.crowd + 1,
        toasts: toast(s.toasts, `Following ${label} 🦋`),
      };
    }),

  unfollowCreator: (creatorId) =>
    set((s) => {
      if (!s.accountId || !creatorId || !s.follows.includes(creatorId)) return s;
      return {
        follows: s.follows.filter((id) => id !== creatorId),
        crowd: Math.max(0, s.crowd - 1),
      };
    }),

  beginView: (clipId) =>
    set((s) => ({
      clips: s.clips.map((c) => (c.id === clipId ? { ...c, views: c.views + 1 } : c)),
    })),

  endView: (clipId, watchMs, completed) =>
    set((s) => {
      const clips = s.clips.map((c) => {
        if (c.id !== clipId) return c;
        const quick = watchMs >= 200 && watchMs < 1500 ? 1 : 0;
        return rescore(
          {
            ...c,
            watchMs: c.watchMs + Math.max(0, watchMs),
            completions: c.completions + (completed ? 1 : 0),
            quickSkips: c.quickSkips + quick,
          },
          true,
        );
      });
      const queen = electPatch(clips, s.meId, s.isQueen, s.queenCount);
      return { clips, ...queen };
    }),

  pushToast: (text) => set((s) => ({ toasts: toast(s.toasts, text) })),
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

useJail.subscribe((state) => {
  persist(state);
});
