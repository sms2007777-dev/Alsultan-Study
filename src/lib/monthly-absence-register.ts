import type { AbsenceReportRecord, AbsenceReportStudent } from "./class-absence-report";

export const HIJRI_MONTHS = [
  "محرم",
  "صفر",
  "ربيع الأول",
  "ربيع الآخر",
  "جمادى الأولى",
  "جمادى الآخرة",
  "رجب",
  "شعبان",
  "رمضان",
  "شوال",
  "ذو القعدة",
  "ذو الحجة",
];
export type DateRange = { starts_on: string; ends_on: string };
export type RegisterDay = {
  date: string;
  label: string;
  weekday: string;
  recording: "observed" | "unobserved" | "future";
};
export type RegisterRow = {
  id: string;
  name: string;
  number: number;
  absentDates: string[];
  total: number;
};
export type MonthlyRegister = {
  days: RegisterDay[];
  rows: RegisterRow[];
  absentStudents: number;
  withoutAbsence: number;
  totalAbsences: number;
  mostAbsent: RegisterRow[];
  unobservedDates: string[];
};
export type MonthlyRegisterMeta = {
  schoolName: string;
  gradeName: string;
  className: string;
  monthLabel: string;
  yearLabel: string;
  termLabel: string;
  principalName?: string;
  vicePrincipalName?: string;
  issueDate?: string;
};
const hijri = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
  timeZone: "UTC",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});
const weekday = new Intl.DateTimeFormat("ar-SA", { timeZone: "UTC", weekday: "short" });

export function todayRiyadh(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Riyadh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function monthlyRegisterTitle(gradeName: string, monthLabel: string): string {
  const grade = gradeName.trim() || "الفصل";
  return `سجل غياب طلاب ${grade} – شهر ${monthLabel}`;
}

export function hijriDateParts(iso: string) {
  const date = new Date(`${iso}T12:00:00Z`);
  if (!Number.isFinite(date.getTime())) return { year: 0, month: 0, day: 0 };
  const parts = hijri.formatToParts(date);
  const value = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { year: value("year"), month: value("month"), day: value("day") };
}
export function datesInRange(from: string, to: string): string[] {
  const dates: string[] = [];
  const date = new Date(`${from}T12:00:00Z`);
  if (!Number.isFinite(date.getTime()) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return dates;
  for (let n = 0; n < 740 && date.toISOString().slice(0, 10) <= to; n += 1) {
    dates.push(date.toISOString().slice(0, 10));
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return dates;
}
export function hijriMonthOptions(range: DateRange) {
  const map = new Map<string, { key: string; label: string; from: string; to: string }>();
  for (const date of datesInRange(range.starts_on, range.ends_on)) {
    const p = hijriDateParts(date);
    const key = `${p.year}-${String(p.month).padStart(2, "0")}`;
    const old = map.get(key);
    map.set(key, {
      key,
      label: `${HIJRI_MONTHS[p.month - 1] ?? ""} ${p.year}هـ`,
      from: old?.from ?? date,
      to: date,
    });
  }
  return [...map.values()];
}
export function canAccessMonthlyRegister(role?: string): boolean {
  return role === "main_admin" || role === "principal" || role === "vice_principal";
}
export function buildMonthlyRegister(input: {
  students: AbsenceReportStudent[];
  records: AbsenceReportRecord[];
  observations: { class_id: string; attendance_date: string }[];
  classId: string;
  from: string;
  to: string;
  asOf: string;
  holidays: string[];
  year: DateRange;
  term?: DateRange;
  weeks: DateRange[];
  calendarOnly: boolean;
}): MonthlyRegister {
  const holidaySet = new Set(input.holidays);
  const dates = datesInRange(input.from, input.to).filter((date) => {
    const day = new Date(`${date}T12:00:00Z`).getUTCDay();
    return (
      day !== 5 &&
      day !== 6 &&
      !holidaySet.has(date) &&
      date >= input.year.starts_on &&
      date <= input.year.ends_on &&
      (!input.term || (date >= input.term.starts_on && date <= input.term.ends_on)) &&
      (!input.calendarOnly ||
        !input.weeks.length ||
        input.weeks.some((w) => date >= w.starts_on && date <= w.ends_on))
    );
  });
  const eligible = new Set(dates.filter((d) => d <= input.asOf));
  const students = [
    ...new Map(
      input.students
        .filter((s) => s.class_id === input.classId && (!s.status || s.status === "active"))
        .map((s) => [s.id, s]),
    ).values(),
  ].sort(
    (a, b) =>
      a.full_name.localeCompare(b.full_name, "ar", { sensitivity: "base", numeric: true }) ||
      a.id.localeCompare(b.id),
  );
  const studentIds = new Set(students.map((s) => s.id));
  const observed = new Set(
    input.observations
      .filter((o) => o.class_id === input.classId && eligible.has(o.attendance_date))
      .map((o) => o.attendance_date),
  );
  const byStudent = new Map<string, Set<string>>();
  for (const r of input.records) {
    if (
      r.class_id !== input.classId ||
      r.is_cancelled ||
      !eligible.has(r.attendance_date) ||
      !["absent", "excused"].includes(r.status) ||
      (r.absence_type ?? "full_day") !== "full_day"
    )
      continue;
    observed.add(r.attendance_date);
    if (!studentIds.has(r.student_id)) continue;
    const set = byStudent.get(r.student_id) ?? new Set<string>();
    set.add(r.attendance_date);
    byStudent.set(r.student_id, set);
  }
  const rows = students.map((s, i) => {
    const absentDates = [...(byStudent.get(s.id) ?? [])].sort();
    return { id: s.id, name: s.full_name, number: i + 1, absentDates, total: absentDates.length };
  });
  const days: RegisterDay[] = dates.map((date) => {
    const p = hijriDateParts(date);
    return {
      date,
      weekday: weekday.format(new Date(`${date}T12:00:00Z`)),
      label: `${p.day}/${p.month}`,
      recording: date > input.asOf ? "future" : observed.has(date) ? "observed" : "unobserved",
    };
  });
  const absentStudents = rows.filter((r) => r.total > 0).length;
  const max = Math.max(0, ...rows.map((r) => r.total));
  return {
    days,
    rows,
    absentStudents,
    withoutAbsence: rows.length - absentStudents,
    totalAbsences: rows.reduce((sum, r) => sum + r.total, 0),
    mostAbsent: max ? rows.filter((r) => r.total === max) : [],
    unobservedDates: days.filter((d) => d.recording === "unobserved").map((d) => d.date),
  };
}
export function paginateMonthlyRegister(
  report: MonthlyRegister,
  rowsPerPage = 18,
  maxDaysPerPage = 13,
) {
  const pages: { rows: RegisterRow[]; days: RegisterDay[]; dayPart: number; dayParts: number }[] =
    [];
  if (!report.days.length || !report.rows.length) return pages;
  const rowSize = Math.max(1, Math.floor(rowsPerPage));
  const maxDays = Math.max(1, Math.floor(maxDaysPerPage));
  const dayParts = Math.ceil(report.days.length / maxDays);
  const daySize = Math.ceil(report.days.length / dayParts);
  for (let d = 0; d < report.days.length; d += daySize) {
    for (let r = 0; r < report.rows.length; r += rowSize) {
      pages.push({
        rows: report.rows.slice(r, r + rowSize),
        days: report.days.slice(d, d + daySize),
        dayPart: Math.floor(d / daySize) + 1,
        dayParts,
      });
    }
  }
  return pages;
}
export function monthlyRegisterExcelRows(
  report: MonthlyRegister,
  meta?: Partial<MonthlyRegisterMeta>,
) {
  const headerRows: (string | number)[][] =
    meta?.gradeName && meta?.monthLabel
      ? [
          [monthlyRegisterTitle(meta.gradeName, meta.monthLabel)],
          [
            `المدرسة: ${meta.schoolName || "—"}`,
            `الفصل: ${meta.className || "—"}`,
            `العام الدراسي: ${meta.yearLabel || "—"}`,
            `الفصل الدراسي: ${meta.termLabel || "—"}`,
          ],
          [],
        ]
      : [];
  return [
    ...headerRows,
    ["م", "اسم الطالب", ...report.days.map((d) => `${d.weekday} ${d.label}`), "إجمالي الغياب"],
    [
      "",
      "حالة رصد الفصل",
      ...report.days.map((d) =>
        d.recording === "observed"
          ? "مكتمل"
          : d.recording === "future"
            ? "لم يحن موعده"
            : "لم يتم الرصد",
      ),
      "",
    ],
    ...report.rows.map((r) => [
      r.number,
      r.name,
      ...report.days.map((d) => (r.absentDates.includes(d.date) ? "غائب" : "")),
      r.total,
    ]),
  ];
}
