import type { PointerEvent as ReactPointerEvent } from "react";
import { useRef } from "react";
import { X } from "lucide-react";
import { channelNow, fmt, initialOf, type Aura, type Background } from "@/lib/algo";
import { useJail, type ClipMeta } from "@/lib/store";
import { ProfileAccountHub } from "./profile-account-hub";
import { useCurrentUserState } from "@/lib/auth/use-current-user";

const CHIPS = ["🦋", "✨", "💅", "🌙", "🌸"];
const BACKGROUNDS: Background[] = ["galaxy", "clouds", "neon"];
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
  const name = useJail((s) => s.name);
  const setAvatar = useJail((s) => s.setAvatar);
  const pushToast = useJail((s) => s.pushToast);
  const avatar = avatarUrl === undefined ? ownAvatar : avatarUrl;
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
  const totalHearts = useJail((s) => s.totalHearts);
  const crowd = useJail((s) => s.crowd);
  const urls = useJail((s) => s.urls);
  const pushToast = useJail((s) => s.pushToast);
  const drag = useRef({ x: 0, y: 0, axis: null as null | "x" | "y", on: false });
  const day = channelNow();
  const status = isQueen ? `queen of ${day.toLowerCase()} • online now` : `dancing in ${day}`;

  function down(e: ReactPointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("input, button, label, a")) return;
    drag.current = { x: e.clientX, y: e.clientY, axis: null, on: true };
    e.currentTarget.style.transition = "none";
  }

  function move(e: ReactPointerEvent<HTMLDivElement>) {
    if (!drag.current.on) return;
    const dx = e.clientX - drag.current.x;
    const dy = e.clientY - drag.current.y;
    if (!drag.current.axis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      drag.current.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    }
    if (drag.current.axis === "x" && dx > 0) {
      e.currentTarget.style.transform = `translate3d(${dx}px, 0, 0)`;
    }
  }

  function up(e: ReactPointerEvent<HTMLDivElement>) {
    if (!drag.current.on) return;
    const dx = e.clientX - drag.current.x;
    const axis = drag.current.axis;
    drag.current.on = false;
    e.currentTarget.style.transition = "";
    e.currentTarget.style.transform = "";
    if (axis === "x" && dx > 80) onClose();
  }

  if (isPending) {
    return (
      <div className={open ? "sheet open" : "sheet"} aria-hidden={!open}>
        <div className="sheet-scroll">
          <div className="sheet-bar"><span className="pill">Your account</span></div>
          <section className="card jb-account"><p>Checking your account…</p></section>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className={open ? "sheet open" : "sheet"} aria-hidden={!open}>
        <div className={`mesh mesh-${background}`} aria-hidden>
          <span className="blob b1" /><span className="blob b2" />
        </div>
        <div className="sheet-scroll">
          <div className="sheet-bar">
            <span className="pill">Your Jailbreak starts here</span>
            <button className="icon-btn" type="button" aria-label="Close profile" onClick={onClose}><X size={18} /></button>
          </div>
          <ProfileAccountHub />
          <button className="ghost" type="button" onClick={onClose}>Keep exploring</button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={open ? "sheet open" : "sheet"}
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
        up(e);
      }}
    >
      <div className={`mesh mesh-${background}`} aria-hidden>
        <span className="blob b1" />
        <span className="blob b2" />
      </div>
      <Overlays butterflies={butterflies} sparkles={sparkles} />
      <div className="sheet-scroll">
        <div className="sheet-bar">
          <span className="pill">Drag right to close</span>
          <button className="icon-btn" type="button" aria-label="Close profile" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <ProfileAccountHub />

        <div className="who">
          <AuraOrb size="lg" queen={isQueen} label="Change profile photo" />
          <input
            className="name-input"
            value={name}
            maxLength={32}
            aria-label="Name"
            onChange={(e) => setName(e.target.value)}
          />
          <p className="status-line">{status}</p>
          <div className="stats">
            <span className="pill">❤️ {fmt(totalHearts)}</span>
            <span className="pill">👥 {crowd}</span>
            <span className="pill">👑 x{queenCount}</span>
          </div>
        </div>

        <section className="card">
          <h3>
            3D backgrounds <span>tap to switch</span>
          </h3>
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
          <h3>
            Overlays <span>on the floor too</span>
          </h3>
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
          <h3>
            Aura <span>{isQueen ? "queen gold takes tonight" : "your color"}</span>
          </h3>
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
          <p className="tip">{moneyGun ? "Money gun is live. Hold two fingers on a loop." : "Fill 3 treats to unlock the money gun."}</p>
        </section>

        <section className="card">
          <h3>
            Name drip <span>tap to add</span>
          </h3>
          <div className="chips">
            {CHIPS.map((emoji) => (
              <button key={emoji} type="button" className="chip" onClick={() => addEmoji(emoji)}>
                {emoji}
              </button>
            ))}
          </div>
        </section>

        <div className="archive-head">
          <span>7-sec archive · {clips.length}</span>
          <span>❤️ {fmt(totalHearts)}</span>
        </div>
        <div className="thumbs">
          {clips.map((clip) => (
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
              <span>
                {fmt(clip.hearts)} ♥{clip.buried ? " buried" : ""}
              </span>
            </button>
          ))}
        </div>

        <button className="go" type="button" onClick={onAdd}>
          Add more videos
        </button>
        <button className="ghost" type="button" onClick={onClose}>
          Back
        </button>
      </div>
    </div>
  );
}
