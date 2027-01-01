import { useId, type CSSProperties } from "react";

export type NameplateTemplateId =
  | "chrome-neon" | "ice-chrome" | "black-gold"
  | "bubble-pop" | "lavender-script" | "holo-celestial";

type Template = {
  id: NameplateTemplateId; label: string; fontFamily: string;
  gradient: string; edge: string; glow: string; extrude: string;
  sticker: string; stickerAfter: string; transform: string;
  textTransform: "uppercase" | "none"; letterSpacing: string;
};

export const NAMEPLATE_TEMPLATES: Template[] = [
  { id: "chrome-neon", label: "Black Chrome Neon", fontFamily: "'Bungee', 'Arial Black', sans-serif",
    gradient: "linear-gradient(180deg,#ffffff 0%,#aeb8c2 28%,#050505 52%,#454b54 72%,#eaf7ff 100%)",
    edge: "#39ff14", glow: "rgba(57,255,20,.8)", extrude: "#031a00",
    sticker: "✦", stickerAfter: "✦", transform: "rotate(-2deg) skewX(-7deg)",
    textTransform: "uppercase", letterSpacing: ".01em" },
  { id: "ice-chrome", label: "Ice Chrome Wildstyle", fontFamily: "'Russo One', 'Arial Black', sans-serif",
    gradient: "linear-gradient(180deg,#ffffff 0%,#bffcff 30%,#1597ff 55%,#062a66 78%,#dff9ff 100%)",
    edge: "#00d5ff", glow: "rgba(0,213,255,.85)", extrude: "#001a33",
    sticker: "⚡", stickerAfter: "✦", transform: "rotate(-2deg) skewX(-9deg)",
    textTransform: "uppercase", letterSpacing: ".02em" },
  { id: "black-gold", label: "Black Gold Varsity", fontFamily: "'Cinzel Decorative', Georgia, serif",
    gradient: "linear-gradient(180deg,#fff8c9 0%,#f3d27a 30%,#8a5a00 55%,#2a1a00 76%,#ffe98a 100%)",
    edge: "#d4af37", glow: "rgba(212,175,55,.75)", extrude: "#1a1000",
    sticker: "👑", stickerAfter: "💎", transform: "rotate(-1deg)",
    textTransform: "uppercase", letterSpacing: ".03em" },
  { id: "bubble-pop", label: "Bubble Pop", fontFamily: "'Baloo 2', 'Trebuchet MS', sans-serif",
    gradient: "linear-gradient(180deg,#ffe3f6 0%,#ff7ad9 38%,#ff3fb4 62%,#8b3dff 100%)",
    edge: "#ffffff", glow: "rgba(255,95,200,.85)", extrude: "#5b1a8f",
    sticker: "🎀", stickerAfter: "💖", transform: "rotate(-2deg)",
    textTransform: "none", letterSpacing: "-.01em" },
  { id: "lavender-script", label: "Lavender Script", fontFamily: "'Great Vibes', cursive",
    gradient: "linear-gradient(180deg,#ffffff 0%,#eadcff 35%,#b794ff 68%,#6f4fd8 100%)",
    edge: "#ffffff", glow: "rgba(183,148,255,.9)", extrude: "#3d2578",
    sticker: "🦋", stickerAfter: "✨", transform: "rotate(-2deg)",
    textTransform: "none", letterSpacing: "0" },
  { id: "holo-celestial", label: "Holo Celestial", fontFamily: "'Pacifico', cursive",
    gradient: "linear-gradient(92deg,#8be9ff 0%,#ffb3ff 30%,#fff3a3 55%,#9dffd1 78%,#8be9ff 100%)",
    edge: "#ffffff", glow: "rgba(255,179,255,.9)", extrude: "#46306e",
    sticker: "🌙", stickerAfter: "⭐", transform: "rotate(-2deg)",
    textTransform: "none", letterSpacing: "0" },
];

export const NAMEPLATE_PALETTES: Record<NameplateTemplateId, string[]> = {
  "chrome-neon": ["#39ff14", "#00d5ff", "#b26bff", "#ff3131"],
  "ice-chrome": ["#00d5ff", "#7c4dff", "#00ffb3", "#ff5fc8"],
  "black-gold": ["#d4af37", "#f5d0a9", "#c0c0c0", "#ff8fa3"],
  "bubble-pop": ["#ffffff", "#ffe45e", "#7df9ff", "#ffb3d9"],
  "lavender-script": ["#ffffff", "#ffd6f2", "#b8f1ff", "#ffe9a8"],
  "holo-celestial": ["#ffffff", "#ffb3ff", "#8be9ff", "#fff3a3"],
};

export function cleanNameplateName(name?: string | null) {
  const cleaned = (name ?? "").replace(/[^\p{L}\p{N} '\-]/gu, " ").replace(/\s+/g, " ").trim();
  return cleaned || "Jailbreak";
}

export function nameplateTemplateFor(name?: string | null, legacyStyle?: string | null): NameplateTemplateId {
  const clean = cleanNameplateName(name).toLowerCase();
  if (clean === "hailey") return "bubble-pop";
  if (clean === "danny") return "chrome-neon";
  if (legacyStyle === "graffiti") return "chrome-neon";
  if (legacyStyle === "chrome") return "ice-chrome";
  if (legacyStyle === "bubble" || legacyStyle === "marker") return "bubble-pop";
  if (legacyStyle === "hailey-serif") return "lavender-script";
  if (legacyStyle === "neon") return "holo-celestial";
  return "bubble-pop";
}

export function Nameplate({ name, templateId = "bubble-pop", paletteIndex = 0, size = "feed" }: {
  name?: string | null; templateId?: NameplateTemplateId;
  paletteIndex?: number; size?: "feed" | "profile" | "picker";
}) {
  const t = NAMEPLATE_TEMPLATES.find((x) => x.id === templateId) ?? NAMEPLATE_TEMPLATES[3];
  const edge = NAMEPLATE_PALETTES[t.id][paletteIndex % 4] ?? t.edge;
  const text = cleanNameplateName(name);
  const display = t.textTransform === "uppercase" ? text.toUpperCase() : text;
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const gradId = `jb-grad-${uid}`;
  const shineId = `jb-shine-${uid}`;
  const stops: { color: string; offset: string }[] = [];
  const re = /(#[0-9a-fA-F]{3,8}|rgba?\([^)]+\))\s+(\d+)%/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(t.gradient)) !== null) stops.push({ color: m[1], offset: `${m[2]}%` });
  if (!stops.length) stops.push({ color: "#ffffff", offset: "0%" }, { color: edge, offset: "100%" });
  const horizontal = t.gradient.includes("92deg");
  const charW = t.id === "chrome-neon" ? 0.8 : t.id === "ice-chrome" ? 0.76 : t.id === "black-gold" ? 0.74 : t.id === "bubble-pop" ? 0.64 : 0.52;
  const widthUnits = Math.ceil(display.length * charW * 100 + 90);
  const fontSize = t.id === "lavender-script" || t.id === "holo-celestial" ? 118 : 104;
  const letterSpacing = parseFloat(t.letterSpacing) * 100 || 0;
  const widthCss = size === "profile"
    ? `min(88vw, ${Math.max(250, Math.round(widthUnits * 0.74))}px)`
    : size === "picker" ? "100%"
    : `min(74vw, ${Math.max(175, Math.round(widthUnits * 0.58))}px)`;
  const wrap: CSSProperties = {
    position: "relative", display: "inline-block", width: widthCss, maxWidth: "88vw",
    transform: t.transform, userSelect: "none",
    filter: "drop-shadow(0 5px 7px rgba(0,0,0,.55)) saturate(1.15)",
  };
  const textProps = {
    x: "50%", y: 102, textAnchor: "middle" as const,
    fontFamily: t.fontFamily, fontWeight: 900, fontSize, letterSpacing,
    strokeLinejoin: "round" as const, paintOrder: "stroke fill" as const,
  };
  return (
    <span className="jb-nameplate" style={wrap} aria-label={text}>
      <svg viewBox={`0 0 ${widthUnits} 162`} role="img" aria-label={text}
        style={{ display: "block", width: "100%", height: "auto", overflow: "visible" }}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2={horizontal ? "1" : "0"} y2={horizontal ? "0" : "1"}>
            {stops.map((s, i) => <stop key={i} offset={s.offset} stopColor={s.color} />)}
          </linearGradient>
          <linearGradient id={shineId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="48%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[10, 7, 4].map((o) => (
          <text key={o} {...textProps} transform={`translate(${o * 0.55} ${o})`}
            fill={t.extrude} stroke={t.extrude} strokeWidth={13}>{display}</text>
        ))}
        <text {...textProps} fill="none" stroke={edge} strokeWidth={15}
          style={{ filter: `drop-shadow(0 0 9px ${t.glow}) drop-shadow(0 0 20px ${t.glow})` }}>{display}</text>
        <text {...textProps} fill={`url(#${gradId})`} stroke="rgba(0,0,0,.45)" strokeWidth={2.5}>{display}</text>
        <text {...textProps} fill={`url(#${shineId})`} opacity={0.85}>{display}</text>
        <line x1="7%" x2="93%" y1="142" y2="142" stroke={edge} strokeWidth={7} strokeLinecap="round"
          opacity={0.92} style={{ filter: `drop-shadow(0 0 8px ${t.glow})` }} />
      </svg>
      <span aria-hidden style={{ position: "absolute", left: "-2%", top: "-16%", fontSize: "clamp(15px,4.4vw,26px)",
        filter: "drop-shadow(0 3px 5px rgba(0,0,0,.5))" }}>{t.sticker}</span>
      <span aria-hidden style={{ position: "absolute", right: "-2%", top: "-13%", fontSize: "clamp(16px,4.8vw,28px)",
        filter: "drop-shadow(0 3px 5px rgba(0,0,0,.5))" }}>{t.stickerAfter}</span>
    </span>
  );
}

export function NameplatePicker({ name, value, paletteIndex = 0, onChange }: {
  name?: string | null; value: NameplateTemplateId; paletteIndex?: number;
  onChange: (templateId: NameplateTemplateId, paletteIndex: number) => void;
}) {
  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        {NAMEPLATE_TEMPLATES.map((t) => (
          <button key={t.id} type="button" onClick={() => onChange(t.id, 0)}
            style={{ borderRadius: 20, padding: "18px 8px 12px", cursor: "pointer", color: "#fff",
              background: "radial-gradient(circle at 50% 0%,#2b2b38,#0b0b12 72%)",
              border: value === t.id ? `2px solid ${t.edge}` : "2px solid rgba(255,255,255,.14)" }}>
            <Nameplate name={name} templateId={t.id} size="picker" />
            <div style={{ marginTop: 10, fontSize: 12, fontWeight: 800, letterSpacing: ".06em",
              textTransform: "uppercase", opacity: 0.85 }}>{t.label}</div>
          </button>
        ))}
      </div>
      <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 14 }}>
        {NAMEPLATE_PALETTES[value].map((color, i) => (
          <button key={color} type="button" aria-label={`Palette ${i + 1}`}
            onClick={() => onChange(value, i)}
            style={{ width: 34, height: 34, borderRadius: 999, background: color, cursor: "pointer",
              border: paletteIndex === i ? "3px solid #fff" : "3px solid rgba(255,255,255,.25)" }} />
        ))}
      </div>
    </div>
  );
}
