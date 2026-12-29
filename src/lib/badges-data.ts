import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetch-all";
import { sortGradeNames } from "@/lib/school-data";
import { beforeMotivationPause } from "@/lib/motivation-pause";

export type BadgeRow = {
  id: string;
  title: string;
  description: string | null;
  icon: string;
  color: string;
  points: number;
  is_active: boolean;
  is_repeatable: boolean;
  display_order: number;
  quick_award_enabled?: boolean;
};

export type StudentBadgeRow = {
  id: string;
  student_id: string;
  badge_id: string | null;
  badge_title: string;
  badge_icon: string;
  reason: string | null;
  points_granted: number;
  is_automatic: boolean;
  awarded_at: string;
  status: string;
  revoke_reason: string | null;
  revoked_at: string | null;
  awarded_by: string | null;
  revoked_by: string | null;
};

export type PositiveRow = {
  id: string;
  student_id: string;
  points: number;
  category: string;
  description: string;
  occurred_on: string;
  awarded_at: string;
  awarded_by: string | null;
  is_cancelled: boolean;
};

export async function getBadgeCatalog() {
  const { data, error } = await supabase
    .from("badges")
    .select("*")
    .order("display_order")
    .order("title");
  if (error) throw error;
  return (data ?? []) as BadgeRow[];
}

export async function saveBadge(input: {
  id?: string;
  title: string;
  description?: string;
  icon: string;
  points: number;
  is_repeatable: boolean;
  is_active: boolean;
  display_order: number;
  schoolId?: string | null;
}) {
  const payload = {
    title: input.title.trim(),
    description: input.description?.trim() || null,
    icon: input.icon || "🏅",
    points: input.points,
    is_repeatable: input.is_repeatable,
    is_active: input.is_active,
    display_order: input.display_order,
  };
  if (input.id) {
    const { error } = await supabase.from("badges").update(payload).eq("id", input.id);
    if (error) throw error;
    return;
  }
  const { error } = await supabase
    .from("badges")
    .insert({ ...payload, school_id: input.schoolId ?? null });
  if (error) throw error;
}

export async function setBadgeActive(id: string, active: boolean) {
  const { error } = await supabase.from("badges").update({ is_active: active }).eq("id", id);
  if (error) throw error;
}

/** إتاحة/إيقاف شارة معيّنة في الرصد السريع */
export async function setBadgeQuickAward(id: string, enabled: boolean) {
  const { error } = await supabase
    .from("badges")
    .update({ quick_award_enabled: enabled } as never)
    .eq("id", id);
  if (error) throw error;
}

/** تشغيل/إيقاف الرصد السريع للشارات بالكامل */
export async function setQuickBadgeEnabled(settingsId: string, enabled: boolean) {
  const { error } = await supabase
    .from("motivation_settings")
    .update({ quick_badge_enabled: enabled } as never)
    .eq("id", settingsId);
  if (error) throw error;
}

/** رصد سريع: منح شارة واحدة لعدة طلاب دفعة واحدة */
export async function awardBadgeBulk(input: {
  studentIds: string[];
  badge: BadgeRow;
  reason: string;
  userId: string;
}) {
  const results: { studentId: string; ok: boolean; error?: string }[] = [];
  for (const studentId of input.studentIds) {
    const { error } = await supabase.from("student_badges").insert({
      student_id: studentId,
      badge_id: input.badge.id,
      badge_title: input.badge.title,
      badge_icon: input.badge.icon,
      reason: input.reason.trim() || null,
      points_granted: input.badge.points,
      awarded_by: input.userId,
    });
    results.push(error ? { studentId, ok: false, error: error.message } : { studentId, ok: true });
  }
  return results;
}

export async function getAutoRules() {
  const { data, error } = await supabase
    .from("badge_automatic_rules")
    .select("*")
    .order("display_order")
    .order("threshold_points");
  if (error) throw error;
  return data ?? [];
}

export async function saveAutoRule(input: {
  id?: string;
  threshold_points: number;
  badge_name: string;
  badge_icon: string;
  badge_description?: string;
  is_active: boolean;
  display_order: number;
  schoolId?: string | null;
}) {
  const payload = {
    threshold_points: input.threshold_points,
    badge_name: input.badge_name.trim(),
    badge_icon: input.badge_icon || "⭐",
    badge_description: input.badge_description?.trim() || null,
    is_active: input.is_active,
    display_order: input.display_order,
  };
  if (input.id) {
    const { error } = await supabase
      .from("badge_automatic_rules")
      .update(payload)
      .eq("id", input.id);
    if (error) throw error;
    return;
  }
  const { error } = await supabase
    .from("badge_automatic_rules")
    .insert({ ...payload, school_id: input.schoolId ?? null });
  if (error) throw error;
}

export async function deleteAutoRule(id: string) {
  const { error } = await supabase.from("badge_automatic_rules").delete().eq("id", id);
  if (error) throw error;
}

export async function awardBadge(input: {
  studentId: string;
  badge: BadgeRow;
  reason: string;
  userId: string;
}) {
  const { error } = await supabase.from("student_badges").insert({
    student_id: input.studentId,
    badge_id: input.badge.id,
    badge_title: input.badge.title,
    badge_icon: input.badge.icon,
    reason: input.reason.trim() || null,
    points_granted: input.badge.points,
    awarded_by: input.userId,
  });
  if (error) throw error;
}

/** تعديل شارة ممنوحة: الشارة نفسها والنقاط والسبب */
export async function updateStudentBadge(input: {
  id: string;
  badge?: BadgeRow | undefined;
  points: number;
  reason: string;
}) {
  const payload = {
    points_granted: input.points,
    reason: input.reason.trim() || null,
    ...(input.badge
      ? { badge_id: input.badge.id, badge_title: input.badge.title, badge_icon: input.badge.icon }
      : {}),
  };
  const { error } = await supabase.from("student_badges").update(payload).eq("id", input.id);
  if (error) throw error;
}

export async function revokeBadge(id: string, reason: string) {
  const { error } = await supabase.rpc("revoke_student_badge", { _id: id, _reason: reason });
  if (error) throw error;
}

export async function getBadgeData() {
  const periodAbsencesQuery = fetchAllRows((from, to) =>
    supabase
      .from("attendance")
      .select(
        "id,student_id,attendance_date,recorded_at,period_number,deduction_points,status,absence_type",
      )
      .eq("is_cancelled", false)
      .eq("absence_type", "period")
      .neq("status", "present")
      .range(from, to),
  );
  const [
    students,
    classes,
    awards,
    profiles,
    badges,
    rules,
    positives,
    violations,
    exams,
    settings,
    periodAbsences,
    holidays,
  ] = await Promise.all([
    supabase
      .from("students")
      .select("id,full_name,student_number,class_id")
      .eq("status", "active")
      .order("full_name"),
    supabase.from("classes").select("id,name,grade_id,grades(name)"),
    supabase.from("student_badges").select("*").order("awarded_at", { ascending: false }),
    supabase.from("profiles").select("id,full_name"),
    supabase.from("badges").select("*").order("display_order"),
    supabase.from("badge_automatic_rules").select("*").order("threshold_points"),
    supabase
      .from("positive_behaviors")
      .select(
        "id,student_id,points,category,description,occurred_on,awarded_at,created_at,awarded_by,is_cancelled",
      )
      .eq("is_cancelled", false)
      .order("awarded_at", { ascending: false }),
    supabase
      .from("behavior_violations")
      .select("id,student_id,category,deduction_points,occurred_at,created_at")
      .eq("is_cancelled", false)
      .order("occurred_at", { ascending: false }),
    supabase
      .from("exam_scores")
      .select(
        "id,student_id,score,points,created_at,exams(exam_date,title,max_score,subjects(name))",
      )
      .order("created_at", { ascending: false }),
    supabase.from("motivation_settings").select("*").limit(1).maybeSingle(),
    periodAbsencesQuery,
    supabase.from("school_holidays").select("holiday_date"),
  ]);
  const error = [
    students,
    classes,
    awards,
    profiles,
    badges,
    rules,
    positives,
    violations,
    exams,
    settings,
    periodAbsences,
    holidays,
  ].find((r) => r.error)?.error;
  if (error) throw error;
  const holidayDates = new Set((holidays.data ?? []).map((holiday) => holiday.holiday_date));
  const from = settings.data?.season_starts_on ?? null;
  const pausedAt = settings.data?.points_paused_at;
  const after = (d: string | null | undefined) =>
    !from || (Boolean(d) && String(d).slice(0, 10) >= from);
  return {
    pointsStartDate: from,
    students: students.data ?? [],
    classes: sortGradeNames(classes.data ?? [], (c) => c.grades?.name),
    awards: (awards.data ?? []).filter(
      (r) => after(r.awarded_at) && beforeMotivationPause(r.created_at, pausedAt),
    ) as StudentBadgeRow[],
    profiles: profiles.data ?? [],
    registerAwards: (awards.data ?? []).filter((r) => after(r.awarded_at)) as StudentBadgeRow[],
    badges: (badges.data ?? []) as BadgeRow[],
    rules: rules.data ?? [],
    positives: (positives.data ?? []).filter(
      (r) => after(r.occurred_on ?? r.awarded_at) && beforeMotivationPause(r.created_at, pausedAt),
    ) as PositiveRow[],
    exams: (exams.data ?? []).filter(
      (r) =>
        after(r.exams?.exam_date ?? r.created_at) && beforeMotivationPause(r.created_at, pausedAt),
    ),
    violations: (violations.data ?? []).filter(
      (row) =>
        !holidayDates.has(row.occurred_at.slice(0, 10)) &&
        after(row.occurred_at) &&
        beforeMotivationPause(row.created_at, pausedAt),
    ),
    periodAbsences: (periodAbsences.data ?? []).filter(
      (row) =>
        !holidayDates.has(row.attendance_date) &&
        after(row.attendance_date) &&
        beforeMotivationPause(row.recorded_at, pausedAt),
    ),
    deductViolations: settings.data?.deduct_violations_from_points ?? true,
    settingsId: (settings.data as { id?: string } | null)?.id ?? null,
    quickBadgeEnabled:
      (settings.data as { quick_badge_enabled?: boolean } | null)?.quick_badge_enabled ?? true,
  };
}

export async function getStudentBadges(studentId: string) {
  const [awards, catalog, ledger] = await Promise.all([
    supabase
      .from("student_badges")
      .select("*,profiles!student_badges_awarded_by_fkey(full_name)")
      .eq("student_id", studentId)
      .order("awarded_at", { ascending: false }),
    supabase.from("badges").select("*").eq("is_active", true).order("display_order"),
    supabase
      .from("student_points_ledger")
      .select("*")
      .eq("student_id", studentId)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  const error = [awards, catalog, ledger].find((r) => r.error)?.error;
  if (error) throw error;
  return {
    awards: awards.data ?? [],
    catalog: (catalog.data ?? []) as BadgeRow[],
    ledger: ledger.data ?? [],
  };
}

export type PeriodKey = "today" | "week" | "month" | "term" | "year" | "all";
export const periodLabels: Record<PeriodKey, string> = {
  today: "اليوم",
  week: "هذا الأسبوع",
  month: "هذا الشهر",
  term: "هذا الفصل",
  year: "هذا العام",
  all: "منذ بداية العام",
};

export function periodStart(period: PeriodKey): Date | null {
  const now = new Date();
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === "today") return day;
  if (period === "week") {
    const d = new Date(day);
    d.setDate(d.getDate() - ((d.getDay() + 1) % 7));
    return d;
  }
  if (period === "month") return new Date(now.getFullYear(), now.getMonth(), 1);
  if (period === "term") {
    const m = now.getMonth();
    const startMonth = m >= 8 ? 8 : m >= 0 && m < 5 ? 0 : 5;
    return new Date(now.getFullYear(), startMonth, 1);
  }
  if (period === "year") {
    const y = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
    return new Date(y, 7, 1);
  }
  return null;
}

export async function saveReportRecord(input: {
  title: string;
  reportType: string;
  filters: Record<string, unknown>;
  summary: string;
  rowCount: number;
  userId: string;
  schoolId?: string | null;
}) {
  const { error } = await supabase.from("saved_reports").insert({
    title: input.title,
    report_type: input.reportType,
    filters: input.filters as never,
    summary: input.summary,
    row_count: input.rowCount,
    generated_by: input.userId,
    school_id: input.schoolId ?? null,
  });
  if (error) throw error;
}

export async function getSavedReports() {
  const { data, error } = await supabase
    .from("saved_reports")
    .select("*,profiles(full_name)")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return data ?? [];
}

export async function deleteSavedReport(id: string) {
  const { error } = await supabase.from("saved_reports").delete().eq("id", id);
  if (error) throw error;
}

export type BadgeRankInput = { id: string; count: number };

/** ترتيب تنافسي من المركز الأول إلى الأخير حسب عدد المرات؛ المتساوون في العدد يتشاركون المركز نفسه */
export function assignBadgeRanks(rows: BadgeRankInput[]): Map<string, number> {
  const sorted = [...rows].sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));
  const ranks = new Map<string, number>();
  let lastCount = -1;
  let lastRank = 0;
  sorted.forEach((row, index) => {
    if (row.count !== lastCount) {
      lastRank = index + 1;
      lastCount = row.count;
    }
    ranks.set(row.id, lastRank);
  });
  return ranks;
}
