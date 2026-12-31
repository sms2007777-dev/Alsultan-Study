import { captureSchoolArchive } from "@/lib/school-archive.functions";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetch-all";
import { zipSync, strToU8 } from "fflate";
import type { Database, Json } from "@/integrations/supabase/types";

export type ArchiveYear = Database["public"]["Tables"]["school_archive_years"]["Row"];
export type ArchiveEntry = Database["public"]["Tables"]["school_archive_entries"]["Row"];
export type ArchiveFile = Database["public"]["Tables"]["school_archive_files"]["Row"];
// Archived rows are frozen JSON copies of many different tables, so every field may be absent.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ArchiveValue = any;
export type ArchiveRow = {
  id?: ArchiveValue;
  student_id?: ArchiveValue;
  class_id?: ArchiveValue;
  grade_id?: ArchiveValue;
  stage_id?: ArchiveValue;
  status?: ArchiveValue;
  is_active?: ArchiveValue;
  is_cancelled?: ArchiveValue;
  action_type?: ArchiveValue;
  case_id?: ArchiveValue;
  role?: ArchiveValue;
  user_id?: ArchiveValue;
  full_name?: ArchiveValue;
  holiday_date?: ArchiveValue;
  occurred_at?: ArchiveValue;
  occurred_on?: ArchiveValue;
  attendance_date?: ArchiveValue;
  late_date?: ArchiveValue;
  entry_date?: ArchiveValue;
  achieved_at?: ArchiveValue;
  awarded_at?: ArchiveValue;
  created_at?: ArchiveValue;
  name?: ArchiveValue;
  title?: ArchiveValue;
  label?: ArchiveValue;
  [key: string]: ArchiveValue;
};
export type ArchivePayload = {
  version: number;
  captured_at: string;
  tables: Record<string, ArchiveRow[]>;
  source_files: { bucket: string; path: string }[];
};
export const archiveKinds: Record<string, string> = {
  snapshot: "نسخة بيانات",
  initiative: "تقرير مبادرة",
  file: "ملف / شاهد",
};
export const archiveTableLabels: Record<string, string> = {
  students: "الطلاب",
  classes: "الفصول",
  profiles: "المعلمون والإداريون",
  attendance: "الحضور والغياب",
  class_attendance_observations: "حالة رصد الفصول",
  lateness: "التأخر",
  positive_behaviors: "السلوك الإيجابي",
  student_badges: "الشارات الممنوحة",
  behavior_violations: "المخالفات",
  cases: "الإحالات",
  case_actions: "متابعة الحالات",
  exams: "الاختبارات",
  exam_scores: "درجات الاختبارات",
  tanafas_achievements: "إنجازات تنافس",
  tanafas_outcomes: "نواتج التعلم",
  tanafas_indicators: "مؤشرات تنافس",
  tanafas_plan_items: "خطة نافس",
  tanafas_plan_evidence: "شواهد نافس",
  initiatives: "المبادرات",
  school_holidays: "الإجازات",
  follow_up_records: "سجلات المتابعة",
  student_permits: "الاستئذان",
  class_participation: "المشاركة الصفية",
  saved_reports: "التقارير المحفوظة",
  attachments: "المرفقات",
  audit_logs: "سجل التدقيق",
};

export function archivePermissions(roles: string[]) {
  return {
    read: roles.some((r) =>
      [
        "main_admin",
        "principal",
        "vice_principal",
        "counselor",
        "administrative_staff",
        "activity_leader",
      ].includes(r),
    ),
    write: roles.some((r) => ["main_admin", "principal"].includes(r)),
    remove: roles.includes("main_admin"),
  };
}
export function validateArchiveYear(label: string, start: string, end: string) {
  if (!label.trim()) throw new Error("أدخل اسم العام الدراسي");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(start) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(end) ||
    !Number.isFinite(Date.parse(start)) ||
    !Number.isFinite(Date.parse(end)) ||
    end < start
  )
    throw new Error("تأكد من بداية العام ونهايته");
}
export function archivePayload(entry: ArchiveEntry): ArchivePayload {
  const p = entry.payload as unknown as ArchivePayload;
  if (!p?.tables || p.version !== 1)
    throw new Error("هذه النسخة لا تحتوي على بيانات صالحة للمقارنة");
  return p;
}
export const archiveDate = (value: string) =>
  value?.length > 10
    ? new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Riyadh",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date(value))
    : (value ?? "").slice(0, 10);
export function archiveStudents(
  tables: Record<string, ArchiveRow[]>,
  classIds: string[] = [],
  stageIds: string[] = [],
) {
  const classes = tables["classes"] ?? [],
    grades = tables["grades"] ?? [];
  const ids = classIds.length
    ? classIds
    : stageIds.length
      ? classes
          .filter((c) => stageIds.includes(grades.find((g) => g.id === c.grade_id)?.stage_id))
          .map((c) => c.id)
      : null;
  return (tables["students"] ?? []).filter(
    (s) => s.status === "active" && (!ids || ids.includes(s.class_id)),
  );
}
export async function getArchiveYears(schoolId: string) {
  const { data, error } = await supabase
    .from("school_archive_years")
    .select("*")
    .eq("school_id", schoolId)
    .order("starts_on", { ascending: false });
  if (error) throw error;
  return data;
}
export async function getArchiveEntries(yearId: string) {
  const { data } = await fetchAllRows((a, b) =>
    supabase
      .from("school_archive_entries")
      .select(
        "id,year_id,school_id,title,kind,domain,source_id,manifest,created_by,created_at,ready_at",
      )
      .eq("year_id", yearId)
      .order("created_at", { ascending: false })
      .order("id")
      .range(a, b),
  );
  return data;
}
export async function getArchiveEntry(id: string) {
  const { data, error } = await supabase
    .from("school_archive_entries")
    .select("*")
    .eq("id", id)
    .single();
  if (error) throw error;
  return data;
}
export async function getArchiveFiles(entryId: string) {
  const { data } = await fetchAllRows((a, b) =>
    supabase
      .from("school_archive_files")
      .select("*")
      .eq("entry_id", entryId)
      .order("id")
      .range(a, b),
  );
  return data;
}
export async function sha256(blob: Blob) {
  const hash = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
export function downloadArchiveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name.replace(/[\\/:*?"<>|]/g, "-");
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export async function addArchiveFile(
  entry: Pick<ArchiveEntry, "id" | "school_id">,
  blob: Blob,
  name: string,
  source?: { bucket: string; path: string },
) {
  const storagePath = `${entry.school_id}/${entry.id}/${crypto.randomUUID()}.${
    name
      .split(".")
      .pop()
      ?.replace(/[^a-z0-9]/gi, "") || "bin"
  }`;
  const hash = await sha256(blob);
  const { error } = await supabase.storage.from("school-archive").upload(storagePath, blob, {
    contentType: blob.type || "application/octet-stream",
    upsert: false,
  });
  if (error) throw error;
  const { data: readBack, error: readError } = await supabase.storage
    .from("school-archive")
    .download(storagePath);
  if (readError || !readBack || (await sha256(readBack)) !== hash)
    throw new Error("تعذر التحقق من الملف المحفوظ");
  const saved = await supabase.from("school_archive_files").insert({
    entry_id: entry.id,
    storage_path: storagePath,
    file_name: name,
    mime_type: blob.type || "application/octet-stream",
    size_bytes: blob.size,
    sha256: hash,
    source_bucket: source?.bucket ?? null,
    source_path: source?.path ?? null,
  });
  if (saved.error) throw saved.error;
}
export async function completeArchiveSnapshot(id: string, progress?: (message: string) => void) {
  const entry = await getArchiveEntry(id);
  if (entry.ready_at) return entry;
  const sources = archivePayload(entry).source_files;
  const files = await getArchiveFiles(id);
  for (let i = 0; i < sources.length; i++) {
    const source = sources[i];
    if (!source) continue;
    const name = `${i + 1}-${source.path.split("/").pop()}`;
    if (files.some((f) => f.source_bucket === source.bucket && f.source_path === source.path))
      continue;
    progress?.(`حفظ المرفقات ${i + 1} / ${sources.length}`);
    const { data, error } = await supabase.storage.from(source.bucket).download(source.path);
    if (error || !data)
      throw new Error(`تعذر حفظ المرفق: ${name}؛ النسخة غير مكتملة ولن يُغلق العام`);
    await addArchiveFile(entry, data, name, source);
  }
  const { error } = await supabase.rpc("seal_school_archive", { _entry: id });
  if (error) throw error;
  return getArchiveEntry(id);
}
export async function captureArchive(
  yearId: string,
  title: string,
  progress?: (message: string) => void,
) {
  progress?.("حفظ بيانات المدرسة…");
  const data = await captureSchoolArchive({ data: { yearId, title } });
  return completeArchiveSnapshot(data, progress);
}
export async function createFileArchive(year: ArchiveYear, title: string, files: File[]) {
  if (!files.length || !title.trim()) throw new Error("أدخل عنوانًا واختر الملفات");
  const { data, error } = await supabase
    .from("school_archive_entries")
    .insert({
      year_id: year.id,
      school_id: year.school_id,
      title: title.trim(),
      kind: "file",
      manifest: { expected_files: files.length },
    })
    .select()
    .single();
  if (error) throw error;
  for (const file of files) await addArchiveFile(data, file, file.name);
  const sealed = await supabase.rpc("seal_school_archive", { _entry: data.id });
  if (sealed.error) throw sealed.error;
  return data.id;
}
export async function saveInitiativeArchive(
  year: ArchiveYear,
  initiative: { id: string; title: string; domain: string },
  reportHtml: string,
  results: unknown,
  pdf: Blob,
) {
  const snapshot = await captureArchive(year.id, `بيانات مبادرة — ${initiative.title}`);
  const { data, error } = await supabase
    .from("school_archive_entries")
    .insert({
      year_id: year.id,
      school_id: year.school_id,
      title: initiative.title,
      kind: "initiative",
      domain: initiative.domain,
      source_id: initiative.id,
      report_html: reportHtml,
      payload: {
        version: 1,
        initiative,
        results,
        snapshot_id: snapshot.id,
      } as unknown as NonNullable<Json>,
      manifest: { expected_files: 1 },
    })
    .select()
    .single();
  if (error) throw error;
  await addArchiveFile(data, pdf, `${initiative.title}.pdf`);
  const sealed = await supabase.rpc("seal_school_archive", { _entry: data.id });
  if (sealed.error) throw sealed.error;
  return data.id;
}
export async function verifiedArchiveFile(file: ArchiveFile) {
  const { data, error } = await supabase.storage.from("school-archive").download(file.storage_path);
  if (error || !data) throw error ?? new Error("تعذر استرجاع الملف");
  if ((await sha256(data)) !== file.sha256)
    throw new Error(`فشل التحقق من سلامة الملف ${file.file_name}`);
  return data;
}
export async function exportArchiveYear(year: ArchiveYear, progress?: (message: string) => void) {
  const entries = await getArchiveEntries(year.id),
    contents: Record<string, Uint8Array> = {};
  const manifest: {
    version: number;
    year: ArchiveYear;
    exported_at: string;
    entries: { id: string; title: string; ready_at: string | null; files: ArchiveFile[] }[];
  } = { version: 1, year, exported_at: new Date().toISOString(), entries: [] };
  for (const e of entries) {
    progress?.(`استرجاع ${e.title}`);
    const full = await getArchiveEntry(e.id),
      files = await getArchiveFiles(e.id);
    contents[`${e.id}/data.json`] = strToU8(JSON.stringify(full, null, 2));
    if (full.report_html) contents[`${e.id}/report.html`] = strToU8(full.report_html);
    for (const f of files)
      contents[`${e.id}/files/${f.id}-${f.file_name.replace(/[\\/]/g, "-")}`] = new Uint8Array(
        await (await verifiedArchiveFile(f)).arrayBuffer(),
      );
    manifest.entries.push({ id: e.id, title: e.title, ready_at: e.ready_at, files });
  }
  contents["manifest.json"] = strToU8(JSON.stringify(manifest, null, 2));
  contents["README.txt"] = strToU8(
    "نسخة احتياطية من ذاكرة المدرسة. كل مجلد يحتوي بيانات السجل وملفاته المستقلة. manifest.json يتضمن بصمات SHA-256 للتحقق من سلامة الملفات. احفظ النسخة في مكان خاص وآمن.",
  );
  downloadArchiveBlob(
    new Blob([zipSync(contents, { level: 0 }).buffer as ArrayBuffer], { type: "application/zip" }),
    `${year.label}-ذاكرة المدرسة.zip`,
  );
}
