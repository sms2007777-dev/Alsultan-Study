import { ClipboardList, BarChart3 } from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BrainCircuit,
  ClipboardCheck,
  ClipboardPenLine,
  FileDown,
  Printer,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import { printExamAnalysis } from "@/lib/exam-analysis-print";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { DataTable, Empty, Loading, Module, SearchField, UnitHub, StatCard } from "@/components/shared-ui";
import { getStudentsForClass } from "@/lib/school-data";
import { sortByArabicName } from "@/lib/people-data";
import {
  getExamForEntry,
  getExamOptions,
  getExamRecords,
  saveExamScores,
  updateExamScore,
  deleteExamScore,
  deleteExamScores,
  type ExamRecord,
} from "@/lib/exams-data";
import { analyzeExamWithAI, type ExamAnalysisResult } from "@/lib/exam-analysis.functions";
import { downloadOfficialReport, printOfficialReport } from "@/lib/official-pdf";

const localDate = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const StandardTestsView = lazy(() =>
  import("@/components/standard-tests-view").then((m) => ({ default: m.StandardTestsView })),
);

export function ExamsView({
  userId,
  schoolId,
  canSeeAll,
  standardOnly = false,
}: {
  userId?: string;
  schoolId?: string | null;
  canSeeAll: boolean;
  standardOnly?: boolean;
}) {
  if (!userId || !schoolId) return <Loading />;
  // Roles that follow up standard tests without recording class exams see that tool only.
  if (standardOnly)
    return (
      <Module title="الاختبارات" subtitle="متابعة الاختبارات المعيارية">
        <Suspense fallback={<Loading />}>
          <StandardTestsView userId={userId} schoolId={schoolId} />
        </Suspense>
      </Module>
    );
  return (
    <Module title="الاختبارات" subtitle="رصد درجات الاختبارات من 20 وربطها مباشرة بنقاط الطلاب">
      <UnitHub defaultValue="record" items={[
          { value: "record", label: "رصد الدرجات", icon: ClipboardPenLine },
          { value: "log", label: "سجل الاختبارات", icon: ClipboardList },
          { value: "analyze", label: "تحليل الدرجات", icon: BarChart3 },
          { value: "standard", label: "متابعة الاختبارات المعيارية", icon: ClipboardCheck },
        ]}>
        {(tab, setTab) => (
          <Tabs value={tab} onValueChange={setTab} dir="rtl">
        <TabsContent value="record">
          <RecordExam userId={userId} schoolId={schoolId} canSeeAll={canSeeAll} />
        </TabsContent>
        <TabsContent value="log">
          <ExamLog userId={userId} canSeeAll={canSeeAll} />
        </TabsContent>
        <TabsContent value="analyze">
          <ExamAnalysis userId={userId} canSeeAll={canSeeAll} />
        </TabsContent>
        <TabsContent value="standard">
          <Suspense fallback={<Loading />}>
            <StandardTestsView userId={userId} schoolId={schoolId} />
          </Suspense>
        </TabsContent>
      </Tabs>
        )}
      </UnitHub>
    </Module>
  );
}

function RecordExam({
  userId,
  schoolId,
  canSeeAll,
}: {
  userId: string;
  schoolId: string;
  canSeeAll: boolean;
}) {
  const qc = useQueryClient();
  const [grade, setGrade] = useState("");
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(localDate());
  const [maxScore, setMaxScore] = useState<10 | 15 | 20>(20);
  const [search, setSearch] = useState("");
  const [scores, setScores] = useState<Record<string, number | null>>({});
  const [saving, setSaving] = useState(false);
  const optionsQuery = useQuery({
    queryKey: ["exam-options", userId, canSeeAll],
    queryFn: () => getExamOptions(userId, canSeeAll),
  });
  const options = optionsQuery.data ?? [];
  const grades = useMemo(() => [...new Set(options.map((item) => item.gradeName))], [options]);
  const classOptions = useMemo(
    () => [
      ...new Map(
        options.filter((item) => item.gradeName === grade).map((item) => [item.id, item]),
      ).values(),
    ],
    [options, grade],
  );
  const subjectOptions = useMemo(
    () => [
      ...new Map(
        options
          .filter((item) => item.id === classId)
          .map((item) => [item.subjectId, item.subjectName]),
      ).entries(),
    ],
    [options, classId],
  );
  const studentsQuery = useQuery({
    queryKey: ["exam-students", classId],
    queryFn: () => getStudentsForClass(classId),
    enabled: Boolean(classId),
  });
  const existing = useQuery({
    queryKey: ["exam-entry", userId, subjectId, classId, title.trim(), date],
    queryFn: () =>
      getExamForEntry({ teacherId: userId, subjectId, classId, title: title.trim(), date }),
    enabled: Boolean(subjectId && classId && title.trim() && date),
  });
  const students = useMemo(() => sortByArabicName(studentsQuery.data ?? []), [studentsQuery.data]);
  useEffect(() => {
    const values: Record<string, number | null> = {};
    for (const row of existing.data?.scores ?? []) values[row.student_id] = row.score;
    setScores(values);
    if (existing.data?.maxScore && [10, 15, 20].includes(existing.data.maxScore))
      setMaxScore(existing.data.maxScore as 10 | 15 | 20);
  }, [existing.data]);
  const filtered = useMemo(
    () =>
      students.filter(
        (student) =>
          !search.trim() ||
          student.full_name.includes(search.trim()) ||
          student.student_number.includes(search.trim()),
      ),
    [students, search],
  );
  const recorded = Object.values(scores).filter((score) => score !== null && score !== undefined);
  const ready = Boolean(classId && subjectId && title.trim() && date);

  function printCurrentScores() {
    if (!ready) {
      toast.error("أكمل المادة واسم الاختبار والصف والفصل والتاريخ");
      return;
    }
    const rows = students.filter(
      (student) => scores[student.id] !== null && scores[student.id] !== undefined,
    );
    if (!rows.length) {
      toast.error("ارصد درجة طالب واحد على الأقل قبل الطباعة");
      return;
    }
    const selectedClass = classOptions.find((item) => item.id === classId);
    const selectedSubject = subjectOptions.find(([id]) => id === subjectId);
    const average = (
      rows.reduce((sum, student) => sum + (scores[student.id] ?? 0), 0) / rows.length
    ).toFixed(1);
    printOfficialReport({
      title: `درجات ${title.trim()}`,
      subtitle: `${selectedSubject?.[1] ?? "—"} — ${grade} / ${selectedClass?.name ?? "—"} — ${date}`,
      headers: ["م", "اسم الطالب", "رقم الطالب", "الدرجة", "النقاط"],
      rows: rows.map((student, index) => [
        index + 1,
        student.full_name,
        student.student_number,
        scores[student.id] ?? 0,
        Math.round(((scores[student.id] ?? 0) * 20) / maxScore),
      ]),
      summary: [
        `عدد الطلاب المرصودة درجاتهم: ${rows.length}`,
        `متوسط الدرجات: ${average} من ${maxScore}`,
      ],
      orientation: "portrait",
    });
  }

  async function save() {
    if (!ready) {
      toast.error("أكمل المادة واسم الاختبار والصف والفصل والتاريخ");
      return;
    }
    if (!recorded.length) {
      toast.error("ارصد درجة طالب واحد على الأقل");
      return;
    }
    setSaving(true);
    try {
      const result = await saveExamScores({
        schoolId,
        teacherId: userId,
        subjectId,
        classId,
        title,
        date,
        maxScore,
        entries: students.map((student) => ({
          studentId: student.id,
          score: scores[student.id] ?? null,
        })),
      });
      toast.success(`تم حفظ ${result.count} درجة وربطها بالنقاط`);
      for (const key of [
        ["exam-entry"],
        ["exam-records"],
        ["badges-data"],
        ["motivation-board"],
        ["school-stars"],
        ["public-stars"],
        ["student-profile"],
      ])
        qc.invalidateQueries({ queryKey: key });
    } catch (error) {
      toast.error((error as Error).message || "تعذر حفظ الدرجات");
    } finally {
      setSaving(false);
    }
  }

  if (optionsQuery.isLoading) return <Loading />;
  if (!options.length)
    return (
      <Empty
        title="لا توجد مواد وفصول مسندة"
        subtitle="يجب إسناد المادة والفصل للمعلم قبل رصد الاختبارات."
      />
    );
  return (
    <div className="mt-4 space-y-5 student-exams-workspace">
      <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
        <div>
          <Label>الصف</Label>
          <Select
            value={grade}
            onValueChange={(value) => {
              setGrade(value);
              setClassId("");
              setSubjectId("");
            }}
          >
            <SelectTrigger className="mt-2">
              <SelectValue placeholder="اختر الصف" />
            </SelectTrigger>
            <SelectContent>
              {grades.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>الفصل</Label>
          <Select
            value={classId}
            onValueChange={(value) => {
              setClassId(value);
              setSubjectId("");
            }}
          >
            <SelectTrigger className="mt-2">
              <SelectValue placeholder="اختر الفصل" />
            </SelectTrigger>
            <SelectContent>
              {classOptions.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.name}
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
              {subjectOptions.map(([id, name]) => (
                <SelectItem key={id} value={id}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>اسم الاختبار</Label>
          <Input
            className="mt-2"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="مثال: اختبار الوحدة الأولى"
            maxLength={160}
          />
        </div>
        <div>
          <Label>الدرجة العظمى</Label>
          <Select
            value={String(maxScore)}
            onValueChange={(value) => {
              const next = Number(value) as 10 | 15 | 20;
              setMaxScore(next);
              setScores((previous) =>
                Object.fromEntries(
                  Object.entries(previous).map(([id, score]) => [
                    id,
                    score !== null && score > next ? next : score,
                  ]),
                ),
              );
            }}
          >
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[10, 15, 20].map((value) => (
                <SelectItem key={value} value={String(value)}>
                  {value} درجات
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>تاريخ الاختبار</Label>
          <Input
            className="mt-2"
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </div>
      </div>
      {!classId ? (
        <Empty
          title="اختر الصف ثم الفصل"
          subtitle="بعدها اختر المادة واكتب اسم الاختبار لتظهر قائمة الطلاب."
        />
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <SearchField
              className="min-w-52 flex-1"
              value={search}
              onChange={setSearch}
              placeholder="ابحث باسم الطالب أو رقمه"
            />
            <Button
              variant="outline"
              onClick={() =>
                setScores(Object.fromEntries(students.map((student) => [student.id, maxScore])))
              }
            >
              <ClipboardPenLine /> إعطاء الجميع {maxScore} من {maxScore}
            </Button>
            <Button variant="ghost" onClick={() => setScores({})}>
              <RotateCcw /> مسح الدرجات
            </Button>
            <Button onClick={save} disabled={saving}>
              <Save /> {saving ? "جارٍ الحفظ…" : "حفظ الدرجات"}
            </Button>
            <Button variant="outline" onClick={printCurrentScores} disabled={saving}>
              <Printer /> طباعة
            </Button>
          </div>
          <div className="student-exam-stats grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              ["عدد الطلاب", students.length],
              ["تم الرصد", recorded.length],
              ["المتبقي", students.length - recorded.length],
              [
                "متوسط الدرجات",
                recorded.length
                  ? (recorded.reduce((sum, score) => sum + score, 0) / recorded.length).toFixed(1)
                  : "—",
              ],
            ].map(([label, value]) => (
              <StatCard
                key={String(label)}
                label={String(label)}
                value={value}
                icon={ClipboardCheck}
                tone="sapphire"
              />
            ))}
          </div>
          <div className="space-y-2">
            {filtered.map((student, index) => (
              <div
                key={student.id}
                className="flex items-center gap-3 rounded-lg border bg-card p-3"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-md bg-muted text-sm font-bold">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{student.full_name}</p>
                  <p className="text-xs text-muted-foreground">{student.student_number}</p>
                </div>
                <Select
                  value={scores[student.id]?.toString() ?? "none"}
                  onValueChange={(value) =>
                    setScores((previous) => ({
                      ...previous,
                      [student.id]: value === "none" ? null : Number(value),
                    }))
                  }
                >
                  <SelectTrigger className="w-32 font-black">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">—</SelectItem>
                    {Array.from({ length: maxScore }, (_, score) => score + 1).map((score) => (
                      <SelectItem key={score} value={String(score)}>
                        {score} من {maxScore}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Button className="flex-1" size="lg" onClick={save} disabled={saving}>
              <Save /> {saving ? "جارٍ الحفظ…" : "حفظ درجات الاختبار وإضافة النقاط"}
            </Button>
            <Button size="lg" variant="outline" onClick={printCurrentScores} disabled={saving}>
              <Printer /> طباعة
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

function ExamLog({ userId, canSeeAll }: { userId: string; canSeeAll: boolean }) {
  const qc = useQueryClient();
  const [from, setFrom] = useState(localDate().slice(0, 8) + "01");
  const [to, setTo] = useState(localDate());
  const [grade, setGrade] = useState("all");
  const [classId, setClassId] = useState("all");
  const [subjectId, setSubjectId] = useState("all");
  const [title, setTitle] = useState("");
  const [student, setStudent] = useState("");
  const [editing, setEditing] = useState<ExamRecord | null>(null);
  const [editScore, setEditScore] = useState(1);
  const [updating, setUpdating] = useState(false);
  const [deleting, setDeleting] = useState<ExamRecord | null>(null);
  const [removing, setRemoving] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkTarget, setBulkTarget] = useState<ExamRecord[] | null>(null);
  const query = useQuery({
    queryKey: ["exam-records", userId, canSeeAll, from, to],
    queryFn: () => getExamRecords({ teacherId: userId, all: canSeeAll, from, to }),
  });
  const all = query.data ?? [];
  const grades = [...new Set(all.map((row) => row.gradeName))];
  const classes = [
    ...new Map(
      all
        .filter((row) => grade === "all" || row.gradeName === grade)
        .map((row) => [row.classId, row.className]),
    ).entries(),
  ];
  const subjects = [...new Map(all.map((row) => [row.subjectId, row.subjectName])).entries()];
  const rows = useMemo(
    () =>
      all.filter(
        (row) =>
          (grade === "all" || row.gradeName === grade) &&
          (classId === "all" || row.classId === classId) &&
          (subjectId === "all" || row.subjectId === subjectId) &&
          (!title.trim() || row.title.includes(title.trim())) &&
          (!student.trim() ||
            row.studentName.includes(student.trim()) ||
            row.studentNumber.includes(student.trim())),
      ),
    [all, grade, classId, subjectId, title, student],
  );
  const shown = rows.slice(0, 500);
  const allShownSelected = shown.length > 0 && shown.every((r) => selectedIds.includes(r.id));
  useEffect(() => {
    setSelectedIds((prev) => prev.filter((id) => rows.some((r) => r.id === id)));
  }, [rows]);
  const headers = [
    "التاريخ",
    "المادة",
    "الاختبار",
    "الطالب",
    "رقم الطالب",
    "الصف",
    "الفصل",
    "الدرجة",
    "النقاط من 20",
    "المعلم",
    "وقت الإدخال",
    "آخر تعديل",
    "إجراءات",
  ];
  const exportRow = (row: ExamRecord): (string | number | ReactNode)[] => [
    row.date,
    row.subjectName,
    row.title,
    row.studentName,
    row.studentNumber,
    row.gradeName,
    row.className,
    `${row.score} من ${row.maxScore}`,
    row.points,
    row.teacherName,
    new Date(row.createdAt).toLocaleString("ar-SA"),
    new Date(row.updatedAt).toLocaleString("ar-SA"),
    <div key={row.id} className="flex gap-1">
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          setEditing(row);
          setEditScore(row.score);
        }}
      >
        تعديل
      </Button>
      <Button size="sm" variant="destructive" onClick={() => setDeleting(row)}>
        حذف
      </Button>
    </div>,
  ];
  const reportRows = (row: ExamRecord): (string | number)[] => [
    row.date,
    row.subjectName,
    row.title,
    row.studentName,
    row.studentNumber,
    row.gradeName,
    row.className,
    row.score,
    row.points,
    row.teacherName,
    new Date(row.createdAt).toLocaleString("ar-SA"),
    new Date(row.updatedAt).toLocaleString("ar-SA"),
  ];
  const avg = rows.length
    ? (rows.reduce((sum, row) => sum + row.points, 0) / rows.length).toFixed(1)
    : "—";
  const report = {
    title: "تقرير درجات الاختبارات",
    subtitle: `${from} إلى ${to}`,
    headers: headers.slice(0, -1),
    rows: rows.map(reportRows),
    summary: [
      `عدد الدرجات: ${rows.length}`,
      `عدد الطلاب: ${new Set(rows.map((row) => row.studentId)).size}`,
      `متوسط النقاط: ${avg} من 20`,
      `أعلى نقاط: ${rows.length ? `${Math.max(...rows.map((row) => row.points))} من 20` : "—"}`,
      `أدنى نقاط: ${rows.length ? `${Math.min(...rows.map((row) => row.points))} من 20` : "—"}`,
    ],
    orientation: "landscape" as const,
  };
  async function saveEdit() {
    if (!editing) return;
    setUpdating(true);
    try {
      await updateExamScore({
        scoreId: editing.id,
        score: editScore,
        maxScore: editing.maxScore,
        userId,
      });
      await qc.invalidateQueries({ queryKey: ["exam-records"] });
      for (const key of [
        ["exam-entry"],
        ["badges-data"],
        ["motivation-board"],
        ["school-stars"],
        ["public-stars"],
        ["student-profile"],
      ])
        qc.invalidateQueries({ queryKey: key });
      toast.success("تم تعديل الدرجة وتحديث النقاط");
      setEditing(null);
    } catch (error) {
      toast.error((error as Error).message || "تعذر تعديل الدرجة");
    } finally {
      setUpdating(false);
    }
  }
  async function confirmDelete() {
    if (!deleting) return;
    setRemoving(true);
    try {
      await deleteExamScore({ scoreId: deleting.id, examId: deleting.examId });
      await qc.invalidateQueries({ queryKey: ["exam-records"] });
      for (const key of [
        ["exam-entry"],
        ["badges-data"],
        ["motivation-board"],
        ["school-stars"],
        ["public-stars"],
        ["student-profile"],
      ])
        qc.invalidateQueries({ queryKey: key });
      toast.success("تم حذف الدرجة وخصم نقاطها من سجل الطالب");
      setDeleting(null);
    } catch (error) {
      toast.error((error as Error).message || "تعذر حذف الدرجة");
    } finally {
      setRemoving(false);
    }
  }
  async function confirmBulkDelete() {
    if (!bulkTarget?.length) return;
    setRemoving(true);
    try {
      await deleteExamScores(bulkTarget.map((r) => ({ scoreId: r.id, examId: r.examId })));
      await qc.invalidateQueries({ queryKey: ["exam-records"] });
      for (const key of [
        ["exam-entry"],
        ["badges-data"],
        ["motivation-board"],
        ["school-stars"],
        ["public-stars"],
        ["student-profile"],
      ])
        qc.invalidateQueries({ queryKey: key });
      toast.success(`تم حذف ${bulkTarget.length} درجة وخصم نقاطها`);
      setBulkTarget(null);
      setSelectedIds([]);
    } catch (error) {
      toast.error((error as Error).message || "تعذر الحذف");
    } finally {
      setRemoving(false);
    }
  }
  if (query.isLoading) return <Loading />;
  return (
    <div className="mt-4 space-y-5">
      <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-7">
        <div>
          <Label>من تاريخ</Label>
          <Input
            className="mt-2"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </div>
        <div>
          <Label>إلى تاريخ</Label>
          <Input className="mt-2" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div>
          <Label>الصف</Label>
          <Select
            value={grade}
            onValueChange={(v) => {
              setGrade(v);
              setClassId("all");
            }}
          >
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الصفوف</SelectItem>
              {grades.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>الفصل</Label>
          <Select value={classId} onValueChange={setClassId}>
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الفصول</SelectItem>
              {classes.map(([id, name]) => (
                <SelectItem key={id} value={id}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>المادة</Label>
          <Select value={subjectId} onValueChange={setSubjectId}>
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل المواد</SelectItem>
              {subjects.map(([id, name]) => (
                <SelectItem key={id} value={id}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>اسم الاختبار</Label>
          <SearchField
            className="mt-2"
            value={title}
            onChange={setTitle}
            placeholder="اسم الاختبار"
          />
        </div>
        <div>
          <Label>الطالب</Label>
          <SearchField
            className="mt-2"
            value={student}
            onChange={setStudent}
            placeholder="الاسم أو الرقم"
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          onClick={() =>
            rows.length ? downloadOfficialReport(report) : toast.error("لا توجد نتائج للطباعة")
          }
        >
          <FileDown /> تنزيل PDF
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            rows.length ? printOfficialReport(report) : toast.error("لا توجد نتائج للطباعة")
          }
        >
          <Printer /> طباعة منظمة
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            setGrade("all");
            setClassId("all");
            setSubjectId("all");
            setTitle("");
            setStudent("");
            setFrom(localDate().slice(0, 8) + "01");
            setTo(localDate());
          }}
        >
          <RotateCcw /> مسح الفلاتر
        </Button>
        <Button
          variant="destructive"
          disabled={!selectedIds.length}
          onClick={() => setBulkTarget(rows.filter((r) => selectedIds.includes(r.id)))}
        >
          <Trash2 /> حذف المحدد ({selectedIds.length})
        </Button>
        <Button variant="destructive" disabled={!rows.length} onClick={() => setBulkTarget(rows)}>
          <Trash2 /> حذف الكل ({rows.length})
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["عدد الدرجات", rows.length],
          ["عدد الطلاب", new Set(rows.map((row) => row.studentId)).size],
          ["متوسط النقاط من 20", avg],
          ["إجمالي النقاط", rows.reduce((sum, row) => sum + row.points, 0)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg border bg-card p-3 text-center">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-1 text-xl font-black">{value}</p>
          </div>
        ))}
      </div>
      {!rows.length ? (
        <Empty
          title="لا توجد درجات مطابقة"
          subtitle="غيّر عوامل التصفية أو ابدأ برصد اختبار جديد."
        />
      ) : (
        <DataTable
          headers={[
            <input
              key="all"
              type="checkbox"
              aria-label="تحديد الكل"
              className="size-4"
              checked={allShownSelected}
              onChange={(e) => setSelectedIds(e.target.checked ? shown.map((r) => r.id) : [])}
            />,
            ...headers,
          ]}
          rows={shown.map((row) => [
            <input
              key={row.id}
              type="checkbox"
              aria-label={`تحديد ${row.studentName}`}
              className="size-4"
              checked={selectedIds.includes(row.id)}
              onChange={(e) =>
                setSelectedIds((prev) =>
                  e.target.checked ? [...prev, row.id] : prev.filter((id) => id !== row.id),
                )
              }
            />,
            ...exportRow(row),
          ])}
        />
      )}
      <Dialog
        open={Boolean(editing)}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      >
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>تعديل درجة {editing?.studentName}</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                {editing.title} — الدرجة من {editing.maxScore}
              </p>
              <Label>الدرجة الجديدة</Label>
              <Select
                value={String(editScore)}
                onValueChange={(value) => setEditScore(Number(value))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Array.from({ length: editing.maxScore }, (_, score) => score + 1).map(
                    (score) => (
                      <SelectItem key={score} value={String(score)}>
                        {score} من {editing.maxScore}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>
              إلغاء
            </Button>
            <Button onClick={saveEdit} disabled={updating}>
              <Save />
              {updating ? "جارٍ الحفظ…" : "حفظ التعديل"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
      >
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader>
            <DialogTitle>حذف درجة الاختبار</DialogTitle>
          </DialogHeader>
          {deleting && (
            <div className="space-y-2 text-sm">
              <p>
                هل تريد حذف درجة الطالب <span className="font-bold">{deleting.studentName}</span> في
                اختبار «{deleting.title}»؟
              </p>
              <p className="text-muted-foreground">
                سيتم خصم {deleting.points} نقاط من سجل الطالب ولا يمكن الرجوع بعد الحذف. إذا كانت
                آخر درجة في الاختبار سيُحذف الاختبار بالكامل.
              </p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              إلغاء
            </Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={removing}>
              {removing ? "جارٍ الحذف…" : "حذف نهائي"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(bulkTarget)}
        onOpenChange={(open) => {
          if (!open) setBulkTarget(null);
        }}
      >
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader>
            <DialogTitle>حذف جماعي لدرجات الاختبارات</DialogTitle>
          </DialogHeader>
          {bulkTarget && (
            <div className="space-y-2 text-sm">
              <p>
                سيتم حذف <span className="font-bold">{bulkTarget.length}</span> درجة لعدد{" "}
                {new Set(bulkTarget.map((r) => r.studentId)).size} طالب.
              </p>
              <p className="text-muted-foreground">
                سيُخصم إجمالي {bulkTarget.reduce((s, r) => s + r.points, 0)} نقطة من سجلات الطلاب،
                ولا يمكن الرجوع بعد الحذف.
              </p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setBulkTarget(null)}>
              إلغاء
            </Button>
            <Button variant="destructive" onClick={confirmBulkDelete} disabled={removing}>
              {removing ? "جارٍ الحذف…" : "حذف نهائي"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

type AnalysisExamOption = {
  id: string;
  title: string;
  subjectName: string;
  gradeName: string;
  className: string;
  date: string;
  maxScore: number;
  count: number;
};

function ExamAnalysis({ userId, canSeeAll }: { userId: string; canSeeAll: boolean }) {
  const recordsQuery = useQuery({
    queryKey: ["exam-records", userId, canSeeAll, "", ""],
    queryFn: () => getExamRecords({ teacherId: userId, all: canSeeAll }),
  });
  const records = recordsQuery.data ?? [];
  const exams = useMemo<AnalysisExamOption[]>(() => {
    const map = new Map<string, AnalysisExamOption>();
    for (const row of records) {
      if (map.has(row.examId)) {
        map.get(row.examId)!.count += 1;
        continue;
      }
      map.set(row.examId, {
        id: row.examId,
        title: row.title,
        subjectName: row.subjectName,
        gradeName: row.gradeName,
        className: row.className,
        date: row.date,
        maxScore: row.maxScore,
        count: 1,
      });
    }
    return [...map.values()].sort(
      (a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title, "ar"),
    );
  }, [records]);
  const [examId, setExamId] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<ExamAnalysisResult | null>(null);
  const [error, setError] = useState("");
  const selected = exams.find((item) => item.id === examId) ?? null;
  const urgent = result?.needsSupport.filter((item) => item.percent < 50) ?? [];
  const support = result?.needsSupport.filter((item) => item.percent >= 50) ?? [];

  async function run() {
    if (!examId) {
      toast.error("اختر اختبارًا أولًا");
      return;
    }
    setAnalyzing(true);
    setError("");
    setResult(null);
    try {
      const res = await analyzeExamWithAI({ data: { examId } });
      setResult(res);
    } catch (e) {
      setError((e as Error).message || "تعذر تنفيذ التحليل، أعد المحاولة");
    } finally {
      setAnalyzing(false);
    }
  }

  if (recordsQuery.isLoading) return <Loading />;
  if (!exams.length)
    return (
      <Empty
        title="لا توجد اختبارات محفوظة"
        subtitle="ارصد درجات اختبار أولًا من تبويب رصد الدرجات ثم عد للتحليل."
      />
    );
  return (
    <div className="mt-4 space-y-5">
      <div className="rounded-lg border bg-card p-4 space-y-3">
        <div className="grid gap-3 md:grid-cols-3">
          <div>
            <Label>اختر الاختبار</Label>
            <Select
              value={examId}
              onValueChange={(value) => {
                setExamId(value);
                setResult(null);
                setError("");
              }}
            >
              <SelectTrigger className="mt-2">
                <SelectValue placeholder="اختر الاختبار" />
              </SelectTrigger>
              <SelectContent>
                {exams.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.date} — {item.subjectName} — {item.title} ({item.gradeName}/
                    {item.className})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end gap-2">
            <Button onClick={run} disabled={analyzing} className="flex-1">
              {analyzing ? (
                <>
                  <Sparkles className="animate-pulse" /> جارٍ التحليل…
                </>
              ) : (
                <>
                  <BrainCircuit /> تحليل بالذكاء الاصطناعي
                </>
              )}
            </Button>
          </div>
        </div>
        {selected && (
          <p className="text-xs text-muted-foreground">
            سيُحلل {selected.count} درجة مسجلة في هذا الاختبار، ويُقترح تدخل مناسب لكل طالب أقل من
            70%.
          </p>
        )}
      </div>
      {error && <Empty title="تعذر إكمال التحليل" subtitle={error} />}
      {result && (
        <div className="space-y-5">
          {selected && (
            <div className="flex justify-end">
              <Button
                variant="outline"
                onClick={() =>
                  printExamAnalysis(selected, result).catch((e) =>
                    toast.error((e as Error).message),
                  )
                }
              >
                <Printer /> طباعة التحليل
              </Button>
            </div>
          )}
          <div className="rounded-lg border bg-card p-4">
            <h3 className="mb-2 flex items-center gap-2 font-black">
              <Sparkles /> خلاصة التحليل
            </h3>
            <p className="text-sm leading-7">{result.summary}</p>
          </div>
          {(result.strengths.length > 0 || result.weaknesses.length > 0) && (
            <div className="grid gap-3 md:grid-cols-2">
              {result.strengths.length > 0 && (
                <div className="rounded-lg border bg-card p-4">
                  <h3 className="mb-2 font-black text-emerald-700 dark:text-emerald-400">
                    نقاط القوة
                  </h3>
                  <ul className="list-disc space-y-1 pe-5 text-sm">
                    {result.strengths.map((item, index) => (
                      <li key={index}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
              {result.weaknesses.length > 0 && (
                <div className="rounded-lg border bg-card p-4">
                  <h3 className="mb-2 font-black text-destructive">نقاط الضعف</h3>
                  <ul className="list-disc space-y-1 pe-5 text-sm">
                    {result.weaknesses.map((item, index) => (
                      <li key={index}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
          {result.needsSupport.length > 0 && (
            <div className="space-y-3">
              <h3 className="font-black">الطلاب المحتاجون للدعم ({result.needsSupport.length})</h3>
              {urgent.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-sm font-bold text-destructive">دعم عاجل (أقل من 50%)</h4>
                  {urgent.map((item, index) => (
                    <StudentSupportCard key={`u${index}`} item={item} />
                  ))}
                </div>
              )}
              {support.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-sm font-bold text-amber-700 dark:text-amber-400">
                    يحتاج دعمًا (50% إلى أقل من 70%)
                  </h4>
                  {support.map((item, index) => (
                    <StudentSupportCard key={`s${index}`} item={item} />
                  ))}
                </div>
              )}
            </div>
          )}
          {result.generalInterventions.length > 0 && (
            <div className="rounded-lg border bg-card p-4">
              <h3 className="mb-2 font-black">تدخلات عامة مقترحة للفصل</h3>
              <ul className="list-disc space-y-1 pe-5 text-sm">
                {result.generalInterventions.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            اقتراح تحليلية تسترشد بها في خطتك العلاجية، والقرار النهائي للمعلم.
          </p>
        </div>
      )}
      {!result && !error && !analyzing && (
        <Empty
          title="جاهز للتحليل"
          subtitle="اختر اختبارًا ثم اضغط «تحليل بالذكاء الاصطناعي» ليتم تحديد الطلاب المحتاجين للدعم واقتراح التدخلات."
        />
      )}
    </div>
  );
}

function StudentSupportCard({ item }: { item: ExamAnalysisResult["needsSupport"][number] }) {
  return (
    <div className="rounded-lg border bg-card p-4 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-bold">{item.name}</span>
        <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-bold">
          {item.score} من {item.maxScore} ({item.percent}%)
        </span>
        <span className="rounded-md bg-destructive/10 px-2 py-0.5 text-xs font-bold text-destructive">
          {item.level}
        </span>
      </div>
      {item.comment && <p className="text-sm text-muted-foreground">{item.comment}</p>}
      {item.interventions.length > 0 && (
        <div>
          <p className="mb-1 text-sm font-bold">التدخلات المقترحة:</p>
          <ul className="list-disc space-y-1 pe-5 text-sm">
            {item.interventions.map((entry, index) => (
              <li key={index}>{entry}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
