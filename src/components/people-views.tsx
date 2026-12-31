import { notifySuccess } from "@/lib/action-feedback";
import { DeletedStudentsDialog } from "@/components/deleted-students-dialog";
import { studentDeletionError } from "@/lib/student-deletion";
import { sectionCodeOf } from "@/lib/class-section-code";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeftRight, Download, Pencil, Plus, Trash2, Upload, Users } from "lucide-react";
import { toast } from "sonner";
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
import {
  DataTable,
  Empty,
  Loading,
  Module,
  SearchField,
  downloadTemplate,
  exportSheet,
  readSheet,
} from "@/components/shared-ui";
import {
  createClassRow,
  createStudentRow,
  createSubject,
  deleteClassRow,
  deleteStudentRow,
  ensureClass,
  getClassList,
  getSchoolContext,
  getStaffList,
  getStudentList,
  getSubjects,
  getTeacherList,
  gradeCodeMap,
  parseGradeLevel,
  moveStudentsToClass,
  pickCell,
  sectionLetter,
  sectionLetters,
  setTeacherSubjectClasses,
  updateClassRow,
  updateStudentRow,
  upsertStudentsBulk,
  type StudentInput,
} from "@/lib/people-data";

import { roleLabels } from "@/lib/school-data";
import { Checkbox } from "@/components/ui/checkbox";
import {
  createTeacher,
  deleteTeacher,
  setStaffPassword,
  setStaffRoles,
  updateTeacher,
} from "@/lib/admin.functions";
import { supabase } from "@/integrations/supabase/client";
import { confirmAction } from "@/components/ui/confirm-dialog";

const emptyStudent: StudentInput = {
  fullName: "",
  nationalId: "",
  phone: "",
  classId: null,
  studentNumber: "",
};

function toWesternDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
}

type RawRow = {
  number: string;
  name: string;
  gradeCode: string;
  sectionCode: string;
  phone: string;
};
type ImportRow = RawRow & {
  gradeId: string | null;
  gradeName: string;
  letter: string;
  existing: boolean;
  error: string | null;
};

const importInstructions = [
  "تعليمات تعبئة ملف الطلاب",
  "الأعمدة المطلوبة: رقم الطالب، اسم الطالب، رقم الصف، رقم الفصل، رقم الجوال",
  "رقم الصف: 130 = الصف الأول، 230 = الثاني، 330 = الثالث، 430 = الرابع، 530 = الخامس، 630 = السادس",
  "رقم الفصل: 1 = أ، 2 = ب، 3 = ج، 4 = د (ويمكن إضافة فصول أخرى مستقبلًا)",
  "رقم الجوال بصيغة 05XXXXXXXX",
  "إذا كان رقم الطالب موجودًا مسبقًا يتم تحديث بياناته مع الاحتفاظ بجميع سجلاته السابقة",
];

function gradeCodeOf(gradeName: string) {
  const entry = Object.entries(gradeCodeMap).find(([, level]) =>
    gradeName.includes(
      ["", "الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس"][level] ?? "@",
    ),
  );
  return entry?.[0] ?? "";
}

export function StudentsView() {
  const qc = useQueryClient();
  const context = useQuery({ queryKey: ["school-context"], queryFn: getSchoolContext });
  const classes = useQuery({ queryKey: ["class-list"], queryFn: getClassList });
  const students = useQuery({ queryKey: ["student-list"], queryFn: getStudentList });
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState<StudentInput>(emptyStudent);
  const [search, setSearch] = useState("");
  const [filterGrade, setFilterGrade] = useState("all");
  const [filterClass, setFilterClass] = useState("all");
  const [rawRows, setRawRows] = useState<RawRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [deletedOpen, setDeletedOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveClassId, setMoveClassId] = useState("");
  const [moving, setMoving] = useState(false);

  const classList = classes.data ?? [];
  const gradeList = context.data?.grades ?? [];
  const gradeClassList =
    filterGrade === "all" ? classList : classList.filter((c) => c.grade_id === filterGrade);
  const rows = (students.data ?? []).filter((s) => {
    const gradeMatch =
      filterGrade === "all" ||
      (s.class_id && classList.find((c) => c.id === s.class_id)?.grade_id === filterGrade);
    const classMatch = filterClass === "all" || s.class_id === filterClass;
    const text = search.trim();
    const textMatch =
      !text ||
      s.full_name.includes(text) ||
      (s.student_number ?? "").includes(text) ||
      (s.national_id ?? "").includes(text);
    return gradeMatch && classMatch && textMatch;
  });

  const preview = useMemo<ImportRow[]>(() => {
    const grades = context.data?.grades ?? [];
    const seen = new Set<string>();
    return rawRows.map((row) => {
      const number = row.number.trim();
      const name = row.name.trim();
      const level = parseGradeLevel(row.gradeCode);
      const grade = grades.find((g) => g.level_number === level);
      const letter = sectionLetter(row.sectionCode);
      const duplicated = Boolean(number) && seen.has(number);
      if (number) seen.add(number);
      const error = !number
        ? "رقم الطالب مفقود"
        : !name
          ? "اسم الطالب مفقود"
          : duplicated
            ? "رقم الطالب مكرر في الملف"
            : !grade
              ? "رقم الصف غير معروف"
              : !letter
                ? "رقم الفصل غير معروف"
                : null;
      const existing = (students.data ?? []).some((s) => s.student_number === number);
      return {
        ...row,
        number,
        name,
        gradeId: grade?.id ?? null,
        gradeName: grade?.name ?? row.gradeCode,
        letter: letter ?? row.sectionCode,
        existing,
        error,
      };
    });
  }, [rawRows, context.data, students.data]);

  function updateRaw(index: number, patch: Partial<RawRow>) {
    setRawRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }
  function removeRaw(index: number) {
    setRawRows((current) => current.filter((_, i) => i !== index));
  }

  /** يحوّل الفصل المختار إلى رقم الصف ورقم الفصل */
  function codesOfClass(classId: string) {
    const target = classList.find((c) => c.id === classId);
    if (!target) return null;
    return {
      gradeCode: gradeCodeOf(target.grades?.name ?? ""),
      sectionCode: sectionCodeOf(target.name),
    };
  }
  function setRowClass(index: number, classId: string) {
    const codes = codesOfClass(classId);
    if (codes) updateRaw(index, codes);
  }
  function setAllRowsClass(classId: string) {
    const codes = codesOfClass(classId);
    if (!codes) return;
    setRawRows((current) => current.map((row) => ({ ...row, ...codes })));
  }
  /** معرّف الفصل المطابق لسطر المعاينة (إن وُجد ضمن الفصول الحالية) */
  function rowClassId(row: ImportRow) {
    return (
      classList.find(
        (c) => c.grade_id === row.gradeId && sectionLetter(sectionCodeOf(c.name)) === row.letter,
      )?.id ?? ""
    );
  }

  function openNew() {
    setEditId(null);
    setForm(emptyStudent);
    setOpen(true);
  }
  function openEdit(student: (typeof rows)[number]) {
    setEditId(student.id);
    setForm({
      fullName: student.full_name,
      studentNumber: student.student_number,
      nationalId: student.national_id ?? "",
      phone: student.phone ?? "",
      classId: student.class_id,
    });
    setOpen(true);
  }
  async function save() {
    const schoolId = context.data?.school?.id;
    if (!schoolId) {
      toast.error("لم يتم إعداد بيانات المدرسة");
      return;
    }
    const number = (form.studentNumber ?? "").trim() || form.nationalId.trim();
    if (!form.fullName.trim() || !number) {
      toast.error("أدخل اسم الطالب ورقم الطالب");
      return;
    }
    if (form.nationalId.trim() && !/^\d{10}$/.test(form.nationalId.trim())) {
      toast.error("رقم الهوية يجب أن يكون 10 أرقام");
      return;
    }
    try {
      if (editId) await updateStudentRow(editId, form);
      else await createStudentRow(schoolId, form);
      notifySuccess("تم حفظ بيانات الطالب");
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["student-list"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    } catch {
      toast.error("تعذر الحفظ، تأكد من عدم تكرار رقم الطالب");
    }
  }
  async function remove(id: string) {
    if (
      !(await confirmAction({ destructive: true, title: "حذف الطالب نهائيًا مع سجلاته المرتبطة؟" }))
    )
      return;
    try {
      await deleteStudentRow(id);
      notifySuccess("تم حذف الطالب");
      qc.invalidateQueries({ queryKey: ["student-list"] });
      qc.invalidateQueries({ queryKey: ["deleted-students"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["sidebar-counts"] });
    } catch (error) {
      toast.error(studentDeletionError(error));
    }
  }
  function toggleSelect(id: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }
  function toggleSelectAll(checked: boolean) {
    setSelected(checked ? new Set(rows.map((s) => s.id)) : new Set());
  }
  async function removeSelected() {
    if (!selected.size) return;
    if (
      !(await confirmAction({
        destructive: true,
        title: `سيتم حذف ${selected.size} طالبًا نهائيًا مع كل ما يتعلق بهم من سجلات. هل أنت متأكد؟`,
      }))
    )
      return;
    setBulkDeleting(true);
    const failedIds = new Set<string>();
    let failureMessage = "";
    for (const id of selected) {
      try {
        await deleteStudentRow(id);
      } catch (error) {
        failedIds.add(id);
        failureMessage = studentDeletionError(error);
      }
    }
    setBulkDeleting(false);
    setSelected(failedIds);
    qc.invalidateQueries({ queryKey: ["student-list"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["deleted-students"] });
    qc.invalidateQueries({ queryKey: ["sidebar-counts"] });
    if (failedIds.size) toast.error(`تعذر حذف ${failedIds.size} طالب: ${failureMessage}`);
    else notifySuccess("تم حذف الطلاب المحددين");
  }
  async function moveSelected() {
    if (!selected.size || !moveClassId) {
      toast.error("اختر الفصل المراد النقل إليه");
      return;
    }
    setMoving(true);
    try {
      await moveStudentsToClass([...selected], moveClassId);
      notifySuccess(
        `تم نقل ${selected.size} طالبًا إلى ${classList.find((c) => c.id === moveClassId)?.name ?? "الفصل الجديد"}`,
      );
      setMoveOpen(false);
      setMoveClassId("");
      setSelected(new Set());
      qc.invalidateQueries({ queryKey: ["student-list"] });
      qc.invalidateQueries({ queryKey: ["class-list"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    } catch {
      toast.error("تعذر نقل الطلاب");
    } finally {
      setMoving(false);
    }
  }
  async function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const raw = await readSheet(file);
    const parsed = raw
      .map((row) => ({
        number: pickCell(row, [
          "رقم الطالب",
          "الرقم",
          "رقم الهوية",
          "هوية الطالب",
          "student_number",
          "id",
        ]),
        name: pickCell(row, ["اسم الطالب", "الاسم", "اسم", "full_name", "name"]),
        gradeCode: pickCell(row, ["رقم الصف", "الصف", "الصف الدراسي", "grade", "class_grade"]),
        sectionCode: pickCell(row, ["رقم الفصل", "الفصل", "الشعبة", "section", "class"]),
        phone: pickCell(row, [
          "رقم الجوال",
          "الجوال",
          "جوال ولي الأمر",
          "الهاتف",
          "phone",
          "mobile",
        ]).replace(/\D/g, ""),
      }))
      .filter((r) => r.number || r.name || r.gradeCode || r.sectionCode || r.phone);
    if (!parsed.length) {
      toast.error("لم يُعثر على بيانات في الملف، تأكد من عناوين الأعمدة");
      return;
    }
    setRawRows(parsed);
    event.target.value = "";
  }

  async function saveImport() {
    const schoolId = context.data?.school?.id;
    const academicYearId = context.data?.academicYearId;
    if (!schoolId || !academicYearId) {
      toast.error("لم يتم إعداد بيانات المدرسة أو العام الدراسي");
      return;
    }
    if (preview.some((r) => r.error)) return;
    setImporting(true);
    try {
      const classIds = new Map<string, string>();
      for (const row of preview) {
        const key = `${row.gradeId}-${row.letter}`;
        if (classIds.has(key) || !row.gradeId) continue;
        classIds.set(
          key,
          await ensureClass({
            schoolId,
            academicYearId,
            gradeId: row.gradeId,
            gradeName: row.gradeName,
            letter: row.letter,
          }),
        );
      }
      await upsertStudentsBulk(
        preview.map((r) => ({
          school_id: schoolId,
          full_name: r.name,
          student_number: r.number,
          national_id: null,
          phone: r.phone || null,
          class_id: classIds.get(`${r.gradeId}-${r.letter}`) ?? null,
        })),
      );
      const updated = preview.filter((r) => r.existing).length;
      notifySuccess(`تم حفظ ${preview.length} طالب (${updated} تحديث بدون فقدان السجلات)`);
      setRawRows([]);

      qc.invalidateQueries({ queryKey: ["student-list"] });
      qc.invalidateQueries({ queryKey: ["class-list"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    } catch (error) {
      toast.error(`تعذر الاستيراد: ${error instanceof Error ? error.message : "خطأ غير معروف"}`);
    } finally {
      setImporting(false);
    }
  }

  function exportStudents() {
    void exportSheet(
      "قائمة-الطلاب.xlsx",
      rows.map((s) => ({
        "رقم الطالب": s.student_number,
        "اسم الطالب": s.full_name,
        "رقم الصف": gradeCodeOf(s.classes?.grades?.name ?? ""),
        "رقم الفصل": sectionCodeOf(s.classes?.name ?? ""),
        "رقم الجوال": s.phone ?? "",
      })),
      ["رقم الطالب", "اسم الطالب", "رقم الصف", "رقم الفصل", "رقم الجوال"],
      importInstructions,
    );
  }

  /** ينزّل نموذج CSV بترميز عربي سليم */
  function downloadCsvTemplate() {
    const headers = ["رقم الطالب", "اسم الطالب", "رقم الصف", "رقم الفصل", "رقم الجوال"];
    const csv = `\uFEFF${headers.join(",")}\n10001,أحمد محمد,130,1,0500000000\n`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "نموذج-الطلاب.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  if (students.isLoading || classes.isLoading) return <Loading />;
  return (
    <Module
      title="الطلاب"
      subtitle="إضافة وتعديل بيانات الطلاب يدويًا أو عبر ملف Excel أو CSV"
      actions={
        <>
          <Button onClick={openNew}>
            <Plus /> إضافة طالب
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              downloadTemplate(
                "نموذج-الطلاب.xlsx",
                ["رقم الطالب", "اسم الطالب", "رقم الصف", "رقم الفصل", "رقم الجوال"],
                {
                  "رقم الطالب": "10001",
                  "اسم الطالب": "أحمد محمد",
                  "رقم الصف": "130",
                  "رقم الفصل": "1",
                  "رقم الجوال": "0500000000",
                },
              )
            }
          >
            <Download /> قالب Excel
          </Button>
          <Button variant="outline" onClick={downloadCsvTemplate}>
            <Download /> قالب CSV
          </Button>
          <Button variant="outline" onClick={exportStudents}>
            <Download /> تصدير الطلاب
          </Button>
          <Button variant="outline" onClick={() => setDeletedOpen(true)}>
            <Trash2 /> الطلاب المحذوفون
          </Button>
        </>
      }
    >
      <DeletedStudentsDialog open={deletedOpen} onOpenChange={setDeletedOpen} />
      <div className="student-import-panel rounded-lg border border-dashed p-8 text-center">
        <Upload className="mx-auto text-muted-foreground" />
        <h3 className="mt-3 font-bold">استيراد الطلاب من Excel أو CSV</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          الأعمدة: رقم الطالب، اسم الطالب، رقم الصف، رقم الفصل، رقم الجوال.
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          رقم الصف: 130 الأول · 230 الثاني · 330 الثالث · 430 الرابع · 530 الخامس · 630 السادس — رقم
          الفصل: 1 أ · 2 ب · 3 ج · 4 د
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          يمكنك أيضًا اختيار الفصل لكل طالب من القائمة بعد رفع الملف.
        </p>
        <Input
          type="file"
          accept=".xlsx,.xls,.csv,text/csv"
          className="mx-auto mt-4 max-w-sm"
          onChange={onFile}
        />
      </div>
      {preview.length > 0 && (
        <div className="mt-5">
          <p className="mb-2 text-sm text-muted-foreground">
            يمكنك تعديل أي بيانات هنا قبل الحفظ، أو اختيار الفصل لكل طالب، أو حذف أي سطر.
          </p>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">تعيين فصل واحد لجميع الأسطر:</span>
            <Select value="" onValueChange={setAllRowsClass}>
              <SelectTrigger className="w-56">
                <SelectValue placeholder="اختر الفصل" />
              </SelectTrigger>
              <SelectContent>
                {classList.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.grades?.name} / {c.name.split("/").pop()?.trim()}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DataTable
            headers={[
              "رقم الطالب",
              "اسم الطالب",
              "الفصل",
              "رقم الصف",
              "رقم الفصل",
              "الجوال",
              "الحالة",
              "إجراءات",
            ]}
            rows={preview.map((r, index) => [
              <Input
                key="n"
                className="min-w-28"
                value={r.number}
                onChange={(e) => updateRaw(index, { number: e.target.value })}
              />,
              <Input
                key="m"
                className="min-w-40"
                value={r.name}
                onChange={(e) => updateRaw(index, { name: e.target.value })}
              />,
              <Select key="c" value={rowClassId(r)} onValueChange={(v) => setRowClass(index, v)}>
                <SelectTrigger className="min-w-44">
                  <SelectValue placeholder="اختر الفصل" />
                </SelectTrigger>
                <SelectContent>
                  {classList.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.grades?.name} / {c.name.split("/").pop()?.trim()}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>,
              <Input
                key="g"
                className="min-w-24"
                value={r.gradeCode}
                onChange={(e) => updateRaw(index, { gradeCode: e.target.value })}
              />,
              <Input
                key="s"
                className="min-w-20"
                value={r.sectionCode}
                onChange={(e) => updateRaw(index, { sectionCode: e.target.value })}
              />,
              <Input
                key="p"
                className="min-w-32"
                inputMode="tel"
                value={r.phone}
                onChange={(e) => updateRaw(index, { phone: e.target.value })}
              />,
              r.error ? (
                <Badge key="st" variant="destructive">
                  {r.error}
                </Badge>
              ) : r.existing ? (
                <Badge key="st" variant="secondary">
                  تحديث بيانات · {r.gradeName} / {r.letter}
                </Badge>
              ) : (
                <Badge key="st">
                  {r.gradeName} / {r.letter}
                </Badge>
              ),
              <Button
                key="d"
                size="icon"
                variant="ghost"
                aria-label="حذف السطر"
                onClick={() => removeRaw(index)}
              >
                <Trash2 className="size-4 text-destructive" />
              </Button>,
            ])}
          />

          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              onClick={saveImport}
              disabled={importing || preview.some((r) => Boolean(r.error))}
            >
              {importing ? "جارٍ الحفظ..." : `تأكيد الاستيراد وحفظ ${preview.length} طالب`}
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                setRawRows((c) => [
                  ...c,
                  { number: "", name: "", gradeCode: "", sectionCode: "", phone: "" },
                ])
              }
            >
              <Plus /> إضافة سطر
            </Button>
            <Button variant="ghost" onClick={() => setRawRows([])}>
              إلغاء الاستيراد
            </Button>
          </div>
        </div>
      )}

      <div className="student-directory-filters mb-4 grid gap-3 sm:grid-cols-[1fr_1fr]">
        <Select
          value={filterGrade}
          onValueChange={(v) => {
            setFilterGrade(v);
            setFilterClass("all");
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder="اختر الصف" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">كل الصفوف</SelectItem>
            {gradeList.map((g) => (
              <SelectItem key={g.id} value={g.id}>
                {g.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filterClass} onValueChange={setFilterClass}>
          <SelectTrigger>
            <SelectValue placeholder="اختر الفصل" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">كل الفصول</SelectItem>
            {gradeClassList.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="student-directory-class-chips my-5 flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">اختر الفصل:</span>
        <button
          type="button"
          onClick={() => setFilterClass("all")}
          className={`rounded-full border px-3 py-1 text-sm transition ${filterClass === "all" ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-accent"}`}
        >
          كل الفصول
        </button>
        {gradeClassList.map((c) => (
          <button
            type="button"
            key={c.id}
            onClick={() => setFilterClass(c.id)}
            className={`rounded-full border px-3 py-1 text-sm transition ${filterClass === c.id ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-accent"}`}
          >
            {c.name}
          </button>
        ))}
      </div>

      <div className="mb-4">
        <SearchField
          placeholder="بحث بالاسم أو رقم الطالب أو رقم الهوية"
          value={search}
          onChange={setSearch}
        />
      </div>
      <div className="student-directory-bulk-actions mb-3 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={rows.length > 0 && rows.every((s) => selected.has(s.id))}
            onCheckedChange={(v) => toggleSelectAll(v === true)}
            aria-label="تحديد جميع الطلاب"
          />
          تحديد الكل ({rows.length})
        </label>
        {selected.size > 0 && (
          <>
            <Badge variant="secondary">{selected.size} محدد</Badge>
            <Button size="sm" variant="outline" onClick={() => setMoveOpen(true)}>
              <ArrowLeftRight /> نقل إلى فصل آخر
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={bulkDeleting}
              onClick={removeSelected}
            >
              <Trash2 /> {bulkDeleting ? "جارٍ الحذف..." : `حذف المحدد (${selected.size})`}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              إلغاء التحديد
            </Button>
          </>
        )}
      </div>
      <div className="student-directory-table">
      <DataTable
        hideUnderXl={["رقم الطالب", "رقم الجوال"]}
        headers={["تحديد", "م", "الاسم", "الصف", "الفصل", "رقم الطالب", "رقم الجوال", "إجراءات"]}
        rows={(() => {
          const seq = new Map<string, number>();
          return rows.map((s) => {
            const k = s.class_id ?? "none";
            const n = (seq.get(k) ?? 0) + 1;
            seq.set(k, n);
            return [
              <Checkbox
                key="c"
                checked={selected.has(s.id)}
                onCheckedChange={(v) => toggleSelect(s.id, v === true)}
                aria-label={`تحديد ${s.full_name}`}
              />,
              <span key="n" className="font-bold tabular-nums text-muted-foreground">
                {n}
              </span>,
              s.full_name,
              s.classes?.grades?.name ?? "—",
              s.classes?.name ?? "غير مسند",
              s.national_id ?? s.student_number,
              s.phone ?? "—",
              <div key="a" className="flex gap-1">
                <Button size="icon" variant="ghost" aria-label="تعديل" onClick={() => openEdit(s)}>
                  <Pencil className="size-4" />
                </Button>
                <Button size="icon" variant="ghost" aria-label="حذف" onClick={() => remove(s.id)}>
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </div>,
            ];
          });
        })()}
      />
      </div>

      <Dialog open={moveOpen} onOpenChange={setMoveOpen}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>نقل الطلاب بين الفصول</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              سيتم نقل {selected.size} طالبًا إلى الفصل المختار مع الاحتفاظ بجميع سجلاتهم السابقة.
            </p>
            <div>
              <Label>الفصل الجديد</Label>
              <Select value={moveClassId} onValueChange={setMoveClassId}>
                <SelectTrigger className="mt-2">
                  <SelectValue placeholder="اختر الفصل" />
                </SelectTrigger>
                <SelectContent>
                  {classList.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {(c.grades?.name ? `${c.grades.name} / ` : "") + c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button className="w-full" onClick={moveSelected} disabled={moving || !moveClassId}>
              {moving ? "جارٍ النقل..." : "تأكيد النقل"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>{editId ? "تعديل طالب" : "إضافة طالب"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>الاسم</Label>
              <Input
                className="mt-2"
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              />
            </div>
            <div>
              <Label>رقم الطالب</Label>
              <Input
                className="mt-2"
                inputMode="numeric"
                value={form.studentNumber ?? ""}
                onChange={(e) => setForm({ ...form, studentNumber: e.target.value })}
              />
            </div>
            <div>
              <Label>رقم الهوية (اختياري)</Label>
              <Input
                className="mt-2"
                inputMode="numeric"
                value={form.nationalId}
                onChange={(e) => setForm({ ...form, nationalId: e.target.value })}
              />
            </div>

            <div>
              <Label>رقم الجوال</Label>
              <Input
                className="mt-2"
                inputMode="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
            <div>
              <Label>الصف والفصل</Label>
              <Select
                value={form.classId ?? ""}
                onValueChange={(v) => setForm({ ...form, classId: v })}
              >
                <SelectTrigger className="mt-2">
                  <SelectValue placeholder="اختر الفصل" />
                </SelectTrigger>
                <SelectContent>
                  {classList.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button className="w-full" onClick={save}>
              حفظ
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Module>
  );
}

export function TeachersView() {
  const qc = useQueryClient();
  const teachers = useQuery({ queryKey: ["teacher-list"], queryFn: getTeacherList });
  const classes = useQuery({ queryKey: ["class-list"], queryFn: getClassList });
  const addTeacher = useServerFn(createTeacher);
  const removeTeacher = useServerFn(deleteTeacher);
  const update = useServerFn(updateTeacher);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ fullName: "", nationalId: "", phone: "", email: "" });
  const [busy, setBusy] = useState(false);
  const [assignFor, setAssignFor] = useState<{ id: string; name: string } | null>(null);

  const [editFor, setEditFor] = useState<{
    id: string;
    fullName: string;
    nationalId: string;
    phone: string;
    email: string;
  } | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  const [passwordFor, setPasswordFor] = useState<{ id: string; name: string } | null>(null);
  const [rolesFor, setRolesFor] = useState<{
    id: string;
    name: string;
    roles: string[];
    specialty: string | null;
  } | null>(null);
  const [preview, setPreview] = useState<
    { name: string; nationalId: string; phone: string; email: string; error: string | null }[]
  >([]);
  const [credentials, setCredentials] = useState<{ email: string; password: string } | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);

  function toggleSelect(id: string, value: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (value) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  const classList = classes.data ?? [];
  const assignments = teachers.data?.assignments ?? [];
  const subjectLinks = teachers.data?.subjectLinks ?? [];

  async function save() {
    if (
      !/^\d{10}$/.test(form.nationalId) ||
      !/^05\d{8}$/.test(form.phone) ||
      !form.email.includes("@") ||
      form.fullName.trim().length < 2
    ) {
      toast.error("تأكد من الاسم والهوية والجوال والبريد الإلكتروني");
      return;
    }
    setBusy(true);
    try {
      const result = await addTeacher({
        data: {
          fullName: form.fullName.trim(),
          nationalId: form.nationalId,
          phone: form.phone,
          email: form.email.trim(),
          role: "teacher",
        },
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setCredentials({ email: result.email, password: result.temporaryPassword });
      notifySuccess("تم إنشاء حساب المعلم وكلمة مرور للدخول المباشر");
      setOpen(false);
      setForm({ fullName: "", nationalId: "", phone: "", email: "" });
      qc.invalidateQueries({ queryKey: ["teacher-list"] });
    } catch {
      toast.error("تعذر إضافة المعلم");
    } finally {
      setBusy(false);
    }
  }
  async function remove(id: string, name: string) {
    if (
      !(await confirmAction({
        destructive: true,
        title: `سيتم حذف المعلم "${name}" نهائيًا مع حساب دخوله وكل إسناداته. هل أنت متأكد؟`,
      }))
    )
      return;
    try {
      await removeTeacher({ data: { teacherId: id } });
      notifySuccess("تم حذف المعلم");
      qc.invalidateQueries({ queryKey: ["teacher-list"] });
    } catch {
      toast.error("تعذر حذف المعلم");
    }
  }
  function openEdit(t: Awaited<ReturnType<typeof getTeacherList>>["teachers"][number]) {
    setEditFor({
      id: t.id,
      fullName: t.full_name,
      nationalId: t.national_id ?? "",
      phone: t.phone ?? "",
      email: t.email ?? "",
    });
  }
  async function saveEdit() {
    if (!editFor) return;
    const cleaned = {
      fullName: editFor.fullName.trim(),
      nationalId: editFor.nationalId.trim(),
      phone: editFor.phone.trim(),
      email: editFor.email.trim(),
    };
    if (
      !/^\d{10}$/.test(cleaned.nationalId) ||
      !/^05\d{8}$/.test(cleaned.phone) ||
      !cleaned.email.includes("@") ||
      cleaned.fullName.length < 2
    ) {
      toast.error("تأكد من الاسم ورقم الهوية (10 أرقام) والجوال (05xxxxxxxx) والبريد الإلكتروني");
      return;
    }
    setEditBusy(true);
    try {
      const result = await update({ data: { teacherId: editFor.id, ...cleaned } });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      notifySuccess("تم تحديث بيانات المعلم");
      setEditFor(null);
      qc.invalidateQueries({ queryKey: ["teacher-list"] });
      qc.invalidateQueries({ queryKey: ["staff-list"] });
    } catch {
      toast.error("تعذر تحديث بيانات المعلم");
    } finally {
      setEditBusy(false);
    }
  }
  async function removeSelected() {
    if (!selected.size) return;
    if (
      !(await confirmAction({
        destructive: true,
        title: `سيتم حذف ${selected.size} معلمًا نهائيًا مع حسابات دخولهم وكل إسناداتهم. هل أنت متأكد؟`,
      }))
    )
      return;
    setBulkDeleting(true);
    let done = 0;
    for (const id of selected) {
      try {
        await removeTeacher({ data: { teacherId: id } });
        done += 1;
      } catch {
        /* متابعة البقية */
      }
    }
    setBulkDeleting(false);
    setSelected(new Set());
    notifySuccess(`تم حذف ${done} معلمًا`);
    qc.invalidateQueries({ queryKey: ["teacher-list"] });
  }
  async function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const raw = await readSheet(file);
    setPreview(
      raw.map((row) => {
        const name = String(row["الاسم"] ?? "").trim();
        const nationalId = String(row["رقم الهوية"] ?? "").trim();
        const phone = String(row["رقم الجوال"] ?? "").trim();
        const email = String(row["البريد الإلكتروني"] ?? "").trim();
        const error = !name
          ? "الاسم مطلوب"
          : !/^\d{10}$/.test(nationalId)
            ? "رقم هوية غير صحيح"
            : !/^05\d{8}$/.test(phone)
              ? "رقم جوال غير صحيح"
              : !email.includes("@")
                ? "البريد مطلوب"
                : null;
        return { name, nationalId, phone, email, error };
      }),
    );
  }
  async function saveImport() {
    if (preview.some((r) => r.error)) return;
    setBusy(true);
    let done = 0;
    for (const row of preview) {
      try {
        const result = await addTeacher({
          data: {
            fullName: row.name,
            nationalId: row.nationalId,
            phone: row.phone,
            email: row.email,
            role: "teacher",
          },
        });
        if (result.ok) done += 1;
      } catch {
        /* تجاهل الصف الفاشل ومتابعة البقية */
      }
    }
    setBusy(false);
    setPreview([]);
    notifySuccess(`تم إنشاء ${done} حساب معلم بكلمات مرور للدخول المباشر`);
    qc.invalidateQueries({ queryKey: ["teacher-list"] });
  }

  if (teachers.isLoading) return <Loading />;
  return (
    <Module
      title="المعلمون"
      subtitle="حسابات المعلمين وإسناد الفصول لهم"
      actions={
        <>
          <Button onClick={() => setOpen(true)}>
            <Plus /> إضافة معلم
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              downloadTemplate(
                "نموذج-المعلمين.xlsx",
                ["الاسم", "رقم الهوية", "رقم الجوال", "البريد الإلكتروني"],
                { الاسم: "", "رقم الهوية": "", "رقم الجوال": "", "البريد الإلكتروني": "" },
              )
            }
          >
            <Download /> نموذج Excel فارغ
          </Button>
        </>
      }
    >
      {selected.size > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 p-3">
          <Badge variant="secondary">{selected.size} محدد</Badge>
          <Button size="sm" variant="destructive" onClick={removeSelected} disabled={bulkDeleting}>
            <Trash2 /> {bulkDeleting ? "جارٍ الحذف..." : `حذف المحدد (${selected.size})`}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
            إلغاء التحديد
          </Button>
        </div>
      )}
      <DataTable
        headers={[
          <Checkbox
            key="all"
            checked={
              (teachers.data?.teachers.length ?? 0) > 0 &&
              (teachers.data?.teachers ?? []).every((t) => selected.has(t.id))
            }
            onCheckedChange={(v) =>
              setSelected(
                v === true ? new Set((teachers.data?.teachers ?? []).map((t) => t.id)) : new Set(),
              )
            }
            aria-label="تحديد الكل"
          />,
          "الاسم",
          "رقم الهوية",
          "التكليفات",
          "المواد",
          "الفصول المسندة",
          "إجراءات",
        ]}
        rows={(teachers.data?.teachers ?? []).map((t) => [
          <Checkbox
            key="c"
            checked={selected.has(t.id)}
            onCheckedChange={(v) => toggleSelect(t.id, v === true)}
            aria-label={`تحديد ${t.full_name}`}
          />,
          t.full_name,
          t.national_id ?? "—",
          t.roles.map((r) => roleLabels[r] ?? r).join("، "),
          subjectLinks
            .filter((s) => s.staff_id === t.id)
            .map((s) => s.subjects?.name)
            .filter(Boolean)
            .join("، ") || "—",
          [
            ...new Set(
              assignments
                .filter((a) => a.staff_id === t.id)
                .map((a) => classList.find((c) => c.id === a.class_id)?.name)
                .filter(Boolean),
            ),
          ].join("، ") || "لا يوجد",
          <div key="a" className="flex gap-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setAssignFor({ id: t.id, name: t.full_name })}
            >
              إسناد المواد والفصول
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setRolesFor({
                  id: t.id,
                  name: t.full_name,
                  roles: t.roles,
                  specialty: t.staff_specialty,
                })
              }
            >
              التكليفات
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setPasswordFor({ id: t.id, name: t.full_name })}
            >
              كلمة المرور
            </Button>
            <Button size="icon" variant="ghost" aria-label="تعديل" onClick={() => openEdit(t)}>
              <Pencil className="size-4" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label="حذف"
              onClick={() => remove(t.id, t.full_name)}
            >
              <Trash2 className="size-4 text-destructive" />
            </Button>
          </div>,
        ])}
      />

      <div className="mt-6 rounded-lg border border-dashed p-8 text-center">
        <Upload className="mx-auto text-muted-foreground" />
        <h3 className="mt-3 font-bold">استيراد المعلمين من Excel</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          الأعمدة: الاسم، رقم الهوية، رقم الجوال، البريد الإلكتروني.
        </p>
        <Input
          type="file"
          accept=".xlsx,.xls"
          className="mx-auto mt-4 max-w-sm"
          onChange={onFile}
        />
      </div>
      {preview.length > 0 && (
        <div className="mt-5">
          <DataTable
            headers={["الاسم", "رقم الهوية", "رقم الجوال", "البريد", "التحقق"]}
            rows={preview.map((r) => [
              r.name,
              r.nationalId,
              r.phone,
              r.email,
              r.error ? <Badge variant="destructive">{r.error}</Badge> : <Badge>صحيح</Badge>,
            ])}
          />
          <Button
            className="mt-4"
            onClick={saveImport}
            disabled={busy || preview.some((r) => Boolean(r.error))}
          >
            إنشاء {preview.length} حساب معلم
          </Button>
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>إضافة معلم</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>الاسم</Label>
              <Input
                className="mt-2"
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              />
            </div>
            <div>
              <Label>رقم الهوية</Label>
              <Input
                className="mt-2"
                inputMode="numeric"
                value={form.nationalId}
                onChange={(e) => setForm({ ...form, nationalId: e.target.value })}
              />
            </div>
            <div>
              <Label>رقم الجوال</Label>
              <Input
                className="mt-2"
                inputMode="tel"
                placeholder="05xxxxxxxx"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
            <div>
              <Label>البريد الإلكتروني</Label>
              <Input
                className="mt-2"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              يولّد المدير الرئيسي كلمة مرور نهائية يستطيع المعلم الدخول بها مباشرة.
            </p>
            <Button className="w-full" onClick={save} disabled={busy}>
              {busy ? "جارٍ الحفظ..." : "حفظ"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(credentials)} onOpenChange={(value) => !value && setCredentials(null)}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>بيانات الدخول</DialogTitle>
          </DialogHeader>
          {credentials && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                انسخ البيانات وسلّمها للمعلم بطريقة آمنة. يمكنه الدخول بها مباشرة.
              </p>
              <div className="rounded-md bg-muted p-4 font-mono" dir="ltr">
                <p>{credentials.email}</p>
                <p className="mt-2 font-bold">{credentials.password}</p>
              </div>
              <Button
                className="w-full"
                onClick={() =>
                  navigator.clipboard.writeText(`${credentials.email}\n${credentials.password}`)
                }
              >
                نسخ بيانات الدخول
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {passwordFor && <PasswordDialog target={passwordFor} close={() => setPasswordFor(null)} />}
      {rolesFor && (
        <RolesDialog
          target={rolesFor}
          close={() => setRolesFor(null)}
          onChanged={() => qc.invalidateQueries({ queryKey: ["teacher-list"] })}
        />
      )}
      {assignFor && (
        <AssignDialog
          teacher={assignFor}
          close={() => setAssignFor(null)}
          classList={classList}
          assignments={assignments}
          onChanged={() => qc.invalidateQueries({ queryKey: ["teacher-list"] })}
        />
      )}
      {editFor && (
        <Dialog open onOpenChange={(value) => !value && setEditFor(null)}>
          <DialogContent dir="rtl">
            <DialogHeader>
              <DialogTitle>تعديل بيانات المعلم: {editFor.fullName}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>الاسم</Label>
                <Input
                  className="mt-2"
                  value={editFor.fullName}
                  onChange={(e) => setEditFor({ ...editFor, fullName: e.target.value })}
                />
              </div>
              <div>
                <Label>رقم الهوية</Label>
                <Input
                  className="mt-2"
                  inputMode="numeric"
                  value={editFor.nationalId}
                  onChange={(e) => setEditFor({ ...editFor, nationalId: e.target.value })}
                />
              </div>
              <div>
                <Label>رقم الجوال</Label>
                <Input
                  className="mt-2"
                  inputMode="tel"
                  placeholder="05xxxxxxxx"
                  value={editFor.phone}
                  onChange={(e) => setEditFor({ ...editFor, phone: e.target.value })}
                />
              </div>
              <div>
                <Label>البريد الإلكتروني</Label>
                <Input
                  className="mt-2"
                  type="email"
                  value={editFor.email}
                  onChange={(e) => setEditFor({ ...editFor, email: e.target.value })}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                عند تغيير البريد الإلكتروني يستخدم المعلم البريد الجديد مع كلمة المرور نفسها للدخول.
              </p>
              <Button className="w-full" onClick={saveEdit} disabled={editBusy}>
                {editBusy ? "جارٍ الحفظ..." : "حفظ التعديلات"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </Module>
  );
}

export function StaffView() {
  const qc = useQueryClient();
  const staff = useQuery({ queryKey: ["staff-list"], queryFn: getStaffList });
  const create = useServerFn(createTeacher);
  const remove = useServerFn(deleteTeacher);
  const update = useServerFn(updateTeacher);
  const [editFor, setEditFor] = useState<{
    id: string;
    fullName: string;
    nationalId: string;
    phone: string;
    email: string;
  } | null>(null);
  const [editBusy, setEditBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [credentials, setCredentials] = useState<{ email: string; password: string } | null>(null);
  const [passwordFor, setPasswordFor] = useState<{ id: string; name: string } | null>(null);
  const [rolesFor, setRolesFor] = useState<{
    id: string;
    name: string;
    roles: string[];
    specialty: string | null;
  } | null>(null);
  const [form, setForm] = useState({
    fullName: "",
    nationalId: "",
    phone: "",
    email: "",
    role: "vice_principal" as
      "vice_principal" | "counselor" | "administrative_staff" | "activity_leader",
    specialty: "student_affairs" as
      | "student_affairs"
      | "educational_affairs"
      | "school_affairs"
      | "student_guidance"
      | "activity",
  });
  const specialtyLabels: Record<string, string> = {
    student_affairs: "شؤون الطلاب",
    educational_affairs: "الشؤون التعليمية",
    school_affairs: "الشؤون المدرسية",
    student_guidance: "التوجيه الطلابي",
    activity: "نشاط الطلاب",
  };
  async function save() {
    const cleaned = {
      ...form,
      fullName: form.fullName.trim(),
      email: form.email.trim(),
      nationalId: toWesternDigits(form.nationalId).replace(/\D/g, ""),
      phone: toWesternDigits(form.phone).replace(/\D/g, ""),
    };
    if (!cleaned.fullName) {
      toast.error("أدخل اسم الموجه أو الوكيل");
      return;
    }
    if (!cleaned.email.includes("@")) {
      toast.error("أدخل بريدًا إلكترونيًا صحيحًا");
      return;
    }
    if (!/^\d{10}$/.test(cleaned.nationalId)) {
      toast.error("رقم الهوية يجب أن يكون 10 أرقام");
      return;
    }
    if (!/^05\d{8}$/.test(cleaned.phone)) {
      toast.error("رقم الجوال يجب أن يبدأ بـ 05 ويتكون من 10 أرقام");
      return;
    }
    setBusy(true);
    try {
      const result = await create({ data: { ...cleaned } });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setCredentials({ email: result.email, password: result.temporaryPassword });
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["staff-list"] });
      notifySuccess("تم إنشاء الحساب");
    } catch {
      toast.error("تعذر إنشاء الحساب");
    } finally {
      setBusy(false);
    }
  }
  async function drop(id: string) {
    try {
      await remove({ data: { teacherId: id } });
      qc.invalidateQueries({ queryKey: ["staff-list"] });
      notifySuccess("تم حذف الحساب");
    } catch {
      toast.error("تعذر حذف الحساب");
    }
  }
  async function saveEdit() {
    if (!editFor) return;
    const cleaned = {
      fullName: editFor.fullName.trim(),
      email: editFor.email.trim(),
      nationalId: toWesternDigits(editFor.nationalId).replace(/\D/g, ""),
      phone: toWesternDigits(editFor.phone).replace(/\D/g, ""),
    };
    if (
      cleaned.fullName.length < 2 ||
      !/^\d{10}$/.test(cleaned.nationalId) ||
      !/^05\d{8}$/.test(cleaned.phone) ||
      !cleaned.email.includes("@")
    ) {
      toast.error("تأكد من الاسم ورقم الهوية (10 أرقام) والجوال (05xxxxxxxx) والبريد الإلكتروني");
      return;
    }
    setEditBusy(true);
    try {
      const result = await update({ data: { teacherId: editFor.id, ...cleaned } });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      notifySuccess("تم تحديث بيانات الحساب");
      setEditFor(null);
      qc.invalidateQueries({ queryKey: ["staff-list"] });
      qc.invalidateQueries({ queryKey: ["teacher-list"] });
    } catch {
      toast.error("تعذر تحديث بيانات الحساب");
    } finally {
      setEditBusy(false);
    }
  }
  return (
    <Module
      title="الوكلاء والموجهون والإداريون"
      subtitle="إدارة حسابات الوكلاء والموجهين الطلابيين والإداريين ورائدي النشاط"
      actions={
        <Button onClick={() => setOpen(true)}>
          <Plus /> إضافة حساب
        </Button>
      }
    >
      <DataTable
        hideUnderXl={["البريد", "الجوال"]}
        headers={["الاسم", "الدور", "التخصص", "البريد", "الجوال", "إجراءات"]}
        rows={(staff.data ?? []).map((item) => [
          item.full_name,
          item.roles.map((r) => roleLabels[r] ?? r).join("، "),
          specialtyLabels[item.staff_specialty ?? ""] ?? "—",
          item.email,
          item.phone ?? "—",
          <div key="d" className="flex gap-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setRolesFor({
                  id: item.id,
                  name: item.full_name,
                  roles: item.roles,
                  specialty: item.staff_specialty,
                })
              }
            >
              التكليفات
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setPasswordFor({ id: item.id, name: item.full_name })}
            >
              كلمة المرور
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label="تعديل"
              onClick={() =>
                setEditFor({
                  id: item.id,
                  fullName: item.full_name,
                  nationalId: item.national_id ?? "",
                  phone: item.phone ?? "",
                  email: item.email ?? "",
                })
              }
            >
              <Pencil className="size-4" />
            </Button>
            <Button size="icon" variant="ghost" aria-label="حذف" onClick={() => drop(item.id)}>
              <Trash2 className="size-4 text-destructive" />
            </Button>
          </div>,
        ])}
      />
      {editFor && (
        <Dialog open onOpenChange={(v) => !v && setEditFor(null)}>
          <DialogContent dir="rtl">
            <DialogHeader>
              <DialogTitle>تعديل بيانات الحساب: {editFor.fullName}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>الاسم</Label>
                <Input
                  className="mt-2"
                  value={editFor.fullName}
                  onChange={(e) => setEditFor({ ...editFor, fullName: e.target.value })}
                />
              </div>
              <div>
                <Label>رقم الهوية</Label>
                <Input
                  className="mt-2"
                  inputMode="numeric"
                  value={editFor.nationalId}
                  onChange={(e) => setEditFor({ ...editFor, nationalId: e.target.value })}
                />
              </div>
              <div>
                <Label>رقم الجوال</Label>
                <Input
                  className="mt-2"
                  inputMode="tel"
                  placeholder="05xxxxxxxx"
                  value={editFor.phone}
                  onChange={(e) => setEditFor({ ...editFor, phone: e.target.value })}
                />
              </div>
              <div>
                <Label>البريد الإلكتروني</Label>
                <Input
                  className="mt-2"
                  type="email"
                  value={editFor.email}
                  onChange={(e) => setEditFor({ ...editFor, email: e.target.value })}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                عند تغيير البريد الإلكتروني يدخل صاحب الحساب بالبريد الجديد مع كلمة المرور نفسها.
                لتغيير الدور استخدم زر «التكليفات».
              </p>
              <Button className="w-full" onClick={saveEdit} disabled={editBusy}>
                {editBusy ? "جارٍ الحفظ..." : "حفظ التعديلات"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
      {passwordFor && <PasswordDialog target={passwordFor} close={() => setPasswordFor(null)} />}
      {rolesFor && (
        <RolesDialog
          target={rolesFor}
          close={() => setRolesFor(null)}
          onChanged={() => qc.invalidateQueries({ queryKey: ["staff-list"] })}
        />
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>إضافة حساب</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>الدور</Label>
              <Select
                value={form.role}
                onValueChange={(v) =>
                  setForm({
                    ...form,
                    role: v as typeof form.role,
                    specialty:
                      v === "counselor"
                        ? "student_guidance"
                        : v === "activity_leader"
                          ? "activity"
                          : "student_affairs",
                  })
                }
              >
                <SelectTrigger className="mt-2">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="vice_principal">وكيل مدرسة</SelectItem>
                  <SelectItem value="counselor">موجه طلابي</SelectItem>
                  <SelectItem value="activity_leader">رائد نشاط</SelectItem>
                  <SelectItem value="administrative_staff">إداري</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>التخصص</Label>
              <Select
                value={form.specialty}
                onValueChange={(v) => setForm({ ...form, specialty: v as typeof form.specialty })}
              >
                <SelectTrigger className="mt-2">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(form.role === "counselor"
                    ? ["student_guidance"]
                    : form.role === "activity_leader"
                      ? ["activity"]
                      : ["student_affairs", "educational_affairs", "school_affairs"]
                  ).map((v) => (
                    <SelectItem key={v} value={v}>
                      {specialtyLabels[v]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>الاسم</Label>
              <Input
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              />
            </div>
            <div>
              <Label>رقم الهوية</Label>
              <Input
                value={form.nationalId}
                onChange={(e) => setForm({ ...form, nationalId: e.target.value })}
              />
            </div>
            <div>
              <Label>الجوال</Label>
              <Input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
            <div>
              <Label>البريد الإلكتروني</Label>
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <Button className="w-full" disabled={busy} onClick={save}>
              إنشاء الحساب
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(credentials)} onOpenChange={(v) => !v && setCredentials(null)}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>بيانات الدخول المباشر</DialogTitle>
          </DialogHeader>
          {credentials && (
            <div className="rounded-md bg-muted p-4 font-mono" dir="ltr">
              {credentials.email}
              <br />
              <b>{credentials.password}</b>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Module>
  );
}

/** إسناد احترافي: اختيار المادة أولًا ثم فصولها، مع السماح بعدة مواد لكل معلم */
function AssignDialog({
  teacher,
  close,
  classList,
  assignments,
  onChanged,
}: {
  teacher: { id: string; name: string };
  close: () => void;
  classList: Awaited<ReturnType<typeof getClassList>>;
  assignments: Awaited<ReturnType<typeof getTeacherList>>["assignments"];
  onChanged: () => void;
}) {
  const qc = useQueryClient();
  const context = useQuery({ queryKey: ["school-context"], queryFn: getSchoolContext });
  const subjects = useQuery({ queryKey: ["subjects"], queryFn: getSubjects });
  const [groups, setGroups] = useState<
    { subjectId: string; classes: { classId: string; isHomeroom: boolean }[] }[]
  >(() => {
    const mine = assignments.filter((a) => a.staff_id === teacher.id);
    const map = new Map<string, { classId: string; isHomeroom: boolean }[]>();
    for (const a of mine) {
      const key = a.subject_id ?? "";
      map.set(key, [...(map.get(key) ?? []), { classId: a.class_id, isHomeroom: a.is_homeroom }]);
    }
    return [...map.entries()].map(([subjectId, classes]) => ({ subjectId, classes }));
  });
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);

  const subjectList = subjects.data ?? [];
  const usedSubjects = groups.map((g) => g.subjectId).filter(Boolean);
  const update = (index: number, patch: Partial<(typeof groups)[number]>) =>
    setGroups((prev) => prev.map((g, i) => (i === index ? { ...g, ...patch } : g)));
  const toggleClass = (index: number, classId: string) =>
    setGroups((prev) =>
      prev.map((g, i) => {
        if (i !== index) return g;
        return g.classes.some((c) => c.classId === classId)
          ? { ...g, classes: g.classes.filter((c) => c.classId !== classId) }
          : { ...g, classes: [...g.classes, { classId, isHomeroom: false }] };
      }),
    );
  const setHomeroom = (index: number, classId: string, value: boolean) =>
    setGroups((prev) =>
      prev.map((g, i) =>
        i === index
          ? {
              ...g,
              classes: g.classes.map((c) =>
                c.classId === classId ? { ...c, isHomeroom: value } : c,
              ),
            }
          : g,
      ),
    );

  async function addSubject() {
    const schoolId = context.data?.school?.id;
    if (!newName.trim() || !schoolId) {
      toast.error("اكتب اسم المادة");
      return;
    }
    try {
      const created = await createSubject(schoolId, newName);
      setNewName("");
      qc.invalidateQueries({ queryKey: ["subjects"] });
      setGroups((prev) => [...prev, { subjectId: created.id, classes: [] }]);
      notifySuccess("تمت إضافة المادة");
    } catch {
      toast.error("تعذر إضافة المادة، قد تكون موجودة مسبقًا");
    }
  }

  async function approve() {
    if (groups.some((g) => !g.subjectId)) {
      toast.error("اختر المادة لكل مجموعة قبل الاعتماد");
      return;
    }
    if (groups.some((g) => g.classes.length === 0)) {
      toast.error("اختر فصلًا واحدًا على الأقل لكل مادة");
      return;
    }
    setBusy(true);
    try {
      await setTeacherSubjectClasses(teacher.id, groups);
      notifySuccess("تم اعتماد إسناد المواد والفصول");
      onChanged();
      close();
    } catch {
      toast.error("تعذر اعتماد الإسناد");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={close}>
      <DialogContent dir="rtl" className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>إسناد المواد والفصول: {teacher.name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">
            اختر المادة أولًا ثم أشّر على فصولها، ويمكنك إضافة أكثر من مادة بفصول مختلفة.
          </p>
          {groups.length === 0 && (
            <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
              لم تُسند أي مادة بعد.
            </div>
          )}
          {groups.map((group, index) => (
            <div key={index} className="space-y-3 rounded-lg border p-3">
              <div className="flex items-center gap-2">
                <Select
                  value={group.subjectId}
                  onValueChange={(v) => update(index, { subjectId: v })}
                >
                  <SelectTrigger className="flex-1">
                    <SelectValue placeholder="اختر المادة" />
                  </SelectTrigger>
                  <SelectContent>
                    {subjectList
                      .filter((s) => s.id === group.subjectId || !usedSubjects.includes(s.id))
                      .map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="حذف المادة"
                  onClick={() => setGroups((prev) => prev.filter((_, i) => i !== index))}
                >
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    update(index, {
                      classes: classList.map((c) => ({
                        classId: c.id,
                        isHomeroom:
                          group.classes.find((x) => x.classId === c.id)?.isHomeroom ?? false,
                      })),
                    })
                  }
                >
                  تحديد كل الفصول
                </Button>
                <Button size="sm" variant="outline" onClick={() => update(index, { classes: [] })}>
                  إلغاء التحديد
                </Button>
                <Badge variant="secondary">المحدد: {group.classes.length}</Badge>
              </div>
              <div className="max-h-56 space-y-2 overflow-y-auto pl-1">
                {classList.map((c) => {
                  const checked = group.classes.some((x) => x.classId === c.id);
                  return (
                    <div
                      key={c.id}
                      className={`flex items-center justify-between gap-3 rounded-md border p-2.5 ${checked ? "border-primary bg-primary/5" : ""}`}
                    >
                      <label className="flex flex-1 cursor-pointer items-center gap-3 text-sm font-medium">
                        <input
                          type="checkbox"
                          className="size-4"
                          checked={checked}
                          onChange={() => toggleClass(index, c.id)}
                        />
                        {c.name}
                      </label>
                      {checked && (
                        <label className="flex items-center gap-2 text-xs text-muted-foreground">
                          <input
                            type="checkbox"
                            className="size-3.5"
                            checked={
                              group.classes.find((x) => x.classId === c.id)?.isHomeroom ?? false
                            }
                            onChange={(e) => setHomeroom(index, c.id, e.target.checked)}
                          />{" "}
                          رائد الفصل
                        </label>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
          <Button
            variant="outline"
            className="w-full"
            onClick={() => setGroups((prev) => [...prev, { subjectId: "", classes: [] }])}
          >
            <Plus className="size-4" /> إضافة مادة أخرى
          </Button>
          <div>
            <Label>إضافة مادة غير موجودة في القائمة</Label>
            <div className="mt-2 flex gap-2">
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="اسم المادة"
              />
              <Button variant="outline" onClick={addSubject}>
                <Plus className="size-4" /> إضافة
              </Button>
            </div>
          </div>
          <Button className="w-full" onClick={approve} disabled={busy}>
            {busy ? "جارٍ الاعتماد..." : "اعتماد الإسناد"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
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
  const grouped = useMemo(
    () =>
      grades.map((g) => ({
        grade: g,
        items: (classes.data ?? []).filter((c) => c.grade_id === g.id),
      })),
    [grades, classes.data],
  );

  function openNew() {
    setEditId(null);
    setForm({ gradeId: grades[0]?.id ?? "", name: "", room: "" });
    setOpen(true);
  }
  async function save() {
    const schoolId = context.data?.school?.id;
    const yearId = context.data?.academicYearId;
    if (!form.name.trim()) {
      toast.error("أدخل اسم الفصل");
      return;
    }
    try {
      if (editId) await updateClassRow(editId, { name: form.name, room: form.room });
      else {
        if (!schoolId || !yearId || !form.gradeId) {
          toast.error("تعذر تحديد الصف أو العام الدراسي");
          return;
        }
        await createClassRow({
          schoolId,
          academicYearId: yearId,
          gradeId: form.gradeId,
          name: form.name,
          room: form.room,
        });
      }
      notifySuccess("تم حفظ الفصل");
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["class-list"] });
    } catch {
      toast.error("تعذر حفظ الفصل");
    }
  }
  async function remove(id: string) {
    try {
      await deleteClassRow(id);
      notifySuccess("تم حذف الفصل");
      qc.invalidateQueries({ queryKey: ["class-list"] });
    } catch {
      toast.error("تعذر الحذف، تأكد من عدم وجود طلاب في الفصل");
    }
  }

  if (classes.isLoading || context.isLoading) return <Loading />;
  return (
    <Module
      title="الفصول"
      subtitle="فصول المراحل الابتدائية والمتوسطة والثانوية"
      actions={
        <Button onClick={openNew}>
          <Plus /> إضافة فصل
        </Button>
      }
    >
      <div className="space-y-6">
        {grouped.map(({ grade, items }) => (
          <section key={grade.id}>
            <h3 className="mb-3 font-bold">
              {grade.school_stages?.name ? `${grade.school_stages.name} · ` : ""}
              {grade.name}
            </h3>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((c) => {
                const classTeachers = (teachers.data?.assignments ?? [])
                  .filter((a) => a.class_id === c.id)
                  .map((a) => {
                    const teacher = (teachers.data?.teachers ?? []).find(
                      (t) => t.id === a.staff_id,
                    );
                    const subjects = (teachers.data?.subjectLinks ?? [])
                      .filter((s) => s.staff_id === a.staff_id)
                      .map((s) => s.subjects?.name)
                      .filter(Boolean)
                      .join("، ");
                    return {
                      id: a.id,
                      name: teacher?.full_name ?? "معلم",
                      subjects,
                      isHomeroom: a.is_homeroom,
                    };
                  });
                return (
                  <div key={c.id} className="rounded-lg border p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">{c.name}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {c.room ? `قاعة ${c.room} · ` : ""}
                          {(students.data ?? []).filter((s) => s.class_id === c.id).length} طالب ·{" "}
                          {classTeachers.length} معلم
                        </p>
                      </div>
                      <div className="flex gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label="تعديل"
                          onClick={() => {
                            setEditId(c.id);
                            setForm({ gradeId: c.grade_id, name: c.name, room: c.room ?? "" });
                            setOpen(true);
                          }}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label="حذف"
                          onClick={() => remove(c.id)}
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                    {classTeachers.length > 0 && (
                      <div className="mt-3 space-y-1 border-t pt-3">
                        <p className="text-xs font-semibold text-muted-foreground">
                          المعلمون والمواد المسندة
                        </p>
                        {classTeachers.map((t) => (
                          <p key={t.id} className="text-xs">
                            <span className="font-medium">{t.name}</span>
                            {t.isHomeroom ? " · رائد الفصل" : ""}
                            <span className="text-muted-foreground">
                              {" "}
                              — {t.subjects || "لم تُسند مادة"}
                            </span>
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
              {items.length === 0 && (
                <p className="text-sm text-muted-foreground">لا توجد فصول لهذا الصف.</p>
              )}
            </div>
          </section>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>{editId ? "تعديل فصل" : "إضافة فصل"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {!editId && (
              <div>
                <Label>الصف</Label>
                <Select
                  value={form.gradeId}
                  onValueChange={(v) => setForm({ ...form, gradeId: v })}
                >
                  <SelectTrigger className="mt-2">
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
            )}
            <div>
              <Label>اسم الفصل</Label>
              <Input
                className="mt-2"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="مثال: الصف الأول / أ"
              />
            </div>
            <div>
              <Label>القاعة (اختياري)</Label>
              <Input
                className="mt-2"
                value={form.room}
                onChange={(e) => setForm({ ...form, room: e.target.value })}
              />
            </div>
            <Button className="w-full" onClick={save}>
              حفظ
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Module>
  );
}

export function ClassesSummaryIcon() {
  return <Users className="size-4" />;
}

function isStrongPassword(value: string) {
  return (
    value.length >= 8 &&
    /[A-Z]/.test(value) &&
    /[a-z]/.test(value) &&
    /\d/.test(value) &&
    /[^A-Za-z0-9]/.test(value)
  );
}

function PasswordDialog({
  target,
  close,
}: {
  target: { id: string; name: string };
  close: () => void;
}) {
  const apply = useServerFn(setStaffPassword);
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const strong = isStrongPassword(custom);
  async function run(useCustom: boolean) {
    if (useCustom && !strong) {
      toast.error(
        "كلمة المرور ضعيفة: يجب أن تتضمن 8 أحرف على الأقل، حرف كبير، حرف صغير، رقم، ورمز",
      );
      return;
    }
    setBusy(true);
    const payload = { staffId: target.id, ...(useCustom ? { password: custom } : {}) };
    try {
      let response;
      try {
        response = await apply({ data: payload });
      } catch (first: unknown) {
        const firstMessage = first instanceof Error ? first.message : String(first ?? "");
        if (!firstMessage.includes("Unauthorized")) throw first;
        const { data, error } = await supabase.auth.refreshSession();
        if (error || !data.session)
          throw new Error("انتهت صلاحية الجلسة، يرجى تسجيل الخروج ثم الدخول مرة أخرى");
        response = await apply({ data: payload });
      }
      if (!response.ok) {
        toast.error(response.error);
        return;
      }
      setResult(response.password);
      notifySuccess("تم تعيين كلمة المرور");
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e ?? "");
      toast.error(
        message.includes("Unauthorized")
          ? "انتهت صلاحية الجلسة، يرجى تسجيل الخروج ثم الدخول مرة أخرى"
          : message || "تعذر تعيين كلمة المرور",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={(v) => !v && close()}>
      <DialogContent dir="rtl">
        <DialogHeader>
          <DialogTitle>كلمة مرور: {target.name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>كلمة مرور مخصصة</Label>
            <Input
              className="mt-2"
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              placeholder="مثال: Sultan@2026"
            />
            <p className="mt-1 text-xs text-muted-foreground">
              8 أحرف على الأقل، حرف كبير، حرف صغير، رقم، ورمز خاص.
            </p>
          </div>
          <div className="flex gap-2">
            <Button disabled={busy || (custom.length > 0 && !strong)} onClick={() => run(true)}>
              تعيين كلمة المرور
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => run(false)}>
              توليد كلمة مرور
            </Button>
          </div>
          {result && (
            <div className="rounded-md bg-muted p-4 font-mono break-all" dir="ltr">
              {result}
            </div>
          )}
          {result && (
            <p className="text-xs text-muted-foreground">
              انسخها وسلّمها لصاحب الحساب بطريقة آمنة؛ يستطيع الدخول بها مباشرة.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

const assignableRoles: {
  value: "teacher" | "vice_principal" | "counselor" | "administrative_staff" | "activity_leader";
  label: string;
}[] = [
  { value: "teacher", label: "معلم" },
  { value: "vice_principal", label: "وكيل مدرسة" },
  { value: "counselor", label: "موجه طلابي" },
  { value: "administrative_staff", label: "إداري" },
  { value: "activity_leader", label: "رائد نشاط" },
];
const specialtyOptions: {
  value:
    "student_affairs" | "educational_affairs" | "school_affairs" | "student_guidance" | "activity";
  label: string;
}[] = [
  { value: "student_affairs", label: "شؤون الطلاب" },
  { value: "educational_affairs", label: "الشؤون التعليمية" },
  { value: "school_affairs", label: "الشؤون المدرسية" },
  { value: "student_guidance", label: "التوجيه الطلابي" },
  { value: "activity", label: "نشاط الطلاب" },
];

export function RolesDialog({
  target,
  close,
  onChanged,
}: {
  target: { id: string; name: string; roles: string[]; specialty: string | null };
  close: () => void;
  onChanged: () => void;
}) {
  const apply = useServerFn(setStaffRoles);
  const [roles, setRoles] = useState<string[]>(
    target.roles.filter((r) => assignableRoles.some((a) => a.value === r)),
  );
  const [specialty, setSpecialty] = useState<string>(target.specialty ?? "none");
  const [busy, setBusy] = useState(false);
  function toggle(value: string) {
    setRoles((prev) => (prev.includes(value) ? prev.filter((r) => r !== value) : [...prev, value]));
  }
  async function save() {
    if (!roles.length) {
      toast.error("اختر تكليفًا واحدًا على الأقل");
      return;
    }
    setBusy(true);
    try {
      const response = await apply({
        data: {
          staffId: target.id,
          roles: roles as (
            "teacher" | "vice_principal" | "counselor" | "administrative_staff" | "activity_leader"
          )[],
          specialty:
            specialty === "none"
              ? null
              : (specialty as
                  | "student_affairs"
                  | "educational_affairs"
                  | "school_affairs"
                  | "student_guidance"
                  | "activity"),
        },
      });
      if (!response.ok) {
        toast.error(response.error);
        return;
      }
      notifySuccess("تم حفظ التكليفات، تظهر الصلاحيات عند دخول صاحب الحساب");
      onChanged();
      close();
    } catch {
      toast.error("تعذر حفظ التكليفات");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={(v) => !v && close()}>
      <DialogContent dir="rtl">
        <DialogHeader>
          <DialogTitle>تكليفات: {target.name}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            يمكن الجمع بين أكثر من تكليف، مثل معلم ووكيل شؤون طلاب، وتفتح له كل الخصائص عند الدخول.
          </p>
          <div className="space-y-2">
            {assignableRoles.map((item) => (
              <label
                key={item.value}
                className="flex items-center gap-3 rounded-md border p-3 text-sm"
              >
                <Checkbox
                  checked={roles.includes(item.value)}
                  onCheckedChange={() => toggle(item.value)}
                />
                {item.label}
              </label>
            ))}
          </div>
          <div>
            <Label>التخصص</Label>
            <Select value={specialty} onValueChange={setSpecialty}>
              <SelectTrigger className="mt-2">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">بدون تخصص</SelectItem>
                {specialtyOptions.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button className="w-full" disabled={busy} onClick={save}>
            {busy ? "جارٍ الحفظ..." : "حفظ التكليفات"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
