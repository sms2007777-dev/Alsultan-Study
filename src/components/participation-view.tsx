import { ClipboardList, Users, CheckCircle2, Clock3, Gauge } from "lucide-react";
import { runAction } from "@/lib/action-feedback";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  FileDown,
  FileSpreadsheet,
  Hand,
  Printer,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Star,
} from "lucide-react";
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
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { DataTable, Empty, Loading, Module, SearchField, UnitHub, StatCard } from "@/components/shared-ui";
import { getStudentsForClass } from "@/lib/school-data";
import { sortByArabicName } from "@/lib/people-data";
import {
  getClassParticipation,
  getParticipationClasses,
  getParticipationRecords,
  participationLevelLabels,
  levelFromScore,
  saveParticipation,
  scoreStars,
  type ParticipationRecord,
} from "@/lib/participation-data";
import { downloadOfficialReport, printOfficialReport } from "@/lib/official-pdf";
import { useHolidayMap } from "@/components/school-calendar";
import { holidayBlockMessage } from "@/lib/school-calendar";

const todayIso = () => new Date().toISOString().slice(0, 10);
const scores = [0, 1, 2, 3, 4, 5];

export function ParticipationView({
  userId,
  canSeeAll,
  teacherName,
}: {
  userId: string | undefined;
  canSeeAll: boolean;
  teacherName?: string | undefined;
}) {
  if (!userId) return <Loading />;
  return (
    <Module
      title="المشاركة الصفية"
      subtitle={
        canSeeAll
          ? "رصد المشاركة الصفية ومتابعة تقارير جميع المعلمين"
          : "رصد سريع لمشاركة طلابك في الفصول المسندة إليك"
      }
    >
      <UnitHub
        defaultValue="record"
        items={[
          { value: "record", label: "الرصد اليومي", icon: Hand },
          { value: "log", label: "سجل المشاركة الصفية", icon: ClipboardList },
        ]}
      >
        {(tab, setTab) => (
          <Tabs value={tab} onValueChange={setTab} dir="rtl">
        <TabsContent value="record">
          <RecordTab userId={userId} canSeeAll={canSeeAll} teacherName={teacherName} />
        </TabsContent>
        <TabsContent value="log">
          <LogTab userId={userId} canSeeAll={canSeeAll} teacherName={teacherName} />
        </TabsContent>
      </Tabs>
        )}
      </UnitHub>
    </Module>
  );
}

function RecordTab({
  userId,
  canSeeAll,
  teacherName,
}: {
  userId: string;
  canSeeAll: boolean;
  teacherName?: string | undefined;
}) {
  const qc = useQueryClient();
  const [gradeName, setGradeName] = useState("");
  const [classId, setClassId] = useState("");
  const [date, setDate] = useState(todayIso());
  const [search, setSearch] = useState("");
  const [values, setValues] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);

  const classesQuery = useQuery({
    queryKey: ["participation-classes", userId, canSeeAll],
    queryFn: () => getParticipationClasses(userId, canSeeAll),
  });
  const classes = classesQuery.data ?? [];
  const grades = useMemo(
    () => [...new Set(classes.map((c) => c.gradeName).filter(Boolean))],
    [classes],
  );
  const classOptions = useMemo(
    () => classes.filter((c) => !gradeName || c.gradeName === gradeName),
    [classes, gradeName],
  );

  const studentsQuery = useQuery({
    queryKey: ["participation-students", classId],
    queryFn: () => getStudentsForClass(classId),
    enabled: Boolean(classId),
  });
  const existing = useQuery({
    queryKey: ["participation-day", classId, date, userId],
    queryFn: () => getClassParticipation({ classId, date, teacherId: userId, all: false }),
    enabled: Boolean(classId && date),
  });
  const todayAll = useQuery({
    queryKey: ["participation-today", userId, todayIso()],
    queryFn: () =>
      getParticipationRecords({ teacherId: userId, all: false, from: todayIso(), to: todayIso() }),
  });

  const students = useMemo(() => sortByArabicName(studentsQuery.data ?? []), [studentsQuery.data]);
  useEffect(() => {
    const map: Record<string, number> = {};
    for (const row of existing.data ?? []) map[row.student_id] = row.score;
    setValues(map);
  }, [existing.data, classId, date]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return students.filter(
      (s) =>
        !term ||
        s.full_name.toLowerCase().includes(term) ||
        s.student_number.toLowerCase().includes(term),
    );
  }, [students, search]);

  const stats = useMemo(() => {
    const list = students.map((s) => values[s.id] ?? 0);
    const participated = list.filter((v) => v > 0 && v < 4).length;
    const excellent = list.filter((v) => v >= 4).length;
    const none = list.filter((v) => v === 0).length;
    const total = list.length;
    const sum = list.reduce((a, b) => a + b, 0);
    return [
      ["عدد الطلاب", total],
      ["مشاركون", participated],
      ["مشاركون بتميز", excellent],
      ["لم يشاركوا", none],
      [
        "نسبة المشاركة",
        total ? `${Math.round(((participated + excellent) / total) * 100)}%` : "0%",
      ],
      ["متوسط المشاركة", total ? (sum / total).toFixed(1) : "0"],
    ] as [string, string | number][];
  }, [students, values]);

  const recordedClasses = useMemo(
    () => new Set((todayAll.data ?? []).map((r) => r.classId)),
    [todayAll.data],
  );
  const assigned = classes.length;
  const done = [...recordedClasses].filter((id) => classes.some((c) => c.id === id)).length;
  const percent = assigned ? Math.round((done / assigned) * 100) : 0;

  const setAll = (score: number) =>
    setValues(Object.fromEntries(students.map((s) => [s.id, score])));
  const holidayMap = useHolidayMap();
  const holidayBlock = holidayBlockMessage(holidayMap, date);

  async function save() {
    if (!classId) {
      toast.error("اختر الصف والفصل أولًا");
      return;
    }
    if (holidayBlock) {
      toast.error(holidayBlock);
      return;
    }
    if (!students.length) {
      toast.error("لا يوجد طلاب في هذا الفصل");
      return;
    }
    if (saving) return;
    setSaving(true);
    const className = classes.find((c) => c.id === classId)?.name ?? "";
    const result = await runAction(
      {
        key: `participation:${classId}:${date}`,
        success: "تم حفظ المشاركة الصفية بنجاح",
        error: "تعذر حفظ المشاركة الصفية",
        summary: [
          { label: "المعلم", value: teacherName ?? "—" },
          { label: "الفصل", value: className },
          { label: "عدد الطلاب", value: students.length },
          { label: "التاريخ", value: date },
        ],
      },
      () =>
        saveParticipation({
          teacherId: userId,
          classId,
          date,
          entries: students.map((s) => ({ studentId: s.id, score: values[s.id] ?? 0 })),
        }),
    );
    if (result.ok) {
      qc.invalidateQueries({ queryKey: ["participation-day"] });
      qc.invalidateQueries({ queryKey: ["participation-today"] });
      qc.invalidateQueries({ queryKey: ["participation-records"] });
    }
    setSaving(false);
  }

  if (classesQuery.isLoading) return <Loading />;
  if (!classes.length)
    return (
      <Empty
        title="لا توجد فصول مسندة إليك"
        subtitle="يرجى مراجعة الإدارة لإسناد الفصول قبل رصد المشاركة الصفية."
      />
    );

  return (
    <div className="mt-4 space-y-5">
      <div className="student-participation-stats grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="الفصول المسندة" value={assigned} icon={Users} tone="sapphire" />
        <StatCard label="تم الرصد اليوم" value={done} icon={CheckCircle2} tone="emerald" progress={percent} />
        <StatCard label="متبقٍ" value={Math.max(assigned - done, 0)} icon={Clock3} tone="amber" />
        <StatCard label="نسبة الإنجاز" value={`${percent}%`} icon={Gauge} tone="amethyst" progress={percent} />
      </div>

      <div className="unit-filter-card grid grid-cols-2 gap-3 rounded-2xl border border-[#c9a227]/35 bg-white p-3 shadow-sm dark:bg-card md:grid-cols-4">
        <div>
          <Label>الصف</Label>
          <Select
            value={gradeName}
            onValueChange={(v) => {
              setGradeName(v);
              setClassId("");
            }}
          >
            <SelectTrigger className="mt-2">
              <SelectValue placeholder="اختر الصف" />
            </SelectTrigger>
            <SelectContent>
              {grades.map((g) => (
                <SelectItem key={g} value={g}>
                  {g}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>الفصل</Label>
          <Select value={classId} onValueChange={setClassId}>
            <SelectTrigger className="mt-2">
              <SelectValue placeholder="اختر الفصل" />
            </SelectTrigger>
            <SelectContent>
              {classOptions.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.gradeName ? `${c.gradeName} / ${c.name}` : c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>التاريخ</Label>
          <Input
            className="mt-2"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          {holidayBlock && (
            <p className="mt-1 rounded-md border border-destructive/40 bg-destructive/10 px-2 py-1 text-xs font-semibold text-destructive">
              {holidayBlock}
            </p>
          )}
        </div>
        <div className="col-span-2 md:col-span-1">
          <Label>بحث عن طالب</Label>
          <SearchField
            className="mt-2"
            value={search}
            onChange={setSearch}
            placeholder="الاسم أو رقم الطالب"
          />
        </div>
      </div>

      {!classId ? (
        <Empty
          title="اختر الصف ثم الفصل"
          subtitle="ستظهر قائمة الطلاب مباشرة للرصد السريع بنقرة واحدة."
        />
      ) : studentsQuery.isLoading ? (
        <Loading />
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setAll(3)}>
              <Hand className="size-4" /> الجميع مشاركون
            </Button>
            <Button size="sm" variant="outline" onClick={() => setAll(5)}>
              <Sparkles className="size-4" /> الجميع بتميز
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setAll(0)}>
              <RotateCcw className="size-4" /> تصفير الرصد
            </Button>
            <Button
              size="sm"
              className="ms-auto"
              onClick={save}
              disabled={saving || Boolean(holidayBlock)}
            >
              <Save className="size-4" /> {saving ? "جارٍ الحفظ…" : "حفظ المشاركة الصفية"}
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            {stats.map(([label, value]) => (
              <div key={label} className="rounded-lg border bg-card p-3 text-center">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="mt-1 text-xl font-black">{value}</p>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            {filtered.map((student) => {
              const score = values[student.id] ?? 0;
              return (
                <div key={student.id} className="rounded-lg border bg-card p-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{student.full_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {student.student_number} · {participationLevelLabels[levelFromScore(score)]}
                      </p>
                    </div>
                    <Badge variant={score > 0 ? "default" : "outline"} className="shrink-0">
                      {scoreStars(score)}
                    </Badge>
                  </div>
                  <div className="mt-3 grid grid-cols-6 gap-1.5">
                    {scores.map((value) => (
                      <Button
                        key={value}
                        type="button"
                        size="sm"
                        variant={score === value ? "default" : "outline"}
                        className="h-11 text-base font-bold"
                        onClick={() => setValues({ ...values, [student.id]: value })}
                        aria-label={`درجة ${value}`}
                      >
                        {value === 0 ? "—" : value}
                      </Button>
                    ))}
                  </div>
                </div>
              );
            })}
            {!filtered.length && (
              <Empty title="لا يوجد طلاب مطابقون" subtitle="غيّر كلمة البحث أو اختر فصلًا آخر." />
            )}
          </div>

          <Button className="w-full" size="lg" onClick={save} disabled={saving}>
            <Star className="size-4" /> حفظ المشاركة الصفية
          </Button>
        </>
      )}
    </div>
  );
}

function LogTab({
  userId,
  canSeeAll,
  teacherName,
}: {
  userId: string;
  canSeeAll: boolean;
  teacherName?: string | undefined;
}) {
  const [gradeName, setGradeName] = useState("all");
  const [classId, setClassId] = useState("all");
  const [studentId, setStudentId] = useState("all");
  const [from, setFrom] = useState(todayIso().slice(0, 8) + "01");
  const [to, setTo] = useState(todayIso());

  const classesQuery = useQuery({
    queryKey: ["participation-classes", userId, canSeeAll],
    queryFn: () => getParticipationClasses(userId, canSeeAll),
  });
  const recordsQuery = useQuery({
    queryKey: ["participation-records", userId, canSeeAll, from, to],
    queryFn: () => getParticipationRecords({ teacherId: userId, all: canSeeAll, from, to }),
  });
  const classes = classesQuery.data ?? [];
  const grades = useMemo(
    () => [...new Set(classes.map((c) => c.gradeName).filter(Boolean))],
    [classes],
  );
  const classOptions = useMemo(
    () => classes.filter((c) => gradeName === "all" || c.gradeName === gradeName),
    [classes, gradeName],
  );

  const rows = useMemo(
    () =>
      (recordsQuery.data ?? []).filter(
        (r) =>
          (gradeName === "all" || r.gradeName === gradeName) &&
          (classId === "all" || r.classId === classId) &&
          (studentId === "all" || r.studentId === studentId),
      ),
    [recordsQuery.data, gradeName, classId, studentId],
  );

  const studentOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of (recordsQuery.data ?? []).filter(
      (r) => classId === "all" || r.classId === classId,
    ))
      map.set(r.studentId, r.studentName);
    return [...map.entries()];
  }, [recordsQuery.data, classId]);

  const summaryStats = useMemo(() => {
    const total = rows.length;
    const participated = rows.filter((r) => r.level === "participated").length;
    const excellent = rows.filter((r) => r.level === "excellent").length;
    const none = rows.filter((r) => r.level === "none").length;
    const points = rows.reduce((sum, r) => sum + r.score, 0);
    return [
      ["إجمالي السجلات", total],
      ["عدد الطلاب", new Set(rows.map((r) => r.studentId)).size],
      ["مشاركون", participated],
      ["بتميز", excellent],
      ["لم يشاركوا", none],
      ["إجمالي النقاط", points],
      [
        "نسبة المشاركة",
        total ? `${Math.round(((participated + excellent) / total) * 100)}%` : "0%",
      ],
      ["متوسط المشاركة", total ? (points / total).toFixed(1) : "0"],
    ] as [string, string | number][];
  }, [rows]);

  const perStudent = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        number: string;
        grade: string;
        cls: string;
        days: number;
        points: number;
        active: number;
      }
    >();
    for (const r of rows) {
      const item = map.get(r.studentId) ?? {
        name: r.studentName,
        number: r.studentNumber,
        grade: r.gradeName,
        cls: r.className,
        days: 0,
        points: 0,
        active: 0,
      };
      item.days += 1;
      item.points += r.score;
      if (r.score > 0) item.active += 1;
      map.set(r.studentId, item);
    }
    return [...map.values()].sort((a, b) => b.points - a.points);
  }, [rows]);

  const headers = [
    "التاريخ",
    "رقم الطالب",
    "اسم الطالب",
    "الصف",
    "الفصل",
    "مستوى المشاركة",
    "الدرجة",
    "المعلم",
    "وقت التسجيل",
    "آخر تعديل",
  ];
  const exportRow = (r: ParticipationRecord) => [
    r.date,
    r.studentNumber,
    r.studentName,
    r.gradeName,
    r.className,
    participationLevelLabels[r.level],
    String(r.score),
    r.teacherName,
    r.createdAt.slice(0, 16).replace("T", " "),
    r.updatedAt.slice(0, 16).replace("T", " "),
  ];
  const title = canSeeAll
    ? "تقرير المشاركة الصفية"
    : `تقرير المشاركة الصفية — ${teacherName ?? ""}`.trim();
  const criteria = [
    gradeName === "all" ? "كل الصفوف" : gradeName,
    classId === "all" ? "كل الفصول" : (classes.find((c) => c.id === classId)?.name ?? ""),
    studentId === "all"
      ? "جميع الطلاب"
      : (studentOptions.find(([id]) => id === studentId)?.[1] ?? ""),
    `الفترة: ${from} إلى ${to}`,
  ]
    .filter(Boolean)
    .join(" · ");

  async function exportExcel() {
    if (!rows.length) {
      toast.error("لا توجد نتائج للتصدير");
      return;
    }
    const XLSX = await import("xlsx");
    const sheet = XLSX.utils.aoa_to_sheet([headers, ...rows.map(exportRow)]);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "المشاركة الصفية");
    XLSX.writeFile(book, `${title}.xlsx`);
  }
  async function exportPdf(print: boolean) {
    if (!rows.length) {
      toast.error("لا توجد نتائج للتصدير");
      return;
    }
    const options = {
      title,
      subtitle: criteria,
      headers,
      rows: rows.map(exportRow),
      summary: summaryStats.map(([label, value]) => `${label}: ${value}`),
      orientation: "landscape" as const,
    };
    try {
      await (print ? printOfficialReport(options) : downloadOfficialReport(options));
    } catch {
      toast.error("تعذر إنشاء ملف PDF");
    }
  }

  if (recordsQuery.isLoading) return <Loading />;

  return (
    <div className="mt-4 space-y-5">
      <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
        <div>
          <Label>الصف</Label>
          <Select
            value={gradeName}
            onValueChange={(v) => {
              setGradeName(v);
              setClassId("all");
              setStudentId("all");
            }}
          >
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الصفوف</SelectItem>
              {grades.map((g) => (
                <SelectItem key={g} value={g}>
                  {g}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>الفصل</Label>
          <Select
            value={classId}
            onValueChange={(v) => {
              setClassId(v);
              setStudentId("all");
            }}
          >
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الفصول</SelectItem>
              {classOptions.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.gradeName ? `${c.gradeName} / ${c.name}` : c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>الطالب</Label>
          <Select value={studentId} onValueChange={setStudentId}>
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">جميع الطلاب</SelectItem>
              {studentOptions.map(([id, name]) => (
                <SelectItem key={id} value={id}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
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
      </div>

      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={exportExcel}>
          <FileSpreadsheet className="size-4" /> تصدير Excel
        </Button>
        <Button size="sm" variant="outline" onClick={() => exportPdf(false)}>
          <FileDown className="size-4" /> تصدير PDF
        </Button>
        <Button size="sm" variant="outline" onClick={() => exportPdf(true)}>
          <Printer className="size-4" /> طباعة التقرير
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setGradeName("all");
            setClassId("all");
            setStudentId("all");
            setFrom(todayIso().slice(0, 8) + "01");
            setTo(todayIso());
          }}
        >
          <RotateCcw className="size-4" /> مسح الفلاتر
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        {summaryStats.map(([label, value]) => (
          <div key={label} className="rounded-lg border bg-card p-3 text-center">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-1 text-xl font-black">{value}</p>
          </div>
        ))}
      </div>

      {!rows.length ? (
        <Empty title="لا توجد سجلات مشاركة" subtitle="غيّر الفترة أو الفصل لعرض سجلات سابقة." />
      ) : (
        <>
          <div>
            <h3 className="mb-2 font-bold">سجل المشاركة الصفية</h3>
            <DataTable headers={headers} rows={rows.slice(0, 300).map(exportRow)} />
          </div>
          <div>
            <h3 className="mb-2 font-bold">ملخص الطلاب</h3>
            <DataTable
              headers={[
                "اسم الطالب",
                "رقم الطالب",
                "الصف",
                "الفصل",
                "عدد أيام الرصد",
                "أيام المشاركة",
                "إجمالي النقاط",
                "متوسط المشاركة",
                "نسبة المشاركة",
              ]}
              rows={perStudent.map((s) => [
                s.name,
                s.number,
                s.grade,
                s.cls,
                s.days,
                s.active,
                s.points,
                (s.points / s.days).toFixed(1),
                `${Math.round((s.active / s.days) * 100)}%`,
              ])}
            />
          </div>
        </>
      )}
    </div>
  );
}
