import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { fetchAllRows } from "@/lib/fetch-all";
import { CHECKLIST_DEFAULTS, FULL_SCHEDULE, type StandardPhase } from "./standard-assessments";
type Tables = Database["public"]["Tables"];
type Key =
  | "standard_cycles"
  | "standard_stages"
  | "standard_participation"
  | "standard_results"
  | "standard_checklist"
  | "standard_issues"
  | "standard_plans"
  | "standard_evidence";
export type StandardRow<K extends Key> = Tables[K]["Row"];
export type Cycle = StandardRow<"standard_cycles">;
export type Stage = StandardRow<"standard_stages">;
export type Participation = StandardRow<"standard_participation">;
export type Result = StandardRow<"standard_results">;
export type Checklist = StandardRow<"standard_checklist">;
export type Issue = StandardRow<"standard_issues">;
export type Plan = StandardRow<"standard_plans">;
export type Evidence = StandardRow<"standard_evidence">;
async function all<K extends Key>(table: K) {
  const r = await fetchAllRows((from, to) =>
    supabase
      .from(table as "standard_cycles")
      .select("*")
      .order("id")
      .range(from, to),
  );
  if (r.error) throw r.error;
  return (r.data ?? []) as unknown as StandardRow<K>[];
}
export async function getStandardData(userId: string, schoolId: string) {
  const [
    cycles,
    stages,
    participation,
    results,
    checklist,
    issues,
    plans,
    evidence,
    targets,
    students,
    classes,
    subjects,
    staff,
    roles,
    ownRoles,
  ] = await Promise.all([
    all("standard_cycles"),
    all("standard_stages"),
    all("standard_participation"),
    all("standard_results"),
    all("standard_checklist"),
    all("standard_issues"),
    all("standard_plans"),
    all("standard_evidence"),
    supabase.from("standard_target_classes").select("cycle_id,class_id"),
    fetchAllRows((f, t) =>
      supabase
        .from("students")
        .select("id,full_name,student_number,class_id,status")
        .eq("school_id", schoolId)
        .order("full_name")
        .order("id")
        .range(f, t),
    ),
    supabase.from("classes").select("id,name,grades(name)").eq("school_id", schoolId).order("name"),
    supabase
      .from("subjects")
      .select("id,name")
      .eq("school_id", schoolId)
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("profiles")
      .select("id,full_name")
      .eq("school_id", schoolId)
      .eq("is_active", true)
      .order("full_name"),
    supabase.rpc("get_staff_roles"),
    supabase.from("user_roles").select("role").eq("user_id", userId),
  ]);
  for (const r of [targets, students, classes, subjects, staff, roles, ownRoles])
    if (r.error) throw r.error;
  const teacherIds = new Set(
    (roles.data ?? []).filter((r) => r.role === "teacher").map((r) => r.user_id),
  );
  const staffIds = new Set(
    (roles.data ?? []).filter((r) => r.role !== "student").map((r) => r.user_id),
  );
  const staffList = (staff.data ?? []).filter((p) => staffIds.has(p.id));
  const own = (ownRoles.data ?? []).map((r) => r.role);
  const order = new Map<string, number>(CHECKLIST_DEFAULTS.map((c, i) => [c.title, i]));
  checklist.sort(
    (x, y) =>
      (order.get(x.title) ?? 99) - (order.get(y.title) ?? 99) ||
      x.title.localeCompare(y.title, "ar"),
  );
  return {
    cycles,
    stages,
    participation,
    results,
    checklist,
    issues,
    plans,
    evidence,
    targets: targets.data ?? [],
    students: students.data ?? [],
    classes: (classes.data ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      gradeName: c.grades?.name ?? "",
    })),
    subjects: subjects.data ?? [],
    staff: staffList,
    teachers: staffList.filter((p) => teacherIds.has(p.id)),
    canManage: own.some((r) =>
      ["main_admin", "principal", "vice_principal", "counselor", "administrative_staff"].includes(
        r,
      ),
    ),
    canWrite: own.some((r) =>
      [
        "main_admin",
        "principal",
        "vice_principal",
        "counselor",
        "administrative_staff",
        "teacher",
      ].includes(r),
    ),
  };
}
export type StandardData = Awaited<ReturnType<typeof getStandardData>>;
export async function insertStandard<K extends Key>(table: K, row: Tables[K]["Insert"]) {
  const r = await supabase
    .from(table as "standard_cycles")
    .insert(row as never)
    .select("id")
    .single();
  if (r.error) throw r.error;
  return r.data.id;
}
export async function updateStandard<K extends Key>(
  table: K,
  id: string,
  row: Tables[K]["Update"],
) {
  const r = await supabase
    .from(table as "standard_cycles")
    .update(row as never)
    .eq("id", id)
    .select("id")
    .single();
  if (r.error) throw r.error;
}
export async function deleteStandard(table: Key, id: string) {
  const r = await supabase
    .from(table as "standard_cycles")
    .delete()
    .eq("id", id)
    .select("id")
    .single();
  if (r.error) throw r.error;
}
export async function createStandardCycle(input: {
  schoolId: string;
  userId: string;
  title: string;
  academicYear: string;
  classIds: string[];
}) {
  if (!input.title.trim() || !input.classIds.length)
    throw Error("حدد عنوان البرنامج والفصول المستهدفة");
  const id = await insertStandard("standard_cycles", {
    school_id: input.schoolId,
    created_by: input.userId,
    title: input.title.trim(),
    academic_year: input.academicYear,
  });
  try {
    const r = await supabase
      .from("standard_target_classes")
      .insert(input.classIds.map((class_id) => ({ cycle_id: id, class_id })));
    if (r.error) throw r.error;
    const st = await supabase
      .from("standard_stages")
      .insert(
        FULL_SCHEDULE.map((x, i) => ({
          cycle_id: id,
          school_id: input.schoolId,
          created_by: input.userId,
          phase: x.phase,
          round_number: x.round,
          title: x.title,
          scheduled_on: x.date,
          sequence: i + 1,
          notes: x.notes,
        })),
      )
      .select("id");
    if (st.error) throw st.error;
    const ch = await supabase
      .from("standard_checklist")
      .insert(
        (st.data ?? []).flatMap((s) =>
          CHECKLIST_DEFAULTS.map((c) => ({
            ...c,
            stage_id: s.id,
            school_id: input.schoolId,
            created_by: input.userId,
          })),
        ),
      );
    if (ch.error) throw ch.error;
  } catch (e) {
    await deleteStandard("standard_cycles", id);
    throw e;
  }
  return id;
}
export async function createStandardStage(input: {
  schoolId: string;
  userId: string;
  cycleId: string;
  phase: StandardPhase;
  round: number;
  title: string;
  date: string;
  sequence: number;
}) {
  const id = await insertStandard("standard_stages", {
    school_id: input.schoolId,
    created_by: input.userId,
    cycle_id: input.cycleId,
    phase: input.phase,
    round_number: input.round,
    title: input.title.trim(),
    scheduled_on: input.date || null,
    sequence: input.sequence,
  });
  const r = await supabase
    .from("standard_checklist")
    .insert(
      CHECKLIST_DEFAULTS.map((c) => ({
        ...c,
        stage_id: id,
        school_id: input.schoolId,
        created_by: input.userId,
      })),
    );
  if (r.error) {
    await deleteStandard("standard_stages", id);
    throw r.error;
  }
  return id;
}
export async function saveStandardParticipation(
  stageId: string,
  schoolId: string,
  userId: string,
  rows: {
    studentId: string;
    classId: string;
    status: Participation["status"];
    absenceReason: string;
    action: string;
    makeupOn: string;
  }[],
) {
  const r = await supabase.from("standard_participation").upsert(
    rows.map((x) => ({
      stage_id: stageId,
      school_id: schoolId,
      updated_by: userId,
      student_id: x.studentId,
      class_id: x.classId,
      status: x.status,
      absence_reason: x.absenceReason,
      action: x.action,
      makeup_on: x.makeupOn || null,
    })),
    { onConflict: "stage_id,student_id" },
  );
  if (r.error) throw r.error;
}
export async function saveStandardResults(
  stageId: string,
  schoolId: string,
  userId: string,
  rows: {
    studentId: string;
    classId: string;
    subjectId: string;
    domain: string;
    score: number;
    maxScore: number;
  }[],
) {
  const r = await supabase.from("standard_results").upsert(
    rows.map((x) => ({
      stage_id: stageId,
      school_id: schoolId,
      updated_by: userId,
      student_id: x.studentId,
      class_id: x.classId,
      subject_id: x.subjectId,
      domain: x.domain.trim(),
      score: x.score,
      max_score: x.maxScore,
    })),
    { onConflict: "stage_id,student_id,subject_id,domain" },
  );
  if (r.error) throw r.error;
}
export async function uploadStandardEvidence(input: {
  file: File;
  stageId: string;
  schoolId: string;
  userId: string;
  title: string;
  description: string;
  checklistId?: string;
  issueId?: string;
  planId?: string;
}) {
  if (!["application/pdf", "image/png", "image/jpeg", "image/webp"].includes(input.file.type))
    throw Error("الشاهد صورة أو ملف PDF");
  if (input.file.size > 20 * 1024 * 1024) throw Error("الحد الأقصى للشاهد ٢٠ ميجابايت");
  const path = `${input.schoolId}/${input.stageId}/${input.userId}/${crypto.randomUUID()}-${input.file.name.replace(/[^\w.\-]/g, "_")}`;
  const up = await supabase.storage
    .from("standard-evidence")
    .upload(path, input.file, { contentType: input.file.type });
  if (up.error) throw up.error;
  try {
    return await insertStandard("standard_evidence", {
      school_id: input.schoolId,
      stage_id: input.stageId,
      created_by: input.userId,
      title: input.title.trim(),
      description: input.description,
      storage_path: path,
      mime_type: input.file.type,
      checklist_id: input.checklistId ?? null,
      issue_id: input.issueId ?? null,
      plan_id: input.planId ?? null,
    });
  } catch (e) {
    await supabase.storage.from("standard-evidence").remove([path]);
    throw e;
  }
}
export async function openStandardEvidence(row: Evidence) {
  const r = await supabase.storage.from("standard-evidence").createSignedUrl(row.storage_path, 300);
  if (r.error) throw r.error;
  window.open(r.data.signedUrl, "_blank", "noopener,noreferrer");
}
export async function removeStandardEvidence(row: Evidence) {
  const r = await supabase.storage.from("standard-evidence").remove([row.storage_path]);
  if (r.error) throw r.error;
  await deleteStandard("standard_evidence", row.id);
}
export function stageRoster(data: StandardData, cycleId: string, stageId?: string) {
  const classes = new Set(
    data.targets.filter((t) => t.cycle_id === cycleId).map((t) => t.class_id),
  );
  const saved = new Set(
    data.participation.filter((p) => p.stage_id === stageId).map((p) => p.student_id),
  );
  return data.students
    .filter((s) => (s.status === "active" && classes.has(s.class_id ?? "")) || saved.has(s.id))
    .sort((a, b) => a.full_name.localeCompare(b.full_name, "ar"));
}
export const standardError = (e: unknown) =>
  e instanceof Error
    ? e.message
    : typeof e === "object" && e !== null && "message" in e
      ? String(e.message)
      : "تعذر حفظ البيانات";

export async function setTargetClasses(cycleId: string, add: string[], remove: string[]) {
  if (add.length) {
    const r = await supabase
      .from("standard_target_classes")
      .insert(add.map((class_id) => ({ cycle_id: cycleId, class_id })));
    if (r.error) throw r.error;
  }
  for (const class_id of remove) {
    const r = await supabase
      .from("standard_target_classes")
      .delete()
      .eq("cycle_id", cycleId)
      .eq("class_id", class_id);
    if (r.error) throw r.error;
  }
}
