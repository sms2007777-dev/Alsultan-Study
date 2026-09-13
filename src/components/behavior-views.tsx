import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Award, Medal, Pencil, Plus, ShieldAlert, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataTable, Empty, Loading, Module, formatDate } from "@/components/shared-ui";
import { CancelledBadge, RecordActions, useRecordPolicy } from "@/components/record-actions";
import { addPositive, addViolation, severityLabels, type Severity } from "@/lib/school-data";
import {
  deleteBehaviorType, setBehaviorTypeActive, deletePositiveRecord, deleteViolationRecord, getBehaviorTypes, getBoardsData,
  getPositiveRecords, getSchoolContext, getStudentList, getViolationRecords, saveBehaviorType,
  updatePositiveRecord, updateViolationRecord,
} from "@/lib/people-data";

function useStudents() {
  return useQuery({ queryKey: ["student-list"], queryFn: getStudentList });
}

export function ViolationsView({ userId, canManage = false, roles = [] }: { userId: string | undefined; canManage?: boolean; roles?: string[] }) {
  const qc = useQueryClient();
  const students = useStudents();
  const types = useQuery({ queryKey: ["behavior-types"], queryFn: getBehaviorTypes });
  const records = useQuery({ queryKey: ["violation-records"], queryFn: getViolationRecords });
  const context = useQuery({ queryKey: ["school-context"], queryFn: getSchoolContext });
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState<{ studentId: string; category: string; description: string; severity: Severity; status: string; degree: number; deduction: number | null }>({ studentId: "", category: "", description: "", severity: "medium", status: "open", degree: 1, deduction: null });

  const policy = useRecordPolicy(roles, userId);
  const [editReason, setEditReason] = useState("");
  const [showCancelled, setShowCancelled] = useState(false);
  const violationTypes = (types.data ?? []).filter((t) => t.kind === "violation" && t.is_active);
  const studentName = (id: string) => students.data?.find((s) => s.id === id)?.full_name ?? "طالب";

  function openNew() { const first = violationTypes[0]; setEditId(null); setForm({ studentId: "", category: first?.name ?? "", description: "", severity: first?.severity ?? "medium", status: "open", degree: first?.violation_degree ?? 1, deduction: first?.deduction_points ?? null }); setOpen(true); }
  async function save() {
    if (!userId) return;
    if (!editId && !form.studentId) { toast.error("اختر الطالب"); return; }
    if (!form.category.trim()) { toast.error("اختر نوع المخالفة"); return; }
    try {
      if (editId) {
        if (!editReason.trim()) { toast.error("يرجى كتابة سبب التعديل"); return; }
        if (!window.confirm("هل أنت متأكد من تعديل هذا السجل؟ سيتم تحديث البيانات والإحصائيات المرتبطة به.")) return;
        await updateViolationRecord(editId, { category: form.category, description: form.description, severity: form.severity, status: form.status, degree: form.degree, deduction: form.deduction, ...(userId ? { userId } : {}), editReason });
      }
      else { const selected = violationTypes.find((type) => type.name === form.category); await addViolation({ studentId: form.studentId, category: form.category, description: form.description || form.category, severity: form.severity, userId, degree: form.degree, deduction: form.deduction, ...(selected ? { behaviorTypeId: selected.id, guideCategory: selected.guide_category } : {}) }); }
      toast.success("تم حفظ المخالفة"); setOpen(false); setEditReason("");
      qc.invalidateQueries({ queryKey: ["violation-records"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); qc.invalidateQueries({ queryKey: ["boards"] });
    } catch { toast.error("تعذر الحفظ"); }
  }
  async function remove(id: string) {
    try { await deleteViolationRecord(id); toast.success("تم الحذف"); qc.invalidateQueries({ queryKey: ["violation-records"] }); qc.invalidateQueries({ queryKey: ["boards"] }); }
    catch { toast.error("تعذر الحذف"); }
  }

  if (records.isLoading) return <Loading />;
  return <Module title="المخالفات" subtitle="سجل مستقل للمخالفات السلوكية بدرجات الخطورة" actions={<Button onClick={openNew}><Plus /> تسجيل مخالفة</Button>}>
    <Tabs defaultValue="records" dir="rtl">
      <TabsList><TabsTrigger value="records">السجلات</TabsTrigger><TabsTrigger value="types">أنواع المخالفات</TabsTrigger></TabsList>
      <TabsContent value="records">
        <div className="mb-3 flex justify-end"><Button variant={showCancelled ? "secondary" : "outline"} size="sm" onClick={() => setShowCancelled(!showCancelled)}>{showCancelled ? "إخفاء الملغاة" : "عرض السجلات الملغاة"}</Button></div>
        <DataTable headers={["درجة المخالفة", "المخالفة", "درجة الحسم", "الطالب", "الخطورة", "الحالة", "التاريخ", "الاعتماد", "إجراءات"]} rows={(records.data ?? []).filter((r) => showCancelled || !r.is_cancelled).map((r) => [
          `الدرجة ${r.violation_degree ?? 1}`, r.category, r.deduction_points != null ? `حسم ${r.deduction_points} درجة` : "بدون حسم",
          studentName(r.student_id), <Badge key="s" variant={r.severity === "critical" || r.severity === "high" ? "destructive" : "outline"}>{severityLabels[r.severity]}</Badge>,
          r.status === "open" ? "مفتوحة" : "تمت المعالجة", formatDate(r.occurred_at),
          r.is_cancelled ? <CancelledBadge key="c" reason={r.cancel_reason} /> : <Badge key="c" variant="secondary">معتمد</Badge>,
          <div key="a" className="flex gap-1">
            {!r.is_cancelled && policy.canEdit(r.reported_by, r.created_at) && <Button size="icon" variant="ghost" aria-label="تعديل" title="تعديل" onClick={() => { setEditId(r.id); setEditReason(""); setForm({ studentId: r.student_id, category: r.category, description: r.description, severity: r.severity, status: r.status, degree: r.violation_degree ?? 1, deduction: r.deduction_points }); setOpen(true); }}><Pencil className="size-4" /></Button>}
            <RecordActions entity="behavior_violations" id={r.id} isCancelled={r.is_cancelled}
              canCancel={policy.canCancel(r.reported_by, r.created_at)} canRestore={policy.isAdmin} canDelete={policy.isMainAdmin}
              invalidate={[["violation-records"], ["dashboard"], ["boards"], ["student-profile"], ["cancelled-records"]]} />
            {policy.isAdmin && canManage && <Button size="icon" variant="ghost" aria-label="حذف نهائي" title="حذف نهائي" onClick={() => remove(r.id)}><Trash2 className="size-4 text-destructive" /></Button>}
          </div>,
        ])} />
      </TabsContent>
      <TabsContent value="types"><TypesManager kind="violation" schoolId={context.data?.school?.id} canManage={canManage} /></TabsContent>
    </Tabs>

    <Dialog open={open} onOpenChange={setOpen}><DialogContent dir="rtl"><DialogHeader><DialogTitle>{editId ? "تعديل مخالفة" : "تسجيل مخالفة"}</DialogTitle></DialogHeader>
      <div className="space-y-4">
        {!editId && <div><Label>الطالب</Label><Select value={form.studentId} onValueChange={(v) => setForm({ ...form, studentId: v })}><SelectTrigger className="mt-2"><SelectValue placeholder="اختر الطالب" /></SelectTrigger><SelectContent>{(students.data ?? []).map((s) => <SelectItem key={s.id} value={s.id}>{s.full_name}</SelectItem>)}</SelectContent></Select></div>}
        <div><Label>درجة المخالفة</Label><Select value={String(form.degree)} onValueChange={(v) => setForm({ ...form, degree: Number(v) })}><SelectTrigger className="mt-2"><SelectValue /></SelectTrigger><SelectContent>{[1,2,3,4,5].map((d) => <SelectItem key={d} value={String(d)}>الدرجة {d}</SelectItem>)}</SelectContent></Select></div>
        <div><Label>المخالفة</Label><Select value={form.category} onValueChange={(v) => { const t = violationTypes.find((x) => x.name === v); setForm({ ...form, category: v, severity: t?.severity ?? form.severity, degree: t?.violation_degree ?? form.degree, deduction: t?.deduction_points ?? null }); }}><SelectTrigger className="mt-2"><SelectValue placeholder="اختر المخالفة" /></SelectTrigger><SelectContent>{violationTypes.filter((t) => (t.violation_degree ?? 1) === form.degree).map((t) => <SelectItem key={t.id} value={t.name}>{t.name}</SelectItem>)}</SelectContent></Select></div>
        <div className="grid grid-cols-2 gap-3 rounded-md border p-3"><div className="flex items-center gap-2"><input id="rec-deduction" type="checkbox" className="size-4" checked={form.deduction != null} onChange={(e) => setForm({ ...form, deduction: e.target.checked ? 1 : null })} /><Label htmlFor="rec-deduction">عليها حسم</Label></div>{form.deduction != null && <Input type="number" min={1} max={100} value={form.deduction} onChange={(e) => setForm({ ...form, deduction: Number(e.target.value) })} />}</div>
        <div><Label>درجة الخطورة</Label><Select value={form.severity} onValueChange={(v) => setForm({ ...form, severity: v as Severity })}><SelectTrigger className="mt-2"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(severityLabels).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select></div>
        {editId && <div><Label>الحالة</Label><Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}><SelectTrigger className="mt-2"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="open">مفتوحة</SelectItem><SelectItem value="resolved">تمت المعالجة</SelectItem></SelectContent></Select></div>}
        <div><Label>الوصف</Label><Textarea className="mt-2" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
        {editId && <div><Label>سبب التعديل</Label><Textarea className="mt-2" value={editReason} onChange={(e) => setEditReason(e.target.value)} placeholder="مثال: تصحيح نوع المخالفة" /></div>}
        <Button className="w-full" onClick={save}>حفظ</Button>
      </div>
    </DialogContent></Dialog>
  </Module>;
}

const emptyType = (kind: "positive" | "violation") => ({ name: "", points: kind === "positive" ? 5 : 0, severity: "low" as Severity, degree: 1, guideCategory: "مخالفات طلاب المرحلة الابتدائية", hasDeduction: false, deduction: 1 });

export function TypesManager({ kind, schoolId, canManage = true }: { kind: "positive" | "violation"; schoolId: string | undefined; canManage?: boolean }) {
  const qc = useQueryClient();
  const types = useQuery({ queryKey: ["behavior-types"], queryFn: getBehaviorTypes });
  const [form, setForm] = useState<{ id?: string; name: string; points: number; severity: Severity; degree: number; guideCategory: string; hasDeduction: boolean; deduction: number }>(emptyType(kind));
  const items = (types.data ?? []).filter((t) => t.kind === kind);

  async function save() {
    if (!schoolId || !form.name.trim()) { toast.error(kind === "positive" ? "أدخل اسم السلوك الإيجابي" : "أدخل اسم المخالفة"); return; }
    try {
      await saveBehaviorType({
        ...(form.id ? { id: form.id } : {}), schoolId, kind, name: form.name, points: form.points, severity: form.severity,
        degree: kind === "violation" ? form.degree : null,
        guideCategory: kind === "violation" ? form.guideCategory : null,
        deduction: kind === "violation" && form.hasDeduction ? form.deduction : null,
      });
      toast.success("تم الحفظ"); setForm(emptyType(kind));
      qc.invalidateQueries({ queryKey: ["behavior-types"] });
    } catch { toast.error("تعذر الحفظ، الصلاحية للمدير الرئيسي"); }
  }
  async function remove(id: string) {
    try { await deleteBehaviorType(id); toast.success("تم الحذف"); qc.invalidateQueries({ queryKey: ["behavior-types"] }); }
    catch { toast.error("تعذر الحذف"); }
  }
  const edit = (t: typeof items[number]) => setForm({ id: t.id, name: t.name, points: t.points, severity: t.severity, degree: t.violation_degree ?? 1, guideCategory: t.guide_category ?? "مخالفات طلاب المرحلة الابتدائية", hasDeduction: t.deduction_points != null, deduction: t.deduction_points ?? 1 });

  const rows = items.map((t) => kind === "positive"
    ? [t.name, <Badge key="p">+{t.points}</Badge>, t.is_active ? "نشط" : "متوقف", canManage ? actions(t) : "—"]
    : [`الدرجة ${t.violation_degree ?? 1}`, t.name, t.deduction_points != null ? `حسم ${t.deduction_points} درجة` : "بدون حسم", t.guide_category ?? "—", canManage ? actions(t) : "—"]);

  function actions(t: typeof items[number]) {
    return <div key="a" className="flex gap-1">
      <Button size="icon" variant="ghost" aria-label="تعديل" onClick={() => edit(t)}><Pencil className="size-4" /></Button>
      <Button size="icon" variant="ghost" aria-label="حذف" onClick={() => remove(t.id)}><Trash2 className="size-4 text-destructive" /></Button>
    </div>;
  }

  return <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
    <DataTable headers={kind === "positive" ? ["السلوك الإيجابي", "النقاط", "الحالة", "إجراءات"] : ["درجة المخالفة", "المخالفة", "درجة الحسم", "الفئة", "إجراءات"]} rows={rows} />
    {canManage && <div className="space-y-4 rounded-lg border p-5">
      <h3 className="font-bold">{form.id ? "تعديل البند" : kind === "positive" ? "إضافة سلوك إيجابي" : "إضافة مخالفة"}</h3>
      {kind === "positive"
        ? <>
            <div><Label>السلوك الإيجابي</Label><Input className="mt-2" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div><Label>النقاط</Label><Input className="mt-2" type="number" min={1} max={100} value={form.points} onChange={(e) => setForm({ ...form, points: Number(e.target.value) })} /></div>
          </>
        : <>
            <div><Label>درجة المخالفة</Label><Select value={String(form.degree)} onValueChange={(v) => setForm({ ...form, degree: Number(v) })}><SelectTrigger className="mt-2"><SelectValue /></SelectTrigger><SelectContent>{[1,2,3,4,5].map((degree)=><SelectItem key={degree} value={String(degree)}>الدرجة {degree}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>المخالفة</Label><Input className="mt-2" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="flex items-center justify-between rounded-md border p-3"><Label htmlFor="has-deduction">هل عليها حسم درجات؟</Label><input id="has-deduction" type="checkbox" className="size-4" checked={form.hasDeduction} onChange={(e) => setForm({ ...form, hasDeduction: e.target.checked })} /></div>
            {form.hasDeduction && <div><Label>درجة الحسم</Label><Input className="mt-2" type="number" min={1} max={100} value={form.deduction} onChange={(e) => setForm({ ...form, deduction: Number(e.target.value) })} /></div>}
            <div><Label>فئة الدليل</Label><Select value={form.guideCategory} onValueChange={(v)=>setForm({...form,guideCategory:v})}><SelectTrigger className="mt-2"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="مخالفات طلاب المرحلة الابتدائية">مخالفات طلاب المرحلة الابتدائية</SelectItem><SelectItem value="مخالفات طلاب المرحلة المتوسطة">مخالفات طلاب المرحلة المتوسطة</SelectItem><SelectItem value="مخالفات طلاب المرحلة الثانوية">مخالفات طلاب المرحلة الثانوية</SelectItem><SelectItem value="مخالفات تجاه الهيئة التعليمية والإدارية">تجاه الهيئة التعليمية والإدارية</SelectItem></SelectContent></Select></div>
            <div><Label>درجة الخطورة</Label><Select value={form.severity} onValueChange={(v) => setForm({ ...form, severity: v as Severity })}><SelectTrigger className="mt-2"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(severityLabels).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select></div>
          </>}
      <div className="flex gap-2"><Button onClick={save}>حفظ</Button>{form.id && <Button variant="outline" onClick={() => setForm(emptyType(kind))}>إلغاء</Button>}</div>
    </div>}
  </div>;
}

export function BoardsView({ canSeeViolations }: { canSeeViolations: boolean }) {
  const boards = useQuery({ queryKey: ["boards"], queryFn: getBoardsData });
  if (boards.isLoading) return <Loading />;
  const data = boards.data;
  if (!data) return <Empty title="لا توجد بيانات" subtitle="ستظهر اللوحات بعد تسجيل الحضور والسلوك." />;
  const className = (id: string | null) => data.classes.find((c) => c.id === id)?.name ?? "—";

  const discipline = data.students.map((s) => {
    const records = data.attendance.filter((a) => a.student_id === s.id);
    const present = records.filter((a) => a.status === "present").length;
    const late = data.lateness.filter((l) => l.student_id === s.id).length;
    const rate = records.length ? Math.round((present / records.length) * 100) : 0;
    return { id: s.id, name: s.full_name, class_id: s.class_id, rate, late, total: records.length };
  }).filter((s) => s.total > 0).sort((a, b) => b.rate - a.rate || a.late - b.late).slice(0, 10);

  const positives = data.students.map((s) => ({
    id: s.id, name: s.full_name, class_id: s.class_id,
    points: data.positives.filter((p) => p.student_id === s.id).reduce((sum, p) => sum + p.points, 0),
  })).filter((s) => s.points > 0).sort((a, b) => b.points - a.points).slice(0, 10);

  const offenders = data.students.map((s) => {
    const items = data.violations.filter((v) => v.student_id === s.id);
    const worst = items.some((v) => v.severity === "critical") ? "critical" : items.some((v) => v.severity === "high") ? "high" : items.some((v) => v.severity === "medium") ? "medium" : "low";
    return { id: s.id, name: s.full_name, class_id: s.class_id, count: items.length, worst: worst as Severity };
  }).filter((s) => s.count > 0).sort((a, b) => b.count - a.count).slice(0, 10);

  return <Module title="لوحات الشرف والمتابعة" subtitle="الأكثر انضباطًا وتميزًا سلوكيًا في المدرسة">
    <div className="grid gap-5 xl:grid-cols-2">
      <Board title="المتميزون في الانضباط" icon={Medal} subtitle="حسب نسبة الحضور وقلة التأخر">
        <DataTable headers={["#", "الطالب", "الفصل", "نسبة الحضور", "مرات التأخر"]} rows={discipline.map((s, i) => [i + 1, s.name, className(s.class_id), `${s.rate}%`, s.late])} />
      </Board>
      <Board title="المتميزون في السلوك الإيجابي" icon={Award} subtitle="حسب مجموع النقاط">
        <DataTable headers={["#", "الطالب", "الفصل", "النقاط"]} rows={positives.map((s, i) => [i + 1, s.name, className(s.class_id), <Badge key="p">+{s.points}</Badge>])} />
      </Board>
      {canSeeViolations && <Board title="الطلاب المخالفون" icon={ShieldAlert} subtitle="للإدارة والمرشد الطلابي فقط">
        <DataTable headers={["#", "الطالب", "الفصل", "عدد المخالفات", "أعلى خطورة"]} rows={offenders.map((s, i) => [i + 1, s.name, className(s.class_id), s.count, <Badge key="s" variant="destructive">{severityLabels[s.worst]}</Badge>])} />
      </Board>}
    </div>
  </Module>;
}

function Board({ title, subtitle, icon: Icon, children }: { title: string; subtitle: string; icon: typeof Medal; children: React.ReactNode }) {
  return <section className="rounded-lg border bg-card p-5">
    <div className="mb-4 flex items-center gap-3"><div className="rounded-md bg-secondary p-3 text-primary"><Icon className="size-5" /></div><div><h3 className="font-bold">{title}</h3><p className="text-xs text-muted-foreground">{subtitle}</p></div></div>
    {children}
  </section>;
}

export const behaviorIcons = { positive: Sparkles, violation: AlertTriangle };

export function BehaviorRulesView({ canManage }: { canManage: boolean }) {
  const qc = useQueryClient();
  const types = useQuery({ queryKey: ["behavior-types"], queryFn: getBehaviorTypes });
  const context = useQuery({ queryKey: ["school-context"], queryFn: getSchoolContext });
  const [category, setCategory] = useState("all");
  const [degree, setDegree] = useState("all");

  const violations = (types.data ?? []).filter((t) => t.kind === "violation");
  const categories = [...new Set(violations.map((t) => t.guide_category ?? "غير مصنفة"))];
  const filtered = violations.filter((t) =>
    (category === "all" || (t.guide_category ?? "غير مصنفة") === category) &&
    (degree === "all" || String(t.violation_degree ?? 1) === degree));

  async function toggle(id: string, value: boolean) {
    try { await setBehaviorTypeActive(id, value); qc.invalidateQueries({ queryKey: ["behavior-types"] }); toast.success(value ? "تم تفعيل البند" : "تم تعطيل البند"); }
    catch { toast.error("تعذر تحديث البند"); }
  }

  if (types.isLoading) return <Loading />;
  return <Module title="قواعد السلوك والمواظبة" subtitle="بنود المخالفات لكل مرحلة ودرجة، مع التفعيل والتعطيل والتعديل">
    <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:w-2/3">
      <div><Label>المرحلة / الفئة</Label><Select value={category} onValueChange={setCategory}><SelectTrigger className="mt-2"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">كل الفئات</SelectItem>{categories.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div>
      <div><Label>الدرجة</Label><Select value={degree} onValueChange={setDegree}><SelectTrigger className="mt-2"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">كل الدرجات</SelectItem>{[1,2,3,4,5].map((d) => <SelectItem key={d} value={String(d)}>الدرجة {d}</SelectItem>)}</SelectContent></Select></div>
    </div>
    <DataTable headers={["درجة المخالفة", "المخالفة", "درجة الحسم", "الفئة", "الحالة"]} rows={filtered.map((t) => [
      `الدرجة ${t.violation_degree ?? 1}`, t.name, t.deduction_points != null ? `حسم ${t.deduction_points} درجة` : "بدون حسم", t.guide_category ?? "—",
      canManage
        ? <label key="s" className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4" checked={t.is_active} onChange={(e) => toggle(t.id, e.target.checked)} />{t.is_active ? "مفعّل" : "معطّل"}</label>
        : (t.is_active ? "مفعّل" : "معطّل"),
    ])} />
    {canManage && <div className="mt-7"><h3 className="mb-4 font-bold">تعديل البنود وإضافة بند جديد</h3><TypesManager kind="violation" schoolId={context.data?.school?.id} canManage /></div>}
  </Module>;
}
