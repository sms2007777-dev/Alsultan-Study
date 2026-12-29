import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Eye, FileDown, FileSpreadsheet, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loading } from "@/components/shared-ui";
import { getSchoolContext, type getClassList } from "@/lib/people-data";
import type { SchoolHoliday, SchoolTerm, SchoolWeek } from "@/lib/school-calendar";
import {
  buildMonthlyRegister,
  hijriMonthOptions,
  monthlyRegisterTitle,
  todayRiyadh,
  type MonthlyRegisterMeta,
} from "@/lib/monthly-absence-register";
import {
  getMonthlyRegisterSources,
  getMonthlyRegisterYears,
} from "@/lib/monthly-absence-register-data";
import { getLetterhead } from "@/lib/letterhead";
import {
  buildMonthlyRegisterHtml,
  downloadMonthlyRegisterExcel,
  downloadMonthlyRegisterPdf,
  printMonthlyRegister,
} from "@/lib/monthly-absence-register-export";
import { notifyError } from "@/lib/action-feedback";

type ClassItem = Awaited<ReturnType<typeof getClassList>>[number];

export function MonthlyAbsenceRegisterTab({
  classes,
  terms,
  weeks,
  holidays,
  calendarLoading,
}: {
  classes: ClassItem[];
  terms: SchoolTerm[];
  weeks: SchoolWeek[];
  holidays: SchoolHoliday[];
  calendarLoading: boolean;
}) {
  const today = useMemo(() => todayRiyadh(), []);
  const context = useQuery({ queryKey: ["school-context"], queryFn: getSchoolContext });
  const schoolId = context.data?.school?.id ?? "";
  const yearsQuery = useQuery({
    queryKey: ["monthly-register-years", schoolId],
    queryFn: () => getMonthlyRegisterYears(schoolId),
    enabled: Boolean(schoolId),
  });
  const headQuery = useQuery({
    queryKey: ["report-letterhead"],
    queryFn: getLetterhead,
    enabled: Boolean(schoolId),
  });

  const years = yearsQuery.data ?? [];
  const grades = useMemo(() => {
    const map = new Map<string, string>();
    classes.forEach((c) => {
      if (c.grade_id && c.grades?.name) map.set(c.grade_id, c.grades.name);
    });
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [classes]);

  const [yearId, setYearId] = useState("");
  const [termId, setTermId] = useState("all");
  const [monthKey, setMonthKey] = useState("");
  const [gradeId, setGradeId] = useState("");
  const [classId, setClassId] = useState("");
  const [calendarOnly, setCalendarOnly] = useState(true);
  const [fitOnePage, setFitOnePage] = useState(true);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [busy, setBusy] = useState<"print" | "pdf" | "excel" | null>(null);

  useEffect(() => {
    if (!yearId && years.length) setYearId((years.find((y) => y.is_current) ?? years[0])?.id ?? "");
  }, [yearId, years]);
  useEffect(() => {
    if (termId === "all" && terms.length) {
      const active = terms.find((t) => today >= t.starts_on && today <= t.ends_on);
      if (active) setTermId(active.id);
    }
  }, [termId, terms, today]);
  useEffect(() => {
    if (!gradeId && grades.length) setGradeId(grades[0]?.id ?? "");
  }, [gradeId, grades]);

  const classOptions = useMemo(
    () => classes.filter((c) => !gradeId || c.grade_id === gradeId),
    [classes, gradeId],
  );
  useEffect(() => {
    if (classOptions.length && !classOptions.some((c) => c.id === classId))
      setClassId(classOptions[0]?.id ?? "");
  }, [classId, classOptions]);

  const selectedYear = years.find((y) => y.id === yearId) ?? years[0];
  const selectedTerm = termId === "all" ? undefined : terms.find((t) => t.id === termId);
  const activeRange = useMemo(() => {
    if (selectedTerm) return { starts_on: selectedTerm.starts_on, ends_on: selectedTerm.ends_on };
    if (selectedYear) return { starts_on: selectedYear.starts_on, ends_on: selectedYear.ends_on };
    return { starts_on: `${today.slice(0, 4)}-01-01`, ends_on: `${today.slice(0, 4)}-12-31` };
  }, [selectedTerm, selectedYear, today]);

  const monthOptions = useMemo(() => hijriMonthOptions(activeRange), [activeRange]);
  useEffect(() => {
    if (!monthOptions.length) return;
    if (!monthOptions.some((m) => m.key === monthKey)) {
      const current = monthOptions.find((m) => today >= m.from && today <= m.to);
      setMonthKey((current ?? monthOptions[0])?.key ?? "");
    }
  }, [monthKey, monthOptions, today]);

  const selectedMonth = monthOptions.find((m) => m.key === monthKey) ?? monthOptions[0];
  const selectedClass = classOptions.find((c) => c.id === classId);
  const selectedGradeName =
    grades.find((g) => g.id === gradeId)?.name ?? selectedClass?.grades?.name ?? "";

  const sources = useQuery({
    queryKey: ["monthly-register-sources", classId, selectedMonth?.from, selectedMonth?.to],
    queryFn: () => getMonthlyRegisterSources(classId, selectedMonth!.from, selectedMonth!.to),
    enabled: Boolean(classId && selectedMonth?.from && selectedMonth?.to),
  });

  const termWeeks = useMemo(
    () => (selectedTerm ? weeks.filter((w) => !w.term_id || w.term_id === selectedTerm.id) : weeks),
    [selectedTerm, weeks],
  );
  const report = useMemo(() => {
    if (!classId || !selectedMonth || !sources.data) return null;
    return buildMonthlyRegister({
      students: sources.data.students,
      records: sources.data.records,
      observations: sources.data.observations,
      classId,
      from: selectedMonth.from,
      to: selectedMonth.to,
      asOf: today,
      holidays: holidays.map((h) => h.holiday_date),
      year: selectedYear
        ? { starts_on: selectedYear.starts_on, ends_on: selectedYear.ends_on }
        : activeRange,
      ...(selectedTerm
        ? { term: { starts_on: selectedTerm.starts_on, ends_on: selectedTerm.ends_on } }
        : {}),
      weeks: termWeeks,
      calendarOnly,
    });
  }, [
    activeRange,
    calendarOnly,
    classId,
    holidays,
    selectedMonth,
    selectedTerm,
    selectedYear,
    sources.data,
    termWeeks,
    today,
  ]);

  const meta: MonthlyRegisterMeta = {
    schoolName: context.data?.school?.name ?? "المدرسة",
    gradeName: selectedGradeName,
    className: selectedClass?.name ?? "",
    monthLabel: selectedMonth?.label ?? "",
    yearLabel: selectedYear?.label ?? context.data?.school?.academic_year_label ?? "",
    termLabel: selectedTerm?.name ?? "جميع الفترات",
    principalName: headQuery.data?.principalName ?? "",
    vicePrincipalName: headQuery.data?.vicePrincipalName ?? "",
  };
  const title = monthlyRegisterTitle(meta.gradeName, meta.monthLabel || "—");
  const previewHtml = useMemo(
    () => (previewOpen && report ? buildMonthlyRegisterHtml(report, meta, { fitOnePage }) : ""),
    [
      previewOpen,
      report,
      fitOnePage,
      meta.schoolName,
      meta.gradeName,
      meta.className,
      meta.monthLabel,
      meta.yearLabel,
      meta.termLabel,
      meta.principalName,
      meta.vicePrincipalName,
    ],
  );

  async function runExport(kind: "print" | "pdf" | "excel") {
    if (!report) return;
    setBusy(kind);
    try {
      if (kind === "print") await printMonthlyRegister(report, meta, { fitOnePage });
      else if (kind === "pdf") await downloadMonthlyRegisterPdf(report, meta, { fitOnePage });
      else await downloadMonthlyRegisterExcel(report, meta);
    } catch {
      notifyError("تعذر إصدار سجل الغياب الشهري؛ حاول مرة أخرى");
    } finally {
      setBusy(null);
    }
  }

  if (context.isLoading || yearsQuery.isLoading || calendarLoading) return <Loading />;

  const canExport = Boolean(report && report.rows.length > 0 && report.days.length > 0);
  const mostAbsentText =
    !report || !report.mostAbsent.length
      ? "لا يوجد غياب"
      : `${report.mostAbsent
          .map((s) => s.name)
          .slice(0, 2)
          .join(
            "، ",
          )}${report.mostAbsent.length > 2 ? ` (+${report.mostAbsent.length - 2})` : ""} (${report.mostAbsent[0]?.total ?? 0})`;

  return (
    <section aria-label="سجل الغياب الشهري للطلاب" className="student-monthly-absence space-y-4">
      <div className="student-monthly-absence-filters grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="min-w-0">
          <Label>الصف الدراسي</Label>
          <Select
            value={gradeId}
            onValueChange={(v) => {
              setGradeId(v);
              setClassId("");
            }}
          >
            <SelectTrigger aria-label="الصف الدراسي" className="mt-2">
              <SelectValue placeholder="اختر الصف" />
            </SelectTrigger>
            <SelectContent>
              {grades.map((g) => (
                <SelectItem key={g.id} value={g.id}>
                  {g.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-0">
          <Label>الفصل والشعبة</Label>
          <Select value={classId} onValueChange={setClassId}>
            <SelectTrigger aria-label="الفصل والشعبة" className="mt-2">
              <SelectValue placeholder="اختر الفصل" />
            </SelectTrigger>
            <SelectContent>
              {classOptions.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-0">
          <Label>الشهر الهجري</Label>
          <Select value={monthKey} onValueChange={setMonthKey}>
            <SelectTrigger aria-label="الشهر الهجري" className="mt-2">
              <SelectValue placeholder="اختر الشهر" />
            </SelectTrigger>
            <SelectContent>
              {monthOptions.map((m) => (
                <SelectItem key={m.key} value={m.key}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-0">
          <Label>العام الدراسي</Label>
          <Select value={yearId} onValueChange={setYearId}>
            <SelectTrigger aria-label="العام الدراسي" className="mt-2">
              <SelectValue placeholder="اختر العام" />
            </SelectTrigger>
            <SelectContent>
              {years.map((y) => (
                <SelectItem key={y.id} value={y.id}>
                  {y.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-0">
          <Label>الفصل الدراسي</Label>
          <Select value={termId} onValueChange={setTermId}>
            <SelectTrigger aria-label="الفصل الدراسي" className="mt-2">
              <SelectValue placeholder="اختر الفصل الدراسي" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">جميع الفترات</SelectItem>
              {terms.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="student-monthly-absence-actions flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={calendarOnly} onCheckedChange={(v) => setCalendarOnly(Boolean(v))} />
            <span>عرض أيام التقويم الدراسي المعتمد فقط</span>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={fitOnePage} onCheckedChange={(v) => setFitOnePage(Boolean(v))} />
            <span>طباعة الكشف في صفحة واحدة (A4 أفقي)</span>
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={!canExport || busy !== null}
            variant="outline"
            onClick={() => setPreviewOpen(true)}
          >
            <Eye /> معاينة الطباعة
          </Button>
          <Button
            disabled={!canExport || busy !== null}
            variant="outline"
            onClick={() => runExport("print")}
          >
            <Printer /> طباعة الكشف
          </Button>
          <Button
            disabled={!canExport || busy !== null}
            variant="outline"
            onClick={() => runExport("pdf")}
          >
            <FileDown /> {busy === "pdf" ? "جاري التصدير..." : "تصدير PDF"}
          </Button>
          <Button
            disabled={!canExport || busy !== null}
            variant="outline"
            onClick={() => runExport("excel")}
          >
            <FileSpreadsheet /> تصدير Excel
          </Button>
        </div>
      </div>

      <header className="rounded-lg border bg-muted/30 p-4 text-center">
        <h2 className="text-base font-bold sm:text-lg">{title}</h2>
        <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
          {meta.schoolName} · الفصل: {meta.className || "—"} · {meta.yearLabel} · {meta.termLabel}
        </p>
      </header>

      {sources.isLoading ? (
        <Loading />
      ) : !report || !report.rows.length ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          لا يوجد طلاب مسجلون في الفصل المختار.
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 border-y py-4 sm:grid-cols-3 lg:grid-cols-5">
            {[
              ["إجمالي طلاب الفصل", String(report.rows.length)],
              ["طلاب لديهم غياب", String(report.absentStudents)],
              ["بدون غياب", String(report.withoutAbsence)],
              ["إجمالي حالات الغياب", String(report.totalAbsences)],
              ["الأكثر غيابًا", mostAbsentText],
            ].map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd
                  className="mt-1 truncate text-base font-bold tabular-nums sm:text-lg"
                  title={value}
                >
                  {value}
                </dd>
              </div>
            ))}
          </dl>

          {report.unobservedDates.length > 0 && (
            <p role="status" className="border-s-4 border-warning bg-warning/10 p-3 text-sm">
              يوجد <strong>{report.unobservedDates.length}</strong> يوم دوام لم يُرصد فيه الغياب
              للفصل بعد؛ وتظهر بلون تنبيهي في رأس الجدول للتمييز بين عدم الرصد واكتمال الحضور.
            </p>
          )}

          {!report.days.length ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              لا توجد أيام دوام مطابقة للشهر والتقويم المختار.
            </p>
          ) : (
            <>
              <div className="hidden overflow-x-auto rounded-lg border bg-card md:block">
                <table className="w-full border-collapse text-right text-xs" dir="rtl">
                  <thead>
                    <tr className="bg-primary text-primary-foreground">
                      <th className="sticky right-0 z-20 w-10 border border-border/40 bg-primary p-2 text-center font-bold">
                        م
                      </th>
                      <th className="sticky right-10 z-20 min-w-[200px] border border-border/40 bg-primary p-2 text-right font-bold">
                        اسم الطالب
                      </th>
                      {report.days.map((d) => (
                        <th
                          key={d.date}
                          className="min-w-[66px] border border-border/40 p-1.5 text-center font-bold"
                        >
                          <span className="block text-[11px]">{d.weekday}</span>
                          <span className="block text-[11px] opacity-90" dir="ltr">
                            {d.label}
                          </span>
                        </th>
                      ))}
                      <th className="min-w-[74px] border border-border/40 p-2 text-center font-bold">
                        الإجمالي
                      </th>
                    </tr>
                    <tr className="bg-muted/60 text-[11px]">
                      <th
                        colSpan={2}
                        className="sticky right-0 z-20 border bg-muted p-1.5 text-right font-semibold"
                      >
                        حالة رصد الفصل
                      </th>
                      {report.days.map((d) => (
                        <td
                          key={d.date}
                          className={`border p-1 text-center font-medium ${d.recording === "observed" ? "bg-success/10 text-success" : d.recording === "unobserved" ? "bg-warning/15 text-warning-foreground" : "text-muted-foreground"}`}
                        >
                          {d.recording === "observed"
                            ? "مكتمل"
                            : d.recording === "future"
                              ? "قادم"
                              : "لم يُرصد"}
                        </td>
                      ))}
                      <td className="border p-1 text-center">—</td>
                    </tr>
                  </thead>
                  <tbody>
                    {report.rows.map((r) => {
                      const set = new Set(r.absentDates);
                      return (
                        <tr key={r.id} className="border-b odd:bg-card even:bg-muted/20">
                          <td className="sticky right-0 z-10 border bg-inherit p-2 text-center font-bold tabular-nums">
                            {r.number}
                          </td>
                          <td className="sticky right-10 z-10 border bg-inherit p-2 font-semibold">
                            {r.name}
                          </td>
                          {report.days.map((d) => {
                            const absent = set.has(d.date);
                            return (
                              <td
                                key={d.date}
                                className={`border p-1.5 text-center ${absent ? "bg-destructive/15 font-bold text-destructive" : d.recording === "unobserved" ? "bg-warning/5" : ""}`}
                              >
                                {absent ? "غائب" : ""}
                              </td>
                            );
                          })}
                          <td
                            className={`border p-2 text-center font-bold tabular-nums ${r.total > 0 ? "bg-destructive/10 text-destructive" : ""}`}
                          >
                            {r.total}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="grid gap-3 md:hidden">
                {report.rows.map((r) => (
                  <article
                    key={r.id}
                    className={`rounded-lg border p-3 ${r.total > 0 ? "border-destructive/30 bg-destructive/5" : "bg-card"}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-bold leading-6">
                        {r.number}. {r.name}
                      </h3>
                      <Badge variant={r.total > 0 ? "destructive" : "secondary"}>
                        {r.total} غياب
                      </Badge>
                    </div>
                    {r.total > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5 border-t pt-2">
                        {r.absentDates.map((iso) => {
                          const day = report.days.find((d) => d.date === iso);
                          return (
                            <Badge
                              key={iso}
                              variant="outline"
                              className="border-destructive/40 bg-destructive/10 text-destructive"
                            >
                              غائب · {day ? `${day.weekday} ${day.label}` : iso}
                            </Badge>
                          );
                        })}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </>
          )}
        </>
      )}

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="flex h-[90vh] max-w-6xl flex-col gap-3 p-4">
          <DialogHeader className="flex flex-row items-center justify-between gap-2">
            <DialogTitle>معاينة الطباعة — {title}</DialogTitle>
            <div className="flex gap-2">
              <Button size="sm" disabled={busy !== null} onClick={() => runExport("print")}>
                <Printer /> طباعة
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={busy !== null}
                onClick={() => runExport("pdf")}
              >
                <FileDown /> PDF
              </Button>
            </div>
          </DialogHeader>
          <iframe
            title="معاينة سجل الغياب الشهري"
            srcDoc={previewHtml}
            className="w-full flex-1 rounded border bg-muted"
          />
        </DialogContent>
      </Dialog>
    </section>
  );
}
