import { useMemo, useState } from "react";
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
import { getTeacherList } from "@/lib/people-data";
import { getLetterhead } from "@/lib/letterhead";
import { downloadOfficialReport, printOfficialReport } from "@/lib/official-pdf";
import { runAction } from "@/lib/action-feedback";
import {
  buildTeacherNafesReport,
  nafesReportClasses,
  teacherReportStatus,
} from "@/lib/teacher-nafes-report";
import type { TanafasData } from "@/lib/tanafas-data";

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
  const classes = useMemo(() => {
    // فصول المعلم = الفصول المسندة له فيها مادة (لا تكليفات الوكالة/الإشراف)
    const assigned = new Set(
      (directory.data?.assignments ?? [])
        .filter((a) => a.staff_id === actualTeacher && a.subject_id)
        .map((a) => a.class_id),
    );
    return nafesReportClasses(data).filter((c) => assigned.has(c.id));
  }, [data, actualTeacher, directory.data]);
  const report = useMemo(
    () =>
      buildTeacherNafesReport(
        data,
        actualTeacher,
        subjectId,
        classes.filter((c) => classId === "all" || c.id === classId).map((c) => c.id),
      ),
    [data, actualTeacher, subjectId, classes, classId],
  );
  const visible = report.rows.filter((r) => status === "all" || r.status === status);
  const detail = report.rows.find((r) => r.key === selected);
  const subject = data.subjects.find((s) => s.id === subjectId)?.name ?? "";
  const options = {
    title: "تقرير إنجاز المعلم في نافس",
    subtitle: `المعلم: ${teacherName} — المادة: ${subject}`,
    introduction: [
      "الموضوع: تقرير متابعة إنجاز مبادرة (تنافس) – مؤشرات نافس",
      `المعلم/ ${teacherName || "...................................."} المحترم`,
      "السلام عليكم ورحمة الله وبركاته، وبعد:",
      "إشارةً إلى تنفيذ مبادرة (تنافس) المرتبطة بمؤشرات نافس، نرفق لكم تقرير الإنجاز المسجل في المنصة، والذي يوضح مستوى تنفيذ المبادرة من خلال رصد النقاط المخصصة لكل طالب وفق المؤشرات المعتمدة.",
      "نأمل الاطلاع على التقرير ومراجعة حالة الإنجاز لكل مؤشر وفق التصنيف الموضح:",
      `التاريخ: ${new Intl.DateTimeFormat("ar-SA", { dateStyle: "long" }).format(new Date())}`,
      "الناتج مكتمل فقط إذا رُصدت كل مؤشراته لجميع طلاب الفصل؛ نقص طالب واحد يجعله غير مكتمل.",
      "مكتمل: رُصدت كل مؤشرات الناتج لجميع الطلاب. ناقص: رُصد لبعض الطلاب أو بعض المؤشرات. لم ينفذ: لم يُرصد أي طالب في الناتج.",
    ].join("\n"),
    headers: ["الفصل", "ناتج التعلم", "الحالة", "رصد المؤشرات", "الطلاب الناقصون"],
    rows: report.outcomeRows.map((r) => [
      r.className,
      r.outcome,
      teacherReportStatus[r.status],
      `${r.recordedPairs} من ${r.requiredPairs}`,
      r.missingStudents.length
        ? `${r.missingStudents.length} طالبًا: ${r.missingStudents.join("، ")}`
        : "لا يوجد — رُصد جميع الطلاب",
    ]),
    compact: true,
    columnWidths: [26, 52, 18, 24, 68],
    summary: [
      `نواتج المعلم: إجمالي ${report.totalOutcomes} = مكتمل ${report.completeOutcomes} + ناقص ${report.partialOutcomes} + لم ينفذ ${report.unrecordedOutcomes}`,
      `اكتمال رصد النواتج الحقيقي: ${report.outcomeCompletionRate ?? "—"}٪ (${report.completeOutcomes} من ${report.totalOutcomes} ناتجًا) — الناتج لا يُحتسب مكتملًا إلا برصد كل مؤشراته لجميع الطلاب`,
      `تفصيل المؤشرات: ${report.rows.length} مؤشرًا — مكتمل: ${report.complete} — ناقص: ${report.partial} — لم ينفذ: ${report.unrecorded}`,
      `رصد الطلاب × المؤشرات: ${report.recorded} من ${report.required} — المتبقي: ${report.remaining} — اكتمال رصد المؤشرات: ${report.coverage ?? "—"}٪ (${report.recorded} من ${report.required})`,
      ...(notes.trim() ? [`ملاحظات المتابعة: ${notes.trim()}`] : []),
      "وعليه، نأمل العمل على استكمال المؤشرات الناقصة، ومعالجة المؤشرات التي لم تنفذ، وتحديث الرصد في المنصة بما يعكس التنفيذ الفعلي للمبادرة.",
      "ونؤكد أن الهدف من هذه المتابعة هو ضمان شمولية تنفيذ المبادرة لجميع الطلاب، وعدم اقتصار فرص التدريب والتنافس على فئة دون أخرى، بما يحقق الأثر التعليمي المستهدف ويسهم في تحسين نواتج التعلم والاستعداد لاختبارات نافس.",
      "شاكرين لكم جهودكم، ومقدّرين حرصكم على استكمال الأعمال وتحقيق مستهدفات المبادرة.",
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
    <section className="space-y-4">
      <h2 className="text-lg font-bold">تقرير المعلم</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label>المعلم</Label>
          <Select
            value={actualTeacher}
            disabled={!canManage}
            onValueChange={(v) => {
              setTeacherId(v);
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
          <Select value={subjectId} onValueChange={setSubjectId}>
            <SelectTrigger>
              <SelectValue placeholder="اختر المادة" />
            </SelectTrigger>
            <SelectContent>
              {data.subjects
                .filter((s) => s.is_active)
                .map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>فصول نافس</Label>
          <Select value={classId} onValueChange={setClassId}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">جميع فصول المعلم — الثالث والسادس</SelectItem>
              {classes.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.gradeName} / {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {!actualTeacher || !subjectId ? (
        <Empty subtitle="" title="اختر المعلم والمادة" />
      ) : !classes.length ? (
        <Empty subtitle="" title="لا توجد فصول نافس مرتبطة بهذا المعلم" />
      ) : !report.rows.length ? (
        <Empty subtitle="" title="لا توجد مؤشرات نشطة لهذه المادة في الفصول المحددة" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 border-y py-4 sm:grid-cols-4">
            {[
              ["نواتج مكتملة", `${report.completeOutcomes} من ${report.totalOutcomes}`],
              ["نواتج ناقصة", report.partialOutcomes],
              ["نواتج لم تنفذ", report.unrecordedOutcomes],
              ["اكتمال رصد النواتج", `${report.outcomeCompletionRate ?? "—"}٪ (${report.completeOutcomes} من ${report.totalOutcomes})`],
            ].map(([label, count]) => (
              <div key={label}>
                <p className="text-sm text-muted-foreground">{label}</p>
                <p className="text-2xl font-bold">{count}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant="outline">
              رصد المؤشرات {report.recorded} من {report.required} ({report.coverage ?? "—"}٪) · متبقي {report.remaining}
            </Badge>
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
          <div className="overflow-x-auto">
            <h3 className="mb-2 font-bold">حالة نواتج المعلم — المكتمل فقط برصد جميع الطلاب</h3>
            <table className="mb-5 w-full min-w-[760px] text-sm">
              <thead className="bg-muted">
                <tr>
                  {["الفصل", "ناتج التعلم", "الحالة", "رصد المؤشرات", "الطلاب الناقصون"].map((h) => (
                    <th className="p-2 text-start" key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.outcomeRows.map((r) => (
                  <tr key={r.key} className="border-b align-top">
                    <td className="p-2">{r.className}</td>
                    <td className="max-w-60 p-2 font-semibold">{r.outcome}</td>
                    <td className="p-2">
                      <Badge variant={r.status === "complete" ? "default" : "outline"}>
                        {teacherReportStatus[r.status]}
                      </Badge>
                    </td>
                    <td className="p-2 tabular-nums">{r.recordedPairs} من {r.requiredPairs}</td>
                    <td className="p-2">
                      {r.missingStudents.length
                        ? `${r.missingStudents.length} طالبًا: ${r.missingStudents.join("، ")}`
                        : "لا يوجد"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <h3 className="mb-2 font-bold">تفصيل المؤشرات</h3>
            <table className="w-full min-w-[760px] text-sm">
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
                    <td className="p-2">{r.className}</td>
                    <td className="max-w-60 p-2 text-muted-foreground">{r.outcome}</td>
                    <td className="max-w-60 p-2 font-semibold">{r.indicator}</td>
                    <td className="p-2">
                      <Badge variant={r.status === "complete" ? "default" : "outline"}>
                        {teacherReportStatus[r.status]}
                      </Badge>
                    </td>
                    <td className="p-2">
                      {r.recorded} / {r.total}
                    </td>
                    <td className="p-2">
                      <Button variant="ghost" size="sm" onClick={() => setSelected(r.key)}>
                        {r.remaining}
                      </Button>
                    </td>
                    <td className="p-2">{r.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={!head.data}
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
              disabled={!head.data}
              onClick={() =>
                runAction({ key: "teacher-nafes-pdf", success: "تم حفظ تقرير إنجاز المعلم" }, () =>
                  downloadOfficialReport(options),
                )
              }
            >
              <FileDown /> PDF
            </Button>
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
