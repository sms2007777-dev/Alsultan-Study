import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;
const MAX_REQUESTS_PER_HOUR = 8;

const emailSchema = z.object({ email: z.string().email().max(160) });

type AdminClient = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function logAttempt(
  db: AdminClient,
  input: { email: string; action: string; success: boolean; reason?: string | null; userId?: string | null },
) {
  await db.from("auth_attempts").insert({
    email: input.email,
    action: input.action,
    success: input.success,
    reason: input.reason ?? null,
    user_id: input.userId ?? null,
  });
  await db.from("audit_logs").insert({
    actor_id: input.userId ?? null,
    action: input.success ? `${input.action}_success` : `${input.action}_failed`,
    entity_type: "auth",
    entity_id: input.email,
    details: { reason: input.reason ?? null },
  });
}

async function lockState(db: AdminClient, email: string) {
  const since = new Date(Date.now() - LOCK_MINUTES * 60_000).toISOString();
  const { data } = await db
    .from("auth_attempts")
    .select("action,success,created_at")
    .eq("email", email)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(50);
  const rows = data ?? [];
  const failed = rows.filter((row) => row.action === "otp_verify" && !row.success).length;
  const hourAgo = Date.now() - 60 * 60_000;
  const requests = rows.filter(
    (row) => row.action === "otp_request" && row.success && new Date(row.created_at).getTime() > hourAgo,
  ).length;
  return { locked: failed >= MAX_FAILED, throttled: requests >= MAX_REQUESTS_PER_HOUR, failed };
}

async function publicClient() {
  const { createClient } = await import("@supabase/supabase-js");
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient(process.env["SUPABASE_URL"]!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

/** Sends a 6-digit email OTP. Always returns a generic result so accounts can't be enumerated. */
export const requestLoginOtp = createServerFn({ method: "POST" })
  .inputValidator((input) => emailSchema.parse(input))
  .handler(async ({ data }) => {
    const email = data.email.trim().toLowerCase();
    const db = await admin();
    const state = await lockState(db, email);
    if (state.locked) {
      await logAttempt(db, { email, action: "otp_blocked", success: false, reason: "too_many_failures" });
      return { ok: false as const, error: "تم إيقاف المحاولات مؤقتًا لمدة 15 دقيقة بسبب تكرار الإدخال الخاطئ" };
    }
    if (state.throttled) {
      await logAttempt(db, { email, action: "otp_blocked", success: false, reason: "rate_limited" });
      return { ok: false as const, error: "تم تجاوز عدد الرسائل المسموح بها خلال ساعة، حاول لاحقًا" };
    }

    const { data: profile } = await db.from("profiles").select("id").ilike("email", email).maybeSingle();
    if (!profile) {
      await logAttempt(db, { email, action: "otp_request", success: false, reason: "unknown_email" });
      return { ok: true as const };
    }

    const client = await publicClient();
    const { error } = await client.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
    await logAttempt(db, {
      email,
      action: "otp_request",
      success: !error,
      reason: error ? "send_failed" : null,
      userId: profile.id,
    });
    if (error) return { ok: false as const, error: "تعذر إرسال رمز الدخول حاليًا، حاول بعد قليل" };
    return { ok: true as const };
  });

/** Called before verifying, to enforce the temporary lock server-side. */
export const checkOtpAllowed = createServerFn({ method: "POST" })
  .inputValidator((input) => emailSchema.parse(input))
  .handler(async ({ data }) => {
    const email = data.email.trim().toLowerCase();
    const db = await admin();
    const state = await lockState(db, email);
    return { allowed: !state.locked, remaining: Math.max(0, MAX_FAILED - state.failed) };
  });

/** Records the outcome of an OTP verification attempt in the audit trail. */
export const recordOtpVerification = createServerFn({ method: "POST" })
  .inputValidator((input) =>
    z.object({ email: z.string().email().max(160), success: z.boolean(), userId: z.string().uuid().optional() }).parse(input),
  )
  .handler(async ({ data }) => {
    const email = data.email.trim().toLowerCase();
    const db = await admin();
    await logAttempt(db, {
      email,
      action: "otp_verify",
      success: data.success,
      reason: data.success ? null : "invalid_code",
      userId: data.userId ?? null,
    });
    const state = await lockState(db, email);
    return { locked: state.locked, remaining: Math.max(0, MAX_FAILED - state.failed) };
  });
