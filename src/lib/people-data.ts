import { supabase } from "@/integrations/supabase/client";
import { assertStudentDeleted } from "@/lib/student-deletion";
import { beforeMotivationPause } from "@/lib/motivation-pause";
import { fetchAllRows } from "@/lib/fetch-all";
import type { Database } from "@/integrations/supabase/types";
import {
  gradeOrderOf,
  sortGradeNames,
  notifyLeadership,
  resolveCurrentUserId,
} from "@/lib/school-data";

export type Severity = Database["public"]["Enums"]["severity_level"];
type AppRole = Database["public"]["Enums"]["app_role"];

const arabicCollator = new Intl.Collator("ar", { sensitivity: "base", numeric: true });
export function sortByArabicName<T extends { full_name: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => arabicCollator.compare(a.full_name ?? "", b.full_name ?? ""));
}

export async function getSchoolContext() {
  const [school, year, grades] = await Promise.all([
    supabase
      .from("schools")
      .select("id,name,academic_year_label,primary_color")
      .limit(1)
      .maybeSingle(),
    supabase
      .from("academic_years")
      .select("id,label,is_current")
      .order("starts_on", { ascending: false }),
    supabase
      .from("grades")
      .select("id,name,level_number,stage_id,school_stages(name,order_index)")
      .order("level_number"),
  ]);
  const error = [school, year, grades].find((r) => r.error)?.error;
  if (error) throw error;
  const years = year.data ?? [];
  return {
    school: school.data,
    academicYearId: (years.find((y) => y.is_current) ?? years[0])?.id ?? null,
    grades: grades.data ?? [],
  };
}

export async function getClassList() {
  const { data, error } = await supabase
    .from("classes")
    .select(
      "id,name,room,capacity,grade_id,academic_year_id,school_id,grades(name,level_number,stage_id,school_stages(name,order_index))",
    )
    .order("name");
  if (error) throw error;
  // ترتيب الصفوف: الأول ثم الثاني حتى السادس، والفصول أبجديًا داخل كل صف
  return [...(data ?? [])].sort(
    (a, b) =>
      (a.grades?.level_number ?? gradeOrderOf(a.grades?.name)) -
        (b.grades?.level_number ?? gradeOrderOf(b.grades?.name)) ||
      a.name.localeCompare(b.name, "ar"),
  );
}

export async function createClassRow(input: {
  schoolId: string;
  academicYearId: string;
  gradeId: string;
  name: string;
  room?: string;
}) {
  const { error } = await supabase.from("classes").insert({
    school_id: input.schoolId,
    academic_year_id: input.academicYearId,
    grade_id: input.gradeId,
    name: input.name.trim(),
    room: input.room?.trim() || null,
  });
  if (error) throw error;
}

export async function updateClassRow(id: string, input: { name: string; room?: string }) {
  const { error } = await supabase
    .from("classes")
    .update({ name: input.name.trim(), room: input.room?.trim() || null })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteClassRow(id: string) {
  const { error } = await supabase.from("classes").delete().eq("id", id);
  if (error) throw error;
}

export async function getStudentList() {
  const { data, error } = await supabase
    .from("students")
    .select(
      "id,full_name,student_number,national_id,phone,class_id,status,school_id,classes(name,grade_id,grades(name))",
    )
    .order("full_name");
  if (error) throw error;
  return sortByArabicName(data ?? []);
}

export type StudentInput = {
  fullName: string;
  nationalId: string;
  phone: string;
  classId: string | null;
  studentNumber?: string;
};

export async function createStudentRow(schoolId: string, input: StudentInput) {
  const number = (input.studentNumber ?? "").trim() || input.nationalId.trim();
  const { error } = await supabase.from("students").insert({
    school_id: schoolId,
    full_name: input.fullName.trim(),
    student_number: number,
    national_id: input.nationalId.trim() || null,
    phone: input.phone.trim() || null,
    class_id: input.classId,
  });
  if (error) throw error;
}

export async function updateStudentRow(id: string, input: StudentInput) {
  const number = (input.studentNumber ?? "").trim() || input.nationalId.trim();
  const { error } = await supabase
    .from("students")
    .update({
      full_name: input.fullName.trim(),
      student_number: number,
      national_id: input.nationalId.trim() || null,
      phone: input.phone.trim() || null,
      class_id: input.classId,
    })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteStudentRow(id: string) {
  const { data, error } = await supabase.from("students").delete().eq("id", id).select("id");
  if (error) throw error;
  assertStudentDeleted(data);
}

/** نقل مجموعة طلاب إلى فصل آخر */
export async function moveStudentsToClass(studentIds: string[], classId: string) {
  if (!studentIds.length) return;
  const { error } = await supabase
    .from("students")
    .update({ class_id: classId })
    .in("id", studentIds);
  if (error) throw error;
}

export async function bulkInsertStudents(
  rows: {
    school_id: string;
    full_name: string;
    student_number: string;
    national_id: string;
    phone: string | null;
    class_id: string | null;
  }[],
) {
  const { error } = await supabase.from("students").insert(rows);
  if (error) throw error;
}

export const gradeCodeMap: Record<string, number> = {
  "130": 1,
  "230": 2,
  "330": 3,
  "430": 4,
  "530": 5,
  "630": 6,
};
export const sectionLetters = ["أ", "ب", "ج", "د", "هـ", "و", "ز", "ح"];

/** يوحّد النص لمقارنة عناوين الأعمدة: يزيل المسافات والتشكيل ويوحّد الألف والهاء */
export function normalizeKey(value: string) {
  return value
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/[\s._-]/g, "")
    .trim()
    .toLowerCase();
}

/** يقرأ قيمة عمود من صف Excel مهما اختلفت صيغة عنوانه */
export function pickCell(row: Record<string, unknown>, aliases: string[]) {
  const wanted = aliases.map(normalizeKey);
  for (const [key, value] of Object.entries(row)) {
    if (wanted.includes(normalizeKey(String(key)))) {
      const text = String(value ?? "").trim();
      if (text) return text;
    }
  }
  return "";
}

const gradeWords = ["", "الاول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس"];

/** يحوّل قيمة عمود الصف (130 أو 1 أو "الصف الأول") إلى رقم المستوى */
export function parseGradeLevel(value: string) {
  const raw = value.trim();
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (gradeCodeMap[digits]) return gradeCodeMap[digits];
  if (digits.length === 3 && Number(digits[0]) >= 1 && Number(digits[0]) <= 6)
    return Number(digits[0]);
  if (digits.length === 1 && Number(digits) >= 1 && Number(digits) <= 6) return Number(digits);
  const normalized = normalizeKey(raw);
  const index = gradeWords.findIndex((word, i) => i > 0 && normalized.includes(normalizeKey(word)));
  return index > 0 ? index : null;
}

export function sectionLetter(code: string | number) {
  const raw = String(code ?? "").trim();
  if (!raw) return null;
  const direct = sectionLetters.find((letter) => normalizeKey(letter) === normalizeKey(raw));
  if (direct) return direct;
  const digits = raw.replace(/\D/g, "");
  const index = Number(digits) - 1;
  return (digits && sectionLetters[index]) || null;
}

/** يجد الفصل المطابق للصف والشعبة أو ينشئه تلقائيًا ويعيد معرفه */
export async function ensureClass(input: {
  schoolId: string;
  academicYearId: string;
  gradeId: string;
  gradeName: string;
  letter: string;
}) {
  const name = `${input.gradeName} / ${input.letter}`;
  const { data: existing, error: findError } = await supabase
    .from("classes")
    .select("id")
    .eq("school_id", input.schoolId)
    .eq("grade_id", input.gradeId)
    .eq("name", name)
    .limit(1)
    .maybeSingle();
  if (findError) throw findError;
  if (existing) return existing.id;
  const { data, error } = await supabase
    .from("classes")
    .insert({
      school_id: input.schoolId,
      academic_year_id: input.academicYearId,
      grade_id: input.gradeId,
      name,
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

/** يحفظ الطلاب: ينشئ الجديد ويحدّث الموجود برقم الطالب مع الاحتفاظ بكل سجلاته */
export async function upsertStudentsBulk(
  rows: {
    school_id: string;
    full_name: string;
    student_number: string;
    national_id: string | null;
    phone: string | null;
    class_id: string | null;
  }[],
) {
  const { error } = await supabase
    .from("students")
    .upsert(rows, { onConflict: "school_id,student_number" });
  if (error) throw error;
}

export const rolePriority: AppRole[] = [
  "main_admin",
  "principal",
  "vice_principal",
  "counselor",
  "teacher",
  "administrative_staff",
  "activity_leader",
  "student",
];
export function primaryRole(roles: AppRole[]): AppRole | undefined {
  return rolePriority.find((role) => roles.includes(role)) ?? roles[0];
}

async function rolesByUser() {
  const map = new Map<string, AppRole[]>();
  // الأدوار عبر دالة آمنة حتى تظهر قوائم العاملين لكل حسابات المدرسة (سياسة user_roles تسمح بقراءة الدور الذاتي فقط)
  const rpc = await (
    supabase.rpc as unknown as (
      fn: string,
    ) => Promise<{ data: { user_id: string; role: AppRole }[] | null; error: unknown }>
  )("get_staff_roles");
  let rows = rpc.error ? null : rpc.data;
  if (!rows || !rows.length) {
    const { data, error } = await supabase.from("user_roles").select("user_id,role");
    if (error) throw error;
    rows = data ?? [];
  }
  for (const row of rows) map.set(row.user_id, [...(map.get(row.user_id) ?? []), row.role]);
  return map;
}

/** أعداد الطلاب النشطين والمعلمين لعرضها كترقيم بجانب أيقونات القائمة الجانبية */
export async function getSidebarCounts() {
  const [students, rpc] = await Promise.all([
    supabase.from("students").select("id", { count: "exact", head: true }).eq("status", "active"),
    (
      supabase.rpc as unknown as (
        fn: string,
      ) => Promise<{ data: { user_id: string; role: AppRole }[] | null; error: unknown }>
    )("get_staff_roles"),
  ]);
  if (students.error) throw students.error;
  const teachers = (rpc.data ?? []).filter((row) => row.role === "teacher").length;
  return { students: students.count ?? 0, teachers };
}

export async function getStaffDirectory() {
  const [profiles, roleMap] = await Promise.all([
    supabase.from("profiles").select("id,full_name,staff_specialty").order("full_name"),
    rolesByUser(),
  ]);
  if (profiles.error) throw profiles.error;
  return sortByArabicName(
    (profiles.data ?? []).map((p) => {
      const roles = roleMap.get(p.id) ?? [];
      return { id: p.id, full_name: p.full_name, roles, role: primaryRole(roles) };
    }),
  );
}

export async function getTeacherList() {
  const [profiles, roleMap, assignments, subjectLinks] = await Promise.all([
    supabase
      .from("profiles")
      .select("id,full_name,phone,national_id,email,username,is_active,staff_specialty")
      .order("full_name"),
    rolesByUser(),
    supabase.from("staff_class_assignments").select("id,staff_id,class_id,is_homeroom,subject_id"),
    supabase.from("staff_subjects").select("id,staff_id,subject_id,subjects(id,name)"),
  ]);
  const error = profiles.error ?? assignments.error ?? subjectLinks.error;
  if (error) throw error;
  return {
    teachers: sortByArabicName(
      (profiles.data ?? [])
        .filter((p) => (roleMap.get(p.id) ?? []).includes("teacher"))
        .map((p) => ({ ...p, roles: roleMap.get(p.id) ?? [] })),
    ),
    assignments: assignments.data ?? [],
    subjectLinks: subjectLinks.data ?? [],
  };
}

/** المواد الدراسية المتاحة للاختيار */
export async function getSubjects() {
  const { data, error } = await supabase
    .from("subjects")
    .select("id,name,is_active")
    .eq("is_active", true)
    .order("name");
  if (error) throw error;
  return data;
}

/** إضافة مادة يدويًا عند عدم وجودها في القائمة */
export async function createSubject(schoolId: string, name: string) {
  const { data, error } = await supabase
    .from("subjects")
    .insert({ school_id: schoolId, name: name.trim() })
    .select("id,name,is_active")
    .single();
  if (error) throw error;
  return data;
}

/** يحفظ مواد المعلم دفعة واحدة */
export async function setTeacherSubjects(staffId: string, subjectIds: string[]) {
  const { data: current, error: readError } = await supabase
    .from("staff_subjects")
    .select("id,subject_id")
    .eq("staff_id", staffId);
  if (readError) throw readError;
  const existing = current ?? [];
  const removed = existing
    .filter((row) => !subjectIds.includes(row.subject_id))
    .map((row) => row.id);
  const added = subjectIds.filter((id) => !existing.some((row) => row.subject_id === id));
  if (removed.length) {
    const { error } = await supabase.from("staff_subjects").delete().in("id", removed);
    if (error) throw error;
  }
  if (added.length) {
    const { error } = await supabase
      .from("staff_subjects")
      .insert(added.map((subject_id) => ({ staff_id: staffId, subject_id })));
    if (error) throw error;
  }
}

/** إسناد سريع: يعتمد كل الفصول المؤشرة دفعة واحدة */
export async function setTeacherClasses(
  staffId: string,
  selections: { classId: string; isHomeroom: boolean }[],
) {
  const { data: current, error: readError } = await supabase
    .from("staff_class_assignments")
    .select("id,class_id,is_homeroom")
    .eq("staff_id", staffId);
  if (readError) throw readError;
  const existing = current ?? [];
  const removed = existing
    .filter((row) => !selections.some((s) => s.classId === row.class_id))
    .map((row) => row.id);
  const added = selections.filter((s) => !existing.some((row) => row.class_id === s.classId));
  const changed = selections.filter((s) =>
    existing.some((row) => row.class_id === s.classId && row.is_homeroom !== s.isHomeroom),
  );
  if (removed.length) {
    const { error } = await supabase.from("staff_class_assignments").delete().in("id", removed);
    if (error) throw error;
  }
  if (added.length) {
    const { error } = await supabase
      .from("staff_class_assignments")
      .insert(
        added.map((s) => ({ staff_id: staffId, class_id: s.classId, is_homeroom: s.isHomeroom })),
      );
    if (error) throw error;
  }
  for (const item of changed) {
    const row = existing.find((r) => r.class_id === item.classId)!;
    const { error } = await supabase
      .from("staff_class_assignments")
      .update({ is_homeroom: item.isHomeroom })
      .eq("id", row.id);
    if (error) throw error;
  }
}

/** إسناد احترافي: لكل مادة مجموعة فصول، ويُحفظ الجميع دفعة واحدة */
export async function setTeacherSubjectClasses(
  staffId: string,
  groups: { subjectId: string; classes: { classId: string; isHomeroom: boolean }[] }[],
) {
  const rows = groups.flatMap((g) =>
    g.classes.map((c) => ({
      staff_id: staffId,
      class_id: c.classId,
      subject_id: g.subjectId,
      is_homeroom: c.isHomeroom,
    })),
  );
  const del = await supabase.from("staff_class_assignments").delete().eq("staff_id", staffId);
  if (del.error) throw del.error;
  if (rows.length) {
    const { error } = await supabase.from("staff_class_assignments").insert(rows);
    if (error) throw error;
  }
  const subjectIds = [...new Set(groups.filter((g) => g.subjectId).map((g) => g.subjectId))];
  await setTeacherSubjects(staffId, subjectIds);
}

export async function getStaffList() {
  const [profiles, roleMap] = await Promise.all([
    supabase
      .from("profiles")
      .select("id,full_name,phone,national_id,email,is_active,staff_specialty")
      .order("full_name"),
    rolesByUser(),
  ]);
  if (profiles.error) throw profiles.error;
  return sortByArabicName(
    (profiles.data ?? [])
      .map((profile) => {
        const roles = roleMap.get(profile.id) ?? [];
        return { ...profile, roles, role: primaryRole(roles) };
      })
      .filter((profile) =>
        profile.roles.some((r) =>
          ["vice_principal", "counselor", "administrative_staff", "activity_leader"].includes(r),
        ),
      ),
  );
}

export async function assignClass(staffId: string, classId: string, isHomeroom: boolean) {
  const { error } = await supabase
    .from("staff_class_assignments")
    .insert({ staff_id: staffId, class_id: classId, is_homeroom: isHomeroom });
  if (error) throw error;
}

export async function removeAssignment(id: string) {
  const { error } = await supabase.from("staff_class_assignments").delete().eq("id", id);
  if (error) throw error;
}

export async function getMyAssignedClasses(userId: string) {
  const { data, error } = await supabase
    .from("staff_class_assignments")
    .select("id,class_id,is_homeroom,subject_id,classes(id,name,grades(name))")
    .eq("staff_id", userId);
  if (error) throw error;
  // فصل واحد قد يُسند بأكثر من مادة، فنعرضه مرة واحدة
  const unique = new Map<string, NonNullable<typeof data>[number]>();
  for (const row of data ?? []) {
    const prev = unique.get(row.class_id);
    if (!prev) unique.set(row.class_id, row);
    else if (row.is_homeroom && !prev.is_homeroom) unique.set(row.class_id, row);
  }
  // ترتيب الصفوف: الأول حتى السادس، والفصول أبجديًا داخل كل صف
  return sortGradeNames([...unique.values()], (row) => row.classes?.grades?.name).sort((a, b) =>
    (a.classes?.name ?? "").localeCompare(b.classes?.name ?? "", "ar"),
  );
}

// صلاحية «تنافس» للمعلم: إسناد في الصف الثالث أو السادس فقط
export const tanafasGradeLevels = [3, 6];

export async function getMyTanafasAccess(userId: string) {
  const { data, error } = await supabase
    .from("staff_class_assignments")
    .select("class_id,classes(grade_id,grades(level_number,name))")
    .eq("staff_id", userId);
  if (error) throw error;
  return (data ?? []).some((row) => {
    const grade = (
      row as {
        classes?: { grades?: { level_number?: number | null; name?: string | null } | null } | null;
      }
    ).classes?.grades;
    if (!grade) return false;
    if (typeof grade.level_number === "number" && tanafasGradeLevels.includes(grade.level_number))
      return true;
    const name = grade.name ?? "";
    return name.includes("الثالث") || name.includes("السادس");
  });
}

export async function getBehaviorTypes() {
  const { data, error } = await supabase
    .from("behavior_types")
    .select("*")
    .order("kind")
    .order("name");
  if (error) throw error;
  return data;
}

export async function saveBehaviorType(input: {
  id?: string;
  schoolId: string;
  kind: "positive" | "violation";
  name: string;
  points: number;
  severity: Severity;
  degree?: number | null;
  guideCategory?: string | null;
  deduction?: number | null;
  system?: string | null;
}) {
  const payload = {
    school_id: input.schoolId,
    kind: input.kind,
    name: input.name.trim(),
    points: input.points,
    severity: input.severity,
    violation_degree: input.degree ?? null,
    guide_category: input.guideCategory?.trim() || null,
    deduction_points: input.deduction ?? null,
    ...(input.kind === "violation" ? { violation_system: input.system || "داخل المدرسة" } : {}),
  };
  const { error } = input.id
    ? await supabase.from("behavior_types").update(payload).eq("id", input.id)
    : await supabase.from("behavior_types").insert(payload);
  if (error) throw error;
}

export async function deleteBehaviorType(id: string) {
  const { error } = await supabase.rpc("delete_behavior_type", { _id: id });
  if (error) throw error;
}

const positiveSelect =
  "id,student_id,category,description,points,awarded_at,occurred_on,period_number,attachment_path,encouragement_message,behavior_type_id,awarded_by,updated_by,updated_at,created_at,is_cancelled,cancel_reason,cancelled_at,cancelled_by,edit_reason,students(full_name,student_number,class_id,classes(name,grade_id,grades(name)))";

export async function getPositiveRecords() {
  const { data, error } = await fetchAllRows((from, to) =>
    supabase
      .from("positive_behaviors")
      .select(positiveSelect)
      .order("occurred_on", { ascending: false })
      .range(from, to),
  );
  if (error) throw error;
  return data;
}

export type PositiveRecord = Awaited<ReturnType<typeof getPositiveRecords>>[number];

export type PositiveInput = {
  studentId: string;
  category: string;
  description: string;
  points: number;
  userId: string;
  occurredOn: string;
  periodNumber?: number | null;
  behaviorTypeId?: string | null;
  attachmentPath?: string | null;
  encouragement?: string | null;
  editReason?: string | null;
};

export async function savePositiveRecord(input: PositiveInput) {
  const { error } = await supabase.from("positive_behaviors").insert({
    student_id: input.studentId,
    category: input.category,
    description: input.description,
    points: input.points,
    awarded_by: input.userId,
    occurred_on: input.occurredOn,
    period_number: input.periodNumber ?? null,
    behavior_type_id: input.behaviorTypeId ?? null,
    attachment_path: input.attachmentPath ?? null,
    encouragement_message: input.encouragement ?? null,
  });
  if (error) throw error;
}

/** رصد سريع جماعي: منح نقاط سلوك إيجابي لعدة طلاب دفعة واحدة */
export async function savePositiveRecordsBulk(inputs: PositiveInput[]) {
  if (!inputs.length) return;
  const { error } = await supabase.from("positive_behaviors").insert(
    inputs.map((input) => ({
      student_id: input.studentId,
      category: input.category,
      description: input.description,
      points: input.points,
      awarded_by: input.userId,
      occurred_on: input.occurredOn,
      period_number: input.periodNumber ?? null,
      behavior_type_id: input.behaviorTypeId ?? null,
      attachment_path: input.attachmentPath ?? null,
      encouragement_message: input.encouragement ?? null,
    })),
  );
  if (error) throw error;
}

export async function updatePositiveRecord(
  id: string,
  input: Partial<PositiveInput> & { userId: string },
) {
  const { error } = await supabase
    .from("positive_behaviors")
    .update({
      ...(input.category ? { category: input.category } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.points !== undefined ? { points: input.points } : {}),
      ...(input.occurredOn ? { occurred_on: input.occurredOn } : {}),
      period_number: input.periodNumber ?? null,
      attachment_path: input.attachmentPath ?? null,
      ...(input.encouragement !== undefined ? { encouragement_message: input.encouragement } : {}),
      updated_by: input.userId,
      updated_at: new Date().toISOString(),
      edit_reason: input.editReason?.trim() || null,
    })
    .eq("id", id);
  if (error) throw error;
}

export async function deletePositiveRecord(id: string) {
  const { error } = await supabase.from("positive_behaviors").delete().eq("id", id);
  if (error) throw error;
}

export async function findDuplicatePositive(input: {
  studentId: string;
  category: string;
  date: string;
}) {
  const { data, error } = await supabase
    .from("positive_behaviors")
    .select("id")
    .eq("student_id", input.studentId)
    .eq("category", input.category)
    .eq("occurred_on", input.date)
    .limit(1);
  if (error) throw error;
  return (data ?? []).length > 0;
}

export async function countTeacherEntriesForDay(userId: string, date: string) {
  const { count, error } = await supabase
    .from("positive_behaviors")
    .select("id", { count: "exact", head: true })
    .eq("awarded_by", userId)
    .eq("occurred_on", date);
  if (error) throw error;
  return count ?? 0;
}

export async function getMotivationSettings() {
  const { data, error } = await supabase
    .from("motivation_settings")
    .select("*")
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function saveMotivationSettings(input: {
  schoolId: string;
  dailyLimit: number;
  encouragementEnabled: boolean;
  seasonLabel: string;
  userId: string;
  deductViolations?: boolean;
  teacherRankingEnabled?: boolean;
  teacherPoints?: TeacherPointWeights;
  pointsStartDate?: string | null;
}) {
  const { error } = await supabase.from("motivation_settings").upsert(
    {
      ...(input.pointsStartDate === undefined ? {} : { season_starts_on: input.pointsStartDate }),
      school_id: input.schoolId,
      daily_entry_limit: input.dailyLimit,
      encouragement_enabled: input.encouragementEnabled,
      season_label: input.seasonLabel.trim() || "الفصل الدراسي الحالي",
      ...(input.deductViolations === undefined
        ? {}
        : { deduct_violations_from_points: input.deductViolations }),
      ...(input.teacherRankingEnabled === undefined
        ? {}
        : { teacher_ranking_enabled: input.teacherRankingEnabled }),
      ...(input.teacherPoints === undefined ? {} : { teacher_points: input.teacherPoints }),
      updated_by: input.userId,
    },
    { onConflict: "school_id" },
  );
  if (error) throw error;
}

export type TeacherPointWeights = {
  attendance: number;
  lateness: number;
  violation: number;
  positive: number;
  permit: number;
  referral: number;
  badge: number;
  activeDay: number;
};

export const defaultTeacherPoints: TeacherPointWeights = {
  attendance: 1,
  lateness: 1,
  violation: 2,
  positive: 3,
  permit: 1,
  referral: 4,
  badge: 3,
  activeDay: 2,
};

export const teacherPointLabels: Record<keyof TeacherPointWeights, string> = {
  attendance: "رصد غياب",
  lateness: "رصد تأخر",
  violation: "رصد مخالفة",
  positive: "رصد سلوك إيجابي",
  permit: "استئذان أو ملاحظة",
  referral: "إحالة طلابية",
  badge: "منح شارة",
  activeDay: "نقاط المتابعة المستمرة (لكل يوم فيه إدخال)",
};

export function readTeacherPoints(value: unknown): TeacherPointWeights {
  const raw = (value ?? {}) as Record<string, unknown>;
  const out = { ...defaultTeacherPoints };
  (Object.keys(defaultTeacherPoints) as (keyof TeacherPointWeights)[]).forEach((k) => {
    const n = Number(raw[k]);
    if (Number.isFinite(n)) out[k] = n;
  });
  return out;
}

export async function getTeacherRankingData() {
  const [
    settings,
    profiles,
    roles,
    attendance,
    lateness,
    violations,
    positives,
    permits,
    cases,
    badges,
  ] = await Promise.all([
    supabase
      .from("motivation_settings")
      .select("teacher_ranking_enabled,teacher_points,season_label")
      .limit(1)
      .maybeSingle(),
    supabase.from("profiles").select("id,full_name,staff_specialty").eq("is_active", true),
    supabase.from("user_roles").select("user_id,role"),
    fetchAllRows((from, to) =>
      supabase
        .from("attendance")
        .select("recorded_by,attendance_date")
        .eq("is_cancelled", false)
        .range(from, to),
    ),
    supabase.from("lateness").select("recorded_by,late_date").eq("is_cancelled", false),
    supabase
      .from("behavior_violations")
      .select("reported_by,occurred_at")
      .eq("is_cancelled", false),
    supabase.from("positive_behaviors").select("awarded_by,occurred_on").eq("is_cancelled", false),
    supabase.from("student_permits").select("recorded_by,entry_date").eq("is_cancelled", false),
    supabase.from("cases").select("referred_by,created_at"),
    supabase
      .from("student_badges")
      .select("awarded_by,awarded_at,is_automatic")
      .eq("status", "active"),
  ]);
  const error = [
    settings,
    profiles,
    roles,
    attendance,
    lateness,
    violations,
    positives,
    permits,
    cases,
    badges,
  ].find((r) => r.error)?.error;
  if (error) throw error;
  return {
    enabled: settings.data?.teacher_ranking_enabled ?? false,
    weights: readTeacherPoints(settings.data?.teacher_points),
    profiles: profiles.data ?? [],
    roles: roles.data ?? [],
    entries: [
      ...(attendance.data ?? []).map((r) => ({
        kind: "attendance" as const,
        actor: r.recorded_by,
        date: r.attendance_date,
      })),
      ...(lateness.data ?? []).map((r) => ({
        kind: "lateness" as const,
        actor: r.recorded_by,
        date: r.late_date,
      })),
      ...(violations.data ?? []).map((r) => ({
        kind: "violation" as const,
        actor: r.reported_by,
        date: r.occurred_at,
      })),
      ...(positives.data ?? []).map((r) => ({
        kind: "positive" as const,
        actor: r.awarded_by,
        date: r.occurred_on,
      })),
      ...(permits.data ?? []).map((r) => ({
        kind: "permit" as const,
        actor: r.recorded_by,
        date: r.entry_date,
      })),
      ...(cases.data ?? []).map((r) => ({
        kind: "referral" as const,
        actor: r.referred_by,
        date: r.created_at,
      })),
      ...(badges.data ?? [])
        .filter((r) => !r.is_automatic && r.awarded_by)
        .map((r) => ({
          kind: "badge" as const,
          actor: r.awarded_by as string,
          date: r.awarded_at,
        })),
    ].filter((e) => Boolean(e.actor && e.date)),
  };
}

export const classChallengeMilestones = [100, 250, 500, 1000, 2000];

export async function getMotivationBoard() {
  const [students, classes, positives, violations, exams, settings] = await Promise.all([
    supabase.from("students").select("id,full_name,class_id").eq("status", "active"),
    supabase.from("classes").select("id,name,grades(name)"),
    supabase
      .from("positive_behaviors")
      .select("student_id,points,category,occurred_on,created_at,awarded_by,attachment_path")
      .eq("is_cancelled", false),
    supabase
      .from("behavior_violations")
      .select("student_id,deduction_points,occurred_at,created_at")
      .eq("is_cancelled", false),
    supabase
      .from("exam_scores")
      .select("student_id,score,points,created_at,exams(exam_date,max_score)"),
    supabase.from("motivation_settings").select("*").limit(1).maybeSingle(),
  ]);
  const error = [students, classes, positives, violations, exams, settings].find(
    (r) => r.error,
  )?.error;
  if (error) throw error;
  const from = settings.data?.season_starts_on ?? null;
  const pausedAt = settings.data?.points_paused_at;
  return {
    students: students.data ?? [],
    classes: classes.data ?? [],
    positives: (positives.data ?? []).filter(
      (r) => onOrAfter(r.occurred_on, from) && beforeMotivationPause(r.created_at, pausedAt),
    ),
    violations: (violations.data ?? []).filter(
      (r) => onOrAfter(r.occurred_at, from) && beforeMotivationPause(r.created_at, pausedAt),
    ),
    exams: (exams.data ?? []).filter(
      (r) =>
        onOrAfter(r.exams?.exam_date ?? r.created_at, from) &&
        beforeMotivationPause(r.created_at, pausedAt),
    ),
    settings: settings.data,
  };
}

export async function getViolationRecords() {
  const { data, error } = await fetchAllRows((from, to) =>
    supabase
      .from("behavior_violations")
      .select(
        "id,student_id,category,description,severity,status,resolution,assigned_to,occurred_at,sent_to_vice,violation_degree,guide_category,violation_system,occurrence,period_number,behavior_type_id,deduction_points,reported_by,updated_by,updated_at,created_at,is_cancelled,cancel_reason,cancelled_at,cancelled_by,edit_reason,students(full_name,student_number,class_id,classes(name,grades(name)))",
      )
      .order("occurred_at", { ascending: false })
      .range(from, to),
  );
  if (error) throw error;
  return data;
}

/** رد وكيل شؤون الطلاب على مخالفة، مع خيار تحويلها للموجه الطلابي أو إغلاقها مباشرة بعد الرد */
export async function respondToViolation(input: {
  violationId: string;
  actorId: string;
  reply: string;
  counselorId?: string | null;
  close?: boolean;
}) {
  const { data: violation, error: readError } = await supabase
    .from("behavior_violations")
    .select("id,student_id,category,description,severity,occurred_at,reported_by")
    .eq("id", input.violationId)
    .single();
  if (readError) throw readError;

  if (input.counselorId) {
    const { data: created, error: caseError } = await supabase
      .from("cases")
      .insert({
        student_id: violation.student_id,
        title: `مخالفة سلوكية: ${violation.category}`,
        description: violation.description,
        problem_details: violation.description,
        referral_reason: violation.category,
        referrer_action: input.reply,
        priority: violation.severity,
        referred_by: input.actorId,
        case_type: "behavior_violation",
        occurred_at: violation.occurred_at,
      })
      .select("id")
      .single();
    if (caseError) throw caseError;
    const { error: routeError } = await supabase
      .from("cases")
      .update({
        assigned_to: input.counselorId,
        routed_by: input.actorId,
        routed_at: new Date().toISOString(),
        status: "with_counselor",
      })
      .eq("id", created.id);
    if (routeError) throw routeError;
    await supabase.from("case_actions").insert({
      case_id: created.id,
      actor_id: input.actorId,
      action_type: "escalated_to_counselor",
      to_status: "with_counselor",
      notes: input.reply,
    });
  }

  const { error } = await supabase
    .from("behavior_violations")
    .update({
      resolution: input.reply,
      status: input.counselorId ? "referred" : input.close ? "closed" : "resolved",
      assigned_to: input.counselorId ?? input.actorId,
      updated_by: input.actorId,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.violationId);
  if (error) throw error;

  const { data: student } = await supabase
    .from("students")
    .select("full_name")
    .eq("id", violation.student_id)
    .single();
  await notifyLeadership({
    title: input.counselorId
      ? "تحويل مخالفة إلى الموجه الطلابي"
      : input.close
        ? "إغلاق مخالفة بعد الرد من الوكيل"
        : "رد وكيل شؤون الطلاب على مخالفة",
    body: `الطالب: ${student?.full_name ?? "طالب"} — المخالفة: ${violation.category} — الإجراء: ${input.reply}`,
    studentId: violation.student_id,
    senderId: input.actorId,
  });

  // إشعار المعلم صاحب المخالفة بأنه تمت متابعتها واتخاذ اللازم
  try {
    const reporterId = (violation as { reported_by?: string | null }).reported_by;
    if (reporterId && reporterId !== input.actorId) {
      const { data: actor } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", input.actorId)
        .single();
      const actorName = actor?.full_name ?? "وكيل شؤون الطلاب";
      await notifyUser({
        recipientId: reporterId,
        studentId: violation.student_id,
        senderId: input.actorId,
        title: input.counselorId
          ? "تمت متابعة مخالفتك وتحويلها إلى الموجه الطلابي"
          : input.close
            ? "تمت متابعة مخالفتك وإغلاقها"
            : "تمت متابعة مخالفتك واتخاذ اللازم",
        body: `الطالب: ${student?.full_name ?? "طالب"} — المخالفة: ${violation.category} — من: ${actorName} — الإجراء: ${input.reply}`,
      });
    }
  } catch {
    /* لا يمنع حفظ الرد */
  }
}

export async function updateViolationRecord(
  id: string,
  input: {
    category: string;
    description: string;
    severity: Severity;
    status: string;
    degree?: number | null;
    deduction?: number | null;
    occurredAt?: string;
    userId?: string;
    editReason?: string | null;
    system?: string | null;
    occurrence?: number | null;
    periodNumber?: number | null;
  },
) {
  const { error } = await supabase
    .from("behavior_violations")
    .update({
      category: input.category,
      description: input.description,
      severity: input.severity,
      status: input.status,
      violation_degree: input.degree ?? null,
      deduction_points: input.deduction ?? null,
      ...(input.system !== undefined ? { violation_system: input.system } : {}),
      ...(input.occurrence !== undefined ? { occurrence: input.occurrence } : {}),
      ...(input.periodNumber !== undefined ? { period_number: input.periodNumber } : {}),
      ...(input.occurredAt ? { occurred_at: new Date(input.occurredAt).toISOString() } : {}),
      ...(input.userId ? { updated_by: input.userId } : {}),
      edit_reason: input.editReason?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteViolationRecord(id: string) {
  const { error } = await supabase.from("behavior_violations").delete().eq("id", id);
  if (error) throw error;
}

export async function getBoardsData() {
  const [students, attendance, lateness, positives, violations, classes, holidays] =
    await Promise.all([
      supabase.from("students").select("id,full_name,class_id").eq("status", "active"),
      fetchAllRows((from, to) =>
        supabase
          .from("attendance")
          .select("student_id,status,attendance_date,absence_type,period_number,deduction_points")
          .eq("is_cancelled", false)
          .range(from, to),
      ),
      supabase.from("lateness").select("student_id,late_date").eq("is_cancelled", false),
      supabase
        .from("positive_behaviors")
        .select("student_id,points,awarded_at")
        .eq("is_cancelled", false),
      supabase
        .from("behavior_violations")
        .select("student_id,severity,occurred_at")
        .eq("is_cancelled", false),
      supabase.from("classes").select("id,name"),
      supabase.from("school_holidays").select("holiday_date"),
    ]);
  const error = [students, attendance, lateness, positives, violations, classes, holidays].find(
    (r) => r.error,
  )?.error;
  if (error) throw error;
  const holidayDates = new Set((holidays.data ?? []).map((holiday) => holiday.holiday_date));
  return {
    students: students.data ?? [],
    attendance: (attendance.data ?? []).filter((row) => !holidayDates.has(row.attendance_date)),
    lateness: (lateness.data ?? []).filter((row) => !holidayDates.has(row.late_date)),
    positives: (positives.data ?? []).filter(
      (row) => !holidayDates.has(row.awarded_at.slice(0, 10)),
    ),
    violations: (violations.data ?? []).filter(
      (row) => !holidayDates.has(row.occurred_at.slice(0, 10)),
    ),
    classes: classes.data ?? [],
  };
}

export async function getReportsData() {
  const [
    students,
    classes,
    attendance,
    lateness,
    positives,
    violations,
    cases,
    profiles,
    badges,
    school,
    permits,
    assignments,
    staffSubjects,
    holidays,
  ] = await Promise.all([
    supabase
      .from("students")
      .select(
        "id,full_name,student_number,class_id,classes(name,grade_id,grades(name,school_stages(name)))",
      )
      .eq("status", "active"),
    supabase.from("classes").select("id,name,grade_id,grades(name,school_stages(name))"),
    fetchAllRows((from, to) =>
      supabase
        .from("attendance")
        .select(
          "id,student_id,class_id,status,attendance_date,recorded_at,recorded_by,absence_type,period_number,deduction_points,reason",
        )
        .eq("is_cancelled", false)
        .range(from, to),
    ),
    supabase
      .from("lateness")
      .select(
        "id,student_id,class_id,late_date,late_type,period_number,minutes_late,recorded_by,excused,deduction_points,reason",
      )
      .eq("is_cancelled", false),
    supabase
      .from("positive_behaviors")
      .select("id,student_id,category,points,awarded_at,awarded_by")
      .eq("is_cancelled", false),
    supabase
      .from("behavior_violations")
      .select(
        "id,student_id,category,severity,status,occurred_at,reported_by,violation_degree,guide_category,deduction_points",
      )
      .eq("is_cancelled", false),
    supabase
      .from("cases")
      .select(
        "id,student_id,title,status,priority,created_at,referred_by,assigned_to,referral_reason,case_type,occurred_at,final_action,profiles!cases_referred_by_fkey(full_name)",
      ),
    supabase.from("profiles").select("id,full_name"),
    supabase
      .from("student_badges")
      .select("id,student_id,badge_title,badge_icon,points_granted,awarded_at,status")
      .eq("status", "active"),
    supabase.from("schools").select("name,academic_year_label").limit(1).maybeSingle(),
    supabase
      .from("student_permits")
      .select("id,student_id,class_id,entry_date,exit_time,kind,permit_type,note,recorded_by")
      .eq("is_cancelled", false),
    supabase.from("staff_class_assignments").select("id,staff_id,class_id,is_homeroom"),
    supabase.from("staff_subjects").select("id,staff_id,subject_id,subjects(id,name)"),
    supabase.from("school_holidays").select("holiday_date,label"),
  ]);
  const error = [
    students,
    classes,
    attendance,
    lateness,
    positives,
    violations,
    cases,
    profiles,
    badges,
    school,
    permits,
    assignments,
    staffSubjects,
    holidays,
  ].find((result) => result.error)?.error;
  if (error) throw error;
  return {
    students: students.data ?? [],
    classes: sortGradeNames(classes.data ?? [], (c) => c.grades?.name),
    attendance: attendance.data ?? [],
    lateness: lateness.data ?? [],
    positives: positives.data ?? [],
    violations: violations.data ?? [],
    cases: cases.data ?? [],
    profiles: profiles.data ?? [],
    badges: badges.data ?? [],
    school: school.data ?? null,
    permits: permits.data ?? [],
    assignments: assignments.data ?? [],
    staffSubjects: staffSubjects.data ?? [],
    holidays: holidays.data ?? [],
  };
}

export async function getReferralCases() {
  const { data, error } = await supabase
    .from("cases")
    .select(
      "id,student_id,title,description,priority,status,referred_by,assigned_to,due_at,resolved_at,created_at,updated_at,referral_reason,problem_details,referrer_action,routed_at,case_type,occurred_at,final_action,final_approved_at,students(full_name,class_id,classes(id,name,grade_id,grades(name,school_stages(name)))),referrer:profiles!cases_referred_by_fkey(full_name),assignee:profiles!cases_assigned_to_fkey(full_name)",
    )
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

export async function performCaseAction(input: {
  caseId: string;
  actionType: string;
  notes?: string;
  assigneeId?: string;
  guidanceAction?: string;
  guardianContact?: string;
  treatmentPlan?: string;
}) {
  const { error } = await supabase.rpc("perform_case_action", {
    _case_id: input.caseId,
    _action_type: input.actionType,
    ...(input.notes?.trim() ? { _notes: input.notes.trim() } : {}),
    ...(input.assigneeId ? { _assignee_id: input.assigneeId } : {}),
    ...(input.guidanceAction?.trim() ? { _guidance_action: input.guidanceAction.trim() } : {}),
    ...(input.guardianContact?.trim() ? { _guardian_contact: input.guardianContact.trim() } : {}),
    ...(input.treatmentPlan?.trim() ? { _treatment_plan: input.treatmentPlan.trim() } : {}),
  });
  if (error) throw error;
  await notifyReferrerOfCaseAction(input.caseId, caseActionText(input.actionType), input.notes);
}

const caseActionTexts: Record<string, string> = {
  acknowledged: "تم استلام الإحالة وبدء المتابعة",
  returned_for_completion: "تمت إعادة الإحالة لاستكمال البيانات",
  escalated_to_counselor: "تم تصعيد الإحالة إلى الموجه الطلابي",
  follow_up: "تمت متابعة الإحالة واتخاذ الإجراء اللازم",
  awaiting_guardian: "تم التواصل مع ولي الأمر بشأن الإحالة",
  returned_to_vice_principal: "تمت إعادة الإحالة إلى وكيل شؤون الطلاب",
  resolved: "تمت معالجة الإحالة واتخاذ الإجراء اللازم",
  closed: "تم اعتماد إغلاق الإحالة بعد اكتمال الإجراء",
};
function caseActionText(actionType: string) {
  return caseActionTexts[actionType] ?? "تمت متابعة الإحالة واتخاذ الإجراء اللازم";
}

export async function notifyReferrerOfCaseAction(caseId: string, summary: string, notes?: string) {
  try {
    const actorId = await resolveCurrentUserId();
    const { data: row } = await supabase
      .from("cases")
      .select("referred_by,student_id,title")
      .eq("id", caseId)
      .single();
    if (!row?.referred_by || row.referred_by === actorId) return;
    let actorName = "";
    if (actorId) {
      const { data: actor } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", actorId)
        .maybeSingle();
      actorName = actor?.full_name ?? "";
    }
    const detail = notes?.trim() ? ` — ${notes.trim()}` : "";
    await notifyUser({
      recipientId: row.referred_by,
      studentId: row.student_id,
      ...(actorId ? { senderId: actorId } : {}),
      title: "تحديث على إحالتك",
      body: `${summary}${actorName ? ` بواسطة ${actorName}` : ""} — الإحالة: ${row.title}${detail}`,
    });
  } catch {
    /* لا يمنع فشل الإشعار حفظ الإجراء */
  }
}

export async function getCaseAttachments(caseId: string) {
  const { data, error } = await supabase
    .from("attachments")
    .select("id,file_name,mime_type,size_bytes,storage_path,created_at")
    .eq("case_id", caseId)
    .order("created_at");
  if (error) throw error;
  return data;
}

export async function uploadCaseAttachment(input: {
  caseId: string;
  studentId: string;
  ownerId: string;
  file: File;
}) {
  const safeName = input.file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${input.ownerId}/cases/${input.caseId}/${crypto.randomUUID()}-${safeName}`;
  const upload = await supabase.storage
    .from("school-attachments")
    .upload(path, input.file, { contentType: input.file.type, upsert: false });
  if (upload.error) throw upload.error;
  const { error } = await supabase
    .from("attachments")
    .insert({
      owner_id: input.ownerId,
      student_id: input.studentId,
      case_id: input.caseId,
      bucket: "school-attachments",
      storage_path: path,
      file_name: input.file.name,
      mime_type: input.file.type || "application/octet-stream",
      size_bytes: input.file.size,
    });
  if (error) {
    await supabase.storage.from("school-attachments").remove([path]);
    throw error;
  }
}

export async function openCaseAttachment(path: string) {
  const { data, error } = await supabase.storage
    .from("school-attachments")
    .createSignedUrl(path, 120);
  if (error) throw error;
  window.open(data.signedUrl, "_blank", "noopener,noreferrer");
}

export async function routeCase(input: {
  caseId: string;
  assigneeId: string;
  actorId: string;
  notes: string;
}) {
  const { data: current, error: readError } = await supabase
    .from("cases")
    .select("status")
    .eq("id", input.caseId)
    .single();
  if (readError) throw readError;
  const { error } = await supabase
    .from("cases")
    .update({
      assigned_to: input.assigneeId,
      routed_by: input.actorId,
      routed_at: new Date().toISOString(),
      status: "referred",
    })
    .eq("id", input.caseId);
  if (error) throw error;
  const { error: actionError } = await supabase
    .from("case_actions")
    .insert({
      case_id: input.caseId,
      actor_id: input.actorId,
      action_type: "routed",
      from_status: current.status,
      to_status: "referred",
      notes: input.notes || "تم تحويل الإحالة",
    });
  if (actionError) throw actionError;
  await notifyUser({
    recipientId: input.assigneeId,
    senderId: input.actorId,
    title: "إحالة جديدة بانتظارك",
    body: input.notes || "تم تحويل إحالة جديدة إليك، يرجى تأكيد الاستلام.",
  });
}

export async function recordClassLateness(input: {
  studentId: string;
  classId: string;
  minutes: number;
  lateType: "morning" | "class";
  period?: number;
  reason?: string;
  userId: string;
  date?: string;
  excused?: boolean;
  deduction?: number;
}) {
  const { error } = await supabase.from("lateness").insert({
    student_id: input.studentId,
    class_id: input.classId,
    minutes_late: input.minutes,
    late_type: input.lateType,
    period_number: input.lateType === "class" ? (input.period ?? null) : null,
    reason: input.reason?.trim() || null,
    recorded_by: input.userId,
    excused: input.excused ?? false,
    deduction_points: input.deduction ?? 0,
    ...(input.date ? { late_date: input.date } : {}),
  });
  if (error) throw error;
}

export async function setBehaviorTypeActive(id: string, isActive: boolean) {
  const { error } = await supabase
    .from("behavior_types")
    .update({ is_active: isActive })
    .eq("id", id);
  if (error) throw error;
}

export async function getStudentProfile(studentId: string) {
  const [student, attendance, lateness, positives, violations, exams, cases, caseActions] =
    await Promise.all([
      supabase
        .from("students")
        .select("id,full_name,student_number,national_id,phone,class_id,classes(name,grades(name))")
        .eq("id", studentId)
        .single(),
      supabase
        .from("attendance")
        .select(
          "id,student_id,attendance_date,status,reason,absence_type,period_number,deduction_points,recorded_by,recorded_at,updated_by,updated_at,recorder:profiles!attendance_recorded_by_fkey(full_name,user_roles(role)),editor:profiles!attendance_updated_by_fkey(full_name)",
        )
        .eq("is_cancelled", false)
        .eq("student_id", studentId)
        .order("attendance_date", { ascending: false }),
      supabase
        .from("lateness")
        .select("id,late_date,minutes_late,late_type,period_number,reason,excused,deduction_points")
        .eq("is_cancelled", false)
        .eq("student_id", studentId)
        .order("late_date", { ascending: false }),
      supabase
        .from("positive_behaviors")
        .select(
          "id,category,description,points,awarded_at,occurred_on,period_number,attachment_path,encouragement_message",
        )
        .eq("is_cancelled", false)
        .eq("student_id", studentId)
        .order("awarded_at", { ascending: false }),
      supabase
        .from("behavior_violations")
        .select(
          "id,category,severity,status,occurred_at,violation_degree,deduction_points,occurrence",
        )
        .eq("is_cancelled", false)
        .eq("student_id", studentId)
        .order("occurred_at", { ascending: false }),
      supabase
        .from("exam_scores")
        .select("id,score,points,created_at,exams(title,exam_date,max_score,subjects(name))")
        .eq("student_id", studentId)
        .order("created_at", { ascending: false }),
      supabase
        .from("cases")
        .select("id,title,status,priority,case_type,created_at,resolved_at,final_action")
        .eq("student_id", studentId)
        .order("created_at", { ascending: false }),
      supabase
        .from("case_actions")
        .select(
          "id,case_id,action_type,notes,guidance_action,guardian_contact,treatment_plan,created_at,profiles!case_actions_actor_id_fkey(full_name),cases!inner(student_id)",
        )
        .eq("cases.student_id", studentId)
        .order("created_at", { ascending: false }),
    ]);
  const error =
    student.error ??
    attendance.error ??
    lateness.error ??
    positives.error ??
    violations.error ??
    exams.error ??
    cases.error ??
    caseActions.error;
  if (error) throw error;
  const ranking = await getStudentRanking(studentId, student.data?.class_id ?? null);
  return {
    student: student.data,
    attendance: attendance.data ?? [],
    lateness: lateness.data ?? [],
    positives: positives.data ?? [],
    violations: violations.data ?? [],
    exams: exams.data ?? [],
    cases: cases.data ?? [],
    caseActions: caseActions.data ?? [],
    ranking,
  };
}

export async function getStudentRanking(studentId: string, classId: string | null) {
  const [students, positives, violations, exams] = await Promise.all([
    supabase.from("students").select("id,class_id").eq("status", "active"),
    supabase.from("positive_behaviors").select("student_id,points").eq("is_cancelled", false),
    supabase
      .from("behavior_violations")
      .select("student_id,deduction_points,occurred_at")
      .eq("is_cancelled", false),
    supabase.from("exam_scores").select("student_id,score,points"),
  ]);
  const error = [students, positives, violations, exams].find((r) => r.error)?.error;
  if (error) throw error;
  const totals = (students.data ?? []).map((s) => {
    const points = (positives.data ?? [])
      .filter((p) => p.student_id === s.id)
      .reduce((sum, p) => sum + p.points, 0);
    const examPoints = (exams.data ?? [])
      .filter((exam) => exam.student_id === s.id)
      .reduce((sum, exam) => sum + exam.points, 0);
    const deduction = (violations.data ?? [])
      .filter((v) => v.student_id === s.id)
      .reduce((sum, v) => sum + (v.deduction_points ?? 0), 0);
    return {
      id: s.id,
      class_id: s.class_id,
      points: points + examPoints,
      examPoints,
      net: points + examPoints - deduction,
      deduction,
    };
  });
  const rankIn = (list: typeof totals, key: "points" | "net") => {
    const sorted = [...list].sort((a, b) => b[key] - a[key]);
    const index = sorted.findIndex((row) => row.id === studentId);
    return { rank: index < 0 ? null : index + 1, total: sorted.length };
  };
  const mine = totals.find((row) => row.id === studentId);
  const inClass = totals.filter((row) => classId && row.class_id === classId);
  return {
    points: mine?.points ?? 0,
    examPoints: mine?.examPoints ?? 0,
    deduction: mine?.deduction ?? 0,
    net: mine?.net ?? 0,
    school: rankIn(totals, "points"),
    schoolNet: rankIn(totals, "net"),
    classroom: classId ? rankIn(inClass, "net") : { rank: null, total: 0 },
  };
}

export async function notifyUser(input: {
  recipientId: string;
  studentId?: string | null;
  title: string;
  body: string;
  senderId?: string;
}) {
  const { error } = await supabase.from("notifications").insert({
    recipient_id: input.recipientId,
    student_id: input.studentId ?? null,
    channel: "in_app",
    title: input.title,
    body: input.body,
    status: "sent",
    sent_by: input.senderId ?? null,
    sent_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function acknowledgeCase(input: {
  caseId: string;
  actorId: string;
  actorName: string;
}) {
  const { data: current, error: readError } = await supabase
    .from("cases")
    .select("status,referred_by,student_id,title")
    .eq("id", input.caseId)
    .single();
  if (readError) throw readError;
  const { error } = await supabase
    .from("cases")
    .update({ status: "in_progress" })
    .eq("id", input.caseId);
  if (error) throw error;
  await supabase
    .from("case_actions")
    .insert({
      case_id: input.caseId,
      actor_id: input.actorId,
      action_type: "acknowledged",
      from_status: current.status,
      to_status: "in_progress",
      notes: "تم تأكيد استلام الإحالة",
    });
  if (current.referred_by) {
    await notifyUser({
      recipientId: current.referred_by,
      studentId: current.student_id,
      senderId: input.actorId,
      title: "تم استلام الإحالة",
      body: `أكد ${input.actorName} استلام الإحالة: ${current.title}`,
    });
  }
}

export async function getMyNotifications(userId: string) {
  const { data, error } = await supabase
    .from("notifications")
    .select("id,title,body,channel,created_at,read_at")
    .eq("recipient_id", userId)
    .in("channel", ["in_app", "whatsapp"])
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return data;
}

export async function markNotificationRead(id: string) {
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

export async function markAllNotificationsRead(recipientId: string) {
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_id", recipientId)
    .in("channel", ["in_app", "whatsapp"])
    .is("read_at", null);
  if (error) throw error;
}

// ============ التعديل والتراجع وسجل العمليات ============

export type RecordEntity = "attendance" | "lateness" | "positive_behaviors" | "behavior_violations";

export const entityLabels: Record<RecordEntity, string> = {
  attendance: "الغياب",
  lateness: "التأخر",
  positive_behaviors: "السلوك الإيجابي",
  behavior_violations: "المخالفات السلوكية",
};

export async function setRecordCancelled(
  entity: RecordEntity,
  id: string,
  cancel: boolean,
  reason?: string,
) {
  const trimmed = reason?.trim();
  const { error } = await supabase.rpc("set_record_cancelled", {
    _entity: entity,
    _id: id,
    _cancel: cancel,
    ...(trimmed ? { _reason: trimmed } : {}),
  });
  if (error) throw error;
}

export async function getEditSettings() {
  const { data, error } = await supabase
    .from("record_edit_settings")
    .select("*")
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function saveEditSettings(input: {
  schoolId: string;
  allowEdit: boolean;
  allowCancel: boolean;
  windowHours: number;
  allowOverride: boolean;
  userId: string;
}) {
  const { error } = await supabase.from("record_edit_settings").upsert(
    {
      school_id: input.schoolId,
      allow_edit: input.allowEdit,
      allow_cancel: input.allowCancel,
      edit_window_hours: input.windowHours,
      allow_admin_override: input.allowOverride,
      updated_by: input.userId,
    },
    { onConflict: "school_id" },
  );
  if (error) throw error;
}

const cancelledSelect =
  "id,student_id,cancel_reason,cancelled_at,cancelled_by,students(full_name,student_number,classes(name,grades(name)))";

export async function getCancelledRecords() {
  const [attendance, lateness, positives, violations, profiles] = await Promise.all([
    supabase
      .from("attendance")
      .select(
        `${cancelledSelect},attendance_date,status,absence_type,period_number,deduction_points`,
      )
      .eq("is_cancelled", true)
      .order("cancelled_at", { ascending: false }),
    supabase
      .from("lateness")
      .select(`${cancelledSelect},late_date,late_type,minutes_late,period_number,deduction_points`)
      .eq("is_cancelled", true)
      .order("cancelled_at", { ascending: false }),
    supabase
      .from("positive_behaviors")
      .select(`${cancelledSelect},occurred_on,category,points`)
      .eq("is_cancelled", true)
      .order("cancelled_at", { ascending: false }),
    supabase
      .from("behavior_violations")
      .select(`${cancelledSelect},occurred_at,category,severity,violation_degree,deduction_points`)
      .eq("is_cancelled", true)
      .order("cancelled_at", { ascending: false }),
    supabase.from("profiles").select("id,full_name"),
  ]);
  const error = [attendance, lateness, positives, violations, profiles].find((r) => r.error)?.error;
  if (error) throw error;
  const nameOf = (id: string | null) =>
    (profiles.data ?? []).find((p) => p.id === id)?.full_name ?? "—";
  const rows = [
    ...(attendance.data ?? []).map((r) => ({
      entity: "attendance" as RecordEntity,
      id: r.id,
      student: r.students?.full_name ?? "طالب",
      details: `${r.attendance_date} — ${r.status === "absent" ? "غياب" : r.status === "excused" ? "غياب بعذر" : "حضور"}`,
      reason: r.cancel_reason ?? "—",
      by: nameOf(r.cancelled_by),
      at: r.cancelled_at,
    })),
    ...(lateness.data ?? []).map((r) => ({
      entity: "lateness" as RecordEntity,
      id: r.id,
      student: r.students?.full_name ?? "طالب",
      details: `${r.late_date} — ${r.minutes_late} دقيقة`,
      reason: r.cancel_reason ?? "—",
      by: nameOf(r.cancelled_by),
      at: r.cancelled_at,
    })),
    ...(positives.data ?? []).map((r) => ({
      entity: "positive_behaviors" as RecordEntity,
      id: r.id,
      student: r.students?.full_name ?? "طالب",
      details: `${r.occurred_on} — ${r.category} (+${r.points})`,
      reason: r.cancel_reason ?? "—",
      by: nameOf(r.cancelled_by),
      at: r.cancelled_at,
    })),
    ...(violations.data ?? []).map((r) => ({
      entity: "behavior_violations" as RecordEntity,
      id: r.id,
      student: r.students?.full_name ?? "طالب",
      details: `${(r.occurred_at ?? "").slice(0, 10)} — ${r.category}`,
      reason: r.cancel_reason ?? "—",
      by: nameOf(r.cancelled_by),
      at: r.cancelled_at,
    })),
  ];
  return rows.sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
}

export async function getRecordHistory(entity: RecordEntity, id: string) {
  const { data, error } = await supabase
    .from("audit_logs")
    .select("id,action,details,created_at,profiles(full_name)")
    .eq("entity_type", entity)
    .eq("entity_id", id)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data;
}

export function canEditRecord(input: {
  ownerId: string | null;
  createdAt: string | null;
  userId: string | undefined;
  isAdmin: boolean;
  allowEdit: boolean;
  windowHours: number;
}) {
  if (input.isAdmin) return true;
  if (!input.allowEdit || !input.userId || input.ownerId !== input.userId) return false;
  if (!input.createdAt) return false;
  return Date.now() - new Date(input.createdAt).getTime() <= input.windowHours * 3600 * 1000;
}

export async function adminReplyCase(caseId: string, notes: string) {
  const { error } = await supabase.rpc("admin_reply_case", { _case_id: caseId, _notes: notes });
  if (error) throw error;
  await notifyReferrerOfCaseAction(caseId, "تم الرد على الإحالة ومتابعتها", notes);
}

export async function adminTransferCase(caseId: string, assigneeId: string, notes?: string) {
  const { error } = await supabase.rpc("admin_transfer_case", {
    _case_id: caseId,
    _assignee_id: assigneeId,
    ...(notes?.trim() ? { _notes: notes.trim() } : {}),
  });
  if (error) throw error;
  await notifyReferrerOfCaseAction(caseId, "تم تحويل الإحالة للجهة المختصة لمتابعتها", notes);
}

export async function adminDeleteCase(caseId: string, reason?: string) {
  const { error } = await supabase.rpc("admin_delete_case", {
    _case_id: caseId,
    ...(reason?.trim() ? { _reason: reason.trim() } : {}),
  });
  if (error) throw error;
}

export async function adminDeleteRecord(
  entity: RecordEntity | "student_permits" | "student_badges",
  id: string,
  reason?: string,
) {
  const { error } = await supabase.rpc("admin_delete_record", {
    _entity: entity,
    _id: id,
    ...(reason?.trim() ? { _reason: reason.trim() } : {}),
  });
  if (error) throw error;
}

export async function deleteOwnRecord(entity: "attendance" | "lateness", id: string) {
  const { error } = await supabase.rpc("delete_own_attendance_record", {
    _entity: entity,
    _id: id,
  });
  if (error) throw error;
}

/** نقاط كل طالب في فصل: الإيجابية (السلوك الإيجابي + الشارات) والسالبة (حسم المخالفات غير الملغاة، بما فيها المغلقة) */
export async function getClassStudentPoints(classId: string) {
  const [students, positives, badges, violations, settings] = await Promise.all([
    supabase.from("students").select("id").eq("class_id", classId).eq("status", "active"),
    supabase
      .from("positive_behaviors")
      .select("student_id,points,created_at")
      .eq("is_cancelled", false),
    supabase.from("student_badges").select("student_id,points_granted,status,created_at"),
    supabase
      .from("behavior_violations")
      .select("student_id,deduction_points,status,created_at")
      .eq("is_cancelled", false),
    supabase.from("motivation_settings").select("points_paused_at").limit(1).maybeSingle(),
  ]);
  const error = [students, positives, badges, violations, settings].find((r) => r.error)?.error;
  if (error) throw error;
  const ids = new Set((students.data ?? []).map((s) => s.id));
  const map = new Map<
    string,
    { positive: number; badge: number; deduction: number; closed: number; net: number }
  >();
  for (const id of ids) map.set(id, { positive: 0, badge: 0, deduction: 0, closed: 0, net: 0 });
  const pausedAt = settings.data?.points_paused_at;
  for (const p of positives.data ?? []) {
    if (!beforeMotivationPause(p.created_at, pausedAt)) continue;
    const row = map.get(p.student_id);
    if (row) row.positive += p.points ?? 0;
  }
  for (const b of badges.data ?? []) {
    if (b.status === "revoked" || !beforeMotivationPause(b.created_at, pausedAt)) continue;
    const row = map.get(b.student_id);
    if (row) row.badge += b.points_granted ?? 0;
  }
  for (const v of violations.data ?? []) {
    if (!beforeMotivationPause(v.created_at, pausedAt)) continue;
    const row = map.get(v.student_id);
    if (!row) continue;
    row.deduction += v.deduction_points ?? 0;
    if (v.status === "closed" || v.status === "resolved") row.closed += v.deduction_points ?? 0;
  }
  for (const row of map.values()) row.net = row.positive + row.badge - row.deduction;
  return map;
}

/** بداية احتساب النقاط: السجلات قبلها تبقى محفوظة لكنها لا تدخل في النجوم والتحفيز */
export function onOrAfter(date: string | null | undefined, from: string | null | undefined) {
  if (!from) return true;
  return Boolean(date) && String(date).slice(0, 10) >= from;
}
