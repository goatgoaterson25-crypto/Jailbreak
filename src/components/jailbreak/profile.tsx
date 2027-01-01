import type { PointerEvent as ReactPointerEvent } from "react";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { channelNow, fmt, initialOf, type Background } from "@/lib/algo";
import { useJail, type ClipMeta } from "@/lib/store";
import { ProfileAccountHub } from "./profile-account-hub";
import { PetAvatar } from "./pet-avatar";
import { useCurrentUserState } from "@/lib/auth/use-current-user";

const BACKGROUND_SURFACE_THEME: Record<Background, "light" | "dark"> = {
  galaxy: "dark",
  clouds: "dark",
  neon: "dark",
  black: "dark",
  white: "light",
  cyberpunk: "dark",
};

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
  const ownAvatar = useJail((s) => s.avatar);
  const defaultAvatarUrl = useJail((s) => s.defaultAvatarUrl);
  const name = useJail((s) => s.name);
  const aura = useJail((s) => s.aura);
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
  followerCount: number | string | null;
  followingCount?: number | string | null;
  careerLikes?: number | string | null;
  nameDrop?: string | null;
  nameStyle?: string | null;
  nameEffect?: string | null;
  nameOrnaments?: string[] | string | null;
  background?: string | null;
  aura?: string | null;
  butterflies?: boolean | null;
  sparkles?: boolean | null;
  petEnabled?: boolean | null;
  petId?: string | null;
  petName?: string | null;
  petLevel?: number | string | null;
  isFollowing: boolean;
  isSelf: boolean;
};

function CompetitionPanel({ onJump }: { onJump?: (id: string) => void } = {}) {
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
        <>
          {profileLoading ? <p className="tip">Loading profile…</p> : null}
          {profileError ? <p className="tip" role="alert">{profileError}</p> : null}
          <CreatorProfileRoom
            creatorId={selectedCreatorId}
            initialProfile={selectedProfile}
            onClose={() => {
              setSelectedCreatorId("");
              setSelectedProfile(null);
            }}
            onJump={(id) => {
              setSelectedCreatorId("");
              setSelectedProfile(null);
              onJump?.(id);
            }}
          />
        </>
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

export function CreatorProfileRoom({
  creatorId,
  initialProfile,
  fallbackName,
  fallbackAvatarUrl,
  onClose,
  onJump,
  onOpenOwnProfile,
  onOpenDestination,
}: {
  creatorId: string;
  initialProfile?: CreatorPreview | null;
  fallbackName?: string;
  fallbackAvatarUrl?: string | null;
  onClose: () => void;
  onJump?: (id: string) => void;
  onOpenOwnProfile?: () => void;
  onOpenDestination?: (destination: Destination) => void;
}) {
  const clips = useJail((s) => s.clips);
  const urls = useJail((s) => s.urls);
  const [profile, setProfile] = useState<CreatorPreview | null>(
    initialProfile?.creatorId === creatorId ? initialProfile : null,
  );
  const [loading, setLoading] = useState(!profile);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    fetch(`/api/competition?creatorId=${encodeURIComponent(creatorId)}`, {
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" },
    })
      .then(async (response) => {
        const result = await response.json() as { profile?: CreatorPreview; error?: string };
        if (!response.ok || !result.profile) {
          throw new Error(result.error || "Could not load this creator profile.");
        }
        if (active) setProfile(result.profile);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load this profile.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [creatorId]);

  const creatorClips = clips
    .filter((clip) => clip.creatorId === creatorId && clip.expiresAt > Date.now())
    .sort((a, b) => b.hearts - a.hearts || b.createdAt - a.createdAt);
  const topPosters = creatorClips.slice(0, 3);
  const loops = creatorClips.length > 3 ? creatorClips.slice(3) : creatorClips;
  const name = profile?.displayName || fallbackName || creatorClips[0]?.creatorName || "Jailbreak creator";
  const avatarUrl = profile?.avatarUrl || fallbackAvatarUrl || creatorClips[0]?.avatarUrl;
  const auraColor = profile?.aura === "gold" ? "#ffb300" : profile?.aura === "blue" ? "#00b0ff" : "#ff1744";
  const background = profile?.background || "neon";
  const lightHeader = background === "white";
  const headerBackground =
    background === "black" ? "#000" :
    background === "white" ? "#fff" :
    background === "clouds" ? "linear-gradient(160deg, #bfe9ff, #ffe7f3 55%, #fff7d6)" :
    background === "galaxy" ? "radial-gradient(circle at 20% 20%, #7c4dff66, transparent 34%), radial-gradient(circle at 85% 10%, #ff408166, transparent 30%), linear-gradient(160deg, #120826, #050505 65%)" :
    background === "cyberpunk" ? "radial-gradient(circle at 15% 20%, #00e5ff55, transparent 32%), radial-gradient(circle at 88% 12%, #ff00e555, transparent 30%), linear-gradient(160deg, #07111f, #050505 65%)" :
    `radial-gradient(circle at 20% 20%, ${auraColor}55, transparent 34%), radial-gradient(circle at 85% 10%, ${auraColor}44, transparent 30%), linear-gradient(160deg, #1a0508, #050505 62%)`;
  const careerLikes = profile ? profile.careerLikes : creatorClips[0]?.creatorHearts ?? creatorClips.reduce((sum, clip) => sum + clip.hearts, 0);
  const stat = (value: number | string | null | undefined) => value === null ? "Hidden" : fmt(Number(value ?? 0));
  const nameFont =
    profile?.nameStyle === "graffiti" ? "Arial Black, Impact, sans-serif" :
    profile?.nameStyle === "hailey-serif" ? "Georgia, 'Times New Roman', serif" :
    profile?.nameStyle === "bubble" ? "'Arial Rounded MT Bold', Arial, sans-serif" :
    profile?.nameStyle === "marker" ? "'Comic Sans MS', cursive" :
    "Inter, system-ui, sans-serif";
  let ornaments: string[] = [];
  if (Array.isArray(profile?.nameOrnaments)) {
    ornaments = profile.nameOrnaments;
  } else if (typeof profile?.nameOrnaments === "string") {
    try {
      const parsed = JSON.parse(profile.nameOrnaments) as unknown;
      if (Array.isArray(parsed)) ornaments = parsed.filter((item): item is string => typeof item === "string");
    } catch {
      ornaments = [];
    }
  }
  const ornamentText = ornaments.length ? ornaments.join(" ") : "👑 ♥ ♥";

  async function toggleFollow() {
    if (!profile || profile.isSelf || busy) return;
    const following = profile.isFollowing;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/competition", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ action: following ? "unfollow" : "follow", creatorId }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not update follow.");
      if (following) useJail.getState().unfollowCreator(creatorId);
      else useJail.getState().followCreator(creatorId);
      setProfile({
        ...profile,
        isFollowing: !following,
        followerCount: profile.followerCount === null || profile.followerCount === undefined
          ? profile.followerCount
          : Math.max(0, Number(profile.followerCount) + (following ? -1 : 1)),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update follow.");
    } finally {
      setBusy(false);
    }
  }

  async function shareRoom() {
    const text = `${name} on Jailbreak`;
    const nav = navigator as Navigator & { share?: (data: { title: string; text: string }) => Promise<void> };
    try {
      if (nav.share) await nav.share({ title: "Jailbreak", text });
      else await navigator.clipboard?.writeText(text);
    } catch {
      // Sharing is optional. Keep the room open.
    }
  }

  const poster = (clip: ClipMeta, index: number, top: boolean) => {
    const src = urls[clip.id] || clip.videoUrl;
    return (
      <button
        key={clip.id}
        type="button"
        disabled={!onJump}
        onClick={() => onJump?.(clip.id)}
        style={{
          position: "relative",
          padding: 0,
          overflow: "hidden",
          borderRadius: top ? 14 : 12,
          border: top ? `2px solid ${auraColor}` : "1px solid rgba(255,255,255,.16)",
          background: "#111",
          color: "#fff",
          transform: top ? `rotate(${index === 0 ? -2 : index === 2 ? 2 : 0}deg)` : undefined,
          boxShadow: top ? `0 0 20px ${auraColor}55` : undefined,
        }}
      >
        {src ? (
          <video src={src} muted playsInline preload="metadata" style={{ width: "100%", aspectRatio: "3 / 4", objectFit: "cover", display: "block" }} />
        ) : (
          <div style={{ width: "100%", aspectRatio: "3 / 4", display: "grid", placeItems: "center", fontSize: 42, background: headerBackground }}>{name.slice(0, 1).toUpperCase()}</div>
        )}
        {top ? (
          <span style={{ position: "absolute", top: 8, left: 8, background: "#fff", color: "#000", padding: "2px 8px", fontWeight: 1000, transform: "rotate(-6deg)" }}>#{index + 1}</span>
        ) : null}
        <span style={{ position: "absolute", left: 8, right: 8, bottom: 8, textAlign: "left", fontSize: 12, fontWeight: 900, textShadow: "0 2px 10px #000" }}>
          {top ? `▶ ${fmt(clip.hearts)} ${clip.channel} ♥` : `♥ ${fmt(clip.hearts)} · ${fmt(clip.views)} views`}
        </span>
      </button>
    );
  };

  return (
    <section style={{ position: "fixed", inset: 0, zIndex: 90, overflowY: "auto", background: "#050505", color: "#fff", fontFamily: "Inter, system-ui, sans-serif", paddingBottom: 86 }}>
      <div style={{ position: "relative", overflow: "hidden", minHeight: 430, padding: "18px 18px 18px", background: headerBackground, color: lightHeader ? "#111" : "#fff", borderBottom: `3px solid ${auraColor}` }}>
        <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 6, background: auraColor, boxShadow: `0 0 22px ${auraColor}` }} />
        <button type="button" onClick={onClose} aria-label="Back to feed" style={{ position: "absolute", top: 42, left: 16, width: 44, height: 44, borderRadius: 999, border: "1px solid rgba(255,255,255,.35)", background: "rgba(0,0,0,.45)", color: "#fff", fontSize: 28, lineHeight: 1 }}>‹</button>
        {avatarUrl ? (
          <img src={avatarUrl} alt={name} style={{ position: "absolute", top: 42, right: 16, width: 104, height: 104, borderRadius: 999, objectFit: "cover", border: `4px solid ${auraColor}`, boxShadow: `0 0 28px ${auraColor}` }} />
        ) : (
          <div style={{ position: "absolute", top: 42, right: 16, width: 104, height: 104, borderRadius: 999, display: "grid", placeItems: "center", fontSize: 42, fontWeight: 900, background: "#1c1c1c", color: "#fff", border: `4px solid ${auraColor}`, boxShadow: `0 0 28px ${auraColor}` }}>{name.slice(0, 1).toUpperCase()}</div>
        )}
        <div style={{ position: "absolute", left: 24, top: 104, transform: "rotate(-8deg)", fontFamily: "cursive", fontSize: 20, textShadow: lightHeader ? "none" : "0 2px 12px #000" }}>shameless fun ♥</div>
        <div style={{ position: "absolute", right: 24, top: 168, transform: "rotate(5deg)", fontFamily: "cursive", fontSize: 19, textAlign: "right", textShadow: lightHeader ? "none" : "0 2px 12px #000" }}>no pressure<br />just dance ♥</div>
        <div style={{ textAlign: "center", marginTop: 58, fontSize: 30, textShadow: `0 0 18px ${auraColor}` }}>{ornamentText}</div>
        <h1 style={{ margin: "0 92px 0 0", textAlign: "center", fontSize: "clamp(52px, 17vw, 92px)", lineHeight: 0.95, fontWeight: 1000, letterSpacing: profile?.nameStyle === "graffiti" ? -2 : 0, transform: profile?.nameStyle === "graffiti" ? "rotate(-3deg)" : undefined, fontFamily: nameFont, fontStyle: profile?.nameStyle === "hailey-serif" ? "italic" : undefined, textShadow: lightHeader ? `0 0 18px ${auraColor}` : `4px 4px 0 #000, 0 0 24px ${auraColor}, 0 0 46px ${auraColor}` }}>{name}</h1>
        {profile?.petEnabled !== false && profile?.petId ? (
          <div style={{ position: "absolute", left: 8, bottom: 88, width: 128, minHeight: 128, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", filter: `drop-shadow(0 0 18px ${auraColor})` }}>
            <PetAvatar petId={profile.petId} className="jb-creator-room-pet" />
            <span style={{ marginTop: 4, padding: "3px 9px", borderRadius: 999, background: "rgba(0,0,0,.55)", color: "#fff", fontSize: 12, fontWeight: 900 }}>{profile.petName || "Microduck"} · Lv {profile.petLevel ?? 1}</span>
          </div>
        ) : !profile ? (
          <div style={{ position: "absolute", left: 14, bottom: 104, fontSize: 92, filter: `drop-shadow(0 0 18px ${auraColor})` }}>🦆</div>
        ) : null}
        <p style={{ margin: "118px 0 0", fontSize: 15, fontWeight: 650, textShadow: lightHeader ? "none" : "0 2px 12px #000" }}>
          {profile?.nameDrop || "dance loops daily ♥ cute chaos • shameless fun, no pressure here"}
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
          {[profile?.role === "discoverer" ? "discoverer" : "creator", creatorClips[0]?.channel || "dance loops", "shameless fun", "no pressure just vibes"].map((tag) => (
            <span key={tag} style={{ padding: "7px 12px", borderRadius: 999, border: "1px solid rgba(255,255,255,.28)", background: "rgba(0,0,0,.42)", color: "#fff", fontSize: 13, fontWeight: 700 }}>♥ {tag}</span>
          ))}
        </div>
      </div>

      {loading && !profile ? <p style={{ padding: "16px 18px 0", opacity: 0.85, fontWeight: 750 }}>Loading creator room…</p> : null}
      {error ? <p role="alert" style={{ padding: "16px 18px 0", color: "#ffb3c1", fontWeight: 750 }}>{error}</p> : null}

      <div style={{ display: "grid", gridTemplateColumns: "1.35fr .75fr .75fr", gap: 10, alignItems: "end", padding: "18px 18px 14px" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ color: auraColor, fontSize: 42, lineHeight: 1, textShadow: `0 0 18px ${auraColor}` }}>♥</span>
            <strong style={{ fontSize: 54, lineHeight: 1, letterSpacing: -2 }}>{stat(careerLikes)}</strong>
          </div>
          <div style={{ marginTop: 6, fontSize: 12, letterSpacing: 2, opacity: 0.78, fontWeight: 800 }}>TOTAL CAREER LIKES</div>
        </div>
        <div>
          <strong style={{ fontSize: 28 }}>{stat(profile?.followerCount)}</strong>
          <div style={{ opacity: 0.75, fontWeight: 650 }}>Followers</div>
        </div>
        <div>
          <strong style={{ fontSize: 28 }}>{stat(profile?.followingCount)}</strong>
          <div style={{ opacity: 0.75, fontWeight: 650 }}>Following</div>
        </div>
      </div>

      <div style={{ display: "flex", gap: 12, padding: "0 18px 20px" }}>
        <button type="button" disabled={!profile || profile.isSelf || busy} onClick={() => void toggleFollow()} style={{ flex: 1, padding: 16, border: "none", borderRadius: 999, background: profile?.isFollowing ? "#222" : `linear-gradient(90deg, ${auraColor}, #ff3d5a)`, color: "#fff", fontSize: 18, fontWeight: 900, boxShadow: `0 0 24px ${auraColor}66`, opacity: !profile || busy ? 0.7 : 1 }}>
          {profile?.isSelf ? "This is your room" : busy ? "…" : profile?.isFollowing ? "Following" : "Follow"}
        </button>
        <button type="button" onClick={() => void shareRoom()} aria-label="Share creator" style={{ width: 54, height: 54, borderRadius: 999, border: "1px solid rgba(255,255,255,.3)", background: "#111", color: "#fff", fontSize: 22 }}>↗</button>
      </div>

      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 18px 12px" }}>
          <h2 style={{ margin: 0, fontSize: 24 }}>👑 TOP POSTERS</h2>
          <span style={{ opacity: 0.8, fontWeight: 750 }}>{creatorClips.length} loops</span>
        </div>
        {topPosters.length === 0 ? (
          <div style={{ margin: "0 18px", padding: 22, borderRadius: 16, background: "#111", opacity: 0.85 }}>Poster wall is waiting for the first loop.</div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, padding: "0 14px" }}>
            {topPosters.map((clip, index) => poster(clip, index, true))}
          </div>
        )}
      </div>

      <div style={{ marginTop: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 18px 12px" }}>
          <h2 style={{ margin: 0, fontSize: 24 }}>↻ Dance Loops</h2>
          <span style={{ opacity: 0.8, fontWeight: 750 }}>tap a poster</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, padding: "0 14px" }}>
          {loops.map((clip, index) => poster(clip, index, false))}
        </div>
      </div>

      <nav style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex: 2, display: "flex", justifyContent: "space-around", alignItems: "center", padding: "10px 8px 14px", background: "rgba(0,0,0,.94)", borderTop: "1px solid rgba(255,255,255,.14)" }}>
        <button type="button" onClick={onClose} style={{ background: "none", border: "none", color: "#fff", fontWeight: 800 }}>⌂<br />Home</button>
        <button type="button" onClick={() => (onOpenOwnProfile ? onOpenOwnProfile() : onClose())} style={{ background: "none", border: "none", color: "#fff", fontWeight: 800, fontSize: 12 }}>●<br />Me</button>
        <button type="button" onClick={() => (onOpenDestination ? onOpenDestination("follower") : onClose())} style={{ background: "none", border: "none", color: "#fff", fontWeight: 800, fontSize: 12 }}>♛<br />Follower Zone</button>
        <button type="button" onClick={() => (onOpenDestination ? onOpenDestination("microducks") : onClose())} style={{ background: "none", border: "none", color: "#fff", fontWeight: 800, fontSize: 12 }}>🦆<br />Microducks</button>
        
      </nav>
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
  { id: "profile", label: "ME", icon: "●" },
  { id: "follower", label: "FOLLOWER ZONE", icon: "♛" },
  { id: "microducks", label: "MICRODUCKS", icon: "🦆" },
];

export function ProfileSheet({
  open,
  clips,
  onClose,
  onAdd,
  onJump,
  initialDestination,
}: {
  open: boolean;
  clips: ClipMeta[];
  onClose: () => void;
  onAdd: () => void;
  onJump: (id: string) => void;
  initialDestination?: Destination;
}) {
  const { user, isPending } = useCurrentUserState();
  const ownClips = user ? clips.filter((clip) => clip.creatorId === user.id) : [];
  const name = useJail((s) => s.name);
  const setName = useJail((s) => s.setName);
  const background = useJail((s) => s.background);
  const butterflies = useJail((s) => s.butterflies);
  const sparkles = useJail((s) => s.sparkles);
  const isQueen = useJail((s) => s.isQueen);
  const queenCount = useJail((s) => s.queenCount);
  const [creatorHearts, setCreatorHearts] = useState(0);
  const [profileCustomization, setProfileCustomization] = useState<ProfileCustomization>(DEFAULT_PROFILE_CUSTOMIZATION);
  const crowd = useJail((s) => s.crowd);
  const urls = useJail((s) => s.urls);
  const pushToast = useJail((s) => s.pushToast);

  const [destination, setDestination] = useState<Destination>(initialDestination ?? "profile");
  const [customizeOpen, setCustomizeOpen] = useState(false);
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

  useEffect(() => {
    if (destination !== "profile") setCustomizeOpen(false);
  }, [destination]);

  function goTo(next: Destination) {
    setDestination(next);
    if (next !== "profile") setCustomizeOpen(false);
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

              </>
            ) : (
              <p className="tip">
                Keep exploring as a guest. Create an account when you're ready
                to claim and save your profile.
              </p>
            )}

            {user ? (
              <button className="go jb-customize-toggle" type="button" aria-expanded={customizeOpen} onClick={() => setCustomizeOpen((value) => !value)}>
                {customizeOpen ? "Close Customize" : "Customize"}
              </button>
            ) : null}
            <ProfileAccountHub view={customizeOpen && user ? "customize" : "account"} />
          </section>
        ) : null}

        {!isPending && destination === "follower" ? (
          <section className="jb-destination-content">
            <div className="jb-destination-heading">
              <p className="jb-kicker">CREATOR × SUPPORTER COMPETITION</p>
              <h2>Follower Zone</h2>
              <p>Creators build their crowd. Supporters earn recognition for showing up.</p>
            </div>
            <CompetitionPanel onJump={onJump} />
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
