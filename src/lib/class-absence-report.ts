export type AbsenceReportStudent = {
  id: string;
  full_name: string;
  student_number: string;
  class_id: string | null;
  status?: string;
};
export type AbsenceReportClass = {
  id: string;
  name: string;
  grade_id: string | null;
  grades: { name: string; level_number?: number } | null;
};
export type AbsenceReportRecord = {
  student_id: string;
  class_id: string;
  attendance_date: string;
  status: string;
  absence_type: string | null;
  is_cancelled: boolean | null;
  reason: string | null;
  recorded_at?: string | null;
};

export function buildClassAbsenceReport(input: {
  students: AbsenceReportStudent[];
  classes: AbsenceReportClass[];
  records: AbsenceReportRecord[];
  observations: { class_id: string; attendance_date: string }[];
  from: string;
  to: string;
  holidays?: string[];
  gradeId?: string;
  classId?: string;
  asOf?: string;
}) {
  const asOf =
    input.asOf ??
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Riyadh",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  const end = input.to < asOf ? input.to : asOf;
  const holidays = new Set(input.holidays ?? []);
  const eligible = (date: string) => {
    const day = new Date(`${date}T00:00:00Z`).getUTCDay();
    return date >= input.from && date <= end && day !== 5 && day !== 6 && !holidays.has(date);
  };
  const classes = input.classes.filter(
    (c) =>
      (!input.gradeId || input.gradeId === "all" || c.grade_id === input.gradeId) &&
      (!input.classId || input.classId === "all" || c.id === input.classId),
  );
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const observed = new Set(
    input.observations
      .filter((o) => eligible(o.attendance_date))
      .map((o) => `${o.class_id}|${o.attendance_date}`),
  );
  const daysByStudent = new Map<
    string,
    Map<string, { date: string; excused: boolean; notes: string[]; recordedAt: string }>
  >();
  for (const r of input.records) {
    if (
      r.is_cancelled ||
      !eligible(r.attendance_date) ||
      !classMap.has(r.class_id) ||
      !["absent", "excused"].includes(r.status) ||
      (r.absence_type ?? "full_day") !== "full_day"
    )
      continue;
    observed.add(`${r.class_id}|${r.attendance_date}`);
    const days = daysByStudent.get(r.student_id) ?? new Map();
    const existing = days.get(r.attendance_date);
    const recordedAt = r.recorded_at ?? "";
    const notes = [
      ...new Set([...(existing?.notes ?? []), ...(r.reason?.trim() ? [r.reason.trim()] : [])]),
    ];
    days.set(r.attendance_date, {
      date: r.attendance_date,
      excused:
        existing && existing.recordedAt > recordedAt ? existing.excused : r.status === "excused",
      notes,
      recordedAt: existing && existing.recordedAt > recordedAt ? existing.recordedAt : recordedAt,
    });
    daysByStudent.set(r.student_id, days);
  }
  const schoolDates: string[] = [];
  const cursor = new Date(`${input.from}T00:00:00Z`);
  while (Number.isFinite(cursor.getTime()) && cursor.toISOString().slice(0, 10) <= end) {
    const date = cursor.toISOString().slice(0, 10);
    if (eligible(date)) schoolDates.push(date);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  const rows = input.students
    .filter((s) => classMap.has(s.class_id ?? "") && (!s.status || s.status === "active"))
    .map((s) => {
      const cls = classMap.get(s.class_id ?? "");
      const days = [...(daysByStudent.get(s.id)?.values() ?? [])].sort((a, b) =>
        b.date.localeCompare(a.date),
      );
      const observedDays = schoolDates.filter((date) =>
        observed.has(`${s.class_id}|${date}`),
      ).length;
      const unobservedDates = schoolDates.filter((date) => !observed.has(`${s.class_id}|${date}`));
      return {
        ...s,
        classLabel: `${cls?.grades?.name ?? "—"} / ${cls?.name ?? "—"}`,
        gradeOrder: cls?.grades?.level_number ?? 99,
        className: cls?.name ?? "",
        days,
        count: days.length,
        excused: days.filter((d) => d.excused).length,
        unexcused: days.filter((d) => !d.excused).length,
        observedDays,
        unobservedDays: unobservedDates.length,
        unobservedDates,
      };
    })
    .sort(
      (a, b) =>
        a.gradeOrder - b.gradeOrder ||
        a.className.localeCompare(b.className, "ar") ||
        a.full_name.localeCompare(b.full_name, "ar"),
    );
  return {
    rows,
    schoolDays: schoolDates.length,
    absentStudents: rows.filter((r) => r.count > 0).length,
    absenceDays: rows.reduce((sum, r) => sum + r.count, 0),
    excusedDays: rows.reduce((sum, r) => sum + r.excused, 0),
    unexcusedDays: rows.reduce((sum, r) => sum + r.unexcused, 0),
    unobservedClassDays: classes.reduce(
      (sum, c) => sum + schoolDates.filter((date) => !observed.has(`${c.id}|${date}`)).length,
      0,
    ),
  };
}

export function classAbsenceRecordingStatus(
  row: ReturnType<typeof buildClassAbsenceReport>["rows"][number],
) {
  if (row.unobservedDays)
    return `أيام بلا سجل غياب أو اعتماد «لا يوجد غياب» للفصل: ${row.unobservedDays} (${row.unobservedDates.join("، ")})`;
  if (!row.observedDays) return "لا توجد أيام دوام منقضية في الفترة";
  return row.count ? "رصد الفصل مكتمل" : "رصد الفصل مكتمل — لا يوجد غياب مسجل للطالب";
}

export function absenceReportExportRows(rows: ReturnType<typeof buildClassAbsenceReport>["rows"]) {
  return rows.flatMap((r, i) =>
    r.days.length
      ? r.days.map(
          (d, j) =>
            [
              j === 0 ? i + 1 : "",
              j === 0 ? r.full_name : "",
              j === 0 ? r.classLabel : "",
              j === 0 ? r.count : "",
              d.date,
              d.excused ? "يوجد عذر" : "لا يوجد عذر",
              d.notes.join("؛ ") || "—",
              j === 0 ? classAbsenceRecordingStatus(r) : "—",
            ] as (string | number)[],
        )
      : [[i + 1, r.full_name, r.classLabel, 0, "—", "—", "—", classAbsenceRecordingStatus(r)]],
  );
}
