import {
  archiveDate,
  archiveStudents,
  type ArchivePayload,
  type ArchiveRow,
} from "@/lib/school-archive";
import { logicalFullDayAbsences, type AttendanceAnalyticsRow } from "@/lib/attendance-analytics";
import {
  dailyStudentRate,
  positiveActivitySummary,
  ratePct,
  violationSummary,
  improvementPct,
  statusOf,
  violationRecordImprovement,
  initiativeMetricKeys,
  type Better,
} from "@/lib/initiative-metrics";
import { summarizeImpact, type ImpactEvent } from "@/lib/teacher-impact";
import type { InitiativeReportInput } from "@/lib/initiative-report";

export function archivedPeriod(
  payload: ArchivePayload,
  domain: string,
  from: string,
  to: string,
  classIds: string[] = [],
  stageIds: string[] = [],
  excluded: string[] = [],
  violationExcluded: string[] = [],
) {
  if (!from || !to || to < from) throw new Error("تأكد من فترة المقارنة المؤرشفة");
  const t = payload.tables,
    students = archiveStudents(t, classIds, stageIds),
    ids = new Set<string>(students.map((s) => s.id));
  const holidays = new Set([
      ...(t["school_holidays"] ?? []).map((h) => h.holiday_date),
      ...excluded,
    ]),
    allDays: string[] = [];
  for (
    const d = new Date(`${from}T12:00:00Z`);
    d <= new Date(`${to}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1)
  ) {
    const date = d.toISOString().slice(0, 10);
    if (d.getUTCDay() <= 4 && !holidays.has(date)) allDays.push(date);
    if (allDays.length > 800) throw new Error("اختر فترة أقصر من ثلاث سنوات");
  }
  const daySet = new Set(allDays),
    inScope = (r: ArchiveRow, col: string) =>
      ids.has(r.student_id) && daySet.has(archiveDate(String(r[col] ?? "")));
  const absence = logicalFullDayAbsences(
    (t["attendance"] ?? []).filter((r) =>
      inScope(r, "attendance_date"),
    ) as AttendanceAnalyticsRow[],
  );
  const absenceDays = new Set(absence.map((r) => r.attendance_date));
  const days = domain === "teacher_impact" ? allDays : allDays.filter((d) => absenceDays.has(d)),
    eligible = new Set(days);
  const records = (table: string, col: string) =>
    (t[table] ?? []).filter(
      (r) =>
        !r.is_cancelled &&
        r.status !== "revoked" &&
        ids.has(r.student_id) &&
        eligible.has(archiveDate(r[col])),
    );
  const positive = positiveActivitySummary(
    records("positive_behaviors", "occurred_on").map((r) => ({
      student_id: r.student_id,
      date: r.occurred_on,
    })),
    records("student_badges", "awarded_at").map((r) => ({
      student_id: r.student_id,
      date: archiveDate(r.awarded_at),
      status: r.status,
    })),
    ids,
    days,
  );
  const late = records("lateness", "late_date"),
    badges = records("student_badges", "awarded_at"),
    tanafas = records("tanafas_achievements", "achieved_at");
  const violations = violationSummary(
    (t["behavior_violations"] ?? [])
      .filter((r) => !r.is_cancelled && ids.has(r.student_id))
      .map((r) => ({ student_id: r.student_id, date: archiveDate(r.occurred_at) })),
    days,
    ids.size,
    violationExcluded,
  );
  const rate = (rows: ArchiveRow[], col: string) =>
    dailyStudentRate(
      rows.map((r) => ({ student_id: r.student_id, date: archiveDate(r[col]) })),
      ids.size,
      days.length,
    );
  const values = {
    absence: { count: absence.length, rate: ratePct(absence.length, ids.size * days.length) },
    late: {
      count: new Set(late.map((r) => `${r.student_id}|${r.late_date}`)).size,
      rate: rate(late, "late_date"),
    },
    positive: { count: positive.count, rate: positive.rate },
    badges: { count: badges.length, rate: rate(badges, "awarded_at") },
    tanafas: { count: tanafas.length, rate: rate(tanafas, "achieved_at") },
    violations: { count: violations.count, rate: violations.rate },
  };
  const teacherIds = new Set(
      (t["user_roles"] ?? []).filter((r) => r.role === "teacher").map((r) => r.user_id),
    ),
    teachers = (t["profiles"] ?? [])
      .filter((p) => p.is_active && teacherIds.has(p.id))
      .map((p) => ({ id: p.id, name: p.full_name }));
  const specs: [string, string, string, string][] = [
    ["attendance", "recorded_by", "attendance_date", "attendance"],
    ["lateness", "recorded_by", "late_date", "lateness"],
    ["positive_behaviors", "awarded_by", "occurred_on", "positive"],
    ["student_badges", "awarded_by", "awarded_at", "badges"],
    ["class_participation", "teacher_id", "participation_date", "participation"],
    ["exam_scores", "recorded_by", "created_at", "exams"],
    ["tanafas_achievements", "teacher_id", "achieved_at", "tanafas"],
    ["behavior_violations", "reported_by", "occurred_at", "violations"],
    ["student_permits", "recorded_by", "entry_date", "permits"],
    ["cases", "referred_by", "created_at", "referrals"],
    ["class_attendance_observations", "recorded_by", "attendance_date", "observations"],
    ["follow_up_records", "created_by", "created_at", "followUps"],
    ["case_actions", "actor_id", "created_at", "actions"],
  ];
  const classScope = new Set(students.map((s) => s.class_id));
  const events: ImpactEvent[] = specs.flatMap(([table, actor, col, kind]) =>
    (t[table] ?? [])
      .filter(
        (r) =>
          !r.is_cancelled &&
          r.status !== "revoked" &&
          (kind !== "actions" || r.action_type !== "created") &&
          (kind === "actions"
            ? ids.has((t["cases"] ?? []).find((c) => c.id === r.case_id)?.student_id)
            : ["observations", "followUps"].includes(kind)
              ? classScope.has(r.class_id)
              : ids.has(r.student_id)),
      )
      .map((r) => ({
        teacher: r[actor],
        date: archiveDate(r[col]),
        kind,
        student: r.student_id ?? (t["cases"] ?? []).find((c) => c.id === r.case_id)?.student_id,
      })),
  );
  const impact = summarizeImpact(events, days, teachers);
  return {
    values,
    students: ids.size,
    schoolDays: days.length,
    violations,
    impact,
    teachers: teachers.length,
    days: days.map((date) => ({
      date,
      wd: new Date(`${date}T12:00:00Z`).getUTCDay(),
      absenceCount: absence.filter((r) => r.attendance_date === date).length,
      absence: ratePct(absence.filter((r) => r.attendance_date === date).length, ids.size),
      positive: positive.daily.find((d) => d.date === date)?.count ?? 0,
      late: new Set(late.filter((r) => r.late_date === date).map((r) => r.student_id)).size,
      tanafas: tanafas.filter((r) => archiveDate(r.achieved_at) === date).length,
      teacherEntries: impact.daily.find((d) => d.date === date)?.count ?? 0,
    })),
  };
}

export function replaceArchiveBaseline<R extends InitiativeReportInput["results"]>(
  live: R,
  before: ReturnType<typeof archivedPeriod>,
  domain: string,
  from: string,
  to: string,
  recordMode = false,
): R {
  const teacher = domain === "teacher_impact";
  const rows = live.rows.map((row) => {
    const metric = before.values[row.key as keyof typeof before.values];
    const count = teacher
      ? row.key === "teacherEntries"
        ? before.impact.total
        : row.key === "teacherCoverage"
          ? before.impact.activeTeachers
          : before.impact["students"]
      : (metric?.count ?? 0);
    const rate = teacher
      ? row.key === "teacherCoverage"
        ? ratePct(count, before.teachers)
        : row.key === "studentReach"
          ? ratePct(count, before.students)
          : 0
      : (metric?.rate ?? 0);
    const days = row.key === "violations" ? before.violations.days : before.schoolDays;
    const volume = (row.key === "violations" && recordMode) || row.key === "teacherEntries";
    const avgBefore = days ? count / days : 0,
      avgAfter = (row.dAfter ?? live.dAfter) ? row.after / (row.dAfter ?? live.dAfter) : 0;
    const better: Better = initiativeMetricKeys("discipline").includes(row.key) ? "down" : "up";
    const imp = volume
      ? violationRecordImprovement(avgBefore, avgAfter) * (teacher ? -1 : 1)
      : improvementPct(rate, row.ra, better);
    return {
      ...row,
      before: count,
      rb: rate,
      dBefore: days,
      avgBefore,
      avgAfter,
      diff: row.ra - rate,
      imp,
      status:
        days && (row.dAfter ?? live.dAfter) && before.students
          ? statusOf(imp)
          : ("unknown" as const),
    };
  });
  return {
    ...live,
    rows,
    baseStart: from,
    baseEnd: to,
    dBefore: before.schoolDays,
    daysBefore: before.days,
    violationDaysBefore: before.violations.daily,
    ...(teacher && live.impact ? { impact: { ...live.impact, before: before.impact } } : {}),
  };
}
