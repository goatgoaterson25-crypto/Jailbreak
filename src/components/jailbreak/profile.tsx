import type { PointerEvent as ReactPointerEvent } from "react";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { channelNow, fmt, initialOf, type Aura, type Background } from "@/lib/algo";
import { useJail, type ClipMeta } from "@/lib/store";
import { ProfileAccountHub } from "./profile-account-hub";
import { useCurrentUserState } from "@/lib/auth/use-current-user";

const CHIPS = ["🦋", "✨", "💅", "🌙", "🌸"];
const BACKGROUNDS: Background[] = ["galaxy", "clouds", "neon", "black", "white", "cyberpunk"];
const BACKGROUND_SURFACE_THEME: Record<Background, "light" | "dark"> = {
  galaxy: "dark",
  clouds: "dark",
  neon: "dark",
  black: "dark",
  white: "light",
  cyberpunk: "dark",
};
const AURAS: Aura[] = ["pink", "gold", "blue"];

export function Overlays({ butterflies, sparkles }: { butterflies: boolean; sparkles: boolean }) {
  if (!butterflies && !sparkles) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-[15] overflow-hidden" aria-hidden>
      {butterflies
        ? [0, 1, 2, 3, 4].map((i) => (
            <span key={i} className={`bf bf-${i}`}>
              🦋
            </span>
          ))
        : null}
      {sparkles
        ? [0, 1, 2, 3, 4, 5].map((i) => (
            <span key={i} className={`sp sp-${i}`}>
              ✨
            </span>
          ))
        : null}
    </div>
  );
}

export function AuraOrb({
  size,
  queen,
  label,
  meter,
  hot,
  onPress,
  avatarUrl,
  displayName,
}: {
  size: "sm" | "lg";
  queen: boolean;
  label: string;
  meter?: number;
  hot?: boolean;
  onPress?: () => void;
  avatarUrl?: string | null;
  displayName?: string;
}) {
  const aura = useJail((s) => s.aura);
  const ownAvatar = useJail((s) => s.avatar);
  const defaultAvatarUrl = useJail((s) => s.defaultAvatarUrl);
  const name = useJail((s) => s.name);
  const setAvatar = useJail((s) => s.setAvatar);
  const pushToast = useJail((s) => s.pushToast);
  const avatar = avatarUrl === undefined ? (ownAvatar || defaultAvatarUrl) : avatarUrl;
  const face = avatar ? <img src={avatar} alt="" /> : initialOf(displayName ?? name);
  const ring =
    typeof meter === "number" ? (
      <svg className={hot ? "meter hot" : "meter"} viewBox="0 0 60 60" aria-hidden>
        <circle
          cx="30"
          cy="30"
          r="28"
          fill="none"
          stroke="currentColor"
          strokeWidth={hot ? 2.6 : 1.6}
          strokeDasharray={175.9}
          strokeDashoffset={hot ? 0 : 175.9 - 175.9 * Math.max(0, Math.min(meter, 1))}
          strokeLinecap="round"
        />
      </svg>
    ) : null;
  const body = (
    <>
      <span className="aura-wrap" aria-hidden>
        <span className={`aura aura-${queen ? "gold" : aura}`} />
      </span>
      <span className="orb-face">{face}</span>
      {ring}
      <span className="online-dot" aria-hidden />
      {queen ? (
        <span className="crown-badge" aria-hidden>
          👑
        </span>
      ) : null}
    </>
  );

  if (onPress) {
    return (
      <button
        type="button"
        data-chrome-hit
        className={queen ? `orb orb-${size} queen` : `orb orb-${size}`}
        aria-label={label}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onPress();
        }}
      >
        {body}
      </button>
    );
  }

  return (
    <label className={queen ? `orb orb-${size} queen` : `orb orb-${size}`} aria-label={label}>
      <input
        className="file-cover"
        type="file"
        accept="image/*"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          void shrinkAvatar(file)
            .then((image) => setAvatar(image))
            .then(() => pushToast("Profile photo updated"))
            .catch((error) => {
              console.error("[profile] avatar upload failed", error);
              pushToast(error instanceof Error ? error.message : "Photo upload failed");
            });
        }}
      />
      {body}
    </label>
  );
}

async function shrinkAvatar(file: File): Promise<Blob> {
  if (!file.size) throw new Error("The selected photo is empty");
  if (file.size > 20 * 1024 * 1024) {
    throw new Error("Choose a photo smaller than 20 MB");
  }

  let source: CanvasImageSource;
  let width = 0;
  let height = 0;
  let bitmap: ImageBitmap | null = null;
  let objectUrl: string | null = null;

  try {
    try {
      bitmap = await createImageBitmap(file);
      source = bitmap;
      width = bitmap.width;
      height = bitmap.height;
    } catch {
      // Android browsers can reject some picker images in createImageBitmap.
      objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.src = objectUrl;

      try {
        await img.decode();
      } catch {
        throw new Error(
          "This photo format cannot be decoded by your browser. Open it in your gallery and save or export it as JPG, then try again."
        );
      }

      source = img;
      width = img.naturalWidth;
      height = img.naturalHeight;
    }

    if (!width || !height) {
      throw new Error("The selected photo has invalid dimensions");
    }

    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not process this photo");

    const side = Math.min(width, height);
    ctx.drawImage(
      source,
      (width - side) / 2,
      (height - side) / 2,
      side,
      side,
      0,
      0,
      256,
      256,
    );

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => blob
          ? resolve(blob)
          : reject(new Error("Could not convert this photo to JPEG")),
        "image/jpeg",
        0.82,
      );
    });
  } finally {
    bitmap?.close();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}


type CompetitionEntry = {
  creatorId?: string;
  creatorName?: string;
  supporterId?: string;
  supporterName?: string;
  supporterCount?: number | string;
  creditCount?: number | string;
  followerCount?: number | string;
  recentSupporters?: number | string;
  previousSupporters?: number | string;
  supporterGrowth?: number | string;
  firstFollowedAt?: number | string;
};

type CompetitionData = {
  mostLiked: CompetitionEntry[];
  mostFollowed: CompetitionEntry[];
  longestFollowing: CompetitionEntry[];
  risingCreators: CompetitionEntry[];
  myFollows: { creatorId: string; firstFollowedAt: number | string }[];
  myFollowers: {
    followerId: string;
    followerName: string;
    avatarUrl?: string | null;
    firstFollowedAt: number | string;
  }[];
  risingWindow: {
    recent: string;
    comparison: string;
    calculation: string;
  };
};

type CompetitionTab = "liked" | "followed" | "loyalty" | "rising";

type CreatorPreview = {
  creatorId: string;
  displayName: string;
  role: string;
  avatarUrl?: string | null;
  followerCount: number | string;
  isFollowing: boolean;
  isSelf: boolean;
};

function CompetitionPanel() {
  const [tab, setTab] = useState<CompetitionTab>("liked");
  const [data, setData] = useState<CompetitionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedCreatorId, setSelectedCreatorId] = useState("");
  const [selectedProfile, setSelectedProfile] = useState<CreatorPreview | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState("");

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch("/api/competition", {
          credentials: "same-origin",
          headers: { Accept: "application/json" },
        });
        if (!response.ok) throw new Error("Competition standings are unavailable.");
        const result = await response.json() as CompetitionData;
        if (active) setData(result);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load standings.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => { active = false; };
  }, [refreshKey]);

  useEffect(() => {
    if (!selectedCreatorId) {
      setSelectedProfile(null);
      setProfileError("");
      return;
    }

    let active = true;
    setProfileLoading(true);
    setProfileError("");
    setSelectedProfile(null);

    fetch(`/api/competition?creatorId=${encodeURIComponent(selectedCreatorId)}`, {
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" },
    })
      .then(async (response) => {
        const result = await response.json() as {
          profile?: CreatorPreview;
          error?: string;
        };
        if (!response.ok || !result.profile) {
          throw new Error(result.error || "Could not load this creator profile.");
        }
        if (active) setSelectedProfile(result.profile);
      })
      .catch((err) => {
        if (active) {
          setProfileError(err instanceof Error ? err.message : "Could not load this profile.");
        }
      })
      .finally(() => {
        if (active) setProfileLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedCreatorId]);

  async function toggleFollow(creatorId: string) {
    if (!creatorId || busyId) return;
    const following = data?.myFollows.some((item) => item.creatorId === creatorId) ?? false;

    setBusyId(creatorId);
    setError("");

    try {
      const response = await fetch("/api/competition", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          action: following ? "unfollow" : "follow",
          creatorId,
        }),
      });

      const result = await response.json() as { error?: string };
      if (!response.ok) {
        throw new Error(result.error || "Could not update follow.");
      }

      if (following) {
        useJail.getState().unfollowCreator(creatorId);
      } else {
        useJail.getState().followCreator(creatorId);
      }
      setRefreshKey((value) => value + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update follow.");
    } finally {
      setBusyId("");
    }
  }

  const tabs: { id: CompetitionTab; label: string }[] = [
    { id: "liked", label: "Most Liked" },
    { id: "followed", label: "Most Followed" },
    { id: "loyalty", label: "Longest Following" },
    { id: "rising", label: "Rising Creators" },
  ];

  const rows = data
    ? tab === "liked" ? data.mostLiked
      : tab === "followed" ? data.mostFollowed
      : tab === "loyalty" ? data.longestFollowing
      : data.risingCreators
    : [];

  function count(value: number | string | undefined) {
    const parsed = Number(value ?? 0);
    return Number.isFinite(parsed) ? parsed.toLocaleString() : "0";
  }

  return (
    <section className="card jb-competition">
      <h3>Follower Zone <span>real community standings</span></h3>

      <div className="jb-my-followers">
        <div className="jb-follower-heading">
          <strong>👑 MY FOLLOWERS</strong>
          <span>{count(data?.myFollowers.length)} real followers</span>
        </div>
        {!loading && data?.myFollowers.length === 0 ? (
          <p className="tip">Your followers will appear here when people follow your profile.</p>
        ) : null}
        {data?.myFollowers.map((follower, index) => {
          const icons = ["👑", "💎", "🔥", "⚡", "⭐"];
          return (
            <div className="jb-follower-card" key={follower.followerId}>
              <div className="jb-follower-avatar">
                {follower.avatarUrl ? (
                  <img src={follower.avatarUrl} alt="" loading="lazy" />
                ) : (
                  <span>{(follower.followerName || "J").slice(0, 1).toUpperCase()}</span>
                )}
              </div>
              <div className="jb-follower-info">
                <strong>{follower.followerName || "Jailbreak member"}</strong>
                <span>Following since {new Date(Number(follower.firstFollowedAt)).toLocaleDateString()}</span>
              </div>
              <span className={`jb-follower-icon jb-follower-icon-${index % 5}`} title="Follower rank">
                {icons[index % icons.length]}
              </span>
              <button
                type="button"
                className="toggle"
                onClick={() => setSelectedCreatorId(follower.followerId)}
              >
                View
              </button>
            </div>
          );
        })}
      </div>

      {selectedCreatorId ? (
        <div className="jb-creator-preview">
          <div className="jb-creator-preview-top">
            <strong>CREATOR PROFILE</strong>
            <button
              type="button"
              className="toggle"
              onClick={() => {
                setSelectedCreatorId("");
                setSelectedProfile(null);
              }}
            >
              Close
            </button>
          </div>
          {profileLoading ? <p className="tip">Loading profile…</p> : null}
          {profileError ? <p className="tip" role="alert">{profileError}</p> : null}
          {selectedProfile ? (
            <div className="jb-creator-preview-body">
              <div className="jb-creator-preview-avatar">
                {selectedProfile.avatarUrl ? (
                  <img src={selectedProfile.avatarUrl} alt="" />
                ) : (
                  <span>{(selectedProfile.displayName || "J").slice(0, 1).toUpperCase()}</span>
                )}
              </div>
              <div className="jb-creator-preview-details">
                <strong>{selectedProfile.displayName || "Jailbreak creator"}</strong>
                <span>{selectedProfile.role === "creator" ? "Creator" : "Discoverer"} · {count(selectedProfile.followerCount)} followers</span>
                {selectedProfile.isSelf ? (
                  <span>This is your profile.</span>
                ) : (
                  <button
                    type="button"
                    className={data?.myFollows.some((item) => item.creatorId === selectedProfile.creatorId) ? "toggle on" : "toggle"}
                    disabled={Boolean(busyId)}
                    onClick={() => void toggleFollow(selectedProfile.creatorId)}
                  >
                    {busyId === selectedProfile.creatorId
                      ? "…"
                      : data?.myFollows.some((item) => item.creatorId === selectedProfile.creatorId)
                        ? "Following"
                        : "＋ Follow"}
                  </button>
                )}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="toggles" role="tablist" aria-label="Competition standings">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={tab === item.id ? "toggle on" : "toggle"}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? <p className="tip">Loading real standings…</p> : null}
      {error ? <p className="tip" role="alert">{error}</p> : null}

      {!loading && !error && rows.length === 0 ? (
        <p className="tip">
          No verified activity here yet. Real creator and supporter activity will appear as the community grows.
        </p>
      ) : null}

      {!loading && rows.map((row, index) => {
        const creatorId = row.creatorId || "";
        const following = Boolean(
          creatorId && data?.myFollows.some((item) => item.creatorId === creatorId),
        );

        return (
          <div className="jb-competition-row" key={`${creatorId || row.supporterId || "entry"}-${index}`}>
            <div>
              <strong>
                {tab === "loyalty"
                  ? row.supporterName || "Jailbreak member"
                  : row.creatorName || "Creator"}
              </strong>
              <p className="tip">
                {tab === "liked"
                  ? `${count(row.supporterCount)} supporters · ${count(row.creditCount)} clip credits`
                  : tab === "followed"
                    ? `${count(row.followerCount)} followers`
                    : tab === "loyalty"
                      ? `Supporting ${row.creatorName || "creator"} · since ${new Date(Number(row.firstFollowedAt)).toLocaleDateString()}`
                      : `${count(row.recentSupporters)} recent supporters · ${count(row.supporterGrowth)} supporter change`}
              </p>
            </div>
            <div className="jb-competition-rank">
              <strong>#{index + 1}</strong>
              {(tab === "loyalty" ? row.supporterId : creatorId) ? (
                <button
                  type="button"
                  className="toggle"
                  onClick={() => setSelectedCreatorId(
                    tab === "loyalty" ? row.supporterId || "" : creatorId,
                  )}
                >
                  View Profile
                </button>
              ) : null}
            </div>
          </div>
        );
      })}

      {tab === "rising" && data ? (
        <p className="tip">
          {data.risingWindow.recent} compared with {data.risingWindow.comparison}.
          {" "}{data.risingWindow.calculation}.
        </p>
      ) : null}
      <p className="tip">Only distinct recorded supporters and active follows count. No sample rankings.</p>
    </section>
  );
}

type ProfileNameStyle =
  | "clean"
  | "hailey-serif"
  | "graffiti"
  | "bubble"
  | "chrome"
  | "neon"
  | "marker";

type ProfileNameEffect =
  | "none"
  | "soft-glow"
  | "outline"
  | "gradient"
  | "subtle-shadow";

type ProfileCustomization = {
  nameDrop: string;
  nameStyle: ProfileNameStyle;
  nameEffect: ProfileNameEffect;
};

const DEFAULT_PROFILE_CUSTOMIZATION: ProfileCustomization = {
  nameDrop: "",
  nameStyle: "clean",
  nameEffect: "none",
};

function normalizeProfileCustomization(value: unknown): ProfileCustomization {
  const data =
    value && typeof value === "object"
      ? (value as Record<string, unknown>)
      : {};

  const styles: ProfileNameStyle[] = [
    "clean", "hailey-serif", "graffiti", "bubble",
    "chrome", "neon", "marker",
  ];
  const effects: ProfileNameEffect[] = [
    "none", "soft-glow", "outline", "gradient", "subtle-shadow",
  ];

  return {
    nameDrop:
      typeof data.nameDrop === "string"
        ? data.nameDrop.trim().slice(0, 80)
        : "",
    nameStyle: styles.includes(data.nameStyle as ProfileNameStyle)
      ? (data.nameStyle as ProfileNameStyle)
      : "clean",
    nameEffect: effects.includes(data.nameEffect as ProfileNameEffect)
      ? (data.nameEffect as ProfileNameEffect)
      : "none",
  };
}

type Destination = "home" | "profile" | "follower" | "microducks";
type ArchiveTab = "posted" | "liked";

const DESTINATIONS: { id: Destination; label: string; icon: string }[] = [
  { id: "home", label: "HOME", icon: "⌂" },
  { id: "profile", label: "PROFILE", icon: "◉" },
  { id: "follower", label: "FOLLOWER ZONE", icon: "♛" },
  { id: "microducks", label: "MICRODUCKS", icon: "🦆" },
];

export function ProfileSheet({
  open,
  clips,
  onClose,
  onAdd,
  onJump,
}: {
  open: boolean;
  clips: ClipMeta[];
  onClose: () => void;
  onAdd: () => void;
  onJump: (id: string) => void;
}) {
  const { user, isPending } = useCurrentUserState();
  const ownClips = user ? clips.filter((clip) => clip.creatorId === user.id) : [];
  const name = useJail((s) => s.name);
  const setName = useJail((s) => s.setName);
  const addEmoji = useJail((s) => s.addEmoji);
  const background = useJail((s) => s.background);
  const setBackground = useJail((s) => s.setBackground);
  const aura = useJail((s) => s.aura);
  const setAura = useJail((s) => s.setAura);
  const butterflies = useJail((s) => s.butterflies);
  const sparkles = useJail((s) => s.sparkles);
  const toggleButterflies = useJail((s) => s.toggleButterflies);
  const toggleSparkles = useJail((s) => s.toggleSparkles);
  const filterUnlocked = useJail((s) => s.filterUnlocked);
  const filterOn = useJail((s) => s.filterOn);
  const toggleFilter = useJail((s) => s.toggleFilter);
  const moneyGun = useJail((s) => s.moneyGun);
  const isQueen = useJail((s) => s.isQueen);
  const queenCount = useJail((s) => s.queenCount);
  const [creatorHearts, setCreatorHearts] = useState(0);
  const [profileCustomization, setProfileCustomization] = useState<ProfileCustomization>(DEFAULT_PROFILE_CUSTOMIZATION);
  const crowd = useJail((s) => s.crowd);
  const urls = useJail((s) => s.urls);
  const pushToast = useJail((s) => s.pushToast);

  const [destination, setDestination] = useState<Destination>("home");
  const [archiveTab, setArchiveTab] = useState<ArchiveTab>("posted");
  const [likedIds, setLikedIds] = useState<string[]>([]);
  const [likedLoading, setLikedLoading] = useState(false);
  const drag = useRef({
    x: 0,
    y: 0,
    axis: null as null | "x" | "y",
    on: false,
  });

  const day = channelNow();
  const status = isQueen
    ? `queen of ${day.toLowerCase()} • online now`
    : `dancing in ${day}`;

  useEffect(() => {
    let active = true;

    if (!user) {
      setLikedIds([]);
      setLikedLoading(false);
      setCreatorHearts(0);
      setProfileCustomization(DEFAULT_PROFILE_CUSTOMIZATION);
      return;
    }
    setProfileCustomization(DEFAULT_PROFILE_CUSTOMIZATION);

    setLikedLoading(true);
    fetch("/api/profile", {
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" },
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load creator heart total.");
        return response.json() as Promise<{
          creatorHearts?: number;
          nameDrop?: unknown;
          nameStyle?: unknown;
          nameEffect?: unknown;
        }>;
      })
      .then((result) => {
        if (active) {
          setProfileCustomization(normalizeProfileCustomization(result));
        setCreatorHearts(
            Number.isFinite(result.creatorHearts)
              ? Math.max(0, Number(result.creatorHearts))
              : 0,
          );
        }
      })
      .catch((error) => {
        console.error("[profile] creator hearts unavailable", error);
        if (active) setCreatorHearts(0);
      });

    fetch("/api/competition", {
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" },
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load your liked videos.");
        return response.json() as Promise<{
          likedClips?: { clipId?: string }[];
        }>;
      })
      .then((result) => {
        if (active) {
          setLikedIds(
            Array.isArray(result.likedClips)
              ? result.likedClips
                  .map((item) => item.clipId)
                  .filter((id): id is string => typeof id === "string")
              : [],
          );
        }
      })
      .catch((error) => {
        console.error("[profile] liked videos unavailable", error);
        if (active) setLikedIds([]);
      })
      .finally(() => {
        if (active) setLikedLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {

    function handleProfileSaved(event: Event) {

      const detail = (event as CustomEvent<unknown>).detail;

      setProfileCustomization(normalizeProfileCustomization(detail));

    }

    window.addEventListener("jailbreak:profile-saved", handleProfileSaved);

    return () => {

      window.removeEventListener("jailbreak:profile-saved", handleProfileSaved);

    };

  }, []);


  function down(e: ReactPointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest(
      "input, button, label, a, video, select, textarea",
    )) return;

    drag.current = {
      x: e.clientX,
      y: e.clientY,
      axis: null,
      on: true,
    };
  }

  function move(e: ReactPointerEvent<HTMLDivElement>) {
    if (!drag.current.on) return;
    const dx = e.clientX - drag.current.x;
    const dy = e.clientY - drag.current.y;

    if (!drag.current.axis) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      drag.current.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    }
  }

  function up(e: ReactPointerEvent<HTMLDivElement>) {
    if (!drag.current.on) return;

    const dx = e.clientX - drag.current.x;
    const axis = drag.current.axis;
    drag.current.on = false;

    if (axis !== "x") return;

    const index = DESTINATIONS.findIndex((item) => item.id === destination);

    if (dx > 90) {
      if (index <= 0) {
        onClose();
      } else {
        setDestination(DESTINATIONS[index - 1].id);
      }
      return;
    }

    if (dx < -80) {
      setDestination(DESTINATIONS[(index + 1) % DESTINATIONS.length].id);
    }
  }

  function goTo(next: Destination) {
    setDestination(next);
  }

  const likedClips = clips.filter((clip) => likedIds.includes(clip.id));

  function renderClip(clip: ClipMeta) {
    return (
      <button
        key={clip.id}
        type="button"
        className={clip.buried ? "thumb tile buried" : "thumb tile"}
        onClick={() => {
          if (clip.buried) {
            pushToast("buried tonight — too many quick skips");
            return;
          }
          onJump(clip.id);
        }}
      >
        {urls[clip.id] ? (
          <video
            className="cover-video"
            src={urls[clip.id]}
            muted
            playsInline
            preload="metadata"
            onLoadedMetadata={(e) => {
              const node = e.currentTarget;
              node.currentTime = Math.min(0.2, (node.duration || 1) / 5);
            }}
          />
        ) : null}
        <span>{fmt(clip.hearts)} ♥</span>
      </button>
    );
  }

  return (
    <div
      className={open ? "sheet open" : "sheet"}
      data-background={background}
      data-surface-theme={BACKGROUND_SURFACE_THEME[background]}
      aria-hidden={!open}
      onPointerDown={(e) => {
        e.stopPropagation();
        down(e);
      }}
      onPointerMove={(e) => {
        e.stopPropagation();
        move(e);
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        up(e);
      }}
      onPointerCancel={(e) => {
        e.stopPropagation();
        drag.current.on = false;
        drag.current.axis = null;
      }}
    >
      <div className={`mesh mesh-${background}`} aria-hidden>
        <span className="blob b1" />
        <span className="blob b2" />
      </div>
      <Overlays butterflies={butterflies} sparkles={sparkles} />

      <div className="sheet-scroll">
        <div className="sheet-bar">
          <span className="pill">
            {isPending ? "Loading your account…" : "JAILBREAK · YOUR SPACE"}
          </span>
          <button
            className="icon-btn"
            type="button"
            aria-label="Close profile"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        {isPending ? (
          <section className="card jb-destination-content">
            <p>Checking your account…</p>
          </section>
        ) : null}

        {!isPending && destination === "home" ? (
          <section className="jb-destination-content">
            <div className="jb-home-hero">
              <p className="jb-kicker">WELCOME TO JAILBREAK</p>
              <h2>{user ? `Your world, ${name}` : "Discover. Support. Stand out."}</h2>
              <p>
                A place to discover creators, build recognition, and celebrate
                the people who help make a creator's journey.
              </p>
              <div className="stats">
                <span className="pill">❤️ {fmt(creatorHearts)}</span>
                <span className="pill">👥 {crowd}</span>
                <span className="pill">👑 x{queenCount}</span>
              </div>
            </div>

            <div className="jb-home-grid">
              <button type="button" onClick={() => goTo("profile")}>
                <span>◉</span>
                <b>Your profile</b>
                <small>Identity, style and your posted videos.</small>
              </button>
              <button type="button" onClick={() => goTo("follower")}>
                <span>♛</span>
                <b>Follower Zone</b>
                <small>Creator standings and supporter recognition.</small>
              </button>
              <button type="button" onClick={() => goTo("microducks")}>
                <span>🦆</span>
                <b>Microducks</b>
                <small>Your companion, progress and wardrobe.</small>
              </button>
            </div>

            <section className="card">
              <h3>How Jailbreak works</h3>
              <p className="tip">
                Discover new creators, support the videos you enjoy, and build
                a lasting place in the community. Rankings use recorded
                activity, not sample accounts or invented numbers.
              </p>
            </section>
          </section>
        ) : null}

        {!isPending && destination === "profile" ? (
          <section className="jb-destination-content">
            <div className="who">
              <AuraOrb size="lg" queen={isQueen} label="Change profile photo" />
              <input
                className={`name-input name-style-${profileCustomization.nameStyle} name-effect-${profileCustomization.nameEffect}`}
                value={name}
                maxLength={32}
                aria-label="Name"
                onChange={(e) => setName(e.target.value)}
              />
              {profileCustomization.nameDrop ? (

                <p className="profile-name-drop">{profileCustomization.nameDrop}</p>

              ) : null}

              <p className="status-line">{status}</p>
              <p className="profile-preview-caption">how others see you</p>
              <div className="stats">
                <span className="pill">❤️ {fmt(creatorHearts)}</span>
                <span className="pill">👥 {crowd}</span>
                <span className="pill">👑 x{queenCount}</span>
              </div>
            </div>

            {user ? (
              <>
                <section className="card">
                  <div className="archive-head">
                    <span>YOUR VIDEOS</span>
                    <span>❤️ {fmt(creatorHearts)}</span>
                  </div>
                  <div className="toggles" role="tablist" aria-label="Profile video tabs">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={archiveTab === "posted"}
                      className={archiveTab === "posted" ? "toggle on" : "toggle"}
                      onClick={() => setArchiveTab("posted")}
                    >
                      Posted · {ownClips.length}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={archiveTab === "liked"}
                      className={archiveTab === "liked" ? "toggle on" : "toggle"}
                      onClick={() => setArchiveTab("liked")}
                    >
                      Liked
                    </button>
                  </div>

                  {archiveTab === "posted" ? (
                    ownClips.length ? (
                      <div className="thumbs">{ownClips.map(renderClip)}</div>
                    ) : (
                      <p className="tip">Your posted videos will appear here.</p>
                    )
                  ) : likedLoading ? (
                    <p className="tip">Loading your liked videos…</p>
                  ) : likedClips.length ? (
                    <>
                      <div className="thumbs">{likedClips.map(renderClip)}</div>
                      <p className="tip">These are videos with verified supporter credits.</p>
                    </>
                  ) : (
                    <p className="tip">
                      No verified supporter credits yet. Existing local heart
                      taps are not represented as saved likes here.
                    </p>
                  )}
                </section>

                <button className="go" type="button" onClick={onAdd}>
                  Add more videos
                </button>

                <section className="card">
                  <h3>3D backgrounds <span>tap to switch</span></h3>
                  <div className="swatches">
                    {BACKGROUNDS.map((bg) => (
                      <button
                        key={bg}
                        type="button"
                        className={background === bg ? `swatch on mesh-${bg}` : `swatch mesh-${bg}`}
                        aria-pressed={background === bg}
                        onClick={() => setBackground(bg)}
                      >
                        <span className="swatch-label">{bg}</span>
                      </button>
                    ))}
                  </div>
                </section>



                <section className="card">
                  <h3>Aura <span>{isQueen ? "queen gold takes tonight" : "your color"}</span></h3>
                  <div className="swatches">
                    {AURAS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        className={aura === color ? "swatch on" : "swatch"}
                        aria-pressed={aura === color}
                        onClick={() => setAura(color)}
                      >
                        <span className={`aura aura-${color}`} />
                        <span className="swatch-label">{color}</span>
                      </button>
                    ))}
                  </div>

                  <p className="tip">
                    {moneyGun
                      ? "Money gun is live. Hold two fingers on a loop."
                      : "Fill 3 treats to unlock the money gun."}
                  </p>
                </section>



                <section className="card">
                  <h3>Overlays <span>on the floor too</span></h3>
                  <div className="toggles">
                    <button
                      type="button"
                      className={butterflies ? "toggle on" : "toggle"}
                      aria-pressed={butterflies}
                      onClick={toggleButterflies}
                    >
                      🦋 butterflies {butterflies ? "on" : "off"}
                    </button>
                    <button
                      type="button"
                      className={sparkles ? "toggle on" : "toggle"}
                      aria-pressed={sparkles}
                      onClick={toggleSparkles}
                    >
                      ✨ sparkles {sparkles ? "on" : "off"}
                    </button>
                  </div>
                </section>



                <section className="card">
                  <h3>Name drip <span>tap to add</span></h3>
                  <div className="chips">
                    {CHIPS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        className="chip"
                        onClick={() => addEmoji(emoji)}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </section>




                <section className="card">
                  <h3>Filter</h3>
                  <div className="toggles">
                    <button
                      type="button"
                      className={filterOn ? "toggle on" : "toggle"}
                      disabled={!filterUnlocked}
                      aria-pressed={filterOn}
                      onClick={toggleFilter}
                    >
                      {filterUnlocked ? (filterOn ? "Glitch filter on" : "Glitch filter off") : "Filter locked"}
                    </button>
                  </div>
                </section>
              </>
            ) : (
              <p className="tip">
                Keep exploring as a guest. Create an account when you're ready
                to claim and save your profile.
              </p>
            )}

            <ProfileAccountHub view="account" />
          </section>
        ) : null}

        {!isPending && destination === "follower" ? (
          <section className="jb-destination-content">
            <div className="jb-destination-heading">
              <p className="jb-kicker">CREATOR × SUPPORTER COMPETITION</p>
              <h2>Follower Zone</h2>
              <p>Creators build their crowd. Supporters earn recognition for showing up.</p>
            </div>
            <CompetitionPanel />
            {!user ? (
              <p className="tip">
                You can browse public standings as a guest. Sign in when you're
                ready to follow creators and participate.
              </p>
            ) : null}
          </section>
        ) : null}

        {!isPending && destination === "microducks" ? (
          <section className="jb-destination-content">
            <div className="jb-destination-heading">
              <p className="jb-kicker">YOUR COMPANION COLLECTION</p>
              <h2>Microducks</h2>
              <p>Choose your companion, grow through genuine activity, and build its look.</p>
            </div>
            <ProfileAccountHub view="pets" />
          </section>
        ) : null}

        <nav className="jb-destination-nav jb-destination-nav-bottom" aria-label="Jailbreak destinations">
          {DESTINATIONS.map((item) => (
            <button
              key={`bottom-${item.id}`}
              type="button"
              className={destination === item.id ? "jb-destination active" : "jb-destination"}
              aria-current={destination === item.id ? "page" : undefined}
              onClick={() => goTo(item.id)}
            >
              <span className="jb-destination-icon" aria-hidden>{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <button className="ghost jb-close-bottom" type="button" onClick={onClose}>
          Back to the feed
        </button>
      </div>
    </div>
  );
}
