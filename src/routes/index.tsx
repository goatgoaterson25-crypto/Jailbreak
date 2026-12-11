import { createFileRoute } from "@tanstack/react-router";
import { JailbreakApp } from "@/components/jailbreak/app";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return <JailbreakApp />;
}
