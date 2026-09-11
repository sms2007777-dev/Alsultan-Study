import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const smsSchema = z.object({
  recipient: z.string().regex(/^9665\d{8}$/),
  body: z.string().min(1).max(500),
  studentId: z.string().uuid().optional(),
  parentId: z.string().uuid().optional(),
});

export const sendTaqnyatSms = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => smsSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("is_school_staff", { _user_id: context.userId });
    if (!allowed) throw new Error("غير مصرح بإرسال الرسائل");
    const apiKey = process.env["TAQNYAT_API_KEY"];
    const sender = process.env["TAQNYAT_SENDER"];
    if (!apiKey || !sender) return { ok: false as const, error: "لم يتم إعداد بيانات Taqnyat بعد" };
    const response = await fetch("https://api.taqnyat.sa/v1/messages", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ recipients: [data.recipient], body: data.body, sender }),
    });
    const result = await response.json().catch(() => ({})) as { messageId?: string; message?: string };
    await context.supabase.from("notifications").insert({
      channel: "sms", title: "رسالة لولي الأمر", body: data.body,
      student_id: data.studentId ?? null, parent_id: data.parentId ?? null,
      sent_by: context.userId, status: response.ok ? "sent" : "failed",
      sent_at: response.ok ? new Date().toISOString() : null,
      provider_message_id: result.messageId ?? null,
      error_message: response.ok ? null : "تعذر الإرسال عبر بوابة الرسائل",
    });
    if (!response.ok) return { ok: false as const, error: "تعذر إرسال الرسالة" };
    return { ok: true as const };
  });
