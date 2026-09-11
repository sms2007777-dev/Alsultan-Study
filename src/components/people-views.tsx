import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, Pencil, Plus, Trash2, Upload, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DataTable, Empty, Loading, Module, downloadTemplate, readSheet } from "@/components/shared-ui";
import {
  assignClass, bulkInsertStudents, createClassRow, createStudentRow, deleteClassRow, deleteStudentRow,
  getClassList, getSchoolContext, getStudentList, getTeacherList, removeAssignment, updateClassRow, updateStudentRow,
  type StudentInput,
} from "@/lib/people-data";
import { createTeacher, deleteTeacher } from "@/lib/admin.functions";

const emptyStudent: StudentInput = { fullName: "", nationalId: "", phone: "", classId: null };

export function StudentsView() {
  const qc = useQueryClient();
  const context = useQuery({ queryKey: ["school-context"], queryFn: getSchoolContext });
  const classes = useQuery({ queryKey: ["class-list"], queryFn: getClassList });
  const students = useQuery({ queryKey: ["student-list"], queryFn: getStudentList });
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState<StudentInput>(emptyStudent);
  const [search, setSearch] = useState("");
  const [filterClass, setFilterClass] = useState("all");
  const [preview, setPreview] = useState<{ name: string; className: string; nationalId: string; phone: string; error: string | null }[]>([]);

  const classList = classes.data ?? [];
  const rows = (students.data ?? []).filter((s) =>
    (filterClass === "all" || s.class_id === filterClass) &&
    (!search.trim() || s.full_name.includes(search.trim()) || (s.national_id ?? "").includes(search.trim())));

  function openNew() { setEditId(null); setForm(emptyStudent); setOpen(true); }
  function openEdit(student: typeof rows[number]) {
    setEditId(student.id);
    setForm({ fullName: student.full_name, nationalId: student.national_id ?? student.student_number, phone: student.phone ?? "", classId: student.class_id });
    setOpen(true);
  }
  async function save() {
    const schoolId = context.data?.school?.id;
    if (!schoolId) { toast.error("لم يتم إعداد بيانات المدرسة"); return; }
    if (!form.fullName.trim() || !/^\d{10}$/.test(form.nationalId.trim())) { toast.error("أدخل الاسم ورقم هوية من 10 أرقام"); return; }
    try {
      if (editId) await updateStudentRow(editId, form); else await createStudentRow(schoolId, form);
      toast.success("تم حفظ بيانات الطالب");
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["student-list"] }); qc.invalidateQueries({ queryKey: ["dashboard"] });
    } catch { toast.error("تعذر الحفظ، تأكد من عدم تكرار رقم الهوية"); }
  }
  async function remove(id: string) {
    try { await deleteStudentRow(id); toast.success("تم حذف الطالب"); qc.invalidateQueries({ queryKey: ["student-list"] }); }
    catch { toast.error("تعذر حذف الطالب"); }
  }
  async function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const raw = await readSheet(file);
    setPreview(raw.map((row) => {
      const name = String(row["الاسم"] ?? "").trim();
      const className = String(row["الفصل"] ?? "").trim();
      const nationalId = String(row["رقم الهوية"] ?? "").trim();
      const phone = String(row["رقم الجوال"] ?? "").trim();
      const error = !name || !nationalId ? "بيانات ناقصة"
        : !/^\d{10}$/.test(nationalId) ? "رقم هوية غير صحيح"
        : className && !classList.some((c) => c.name === className) ? "الفصل غير موجود" : null;
      return { name, className, nationalId, phone, error };
    }));
  }
  async function saveImport() {
    const schoolId = context.data?.school?.id;
    if (!schoolId || preview.some((r) => r.error)) return;
    try {
      await bulkInsertStudents(preview.map((r) => ({
        school_id: schoolId, full_name: r.name, student_number: r.nationalId, national_id: r.nationalId,
        phone: r.phone || null, class_id: classList.find((c) => c.name === r.className)?.id ?? null,
      })));
      toast.success(`تم استيراد ${preview.length} طالب`);
      setPreview([]);
      qc.invalidateQueries({ queryKey: ["student-list"] });
    } catch { toast.error("تعذر الاستيراد، تحقق من تكرار أرقام الهوية"); }
  }

  if (students.isLoading || classes.isLoading) return <Loading />;
  return <Module title="الطلاب" subtitle="إضافة وتعديل بيانات الطلاب يدويًا أو عبر ملف Excel" actions={<>
    <Button onClick={openNew}><Plus /> إضافة طالب</Button>
    <Button variant="outline" onClick={() => downloadTemplate("نموذج-الطلاب.xlsx", ["الاسم", "الصف", "الفصل", "رقم الهوية", "رقم الجوال"], { "الاسم": "", "الصف": "", "الفصل": "", "رقم الهوية": "", "رقم الجوال": "" })}><Download /> نموذج Excel فارغ</Button>
  </>}>
    <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_240px]">
      <Input placeholder="بحث بالاسم أو رقم الهوية" value={search} onChange={(e) => setSearch(e.target.value)} />
      <Select value={filterClass} onValueChange={setFilterClass}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>
        <SelectItem value="all">كل الفصول</SelectItem>
        {classList.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
      </SelectContent></Select>
    </div>
    <DataTable headers={["الاسم", "الصف", "الفصل", "رقم الهوية", "رقم الجوال", "إجراءات"]} rows={rows.map((s) => [
      s.full_name, s.classes?.grades?.name ?? "—", s.classes?.name ?? "غير مسند", s.national_id ?? s.student_number, s.phone ?? "—",
      <div key="a" className="flex gap-1"><Button size="icon" variant="ghost" aria-label="تعديل" onClick={() => openEdit(s)}><Pencil className="size-4" /></Button><Button size="icon" variant="ghost" aria-label="حذف" onClick={() => remove(s.id)}><Trash2 className="size-4 text-destructive" /></Button></div>,
    ])} />

    <div className="mt-6 rounded-lg border border-dashed p-8 text-center">
      <Upload className="mx-auto text-muted-foreground" />
      <h3 className="mt-3 font-bold">استيراد الطلاب من Excel</h3>
      <p className="mt-1 text-sm text-muted-foreground">الأعمدة: الاسم، الصف، الفصل، رقم الهوية، رقم الجوال.</p>
      <Input type="file" accept=".xlsx,.xls" className="mx-auto mt-4 max-w-sm" onChange={onFile} />
    </div>
    {preview.length > 0 && <div className="mt-5">
      <DataTable headers={["الاسم", "الفصل", "رقم الهوية", "رقم الجوال", "التحقق"]} rows={preview.map((r) => [r.name, r.className || "—", r.nationalId, r.phone || "—", r.error ? <Badge variant="destructive">{r.error}</Badge> : <Badge>صحيح</Badge>])} />
      <Button className="mt-4" onClick={saveImport} disabled={preview.some((r) => Boolean(r.error))}>حفظ {preview.length} طالب</Button>
    </div>}

    <Dialog open={open} onOpenChange={setOpen}><DialogContent dir="rtl"><DialogHeader><DialogTitle>{editId ? "تعديل طالب" : "إضافة طالب"}</DialogTitle></DialogHeader>
      <div className="space-y-4">
        <div><Label>الاسم</Label><Input className="mt-2" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></div>
        <div><Label>رقم الهوية</Label><Input className="mt-2" inputMode="numeric" value={form.nationalId} onChange={(e) => setForm({ ...form, nationalId: e.target.value })} /></div>
        <div><Label>رقم الجوال</Label><Input className="mt-2" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
        <div><Label>الصف والفصل</Label><Select value={form.classId ?? ""} onValueChange={(v) => setForm({ ...form, classId: v })}><SelectTrigger className="mt-2"><SelectValue placeholder="اختر الفصل" /></SelectTrigger><SelectContent>{classList.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div>
        <Button className="w-full" onClick={save}>حفظ</Button>
      </div>
    </DialogContent></Dialog>
  </Module>;
}

export function TeachersView() {
  const qc = useQueryClient();
  const teachers = useQuery({ queryKey: ["teacher-list"], queryFn: getTeacherList });
  const classes = useQuery({ queryKey: ["class-list"], queryFn: getClassList });
  const addTeacher = useServerFn(createTeacher);
  const removeTeacher = useServerFn(deleteTeacher);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ fullName: "", nationalId: "", phone: "", email: "" });
  const [busy, setBusy] = useState(false);
  const [assignFor, setAssignFor] = useState<{ id: string; name: string } | null>(null);
  const [preview, setPreview] = useState<{ name: string; nationalId: string; phone: string; error: string | null }[]>([]);

  const classList = classes.data ?? [];
  const assignments = teachers.data?.assignments ?? [];

  async function save() {
    if (!/^\d{10}$/.test(form.nationalId) || !/^05\d{8}$/.test(form.phone) || form.fullName.trim().length < 2) {
      toast.error("تأكد من الاسم ورقم الهوية (10 أرقام) والجوال (يبدأ بـ 05)"); return;
    }
    setBusy(true);
    try {
      const result = await addTeacher({ data: { fullName: form.fullName.trim(), nationalId: form.nationalId, phone: form.phone, ...(form.email.trim() ? { email: form.email.trim() } : {}) } });
      if (!result.ok) { toast.error(result.error); return; }
      toast.success(`تم إنشاء حساب المعلم: ${result.email} — كلمة المرور المؤقتة 123456`);
      setOpen(false); setForm({ fullName: "", nationalId: "", phone: "", email: "" });
      qc.invalidateQueries({ queryKey: ["teacher-list"] });
    } catch { toast.error("تعذر إضافة المعلم"); } finally { setBusy(false); }
  }
  async function remove(id: string) {
    try { await removeTeacher({ data: { teacherId: id } }); toast.success("تم حذف المعلم"); qc.invalidateQueries({ queryKey: ["teacher-list"] }); }
    catch { toast.error("تعذر حذف المعلم"); }
  }
  async function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const raw = await readSheet(file);
    setPreview(raw.map((row) => {
      const name = String(row["الاسم"] ?? "").trim();
      const nationalId = String(row["رقم الهوية"] ?? "").trim();
      const phone = String(row["رقم الجوال"] ?? "").trim();
      const error = !name ? "الاسم مطلوب" : !/^\d{10}$/.test(nationalId) ? "رقم هوية غير صحيح" : !/^05\d{8}$/.test(phone) ? "رقم جوال غير صحيح" : null;
      return { name, nationalId, phone, error };
    }));
  }
  async function saveImport() {
    if (preview.some((r) => r.error)) return;
    setBusy(true);
    let done = 0;
    for (const row of preview) {
      try {
        const result = await addTeacher({ data: { fullName: row.name, nationalId: row.nationalId, phone: row.phone } });
        if (result.ok) done += 1;
      } catch { /* تجاهل الصف الفاشل ومتابعة البقية */ }
    }
    setBusy(false); setPreview([]);
    toast.success(`تم إنشاء ${done} حساب معلم بكلمة مرور مؤقتة 123456`);
    qc.invalidateQueries({ queryKey: ["teacher-list"] });
  }

  if (teachers.isLoading) return <Loading />;
  return <Module title="المعلمون" subtitle="حسابات المعلمين وإسناد الفصول لهم" actions={<>
    <Button onClick={() => setOpen(true)}><Plus /> إضافة معلم</Button>
    <Button variant="outline" onClick={() => downloadTemplate("نموذج-المعلمين.xlsx", ["الاسم", "رقم الهوية", "رقم الجوال"], { "الاسم": "", "رقم الهوية": "", "رقم الجوال": "" })}><Download /> نموذج Excel فارغ</Button>
  </>}>
    <DataTable headers={["الاسم", "رقم الهوية", "رقم الجوال", "الفصول المسندة", "إجراءات"]} rows={(teachers.data?.teachers ?? []).map((t) => [
      t.full_name, t.national_id ?? "—", t.phone ?? "—",
      assignments.filter((a) => a.staff_id === t.id).map((a) => classList.find((c) => c.id === a.class_id)?.name).filter(Boolean).join("، ") || "لا يوجد",
      <div key="a" className="flex gap-1"><Button size="sm" variant="outline" onClick={() => setAssignFor({ id: t.id, name: t.full_name })}>إسناد فصول</Button><Button size="icon" variant="ghost" aria-label="حذف" onClick={() => remove(t.id)}><Trash2 className="size-4 text-destructive" /></Button></div>,
    ])} />

    <div className="mt-6 rounded-lg border border-dashed p-8 text-center">
      <Upload className="mx-auto text-muted-foreground" />
      <h3 className="mt-3 font-bold">استيراد المعلمين من Excel</h3>
      <p className="mt-1 text-sm text-muted-foreground">الأعمدة: الاسم، رقم الهوية، رقم الجوال.</p>
      <Input type="file" accept=".xlsx,.xls" className="mx-auto mt-4 max-w-sm" onChange={onFile} />
    </div>
    {preview.length > 0 && <div className="mt-5">
      <DataTable headers={["الاسم", "رقم الهوية", "رقم الجوال", "التحقق"]} rows={preview.map((r) => [r.name, r.nationalId, r.phone, r.error ? <Badge variant="destructive">{r.error}</Badge> : <Badge>صحيح</Badge>])} />
      <Button className="mt-4" onClick={saveImport} disabled={busy || preview.some((r) => Boolean(r.error))}>إنشاء {preview.length} حساب معلم</Button>
    </div>}

    <Dialog open={open} onOpenChange={setOpen}><DialogContent dir="rtl"><DialogHeader><DialogTitle>إضافة معلم</DialogTitle></DialogHeader>
      <div className="space-y-4">
        <div><Label>الاسم</Label><Input className="mt-2" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></div>
        <div><Label>رقم الهوية</Label><Input className="mt-2" inputMode="numeric" value={form.nationalId} onChange={(e) => setForm({ ...form, nationalId: e.target.value })} /></div>
        <div><Label>رقم الجوال</Label><Input className="mt-2" inputMode="tel" placeholder="05xxxxxxxx" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
        <div><Label>البريد الإلكتروني (اختياري)</Label><Input className="mt-2" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
        <p className="text-xs text-muted-foreground">يُنشأ حساب دخول بكلمة مرور مؤقتة 123456 مع تغيير إجباري عند أول دخول.</p>
        <Button className="w-full" onClick={save} disabled={busy}>{busy ? "جارٍ الحفظ..." : "حفظ"}</Button>
      </div>
    </DialogContent></Dialog>

    {assignFor && <AssignDialog teacher={assignFor} close={() => setAssignFor(null)} classList={classList} assignments={assignments} onChanged={() => qc.invalidateQueries({ queryKey: ["teacher-list"] })} />}
  </Module>;
}

function AssignDialog({ teacher, close, classList, assignments, onChanged }: {
  teacher: { id: string; name: string }; close: () => void;
  classList: Awaited<ReturnType<typeof getClassList>>;
  assignments: Awaited<ReturnType<typeof getTeacherList>>["assignments"];
  onChanged: () => void;
}) {
  const mine = assignments.filter((a) => a.staff_id === teacher.id);
  const [classId, setClassId] = useState("");
  const [homeroom, setHomeroom] = useState(false);
  async function add() {
    if (!classId) return;
    try { await assignClass(teacher.id, classId, homeroom); toast.success("تم إسناد الفصل"); setClassId(""); onChanged(); }
    catch { toast.error("تعذر الإسناد، قد يكون الفصل مسندًا مسبقًا"); }
  }
  async function drop(id: string) {
    try { await removeAssignment(id); toast.success("تم إلغاء الإسناد"); onChanged(); } catch { toast.error("تعذر إلغاء الإسناد"); }
  }
  return <Dialog open onOpenChange={close}><DialogContent dir="rtl"><DialogHeader><DialogTitle>فصول المعلم: {teacher.name}</DialogTitle></DialogHeader>
    <div className="space-y-3">
      {mine.length === 0 && <Empty title="لا توجد فصول مسندة" subtitle="أسند فصلًا ليتمكن المعلم من التسجيل." />}
      {mine.map((a) => <div key={a.id} className="flex items-center justify-between rounded-md border p-3">
        <span className="text-sm font-medium">{classList.find((c) => c.id === a.class_id)?.name ?? "فصل"}{a.is_homeroom ? " · رائد الفصل" : ""}</span>
        <Button size="icon" variant="ghost" aria-label="إلغاء" onClick={() => drop(a.id)}><Trash2 className="size-4 text-destructive" /></Button>
      </div>)}
      <Label>إضافة فصل</Label>
      <Select value={classId} onValueChange={setClassId}><SelectTrigger><SelectValue placeholder="اختر الفصل" /></SelectTrigger><SelectContent>
        {classList.filter((c) => !mine.some((a) => a.class_id === c.id)).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
      </SelectContent></Select>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={homeroom} onChange={(e) => setHomeroom(e.target.checked)} /> رائد الفصل</label>
      <Button className="w-full" onClick={add}>إسناد</Button>
    </div>
  </DialogContent></Dialog>;
}

export function ClassesView() {
  const qc = useQueryClient();
  const context = useQuery({ queryKey: ["school-context"], queryFn: getSchoolContext });
  const classes = useQuery({ queryKey: ["class-list"], queryFn: getClassList });
  const students = useQuery({ queryKey: ["student-list"], queryFn: getStudentList });
  const teachers = useQuery({ queryKey: ["teacher-list"], queryFn: getTeacherList });
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState({ gradeId: "", name: "", room: "" });

  const grades = context.data?.grades ?? [];
  const grouped = useMemo(() => grades.map((g) => ({ grade: g, items: (classes.data ?? []).filter((c) => c.grade_id === g.id) })), [grades, classes.data]);

  function openNew() { setEditId(null); setForm({ gradeId: grades[0]?.id ?? "", name: "", room: "" }); setOpen(true); }
  async function save() {
    const schoolId = context.data?.school?.id;
    const yearId = context.data?.academicYearId;
    if (!form.name.trim()) { toast.error("أدخل اسم الفصل"); return; }
    try {
      if (editId) await updateClassRow(editId, { name: form.name, room: form.room });
      else {
        if (!schoolId || !yearId || !form.gradeId) { toast.error("تعذر تحديد الصف أو العام الدراسي"); return; }
        await createClassRow({ schoolId, academicYearId: yearId, gradeId: form.gradeId, name: form.name, room: form.room });
      }
      toast.success("تم حفظ الفصل"); setOpen(false); qc.invalidateQueries({ queryKey: ["class-list"] });
    } catch { toast.error("تعذر حفظ الفصل"); }
  }
  async function remove(id: string) {
    try { await deleteClassRow(id); toast.success("تم حذف الفصل"); qc.invalidateQueries({ queryKey: ["class-list"] }); }
    catch { toast.error("تعذر الحذف، تأكد من عدم وجود طلاب في الفصل"); }
  }

  if (classes.isLoading || context.isLoading) return <Loading />;
  return <Module title="الفصول" subtitle="الصفوف من الأول إلى السادس وفصولها" actions={<Button onClick={openNew}><Plus /> إضافة فصل</Button>}>
    <div className="space-y-6">{grouped.map(({ grade, items }) => <section key={grade.id}>
      <h3 className="mb-3 font-bold">{grade.name}</h3>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{items.map((c) => <div key={c.id} className="rounded-lg border p-4">
        <div className="flex items-start justify-between gap-2">
          <div><p className="font-semibold">{c.name}</p><p className="mt-1 text-xs text-muted-foreground">{c.room ? `قاعة ${c.room} · ` : ""}{(students.data ?? []).filter((s) => s.class_id === c.id).length} طالب · {(teachers.data?.assignments ?? []).filter((a) => a.class_id === c.id).length} معلم</p></div>
          <div className="flex gap-1">
            <Button size="icon" variant="ghost" aria-label="تعديل" onClick={() => { setEditId(c.id); setForm({ gradeId: c.grade_id, name: c.name, room: c.room ?? "" }); setOpen(true); }}><Pencil className="size-4" /></Button>
            <Button size="icon" variant="ghost" aria-label="حذف" onClick={() => remove(c.id)}><Trash2 className="size-4 text-destructive" /></Button>
          </div>
        </div>
      </div>)}
      {items.length === 0 && <p className="text-sm text-muted-foreground">لا توجد فصول لهذا الصف.</p>}</div>
    </section>)}</div>

    <Dialog open={open} onOpenChange={setOpen}><DialogContent dir="rtl"><DialogHeader><DialogTitle>{editId ? "تعديل فصل" : "إضافة فصل"}</DialogTitle></DialogHeader>
      <div className="space-y-4">
        {!editId && <div><Label>الصف</Label><Select value={form.gradeId} onValueChange={(v) => setForm({ ...form, gradeId: v })}><SelectTrigger className="mt-2"><SelectValue placeholder="اختر الصف" /></SelectTrigger><SelectContent>{grades.map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}</SelectContent></Select></div>}
        <div><Label>اسم الفصل</Label><Input className="mt-2" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="مثال: الصف الأول / أ" /></div>
        <div><Label>القاعة (اختياري)</Label><Input className="mt-2" value={form.room} onChange={(e) => setForm({ ...form, room: e.target.value })} /></div>
        <Button className="w-full" onClick={save}>حفظ</Button>
      </div>
    </DialogContent></Dialog>
  </Module>;
}

export function ClassesSummaryIcon() { return <Users className="size-4" />; }
