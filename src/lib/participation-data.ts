import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetch-all";
import { sortGradeNames } from "@/lib/school-data";

export type ParticipationLevel = "none" | "participated" | "excellent";

export const participationLevelLabels: Record<ParticipationLevel, string> = {
  none: "لم يشارك",
  participated: "مشارك",
  excellent: "مشارك بتميز",
};

export function levelFromScore(score: number): ParticipationLevel {
  if (score <= 0) return "none";
  if (score >= 4) return "excellent";
  return "participated";
}

export function scoreStars(score: number) {
  return score > 0 ? "⭐".repeat(Math.min(score, 5)) : "—";
}

export type ParticipationRow = {
  id: string;
  student_id: string;
  class_id: string;
  teacher_id: string;
  participation_date: string;
  level: ParticipationLevel;
  score: number;
  note: string | null;
  created_at: string;
  updated_at: string;
};

/** الفصول المسندة للمعلم فقط (أو جميع الفصول للإدارة) */
export async function getParticipationClasses(userId: string, allClasses: boolean) {
  if (allClasses) {
    const { data, error } = await supabase
      .from("classes")
      .select("id,name,grades(name)")
      .order("name");
    if (error) throw error;
    return sortGradeNames(
      (data ?? []).map((c) => ({ id: c.id, name: c.name, gradeName: c.grades?.name ?? "" })),
      (c) => c.gradeName,
    );
  }
  const { data, error } = await supabase
    .from("staff_class_assignments")
    .select("class_id,classes(id,name,grades(name))")
    .eq("staff_id", userId);
  if (error) throw error;
  const unique = new Map<string, { id: string; name: string; gradeName: string }>();
  for (const row of data ?? []) {
    if (!row.classes) continue;
    unique.set(row.class_id, {
      id: row.classes.id,
      name: row.classes.name,
      gradeName: row.classes.grades?.name ?? "",
    });
  }
  return sortGradeNames([...unique.values()], (c) => c.gradeName).sort((a, b) =>
    a.name.localeCompare(b.name, "ar"),
  );
}

/** سجلات مشاركة فصل في يوم محدد للمعلم الحالي */
export async function getClassParticipation(params: {
  classId: string;
  date: string;
  teacherId: string;
  all: boolean;
}) {
  let query = supabase
    .from("class_participation")
    .select("*")
    .eq("class_id", params.classId)
    .eq("participation_date", params.date);
  if (!params.all) query = query.eq("teacher_id", params.teacherId);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as ParticipationRow[];
}

/** حفظ جماعي مع منع التكرار: المعلم + الطالب + الفصل + التاريخ */
export async function saveParticipation(input: {
  teacherId: string;
  classId: string;
  date: string;
  entries: { studentId: string; score: number; note?: string | null }[];
}) {
  if (!input.entries.length) return 0;
  const rows = input.entries.map((entry) => ({
    teacher_id: input.teacherId,
    class_id: input.classId,
    student_id: entry.studentId,
    participation_date: input.date,
    score: Math.max(0, Math.min(5, Math.round(entry.score))),
    level: levelFromScore(entry.score),
    note: entry.note?.trim() || null,
    updated_by: input.teacherId,
  }));
  const { error } = await supabase
    .from("class_participation")
    .upsert(rows, { onConflict: "teacher_id,student_id,class_id,participation_date" });
  if (error) throw error;
  return rows.length;
}

export async function deleteParticipation(id: string) {
  const { error } = await supabase.from("class_participation").delete().eq("id", id);
  if (error) throw error;
}

export type ParticipationRecord = {
  id: string;
  date: string;
  studentId: string;
  studentName: string;
  studentNumber: string;
  gradeName: string;
  className: string;
  classId: string;
  teacherName: string;
  level: ParticipationLevel;
  score: number;
  note: string;
  createdAt: string;
  updatedAt: string;
};

/** سجل المشاركة الصفية خلال فترة */
export async function getParticipationRecords(params: {
  teacherId: string;
  all: boolean;
  from?: string;
  to?: string;
}) {
  const { data, error } = await fetchAllRows((rangeFrom, rangeTo) => {
    let query = supabase
      .from("class_participation")
      .select(
        "id,participation_date,score,level,note,created_at,updated_at,class_id,student_id,students(full_name,student_number),classes(name,grades(name)),profiles!class_participation_teacher_id_fkey(full_name)",
      )
      .order("participation_date", { ascending: false });
    if (!params.all) query = query.eq("teacher_id", params.teacherId);
    if (params.from) query = query.gte("participation_date", params.from);
    if (params.to) query = query.lte("participation_date", params.to);
    return query.range(rangeFrom, rangeTo);
  });
  if (error) throw error;
  return (data ?? []).map((row): ParticipationRecord => ({
    id: row.id,
    date: row.participation_date,
    studentId: row.student_id,
    studentName: row.students?.full_name ?? "طالب",
    studentNumber: row.students?.student_number ?? "",
    gradeName: row.classes?.grades?.name ?? "",
    className: row.classes?.name ?? "",
    classId: row.class_id,
    teacherName: row.profiles?.full_name ?? "",
    level: row.level as ParticipationLevel,
    score: row.score,
    note: row.note ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}
