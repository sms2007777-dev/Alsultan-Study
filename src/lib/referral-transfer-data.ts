import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetch-all";
import { gradeOrderOf } from "@/lib/school-data";
import {
  TRANSFER_FORM_ID,
  TRANSFER_FORM_TITLE,
  type TransferFormValues,
  type TransferViolation,
} from "@/lib/referral-transfer-form";

export type TransferStudent = {
  id: string;
  name: string;
  gradeId: string;
  gradeName: string;
  classId: string;
  className: string;
  grade: string;
  violations: TransferViolation[];
};

type ViolationRow = {
  id: string;
  student_id: string;
  category: string;
  description: string | null;
  violation_degree: number | null;
  occurred_at: string;
  period_number: number | null;
  reported_by: string | null;
  students: {
    full_name: string;
    classes: { id: string; name: string; grade_id: string; grades: { name: string } | null } | null;
  } | null;
  reporter: { full_name: string | null } | null;
};

/** Every student who has a recorded (non-cancelled) violation, with those violations newest first. */
export async function getTransferStudents(): Promise<TransferStudent[]> {
  const { data } = await fetchAllRows((start, end) =>
    supabase
      .from("behavior_violations")
      .select(
        "id,student_id,category,description,violation_degree,occurred_at,period_number,reported_by,students(full_name,classes(id,name,grade_id,grades(name))),reporter:profiles!behavior_violations_reported_by_fkey(full_name)",
      )
      .eq("is_cancelled", false)
      .order("occurred_at", { ascending: false })
      .order("id", { ascending: true })
      .range(start, end),
  );
  const rows = data as unknown as ViolationRow[];
  const teacherIds = [
    ...new Set(rows.map((r) => r.reported_by).filter((v): v is string => Boolean(v))),
  ];
  const subjects = teacherIds.length
    ? await supabase
        .from("staff_subjects")
        .select("staff_id,subjects(name)")
        .in("staff_id", teacherIds)
    : { data: [] };
  const subj = new Map<string, Set<string>>();
  for (const s of (subjects.data ?? []) as unknown as {
    staff_id: string;
    subjects: { name?: string } | null;
  }[]) {
    if (!s.subjects?.name) continue;
    const set = subj.get(s.staff_id) ?? new Set<string>();
    set.add(s.subjects.name);
    subj.set(s.staff_id, set);
  }
  const map = new Map<string, TransferStudent>();
  for (const r of rows) {
    if (!r.students) continue;
    const cls = r.students.classes;
    const gradeName = cls?.grades?.name ?? "";
    const className = cls?.name ?? "";
    let st = map.get(r.student_id);
    if (!st) {
      st = {
        id: r.student_id,
        name: r.students.full_name,
        gradeId: cls?.grade_id ?? "",
        gradeName,
        classId: cls?.id ?? "",
        className,
        grade: gradeName && className ? `${gradeName} / ${className}` : gradeName || className,
        violations: [],
      };
      map.set(r.student_id, st);
    }
    const own = subj.get(r.reported_by ?? "");
    st.violations.push({
      id: r.id,
      studentId: r.student_id,
      category: r.category,
      description: r.description ?? "",
      degree: r.violation_degree,
      occurredAt: r.occurred_at,
      period: r.period_number,
      teacherName: r.reporter?.full_name ?? "",
      subject: own && own.size === 1 ? ([...own][0] ?? "") : "",
    });
  }
  return [...map.values()].sort(
    (a, b) =>
      gradeOrderOf(a.gradeName) - gradeOrderOf(b.gradeName) ||
      a.className.localeCompare(b.className, "ar") ||
      a.name.localeCompare(b.name, "ar"),
  );
}

export type TransferEntry = {
  id: string;
  studentId: string | null;
  entryDate: string;
  summary: string | null;
  values: TransferFormValues;
  createdByName: string;
  updatedAt: string;
};

export async function getTransferEntries(): Promise<TransferEntry[]> {
  const { data } = await fetchAllRows((start, end) =>
    supabase
      .from("behavior_form_entries")
      .select(
        "id,student_id,entry_date,summary,field_values,updated_at,profiles:created_by(full_name)",
      )
      .eq("form_id", TRANSFER_FORM_ID)
      .order("updated_at", { ascending: false })
      .order("id", { ascending: true })
      .range(start, end),
  );
  return data.map((row) => ({
    id: row.id,
    studentId: row.student_id,
    entryDate: row.entry_date,
    summary: row.summary,
    values:
      row.field_values && typeof row.field_values === "object" && !Array.isArray(row.field_values)
        ? (row.field_values as TransferFormValues)
        : {},
    createdByName: (row.profiles as unknown as { full_name?: string } | null)?.full_name ?? "—",
    updatedAt: row.updated_at,
  }));
}

export async function saveTransferEntry(input: {
  id?: string | null;
  schoolId: string;
  studentId: string | null;
  entryDate: string;
  values: TransferFormValues;
  createdBy: string;
}): Promise<string> {
  const name = typeof input.values["studentName"] === "string" ? input.values["studentName"] : "";
  const summary = name ? `${TRANSFER_FORM_TITLE} — ${name}` : TRANSFER_FORM_TITLE;
  if (input.id) {
    const { error } = await supabase
      .from("behavior_form_entries")
      .update({
        student_id: input.studentId,
        entry_date: input.entryDate,
        summary,
        field_values: input.values,
      })
      .eq("id", input.id)
      .select("id")
      .single();
    if (error) throw error;
    return input.id;
  }
  const { data, error } = await supabase
    .from("behavior_form_entries")
    .insert({
      school_id: input.schoolId,
      student_id: input.studentId,
      form_id: TRANSFER_FORM_ID,
      entry_date: input.entryDate,
      summary,
      field_values: input.values,
      created_by: input.createdBy,
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

export async function deleteTransferEntry(id: string): Promise<void> {
  const { error } = await supabase.from("behavior_form_entries").delete().eq("id", id);
  if (error) throw error;
}
