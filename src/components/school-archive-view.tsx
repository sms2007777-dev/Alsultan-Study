import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  Download,
  FolderPlus,
  LockKeyhole,
  Upload,
  FileText,
  Database,
  RefreshCw,
  Trash2,
  Search,
  Eye,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Module } from "@/components/shared-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  archivePermissions,
  archiveKinds,
  archiveTableLabels,
  archivePayload,
  getArchiveYears,
  getArchiveEntries,
  getArchiveEntry,
  getArchiveFiles,
  validateArchiveYear,
  captureArchive,
  completeArchiveSnapshot,
  createFileArchive,
  exportArchiveYear,
  downloadArchiveBlob,
  verifiedArchiveFile,
  type ArchiveEntry,
  type ArchiveYear,
} from "@/lib/school-archive";

export function SchoolArchiveView({ schoolId, roles }: { schoolId?: string; roles: string[] }) {
  const access = archivePermissions(roles),
    qc = useQueryClient();
  const [yearId, setYearId] = useState(""),
    [search, setSearch] = useState(""),
    [kind, setKind] = useState("all"),
    [newYear, setNewYear] = useState(false),
    [upload, setUpload] = useState(false),
    [busy, setBusy] = useState(""),
    [detailId, setDetailId] = useState<string | null>(null);
  const [form, setForm] = useState({ label: "", start: "", end: "" }),
    [fileTitle, setFileTitle] = useState(""),
    [files, setFiles] = useState<File[]>([]);
  const [tableName, setTableName] = useState("students"),
    [rowSearch, setRowSearch] = useState(""),
    [classFilter, setClassFilter] = useState("all"),
    [page, setPage] = useState(0);
  const years = useQuery({
    queryKey: ["school-archive-years", schoolId],
    enabled: !!schoolId && access.read,
    queryFn: () => {
      if (!schoolId) throw new Error("المدرسة غير متاحة");
      return getArchiveYears(schoolId);
    },
  });
  const year = years.data?.find((y) => y.id === yearId) ?? years.data?.[0];
  const entries = useQuery({
    queryKey: ["school-archive-entries", year?.id],
    enabled: !!year,
    queryFn: () => {
      if (!year) throw new Error("اختر العام");
      return getArchiveEntries(year.id);
    },
  });
  const detail = useQuery({
    queryKey: ["school-archive-entry", detailId],
    enabled: !!detailId,
    queryFn: () => {
      if (!detailId) throw new Error("اختر سجلًا");
      return getArchiveEntry(detailId);
    },
  });
  const detailFiles = useQuery({
    queryKey: ["school-archive-files", detailId],
    enabled: !!detailId,
    queryFn: () => {
      if (!detailId) throw new Error("اختر سجلًا");
      return getArchiveFiles(detailId);
    },
  });
  const tables = detail.data?.kind === "snapshot" ? archivePayload(detail.data).tables : {};
  const classes = tables["classes"] ?? [],
    grades = tables["grades"] ?? [];
  const className = (id: string) => {
    const c = classes.find((c) => c.id === id);
    return c ? `${grades.find((g) => g.id === c.grade_id)?.name ?? ""} / ${c.name}` : "—";
  };
  const rows = useMemo(
    () =>
      (tables[tableName] ?? []).filter(
        (r) =>
          (classFilter === "all" ||
            (r.class_id ??
              (tables["students"] ?? []).find((s) => s.id === r.student_id)?.class_id) ===
              classFilter) &&
          JSON.stringify(r).toLocaleLowerCase().includes(rowSearch.toLocaleLowerCase()),
      ),
    [tables, tableName, rowSearch, classFilter],
  );
  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["school-archive-years"] });
    await qc.invalidateQueries({ queryKey: ["school-archive-entries"] });
    await qc.invalidateQueries({ queryKey: ["school-archive-entry"] });
    await qc.invalidateQueries({ queryKey: ["school-archive-files"] });
  };
  async function run(task: () => Promise<unknown>, success: string) {
    if (busy) return;
    setBusy("جارٍ الحفظ…");
    try {
      await task();
      await refresh();
      toast.success(success);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر إكمال العملية؛ أعد المحاولة");
      await refresh();
    } finally {
      setBusy("");
    }
  }
  async function addYear() {
    if (!schoolId) return;
    await run(async () => {
      validateArchiveYear(form.label, form.start, form.end);
      const { data, error } = await supabase
        .from("school_archive_years")
        .insert({
          school_id: schoolId,
          label: form.label.trim(),
          starts_on: form.start,
          ends_on: form.end,
        })
        .select()
        .single();
      if (error) throw error;
      setYearId(data.id);
      setNewYear(false);
      setForm({ label: "", start: "", end: "" });
    }, "حُفظ العام الدراسي");
  }
  async function snapshot(close = false) {
    if (!year) return;
    if (
      close &&
      !confirm(
        `إغلاق أرشيف «${year.label}»؟ تُحفظ نسخة جديدة ولن يُقبل تعديل الأرشيف أو إضافة ملفات لهذا العام. لا تُحذف سجلات المدرسة.`,
      )
    )
      return;
    await run(
      async () => {
        const e = await captureArchive(
          year.id,
          close ? `نسخة إغلاق العام — ${year.label}` : `نسخة بيانات — ${year.label}`,
          setBusy,
        );
        if (close) {
          const { error } = await supabase.rpc("close_school_archive_year", {
            _year: year.id,
            _snapshot: e.id,
          });
          if (error) throw error;
        }
      },
      close ? "أُغلق العام وحُفظت بياناته ومرفقاته" : "حُفظت نسخة ثابتة من البيانات والمرفقات",
    );
  }
  async function remove(entry: Pick<ArchiveEntry, "id" | "title">) {
    if (!access.remove || prompt(`لحذف «${entry.title}» نهائيًا اكتب: حذف`) !== "حذف") return;
    await run(async () => {
      const savedFiles = await getArchiveFiles(entry.id);
      for (const f of savedFiles) {
        const { error } = await supabase.storage.from("school-archive").remove([f.storage_path]);
        if (error) throw error;
      }
      const removed = await supabase.from("school_archive_files").delete().eq("entry_id", entry.id);
      if (removed.error) throw removed.error;
      const deleted = await supabase.from("school_archive_entries").delete().eq("id", entry.id);
      if (deleted.error) throw deleted.error;
    }, "حُذف السجل المؤرشف");
  }
  if (!access.read)
    return <p className="text-destructive">لا تملك صلاحية الاطلاع على أرشيف المدرسة.</p>;
  const visible = (entries.data ?? []).filter(
    (e) => (kind === "all" || e.kind === kind) && e.title.includes(search),
  );
  return (
    <Module
      title="ذاكرة المدرسة"
      subtitle={year?.label ?? "أرشيف الأعوام والمبادرات"}
      actions={
        access.write ? (
          <Button onClick={() => setNewYear(true)} disabled={!!busy}>
            <FolderPlus className="size-4" />
            عام دراسي
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-wrap items-center gap-3 border-b pb-4">
        <Select
          value={year?.id ?? ""}
          onValueChange={(v) => {
            setYearId(v);
            setSearch("");
          }}
        >
          <SelectTrigger aria-label="العام المؤرشف" className="w-full sm:w-64">
            <SelectValue placeholder="اختر العام الدراسي" />
          </SelectTrigger>
          <SelectContent>
            {years.data?.map((y) => (
              <SelectItem key={y.id} value={y.id}>
                {y.label}
                {y.closed_at ? " — مغلق" : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {year && (
          <>
            <span className="text-sm text-muted-foreground" dir="ltr">
              {year.starts_on} — {year.ends_on}
            </span>
            <span
              className={`inline-flex items-center gap-1 text-sm font-bold ${year.closed_at ? "text-primary" : "text-muted-foreground"}`}
            >
              <LockKeyhole className="size-4" />
              {year.closed_at ? "أرشيف مغلق" : "أرشيف مفتوح"}
            </span>
          </>
        )}
      </div>
      {(years.isError || entries.isError) && (
        <div className="py-5 text-destructive">
          تعذر تحميل الأرشيف{" "}
          <Button variant="outline" onClick={() => void refresh()}>
            إعادة المحاولة
          </Button>
        </div>
      )}
      {years.isLoading || entries.isLoading ? (
        <p className="py-8 text-muted-foreground">جارٍ تحميل الأرشيف…</p>
      ) : !year ? (
        <div className="py-16 text-center">
          <Archive className="mx-auto mb-4 size-14 text-primary" />
          <h3 className="text-xl font-bold">لا توجد أعوام مؤرشفة</h3>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 divide-x divide-x-reverse border-b py-6 text-center">
            <div>
              <b className="text-3xl">{entries.data?.length ?? 0}</b>
              <p className="text-sm text-muted-foreground">سجلات محفوظة</p>
            </div>
            <div>
              <b className="text-3xl text-primary">
                {entries.data?.filter((e) => e.ready_at).length ?? 0}
              </b>
              <p className="text-sm text-muted-foreground">نسخ مكتملة</p>
            </div>
            <div>
              <b className="text-3xl text-destructive">
                {entries.data?.filter((e) => !e.ready_at).length ?? 0}
              </b>
              <p className="text-sm text-muted-foreground">بانتظار الاستكمال</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 py-5">
            {access.write && !year.closed_at && (
              <>
                <Button disabled={!!busy} onClick={() => void snapshot()}>
                  <Database className="size-4" />
                  حفظ نسخة بيانات
                </Button>
                <Button variant="outline" disabled={!!busy} onClick={() => setUpload(true)}>
                  <Upload className="size-4" />
                  إضافة ملفات وشواهد
                </Button>
                <Button variant="outline" disabled={!!busy} onClick={() => void snapshot(true)}>
                  <LockKeyhole className="size-4" />
                  إغلاق العام وحفظه
                </Button>
              </>
            )}
            <Button
              variant="outline"
              disabled={!!busy}
              onClick={() =>
                void run(() => exportArchiveYear(year, setBusy), "نُزلت النسخة الاحتياطية")
              }
            >
              <Download className="size-4" />
              نسخة احتياطية كاملة
            </Button>
          </div>
          {busy && (
            <p role="status" className="mb-4 flex items-center gap-2 text-primary">
              <RefreshCw className="size-4 animate-spin" />
              {busy}
            </p>
          )}
          <div className="student-archive-filters mb-4 grid gap-3 sm:grid-cols-[1fr_210px]">
            <div className="relative">
              <Search className="absolute end-3 top-3 size-4 text-muted-foreground" />
              <Input
                aria-label="البحث في الأرشيف"
                className="pe-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="اسم التقرير أو المبادرة أو الملف"
              />
            </div>
            <Select value={kind} onValueChange={setKind}>
              <SelectTrigger aria-label="نوع السجل">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">جميع الأنواع</SelectItem>
                {Object.entries(archiveKinds).map(([k, l]) => (
                  <SelectItem key={k} value={k}>
                    {l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-0">
            {visible.map((e) => (
              <article
                key={e.id}
                className="flex flex-wrap items-center justify-between gap-3 border-b py-4"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="rounded-lg bg-secondary p-3 text-primary">
                    {e.kind === "snapshot" ? (
                      <Database className="size-5" />
                    ) : (
                      <FileText className="size-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="break-words font-bold">{e.title}</h3>
                    <p className="text-xs text-muted-foreground">
                      {archiveKinds[e.kind]} · {new Date(e.created_at).toLocaleDateString("ar-SA")}{" "}
                      · {e.ready_at ? "مكتمل ومحفوظ" : "غير مكتمل"}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setDetailId(e.id);
                      setTableName("students");
                      setRowSearch("");
                      setPage(0);
                      setClassFilter("all");
                    }}
                  >
                    <Eye className="size-4" />
                    فتح السجل
                  </Button>
                  {e.kind === "snapshot" && !e.ready_at && access.write && !year.closed_at && (
                    <Button
                      size="sm"
                      disabled={!!busy}
                      onClick={() =>
                        void run(() => completeArchiveSnapshot(e.id, setBusy), "اكتمل حفظ النسخة")
                      }
                    >
                      <RefreshCw className="size-4" />
                      استكمال الحفظ
                    </Button>
                  )}
                  {access.remove && (
                    <Button
                      size="icon"
                      variant="ghost"
                      title="حذف السجل المؤرشف"
                      aria-label={`حذف ${e.title}`}
                      disabled={!!busy}
                      onClick={() => void remove(e)}
                    >
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  )}
                </div>
              </article>
            ))}
            {!visible.length && (
              <p className="py-10 text-center text-muted-foreground">لا توجد سجلات مطابقة</p>
            )}
          </div>
        </>
      )}
      <Dialog open={newYear} onOpenChange={(v) => !busy && setNewYear(v)}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>عام دراسي جديد</DialogTitle>
            <DialogDescription>بيانات العام المؤرشف</DialogDescription>
          </DialogHeader>
          <Label htmlFor="archive-label">اسم العام الدراسي</Label>
          <Input
            id="archive-label"
            value={form.label}
            onChange={(e) => setForm({ ...form, label: e.target.value })}
          />
          <Label htmlFor="archive-start">بداية العام</Label>
          <Input
            id="archive-start"
            type="date"
            value={form.start}
            onChange={(e) => setForm({ ...form, start: e.target.value })}
          />
          <Label htmlFor="archive-end">نهاية العام</Label>
          <Input
            id="archive-end"
            type="date"
            value={form.end}
            onChange={(e) => setForm({ ...form, end: e.target.value })}
          />
          <Button disabled={!!busy} onClick={() => void addYear()}>
            حفظ العام
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog open={upload} onOpenChange={(v) => !busy && setUpload(v)}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>ملفات وشواهد</DialogTitle>
            <DialogDescription>{year?.label}</DialogDescription>
          </DialogHeader>
          <Label htmlFor="archive-file-title">عنوان الحافظة</Label>
          <Input
            id="archive-file-title"
            value={fileTitle}
            onChange={(e) => setFileTitle(e.target.value)}
          />
          <Label htmlFor="archive-files">الملفات</Label>
          <Input
            id="archive-files"
            type="file"
            multiple
            onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
          />
          <ul className="text-sm">
            {files.map((f, i) => (
              <li key={i}>{f.name}</li>
            ))}
          </ul>
          <Button
            disabled={!!busy || !files.length}
            onClick={() => {
              if (year)
                void run(async () => {
                  await createFileArchive(year, fileTitle, files);
                  setUpload(false);
                  setFileTitle("");
                  setFiles([]);
                }, "حُفظت الملفات والشواهد");
            }}
          >
            حفظ الملفات
          </Button>
        </DialogContent>
      </Dialog>
      <Dialog open={!!detailId} onOpenChange={(v) => !v && setDetailId(null)}>
        <DialogContent dir="rtl" className="max-h-[90vh] max-w-6xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{detail.data?.title ?? "السجل المؤرشف"}</DialogTitle>
            <DialogDescription>
              {detail.data?.ready_at ? "نسخة ثابتة مكتملة" : "سجل قيد الحفظ"}
            </DialogDescription>
          </DialogHeader>
          {detail.isError ? (
            <p className="text-destructive">تعذر فتح السجل</p>
          ) : detail.isLoading ? (
            <p>جارٍ الاسترجاع…</p>
          ) : (
            detail.data && (
              <>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    onClick={() =>
                      downloadArchiveBlob(
                        new Blob([JSON.stringify(detail.data, null, 2)], {
                          type: "application/json",
                        }),
                        `${detail.data?.title}.json`,
                      )
                    }
                  >
                    <Download className="size-4" />
                    تنزيل البيانات
                  </Button>
                  <span className="flex items-center gap-1 text-xs text-primary">
                    <ShieldCheck className="size-4" />
                    الملفات تُفحص عند الاسترجاع
                  </span>
                </div>
                {detail.data.kind === "snapshot" && (
                  <>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <Select
                        value={tableName}
                        onValueChange={(v) => {
                          setTableName(v);
                          setPage(0);
                        }}
                      >
                        <SelectTrigger aria-label="بيانات النسخة">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.keys(tables).map((t) => (
                            <SelectItem key={t} value={t}>
                              {archiveTableLabels[t] ?? t} ({(tables[t] ?? []).length})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Select
                        value={classFilter}
                        onValueChange={(v) => {
                          setClassFilter(v);
                          setPage(0);
                        }}
                      >
                        <SelectTrigger aria-label="الفصل المؤرشف">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">جميع الفصول</SelectItem>
                          {classes.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {className(c.id)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Input
                        aria-label="البحث في البيانات القديمة"
                        value={rowSearch}
                        onChange={(e) => {
                          setRowSearch(e.target.value);
                          setPage(0);
                        }}
                        placeholder="بحث في البيانات القديمة"
                      />
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <b>{rows.length} سجلًا</b>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!page}
                          onClick={() => setPage((p) => p - 1)}
                        >
                          السابق
                        </Button>
                        <span>{page + 1}</span>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={(page + 1) * 30 >= rows.length}
                          onClick={() => setPage((p) => p + 1)}
                        >
                          التالي
                        </Button>
                      </div>
                    </div>
                    <div className="max-h-96 overflow-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-muted">
                          <tr>
                            <th className="p-2 text-start">الاسم / العنوان</th>
                            <th>الصف والفصل وقت الحفظ</th>
                            <th>التاريخ</th>
                            <th>التفاصيل</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.slice(page * 30, (page + 1) * 30).map((r, i) => {
                            const s = (tables["students"] ?? []).find((s) => s.id === r.student_id);
                            return (
                              <tr key={r.id ?? i} className="border-b">
                                <td className="p-2 font-bold">
                                  {r.full_name ??
                                    s?.full_name ??
                                    r.title ??
                                    r.name ??
                                    r.label ??
                                    "—"}
                                </td>
                                <td className="p-2 text-center">
                                  {className(r.class_id ?? s?.class_id)}
                                </td>
                                <td className="p-2 text-center" dir="ltr">
                                  {r.attendance_date ??
                                    r.late_date ??
                                    r.occurred_on ??
                                    r.entry_date ??
                                    (r.achieved_at ?? r.awarded_at ?? r.created_at ?? "").slice(
                                      0,
                                      10,
                                    )}
                                </td>
                                <td className="p-2">
                                  <details>
                                    <summary className="cursor-pointer text-primary">عرض</summary>
                                    <pre
                                      className="max-w-xs whitespace-pre-wrap break-words text-xs"
                                      dir="ltr"
                                    >
                                      {JSON.stringify(r, null, 2)}
                                    </pre>
                                  </details>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
                {detail.data.report_html && (
                  <iframe
                    title="التقرير المحفوظ"
                    sandbox=""
                    srcDoc={detail.data.report_html}
                    className="h-[55vh] w-full border"
                  />
                )}
                <h4 className="font-bold">الملفات المحفوظة ({detailFiles.data?.length ?? 0})</h4>
                {detailFiles.isError && (
                  <p className="text-destructive">تعذر تحميل قائمة الملفات</p>
                )}
                {detailFiles.data?.map((f) => (
                  <div key={f.id} className="flex items-center justify-between gap-2 border-b py-2">
                    <span className="min-w-0 break-words text-sm">
                      {f.file_name} · {(f.size_bytes / 1024).toFixed(0)} KB
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!!busy}
                      onClick={() =>
                        void run(
                          async () =>
                            downloadArchiveBlob(await verifiedArchiveFile(f), f.file_name),
                          "استُرجع الملف وتأكدت سلامته",
                        )
                      }
                    >
                      <Download className="size-4" />
                      تنزيل
                    </Button>
                  </div>
                ))}
              </>
            )
          )}
        </DialogContent>
      </Dialog>
    </Module>
  );
}
