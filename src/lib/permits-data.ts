import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetch-all";

export type PermitKind = "note" | "permit";
export type PermitType =
  "enter_class" | "early_leave" | "late_entry" | "visit_admin" | "received_by_guardian";

export const permitTypeLabels: Record<PermitType, string> = {
  enter_class: "السماح له بدخول الفصل",
  early_leave: "السماح له بالخروج المبكر من المدرسة",
  late_entry: "السماح له بالدخول المتأخر للمدرسة",
  visit_admin: "السماح له بالاستئذان لمراجعة الإدارة",
  received_by_guardian: "تم استلام الطالب من ولي أمره",
};

export const permitKindLabels: Record<PermitKind, string> = { note: "ملاحظة", permit: "إذن" };

export type PermitRecord = {
  id: string;
  student_id: string;
  class_id: string | null;
  entry_date: string;
  exit_time: string | null;
  kind: PermitKind;
  permit_type: PermitType | null;
  note: string | null;
  recorded_by: string;
  is_cancelled: boolean;
  created_at: string;
  students?: {
    full_name: string;
    class_id: string | null;
    classes?: { name: string } | null;
  } | null;
  profiles?: { full_name: string } | null;
};

export async function listPermits() {
  const { data, error } = await fetchAllRows((from, to) =>
    supabase
      .from("student_permits")
      .select(
        "id,student_id,class_id,entry_date,exit_time,kind,permit_type,note,recorded_by,is_cancelled,created_at,students(full_name,class_id,classes(name)),profiles!student_permits_recorded_by_fkey(full_name)",
      )
      .eq("is_cancelled", false)
      .order("entry_date", { ascending: false })
      .range(from, to),
  );
  if (error) throw error;
  return (data ?? []) as unknown as PermitRecord[];
}

export type PermitInput = {
  studentId: string;
  classId: string | null;
  date: string;
  exitTime: string | null;
  kind: PermitKind;
  permitType: PermitType | null;
  note: string;
};

export async function savePermit(input: PermitInput & { id?: string; userId: string }) {
  const payload = {
    student_id: input.studentId,
    class_id: input.classId,
    entry_date: input.date,
    exit_time: input.kind === "permit" ? input.exitTime : null,
    kind: input.kind,
    permit_type: input.kind === "permit" ? input.permitType : null,
    note: input.kind === "note" ? input.note.trim() || null : input.note.trim() || null,
  };
  if (input.id) {
    const { error } = await supabase
      .from("student_permits")
      .update({ ...payload, updated_by: input.userId })
      .eq("id", input.id);
    if (error) throw error;
    return;
  }
  const { error } = await supabase
    .from("student_permits")
    .insert({ ...payload, recorded_by: input.userId });
  if (error) throw error;
}

export async function deletePermit(id: string) {
  const { error } = await supabase.from("student_permits").delete().eq("id", id);
  if (error) throw error;
}
