import { StudentWhatsAppName } from "@/components/guardian-whatsapp-button";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, FileDown, FileSpreadsheet, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loading, SearchField } from "@/components/shared-ui";
import { getSchoolContext } from "@/lib/people-data";
import {
  buildClassAbsenceReport,
  absenceReportExportRows,
  classAbsenceRecordingStatus,
  type AbsenceReportStudent,
  type AbsenceReportClass,
  type AbsenceReportRecord,
} from "@/lib/class-absence-report";
import {
  downloadOfficialReport,
  printOfficialReport,
  type OfficialReportOptions,
} from "@/lib/official-pdf";
import { tablePage } from "@/lib/table-page";
import { notifyError } from "@/lib/action-feedback";

export function ClassAbsenceReportTab({
  students,
  classes,
  records,
  observations,
  holidays,
  loading,
}: {
  students: AbsenceReportStudent[];
  classes: AbsenceReportClass[];
  records: AbsenceReportRecord[];
  observations: { class_id: string; attendance_date: string }[];
  holidays: string[];
  loading: boolean;
}) {
  const context = useQuery({ queryKey: ["school-context"], queryFn: getSchoolContext });
  const [mode, setMode] = useState("daily");
  const [date, setDate] = useState(() =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Riyadh",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date()),
  );
  const [month, setMonth] = useState(() => date.slice(0, 7));
  const [gradeId, setGradeId] = useState("all");
  const [classId, setClassId] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const from = mode === "daily" ? date : `${month}-01`;
  const to =
    mode === "daily"
      ? date
      : month
        ? new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0))
            .toISOString()
            .slice(0, 10)
        : "";
  const report = useMemo(
    () =>
      buildClassAbsenceReport({
        students,
        classes,
        records,
        observations,
        holidays,
        from,
        to,
        gradeId,
        classId,
      }),
    [students, classes, records, observations, holidays, from, to, gradeId, classId],
  );
  const grades = [
    ...new Map(classes.map((c) => [c.grade_id ?? "", c.grades?.name ?? "—"])).entries(),
  ];
  const classOptions = classes.filter((c) => gradeId === "all" || c.grade_id === gradeId);
  const filtered = report.rows.filter((r) =>
    `${r.full_name} ${r.student_number}`.includes(search.trim()),
  );
  const paging = tablePage(filtered, page);
  const title = mode === "daily" ? "تقرير الغياب اليومي للفصل" : "تقرير الغياب الشهري للفصل";
  const headers = [
    "م",
    "الطالب",
    "الصف / الفصل",
    "عدد أيام الغياب",
    "تواريخ الغياب",
    "العذر",
    "الملاحظات",
    "حالة الرصد",
  ];
  const summary = `الطلاب: ${report.rows.length} · الطلاب الغائبون: ${report.absentStudents} · أيام الغياب: ${report.absenceDays} · بعذر: ${report.excusedDays} · دون عذر: ${report.unexcusedDays}`;
  const exportRows = absenceReportExportRows(filtered);
  const options: OfficialReportOptions = {
    title,
    schoolName: context.data?.school?.name ?? null,
    academicYear: context.data?.school?.academic_year_label ?? null,
    subtitle: `${mode === "daily" ? date : month} — ${classId === "all" ? "كل الفصول" : (report.rows[0]?.classLabel ?? classOptions.find((c) => c.id === classId)?.name ?? "")}`,
    headers,
    rows: exportRows,
    summary: [
      summary,
      ...(report.unobservedClassDays
        ? [
            `إجمالي أيام الفصول بلا سجل غياب أو اعتماد «لا يوجد غياب»: ${report.unobservedClassDays}`,
          ]
        : []),
    ],
    orientation: "landscape",
    highlightedRowIndices: exportRows.flatMap((r, i) => (r[4] !== "—" ? [i] : [])),
  };
  async function exportReport(kind: "pdf" | "print" | "excel") {
    setBusy(true);
    try {
      if (kind === "excel") {
        const XLSX = await import("xlsx");
        const sheet = XLSX.utils.aoa_to_sheet([headers, ...exportRows]);
        sheet["!cols"] = [6, 32, 22, 14, 16, 18, 42, 28].map((wch) => ({ wch }));
        const book = XLSX.utils.book_new();
        book.Workbook = { Views: [{ RTL: true }] };
        XLSX.utils.book_append_sheet(book, sheet, "غياب الفصل");
        XLSX.writeFile(book, `${title}-${mode === "daily" ? date : month}.xlsx`);
      } else if (kind === "pdf") await downloadOfficialReport(options);
      else await printOfficialReport(options);
    } catch {
      notifyError("تعذر إصدار التقرير؛ حاول مرة أخرى");
    } finally {
      setBusy(false);
    }
  }
  const status = classAbsenceRecordingStatus;
  if (loading) return <Loading />;
  return (
    <section aria-label="تقرير غياب الفصل" className="student-class-absence-report space-y-4">
      <Tabs
        value={mode}
        onValueChange={(v) => {
          setMode(v);
          setPage(1);
        }}
      >
        <TabsList>
          <TabsTrigger value="daily">يومي</TabsTrigger>
          <TabsTrigger value="monthly">شهري</TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="student-class-absence-filters grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="min-w-0">
          <Label htmlFor="absence-report-period">{mode === "daily" ? "التاريخ" : "الشهر"}</Label>
          <Input
            id="absence-report-period"
            className="mt-2"
            type={mode === "daily" ? "date" : "month"}
            value={mode === "daily" ? date : month}
            onChange={(e) => {
              if (mode === "daily") setDate(e.target.value);
              else setMonth(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <div className="min-w-0">
          <Label>الصف</Label>
          <Select
            value={gradeId}
            onValueChange={(v) => {
              setGradeId(v);
              setClassId("all");
              setPage(1);
            }}
          >
            <SelectTrigger aria-label="صف تقرير الغياب" className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الصفوف</SelectItem>
              {grades
                .filter(([id]) => id)
                .map(([id, name]) => (
                  <SelectItem key={id} value={id}>
                    {name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-0">
          <Label>الفصل</Label>
          <Select
            value={classId}
            onValueChange={(v) => {
              setClassId(v);
              setPage(1);
            }}
          >
            <SelectTrigger aria-label="فصل تقرير الغياب" className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الفصول</SelectItem>
              {classOptions.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.grades?.name} / {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-0">
          <Label>بحث الطالب</Label>
          <SearchField
            className="mt-2"
            placeholder="الاسم أو رقم الطالب"
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
          />
        </div>
      </div>
      <dl className="student-class-absence-stats grid grid-cols-2 gap-3 border-y py-4 lg:grid-cols-5">
        {[
          ["طلاب الفصل", report.rows.length],
          ["الطلاب الغائبون", report.absentStudents],
          ["أيام الغياب", report.absenceDays],
          ["بعذر", report.excusedDays],
          ["دون عذر", report.unexcusedDays],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-xl font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {report.unobservedClassDays > 0 && (
        <p role="status" className="border-s-4 border-warning bg-warning/10 p-3 text-sm">
          إجمالي أيام الفصول بلا سجل غياب أو اعتماد «لا يوجد غياب»:{" "}
          <strong>{report.unobservedClassDays}</strong>
        </p>
      )}
      <div className="student-class-absence-actions flex flex-wrap gap-2">
        <Button
          disabled={busy || !from || !to}
          onClick={() => exportReport("print")}
          variant="outline"
        >
          <Printer /> طباعة التقرير
        </Button>
        <Button
          disabled={busy || !from || !to}
          onClick={() => exportReport("pdf")}
          variant="outline"
        >
          <FileDown /> PDF
        </Button>
        <Button
          disabled={busy || !from || !to}
          onClick={() => exportReport("excel")}
          variant="outline"
        >
          <FileSpreadsheet /> Excel
        </Button>
      </div>
      <div className="hidden overflow-hidden rounded-lg border bg-card md:block">
        <table className="w-full table-fixed text-right text-xs" dir="rtl">
          <thead className="bg-muted">
            <tr>
              {["الطالب", "عدد الغياب", "التاريخ", "العذر", "الملاحظات"].map((h) => (
                <th key={h} className="p-3 font-bold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {paging.rows.flatMap((r, i) => {
              const days = r.days.length ? r.days : [null];
              return days.map((d, j) => (
                <tr
                  key={`${r.id}-${j}`}
                  className={r.count ? "border-b bg-warning/10" : "border-b"}
                >
                  {j === 0 && (
                    <>
                      <td rowSpan={days.length} className="p-3 align-top">
                        <span className="font-bold">
                          {paging.start + i + 1}.{" "}
                          <StudentWhatsAppName
                            studentId={r.id}
                            studentName={r.full_name}
                            details={`تقرير الغياب للفترة ${from} إلى ${to}\nعدد أيام الغياب: ${r.count}\n${r.days.map((d) => `${d.date}: ${d.excused ? "بعذر" : "بدون عذر"} ${d.notes.join("؛ ")}`).join("\n")}`}
                          />
                        </span>
                        <span className="mt-1 block text-muted-foreground">{r.classLabel}</span>
                        <span className="mt-1 block text-muted-foreground">{status(r)}</span>
                      </td>
                      <td
                        rowSpan={days.length}
                        className="p-3 text-center align-top font-bold tabular-nums"
                      >
                        {r.count}
                      </td>
                    </>
                  )}
                  <td className="p-3" dir="ltr">
                    {d?.date ?? "—"}
                  </td>
                  <td className="p-3">
                    {d ? (
                      <Badge variant={d.excused ? "secondary" : "destructive"}>
                        {d.excused ? "يوجد عذر" : "لا يوجد عذر"}
                      </Badge>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="whitespace-normal p-3 leading-6">{d?.notes.join("؛ ") || "—"}</td>
                </tr>
              ));
            })}
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 md:hidden">
        {paging.rows.map((r, i) => (
          <article
            key={r.id}
            className={`min-w-0 rounded-lg border p-3 ${r.count ? "border-warning/40 bg-warning/10" : "bg-card"}`}
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="min-w-0 font-bold leading-6">
                {paging.start + i + 1}.{" "}
                <StudentWhatsAppName
                  studentId={r.id}
                  studentName={r.full_name}
                  details={`تقرير الغياب للفترة ${from} إلى ${to}\nعدد أيام الغياب: ${r.count}\n${r.days.map((d) => `${d.date}: ${d.excused ? "بعذر" : "بدون عذر"} ${d.notes.join("؛ ")}`).join("\n")}`}
                />
              </h3>
              <Badge className="shrink-0" variant={r.count ? "destructive" : "secondary"}>
                {r.count} غياب
              </Badge>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {r.classLabel} · {status(r)}
            </p>
            {r.days.map((d) => (
              <div key={d.date} className="mt-3 border-t pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <time dir="ltr" className="text-sm">
                    {d.date}
                  </time>
                  <Badge variant={d.excused ? "secondary" : "destructive"}>
                    {d.excused ? "يوجد عذر" : "لا يوجد عذر"}
                  </Badge>
                </div>
                <p className="mt-2 whitespace-normal text-sm leading-6">
                  {d.notes.join("؛ ") || "—"}
                </p>
              </div>
            ))}
          </article>
        ))}
      </div>
      {!filtered.length && (
        <p className="py-6 text-center text-muted-foreground">لا يوجد طلاب مطابقون للاختيار.</p>
      )}
      {paging.count > 1 && (
        <nav
          aria-label="صفحات تقرير الغياب"
          className="flex flex-wrap items-center justify-between gap-2"
        >
          <span className="text-sm text-muted-foreground">
            {paging.start + 1}–{paging.start + paging.rows.length} من {filtered.length}
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="icon"
              variant="outline"
              aria-label="الصفحة السابقة"
              disabled={paging.page === 1}
              onClick={() => setPage(paging.page - 1)}
            >
              <ChevronRight />
            </Button>
            <span>
              {paging.page} / {paging.count}
            </span>
            <Button
              size="icon"
              variant="outline"
              aria-label="الصفحة التالية"
              disabled={paging.page === paging.count}
              onClick={() => setPage(paging.page + 1)}
            >
              <ChevronLeft />
            </Button>
          </div>
        </nav>
      )}
    </section>
  );
}
