import { School, GraduationCap } from "lucide-react";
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
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { DataTable, Empty, Loading, Module, UnitHub } from "@/components/shared-ui";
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

/** لوحة مستوى الانضباط في الصفحة الرئيسية: نسب ورسومات بيانية فخمة بنفس الحسابات */
export function DisciplineSummaryCard({ onOpen }: { onOpen?: () => void }) {
  const { result, isLoading } = useDisciplineData({
    period: "month",
    gradeName: "all",
    classId: "all",
    countExcused: readExcused(),
    excuseView: "all",
  });
  const t = result.totals;
  const level = disciplineLevel(t.disciplineRate);
  const pct = (v: number, max: number) => (max > 0 ? Math.min(100, Math.round((v / max) * 100)) : 0);
  const ring = 2 * Math.PI * 52;
  const bars = [
    { label: "الحضور", value: `${t.attendanceScore}/50`, percent: pct(t.attendanceScore, 50), color: "linear-gradient(90deg,#0b6e6a,#2aa8a6)" },
    { label: "السلوك", value: `${t.behaviorScore}/50`, percent: pct(t.behaviorScore, 50), color: "linear-gradient(90deg,#1540a9,#5b84d6)" },
    { label: "طلاب بلا غياب", value: `${t.cleanStudents}/${t.students}`, percent: pct(t.cleanStudents, t.students), color: "linear-gradient(90deg,#0b6e50,#35a37c)" },
    { label: "فصول بمؤشر 100", value: `${t.perfectClasses}`, percent: pct(t.perfectClasses, result.classes.length), color: "linear-gradient(90deg,#b08d2a,#d9b45c)" },
  ];
  const counts = [
    { label: "إجمالي الطلاب", value: t.students, tone: "tone-sapphire" },
    { label: "أيام الغياب الكامل", value: t.absenceDays, tone: "tone-ruby" },
    { label: "عدد المخالفات", value: t.violations, tone: "tone-amber" },
    { label: "مرات التأخر", value: t.lateCount, tone: "tone-amber" },
  ];
  return (
    <section className="discipline-luxury relative overflow-hidden rounded-3xl border border-[#C9A227]/45 p-5 text-white shadow-[var(--shadow-card-hover)] md:p-6">
      <div className="pointer-events-none absolute inset-0 opacity-[.035] [background-image:linear-gradient(rgb(255_255_255/60%)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/60%)_1px,transparent_1px)] [background-size:64px_64px]" />
      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-black">لوحة مستوى الانضباط المدرسي</h3>
        {onOpen && (
          <Button size="sm" variant="outline" onClick={onOpen} className="border-[#C9A227]/60 bg-white/10 font-bold text-white hover:bg-white/20 hover:text-white">
            فتح لوحة الانضباط
          </Button>
        )}
      </div>
      {isLoading ? (
        <p className="relative mt-4 text-sm text-white/75">جارٍ الحساب…</p>
      ) : (
        <div className="relative mt-5 grid items-center gap-6 lg:grid-cols-[auto_1fr_1fr]">
          <div className="mx-auto text-center">
            <div className="relative size-36">
              <svg viewBox="0 0 120 120" className="size-36 -rotate-90">
                <circle cx="60" cy="60" r="52" fill="none" stroke="rgb(255 255 255 / 14%)" strokeWidth="11" />
                <circle cx="60" cy="60" r="52" fill="none" stroke="#2EC4C6" strokeWidth="11" strokeLinecap="round"
                  strokeDasharray={ring} strokeDashoffset={ring * (1 - Math.min(100, Math.max(0, t.disciplineRate)) / 100)} />
                <circle cx="60" cy="60" r="58.5" fill="none" stroke="#C9A227" strokeOpacity=".55" strokeWidth="1.5" strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 58.5} strokeDashoffset={2 * Math.PI * 58.5 * (1 - Math.min(100, Math.max(0, t.disciplineRate)) / 100)} />
              </svg>
              <div className="absolute inset-0 grid place-items-center">
                <p className="text-4xl font-black tabular-nums">{Math.round(t.disciplineRate)}<span className="text-base font-bold text-white/65"> /100</span></p>
              </div>
            </div>
            <Badge className="mt-2 border border-[#C9A227]/60 bg-white/10 font-black text-white hover:bg-white/10">{level.label}</Badge>
            <p className="mt-2 text-xs text-white/70">نسبة الانضباط العامة · {periodLabels.month}</p>
          </div>
          <div className="space-y-4">
            {bars.map((bar) => (
              <div key={bar.label}>
                <div className="mb-1.5 flex items-center justify-between text-sm font-bold">
                  <span>{bar.label}</span>
                  <span className="tabular-nums text-white/85">{bar.value} · {bar.percent}%</span>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-white/15 shadow-inner">
                  <div className="h-full rounded-full shadow-[inset_0_1px_0_rgb(255_255_255/45%)]" style={{ width: `${bar.percent}%`, background: bar.color }} />
                </div>
              </div>
            ))}
            <div className="grid grid-cols-2 gap-2.5 pt-1 sm:grid-cols-4">
              {counts.map((c) => (
                <div key={c.label} className="rounded-2xl border border-[#C9A227]/35 bg-white/10 p-3 text-center backdrop-blur">
                  <p className="text-2xl font-black tabular-nums">{c.value}</p>
                  <p className="mt-0.5 text-[11px] font-bold text-white/70">{c.label}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-2xl border border-[#C9A227]/35 bg-white/10 p-4 backdrop-blur">
            <h4 className="mb-3 text-sm font-black">مقارنة الفصول الأعلى انضباطًا</h4>
            <div className="space-y-3">
              {result.classes.slice(0, 5).map((c, i) => (
                <div key={c.gradeName + c.className}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-xs font-bold">
                    <span className="min-w-0 truncate">{i + 1}. {c.gradeName} / {c.className}</span>
                    <span className="shrink-0 tabular-nums text-[#f6e7b8]">{Math.round(c.disciplineRate)}%</span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-white/15">
                    <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, c.disciplineRate))}%`, background: i === 0 ? "linear-gradient(90deg,#b08d2a,#d9b45c)" : "linear-gradient(90deg,#0b6e6a,#2aa8a6)" }} />
                  </div>
                </div>
              ))}
              {!result.classes.length && <p className="text-sm text-white/70">لا توجد فصول محتسبة بعد.</p>}
            </div>
            <p className="mt-3 border-t border-white/15 pt-3 text-xs leading-5 text-white/70">
              أعلى طالب: <span className="font-bold text-white">{t.topStudents[0]?.studentName ?? "—"}</span>
              {" · "}المؤشر = الحضور (50، شامل التأخر) + السلوك (50) خلال {result.schoolDays} يوم دراسي فعلي.
            </p>
          </div>
        </div>
      )}
    </section>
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
        <UnitHub defaultValue="classes" items={[
          { value: "classes", label: "انضباط الفصول", icon: School },
          { value: "students", label: "انضباط الطلاب", icon: GraduationCap },
        ]}>
        {(tab, setTab) => (
          <Tabs value={tab} onValueChange={setTab} dir="rtl">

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
      </UnitHub>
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
