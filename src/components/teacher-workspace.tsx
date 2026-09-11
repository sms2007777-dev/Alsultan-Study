import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Clock3, FolderKanban, Sparkles, Timer, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Empty, Loading, Module } from "@/components/shared-ui";
import { addCase, addPositive, addViolation, saveAttendance, severityLabels, type Severity } from "@/lib/school-data";
import { getBehaviorTypes, getMyAssignedClasses, getStudentList, recordClassLateness } from "@/lib/people-data";

type Kind = "morning-late" | "class-late" | "positive" | "violation" | "referral";

export function TeacherWorkspace({ userId }: { userId: string | undefined }) {
  const qc = useQueryClient();
  const assigned = useQuery({ queryKey: ["my-classes", userId], queryFn: () => getMyAssignedClasses(userId!), enabled: Boolean(userId) });
  const students = useQuery({ queryKey: ["student-list"], queryFn: getStudentList });
  const types = useQuery({ queryKey: ["behavior-types"], queryFn: getBehaviorTypes });
  const [classId, setClassId] = useState("");
  const [dialog, setDialog] = useState<{ kind: Kind; studentId: string; name: string } | null>(null);

  const myClasses = assigned.data ?? [];
  useEffect(() => { if (!classId && myClasses[0]?.class_id) setClassId(myClasses[0].class_id); }, [myClasses, classId]);
  const classStudents = (students.data ?? []).filter((s) => s.class_id === classId);

  async function mark(studentId: string, status: "present" | "absent") {
    if (!userId || !classId) return;
    try {
      await saveAttendance({ studentId, classId, status, userId });
      toast.success(status === "present" ? "تم تسجيل الحضور" : "تم تسجيل الغياب");
      qc.invalidateQueries({ queryKey: ["dashboard"] }); qc.invalidateQueries({ queryKey: ["boards"] });
    } catch { toast.error("تعذر تسجيل الحضور"); }
  }

  if (assigned.isLoading || students.isLoading) return <Loading />;
  if (!myClasses.length) return <Module title="صفحة المعلم" subtitle="تسجيل الحضور والتأخر والسلوك لفصولك"><Empty title="لا توجد فصول مسندة لك" subtitle="تواصل مع إدارة المدرسة لإسناد الفصول إلى حسابك." /></Module>;

  return <Module title="صفحة المعلم" subtitle="تسجيل الحضور والتأخر والسلوك لطلاب فصولك">
    <div className="mb-5 max-w-sm"><Label>الفصل</Label>
      <Select value={classId} onValueChange={setClassId}><SelectTrigger className="mt-2"><SelectValue placeholder="اختر الفصل" /></SelectTrigger><SelectContent>
        {myClasses.map((a) => <SelectItem key={a.id} value={a.class_id}>{a.classes?.name ?? "فصل"}{a.is_homeroom ? " · ريادة" : ""}</SelectItem>)}
      </SelectContent></Select>
    </div>
    {classStudents.length === 0 ? <Empty title="لا يوجد طلاب في هذا الفصل" subtitle="أضف الطلاب من صفحة الطلاب." /> :
      <div className="grid gap-3">{classStudents.map((s) => <div key={s.id} className="flex flex-wrap items-center gap-2 rounded-lg border p-4">
        <div className="min-w-0 flex-1"><p className="truncate font-semibold">{s.full_name}</p><p className="text-xs text-muted-foreground">{s.national_id ?? s.student_number}</p></div>
        <Button size="sm" variant="outline" onClick={() => mark(s.id, "present")}><CheckCircle2 className="size-4 text-primary" /> حاضر</Button>
        <Button size="sm" variant="outline" onClick={() => mark(s.id, "absent")}><XCircle className="size-4 text-destructive" /> غائب</Button>
        <Button size="sm" variant="outline" onClick={() => setDialog({ kind: "morning-late", studentId: s.id, name: s.full_name })}><Clock3 className="size-4" /> تأخر صباحي</Button>
        <Button size="sm" variant="outline" onClick={() => setDialog({ kind: "class-late", studentId: s.id, name: s.full_name })}><Timer className="size-4" /> تأخر عن الحصة</Button>
        <Button size="sm" variant="outline" onClick={() => setDialog({ kind: "positive", studentId: s.id, name: s.full_name })}><Sparkles className="size-4 text-primary" /> سلوك إيجابي</Button>
        <Button size="sm" variant="outline" onClick={() => setDialog({ kind: "violation", studentId: s.id, name: s.full_name })}><AlertTriangle className="size-4 text-destructive" /> مخالفة</Button>
        <Button size="sm" variant="outline" onClick={() => setDialog({ kind: "referral", studentId: s.id, name: s.full_name })}><FolderKanban className="size-4" /> إحالة</Button>
      </div>)}</div>}

    {dialog && <RecordDialog
      entry={dialog} classId={classId} userId={userId}
      types={types.data ?? []}
      close={() => setDialog(null)}
      onSaved={() => { qc.invalidateQueries({ queryKey: ["dashboard"] }); qc.invalidateQueries({ queryKey: ["boards"] }); qc.invalidateQueries({ queryKey: ["positive-records"] }); qc.invalidateQueries({ queryKey: ["violation-records"] }); setDialog(null); }}
    />}
  </Module>;
}

function RecordDialog({ entry, classId, userId, types, close, onSaved }: {
  entry: { kind: Kind; studentId: string; name: string }; classId: string; userId: string | undefined;
  types: Awaited<ReturnType<typeof getBehaviorTypes>>; close: () => void; onSaved: () => void;
}) {
  const positiveTypes = types.filter((t) => t.kind === "positive" && t.is_active);
  const violationTypes = types.filter((t) => t.kind === "violation" && t.is_active);
  const [minutes, setMinutes] = useState(5);
  const [period, setPeriod] = useState(1);
  const [category, setCategory] = useState(entry.kind === "positive" ? positiveTypes[0]?.name ?? "" : violationTypes[0]?.name ?? "");
  const [points, setPoints] = useState(positiveTypes[0]?.points ?? 5);
  const [severity, setSeverity] = useState<Severity>(violationTypes[0]?.severity ?? "medium");
  const [notes, setNotes] = useState("");
  const [caseType, setCaseType] = useState("other");
  const [occurredAt, setOccurredAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [busy, setBusy] = useState(false);

  const titles: Record<Kind, string> = { "morning-late": "تأخر صباحي", "class-late": "تأخر عن دخول الحصة", positive: "سلوك إيجابي", violation: "مخالفة", referral: "إحالة لوكيل شؤون الطلاب" };

  async function save() {
    if (!userId || !classId) return;
    setBusy(true);
    try {
      if (entry.kind === "morning-late") await recordClassLateness({ studentId: entry.studentId, classId, minutes, lateType: "morning", reason: notes, userId });
      if (entry.kind === "class-late") await recordClassLateness({ studentId: entry.studentId, classId, minutes, lateType: "class", period, reason: notes, userId });
      if (entry.kind === "positive") await addPositive({ studentId: entry.studentId, category, description: notes || category, points, userId });
      if (entry.kind === "violation") { const selected = violationTypes.find((type) => type.name === category); await addViolation({ studentId: entry.studentId, category, description: notes || category, severity, userId, ...(selected ? { behaviorTypeId: selected.id, degree: selected.violation_degree, guideCategory: selected.guide_category } : {}) }); }
      if (entry.kind === "referral") await addCase({ studentId: entry.studentId, title: category || "إحالة طالب", reason: category || "إحالة طالب", description: notes, referrerAction: notes, priority: severity, userId, caseType, occurredAt: new Date(occurredAt).toISOString() });
      toast.success("تم حفظ السجل");
      onSaved();
    } catch { toast.error("تعذر حفظ السجل"); } finally { setBusy(false); }
  }

  return <Dialog open onOpenChange={close}><DialogContent dir="rtl"><DialogHeader><DialogTitle>{titles[entry.kind]} — {entry.name}</DialogTitle></DialogHeader>
    <div className="space-y-4">
      {(entry.kind === "morning-late" || entry.kind === "class-late") && <div><Label>دقائق التأخر</Label><Input className="mt-2" type="number" min={1} max={240} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} /></div>}
      {entry.kind === "class-late" && <div><Label>رقم الحصة</Label><Input className="mt-2" type="number" min={1} max={8} value={period} onChange={(e) => setPeriod(Number(e.target.value))} /></div>}
      {entry.kind === "positive" && <>
        <div><Label>نوع السلوك</Label><Select value={category} onValueChange={(v) => { setCategory(v); setPoints(positiveTypes.find((t) => t.name === v)?.points ?? points); }}><SelectTrigger className="mt-2"><SelectValue placeholder="اختر السلوك" /></SelectTrigger><SelectContent>{positiveTypes.map((t) => <SelectItem key={t.id} value={t.name}>{t.name} (+{t.points})</SelectItem>)}</SelectContent></Select></div>
        <div><Label>النقاط</Label><Input className="mt-2" type="number" min={1} max={100} value={points} onChange={(e) => setPoints(Number(e.target.value))} /></div>
      </>}
      {entry.kind === "violation" && <>
        <div><Label>نوع المخالفة</Label><Select value={category} onValueChange={(v) => { setCategory(v); setSeverity(violationTypes.find((t) => t.name === v)?.severity ?? severity); }}><SelectTrigger className="mt-2"><SelectValue placeholder="اختر المخالفة" /></SelectTrigger><SelectContent>{violationTypes.map((t) => <SelectItem key={t.id} value={t.name}>{t.name}</SelectItem>)}</SelectContent></Select></div>
        <div><Label>درجة الخطورة</Label><Select value={severity} onValueChange={(v) => setSeverity(v as Severity)}><SelectTrigger className="mt-2"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(severityLabels).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select></div>
      </>}
      {entry.kind === "referral" && <><div><Label>نوع الحالة</Label><Select value={caseType} onValueChange={setCaseType}><SelectTrigger className="mt-2"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="absence">غياب</SelectItem><SelectItem value="morning_lateness">تأخر صباحي</SelectItem><SelectItem value="class_lateness">تأخر عن الحصة</SelectItem><SelectItem value="behavior_violation">مخالفة سلوكية</SelectItem><SelectItem value="other">مخالفة أخرى</SelectItem></SelectContent></Select></div><div><Label>التاريخ والوقت</Label><Input className="mt-2" type="datetime-local" value={occurredAt} onChange={e=>setOccurredAt(e.target.value)}/></div><div><Label>سبب التحويل</Label><Input className="mt-2" value={category} onChange={e=>setCategory(e.target.value)}/></div><div><Label>الأولوية</Label><Select value={severity} onValueChange={v=>setSeverity(v as Severity)}><SelectTrigger className="mt-2"><SelectValue/></SelectTrigger><SelectContent>{Object.entries(severityLabels).map(([v,l])=><SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select></div></>}
      <div><Label>ملاحظات</Label><Textarea className="mt-2" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
      <Button className="w-full" onClick={save} disabled={busy}>{busy ? "جارٍ الحفظ..." : "حفظ"}</Button>
    </div>
  </DialogContent></Dialog>;
}
