import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetch-all";
import type { Database } from "@/integrations/supabase/types";

export type AppRole = Database["public"]["Enums"]["app_role"];
export type AttendanceStatus = Database["public"]["Enums"]["attendance_status"];
export type Severity = Database["public"]["Enums"]["severity_level"];
export type CaseStatus = Database["public"]["Enums"]["case_status"];

export const roleLabels: Record<AppRole, string> = {
  main_admin: "المدير العام",
  principal: "مدير المدرسة",
  vice_principal: "وكيل المدرسة",
  counselor: "الموجه الطلابي",
  teacher: "معلم",
  administrative_staff: "إداري",
  activity_leader: "رائد نشاط",
  student: "طالب",
};

const gradeLevelWords = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس"];

/** رقم ترتيب الصف: ابتدائي 1-6، متوسط 101-103، ثانوي 201-203 */
export function gradeOrderOf(name?: string | null): number {
  if (!name) return 999;
  const stage = /متوسط/.test(name) ? 100 : /ثانوي|ثانوية/.test(name) ? 200 : 0;
  const idx = gradeLevelWords.findIndex((w) => name.includes(w));
  return stage + (idx >= 0 ? idx + 1 : 99);
}

/** يرتب عناصر حسب ترتيب الصف: الأول ثم الثاني حتى السادس */
export function sortGradeNames<T>(items: T[], nameOf: (item: T) => string | null | undefined): T[] {
  return [...items].sort((a, b) => gradeOrderOf(nameOf(a)) - gradeOrderOf(nameOf(b)));
}

export const severityLabels: Record<Severity, string> = {
  low: "منخفضة",
  medium: "متوسطة",
  high: "عالية",
  critical: "حرجة",
};

export async function getCurrentProfile() {
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) return null;
  const [{ data: profile, error: profileError }, { data: roles, error: rolesError }] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", authData.user.id).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", authData.user.id),
    ]);
  if (profileError || rolesError) throw profileError ?? rolesError;
  return { user: authData.user, profile, roles: (roles ?? []).map((item) => item.role) };
}

/** هوية المستخدم الحالية: نستخدم القيمة الجاهزة، وإن لم تتوفر نقرأها من الجلسة مباشرة */
export async function resolveCurrentUserId(fallback?: string | undefined) {
  if (fallback) return fallback;
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

/** بيانات إطار المنصة فقط؛ لا تحمل سجل المدرسة عند فتح قسم مستقل. */
export async function getSchoolShellData() {
  const [school, classes] = await Promise.all([
    supabase.from("schools").select("*").limit(1).single(),
    supabase.from("classes").select("id,name,grade_id,grades(name)").order("name"),
  ]);
  if (school.error || classes.error) throw school.error ?? classes.error;
  return {
    school: school.data,
    classes: sortGradeNames(classes.data ?? [], (c) => c.grades?.name),
  };
}

export async function getDashboardData() {
  const today = new Date().toISOString().slice(0, 10);
  const attendanceQuery = fetchAllRows((from, to) =>
    supabase
      .from("attendance")
      .select(
        "id,status,student_id,class_id,attendance_date,recorded_by,absence_type,period_number",
      )
      .eq("is_cancelled", false)
      .range(from, to),
  );
  const latenessQuery = fetchAllRows((from, to) =>
    supabase
      .from("lateness")
      .select("id,minutes_late,student_id,class_id,late_date,recorded_by")
      .eq("is_cancelled", false)
      .range(from, to),
  );
  const studentsQuery = fetchAllRows((from, to) =>
    supabase
      .from("students")
      .select("id,full_name,student_number,class_id,status")
      .eq("status", "active")
      .range(from, to),
  );
  const violationsQuery = fetchAllRows((from, to) =>
    supabase
      .from("behavior_violations")
      .select("id,severity,status,created_at,occurred_at,student_id,reported_by")
      .eq("is_cancelled", false)
      .order("created_at", { ascending: false })
      .range(from, to),
  );
  const positivesQuery = fetchAllRows((from, to) =>
    supabase
      .from("positive_behaviors")
      .select("id,points,awarded_at,student_id,awarded_by")
      .eq("is_cancelled", false)
      .order("awarded_at", { ascending: false })
      .range(from, to),
  );
  const casesQuery = fetchAllRows((from, to) =>
    supabase
      .from("cases")
      .select(
        "id,title,status,priority,student_id,created_at,assigned_to,referred_by,referral_reason,problem_details,referrer_action,case_type,occurred_at,due_at,resolved_at,final_action",
      )
      .order("created_at", { ascending: false })
      .range(from, to),
  );
  const [
    students,
    attendance,
    lateness,
    violations,
    positives,
    cases,
    classes,
    school,
    profiles,
    adminRoles,
    holidays,
  ] = await Promise.all([
    studentsQuery,
    attendanceQuery,
    latenessQuery,
    violationsQuery,
    positivesQuery,
    casesQuery,
    supabase.from("classes").select("id,name,grade_id,grades(name)").order("name"),
    supabase.from("schools").select("*").limit(1).single(),
    supabase.from("profiles").select("id,full_name"),
    (
      supabase.rpc as unknown as (fn: string) => {
        data: { user_id: string }[] | null;
        error: unknown;
      }
    )("get_leadership_user_ids"),
    supabase.from("school_holidays").select("holiday_date"),
  ]);
  const firstError = [
    students,
    attendance,
    lateness,
    violations,
    positives,
    cases,
    classes,
    school,
    profiles,
    adminRoles,
    holidays,
  ].find((result) => result.error)?.error;
  if (firstError) throw firstError;
  const holidayDates = new Set((holidays.data ?? []).map((holiday) => holiday.holiday_date));
  return {
    students: students.data ?? [],
    attendance: (attendance.data ?? []).filter((row) => !holidayDates.has(row.attendance_date)),
    lateness: (lateness.data ?? []).filter((row) => !holidayDates.has(row.late_date)),
    violations: (violations.data ?? []).filter(
      (row) => !holidayDates.has(row.occurred_at.slice(0, 10)),
    ),
    positives: (positives.data ?? []).filter(
      (row) => !holidayDates.has(row.awarded_at.slice(0, 10)),
    ),
    cases: cases.data ?? [],
    classes: sortGradeNames(classes.data ?? [], (c) => c.grades?.name),
    school: school.data,
    profiles: profiles.data ?? [],
    adminIds: new Set((adminRoles.data ?? []).map((r) => r.user_id)),
  };
}

export async function getGuardianCommunications() {
  const [links, notifications, settings] = await Promise.all([
    supabase
      .from("student_parents")
      .select(
        "student_id,relationship,is_primary,can_receive_messages,parents(id,full_name,phone,whatsapp_phone,preferred_channel)",
      ),
    supabase
      .from("notifications")
      .select("id,student_id,parent_id,channel,title,body,status,sent_at,created_at")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("communication_settings")
      .select("sms_enabled,whatsapp_enabled,sender_name,otp_enabled")
      .limit(1)
      .maybeSingle(),
  ]);
  const error = [links, notifications, settings].find((result) => result.error)?.error;
  if (error) throw error;
  return {
    links: links.data ?? [],
    notifications: notifications.data ?? [],
    settings: settings.data,
  };
}

export async function getAuditLogs() {
  const { data, error } = await fetchAllRows((from, to) =>
    supabase
      .from("audit_logs")
      .select("id,actor_id,action,entity_type,entity_id,details,created_at,profiles(full_name)")
      .order("created_at", { ascending: false })
      .range(from, to),
  );
  if (error) throw error;
  return data;
}

export async function getCaseActions(caseId: string) {
  const { data, error } = await supabase
    .from("case_actions")
    .select(
      "id,actor_id,action_type,from_status,to_status,notes,guidance_action,guardian_contact,treatment_plan,is_final,approved_at,created_at,profiles!case_actions_actor_id_fkey(full_name)",
    )
    .eq("case_id", caseId)
    .order("created_at");
  if (error) throw error;
  return data;
}

export async function updateCaseStatus(input: {
  caseId: string;
  fromStatus: CaseStatus;
  toStatus: CaseStatus;
  notes: string;
  userId: string;
}) {
  const { error } = await supabase
    .from("cases")
    .update({
      status: input.toStatus,
      resolved_at: ["resolved", "closed"].includes(input.toStatus)
        ? new Date().toISOString()
        : null,
    })
    .eq("id", input.caseId);
  if (error) throw error;
  const { error: actionError } = await supabase
    .from("case_actions")
    .insert({
      case_id: input.caseId,
      actor_id: input.userId,
      action_type: "status_changed",
      from_status: input.fromStatus,
      to_status: input.toStatus,
      notes: input.notes || null,
    });
  if (actionError) throw actionError;
}

export async function saveSchoolSettings(input: {
  schoolId: string;
  name: string;
  academicYear: string;
  primaryColor?: string;
  principalName?: string;
  occasionEnabled?: boolean;
  occasionTitle?: string;
  occasionMessage?: string;
  occasionStartsAt?: string | null;
  occasionEndsAt?: string | null;
}) {
  const { error } = await supabase
    .from("schools")
    .update({
      name: input.name.trim(),
      academic_year_label: input.academicYear.trim(),
      ...(input.primaryColor ? { primary_color: input.primaryColor } : {}),
      ...(input.principalName === undefined
        ? {}
        : { principal_name: input.principalName.trim() || null }),
      ...(input.occasionEnabled === undefined
        ? {}
        : {
            occasion_enabled: input.occasionEnabled,
            occasion_title: input.occasionTitle?.trim() || null,
            occasion_message: input.occasionMessage?.trim() || null,
            occasion_starts_at: input.occasionStartsAt ?? null,
            occasion_ends_at: input.occasionEndsAt ?? null,
          }),
    })
    .eq("id", input.schoolId);
  if (error) throw error;
}

const logoMimeTypes = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/svg+xml",
  "image/avif",
  "image/bmp",
]);

export async function getSchoolLogoUrl(path?: string | null) {
  if (!path) return null;
  const { data, error } = await supabase.storage
    .from("school-branding")
    .createSignedUrl(path, 60 * 60);
  if (error) throw error;
  return data.signedUrl;
}

export async function uploadSchoolLogo(input: {
  schoolId: string;
  file: File;
  previousPath?: string | null;
}) {
  if (!logoMimeTypes.has(input.file.type)) throw new Error("صيغة الصورة غير مدعومة");
  if (input.file.size > 5 * 1024 * 1024) throw new Error("حجم الشعار يجب ألا يتجاوز 5 ميجابايت");

  const extension = input.file.name.split(".").pop()?.toLowerCase() || "png";
  const path = `${input.schoolId}/logo-${Date.now()}.${extension}`;
  const { error: uploadError } = await supabase.storage
    .from("school-branding")
    .upload(path, input.file, {
      contentType: input.file.type,
      upsert: false,
    });
  if (uploadError) throw uploadError;

  const { error: updateError } = await supabase
    .from("schools")
    .update({ logo_path: path })
    .eq("id", input.schoolId);
  if (updateError) {
    await supabase.storage.from("school-branding").remove([path]);
    throw updateError;
  }
  if (input.previousPath)
    await supabase.storage.from("school-branding").remove([input.previousPath]);
  return path;
}

export async function removeSchoolLogo(input: { schoolId: string; path: string }) {
  const { error } = await supabase
    .from("schools")
    .update({ logo_path: null })
    .eq("id", input.schoolId);
  if (error) throw error;
  const { error: storageError } = await supabase.storage
    .from("school-branding")
    .remove([input.path]);
  if (storageError) throw storageError;
}

export async function uploadOccasionImage(input: {
  schoolId: string;
  file: File;
  previousPath?: string | null;
}) {
  if (!logoMimeTypes.has(input.file.type)) throw new Error("صيغة الصورة غير مدعومة");
  if (input.file.size > 5 * 1024 * 1024)
    throw new Error("حجم صورة المناسبة يجب ألا يتجاوز 5 ميجابايت");

  const extension = input.file.name.split(".").pop()?.toLowerCase() || "png";
  const path = `${input.schoolId}/occasion-${Date.now()}.${extension}`;
  const { error: uploadError } = await supabase.storage
    .from("school-branding")
    .upload(path, input.file, {
      contentType: input.file.type,
      upsert: false,
    });
  if (uploadError) throw uploadError;

  const { error: updateError } = await supabase
    .from("schools")
    .update({ occasion_image_path: path })
    .eq("id", input.schoolId);
  if (updateError) {
    await supabase.storage.from("school-branding").remove([path]);
    throw updateError;
  }
  if (input.previousPath)
    await supabase.storage.from("school-branding").remove([input.previousPath]);
  return path;
}

export async function removeOccasionImage(input: { schoolId: string; path: string }) {
  const { error } = await supabase
    .from("schools")
    .update({ occasion_image_path: null })
    .eq("id", input.schoolId);
  if (error) throw error;
  const { error: storageError } = await supabase.storage
    .from("school-branding")
    .remove([input.path]);
  if (storageError) throw storageError;
}

export async function importStudents(
  rows: { student_number: string; full_name: string; class_id: string; school_id: string }[],
) {
  const { error } = await supabase.from("students").insert(rows);
  if (error) throw error;
}

export async function getStudentsForClass(classId?: string) {
  let query = supabase
    .from("students")
    .select("id,full_name,student_number,class_id")
    .eq("status", "active")
    .order("full_name");
  if (classId) query = query.eq("class_id", classId);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export type AttendanceInput = {
  studentId: string;
  classId: string;
  status: AttendanceStatus;
  reason?: string;
  userId: string;
  date?: string;
  absenceType?: "full_day" | "period";
  periodNumber?: number | null;
  deduction?: number;
  attachmentPath?: string | null;
  editReason?: string | null;
};

export async function saveAttendance(input: AttendanceInput) {
  if ((input.absenceType ?? "full_day") === "full_day") {
    const day = input.date ?? new Date().toLocaleDateString("en-CA");
    const { data: dup, error: dupError } = await supabase
      .from("attendance")
      .select("id")
      .eq("student_id", input.studentId)
      .eq("attendance_date", day)
      .eq("absence_type", "full_day")
      .eq("is_cancelled", false)
      .neq("status", "present")
      .limit(1);
    if (dupError) throw dupError;
    if ((dup ?? []).length)
      throw new Error("تم تسجيل غيابه مسبقاً في هذا التاريخ (يمكن حذفه من صفحة الغياب)");
  }
  const row = {
    student_id: input.studentId,
    class_id: input.classId,
    status: input.status,
    reason: input.reason || null,
    recorded_by: input.userId,
    absence_type: input.absenceType ?? "full_day",
    period_number: input.absenceType === "period" ? (input.periodNumber ?? null) : null,
    deduction_points: input.deduction ?? 0,
    attachment_path: input.attachmentPath ?? null,
    ...(input.date ? { attendance_date: input.date } : {}),
  };
  const { error } = await supabase.from("attendance").insert(row);
  if (error) throw error;
}

export async function listClassAttendanceObservations() {
  const { data, error } = await fetchAllRows((from, to) =>
    supabase
      .from("class_attendance_observations")
      .select(
        "id,class_id,attendance_date,recorded_by,recorded_at,recorder:profiles!class_attendance_observations_recorded_by_fkey(full_name)",
      )
      .order("attendance_date", { ascending: false })
      .range(from, to),
  );
  if (error) throw error;
  return data;
}

export type ClassAttendanceObservation = Awaited<
  ReturnType<typeof listClassAttendanceObservations>
>[number];

export async function markClassAttendanceObserved(input: {
  classId: string;
  date: string;
  userId: string;
}) {
  const { error } = await supabase.from("class_attendance_observations").upsert(
    {
      class_id: input.classId,
      attendance_date: input.date,
      recorded_by: input.userId,
    },
    { onConflict: "class_id,attendance_date", ignoreDuplicates: true },
  );
  if (error) throw error;
}

export type LatenessInput = {
  studentId: string;
  classId: string;
  minutes: number;
  reason?: string;
  userId: string;
  date?: string;
  lateType?: "morning" | "class";
  periodNumber?: number | null;
  excused?: boolean;
  deduction?: number;
  attachmentPath?: string | null;
  editReason?: string | null;
};

export async function saveLateness(input: LatenessInput) {
  const { error } = await supabase.from("lateness").insert({
    student_id: input.studentId,
    class_id: input.classId,
    minutes_late: input.minutes,
    reason: input.reason || null,
    recorded_by: input.userId,
    late_type: input.lateType ?? "morning",
    period_number: input.lateType === "class" ? (input.periodNumber ?? null) : null,
    excused: input.excused ?? false,
    deduction_points: input.deduction ?? 0,
    attachment_path: input.attachmentPath ?? null,
    ...(input.date ? { late_date: input.date } : {}),
  });
  if (error) throw error;
}

const attendanceSelect =
  "id,student_id,class_id,attendance_date,status,absence_type,period_number,deduction_points,reason,attachment_path,recorded_by,updated_by,updated_at,recorded_at,is_cancelled,cancel_reason,cancelled_at,cancelled_by,edit_reason,recorder:profiles!attendance_recorded_by_fkey(full_name),students(full_name,student_number,class_id,classes(name,grades(name)))";
const latenessSelect =
  "id,student_id,class_id,late_date,minutes_late,late_type,period_number,excused,deduction_points,reason,attachment_path,recorded_by,updated_by,updated_at,created_at,is_cancelled,cancel_reason,cancelled_at,cancelled_by,edit_reason,recorder:profiles!lateness_recorded_by_fkey(full_name),students(full_name,student_number,class_id,classes(name,grades(name)))";

export async function listAttendanceRecords() {
  const { data } = await fetchAllRows((from, to) =>
    supabase
      .from("attendance")
      .select(attendanceSelect)
      .order("attendance_date", { ascending: false })
      .order("id")
      .range(from, to),
  );
  return data;
}

export async function listLatenessRecords() {
  const { data } = await fetchAllRows((from, to) =>
    supabase
      .from("lateness")
      .select(latenessSelect)
      .order("late_date", { ascending: false })
      .order("id")
      .range(from, to),
  );
  return data;
}

export type AttendanceRecord = Awaited<ReturnType<typeof listAttendanceRecords>>[number];
export type LatenessRecord = Awaited<ReturnType<typeof listLatenessRecords>>[number];

export async function findDuplicateLateness(input: {
  studentId: string;
  date: string;
  lateType: "morning" | "class";
  periodNumber: number | null;
  ignoreId?: string;
}) {
  let query = supabase
    .from("lateness")
    .select("id")
    .eq("student_id", input.studentId)
    .eq("late_date", input.date)
    .eq("late_type", input.lateType);
  query = input.lateType === "class" ? query.eq("period_number", input.periodNumber ?? 0) : query;
  if (input.ignoreId) query = query.neq("id", input.ignoreId);
  const { data, error } = await query.limit(1);
  if (error) throw error;
  return (data ?? []).length > 0;
}

export async function updateAttendanceRecord(id: string, input: AttendanceInput) {
  const { error } = await supabase
    .from("attendance")
    .update({
      student_id: input.studentId,
      class_id: input.classId,
      status: input.status,
      absence_type: input.absenceType ?? "full_day",
      period_number: input.absenceType === "period" ? (input.periodNumber ?? null) : null,
      deduction_points: input.deduction ?? 0,
      reason: input.reason || null,
      attachment_path: input.attachmentPath ?? null,
      updated_by: input.userId,
      updated_at: new Date().toISOString(),
      edit_reason: input.editReason?.trim() || null,
      ...(input.date ? { attendance_date: input.date } : {}),
    })
    .eq("id", id);
  if (error) throw error;
}

export async function updateLatenessRecord(id: string, input: LatenessInput) {
  const { error } = await supabase
    .from("lateness")
    .update({
      student_id: input.studentId,
      class_id: input.classId,
      minutes_late: input.minutes,
      late_type: input.lateType ?? "morning",
      period_number: input.lateType === "class" ? (input.periodNumber ?? null) : null,
      excused: input.excused ?? false,
      deduction_points: input.deduction ?? 0,
      reason: input.reason || null,
      attachment_path: input.attachmentPath ?? null,
      updated_by: input.userId,
      updated_at: new Date().toISOString(),
      edit_reason: input.editReason?.trim() || null,
      ...(input.date ? { late_date: input.date } : {}),
    })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteAttendanceRecord(id: string) {
  const { error } = await supabase.from("attendance").delete().eq("id", id);
  if (error) throw error;
}

export async function deleteLatenessRecord(id: string) {
  const { error } = await supabase.from("lateness").delete().eq("id", id);
  if (error) throw error;
}

export async function uploadExcuseFile(file: File, userId: string) {
  if (file.size > 10 * 1024 * 1024) throw new Error("حجم الملف يجب أن يكون أقل من 10 ميجابايت");
  const safeName = file.name.replace(/[^\w.\-\u0600-\u06FF]/g, "_");
  const path = `${userId}/excuses/${Date.now()}-${safeName}`;
  const { error } = await supabase.storage.from("school-attachments").upload(path, file);
  if (error) throw error;
  return path;
}

export async function getExcuseUrl(path: string) {
  const { data, error } = await supabase.storage
    .from("school-attachments")
    .createSignedUrl(path, 60 * 10);
  if (error) throw error;
  return data.signedUrl;
}

export const violationSystems = ["داخل المدرسة", "التعليم الإلكتروني"] as const;
export const violationDegreeLabels: Record<number, string> = {
  1: "الدرجة الأولى",
  2: "الدرجة الثانية",
  3: "الدرجة الثالثة",
  4: "الدرجة الرابعة",
  5: "الدرجة الخامسة",
  6: "مخالفات تجاه الهيئة التعليمية والإدارية (الأولى)",
  7: "مخالفات تجاه الهيئة التعليمية والإدارية (الثانية)",
};
export const violationDegrees = [1, 2, 3, 4, 5, 6, 7];
export const occurrenceLabels: Record<number, string> = {
  1: "الإجراء الأول - أول مرة",
  2: "الإجراء الثاني - ثاني مرة",
  3: "الإجراء الثالث - ثالث مرة",
  4: "الإجراء الرابع - رابع مرة",
};

export type ViolationInput = {
  studentId: string;
  category: string;
  description: string;
  severity: Severity;
  userId: string;
  behaviorTypeId?: string | undefined;
  degree?: number | null | undefined;
  guideCategory?: string | null | undefined;
  deduction?: number | null | undefined;
  system?: string | null | undefined;
  occurrence?: number | null | undefined;
  periodNumber?: number | null | undefined;
  occurredAt?: string | undefined;
  /** false = تبقى محفوظة لدى المعلم فقط ولا تظهر للوكيل */ sentToVice?: boolean | undefined;
};

function violationRow(input: ViolationInput) {
  return {
    sent_to_vice: input.sentToVice ?? true,
    student_id: input.studentId,
    category: input.category,
    description: input.description,
    severity: input.severity,
    reported_by: input.userId,
    behavior_type_id: input.behaviorTypeId ?? null,
    violation_degree: input.degree ?? null,
    guide_category: input.guideCategory ?? null,
    deduction_points: input.deduction ?? null,
    violation_system: input.system ?? null,
    occurrence: input.occurrence ?? null,
    period_number: input.periodNumber ?? null,
    ...(input.occurredAt ? { occurred_at: new Date(input.occurredAt).toISOString() } : {}),
  };
}

/** يرسل إشعارًا فوريًا لجميع القيادة (المدير والوكلاء) */
export async function notifyLeadership(input: {
  title: string;
  body: string;
  studentId?: string | null;
  senderId?: string | null;
}) {
  try {
    const { data } = await (
      supabase.rpc as unknown as (fn: string) => Promise<{ data: { user_id: string }[] | null }>
    )("get_leadership_user_ids");
    const ids = [...new Set((data ?? []).map((r) => r.user_id))].filter(
      (id) => id && id !== input.senderId,
    );
    if (!ids.length) return;
    await supabase.from("notifications").insert(
      ids.map((id) => ({
        recipient_id: id,
        student_id: input.studentId ?? null,
        channel: "in_app" as const,
        title: input.title,
        body: input.body,
        status: "sent" as const,
        sent_by: input.senderId ?? null,
        sent_at: new Date().toISOString(),
      })),
    );
  } catch {
    /* الإشعار لا يمنع حفظ السجل */
  }
}

/** أسماء الطلاب حسب المعرّف لاستخدامها في نص الإشعار */
async function studentNames(ids: string[]) {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map<string, string>();
  const { data } = await supabase.from("students").select("id,full_name").in("id", unique);
  return new Map((data ?? []).map((s) => [s.id, s.full_name]));
}

export async function addViolation(input: ViolationInput) {
  const { error } = await supabase.from("behavior_violations").insert(violationRow(input) as never);
  if (error) throw error;
  if (input.sentToVice ?? true) await notifyViolationsAdded([input]);
}

export async function addViolations(items: ViolationInput[]) {
  if (!items.length) return;
  const { error } = await supabase
    .from("behavior_violations")
    .insert(items.map((it) => violationRow(it) as never));
  if (error) throw error;
  const sent = items.filter((it) => it.sentToVice ?? true);
  if (sent.length) await notifyViolationsAdded(sent);
}

/** إشعار القيادة عند تسجيل مخالفة جديدة */
async function notifyViolationsAdded(items: ViolationInput[]) {
  const names = await studentNames(items.map((i) => i.studentId));
  const first = items[0];
  if (!first) return;
  const body =
    items.length === 1
      ? `الطالب: ${names.get(first.studentId) ?? "طالب"} — المخالفة: ${first.category}${first.description ? ` — ${first.description}` : ""}`
      : `تم تسجيل ${items.length} مخالفات: ${items.map((i) => `${names.get(i.studentId) ?? "طالب"} (${i.category})`).join("، ")}`;
  await notifyLeadership({
    title: "مخالفة جديدة مسجّلة",
    body,
    studentId: items.length === 1 ? first.studentId : null,
    senderId: first.userId,
  });
}

export async function addPositive(input: {
  studentId: string;
  category: string;
  description: string;
  points: number;
  userId: string;
}) {
  const points = Math.min(5, Math.max(1, Math.round(input.points)));
  const { error } = await supabase
    .from("positive_behaviors")
    .insert({
      student_id: input.studentId,
      category: input.category,
      description: input.description,
      points,
      awarded_by: input.userId,
    });
  if (error) throw error;
}

export async function addCase(input: {
  studentId: string;
  title: string;
  description: string;
  priority: Severity;
  userId: string;
  reason?: string;
  referrerAction?: string;
  caseType?: string;
  occurredAt?: string;
}) {
  const { data, error } = await supabase
    .from("cases")
    .insert({
      student_id: input.studentId,
      title: input.title,
      description: input.description,
      problem_details: input.description,
      priority: input.priority,
      referred_by: input.userId,
      referral_reason: input.reason ?? input.title,
      referrer_action: input.referrerAction ?? null,
      case_type: input.caseType ?? "other",
      occurred_at: input.occurredAt ?? new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}
