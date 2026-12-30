import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileDown, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Empty, Loading, formatDate } from "@/components/shared-ui";
import { getSubjects, getTeacherList } from "@/lib/people-data";
import { resolveTeacherScope, scopeClassIds } from "@/lib/teacher-assignment";
import { getLetterhead } from "@/lib/letterhead";
import { downloadOfficialReport, printOfficialReport } from "@/lib/official-pdf";
import { runAction } from "@/lib/action-feedback";
import {
  buildTeacherNafesReport,
  formatCountOf,
  teacherReportClassDiagnostics,
  teacherReportStatus,
} from "@/lib/teacher-nafes-report";
import type { TanafasData } from "@/lib/tanafas-data";

/**
 * «11 من 33» بترتيب بصري ثابت من اليسار لليمين داخل النص العربي:
 * dir="ltr" مع عزل ثنائي الاتجاه، فلا تظهر «33 من 11» أبدًا.
 */
function Num({ a, b, unit }: { a: number; b: number; unit?: string }) {
  return (
    <span dir="ltr" className="inline-block tabular-nums [unicode-bidi:isolate]">
      {formatCountOf(a, b, unit)}
    </span>
  );
}

/** نسبة «33.3٪» بترتيب بصري ثابت */
function Pct({ value }: { value: number | null }) {
  return (
    <span dir="ltr" className="inline-block tabular-nums [unicode-bidi:isolate]">
      {value ?? "—"}٪
    </span>
  );
}

/** أسماء الناقصين: العدد أولًا ثم قائمة مرقمة مرتبة أبجديًا بلا تداخل */
function MissingNames({ names }: { names: string[] }) {
  const sorted = [...names].sort((a, b) => a.localeCompare(b, "ar"));
  return (
    <span className="block">
      <span className="font-bold">الناقصون: {sorted.length}</span>
      <span className="mt-1 block space-y-0.5">
        {sorted.map((name, i) => (
          <span key={`${name}-${i}`} className="block leading-relaxed">
            <bdi dir="ltr" className="tabular-nums text-muted-foreground">{i + 1}.</bdi> {name}
          </span>
        ))}
      </span>
    </span>
  );
}

/** حالة رصد ناتج بلغة بشرية، لا أزواج خام */
function outcomeRecordingText(r: {
  status: string;
  totalStudents: number;
  indicators: number;
  missingStudents: string[];
}) {
  if (r.status === "complete")
    return `رُصد لجميع الطلاب (${r.totalStudents} طالبًا × ${r.indicators} مؤشرًا)`;
  if (r.status === "unrecorded") return "لم يُرصد لأي طالب";
  return `ناقص ${r.missingStudents.length} طالبًا من ${r.totalStudents} طالبًا`;
}

export function TeacherNafesReportTab({
  data,
  userId,
  canManage,
}: {
  data: TanafasData;
  userId: string | undefined;
  canManage: boolean;
}) {
  const directory = useQuery({ queryKey: ["teacher-nafes-directory"], queryFn: getTeacherList });
  const catalog = useQuery({ queryKey: ["subjects"], queryFn: getSubjects });
  const head = useQuery({ queryKey: ["report-letterhead"], queryFn: getLetterhead });
  const [teacherId, setTeacherId] = useState(canManage ? "" : (userId ?? ""));
  const [subjectId, setSubjectId] = useState("");
  const [classId, setClassId] = useState("all");
  const [status, setStatus] = useState("all");
  const [notes, setNotes] = useState("");
  const [principal, setPrincipal] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const teachers = (directory.data?.teachers ?? []).filter(
    (t) => t.is_active && (canManage || t.id === userId),
  );
  const actualTeacher = canManage ? teacherId : (userId ?? "");
  const teacherName =
    teachers.find((t) => t.id === actualTeacher)?.full_name ??
    data.achievements.find((a) => a.teacher_id === actualTeacher)?.teacher_name ??
    "";
  // نطاق المعلم من إسناده الرسمي: مواده في تنافس وفصوله في كل مادة.
  // لا تظهر في التقرير مادة لم تُسند له، ولا فصل أُسند له في مادة أخرى.
  const scope = useMemo(
    () =>
      resolveTeacherScope(
        directory.data?.assignments ?? [],
        catalog.data ?? [],
        data.subjects.filter((s) => s.is_active),
        actualTeacher,
      ),
    [directory.data, catalog.data, data.subjects, actualTeacher],
  );
  const teacherSubjects = data.subjects.filter(
    (s) => s.is_active && scope.groups.some((g) => g.tanafasSubjectId === s.id),
  );
  // معلم بمادة واحدة تُختار مادته تلقائيًا — لا تقرير فارغ بانتظار نقرة
  const singleSubjectId = teacherSubjects.length === 1 ? teacherSubjects[0]!.id : "";
  useEffect(() => {
    if (actualTeacher && singleSubjectId && subjectId !== singleSubjectId) {
      setSubjectId(singleSubjectId);
      setClassId("all");
      setSelected(null);
    }
  }, [actualTeacher, singleSubjectId, subjectId]);
  // تشخيص الفصول: الظاهرة في صفوف المادة المستهدفة، والمختفية بسببها
  // الصريح (إسناد بلا مادة/بلا طلاب/صف غير مستهدف) بدل الصمت
  const diagnostics = useMemo(
    () =>
      subjectId
        ? teacherReportClassDiagnostics(data, {
            subjectId,
            assignedClassIds: scopeClassIds(scope, subjectId),
            subjectlessClassIds: scope.subjectlessClassIds,
            unmatchedSubjectNames: scope.unmatched.map((u) => u.subjectName),
          })
        : null,
    [data, scope, subjectId],
  );
  const classes = diagnostics?.classes ?? [];
  // فصل مختار لم يعد ظاهرًا (تغيّرت المادة/الإسناد) يعود للجمع الافتراضي
  useEffect(() => {
    if (classId !== "all" && classes.length && !classes.some((c) => c.id === classId))
      setClassId("all");
  }, [classId, classes]);
  const selectedClasses = classes.filter((c) => classId === "all" || c.id === classId);
  const selectedClassNames = selectedClasses.map((c) => `${c.gradeName} / ${c.name}`).join(" + ");
  const report = useMemo(
    () =>
      buildTeacherNafesReport(
        data,
        actualTeacher,
        subjectId,
        selectedClasses.map((c) => c.id),
      ),
    [data, actualTeacher, subjectId, classes, classId],
  );
  const visible = report.rows.filter((r) => status === "all" || r.status === status);
  const detail = report.rows.find((r) => r.key === selected);
  const subject = data.subjects.find((s) => s.id === subjectId)?.name ?? "";
  // تفسير مقام أزواج طالب×مؤشر فصلًا فصلًا، فلا تظهر آلاف بلا مصدر
  const denominatorText = report.classBreakdown
    .map((c) => `${c.className}: ${c.students} طالبًا × ${c.indicators} مؤشرًا = ${c.required} زوجًا`)
    .join(" + ");
  // طباعة/PDF: الصفحة الأولى خطاب + ملخص مؤشرات + شريط حالة، ثم جدول
  // مجمع بالحالة. أسماء الناقصين للناقص جزئيًا فقط؛ لم ينفذ = «جميع طلاب
  // الفصل (N طالبًا)» بلا تكرار القائمة، والمكتمل = «رُصد جميع الطلاب».
  const statusOrder = ["partial", "unrecorded", "complete"] as const;
  const groupedRows: (string | number)[][] = [];
  const highlightedRowIndices: number[] = [];
  for (const status of statusOrder) {
    const group = report.outcomeRows.filter((r) => r.status === status);
    if (!group.length) continue;
    highlightedRowIndices.push(groupedRows.length);
    groupedRows.push([
      "",
      "",
      `نواتج ${teacherReportStatus[status]} (${group.length} من ${report.totalOutcomes} ناتجًا)`,
      teacherReportStatus[status],
      "",
      "",
    ]);
    for (const r of group) {
      groupedRows.push([
        r.gradeName,
        `الفصل ${r.classShort}`,
        r.outcome,
        teacherReportStatus[r.status],
        outcomeRecordingText(r),
        r.status === "complete"
          ? "رُصد جميع الطلاب"
          : r.status === "unrecorded"
            ? `جميع طلاب الفصل (${r.totalStudents} طالبًا)`
            : `الناقصون: ${r.missingStudents.length}\n${[...r.missingStudents].sort((a, b) => a.localeCompare(b, "ar")).map((n, i) => `${i + 1}. ${n}`).join("\n")}`,
      ]);
    }
  }
  const options = {
    title: "تقرير إنجاز المعلم في نافس",
    subtitle: `المعلم: ${teacherName} — المادة: ${subject} — الفصول: ${selectedClassNames}`,
    introduction: [
      `تقرير رصد مؤشرات نافس — ${subject} — ${selectedClassNames} (${report.totalStudents} طالبًا).`,
      ...(report.combinedExplanation
        ? [
            `عند جمع الفصول يُحتسب الناتج مكتملًا فقط إذا اكتمل في كل فصل وحده: مكتمل في الفصول كلها ${report.combinedExplanation.completeInAll} + مكتمل في فصل دون آخر ${report.combinedExplanation.completeInSomeOnly} (ناقص في الجمع) + ناقص دون اكتمال أي فصل ${report.combinedExplanation.partialWithoutComplete} + لم ينفذ في أي فصل ${report.combinedExplanation.unrecordedInAll} = ${report.combinedExplanation.total} ناتجًا.`,
          ]
        : []),
    ].join("\n"),
    infoTable: {
      headers: ["المعلم", "المادة", "الصف", "الفصل"],
      rows: selectedClasses.map((c) => [teacherName, subject, c.gradeName, `الفصل ${c.name}`]),
    },
    kpiChart: {
      title: "حالة النواتج",
      percentLabel: `اكتمال رصد النواتج ${report.outcomeCompletionRate ?? "—"}٪ (${report.completeOutcomes} من ${report.totalOutcomes})`,
      segments: [
        { label: "مكتمل", value: report.completeOutcomes, color: [20, 155, 151] as [number, number, number] },
        { label: "ناقص", value: report.partialOutcomes, color: [201, 162, 39] as [number, number, number] },
        { label: "لم ينفذ", value: report.unrecordedOutcomes, color: [176, 65, 62] as [number, number, number] },
      ],
      bars: report.classBreakdown.map((c) => ({
        label: `${c.className}: مكتمل ${c.completeOutcomes} من ${c.outcomes} · ناقص ${c.partialOutcomes} · لم ينفذ ${c.unrecordedOutcomes}`,
        segments: [
          { label: "مكتمل", value: c.completeOutcomes, color: [20, 155, 151] as [number, number, number] },
          { label: "ناقص", value: c.partialOutcomes, color: [201, 162, 39] as [number, number, number] },
          { label: "لم ينفذ", value: c.unrecordedOutcomes, color: [176, 65, 62] as [number, number, number] },
        ],
      })),
    },
    headers: ["الصف", "الفصل", "ناتج التعلم", "الحالة", "حالة الرصد", "الطلاب الناقصون"],
    rows: groupedRows,
    highlightedRowIndices,
    compact: true,
    columnWidths: [18, 16, 62, 15, 30, 45],
    summary: [
      ...(notes.trim() ? [`ملاحظات المتابعة: ${notes.trim()}`] : []),
      "نأمل استكمال النواتج الناقصة ومعالجة ما لم ينفذ وتحديث الرصد في المنصة بما يعكس التنفيذ الفعلي. شاكرين لكم جهودكم.",
    ],
    signatures: [
      { role: "توقيع المعلم", name: teacherName },
      { role: "مدير المدرسة", name: principal || head.data?.principalName || "" },
    ],
    orientation: "portrait" as const,
  };
  if (directory.isLoading) return <Loading />;
  if (directory.isError) return <Empty subtitle="" title="تعذر تحميل المعلمين" />;
  return (
    <section className="space-y-4" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">تقرير المعلم</h2>
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={!head.data || !actualTeacher || !subjectId || !report.rows.length}
            onClick={() =>
              runAction({ key: "teacher-nafes-print", success: "تم تجهيز التقرير للطباعة" }, () =>
                printOfficialReport(options),
              )
            }
          >
            <Printer /> طباعة التقرير والخطاب
          </Button>
          <Button
            variant="outline"
            disabled={!head.data || !actualTeacher || !subjectId || !report.rows.length}
            onClick={() =>
              runAction({ key: "teacher-nafes-pdf", success: "تم حفظ تقرير إنجاز المعلم" }, () =>
                downloadOfficialReport(options),
              )
            }
          >
            <FileDown /> PDF
          </Button>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label>المعلم</Label>
          <Select
            value={actualTeacher}
            disabled={!canManage}
            onValueChange={(v) => {
              setTeacherId(v);
              setSubjectId("");
              setClassId("all");
              setSelected(null);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="اختر المعلم" />
            </SelectTrigger>
            <SelectContent>
              {teachers.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.full_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>المادة</Label>
          <Select
            value={subjectId}
            onValueChange={(v) => {
              setSubjectId(v);
              setClassId("all");
              setSelected(null);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="اختر المادة" />
            </SelectTrigger>
            <SelectContent>
              {teacherSubjects.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {subjectId && classes.length > 0 && (
        <div>
          <Label>فصول المعلم في المادة — فصل واحد أو الفصول معًا</Label>
          <div className="mt-1.5 flex flex-wrap gap-2" role="group" aria-label="اختيار الفصل">
            {classes.map((c) => (
              <Button
                key={c.id}
                type="button"
                variant={classId === c.id ? "default" : "outline"}
                aria-pressed={classId === c.id}
                onClick={() => {
                  setClassId(c.id);
                  setSelected(null);
                }}
              >
                {c.gradeName.replace(/^الصف\s+/, "")} {c.name} ({c.students} طالبًا)
              </Button>
            ))}
            {classes.length > 1 && (
              <Button
                type="button"
                variant={classId === "all" ? "default" : "outline"}
                aria-pressed={classId === "all"}
                onClick={() => {
                  setClassId("all");
                  setSelected(null);
                }}
              >
                {classes.length === 2 ? "الفصلان معًا" : "كل الفصول معًا"} (
                {classes.map((c) => c.name).join(" + ")} —{" "}
                {classes.reduce((sum, c) => sum + c.students, 0)} طالبًا)
              </Button>
            )}
          </div>
        </div>
      )}
      {diagnostics && diagnostics.warnings.length > 0 && (
        <div
          role="alert"
          className="space-y-1 rounded-[var(--radius)] border border-amber-500/50 bg-amber-500/10 p-3 text-sm leading-relaxed"
        >
          {diagnostics.warnings.map((w) => (
            <p key={w}>{w}</p>
          ))}
        </div>
      )}
      {!actualTeacher ? (
        <Empty subtitle="" title="اختر المعلم" />
      ) : !scope.groups.length ? (
        <Empty
          subtitle={
            scope.unmatched.length
              ? `مادة الإسناد «${scope.unmatched.map((u) => u.subjectName).join("، ")}» لا تطابق أي مادة في تنافس — صحّح اسم المادة من شاشة المعلمين أو مواد تنافس.`
              : "أسند للمعلم مادته وفصوله من شاشة المعلمين (إسناد لكل مادة مجموعة فصول) ليظهر تقريره."
          }
          title="لا يوجد إسناد مادة وفصول لهذا المعلم في تنافس"
        />
      ) : !subjectId ? (
        <Empty subtitle="تظهر هنا مواد المعلم المسندة فقط" title="اختر المادة" />
      ) : !classes.length ? (
        <Empty
          subtitle={
            diagnostics?.warnings.length
              ? "انظر التنبيه أعلاه لسبب عدم ظهور أي فصل وكيفية تصحيح الإسناد."
              : "أسند للمعلم فصوله في هذه المادة من شاشة المعلمين."
          }
          title="لا توجد فصول ظاهرة لهذا المعلم في المادة المختارة"
        />
      ) : !report.rows.length ? (
        <Empty subtitle="" title="لا توجد مؤشرات نشطة لهذه المادة في الفصول المحددة" />
      ) : (
        <>
          <div className="overflow-x-auto rounded-[var(--radius)] border">
            <table className="w-full text-sm">
              <thead className="bg-[#1e407c] text-white">
                <tr>
                  {["المعلم", "المادة", "الصف", "الفصل"].map((h) => (
                    <th key={h} className="p-2 text-center font-bold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {selectedClasses.map((c) => (
                  <tr key={c.id} className="border-t bg-card text-center">
                    <td className="p-2 font-semibold">{teacherName}</td>
                    <td className="p-2">{subject}</td>
                    <td className="p-2">{c.gradeName}</td>
                    <td className="p-2">الفصل {c.name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm text-muted-foreground">
            النطاق: {report.scopeLabel} — الفصول المحددة: {selectedClassNames} (
            {report.totalStudents} طالبًا) · نواتج المادة في هذا النطاق: {report.totalOutcomes}{" "}
            ناتجًا · مؤشراتها: {report.totalIndicators} مؤشرًا
          </p>
          <div className="rounded-[var(--radius)] border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold">حالة النواتج</p>
              <p className="text-sm text-muted-foreground">
                اكتمال رصد النواتج <Pct value={report.outcomeCompletionRate} />{" "}
                (<Num a={report.completeOutcomes} b={report.totalOutcomes} unit="ناتجًا" />)
              </p>
            </div>
            <div
              className="mt-3 flex h-4 overflow-hidden rounded-full bg-muted"
              role="img"
              aria-label={`مكتمل ${report.completeOutcomes} من ${report.totalOutcomes}، ناقص ${report.partialOutcomes}، لم ينفذ ${report.unrecordedOutcomes}`}
            >
              {[
                ["#149b97", report.completeOutcomes],
                ["#c9a227", report.partialOutcomes],
                ["#b0413e", report.unrecordedOutcomes],
              ].map(([color, value]) =>
                Number(value) > 0 && report.totalOutcomes > 0 ? (
                  <div
                    key={String(color)}
                    style={{
                      backgroundColor: String(color),
                      width: `${(Number(value) / report.totalOutcomes) * 100}%`,
                    }}
                  />
                ) : null,
              )}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <span><i className="me-1 inline-block size-2.5 rounded-full bg-[#149b97]" />مكتمل <Num a={report.completeOutcomes} b={report.totalOutcomes} /></span>
              <span><i className="me-1 inline-block size-2.5 rounded-full bg-[#c9a227]" />ناقص <Num a={report.partialOutcomes} b={report.totalOutcomes} /></span>
              <span><i className="me-1 inline-block size-2.5 rounded-full bg-[#b0413e]" />لم ينفذ <Num a={report.unrecordedOutcomes} b={report.totalOutcomes} /></span>
              <span className="text-muted-foreground">
                اكتمال رصد المؤشرات <Pct value={report.coverage} /> من المطلوب لجميع الطلاب
                (مؤشرات مكتملة{" "}
                <Num a={report.indicatorSummary.complete} b={report.indicatorSummary.total} />)
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4 rounded-[var(--radius)] border bg-card p-4">
            <svg viewBox="0 0 100 100" className="size-28 shrink-0" role="img" aria-label="رسم حالة النواتج">
              {(() => {
                const segs = [
                  ["#149b97", report.completeOutcomes],
                  ["#c9a227", report.partialOutcomes],
                  ["#b0413e", report.unrecordedOutcomes],
                ] as const;
                let acc = 0;
                return segs.map(([color, value]) => {
                  const frac = report.totalOutcomes ? value / report.totalOutcomes : 0;
                  const dash = `${frac * 251.2} 251.2`;
                  const offset = 62.8 - acc * 251.2;
                  acc += frac;
                  return value ? (
                    <circle key={color} cx="50" cy="50" r="40" fill="none" stroke={color} strokeWidth="16" strokeDasharray={dash} strokeDashoffset={offset} />
                  ) : null;
                });
              })()}
              <text x="50" y="55" textAnchor="middle" fontSize="15" fontWeight="bold">
                {report.outcomeCompletionRate ?? "—"}٪
              </text>
            </svg>
            <div className="min-w-56 flex-1 space-y-2">
              {report.classBreakdown.map((c) => (
                <div key={c.classId} className="text-sm">
                  <p className="mb-1 font-semibold">
                    {c.className}: مكتمل <Num a={c.completeOutcomes} b={c.outcomes} /> · ناقص{" "}
                    {c.partialOutcomes} · لم ينفذ {c.unrecordedOutcomes}
                  </p>
                  <div className="flex h-3 overflow-hidden rounded-full bg-muted">
                    {[
                      ["#149b97", c.completeOutcomes],
                      ["#c9a227", c.partialOutcomes],
                      ["#b0413e", c.unrecordedOutcomes],
                    ].map(([color, value]) =>
                      Number(value) > 0 && c.outcomes > 0 ? (
                        <div key={String(color)} style={{ backgroundColor: String(color), width: `${(Number(value) / c.outcomes) * 100}%` }} />
                      ) : null,
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
          {report.combinedExplanation && (
            <div className="rounded-[var(--radius)] border border-teal-600/40 bg-teal-600/5 p-3 text-sm leading-relaxed">
              <p className="font-bold">لماذا يقلّ المكتمل عند جمع الفصول؟</p>
              <p className="mt-1">
                الناتج يُحتسب مكتملًا في الجمع فقط إذا اكتمل في كل فصل وحده.{" "}
                <strong>مكتمل في الفصول كلها: {report.combinedExplanation.completeInAll}</strong> ·{" "}
                مكتمل في فصل دون آخر: {report.combinedExplanation.completeInSomeOnly} (يُحتسب
                ناقصًا في الجمع) · ناقص دون اكتمال أي فصل:{" "}
                {report.combinedExplanation.partialWithoutComplete} · لم ينفذ في أي فصل:{" "}
                {report.combinedExplanation.unrecordedInAll} — المجموع{" "}
                <Num a={report.combinedExplanation.total} b={report.totalOutcomes} unit="ناتجًا" />.
              </p>
            </div>
          )}
          {report.classBreakdown.length > 1 && (
            <div className="grid gap-2 sm:grid-cols-2">
              {report.classBreakdown.map((c) => (
                <div key={c.classId} className="rounded-[var(--radius)] border bg-card p-3 text-sm">
                  <p className="font-bold">{c.className}</p>
                  <p className="mt-1 text-muted-foreground">
                    {c.students} طالبًا · نواتج مكتملة{" "}
                    <Num a={c.completeOutcomes} b={c.outcomes} /> · ناقصة {c.partialOutcomes} ·
                    لم تنفذ {c.unrecordedOutcomes}
                  </p>
                  <p className="text-muted-foreground">
                    اكتمال رصد مؤشرات الفصل <Pct value={c.coverage} /> من المطلوب لطلابه ({c.students}{" "}
                    طالبًا × {c.indicators} مؤشرًا)
                  </p>
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <div className="text-sm leading-relaxed">
              <Badge variant="outline" className="h-auto whitespace-normal py-1 text-start leading-relaxed">
                المؤشرات: مكتمل{" "}
                <Num a={report.indicatorSummary.complete} b={report.indicatorSummary.total} /> · ناقص{" "}
                {report.indicatorSummary.partial} · لم ينفذ {report.indicatorSummary.unrecorded} ·
                اكتمال رصد المؤشرات <Pct value={report.coverage} /> من المطلوب لجميع الطلاب
              </Badge>
              <details className="mt-1 text-xs text-muted-foreground">
                <summary className="cursor-pointer">تفصيل حسابي (للمدقق)</summary>
                <p className="mt-1">
                  أزواج طالب×مؤشر مرصودة{" "}
                  <Num a={report.recorded} b={report.required} unit="زوجًا" /> — المقام:{" "}
                  {denominatorText}
                </p>
              </details>
            </div>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">جميع المؤشرات</SelectItem>
                {Object.entries(teacherReportStatus).map(([k, v]) => (
                  <SelectItem key={k} value={k}>
                    {v}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <section>
            <h3 className="mb-2 font-bold">حالة نواتج المعلم — المكتمل فقط برصد جميع الطلاب</h3>
            {/* الجوال: بطاقات مقروءة بلا أعمدة مقصوصة ولا نص كلمة في كل سطر */}
            <div className="grid gap-2 sm:hidden">
              {report.outcomeRows.map((r) => (
                <article key={r.key} className="rounded-[var(--radius)] border bg-card p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-muted-foreground">{r.className}</span>
                    <Badge variant={r.status === "complete" ? "default" : "outline"}>
                      {teacherReportStatus[r.status]}
                    </Badge>
                  </div>
                  <p className="mt-1.5 font-semibold leading-relaxed">{r.outcome}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{outcomeRecordingText(r)}</p>
                  <p className="mt-1 text-sm leading-relaxed">
                    {r.status === "complete"
                      ? "رُصد جميع الطلاب"
                      : r.status === "unrecorded"
                        ? `جميع طلاب الفصل (${r.totalStudents} طالبًا)`
                        : <MissingNames names={r.missingStudents} />}
                  </p>
                </article>
              ))}
            </div>
            <div className="hidden overflow-x-auto sm:block">
              <table className="mb-5 w-full text-sm">
                <thead className="bg-muted">
                  <tr>
                    {["الصف", "الفصل", "ناتج التعلم", "الحالة", "حالة الرصد", "الطلاب الناقصون"].map((h) => (
                      <th className="p-2 text-start" key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {report.outcomeRows.map((r) => (
                    <tr key={r.key} className="border-b align-top">
                      <td className="whitespace-nowrap p-2">{r.gradeName}</td>
                      <td className="whitespace-nowrap p-2">الفصل {r.classShort}</td>
                      <td className="min-w-56 p-2 font-semibold leading-relaxed">{r.outcome}</td>
                      <td className="p-2">
                        <Badge variant={r.status === "complete" ? "default" : "outline"}>
                          {teacherReportStatus[r.status]}
                        </Badge>
                      </td>
                      <td className="min-w-40 p-2 leading-relaxed">{outcomeRecordingText(r)}</td>
                      <td className="min-w-48 p-2 leading-relaxed">
                        {r.status === "complete"
                          ? "رُصد جميع الطلاب"
                          : r.status === "unrecorded"
                            ? `جميع طلاب الفصل (${r.totalStudents} طالبًا)`
                            : <MissingNames names={r.missingStudents} />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section>
            <h3 className="mb-2 font-bold">تفصيل المؤشرات</h3>
            <div className="grid gap-2 sm:hidden">
              {visible.map((r) => (
                <article key={r.key} className="rounded-[var(--radius)] border bg-card p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-muted-foreground">{r.className}</span>
                    <Badge variant={r.status === "complete" ? "default" : "outline"}>
                      {teacherReportStatus[r.status]}
                    </Badge>
                  </div>
                  <p className="mt-1.5 font-semibold leading-relaxed">{r.indicator}</p>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{r.outcome}</p>
                  <p className="mt-1 text-sm">
                    المرصود <Num a={r.recorded} b={r.total} unit="طالبًا" /> · النقاط {r.points}
                  </p>
                  <Button variant="outline" size="sm" className="mt-2" onClick={() => setSelected(r.key)}>
                    المتبقي {r.remaining} طالبًا — عرضهم
                  </Button>
                </article>
              ))}
            </div>
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full text-sm">
                <thead className="bg-muted">
                  <tr>
                    {["الفصل", "ناتج التعلم", "المؤشر", "الحالة", "المرصود", "المتبقي", "النقاط"].map(
                      (h) => (
                        <th className="p-2 text-start" key={h}>
                          {h}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => (
                    <tr key={r.key} className="border-b align-top">
                      <td className="whitespace-nowrap p-2">{r.className}</td>
                      <td className="min-w-48 p-2 leading-relaxed text-muted-foreground">{r.outcome}</td>
                      <td className="min-w-48 p-2 font-semibold leading-relaxed">{r.indicator}</td>
                      <td className="p-2">
                        <Badge variant={r.status === "complete" ? "default" : "outline"}>
                          {teacherReportStatus[r.status]}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap p-2">
                        <Num a={r.recorded} b={r.total} unit="طالبًا" />
                      </td>
                      <td className="p-2">
                        <Button variant="ghost" size="sm" onClick={() => setSelected(r.key)}>
                          {r.remaining}
                        </Button>
                      </td>
                      <td className="p-2 tabular-nums">{r.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          {!visible.length && <Empty subtitle="" title="لا توجد مؤشرات بهذه الحالة" />}
          <div className="grid gap-3 border-t pt-4 sm:grid-cols-2">
            <div>
              <Label>ملاحظات المتابعة</Label>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            <div>
              <Label>اسم مدير المدرسة</Label>
              <Input
                value={principal || head.data?.principalName || ""}
                onChange={(e) => setPrincipal(e.target.value)}
              />
            </div>
          </div>
        </>
      )}
      <Dialog
        open={!!detail}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent className="max-h-[80vh] overflow-y-auto" dir="rtl">
          <DialogHeader>
            <DialogTitle>تفاصيل رصد المؤشر</DialogTitle>
          </DialogHeader>
          {detail && (
            <>
              <p className="text-sm text-muted-foreground">{detail.outcome}</p>
              <p className="font-bold">{detail.indicator}</p>
              <p>
                {detail.className} · المرصود: {detail.recorded} · المتبقي: {detail.remaining}
              </p>
              <h3 className="font-bold">الطلاب المتبقون</h3>
              {detail.missingStudents.map((s) => (
                <p key={s.id} className="border-b py-1">
                  {s.full_name}
                </p>
              ))}
              {!detail.remaining && <p>تم رصد جميع الطلاب</p>}
              <h3 className="font-bold">النقاط المرصودة</h3>
              {detail.entries.map((a) => (
                <p key={a.id} className="border-b py-1">
                  {data.students.find((s) => s.id === a.student_id)?.full_name} · {a.points} نقطة ·{" "}
                  {formatDate(a.achieved_at)}
                </p>
              ))}
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
