import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useJail } from "@/lib/store";
import { PetAvatar } from "@/components/jailbreak/pet-avatar";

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

  useEffect(() => {
    setPosition({
      x: Math.max(8, window.innerWidth - 92),
      y: Math.max(90, window.innerHeight - 178),
    });
    setPositionReady(true);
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
      setPosition((p) => ({
        x: Math.max(8, Math.min(p.x, window.innerWidth - 78)),
        y: Math.max(80, Math.min(p.y, window.innerHeight - 150)),
      }));
    }
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  if (!accountId || !enabled || dismissed || !positionReady) return null;

  function down(e: ReactPointerEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.stopPropagation();
    const node = e.currentTarget;
    node.setPointerCapture(e.pointerId);
    drag.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      x: position.x,
      y: position.y,
      armed: false,
      moved: false,
      timer: window.setTimeout(() => { drag.current.armed = true; }, 350),
    };
  }

  function move(e: ReactPointerEvent<HTMLButtonElement>) {
    e.stopPropagation();
    if (drag.current.pointerId !== e.pointerId || !drag.current.armed) return;
    drag.current.moved = true;
    setPosition({
      x: Math.max(4, Math.min(e.clientX - 38, window.innerWidth - 76)),
      y: Math.max(72, Math.min(e.clientY - 38, window.innerHeight - 148)),
    });
  }

  function up(e: ReactPointerEvent<HTMLButtonElement>) {
    e.stopPropagation();
    if (drag.current.pointerId !== e.pointerId) return;
    window.clearTimeout(drag.current.timer);
    const wasArmed = drag.current.armed;
    const moved = drag.current.moved;
    drag.current.pointerId = -1;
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
    }
  }

  return (
    <button
      type="button"
      className={`jb-companion jb-companion-${mood} jb-companion-pet-${petId}${pageVisible ? "" : " jb-companion-paused"}`}
      style={{ left: position.x, top: position.y }}
      aria-label={`${petName || "Microduck"}. Hold and drag anywhere. Drop in the center to hide until next session.`}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onContextMenu={(e) => e.preventDefault()}
    >
      <PetAvatar petId={petId} className={`mood-${mood}`} />
      <span className="jb-companion-name">{petName || "Microduck"}</span>
      <span className="jb-companion-progress-label">Lv {petLevel} · {petXp % 100}/100 XP</span>
      <span className="jb-companion-progress"><span style={{ width: `${petXp % 100}%` }} /></span>
    </button>
  );
}
