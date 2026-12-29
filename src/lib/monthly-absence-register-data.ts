import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetch-all";
export async function getMonthlyRegisterYears(schoolId: string) {
  const { data, error } = await supabase
    .from("academic_years")
    .select("id,label,starts_on,ends_on,is_current")
    .eq("school_id", schoolId)
    .order("starts_on", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function getMonthlyRegisterPrincipal(schoolId: string): Promise<string> {
  const { data, error } = await supabase
    .from("schools")
    .select("principal_name")
    .eq("id", schoolId)
    .maybeSingle();
  if (error) throw error;
  return (data as { principal_name?: string | null } | null)?.principal_name ?? "";
}
/** Narrow, paged reads of the original records; never seed or copy attendance. */
export async function getMonthlyRegisterSources(classId: string, from: string, to: string) {
  const [students, records, observations] = await Promise.all([
    fetchAllRows((a, b) =>
      supabase
        .from("students")
        .select("id,full_name,student_number,class_id,status")
        .eq("class_id", classId)
        .eq("status", "active")
        .order("full_name")
        .order("id")
        .range(a, b),
    ),
    fetchAllRows((a, b) =>
      supabase
        .from("attendance")
        .select("student_id,class_id,attendance_date,status,absence_type,is_cancelled,reason")
        .eq("class_id", classId)
        .gte("attendance_date", from)
        .lte("attendance_date", to)
        .order("attendance_date")
        .order("id")
        .range(a, b),
    ),
    fetchAllRows((a, b) =>
      supabase
        .from("class_attendance_observations")
        .select("class_id,attendance_date")
        .eq("class_id", classId)
        .gte("attendance_date", from)
        .lte("attendance_date", to)
        .order("attendance_date")
        .order("id")
        .range(a, b),
    ),
  ]);
  return { students: students.data, records: records.data, observations: observations.data };
}
