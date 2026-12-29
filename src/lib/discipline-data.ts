import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetch-all";
import { logicalFullDayAbsences, type AttendanceAnalyticsRow } from "@/lib/attendance-analytics";
import { periodStart, type PeriodKey } from "@/lib/badges-data";
import { sortGradeNames } from "@/lib/school-data";

export type DisciplineLevel = { label: string; icon: string; tone: string };

export function disciplineLevel(rate: number): DisciplineLevel {
  if (rate >= 99)
    return {
      label: "انضباط استثنائي",
      icon: "🏆",
      tone: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    };
  if (rate >= 97)
    return {
      label: "انضباط متميز",
      icon: "⭐",
      tone: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
    };
  if (rate >= 95)
    return {
      label: "انضباط جيد جدًا",
      icon: "",
      tone: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
    };
  if (rate >= 90)
    return {
      label: "انضباط جيد",
      icon: "",
      tone: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
    };
  return { label: "يحتاج إلى تحسين", icon: "", tone: "bg-destructive/15 text-destructive" };
}

export const round2 = (value: number) => Math.round(value * 100) / 100;

type StudentRow = {
  id: string;
  full_name: string;
  student_number: string;
  class_id: string | null;
  status: string;
};
type ClassRow = { id: string; name: string; grades: { name: string | null } | null };

type ViolationRow = {
  id: string;
  student_id: string;
  occurred_at: string;
  is_cancelled: boolean | null;
};

type LatenessRow = {
  id: string;
  student_id: string;
  late_date: string;
  excused: boolean | null;
  is_cancelled: boolean | null;
};

/** كل ٣ مرات تأخر تعادل يوم غياب واحد في مؤشر الحضور */
export const LATE_DAY_WEIGHT = 1 / 3;

export type DisciplineSource = {
  students: StudentRow[];
  classes: ClassRow[];
  attendance: (AttendanceAnalyticsRow & { id: string })[];
  violations: ViolationRow[];
  lateness: LatenessRow[];
  /** تاريخ بداية الاحتساب وفق الأسبوع المختار في الإعدادات (إن وُجد) */
  startWeekDate: string | null;
  startWeekLabel: string | null;
  holidayDates: string[];
};

export async function getDisciplineSource(): Promise<DisciplineSource> {
  const [students, classes, attendance, violations, lateness, school, weeks, holidays] =
    await Promise.all([
      supabase
        .from("students")
        .select("id,full_name,student_number,class_id,status")
        .eq("status", "active"),
      supabase.from("classes").select("id,name,grades(name)").order("name"),
      fetchAllRows((from, to) =>
        supabase
          .from("attendance")
          .select(
            "id,student_id,class_id,attendance_date,status,absence_type,period_number,is_cancelled",
          )
          .eq("is_cancelled", false)
          .range(from, to),
      ),
      fetchAllRows((from, to) =>
        supabase
          .from("behavior_violations")
          .select("id,student_id,occurred_at,is_cancelled")
          .eq("is_cancelled", false)
          .range(from, to),
      ),
      fetchAllRows((from, to) =>
        supabase
          .from("lateness")
          .select("id,student_id,late_date,excused,is_cancelled")
          .eq("is_cancelled", false)
          .range(from, to),
      ),
      supabase.from("schools").select("discipline_start_week").limit(1).maybeSingle(),
      supabase.from("school_weeks").select("week_number,label,starts_on").order("week_number"),
      supabase.from("school_holidays").select("holiday_date"),
    ]);
  const error = [students, classes, attendance, violations, lateness, school, weeks, holidays].find(
    (r) => r.error,
  )?.error;
  if (error) throw error;
  const startWeekNumber =
    (school.data as { discipline_start_week: number | null } | null)?.discipline_start_week ?? null;
  const startWeek = startWeekNumber
    ? ((weeks.data ?? []).find((w) => w.week_number === startWeekNumber) ?? null)
    : null;
  return {
    students: (students.data ?? []) as StudentRow[],
    classes: sortGradeNames((classes.data ?? []) as unknown as ClassRow[], (c) => c.grades?.name),
    attendance: (attendance.data ?? []) as (AttendanceAnalyticsRow & { id: string })[],
    violations: (violations.data ?? []) as ViolationRow[],
    lateness: (lateness.data ?? []) as LatenessRow[],
    startWeekDate: startWeek?.starts_on ?? null,
    startWeekLabel: startWeek?.label ?? null,
    holidayDates: (holidays.data ?? []).map((holiday) => holiday.holiday_date),
  };
}

export type DisciplineFilters = {
  period: PeriodKey;
  gradeName: string;
  classId: string;
  /** هل يُحتسب الغياب بعذر ضمن مؤشر الانضباط؟ */
  countExcused: boolean;
  /** none = الغياب بعذر وبدون عذر معًا */
  excuseView: "all" | "absent" | "excused";
};

export type ClassDiscipline = {
  classId: string;
  className: string;
  gradeName: string;
  studentCount: number;
  absenceDays: number;
  unexcused: number;
  excused: number;
  violations: number;
  lateCount: number;
  possibleDays: number;
  absenceRate: number;
  attendanceRate: number;
  attendanceScore: number;
  behaviorScore: number;
  disciplineRate: number;
  cleanStudents: number;
};

export type StudentDiscipline = {
  studentId: string;
  studentName: string;
  studentNumber: string;
  className: string;
  gradeName: string;
  absenceDays: number;
  unexcused: number;
  excused: number;
  violations: number;
  lateCount: number;
  schoolDays: number;
  presentDays: number;
  attendanceRate: number;
  attendanceScore: number;
  behaviorScore: number;
  disciplineRate: number;
};

export type DisciplineResult = {
  schoolDays: number;
  /** الأسبوع الذي بدأ منه الاحتساب حسب الإعدادات */
  startWeekLabel: string | null;
  startWeekDate: string | null;
  classes: ClassDiscipline[];
  students: StudentDiscipline[];
  totals: {
    students: number;
    absenceDays: number;
    violations: number;
    lateCount: number;
    attendanceScore: number;
    behaviorScore: number;
    disciplineRate: number;
    cleanStudents: number;
    perfectClasses: number;
    topClass: ClassDiscipline | undefined;
    topStudents: StudentDiscipline[];
  };
};

/** ترتيب: المؤشر ← صفر غياب ← صفر مخالفات ← أعلى نسبة حضور */
function rankBy<
  T extends {
    disciplineRate: number;
    absenceDays: number;
    violations: number;
    attendanceRate: number;
  },
>(a: T, b: T) {
  return (
    b.disciplineRate - a.disciplineRate ||
    (a.absenceDays === 0 ? 0 : 1) - (b.absenceDays === 0 ? 0 : 1) ||
    (a.violations === 0 ? 0 : 1) - (b.violations === 0 ? 0 : 1) ||
    b.attendanceRate - a.attendanceRate
  );
}

const avg = (values: number[]) =>
  values.length ? values.reduce((s, v) => s + v, 0) / values.length : 0;

export function computeDiscipline(
  source: DisciplineSource | undefined,
  filters: DisciplineFilters,
): DisciplineResult {
  const empty: DisciplineResult = {
    schoolDays: 0,
    startWeekLabel: null,
    startWeekDate: null,
    classes: [],
    students: [],
    totals: {
      students: 0,
      absenceDays: 0,
      violations: 0,
      lateCount: 0,
      attendanceScore: 50,
      behaviorScore: 50,
      disciplineRate: 100,
      cleanStudents: 0,
      perfectClasses: 0,
      topClass: undefined,
      topStudents: [],
    },
  };
  if (!source) return empty;

  const start = periodStart(filters.period);
  const periodKey = start
    ? new Date(start.getTime() - start.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
    : null;
  // بداية الاحتساب = الأسبوع المختار في الإعدادات، وإن كانت الفترة المختارة أحدث فتُعتمد الأحدث
  const startKey = [periodKey, source.startWeekDate].filter(Boolean).sort().pop() ?? null;
  const holidayDates = new Set(source.holidayDates);
  const inRange = (date: string) =>
    (!startKey || date >= startKey) && !holidayDates.has(date.slice(0, 10));

  const classInfo = new Map(
    source.classes.map((c) => [c.id, { name: c.name, grade: c.grades?.name ?? "—" }]),
  );
  const matchesScope = (classId: string | null) => {
    if (filters.classId !== "all" && classId !== filters.classId) return false;
    if (
      filters.gradeName !== "all" &&
      (classId ? classInfo.get(classId)?.grade : "—") !== filters.gradeName
    )
      return false;
    return true;
  };

  const students = source.students.filter((s) => matchesScope(s.class_id));
  const studentIds = new Set(students.map((s) => s.id));

  // أيام الدراسة الفعلية = الأيام التي يوجد بها رصد فعلي في المدرسة
  const schoolDaySet = new Set(
    source.attendance.filter((a) => inRange(a.attendance_date)).map((a) => a.attendance_date),
  );
  const schoolDays = schoolDaySet.size;

  // غياب اليوم الكامل فقط، سجل منطقي واحد لكل طالب في التاريخ مهما تعدد المسجلون
  const fullDay = logicalFullDayAbsences(
    source.attendance.filter((a) => inRange(a.attendance_date) && studentIds.has(a.student_id)),
  )
    .filter((a) => (filters.countExcused ? true : a.status !== "excused"))
    .filter(
      (a) =>
        filters.excuseView === "all" ||
        (filters.excuseView === "excused" ? a.status === "excused" : a.status !== "excused"),
    );

  const byStudent = new Map<string, { total: number; excused: number; unexcused: number }>();
  for (const row of fullDay) {
    const entry = byStudent.get(row.student_id) ?? { total: 0, excused: 0, unexcused: 0 };
    entry.total += 1;
    if (row.status === "excused") entry.excused += 1;
    else entry.unexcused += 1;
    byStudent.set(row.student_id, entry);
  }

  // المخالفات: كل سجل مرة واحدة، غير ملغاة، ضمن الفترة ونطاق الطلاب
  const violationsByStudent = new Map<string, number>();
  const seenViolations = new Set<string>();
  for (const v of source.violations) {
    if (v.is_cancelled || seenViolations.has(v.id)) continue;
    const day = (v.occurred_at ?? "").slice(0, 10);
    if (!inRange(day) || !studentIds.has(v.student_id)) continue;
    seenViolations.add(v.id);
    violationsByStudent.set(v.student_id, (violationsByStudent.get(v.student_id) ?? 0) + 1);
  }

  // التأخر: سجل واحد لكل طالب في اليوم، غير ملغى، ضمن الفترة، ويُستبعد التأخر بعذر عند استبعاد الأعذار
  const lateByStudent = new Map<string, number>();
  const seenLate = new Set<string>();
  for (const l of source.lateness) {
    if (l.is_cancelled) continue;
    const day = (l.late_date ?? "").slice(0, 10);
    if (!inRange(day) || !studentIds.has(l.student_id)) continue;
    if (!filters.countExcused && l.excused) continue;
    const key = `${l.student_id}|${day}`;
    if (seenLate.has(key)) continue;
    seenLate.add(key);
    lateByStudent.set(l.student_id, (lateByStudent.get(l.student_id) ?? 0) + 1);
  }

  const studentRows: StudentDiscipline[] = students
    .map((s) => {
      const info = s.class_id ? classInfo.get(s.class_id) : undefined;
      const stat = byStudent.get(s.id) ?? { total: 0, excused: 0, unexcused: 0 };
      const violations = violationsByStudent.get(s.id) ?? 0;
      const lateCount = lateByStudent.get(s.id) ?? 0;
      const presentDays = Math.max(0, schoolDays - stat.total);
      // مؤشر الحضور من 50: أيام الغياب الكامل + وزن التأخر (كل ٣ مرات تأخر = يوم)
      const lostDays = Math.min(schoolDays, stat.total + lateCount * LATE_DAY_WEIGHT);
      const attendanceScore =
        schoolDays > 0 ? round2(Math.max(0, (1 - lostDays / schoolDays) * 50)) : 50;
      // مؤشر السلوك من 50
      const behaviorScore =
        schoolDays > 0 ? round2(Math.max(0, (1 - violations / schoolDays) * 50)) : 50;
      return {
        studentId: s.id,
        studentName: s.full_name,
        studentNumber: s.student_number,
        className: info?.name ?? "—",
        gradeName: info?.grade ?? "—",
        absenceDays: stat.total,
        unexcused: stat.unexcused,
        excused: stat.excused,
        violations,
        lateCount,
        schoolDays,
        presentDays,
        attendanceRate: schoolDays > 0 ? round2((presentDays / schoolDays) * 100) : 100,
        attendanceScore,
        behaviorScore,
        disciplineRate: round2(attendanceScore + behaviorScore),
      };
    })
    .sort((a, b) => rankBy(a, b) || a.studentName.localeCompare(b.studentName, "ar"));

  const byId = new Map(studentRows.map((s) => [s.studentId, s]));
  const classRows: ClassDiscipline[] = source.classes
    .filter((c) => matchesScope(c.id))
    .map((c) => {
      const mine = students
        .map((s) => (s.class_id === c.id ? byId.get(s.id) : undefined))
        .filter(Boolean) as StudentDiscipline[];
      const absenceDays = mine.reduce((sum, s) => sum + s.absenceDays, 0);
      const excused = mine.reduce((sum, s) => sum + s.excused, 0);
      const violations = mine.reduce((sum, s) => sum + s.violations, 0);
      const possibleDays = mine.length * schoolDays;
      const absenceRate = possibleDays > 0 ? round2((absenceDays / possibleDays) * 100) : 0;
      // متوسط مؤشرات الطلاب لضمان العدالة بين الفصول المختلفة في عدد الطلاب
      const attendanceScore = round2(avg(mine.map((s) => s.attendanceScore)));
      const behaviorScore = round2(avg(mine.map((s) => s.behaviorScore)));
      return {
        classId: c.id,
        className: c.name,
        gradeName: c.grades?.name ?? "—",
        studentCount: mine.length,
        absenceDays,
        excused,
        unexcused: absenceDays - excused,
        violations,
        lateCount: mine.reduce((sum, s) => sum + s.lateCount, 0),
        possibleDays,
        absenceRate,
        attendanceRate: round2(Math.max(0, 100 - absenceRate)),
        attendanceScore,
        behaviorScore,
        disciplineRate: round2(attendanceScore + behaviorScore),
        cleanStudents: mine.filter((s) => s.absenceDays === 0).length,
      };
    })
    .filter((c) => c.studentCount > 0)
    .sort(
      (a, b) =>
        rankBy(a, b) ||
        b.cleanStudents - a.cleanStudents ||
        a.className.localeCompare(b.className, "ar"),
    );

  const totalAbsence = studentRows.reduce((sum, s) => sum + s.absenceDays, 0);
  const totalViolations = studentRows.reduce((sum, s) => sum + s.violations, 0);
  const attendanceScore = round2(avg(studentRows.map((s) => s.attendanceScore)));
  const behaviorScore = round2(avg(studentRows.map((s) => s.behaviorScore)));
  return {
    schoolDays,
    startWeekLabel: source.startWeekLabel,
    startWeekDate: source.startWeekDate,
    classes: classRows,
    students: studentRows,
    totals: {
      students: studentRows.length,
      absenceDays: totalAbsence,
      violations: totalViolations,
      lateCount: studentRows.reduce((sum, s) => sum + s.lateCount, 0),
      attendanceScore: studentRows.length ? attendanceScore : 50,
      behaviorScore: studentRows.length ? behaviorScore : 50,
      disciplineRate: studentRows.length ? round2(attendanceScore + behaviorScore) : 100,
      cleanStudents: studentRows.filter((s) => s.absenceDays === 0).length,
      perfectClasses: classRows.filter((c) => c.disciplineRate === 100).length,
      topClass: classRows[0],
      topStudents: studentRows.slice(0, 3),
    },
  };
}
