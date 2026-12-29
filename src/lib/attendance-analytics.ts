export type AttendanceAnalyticsRow = {
  id?: string;
  student_id: string;
  class_id?: string | null;
  attendance_date: string;
  status: string;
  absence_type?: string | null;
  period_number?: number | null;
  deduction_points?: number | null;
  is_cancelled?: boolean;
};

export const isAbsenceRow = (row: AttendanceAnalyticsRow) =>
  !row.is_cancelled && row.status !== "present";
export const isPeriodAbsence = (row: AttendanceAnalyticsRow) =>
  (row.absence_type ?? "full_day") === "period";
export const dailyAbsenceKey = (row: AttendanceAnalyticsRow) =>
  `${row.student_id}|${row.attendance_date}`;
export const periodAbsenceKey = (row: AttendanceAnalyticsRow) =>
  `${dailyAbsenceKey(row)}|${row.period_number ?? "unknown"}`;

function mergeLogicalRow<T extends AttendanceAnalyticsRow>(current: T | undefined, incoming: T): T {
  if (!current) return incoming;
  const status = current.status === "absent" || incoming.status === "absent" ? "absent" : "excused";
  const deduction = Math.max(current.deduction_points ?? 0, incoming.deduction_points ?? 0);
  return { ...current, status, deduction_points: deduction };
}

function uniqueBy<T extends AttendanceAnalyticsRow>(rows: T[], key: (row: T) => string) {
  const map = new Map<string, T>();
  for (const row of rows.filter(isAbsenceRow))
    map.set(key(row), mergeLogicalRow(map.get(key(row)), row));
  return [...map.values()];
}

/** طالب واحد في اليوم، مهما تعددت عمليات التسجيل أو أنواع الغياب. */
export function logicalAbsenceDays<T extends AttendanceAnalyticsRow>(rows: T[]) {
  return uniqueBy(rows, dailyAbsenceKey);
}

/** غياب اليوم الكامل فقط، مرة واحدة للطالب في التاريخ. */
export function logicalFullDayAbsences<T extends AttendanceAnalyticsRow>(rows: T[]) {
  return uniqueBy(
    rows.filter((row) => !isPeriodAbsence(row)),
    dailyAbsenceKey,
  );
}

/** كل حصة مرة واحدة للطالب في التاريخ، مهما تعدد المسجلون. */
export function logicalPeriodAbsences<T extends AttendanceAnalyticsRow>(rows: T[]) {
  return uniqueBy(rows.filter(isPeriodAbsence), periodAbsenceKey);
}

export function logicalAbsenceDeduction<T extends AttendanceAnalyticsRow>(rows: T[]) {
  return [...logicalFullDayAbsences(rows), ...logicalPeriodAbsences(rows)].reduce(
    (sum, row) => sum + (row.deduction_points ?? 0),
    0,
  );
}
