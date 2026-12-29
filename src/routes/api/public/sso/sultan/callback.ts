import { createFileRoute } from "@tanstack/react-router";
import {
  SESSION_COOKIE,
  STATE_COOKIE,
  cookie,
  discover,
  exchangeAndGetIdentity,
  getOrRegisterClient,
  issueLocalLoginToken,
  originOf,
  readCookie,
  redirectUriFor,
} from "@/lib/sultan-sso.server";

export const Route = createFileRoute("/api/public/sso/sultan/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        let origin: string;
        try {
          origin = originOf(request);
        } catch {
          return new Response("Invalid sign-in origin", { status: 400 });
        }
        const secure = origin.startsWith("https");
        const fail = (code: string) => {
          const headers = new Headers({
            Location: `${origin}/login?sso_error=${code}`,
            "Cache-Control": "no-store",
          });
          headers.append(
            "Set-Cookie",
            cookie(STATE_COOKIE, "", { maxAge: 0, path: "/api/public/sso/sultan", secure }),
          );
          return new Response(null, { status: 302, headers });
        };
        const url = new URL(request.url);
        if (url.searchParams.get("error")) return fail("denied");
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        let saved: { state: string; nonce: string; verifier: string } | null = null;
        try {
          saved = JSON.parse(readCookie(request, STATE_COOKIE) ?? "null");
        } catch {
          saved = null;
        }
        if (!code || !state || !saved || saved.state !== state) return fail("state");
        try {
          const doc = await discover();
          const redirectUri = redirectUriFor(origin);
          const client = await getOrRegisterClient(doc, redirectUri);
          const { email, name } = await exchangeAndGetIdentity(
            doc,
            client,
            code,
            saved.verifier,
            redirectUri,
            saved.nonce,
          );
          const hash = await issueLocalLoginToken(email, name);
          const headers = new Headers({
            Location: `${origin}/login?sso=complete`,
            "Cache-Control": "no-store",
          });
          headers.append(
            "Set-Cookie",
            cookie(STATE_COOKIE, "", { maxAge: 0, path: "/api/public/sso/sultan", secure }),
          );
          headers.append(
            "Set-Cookie",
            cookie(SESSION_COOKIE, hash, { maxAge: 120, path: "/", secure }),
          );
          return new Response(null, { status: 302, headers });
        } catch (e) {
          console.error("sultan sso callback", e);
          return fail((e as Error).message === "inactive" ? "inactive" : "callback");
        }
      },
    },
  },
});
