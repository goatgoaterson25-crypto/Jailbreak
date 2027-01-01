import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useJail } from "@/lib/store";
import { PetAvatar } from "@/components/jailbreak/pet-avatar";

type BrainMode = "awake" | "boop" | "dizzy" | "nap";

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(value, max));
}

export function MicroduckCompanion() {
  const accountId = useJail((s) => s.accountId);
  const enabled = useJail((s) => s.petEnabled);
  const petId = useJail((s) => s.petId);
  const petName = useJail((s) => s.petName);
  const mood = useJail((s) => s.petMood);
  const petLevel = useJail((s) => s.petLevel);
  const petXp = useJail((s) => s.petXp);
  const dismissed = useJail((s) => s.petDismissed);
  const setPetMood = useJail((s) => s.setPetMood);
  const dismiss = useJail((s) => s.dismissPetSession);

  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [positionReady, setPositionReady] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  const [brain, setBrain] = useState<BrainMode>("awake");

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const brainRef = useRef<BrainMode>("awake");
  const moodRef = useRef(mood);
  const posRef = useRef({ x: 0, y: 0 });
  const homeRef = useRef({ x: 0, y: 0 });
  const targetRef = useRef({ x: 0, y: 0 });
  const velRef = useRef({ x: 0, y: 0 });
  const modeRef = useRef<"home" | "follow" | "drag">("home");
  const returnTimer = useRef<number | undefined>(undefined);
  const idleTimer = useRef<number | undefined>(undefined);
  const brainTimer = useRef<number | undefined>(undefined);
  const shakeRef = useRef({ x: 0, dir: 0, reversals: 0, lastFlip: 0 });

  const drag = useRef({
    pointerId: -1,
    startX: 0,
    startY: 0,
    x: 0,
    y: 0,
    armed: false,
    moved: false,
    timer: 0 as number | ReturnType<typeof setTimeout>,
  });

  function setBrainMode(next: BrainMode) {
    brainRef.current = next;
    setBrain(next);
  }

  function scheduleNap() {
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => {
      if (modeRef.current !== "drag" && moodRef.current === "idle" && brainRef.current === "awake") {
        setBrainMode("nap");
      }
    }, 12000);
  }

  function wake() {
    if (brainRef.current === "nap") setBrainMode("awake");
    scheduleNap();
  }

  function boop() {
    window.clearTimeout(brainTimer.current);
    setBrainMode("boop");
    brainTimer.current = window.setTimeout(() => setBrainMode("awake"), 780);
  }

  function dizzy() {
    window.clearTimeout(brainTimer.current);
    setBrainMode("dizzy");
    brainTimer.current = window.setTimeout(() => setBrainMode("awake"), 1350);
  }

  useEffect(() => {
    moodRef.current = mood;
  }, [mood]);

  useEffect(() => {
    const start = {
      x: Math.max(8, window.innerWidth - 92),
      y: Math.max(90, window.innerHeight - 178),
    };
    posRef.current = start;
    homeRef.current = start;
    targetRef.current = start;
    setPosition(start);
    setPositionReady(true);
    scheduleNap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (mood === "idle") return;
    const duration = mood === "fire" ? 2400 : mood === "celebrate" ? 1500 : 1100;
    const timer = window.setTimeout(() => setPetMood("idle"), duration);
    return () => window.clearTimeout(timer);
  }, [mood, setPetMood]);

  useEffect(() => {
    const syncVisibility = () => setPageVisible(document.visibilityState === "visible");
    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);
    return () => document.removeEventListener("visibilitychange", syncVisibility);
  }, []);

  useEffect(() => {
    function resize() {
      const next = {
        x: clamp(posRef.current.x, 8, window.innerWidth - 78),
        y: clamp(posRef.current.y, 80, window.innerHeight - 150),
      };
      posRef.current = next;
      homeRef.current = {
        x: clamp(homeRef.current.x, 8, window.innerWidth - 78),
        y: clamp(homeRef.current.y, 80, window.innerHeight - 150),
      };
      targetRef.current = next;
      setPosition(next);
    }
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  // Spring brain: chase the finger, then drift back home.
  useEffect(() => {
    if (!accountId || !enabled || dismissed || !positionReady) return;
    let raf = 0;
    const tick = () => {
      const node = buttonRef.current;
      if (node) {
        if (modeRef.current !== "drag") {
          const target = modeRef.current === "follow" ? targetRef.current : homeRef.current;
          velRef.current.x += (target.x - posRef.current.x) * 0.055;
          velRef.current.y += (target.y - posRef.current.y) * 0.055;
          velRef.current.x *= 0.78;
          velRef.current.y *= 0.78;
          velRef.current.x = clamp(velRef.current.x, -30, 30);
          velRef.current.y = clamp(velRef.current.y, -30, 30);
          posRef.current.x += velRef.current.x;
          posRef.current.y += velRef.current.y;
          if (Math.hypot(target.x - posRef.current.x, target.y - posRef.current.y) < 0.6) {
            posRef.current = { ...target };
          }
        } else {
          velRef.current.x *= 0.82;
          velRef.current.y *= 0.82;
        }
        const speed = Math.hypot(velRef.current.x, velRef.current.y);
        const stretch = Math.min(speed / 260, 0.1);
        node.style.left = `${posRef.current.x}px`;
        node.style.top = `${posRef.current.y}px`;
        node.style.setProperty("--pet-tilt", `${clamp(velRef.current.x * 0.55, -14, 14)}deg`);
        node.style.setProperty("--pet-stretch-x", `${1 - stretch * 0.7}`);
        node.style.setProperty("--pet-stretch-y", `${1 + stretch}`);
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [accountId, enabled, dismissed, positionReady]);

  // Watch the finger anywhere else on screen without stealing the scroll.
  useEffect(() => {
    if (!accountId || !enabled || dismissed || !positionReady) return;

    const isPet = (target: EventTarget | null) =>
      target instanceof Element && Boolean(target.closest(".jb-companion"));

    const aimAt = (clientX: number, clientY: number) => {
      targetRef.current = {
        x: clamp(clientX > window.innerWidth / 2 ? clientX - 92 : clientX + 18, 4, window.innerWidth - 76),
        y: clamp(clientY > 150 ? clientY - 104 : clientY + 24, 72, window.innerHeight - 148),
      };
    };

    const onDown = (e: PointerEvent) => {
      if (isPet(e.target)) return;
      wake();
      window.clearTimeout(returnTimer.current);
      modeRef.current = "follow";
      aimAt(e.clientX, e.clientY);
      const el = e.target instanceof Element ? e.target.closest("button,[role='button']") : null;
      const label = `${el?.getAttribute("aria-label") || ""} ${el?.textContent || ""}`;
      if (/like|heart|love/i.test(label)) {
        window.setTimeout(boop, 430);
      }
    };

    const onMove = (e: PointerEvent) => {
      if (isPet(e.target) || e.buttons === 0) return;
      if (brainRef.current === "nap") wake();
      modeRef.current = "follow";
      aimAt(e.clientX, e.clientY);
    };

    const onUp = (e: PointerEvent) => {
      if (isPet(e.target)) return;
      window.clearTimeout(returnTimer.current);
      returnTimer.current = window.setTimeout(() => {
        if (modeRef.current === "follow") modeRef.current = "home";
      }, 900);
      scheduleNap();
    };

    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });
    window.addEventListener("pointercancel", onUp, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, enabled, dismissed, positionReady]);

  if (!accountId || !enabled || dismissed || !positionReady) return null;

  function down(e: ReactPointerEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.stopPropagation();
    wake();
    window.clearTimeout(returnTimer.current);
    modeRef.current = "drag";
    velRef.current = { x: 0, y: 0 };
    shakeRef.current = { x: e.clientX, dir: 0, reversals: 0, lastFlip: 0 };
    const node = e.currentTarget;
    try {
      node.setPointerCapture(e.pointerId);
    } catch {
      // Pointer capture is a bonus, drag still works without it.
    }
    drag.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      x: posRef.current.x,
      y: posRef.current.y,
      armed: false,
      moved: false,
      timer: window.setTimeout(() => {
        drag.current.armed = true;
      }, 350),
    };
  }

  function move(e: ReactPointerEvent<HTMLButtonElement>) {
    e.stopPropagation();
    if (drag.current.pointerId !== e.pointerId || !drag.current.armed) return;
    drag.current.moved = true;
    const next = {
      x: clamp(e.clientX - 38, 4, window.innerWidth - 76),
      y: clamp(e.clientY - 38, 72, window.innerHeight - 148),
    };
    velRef.current = { x: next.x - posRef.current.x, y: next.y - posRef.current.y };
    posRef.current = next;
    homeRef.current = next;
    targetRef.current = next;

    const dx = e.clientX - shakeRef.current.x;
    const speed = Math.hypot(velRef.current.x, velRef.current.y);
    if (Math.abs(dx) >= 16) {
      const dir = Math.sign(dx);
      const now = performance.now();
      if (shakeRef.current.dir !== 0 && dir !== shakeRef.current.dir) {
        shakeRef.current.reversals = now - shakeRef.current.lastFlip < 550 ? shakeRef.current.reversals + 1 : 1;
        shakeRef.current.lastFlip = now;
      }
      shakeRef.current.dir = dir;
      shakeRef.current.x = e.clientX;
    }
    if (shakeRef.current.reversals >= 3 || speed > 72) {
      shakeRef.current.reversals = 0;
      dizzy();
    }
  }

  function up(e: ReactPointerEvent<HTMLButtonElement>) {
    e.stopPropagation();
    if (drag.current.pointerId !== e.pointerId) return;
    window.clearTimeout(drag.current.timer);
    const wasArmed = drag.current.armed;
    const moved = drag.current.moved;
    drag.current.pointerId = -1;
    modeRef.current = "home";
    setPosition({ ...posRef.current });
    scheduleNap();
    if (wasArmed && moved) {
      const centered =
        Math.hypot(e.clientX - window.innerWidth / 2, e.clientY - window.innerHeight / 2) <
        Math.min(130, window.innerWidth * 0.28);
      if (centered) {
        dismiss();
        return;
      }
    } else if (!wasArmed) {
      setPetMood("surprised");
      boop();
    }
  }

  return (
    <button
      ref={buttonRef}
      type="button"
      className={`jb-companion jb-companion-${mood} jb-companion-pet-${petId} jb-companion-brain-${brain}${pageVisible ? "" : " jb-companion-paused"}`}
      style={{ left: position.x, top: position.y }}
      aria-label={`${petName || "Microduck"}. Tap to boop. Hold and drag anywhere. Drop in the center to hide until next session.`}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="jb-companion-body">
        <PetAvatar petId={petId} className={`mood-${mood}`} />
        {brain === "boop" && (
          <span className="jb-companion-hearts" aria-hidden="true">
            <span>♥</span>
            <span>♥</span>
            <span>♥</span>
          </span>
        )}
        {brain === "dizzy" && (
          <span className="jb-companion-stars" aria-hidden="true">✦ ✦ ✦</span>
        )}
        {brain === "nap" && (
          <span className="jb-companion-zzz" aria-hidden="true">Z z z</span>
        )}
      </span>
      <span className="jb-companion-name">{petName || "Microduck"}</span>
      <span className="jb-companion-progress-label">Lv {petLevel} · {petXp % 100}/100 XP</span>
      <span className="jb-companion-progress"><span style={{ width: `${petXp % 100}%` }} /></span>
    </button>
  );
}
