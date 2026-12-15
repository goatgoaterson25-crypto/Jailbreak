import { useState } from "react";
import { Upload } from "lucide-react";
import { channelNow, fmt } from "@/lib/algo";
import { useJail } from "@/lib/store";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { ProfileAccountHub } from "./profile-account-hub";

export function UploadView() {
  const { user, isPending } = useCurrentUserState();
  const clips = useJail((s) => s.clips);
  const urls = useJail((s) => s.urls);
  const totalHearts = useJail((s) => s.totalHearts);
  const addFiles = useJail((s) => s.addFiles);
  const setMode = useJail((s) => s.setMode);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const channel = channelNow();
  const ready = clips.length > 0 && !busy;
  const first = totalHearts === 0;

  if (isPending) {
    return <section className="upload"><p>Checking your account…</p></section>;
  }
  if (!user) {
    return (
      <section className="upload">
        <h1 className="headline">Your creator era starts with an account.</h1>
        <p className="dek">Browsing and liking stay free. Create an account to post videos.</p>
        <ProfileAccountHub />
        <button className="ghost" type="button" onClick={() => setMode("feed")}>Back to scrolling</button>
      </section>
    );
  }

  async function onFiles(list: FileList | null) {
    const files = Array.from(list ?? []);
    if (!files.length) return;
    setBusy(true);
    try {
      await addFiles(files);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className={drag ? "upload drag" : "upload"}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        void onFiles(e.dataTransfer.files);
      }}
    >
      <div className="upload-kicker">
        <span className="wordmark">Jailbreak</span>
        <span>{channel}</span>
      </div>
      <h1 className="headline">Be queen for tonight.</h1>
      <p className="dek">
        Shameless fun. Dies tomorrow. No DMs, no comments, no permanent record. Dance is the whole language.
      </p>

      <div className="file-btn">
        <input
          className="file-cover"
          type="file"
          accept="video/*"
          multiple
          aria-label="Upload videos from phone"
          onChange={(e) => {
            void onFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <Upload size={18} aria-hidden />
        <span>{busy ? "Uploading video…" : "Upload videos from phone"}</span>
      </div>

      <p className="grid-label">Preview grid · {clips.length} in memory</p>
      <div className="thumbs">
        {clips.map((clip) => (
          <div className="thumb" key={clip.id}>
            {urls[clip.id] ? (
              <video
                className="cover-video"
                src={urls[clip.id]}
                muted
                playsInline
                preload="metadata"
                onLoadedMetadata={(e) => {
                  const node = e.currentTarget;
                  const t = Math.min(0.25, (node.duration || 1) / 4);
                  if (t > 0) node.currentTime = t;
                }}
              />
            ) : null}
            <span>{fmt(clip.hearts)} ♥</span>
          </div>
        ))}
        {clips.length === 0
          ? [0, 1, 2].map((slot) => (
              <div className="thumb-empty" key={slot}>
                7S
              </div>
            ))
          : null}
      </div>

      <button className="go" type="button" disabled={!ready} onClick={() => setMode("feed")}>
        {first ? "Start scrolling as first user →" : "Back to the floor →"}
      </button>

      <p className="tip">
        Tip: open in your browser and add to your Home Screen for the app feel. Videos are shared to the public feed and expire after 24 hours.
      </p>
    </section>
  );
}
