import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetch-all";
import {
  formatHijriDateFromIso,
  type BehaviorFormId,
  type FormStudentInfo,
  type FormValues,
  type FormViolationSummary,
  type TeacherViolationRow,
  type StudentCaseRow,
} from "@/lib/behavior-forms";
import { gradeOrderOf } from "@/lib/school-data";

export type DirectoryStudent = FormStudentInfo & {
  id: string;
  gradeName: string;
  className: string;
  classId: string | null;
};

export type SavedBehaviorFormEntry = {
  id: string;
  schoolId: string;
  studentId: string | null;
  teacherId: string | null;
  formId: BehaviorFormId;
  entryDate: string;
  summary: string | null;
  fieldValues: FormValues;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
};

type StudentRow = {
  id: string;
  full_name: string;
  date_of_birth: string | null;
  phone: string | null;
  class_id: string | null;
  classes: {
    id: string;
    name: string;
    grades: {
      name: string;
      school_stages: { name: string } | null;
    } | null;
  } | null;
  student_parents:
    | {
        is_primary: boolean;
        parents: {
          full_name: string;
          phone: string;
          whatsapp_phone: string | null;
        } | null;
      }[]
    | null;
};

export async function getBehaviorFormsDirectory(): Promise<DirectoryStudent[]> {
  const { data, error } = await supabase
    .from("students")
    .select(
      "id,full_name,date_of_birth,phone,class_id,classes(id,name,grades(name,school_stages(name))),student_parents(is_primary,parents(full_name,phone,whatsapp_phone))",
    )
    .eq("status", "active")
    .order("full_name", { ascending: true });
  if (error) throw error;

  const rows = (data ?? []) as unknown as StudentRow[];
  return rows
    .map((row) => {
      const gradeName = row.classes?.grades?.name ?? "";
      const className = row.classes?.name ?? "";
      const stage = row.classes?.grades?.school_stages?.name ?? "";
      const links = row.student_parents ?? [];
      const primary =
        links.find((l) => l.is_primary && l.parents)?.parents ??
        links.find((l) => l.parents)?.parents ??
        null;
      const mobile = primary?.phone ?? row.phone ?? "";
      const other =
        primary?.whatsapp_phone && primary.whatsapp_phone !== mobile ? primary.whatsapp_phone : "";
      return {
        id: row.id,
        name: row.full_name,
        stage,
        grade: gradeName && className ? `${gradeName} / ${className}` : gradeName || className,
        gradeName,
        className,
        classId: row.class_id,
        dob: formatHijriDateFromIso(row.date_of_birth),
        guardian: primary?.full_name ?? "",
        mobile,
        home: "",
        work: "",
        workphone: "",
        other,
      };
    })
    .sort((a, b) => {
      const gDiff = gradeOrderOf(a.gradeName) - gradeOrderOf(b.gradeName);
      if (gDiff !== 0) return gDiff;
      const cDiff = a.className.localeCompare(b.className, "ar");
      if (cDiff !== 0) return cDiff;
      return a.name.localeCompare(b.name, "ar");
    });
}

export async function getStudentViolationsForForms(
  studentId: string,
): Promise<FormViolationSummary[]> {
  const { data, error } = await supabase
    .from("behavior_violations")
    .select("id,category,violation_degree,description,occurred_at")
    .eq("student_id", studentId)
    .eq("is_cancelled", false)
    .order("occurred_at", { ascending: false })
    .limit(30);
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    category: row.category,
    degree: row.violation_degree,
    description: row.description,
    occurredAt: row.occurred_at,
  }));
}

/** Every non-cancelled violation one teacher recorded in a date range — the teacher's violation register. */
export async function getTeacherViolationsForForms(
  teacherId: string,
  from: string,
  to: string,
): Promise<TeacherViolationRow[]> {
  if (!from || !to || from > to) throw new Error("حدد فترة صحيحة للرصد");
  const { data, error } = await fetchAllRows((start, end) =>
    supabase
      .from("behavior_violations")
      .select(
        "category,violation_degree,occurred_at,period_number,occurrence,status,students(full_name,classes(name,grades(name)))",
      )
      .eq("reported_by", teacherId)
      .eq("is_cancelled", false)
      .gte("occurred_at", `${from}T00:00:00+03:00`)
      .lte("occurred_at", `${to}T23:59:59+03:00`)
      .order("occurred_at", { ascending: true })
      .order("id", { ascending: true })
      .range(start, end),
  );
  if (error) throw error;
  return (data ?? []).map((r) => {
    const st = r.students as unknown as {
      full_name?: string;
      classes?: { name?: string; grades?: { name?: string } | null } | null;
    } | null;
    const g = st?.classes?.grades?.name ?? "";
    const c = st?.classes?.name ?? "";
    return {
      studentName: st?.full_name ?? "—",
      className: g && c ? `${g} / ${c}` : g || c,
      category: r.category,
      degree: r.violation_degree,
      occurredAt: r.occurred_at,
      period: r.period_number,
      occurrence: r.occurrence,
      status: r.status,
    };
  });
}

export async function getBehaviorFormEntries(
  studentId?: string | null,
): Promise<SavedBehaviorFormEntry[]> {
  const { data, error } = await fetchAllRows((start, end) => {
    let query = supabase
      .from("behavior_form_entries")
      .select(
        "id,school_id,student_id,teacher_id,form_id,entry_date,summary,field_values,created_by,created_at,updated_at,profiles:created_by(full_name)",
      )
      .neq("form_id", "transfer")
      .order("entry_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(start, end);
    if (studentId) query = query.eq("student_id", studentId);
    return query;
  });
  if (error) throw error;
  return (data ?? []).map((row) => {
    const creator = row.profiles as unknown as { full_name?: string } | null;
    const rawValues =
      row.field_values && typeof row.field_values === "object" && !Array.isArray(row.field_values)
        ? (row.field_values as FormValues)
        : {};
    return {
      id: row.id,
      schoolId: row.school_id,
      studentId: row.student_id,
      teacherId: row.teacher_id,
      formId: row.form_id as BehaviorFormId,
      entryDate: row.entry_date,
      summary: row.summary,
      fieldValues: rawValues,
      createdBy: row.created_by,
      createdByName: creator?.full_name ?? "—",
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  });
}

export async function saveBehaviorFormEntry(input: {
  id?: string | null;
  schoolId: string;
  studentId: string | null;
  formId: BehaviorFormId;
  entryDate: string;
  summary: string | null;
  fieldValues: FormValues;
  createdBy: string;
  teacherId?: string | null;
}): Promise<string> {
  if (input.formId === "watch" && (!input.teacherId || !input.studentId))
    throw new Error("اختر المعلم والطالب قبل حفظ نموذج الرصد");
  if (input.id) {
    const { error } = await supabase
      .from("behavior_form_entries")
      .update({
        student_id: input.studentId,
        teacher_id: input.teacherId ?? null,
        form_id: input.formId,
        entry_date: input.entryDate,
        summary: input.summary,
        field_values: input.fieldValues,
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
      teacher_id: input.teacherId ?? null,
      form_id: input.formId,
      entry_date: input.entryDate,
      summary: input.summary,
      field_values: input.fieldValues,
      created_by: input.createdBy,
    })
    .select("id")
    .single();
  if (error?.code === "23505" && input.teacherId && input.studentId && input.formId === "watch") {
    const existing = await supabase
      .from("behavior_form_entries")
      .select("id")
      .eq("school_id", input.schoolId)
      .eq("teacher_id", input.teacherId)
      .eq("student_id", input.studentId)
      .eq("form_id", "watch")
      .single();
    if (existing.error) throw existing.error;
    return saveBehaviorFormEntry({ ...input, id: existing.data.id });
  }
  if (error) throw error;
  return data.id;
}

export async function verifyBehaviorFormEntry(id: string, expected: FormValues): Promise<void> {
  const { data, error } = await supabase
    .from("behavior_form_entries")
    .select("field_values")
    .eq("id", id)
    .single();
  if (error) throw error;
  const actual = data.field_values;
  if (
    !actual ||
    typeof actual !== "object" ||
    Array.isArray(actual) ||
    Object.keys(actual).length !== Object.keys(expected).length ||
    !Object.entries(expected).every(([key, value]) => actual[key] === value)
  ) {
    throw new Error("تعذر التحقق من النسخة المحفوظة؛ أعد حفظ التعديل");
  }
}

export async function deleteBehaviorFormEntry(id: string): Promise<void> {
  const { error } = await supabase.from("behavior_form_entries").delete().eq("id", id);
  if (error) throw error;
}
export type BehaviorFormLookups = {
  staff: string[];
  teacherPeople: { id: string; name: string }[];
  teachers: string[];
  subjects: string[];
  violations: { name: string; degree: number | null }[];
};

/** Platform names offered as pick lists inside the forms (staff, teachers, subjects). */
export async function getBehaviorFormLookups(): Promise<BehaviorFormLookups> {
  const [profiles, roles, subjects, types] = await Promise.all([
    supabase.from("profiles").select("id,full_name").eq("is_active", true).order("full_name"),
    supabase.rpc("get_staff_roles"),
    supabase.from("subjects").select("name").eq("is_active", true).order("name"),
    supabase
      .from("behavior_types")
      .select("name,violation_degree")
      .eq("kind", "violation")
      .eq("is_active", true)
      .order("violation_degree")
      .order("name"),
  ]);
  const roleMap = new Map<string, string[]>();
  for (const r of roles.data ?? [])
    roleMap.set(r.user_id, [...(roleMap.get(r.user_id) ?? []), r.role]);
  const people = (profiles.data ?? [])
    .map((p) => ({ id: p.id, name: p.full_name, roles: roleMap.get(p.id) ?? [] }))
    .filter((p) => p.name && p.roles.some((r) => r !== "student"));
  const uniq = (a: string[]) => [...new Set(a)].sort((x, y) => x.localeCompare(y, "ar"));
  return {
    staff: uniq(people.map((p) => p.name)),
    teacherPeople: people
      .filter((p) => p.roles.includes("teacher"))
      .map((p) => ({ id: p.id, name: p.name }))
      .sort((a, b) => a.name.localeCompare(b.name, "ar")),
    teachers: uniq(people.filter((p) => p.roles.includes("teacher")).map((p) => p.name)),
    subjects: uniq((subjects.data ?? []).map((s) => s.name)),
    violations: (types.data ?? []).map((t) => ({ name: t.name, degree: t.violation_degree })),
  };
}

/** Which pick list a form field label should offer. */
export function lookupListFor(label: string): string | undefined {
  const l = label.trim();
  if (l === "اسم المعلم") return "bf-teachers";
  if (l === "المادة") return "bf-subjects";
  if (["الصف", "بالصف", "الصف الدراسي", "الفصل"].includes(l)) return "bf-classes";
  if (["اسم الطالب", "أنا الطالب", "نحيل إليكم الطالب", "هذه الاتفاقية بين الطالب"].includes(l))
    return "bf-students";
  if (["الاسم", "اسم العضو المشارك", "و"].includes(l)) return "bf-staff";
  if (l.includes("درج")) return "bf-degrees";
  if (l === "الوظيفة") return "bf-jobs";
  if (l === "اليوم" || l.includes("في يوم")) return "bf-days";
  return undefined;
}

/** All of one student's violations from every teacher and both registers, with the recorder's name and assigned subject (only when the teacher has exactly one). */
export async function getStudentCasesForForms(
  studentId: string,
  teacherId?: string,
): Promise<StudentCaseRow[]> {
  const { data, error } = await fetchAllRows((start, end) => {
    let query = supabase
      .from("behavior_violations")
      .select(
        "id,category,description,violation_degree,occurred_at,period_number,occurrence,status,resolution,reported_by,students(classes(name,grades(name)))",
      )
      .eq("student_id", studentId)
      .eq("is_cancelled", false)
      .order("occurred_at", { ascending: true })
      .order("id", { ascending: true })
      .range(start, end);
    if (teacherId) query = query.eq("reported_by", teacherId);
    return query;
  });
  if (error) throw error;
  const rows = data ?? [];
  const ids = [...new Set(rows.map((r) => r.reported_by).filter(Boolean))] as string[];
  const [profiles, subjects] = ids.length
    ? await Promise.all([
        supabase.from("profiles").select("id,full_name").in("id", ids),
        supabase.from("staff_subjects").select("staff_id,subjects(name)").in("staff_id", ids),
      ])
    : [{ data: [] }, { data: [] }];
  const names = new Map((profiles.data ?? []).map((p) => [p.id, p.full_name ?? ""]));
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
  return rows.map((r) => {
    const st = r.students as unknown as {
      classes?: { name?: string; grades?: { name?: string } | null } | null;
    } | null;
    const g = st?.classes?.grades?.name ?? "";
    const c = st?.classes?.name ?? "";
    const own = subj.get(r.reported_by ?? "");
    return {
      id: r.id,
      category: r.category,
      description: r.description ?? "",
      degree: r.violation_degree,
      occurredAt: r.occurred_at,
      period: r.period_number,
      occurrence: r.occurrence,
      status: r.status,
      resolution: r.resolution,
      teacherId: r.reported_by ?? "",
      teacherName: names.get(r.reported_by ?? "") ?? "",
      subject: own && own.size === 1 ? ([...own][0] ?? "") : "",
      className: g && c ? `${g} / ${c}` : g || c,
    };
  });
}
