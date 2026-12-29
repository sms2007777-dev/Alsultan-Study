import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetch-all";

export type MyRecordKind = "attendance" | "lateness" | "positive" | "violation" | "referral";

export const myRecordKindLabels: Record<MyRecordKind, string> = {
  attendance: "الغياب",
  lateness: "التأخر",
  positive: "السلوك الإيجابي",
  violation: "المخالفات",
  referral: "الإحالات",
};

export type MyRecordRow = {
  id: string;
  kind: MyRecordKind;
  studentId: string;
  studentName: string;
  studentNumber: string;
  gradeName: string;
  className: string;
  date: string;
  detail: string;
  excuse: string;
  minutes: number | null;
  deduction: number | null;
  points: number | null;
  period: number | null;
  recorder: string;
  createdAt: string;
};

type StudentJoin = {
  full_name?: string | null;
  student_number?: string | null;
  classes?: { name?: string | null; grades?: { name?: string | null } | null } | null;
} | null;
type ProfileJoin = { full_name?: string | null } | null;

const student = (value: StudentJoin) => ({
  studentName: value?.full_name ?? "غير معروف",
  studentNumber: value?.student_number ?? "—",
  className: value?.classes?.name ?? "—",
  gradeName: value?.classes?.grades?.name ?? "—",
});

export type MyRecordsInput = {
  userId: string;
  all: boolean;
  from?: string | undefined;
  to?: string | undefined;
};

export async function getMyRecords({
  userId,
  all,
  from,
  to,
}: MyRecordsInput): Promise<MyRecordRow[]> {
  const scoped = <
    T extends {
      eq: (column: string, value: string) => T;
      gte: (column: string, value: string) => T;
      lte: (column: string, value: string) => T;
    },
  >(
    query: T,
    ownerColumn: string,
    dateColumn: string,
    isTimestamp: boolean,
  ) => {
    let next = all ? query : query.eq(ownerColumn, userId);
    if (from) next = next.gte(dateColumn, isTimestamp ? `${from}T00:00:00` : from);
    if (to) next = next.lte(dateColumn, isTimestamp ? `${to}T23:59:59` : to);
    return next;
  };

  const studentSelect = "students(full_name,student_number,classes(name,grades(name)))";

  const [attendance, lateness, positives, violations, cases] = await Promise.all([
    fetchAllRows((rangeFrom, rangeTo) =>
      scoped(
        supabase
          .from("attendance")
          .select(
            `id,student_id,attendance_date,status,absence_type,period_number,deduction_points,reason,recorded_at,recorded_by,${studentSelect},recorder:profiles!attendance_recorded_by_fkey(full_name)`,
          )
          .eq("is_cancelled", false)
          .order("attendance_date", { ascending: false })
          .range(rangeFrom, rangeTo),
        "recorded_by",
        "attendance_date",
        false,
      ),
    ),
    fetchAllRows((rangeFrom, rangeTo) =>
      scoped(
        supabase
          .from("lateness")
          .select(
            `id,student_id,late_date,late_type,period_number,minutes_late,excused,deduction_points,reason,created_at,recorded_by,${studentSelect},recorder:profiles!lateness_recorded_by_fkey(full_name)`,
          )
          .eq("is_cancelled", false)
          .order("late_date", { ascending: false })
          .range(rangeFrom, rangeTo),
        "recorded_by",
        "late_date",
        false,
      ),
    ),
    fetchAllRows((rangeFrom, rangeTo) =>
      scoped(
        supabase
          .from("positive_behaviors")
          .select(
            `id,student_id,category,description,points,occurred_on,period_number,created_at,awarded_by,${studentSelect},recorder:profiles!positive_behaviors_awarded_by_fkey(full_name)`,
          )
          .eq("is_cancelled", false)
          .order("occurred_on", { ascending: false })
          .range(rangeFrom, rangeTo),
        "awarded_by",
        "occurred_on",
        false,
      ),
    ),
    fetchAllRows((rangeFrom, rangeTo) =>
      scoped(
        supabase
          .from("behavior_violations")
          .select(
            `id,student_id,category,description,violation_degree,violation_system,occurrence,period_number,deduction_points,occurred_at,created_at,reported_by,${studentSelect},recorder:profiles!behavior_violations_reported_by_fkey(full_name)`,
          )
          .eq("is_cancelled", false)
          .order("occurred_at", { ascending: false })
          .range(rangeFrom, rangeTo),
        "reported_by",
        "occurred_at",
        true,
      ),
    ),
    fetchAllRows((rangeFrom, rangeTo) =>
      scoped(
        supabase
          .from("cases")
          .select(
            `id,student_id,title,referral_reason,description,status,priority,case_type,occurred_at,created_at,referred_by,${studentSelect},recorder:profiles!cases_referred_by_fkey(full_name)`,
          )
          .order("created_at", { ascending: false })
          .range(rangeFrom, rangeTo),
        "referred_by",
        "created_at",
        true,
      ),
    ),
  ]);

  const failure = [attendance, lateness, positives, violations, cases].find(
    (result) => result.error,
  )?.error;
  if (failure) throw failure;

  const rows: MyRecordRow[] = [];

  for (const row of attendance.data ?? []) {
    rows.push({
      id: row.id,
      kind: "attendance",
      studentId: row.student_id,
      ...student(row.students as StudentJoin),
      date: row.attendance_date,
      detail:
        row.absence_type === "period"
          ? `غياب حصة${row.period_number ? ` (${row.period_number})` : ""}`
          : "غياب يوم كامل",
      excuse: row.status === "excused" ? "بعذر" : "بدون عذر",
      minutes: null,
      deduction: row.deduction_points ?? null,
      points: null,
      period: row.period_number ?? null,
      recorder: (row.recorder as ProfileJoin)?.full_name ?? "—",
      createdAt: row.recorded_at,
    });
  }
  for (const row of lateness.data ?? []) {
    rows.push({
      id: row.id,
      kind: "lateness",
      studentId: row.student_id,
      ...student(row.students as StudentJoin),
      date: row.late_date,
      detail: `${row.late_type === "class" ? "تأخر عن الحصة" : "تأخر صباحي"}${row.reason ? ` — ${row.reason}` : ""}`,
      excuse: row.excused ? "بعذر" : "بدون عذر",
      minutes: row.minutes_late ?? null,
      deduction: row.deduction_points ?? null,
      points: null,
      period: row.period_number ?? null,
      recorder: (row.recorder as ProfileJoin)?.full_name ?? "—",
      createdAt: row.created_at,
    });
  }
  for (const row of positives.data ?? []) {
    rows.push({
      id: row.id,
      kind: "positive",
      studentId: row.student_id,
      ...student(row.students as StudentJoin),
      date: row.occurred_on,
      detail: `${row.category}${row.description && row.description !== row.category ? ` — ${row.description}` : ""}`,
      excuse: "—",
      minutes: null,
      deduction: null,
      points: row.points ?? null,
      period: row.period_number ?? null,
      recorder: (row.recorder as ProfileJoin)?.full_name ?? "—",
      createdAt: row.created_at,
    });
  }
  for (const row of violations.data ?? []) {
    rows.push({
      id: row.id,
      kind: "violation",
      studentId: row.student_id,
      ...student(row.students as StudentJoin),
      date: (row.occurred_at ?? "").slice(0, 10),
      detail: `${row.category}${row.violation_degree ? ` — الدرجة ${row.violation_degree}` : ""}${row.violation_system ? ` (${row.violation_system})` : ""}`,
      excuse: "—",
      minutes: null,
      deduction: row.deduction_points ?? null,
      points: null,
      period: row.period_number ?? null,
      recorder: (row.recorder as ProfileJoin)?.full_name ?? "—",
      createdAt: row.created_at,
    });
  }
  for (const row of cases.data ?? []) {
    rows.push({
      id: row.id,
      kind: "referral",
      studentId: row.student_id,
      ...student(row.students as StudentJoin),
      date: (row.occurred_at ?? row.created_at ?? "").slice(0, 10),
      detail: `${row.referral_reason || row.title}${row.description ? ` — ${row.description}` : ""}`,
      excuse: "—",
      minutes: null,
      deduction: null,
      points: null,
      period: null,
      recorder: (row.recorder as ProfileJoin)?.full_name ?? "—",
      createdAt: row.created_at,
    });
  }

  const unique = new Map<string, MyRecordRow>();
  for (const row of rows) unique.set(`${row.kind}:${row.id}`, row);
  return [...unique.values()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}
