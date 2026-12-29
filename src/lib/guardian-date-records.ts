import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetch-all";
import {
  absenceDetail,
  groupRecordsByStudent,
  latenessDetail,
  violationDetail,
  type DatedRecord,
  type RecordKind,
} from "@/lib/guardian-message-templates";

type StudentJoin = {
  full_name: string;
  classes: { name: string; grades: { name: string } | null } | null;
} | null;
const riyadhDate = (iso: string) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Riyadh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
const STUDENT = "students(full_name,classes(name,grades(name)))";

/** Non-cancelled absence, lateness and violation records within [from, to] (school local dates), grouped per student. */
export async function getGuardianDatedRecords(input: {
  from: string;
  to: string;
  kinds: RecordKind[];
}) {
  const kinds = new Set(input.kinds);
  const students = new Map<string, { name: string; grade: string; className: string }>();
  const remember = (id: string, s: StudentJoin) => {
    if (s && !students.has(id))
      students.set(id, {
        name: s.full_name,
        grade: s.classes?.grades?.name ?? "",
        className: s.classes?.name ?? "",
      });
  };
  const [absences, lateness, violations, school] = await Promise.all([
    kinds.has("absence")
      ? fetchAllRows((a, b) =>
          supabase
            .from("attendance")
            .select(
              `id,student_id,attendance_date,status,absence_type,period_number,reason,${STUDENT}`,
            )
            .eq("is_cancelled", false)
            .neq("status", "present")
            .gte("attendance_date", input.from)
            .lte("attendance_date", input.to)
            .order("attendance_date")
            .range(a, b),
        )
      : null,
    kinds.has("lateness")
      ? fetchAllRows((a, b) =>
          supabase
            .from("lateness")
            .select(
              `id,student_id,late_date,late_type,minutes_late,period_number,excused,${STUDENT}`,
            )
            .eq("is_cancelled", false)
            .gte("late_date", input.from)
            .lte("late_date", input.to)
            .order("late_date")
            .range(a, b),
        )
      : null,
    kinds.has("violation")
      ? fetchAllRows((a, b) =>
          supabase
            .from("behavior_violations")
            .select(`id,student_id,occurred_at,category,description,violation_degree,${STUDENT}`)
            .eq("is_cancelled", false)
            .gte("occurred_at", `${input.from}T00:00:00+03:00`)
            .lte("occurred_at", `${input.to}T23:59:59+03:00`)
            .order("occurred_at")
            .range(a, b),
        )
      : null,
    supabase.from("schools").select("name").limit(1).maybeSingle(),
  ]);
  const records: DatedRecord[] = [];
  for (const r of absences?.data ?? []) {
    remember(r.student_id, r.students as StudentJoin);
    records.push({
      id: r.id,
      kind: "absence",
      studentId: r.student_id,
      date: r.attendance_date,
      detail: absenceDetail(r),
    });
  }
  for (const r of lateness?.data ?? []) {
    remember(r.student_id, r.students as StudentJoin);
    records.push({
      id: r.id,
      kind: "lateness",
      studentId: r.student_id,
      date: r.late_date,
      detail: latenessDetail(r),
    });
  }
  for (const r of violations?.data ?? []) {
    remember(r.student_id, r.students as StudentJoin);
    records.push({
      id: r.id,
      kind: "violation",
      studentId: r.student_id,
      date: riyadhDate(r.occurred_at),
      detail: violationDetail(r),
    });
  }
  return { schoolName: school.data?.name ?? "", groups: groupRecordsByStudent(records, students) };
}
