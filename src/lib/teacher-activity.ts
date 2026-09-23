import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetch-all";

export type TeacherMonthly = { month: string; attendance: number; lateness: number; permits: number; positives: number; participation: number; violations: number; cases: number; total: number };

export type TeacherActivityRow = {
  id: string;
  name: string;
  role: string;
  attendance: number;
  lateness: number;
  permits: number;
  positives: number;
  participation: number;
  positivePoints: number;
  violations: number;
  cases: number;
  casesDone: number;
  total: number;
  share: number;
  lastActivity: string | null;
  monthly: TeacherMonthly[];
};

export const staffRoleLabels: Record<string, string> = {
  main_admin: "المدير الرئيسي",
  principal: "مدير المدرسة",
  vice_principal: "وكيل",
  counselor: "موجه طلابي",
  teacher: "معلم",
  administrative_staff: "إداري",
  activity_leader: "رائد نشاط",
};

function monthKey(value: string | null | undefined) {
  return value ? String(value).slice(0, 7) : "";
}

export async function getTeacherActivityData() {
  const attendanceQuery = fetchAllRows((from, to) => supabase.from("attendance").select("id,recorded_by,attendance_date").eq("is_cancelled", false).range(from, to));
  const latenessQuery = fetchAllRows((from, to) => supabase.from("lateness").select("id,recorded_by,late_date").eq("is_cancelled", false).range(from, to));
  const permitsQuery = fetchAllRows((from, to) => supabase.from("student_permits").select("id,recorded_by,entry_date").eq("is_cancelled", false).range(from, to));
  const positivesQuery = fetchAllRows((from, to) => supabase.from("positive_behaviors").select("id,awarded_by,points,occurred_on").eq("is_cancelled", false).range(from, to));
  const violationsQuery = fetchAllRows((from, to) => supabase.from("behavior_violations").select("id,reported_by,occurred_at").eq("is_cancelled", false).range(from, to));
  const participationQuery = fetchAllRows((from, to) => supabase.from("class_participation").select("id,teacher_id,participation_date").range(from, to));
  const casesQuery = fetchAllRows((from, to) => supabase.from("cases").select("id,referred_by,assigned_to,status,created_at").range(from, to));
  const actionsQuery = fetchAllRows((from, to) => supabase.from("case_actions").select("id,actor_id,created_at").range(from, to));
  const [profiles, roles, leadership, attendance, lateness, permits, positives, participation, violations, cases, actions] = await Promise.all([
    supabase.from("profiles").select("id,full_name,is_active"),
    supabase.from("user_roles").select("user_id,role"),
    supabase.rpc("get_leadership_user_ids"),
    attendanceQuery,
    latenessQuery,
    permitsQuery,
    positivesQuery,
    participationQuery,
    violationsQuery,
    casesQuery,
    actionsQuery,
  ]);
  const error = [profiles, roles, attendance, lateness, permits, positives, participation, violations, cases, actions].find((r) => r.error)?.error;
  if (error) throw error;

  const leadershipIds = new Set((leadership.data ?? []).map((r: { user_id: string }) => r.user_id));
  const excludedRoles = new Set(["main_admin", "principal", "vice_principal"]);

  const roleByUser = new Map<string, string>();
  for (const r of roles.data ?? []) if (!roleByUser.has(r.user_id)) roleByUser.set(r.user_id, r.role);

  const rows = new Map<string, TeacherActivityRow>();
  const months = new Map<string, Map<string, TeacherMonthly>>();

  const ensure = (id: string | null) => {
    if (!id) return null;
    if (leadershipIds.has(id)) return null;
    if (excludedRoles.has(roleByUser.get(id) ?? "")) return null;
    const profile = (profiles.data ?? []).find((p) => p.id === id);
    if (!profile) return null;
    let row = rows.get(id);
    if (!row) {
      row = {
        id, name: profile.full_name, role: staffRoleLabels[roleByUser.get(id) ?? ""] ?? "منسوب",
        attendance: 0, lateness: 0, permits: 0, positives: 0, participation: 0, positivePoints: 0, violations: 0, cases: 0, casesDone: 0,
        total: 0, share: 0, lastActivity: null, monthly: [],
      };
      rows.set(id, row);
      months.set(id, new Map());
    }
    return row;
  };

  // المخالفات والإحالات تظهر كأرقام للمتابعة والتنظيم فقط ولا تدخل في الإجمالي أو الترتيب
  const bump = (id: string, key: keyof TeacherMonthly, date: string | null | undefined, countInTotal = true) => {
    const month = monthKey(date);
    if (!month) return;
    const map = months.get(id)!;
    const entry = map.get(month) ?? { month, attendance: 0, lateness: 0, permits: 0, positives: 0, participation: 0, violations: 0, cases: 0, total: 0 };
    if (key !== "month") entry[key] = (entry[key] as number) + 1;
    if (countInTotal) entry.total += 1;
    map.set(month, entry);
    const row = rows.get(id)!;
    const iso = String(date);
    if (!row.lastActivity || iso > row.lastActivity) row.lastActivity = iso;
  };

  for (const r of attendance.data ?? []) { const row = ensure(r.recorded_by); if (row) { row.attendance += 1; bump(row.id, "attendance", r.attendance_date); } }
  for (const r of lateness.data ?? []) { const row = ensure(r.recorded_by); if (row) { row.lateness += 1; bump(row.id, "lateness", r.late_date); } }
  for (const r of permits.data ?? []) { const row = ensure(r.recorded_by); if (row) { row.permits += 1; bump(row.id, "permits", r.entry_date); } }
  for (const r of positives.data ?? []) { const row = ensure(r.awarded_by); if (row) { row.positives += 1; row.positivePoints += r.points ?? 0; bump(row.id, "positives", r.occurred_on); } }
  for (const r of participation.data ?? []) { const row = ensure(r.teacher_id); if (row) { row.participation += 1; bump(row.id, "participation", r.participation_date); } }
  for (const r of violations.data ?? []) { const row = ensure(r.reported_by); if (row) { row.violations += 1; bump(row.id, "violations", r.occurred_at, false); } }
  for (const r of cases.data ?? []) {
    const row = ensure(r.referred_by);
    if (row) { row.cases += 1; bump(row.id, "cases", r.created_at, false); }
    const owner = ensure(r.assigned_to);
    if (owner && ["resolved", "closed"].includes(r.status)) owner.casesDone += 1;
  }
  for (const r of actions.data ?? []) { const row = ensure(r.actor_id); if (row) row.casesDone += 1; }

  const list = [...rows.values()].map((row) => {
    row.total = row.attendance + row.lateness + row.permits + row.positives + row.participation;
    row.monthly = [...(months.get(row.id)?.values() ?? [])].sort((a, b) => a.month.localeCompare(b.month));
    return row;
  });
  const grandTotal = list.reduce((sum, r) => sum + r.total, 0) || 1;
  for (const row of list) row.share = Math.round((row.total / grandTotal) * 1000) / 10;

  return { rows: list.sort((a, b) => b.total - a.total), grandTotal: list.reduce((sum, r) => sum + r.total, 0) };
}

export function monthLabel(month: string) {
  const [year, m] = month.split("-");
  const date = new Date(Number(year), Number(m) - 1, 1);
  return new Intl.DateTimeFormat("ar-SA", { month: "long", year: "numeric" }).format(date);
}
