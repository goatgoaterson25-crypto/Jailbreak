import { useEffect, useState, type FormEvent } from "react";
import { authClient, signOut } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { useJail } from "@/lib/store";
import { PetAvatar } from "@/components/jailbreak/pet-avatar";

type Role = "creator" | "discoverer";
type PetId =
  | "microduck-classic"
  | "microduck-cloud"
  | "microduck-shadow"
  | "microduck-neon"
  | "puppy-miya"
  | "kitten-kita"
  | "mochi"
  | "shadow-cat"
  | "neon-fox"
  | "robo-pup"
  | "dragonling"
  | "penguin"
  | "unicorn"
  | "baby-t-rex"
  | "pastel-idol"
  | "cyber_bunny"
type OutfitId = "street-black" | "cloud-runner" | "neon-night" | "royal-glow";
type NameStyle = "clean" | "hailey-serif" | "graffiti" | "bubble" | "chrome" | "neon" | "marker";
type NameEffect = "none" | "soft-glow" | "outline" | "gradient" | "subtle-shadow";
type ShowcaseVisibility = {
  careerLikes: boolean; followers: boolean; following: boolean; topVideos: boolean;
  topFollowers: boolean; likedVideos: boolean; topCreators: boolean; pet: boolean;
};
const CUSTOMIZE_BACKGROUNDS = ["galaxy", "clouds", "neon", "black", "white", "cyberpunk"] as const;
const CUSTOMIZE_AURAS = ["pink", "gold", "blue"] as const;
const SHOWCASE_OPTIONS = [
  ["careerLikes", "Career likes"], ["followers", "Followers"],
  ["following", "Following"], ["topVideos", "Top videos"],
  ["topFollowers", "Top followers"], ["likedVideos", "Liked videos"],
  ["topCreators", "Top creators"], ["pet", "Companion"],
] as const;

type AvatarChoice = { id: string; url: string; label: string };
const AVATAR_CHOICES: AvatarChoice[] = [
  { id: "boy-milo-happy", url: "/avatars/milo-happy.png", label: "Milo happy" },
  { id: "boy-milo-wink", url: "/avatars/milo-wink.png", label: "Milo wink" },
  { id: "boy-milo-laugh", url: "/avatars/milo-laugh.png", label: "Milo laugh" },
  { id: "boy-milo-in-love", url: "/avatars/milo-in-love.png", label: "Milo in love" },
  { id: "boy-milo-sleepy", url: "/avatars/milo-sleepy.png", label: "Milo sleepy" },
  { id: "girl-mimi-happy", url: "/avatars/mimi-happy.png", label: "Mimi happy" },
  { id: "girl-mimi-wink", url: "/avatars/mimi-wink.png", label: "Mimi wink" },
  { id: "girl-mimi-laugh", url: "/avatars/mimi-laugh.png", label: "Mimi laugh" },
  { id: "girl-mimi-in-love", url: "/avatars/mimi-in-love.png", label: "Mimi in love" },
  { id: "girl-mimi-sleepy", url: "/avatars/mimi-sleepy.png", label: "Mimi sleepy" },
];

type SavedProfile = {
  avatarId: string;
  avatarUrl: string;
  handle: string;
  displayName: string;
  role: Role;
  petEnabled: boolean;
  petId: PetId;
  petName: string;
  petLevel: number;
  petXp: number;
  outfitId: OutfitId;
  aura: "pink" | "gold" | "blue";
  background: "galaxy" | "clouds" | "neon" | "black" | "white" | "cyberpunk";
  butterflies: boolean;
  sparkles: boolean;
  nameDrop: string;
  nameStyle: NameStyle;
  nameEffect: NameEffect;
  nameOrnaments: string[];
  showcaseVisibility: ShowcaseVisibility;
};

const STARTER: SavedProfile = {
  avatarId: "boy-milo-happy",
  avatarUrl: "/avatars/milo-happy.png",
  handle: "",
  displayName: "",
  role: "discoverer",
  petEnabled: true,
  petId: "microduck-classic",
  petName: "Mochi",
  petLevel: 1,
  petXp: 0,
  outfitId: "street-black",
  aura: "pink",
  background: "galaxy",
  butterflies: true,
  sparkles: true,
  nameDrop: "",
  nameStyle: "clean",
  nameEffect: "none",
  nameOrnaments: [],
  showcaseVisibility: {
    careerLikes: true, followers: true, following: true, topVideos: true,
    topFollowers: true, likedVideos: true, topCreators: true, pet: true,
  },
};

const PETS: { id: PetId; title: string; detail: string; glyph: string; defaultName: string }[] = [
  { id: "microduck-classic", title: "Microduck", detail: "The original crowned companion", glyph: "🦆", defaultName: "Microduck" },
  { id: "microduck-cloud", title: "Cloud Duck", detail: "Soft glow, calm energy", glyph: "☁️", defaultName: "Cloud" },
  { id: "microduck-shadow", title: "Shadow Duck", detail: "Midnight collector", glyph: "🌑", defaultName: "Shadow" },
  { id: "microduck-neon", title: "Voltage Duck", detail: "Bright city energy", glyph: "⚡", defaultName: "Voltage" },
  { id: "puppy-miya", title: "Miya", detail: "A tiny sunshine puppy", glyph: "🐶", defaultName: "Miya" },
  { id: "kitten-kita", title: "Kita", detail: "A little cloud-soft kitten", glyph: "🐱", defaultName: "Kita" },
  { id: "shadow-cat", title: "Shadow Cat", detail: "Cool, mysterious night cat who follows you everywhere", glyph: "🐈‍⬛", defaultName: "Shadow" },
  { id: "neon-fox", title: "Neon Fox", detail: "Sly electric fox with a purple and cyan glow", glyph: "🦊", defaultName: "Neon" },
  { id: "robo-pup", title: "Robo Pup", detail: "Loyal robot puppy who beeps when happy", glyph: "🤖", defaultName: "Bolt" },
  { id: "dragonling", title: "Dragonling", detail: "Brave baby dragon with tiny fiery hiccups", glyph: "🐉", defaultName: "Ember" },
  { id: "penguin", title: "Penguin", detail: "Sweet waddly penguin who slides into conversations", glyph: "🐧", defaultName: "Pebble" },
  { id: "unicorn", title: "Unicorn", detail: "Gentle rainbow-maned unicorn with main character energy", glyph: "🦄", defaultName: "Nova" },
  { id: "mochi", title: "Mochi", detail: "Bouncy, music-obsessed bear who dances to every notification", glyph: "🧸", defaultName: "Mochi" },
  { id: "baby-t-rex", title: "Baby T-Rex", detail: "Tiny arms, huge roar energy, tries to look scary and immediately gets distracted by snacks", glyph: "🦖", defaultName: "Rexy" },
  { id: "pastel-idol", title: "Pastel Idol", detail: "Dreamy pastel idol who treats every profile like a tiny stage and never goes anywhere without her plush", glyph: "🎀", defaultName: "Lumi" },
  { id: "cyber_bunny", title: "Cyber Bunny", detail: "A glitch-touched digital bunny with mismatched neon eyes", glyph: "🐰", defaultName: "Glitch" },
];

const OUTFITS: { id: OutfitId; title: string; detail: string; locked?: boolean }[] = [
  { id: "street-black", title: "Blackout streetwear", detail: "Starter fit" },
  { id: "cloud-runner", title: "Cloud runner", detail: "Discovery milestone", locked: true },
  { id: "neon-night", title: "Neon night", detail: "Creator milestone", locked: true },
  { id: "royal-glow", title: "Royal glow", detail: "Secret collection", locked: true },
];

export function ProfileAccountHub({ view = "account" }: { view?: "account" | "pets" | "customize" }) {
  const { user, isPending } = useCurrentUserState();
  const name = useJail((s) => s.name);
  const aura = useJail((s) => s.aura);
  const background = useJail((s) => s.background);
  const butterflies = useJail((s) => s.butterflies);
  const sparkles = useJail((s) => s.sparkles);
  const setName = useJail((s) => s.setName);
  const setAura = useJail((s) => s.setAura);
  const setBackground = useJail((s) => s.setBackground);
  const pushToast = useJail((s) => s.pushToast);
  const addEmoji = useJail((s) => s.addEmoji);
  const toggleButterflies = useJail((s) => s.toggleButterflies);
  const toggleSparkles = useJail((s) => s.toggleSparkles);
  const filterUnlocked = useJail((s) => s.filterUnlocked);
  const filterOn = useJail((s) => s.filterOn);
  const toggleFilter = useJail((s) => s.toggleFilter);
  const setPetProfile = useJail((s) => s.setPetProfile);
  const petLevel = useJail((s) => s.petLevel);
  const petXp = useJail((s) => s.petXp);
  const uploadedAvatar = useJail((s) => s.avatar);
  const setDefaultAvatarUrl = useJail((s) => s.setDefaultAvatarUrl);
  const clearUploadedAvatar = useJail((s) => s.clearUploadedAvatar);

  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authName, setAuthName] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [profile, setProfile] = useState<SavedProfile>(STARTER);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (!user) {
      setLoaded(false);
      return;
    }
    let live = true;
    fetch("/api/profile", { credentials: "same-origin", cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Profile could not be loaded");
        return response.json();
      })
      .then((result: { profile?: Partial<SavedProfile> | null }) => {
        if (!live) return;
        const saved = result.profile;
        if (saved) {
          setProfile({
            ...STARTER,
            ...saved,
            nameOrnaments: Array.isArray(saved.nameOrnaments) ? saved.nameOrnaments.slice(0, 3) : [],
            showcaseVisibility: {
              ...STARTER.showcaseVisibility,
              ...(saved.showcaseVisibility && typeof saved.showcaseVisibility === "object"
                ? saved.showcaseVisibility
                : {}),
            },
            displayName: saved.displayName || user.displayName || name,
          });
          setDefaultAvatarUrl(saved.avatarUrl || STARTER.avatarUrl);
          setPetProfile({
            petEnabled: saved.petEnabled ?? true,
            petId: saved.petId ?? "microduck-classic",
            petName: saved.petName ?? "Mochi",
            petLevel: Math.max(saved.petLevel ?? 1, petLevel),
            petXp: Math.max(saved.petXp ?? 0, petXp),
          });
          if (saved.displayName) setName(saved.displayName);
          if (saved.aura) setAura(saved.aura);
          if (saved.background) setBackground(saved.background);
        } else {
          setDefaultAvatarUrl(STARTER.avatarUrl);
          setPetProfile({
            petEnabled: true,
            petId: "microduck-classic",
            petName: "Mochi",
            petLevel,
            petXp,
          });
          setProfile((current) => ({
            ...current,
            handle: `member_${user.id.toLowerCase().replace(/[^a-z0-9]/g, "").slice(-8).padStart(8, "0")}`,
            displayName: user.displayName || name,
            aura,
            background,
            butterflies,
            sparkles,
          }));
        }
        setLoaded(true);
      })
      .catch((error) => {
        if (live) {
          setLoaded(true);
          setMessage(error instanceof Error ? error.message : "Profile unavailable");
        }
      });
    return () => { live = false; };
  }, [user?.id]);

  async function submitAuth(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      if (mode === "signup") {
        const result = await authClient.signUp.email({
          name: authName.trim() || name || "Jailbreak member",
          email: email.trim(),
          password,
        });
        if (result.error) throw new Error(result.error.message || "Account creation failed");
      } else {
        const result = await authClient.signIn.email({
          email: email.trim(),
          password,
        });
        if (result.error) throw new Error(result.error.message || "Sign-in failed");
      }
      const sessionResult = await authClient.getSession();
      if (sessionResult.error || !sessionResult.data?.user?.id) {
        throw new Error(
          sessionResult.error?.message ||
          "Authentication returned, but no active session was found. Please try signing in."
        );
      }
      setMessage("Account verified. Loading your profile…");
      window.location.reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not authenticate");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setSigningOut(true);
    setMessage("");
    try {
      await signOut("/");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Sign-out failed. Please try again.");
      setSigningOut(false);
    }
  }

  function update<K extends keyof SavedProfile>(key: K, value: SavedProfile[K]) {
    const next = {
      ...profile,
      [key]: value,
      ...(key === "petId"
        ? { petName: PETS.find((pet) => pet.id === value)?.defaultName || profile.petName }
        : {}),
    } as SavedProfile;
    setProfile(next);
    if (key === "petEnabled" || key === "petId" || key === "petName") {
      setPetProfile(next);
    }
  }

  function updateShowcase(key: keyof ShowcaseVisibility, checked: boolean) {
    update("showcaseVisibility", { ...profile.showcaseVisibility, [key]: checked });
  }

  async function saveProfile() {
    if (!user) return;
    setSaving(true);
    setMessage("");
    try {
      const payload = {
        ...profile,
        petLevel,
        petXp,
        displayName: name || profile.displayName || user.displayName || "Jailbreak member",
        aura,
        background,
        butterflies,
        sparkles,
      };
      const response = await fetch("/api/profile", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Profile save failed");
      setName(payload.displayName);
      window.dispatchEvent(
        new CustomEvent("jailbreak:profile-saved", {
          detail: {
            nameDrop: payload.nameDrop,
            nameStyle: payload.nameStyle,
            nameEffect: payload.nameEffect,
          },
        }),
      );
      setDefaultAvatarUrl(profile.avatarUrl);
      pushToast("Profile saved to your account ✨");
      setMessage("Saved. Your profile follows your account across devices.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Profile save failed");
    } finally {
      setSaving(false);
    }
  }

  if (isPending) return <section className="card jb-account"><p>Loading account…</p></section>;

  if (!user) {
    return (
      <section className="card jb-account">
        <p className="jb-kicker">CLAIM YOUR JAILBREAK</p>
        <h3>{mode === "signup" ? "Create your profile" : "Welcome back"}</h3>
        <p className="jb-muted">Keep browsing as a guest. Create an account when you're ready to own your profile, pet and style.</p>
        <div className="jb-tabs">
          <button type="button" className={mode === "signup" ? "active" : ""} onClick={() => setMode("signup")}>Create account</button>
          <button type="button" className={mode === "signin" ? "active" : ""} onClick={() => setMode("signin")}>Sign in</button>
        </div>
        <form className="jb-auth-form" onSubmit={submitAuth}>
          {mode === "signup" ? (
            <input value={authName} onChange={(e) => setAuthName(e.target.value)} placeholder="Your display name" maxLength={32} />
          ) : null}
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" />
          <input type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (8+ characters)" />
          <button className="go" type="submit" disabled={busy}>{busy ? "One moment…" : mode === "signup" ? "Create my account" : "Sign in"}</button>
        </form>
        {message ? <p className="jb-message">{message}</p> : null}
      </section>
    );
  }

  return (
    <section className="card jb-account">
      <p className="jb-kicker">{view === "customize" ? "CUSTOMIZE STUDIO" : "YOUR ACCOUNT"}</p>
      {view === "account" ? (
        <>
      <label className="jb-field">
        Public handle
        <span className="jb-muted">Your @ name on videos.</span>
        <span className="jb-handle-input">
          <span aria-hidden="true">@</span>
          <input
            value={profile.handle}
            maxLength={20}
            minLength={3}
            autoComplete="off"
            spellCheck={false}
            aria-label="Public handle"
            onChange={(event) =>
              update("handle", event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 20))
            }
            placeholder="your_handle"
          />
        </span>
      </label>
      <h3>Your profile, your world</h3>
      <p className="jb-muted">This profile is saved to your account. Your public feed stays open to everyone.</p>

      {!loaded ? <p>Loading your saved profile…</p> : (
        <>
          <div className="jb-section-title">Your lane</div>
          <div className="jb-role-grid">
            <button type="button" className={profile.role === "creator" ? "jb-role selected" : "jb-role"} onClick={() => update("role", "creator")}>
              <b>✨ Creator</b><span>Post videos, build your name and grow your crowd.</span>
            </button>
            <button type="button" className={profile.role === "discoverer" ? "jb-role selected" : "jb-role"} onClick={() => update("role", "discoverer")}>
              <b>🌀 Discoverer</b><span>Find new loops, follow creators and collect discoveries.</span>
            </button>
          </div>

        </>
        )}
        </>
      ) : null}

      {view === "customize" ? (
        <>
          <div className="jb-section-title">Look</div>
          <div className="jb-avatar-picker">
            <div className="jb-section-title">Profile picture</div>
            <p className="jb-muted">No profile picture? Pick Milo or Mimi instead.</p>
            <div className="jb-avatar-preview">
              <div className="jb-avatar-preview-image">
                <img
                  src={profile.avatarUrl || "/avatars/milo-happy.png"}
                  alt={profile.avatarId || "Selected profile avatar"}
                  onError={(event) => {
                    event.currentTarget.hidden = true;
                    event.currentTarget.parentElement?.classList.add("is-broken");
                  }}
                />
              </div>
              <div><b>{AVATAR_CHOICES.find((choice) => choice.id === profile.avatarId)?.label || "Milo happy"}</b>
                <small>{uploadedAvatar ? "Your uploaded photo is currently displayed." : "This is your profile picture."}</small>
              </div>
            </div>
            <div className="jb-avatar-grid">
              {AVATAR_CHOICES.map((choice) => (
                <button
                  type="button"
                  key={choice.id}
                  aria-label={`Choose ${choice.label}`}
                  aria-pressed={profile.avatarId === choice.id}
                  className={profile.avatarId === choice.id ? "jb-avatar-choice selected" : "jb-avatar-choice"}
                  onClick={() => {
                    update("avatarId", choice.id);
                    update("avatarUrl", choice.url);
                    setDefaultAvatarUrl(choice.url);
                  }}
                >
                  <span className="jb-avatar-choice-image">
                    <img
                      src={choice.url}
                      alt={choice.label}
                      loading="lazy"
                      onError={(event) => {
                        event.currentTarget.hidden = true;
                        event.currentTarget.parentElement?.classList.add("is-broken");
                      }}
                    />
                  </span>
                  <small>{choice.label.replace("Milo ", "").replace("Mimi ", "")}</small>
                </button>
              ))}
            </div>
            {uploadedAvatar ? (
              <button
                type="button"
                className="ghost jb-avatar-remove"
                onClick={async () => {
                  try {
                    await clearUploadedAvatar();
                    pushToast("Uploaded photo removed. Your selected avatar is showing.");
                  } catch (error) {
                    pushToast(error instanceof Error ? error.message : "Could not remove photo");
                  }
                }}
              >Remove uploaded photo</button>
            ) : null}
          </div>
          <div className="jb-section-title">Background</div>
          <div className="swatches">
            {CUSTOMIZE_BACKGROUNDS.map((item) => (
              <button type="button" key={item} className={background === item ? `swatch on mesh-${item}` : `swatch mesh-${item}`} aria-pressed={background === item} onClick={() => { setBackground(item); update("background", item); setMessage("Background set. Tap Save to publish it to your room."); }}>
                <span className="swatch-label">{item}</span>
              </button>
            ))}
          </div>
          <div className="jb-section-title">Aura</div>
          <div className="swatches">
            {CUSTOMIZE_AURAS.map((item) => (
              <button type="button" key={item} className={aura === item ? "swatch on" : "swatch"} aria-pressed={aura === item} onClick={() => setAura(item)}>
                <span className={`aura aura-${item}`} />
                <span className="swatch-label">{item}</span>
              </button>
            ))}
          </div>
          <div className="jb-section-title">Name</div>
          <div className="jb-section-title">Name Drip</div>
          <label className="jb-field">
            <span>Name Drop</span>
            <input value={profile.nameDrop} maxLength={80}
              placeholder="Your signature name or symbols"
              onChange={(e) => update("nameDrop", e.target.value)} />
          </label>
          <label className="jb-field">
            <span>Name style</span>
            <select value={profile.nameStyle}
              onChange={(e) => update("nameStyle", e.target.value as NameStyle)}>
              <option value="clean">Clean</option>
              <option value="hailey-serif">Hailey serif</option>
              <option value="graffiti">Graffiti</option>
              <option value="bubble">Bubble</option>
              <option value="chrome">Chrome</option>
              <option value="neon">Neon</option>
              <option value="marker">Marker</option>
            </select>
          </label>
          <label className="jb-field">
            <span>Name effect</span>
            <select value={profile.nameEffect}
              onChange={(e) => update("nameEffect", e.target.value as NameEffect)}>
              <option value="none">None</option>
              <option value="soft-glow">Soft glow</option>
              <option value="outline">Outline</option>
              <option value="gradient">Gradient</option>
              <option value="subtle-shadow">Subtle shadow</option>
            </select>
          </label>
          <label className="jb-field">
            <span>Name ornaments (up to 3)</span>
            <input value={profile.nameOrnaments.join(", ")} maxLength={80}
              placeholder="Pick ornaments below"
              onChange={(e) => update("nameOrnaments",
                [...new Set(e.target.value.split(",").map((v) => v.trim().toLowerCase())
                  .filter((v) => /^[a-z0-9_-]{1,24}$/.test(v)))].slice(0, 3))} />
            <span className="jb-muted">Pick up to three.</span>
          </label>
          <div className="chips">
            {["🦋", "✨", "💅", "🌙", "🌸"].map((emoji) => (
              <button key={emoji} type="button" className="chip" onClick={() => addEmoji(emoji)}>{emoji}</button>
            ))}
          </div>
        </>
      ) : null}

      {view === "pets" || view === "customize" ? (
        <>
          <div className="jb-pet-head">
            <div><div className="jb-section-title">Microduck club</div><p className="jb-muted">Choose your companion or go solo. No pet is required.</p></div>
            <button type="button" className={profile.petEnabled ? "jb-solo" : "jb-solo active"} onClick={() => update("petEnabled", !profile.petEnabled)}>{profile.petEnabled ? "Go solo" : "Choose a pet"}</button>
          </div>

          {profile.petEnabled ? (
            <>
              <div className="jb-pet-stage">
                <PetAvatar petId={profile.petId} className="jb-pet-profile-preview" />
                <div className="jb-pet-copy">
                  <b>{PETS.find((pet) => pet.id === profile.petId)?.title || "Microduck"}</b>
                  <span>Level {petLevel} · {petXp} XP</span>
                  <small>Growing with your genuine Jailbreak activity.</small>
                </div>
              </div>
              <div className="jb-pet-grid">
                {PETS.map((pet) => (
                  <button type="button" key={pet.id} className={profile.petId === pet.id ? "jb-pet-choice selected" : "jb-pet-choice"} onClick={() => update("petId", pet.id)}>
                    <PetAvatar petId={pet.id} className="jb-pet-picker-sprite" />
                    <b>{pet.title}</b><small>{pet.detail}</small>
                  </button>
                ))}
              </div>
              <label className="jb-field"><span>Name your companion</span><input value={profile.petName} maxLength={18} onChange={(e) => update("petName", e.target.value)} /></label>

              <div className="jb-section-title">The wardrobe</div>
              <div className="jb-outfits">
                {OUTFITS.map((fit) => (
                  <button type="button" key={fit.id} disabled={fit.locked} className={profile.outfitId === fit.id ? "jb-outfit selected" : "jb-outfit"} onClick={() => update("outfitId", fit.id)}>
                    <span className="jb-fit-icon">🧥</span><b>{fit.title}</b><small>{fit.locked ? `🔒 ${fit.detail}` : fit.detail}</small>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="jb-solo-state"><b>Independent energy.</b><span>Your profile and progression still work without a Microduck.</span></div>
          )}

        </>
      ) : null}

      {view === "account" ? (
        <>
          <div className="jb-section-title">Profile showcase visibility</div>
          <p className="jb-muted">Choose which showcase sections appear on your profile.</p>
          <div className="jb-showcase-visibility">
            {SHOWCASE_OPTIONS.map(([key, label]) => (
              <label className="jb-field" key={key}>
                <span>{label}</span>
                <input type="checkbox" checked={profile.showcaseVisibility[key]}
                  onChange={(e) => updateShowcase(key, e.target.checked)} />
              </label>
            ))}
          </div>
        </>
      ) : null}

      {view === "customize" ? (
        <>
          <div className="jb-section-title">Effects</div>
          <div className="toggles">
            <button type="button" className={butterflies ? "toggle on" : "toggle"} aria-pressed={butterflies} onClick={toggleButterflies}>Butterflies {butterflies ? "on" : "off"}</button>
            <button type="button" className={sparkles ? "toggle on" : "toggle"} aria-pressed={sparkles} onClick={toggleSparkles}>Sparkles {sparkles ? "on" : "off"}</button>
            <button type="button" className={filterOn ? "toggle on" : "toggle"} disabled={!filterUnlocked} aria-pressed={filterOn} onClick={toggleFilter}>{filterUnlocked ? (filterOn ? "Glitch filter on" : "Glitch filter off") : "Glitch filter locked"}</button>
          </div>
        </>
      ) : null}

          {message ? <p className="jb-message">{message}</p> : null}
          <button className="go jb-save" type="button" disabled={saving || signingOut} onClick={() => void saveProfile()}>{saving ? "Saving…" : "Save my profile"}</button>
          {view === "account" ? (
            <button
              className="ghost jb-logout"
              type="button"
              disabled={signingOut}
              onClick={() => void logout()}
            >
              {signingOut ? "Signing out…" : "Sign out"}
            </button>
          ) : null}

    </section>
  );
}
