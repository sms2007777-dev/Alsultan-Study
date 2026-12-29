import { createServerFn } from "@tanstack/react-start";
import { getCookie, deleteCookie } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";

/** Consumes the one-time HttpOnly SSO cookie and returns a session for the browser client to store. */
export const finishSultanSso = createServerFn({ method: "POST" }).handler(async () => {
  const hash = getCookie("sultan_sso_session");
  deleteCookie("sultan_sso_session", { path: "/" });
  if (!hash) return { ok: false as const };
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  const sb = createClient(process.env["SUPABASE_URL"]!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`)
          h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
  const { data, error } = await sb.auth.verifyOtp({ token_hash: hash, type: "magiclink" });
  if (error || !data.session) {
    console.error("sso verify failed", error?.message);
    return { ok: false as const };
  }
  return {
    ok: true as const,
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
  };
});
