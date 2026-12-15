import { useEffect } from "react";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { useJail } from "@/lib/store";
import { Feed } from "@/components/jailbreak/feed";
import { UploadView } from "@/components/jailbreak/upload";
import { MicroduckCompanion } from "@/components/jailbreak/microduck-companion";

export function JailbreakApp() {
  const mode = useJail((s) => s.mode);
  const toasts = useJail((s) => s.toasts);
  const { user, isPending } = useCurrentUserState();

  useEffect(() => {
    void useJail.getState().boot();
  }, []);

  useEffect(() => {
    if (isPending) return;
    useJail.getState().setAccountIdentity(user?.id ?? null, user?.displayName);
  }, [isPending, user?.id, user?.displayName]);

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
        <MicroduckCompanion />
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
