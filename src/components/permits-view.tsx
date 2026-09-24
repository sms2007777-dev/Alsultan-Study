import { notifyError, notifySuccess } from "@/lib/action-feedback";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileSpreadsheet, Pencil, Plus, Printer, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Loading, Module, SearchField } from "@/components/shared-ui";
import { BulkDeleteBar } from "@/components/record-actions";
import { getStudentList, getClassList } from "@/lib/people-data";
import { listPermits, savePermit, deletePermit, permitKindLabels, permitTypeLabels, type PermitKind, type PermitType } from "@/lib/permits-data";

const today = () => new Date().toISOString().slice(0, 10);

type Form = { id?: string; gradeId: string; classId: string; studentId: string; date: string; kind: PermitKind; permitType: PermitType | ""; note: string };
const emptyForm = (): Form => ({ gradeId: "", classId: "", studentId: "", date: today(), kind: "note", permitType: "", note: "" });

export function PermitsView({ userId }: { userId?: string | undefined }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(emptyForm());
  const [search, setSearch] = useState("");
  const [filterGrade, setFilterGrade] = useState("all");
  const [filterClass, setFilterClass] = useState("all");
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);

  const students = useQuery({ queryKey: ["student-list"], queryFn: getStudentList });
  const classes = useQuery({ queryKey: ["class-list"], queryFn: getClassList });
  const permits = useQuery({ queryKey: ["permits"], queryFn: listPermits });

  const grades = useMemo(() => {
    const map = new Map<string, string>();
    (classes.data ?? []).forEach((c) => { if (c.grade_id && c.grades?.name) map.set(c.grade_id, c.grades.name); });
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [classes.data]);

  const formClasses = (classes.data ?? []).filter((c) => !form.gradeId || c.grade_id === form.gradeId);
  const formStudents = (students.data ?? []).filter((s) => (!form.classId || s.class_id === form.classId) && s.status === "active");

  const rows = useMemo(() => {
    const term = search.trim();
    return (permits.data ?? []).filter((r) => {
      const classId = r.class_id ?? r.students?.class_id;
      if (filterClass !== "all" && classId !== filterClass) return false;
      if (filterGrade !== "all") {
        const cls = (classes.data ?? []).find((c) => c.id === classId);
        if (cls?.grade_id !== filterGrade) return false;
      }
      if (term && !(r.students?.full_name ?? "").includes(term)) return false;
      return true;
    });
  }, [permits.data, classes.data, search, filterGrade, filterClass]);

  function openNew() { setForm(emptyForm()); setOpen(true); }
  function openEdit(id: string) {
    const record = (permits.data ?? []).find((r) => r.id === id);
    if (!record) return;
    const student = (students.data ?? []).find((s) => s.id === record.student_id);
    const cls = (classes.data ?? []).find((c) => c.id === (record.class_id ?? student?.class_id));
    setForm({
      id: record.id, gradeId: cls?.grade_id ?? "", classId: cls?.id ?? "", studentId: record.student_id,
      date: record.entry_date, kind: record.kind, permitType: record.permit_type ?? "", note: record.note ?? "",
    });
    setOpen(true);
  }

  async function save() {
    if (!userId) { toast.error("تعذر التعرف على المستخدم"); return; }
    if (!form.studentId) { toast.error("اختر الطالب"); return; }
    if (!form.date) { toast.error("اختر التاريخ"); return; }
    if (form.kind === "note" && !form.note.trim()) { toast.error("اكتب نص الملاحظة"); return; }
    if (form.kind === "permit" && !form.permitType) { toast.error("اختر نوع الإذن"); return; }
    setBusy(true);
    try {
      const student = (students.data ?? []).find((s) => s.id === form.studentId);
      await savePermit({
        ...(form.id ? { id: form.id } : {}),
        userId,
        studentId: form.studentId,
        classId: form.classId || student?.class_id || null,
        date: form.date,
        kind: form.kind,
        permitType: form.permitType || null,
        note: form.note,
      });
      notifySuccess(form.id ? "تم تعديل السجل بنجاح" : "تم حفظ السجل بنجاح", [{ label: "التاريخ", value: form.date }]);
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["permits"] });
    } catch (e) {
      notifyError("تعذر حفظ العملية", e instanceof Error ? e.message : undefined, () => { void save(); });
    } finally { setBusy(false); }
  }

  async function remove(id: string) {
    try { await deletePermit(id); notifySuccess("تم حذف السجل بنجاح"); await queryClient.invalidateQueries({ queryKey: ["permits"] }); }
    catch { toast.error("تعذر الحذف"); }
  }

  async function excel() {
    const XLSX = await import("xlsx");
    const sheet = XLSX.utils.aoa_to_sheet([
      ["الطالب", "الفصل", "التاريخ", "النوع", "نوع الإذن", "الملاحظة", "المسجّل"],
      ...rows.map((r) => [r.students?.full_name ?? "—", r.students?.classes?.name ?? "—", r.entry_date, permitKindLabels[r.kind], r.permit_type ? permitTypeLabels[r.permit_type] : "—", r.note ?? "—", r.profiles?.full_name ?? "—"]),
    ]);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "الاستئذان والملاحظات");
    XLSX.writeFile(book, "الاستئذان-والملاحظات.xlsx");
  }

  if (permits.isLoading) return <Loading />;

  return (
    <Module
      title="الاستئذان والملاحظات"
      subtitle="تسجيل ملاحظات الطلاب وأذونات الدخول والخروج والاستئذان"
      actions={<div className="flex flex-wrap gap-2">
        <Button onClick={openNew}><Plus /> سجل جديد</Button>
        <Button variant="outline" onClick={excel}><FileSpreadsheet /> Excel</Button>
        <Button variant="outline" onClick={() => window.print()}><Printer /> طباعة</Button>
      </div>}
    >
      <div className="mb-4 grid gap-3 rounded-lg border bg-card p-4 md:grid-cols-3">
        <div>
          <Label>الصف</Label>
          <Select value={filterGrade} onValueChange={(v) => { setFilterGrade(v); setFilterClass("all"); }}><SelectTrigger className="mt-2"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">كل الصفوف</SelectItem>{grades.map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}</SelectContent></Select>
        </div>
        <div>
          <Label>الفصل</Label>
          <Select value={filterClass} onValueChange={setFilterClass}><SelectTrigger className="mt-2"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">كل الفصول</SelectItem>{(classes.data ?? []).filter((c) => filterGrade === "all" || c.grade_id === filterGrade).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select>
        </div>
        <div>
          <Label>بحث باسم الطالب</Label>
          <SearchField className="mt-2" value={search} onChange={setSearch} placeholder="اكتب اسم الطالب" />
        </div>
      </div>

      {rows.length > 0 && <BulkDeleteBar
        ids={selected.filter((id) => rows.some((r) => r.id === id))} total={rows.length}
        onToggleAll={(checked) => setSelected(checked ? rows.map((r) => r.id) : [])}
        onClear={() => setSelected([])} noun="سجل استئذان"
        onDelete={deletePermit}
        invalidate={[["permits"]]} />}

      <Table>
        <TableHeader><TableRow><TableHead className="w-10">تحديد</TableHead><TableHead>الطالب</TableHead><TableHead>الفصل</TableHead><TableHead>التاريخ</TableHead><TableHead>النوع</TableHead><TableHead>التفاصيل</TableHead><TableHead>المسجّل</TableHead><TableHead>إجراءات</TableHead></TableRow></TableHeader>
        <TableBody>
          {rows.length === 0 && <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground">لا توجد سجلات</TableCell></TableRow>}
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell><Checkbox aria-label="تحديد السجل" checked={selected.includes(r.id)}
                onCheckedChange={(v) => setSelected((prev) => (v ? [...new Set([...prev, r.id])] : prev.filter((id) => id !== r.id)))} /></TableCell>
              <TableCell>{r.students?.full_name ?? "—"}</TableCell>
              <TableCell>{r.students?.classes?.name ?? "—"}</TableCell>
              <TableCell>{r.entry_date}</TableCell>
              <TableCell><Badge variant={r.kind === "permit" ? "default" : "secondary"}>{permitKindLabels[r.kind]}</Badge></TableCell>
              <TableCell className="max-w-[22rem] whitespace-pre-wrap">{r.kind === "permit" ? (r.permit_type ? permitTypeLabels[r.permit_type] : "—") : (r.note ?? "—")}{r.kind === "permit" && r.note ? ` — ${r.note}` : ""}</TableCell>
              <TableCell>{r.profiles?.full_name ?? "—"}</TableCell>
              <TableCell><div className="flex gap-1"><Button size="icon" variant="ghost" onClick={() => openEdit(r.id)}><Pencil className="size-4" /></Button><Button size="icon" variant="ghost" onClick={() => remove(r.id)}><Trash2 className="size-4" /></Button></div></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dir="rtl" className="max-h-[90vh] overflow-auto">
          <DialogHeader><DialogTitle>{form.id ? "تعديل السجل" : "استئذان أو ملاحظة جديدة"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>الصف</Label><Select value={form.gradeId} onValueChange={(v) => setForm((f) => ({ ...f, gradeId: v, classId: "", studentId: "" }))}><SelectTrigger className="mt-2"><SelectValue placeholder="اختر الصف" /></SelectTrigger><SelectContent>{grades.map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>الفصل</Label><Select value={form.classId} onValueChange={(v) => setForm((f) => ({ ...f, classId: v, studentId: "" }))}><SelectTrigger className="mt-2"><SelectValue placeholder="اختر الفصل" /></SelectTrigger><SelectContent>{formClasses.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>الطالب</Label><Select value={form.studentId} onValueChange={(v) => setForm((f) => ({ ...f, studentId: v }))}><SelectTrigger className="mt-2"><SelectValue placeholder="اختر الطالب" /></SelectTrigger><SelectContent>{formStudents.map((s) => <SelectItem key={s.id} value={s.id}>{s.full_name}</SelectItem>)}</SelectContent></Select></div>
            <div><Label>التاريخ</Label><Input type="date" className="mt-2" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} /></div>
            <div><Label>النوع</Label><Select value={form.kind} onValueChange={(v) => setForm((f) => ({ ...f, kind: v as PermitKind, permitType: "", note: "" }))}><SelectTrigger className="mt-2"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="note">ملاحظة</SelectItem><SelectItem value="permit">إذن</SelectItem></SelectContent></Select></div>
            {form.kind === "note"
              ? <div><Label>نص الملاحظة</Label><Textarea className="mt-2" rows={4} value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} placeholder="اكتب الملاحظة" /></div>
              : <>
                <div><Label>نوع الإذن</Label><Select value={form.permitType} onValueChange={(v) => setForm((f) => ({ ...f, permitType: v as PermitType }))}><SelectTrigger className="mt-2"><SelectValue placeholder="اختر نوع الإذن" /></SelectTrigger><SelectContent>{Object.entries(permitTypeLabels).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select></div>
                <div><Label>ملاحظة إضافية (اختياري)</Label><Textarea className="mt-2" rows={3} value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} /></div>
              </>}
          </div>
          <DialogFooter className="gap-2">
            <Button onClick={save} disabled={busy}>حفظ</Button>
            <Button variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Module>
  );
}
