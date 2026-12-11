import { useEffect } from "react";
import { useJail } from "@/lib/store";
import { Feed } from "@/components/jailbreak/feed";
import { UploadView } from "@/components/jailbreak/upload";

export function JailbreakApp() {
  const mode = useJail((s) => s.mode);
  const toasts = useJail((s) => s.toasts);

  useEffect(() => {
    void useJail.getState().boot();
  }, []);

  useEffect(() => {
    if (!toasts.length) return;
    const id = toasts[0]?.id;
    if (id == null) return;
    const timer = window.setTimeout(() => useJail.getState().dismissToast(id), 2800);
    return () => window.clearTimeout(timer);
  }, [toasts]);

  return (
    <main className="app-root">
      <div className="stage">
        {mode === "feed" ? <Feed /> : <UploadView />}
        <div className="toasts" aria-live="polite">
          {toasts.map((item) => (
            <div className="toast" key={item.id}>
              {item.text}
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
