import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { cardSnapshotSchema, shareIsActive } from "./behavior-card";
const tokenSchema = z.string().regex(/^[a-f0-9]{64}$/);
async function hashToken(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
export const createBehaviorShare = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        cardId: z.string().uuid(),
        days: z.union([z.literal(1), z.literal(7), z.literal(30)]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
    const expiresAt = new Date(Date.now() + data.days * 86400000).toISOString();
    const { data: saved, error } = await context.supabase
      .from("behavior_card_shares")
      .insert({
        card_id: data.cardId,
        created_by: context.userId,
        token_hash: await hashToken(token),
        expires_at: expiresAt,
      })
      .select("id")
      .single();
    if (error || !saved) throw new Error("تعذر إنشاء الرابط أو لا تملك صلاحية المشاركة");
    return { token, expiresAt, id: saved.id };
  });
export const readBehaviorShare = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => tokenSchema.parse(input))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    setResponseHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
    const hash = await hashToken(data);
    // The random capability is verified before projecting exactly one saved report.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: share, error } = await supabaseAdmin
      .from("behavior_card_shares")
      .select("card_id,expires_at,revoked_at")
      .eq("token_hash", hash)
      .maybeSingle();
    if (error || !share || !shareIsActive(share)) return null;
    const { data: card } = await supabaseAdmin
      .from("behavior_followup_cards")
      .select("snapshot")
      .eq("id", share.card_id)
      .maybeSingle();
    if (!card) return null;
    const parsed = cardSnapshotSchema.safeParse(card.snapshot);
    return parsed.success ? parsed.data : null;
  });
