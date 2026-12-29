import { supabase } from "@/integrations/supabase/client";
import { resolveCurrentUserId } from "@/lib/school-data";

export type MessageKind = "individual" | "group";

/** يسجّل الرسائل المرسلة للمعلمين مع وقت الإرسال وحالة القراءة */
export async function logTeacherMessages(input: {
  recipientIds: string[];
  body: string;
  kind: MessageKind;
}) {
  const sentBy = await resolveCurrentUserId();
  if (!sentBy) throw new Error("تعذر التحقق من هوية المستخدم، أعد تسجيل الدخول");
  const now = new Date().toISOString();
  const rows = input.recipientIds.map((recipient_id) => ({
    recipient_id,
    channel: "whatsapp" as const,
    title: input.kind === "group" ? "رسالة جماعية للمعلمين" : "رسالة فردية للمعلم",
    body: input.body.trim(),
    status: "sent",
    sent_by: sentBy,
    sent_at: now,
  }));
  if (!rows.length) return 0;
  const { error } = await supabase.from("notifications").insert(rows);
  if (error) throw error;
  return rows.length;
}

/** سجل رسائل المعلمين: من أُرسلت له، ووقت الإرسال، وحالة القراءة */
export async function getTeacherMessages() {
  const { data, error } = await supabase
    .from("notifications")
    .select(
      "id,recipient_id,title,body,status,sent_at,read_at,created_at,profiles!notifications_recipient_id_fkey(full_name)",
    )
    .eq("channel", "whatsapp")
    .not("recipient_id", "is", null)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    recipientId: row.recipient_id,
    recipientName:
      (row.profiles && !Array.isArray(row.profiles) ? row.profiles.full_name : null) ?? "—",
    title: row.title,
    body: row.body,
    isGroup: row.title.includes("جماعية"),
    sentAt: row.sent_at ?? row.created_at,
    readAt: row.read_at,
  }));
}
