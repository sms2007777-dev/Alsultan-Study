import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetch-all";

export async function getDeletedStudents() {
  const { data, error } = await fetchAllRows((from, to) =>
    supabase.rpc("get_deleted_students").range(from, to),
  );
  if (error) throw error;
  return data ?? [];
}

export function studentDeletionError(error: unknown): string {
  const code = typeof error === "object" && error !== null && "code" in error ? error.code : null;
  if (code === "23503")
    return "تعذر الحذف بسبب تعارض في السجلات المرتبطة بالطالب؛ لم يُحذف الطالب.";
  if (code === "42501") return "ليس لديك صلاحية حذف هذا الطالب.";
  return error instanceof Error ? error.message : "تعذر حذف الطالب؛ لم تكتمل عملية الحذف.";
}

export function assertStudentDeleted(ids: { id: string }[] | null) {
  if (!ids?.length)
    throw new Error("لم يُحذف الطالب؛ قد يكون محذوفًا بالفعل أو لا تملك صلاحية حذفه.");
}
