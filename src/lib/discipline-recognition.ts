export type RecognitionStudent = {
  id: string;
  full_name: string;
  class_id: string | null;
  status: string;
};
export type RecognitionClass = {
  id: string;
  name: string;
  grades: { name: string; level_number?: number } | null;
};
type Week = { starts_on: string; ends_on: string };
type Event = { student_id: string; date: string; is_cancelled?: boolean | null };

export function recognitionDays(weeks: Week[], holidays: string[], today: string) {
  const days = new Set<string>();
  const excluded = new Set(holidays);
  for (const week of weeks) {
    const cursor = new Date(`${week.starts_on}T12:00:00Z`);
    while (cursor.toISOString().slice(0, 10) <= week.ends_on) {
      const day = cursor.toISOString().slice(0, 10);
      if (day <= today && ![5, 6].includes(cursor.getUTCDay()) && !excluded.has(day)) days.add(day);
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  }
  return [...days].sort();
}

export function buildRecognition(input: {
  students: RecognitionStudent[];
  classes: RecognitionClass[];
  days: string[];
  attendance: (Event & { status: string })[];
  lateness: Event[];
  violations: Event[];
  observations: { class_id: string; attendance_date: string }[];
  confirmedComplete?: boolean;
}) {
  const days = new Set(input.days);
  const excluded = new Set<string>();
  for (const event of [
    ...input.attendance.filter((r) => r.status !== "present"),
    ...input.lateness,
    ...input.violations,
  ]) {
    if (!event.is_cancelled && days.has(event.date)) excluded.add(event.student_id);
  }
  const observed = new Set(input.observations.map((r) => `${r.class_id}|${r.attendance_date}`));
  const classes = new Map(input.classes.map((c) => [c.id, c]));
  return input.students
    .filter((s) => s.status === "active")
    .map((s) => {
      const cls = classes.get(s.class_id ?? "");
      const missingDays = input.days.filter((day) => !observed.has(`${s.class_id}|${day}`)).length;
      const eligible =
        days.size > 0 &&
        Boolean(cls) &&
        !excluded.has(s.id) &&
        (missingDays === 0 || input.confirmedComplete === true);
      return {
        ...s,
        grade: cls?.grades?.name ?? "—",
        className: cls?.name ?? "—",
        gradeOrder: cls?.grades?.level_number ?? 99,
        missingDays,
        eligible,
        hasIncident: excluded.has(s.id),
      };
    })
    .sort(
      (a, b) =>
        a.gradeOrder - b.gradeOrder ||
        a.className.localeCompare(b.className, "ar") ||
        a.full_name.localeCompare(b.full_name, "ar"),
    );
}
