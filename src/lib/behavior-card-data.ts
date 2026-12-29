import { supabase } from "@/integrations/supabase/client";
import { cardSnapshotSchema } from "./behavior-card";
export async function getBehaviorCardYears() {
  const { data, error } = await supabase
    .from("academic_years")
    .select("id,label,starts_on,ends_on,is_current")
    .eq("is_current", true);
  if (error) throw error;
  return data;
}
export async function getBehaviorCards(studentId: string) {
  const { data, error } = await supabase
    .from("behavior_followup_cards")
    .select("id,snapshot,created_at")
    .eq("student_id", studentId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((c) => ({ ...c, snapshot: cardSnapshotSchema.parse(c.snapshot) }));
}
export async function saveBehaviorCard(input: {
  studentId: string;
  recordIds: string[];
  responsibleId: string;
  recommendation: string;
  reviewDate: string;
}) {
  const { data, error } = await supabase.rpc("save_behavior_followup_card", {
    _student: input.studentId,
    _records: input.recordIds,
    _responsible: input.responsibleId,
    _recommendation: input.recommendation,
    ...(input.reviewDate ? { _review_date: input.reviewDate } : {}),
  });
  if (error) throw error;
  return data;
}
export async function getBehaviorCardHistory(cardId: string) {
  const [actions, shares] = await Promise.all([
    supabase
      .from("behavior_followup_actions")
      .select("id,notes,action_type,created_at,created_by")
      .eq("card_id", cardId)
      .order("created_at", { ascending: false }),
    supabase
      .from("behavior_card_shares")
      .select("id,expires_at,revoked_at,created_at")
      .eq("card_id", cardId)
      .order("created_at", { ascending: false }),
  ]);
  if (actions.error || shares.error) throw actions.error ?? shares.error;
  return { actions: actions.data ?? [], shares: shares.data ?? [] };
}
export async function addBehaviorCardAction(
  cardId: string,
  notes: string,
  actionType: string,
  userId: string,
) {
  const { error } = await supabase
    .from("behavior_followup_actions")
    .insert({ card_id: cardId, notes, action_type: actionType, created_by: userId });
  if (error) throw error;
}
export async function revokeBehaviorShare(id: string) {
  const { error } = await supabase
    .from("behavior_card_shares")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}
export async function getBehaviorCardStaff() {
  const { data, error } = await supabase
    .from("profiles")
    .select("id,full_name,is_active")
    .eq("is_active", true)
    .order("full_name");
  if (error) throw error;
  return data ?? [];
}
