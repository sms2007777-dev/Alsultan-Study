import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileDown, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataTable, Empty, Loading, Module } from "@/components/shared-ui";
import { periodLabels, type PeriodKey } from "@/lib/badges-data";
import { gradeOrderOf } from "@/lib/school-data";
import { getSchoolContext } from "@/lib/people-data";
import {
  downloadOfficialReport,
  printOfficialReport,
  type OfficialReportOptions,
} from "@/lib/official-pdf";
import {
  computeDiscipline,
  disciplineLevel,
  getDisciplineSource,
  type DisciplineFilters,
} from "@/lib/discipline-data";

const medals = ["🥇", "🥈", "🥉"];
const EXCUSED_KEY = "discipline:count-excused";

export function useDisciplineData(filters: DisciplineFilters) {
  // تحديث تلقائي لمؤشر الانضباط كل دقيقة وعند العودة للصفحة
  const source = useQuery({
    queryKey: ["discipline-source"],
    queryFn: getDisciplineSource,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
  const result = useMemo(() => computeDiscipline(source.data, filters), [source.data, filters]);
  return { ...source, result };
}

/** بطاقة مختصرة لمستوى الانضباط في الصفحة الرئيسية */
export function DisciplineSummaryCard({ onOpen }: { onOpen?: () => void }) {
  const { result, isLoading } = useDisciplineData({
    period: "month",
    gradeName: "all",
    classId: "all",
    countExcused: readExcused(),
    excuseView: "all",
  });
  const level = disciplineLevel(result.totals.disciplineRate);
  return (
    <div className="student-discipline-overview rounded-xl border bg-gradient-to-l from-primary/10 to-transparent p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-black">📊 مستوى الانضباط المدرسي</h3>
        {onOpen && (
          <Button size="sm" variant="outline" onClick={onOpen}>
            فتح لوحة الانضباط
          </Button>
        )}
      </div>
      {isLoading ? (
        <p className="mt-3 text-sm text-muted-foreground">جارٍ الحساب…</p>
      ) : (
        <>
          <div className="mt-3 flex items-end gap-3">
            <p className="text-4xl font-black">
              {result.totals.disciplineRate}
              <span className="text-lg font-bold text-muted-foreground"> / 100</span>
            </p>
            <Badge className={level.tone}>
              {level.icon} {level.label}
            </Badge>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm md:grid-cols-3">
            <Stat label="مؤشر الحضور (من 50)" value={result.totals.attendanceScore} />
            <Stat label="مؤشر السلوك (من 50)" value={result.totals.behaviorScore} />
            <Stat label="إجمالي الطلاب" value={result.totals.students} />
            <Stat label="أيام الغياب الكامل" value={result.totals.absenceDays} />
            <Stat label="عدد المخالفات" value={result.totals.violations} />
            <Stat label="مرات التأخر" value={result.totals.lateCount} />
            <Stat label="طلاب بلا غياب" value={result.totals.cleanStudents} />
            <Stat
              label="🥇 أعلى فصل"
              value={
                result.totals.topClass
                  ? `${result.totals.topClass.gradeName} / ${result.totals.topClass.className}`
                  : "—"
              }
            />
            <Stat label="🥇 أعلى طالب" value={result.totals.topStudents[0]?.studentName ?? "—"} />
            <Stat label="فصول بمؤشر 100" value={result.totals.perfectClasses} />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            المؤشر من 100 نقطة = الحضور (50، ويشمل التأخر) + السلوك (50) خلال {periodLabels.month} (
            {result.schoolDays} يوم دراسي فعلي).
          </p>
        </>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border bg-background p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 truncate font-bold">{value}</p>
    </div>
  );
}

function readExcused() {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(EXCUSED_KEY) !== "0";
}

export function DisciplineView() {
  const context = useQuery({ queryKey: ["school-context"], queryFn: getSchoolContext });
  const [period, setPeriod] = useState<PeriodKey>("month");
  const [gradeName, setGradeName] = useState("all");
  const [classId, setClassId] = useState("all");
  const [excuseView, setExcuseView] = useState<DisciplineFilters["excuseView"]>("all");
  const [countExcused, setCountExcused] = useState(readExcused);

  const filters: DisciplineFilters = { period, gradeName, classId, countExcused, excuseView };
  const { result, isLoading, data } = useDisciplineData(filters);

  const grades = useMemo(
    () =>
      [...new Set((data?.classes ?? []).map((c) => c.grades?.name ?? "—"))].sort(
        (a, b) => gradeOrderOf(a) - gradeOrderOf(b),
      ),
    [data],
  );
  const classOptions = useMemo(
    () =>
      (data?.classes ?? []).filter(
        (c) => gradeName === "all" || (c.grades?.name ?? "—") === gradeName,
      ),
    [data, gradeName],
  );

  function toggleExcused(value: boolean) {
    setCountExcused(value);
    window.localStorage.setItem(EXCUSED_KEY, value ? "1" : "0");
  }

  function reportOptions(): OfficialReportOptions {
    return {
      title: "تقرير مستوى الانضباط المدرسي",
      schoolName: context.data?.school?.name ?? null,
      academicYear: context.data?.school?.academic_year_label ?? null,
      subtitle: `${periodLabels[period]} — أيام دراسية فعلية: ${result.schoolDays} — المؤشر من 100 = الحضور (50، شامل التأخر) + السلوك (50)${result.startWeekLabel ? ` — بداية الاحتساب: ${result.startWeekLabel}` : ""}`,
      headers: [
        "المركز",
        "الصف / الفصل",
        "عدد الطلاب",
        "أيام الغياب الكامل",
        "مرات التأخر",
        "عدد المخالفات",
        "نسبة الحضور",
        "مؤشر الحضور /50",
        "مؤشر السلوك /50",
        "مؤشر الانضباط /100",
        "المستوى",
      ],
      rows: result.classes.map((c, i) => [
        i + 1,
        `${c.gradeName} / ${c.className}`,
        c.studentCount,
        c.absenceDays,
        c.lateCount,
        c.violations,
        `${c.attendanceRate}%`,
        c.attendanceScore,
        c.behaviorScore,
        c.disciplineRate,
        disciplineLevel(c.disciplineRate).label,
      ]),
      summary: [
        `مؤشر الانضباط العام للمدرسة: ${result.totals.disciplineRate} من 100 (الحضور ${result.totals.attendanceScore}/50 + السلوك ${result.totals.behaviorScore}/50)`,
        `إجمالي الطلاب: ${result.totals.students}`,
        `إجمالي أيام الغياب الكامل: ${result.totals.absenceDays}`,
        `إجمالي المخالفات: ${result.totals.violations}`,
        `إجمالي مرات التأخر: ${result.totals.lateCount}`,
        `طلاب بلا غياب كامل: ${result.totals.cleanStudents}`,
        `فصول بمؤشر 100: ${result.totals.perfectClasses}`,
        `🥇 الفصل الأعلى انضباطًا: ${result.totals.topClass ? `${result.totals.topClass.gradeName} / ${result.totals.topClass.className} (${result.totals.topClass.disciplineRate})` : "—"}`,
        `🥇 الطلاب الأعلى انضباطًا: ${result.totals.topStudents.map((s) => `${s.studentName} (${s.disciplineRate})`).join("، ") || "—"}`,
      ],
    };
  }

  if (isLoading) return <Loading />;

  return (
    <Module
      title="🏆 لوحة الانضباط المدرسي"
      subtitle="المؤشر من 100 نقطة = مؤشر الحضور (50) + مؤشر السلوك (50). الحضور يعتمد على غياب اليوم الكامل ومرات التأخر (كل ٣ مرات تأخر = يوم غياب)، والسلوك على المخالفات المسجلة. أي يوم دراسي بلا تسجيل غياب يُحتسب حضورًا تلقائيًا، وتقارَن الفصول بالمتوسطات لا بالأعداد."
      actions={
        <>
          <Button variant="outline" onClick={() => printOfficialReport(reportOptions())}>
            <Printer className="size-4" /> طباعة
          </Button>
          <Button onClick={() => downloadOfficialReport(reportOptions())}>
            <FileDown className="size-4" /> تقرير PDF
          </Button>
        </>
      }
    >
      <div className="student-discipline-filters mb-5 grid gap-3 rounded-lg border p-4 md:grid-cols-4">
        <div>
          <Label>الفترة</Label>
          <Select value={period} onValueChange={(v) => setPeriod(v as PeriodKey)}>
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(periodLabels) as PeriodKey[]).map((k) => (
                <SelectItem key={k} value={k}>
                  {periodLabels[k]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>الصف</Label>
          <Select
            value={gradeName}
            onValueChange={(v) => {
              setGradeName(v);
              setClassId("all");
            }}
          >
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">جميع الصفوف</SelectItem>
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
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">جميع الفصول</SelectItem>
              {classOptions.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.grades?.name ?? "—"} / {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>نوع الغياب المعروض</Label>
          <Select
            value={excuseView}
            onValueChange={(v) => setExcuseView(v as DisciplineFilters["excuseView"])}
          >
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">بعذر وبدون عذر</SelectItem>
              <SelectItem value="absent">بدون عذر فقط</SelectItem>
              <SelectItem value="excused">بعذر فقط</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="md:col-span-4 flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={countExcused ? "secondary" : "outline"}
            onClick={() => toggleExcused(true)}
          >
            احتساب الغياب بعذر ضمن المؤشر
          </Button>
          <Button
            size="sm"
            variant={!countExcused ? "secondary" : "outline"}
            onClick={() => toggleExcused(false)}
          >
            استبعاد الغياب بعذر
          </Button>
          <span className="text-xs text-muted-foreground">
            أيام الدراسة الفعلية المحتسبة: {result.schoolDays}
          </span>
          {result.startWeekLabel && (
            <Badge variant="secondary">بداية الاحتساب: {result.startWeekLabel}</Badge>
          )}
        </div>
      </div>

      {result.schoolDays === 0 ? (
        <Empty
          title="لا توجد بيانات كافية"
          subtitle="لم يُسجَّل أي يوم دراسي فعلي ضمن الفترة المختارة."
        />
      ) : (
        <Tabs defaultValue="classes">
          <TabsList className="student-discipline-tabs">
            <TabsTrigger value="classes">🏫 انضباط الفصول</TabsTrigger>
            <TabsTrigger value="students">👨‍🎓 انضباط الطلاب</TabsTrigger>
          </TabsList>

          <TabsContent value="classes" className="mt-5 space-y-5">
            <div className="grid gap-3 md:grid-cols-3">
              {result.classes.slice(0, 3).map((c, i) => (
                <Podium
                  key={c.classId}
                  rank={i}
                  title={`${c.gradeName} / ${c.className}`}
                  rate={c.disciplineRate}
                  caption={`${c.studentCount} طالبًا — ${c.absenceDays} يوم غياب — ${c.lateCount} تأخر — ${c.violations} مخالفة`}
                  detail={`الحضور ${c.attendanceScore}/50 · السلوك ${c.behaviorScore}/50`}
                />
              ))}
            </div>
            <DataTable
              headers={[
                "المركز",
                "الصف والفصل",
                "عدد الطلاب",
                "أيام الغياب الكامل",
                "مرات التأخر",
                "عدد المخالفات",
                "نسبة الحضور",
                "مؤشر الحضور /50",
                "مؤشر السلوك /50",
                "مؤشر الانضباط /100",
                "مستوى الانضباط",
              ]}
              rows={result.classes.map((c, i) => {
                const level = disciplineLevel(c.disciplineRate);
                return [
                  <span key="r" className="font-bold">
                    {medals[i] ?? i + 1}
                  </span>,
                  `${c.gradeName} / ${c.className}`,
                  c.studentCount,
                  c.absenceDays,
                  c.lateCount,
                  c.violations,
                  `${c.attendanceRate}%`,
                  c.attendanceScore,
                  c.behaviorScore,
                  <span key="d" className="font-black">
                    {c.disciplineRate}
                  </span>,
                  <Badge key="l" className={level.tone}>
                    {level.icon} {level.label}
                  </Badge>,
                ];
              })}
            />
          </TabsContent>

          <TabsContent value="students" className="mt-5 space-y-5">
            <div className="grid gap-3 md:grid-cols-3">
              {result.students.slice(0, 3).map((s, i) => (
                <Podium
                  key={s.studentId}
                  rank={i}
                  title={s.studentName}
                  rate={s.disciplineRate}
                  caption={`${s.gradeName} / ${s.className} — ${s.absenceDays} يوم غياب — ${s.lateCount} تأخر — ${s.violations} مخالفة`}
                  detail={`الحضور ${s.attendanceScore}/50 · السلوك ${s.behaviorScore}/50`}
                />
              ))}
            </div>
            <DataTable
              headers={[
                "المركز",
                "اسم الطالب",
                "الصف والفصل",
                "أيام الغياب الكامل",
                "مرات التأخر",
                "عدد المخالفات",
                "نسبة الحضور",
                "مؤشر الحضور /50",
                "مؤشر السلوك /50",
                "مؤشر الانضباط /100",
                "مستوى الانضباط",
              ]}
              rows={result.students.map((s, i) => {
                const level = disciplineLevel(s.disciplineRate);
                return [
                  <span key="r" className="font-bold">
                    {medals[i] ?? i + 1}
                  </span>,
                  s.studentName,
                  `${s.gradeName} / ${s.className}`,
                  s.absenceDays,
                  s.lateCount,
                  s.violations,
                  `${s.attendanceRate}%`,
                  s.attendanceScore,
                  s.behaviorScore,
                  <span key="d" className="font-black">
                    {s.disciplineRate}
                  </span>,
                  <Badge key="l" className={level.tone}>
                    {level.icon} {level.label}
                  </Badge>,
                ];
              })}
            />
          </TabsContent>
        </Tabs>
      )}
    </Module>
  );
}

function Podium({
  rank,
  title,
  rate,
  caption,
  detail,
}: {
  rank: number;
  title: string;
  rate: number;
  caption: string;
  detail?: string;
}) {
  const level = disciplineLevel(rate);
  return (
    <div
      className={`rounded-xl border p-5 text-center ${rank === 0 ? "border-primary bg-primary/5" : ""}`}
    >
      <p className="text-3xl">{medals[rank]}</p>
      <p className="mt-2 truncate font-black">{title}</p>
      <p className="mt-1 text-3xl font-black text-primary">
        {rate}
        <span className="text-base text-muted-foreground"> / 100</span>
      </p>
      {detail && <p className="mt-1 text-xs font-semibold text-muted-foreground">{detail}</p>}
      <p className="mt-1 text-xs text-muted-foreground">{caption}</p>
      <Badge className={`mt-3 ${level.tone}`}>
        {level.icon ? `${level.icon} ` : ""}
        {level.label}
      </Badge>
    </div>
  );
}
