import { createFileRoute } from "@tanstack/react-router";
import {
  STATE_COOKIE,
  buildAuthorizeUrl,
  cookie,
  discover,
  getOrRegisterClient,
  originOf,
  pkceChallenge,
  randomToken,
  redirectUriFor,
} from "@/lib/sultan-sso.server";

export const Route = createFileRoute("/api/public/sso/sultan/start")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        let origin: string;
        try {
          origin = originOf(request);
        } catch {
          return new Response("Invalid sign-in origin", { status: 400 });
        }
        try {
          const doc = await discover();
          const redirectUri = redirectUriFor(origin);
          const client = await getOrRegisterClient(doc, redirectUri);
          const state = randomToken();
          const nonce = randomToken();
          const verifier = randomToken(48);
          const location = buildAuthorizeUrl(
            doc,
            client.client_id,
            redirectUri,
            state,
            nonce,
            await pkceChallenge(verifier),
          );
          const headers = new Headers({ Location: location, "Cache-Control": "no-store" });
          headers.append(
            "Set-Cookie",
            cookie(STATE_COOKIE, JSON.stringify({ state, nonce, verifier }), {
              maxAge: 600,
              path: "/api/public/sso/sultan",
              secure: origin.startsWith("https"),
            }),
          );
          return new Response(null, { status: 302, headers });
        } catch (e) {
          console.error("sultan sso start", e);
          return Response.redirect(`${origin}/login?sso_error=start`, 302);
        }
      },
    },
  },
});
