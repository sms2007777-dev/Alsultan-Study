import { StudentWhatsAppName } from "@/components/guardian-whatsapp-button";
import { gradeOrderOf } from "@/lib/school-data";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookOpenCheck,
  CalendarRange,
  CalendarX2,
  ClipboardCheck,
  ClipboardList,
  ClipboardPenLine,
  Clock3,
  FileDown,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  GraduationCap,
  Printer,
  ShieldCheck,
  Sparkles,
  UserRoundCheck,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTable, Loading, Module } from "@/components/shared-ui";
import { getReportsData, readTeacherPoints, defaultTeacherPoints } from "@/lib/people-data";
import { supabase } from "@/integrations/supabase/client";
import { downloadOfficialReport, printOfficialReport } from "@/lib/official-pdf";
import {
  logicalAbsenceDays,
  logicalAbsenceDeduction,
  logicalFullDayAbsences,
  logicalPeriodAbsences,
} from "@/lib/attendance-analytics";

type ReportKind =
  | "attendance"
  | "absence-detail"
  | "absence-by-class"
  | "no-absence"
  | "lateness"
  | "positive"
  | "violations"
  | "violations-by-class"
  | "cases"
  | "student"
  | "monthly"
  | "teachers"
  | "teacher-classes"
  | "teacher-custom"
  | "class-violations"
  | "permits"
  | "notes";
const labels: Record<ReportKind, string> = {
  attendance: "تقرير الغياب",
  "absence-detail": "تقرير الغياب المفصل حسب الموعد",
  "absence-by-class": "تقرير الغياب حسب الصف والفصل",
  "no-absence": "تقرير الطلاب بدون غياب",
  lateness: "تقرير التأخر",
  positive: "تقرير السلوك الإيجابي",
  violations: "تقرير المخالفات",
  "violations-by-class": "تقرير المخالفات اليومية والأسبوعية والشهرية لكل فصل",
  cases: "تقرير الإحالات",
  student: "التقرير الشامل للطالب",
  monthly: "التقرير الشهري للطالب",
  teachers: "تقرير تفاعل المعلمين",
  "teacher-custom": "تقرير المعلمين المخصص (الدرجات والغياب والتأخر)",
  "teacher-classes": "تقرير المعلمين وفصولهم",
  "class-violations": "تقرير مخالفات الفصل",
  permits: "تقرير الاستئذان",
  notes: "تقرير الملاحظات",
};

const reportKindMeta: Record<ReportKind, { icon: typeof ClipboardCheck; tone: string }> = {
  attendance: { icon: ClipboardCheck, tone: "tone-teal" },
  "absence-detail": { icon: CalendarX2, tone: "tone-ruby" },
  "absence-by-class": { icon: Users, tone: "tone-sapphire" },
  "no-absence": { icon: Award, tone: "tone-gold" },
  lateness: { icon: Clock3, tone: "tone-amber" },
  positive: { icon: Sparkles, tone: "tone-emerald" },
  violations: { icon: AlertTriangle, tone: "tone-ruby" },
  "violations-by-class": { icon: BarChart3, tone: "tone-amethyst" },
  cases: { icon: FolderKanban, tone: "tone-royal" },
  student: { icon: UserRoundCheck, tone: "tone-sapphire" },
  monthly: { icon: CalendarRange, tone: "tone-aqua" },
  teachers: { icon: GraduationCap, tone: "tone-teal" },
  "teacher-custom": { icon: ClipboardList, tone: "tone-amethyst" },
  "teacher-classes": { icon: BookOpenCheck, tone: "tone-royal" },
  "class-violations": { icon: ShieldCheck, tone: "tone-navy-gold" },
  permits: { icon: ClipboardPenLine, tone: "tone-aqua" },
  notes: { icon: FileText, tone: "tone-slate" },
};
const permitTypeText: Record<string, string> = {
  enter_class: "السماح له بدخول الفصل",
  early_leave: "السماح له بالخروج المبكر من المدرسة",
  late_entry: "السماح له بالدخول المتأخر للمدرسة",
  visit_admin: "السماح له بالاستئذان لمراجعة الإدارة",
  received_by_guardian: "تم استلام الطالب من ولي أمره",
};
const permitTime = (value: string | null | undefined) => {
  if (!value) return "—";
  const [h, m] = value.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return value;
  return new Intl.DateTimeFormat("ar-SA", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "UTC",
  }).format(new Date(Date.UTC(2000, 0, 1, h, m)));
};
const monthLabel = (month: string) =>
  month
    ? new Intl.DateTimeFormat("ar-SA", { month: "long", year: "numeric" }).format(
        new Date(`${month}-01T00:00:00`),
      )
    : "—";
function termLabel(month: string) {
  const m = Number(month.slice(5, 7));
  if (!m) return "—";
  if (m >= 8 && m <= 11) return "الفصل الدراسي الأول";
  if (m === 12 || m <= 3) return "الفصل الدراسي الثاني";
  return "الفصل الدراسي الثالث";
}

export function DetailedReportsView() {
  const query = useQuery({ queryKey: ["detailed-reports"], queryFn: getReportsData });
  const [kind, setKind] = useState<ReportKind>("attendance");
  const [studentId, setStudentId] = useState("all");
  const [classId, setClassId] = useState("all");
  const data = query.data;
  const students = useMemo(
    () => data?.students.filter((s) => classId === "all" || s.class_id === classId) ?? [],
    [data, classId],
  );
  const studentName = (id: string) => data?.students.find((s) => s.id === id)?.full_name ?? "—";
  const className = (id: string | null) => data?.classes.find((c) => c.id === id)?.name ?? "—";
  const include = (id: string) =>
    studentId === "all" ? students.some((s) => s.id === id) : id === studentId;
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [gradeId, setGradeId] = useState("all");
  const [teacherSearch, setTeacherSearch] = useState("");
  const weightsQuery = useQuery({
    queryKey: ["teacher-point-weights"],
    queryFn: async () => {
      const { data } = await supabase
        .from("motivation_settings")
        .select("teacher_points")
        .limit(1)
        .maybeSingle();
      return readTeacherPoints(data?.teacher_points);
    },
  });
  const weights = weightsQuery.data;
  const grades = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of data?.classes ?? []) {
      const g = (c.grades as { name?: string } | null)?.name;
      if (c.grade_id && g) m.set(c.grade_id, g);
    }
    return [...m.entries()].map(([id, name]) => ({ id, name }));
  }, [data]);
  const filteredClasses = useMemo(
    () => (data?.classes ?? []).filter((c) => gradeId === "all" || c.grade_id === gradeId),
    [data, gradeId],
  );
  const monthly = kind === "monthly" || kind === "teachers" || kind === "class-violations";
  const inMonth = (date: string) => date.slice(0, 7) === month;
  const holidayDates = new Set((data?.holidays ?? []).map((h) => h.holiday_date));
  const inRange = (date: string) =>
    !holidayDates.has(date.slice(0, 10)) &&
    (monthly
      ? inMonth(date)
      : (!from || date.slice(0, 10) >= from) && (!to || date.slice(0, 10) <= to));
  const duration = (total: number) => {
    const h = Math.floor(total / 60);
    return h ? `${h} ساعة و${total % 60} دقيقة` : `${total} دقيقة`;
  };
  const report = useMemo(() => {
    if (!data) return { headers: [] as string[], rows: [] as (string | number)[][], total: "" };
    const clsOf = (r: { class_id?: string | null; student_id?: string | null }) =>
      r.class_id ?? data.students.find((s) => s.id === r.student_id)?.class_id ?? null;
    const clsKey = (id: string | null) => {
      const c = data.classes.find((x) => x.id === id);
      return {
        g: gradeOrderOf((c?.grades as { name?: string } | null)?.name),
        n: c?.name ?? "\uffff",
      };
    };
    const byClassDate = <T extends { class_id?: string | null; student_id?: string | null }>(
      rows: T[],
      dateOf: (r: T) => string,
    ) =>
      [...rows].sort((a, b) => {
        const ka = clsKey(clsOf(a)),
          kb = clsKey(clsOf(b));
        return (
          ka.g - kb.g ||
          ka.n.localeCompare(kb.n, "ar") ||
          dateOf(b).localeCompare(dateOf(a)) ||
          studentName(a.student_id ?? "").localeCompare(studentName(b.student_id ?? ""), "ar")
        );
      });
    if (kind === "attendance") {
      const items = byClassDate(
        data.attendance.filter(
          (r) => r.status !== "present" && include(r.student_id) && inRange(r.attendance_date),
        ),
        (r) => r.attendance_date,
      );
      const days = logicalAbsenceDays(items);
      const periods = logicalPeriodAbsences(items);
      return {
        studentIds: items.map((r) => r.student_id),
        headers: [
          "الطالب",
          "الفصل",
          "التاريخ",
          "نوع العذر",
          "نوع الغياب",
          "الحصة",
          "درجة الحسم",
          "الملاحظات",
        ],
        rows: items.map((r) => [
          studentName(r.student_id),
          className(r.class_id),
          r.attendance_date,
          r.status === "excused" ? "بعذر" : "بدون عذر",
          (r.absence_type ?? "full_day") === "period" ? "حصة دراسية" : "يوم كامل",
          r.period_number ? `الحصة ${r.period_number}` : "—",
          r.deduction_points ?? 0,
          r.reason ?? "—",
        ]),
        total: `أيام الغياب الفعلية: ${days.length} · حصص الغياب: ${periods.length} · عمليات التسجيل: ${items.length} · بعذر: ${days.filter((r) => r.status === "excused").length} · بدون عذر: ${days.filter((r) => r.status === "absent").length} · مجموع الحسم: ${logicalAbsenceDeduction(items)}`,
      };
    }
    if (kind === "lateness") {
      const items = byClassDate(
        data.lateness.filter((r) => include(r.student_id) && inRange(r.late_date)),
        (r) => r.late_date,
      );
      return {
        studentIds: items.map((r) => r.student_id),
        headers: [
          "الطالب",
          "الفصل",
          "التاريخ",
          "نوع العذر",
          "نوع التأخر",
          "الحصة",
          "مدة التأخر",
          "درجة الحسم",
          "الملاحظات",
        ],
        rows: items.map((r) => [
          studentName(r.student_id),
          className(r.class_id),
          r.late_date,
          r.excused ? "بعذر" : "بدون عذر",
          r.late_type === "class" ? "عن حصة" : "عن الطابور",
          r.period_number ? `الحصة ${r.period_number}` : "—",
          duration(r.minutes_late),
          r.deduction_points ?? 0,
          r.reason ?? "—",
        ]),
        total: `إجمالي التأخر: ${items.length} · بعذر: ${items.filter((r) => r.excused).length} · بدون عذر: ${items.filter((r) => !r.excused).length} · المدة: ${duration(items.reduce((s, r) => s + r.minutes_late, 0))} · مجموع الحسم: ${items.reduce((s, r) => s + (r.deduction_points ?? 0), 0)}`,
      };
    }
    if (kind === "positive") {
      const items = byClassDate(
        data.positives.filter((r) => include(r.student_id) && inRange(r.awarded_at)),
        (r) => r.awarded_at,
      );
      return {
        studentIds: items.map((r) => r.student_id),
        headers: ["الطالب", "السلوك", "النقاط", "التاريخ"],
        rows: items.map((r) => [
          studentName(r.student_id),
          r.category,
          r.points,
          r.awarded_at.slice(0, 10),
        ]),
        total: `عدد السجلات: ${items.length} · مجموع النقاط: ${items.reduce((s, r) => s + r.points, 0)}`,
      };
    }
    if (kind === "violations") {
      const items = byClassDate(
        data.violations.filter((r) => include(r.student_id) && inRange(r.occurred_at)),
        (r) => r.occurred_at,
      );
      return {
        studentIds: items.map((r) => r.student_id),
        headers: ["الطالب", "المخالفة", "الدرجة", "درجة الحسم", "الحالة", "التاريخ"],
        rows: items.map((r) => [
          studentName(r.student_id),
          r.category,
          r.violation_degree ?? "—",
          r.deduction_points ?? 0,
          r.status,
          r.occurred_at.slice(0, 10),
        ]),
        total: `إجمالي المخالفات: ${items.length} · مجموع الحسم: ${items.reduce((s, r) => s + (r.deduction_points ?? 0), 0)}`,
      };
    }
    if (kind === "permits" || kind === "notes") {
      const wanted = kind === "permits" ? "permit" : "note";
      const items = byClassDate(
        (data.permits ?? []).filter(
          (r) => r.kind === wanted && include(r.student_id) && inRange(r.entry_date),
        ),
        (r) => r.entry_date,
      );
      const recorder = (id: string) => data.profiles.find((p) => p.id === id)?.full_name ?? "—";
      if (kind === "permits")
        return {
          headers: ["الطالب", "الفصل", "التاريخ", "وقت الخروج", "نوع الإذن", "ملاحظة", "المسجّل"],
          rows: items.map((r) => [
            studentName(r.student_id),
            className(
              r.class_id ?? data.students.find((s) => s.id === r.student_id)?.class_id ?? null,
            ),
            r.entry_date,
            permitTime(r.exit_time),
            permitTypeText[r.permit_type ?? ""] ?? "—",
            r.note ?? "—",
            recorder(r.recorded_by),
          ]),
          total: `إجمالي الأذونات: ${items.length}`,
        };
      return {
        headers: ["الطالب", "الفصل", "التاريخ", "نص الملاحظة", "المسجّل"],
        rows: items.map((r) => [
          studentName(r.student_id),
          className(
            r.class_id ?? data.students.find((s) => s.id === r.student_id)?.class_id ?? null,
          ),
          r.entry_date,
          r.note ?? "—",
          recorder(r.recorded_by),
        ]),
        total: `إجمالي الملاحظات: ${items.length}`,
      };
    }
    if (kind === "cases") {
      const items = byClassDate(
        data.cases.filter((r) => include(r.student_id) && inRange(r.occurred_at)),
        (r) => r.occurred_at,
      );
      return {
        headers: ["الطالب", "نوع الحالة", "سبب الإحالة", "المعلم المحيل", "الحالة", "التاريخ"],
        rows: items.map((r) => [
          studentName(r.student_id),
          r.case_type,
          r.referral_reason ?? r.title,
          r.profiles?.full_name ?? "—",
          r.status,
          r.occurred_at.slice(0, 10),
        ]),
        total: `إجمالي الإحالات: ${items.length} · المفتوحة: ${items.filter((r) => !["resolved", "closed"].includes(r.status)).length}`,
      };
    }
    if (kind === "monthly") {
      const badgePoints = (id: string) =>
        data.badges
          .filter((b) => b.student_id === id && inRange(b.awarded_at))
          .reduce((s, b) => s + (b.points_granted ?? 0), 0);
      const net = (id: string) => {
        const pos =
          data.positives
            .filter((r) => r.student_id === id && inRange(r.awarded_at))
            .reduce((s, r) => s + r.points, 0) + badgePoints(id);
        const attendance = data.attendance.filter(
          (r) => r.student_id === id && r.status !== "present" && inRange(r.attendance_date),
        );
        const ded =
          data.violations
            .filter((r) => r.student_id === id && inRange(r.occurred_at))
            .reduce((s, r) => s + (r.deduction_points ?? 0), 0) +
          logicalAbsenceDeduction(attendance) +
          data.lateness
            .filter((r) => r.student_id === id && inRange(r.late_date))
            .reduce((s, r) => s + (r.deduction_points ?? 0), 0);
        return { pos, ded, net: pos - ded };
      };
      const selected = byClassDate(
        students
          .filter((s) => studentId === "all" || s.id === studentId)
          .map((s) => ({ ...s, student_id: s.id })),
        () => "",
      );
      const rankOf = (s: { id: string; class_id: string | null }) => {
        const peers = data.students
          .filter((p) => p.class_id === s.class_id)
          .map((p) => ({ id: p.id, net: net(p.id).net }))
          .sort((a, b) => b.net - a.net);
        return peers.findIndex((p) => p.id === s.id) + 1;
      };
      const rows = selected.map((s) => {
        const n = net(s.id);
        const att = logicalAbsenceDays(
          data.attendance.filter(
            (r) => r.student_id === s.id && r.status !== "present" && inRange(r.attendance_date),
          ),
        );
        const late = data.lateness.filter((r) => r.student_id === s.id && inRange(r.late_date));
        const badges = data.badges.filter((b) => b.student_id === s.id && inRange(b.awarded_at));
        return [
          s.full_name,
          className(s.class_id),
          monthLabel(month),
          termLabel(month),
          att.filter((r) => r.status === "excused").length,
          att.filter((r) => r.status === "absent").length,
          late.length,
          duration(late.reduce((sum, r) => sum + r.minutes_late, 0)),
          data.violations.filter((r) => r.student_id === s.id && inRange(r.occurred_at)).length,
          n.pos,
          badges.length,
          badges.map((b) => b.badge_title).join("، ") || "—",
          n.ded,
          n.net,
          `${rankOf(s)} من ${data.students.filter((p) => p.class_id === s.class_id).length}`,
        ] as (string | number)[];
      });
      return {
        headers: [
          "الطالب",
          "الفصل",
          "الشهر",
          "الفصل الدراسي",
          "غياب بعذر",
          "غياب بدون عذر",
          "مرات التأخر",
          "مدة التأخر",
          "عدد المخالفات",
          "نقاط التحفيز",
          "عدد الشارات",
          "الشارات",
          "إجمالي الحسم",
          "صافي النقاط",
          "الترتيب في الفصل",
        ],
        rows,
        total: `${monthLabel(month)} · ${termLabel(month)} · عدد الطلاب: ${rows.length} · صافي النقاط: ${rows.reduce((s, r) => s + Number(r[13]), 0)}`,
      };
    }
    if (kind === "violations-by-class") {
      const today = new Date();
      const todayStr = today.toISOString().slice(0, 10);
      const weekStart = new Date(today);
      weekStart.setDate(today.getDate() - today.getDay());
      const weekStartStr = weekStart.toISOString().slice(0, 10);
      const monthStr = todayStr.slice(0, 7);
      const scopedClasses = byClassDate(
        data.classes
          .filter((c) => classId === "all" || c.id === classId)
          .map((c) => ({ ...c, class_id: c.id })),
        () => "",
      );
      const classOf = (sid: string) => data.students.find((s) => s.id === sid)?.class_id ?? null;
      const rows = scopedClasses
        .map((c) => {
          const mine = data.violations.filter(
            (r) => classOf(r.student_id) === c.id && inRange(r.occurred_at),
          );
          const daily = mine.filter((r) => r.occurred_at.slice(0, 10) === todayStr);
          const weekly = mine.filter((r) => r.occurred_at.slice(0, 10) >= weekStartStr);
          const monthlyItems = mine.filter((r) => r.occurred_at.slice(0, 7) === monthStr);
          const details =
            mine
              .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
              .map(
                (r) =>
                  `${studentName(r.student_id)}: ${r.category} (${r.occurred_at.slice(0, 10)})`,
              )
              .join(" — ") || "لا توجد سجلات";
          return [
            (c.grades as { name?: string } | null)?.name ?? "—",
            c.name,
            daily.length,
            weekly.length,
            monthlyItems.length,
            mine.length,
            details,
          ] as (string | number)[];
        })
        .sort((a, b) => Number(b[5]) - Number(a[5]));
      return {
        headers: [
          "الصف",
          "الفصل",
          "مخالفات اليوم",
          "مخالفات الأسبوع",
          "مخالفات الشهر",
          "الإجمالي",
          "تفاصيل السجلات",
        ],
        rows,
        total: `اليوم: ${rows.reduce((s, r) => s + Number(r[2]), 0)} · الأسبوع: ${rows.reduce((s, r) => s + Number(r[3]), 0)} · الشهر: ${rows.reduce((s, r) => s + Number(r[4]), 0)} · الإجمالي: ${rows.reduce((s, r) => s + Number(r[5]), 0)}`,
      };
    }
    if (kind === "class-violations") {
      const scoped = students;
      const countOf = (id: string) =>
        data.violations.filter((r) => r.student_id === id && inRange(r.occurred_at)).length;
      const ranked = [...scoped].sort(
        (a, b) => countOf(b.id) - countOf(a.id) || a.full_name.localeCompare(b.full_name, "ar"),
      );
      const rows = ranked.map((s, index) => {
        const items = data.violations.filter(
          (r) => r.student_id === s.id && inRange(r.occurred_at),
        );
        return [
          index + 1,
          s.full_name,
          className(s.class_id),
          items.length,
          items.reduce((sum, r) => sum + (r.deduction_points ?? 0), 0),
          items.map((r) => r.category).join("، ") || "—",
          monthLabel(month),
          termLabel(month),
        ] as (string | number)[];
      });
      return {
        headers: [
          "الترتيب",
          "الطالب",
          "الفصل",
          "عدد المخالفات",
          "درجات الحسم",
          "أنواع المخالفات",
          "الشهر",
          "الفصل الدراسي",
        ],
        rows,
        total: `${classId === "all" ? "كل الفصول" : className(classId)} · ${monthLabel(month)} · ${termLabel(month)} · إجمالي المخالفات: ${rows.reduce((s, r) => s + Number(r[3]), 0)}`,
      };
    }
    if (kind === "absence-detail") {
      const gradeOf = (id: string | null) =>
        (data.classes.find((c) => c.id === id)?.grades as { name?: string } | null)?.name ?? "—";
      const recorder = (id: string | null) =>
        data.profiles.find((p) => p.id === id)?.full_name ?? "—";
      const items = byClassDate(
        data.attendance.filter(
          (r) => r.status !== "present" && include(r.student_id) && inRange(r.attendance_date),
        ),
        (r) => r.attendance_date,
      );
      const timeOf = (v: string | null | undefined) =>
        v
          ? new Intl.DateTimeFormat("ar-SA", { hour: "2-digit", minute: "2-digit" }).format(
              new Date(v),
            )
          : "—";
      return {
        studentIds: items.map((r) => r.student_id),
        headers: [
          "الطالب",
          "الصف",
          "الفصل",
          "التاريخ",
          "الموعد",
          "وقت الرصد",
          "نوع العذر",
          "السبب",
          "درجة الحسم",
          "الراصد",
        ],
        rows: items.map((r) => [
          studentName(r.student_id),
          gradeOf(r.class_id),
          className(r.class_id),
          r.attendance_date,
          (r.absence_type ?? "full_day") === "period"
            ? `الحصة ${r.period_number ?? "—"}`
            : "يوم كامل",
          timeOf((r as { recorded_at?: string | null }).recorded_at),
          r.status === "excused" ? "بعذر" : "بدون عذر",
          r.reason ?? "—",
          r.deduction_points ?? 0,
          recorder(r.recorded_by),
        ]),
        total: `عمليات التسجيل: ${items.length} · أيام الغياب الفعلية: ${logicalAbsenceDays(items).length} · غياب يوم كامل: ${logicalFullDayAbsences(items).length} · حصص فعلية: ${logicalPeriodAbsences(items).length} · مجموع الحسم: ${logicalAbsenceDeduction(items)}`,
      };
    }
    if (kind === "absence-by-class") {
      const items = data.attendance.filter(
        (r) => r.status !== "present" && include(r.student_id) && inRange(r.attendance_date),
      );
      const scopedClasses = data.classes.filter((c) => classId === "all" || c.id === classId);
      const rows = scopedClasses
        .map((c) => {
          const mine = items.filter((r) => r.class_id === c.id);
          const full = logicalFullDayAbsences(mine);
          const per = logicalPeriodAbsences(mine);
          const periodsText =
            [...new Set(per.map((r) => r.period_number).filter(Boolean))]
              .sort((a, b) => Number(a) - Number(b))
              .map((p) => `الحصة ${p}`)
              .join("، ") || "—";
          const days = logicalAbsenceDays(mine);
          return [
            (c.grades as { name?: string } | null)?.name ?? "—",
            c.name,
            full.length,
            per.length,
            periodsText,
            new Set(mine.map((r) => r.student_id)).size,
            days.filter((r) => r.status === "excused").length,
            days.filter((r) => r.status === "absent").length,
            logicalAbsenceDeduction(mine),
          ] as (string | number)[];
        })
        .filter((r) => Number(r[2]) || Number(r[3]));
      return {
        headers: [
          "الصف",
          "الفصل",
          "غياب يوم كامل",
          "غياب حصص",
          "الحصص المفقودة",
          "عدد الطلاب",
          "بعذر",
          "بدون عذر",
          "مجموع الحسم",
        ],
        rows,
        total: `عدد الفصول: ${rows.length} · يوم كامل: ${rows.reduce((s, r) => s + Number(r[2]), 0)} · حصص: ${rows.reduce((s, r) => s + Number(r[3]), 0)}`,
      };
    }

    if (kind === "no-absence") {
      const absentIds = new Set(
        data.attendance
          .filter((r) => r.status !== "present" && inRange(r.attendance_date))
          .map((r) => r.student_id),
      );
      const scoped = byClassDate(
        students
          .filter((s) => !absentIds.has(s.id) && (studentId === "all" || s.id === studentId))
          .map((s) => ({ ...s, student_id: s.id })),
        () => "",
      );
      const gradeOf = (id: string | null) =>
        (data.classes.find((c) => c.id === id)?.grades as { name?: string } | null)?.name ?? "—";
      const rows = scoped.map(
        (s, index) =>
          [
            index + 1,
            s.full_name,
            s.student_number ?? "—",
            gradeOf(s.class_id),
            className(s.class_id),
            "بدون غياب",
          ] as (string | number)[],
      );
      return {
        headers: ["م", "الطالب", "رقم الطالب", "الصف", "الفصل", "الحالة"],
        rows,
        total: `عدد الطلاب بدون غياب: ${rows.length} من ${students.length}`,
      };
    }
    if (kind === "teacher-custom") {
      const w = weights ?? defaultTeacherPoints;
      const classById = new Map(data.classes.map((c) => [c.id, c]));
      const classLabel = (cid: string) => {
        const c = classById.get(cid);
        return c ? `${(c.grades as { name?: string } | null)?.name ?? "—"} / ${c.name}` : "—";
      };
      const ids = new Set<string>();
      data.assignments.forEach((a) => ids.add(a.staff_id));
      data.attendance.forEach((r) => r.recorded_by && ids.add(r.recorded_by));
      data.lateness.forEach((r) => r.recorded_by && ids.add(r.recorded_by));
      const rows = [...ids]
        .map((id) => {
          const mine = data.assignments.filter((a) => a.staff_id === id);
          const scoped = mine.filter((a) => {
            const c = classById.get(a.class_id);
            if (!c) return false;
            if (classId !== "all" && a.class_id !== classId) return false;
            if (gradeId !== "all" && c.grade_id !== gradeId) return false;
            return true;
          });
          const att = data.attendance.filter(
            (r) => r.recorded_by === id && inRange(r.attendance_date),
          );
          const late = data.lateness.filter((r) => r.recorded_by === id && inRange(r.late_date));
          const pos = data.positives.filter((r) => r.awarded_by === id && inRange(r.awarded_at));
          const viol = data.violations.filter(
            (r) => r.reported_by === id && inRange(r.occurred_at),
          );
          const perm = (data.permits ?? []).filter(
            (r) => r.recorded_by === id && inRange(r.entry_date),
          );
          const refs = data.cases.filter((r) => r.referred_by === id && inRange(r.occurred_at));
          const activeDays = new Set([
            ...att.map((r) => r.attendance_date),
            ...late.map((r) => r.late_date),
            ...pos.map((r) => r.awarded_at.slice(0, 10)),
            ...viol.map((r) => r.occurred_at.slice(0, 10)),
            ...perm.map((r) => r.entry_date),
            ...refs.map((r) => r.occurred_at.slice(0, 10)),
          ]).size;
          const total =
            att.length + late.length + pos.length + viol.length + perm.length + refs.length;
          const points =
            att.length * w.attendance +
            late.length * w.lateness +
            viol.length * w.violation +
            pos.length * w.positive +
            perm.length * w.permit +
            refs.length * w.referral +
            activeDays * w.activeDay;
          const name = data.profiles.find((p) => p.id === id)?.full_name ?? "—";
          const classText =
            [
              ...new Set(
                (gradeId === "all" && classId === "all" ? mine : scoped).map((a) =>
                  classLabel(a.class_id),
                ),
              ),
            ].join("، ") || "—";
          return {
            id,
            name,
            points,
            att: att.length,
            late: late.length,
            pos: pos.length,
            viol: viol.length,
            refs: refs.length,
            activeDays,
            total,
            classText,
            matchScope: gradeId === "all" && classId === "all" ? true : scoped.length > 0,
          };
        })
        .filter((r) => r.matchScope && r.name.includes(teacherSearch.trim()))
        .sort((a, b) => b.points - a.points || b.total - a.total);
      return {
        headers: [
          "المعلم",
          "الصفوف والفصول المسندة",
          "الدرجات",
          "رصد الغياب",
          "رصد التأخر",
          "سلوك إيجابي",
          "مخالفات",
          "إحالات",
          "أيام المتابعة",
          "إجمالي الإدخالات",
        ],
        rows: rows.map((r) => [
          r.name,
          r.classText,
          r.points,
          r.att,
          r.late,
          r.pos,
          r.viol,
          r.refs,
          r.activeDays,
          r.total,
        ]),
        total: `عدد المعلمين: ${rows.length} · إجمالي الدرجات: ${rows.reduce((s2, r) => s2 + r.points, 0)} · الغياب: ${rows.reduce((s2, r) => s2 + r.att, 0)} · التأخر: ${rows.reduce((s2, r) => s2 + r.late, 0)}`,
      };
    }
    if (kind === "teachers") {
      const items = data.positives.filter(
        (r) =>
          inRange(r.awarded_at) &&
          (classId === "all" || students.some((s) => s.id === r.student_id)),
      );
      const map = new Map<string, { records: number; points: number; studentIds: Set<string> }>();
      items.forEach((r) => {
        const key = r.awarded_by ?? "—";
        const entry = map.get(key) ?? { records: 0, points: 0, studentIds: new Set<string>() };
        entry.records += 1;
        entry.points += r.points;
        entry.studentIds.add(r.student_id);
        map.set(key, entry);
      });
      const ranked = [...map.entries()].sort(
        (a, b) => b[1].records - a[1].records || b[1].points - a[1].points,
      );
      const teacherName = (id: string) => data.profiles.find((p) => p.id === id)?.full_name ?? "—";
      return {
        headers: [
          "الترتيب",
          "المعلم",
          "عدد سجلات السلوك الإيجابي",
          "مجموع النقاط",
          "عدد الطلاب المستفيدين",
          "الفصل",
          "الشهر",
          "الفصل الدراسي",
        ],
        rows: ranked.map(([id, v], index) => [
          index + 1,
          teacherName(id),
          v.records,
          v.points,
          v.studentIds.size,
          classId === "all" ? "كل الفصول" : className(classId),
          monthLabel(month),
          termLabel(month),
        ]),
        total: `عدد المعلمين: ${ranked.length} · إجمالي السجلات: ${items.length} · مجموع النقاط: ${items.reduce((s, r) => s + r.points, 0)}`,
      };
    }
    if (kind === "teacher-classes") {
      const teacherIds = [...new Set((data.assignments ?? []).map((a) => a.staff_id))];
      const rows = teacherIds
        .map((id) => {
          const myClassIds = (data.assignments ?? [])
            .filter((a) => a.staff_id === id && (classId === "all" || a.class_id === classId))
            .map((a) => a.class_id);
          const mySubjects =
            (data.staffSubjects ?? [])
              .filter((s) => s.staff_id === id)
              .map((s) => s.subjects?.name)
              .filter(Boolean)
              .join("، ") || "—";
          const myStudents = data.students.filter(
            (s) => s.class_id && myClassIds.includes(s.class_id),
          );
          const ids = new Set(myStudents.map((s) => s.id));
          const att = logicalAbsenceDays(
            data.attendance.filter(
              (r) => ids.has(r.student_id) && r.status !== "present" && inRange(r.attendance_date),
            ),
          );
          const late = data.lateness.filter((r) => ids.has(r.student_id) && inRange(r.late_date));
          const pos = data.positives.filter((r) => ids.has(r.student_id) && inRange(r.awarded_at));
          const viol = data.violations.filter(
            (r) => ids.has(r.student_id) && inRange(r.occurred_at),
          );
          const homeroom =
            (data.assignments ?? [])
              .filter((a) => a.staff_id === id && a.is_homeroom)
              .map((a) => className(a.class_id))
              .join("، ") || "—";
          return {
            count: myClassIds.length,
            row: [
              data.profiles.find((p) => p.id === id)?.full_name ?? "—",
              mySubjects,
              myClassIds.map((c) => className(c)).join("، ") || "—",
              homeroom,
              myStudents.length,
              att.filter((r) => r.status === "absent").length,
              att.filter((r) => r.status === "excused").length,
              late.length,
              duration(late.reduce((sum, r) => sum + r.minutes_late, 0)),
              pos.length,
              pos.reduce((sum, r) => sum + r.points, 0),
              viol.length,
              viol.reduce((sum, r) => sum + (r.deduction_points ?? 0), 0),
            ] as (string | number)[],
          };
        })
        .filter((r) => r.count > 0)
        .map((r) => r.row)
        .sort((a, b) => Number(b[4]) - Number(a[4]));
      return {
        headers: [
          "المعلم",
          "المواد المسندة",
          "الفصول المسندة",
          "فصل الريادة",
          "عدد الطلاب",
          "غياب بدون عذر",
          "غياب بعذر",
          "مرات التأخر",
          "مدة التأخر",
          "سجلات السلوك الإيجابي",
          "نقاط السلوك الإيجابي",
          "عدد المخالفات",
          "درجات الحسم",
        ],
        rows,
        total: `عدد المعلمين: ${rows.length} · إجمالي الطلاب المسندين: ${rows.reduce((s, r) => s + Number(r[4]), 0)}`,
      };
    }
    const selected = students.filter((s) => studentId === "all" || s.id === studentId);
    return {
      headers: [
        "الطالب",
        "الفصل",
        "الغياب بعذر",
        "الغياب بدون عذر",
        "مرات التأخر",
        "مدة التأخر",
        "النقاط الإيجابية",
        "المخالفات",
        "إجمالي الحسم",
      ],
      rows: selected.map((s) => {
        const rawAtt = data.attendance.filter(
          (r) => r.student_id === s.id && r.status !== "present" && inRange(r.attendance_date),
        );
        const att = logicalAbsenceDays(rawAtt);
        const late = data.lateness.filter((r) => r.student_id === s.id && inRange(r.late_date));
        const viol = data.violations.filter((r) => r.student_id === s.id && inRange(r.occurred_at));
        const deduction =
          logicalAbsenceDeduction(rawAtt) +
          late.reduce((sum, r) => sum + (r.deduction_points ?? 0), 0) +
          viol.reduce((sum, r) => sum + (r.deduction_points ?? 0), 0);
        return [
          s.full_name,
          className(s.class_id),
          att.filter((r) => r.status === "excused").length,
          att.filter((r) => r.status === "absent").length,
          late.length,
          duration(late.reduce((sum, r) => sum + r.minutes_late, 0)),
          data.positives
            .filter((r) => r.student_id === s.id && inRange(r.awarded_at))
            .reduce((sum, r) => sum + r.points, 0),
          viol.length,
          deduction,
        ];
      }),
      total: `عدد الطلاب: ${selected.length}`,
    };
  }, [data, kind, studentId, classId, students, from, to, month, gradeId, teacherSearch, weights]);
  async function excel() {
    const XLSX = await import("xlsx");
    const sheet = XLSX.utils.aoa_to_sheet([report.headers, ...report.rows]);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "التقرير");
    XLSX.writeFile(book, `${labels[kind]}.xlsx`);
  }
  const officialReportOptions = () => ({
    title: labels[kind],
    schoolName: data?.school?.name ?? null,
    academicYear: data?.school?.academic_year_label ?? null,
    subtitle: monthly
      ? `${monthLabel(month)} — ${termLabel(month)}`
      : `${from || "البداية"} إلى ${to || "اليوم"}`,
    headers: report.headers,
    rows: report.rows,
    summary: [report.total],
  });
  async function pdf() {
    await downloadOfficialReport(officialReportOptions());
  }
  async function print() {
    await printOfficialReport(officialReportOptions());
  }

  if (query.isLoading) return <Loading />;
  return (
    <Module
      title="التقارير التفصيلية"
      subtitle="تقارير مستقلة للغياب والتأخر والسلوك والمخالفات، حسب الطالب أو الفصل"
    >
      <div className="report-kind-grid mb-5" role="group" aria-label="نوع التقرير">
        {(Object.entries(labels) as [ReportKind, string][]).map(([value, label]) => {
          const { icon: Icon, tone } = reportKindMeta[value];
          const selected = kind === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={selected}
              onClick={() => setKind(value)}
              className={`report-kind-card${selected ? " is-selected" : ""}`}
            >
              <span className={`app-icon-tile ${tone}`} style={{ width: "2.5rem", height: "2.5rem" }}>
                <Icon className="size-5" />
              </span>
              <span className="min-w-0">{label}</span>
            </button>
          );
        })}
      </div>
      <div className="student-detailed-report-filters luxury-toolbar mb-5 grid gap-3 p-4 md:grid-cols-3">
        {kind === "teacher-custom" && (
          <div>
            <Label>الصف</Label>
            <Select
              value={gradeId}
              onValueChange={(v) => {
                setGradeId(v);
                setClassId("all");
              }}
            >
              <SelectTrigger className="mt-2">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الصفوف</SelectItem>
                {grades.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    {g.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <div>
          <Label>الفصل</Label>
          <Select
            value={classId}
            onValueChange={(v) => {
              setClassId(v);
              setStudentId("all");
            }}
          >
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الفصول</SelectItem>
              {filteredClasses.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {kind !== "teacher-custom" && (
          <div>
            <Label>الطالب</Label>
            <Select value={studentId} onValueChange={setStudentId}>
              <SelectTrigger className="mt-2">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الطلاب</SelectItem>
                {students.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.full_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        {kind === "teacher-custom" && (
          <div>
            <Label>بحث باسم المعلم</Label>
            <input
              className="mt-2 h-9 w-full rounded-md border bg-background px-2"
              value={teacherSearch}
              onChange={(e) => setTeacherSearch(e.target.value)}
              placeholder="اسم المعلم"
            />
          </div>
        )}
      </div>
      <div className="student-detailed-report-actions export-actions mb-4">
        <Button className="export-btn export-excel" onClick={excel}>
          <FileSpreadsheet /> Excel
        </Button>
        <Button variant="outline" className="export-btn export-pdf" onClick={pdf}>
          <FileDown /> PDF
        </Button>
        <Button variant="outline" className="export-btn export-print" onClick={print}>
          <Printer /> طباعة
        </Button>
        {monthly ? (
          <>
            <Label>الشهر</Label>
            <input
              type="month"
              className="h-9 rounded-md border bg-background px-2"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            />
            <span className="text-sm text-muted-foreground">{termLabel(month)}</span>
          </>
        ) : (
          <>
            <Label>من تاريخ</Label>
            <input
              type="date"
              className="h-9 rounded-md border bg-background px-2"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
            <Label>إلى تاريخ</Label>
            <input
              type="date"
              className="h-9 rounded-md border bg-background px-2"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </>
        )}
        <span className="student-detailed-report-total mr-auto font-bold">{report.total}</span>
      </div>
      <div className="student-detailed-report-table">
        <DataTable
        headers={report.headers}
        rows={report.rows.map((row, index) => {
          const id = "studentIds" in report ? report.studentIds?.[index] : undefined;
          return row.map((cell, column) =>
            column === 0 && id ? (
              <StudentWhatsAppName
                key="student"
                studentId={id}
                studentName={String(cell)}
                details={`${labels[kind]}\n${report.headers
                  .slice(1)
                  .map((header, i) => `${header}: ${row[i + 1] ?? "—"}`)
                  .join("\n")}`}
              />
            ) : (
              cell
            ),
          );
        })}
        />
      </div>
    </Module>
  );
}
