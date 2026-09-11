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
  counselor: "المرشد الطلابي",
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
  const [students, attendance, lateness, violations, positives, cases, classes, school] =
    await Promise.all([
      supabase.from("students").select("id,full_name,student_number,class_id,status").eq("status", "active"),
      supabase.from("attendance").select("id,status,student_id,class_id").eq("attendance_date", today),
      supabase.from("lateness").select("id,minutes_late,student_id,class_id").eq("late_date", today),
      supabase.from("behavior_violations").select("id,severity,status,created_at,student_id").order("created_at", { ascending: false }).limit(30),
      supabase.from("positive_behaviors").select("id,points,awarded_at,student_id").order("awarded_at", { ascending: false }).limit(30),
      supabase.from("cases").select("id,title,status,priority,student_id,created_at").order("created_at", { ascending: false }).limit(30),
      supabase.from("classes").select("id,name,grade_id,grades(name)").order("name"),
      supabase.from("schools").select("*").limit(1).single(),
    ]);
  const firstError = [students, attendance, lateness, violations, positives, cases, classes, school].find((result) => result.error)?.error;
  if (firstError) throw firstError;
  return {
    students: students.data ?? [], attendance: attendance.data ?? [], lateness: lateness.data ?? [],
    violations: violations.data ?? [], positives: positives.data ?? [], cases: cases.data ?? [],
    classes: classes.data ?? [], school: school.data,
  };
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

export async function addViolation(input: { studentId: string; category: string; description: string; severity: Severity; userId: string }) {
  const { error } = await supabase.from("behavior_violations").insert({ student_id: input.studentId, category: input.category, description: input.description, severity: input.severity, reported_by: input.userId });
  if (error) throw error;
}

export async function addPositive(input: { studentId: string; category: string; description: string; points: number; userId: string }) {
  const { error } = await supabase.from("positive_behaviors").insert({ student_id: input.studentId, category: input.category, description: input.description, points: input.points, awarded_by: input.userId });
  if (error) throw error;
}

export async function addCase(input: { studentId: string; title: string; description: string; priority: Severity; userId: string }) {
  const { data, error } = await supabase.from("cases").insert({ student_id: input.studentId, title: input.title, description: input.description, priority: input.priority, referred_by: input.userId }).select("id").single();
  if (error) throw error;
  await supabase.from("case_actions").insert({ case_id: data.id, actor_id: input.userId, action_type: "created", to_status: "new", notes: "تم فتح الحالة" });
}
