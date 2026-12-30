import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Copy,
  FileDown,
  Pencil,
  Plus,
  Printer,
  Save,
  Trash2,
  Users,
  X,
  Combine,
  Split,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTable, Loading, Module } from "@/components/shared-ui";
import { confirmAction } from "@/components/ui/confirm-dialog";
import { supabase } from "@/integrations/supabase/client";
import { getClassList, getStudentList } from "@/lib/people-data";
import { gradeOrderOf } from "@/lib/school-data";
import { fitPdfCellText, loadArabicFont } from "@/lib/official-pdf";
import { loadLetterheadForReports } from "@/lib/letterhead";
import { notifyError, notifySuccess } from "@/lib/action-feedback";
import { fitFollowUpPrint } from "@/lib/follow-up-print";

type Group = { label: string; span: number };
type Layout = { columns: string[]; groups: Group[]; rows: string[][] };
type RecordRow = {
  id: string;
  title: string;
  grade_id: string | null;
  class_id: string | null;
  subject_id: string | null;
  layout: Layout;
  created_at: string;
  updated_at: string;
};

const emptyLayout = (n = 4): Layout => ({
  columns: Array.from({ length: n }, (_, i) => (i === 0 ? "اسم الطالب" : `عمود ${i + 1}`)),
  groups: [],
  rows: [],
});

/** يحوّل المجموعات إلى خلايا للصف العلوي تغطي كل الأعمدة (الخلايا غير المدمجة فارغة). */
function topCells(layout: Layout) {
  const cells: { label: string; span: number; group: number | null }[] = [];
  let used = 0;
  layout.groups.forEach((g, i) => {
    const span = Math.max(1, Math.min(g.span, layout.columns.length - used));
    if (span <= 0 || used >= layout.columns.length) return;
    cells.push({ label: g.label, span, group: i });
    used += span;
  });
  for (; used < layout.columns.length; used++) cells.push({ label: "", span: 1, group: null });
  return cells;
}

async function listRecords() {
  const { data, error } = await supabase
    .from("follow_up_records")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as RecordRow[];
}

export function FollowUpRecordsView({ userId, schoolId }: { userId?: string; schoolId?: string }) {
  const qc = useQueryClient();
  const records = useQuery({ queryKey: ["follow-up-records"], queryFn: listRecords });
  const classes = useQuery({ queryKey: ["class-list"], queryFn: getClassList });
  const students = useQuery({ queryKey: ["student-list"], queryFn: getStudentList });
  const subjects = useQuery({
    queryKey: ["subjects-active"],
    queryFn: async () => {
      const { data } = await supabase
        .from("subjects")
        .select("id,name")
        .eq("is_active", true)
        .order("name");
      return data ?? [];
    },
  });
  const [editing, setEditing] = useState<{ id: string | null } | null>(null);

  const [gradeId, setGradeId] = useState("");
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [title, setTitle] = useState("");
  const [layout, setLayout] = useState<Layout>(emptyLayout());
  const [saving, setSaving] = useState(false);
  const [newGroup, setNewGroup] = useState({ label: "", span: 2 });

  const classList = classes.data ?? [];
  const grades = useMemo(() => {
    const m = new Map<string, string>();
    classList.forEach((c) => {
      if (c.grade_id) m.set(c.grade_id, (c.grades as { name?: string } | null)?.name ?? "—");
    });
    return [...m.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => gradeOrderOf(a.name) - gradeOrderOf(b.name));
  }, [classList]);
  const gradeClasses = classList.filter((c) => !gradeId || c.grade_id === gradeId);
  const nameOf = {
    grade: (id: string | null) => grades.find((g) => g.id === id)?.name ?? "—",
    cls: (id: string | null) => classList.find((c) => c.id === id)?.name ?? "—",
    subj: (id: string | null) => subjects.data?.find((s) => s.id === id)?.name ?? "—",
  };

  function open(rec: RecordRow | null, copy = false) {
    setGradeId(rec?.grade_id ?? "");
    setClassId(rec?.class_id ?? "");
    setSubjectId(rec?.subject_id ?? "");
    setTitle(rec ? (copy ? `${rec.title} (نسخة)` : rec.title) : "");
    setLayout(rec ? structuredClone({ ...emptyLayout(), ...rec.layout }) : emptyLayout());
    setEditing({ id: rec && !copy ? rec.id : null });
  }

  const setColCount = (n: number) => {
    const count = Math.max(1, Math.min(40, n || 1));
    setLayout((l) => ({
      ...l,
      columns: Array.from({ length: count }, (_, i) => l.columns[i] ?? `عمود ${i + 1}`),
      rows: l.rows.map((r) => Array.from({ length: count }, (_, i) => r[i] ?? "")),
    }));
  };
  const updCol = (i: number, v: string) =>
    setLayout((l) => ({ ...l, columns: l.columns.map((c, j) => (j === i ? v : c)) }));
  const insertCol = (i: number) =>
    setLayout((l) => ({
      ...l,
      columns: [...l.columns.slice(0, i + 1), "عمود جديد", ...l.columns.slice(i + 1)],
      rows: l.rows.map((r) => [...r.slice(0, i + 1), "", ...r.slice(i + 1)]),
    }));
  const removeCol = (i: number) =>
    setLayout((l) =>
      l.columns.length <= 1
        ? l
        : {
            ...l,
            columns: l.columns.filter((_, j) => j !== i),
            rows: l.rows.map((r) => r.filter((_, j) => j !== i)),
          },
    );
  const addRows = (n: number) =>
    setLayout((l) => ({
      ...l,
      rows: [...l.rows, ...Array.from({ length: n }, () => l.columns.map(() => ""))],
    }));
  const setCell = (r: number, c: number, v: string) =>
    setLayout((l) => ({
      ...l,
      rows: l.rows.map((row, i) => (i === r ? row.map((x, j) => (j === c ? v : x)) : row)),
    }));
  const removeRow = (r: number) =>
    setLayout((l) => ({ ...l, rows: l.rows.filter((_, i) => i !== r) }));
  const covered = layout.groups.reduce((s, g) => s + g.span, 0);
  const addGroup = () => {
    const free = layout.columns.length - covered;
    if (free <= 0) return notifyError("كل الأعمدة مغطاة بعناوين رئيسية");
    setLayout((l) => ({
      ...l,
      groups: [
        ...l.groups,
        {
          label: newGroup.label.trim() || "عنوان رئيسي",
          span: Math.max(1, Math.min(newGroup.span, free)),
        },
      ],
    }));
    setNewGroup({ label: "", span: 2 });
  };
  const updGroup = (i: number, g: Partial<Group>) =>
    setLayout((l) => ({ ...l, groups: l.groups.map((x, j) => (j === i ? { ...x, ...g } : x)) }));
  const splitGroup = (i: number) =>
    setLayout((l) => ({
      ...l,
      groups: l.groups.flatMap((g, j) =>
        j === i ? Array.from({ length: g.span }, () => ({ label: g.label, span: 1 })) : [g],
      ),
    }));
  const mergeNext = (i: number) =>
    setLayout((l) => {
      const n = l.groups[i + 1];
      if (!n) return l;
      return {
        ...l,
        groups: l.groups.flatMap((g, j) =>
          j === i ? [{ ...g, span: g.span + n.span }] : j === i + 1 ? [] : [g],
        ),
      };
    });

  function importStudents() {
    if (!classId) return notifyError("اختر الفصل أولًا");
    const list = (students.data ?? []).filter(
      (s) => s.class_id === classId && (!s.status || s.status === "active"),
    );
    if (!list.length) return notifyError("لا يوجد طلاب في هذا الفصل");
    setLayout((l) => ({
      ...l,
      rows: [
        ...l.rows.filter((r) => r.some((x) => x.trim())),
        ...list.map((s) => l.columns.map((_, i) => (i === 0 ? s.full_name : ""))),
      ],
    }));
    notifySuccess(`تم استدعاء ${list.length} طالبًا في العمود الأول`);
  }

  async function save() {
    if (!title.trim()) return notifyError("اكتب عنوان السجل");
    if (!userId || !schoolId) return notifyError("تعذر تحديد المستخدم");
    setSaving(true);
    const payload = {
      title: title.trim(),
      grade_id: gradeId || null,
      class_id: classId || null,
      subject_id: subjectId || null,
      layout: layout as unknown as never,
      updated_at: new Date().toISOString(),
    };
    const res = editing?.id
      ? await supabase
          .from("follow_up_records")
          .update(payload)
          .eq("id", editing.id)
          .select("id")
          .single()
      : await supabase
          .from("follow_up_records")
          .insert({ ...payload, created_by: userId, school_id: schoolId })
          .select("id")
          .single();
    setSaving(false);
    if (res.error) return notifyError("تعذر حفظ السجل");
    setEditing({ id: res.data.id });
    notifySuccess("تم حفظ السجل");
    void qc.invalidateQueries({ queryKey: ["follow-up-records"] });
  }

  async function remove(rec: RecordRow) {
    if (
      !(await confirmAction({
        title: "حذف السجل",
        description: `سيتم حذف «${rec.title}» نهائيًا. هل أنت متأكد؟`,
        confirmLabel: "حذف",
        destructive: true,
      }))
    )
      return;
    const { error } = await supabase.from("follow_up_records").delete().eq("id", rec.id);
    if (error) return notifyError("تعذر حذف السجل");
    notifySuccess("تم حذف السجل");
    void qc.invalidateQueries({ queryKey: ["follow-up-records"] });
  }

  const meta = () => ({
    title,
    grade: nameOf.grade(gradeId || null),
    cls: nameOf.cls(classId || null),
    subj: nameOf.subj(subjectId || null),
  });

  async function exportPdf(mode: "download" | "preview" | "print") {
    try {
      const { jsPDF } = await import("jspdf");
      const autoTable = (await import("jspdf-autotable")).default;
      const lh = await loadLetterheadForReports();
      const total = layout.columns.length + 1;
      const m = meta();
      const header = (doc: InstanceType<typeof jsPDF>) => {
        const w = doc.internal.pageSize.getWidth();
        doc.setFont("Tajawal");
        doc.setTextColor(25, 43, 63);
        doc.setFontSize(9);
        // الكليشة الموحدة: شعار الوزارة في المنتصف، خط طولي فيروزي، ثم الأسطر الأربعة.
        const groupWidth = 142;
        const groupLeft = (w - groupWidth) / 2;
        const lw = lh.logoData ? Math.min(18 * (lh.logoData.ratio || 1), 30) : 0;
        const logoX = groupLeft + groupWidth - lw;
        if (lh.logoData) {
          try {
            doc.addImage(lh.logoData.data, lh.logoData.format, logoX, 6, lw, 18);
          } catch {
            /* ignore */
          }
        }
        const dividerX = logoX - 4;
        doc.setDrawColor(20, 155, 151);
        doc.setLineWidth(0.8);
        doc.line(dividerX, 5, dividerX, 27);
        const lines = [
          "المملكة العربية السعودية",
          "وزارة التعليم",
          lh.educationDirectorate,
          lh.schoolName,
        ];
        lines.forEach((line, i) => {
          doc.setFont("Tajawal", i === lines.length - 1 ? "bold" : "normal");
          doc.text(line, dividerX - 4, 10 + i * 5.5, { align: "right" });
        });
        doc.setFont("Tajawal", "normal");
        const y = 24;
        if (lh.academicYear)
          doc.text(`العام الدراسي: ${lh.academicYear}`, 12, y - 8, { align: "left" });
        doc.text(
          `تاريخ الإصدار: ${new Intl.DateTimeFormat("ar-SA", { dateStyle: "long" }).format(new Date())}`,
          12,
          y - 2,
          { align: "left" },
        );
        doc.setDrawColor(210, 218, 228);
        doc.setLineWidth(0.3);
        doc.line(12, y + 9, w - 12, y + 9);
        doc.setFontSize(14);
        doc.text(m.title || "سجل متابعة", w / 2, y + 16, { align: "center" });
        doc.setFontSize(10);
        doc.text(`الصف: ${m.grade}   —   الفصل: ${m.cls}   —   المادة: ${m.subj}`, w / 2, y + 23, {
          align: "center",
        });
      };
      const top = 56;
      const rev = <T,>(a: T[]) => [...a].reverse();
      const head: { content: string; colSpan?: number; rowSpan?: number }[][] = [];
      head.push(
        rev([
          { content: "م" },
          ...topCells(layout).map((c) => ({ content: c.label, colSpan: c.span })),
        ]),
      );
      const body = (layout.rows.length ? layout.rows : [layout.columns.map(() => "")]).map((r, i) =>
        rev([String(i + 1), ...r]),
      );
      const fs = total > 14 ? 6 : total > 10 ? 7 : total > 6 ? 8 : 9;
      const doc = await fitFollowUpPrint(
        async () => {
          const document = new jsPDF({
            orientation: total > 6 ? "landscape" : "portrait",
            unit: "mm",
            format: "a4",
          });
          await loadArabicFont(document);
          return document;
        },
        (document, scale) =>
          autoTable(document, {
            head,
            body,
            startY: top,
            margin: { top, right: 10, left: 10, bottom: 16 },
            showHead: "everyPage",
            rowPageBreak: "avoid",
            styles: {
              font: "Tajawal",
              fontSize: fs * scale,
              halign: "center",
              valign: "middle",
              cellPadding: 0.8 * scale,
              lineColor: [150, 165, 185],
              lineWidth: 0.2,
              minCellHeight: 6 * scale,
              overflow: "linebreak",
            },
            headStyles: {
              font: "Tajawal",
              fillColor: [30, 64, 124],
              textColor: 255,
              halign: "center",
            },
            alternateRowStyles: { fillColor: [244, 247, 252] },
            columnStyles: {
              [total - 1]: { cellWidth: 9 },
              [total - 2]: { cellWidth: total > 6 ? 55 : 60 },
            },
            didParseCell: (data) => {
              if (data.section === "body" && data.column.index === total - 2) {
                const name = data.cell.text.join(" ").replace(/\s+/g, " ").trim();
                document.setFont("Tajawal", "normal");
                document.setFontSize(12 * scale);
                const availableWidth = (total > 6 ? 55 : 60) - 1.6 * scale - 1;
                const textWidth = document.getTextWidth(name);
                data.cell.text = [name];
                data.cell.styles.fontSize =
                  12 * scale * Math.min(1, availableWidth / Math.max(textWidth, 0.01));
                data.cell.styles.halign = "right";
                data.cell.styles.overflow = "visible";
              }
            },
            willDrawCell: fitPdfCellText,
            didDrawPage: () => header(document),
          }),
      );
      const w = doc.internal.pageSize.getWidth();
      const h = doc.internal.pageSize.getHeight();
      const pages = doc.getNumberOfPages();
      for (let p = 1; p <= pages; p++) {
        doc.setPage(p);
        doc.setFont("Tajawal", "normal");
        doc.setTextColor(20, 20, 20);
        doc.setFontSize(9);
        doc.text(`صفحة ${p} من ${pages}`, w / 2, h - 7, { align: "center" });
        if (p === pages) {
          doc.setFontSize(10);
          doc.text("وكيل الشؤون التعليمية", w - 35, h - 22, { align: "center" });
          doc.text(lh.vicePrincipalName || "..............................", w - 35, h - 15, {
            align: "center",
          });
          doc.text("مدير المدرسة", 35, h - 22, { align: "center" });
          doc.text(lh.principalName || "..............................", 35, h - 15, {
            align: "center",
          });
        }
      }
      if (mode === "download") {
        doc.save(`${m.title || "سجل متابعة"}.pdf`);
        return;
      }
      if (mode === "print") doc.autoPrint();
      window.open(doc.output("bloburl") as unknown as string, "_blank", "noopener");
    } catch (error) {
      notifyError(error instanceof Error ? error.message : "تعذر تجهيز طباعة السجل");
    }
  }

  useEffect(() => {
    if (gradeId && classId && !gradeClasses.some((c) => c.id === classId)) setClassId("");
  }, [gradeId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (records.isLoading || classes.isLoading) return <Loading />;

  if (!editing)
    return (
      <Module
        title="سجلات المتابعة"
        subtitle="صمّم سجلات متابعة مرنة بأي عدد من الأعمدة والعناوين، ثم احفظها واطبعها"
        actions={
          <Button onClick={() => open(null)}>
            <Plus className="size-4" />
            سجل جديد
          </Button>
        }
      >
        <DataTable
          headers={["العنوان", "الصف", "الفصل", "المادة", "تاريخ الإنشاء", "الإجراءات"]}
          rows={(records.data ?? []).map((r) => [
            r.title,
            nameOf.grade(r.grade_id),
            nameOf.cls(r.class_id),
            nameOf.subj(r.subject_id),
            new Date(r.created_at).toLocaleDateString("ar-SA"),
            <div key={r.id} className="flex flex-wrap gap-1">
              <Button size="sm" variant="outline" onClick={() => open(r)}>
                <Pencil className="size-4" />
                فتح وتعديل
              </Button>
              <Button size="sm" variant="ghost" onClick={() => open(r, true)}>
                <Copy className="size-4" />
                نسخ
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive"
                onClick={() => void remove(r)}
              >
                <Trash2 className="size-4" />
                حذف
              </Button>
            </div>,
          ])}
        />
      </Module>
    );

  const tops = topCells(layout);
  return (
    <Module
      title={editing.id ? "تعديل سجل المتابعة" : "سجل متابعة جديد"}
      subtitle="عدّل البيانات والأعمدة والعناوين، والمعاينة تتحدث مباشرة"
      actions={
        <>
          <Button onClick={() => void save()} disabled={saving}>
            <Save className="size-4" />
            {saving ? "جارٍ الحفظ..." : "حفظ"}
          </Button>
          <Button variant="outline" onClick={() => void exportPdf("preview")}>
            معاينة
          </Button>
          <Button variant="outline" onClick={() => void exportPdf("print")}>
            <Printer className="size-4" />
            طباعة
          </Button>
          <Button variant="outline" onClick={() => void exportPdf("download")}>
            <FileDown className="size-4" />
            PDF
          </Button>
          <Button variant="ghost" onClick={() => setEditing(null)}>
            <X className="size-4" />
            رجوع
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <section className="grid gap-3 rounded-lg border bg-card p-4 md:grid-cols-2 lg:grid-cols-5">
          <div>
            <Label>الصف</Label>
            <Select value={gradeId} onValueChange={setGradeId}>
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
          <div>
            <Label>الفصل</Label>
            <Select value={classId} onValueChange={setClassId} disabled={!gradeId}>
              <SelectTrigger className="mt-2">
                <SelectValue placeholder={gradeId ? "اختر الفصل" : "اختر الصف أولًا"} />
              </SelectTrigger>
              <SelectContent>
                {gradeClasses.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>المادة</Label>
            <Select value={subjectId} onValueChange={setSubjectId}>
              <SelectTrigger className="mt-2">
                <SelectValue placeholder="اختر المادة" />
              </SelectTrigger>
              <SelectContent>
                {(subjects.data ?? []).map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>عنوان السجل</Label>
            <Input
              className="mt-2"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: سجل متابعة الواجبات"
            />
          </div>
          <div>
            <Label>عدد الأعمدة (بدون «م»)</Label>
            <Input
              className="mt-2"
              type="number"
              min={1}
              max={40}
              value={layout.columns.length}
              onChange={(e) => setColCount(Number(e.target.value))}
            />
          </div>
        </section>

        <section className="rounded-lg border bg-card p-4">
          <h3 className="mb-3 font-bold">العناوين التفصيلية للأعمدة</h3>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-center gap-2 rounded-md border bg-muted/40 p-2 text-sm font-bold">
              1. م (ثابت)
            </div>
            {layout.columns.map((c, i) => (
              <div key={i} className="flex items-center gap-1">
                <span className="w-6 text-xs text-muted-foreground">{i + 2}</span>
                <Input value={c} onChange={(e) => updCol(i, e.target.value)} />
                <Button
                  size="icon"
                  variant="ghost"
                  title="إضافة عمود بعده"
                  onClick={() => insertCol(i)}
                >
                  <Plus className="size-4" />
                </Button>
                <Button size="icon" variant="ghost" title="حذف العمود" onClick={() => removeCol(i)}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border bg-card p-4">
          <h3 className="mb-1 font-bold">الصف العلوي — العناوين الرئيسية (دمج أفقي)</h3>
          <p className="mb-3 text-sm text-muted-foreground">
            تُدمج المجموعات بالترتيب من أول عمود بعد «م». الأعمدة غير المغطاة:{" "}
            {layout.columns.length - covered}
          </p>
          <div className="space-y-2">
            {layout.groups.map((g, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 rounded-md border p-2">
                <Input
                  className="min-w-40 flex-1"
                  value={g.label}
                  onChange={(e) => updGroup(i, { label: e.target.value })}
                />
                <Label className="text-xs">عدد الأعمدة المدمجة</Label>
                <Input
                  className="w-20"
                  type="number"
                  min={1}
                  max={layout.columns.length}
                  value={g.span}
                  onChange={(e) => updGroup(i, { span: Math.max(1, Number(e.target.value) || 1) })}
                />
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => mergeNext(i)}
                  disabled={i === layout.groups.length - 1}
                >
                  <Combine className="size-4" />
                  دمج مع التالي
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => splitGroup(i)}
                  disabled={g.span <= 1}
                >
                  <Split className="size-4" />
                  فك الدمج
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() =>
                    setLayout((l) => ({ ...l, groups: l.groups.filter((_, j) => j !== i) }))
                  }
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
            <div className="flex flex-wrap items-end gap-2">
              <div className="flex-1">
                <Label>عنوان رئيسي جديد</Label>
                <Input
                  className="mt-1"
                  value={newGroup.label}
                  onChange={(e) => setNewGroup({ ...newGroup, label: e.target.value })}
                  placeholder="مثال: الواجبات"
                />
              </div>
              <div>
                <Label>يدمج كم عمود؟</Label>
                <Input
                  className="mt-1 w-24"
                  type="number"
                  min={1}
                  value={newGroup.span}
                  onChange={(e) => setNewGroup({ ...newGroup, span: Number(e.target.value) || 1 })}
                />
              </div>
              <Button onClick={addGroup}>
                <Plus className="size-4" />
                إضافة مجموعة
              </Button>
            </div>
          </div>
        </section>

        <section className="rounded-lg border bg-card p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h3 className="me-auto font-bold">
              المعاينة المباشرة وصفوف المتابعة ({layout.rows.length})
            </h3>
            <Button size="sm" variant="outline" onClick={importStudents}>
              <Users className="size-4" />
              استدعاء طلاب الفصل
            </Button>
            <Button size="sm" variant="outline" onClick={() => addRows(1)}>
              <Plus className="size-4" />
              صف
            </Button>
            <Button size="sm" variant="outline" onClick={() => addRows(10)}>
              <Plus className="size-4" />
              10 صفوف
            </Button>
          </div>
          <div className="overflow-x-auto" dir="rtl">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th className="w-10 border bg-primary p-2 text-primary-foreground">م</th>
                  {tops.map((c, i) => (
                    <th
                      key={i}
                      colSpan={c.span}
                      className={`border p-2 ${c.group !== null ? "bg-primary text-primary-foreground" : "bg-muted"}`}
                    >
                      {c.label}
                    </th>
                  ))}
                  <th className="w-8 border-0" />
                </tr>
              </thead>
              <tbody>
                {layout.rows.map((r, ri) => (
                  <tr key={ri}>
                    <td className="border p-1 text-center font-bold">{ri + 1}</td>
                    {r.map((v, ci) => (
                      <td key={ci} className="border p-0">
                        <input
                          className={`w-full bg-transparent px-2 py-1.5 outline-none focus:bg-accent/40 ${ci === 0 ? "min-w-56 text-base font-medium" : "min-w-20"}`}
                          value={v}
                          onChange={(e) => setCell(ri, ci, e.target.value)}
                        />
                      </td>
                    ))}
                    <td className="p-0">
                      <Button size="icon" variant="ghost" onClick={() => removeRow(ri)}>
                        <X className="size-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!layout.rows.length && (
              <p className="p-6 text-center text-muted-foreground">
                أضف صفوفًا أو استدعِ طلاب الفصل لبدء المتابعة.
              </p>
            )}
          </div>
        </section>
      </div>
    </Module>
  );
}
