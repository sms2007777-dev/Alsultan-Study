import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Minus,
  Pencil,
  Plus,
  Printer,
  Trash2,
  FileBarChart2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { getLetterhead, emptyLetterhead } from "@/lib/letterhead";
import {
  buildInitiativeReport,
  exportInitiativeReportPdf,
  printInitiativeReport,
} from "@/lib/initiative-report";
import { Module } from "@/components/shared-ui";
import { fetchAllRows } from "@/lib/fetch-all";
import { logicalFullDayAbsences } from "@/lib/attendance-analytics";
import {
  loadImpactEvents,
  summarizeImpact,
  impactCategories,
  type ImpactSummary,
} from "@/lib/teacher-impact";
import {
  automaticBaseline,
  dailyStudentRate,
  positiveActivitySummary,
  pairComparisonDays,
  donutSvg,
  improvementPct,
  pieSvg,
  ratePct,
  statusOf,
  violationSummary,
  violationRecordImprovement,
  initiativeMetricKeys,
  type Better,
} from "@/lib/initiative-metrics";

import {
  getArchiveYears,
  getArchiveEntries,
  getArchiveEntry,
  archivePayload,
  saveInitiativeArchive,
} from "@/lib/school-archive";
import { archivedPeriod, replaceArchiveBaseline } from "@/lib/archive-initiative-metrics";

const db = supabase;

type InitiativeMetricRecord = {
  student_id: string;
  attendance_date?: string;
  late_date?: string;
  occurred_at?: string;
  occurred_on?: string;
  awarded_at?: string;
  achieved_at?: string;
  status?: string;
};
type InitiativeStudent = { id: string; class_id: string | null };
type InitiativeClass = {
  id: string;
  name: string;
  grades: { name: string; level_number: number } | null;
};
type InitiativeStage = { id: string; name: string };
type InitiativeHoliday = { holiday_date: string };
type InitiativeProfile = { id: string; full_name: string };
type InitiativeRole = { role: string; user_id: string };
const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const DOMAINS: Record<string, string> = {
  positive: "السلوك الإيجابي",
  discipline: "الانضباط",
  tanafas: "تنافس",
  teacher_impact: "أثر معلم",
};

type Initiative = {
  archive_baseline_id?: string | null;
  archive_base_start?: string | null;
  archive_base_end?: string | null;
  include_violations?: boolean;
  violation_count_mode?: "students" | "records";
  violation_excluded_dates?: string[];
  id: string;
  title: string;
  description: string | null;
  domain: string;
  class_id: string | null;
  class_ids?: string[] | null;
  stage_ids?: string[] | null;
  base_start: string;
  base_end: string;
  eval_start: string;
  eval_end: string | null;
  target_percent: number | null;
  excluded_dates?: string[] | null;
  created_at: string;
  updated_at?: string;
  created_by: string;
};
type Metric = { key: string; label: string; better: Better; hint: string };
const METRICS: Metric[] = [
  {
    key: "absence",
    label: "الغياب",
    better: "down",
    hint: "نسبة أيام غياب الطلاب من إجمالي أيام الدوام",
  },
  { key: "late", label: "التأخر", better: "down", hint: "نسبة أيام التأخر من إجمالي أيام الدوام" },
  {
    key: "violations",
    label: "المخالفات",
    better: "down",
    hint: "متوسط النسبة اليومية للطلاب الذين سُجلت عليهم مخالفة",
  },
  {
    key: "positive",
    label: "السلوك الإيجابي والشارات",
    better: "up",
    hint: "متوسط النسبة اليومية للطلاب الذين سُجل لهم سلوك إيجابي أو مُنحت لهم شارة، دون تكرار الطالب في اليوم",
  },
  {
    key: "badges",
    label: "الشارات",
    better: "up",
    hint: "متوسط النسبة اليومية للطلاب الحاصلين على شارة",
  },
  {
    key: "tanafas",
    label: "تنافس",
    better: "up",
    hint: "متوسط النسبة اليومية للطلاب المرصود لهم إنجاز في تنافس",
  },
];

const DAY_NAMES = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس"];
const fmtDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const localDay = (ts: string) =>
  ts && ts.length > 10 ? fmtDate(new Date(ts)) : (ts ?? "").slice(0, 10);
function dayList(from: string, to: string, holidays: Set<string>) {
  const out: string[] = [];
  const d = new Date(`${from}T12:00:00`);
  const end = new Date(`${to}T12:00:00`);
  while (d <= end && out.length < 400) {
    const k = fmtDate(d);
    if (d.getDay() <= 4 && !holidays.has(k)) out.push(k);
    d.setDate(d.getDate() + 1);
  }
  return out;
}
function weekdayAvg(days: Day[], key: "absence" | "positive" | "tanafas" | "teacherEntries") {
  return DAY_NAMES.map((_, i) => {
    const ds = days.filter((d) => d.wd === i);
    return ds.length ? ds.reduce((s, d) => s + (d[key] ?? 0), 0) / ds.length : null;
  });
}

type Day = {
  date: string;
  wd: number;
  absence: number;
  absenceCount: number;
  positive: number;
  tanafas: number;
  late: number;
  teacherEntries?: number;
};
type PeriodData = {
  values: Record<string, { count: number; rate: number }>;
  days: Day[];
  schoolDays: number;
  violations: ReturnType<typeof violationSummary>;
};

async function periodData(
  from: string,
  to: string,
  ids: Set<string>,
  holidays: Set<string>,
  violationExcluded: string[] = [],
): Promise<PeriodData> {
  const allDays = dayList(from, to, holidays);
  let daySet = new Set(allDays);
  const N = ids.size;
  const ts = (d: string, end = false) => `${d}T${end ? "23:59:59" : "00:00:00"}+03:00`;
  const [att, late, vio, pos, bad, tan] = await Promise.all([
    fetchAllRows((a, b) =>
      db
        .from("attendance")
        .select("student_id,attendance_date,status,absence_type,is_cancelled")
        .neq("status", "present")
        .eq("is_cancelled", false)
        .gte("attendance_date", from)
        .lte("attendance_date", to)
        .range(a, b),
    ),
    fetchAllRows((a, b) =>
      db
        .from("lateness")
        .select("student_id,late_date")
        .eq("is_cancelled", false)
        .gte("late_date", from)
        .lte("late_date", to)
        .range(a, b),
    ),
    fetchAllRows((a, b) =>
      db
        .from("behavior_violations")
        .select("student_id,occurred_at")
        .eq("is_cancelled", false)
        .gte("occurred_at", ts(from))
        .lte("occurred_at", ts(to, true))
        .range(a, b),
    ),
    fetchAllRows((a, b) =>
      db
        .from("positive_behaviors")
        .select("student_id,occurred_on")
        .eq("is_cancelled", false)
        .gte("occurred_on", from)
        .lte("occurred_on", to)
        .range(a, b),
    ),
    fetchAllRows((a, b) =>
      db
        .from("student_badges")
        .select("student_id,awarded_at,status")
        .neq("status", "revoked")
        .gte("awarded_at", ts(from))
        .lte("awarded_at", ts(to, true))
        .range(a, b),
    ),
    fetchAllRows((a, b) =>
      db
        .from("tanafas_achievements")
        .select("student_id,achieved_at")
        .gte("achieved_at", ts(from))
        .lte("achieved_at", ts(to, true))
        .range(a, b),
    ),
  ]);
  const inScope = (r: InitiativeMetricRecord, col: keyof InitiativeMetricRecord) =>
    ids.has(r.student_id) && daySet.has(localDay(r[col]));
  const absences = logicalFullDayAbsences(
    ((att.data ?? []) as unknown as InitiativeMetricRecord[]).filter((r) =>
      inScope(r, "attendance_date"),
    ),
  );
  // تُحتسب فقط الأيام التي سُجل فيها غياب فعلي (تُستبعد أيام الغياب الصفري وأيام عدم الرصد)
  const absenceDays = new Set(absences.map((r) => r.attendance_date));
  const days = allDays.filter((d) => absenceDays.has(d));
  daySet = new Set(days);
  const lateKeys = new Set(
    ((late.data ?? []) as unknown as InitiativeMetricRecord[])
      .filter((r) => inScope(r, "late_date"))
      .map((r) => `${r.student_id}|${r.late_date}`),
  );
  const studentsOf = (rows: InitiativeMetricRecord[], col: keyof InitiativeMetricRecord) => {
    const f = rows.filter((r) => inScope(r, col));
    return {
      count: f.length,
      rate: dailyStudentRate(
        f.map((r) => ({ student_id: r.student_id, date: localDay(r[col]) })),
        N,
        days.length,
      ),
    };
  };
  const v = violationSummary(
    ((vio.data ?? []) as unknown as InitiativeMetricRecord[])
      .filter((r) => ids.has(r.student_id))
      .map((r) => ({ student_id: r.student_id, date: localDay(r.occurred_at) })),
    days,
    N,
    violationExcluded,
  );
  const p = positiveActivitySummary(
    ((pos.data ?? []) as unknown as InitiativeMetricRecord[]).map((r) => ({
      student_id: r.student_id,
      date: r.occurred_on,
    })),
    ((bad.data ?? []) as unknown as InitiativeMetricRecord[]).map((r) => ({
      student_id: r.student_id,
      date: localDay(r.awarded_at),
      status: r.status,
    })),
    ids,
    days,
  );
  const bd = studentsOf((bad.data ?? []) as unknown as InitiativeMetricRecord[], "awarded_at"),
    t = studentsOf((tan.data ?? []) as unknown as InitiativeMetricRecord[], "achieved_at");
  const possible = N * days.length;
  const absByDay: Record<string, number> = {};
  absences.forEach((r) => {
    absByDay[r.attendance_date] = (absByDay[r.attendance_date] ?? 0) + 1;
  });
  const posByDay = Object.fromEntries(p.daily.map((d) => [d.date, d.count]));
  const dailyCount = (
    rows: InitiativeMetricRecord[],
    col: keyof InitiativeMetricRecord,
    date: string,
  ) => rows.filter((r) => inScope(r, col) && localDay(r[col]) === date).length;
  return {
    schoolDays: days.length,
    violations: v,
    values: {
      absence: { count: absences.length, rate: ratePct(absences.length, possible) },
      late: { count: lateKeys.size, rate: ratePct(lateKeys.size, possible) },
      violations: { count: v.count, rate: v.rate },
      positive: { count: p.count, rate: p.rate },
      badges: { count: bd.count, rate: bd.rate },
      tanafas: { count: t.count, rate: t.rate },
    },
    days: days.map((d) => ({
      date: d,
      wd: new Date(`${d}T12:00:00`).getDay(),
      absenceCount: absByDay[d] ?? 0,
      absence: ratePct(absByDay[d] ?? 0, N),
      positive: posByDay[d] ?? 0,
      tanafas: dailyCount(
        (tan.data ?? []) as unknown as InitiativeMetricRecord[],
        "achieved_at",
        d,
      ),
      late: new Set(
        ((late.data ?? []) as unknown as InitiativeMetricRecord[])
          .filter((r) => inScope(r, "late_date") && r.late_date === d)
          .map((r) => r.student_id),
      ).size,
    })),
  };
}

async function computeResults(ini: Initiative) {
  const evalEnd = ini.eval_end ?? localToday();
  const classIds = ini.class_ids?.length ? ini.class_ids : ini.class_id ? [ini.class_id] : [];
  const stageIds = ini.stage_ids ?? [];
  let cids: string[] | null = classIds.length ? classIds : null;
  if (!cids && stageIds.length) {
    const { data: cls } = await db
      .from("classes")
      .select("id,grades!inner(stage_id)")
      .in("grades.stage_id", stageIds);
    cids = ((cls ?? []) as unknown as InitiativeClass[]).map((c) => c.id);
  }
  const st = await fetchAllRows((a, b) => {
    let q = db.from("students").select("id,class_id").eq("status", "active");
    if (cids) q = q.in("class_id", cids.length ? cids : ["00000000-0000-0000-0000-000000000000"]);
    return q.range(a, b);
  });
  const ids = new Set<string>(((st.data ?? []) as unknown as InitiativeStudent[]).map((s) => s.id));
  const { data: hol, error: holidayError } = await db
    .from("school_holidays")
    .select("holiday_date")
    .lte("holiday_date", evalEnd);
  if (holidayError) throw holidayError;
  const hs = new Set<string>([
    ...((hol ?? []) as unknown as InitiativeHoliday[]).map((h) => h.holiday_date),
    ...(ini.excluded_dates ?? []),
  ]);
  const { baseStart, baseEnd } = automaticBaseline(ini.eval_start, evalEnd, hs);
  if (ini.domain === "teacher_impact") {
    const [profiles, roles, events] = await Promise.all([
      db.from("profiles").select("id,full_name").eq("is_active", true),
      db.rpc("get_staff_roles"),
      loadImpactEvents(
        baseStart,
        evalEnd,
        ids,
        cids ?? [
          ...new Set<string>(
            ((st.data ?? []) as unknown as InitiativeStudent[])
              .map((s) => s.class_id)
              .filter(Boolean),
          ),
        ],
      ),
    ]);
    const error = profiles.error ?? roles.error;
    if (error) throw error;
    const teacherIds = new Set(
      ((roles.data ?? []) as unknown as InitiativeRole[])
        .filter((r) => r.role === "teacher")
        .map((r) => r.user_id),
    );
    const teachers: { id: string; name: string }[] = (
      (profiles.data ?? []) as unknown as InitiativeProfile[]
    )
      .filter((p) => teacherIds.has(p.id))
      .map((p) => ({ id: p.id, name: p.full_name }));
    const beforeDates = dayList(baseStart, baseEnd, hs),
      afterDates = dayList(ini.eval_start, evalEnd, hs);
    const before = summarizeImpact(events, beforeDates, teachers),
      after = summarizeImpact(events, afterDates, teachers);
    const specs = [
      {
        key: "teacherEntries",
        label: "إدخالات المعلمين ومتابعاتهم",
        hint: "متوسط عدد العمليات الفعلية يوميًا",
        b: before.total,
        a: after.total,
        rb: 0,
        ra: 0,
        recordMode: true,
      },
      {
        key: "teacherCoverage",
        label: "المعلمون المشاركون",
        hint: "نسبة المعلمين الذين سجلوا أو تابعوا خلال الفترة",
        b: before.activeTeachers,
        a: after.activeTeachers,
        rb: ratePct(before.activeTeachers, teachers.length),
        ra: ratePct(after.activeTeachers, teachers.length),
        recordMode: false,
      },
      {
        key: "studentReach",
        label: "الطلاب المشمولون بالرصد والمتابعة",
        hint: "طلاب فريدون دون تكرار، من نطاق المبادرة",
        b: before.students,
        a: after.students,
        rb: ratePct(before.students, ids.size),
        ra: ratePct(after.students, ids.size),
        recordMode: false,
      },
    ];
    const rows = specs.map((s) => {
      const avgBefore = beforeDates.length ? s.b / beforeDates.length : 0,
        avgAfter = afterDates.length ? s.a / afterDates.length : 0;
      const imp = s.recordMode
        ? -violationRecordImprovement(avgBefore, avgAfter)
        : improvementPct(s.rb, s.ra, "up");
      return {
        ...s,
        better: "up" as Better,
        dBefore: beforeDates.length,
        dAfter: afterDates.length,
        before: s.b,
        after: s.a,
        avgBefore,
        avgAfter,
        diff: s.ra - s.rb,
        imp,
        status:
          beforeDates.length && afterDates.length && teachers.length
            ? statusOf(imp)
            : ("unknown" as const),
      };
    });
    const days = (summary: ImpactSummary): Day[] =>
      summary.daily.map((d) => ({
        date: d.date,
        wd: new Date(`${d.date}T12:00:00`).getDay(),
        teacherEntries: d.count,
        absence: 0,
        absenceCount: 0,
        positive: 0,
        tanafas: 0,
        late: 0,
      }));
    return {
      rows,
      impact: { before, after, teachers: teachers.length },
      violationsIncluded: false,
      violationMode: "students",
      violationExcluded: [] as string[],
      violationDaysBefore: [] as ReturnType<typeof violationSummary>["daily"],
      violationDaysAfter: [] as ReturnType<typeof violationSummary>["daily"],
      baseStart,
      baseEnd,
      excluded: [...(ini.excluded_dates ?? [])].sort(),
      students: ids.size,
      dBefore: beforeDates.length,
      dAfter: afterDates.length,
      evalEnd,
      daysBefore: days(before),
      daysAfter: days(after),
    };
  }
  const [before, after] = await Promise.all([
    periodData(baseStart, baseEnd, ids, hs, ini.violation_excluded_dates),
    periodData(ini.eval_start, evalEnd, ids, hs, ini.violation_excluded_dates),
  ]);
  const rows = METRICS.filter((m) =>
    initiativeMetricKeys(ini.domain, ini.include_violations !== false).includes(m.key),
  ).map((m) => {
    const z = { count: 0, rate: 0 };
    const b = before.values[m.key] ?? z,
      a = after.values[m.key] ?? z;
    const db = m.key === "violations" ? before.violations.days : before.schoolDays;
    const da = m.key === "violations" ? after.violations.days : after.schoolDays;
    const recordMode = m.key === "violations" && ini.violation_count_mode === "records";
    const avgBefore = db ? b.count / db : 0,
      avgAfter = da ? a.count / da : 0;
    const imp = recordMode
      ? violationRecordImprovement(avgBefore, avgAfter)
      : improvementPct(b.rate, a.rate, m.better);
    return {
      ...m,
      dBefore: db,
      dAfter: da,
      recordMode,
      avgBefore,
      avgAfter,
      before: b.count,
      after: a.count,
      rb: b.rate,
      ra: a.rate,
      diff: a.rate - b.rate,
      imp,
      status: db && da && ids.size ? statusOf(imp) : ("unknown" as const),
    };
  });
  return {
    rows,
    impact: undefined,
    violationsIncluded: ini.domain === "discipline" && ini.include_violations !== false,
    violationMode: ini.violation_count_mode ?? "students",
    violationExcluded: ini.violation_excluded_dates ?? [],
    violationDaysBefore: before.violations.daily,
    violationDaysAfter: after.violations.daily,
    baseStart,
    baseEnd,
    excluded: [...(ini.excluded_dates ?? [])].sort(),
    students: ids.size,
    dBefore: before.schoolDays,
    dAfter: after.schoolDays,
    evalEnd,
    daysBefore: before.days,
    daysAfter: after.days,
  };
}
type Results = Awaited<ReturnType<typeof computeResults>>;
type Row = Results["rows"][number];

const STATUS_TEXT = {
  improved: "تحسن",
  declined: "تراجع",
  flat: "ثابت",
  unknown: "لا توجد مقارنة",
} as const;

function analysisLines(r: Results, focusKeys: string[]): string[] {
  const lines: string[] = [];
  if (r.impact)
    return [
      `إدخالات المعلمين ومتابعاتهم: ${r.impact.before.total} قبل و${r.impact.after.total} بعد.`,
      `شارك ${r.impact.after.activeTeachers} معلمًا من ${r.impact.teachers}؛ وشملت العمليات ${r.impact.after.students} طالبًا دون تكرار.`,
    ];

  if (!r.dBefore || !r.dAfter || !r.students)
    return ["لا توجد بيانات كافية للمقارنة بين الفترة السابقة والتنفيذ."];
  const word = (x: Row) =>
    x.better === "down"
      ? x.ra < x.rb
        ? "انخفضت"
        : x.ra > x.rb
          ? "ارتفعت"
          : "استقرت"
      : x.ra > x.rb
        ? "ارتفعت"
        : x.ra < x.rb
          ? "انخفضت"
          : "استقرت";
  for (const x of r.rows.filter((x) => focusKeys.includes(x.key))) {
    if (x.key === "violations" && x.status === "unknown") {
      lines.push("المخالفات: لا توجد أيام كافية للمقارنة بعد الاستبعاد.");
      continue;
    }
    if (x.recordMode) {
      lines.push(
        `متوسط إدخالات المخالفات يوميًا: قبل ${x.avgBefore.toFixed(1)} وبعد ${x.avgAfter.toFixed(1)} — ${STATUS_TEXT[x.status]} (${Math.abs(x.imp).toFixed(1)}٪).`,
      );
      continue;
    }
    lines.push(
      `${word(x)} نسبة ${x.label} من ${x.rb.toFixed(1)}٪ إلى ${x.ra.toFixed(1)}٪ — ${x.status === "flat" ? "دون تغير يُذكر" : `${STATUS_TEXT[x.status]} بنسبة ${Math.abs(x.imp).toFixed(1)}٪`}.`,
    );
  }
  const imp = r.rows.filter((x) => x.status === "improved"),
    dec = r.rows.filter((x) => x.status === "declined");
  lines.push(
    `تحسنت ${imp.length} مؤشرات من أصل ${r.rows.length}${imp.length ? ` (${imp.map((x) => x.label).join("، ")})` : ""}${dec.length ? `، وتراجعت ${dec.length} (${dec.map((x) => x.label).join("، ")})` : ""}.`,
  );
  const best = [...r.rows].sort((a, b) => b.imp - a.imp)[0];
  if (best && best.imp >= 1)
    lines.push(`أكبر تحسن كان في ${best.label} بنسبة ${best.imp.toFixed(1)}٪.`);
  const wb = weekdayAvg(r.daysBefore, "absence"),
    wa = weekdayAvg(r.daysAfter, "absence");
  const deltas = DAY_NAMES.map((n, i) => ({ n, b: wb[i] ?? null, a: wa[i] ?? null })).filter(
    (d) => d.a !== null && d.b !== null,
  ) as { n: string; b: number; a: number }[];
  if (focusKeys.includes("absence") && deltas.length) {
    const worst = [...deltas].sort((a, b) => b.a - a.a)[0];
    const most = [...deltas].sort((a, b) => a.a - a.b - (b.a - b.b))[0];
    if (worst)
      lines.push(`أعلى يوم غيابًا بعد التنفيذ: ${worst.n} (${worst.a.toFixed(1)}٪ من الطلاب).`);
    if (most && most.a < most.b)
      lines.push(
        `أكثر يوم تحسن فيه الغياب: ${most.n} (من ${most.b.toFixed(1)}٪ إلى ${most.a.toFixed(1)}٪).`,
      );
  }
  const overall =
    imp.length > dec.length
      ? "أثر إيجابي للمبادرة بشكل عام."
      : dec.length > imp.length
        ? "المؤشرات تحتاج إلى مراجعة خطة المبادرة."
        : "الأثر متوازن ويحتاج إلى مزيد من المتابعة.";
  lines.push(`الخلاصة: ${overall}`);
  return lines;
}

function Svg({ html, className }: { html: string; className?: string }) {
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

const emptyForm = {
  title: "",
  description: "",
  domain: "positive",
  scope_mode: "all",
  class_ids: [] as string[],
  stage_ids: [] as string[],
  base_start: "",
  base_end: "",
  eval_start: "",
  eval_end: "",
  ongoing: true,
  target_percent: "",
};

export function InitiativesView({ userId, schoolId }: { userId?: string; schoolId?: string }) {
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: ["initiatives"],
    queryFn: async () => {
      const { data, error } = await db
        .from("initiatives")
        .select("*")
        .order("eval_start", { ascending: false });
      if (error) throw error;
      return data as Initiative[];
    },
  });
  const classes = useQuery({
    queryKey: ["initiative-classes"],
    queryFn: async () => {
      const { data } = await db.from("classes").select("id,name,grades(name,level_number)");
      return ((data ?? []) as InitiativeClass[]).sort(
        (a, b) =>
          (a.grades?.level_number ?? 0) - (b.grades?.level_number ?? 0) ||
          a.name.localeCompare(b.name, "ar"),
      );
    },
  });
  const stages = useQuery({
    queryKey: ["initiative-stages"],
    queryFn: async () => {
      const { data } = await db.from("school_stages").select("id,name").order("order_index");
      return (data ?? []) as InitiativeStage[];
    },
  });
  const letterhead = useQuery({ queryKey: ["report-letterhead"], queryFn: getLetterhead });
  const [archiveOpen, setArchiveOpen] = useState(false),
    [archiveYearId, setArchiveYearId] = useState(""),
    [archiveBusy, setArchiveBusy] = useState(false);
  const [baselineOpen, setBaselineOpen] = useState(false),
    [baselineYearId, setBaselineYearId] = useState(""),
    [baselineId, setBaselineId] = useState(""),
    [baselineFrom, setBaselineFrom] = useState(""),
    [baselineTo, setBaselineTo] = useState("");
  const archiveYears = useQuery({
    queryKey: ["school-archive-years", schoolId],
    enabled: !!schoolId && (archiveOpen || baselineOpen),
    queryFn: () => {
      if (!schoolId) throw new Error("المدرسة غير متاحة");
      return getArchiveYears(schoolId);
    },
  });
  const archiveEntries = useQuery({
    queryKey: ["school-archive-entries", baselineYearId],
    enabled: baselineOpen && !!baselineYearId,
    queryFn: () => getArchiveEntries(baselineYearId),
  });
  const [reportOpen, setReportOpen] = useState(false);
  const [detailedReport, setDetailedReport] = useState(true);
  const [printing, setPrinting] = useState(false);
  const [updatingViolations, setUpdatingViolations] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [form, setForm] = useState<typeof emptyForm | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const current = useMemo(
    () => (list.data ?? []).find((i) => i.id === (selected ?? list.data?.[0]?.id)) ?? null,
    [list.data, selected],
  );
  const results = useQuery({
    queryKey: [
      "initiative-results",
      current?.id,
      current?.archive_baseline_id,
      current?.archive_base_start,
      current?.archive_base_end,
      localToday(),
      "domain-v5-badges",
      current?.domain,
      current?.updated_at ?? current?.created_at,
      current?.base_start,
      current?.base_end,
      current?.eval_start,
      current?.eval_end,
      (current?.class_ids ?? []).join(),
      (current?.stage_ids ?? []).join(),
      (current?.excluded_dates ?? []).join(),
      current?.include_violations,
      current?.violation_count_mode,
      (current?.violation_excluded_dates ?? []).join(),
    ],
    enabled: !!current,
    queryFn: async () => {
      if (!current) throw new Error("اختر مبادرة");
      const live = await computeResults(current);
      if (!current.archive_baseline_id) return live;
      if (!current.archive_base_start || !current.archive_base_end)
        throw new Error("فترة الأرشيف غير مكتملة");
      const entry = await getArchiveEntry(current.archive_baseline_id);
      if (!entry.ready_at) throw new Error("النسخة المؤرشفة غير مكتملة");
      const before = archivedPeriod(
        archivePayload(entry),
        current.domain,
        current.archive_base_start,
        current.archive_base_end,
        current.class_ids ?? (current.class_id ? [current.class_id] : []),
        current.stage_ids ?? [],
        current.excluded_dates ?? [],
        current.violation_excluded_dates ?? [],
      );
      return replaceArchiveBaseline(
        live,
        before,
        current.domain,
        current.archive_base_start,
        current.archive_base_end,
        current.violation_count_mode === "records",
      );
    },
    refetchInterval: 60000,
  });
  const scopeName = (i: Initiative) => {
    const cids = i.class_ids?.length ? i.class_ids : i.class_id ? [i.class_id] : [];
    if (cids.length)
      return cids
        .map((id) => {
          const c = (classes.data ?? []).find((x) => x.id === id);
          return c ? `${c.grades?.name ?? ""} / ${c.name}` : "—";
        })
        .join("، ");
    if (i.stage_ids?.length)
      return `المراحل: ${i.stage_ids.map((id) => (stages.data ?? []).find((s) => s.id === id)?.name ?? "—").join("، ")}`;
    return "جميع الفصول";
  };

  async function save(): Promise<void> {
    if (!form || !userId || !schoolId) return undefined;
    if (!form.title.trim() || !form.eval_start) {
      toast.error("أكمل الاسم وتاريخ بداية التنفيذ");
      return;
    }
    if (
      (!form.ongoing && !form.eval_end) ||
      (form.ongoing ? localToday() : form.eval_end) < form.eval_start
    ) {
      toast.error("تاريخ النهاية قبل البداية");
      return;
    }
    if (form.scope_mode === "classes" && !form.class_ids.length) {
      toast.error("اختر فصلًا واحدًا على الأقل");
      return;
    }
    if (form.scope_mode === "stages" && !form.stage_ids.length) {
      toast.error("اختر مرحلة واحدة على الأقل");
      return;
    }
    const { baseStart, baseEnd } = automaticBaseline(
      form.eval_start,
      form.ongoing ? localToday() : form.eval_end,
    );
    const row = {
      title: form.title.trim(),
      description: form.description || null,
      domain: form.domain,
      class_id: null,
      class_ids: form.scope_mode === "classes" ? form.class_ids : null,
      stage_ids: form.scope_mode === "stages" ? form.stage_ids : null,
      base_start: baseStart,
      base_end: baseEnd,
      eval_start: form.eval_start,
      eval_end: form.ongoing ? null : form.eval_end || null,
      target_percent: form.target_percent ? Number(form.target_percent) : null,
    };
    const res = editId
      ? await db.from("initiatives").update(row).eq("id", editId).select().single()
      : await db
          .from("initiatives")
          .insert({ ...row, school_id: schoolId, created_by: userId })
          .select()
          .single();
    if (res.error) {
      toast.error("تعذر حفظ المبادرة");
      return;
    }
    toast.success("حُفظت المبادرة");
    setForm(null);
    setEditId(null);
    setSelected(res.data.id);
    qc.invalidateQueries({ queryKey: ["initiatives"] });
    qc.invalidateQueries({ queryKey: ["initiative-results"] });
  }
  async function toggleDay(date: string) {
    if (!current) return;
    const ex = new Set(current.excluded_dates ?? []);
    if (ex.has(date)) ex.delete(date);
    else ex.add(date);
    const { error } = await db
      .from("initiatives")
      .update({ excluded_dates: [...ex].sort() })
      .eq("id", current.id);
    if (error) {
      toast.error("تعذر تحديث الأيام");
      return;
    }
    qc.invalidateQueries({ queryKey: ["initiatives"] });
  }
  async function updateViolations(
    patch: Partial<
      Pick<Initiative, "include_violations" | "violation_count_mode" | "violation_excluded_dates">
    >,
  ) {
    if (!current || current.created_by !== userId || updatingViolations) return;
    setUpdatingViolations(true);
    try {
      const { error } = await db.from("initiatives").update(patch).eq("id", current.id);
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: ["initiatives"] });
      await qc.invalidateQueries({ queryKey: ["initiative-results"] });
      toast.success("حُفظ احتساب المخالفات");
    } catch {
      toast.error("تعذر حفظ احتساب المخالفات");
    } finally {
      setUpdatingViolations(false);
    }
  }
  function toggleViolationDay(date: string) {
    if (!current) return;
    const dates = new Set(current.violation_excluded_dates ?? []);
    if (dates.has(date)) dates.delete(date);
    else dates.add(date);
    void updateViolations({ violation_excluded_dates: [...dates].sort() });
  }
  async function remove(i: Initiative): Promise<void> {
    if (!confirm(`حذف المبادرة «${i.title}»؟`)) return;
    const { error } = await db.from("initiatives").delete().eq("id", i.id);
    if (error) {
      toast.error("تعذر الحذف");
      return;
    }
    toast.success("حُذفت المبادرة");
    setSelected(null);
    qc.invalidateQueries({ queryKey: ["initiatives"] });
  }
  function startEdit(i: Initiative) {
    setEditId(i.id);
    setForm({
      title: i.title,
      description: i.description ?? "",
      domain: i.domain,
      scope_mode: i.class_ids?.length
        ? "classes"
        : i.stage_ids?.length
          ? "stages"
          : i.class_id
            ? "classes"
            : "all",
      class_ids: i.class_ids ?? (i.class_id ? [i.class_id] : []),
      stage_ids: i.stage_ids ?? [],
      base_start: i.base_start,
      base_end: i.base_end,
      eval_start: i.eval_start,
      eval_end: i.eval_end ?? "",
      ongoing: !i.eval_end,
      target_percent: i.target_percent?.toString() ?? "",
    });
  }

  const focusKeys = initiativeMetricKeys(
    current?.domain ?? "",
    current?.include_violations !== false,
  );
  const goal = (() => {
    if (!current?.target_percent || !results.data) return null;
    const main = results.data.rows.find((r) => r.key === focusKeys[0]);
    if (!main || main.status === "unknown") return null;
    const target = Math.min(100, current.target_percent);
    const achieved = main.imp;
    return {
      main,
      achieved,
      target,
      pct: Math.max(0, Math.min(100, (achieved / target) * 100)),
      met: achieved >= target,
    };
  })();

  const reportHtml =
    current && results.data
      ? buildInitiativeReport({
          title: current.title,
          description: current.description,
          domain: DOMAINS[current.domain] ?? current.domain,
          scope:
            scopeName(current) +
            (current.archive_baseline_id
              ? ` · مقارنة مؤرشفة ${current.archive_base_start} — ${current.archive_base_end}`
              : ""),
          evalStart: current.eval_start,
          results: results.data,
          focusKeys,
          analysis: analysisLines(results.data, focusKeys),
          goal,
          letterhead: letterhead.data ?? emptyLetterhead,
          detailed: detailedReport,
        })
      : "";
  async function archiveReport() {
    const year = archiveYears.data?.find((y) => y.id === archiveYearId);
    if (!year || !current || !results.data || !reportHtml || archiveBusy) return;
    setArchiveBusy(true);
    try {
      const pdf = await exportInitiativeReportPdf(reportHtml);
      await saveInitiativeArchive(year, current, reportHtml, results.data, pdf);
      await qc.invalidateQueries({ queryKey: ["school-archive-entries"] });
      setArchiveOpen(false);
      toast.success("حُفظ التقرير وبياناته ومرفقاته في ذاكرة المدرسة");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر أرشفة التقرير؛ أعد المحاولة");
    } finally {
      setArchiveBusy(false);
    }
  }
  async function saveBaseline(clear = false) {
    if (!current || archiveBusy) return;
    setArchiveBusy(true);
    try {
      if (!clear && (!baselineId || !baselineFrom || !baselineTo || baselineTo < baselineFrom))
        throw new Error("اختر النسخة وفترة المقارنة");
      const { error } = await db
        .from("initiatives")
        .update({
          archive_baseline_id: clear ? null : baselineId,
          archive_base_start: clear ? null : baselineFrom,
          archive_base_end: clear ? null : baselineTo,
        })
        .eq("id", current.id);
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: ["initiatives"] });
      setBaselineOpen(false);
      toast.success("حُفظ مصدر المقارنة");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر حفظ المقارنة");
    } finally {
      setArchiveBusy(false);
    }
  }
  async function print() {
    if (!reportHtml || printing) return;
    setPrinting(true);
    try {
      const blob = await exportInitiativeReportPdf(reportHtml);
      const url = URL.createObjectURL(blob);
      const name = `${(current?.title ?? "تقرير المبادرة").replace(/[\\/:*?"<>|]/g, "-")}.pdf`;
      const opened = window.open(url, "_blank");
      if (!opened) {
        const a = document.createElement("a");
        a.href = url;
        a.download = name;
        a.rel = "noopener";
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      setTimeout(() => URL.revokeObjectURL(url), 120000);
    } catch {
      try {
        await printInitiativeReport(reportHtml);
      } catch {
        toast.error("تعذر تجهيز التقرير، حاول مرة أخرى");
      }
    } finally {
      setPrinting(false);
    }
  }

  function set<K extends keyof typeof emptyForm>(k: K, v: (typeof emptyForm)[K]) {
    setForm((f) => (f ? { ...f, [k]: v } : f));
  }
  return (
    <Module
      title="المبادرات"
      subtitle="قِس أثر مبادراتك بمقارنة الأرقام قبل التنفيذ وبعده تلقائيًا من الإدخالات اليومية"
      actions={
        <Button
          onClick={() => {
            setEditId(null);
            setForm({ ...emptyForm, eval_start: localToday() });
          }}
        >
          <Plus className="size-4" /> مبادرة جديدة
        </Button>
      }
    >
      {form && (
        <div className="student-initiative-form mb-6 grid gap-3 rounded-xl border bg-card p-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <Label>اسم المبادرة</Label>
            <Input value={form.title} onChange={(e) => set("title", e.target.value)} />
          </div>
          <div className="md:col-span-2">
            <Label>الوصف</Label>
            <Textarea
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
            />
          </div>
          <div>
            <Label>المجال</Label>
            <Select value={form.domain} onValueChange={(v) => set("domain", v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(DOMAINS).map(([k, v]) => (
                  <SelectItem key={k} value={k}>
                    {v}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>نطاق التنفيذ</Label>
            <Select value={form.scope_mode} onValueChange={(v) => set("scope_mode", v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">جميع الفصول</SelectItem>
                <SelectItem value="classes">فصول محددة</SelectItem>
                <SelectItem value="stages">مراحل محددة</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {form.scope_mode === "classes" && (
            <div className="md:col-span-2">
              <Label>اختر الفصول</Label>
              <div className="flex flex-wrap gap-2">
                {(classes.data ?? []).map((c) => {
                  const on = form.class_ids.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        set(
                          "class_ids",
                          on ? form.class_ids.filter((x) => x !== c.id) : [...form.class_ids, c.id],
                        )
                      }
                      className={`rounded-full border px-3 py-1 text-sm transition ${on ? "border-primary bg-primary/10 font-bold" : "bg-card hover:bg-muted"}`}
                    >
                      {c.grades?.name} / {c.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {form.scope_mode === "stages" && (
            <div className="md:col-span-2">
              <Label>اختر المراحل</Label>
              <div className="flex flex-wrap gap-2">
                {(stages.data ?? []).map((s) => {
                  const on = form.stage_ids.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() =>
                        set(
                          "stage_ids",
                          on ? form.stage_ids.filter((x) => x !== s.id) : [...form.stage_ids, s.id],
                        )
                      }
                      className={`rounded-full border px-3 py-1 text-sm transition ${on ? "border-primary bg-primary/10 font-bold" : "bg-card hover:bg-muted"}`}
                    >
                      {s.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <Label>بداية التنفيذ (بعد)</Label>
            <Input
              type="date"
              value={form.eval_start}
              onChange={(e) => set("eval_start", e.target.value)}
            />
          </div>
          <div>
            <Label>نهاية التقييم</Label>
            <div className="flex items-center gap-2">
              <Input
                type="date"
                disabled={form.ongoing}
                value={form.eval_end}
                onChange={(e) => set("eval_end", e.target.value)}
              />
              <label className="flex shrink-0 items-center gap-1 text-sm">
                <input
                  type="checkbox"
                  checked={form.ongoing}
                  onChange={(e) => set("ongoing", e.target.checked)}
                />{" "}
                حتى اليوم
              </label>
            </div>
          </div>
          <div>
            <Label>الهدف (نسبة تحسن %) — اختياري</Label>
            <Input
              type="number"
              min={1}
              max={100}
              value={form.target_percent}
              onChange={(e) => set("target_percent", e.target.value)}
            />
          </div>
          <div className="flex items-end gap-2">
            <Button onClick={save}>حفظ</Button>
            <Button
              variant="outline"
              onClick={() => {
                setForm(null);
                setEditId(null);
              }}
            >
              إلغاء
            </Button>
          </div>
        </div>
      )}
      <div className="student-initiative-layout grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="student-initiative-list space-y-2">
          {(list.data ?? []).length === 0 && (
            <p className="rounded-xl border p-4 text-sm text-muted-foreground">
              لا توجد مبادرات بعد.
            </p>
          )}
          {(list.data ?? []).map((i) => (
            <button
              key={i.id}
              onClick={() => {
                setSelected(i.id);
                setForm(null);
                setEditId(null);
              }}
              className={`student-initiative-item w-full rounded-xl border p-3 text-right transition ${current?.id === i.id ? "border-primary bg-primary/5" : "bg-card hover:bg-muted"}`}
            >
              <div className="font-bold">{i.title}</div>
              <div className="text-xs text-muted-foreground">
                {DOMAINS[i.domain]} — {scopeName(i)}
              </div>
              <div className="text-xs text-muted-foreground">
                {i.eval_start} ← {i.eval_end ?? "حتى اليوم"}
              </div>
            </button>
          ))}
        </div>
        {current && (
          <div className="min-w-0 space-y-4">
            <div className="student-initiative-detail-head flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-4">
              <div>
                <h3 className="text-lg font-black">{current.title}</h3>
                <p className="text-xs text-muted-foreground">
                  {current.archive_baseline_id ? "الفترة المؤرشفة" : "الفترة السابقة تلقائيًا"}:{" "}
                  {results.data?.baseStart ?? "…"} – {results.data?.baseEnd ?? "…"} (
                  {results.data?.dBefore ?? "…"} يوم) • التقييم: {current.eval_start} –{" "}
                  {current.eval_end ?? "اليوم"} ({results.data?.dAfter ?? "…"} يوم)
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!results.data}
                  onClick={() => setArchiveOpen(true)}
                >
                  <Archive className="size-4" />
                  حفظ في ذاكرة المدرسة
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setBaselineOpen(true);
                    setBaselineId(current.archive_baseline_id ?? "");
                    setBaselineFrom(current.archive_base_start ?? "");
                    setBaselineTo(current.archive_base_end ?? "");
                  }}
                >
                  مقارنة ببيانات مؤرشفة
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void print()}
                  disabled={!results.data || printing || letterhead.isLoading}
                >
                  <Printer className="size-4" /> {printing ? "تجهيز التقرير…" : "حفظ PDF للطباعة"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!results.data}
                  onClick={() => setReportOpen(true)}
                >
                  <FileBarChart2 className="size-4" /> التقرير الإحصائي
                </Button>
                {current.created_by === userId && (
                  <>
                    <Button size="sm" variant="outline" onClick={() => startEdit(current)}>
                      <Pencil className="size-4" />
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => remove(current)}>
                      <Trash2 className="size-4" />
                    </Button>
                  </>
                )}
              </div>
            </div>
            {current.domain === "discipline" && (
              <section className="space-y-3 border-y py-4" aria-label="احتساب المخالفات">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Label htmlFor="include-violations" className="font-bold">
                    احتساب المخالفات في المبادرة
                  </Label>
                  <Switch
                    id="include-violations"
                    checked={current.include_violations !== false}
                    disabled={current.created_by !== userId || updatingViolations}
                    onCheckedChange={(v) => void updateViolations({ include_violations: v })}
                  />
                </div>
                {current.include_violations !== false && (
                  <>
                    <Label>طريقة احتساب المخالفات</Label>
                    <Select
                      value={current.violation_count_mode ?? "students"}
                      disabled={current.created_by !== userId || updatingViolations}
                      onValueChange={(v: "students" | "records") =>
                        void updateViolations({ violation_count_mode: v })
                      }
                    >
                      <SelectTrigger aria-label="طريقة احتساب المخالفات">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="students">
                          نسبة الطلاب — دون تكرار الطالب في اليوم
                        </SelectItem>
                        <SelectItem value="records">
                          عدد إدخالات المعلمين — مقارنة المتوسط اليومي
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </>
                )}
                <p className="text-xs text-muted-foreground">
                  أعداد المخالفات تتأثر بكثافة رصد المعلمين؛ الاستبعاد يخص المخالفات فقط ولا يحذف
                  سجلاتها الأصلية.
                </p>
              </section>
            )}
            {results.isError && (
              <p className="text-sm text-destructive">
                تعذر تحميل إحصاءات المبادرة.{" "}
                <Button size="sm" variant="outline" onClick={() => void results.refetch()}>
                  إعادة المحاولة
                </Button>
              </p>
            )}
            {results.isLoading && (
              <p className="text-sm text-muted-foreground">جارٍ حساب الأثر...</p>
            )}
            {results.data &&
              (() => {
                const r = results.data;
                const cnt = {
                  improved: r.rows.filter((x) => x.status === "improved").length,
                  flat: r.rows.filter((x) => x.status === "flat").length,
                  declined: r.rows.filter((x) => x.status === "declined").length,
                };
                return (
                  <>
                    {goal && (
                      <div className="rounded-xl border bg-card p-4">
                        <div className="mb-2 flex flex-wrap justify-between gap-2 text-sm">
                          <span>
                            الهدف: تحسن {goal.main.label} بنسبة {goal.target}%
                          </span>
                          <b>
                            المتحقق {Math.max(0, goal.achieved).toFixed(1)}%{" "}
                            {goal.met ? "✓ تحقق الهدف" : `— ${goal.pct.toFixed(0)}% من الهدف`}
                          </b>
                        </div>
                        <div className="h-3 rounded-full bg-muted">
                          <div
                            className="h-3 rounded-full bg-primary"
                            style={{ width: `${goal.pct}%` }}
                          />
                        </div>
                      </div>
                    )}
                    <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_220px]">
                      <div className="rounded-xl border bg-card p-4">
                        <h4 className="mb-2 font-black">التحليل</h4>
                        <ul className="list-disc space-y-1.5 pr-5 text-sm leading-7">
                          {analysisLines(r, focusKeys).map((l) => (
                            <li key={l}>{l}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="flex flex-col items-center gap-2 rounded-xl border bg-card p-4 text-center">
                        <h4 className="font-black">توزيع المؤشرات</h4>
                        <Svg
                          html={pieSvg(
                            [
                              { value: cnt.improved, color: "var(--success)" },
                              { value: cnt.flat, color: "var(--muted-foreground)" },
                              { value: cnt.declined, color: "var(--destructive)" },
                            ],
                            130,
                          )}
                        />
                        <div className="flex flex-wrap justify-center gap-3 text-xs">
                          <span>
                            <span className="text-success">■</span> تحسن {cnt.improved}
                          </span>
                          <span>
                            <span className="text-muted-foreground">■</span> ثابت {cnt.flat}
                          </span>
                          <span>
                            <span className="text-destructive">■</span> تراجع {cnt.declined}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {r.rows.map((x) => (
                        <div
                          key={x.key}
                          className={`rounded-xl border bg-card p-4 ${focusKeys.includes(x.key) ? "ring-1 ring-primary/40" : ""}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold">{x.label}</span>
                            <span
                              className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${x.status === "flat" || x.status === "unknown" ? "bg-muted text-muted-foreground" : x.status === "improved" ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive"}`}
                            >
                              {x.status === "flat" || x.status === "unknown" ? (
                                <Minus className="size-3.5" />
                              ) : x.status === "improved" ? (
                                <ArrowUp className="size-3.5" />
                              ) : (
                                <ArrowDown className="size-3.5" />
                              )}
                              {STATUS_TEXT[x.status]}
                              {x.status !== "flat" &&
                                x.status !== "unknown" &&
                                ` ${Math.abs(x.imp).toFixed(1)}%`}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">{x.hint}</p>
                          {x.recordMode ? (
                            <div className="my-4 grid grid-cols-2 gap-3 text-center">
                              <div>
                                <p className="text-xs text-muted-foreground">متوسط الإدخالات قبل</p>
                                <b className="text-xl">{x.avgBefore.toFixed(1)}</b>
                              </div>
                              <div>
                                <p className="text-xs text-muted-foreground">متوسط الإدخالات بعد</p>
                                <b className="text-xl">{x.avgAfter.toFixed(1)}</b>
                              </div>
                            </div>
                          ) : (
                            <div className="mt-2 flex justify-around text-foreground">
                              <Svg
                                html={donutSvg(
                                  x.rb,
                                  "var(--muted-foreground)",
                                  "var(--muted)",
                                  "قبل",
                                  92,
                                )}
                              />
                              <Svg
                                className="text-primary"
                                html={donutSvg(x.ra, "var(--primary)", "var(--muted)", "بعد", 92)}
                              />
                            </div>
                          )}
                          <div className="mt-2 flex justify-between text-xs text-muted-foreground">
                            <span>
                              العدد قبل: <b className="text-foreground">{x.before}</b>
                            </span>
                            <span>
                              {x.recordMode
                                ? "إدخالات المعلمين"
                                : `الفرق: ${x.diff.toFixed(1)} نقطة`}
                            </span>
                            <span>
                              العدد بعد: <b className="text-foreground">{x.after}</b>
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                    {r.violationsIncluded && (
                      <section className="space-y-3 border-y py-4">
                        <h4 className="font-bold">أيام المخالفات — قبل وبعد</h4>
                        <div className="grid gap-4 md:grid-cols-2">
                          {(
                            [
                              ["قبل", r.violationDaysBefore],
                              ["بعد", r.violationDaysAfter],
                            ] as const
                          ).map(([label, days]) => (
                            <div key={label} className="min-w-0">
                              <h5 className="mb-2 font-bold">{label}</h5>
                              <div className="max-h-72 overflow-y-auto">
                                {days.map((d) => (
                                  <div
                                    key={d.date}
                                    className="flex flex-wrap items-center justify-between gap-2 border-b py-2 text-sm"
                                  >
                                    <span>{d.date}</span>
                                    <span>{d.count} إدخالات</span>
                                    <span>{d.excluded ? "مستبعد" : "محتسب"}</span>
                                    {current.created_by === userId && (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        disabled={updatingViolations}
                                        onClick={() => toggleViolationDay(d.date)}
                                      >
                                        {d.excluded ? "إرجاع اليوم" : "استبعاد اليوم"}
                                      </Button>
                                    )}
                                  </div>
                                ))}
                                {!days.length && (
                                  <p className="text-sm text-muted-foreground">
                                    لا توجد أيام مؤهلة
                                  </p>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <span className="text-sm font-bold">
                            الأيام المستبعدة من المخالفات فقط:
                          </span>
                          {r.violationExcluded.length === 0 ? (
                            <span className="text-sm">لا يوجد</span>
                          ) : (
                            r.violationExcluded.map((date) => (
                              <Button
                                key={date}
                                size="sm"
                                variant="outline"
                                disabled={current.created_by !== userId || updatingViolations}
                                onClick={() => toggleViolationDay(date)}
                              >
                                {date} — إرجاع
                              </Button>
                            ))
                          )}
                        </div>
                      </section>
                    )}
                    {r.impact && (
                      <section className="space-y-4 border-y py-4">
                        <h4 className="font-bold">تفاصيل إدخالات المعلمين ومتابعاتهم</h4>
                        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                          {Object.entries(impactCategories).map(([key, label]) => (
                            <div key={key} className="border-b p-2 text-sm">
                              <b>{label}</b>
                              <div className="flex justify-between text-muted-foreground">
                                <span>قبل: {r.impact?.before.counts[key] ?? 0}</span>
                                <span>بعد: {r.impact?.after.counts[key] ?? 0}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                        <h4 className="font-bold">المعلمون — الإدخالات والمتابعة قبل وبعد</h4>
                        <div className="overflow-auto">
                          <table className="w-full text-sm">
                            <thead>
                              <tr>
                                <th className="p-2 text-right">المعلم</th>
                                <th>قبل</th>
                                <th>بعد</th>
                                <th>أيام النشاط بعد</th>
                                <th>الطلاب بعد</th>
                              </tr>
                            </thead>
                            <tbody>
                              {[...r.impact.after.rows]
                                .sort(
                                  (a, b) => b.total - a.total || a.name.localeCompare(b.name, "ar"),
                                )
                                .map((t) => (
                                  <tr key={t.id} className="border-t">
                                    <td className="p-2 font-bold">{t.name}</td>
                                    <td className="text-center">
                                      {r.impact?.before.rows.find((b) => b.id === t.id)?.total ?? 0}
                                    </td>
                                    <td className="text-center">{t.total}</td>
                                    <td className="text-center">{t.activeDays}</td>
                                    <td className="text-center">{t.students}</td>
                                  </tr>
                                ))}
                            </tbody>
                          </table>
                        </div>
                      </section>
                    )}
                    <DailyCompare
                      key={current.id}
                      metric={
                        current.domain === "teacher_impact"
                          ? "teacherEntries"
                          : current.domain === "discipline"
                            ? "absence"
                            : current.domain === "tanafas"
                              ? "tanafas"
                              : "positive"
                      }
                      before={r.daysBefore}
                      after={r.daysAfter}
                      excluded={r.excluded}
                      onToggle={current.created_by === userId ? toggleDay : undefined}
                    />
                    {current.domain !== "teacher_impact" && (
                      <p className="text-xs text-muted-foreground">
                        جميع النسب من 100٪ ومحسوبة على {r.students} طالبًا في النطاق. «نسبة التحسن»
                        تقيس ما تحقق من التحسن الممكن ولا تتجاوز 100٪. الدوام الأحد–الخميس مع
                        استبعاد الإجازات والسجلات الملغاة والأيام التي غيابها صفر أو لم تُرصد.
                      </p>
                    )}
                  </>
                );
              })()}
          </div>
        )}
      </div>
      <Dialog open={archiveOpen} onOpenChange={(v) => !archiveBusy && setArchiveOpen(v)}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>حفظ تقرير المبادرة</DialogTitle>
            <DialogDescription>{current?.title}</DialogDescription>
          </DialogHeader>
          <Select value={archiveYearId} onValueChange={setArchiveYearId}>
            <SelectTrigger aria-label="عام حفظ التقرير">
              <SelectValue placeholder="اختر العام" />
            </SelectTrigger>
            <SelectContent>
              {archiveYears.data
                ?.filter((y) => !y.closed_at)
                .map((y) => (
                  <SelectItem key={y.id} value={y.id}>
                    {y.label}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
          {archiveYears.isError && (
            <p className="text-destructive">لا تملك صلاحية الأرشفة أو تعذر تحميل الأعوام</p>
          )}
          {!archiveYears.isLoading && !archiveYears.data?.some((y) => !y.closed_at) && (
            <p>لا يوجد عام مفتوح؛ أضف عامًا من ذاكرة المدرسة.</p>
          )}
          <Button disabled={archiveBusy || !archiveYearId} onClick={() => void archiveReport()}>
            {archiveBusy ? "حفظ التقرير والبيانات والمرفقات…" : "أرشفة التقرير وبياناته"}
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog open={baselineOpen} onOpenChange={(v) => !archiveBusy && setBaselineOpen(v)}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>مصدر المقارنة السابقة</DialogTitle>
            <DialogDescription>بيانات محفوظة من عام سابق</DialogDescription>
          </DialogHeader>
          <Select
            value={baselineYearId}
            onValueChange={(v) => {
              setBaselineYearId(v);
              setBaselineId("");
              setBaselineFrom("");
              setBaselineTo("");
            }}
          >
            <SelectTrigger aria-label="عام المقارنة">
              <SelectValue placeholder="اختر العام" />
            </SelectTrigger>
            <SelectContent>
              {archiveYears.data?.map((y) => (
                <SelectItem key={y.id} value={y.id}>
                  {y.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={baselineId} onValueChange={setBaselineId}>
            <SelectTrigger aria-label="نسخة المقارنة">
              <SelectValue placeholder="اختر نسخة بيانات مكتملة" />
            </SelectTrigger>
            <SelectContent>
              {archiveEntries.data
                ?.filter((e) => e.kind === "snapshot" && e.ready_at)
                .map((e) => (
                  <SelectItem key={e.id} value={e.id}>
                    {e.title}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
          <Label htmlFor="baseline-from">بداية الفترة السابقة</Label>
          <Input
            id="baseline-from"
            type="date"
            value={baselineFrom}
            onChange={(e) => setBaselineFrom(e.target.value)}
          />
          <Label htmlFor="baseline-to">نهاية الفترة السابقة</Label>
          <Input
            id="baseline-to"
            type="date"
            value={baselineTo}
            onChange={(e) => setBaselineTo(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            تُستخدم صفوف الطلاب وقت الأرشفة ونسب كل فترة؛ قد يختلف الطلاب وأيام الرصد.
          </p>
          <Button disabled={archiveBusy || !baselineId} onClick={() => void saveBaseline()}>
            اعتماد المقارنة المؤرشفة
          </Button>
          <Button variant="outline" disabled={archiveBusy} onClick={() => void saveBaseline(true)}>
            العودة للمقارنة التلقائية
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent className="max-w-5xl" dir="rtl">
          <DialogHeader>
            <DialogTitle>التقرير الإحصائي — {current?.title}</DialogTitle>
            <DialogDescription>أعداد ونسب المبادرة قبل التنفيذ وبعده</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              <Button
                size="sm"
                variant={!detailedReport ? "default" : "outline"}
                onClick={() => setDetailedReport(false)}
              >
                ملخص النتائج
              </Button>
              <Button
                size="sm"
                variant={detailedReport ? "default" : "outline"}
                onClick={() => setDetailedReport(true)}
              >
                تقرير تفصيلي
              </Button>
            </div>
            <Button onClick={() => void print()} disabled={printing || letterhead.isLoading}>
              <Printer className="size-4" />
              {printing ? "تجهيز التقرير…" : "حفظ PDF للطباعة"}
            </Button>
          </div>
          <iframe
            title="معاينة التقرير الإحصائي"
            srcDoc={reportHtml}
            sandbox="allow-same-origin"
            className="h-[65vh] w-full rounded-lg border bg-card"
          />
          <p className="text-xs text-muted-foreground">
            يُفتح ملف PDF جاهزًا للطباعة، بلا تاريخ يضيفه المتصفح.
          </p>
        </DialogContent>
      </Dialog>
    </Module>
  );
}

function DailyCompare({
  metric,
  before,
  after,
  excluded,
  onToggle,
}: {
  metric: "absence" | "positive" | "tanafas" | "teacherEntries";
  before: Day[];
  after: Day[];
  excluded: string[];
  onToggle?: ((date: string) => void) | undefined;
}) {
  const k = metric;
  const label =
    k === "absence"
      ? "الحضور والغياب"
      : k === "tanafas"
        ? "تنافس"
        : k === "teacherEntries"
          ? "إدخالات المعلمين ومتابعاتهم"
          : "السلوك الإيجابي والشارات";
  const isAbs = k === "absence";
  const wb = weekdayAvg(before, k),
    wa = weekdayAvg(after, k);
  const mx = Math.max(...wb.map((v) => v ?? 0), ...wa.map((v) => v ?? 0), 0.0001);
  const fmt = (v: number | null) => (v === null ? "—" : `${v.toFixed(1)}${isAbs ? "%" : ""}`);
  const pairs = pairComparisonDays(before, after);
  const rows = DAY_NAMES.map((n, i) => {
    const b = wb[i] ?? null,
      a = wa[i] ?? null;
    const st =
      a === null || b === null
        ? null
        : Math.abs(a - b) < 0.05
          ? "flat"
          : (isAbs ? a < b : a > b)
            ? "improved"
            : "declined";
    return { n, b, a, st: st as "improved" | "declined" | "flat" | null };
  });
  const avgOf = (ds: Day[]) =>
    ds.length ? ds.reduce((s, d) => s + (d[k] ?? 0), 0) / ds.length : 0;
  const DayCol = ({ title, ds, tone }: { title: string; ds: Day[]; tone: string }) => {
    const dmx = Math.max(...ds.map((d) => d[k] ?? 0), 0.0001);
    return (
      <div className="min-w-0 rounded-lg border">
        <div className="flex justify-between bg-muted px-3 py-2 text-xs font-bold">
          <span>{title}</span>
          <span>
            المتوسط: {avgOf(ds).toFixed(1)}
            {isAbs ? "%" : ""}
          </span>
        </div>
        <div className="max-h-72 overflow-y-auto">
          {ds.length === 0 && (
            <p className="p-3 text-xs text-muted-foreground">لا توجد أيام دراسية.</p>
          )}
          {ds.map((d) => (
            <div
              key={d.date}
              className="grid grid-cols-[56px_80px_minmax(0,1fr)_40px_auto] items-center gap-2 border-t px-3 py-1.5 text-xs"
            >
              <span className="font-bold">{DAY_NAMES[d.wd]}</span>
              <span className="text-muted-foreground">{d.date}</span>
              <div className="h-2 rounded bg-muted">
                <div
                  className={`h-2 rounded ${tone}`}
                  style={{ width: `${((d[k] ?? 0) / dmx) * 100}%` }}
                />
              </div>
              <b className="text-left">{isAbs ? `${d.absenceCount}` : d[k]}</b>
              {onToggle && (
                <button
                  type="button"
                  title="استبعاد هذا اليوم من الحساب"
                  onClick={() => onToggle(d.date)}
                  className="rounded border px-1.5 text-[10px] text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                >
                  استبعاد
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  };
  return (
    <div className="space-y-4 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-black">المقارنة بين الأيام</h4>
        <span className="text-sm font-bold">{label}</span>
      </div>
      <p className="text-xs text-muted-foreground">
        {isAbs
          ? "متوسط نسبة الطلاب الغائبين في كل يوم من أيام الأسبوع. الأقل أفضل."
          : `متوسط عدد إدخالات ${label} في كل يوم من أيام الأسبوع. الأعلى أفضل.`}
      </p>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted text-xs">
            <tr>
              <th className="p-2 text-right">اليوم</th>
              <th className="p-2">قبل</th>
              <th className="p-2">بعد</th>
              <th className="p-2">الفرق</th>
              <th className="p-2">الحالة</th>
              <th className="hidden p-2 sm:table-cell w-1/3">المقارنة</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.n} className="border-t">
                <td className="p-2 font-bold">{d.n}</td>
                <td className="p-2 text-center">{fmt(d.b)}</td>
                <td className="p-2 text-center font-bold">{fmt(d.a)}</td>
                <td className="p-2 text-center">
                  {d.a === null || d.b === null
                    ? "—"
                    : `${d.a - d.b > 0 ? "+" : ""}${(d.a - d.b).toFixed(1)}`}
                </td>
                <td className="p-2 text-center">
                  {d.st ? (
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-bold ${d.st === "improved" ? "bg-success/15 text-success" : d.st === "declined" ? "bg-destructive/15 text-destructive" : "bg-muted text-muted-foreground"}`}
                    >
                      {STATUS_TEXT[d.st]}
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="hidden p-2 sm:table-cell">
                  <div className="space-y-1">
                    <div className="h-2 rounded bg-muted">
                      <div
                        className="h-2 rounded bg-muted-foreground/40"
                        style={{ width: `${((d.b ?? 0) / mx) * 100}%` }}
                      />
                    </div>
                    <div className="h-2 rounded bg-muted">
                      <div
                        className="h-2 rounded bg-primary"
                        style={{ width: `${((d.a ?? 0) / mx) * 100}%` }}
                      />
                    </div>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-xs">
          <thead className="bg-muted">
            <tr>
              <th className="p-2">اليوم السابق</th>
              <th className="p-2">قبل</th>
              <th className="p-2">يوم التنفيذ</th>
              <th className="p-2">بعد</th>
              <th className="p-2">الفرق</th>
            </tr>
          </thead>
          <tbody>
            {pairs.map((p, i) => (
              <tr key={i} className="border-t">
                <td className="p-2 text-center">
                  {p.before ? `${DAY_NAMES[p.before.wd]} ${p.before.date}` : "لا يوجد يوم مقابل"}
                </td>
                <td className="p-2 text-center">{p.before ? fmt(p.before[k] ?? 0) : "—"}</td>
                <td className="p-2 text-center">
                  {p.after ? `${DAY_NAMES[p.after.wd]} ${p.after.date}` : "لا يوجد يوم مقابل"}
                </td>
                <td className="p-2 text-center">{p.after ? fmt(p.after[k] ?? 0) : "—"}</td>
                <td className="p-2 text-center">
                  {p.before && p.after
                    ? `${((p.after[k] ?? 0) - (p.before[k] ?? 0)).toFixed(1)}${isAbs ? " نقطة" : ""}`
                    : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex gap-4 text-xs text-muted-foreground">
        <span>
          <span className="inline-block size-2.5 rounded bg-muted-foreground/40" /> قبل
        </span>
        <span>
          <span className="inline-block size-2.5 rounded bg-primary" /> بعد
        </span>
      </div>
      <div className="rounded-lg border border-dashed p-3 text-xs">
        <p className="font-bold">الأيام المستبعدة من الحساب ({excluded.length})</p>
        <p className="mb-2 text-muted-foreground">
          استبعد الأيام الاستثنائية فقط (اختبارات، رحلة، ظرف جوي، تعطل نظام...). الأيام المستبعدة لا
          تظهر في التقرير المطبوع.
        </p>
        <div className="flex flex-wrap gap-1.5">
          {excluded.length === 0 && <span className="text-muted-foreground">لا يوجد</span>}
          {excluded.map((d) => (
            <span key={d} className="flex items-center gap-1 rounded-full bg-muted px-2 py-0.5">
              {DAY_NAMES[new Date(`${d}T12:00:00`).getDay()] ?? ""} {d}
              {onToggle && (
                <button
                  type="button"
                  onClick={() => onToggle(d)}
                  className="font-bold text-primary"
                >
                  إرجاع
                </button>
              )}
            </span>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-bold">
          يومًا بيوم {isAbs ? "(عدد الطلاب الغائبين)" : `(عدد إدخالات ${label})`}
        </p>
        <div className="grid gap-3 md:grid-cols-2">
          <DayCol title="قبل — فترة الأساس" ds={before} tone="bg-muted-foreground/40" />
          <DayCol title="بعد — فترة التنفيذ" ds={after} tone="bg-primary" />
        </div>
      </div>
    </div>
  );
}
