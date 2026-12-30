import { useMemo, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ClipboardList,
  FileSpreadsheet,
  Printer,
  Search,
  Target,
  Users,
  CircleDashed,
} from "lucide-react";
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
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { DataTable, exportSheet, formatDate } from "@/components/shared-ui";
import { printOfficialReport } from "@/lib/official-pdf";
import {
  analysisCatalog,
  buildIndicatorStatement,
  UNASSIGNED_DOMAIN,
} from "@/lib/tanafas-analysis";
import {
  outcomeLevelsForSubject,
  subjectScopeLabel,
  type TanafasData,
} from "@/lib/tanafas-data";

const wrap =
  "h-auto min-h-11 whitespace-normal py-2 text-start [&>span]:whitespace-normal [&>span]:break-words";
const itemWrap = "whitespace-normal break-words py-2 leading-relaxed";

export function TanafasAnalysisTab({ data }: { data: TanafasData }) {
  const [subjectId, setSubjectId] = useState("");
  const [domainId, setDomainId] = useState("");
  const [outcomeId, setOutcomeId] = useState("");
  const [indicatorId, setIndicatorId] = useState("");
  const [gradeId, setGradeId] = useState("");
  const [classId, setClassId] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [studentId, setStudentId] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const catalog = analysisCatalog(data, subjectId, domainId, outcomeId);
  const subject = data.subjects.find((s) => s.id === subjectId);
  // نطاق المادة وحدها: العلوم «طلاب الصف السادس» لا الثالث والسادس
  const scopeLabel = subjectScopeLabel(subject?.name, {
    outcomeLevels: subjectId ? outcomeLevelsForSubject(data, subjectId) : [],
  });
  const domain =
    domainId === UNASSIGNED_DOMAIN
      ? "بدون مجال"
      : catalog.domains.find((d) => d.id === domainId)?.name;
  const outcome = catalog.outcomes.find((o) => o.id === outcomeId);
  const indicator = catalog.indicators.find((i) => i.id === indicatorId);
  const eligible = useMemo(() => buildIndicatorStatement(data, indicatorId), [data, indicatorId]);
  const scoped = useMemo(
    () => buildIndicatorStatement(data, indicatorId, gradeId, classId),
    [data, indicatorId, gradeId, classId],
  );
  const grades = data.grades
    .filter((g) => eligible.some((r) => r.student.grade_id === g.id))
    .sort((a, b) => a.order_index - b.order_index);
  const classes = [
    ...new Map(
      eligible
        .filter((r) => (!gradeId || r.student.grade_id === gradeId) && r.student.class_id)
        .map(({ student: s }) => [
          s.class_id ?? "",
          [s.grade_name, s.class_name].filter(Boolean).join(" / "),
        ]),
    ).entries(),
  ];
  const recorded = scoped.filter((r) => r.recorded).length;
  const coverage = scoped.length ? Math.round((recorded / scoped.length) * 1000) / 10 : null;
  const rows = scoped.filter(
    (r) =>
      (status === "all" || r.recorded === (status === "done")) &&
      (!search.trim() ||
        `${r.student.full_name} ${r.student.student_number}`.includes(search.trim())),
  );
  const detail = scoped.find((r) => r.student.id === studentId);
  const headers = [
    "الطالب",
    "رقم الطالب",
    "الصف / الفصل",
    "حالة الرصد",
    "النقاط",
    "الراصد",
    "تاريخ الرصد",
  ];
  const reportRows = rows.map((r) => [
    r.student.full_name,
    r.student.student_number,
    [r.student.grade_name, r.student.class_name].filter(Boolean).join(" / "),
    r.recorded ? "تم الرصد" : "لم يتم الرصد",
    r.latest?.points ?? "—",
    r.latest?.teacher_name || "—",
    r.latest ? formatDate(r.latest.achieved_at) : "—",
  ]);
  const context = [subject?.name, domain, outcome?.title, indicator?.title]
    .filter(Boolean)
    .join(" / ");
  async function print() {
    setPrinting(true);
    try {
      await printOfficialReport({
        title: "بيان رصد الطلاب — تنافس",
        subtitle: context,
        headers,
        rows: reportRows,
        orientation: "landscape",
        summary: [
          `النطاق: ${scopeLabel} فقط — صفوف هذا البيان بعد الفلاتر: ${rows.length} من طلاب النطاق ${scoped.length}`,
          `تم الرصد في النطاق: ${recorded} — لم يتم: ${scoped.length - recorded}`,
          `اكتمال رصد المؤشر في النطاق: ${coverage ?? "—"}% (${recorded} من ${scoped.length} طالبًا من ${scopeLabel})`,
        ],
      });
    } finally {
      setPrinting(false);
    }
  }

  return (
    <div className="mt-5 space-y-6" dir="rtl">
      <section className="border-y border-border bg-secondary/30 py-5">
        <div className="mb-4 flex items-center gap-3">
          <BookOpen className="size-5 text-primary" />
          <h3 className="text-lg font-bold">تحليل نواتج التعلم</h3>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="min-w-0 space-y-2">
            <Label htmlFor="analysis-subject" className="flex items-center gap-2">
              <span className="text-primary">01</span> المادة
            </Label>
            <Select
              value={subjectId}
              onValueChange={(v) => {
                setSubjectId(v);
                setDomainId("");
                setOutcomeId("");
                setIndicatorId("");
                setGradeId("");
                setClassId("");
                setStudentId(null);
              }}
            >
              <SelectTrigger id="analysis-subject" className={wrap}>
                <SelectValue placeholder="اختر المادة" />
              </SelectTrigger>
              <SelectContent dir="rtl">
                {data.subjects
                  .filter((s) => s.is_active)
                  .sort((a, b) => a.order_index - b.order_index)
                  .map((s) => (
                    <SelectItem key={s.id} value={s.id} className={itemWrap}>
                      {s.icon} {s.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <div className="min-w-0 space-y-2">
            <Label htmlFor="analysis-domain" className="flex items-center gap-2">
              <span className="text-primary">02</span> المجال
            </Label>
            <Select
              value={domainId}
              disabled={!subjectId}
              onValueChange={(v) => {
                setDomainId(v);
                setOutcomeId("");
                setIndicatorId("");
                setGradeId("");
                setClassId("");
                setStudentId(null);
              }}
            >
              <SelectTrigger id="analysis-domain" className={wrap}>
                <SelectValue placeholder="اختر المجال" />
              </SelectTrigger>
              <SelectContent dir="rtl">
                {catalog.domains.map((d) => (
                  <SelectItem key={d.id} value={d.id} className={itemWrap}>
                    {d.name}
                  </SelectItem>
                ))}
                {catalog.hasUnassigned && (
                  <SelectItem value={UNASSIGNED_DOMAIN}>بدون مجال</SelectItem>
                )}
                {!catalog.domains.length && !catalog.hasUnassigned && (
                  <p className="p-3 text-sm text-muted-foreground">لا توجد مجالات متاحة</p>
                )}
              </SelectContent>
            </Select>
          </div>
          <div className="min-w-0 space-y-2">
            <Label htmlFor="analysis-outcome" className="flex items-center gap-2">
              <span className="text-primary">03</span> ناتج التعلم
            </Label>
            <Select
              value={outcomeId}
              disabled={!domainId}
              onValueChange={(v) => {
                setOutcomeId(v);
                setIndicatorId("");
                setGradeId("");
                setClassId("");
                setStudentId(null);
              }}
            >
              <SelectTrigger id="analysis-outcome" className={wrap}>
                <SelectValue placeholder="اختر الناتج" />
              </SelectTrigger>
              <SelectContent dir="rtl" className="max-w-[min(92vw,44rem)]">
                {catalog.outcomes.map((o) => (
                  <SelectItem key={o.id} value={o.id} className={itemWrap}>
                    {o.title}
                    {o.grade_id
                      ? ` — ${data.grades.find((g) => g.id === o.grade_id)?.name ?? ""}`
                      : ""}
                  </SelectItem>
                ))}
                {!catalog.outcomes.length && (
                  <p className="p-3 text-sm text-muted-foreground">لا توجد نواتج متاحة</p>
                )}
              </SelectContent>
            </Select>
          </div>
          <div className="min-w-0 space-y-2">
            <Label htmlFor="analysis-indicator" className="flex items-center gap-2">
              <span className="text-primary">04</span> المؤشر
            </Label>
            <Select
              value={indicatorId}
              disabled={!outcomeId}
              onValueChange={(v) => {
                setIndicatorId(v);
                setStudentId(null);
              }}
            >
              <SelectTrigger id="analysis-indicator" className={wrap}>
                <SelectValue placeholder="اختر المؤشر" />
              </SelectTrigger>
              <SelectContent dir="rtl" className="max-w-[min(92vw,44rem)]">
                {catalog.indicators.map((i, idx) => (
                  <SelectItem key={i.id} value={i.id} className={itemWrap}>
                    {idx + 1}. {i.title}
                  </SelectItem>
                ))}
                {!catalog.indicators.length && (
                  <p className="p-3 text-sm text-muted-foreground">لا توجد مؤشرات متاحة</p>
                )}
              </SelectContent>
            </Select>
          </div>
        </div>
      </section>

      {!indicator ? (
        <div className="flex min-h-52 flex-col items-center justify-center gap-4 py-8 text-center">
          <Target className="size-10 text-primary/60" />
          <h3 className="font-bold">
            {!subjectId
              ? "اختر المادة"
              : !domainId
                ? "اختر المجال"
                : !outcomeId
                  ? "اختر ناتج التعلم"
                  : "اختر المؤشر"}
          </h3>
          <div className="flex flex-wrap items-center justify-center gap-2 text-sm text-muted-foreground">
            {["المادة", "المجال", "الناتج", "المؤشر"].map((label, idx) => (
              <span key={label} className="flex items-center gap-2">
                {idx > 0 && <ChevronLeft className="size-4" />}
                {label}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <>
          <section className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="mb-2 text-sm text-muted-foreground">
                  {subject?.name} / {domain}
                </p>
                <h3 className="break-words text-lg leading-relaxed">{indicator.title}</h3>
                <p className="mt-2 break-words text-sm leading-relaxed text-muted-foreground">
                  {outcome?.title}
                </p>
              </div>
              <Badge variant="outline" className="shrink-0">
                {indicator.points} نقطة للمؤشر
              </Badge>
              <div className="flex shrink-0 flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!rows.length || printing}
                  onClick={print}
                >
                  <Printer className="size-4" />
                  {printing ? "جارٍ التجهيز" : "طباعة البيان"}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!rows.length}
                  onClick={() =>
                    exportSheet(
                      "بيان رصد تنافس.xlsx",
                      reportRows.map((r) =>
                        Object.fromEntries(headers.map((h, idx) => [h, (r[idx] ?? "") as string | number])),
                      ),
                      headers,
                    )
                  }
                >
                  <FileSpreadsheet className="size-4" />
                  Excel
                </Button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                {
                  label: "طلاب النطاق",
                  value: scoped.length,
                  icon: Users,
                  tone: "text-primary bg-primary/10",
                },
                {
                  label: "تم الرصد",
                  value: recorded,
                  icon: CheckCircle2,
                  tone: "text-success bg-success/10",
                },
                {
                  label: "لم يتم الرصد",
                  value: scoped.length - recorded,
                  icon: CircleDashed,
                  tone: "text-warning bg-warning/10",
                },
                {
                  label: "اكتمال الرصد (مرصود من النطاق)",
                  value: `${coverage ?? "—"}% (${recorded} من ${scoped.length})`,
                  icon: ClipboardList,
                  tone: "text-info bg-info/10",
                },
              ].map(({ label, value, icon: Icon, tone }) => (
                <div key={label} className="flex items-center gap-3 rounded-lg border bg-card p-4">
                  <span className={`grid size-9 shrink-0 place-items-center rounded-md ${tone}`}>
                    <Icon className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">{label}</p>
                    <p className="mt-1 text-2xl font-black tabular-nums">{value}</p>
                  </div>
                </div>
              ))}
            </div>
            <Progress value={coverage ?? 0} aria-label="نسبة رصد المؤشر" className="h-2" />
          </section>
          <section className="space-y-4 border-t pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="flex items-center gap-2 font-bold">
                <Users className="size-5 text-primary" />
                بيان الطلاب <Badge variant="secondary">{rows.length}</Badge>
              </h3>
            </div>
            <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-2">
                <Label htmlFor="analysis-grade">الصف</Label>
                <Select
                  value={gradeId || "all"}
                  onValueChange={(v) => {
                    setGradeId(v === "all" ? "" : v);
                    setClassId("");
                  }}
                >
                  <SelectTrigger id="analysis-grade">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent dir="rtl">
                    <SelectItem value="all">الصفان الثالث والسادس</SelectItem>
                    {grades.map((g) => (
                      <SelectItem key={g.id} value={g.id}>
                        {g.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="analysis-class">الفصل</Label>
                <Select
                  value={classId || "all"}
                  onValueChange={(v) => setClassId(v === "all" ? "" : v)}
                >
                  <SelectTrigger id="analysis-class">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent dir="rtl">
                    <SelectItem value="all">كل الفصول</SelectItem>
                    {classes.map(([id, name]) => (
                      <SelectItem key={id} value={id}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="analysis-search">بحث الطالب</Label>
                <div className="relative">
                  <Search className="pointer-events-none absolute end-3 top-3 size-4 text-muted-foreground" />
                  <Input
                    id="analysis-search"
                    className="pe-9"
                    placeholder="اسم الطالب أو رقمه"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="تصفية حالة الرصد">
              {[
                { id: "all", label: "الجميع", count: scoped.length },
                { id: "done", label: "تم الرصد", count: recorded },
                { id: "pending", label: "لم يتم الرصد", count: scoped.length - recorded },
              ].map((s) => (
                <Button
                  key={s.id}
                  size="sm"
                  variant={status === s.id ? "default" : "outline"}
                  aria-pressed={status === s.id}
                  onClick={() => setStatus(s.id)}
                >
                  {s.id === "done" ? (
                    <CheckCircle2 className="size-4" />
                  ) : s.id === "pending" ? (
                    <CircleDashed className="size-4" />
                  ) : (
                    <Users className="size-4" />
                  )}
                  {s.label} <span className="tabular-nums">{s.count}</span>
                </Button>
              ))}
            </div>
            {rows.length ? (
              <DataTable
                headers={["الطالب", "الصف / الفصل", "حالة الرصد", "النقاط", "آخر رصد", "التفاصيل"]}
                rows={rows.map((r) => [
                  <div className="min-w-36">
                    <p className="break-words font-bold leading-relaxed">{r.student.full_name}</p>
                    <p className="text-xs text-muted-foreground">{r.student.student_number}</p>
                  </div>,
                  [r.student.grade_name, r.student.class_name].filter(Boolean).join(" / "),
                  <Badge
                    variant="outline"
                    className={
                      r.recorded
                        ? "gap-1 border-success/30 bg-success/10 text-success"
                        : "gap-1 border-warning/30 bg-warning/10 text-foreground"
                    }
                  >
                    {r.recorded ? (
                      <CheckCircle2 className="size-3.5" />
                    ) : (
                      <CircleDashed className="size-3.5" />
                    )}
                    {r.recorded ? "تم الرصد" : "لم يتم الرصد"}
                  </Badge>,
                  r.latest?.points ?? "—",
                  r.latest ? (
                    <div>
                      <p className="break-words text-xs">{r.latest.teacher_name || "—"}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(r.latest.achieved_at)}
                      </p>
                    </div>
                  ) : (
                    "—"
                  ),
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`تفاصيل رصد ${r.student.full_name}`}
                    title="تفاصيل الرصد"
                    onClick={() => setStudentId(r.student.id)}
                  >
                    <ClipboardList className="size-4" />
                  </Button>,
                ])}
              />
            ) : (
              <p className="py-10 text-center text-muted-foreground">
                {scoped.length
                  ? "لا يوجد طلاب مطابقون للبحث أو حالة الرصد"
                  : "لا يوجد طلاب في النطاق المختار"}
              </p>
            )}
          </section>
        </>
      )}
      <Dialog
        open={Boolean(detail)}
        onOpenChange={(open) => {
          if (!open) setStudentId(null);
        }}
      >
        <DialogContent dir="rtl" className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="break-words text-start leading-relaxed">
              {detail?.student.full_name}
            </DialogTitle>
          </DialogHeader>
          {detail && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                {[detail.student.grade_name, detail.student.class_name].filter(Boolean).join(" / ")}{" "}
                · {detail.student.student_number}
              </p>
              <p className="break-words font-bold leading-relaxed">{indicator?.title}</p>
              {detail.history.length ? (
                detail.history.map((record) => (
                  <div key={record.id} className="space-y-3 border-t pt-4">
                    <div className="flex items-center justify-between gap-2">
                      <Badge
                        className="gap-1 border-success/30 bg-success/10 text-success"
                        variant="outline"
                      >
                        <CheckCircle2 className="size-4" />
                        تم الرصد
                      </Badge>
                      <b>{record.points} نقطة</b>
                    </div>
                    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                      <dt className="text-muted-foreground">الراصد</dt>
                      <dd className="break-words">{record.teacher_name || "—"}</dd>
                      <dt className="text-muted-foreground">التاريخ</dt>
                      <dd>{formatDate(record.achieved_at)}</dd>
                      <dt className="text-muted-foreground">الملاحظات</dt>
                      <dd className="whitespace-pre-wrap break-words">{record.note || "—"}</dd>
                    </dl>
                  </div>
                ))
              ) : (
                <p className="flex items-center gap-2 border-t py-4 text-muted-foreground">
                  <CircleDashed className="size-5 text-warning" />
                  لم يتم رصد هذا المؤشر للطالب
                </p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
