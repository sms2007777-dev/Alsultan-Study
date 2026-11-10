import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileDown, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Empty, Loading, formatDate } from "@/components/shared-ui";
import { getTeacherList } from "@/lib/people-data";
import { getLetterhead } from "@/lib/letterhead";
import { downloadOfficialReport, printOfficialReport } from "@/lib/official-pdf";
import { runAction } from "@/lib/action-feedback";
import { buildTeacherNafesReport, nafesReportClasses, teacherReportStatus } from "@/lib/teacher-nafes-report";
import type { TanafasData } from "@/lib/tanafas-data";

export function TeacherNafesReportTab({ data, userId, canManage }: { data: TanafasData; userId: string | undefined; canManage: boolean }) {
  const directory = useQuery({ queryKey: ["teacher-nafes-directory"], queryFn: getTeacherList });
  const head = useQuery({ queryKey: ["report-letterhead"], queryFn: getLetterhead });
  const [teacherId, setTeacherId] = useState(canManage ? "" : userId ?? "");
  const [subjectId, setSubjectId] = useState("");
  const [classId, setClassId] = useState("all");
  const [status, setStatus] = useState("all");
  const [notes, setNotes] = useState("");
  const [principal, setPrincipal] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const teachers = (directory.data?.teachers ?? []).filter((t) => t.is_active && (canManage || t.id === userId));
  const actualTeacher = canManage ? teacherId : userId ?? "";
  const teacherName = teachers.find((t) => t.id === actualTeacher)?.full_name ?? data.achievements.find((a) => a.teacher_id === actualTeacher)?.teacher_name ?? "";
  const classes = useMemo(() => {
    const assigned = new Set((directory.data?.assignments ?? []).filter((a) => a.staff_id === actualTeacher).map((a) => a.class_id));
    const recorded = new Set(data.achievements.filter((a) => a.teacher_id === actualTeacher).map((a) => a.class_id));
    return nafesReportClasses(data).filter((c) => assigned.has(c.id) || recorded.has(c.id));
  }, [data, actualTeacher, directory.data]);
  const report = useMemo(() => buildTeacherNafesReport(data, actualTeacher, subjectId, classes.filter((c) => classId === "all" || c.id === classId).map((c) => c.id)), [data, actualTeacher, subjectId, classes, classId]);
  const visible = report.rows.filter((r) => status === "all" || r.status === status);
  const detail = report.rows.find((r) => r.key === selected);
  const subject = data.subjects.find((s) => s.id === subjectId)?.name ?? "";
  const options = {
    title: "تقرير إنجاز المعلم في نافس",
    subtitle: `المعلم: ${teacherName} — المادة: ${subject}`,
    introduction: `سعادة مدير المدرسة، السلام عليكم ورحمة الله وبركاته. يوضح هذا التقرير إنجاز المعلم في رصد نقاط مؤشرات نافس لطلاب الصفين الثالث والسادس ضمن الفصول المحددة، ويُعرض للاطلاع والمتابعة والتوقيع وفق حالة الرصد الفعلية.`,
    headers: ["الفصل", "ناتج التعلم / المؤشر", "الحالة", "المرصود", "المتبقي", "النقاط"],
    rows: report.rows.map((r, i) => {
      const previous = report.rows[i - 1];
      const newOutcome = previous?.outcomeId !== r.outcomeId || previous?.classId !== r.classId;
      return [newOutcome ? r.className : "", `${newOutcome ? `${r.outcome}\n` : ""}${r.indicator}`, teacherReportStatus[r.status], `${r.recorded} / ${r.total}`, r.remaining, r.points];
    }),
    compact: true,
    columnWidths: [24, 108, 20, 16, 11, 11],
    summary: [`المؤشرات: ${report.rows.length} — مكتملة: ${report.complete} — جزئية: ${report.partial} — لم تُرصد: ${report.unrecorded}`,
      `رصد الطلاب × المؤشرات: ${report.recorded} من ${report.required} — المتبقي: ${report.remaining} — نسبة الإنجاز: ${report.coverage}٪`,
      ...(notes.trim() ? [`ملاحظات المتابعة: ${notes.trim()}`] : [])],
    signatures: [{ role: "المعلم", name: teacherName }, { role: "مدير المدرسة", name: principal || head.data?.principalName || "" }],
    orientation: "portrait" as const,
  };
  if (directory.isLoading) return <Loading />;
  if (directory.isError) return <Empty subtitle="" title="تعذر تحميل المعلمين" />;
  return <section className="space-y-4">
    <h2 className="text-lg font-bold">تقرير المعلم</h2>
    <div className="grid gap-3 sm:grid-cols-3">
      <div><Label>المعلم</Label><Select value={actualTeacher} disabled={!canManage} onValueChange={(v) => { setTeacherId(v); setClassId("all"); setSelected(null); }}><SelectTrigger><SelectValue placeholder="اختر المعلم" /></SelectTrigger><SelectContent>{teachers.map((t) => <SelectItem key={t.id} value={t.id}>{t.full_name}</SelectItem>)}</SelectContent></Select></div>
      <div><Label>المادة</Label><Select value={subjectId} onValueChange={setSubjectId}><SelectTrigger><SelectValue placeholder="اختر المادة" /></SelectTrigger><SelectContent>{data.subjects.filter((s) => s.is_active).map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select></div>
      <div><Label>فصول نافس</Label><Select value={classId} onValueChange={setClassId}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">جميع فصول المعلم — الثالث والسادس</SelectItem>{classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.gradeName} / {c.name}</SelectItem>)}</SelectContent></Select></div>
    </div>
    {!actualTeacher || !subjectId ? <Empty subtitle="" title="اختر المعلم والمادة" /> : !classes.length ? <Empty subtitle="" title="لا توجد فصول نافس مرتبطة بهذا المعلم" /> : !report.rows.length ? <Empty subtitle="" title="لا توجد مؤشرات نشطة لهذه المادة في الفصول المحددة" /> : <>
      <div className="grid grid-cols-2 gap-3 border-y py-4 sm:grid-cols-4">{[["مكتملة", report.complete], ["رصد جزئي", report.partial], ["لم تُرصد", report.unrecorded], ["نسبة الإنجاز", `${report.coverage}٪`]].map(([label, count]) => <div key={label}><p className="text-sm text-muted-foreground">{label}</p><p className="text-2xl font-bold">{count}</p></div>)}</div>
      <div className="flex flex-wrap items-center gap-3"><Badge variant="outline">رصد {report.recorded} / {report.required} · متبقي {report.remaining}</Badge><Select value={status} onValueChange={setStatus}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">جميع المؤشرات</SelectItem>{Object.entries(teacherReportStatus).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-sm"><thead className="bg-muted"><tr>{["الفصل", "الناتج ثم المؤشر", "الحالة", "المرصود", "المتبقي", "النقاط"].map((h) => <th className="p-2 text-start" key={h}>{h}</th>)}</tr></thead><tbody>{visible.map((r) => <tr key={r.key} className="border-b align-top"><td className="p-2">{r.className}</td><td className="max-w-80 p-2"><p className="text-xs text-muted-foreground">{r.outcome}</p><p className="font-semibold">{r.indicator}</p></td><td className="p-2"><Badge variant={r.status === "complete" ? "default" : "outline"}>{teacherReportStatus[r.status]}</Badge></td><td className="p-2">{r.recorded} / {r.total}</td><td className="p-2"><Button variant="ghost" size="sm" onClick={() => setSelected(r.key)}>{r.remaining}</Button></td><td className="p-2">{r.points}</td></tr>)}</tbody></table></div>
      {!visible.length && <Empty subtitle="" title="لا توجد مؤشرات بهذه الحالة" />}
      <div className="grid gap-3 border-t pt-4 sm:grid-cols-2"><div><Label>ملاحظات المتابعة</Label><Input value={notes} onChange={(e) => setNotes(e.target.value)} /></div><div><Label>اسم مدير المدرسة</Label><Input value={principal || head.data?.principalName || ""} onChange={(e) => setPrincipal(e.target.value)} /></div></div>
      <div className="flex flex-wrap gap-2"><Button disabled={!head.data} onClick={() => runAction({ key: "teacher-nafes-print", success: "تم تجهيز التقرير للطباعة" }, () => printOfficialReport(options))}><Printer /> طباعة التقرير والخطاب</Button><Button variant="outline" disabled={!head.data} onClick={() => runAction({ key: "teacher-nafes-pdf", success: "تم حفظ تقرير إنجاز المعلم" }, () => downloadOfficialReport(options))}><FileDown /> PDF</Button></div>
    </>}
    <Dialog open={!!detail} onOpenChange={(open) => { if (!open) setSelected(null); }}><DialogContent className="max-h-[80vh] overflow-y-auto" dir="rtl"><DialogHeader><DialogTitle>تفاصيل رصد المؤشر</DialogTitle></DialogHeader>{detail && <><p className="text-sm text-muted-foreground">{detail.outcome}</p><p className="font-bold">{detail.indicator}</p><p>{detail.className} · المرصود: {detail.recorded} · المتبقي: {detail.remaining}</p><h3 className="font-bold">الطلاب المتبقون</h3>{detail.missingStudents.map((s) => <p key={s.id} className="border-b py-1">{s.full_name}</p>)}{!detail.remaining && <p>تم رصد جميع الطلاب</p>}<h3 className="font-bold">النقاط المرصودة</h3>{detail.entries.map((a) => <p key={a.id} className="border-b py-1">{data.students.find((s) => s.id === a.student_id)?.full_name} · {a.points} نقطة · {formatDate(a.achieved_at)}</p>)}</>}</DialogContent></Dialog>
  </section>;
}