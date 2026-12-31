import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type ImpactQuery = PromiseLike<{ data: ImpactSourceRow[] | null; error: unknown }> & {
  select: (columns: string) => ImpactQuery;
  gte: (column: string, value: string) => ImpactQuery;
  lte: (column: string, value: string) => ImpactQuery;
  neq: (column: string, value: string) => ImpactQuery;
  eq: (column: string, value: boolean | string) => ImpactQuery;
  range: (from: number, to: number) => ImpactQuery;
};
type ImpactSourceRow = {
  student_id: string | null;
  class_id: string | null;
  recorded_by?: string | null;
  awarded_by?: string | null;
  teacher_id?: string | null;
  reported_by?: string | null;
  referred_by?: string | null;
  created_by?: string | null;
  actor_id?: string | null;
  attendance_date?: string;
  late_date?: string;
  occurred_on?: string;
  awarded_at?: string;
  participation_date?: string;
  created_at?: string;
  achieved_at?: string;
  occurred_at?: string;
  entry_date?: string;
  cases?: { student_id: string | null } | null;
};
import { fetchAllRows } from "@/lib/fetch-all";

export const impactCategories = {
  attendance: "رصد الحضور والغياب",
  observations: "اكتمال رصد الفصول",
  lateness: "رصد التأخر",
  positive: "السلوك الإيجابي",
  badges: "منح الشارات",
  participation: "المشاركة الصفية",
  exams: "درجات الاختبارات",
  tanafas: "تنافس",
  violations: "رصد المخالفات",
  permits: "الاستئذان",
  referrals: "الإحالات",
  actions: "متابعة الحالات",
  followUps: "سجلات المتابعة",
};
export type ImpactEvent = {
  teacher: string;
  date: string;
  kind: string;
  student?: string | null | undefined;
};
export function summarizeImpact(
  events: ImpactEvent[],
  dates: string[],
  teachers: { id: string; name: string }[],
) {
  const allowed = new Set(dates),
    staff = new Set(teachers.map((t) => t.id));
  const kept = events.filter((e) => staff.has(e.teacher) && allowed.has(e.date));
  const rows = teachers.map((t) => {
    const own = kept.filter((e) => e.teacher === t.id);
    return {
      ...t,
      total: own.length,
      activeDays: new Set(own.map((e) => e.date)).size,
      students: new Set(own.flatMap((e) => (e.student ? [e.student] : []))).size,
      counts: Object.fromEntries(
        Object.keys(impactCategories).map((k) => [k, own.filter((e) => e.kind === k).length]),
      ),
    };
  });
  return {
    total: kept.length,
    activeTeachers: rows.filter((t) => t.total > 0).length,
    students: new Set(kept.flatMap((e) => (e.student ? [e.student] : []))).size,
    rows,
    daily: dates.map((date) => ({ date, count: kept.filter((e) => e.date === date).length })),
    counts: Object.fromEntries(
      Object.keys(impactCategories).map((k) => [k, kept.filter((e) => e.kind === k).length]),
    ),
  };
}
export type ImpactSummary = ReturnType<typeof summarizeImpact>;
const field = (row: ImpactSourceRow, column: string) =>
  String((row as unknown as Record<string, string | null | undefined>)[column] ?? "");
export async function loadImpactEvents(
  from: string,
  to: string,
  students: Set<string>,
  classIds: string[],
) {
  const db = supabase as unknown as {
    from: (table: string) => { select: (columns: string) => ImpactQuery };
  };
  const sources: [string, string, string, string, string][] = [
    ["attendance", "recorded_by", "attendance_date", "attendance", "is_cancelled"],
    ["lateness", "recorded_by", "late_date", "lateness", "is_cancelled"],
    ["positive_behaviors", "awarded_by", "occurred_on", "positive", "is_cancelled"],
    ["student_badges", "awarded_by", "awarded_at", "badges", "status"],
    ["class_participation", "teacher_id", "participation_date", "participation", ""],
    ["exam_scores", "recorded_by", "created_at", "exams", ""],
    ["tanafas_achievements", "teacher_id", "achieved_at", "tanafas", ""],
    ["behavior_violations", "reported_by", "occurred_at", "violations", "is_cancelled"],
    ["student_permits", "recorded_by", "entry_date", "permits", "is_cancelled"],
    ["cases", "referred_by", "created_at", "referrals", ""],
    ["class_attendance_observations", "recorded_by", "attendance_date", "observations", ""],
    ["follow_up_records", "created_by", "created_at", "followUps", ""],
    ["case_actions", "actor_id", "created_at", "actions", ""],
  ];
  const events = await Promise.all(
    sources.map(async ([table, actor, date, kind, cancel]) => {
      const timestamp = ["created_at", "awarded_at", "achieved_at", "occurred_at"].includes(date);
      const result = await fetchAllRows((a, b) => {
        const extra =
          kind === "actions"
            ? "cases!inner(student_id)"
            : ["observations", "followUps"].includes(kind)
              ? "class_id"
              : "student_id";
        let q = db
          .from(table)
          .select(`${actor},${date},${extra}`)
          .gte(date, timestamp ? `${from}T00:00:00+03:00` : from)
          .lte(date, timestamp ? `${to}T23:59:59.999+03:00` : to);
        if (cancel === "status") q = q.neq("status", "revoked");
        else if (cancel) q = q.eq(cancel, false);
        if (kind === "actions") q = q.neq("action_type", "created");
        return q.range(a, b);
      });
      if (result.error) throw result.error;
      return (result.data as unknown as ImpactSourceRow[])
        .filter((r) =>
          kind === "actions"
            ? students.has(r.cases?.student_id ?? "")
            : ["observations", "followUps"].includes(kind)
              ? classIds.includes(r.class_id ?? "")
              : students.has(r.student_id ?? ""),
        )
        .map((r): ImpactEvent => ({
          teacher: field(r, actor),
          date: timestamp
            ? new Intl.DateTimeFormat("en-CA", {
                timeZone: "Asia/Riyadh",
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
              }).format(new Date(field(r, date)))
            : field(r, date),
          kind,
          student: r.student_id ?? r.cases?.student_id,
        }));
    }),
  );
  return events.flat();
}
