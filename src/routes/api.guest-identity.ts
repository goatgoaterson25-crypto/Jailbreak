import { createFileRoute } from "@tanstack/react-router";
import { getSessionUser } from "@/lib/auth/verify.server";
import { assertSameSiteRequest } from "@/lib/auth/isolation.server";
import {
  createGuestIdentity,
  verifyGuestIdentity,
} from "@/lib/guest-identity.server";

export const Route = createFileRoute("/api/guest-identity")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          assertSameSiteRequest();

          const user = await getSessionUser();
          if (user) {
            return Response.json(
              {
                creatorId: user.id,
                authenticated: true,
              },
              { headers: { "Cache-Control": "no-store" } },
            );
          }

          const existing = verifyGuestIdentity(request);
          if (existing) {
            return Response.json(
              {
                creatorId: existing,
                authenticated: false,
              },
              { headers: { "Cache-Control": "no-store" } },
            );
          }

          const guest = createGuestIdentity();
          return Response.json(
            {
              creatorId: guest.id,
              authenticated: false,
            },
            {
              headers: {
                "Set-Cookie": guest.cookie,
                "Cache-Control": "no-store",
              },
            },
          );
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "Guest identity failed";
          const status = message.includes("cross-site") ? 403 :
            message.includes("signing secret") ? 503 : 500;

          console.error("[api/guest-identity]", message);
          return Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
        }
      },
    },
  },
});
