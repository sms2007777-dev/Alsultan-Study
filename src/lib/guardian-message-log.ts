import { supabase } from "@/integrations/supabase/client";
import { resolveCurrentUserId } from "@/lib/school-data";

export const GUARDIAN_LOG_KEY = ["guardian-message-log"] as const;
export const GUARDIAN_LOG_TITLE = "رسالة واتساب لولي الأمر";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Records that the sender opened WhatsApp with this message for a student's guardian.
 * The platform cannot see whether the message was actually sent, so a failed log never blocks the send.
 */
export async function logGuardianMessage(input: {
  studentId: string;
  parentId?: string | null | undefined;
  body: string;
}) {
  try {
    const sentBy = await resolveCurrentUserId();
    if (!sentBy || !input.body.trim()) return;
    const { error } = await supabase.from("notifications").insert({
      student_id: input.studentId,
      parent_id: input.parentId && UUID.test(input.parentId) ? input.parentId : null,
      channel: "whatsapp",
      title: GUARDIAN_LOG_TITLE,
      body: input.body.trim(),
      status: "opened",
      sent_by: sentBy,
      sent_at: new Date().toISOString(),
    });
    if (error) throw error;
  } catch {
    console.warn("تعذر حفظ سجل فتح واتساب");
  }
}

/** Newest guardian WhatsApp messages only (teacher messages and in-app alerts are excluded). */
export async function getGuardianMessageLog() {
  const { data, error } = await supabase
    .from("notifications")
    .select(
      "id,body,sent_at,created_at,students(full_name),profiles!notifications_sent_by_fkey(full_name)",
    )
    .eq("channel", "whatsapp")
    .is("recipient_id", null)
    .not("student_id", "is", null)
    .order("created_at", { ascending: false })
    .order("id")
    .limit(300);
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    body: row.body,
    at: row.sent_at ?? row.created_at,
    student: (row.students && !Array.isArray(row.students) ? row.students.full_name : null) ?? "—",
    sender: (row.profiles && !Array.isArray(row.profiles) ? row.profiles.full_name : null) ?? "—",
  }));
}
