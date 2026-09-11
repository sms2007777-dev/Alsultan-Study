import { supabase } from "@/integrations/supabase/client";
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
  student: "طالب",
};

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
      supabase.from("profiles").select("*").eq("id", authData.user.id).single(),
      supabase.from("user_roles").select("role").eq("user_id", authData.user.id),
    ]);
  if (profileError || rolesError) throw profileError ?? rolesError;
  return { user: authData.user, profile, roles: roles.map((item) => item.role) };
}

export async function getDashboardData() {
  const today = new Date().toISOString().slice(0, 10);
  const weekStart = new Date(); weekStart.setDate(weekStart.getDate() - 7);
  const [students, attendance, lateness, violations, positives, cases, classes, school, profiles] =
    await Promise.all([
      supabase.from("students").select("id,full_name,student_number,class_id,status").eq("status", "active"),
      supabase.from("attendance").select("id,status,student_id,class_id,attendance_date,recorded_by").gte("attendance_date", weekStart.toISOString().slice(0, 10)),
      supabase.from("lateness").select("id,minutes_late,student_id,class_id,late_date,recorded_by").gte("late_date", weekStart.toISOString().slice(0, 10)),
      supabase.from("behavior_violations").select("id,severity,status,created_at,student_id,reported_by").order("created_at", { ascending: false }).limit(300),
      supabase.from("positive_behaviors").select("id,points,awarded_at,student_id,awarded_by").order("awarded_at", { ascending: false }).limit(300),
      supabase.from("cases").select("id,title,status,priority,student_id,created_at,assigned_to,referred_by,referral_reason,problem_details,referrer_action").order("created_at", { ascending: false }).limit(30),
      supabase.from("classes").select("id,name,grade_id,grades(name)").order("name"),
      supabase.from("schools").select("*").limit(1).single(),
      supabase.from("profiles").select("id,full_name"),
    ]);
  const firstError = [students, attendance, lateness, violations, positives, cases, classes, school, profiles].find((result) => result.error)?.error;
  if (firstError) throw firstError;
  return {
    students: students.data ?? [], attendance: attendance.data ?? [], lateness: lateness.data ?? [],
    violations: violations.data ?? [], positives: positives.data ?? [], cases: cases.data ?? [],
    classes: classes.data ?? [], school: school.data, profiles: profiles.data ?? [],
  };
}

export async function getGuardianCommunications() {
  const [links, notifications, settings] = await Promise.all([
    supabase.from("student_parents").select("student_id,relationship,is_primary,can_receive_messages,parents(id,full_name,phone,whatsapp_phone,preferred_channel)"),
    supabase.from("notifications").select("id,student_id,parent_id,channel,title,body,status,sent_at,created_at").order("created_at", { ascending: false }).limit(50),
    supabase.from("communication_settings").select("sms_enabled,whatsapp_enabled,sender_name,otp_enabled").limit(1).maybeSingle(),
  ]);
  const error = [links, notifications, settings].find((result) => result.error)?.error;
  if (error) throw error;
  return { links: links.data ?? [], notifications: notifications.data ?? [], settings: settings.data };
}

export async function getAuditLogs() {
  const { data, error } = await supabase.from("audit_logs").select("id,actor_id,action,entity_type,entity_id,details,created_at,profiles(full_name)").order("created_at", { ascending: false }).limit(100);
  if (error) throw error;
  return data;
}

export async function getCaseActions(caseId: string) {
  const { data, error } = await supabase.from("case_actions").select("id,action_type,from_status,to_status,notes,created_at,profiles!case_actions_actor_id_fkey(full_name)").eq("case_id", caseId).order("created_at");
  if (error) throw error;
  return data;
}

export async function updateCaseStatus(input: { caseId: string; fromStatus: CaseStatus; toStatus: CaseStatus; notes: string; userId: string }) {
  const { error } = await supabase.from("cases").update({ status: input.toStatus, resolved_at: ["resolved", "closed"].includes(input.toStatus) ? new Date().toISOString() : null }).eq("id", input.caseId);
  if (error) throw error;
  const { error: actionError } = await supabase.from("case_actions").insert({ case_id: input.caseId, actor_id: input.userId, action_type: "status_changed", from_status: input.fromStatus, to_status: input.toStatus, notes: input.notes || null });
  if (actionError) throw actionError;
}

export async function saveSchoolSettings(input: { schoolId: string; name: string; academicYear: string; primaryColor?: string }) {
  const { error } = await supabase.from("schools").update({ name: input.name.trim(), academic_year_label: input.academicYear.trim(), ...(input.primaryColor ? { primary_color: input.primaryColor } : {}) }).eq("id", input.schoolId);
  if (error) throw error;
}

export async function importStudents(rows: { student_number: string; full_name: string; class_id: string; school_id: string }[]) {
  const { error } = await supabase.from("students").insert(rows);
  if (error) throw error;
}

export async function getStudentsForClass(classId?: string) {
  let query = supabase.from("students").select("id,full_name,student_number,class_id").eq("status", "active").order("full_name");
  if (classId) query = query.eq("class_id", classId);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export async function saveAttendance(input: {
  studentId: string; classId: string; status: AttendanceStatus; reason?: string; userId: string;
}) {
  const { error } = await supabase.from("attendance").upsert({
    student_id: input.studentId, class_id: input.classId, status: input.status,
    reason: input.reason || null, recorded_by: input.userId,
  }, { onConflict: "student_id,attendance_date" });
  if (error) throw error;
}

export async function saveLateness(input: { studentId: string; classId: string; minutes: number; reason?: string; userId: string }) {
  const { error } = await supabase.from("lateness").insert({
    student_id: input.studentId, class_id: input.classId, minutes_late: input.minutes,
    reason: input.reason || null, recorded_by: input.userId,
  });
  if (error) throw error;
}

export async function addViolation(input: { studentId: string; category: string; description: string; severity: Severity; userId: string; behaviorTypeId?: string; degree?: number | null; guideCategory?: string | null; deduction?: number | null }) {
  const { error } = await supabase.from("behavior_violations").insert({ student_id: input.studentId, category: input.category, description: input.description, severity: input.severity, reported_by: input.userId, behavior_type_id: input.behaviorTypeId ?? null, violation_degree: input.degree ?? null, guide_category: input.guideCategory ?? null, deduction_points: input.deduction ?? null });
  if (error) throw error;
}

export async function addPositive(input: { studentId: string; category: string; description: string; points: number; userId: string }) {
  const { error } = await supabase.from("positive_behaviors").insert({ student_id: input.studentId, category: input.category, description: input.description, points: input.points, awarded_by: input.userId });
  if (error) throw error;
}

export async function addCase(input: { studentId: string; title: string; description: string; priority: Severity; userId: string; assignedTo?: string; reason?: string; referrerAction?: string }) {
  const { data, error } = await supabase.from("cases").insert({ student_id: input.studentId, title: input.title, description: input.description, problem_details: input.description, priority: input.priority, referred_by: input.userId, assigned_to: input.assignedTo ?? null, referral_reason: input.reason ?? input.title, referrer_action: input.referrerAction ?? null, status: input.assignedTo ? "referred" : "new" }).select("id").single();
  if (error) throw error;
  await supabase.from("case_actions").insert({ case_id: data.id, actor_id: input.userId, action_type: "created", to_status: "new", notes: "تم فتح الحالة" });
  if (input.assignedTo) {
    await supabase.from("notifications").insert({ recipient_id: input.assignedTo, student_id: input.studentId, channel: "in_app", title: "إحالة جديدة بانتظارك", body: `${input.title} — يرجى تأكيد الاستلام`, status: "sent", sent_by: input.userId, sent_at: new Date().toISOString() });
  }
}
