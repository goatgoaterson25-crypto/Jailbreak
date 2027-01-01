import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from "react";
import { fmt } from "@/lib/algo";
import { authEnabled } from "@/lib/auth/client";
import { SignInButtons } from "@/lib/auth/gates";
import { useJail } from "@/lib/store";
import { AuraOrb, CreatorProfileRoom, Overlays, ProfileSheet } from "@/components/jailbreak/profile";

type HeartBit = {
  id: number;
  x: number;
  y: number;
  rot: number;
  scale: number;
  dx: number;
  emoji: string;
};

type MoneyBit = { id: number; x: number; size: number };
type PendingHeartBatch = {
  batchId: string;
  clipId: string;
  amount: number;
};

const HEART_QUEUE_KEY = "jailbreak-pending-heart-batches-v1";

function newHeartBatchId() {
  const random = globalThis.crypto?.randomUUID?.()
    ?? `${Date.now()}_${Math.random().toString(36).slice(2)}_${Math.random().toString(36).slice(2)}`;
  return `hb_${random.replace(/[^A-Za-z0-9_-]/g, "")}`;
}

function isPendingHeartBatch(value: unknown): value is PendingHeartBatch {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.batchId === "string"
    && /^[A-Za-z0-9_-]{16,100}$/.test(row.batchId)
    && typeof row.clipId === "string"
    && row.clipId.length > 0
    && Number.isSafeInteger(row.amount)
    && Number(row.amount) >= 1
    && Number(row.amount) <= 1000;
}

let bitSeq = 1;

function buzz(ms = 10) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* no haptics */
  }
}

export function Feed() {
  const clips = useJail((s) => s.clips);
  const urls = useJail((s) => s.urls);
  const name = useJail((s) => s.name);
  const meId = useJail((s) => s.meId);
  const accountId = useJail((s) => s.accountId);
  const follows = useJail((s) => s.follows);
  const isQueen = useJail((s) => s.isQueen);
  const butterflies = useJail((s) => s.butterflies);
  const sparkles = useJail((s) => s.sparkles);
  const filterOn = useJail((s) => s.filterOn);
  const heartsSent = useJail((s) => s.heartsSent);
  const scrollCount = useJail((s) => s.scrollCount);
  const onboardingDismissed = useJail((s) => s.onboardingDismissed);
  const onboardingChoice = useJail((s) => s.onboardingChoice);
  const publicLoaded = useJail((s) => s.publicLoaded);
  const publicError = useJail((s) => s.publicError);

  const now = Date.now();
  const playable = clips.filter((c) => !c.buried && c.expiresAt > now && urls[c.id]);
  const archive = clips.filter((c) => c.expiresAt > now);
  const membership = playable.map((c) => c.id).join("|");
  const rankedIds = useMemo(() => {
    return [...playable].sort((a, b) => b.createdAt - a.createdAt || b.score - a.score).map((c) => c.id);
    // Reshuffle only when the set of loops changes, not on every heart.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [membership]);
  const visible = rankedIds
    .map((id) => playable.find((c) => c.id === id))
    .filter((c): c is (typeof playable)[number] => Boolean(c));
  const [activeId, setActiveId] = useState<string | null>(null);
  const found = visible.findIndex((c) => c.id === activeId);
  const index = found >= 0 ? found : 0;
  const [profile, setProfile] = useState(false);
  const [creatorRoomId, setCreatorRoomId] = useState<string | null>(null);
  const [ui, setUi] = useState(true);
  const [glitchId, setGlitchId] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [muted, setMuted] = useState(() => {
    try {
      return window.localStorage.getItem("jailbreak-feed-muted-v1") !== "false";
    } catch {
      return true;
    }
  });
  const [hearts, setHearts] = useState<HeartBit[]>([]);
  const [money, setMoney] = useState<MoneyBit[]>([]);

  const clip = visible[index];
  const followed = clip ? follows.includes(clip.creatorId) : false;
  const displayName = clip ? clip.creatorName : name;

  const stageRef = useRef<HTMLElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const vidRef = useRef<HTMLVideoElement | null>(null);
  const visibleRef = useRef(visible);
  const cursorRef = useRef(index);
  const clipIdRef = useRef<string | null>(clip?.id ?? null);
  const creatorRef = useRef(clip?.creatorId ?? "");
  const creditedClipIds = useRef(new Set<string>());
  const profileRef = useRef(profile);
  useEffect(() => {
    profileRef.current = profile || Boolean(creatorRoomId);
  }, [profile, creatorRoomId]);
  const completedRef = useRef(false);
  const pointers = useRef(new Set<number>());
  const pointRef = useRef({ x: 0, y: 0 });
  const gesture = useRef({ x: 0, y: 0, t: 0, held: false, moved: false, axis: null as null | "x" | "y" });
  const wheelAt = useRef(0);
  const hideTimer = useRef<number | null>(null);
  const holdDelay = useRef<number | null>(null);
  const holdTimer = useRef<number | null>(null);
  const holdLikesRef = useRef(0);
  const holdFireTriggeredRef = useRef(false);
  const moneyTimer = useRef<number | null>(null);
  const heartDebounce = useRef<number | null>(null);
  const heartPendingAmounts = useRef(new Map<string, number>());
  const heartBatches = useRef<PendingHeartBatch[]>([]);
  const heartInFlight = useRef(new Set<string>());

  function saveHeartQueue() {
    try {
      window.localStorage.setItem(
        HEART_QUEUE_KEY,
        JSON.stringify({
          batches: heartBatches.current,
          pending: Array.from(heartPendingAmounts.current.entries()),
        }),
      );
    } catch {
      /* Keep the in-memory queue alive if storage is unavailable. */
    }
  }

  async function flushHeartQueue() {
    for (const [clipId, queuedAmount] of heartPendingAmounts.current.entries()) {
      let remaining = queuedAmount;
      while (remaining > 0) {
        const amount = Math.min(1000, remaining);
        heartBatches.current.push({
          batchId: newHeartBatchId(),
          clipId,
          amount,
        });
        remaining -= amount;
      }
    }
    heartPendingAmounts.current.clear();
    saveHeartQueue();

    for (const batch of [...heartBatches.current]) {
      if (heartInFlight.current.has(batch.batchId)) continue;
      heartInFlight.current.add(batch.batchId);
      try {
        const response = await fetch("/api/clips", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify(batch),
        });

        if (response.ok || [400, 404, 409].includes(response.status)) {
          heartBatches.current = heartBatches.current.filter(
            (item) => item.batchId !== batch.batchId,
          );
          saveHeartQueue();
        }
        // Temporary errors and network failures retain the same batch ID.
      } catch {
        /* Retry with the same idempotency key on the next flush. */
      } finally {
        heartInFlight.current.delete(batch.batchId);
      }
    }
  }

  function queuePersistentHearts(clipId: string, amount: number) {
    if (!clipId || !Number.isSafeInteger(amount) || amount < 1) return;
    heartPendingAmounts.current.set(
      clipId,
      (heartPendingAmounts.current.get(clipId) ?? 0) + amount,
    );
    saveHeartQueue();

    if (heartDebounce.current !== null) {
      window.clearTimeout(heartDebounce.current);
    }
    heartDebounce.current = window.setTimeout(() => {
      heartDebounce.current = null;
      void flushHeartQueue();
    }, 350);
  }

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(HEART_QUEUE_KEY);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          // Backward-compatible restore if an earlier queue format was used.
          heartBatches.current = parsed.filter(isPendingHeartBatch);
        } else if (parsed && typeof parsed === "object") {
          const row = parsed as Record<string, unknown>;
          heartBatches.current = Array.isArray(row.batches)
            ? row.batches.filter(isPendingHeartBatch)
            : [];
          if (Array.isArray(row.pending)) {
            for (const entry of row.pending) {
              if (
                Array.isArray(entry)
                && typeof entry[0] === "string"
                && Number.isSafeInteger(entry[1])
                && Number(entry[1]) > 0
              ) {
                heartPendingAmounts.current.set(entry[0], Number(entry[1]));
              }
            }
          }
        }
      }
    } catch {
      heartBatches.current = [];
      heartPendingAmounts.current.clear();
    }

    void flushHeartQueue();
    const retry = window.setInterval(() => void flushHeartQueue(), 1800);
    return () => {
      window.clearInterval(retry);
      if (heartDebounce.current !== null) {
        window.clearTimeout(heartDebounce.current);
        heartDebounce.current = null;
      }
    };
  }, []);

  visibleRef.current = visible;
  cursorRef.current = index;
  clipIdRef.current = clip?.id ?? null;
  creatorRef.current = clip?.creatorId ?? "";
  profileRef.current = profile;

  function armFade() {
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setUi(false), 1500);
  }

  function spawnHeart(x: number, y: number, red: boolean) {
    const bit: HeartBit = {
      id: bitSeq++,
      x,
      y,
      rot: -20 + Math.random() * 40,
      scale: 0.8 + Math.random() * 0.6,
      dx: (Math.random() - 0.5) * 70,
      emoji: red ? "❤️" : "💗",
    };
    setHearts((list) => [...list, bit].slice(-36));
    window.setTimeout(() => {
      setHearts((list) => list.filter((item) => item.id !== bit.id));
    }, 1300);
  }

  function burstMoney(count: number) {
    const born: MoneyBit[] = Array.from({ length: count }, () => ({
      id: bitSeq++,
      x: Math.random() * 92,
      size: 22 + Math.random() * 16,
    }));
    setMoney((list) => [...list, ...born].slice(-40));
    window.setTimeout(() => {
      const ids = new Set(born.map((item) => item.id));
      setMoney((list) => list.filter((item) => !ids.has(item.id)));
    }, 2100);
  }

  function stopHold() {
    if (holdDelay.current) window.clearTimeout(holdDelay.current);
    if (holdTimer.current) window.clearInterval(holdTimer.current);
    holdDelay.current = null;
    holdTimer.current = null;
  }

  function stopMoney() {
    if (moneyTimer.current) window.clearInterval(moneyTimer.current);
    moneyTimer.current = null;
  }

  async function persistFollow(creatorId: string) {
    if (!accountId || !creatorId || creatorId === accountId) return;
    try {
      const response = await fetch("/api/competition", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ action: "follow", creatorId }),
      });
      if (response.ok) useJail.getState().followCreator(creatorId);
    } catch {
      /* Do not claim a persistent follow when the request fails. */
    }
  }

  function likeClip(id: string, amount = 1) {
    const beforeState = useJail.getState();
    const clip = beforeState.clips.find((item) => item.id === id);
    if (!clip) return;
    const creatorId = clip.creatorId;
    const before = beforeState.heartsSent[creatorId] ?? 0;

    // Rapid hearts remain local engagement. Competition receives one
    // authenticated supporter credit per clip, enforced again by the API.
    if (accountId && creatorId !== accountId) {
      const creditKey = `${accountId}:${id}`;
      if (!creditedClipIds.current.has(creditKey)) {
        creditedClipIds.current.add(creditKey);
        void fetch("/api/competition", {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({ action: "credit", clipId: id }),
        }).then((response) => {
          if (!response.ok) creditedClipIds.current.delete(creditKey);
        }).catch(() => {
          creditedClipIds.current.delete(creditKey);
        });
      }
    }

    beforeState.spam(id, amount);
    queuePersistentHearts(id, amount);
    const afterState = useJail.getState();
    const after = afterState.heartsSent[creatorId] ?? 0;

    if (before < 10 && after >= 10 && creatorId !== afterState.meId &&
        !afterState.follows.includes(creatorId)) {
      if (afterState.accountId) {
        void persistFollow(creatorId);
      } else {
        try {
          window.sessionStorage.setItem("jailbreak.pending-follow", creatorId);
        } catch { /* Storage may be unavailable in this browser context. */ }
        setProfile(true);
      }
    }
  }

  useEffect(() => {
    if (!accountId) return;
    try {
      const pending = window.sessionStorage.getItem("jailbreak.pending-follow");
      if (!pending) return;
      void fetch("/api/competition", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ action: "follow", creatorId: pending }),
      }).then((response) => {
        if (!response.ok) return;
        useJail.getState().followCreator(pending);
        try {
          if (window.sessionStorage.getItem("jailbreak.pending-follow") === pending) {
            window.sessionStorage.removeItem("jailbreak.pending-follow");
          }
        } catch { /* Storage may be unavailable in this browser context. */ }
      }).catch(() => {
        /* Keep the pending follow queued so a later session can retry. */
      });
    } catch { /* Storage may be unavailable in this browser context. */ }
  }, [accountId]);

  function pump() {
    const id = clipIdRef.current;
    if (!id) return;
    gesture.current.held = true;
    const currentMood = useJail.getState().petMood;
    if (currentMood !== "fire" && currentMood !== "celebrate") {
      useJail.getState().reactPet("excited");
    }
    likeClip(id, 1);
    holdLikesRef.current += 1;
    if (holdLikesRef.current >= 20 && !holdFireTriggeredRef.current) {
      holdFireTriggeredRef.current = true;
      useJail.getState().reactPet("fire");
      useJail.getState().pushToast("🔥 PET FIRE UNLOCKED — 20 HEARTS!");
    }
    const red = useJail.getState().follows.includes(creatorRef.current);
    spawnHeart(pointRef.current.x, pointRef.current.y, red);
    if (useJail.getState().moneyGun && pointers.current.size >= 2) burstMoney(2);
    buzz(10);
  }

  function startHold() {
    stopHold();
    holdLikesRef.current = 0;
    holdFireTriggeredRef.current = false;
    holdDelay.current = window.setTimeout(() => {
      pump();
      holdTimer.current = window.setInterval(pump, 200);
    }, 200);
  }

  function startMoney() {
    if (moneyTimer.current) return;
    burstMoney(10);
    const id = clipIdRef.current;
    if (id) likeClip(id, 1);
    spawnHeart(pointRef.current.x, pointRef.current.y, true);
    moneyTimer.current = window.setInterval(() => {
      burstMoney(4);
      const id = clipIdRef.current;
      if (!id) return;
      likeClip(id, 1);
      spawnHeart(pointRef.current.x, pointRef.current.y, true);
      buzz(10);
    }, 200);
  }

  function go(dir: 1 | -1) {
    const list = visibleRef.current;
    const next = cursorRef.current + dir;
    if (next < 0 || next >= list.length) {
      if (list.length < 2) useJail.getState().pushToast("one loop tonight — post another to swipe");
      return;
    }
    const id = list[next]?.id;
    if (!id) return;
    if (dir === 1) useJail.getState().recordSwipe();
    setActiveId(id);
    setGlitchId(id);
    window.setTimeout(() => setGlitchId((current) => (current === id ? null : current)), 340);
    buzz(16);
  }

  function toLocal(clientX: number, clientY: number) {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return { x: clientX, y: clientY };
    return { x: clientX - rect.left, y: clientY - rect.top };
  }

  function down(e: ReactPointerEvent<HTMLElement>) {
    if (profileRef.current) return;
    const target = e.target as HTMLElement;
    if (target.closest("[data-chrome-hit], input, button, a, label")) return;
    pointers.current.add(e.pointerId);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setUi(true);
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    pointRef.current = toLocal(e.clientX, e.clientY);
    if (pointers.current.size === 1) {
      gesture.current = { x: e.clientX, y: e.clientY, t: Date.now(), held: false, moved: false, axis: null };
      startHold();
    }
    if (pointers.current.size >= 2 && useJail.getState().moneyGun) {
      gesture.current.moved = true;
      gesture.current.held = true;
      stopHold();
      startMoney();
    }
    const video = vidRef.current;
    if (video) {
        video.muted = muted;
      void video.play().catch((error) => console.warn("Jailbreak video playback failed", error));
    }
  }

  function move(e: ReactPointerEvent<HTMLElement>) {
    if (!pointers.current.has(e.pointerId) || profileRef.current) return;
    pointRef.current = toLocal(e.clientX, e.clientY);
    const dx = e.clientX - gesture.current.x;
    const dy = e.clientY - gesture.current.y;
    if (!gesture.current.axis && (Math.abs(dx) > 14 || Math.abs(dy) > 14)) {
      gesture.current.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      gesture.current.moved = true;
      stopHold();
    }
    const el = frameRef.current;
    if (!el || !gesture.current.axis) return;
    if (gesture.current.axis === "y") {
      const pull = 1 + Math.min(Math.abs(dy) / 700, 0.18);
      el.style.transform = `translate3d(0, ${dy}px, 0) scale(${pull})`;
      if (Math.abs(dy) > 48) el.style.filter = "blur(6px)";
    } else if (dx < 0) {
      el.style.transform = `translate3d(${dx * 0.28}px, 0, 0)`;
    }
  }

  function up(e: ReactPointerEvent<HTMLElement>) {
    const tracked = pointers.current.has(e.pointerId);
    pointers.current.delete(e.pointerId);
    if (!tracked) return;
    if (pointers.current.size < 2) stopMoney();
    if (pointers.current.size > 0) return;
    const held = gesture.current.held;
    const moved = gesture.current.moved;
    const axis = gesture.current.axis;
    const dx = e.clientX - gesture.current.x;
    const dy = e.clientY - gesture.current.y;
    const dt = Date.now() - gesture.current.t;
    stopHold();
    const el = frameRef.current;
    if (el) {
      el.style.transform = "";
      el.style.filter = "";
    }
    if (axis === "y" && dy < -68) go(1);
    else if (axis === "y" && dy > 68) go(-1);
    else if (axis === "x" && dx < -80) setProfile(true);
    else if (!held && !moved && dt < 480 && clipIdRef.current) {
      likeClip(clipIdRef.current, 1);
      const red = useJail.getState().follows.includes(creatorRef.current);
      spawnHeart(pointRef.current.x, pointRef.current.y, red);
      buzz(10);
    }
    armFade();
  }

  function onWheel(e: ReactWheelEvent<HTMLElement>) {
    if (profileRef.current) return;
    const nowTick = Date.now();
    if (nowTick - wheelAt.current < 420) return;
    if (e.deltaY > 28) {
      wheelAt.current = nowTick;
      go(1);
    } else if (e.deltaY < -28) {
      wheelAt.current = nowTick;
      go(-1);
    }
  }

  useEffect(() => {
    const list = visibleRef.current;
    if (activeId && !list.some((c) => c.id === activeId) && list[0]) setActiveId(list[0].id);
  }, [activeId, membership]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (profileRef.current) {
        if (e.key === "Escape" || e.key === "ArrowRight") setProfile(false);
        return;
      }
      if (e.key === "ArrowDown") go(1);
      if (e.key === "ArrowUp") go(-1);
      if (e.key === "ArrowLeft") setProfile(true);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // go reads refs; listener stays for the life of the feed
  }, []);

  useEffect(() => {
    armFade();
    return () => {
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
    };
  }, [clip?.id]);

  const clipId = clip?.id;
  useEffect(() => {
    if (!clipId) return;
    completedRef.current = false;
    const started = performance.now();
    const id = clipId;
    useJail.getState().beginView(id);
    const video = vidRef.current;
    if (video) {
        video.muted = muted;
      void video.play().catch((error) => console.warn("Jailbreak video playback failed", error));
    }
    return () => {
      const ms = performance.now() - started;
      useJail.getState().endView(id, ms, completedRef.current || ms >= 6200);
    };
  }, [clipId]);

  useEffect(() => {
    return () => {
      stopHold();
      stopMoney();
    };
  }, []);

  if (!clip) {
    const waking = !publicLoaded || clips.some((c) => !c.buried && c.expiresAt > Date.now() && !urls[c.id]);
    return (
      <div className="empty-feed">
        <p className="wordmark">Jailbreak</p>
        <h2>{publicError ? "connection hiccup" : waking ? "waking the floor" : "nothing left tonight"}</h2>
        <p className="dek">
          {publicError
            ? "Couldn't reach the public feed. Check your connection and try again."
            : waking
              ? "Pulling tonight's loops back onto the glass."
              : "Quick skips bury a loop. Post another."}
        </p>
        {publicError ? (
          <button
            className="go"
            type="button"
            onClick={() => {
              useJail.setState({ publicLoaded: false, publicError: false });
              void useJail.getState().refreshPublicClips();
            }}
          >
            Retry connecting
          </button>
        ) : waking ? null : (
          <button className="go" type="button" onClick={() => useJail.getState().setMode("upload")}>
            Upload videos from phone
          </button>
        )}
      </div>
    );
  }

  const ahead = visible.slice(index + 1, index + 3);

  return (
    <section
      className="feed"
      ref={stageRef}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onWheel={onWheel}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div
        key={clip.id}
        ref={frameRef}
        className={
          glitchId === clip.id
            ? filterOn
              ? "frame glitch filtered"
              : "frame glitch"
            : filterOn
              ? "frame filtered"
              : "frame"
        }
      >
        <video
          ref={vidRef}
          className="cover-video"
          src={urls[clip.id]}
            muted={muted}
          playsInline
          autoPlay
          loop
          preload="auto"
          disablePictureInPicture
          onTimeUpdate={(e) => {
            const node = e.currentTarget;
            const duration = Number.isFinite(node.duration) ? node.duration : 7;
            const cap = Math.min(7, duration || 7);
            if (duration > 7.05 && node.currentTime >= 7) {
              node.currentTime = 0;
              completedRef.current = true;
            } else if (cap > 0.4 && node.currentTime >= cap - 0.12) {
              completedRef.current = true;
            }
            setProgress(cap > 0 ? Math.min(node.currentTime / cap, 1) : 0);
          }}
        />
        <div className="vignette" aria-hidden />
      </div>

      {ahead.map((item) => (
        <video
          key={`pre-${item.id}`}
          className="preloader"
          src={urls[item.id]}
          muted
          playsInline
          preload="auto"
        />
      ))}

      <div className={glitchId === clip.id ? "chroma on" : "chroma"} aria-hidden />
      <Overlays butterflies={butterflies} sparkles={sparkles} />

      <div className={ui || profile ? "chrome" : "chrome dim"}>
        <div className="chrome-top">
          <div className="pill top-stats" data-hearts={clip.hearts} data-total={clip.creatorHearts ?? 0}>
            <span className={followed ? "followed" : undefined}>
              {followed ? "❤️" : "💗"} <b key={clip.hearts} className="bump">{fmt(clip.hearts)}</b>
            </span>
            <span className="sep" aria-hidden />
            <span>
              💖 <b key={clip.creatorHearts ?? 0} className="bump">{fmt(clip.creatorHearts ?? 0)}</b>
            </span>
          </div>
        <button
          type="button"
          className="pill sound-toggle"
          data-chrome-hit
          aria-label={muted ? "Turn sound on" : "Mute video"}
          aria-pressed={!muted}
          onClick={() => {
            const nextMuted = !muted;
            setMuted(nextMuted);
            try {
              window.localStorage.setItem("jailbreak-feed-muted-v1", String(nextMuted));
            } catch {
                // Storage may be unavailable; keep the in-memory mute state.
              }
            const video = vidRef.current;
            if (video) {
              video.muted = nextMuted;
              if (!nextMuted) {
                void video.play().catch((error) => console.warn("Jailbreak video playback failed", error));
              }
            }
          }}
        >
          {muted ? "SOUND OFF" : "SOUND ON"}
        </button>
        </div>

        <div className="rail" aria-hidden>
          {visible.map((item, i) => (
            <i key={item.id} className={i === index ? "on" : undefined}>
              {i === index ? <b style={{ height: `${Math.max(progress, (heartsSent[item.creatorId] ?? 0) / 10) * 100}%` }} /> : null}
            </i>
          ))}
        </div>

        <div className="caption">
          <h2>{displayName || "anya"}</h2>
          <p>{isQueen ? `queen of ${clip.channel.toLowerCase()} • online now` : `dancing in ${clip.channel}`}</p>
        </div>
        <div className="watermark">JAILBREAK • shameless fun</div>
        <div className="orb-dock">
          <AuraOrb
            size="sm"
            queen={isQueen}
            meter={followed ? 1 : Math.min((heartsSent[clip.creatorId] ?? 0) / 10, 1)}
            hot={followed}
            label="Open profile"
            avatarUrl={clip.avatarUrl ?? null}
            displayName={displayName}
            onPress={() => {
              if (clip.creatorId === accountId || clip.creatorId === meId) setProfile(true);
              else setCreatorRoomId(clip.creatorId);
            }}
          />
          <small>{followed ? "♥ FOLLOWING" : "PROFILE"}</small>
        </div>
      </div>

      <div className={followed ? "progress hot" : "progress"} aria-hidden>
        <span style={{ width: `${progress * 100}%` }} />
      </div>

      {hearts.map((bit) => (
        <span
          key={bit.id}
          className="heart-bit"
          style={
            {
              left: bit.x,
              top: bit.y,
              transform: `translate(-50%, -50%) scale(${bit.scale}) rotate(${bit.rot}deg)`,
              "--dx": `${bit.dx}px`,
            } as CSSProperties
          }
        >
          {bit.emoji}
        </span>
      ))}
      {money.map((bit) => (
        <span key={bit.id} className="money-bit" style={{ left: `${bit.x}%`, fontSize: bit.size }}>
          💸
        </span>
      ))}

      {scrollCount >= 20 && !onboardingDismissed ? (
        <aside className="onboarding-card" aria-label="Your Jailbreak experience">
          <button
            className="onboarding-close"
            type="button"
            aria-label="Dismiss invitation"
            onClick={() => useJail.getState().dismissOnboarding()}
          >
            ×
          </button>
          <p className="onboarding-eyebrow">YOUR JAILBREAK</p>
          <h2>I'm comfortable with...</h2>
          <p className="onboarding-copy">
            How do you want to experience Jailbreak? You can change your mind anytime.
          </p>
          <div className="onboarding-choices">
            <button
              type="button"
              className={onboardingChoice === "creator" ? "onboarding-choice selected" : "onboarding-choice"}
              aria-pressed={onboardingChoice === "creator"}
              onClick={() => useJail.getState().chooseOnboarding("creator")}
            >
              <span>✨</span>
              <b>Being an influencer and posting content.</b>
              <small>Build a profile and make this space yours.</small>
            </button>
            <button
              type="button"
              className={onboardingChoice === "discoverer" ? "onboarding-choice selected" : "onboarding-choice"}
              aria-pressed={onboardingChoice === "discoverer"}
              onClick={() => {
                useJail.getState().chooseOnboarding("discoverer");
                useJail.getState().dismissOnboarding();
              }}
            >
              <span>🌀</span>
              <b>Being a certified doom scroller and discovering new content.</b>
              <small>No pressure to post. Keep discovering.</small>
            </button>
          </div>
          {onboardingChoice === "creator" ? (
            <div className="onboarding-signin">
              <p>Ready to claim your creator space?</p>
              {authEnabled ? (
                <SignInButtons />
              ) : (
                <p className="onboarding-note">
                  Creator account setup isn't enabled in this build. Keep exploring for now.
                </p>
              )}
            </div>
          ) : null}
          <button
            type="button"
            className="onboarding-continue"
            onClick={() => useJail.getState().dismissOnboarding()}
          >
            Not ready? That's okay. Keep exploring.
          </button>
        </aside>
      ) : null}

      {creatorRoomId ? (
        <CreatorProfileRoom
          creatorId={creatorRoomId}
          fallbackName={archive.find((item) => item.creatorId === creatorRoomId)?.creatorName}
          fallbackAvatarUrl={archive.find((item) => item.creatorId === creatorRoomId)?.avatarUrl}
          onClose={() => {
            setCreatorRoomId(null);
            armFade();
          }}
          onJump={(id) => {
            if (visible.some((item) => item.id === id)) setActiveId(id);
            setCreatorRoomId(null);
            armFade();
          }}
          onOpenOwnProfile={() => {
            setCreatorRoomId(null);
            setProfile(true);
          }}
        />
      ) : null}

      <ProfileSheet
        open={profile}
        clips={archive}
        onClose={() => {
          setProfile(false);
          armFade();
        }}
        onAdd={() => useJail.getState().setMode("upload")}
        onJump={(id) => {
          if (visible.some((item) => item.id === id)) setActiveId(id);
          setProfile(false);
        }}
      />
    </section>
  );
}
