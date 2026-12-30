import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Award,
  BarChart3,
  BookOpen,
  ClipboardList,
  Crown,
  FileDown,
  FileSpreadsheet,
  GraduationCap,
  Lock,
  Medal,
  Pencil,
  Plus,
  Printer,
  Rocket,
  Save,
  Search,
  Settings2,
  Sparkles,
  Star,
  Target,
  Trash2,
  TrendingUp,
  Trophy,
  UserRoundCheck,
  Users,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import {
  DataTable,
  Empty,
  Loading,
  Module,
  SearchField,
  exportSheet,
  formatDate, UnitHub } from "@/components/shared-ui";
import { confirmAction } from "@/components/ui/confirm-dialog";
import { runAction } from "@/lib/action-feedback";
import {
  assertRecordingAllowed,
  fetchTeacherScope,
  scopeAllClassIds,
  scopeClassIds,
  scopeSubjectIds,
} from "@/lib/teacher-assignment";
import { OutcomeTrackingTab } from "@/components/outcome-tracking-tab";
import { TanafasAnalysisTab } from "@/components/tanafas-analysis-tab";
import { NafesPlanTab } from "@/components/nafes-plan-tab";
import { TeacherNafesReportTab } from "@/components/teacher-nafes-report-tab";
import { Num, Paren, Ratio } from "@/components/bidi";
import { downloadOfficialReport, printOfficialReport } from "@/lib/official-pdf";
import {
  awardIndicator,
  awardOutcome,
  computeTanafas,
  formatPercent,
  conditionLabels,
  deleteCatalogRow,
  earnedBadges,
  getTanafasData,
  isMasteredScore,
  isTanafasTargetOutcome,
  isTanafasTargetStudent,
  levelFor,
  tanafasTargetGrades,
  TANAFAS_SCOPE_LABEL,
  removeAchievement,
  removeAchievements,
  saveCatalogRow,
  saveTanafasContentBundle,
  saveTanafasSettings,
  type TanafasComputed,
  type TanafasData,
  type TanafasFilters,
  type TanafasLevel,
} from "@/lib/tanafas-data";

/** علامة المركز: تاج ذهبي للأول وميدالية للثاني والثالث، ورقم لما بعدهما */
function RankMark({ rank }: { rank: number }) {
  if (rank === 0)
    return <Crown className="inline size-5 shrink-0 text-[#CE9A43]" aria-label="المركز الأول" />;
  if (rank === 1)
    return <Medal className="inline size-5 shrink-0 text-[#8FA3B8]" aria-label="المركز الثاني" />;
  if (rank === 2)
    return <Medal className="inline size-5 shrink-0 text-[#B07D4F]" aria-label="المركز الثالث" />;
  return <span className="tabular-nums">{rank + 1}.</span>;
}

/** أيقونات المستويات الثابتة حسب ترتيب المستوى، بدل إيموجي النص الحر في العرض */
const levelIcons = [Sparkles, TrendingUp, Star, Award, Crown];
function LevelMark({ levels, points }: { levels: TanafasLevel[]; points: number }) {
  const level = levelFor(points, levels);
  const sorted = [...levels].sort((a, b) => a.min - b.min);
  const idx = Math.max(
    0,
    sorted.findIndex((l) => l.name === level.name && l.min === level.min),
  );
  const Icon = levelIcons[Math.min(idx, levelIcons.length - 1)]!;
  return (
    <span className="inline-flex items-center gap-1">
      <Icon className="size-3.5 shrink-0 text-primary" aria-hidden />
      {level.name}
    </span>
  );
}

export function TanafasView({ userId, roles }: { userId: string | undefined; roles: string[] }) {
  const canManage = roles.some((r) => ["main_admin", "principal", "vice_principal"].includes(r));
  const canRecord = canManage || roles.includes("teacher");
  const isStudent = roles.includes("student") && roles.length === 1;
  const query = useQuery({ queryKey: ["tanafas"], queryFn: getTanafasData });
  const [filters, setFilters] = useState<TanafasFilters>({});

  const data = query.data;
  const computed = useMemo(() => (data ? computeTanafas(data, filters) : null), [data, filters]);

  if (query.isLoading) return <Loading />;
  if (!data || !computed)
    return <Empty title="تعذر تحميل برنامج تنافس" subtitle="حاول تحديث الصفحة." />;

  const groups = [
    {
      value: "record-group", label: "الرصد والمتابعة", icon: ClipboardList,
      units: [
        ...(canRecord ? [{ value: "record", label: "الرصد السريع", icon: Zap }] : []),
        ...(!isStudent ? [{ value: "saved", label: "سجل الرصد", icon: ClipboardList }] : []),
        ...(canRecord ? [{ value: "tracking", label: "تتبع نواتج التعلم", icon: Target }] : []),
      ],
    },
    {
      value: "boards", label: "لوحات التنافس", icon: Trophy,
      units: [
        { value: "heroes", label: "أبطال تنافس", icon: Trophy },
        { value: "classes", label: "تنافس الفصول", icon: Users },
        { value: "student", label: "لوحة الطالب", icon: GraduationCap },
      ],
    },
    {
      value: "analysis-group", label: "التحليل والإتقان", icon: BarChart3,
      units: [
        ...(!isStudent ? [{ value: "analysis", label: "تحليل تنافس", icon: BarChart3 }] : []),
        ...(canRecord ? [{ value: "teacher-report", label: "تقرير المعلم", icon: UserRoundCheck }] : []),
      ],
    },
    {
      value: "plan-group", label: "خطط التحسين ونافس", icon: TrendingUp,
      units: [
        ...(!isStudent ? [{ value: "improvement", label: "خطة التحسين", icon: TrendingUp }] : []),
        ...(!isStudent ? [{ value: "nafes-plan", label: "خطة نافس التنفيذية", icon: Rocket }] : []),
      ],
    },
    {
      value: "reports-group", label: "التقارير", icon: Printer,
      units: [
        ...(!isStudent ? [{ value: "reports", label: "التقارير", icon: Printer }] : []),
      ],
    },
    ...(canManage
      ? [{
          value: "manage-group", label: "إدارة المحتوى", icon: Settings2,
          units: [{ value: "manage", label: "إدارة المحتوى", icon: Settings2 }],
        }]
      : []),
  ].filter((g) => g.units.length);

  const unitContent = (tab: string) => (
    <Tabs value={tab} dir="rtl">
      {canRecord && (
        <TabsContent value="record">
          <RecordTab data={data} computed={computed} userId={userId} canManage={canManage} />
        </TabsContent>
      )}
      {!isStudent && (
        <TabsContent value="saved">
          <RecordedIndicatorsTab data={data} />
        </TabsContent>
      )}
      <TabsContent value="heroes">
        <HeroesTab data={data} computed={computed} />
      </TabsContent>
      <TabsContent value="classes">
        <ClassesTab data={data} computed={computed} />
      </TabsContent>
      <TabsContent value="student">
        <StudentTab data={data} computed={computed} />
      </TabsContent>
      {canRecord && (
        <TabsContent value="tracking">
          <OutcomeTrackingTab data={data} userId={userId} canManage={canManage} />
        </TabsContent>
      )}
      {canRecord && (
        <TabsContent value="teacher-report">
          <TeacherNafesReportTab data={data} userId={userId} canManage={canManage} />
        </TabsContent>
      )}
      {!isStudent && (
        <TabsContent value="analysis">
          <TanafasAnalysisTab data={data} />
          <AnalysisTab computed={computed} />
        </TabsContent>
      )}
      {!isStudent && (
        <TabsContent value="improvement">
          <SupportToPlan computed={computed} />
        </TabsContent>
      )}
      {!isStudent && (
        <TabsContent value="nafes-plan">
          <NafesPlanTab data={data} userId={userId} canManage={canManage} />
        </TabsContent>
      )}
      {!isStudent && (
        <TabsContent value="reports">
          <ReportsTab data={data} computed={computed} canManage={canManage} />
        </TabsContent>
      )}
      {canManage && (
        <TabsContent value="manage">
          <ManageTab data={data} userId={userId} />
        </TabsContent>
      )}
    </Tabs>
  );

  return (
    <Module title="تنافس" subtitle={`نتعلم، نتقن، نتنافس، نتميز — ${TANAFAS_SCOPE_LABEL} فقط`}>
      <MasteryPanel computed={computed} />
      <OverviewPanel data={data} computed={computed} />
      <div className="mt-5">
        <UnitHub
          defaultValue={isStudent ? "boards" : "record-group"}
          items={groups.map((g) => ({ value: g.value, label: g.label, icon: g.icon, count: `${g.units.length} وحدة` }))}
        >
          {(group) => {
            const current = groups.find((g) => g.value === group) ?? groups[0]!;
            return current.units.length === 1 ? (
              unitContent(current.units[0]!.value)
            ) : (
              <UnitHub
                key={current.value}
                defaultValue={current.units[0]!.value}
                items={current.units}
              >
                {(tab) => unitContent(tab)}
              </UnitHub>
            );
          }}
        </UnitHub>
      </div>
    </Module>
  );
}

/** تجميع قائمة الدعم حسب الناتج لتفيد حصص الدعم، بلا قطع */
function groupSupportByOutcome(computed: TanafasComputed) {
  const groups = new Map<string, { outcomeId: string; outcomeTitle: string; subjectName: string; entries: TanafasComputed["supportList"] }>();
  for (const e of computed.supportList) {
    const g = groups.get(e.outcomeId) ?? {
      outcomeId: e.outcomeId, outcomeTitle: e.outcomeTitle, subjectName: e.subjectName, entries: [],
    };
    g.entries.push(e);
    groups.set(e.outcomeId, g);
  }
  return [...groups.values()].sort(
    (a, b) => b.entries.length - a.entries.length || a.outcomeTitle.localeCompare(b.outcomeTitle, "ar"),
  );
}

/**
 * لوحة الإتقان العلوية: عدّ النواتج بعددها الحقيقي (الناتج الواحد = 1)،
 * وأعداد الطلاب بأسمائها الصريحة. الضغط على النواتج الناقصة يعرضها ثم
 * أسماء طلابها، والضغط على يحتاجون دعمًا (أقل من 3) يعرضهم جميعهم
 * مجمعين حسب الناتج لحصص الدعم.
 */
function MasteryPanel({ computed }: { computed: TanafasComputed }) {
  const t = computed.totals;
  const [open, setOpen] = useState<"pending" | "support" | null>(null);
  const [openOutcome, setOpenOutcome] = useState<string | null>(null);
  const ring = Math.min(100, Math.max(0, t.outcomeMasteryRate ?? 0));
  const supportGroups = groupSupportByOutcome(computed);
  const card =
    "rounded-xl bg-white/10 px-2 py-2 text-center transition hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60";
  return (
    <section className="mb-5 overflow-hidden rounded-[var(--radius)] border border-[#c9a227]/50 bg-gradient-to-l from-[#0e2f74] to-[#1540a9] p-5 text-white shadow-[0_18px_36px_-24px_rgb(14_47_116/70%)]">
      <div className="flex flex-wrap items-center gap-5">
        <div
          className="grid size-28 shrink-0 place-items-center rounded-full"
          style={{ background: `conic-gradient(#2ec4c6 ${ring * 3.6}deg, rgb(255 255 255 / 18%) 0deg)` }}
          role="img"
          aria-label={`الإتقان من إجمالي النواتج ${formatPercent(t.outcomeMasteryRate)} (${t.masteredOutcomes} من ${t.totalOutcomes})`}
        >
          <div className="grid size-24 place-items-center rounded-full bg-[#0e2f74] text-center">
            <div>
              <p className="text-2xl font-black tabular-nums">{formatPercent(t.outcomeMasteryRate)}</p>
              <p className="text-[11px] text-white/75">إتقان من إجمالي النواتج</p>
              <p className="text-[11px] font-bold text-white/85"><Ratio a={t.masteredOutcomes} b={t.totalOutcomes} /></p>
            </div>
          </div>
        </div>
        <div className="min-w-56 flex-1">
          <h3 className="text-lg font-black">مؤشر إتقان حقيقي</h3>
          <p className="mt-1 text-sm text-white/80">
            النطاق: {TANAFAS_SCOPE_LABEL} فقط ({t.students} طالبًا نشطًا). الناتج يُحسب واحدًا مهما كان عدد طلابه: المتقن اكتمل قياسه لجميع طلاب صفه
            وأتقنه <Num>90%</Num> فأكثر منهم <Paren>تقييم المؤشر <Num>4/5</Num> فأعلى</Paren>. الإتقان من المكتمل قياسه{" "}
            <Num>{formatPercent(t.outcomeMasteryOfCompleteRate)}</Num>{" "}
            <Paren><Ratio a={t.masteredOutcomes} b={t.completeOutcomes} unit="مكتملًا" /></Paren>، واكتمال قياس النواتج{" "}
            <Num>{formatPercent(t.outcomeCoverageRate)}</Num>{" "}
            <Paren><Ratio a={t.completeOutcomes} b={t.totalOutcomes} unit="ناتجًا" /></Paren>.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            <div className={card}>
              <p className="text-xl font-black tabular-nums">{t.totalOutcomes}</p>
              <p className="text-[11px] text-white/75">إجمالي النواتج</p>
            </div>
            <div className={card}>
              <p className="text-xl font-black tabular-nums">{t.masteredOutcomes}</p>
              <p className="text-[11px] text-white/75">ناتج متقن</p>
            </div>
            <div className={card}>
              <p className="text-xl font-black tabular-nums">{t.completeNotMasteredOutcomes}</p>
              <p className="text-[11px] text-white/75">ناتج مكتمل القياس غير متقن</p>
            </div>
            <button
              type="button"
              className={card}
              aria-expanded={open === "pending"}
              onClick={() => setOpen(open === "pending" ? null : "pending")}
            >
              <p className="text-xl font-black tabular-nums">{t.incompleteOutcomes}</p>
              <p className="text-[11px] text-white/75">ناتج لم يكتمل قياسه — اضغط لعرضها</p>
            </button>
            <button
              type="button"
              className={card}
              aria-expanded={open === "support"}
              onClick={() => setOpen(open === "support" ? null : "support")}
            >
              <p className="text-xl font-black tabular-nums">{t.supportStudents}</p>
              <p className="text-[11px] text-white/75">طالب يحتاج دعمًا (أقل من 3) — اضغط لعرضهم</p>
            </button>
          </div>
        </div>
      </div>

      {open === "pending" && (
        <div className="mt-4 border-t border-white/15 pt-3">
          <p className="mb-2 text-sm font-bold">
            نواتج لم يكتمل قياسها ({computed.pendingOutcomes.length} ناتجًا) — اضغط الناتج لعرض
            الطلاب الذين لم يكتمل الرصد لهم
          </p>
          {computed.pendingOutcomes.length ? (
            <ul className="grid gap-2">
              {computed.pendingOutcomes.map((o) => (
                <li key={o.id} className="rounded-xl bg-white/10 px-3 py-2">
                  <button
                    type="button"
                    className="flex w-full flex-wrap items-center justify-between gap-2 text-start"
                    aria-expanded={openOutcome === o.id}
                    onClick={() => setOpenOutcome(openOutcome === o.id ? null : o.id)}
                  >
                    <span className="min-w-0">
                      <b className="block truncate" title={o.title}>{o.title}</b>
                      <span className="block text-xs text-white/75">{o.subject} · {o.grade}</span>
                    </span>
                    <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-xs font-bold tabular-nums">
                      {o.pendingCount} طالبًا لم يكتمل الرصد لهم
                    </span>
                  </button>
                  {openOutcome === o.id && (
                    <ul className="mt-2 grid gap-1.5 border-t border-white/10 pt-2 sm:grid-cols-2">
                      {o.pendingStudents.map((s) => (
                        <li key={s.studentId} className="rounded-lg bg-white/10 px-2.5 py-1.5 text-sm">
                          <b className="block truncate" title={s.studentName}>{s.studentName}</b>
                          <span className="block text-xs text-white/75">
                            {[s.gradeName, s.className].filter(Boolean).join(" / ")} · رُصد{" "}
                            {s.recordedIndicators} من {s.totalIndicators} مؤشرًا
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-white/80">كل النواتج مكتملة القياس.</p>
          )}
        </div>
      )}

      {open === "support" && (
        <div className="mt-4 border-t border-white/15 pt-3">
          <p className="mb-2 text-sm font-bold">
            يحتاجون دعمًا — تقييم أقل من 3 ({t.supportStudents} طالبًا في{" "}
            {supportGroups.length} ناتجًا)، مجمعين حسب الناتج لحصص الدعم
          </p>
          {supportGroups.length ? (
            <div className="grid gap-3">
              {supportGroups.map((g) => (
                <div key={g.outcomeId} className="rounded-xl bg-white/10 px-3 py-2">
                  <p className="flex flex-wrap items-center justify-between gap-2">
                    <b className="min-w-0 truncate" title={g.outcomeTitle}>
                      {g.subjectName}: {g.outcomeTitle}
                    </b>
                    <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-xs font-bold tabular-nums">
                      {g.entries.length} طالبًا
                    </span>
                  </p>
                  <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                    {g.entries.map((e) => (
                      <li key={`${e.studentId}-${e.outcomeId}`} className="rounded-lg bg-white/10 px-2.5 py-1.5 text-sm">
                        <b className="block truncate" title={e.studentName}>{e.studentName}</b>
                        <span className="block text-xs text-white/75">
                          {[e.gradeName, e.className].filter(Boolean).join(" / ")} · أضعف تقييم{" "}
                          {e.weakestScore}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-white/80">لا طالب رُصد له تقييم أقل من 3.</p>
          )}
        </div>
      )}
    </section>
  );
}

/** قائمة الدعم فوق خطة التحسين: جميعهم مجمعين حسب الناتج لتنتقل الأسماء إلى بنود الخطة */
function SupportToPlan({ computed }: { computed: TanafasComputed }) {
  const groups = groupSupportByOutcome(computed);
  if (!computed.supportList.length)
    return (
      <section className="rounded-[var(--radius)] border border-[#c9a227]/45 bg-[#eef5fd] p-4 dark:bg-white/5">
        <h3 className="font-bold text-[#0e2f74] dark:text-[#dbeafe]">خطة التحسين</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          لا طالب رُصد له تقييم أقل من 3 حاليًا ({computed.totals.supportStudents} من{" "}
          {computed.totals.students} طالبًا من {TANAFAS_SCOPE_LABEL}).
        </p>
      </section>
    );
  return (
    <section className="mb-4 rounded-[var(--radius)] border border-[#c9a227]/45 bg-[#eef5fd] p-4 dark:bg-white/5">
      <h3 className="font-bold text-[#0e2f74] dark:text-[#dbeafe]">
        خطة التحسين — ملخص أولًا
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">
        {computed.totals.supportStudents} طالبًا يحتاج دعمًا (تقييم أقل من 3) من{" "}
        {computed.totals.students} طالبًا من {TANAFAS_SCOPE_LABEL}، في {groups.length} ناتجًا. افتح أي ناتج لعرض طلابه،
        وأضف نواتجهم بنودًا في «خطة نافس التنفيذية».
      </p>
      <div className="mt-3 grid gap-2">
        {groups.map((g) => (
          <details key={g.outcomeId} className="rounded-lg border bg-card/70 p-3">
            <summary className="cursor-pointer text-sm font-bold">
              {g.subjectName}: {g.outcomeTitle}{" "}
              <span className="font-normal text-muted-foreground">({g.entries.length} طالبًا)</span>
            </summary>
            <DataTable
              headers={["الطالب", "الصف / الفصل", "أضعف تقييم"]}
              rows={g.entries.map((e) => [
                e.studentName,
                [e.gradeName, e.className].filter(Boolean).join(" / "),
                e.weakestScore,
              ])}
            />
          </details>
        ))}
      </div>
    </section>
  );
}

/** شارة مركز مدمجة: تاج/ميدالية للأوائل ورقم داخل دائرة لما بعدهم */
function RankBadge({ rank }: { rank: number }) {
  if (rank <= 3)
    return (
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#eef5fd] dark:bg-white/10">
        <RankMark rank={rank - 1} />
      </span>
    );
  return (
    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#eef5fd] text-sm font-black tabular-nums text-[#0e2f74] dark:bg-white/10 dark:text-[#dbeafe]">
      {rank}
    </span>
  );
}

const PAGE_SIZE = 25;

/** قائمة المتصدرين بالنقاط: جميع الطلاب بلا قطع، بحث وفلتر فصل وترقيم صفحات */
function StudentLeaderboard({
  data,
  computed,
}: {
  data: TanafasData;
  computed: TanafasComputed;
}) {
  const [search, setSearch] = useState("");
  const [classId, setClassId] = useState("all");
  const [page, setPage] = useState(0);
  const classOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of computed.students)
      if (s.classId) map.set(s.classId, [s.gradeName, s.className].filter(Boolean).join(" / "));
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1], "ar"));
  }, [computed.students]);
  const filtered = computed.students.filter(
    (s) =>
      (classId === "all" || s.classId === classId) &&
      (!search.trim() || s.name.includes(search.trim())),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const rows = filtered.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE);
  const podium = computed.students.filter((s) => s.points > 0).slice(0, 3);
  return (
    <div className="space-y-4">
      <Podium
        rows={podium.map((s) => ({
          name: s.name,
          note: [s.gradeName, s.className].filter(Boolean).join(" / "),
          value: String(s.points),
          unit: "نقطة",
        }))}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <SearchField
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(0);
          }}
          placeholder="ابحث باسم الطالب…"
        />
        <Select
          value={classId}
          onValueChange={(v) => {
            setClassId(v);
            setPage(0);
          }}
        >
          <SelectTrigger aria-label="فلتر الفصل">
            <SelectValue placeholder="كل الفصول" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">كل فصول الثالث والسادس</SelectItem>
            {classOptions.map(([id, name]) => (
              <SelectItem key={id} value={id}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <p className="text-sm text-muted-foreground">
        {TANAFAS_SCOPE_LABEL}: {filtered.length} طالبًا مرتبين بالنقاط
        {pages > 1 && ` — صفحة ${current + 1} من ${pages}`}
      </p>
      {rows.length ? (
        <ol className="divide-y rounded-[var(--radius)] border bg-card">
          {rows.map((s) => (
            <li key={s.id} className="flex items-center gap-3 px-3 py-2.5">
              <RankBadge rank={s.rank} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold" title={s.name}>
                  {s.name}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {[s.gradeName, s.className].filter(Boolean).join(" / ")} ·{" "}
                  <LevelMark levels={data.settings.levels} points={s.points} />
                </p>
              </div>
              <p className="shrink-0 text-end">
                <span className="block text-lg font-black tabular-nums text-primary">{s.points}</span>
                <span className="block text-[11px] text-muted-foreground">نقطة</span>
              </p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">لا طالب يطابق البحث أو الفلتر.</p>
      )}
      {pages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <Button
            variant="outline"
            size="sm"
            disabled={current === 0}
            onClick={() => setPage(current - 1)}
          >
            السابق
          </Button>
          <span className="text-sm tabular-nums">
            {current + 1} / {pages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={current >= pages - 1}
            onClick={() => setPage(current + 1)}
          >
            التالي
          </Button>
        </div>
      )}
    </div>
  );
}

/** قائمة الفصول بالإتقان: منصة تتويج ثم جميع الفصول مرتبة بلا تكرار الرقم */
function ClassLeaderboard({ computed }: { computed: TanafasComputed }) {
  const podium = computed.classes.filter((c) => c.points > 0).slice(0, 3);
  return (
    <div className="space-y-4">
      <Podium
        rows={podium.map((c) => ({
          name: c.name,
          note: `${c.members} طالبًا${c.isMasteredClass ? " · فصل متقن" : ""}`,
          value: formatPercent(c.masteryRate),
          unit: "إتقان من إجمالي أزواج الفصل",
        }))}
      />
      {computed.classes.length ? (
        <ol className="divide-y rounded-[var(--radius)] border bg-card">
          {computed.classes.map((c) => (
            <li key={c.id} className="flex items-center gap-3 px-3 py-2.5">
              <RankBadge rank={c.rank} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold" title={c.name}>
                  {c.name}
                  {c.isMasteredClass && (
                    <span className="ms-2 rounded-full bg-[#CE9A43]/20 px-2 py-0.5 text-xs font-bold text-[#8a6420]">
                      فصل متقن
                    </span>
                  )}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {c.members} طالبًا · اكتمال قياس {formatPercent(c.coverageRate)} ({c.measuredPairs} من{" "}
                  {c.totalPairs} زوج طالب×ناتج) · متوسط {c.average} نقطة · يحتاج دعمًا{" "}
                  {c.supportStudents} طالبًا
                </p>
              </div>
              <p className="shrink-0 text-end">
                <span className="block text-lg font-black tabular-nums text-primary">
                  {formatPercent(c.masteryRate)}
                </span>
                <span className="block text-[11px] text-muted-foreground">إتقان من الإجمالي ({c.mastered} من {c.totalPairs})</span>
              </p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">لا توجد فصول بعد.</p>
      )}
    </div>
  );
}

/** قائمة المعلمين الأعلى رصدًا للنقاط، جميعهم مرتبين */
function TeacherLeaderboard({ computed }: { computed: TanafasComputed }) {
  if (!computed.perTeacher.length)
    return <p className="text-sm text-muted-foreground">لا توجد عمليات رصد بعد.</p>;
  return (
    <ol className="divide-y rounded-[var(--radius)] border bg-card">
      {computed.perTeacher.map((t) => (
        <li key={t.id} className="flex items-center gap-3 px-3 py-2.5">
          <RankBadge rank={t.rank} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-bold" title={t.name}>
              {t.name}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {t.records} سجل رصد · {t.students} طالبًا
            </p>
          </div>
          <p className="shrink-0 text-end">
            <span className="block text-lg font-black tabular-nums text-primary">{t.points}</span>
            <span className="block text-[11px] text-muted-foreground">نقطة مرصودة</span>
          </p>
        </li>
      ))}
    </ol>
  );
}

/**
 * لوحات المتصدرين أيقونات مربعة صغيرة أزرق فاتح منظمة، والضغط عليها
 * يفتح الإحصائيات مرتبة مهيبة تحتها — لا تكديس في الصفحة ولا حذف في العرض
 * (الحذف للإدارة من سجل الرصد).
 */
function OverviewPanel({
  data,
  computed,
}: {
  data: TanafasData;
  computed: TanafasComputed;
}) {
  const [open, setOpen] = useState<"students" | "classes" | "teachers" | null>(null);
  const tiles = [
    {
      value: "students" as const,
      label: "المتصدرون في النقاط",
      count: `${computed.students.length} طالبًا من الثالث والسادس`,
      icon: Trophy,
    },
    {
      value: "classes" as const,
      label: "الفصول الأعلى إتقانًا",
      count: `${computed.classes.length} فصلًا من الثالث والسادس`,
      icon: Users,
    },
    {
      value: "teachers" as const,
      label: "المعلمون الأعلى رصدًا",
      count: `${computed.perTeacher.length} معلمًا`,
      icon: UserRoundCheck,
    },
  ];
  return (
    <div className="space-y-4">
      <Stats
        items={[
          ["الإتقان من إجمالي النواتج", formatPercent(computed.totals.outcomeMasteryRate), `${computed.totals.masteredOutcomes} من ${computed.totals.totalOutcomes} ناتجًا`],
          ["اكتمال قياس النواتج", formatPercent(computed.totals.outcomeCoverageRate), `${computed.totals.completeOutcomes} من ${computed.totals.totalOutcomes} ناتجًا`],
          ["طلاب يحتاجون دعمًا (أقل من 3)", computed.totals.supportStudents, `من ${computed.totals.students} طالبًا من ${TANAFAS_SCOPE_LABEL}`],
          ["مشاركة الطلاب (رُصد لهم مؤشر فأكثر)", formatPercent(computed.totals.participationRate), `${computed.totals.participants} من ${computed.totals.students} طالبًا من ${TANAFAS_SCOPE_LABEL}`],
        ]}
      />
      <div className="grid grid-cols-3 gap-2 sm:gap-3" role="tablist" aria-label="لوحات المتصدرين">
        {tiles.map((tile) => {
          const Icon = tile.icon;
          const active = open === tile.value;
          return (
            <button
              key={tile.value}
              type="button"
              role="tab"
              aria-selected={active}
              aria-expanded={active}
              onClick={() => setOpen(active ? null : tile.value)}
              className={`flex flex-col items-center gap-1.5 rounded-[var(--radius)] border px-2 py-4 text-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
                active
                  ? "border-[#c9a227]/70 bg-gradient-to-b from-[#dbeafe] to-[#eef5fd] shadow-[0_10px_24px_-16px_rgb(14_47_116/60%)] dark:from-white/15 dark:to-white/5"
                  : "border-[#bcd6f5]/70 bg-gradient-to-b from-[#eef5fd] to-[#f7fbff] hover:border-[#c9a227]/50 dark:border-white/10 dark:from-white/10 dark:to-white/5"
              }`}
            >
              <span className="grid size-11 place-items-center rounded-full bg-white text-[#0e2f74] shadow-sm dark:bg-white/15 dark:text-[#dbeafe]">
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="text-sm font-black leading-snug text-[#0e2f74] dark:text-[#dbeafe]">
                {tile.label}
              </span>
              <span className="text-xs tabular-nums text-muted-foreground">{tile.count}</span>
            </button>
          );
        })}
      </div>
      {open === "students" && (
        <section aria-label="المتصدرون في النقاط — جميع الطلاب">
          <StudentLeaderboard data={data} computed={computed} />
        </section>
      )}
      {open === "classes" && (
        <section aria-label="الفصول الأعلى إتقانًا — جميع الفصول">
          <ClassLeaderboard computed={computed} />
        </section>
      )}
      {open === "teachers" && (
        <section aria-label="المعلمون الأعلى رصدًا للنقاط">
          <TeacherLeaderboard computed={computed} />
        </section>
      )}
    </div>
  );
}

const statIcons = [Users, Star, Target, TrendingUp];
function Stats({ items }: { items: [string, string | number, (string | undefined)?][] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {items.map(([label, value, note], i) => {
        const Icon = statIcons[i % statIcons.length]!;
        return (
          <div
            key={label}
            className="flex items-center gap-3 rounded-[var(--radius)] border bg-card p-4"
          >
            <span className="app-icon-tile flex size-11 shrink-0 items-center justify-center rounded-[var(--radius)] border border-primary/20">
              <Icon className="size-5" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block text-sm text-muted-foreground">{label}</span>
              <span className="mt-0.5 block text-2xl font-black tabular-nums">{value}</span>
              {note && <span className="block text-xs tabular-nums text-muted-foreground">{note}</span>}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Podium({ rows }: { rows: { name: string; note: string; value: string; unit: string }[] }) {
  if (!rows.length) return null;
  const top = rows.slice(0, 3);
  // الثاني، الأول، الثالث: الأول في المنتصف وأعلى وأكبر بإطار ذهبي وتاج
  const order = [1, 0, 2].filter((i) => i < top.length);
  return (
    <div className="grid items-end gap-3 sm:grid-cols-3">
      {order.map((i) => {
        const row = top[i]!;
        const first = i === 0;
        return (
          <div
            key={row.name + i}
            className={`rounded-[var(--radius)] border bg-card text-center ${
              first ? "border-2 border-[#CE9A43] p-6 sm:-translate-y-2" : "p-5 sm:mt-6"
            }`}
          >
            <p className="flex justify-center">
              {first ? (
                <Crown className="size-10 text-[#CE9A43]" aria-label="المركز الأول" />
              ) : (
                <Medal
                  className={`size-8 ${i === 1 ? "text-[#8FA3B8]" : "text-[#B07D4F]"}`}
                  aria-label={i === 1 ? "المركز الثاني" : "المركز الثالث"}
                />
              )}
            </p>
            <p className={`mt-2 break-words font-black leading-snug ${first ? "text-lg" : ""}`} title={row.name}>{row.name}</p>
            <p className="text-xs text-muted-foreground">{row.note}</p>
            <p
              className={`mt-2 font-black tabular-nums text-primary ${first ? "text-3xl" : "text-2xl"}`}
            >
              {row.value}
            </p>
            <p className="text-xs text-muted-foreground">{row.unit}</p>
          </div>
        );
      })}
    </div>
  );
}

// ================= الرصد السريع =================
const scoreLabels: Record<number, string> = {
  1: "مقبول",
  2: "جيد",
  3: "جيد جدًا",
  4: "ممتاز",
  5: "متميز",
};
const scoreColors: Record<number, string> = {
  1: "bg-destructive/10 text-destructive border-destructive/40",
  2: "bg-warning/10 text-warning border-warning/40",
  3: "bg-info/10 text-info border-info/40",
  4: "bg-primary/10 text-primary border-primary/40",
  5: "bg-[var(--brand-navy)] text-white border-[#CE9A43]",
};

/** تنسيق يسمح للجمل الطويلة بالنزول إلى سطرين أو ثلاثة بدل قصّها */
const triggerWrap =
  "h-auto min-h-10 items-start py-2 text-right leading-relaxed [&>span]:line-clamp-3 [&>span]:whitespace-normal [&>span]:text-right";
const itemWrap = "whitespace-normal break-words py-2 leading-relaxed";

function RecordedIndicatorsTab({ data }: { data: TanafasData }) {
  const [search, setSearch] = useState("");
  const [teacherId, setTeacherId] = useState("all");
  const teachers = [
    ...new Map(data.achievements.map((a) => [a.teacher_id, a.teacher_name || "—"])).entries(),
  ];
  const students = new Map(data.students.map((s) => [s.id, s]));
  const indicators = new Map(data.indicators.map((i) => [i.id, i]));
  const outcomes = new Map(data.outcomes.map((o) => [o.id, o]));
  const subjects = new Map(data.subjects.map((s) => [s.id, s.name]));
  const rows = data.achievements.filter((a) => {
    if (teacherId !== "all" && a.teacher_id !== teacherId) return false;
    const student = students.get(a.student_id);
    if (!student || !isTanafasTargetStudent(student, data.grades)) return false;
    const indicator = indicators.get(a.indicator_id);
    const outcome = indicator ? outcomes.get(indicator.outcome_id) : undefined;
    return [
      student?.full_name,
      student?.grade_name,
      student?.class_name,
      indicator?.title,
      outcome?.title,
      outcome ? subjects.get(outcome.subject_id) : "",
      a.teacher_name,
    ]
      .join(" ")
      .toLowerCase()
      .includes(search.trim().toLowerCase());
  });
  return (
    <section className="mt-4 space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1">
          <SearchField
            placeholder="بحث بالطالب أو المؤشر أو المادة أو الفصل"
            value={search}
            onChange={setSearch}
          />
        </div>
        <div className="min-w-48">
          <Label>الراصد</Label>
          <Select value={teacherId} onValueChange={setTeacherId}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">جميع الراصدين</SelectItem>
              {teachers.map(([id, name]) => (
                <SelectItem key={id} value={id}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Badge variant="secondary">{rows.length} سجل رصد — {TANAFAS_SCOPE_LABEL} فقط</Badge>
      </div>
      <DataTable
        headers={[
          "الطالب",
          "الصف / الفصل",
          "المادة / الناتج / المؤشر",
          "النقاط",
          "الراصد",
          "تاريخ الرصد",
        ]}
        rows={rows.map((a) => {
          const student = students.get(a.student_id);
          const indicator = indicators.get(a.indicator_id);
          const outcome = indicator ? outcomes.get(indicator.outcome_id) : undefined;
          return [
            student?.full_name || "—",
            [student?.grade_name, student?.class_name].filter(Boolean).join(" / "),
            <div key={a.id} className="space-y-1">
              <p className="text-xs text-muted-foreground">
                {outcome ? subjects.get(outcome.subject_id) : ""} · {outcome?.title}
              </p>
              <p>{indicator?.title || "—"}</p>
            </div>,
            a.points,
            a.teacher_name || "—",
            formatDate(a.achieved_at),
          ];
        })}
      />
    </section>
  );
}

function RecordTab({
  data,
  computed,
  userId,
  canManage,
}: {
  data: TanafasData;
  computed: TanafasComputed;
  userId: string | undefined;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const [gradeId, setGradeId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [subdomainId, setSubdomainId] = useState("");
  const [outcomeId, setOutcomeId] = useState("");
  const [indicatorId, setIndicatorId] = useState("");
  const [manualPoints, setManualPoints] = useState(5);

  const [classId, setClassId] = useState("");
  const [contentSearch, setContentSearch] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  // ربط المعلم بإسناده: لا يرى ولا يرصد إلا مادته المسندة وفصوله فيها.
  // الإدارة (canManage) لها كامل الصلاحية دون إسناد.
  const scopeQuery = useQuery({
    queryKey: ["tanafas-teacher-scope", userId],
    enabled: !canManage && !!userId,
    queryFn: () => fetchTeacherScope(userId!, data.subjects.filter((s) => s.is_active)),
  });
  const scope = canManage ? null : (scopeQuery.data ?? null);
  const restricted = !canManage;
  const allowedSubjectIds = scope ? new Set(scopeSubjectIds(scope)) : null;
  const allowedClassIds = scope
    ? new Set(subjectId ? scopeClassIds(scope, subjectId) : scopeAllClassIds(scope))
    : null;

  const term = contentSearch.trim().toLowerCase();
  const eligibleOutcomes = data.outcomes.filter(
    (o) =>
      o.is_active &&
      isTanafasTargetOutcome(o, data.grades) &&
      (!gradeId || !o.grade_id || o.grade_id === gradeId),
  );
  const eligibleSubdomainIds = new Set(eligibleOutcomes.map((o) => o.subdomain_id).filter(Boolean));
  const eligibleSubjectIds = new Set(eligibleOutcomes.map((o) => o.subject_id));
  const subjects = data.subjects.filter(
    (s) =>
      s.is_active &&
      (!gradeId || eligibleSubjectIds.has(s.id)) &&
      (!restricted || (allowedSubjectIds?.has(s.id) ?? false)),
  );
  const subdomains = data.subdomains
    .filter(
      (d) =>
        d.is_active &&
        (!subjectId || d.subject_id === subjectId) &&
        (!gradeId || eligibleSubdomainIds.has(d.id)),
    )
    .sort((a, b) => a.order_index - b.order_index);
  const outcomes = data.outcomes
    .filter(
      (o) =>
        o.is_active &&
        isTanafasTargetOutcome(o, data.grades) &&
        (!gradeId || !o.grade_id || o.grade_id === gradeId) &&
        (!restricted || (allowedSubjectIds?.has(o.subject_id) ?? false)) &&
        (!subjectId || o.subject_id === subjectId) &&
        (!subdomainId || o.subdomain_id === subdomainId) &&
        (!term ||
          o.title.toLowerCase().includes(term) ||
          data.indicators.some(
            (i) => i.outcome_id === o.id && i.title.toLowerCase().includes(term),
          )),
    )
    .sort((a, b) => a.order_index - b.order_index);
  const indicators = data.indicators
    .filter((i) => i.is_active && i.outcome_id === outcomeId)
    .sort((a, b) => a.order_index - b.order_index);
  const outcome = data.outcomes.find((o) => o.id === outcomeId);
  const activeIndicator = indicators.find((i) => i.id === indicatorId) ?? null;
  /** الرصد إما على مؤشر واحد محدد أو على كل مؤشرات الناتج */
  const indicatorIds = activeIndicator ? [activeIndicator.id] : indicators.map((i) => i.id);
  const inGrade = data.students.filter((s) => s.class_id && s.grade_id === gradeId);
  // صف بلا طلاب = قائمة فارغة صراحة، لا انفتاح صامت على المدرسة كلها
  // والمعلم مقصور على فصوله المسندة في المادة المختارة (أو كل فصوله قبل اختيارها)
  const scopedStudents = (gradeId ? inGrade : data.students.filter((s) => s.class_id)).filter(
    (s) =>
      isTanafasTargetStudent(s, data.grades) &&
      (!restricted || (s.class_id !== null && (allowedClassIds?.has(s.class_id) ?? false))),
  );
  const classes = [
    ...new Map(
      scopedStudents.map((s) => [
        s.class_id ?? "",
        [s.grade_name, s.class_name].filter(Boolean).join(" / "),
      ]),
    ).entries(),
  ].sort((a, b) => a[1].localeCompare(b[1], "ar"));

  /** رصد الناتج كوحدة واحدة: تجميع كل مؤشرات الناتج لكل طالب */
  const doneRows = useMemo(() => {
    const ids = new Set(
      indicatorId
        ? [indicatorId]
        : data.indicators.filter((i) => i.outcome_id === outcomeId).map((i) => i.id),
    );
    const map = new Map<string, { ids: string[]; points: number; owners: Set<string> }>();
    for (const a of data.achievements) {
      if (!ids.has(a.indicator_id)) continue;
      const row = map.get(a.student_id) ?? { ids: [], points: a.points, owners: new Set<string>() };
      row.ids.push(a.id);
      row.owners.add(a.teacher_id);
      row.points = Math.max(row.points, a.points);
      map.set(a.student_id, row);
    }
    return map;
  }, [data.achievements, data.indicators, outcomeId, indicatorId]);
  const students = useMemo(() => {
    const term = search.trim().toLowerCase();
    return scopedStudents
      .filter(
        (s) =>
          (!classId || s.class_id === classId) &&
          (!term || s.full_name.toLowerCase().includes(term) || s.student_number.includes(term)),
      )
      .sort((a, b) => a.full_name.localeCompare(b.full_name, "ar"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.students, gradeId, classId, search, subjectId, scope]);

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  async function submit(ids: string[], score: number) {
    if (!userId || saving) return;
    if (!outcome || !indicatorIds.length) {
      toast.error("اختر ناتج التعلم أولًا");
      return;
    }
    if (!ids.length) {
      toast.error("حدد طالبًا واحدًا على الأقل");
      return;
    }
    if (!Number.isInteger(score) || score < 1 || score > 10) {
      toast.error("النقاط عدد صحيح من 1 إلى 10");
      return;
    }
    if (!outcome.is_active || indicators.some((i) => !i.is_active)) {
      toast.error("هذا المحتوى موقوف — لا يمكن الرصد عليه");
      return;
    }
    if (!isTanafasTargetOutcome(outcome, data.grades)) {
      toast.error("هذا الناتج خارج الصفين الثالث والسادس — تنافس مقصور عليهما");
      return;
    }
    const mismatched = ids
      .map((id) => data.students.find((st) => st.id === id))
      .filter(
        (st) =>
          !st ||
          !isTanafasTargetStudent(st, data.grades) ||
          (outcome.grade_id && st.grade_id !== outcome.grade_id),
      );
    if (mismatched.length) {
      toast.error("يوجد طلاب لا يطابق صفهم صف ناتج التعلم — أُلغي الرصد");
      return;
    }
    try {
      assertRecordingAllowed({
        isAdmin: canManage,
        scope,
        tanafasSubjectId: outcome.subject_id,
        classIds: ids.map(
          (id) => data.students.find((st) => st.id === id)?.class_id ?? null,
        ),
        subjectName: data.subjects.find((s) => s.id === outcome.subject_id)?.name,
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "الرصد خارج إسنادك ممنوع");
      return;
    }
    ids = ids.filter((id) => (doneRows.get(id)?.ids.length ?? 0) < indicatorIds.length);
    if (!ids.length) {
      toast.info("تم رصد هذه المؤشرات مسبقًا؛ احذف النقاط أولًا ثم أعد الرصد.");
      return;
    }
    const scopeLabel = activeIndicator
      ? `المؤشر: ${activeIndicator.title}`
      : `ناتج التعلم بجميع مؤشراته (${indicatorIds.length})`;
    if (
      ids.length > 1 &&
      !(await confirmAction({
        title: "رصد التقييم",
        description: `سيتم منح ${score} نقطة${scoreLabels[score] ? ` (${scoreLabels[score]})` : ""} لعدد ${ids.length} طالب على ${scopeLabel} — النطاق: ${selected.size ? "المحددون فقط" : "كل طلاب القائمة المعروضة"}${classId ? " في الفصل المختار" : ""}.`,
        confirmLabel: "رصد الإنجاز",
        cancelLabel: "إلغاء",
      }))
    )
      return;
    setSaving(true);
    const students = ids.map((id) => ({
      id,
      classId: data.students.find((s) => s.id === id)?.class_id ?? null,
    }));
    const result = await runAction(
      {
        key: `tanafas:${outcomeId}:${indicatorId}:${score}:${ids.join(",").slice(0, 60)}`,
        success: "تم رصد التقييم بنجاح",
        error: "تعذر رصد الإنجاز",
        summary: [
          { label: "ناتج التعلم", value: outcome.title },
          {
            label: "نطاق الرصد",
            value: activeIndicator ? activeIndicator.title : `كل المؤشرات (${indicatorIds.length})`,
          },
          { label: "عدد الطلاب", value: ids.length },
          {
            label: "النقاط",
            value: `${score}${scoreLabels[score] ? ` — ${scoreLabels[score]}` : ""}`,
          },
        ],
      },
      async () => {
        const count = activeIndicator
          ? await awardIndicator({
              indicatorId: activeIndicator.id,
              points: score,
              teacherId: userId,
              students,
            })
          : await awardOutcome({ indicatorIds, points: score, teacherId: userId, students });
        if (!count) throw new Error("تم رصد هذه المؤشرات مسبقًا؛ احذف النقاط أولًا ثم أعد الرصد.");
        return count;
      },
    );
    setSaving(false);
    if (result.ok) {
      setSelected(new Set());
      qc.invalidateQueries({ queryKey: ["tanafas"] });
    }
  }

  async function undo(studentId: string) {
    const row = doneRows.get(studentId);
    if (!row) return;
    if (!canManage && ![...row.owners].every((o) => o === userId)) {
      toast.error("حذف رصد الغير للإدارة فقط");
      return;
    }
    if (!canManage && outcome) {
      try {
        assertRecordingAllowed({
          isAdmin: false,
          scope,
          tanafasSubjectId: outcome.subject_id,
          classIds: [data.students.find((st) => st.id === studentId)?.class_id ?? null],
          subjectName: data.subjects.find((s) => s.id === outcome.subject_id)?.name,
        });
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "الحذف خارج إسنادك ممنوع");
        return;
      }
    }
    if (
      !(await confirmAction({
        title: "حذف التقييم",
        description: "سيتم حذف تقييم هذا الناتج للطالب وخصم نقاطه.",
        confirmLabel: "حذف",
        cancelLabel: "إلغاء",
        destructive: true,
      }))
    )
      return;
    await runAction(
      { key: `tanafas-undo:${studentId}:${outcomeId}`, success: "تم حذف التقييم" },
      () => removeAchievements(row.ids),
    );
    qc.invalidateQueries({ queryKey: ["tanafas"] });
  }

  async function clearAll() {
    if (!canManage) {
      toast.error("حذف تقييمات الجميع للإدارة فقط");
      return;
    }
    const ids = students.flatMap((s) => doneRows.get(s.id)?.ids ?? []);
    if (!ids.length) {
      toast.error("لا توجد تقييمات لحذفها");
      return;
    }
    if (
      !(await confirmAction({
        title: "حذف تقييمات الجميع",
        description: `سيتم حذف ${ids.length} تقييمًا لهذا الناتج.`,
        confirmLabel: "حذف الكل",
        cancelLabel: "إلغاء",
        destructive: true,
      }))
    )
      return;
    await runAction({ key: `tanafas-clear:${outcomeId}`, success: "تم حذف تقييمات الجميع" }, () =>
      removeAchievements(ids),
    );
    setSelected(new Set());
    qc.invalidateQueries({ queryKey: ["tanafas"] });
  }

  const availableStudents = students.filter(
    (s) => (doneRows.get(s.id)?.ids.length ?? 0) < indicatorIds.length,
  );
  const targets = (selected.size ? [...selected] : students.map((s) => s.id)).filter((id) =>
    availableStudents.some((s) => s.id === id),
  );
  const rated = students.length - availableStudents.length;

  /** المدخلات المحفوظة لجميع مؤشرات الناتج المختار — مع التعديل والحذف */
  const savedRows = useMemo(() => {
    const ids = new Map(
      data.indicators.filter((i) => i.outcome_id === outcomeId).map((i) => [i.id, i.title]),
    );
    const byStudent = new Map(data.students.map((s) => [s.id, s]));
    return data.achievements
      .filter((a) => {
        if (!ids.has(a.indicator_id)) return false;
        const st = byStudent.get(a.student_id);
        return (
          !!st &&
          isTanafasTargetStudent(st, data.grades) &&
          (!classId || st.class_id === classId)
        );
      })
      .map((a) => {
        const student = byStudent.get(a.student_id);
        return {
          ...a,
          indicatorTitle: ids.get(a.indicator_id) ?? "",
          studentName: student?.full_name ?? "—",
          className: student
            ? [student.grade_name, student.class_name].filter(Boolean).join(" / ")
            : "",
        };
      })
      .sort((a, b) => a.studentName.localeCompare(b.studentName, "ar"));
  }, [data.achievements, data.indicators, data.students, outcomeId, classId]);

  async function removeRow(id: string) {
    const target = data.achievements.find((a) => a.id === id);
    if (!canManage && target && target.teacher_id !== userId) {
      toast.error("حذف رصد الغير للإدارة فقط");
      return;
    }
    if (!canManage && target && outcome) {
      try {
        assertRecordingAllowed({
          isAdmin: false,
          scope,
          tanafasSubjectId: outcome.subject_id,
          classIds: [target.class_id],
          subjectName: data.subjects.find((s) => s.id === outcome.subject_id)?.name,
        });
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "الحذف خارج إسنادك ممنوع");
        return;
      }
    }
    if (
      !(await confirmAction({
        title: "حذف المُدخل",
        description: "سيتم حذف هذا الرصد وخصم نقاطه.",
        confirmLabel: "حذف",
        cancelLabel: "إلغاء",
        destructive: true,
      }))
    )
      return;
    await runAction({ key: `tanafas-remove:${id}`, success: "تم حذف المُدخل" }, () =>
      removeAchievement(id),
    );
    qc.invalidateQueries({ queryKey: ["tanafas"] });
  }

  if (restricted && scopeQuery.isLoading) return <Loading />;
  if (restricted && scopeQuery.isError)
    return (
      <Empty
        title="تعذر تحميل إسنادك"
        subtitle="لا يمكن الرصد قبل التأكد من مادتك وفصولك المسندة — حدّث الصفحة أو تواصل مع الإدارة."
      />
    );
  if (restricted && scope && !scope.groups.length)
    return (
      <Empty
        title="لا يوجد إسناد مادة وفصول لحسابك في تنافس"
        subtitle={
          scope.unmatched.length
            ? `مادة إسنادك «${scope.unmatched.map((u) => u.subjectName).join("، ")}» لا تطابق أي مادة في تنافس — اطلب من الإدارة تصحيح اسم المادة في الإسناد أو في مواد تنافس.`
            : "اطلب من إدارة المدرسة إسناد مادتك وفصولك من شاشة المعلمين (لكل مادة مجموعة فصول)، ثم عد للرصد."
        }
      />
    );

  return (
    <div className="mt-4 space-y-5">
      {restricted && scope && (
        <p className="rounded-[var(--radius)] border bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
          رصدك مقصور على إسنادك:{" "}
          {scope.groups
            .map(
              (g) =>
                `${g.subjectName} (${g.classIds
                  .map((id) => {
                    const st = data.students.find((s) => s.class_id === id);
                    return st ? `${st.grade_name} / ${st.class_name}` : "فصل مسند";
                  })
                  .join(" + ")})`,
            )
            .join(" · ")}
        </p>
      )}
      <div className="rounded-[var(--radius)] border bg-card p-3">
        <p className="mb-2 text-xs font-bold text-muted-foreground">
          الصف ← المادة / المجال ← المجال الفرعي ← ناتج التعلم ← الفصل
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <Label>الصف</Label>
            <Select
              value={gradeId}
              onValueChange={(v) => {
                setGradeId(v);
                setSubjectId("");
                setSubdomainId("");
                setOutcomeId("");
                setClassId("");
              }}
            >
              <SelectTrigger className={triggerWrap}>
                <SelectValue placeholder="اختر الصف" />
              </SelectTrigger>
              <SelectContent>
                {tanafasTargetGrades(data.grades)
                  .filter(
                    (g) =>
                      g.is_active &&
                      (!restricted ||
                        data.students.some(
                          (st) =>
                            st.grade_id === g.id &&
                            st.class_id !== null &&
                            (allowedClassIds?.has(st.class_id) ?? false),
                        )),
                  )
                  .map((g) => (
                    <SelectItem key={g.id} value={g.id} className={itemWrap}>
                      {g.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>المادة / المجال</Label>
            <Select
              value={subjectId}
              disabled={!gradeId}
              onValueChange={(v) => {
                setSubjectId(v);
                setSubdomainId("");
                setOutcomeId("");
                setClassId("");
                setSelected(new Set());
              }}
            >
              <SelectTrigger className={triggerWrap}>
                <SelectValue placeholder="اختر المجال" />
              </SelectTrigger>
              <SelectContent>
                {subjects.map((s) => (
                  <SelectItem key={s.id} value={s.id} className={itemWrap}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>المجال الفرعي</Label>
            <Select
              value={subdomainId}
              onValueChange={(v) => {
                setSubdomainId(v);
                setOutcomeId("");
              }}
            >
              <SelectTrigger className={triggerWrap}>
                <SelectValue placeholder="اختر المجال الفرعي" />
              </SelectTrigger>
              <SelectContent>
                {subdomains.map((d) => (
                  <SelectItem key={d.id} value={d.id} className={itemWrap}>
                    {d.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Label>ناتج التعلم</Label>
            <Select
              value={outcomeId}
              onValueChange={(v) => {
                setOutcomeId(v);
                setIndicatorId("");
              }}
            >
              <SelectTrigger className={triggerWrap}>
                <SelectValue placeholder="اختر الناتج" />
              </SelectTrigger>
              <SelectContent className="max-w-[min(92vw,42rem)]">
                {outcomes.map((o) => (
                  <SelectItem key={o.id} value={o.id} className={itemWrap}>
                    {o.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Label>المؤشر (رصد كل مؤشر على حدة)</Label>
            <Select
              value={indicatorId || "all"}
              disabled={!outcomeId}
              onValueChange={(v) => {
                setIndicatorId(v === "all" ? "" : v);
                setManualPoints(v === "all" ? 5 : indicators.find((i) => i.id === v)?.points || 5);
              }}
            >
              <SelectTrigger className={triggerWrap}>
                <SelectValue placeholder="اختر المؤشر" />
              </SelectTrigger>
              <SelectContent className="max-w-[min(92vw,42rem)]">
                <SelectItem value="all" className={itemWrap}>
                  كل مؤشرات الناتج ({indicators.length})
                </SelectItem>
                {indicators.map((i, idx) => (
                  <SelectItem key={i.id} value={i.id} className={itemWrap}>
                    {idx + 1}. {i.title} — {i.points} نقطة
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>الفصل</Label>
            <Select value={classId} onValueChange={setClassId}>
              <SelectTrigger className={triggerWrap}>
                <SelectValue placeholder="اختر الفصل" />
              </SelectTrigger>
              <SelectContent>
                {classes.length ? (
                  classes.map(([id, name]) => (
                    <SelectItem key={id} value={id} className={itemWrap}>
                      {name}
                    </SelectItem>
                  ))
                ) : (
                  <div className="p-2 text-xs text-muted-foreground">لا توجد فصول مسجلة</div>
                )}
              </SelectContent>
            </Select>
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <Label>بحث سريع في نواتج التعلم والمؤشرات</Label>
            <div className="relative">
              <Search className="absolute right-3 top-2.5 size-4 text-muted-foreground" />
              <Input
                className="pr-9"
                placeholder="اكتب جزءًا من ناتج التعلم أو المؤشر"
                value={contentSearch}
                onChange={(e) => setContentSearch(e.target.value)}
              />
            </div>
          </div>
        </div>
        {outcomeId && (
          <div className="mt-3 rounded-[var(--radius)] border bg-muted/40 p-3">
            <p className="mb-2 text-xs font-bold text-muted-foreground">
              مؤشرات هذا الناتج ({indicators.length}) — اضغط على المؤشر لرصده وحده
            </p>
            {indicators.length ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {indicators.map((i, idx) => {
                  const done = data.achievements.filter(
                        (a) =>
                          a.indicator_id === i.id &&
                          data.students.some(
                            (st) =>
                              st.id === a.student_id &&
                              isTanafasTargetStudent(st, data.grades),
                          ),
                      ).length;
                  const active = indicatorId === i.id;
                  return (
                    <button
                      type="button"
                      key={i.id}
                      onClick={() => {
                        setIndicatorId(active ? "" : i.id);
                        setManualPoints(active ? 5 : i.points || 5);
                      }}
                      className={`rounded-[var(--radius)] border p-3 text-right leading-relaxed transition ${active ? "border-primary bg-primary/10 ring-2 ring-primary/30" : "bg-card hover:bg-muted"}`}
                    >
                      <span
                        className="block text-sm font-bold"
                        style={{
                          display: "-webkit-box",
                          WebkitLineClamp: 3,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                        }}
                      >
                        {idx + 1}. {i.title}
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {i.points} نقطة · تم رصده لـ {done} طالب
                        {active ? " · محدد للرصد" : ""}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                لا توجد مؤشرات محفوظة لهذا الناتج — أضفها من إدارة المحتوى.
              </p>
            )}
          </div>
        )}
        {outcome && (
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            الناتج المختار: <span className="font-bold text-foreground">{outcome.title}</span> —{" "}
            {activeIndicator ? (
              <>
                الرصد الآن على المؤشر:{" "}
                <span className="font-bold text-foreground">{activeIndicator.title}</span> بنقاطه
                المستقلة.
              </>
            ) : (
              <>يُرصد التقييم على جميع مؤشراته ({indicators.length}) دفعة واحدة.</>
            )}
          </p>
        )}
      </div>

      {!outcomeId || !indicators.length ? (
        <Empty
          title="اختر ناتج التعلم للبدء"
          subtitle="الصف ← المادة / المجال ← المجال الفرعي ← ناتج التعلم ← رصد الطلاب."
        />
      ) : (
        <>
          <div className="space-y-3 rounded-[var(--radius)] border bg-muted/40 p-3">
            <SearchField
              placeholder="بحث باسم الطالب أو رقمه"
              value={search}
              onChange={setSearch}
            />
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelected(new Set(availableStudents.map((s) => s.id)))}
              >
                تحديد الجميع
              </Button>
              <Button variant="outline" size="sm" onClick={() => setSelected(new Set())}>
                مسح التحديد
              </Button>
              <Button
                size="sm"
                disabled={saving || !targets.length}
                onClick={() => submit(targets, 5)}
              >
                <Sparkles className="size-4" /> منح ٥ {selected.size ? "للمحددين" : "للكل في القائمة"}
                {selected.size ? ` (${selected.size})` : ""}
              </Button>
              {canManage && (
                <Button size="sm" variant="destructive" onClick={clearAll}>
                  <Trash2 className="size-4" /> حذف تقييمات الجميع
                </Button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <Button
                  key={n}
                  size="sm"
                  variant="outline"
                  disabled={saving || !targets.length}
                  className={scoreColors[n]}
                  onClick={() => submit(targets, n)}
                >
                  {n} · {scoreLabels[n]}
                </Button>
              ))}
            </div>
            <div className="flex flex-wrap items-end gap-2 rounded-[var(--radius)] border bg-card p-3">
              <div className="min-w-32">
                <Label>نقاط يدوية</Label>
                <Input
                  type="number"
                  min={1}
                  max={10}
                  value={manualPoints}
                  onChange={(e) =>
                    setManualPoints(Math.min(10, Math.max(1, Number(e.target.value) || 1)))
                  }
                />
              </div>
              <Button
                size="sm"
                disabled={saving || !targets.length}
                onClick={() => submit(targets, manualPoints)}
              >
                <Sparkles className="size-4" /> منح {manualPoints} نقطة
                {selected.size ? ` (${selected.size})` : " للجميع"}
              </Button>
              <p className="w-full text-xs text-muted-foreground">
                {activeIndicator
                  ? `النقاط تُمنح على المؤشر المحدد وحده (افتراضيًا ${activeIndicator.points || 5} نقاط).`
                  : "النقاط تُمنح على جميع مؤشرات الناتج — اختر مؤشرًا لرصده وحده."}
              </p>
            </div>
            <p className="text-xs text-muted-foreground">
              التقييم من ١ (مقبول) إلى ٥ (متميز)، أو أدخل النقاط يدويًا. يُطبَّق على الطلاب المحددين، أو
              على جميع طلاب القائمة عند عدم التحديد.
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {students.map((s) => {
              const row = doneRows.get(s.id);
              const checked = selected.has(s.id);
              return (
                <div
                  key={s.id}
                  className={`rounded-[var(--radius)] border p-3 ${row ? "border-primary/50 bg-primary/5" : checked ? "border-primary bg-muted" : "bg-card"}`}
                >
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-right"
                      onClick={() => toggle(s.id)}
                    >
                      <span className="block break-words font-bold leading-relaxed">
                        {s.full_name}
                      </span>
                      <span className="block break-words text-xs leading-relaxed text-muted-foreground">
                        {s.student_number} ·{" "}
                        {[s.grade_name, s.class_name].filter(Boolean).join(" / ")}
                      </span>
                    </button>
                    {row && (
                      <>
                        <Badge variant="secondary" className="shrink-0">
                          {row.points} · {scoreLabels[row.points] ?? "—"}
                        </Badge>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="shrink-0"
                          onClick={() => undo(s.id)}
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      </>
                    )}
                  </div>
                  <div className="mt-2 grid grid-cols-5 gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Button
                        key={n}
                        size="sm"
                        variant="outline"
                        disabled={saving || !availableStudents.some((a) => a.id === s.id)}
                        onClick={() => submit([s.id], n)}
                        className={`rounded-[calc(var(--radius)-4px)] border py-1.5 text-sm font-bold transition ${row?.points === n ? scoreColors[n] : "bg-background text-muted-foreground hover:bg-muted"}`}
                      >
                        {n}
                      </Button>
                    ))}
                  </div>
                </div>
              );
            })}
            {!students.length && (
              <p className="text-sm text-muted-foreground">لا يوجد طلاب مطابقون.</p>
            )}
          </div>
          <Stats
            items={[
              ["طلاب القائمة", students.length],
              ["تم تقييمهم", rated],
              ["المتبقون", students.length - rated],
              ["المحددون", selected.size],
            ]}
          />
          <p className="text-xs text-muted-foreground">
            إجمالي نقاط البرنامج حتى الآن: {computed.totals.points} نقطة.
          </p>
          <section className="rounded-[var(--radius)] border bg-card p-3">
            <h3 className="mb-2 flex items-center gap-2 text-sm font-bold">
              <Save className="size-4 text-primary" /> المدخلات المحفوظة لهذا الناتج (
              {savedRows.length})
            </h3>
            {savedRows.length ? (
              <div className="space-y-2">
                {savedRows.map((row) => (
                  <div key={row.id} className="rounded-[var(--radius)] border p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="break-words font-bold leading-relaxed">{row.studentName}</p>
                        <p className="break-words text-xs leading-relaxed text-muted-foreground">
                          {row.className} · {row.indicatorTitle}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(row.achieved_at).toLocaleString("ar-SA")} · الراصد:{" "}
                          {row.teacher_name || "—"}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="secondary">
                          {row.points} · {scoreLabels[row.points] ?? "—"}
                        </Badge>
                        <Button size="icon" variant="ghost" onClick={() => removeRow(row.id)}>
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                لا توجد مدخلات محفوظة بعد لهذا الناتج.
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}

// ================= أبطال تنافس =================
function HeroesTab({ data, computed }: { data: TanafasData; computed: TanafasComputed }) {
  const top = computed.students;

  const heroesReport = () => {
    const headers = ["المركز", "الاسم", "الصف / الفصل", "المؤشرات", "النقاط", "المستوى والشارات"];
    const rows: (string | number)[][] = [];
    rows.push(["", "أبطال الطلاب", "", "", "", ""]);
    top.forEach((s) => {
      const level = levelFor(s.points, data.settings.levels);
      const badges =
        earnedBadges(s, data.badges)
          .map((b) => b.title)
          .join(" · ") || "—";
      rows.push([
        s.rank,
        s.name,
        [s.gradeName, s.className].filter(Boolean).join(" / "),
        s.achieved,
        s.points,
        `${level.name} — ${badges}`,
      ]);
    });
    rows.push(["", "أبطال الفصول", "", "", "", ""]);
    computed.classes.forEach((c) => {
      rows.push([
        c.rank,
        c.name,
        `${c.members} طالب · ${c.participants} مشارك`,
        c.achieved,
        c.points,
        `متوسط ${c.average} — الأعلى: ${c.top || "—"}`,
      ]);
    });
    return {
      title: "لوحة أبطال تنافس — الطلاب والفصول",
      headers,
      rows,
      summary: [
        `النطاق: ${TANAFAS_SCOPE_LABEL} فقط — ${computed.totals.students} طالبًا نشطًا`,
        `المشاركون: ${computed.totals.participants} من ${computed.totals.students} طالبًا من ${TANAFAS_SCOPE_LABEL} (${formatPercent(computed.totals.participationRate)})`,
        `المؤشرات المنجزة: ${computed.totals.achieved}`,
        `إجمالي النقاط: ${computed.totals.points}`,
        `النواتج: إجمالي ${computed.totals.totalOutcomes} = متقن ${computed.totals.masteredOutcomes} + مكتمل غير متقن ${computed.totals.completeNotMasteredOutcomes} + لم يكتمل قياسه ${computed.totals.incompleteOutcomes} — الإتقان من الإجمالي: ${formatPercent(computed.totals.outcomeMasteryRate)} (${computed.totals.masteredOutcomes} من ${computed.totals.totalOutcomes}) — الإتقان من المكتمل قياسه: ${formatPercent(computed.totals.outcomeMasteryOfCompleteRate)} (${computed.totals.masteredOutcomes} من ${computed.totals.completeOutcomes}) — اكتمال القياس: ${formatPercent(computed.totals.outcomeCoverageRate)} (${computed.totals.completeOutcomes} من ${computed.totals.totalOutcomes})`,
      ],
    };
  };

  return (
    <div className="mt-4 space-y-5">
      <div className="flex flex-wrap justify-end gap-2">
        <Button onClick={() => downloadOfficialReport(heroesReport())}>
          <FileDown /> تصدير لوحة الأبطال PDF
        </Button>
        <Button variant="outline" onClick={() => printOfficialReport(heroesReport())}>
          <Printer /> طباعة
        </Button>
      </div>
      <Stats
        items={[
          ["الطلاب المشاركون", computed.totals.participants, `من ${computed.totals.students} طالبًا من ${TANAFAS_SCOPE_LABEL}`],
          ["إجمالي النقاط", computed.totals.points],
          ["المؤشرات المنجزة", computed.totals.achieved],
          ["اكتمال رصد المؤشرات", formatPercent(computed.totals.completionRate), `${computed.totals.achieved} من ${computed.totals.requiredPairs} زوج طالب×مؤشر`],
        ]}
      />
      <StudentLeaderboard data={data} computed={computed} />
      <section>
        <h3 className="mb-3 flex items-center gap-2 font-bold">
          <BookOpen className="size-5 text-primary" /> أبطال المواد
        </h3>
        <div className="grid gap-3 sm:grid-cols-3">
          {computed.perSubject.map((sub) => {
            const leader = [...computed.students].sort(
              (a, b) => (b.bySubject[sub.id] ?? 0) - (a.bySubject[sub.id] ?? 0),
            )[0];
            return (
              <div key={sub.id} className="rounded-[var(--radius)] border bg-card p-4">
                <p className="app-icon-tile flex size-11 items-center justify-center rounded-[var(--radius)] border border-primary/20">
                  <BookOpen className="size-5" aria-hidden />
                </p>
                <p className="font-bold">{sub.name}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {sub.points} نقطة · {sub.count} مؤشر
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  النطاق: {sub.scopeLabel} ({sub.targetStudents} طالبًا) · {sub.outcomes} ناتجًا
                </p>
                <p className="mt-2 text-sm">
                  البطل: <b>{leader && (leader.bySubject[sub.id] ?? 0) > 0 ? leader.name : "—"}</b>
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function ClassesTab({ data, computed }: { data: TanafasData; computed: TanafasComputed }) {
  return (
    <div className="mt-4 space-y-5">
      <ClassLeaderboard computed={computed} />
      <ClassBoard data={data} computed={computed} />
    </div>
  );
}

// ================= اللوحة الفصلية =================
function ClassBoard({ data, computed }: { data: TanafasData; computed: TanafasComputed }) {
  const [classId, setClassId] = useState(computed.classes[0]?.id ?? "");
  const current = computed.classes.find((c) => c.id === classId) ?? computed.classes[0];
  const activeId = current?.id ?? "";

  const students = useMemo(
    () => computed.students.filter((s) => s.classId === activeId),
    [computed.students, activeId],
  );
  const topIndicators = useMemo(() => {
    const counts = new Map<string, number>();
    const classStudentIds = new Set(students.map((st) => st.id));
    for (const a of computed.achievements) {
      if (!classStudentIds.has(a.student_id)) continue;
      counts.set(a.indicator_id, (counts.get(a.indicator_id) ?? 0) + 1);
    }
    const masteredCounts = new Map<string, number>();
    for (const a of computed.achievements) {
      if (!classStudentIds.has(a.student_id)) continue;
      if (isMasteredScore(a.points)) masteredCounts.set(a.indicator_id, (masteredCounts.get(a.indicator_id) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([id, count]) => {
        const indicator = data.indicators.find((i) => i.id === id);
        const outcome = data.outcomes.find((o) => o.id === indicator?.outcome_id);
        const subject = data.subjects.find((su) => su.id === outcome?.subject_id);
        return {
          id,
          title: indicator?.title ?? "—",
          subject: subject ? subject.name : "—",
          outcome: outcome?.title ?? "—",
          count,
          mastered: masteredCounts.get(id) ?? 0,
          rate: students.length ? Math.round(((masteredCounts.get(id) ?? 0) / students.length) * 1000) / 10 : null,
        };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [computed.achievements, data, activeId, students.length]);

  if (!computed.classes.length)
    return <Empty title="لا توجد بيانات فصول" subtitle="ابدأ برصد إنجازات المؤشرات." />;

  const report = {
    title: `اللوحة الفصلية في تنافس — ${current?.name ?? ""}`,
    headers: ["المركز", "الطالب", "رقم الطالب", "المؤشرات", "النقاط", "المستوى"],
    rows: students.map(
      (s, i) =>
        [
          i + 1,
          s.name,
          s.number,
          s.achieved,
          s.points,
          levelFor(s.points, data.settings.levels).name,
        ] as (string | number)[],
    ),
    summary: [
      `مجموع نقاط الفصل: ${current?.points ?? 0}`,
      `عدد طلاب الفصل: ${current?.members ?? 0} طالبًا من ${TANAFAS_SCOPE_LABEL}`,
      `المشاركون: ${current?.participants ?? 0}`,
      `متوسط النقاط: ${current?.average ?? 0}`,
      `إتقان الفصل من إجمالي أزواجه: ${formatPercent(current?.masteryRate)} (${current?.mastered ?? 0} من ${current?.totalPairs ?? 0} زوج طالب×ناتج) — الإتقان من المكتمل قياسه: ${formatPercent(current?.masteryOfMeasuredRate)} (${current?.mastered ?? 0} من ${current?.measuredPairs ?? 0}) — اكتمال القياس: ${formatPercent(current?.coverageRate)} (${current?.measuredPairs ?? 0} من ${current?.totalPairs ?? 0})${current?.isMasteredClass ? " — فصل متقن" : ""}`,
    ],
  };

  return (
    <section className="rounded-[var(--radius)] border bg-card p-4">
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1">
          <Label>اللوحة الفصلية</Label>
          <Select value={activeId} onValueChange={setClassId}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {computed.classes.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button onClick={() => downloadOfficialReport(report)}>
          <FileDown /> PDF
        </Button>
        <Button variant="outline" onClick={() => printOfficialReport(report)}>
          <Printer /> طباعة
        </Button>
      </div>
      <Stats
        items={[
          ["مجموع نقاط الفصل", current?.points ?? 0],
          ["عدد طلاب الفصل", current?.members ?? 0, TANAFAS_SCOPE_LABEL],
          ["المشاركون", current?.participants ?? 0],
          ["متوسط النقاط", current?.average ?? 0],
        ]}
      />
      <div className="mt-4 grid gap-5 lg:grid-cols-2">
        <Panel
          title="ترتيب طلاب الفصل"
          headers={["المركز", "الطالب", "المؤشرات", "النقاط", "المستوى"]}
          rows={students.map((s, i) => [
            i + 1,
            s.name,
            s.achieved,
            s.points,
            levelFor(s.points, data.settings.levels).name,
          ])}
        />
        <Panel
          title="أعلى المؤشرات إنجازًا في الفصل"
          headers={["المؤشر", "المادة", "طلاب متقنون", "إتقان الطلاب %"]}
          rows={topIndicators.map((i) => [i.title, i.subject, `${i.mastered} من ${students.length}`, formatPercent(i.rate)])}
        />
      </div>
    </section>
  );
}

// ================= لوحة الطالب =================
function StudentTab({ data, computed }: { data: TanafasData; computed: TanafasComputed }) {
  const [studentId, setStudentId] = useState("");
  const [search, setSearch] = useState("");
  const [gradeName, setGradeName] = useState("all");
  const [classId, setClassId] = useState("all");
  const gradeNames = [...new Set(computed.students.map((s) => s.gradeName).filter(Boolean))];
  const classOptions = [
    ...new Map(
      computed.students
        .filter((s) => gradeName === "all" || s.gradeName === gradeName)
        .filter((s) => s.classId)
        .map((s) => [s.classId!, [s.gradeName, s.className].filter(Boolean).join(" / ")]),
    ).entries(),
  ];
  const options = computed.students
    .filter((s) => gradeName === "all" || s.gradeName === gradeName)
    .filter((s) => classId === "all" || s.classId === classId)
    .filter(
      (s) => !search.trim() || s.name.includes(search.trim()) || s.number.includes(search.trim()),
    )
    .slice(0, 100);
  const stat = computed.students.find((s) => s.id === studentId);
  const rank = stat?.rank ?? 0;
  const classPeers = stat ? computed.students.filter((s) => s.classId === stat.classId) : [];
  const gradePeers = stat ? computed.students.filter((s) => s.gradeName === stat.gradeName) : [];
  const badges = earnedBadges(stat, data.badges);
  const level = stat ? levelFor(stat.points, data.settings.levels) : null;
  const rows = stat ? computed.achievements.filter((a) => a.student_id === stat.id) : [];
  const indicatorTitle = (id: string) => data.indicators.find((i) => i.id === id)?.title ?? "مؤشر";

  return (
    <div className="mt-4 space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Label>الصف</Label>
          <Select
            value={gradeName}
            onValueChange={(v) => {
              setGradeName(v);
              setClassId("all");
              setStudentId("");
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">الصفان الثالث والسادس</SelectItem>
              {gradeNames.map((g) => (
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
              setStudentId("");
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الفصول</SelectItem>
              {classOptions.map(([id, name]) => (
                <SelectItem key={id} value={id}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>بحث بالاسم</Label>
          <SearchField placeholder="اسم الطالب أو رقمه" value={search} onChange={setSearch} />
        </div>
        <div>
          <Label>الطالب</Label>
          <Select value={studentId} onValueChange={setStudentId}>
            <SelectTrigger>
              <SelectValue placeholder="اختر الطالب" />
            </SelectTrigger>
            <SelectContent>
              {options.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name} — {s.className}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {!stat ? (
        <Empty title="اختر طالبًا" subtitle="ستظهر نقاطه ومستواه وشاراته وترتيبه." />
      ) : (
        <>
          <div className="rounded-[var(--radius)] border bg-gradient-to-l from-primary/10 to-transparent p-5">
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Trophy className="size-4 text-primary" /> إنجازي في تنافس
            </p>
            <h3 className="text-2xl font-black">{stat.name}</h3>
            <p className="mt-1 text-sm">
              {[stat.gradeName, stat.className].filter(Boolean).join(" / ")} · المستوى:{" "}
              <b>{level && <LevelMark levels={data.settings.levels} points={stat.points} />}</b>
            </p>
          </div>
          <Stats
            items={[
              ["إجمالي النقاط", stat.points],
              ["المؤشرات المنجزة", stat.achieved],
              ["المؤشرات المتبقية", Math.max(stat.requiredIndicators - stat.achieved, 0)],
              ["اكتمال رصد المؤشرات", formatPercent(stat.completionRate), `${stat.achieved} من ${stat.requiredIndicators} مؤشرًا`],
              ["إتقان نواتجه من الإجمالي", formatPercent(stat.masteryRate), `${stat.masteredOutcomes} من ${stat.totalOutcomes} ناتجًا`],
              ["نواتج أتقنها", stat.masteredOutcomes],
              ["نواتج تحتاج دعمًا (أقل من 3)", stat.supportOutcomes],
              ["نواتج قريبة من الإتقان", stat.nearOutcomes],
              ["نواتج لم يكتمل قياسها", stat.unmeasuredOutcomes],
              ["الترتيب في تنافس (الثالث والسادس)", `${rank} من ${computed.students.length}`],
              [
                "الترتيب في الصف",
                `${gradePeers.findIndex((s) => s.id === stat.id) + 1} من ${gradePeers.length}`,
              ],
              [
                "الترتيب في الفصل",
                `${classPeers.findIndex((s) => s.id === stat.id) + 1} من ${classPeers.length}`,
              ],
              [
                "أعلى مادة",
                computed.perSubject
                  .map((s) => ({ name: s.name, v: stat.bySubject[s.id] ?? 0 }))
                  .sort((a, b) => b.v - a.v)[0]?.name ?? "—",
              ],
            ]}
          />
          <section>
            <h3 className="mb-2 flex items-center gap-2 font-bold">
              <Award className="size-5 text-primary" /> شارات الإنجاز
            </h3>
            <div className="flex flex-wrap gap-2">
              {data.badges
                .filter((b) => b.is_active)
                .map((b) => {
                  const earned = badges.some((e) => e.id === b.id);
                  return (
                    <div
                      key={b.id}
                      className={`rounded-[var(--radius)] border p-3 text-center ${earned ? "border-primary bg-card" : "bg-muted/40 opacity-60"}`}
                    >
                      <p className="flex justify-center">
                        {earned ? (
                          <Award className="size-7 text-primary" aria-hidden />
                        ) : (
                          <Lock className="size-7 text-muted-foreground" aria-hidden />
                        )}
                      </p>
                      <p className="text-sm font-bold">{b.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {b.description ?? conditionLabels[b.condition_type]}
                      </p>
                    </div>
                  );
                })}
            </div>
          </section>
          <DataTable
            headers={["التاريخ", "المؤشر", "النقاط", "الراصد"]}
            rows={rows.map((a) => [
              formatDate(a.achieved_at),
              indicatorTitle(a.indicator_id),
              a.points,
              a.teacher_name || "—",
            ])}
          />
        </>
      )}
    </div>
  );
}

// ================= التحليل =================
function AnalysisTab({ computed }: { computed: TanafasComputed }) {
  const byMastery = [...computed.perIndicator].sort(
    (a, b) => (b.masteryRate ?? -1) - (a.masteryRate ?? -1),
  );
  const best = byMastery.slice(0, 10);
  const weakest = byMastery.slice(-10).reverse();
  const needSupport = computed.supportList;
  const advanced = computed.students.filter((s) => s.points > 0).slice(0, 10);
  const weakClasses = [...computed.classes].reverse().slice(0, 5);
  return (
    <div className="mt-4 space-y-5">
      <Stats
        items={[
          ["الإتقان من إجمالي النواتج", formatPercent(computed.totals.outcomeMasteryRate), `${computed.totals.masteredOutcomes} من ${computed.totals.totalOutcomes} ناتجًا`],
          ["الإتقان من المكتمل قياسه", formatPercent(computed.totals.outcomeMasteryOfCompleteRate), `${computed.totals.masteredOutcomes} من ${computed.totals.completeOutcomes} مكتملًا`],
          ["اكتمال قياس النواتج", formatPercent(computed.totals.outcomeCoverageRate), `${computed.totals.completeOutcomes} من ${computed.totals.totalOutcomes} ناتجًا`],
          ["مكتمل غير متقن", computed.totals.completeNotMasteredOutcomes, `من ${computed.totals.totalOutcomes} ناتجًا`],
          ["لم يكتمل قياسه", computed.totals.incompleteOutcomes, `من ${computed.totals.totalOutcomes} ناتجًا`],
          ["طلاب يحتاجون دعمًا (أقل من 3)", computed.totals.supportStudents, `من ${computed.totals.students} طالبًا من ${TANAFAS_SCOPE_LABEL}`],
          ["مشاركة الطلاب (رُصد لهم مؤشر فأكثر)", formatPercent(computed.totals.participationRate), `${computed.totals.participants} من ${computed.totals.students} طالبًا من ${TANAFAS_SCOPE_LABEL}`],
        ]}
      />
      <Stats
        items={[
          ["مؤشرات منجزة بالكامل", computed.indicatorStatus.done.length],
          ["مؤشرات تحتاج متابعة", computed.indicatorStatus.follow.length],
          ["مؤشرات لم تُرصد", computed.indicatorStatus.none.length],
        ]}
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel
          title="المؤشرات الأعلى إتقانًا"
          headers={["المؤشر", "المادة", "طلاب متقنون من الإجمالي", "الإتقان من الإجمالي %", "الإتقان من المرصود %"]}
          rows={best.map((i) => [i.title, i.subject, `${i.mastered} من ${i.total}`, formatPercent(i.masteryRate), `${formatPercent(i.masteryOfMeasuredRate)} (${i.mastered} من ${i.covered})`])}
        />
        <Panel
          title="المؤشرات الأقل إتقانًا"
          headers={["المؤشر", "المادة", "طلاب متقنون من الإجمالي", "الإتقان من الإجمالي %", "الإتقان من المرصود %"]}
          rows={weakest.map((i) => [i.title, i.subject, `${i.mastered} من ${i.total}`, formatPercent(i.masteryRate), `${formatPercent(i.masteryOfMeasuredRate)} (${i.mastered} من ${i.covered})`])}
        />
        <Panel
          title="الطلاب المتقدمون"
          headers={["الطالب", "الفصل", "النقاط"]}
          rows={advanced.map((s) => [s.name, s.className, s.points])}
        />
        <Panel
          title="طلاب يحتاجون دعمًا (تقييم أقل من 3) — جميعهم"
          headers={["الطالب", "الفصل", "الناتج", "أضعف تقييم"]}
          rows={needSupport.map((e) => [
            e.studentName,
            [e.gradeName, e.className].filter(Boolean).join(" / "),
            e.outcomeTitle,
            e.weakestScore,
          ])}
        />
        <Panel
          title="الفصول الأعلى أداءً"
          headers={["الفصل", "الإتقان من الإجمالي % (متقن من الكل)", "اكتمال القياس %", "المتوسط"]}
          rows={computed.classes.slice(0, 5).map((c) => [c.name, `${formatPercent(c.masteryRate)} (${c.mastered} من ${c.totalPairs})`, `${formatPercent(c.coverageRate)} (${c.measuredPairs} من ${c.totalPairs})`, c.average])}
        />
        <Panel
          title="فصول تحتاج تدخلًا"
          headers={["الفصل", "الإتقان من الإجمالي % (متقن من الكل)", "اكتمال القياس %", "المتوسط"]}
          rows={weakClasses.map((c) => [c.name, `${formatPercent(c.masteryRate)} (${c.mastered} من ${c.totalPairs})`, `${formatPercent(c.coverageRate)} (${c.measuredPairs} من ${c.totalPairs})`, c.average])}
        />
        <Panel
          title="المعلمون الأعلى رصدًا للنقاط"
          headers={["المركز", "المعلم", "النقاط", "سجلات", "طلاب"]}
          rows={computed.perTeacher
            .slice(0, 10)
            .map((t) => [t.rank, t.name, t.points, t.records, t.students])}
        />
        <Panel
          title="مؤشرات تحتاج متابعة (قلة الرصد)"
          headers={["المؤشر", "المادة", "مرصود لـ", "اكتمال الرصد %", "الفصول المتبقية"]}
          rows={computed.indicatorStatus.follow
            .slice(0, 10)
            .map((i) => [
              i.title,
              i.subject,
              `${i.covered} من ${i.total}`,
              formatPercent(i.rate),
              i.pendingClasses.length
                ? i.pendingClasses.map((c) => `${c.name} (${c.covered}/${c.total})`).join("، ")
                : "—",
            ])}
        />
        <Panel
          title="مؤشرات لم تُرصد إطلاقًا"
          headers={["المؤشر", "ناتج التعلم", "المادة", "الصف"]}
          rows={computed.indicatorStatus.none
            .slice(0, 10)
            .map((i) => [i.title, i.outcome, i.subject, i.grade])}
        />
        <Panel
          title="مؤشرات منجزة بالكامل"
          headers={["المؤشر", "المادة", "النقاط المرصودة"]}
          rows={computed.indicatorStatus.done
            .slice(0, 10)
            .map((i) => [i.title, i.subject, i.recordedPoints])}
        />
      </div>
    </div>
  );
}

function Panel({
  title,
  headers,
  rows,
}: {
  title: string;
  headers: string[];
  rows: (string | number)[][];
}) {
  return (
    <section className="rounded-[var(--radius)] border bg-card p-4">
      <h3 className="mb-3 font-bold">{title}</h3>
      <DataTable headers={headers} rows={rows} />
    </section>
  );
}

// ================= التقارير =================
function ReportsTab({
  data,
  computed,
  canManage,
}: {
  data: TanafasData;
  computed: TanafasComputed;
  canManage: boolean;
}) {
  const reports = useMemo(
    () => ({
      students: {
        title: "تقرير إنجاز الطلاب في تنافس",
        headers: ["الطالب", "الصف / الفصل", "المؤشرات", "النقاط", "المستوى"],
        rows: computed.students.map((s) => [
          s.name,
          [s.gradeName, s.className].filter(Boolean).join(" / "),
          s.achieved,
          s.points,
          levelFor(s.points, data.settings.levels).name,
        ]),
      },
      classes: {
        title: "تقرير إتقان الفصول في تنافس",
        headers: ["المركز", "الفصل", "الطلاب", "أزواج متقنة", "من إجمالي الأزواج", "الإتقان من الإجمالي %", "الإتقان من المكتمل قياسه %", "أزواج مكتملة القياس", "اكتمال القياس %", "طلاب يحتاجون دعمًا (أقل من 3)", "المتوسط", "النقاط", "الشارة"],
        rows: computed.classes.map((c) => [
          c.rank, c.name, c.members, c.mastered, c.totalPairs, c.masteryRate ?? "—",
          c.masteryOfMeasuredRate ?? "—", c.measuredPairs, c.coverageRate ?? "—",
          c.supportStudents, c.average, c.points, c.isMasteredClass ? "فصل متقن" : "—",
        ]),
      },
      teachers: {
        title: "تقرير المعلمين حسب النقاط المرصودة في تنافس",
        headers: ["المركز", "المعلم", "النقاط", "سجلات الرصد", "الطلاب"],
        rows: computed.perTeacher.map((t) => [t.rank, t.name, t.points, t.records, t.students]),
      },
      subjects: {
        title: "تقرير المواد في تنافس",
        headers: ["المادة", "المؤشرات المنجزة", "النقاط"],
        rows: computed.perSubject.map((s) => [s.name, s.count, s.points]),
      },
      indicators: {
        title: "تقرير المؤشرات في تنافس",
        headers: ["المؤشر", "ناتج التعلم", "المادة", "الصف", "مرصود لـ", "من أصل", "اكتمال الرصد %", "طلاب متقنون", "الإتقان من الإجمالي %", "الإتقان من المرصود %"],
        rows: computed.perIndicator.map((i) => [
          i.title,
          i.outcome,
          i.subject,
          i.grade,
          i.covered,
          i.total,
          i.rate ?? "—",
          i.mastered,
          i.masteryRate ?? "—",
          i.masteryOfMeasuredRate ?? "—",
        ]),
      },
      indicatorAnalysis: {
        title: "تحليل المؤشرات وفق النقاط وحالة الرصد",
        headers: [
          "المؤشر",
          "ناتج التعلم",
          "المادة",
          "الصف",
          "الحالة",
          "مرصود لـ",
          "من أصل",
          "اكتمال الرصد %",
          "النقاط المرصودة",
          "الفصول المتبقية",
        ],
        rows: computed.perIndicator.map((i) => [
          i.title,
          i.outcome,
          i.subject,
          i.grade,
          i.status === "done" ? "منجز بالكامل" : i.status === "follow" ? "يحتاج متابعة" : "لم يُرصد",
          i.covered,
          i.total,
          i.rate ?? "—",
          i.recordedPoints,
          i.pendingClasses.length
            ? i.pendingClasses.map((c) => `${c.name} (${c.covered}/${c.total})`).join("، ")
            : "—",
        ]),
      },
      support: {
        title: "تقرير الطلاب الذين يحتاجون دعمًا (تقييم أقل من 3)",
        headers: ["الطالب", "الصف / الفصل", "المادة", "الناتج", "أضعف تقييم"],
        rows: computed.supportList.map((e) => [
          e.studentName,
          [e.gradeName, e.className].filter(Boolean).join(" / "),
          e.subjectName,
          e.outcomeTitle,
          e.weakestScore,
        ]),
      },
      pending: {
        title: "تقرير النواتج التي لم يكتمل قياسها والطلاب المتبقين",
        headers: ["الناتج", "المادة", "الصف", "الطالب", "الصف / الفصل", "مؤشرات مرصودة"],
        // ضد التكرار: ناتج لم يُرصد لأي طالب = سطر واحد «جميع طلاب الصف»
        // بلا إعادة قائمة الأسماء كاملة في كل ناتج؛ الأسماء للناقص جزئيًا فقط
        rows: computed.pendingOutcomes.flatMap((o) =>
          o.pendingCount >= o.total
            ? [[o.title, o.subject, o.grade, `جميع طلاب الصف (${o.total} طالبًا)`, o.grade, "لم يُرصد بعد"]]
            : o.pendingStudents.map((s) => [
                o.title,
                o.subject,
                o.grade,
                s.studentName,
                [s.gradeName, s.className].filter(Boolean).join(" / "),
                `${s.recordedIndicators} من ${s.totalIndicators}`,
              ]),
        ),
      },
      log: {
        title: "سجل رصد تنافس",
        headers: ["التاريخ", "الطالب", "المؤشر", "النقاط", "الراصد"],
        rows: computed.achievements.map((a) => [
          formatDate(a.achieved_at),
          data.students.find((s) => s.id === a.student_id)?.full_name ?? "",
          data.indicators.find((i) => i.id === a.indicator_id)?.title ?? "",
          a.points,
          a.teacher_name,
        ]),
      },
    }),
    [computed, data],
  );

  const [kind, setKind] = useState<keyof typeof reports>("students");
  const report = reports[kind];
  const summary = [
    `النطاق: ${TANAFAS_SCOPE_LABEL} فقط — عدد الطلاب النشطين في النطاق: ${computed.totals.students} طالبًا`,
    `النواتج: إجمالي ${computed.totals.totalOutcomes} = متقن ${computed.totals.masteredOutcomes} + مكتمل غير متقن ${computed.totals.completeNotMasteredOutcomes} + لم يكتمل قياسه ${computed.totals.incompleteOutcomes} (مكتمل القياس ${computed.totals.completeOutcomes})`,
    `الإتقان من إجمالي النواتج: ${formatPercent(computed.totals.outcomeMasteryRate)} (${computed.totals.masteredOutcomes} من ${computed.totals.totalOutcomes}) — الإتقان من المكتمل قياسه: ${formatPercent(computed.totals.outcomeMasteryOfCompleteRate)} (${computed.totals.masteredOutcomes} من ${computed.totals.completeOutcomes}) — اكتمال قياس النواتج: ${formatPercent(computed.totals.outcomeCoverageRate)} (${computed.totals.completeOutcomes} من ${computed.totals.totalOutcomes})`,
    `مشاركة الطلاب (رُصد لهم مؤشر واحد فأكثر): ${formatPercent(computed.totals.participationRate)} (${computed.totals.participants} من ${computed.totals.students} طالبًا من ${TANAFAS_SCOPE_LABEL})`,
    `طلاب يحتاجون دعمًا (تقييم أقل من 3): ${computed.totals.supportStudents} طالبًا من ${computed.totals.students} طالبًا من ${TANAFAS_SCOPE_LABEL}`,
    `اكتمال رصد المؤشرات: ${formatPercent(computed.totals.completionRate)} (${computed.totals.achieved} من ${computed.totals.requiredPairs} زوج طالب×مؤشر)`,
    `إجمالي النقاط التحفيزية: ${computed.totals.points}`,
    "الناتج يُحسب واحدًا مهما كان عدد طلابه، والمتقن اكتمل قياسه وأتقنه 90% فأكثر من طلابه (تقييم المؤشر 4/5 فأعلى). الأرقام من مصدر حساب واحد للشاشة والطباعة والتصدير.",
  ];

  return (
    <div className="mt-4 space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label>نوع التقرير</Label>
          <Select value={kind} onValueChange={(v) => setKind(v as keyof typeof reports)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(reports).map(([key, r]) => (
                <SelectItem key={key} value={key}>
                  {r.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Button onClick={() => downloadOfficialReport({ ...report, summary })}>
            <FileDown /> PDF
          </Button>
          <Button variant="outline" onClick={() => printOfficialReport({ ...report, summary })}>
            <Printer /> طباعة
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              exportSheet(
                `${report.title}.xlsx`,
                report.rows.map((row) =>
                  Object.fromEntries(
                    report.headers.map((h, i) => [h, (row[i] ?? "") as string | number]),
                  ),
                ),
                report.headers,
                summary,
                report.title,
              )
            }
          >
            <FileSpreadsheet /> Excel
          </Button>
        </div>
      </div>
      <DataTable headers={report.headers} rows={report.rows.slice(0, 200)} />
      {report.rows.length > 200 && (
        <p className="text-xs text-muted-foreground">
          يعرض أول 200 صف — التصدير يشمل جميع السجلات.
        </p>
      )}
    </div>
  );
}

// ================= إدارة المحتوى =================
type EditState = {
  table: "tanafas_badges";
  id?: string;
  values: Record<string, string | number | boolean | null>;
} | null;

function ManageTab({ data, userId }: { data: TanafasData; userId: string | undefined }) {
  const qc = useQueryClient();
  const [edit, setEdit] = useState<EditState>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["tanafas"] });

  async function remove(table: NonNullable<EditState>["table"], id: string) {
    if (
      !(await confirmAction({
        title: "حذف العنصر",
        description: "سيُحذف العنصر وكل ما يتفرع عنه من نواتج ومؤشرات وسجلات رصد.",
        confirmLabel: "حذف",
        cancelLabel: "إلغاء",
        destructive: true,
      }))
    )
      return;
    await runAction({ key: `tanafas-del:${id}`, success: "تم الحذف بنجاح" }, () =>
      deleteCatalogRow(table, id),
    );
    refresh();
  }

  const subjectName = (id: string) => data.subjects.find((s) => s.id === id)?.name ?? "";

  return (
    <div className="mt-4 space-y-6">
      <div className="rounded-[var(--radius)] border-2 border-primary/30 bg-primary/5 p-4">
        <h2 className="text-lg font-black">إدارة المحتوى في تنافس</h2>
        <p className="mt-1 text-xs leading-6 text-muted-foreground">
          الصف ← المادة / المجال ← المجال الفرعي ← ناتج التعلم ← المؤشر ← نقاط الناتج
          <br />
          كل ما تحفظه هنا يظهر مباشرة في «الرصد السريع» بالترتيب نفسه.
        </p>
      </div>

      <ContentManager data={data} userId={userId} onSaved={refresh} />

      <Section
        title="شارات تنافس"
        onAdd={() =>
          setEdit({
            table: "tanafas_badges",
            values: {
              title: "",
              icon: "",
              description: "",
              condition_type: "points",
              threshold: 100,
              subject_id: null,
              order_index: data.badges.length + 1,
              is_active: true,
            },
          })
        }
        headers={["الشارة", "الشرط", "الحد", "المادة", "الحالة", "إجراءات"]}
        rows={data.badges.map((b) => [
          b.title,
          conditionLabels[b.condition_type] ?? b.condition_type,
          b.threshold,
          b.subject_id ? subjectName(b.subject_id) : "—",
          b.is_active ? "فعالة" : "موقوفة",
          <RowActions
            key="a"
            onEdit={() =>
              setEdit({
                table: "tanafas_badges",
                id: b.id,
                values: {
                  title: b.title,
                  icon: b.icon,
                  description: b.description ?? "",
                  condition_type: b.condition_type,
                  threshold: b.threshold,
                  subject_id: b.subject_id,
                  order_index: b.order_index,
                  is_active: b.is_active,
                },
              })
            }
            onDelete={() => remove("tanafas_badges", b.id)}
          />,
        ])}
      />

      <SettingsPanel data={data} userId={userId} onSaved={refresh} />
      {edit && (
        <EditDialog
          data={data}
          state={edit}
          close={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            refresh();
          }}
        />
      )}
    </div>
  );
}

/** المحتوى المحفوظ في قاعدة البيانات مع التعديل والحذف */
function ContentManager({
  data,
  userId,
  onSaved,
}: {
  data: TanafasData;
  userId: string | undefined;
  onSaved: () => void;
}) {
  const [editing, setEditing] = useState<SavedOutcome | null>(null);
  const [search, setSearch] = useState("");

  const saved = useMemo<SavedOutcome[]>(
    () =>
      data.outcomes.map((outcome) => {
        const subject = data.subjects.find((row) => row.id === outcome.subject_id);
        const subdomain = data.subdomains.find((row) => row.id === outcome.subdomain_id);
        const indicators = data.indicators
          .filter((row) => row.outcome_id === outcome.id)
          .sort((a, b) => a.order_index - b.order_index)
          .map((row) => ({ id: row.id, title: row.title, points: row.points }));
        return {
          id: outcome.id,
          gradeId: outcome.grade_id ?? "",
          gradeName: !outcome.grade_id
            ? "عام — الثالث والسادس"
            : `${data.grades.find((row) => row.id === outcome.grade_id)?.name ?? "—"}${
                isTanafasTargetOutcome(outcome, data.grades)
                  ? ""
                  : " — خارج نطاق الثالث والسادس (لا يُحسب)"
              }`,
          subjectId: outcome.subject_id,
          subjectName: subject ? subject.name : "—",
          subdomainName: subdomain?.name ?? "",
          title: outcome.title,
          officialCode: outcome.official_code ?? "",
          indicators,
          points: indicators[0]?.points ?? 5,
        };
      }),
    [data],
  );
  const term = search.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      saved.filter(
        (row) =>
          !term ||
          row.title.toLowerCase().includes(term) ||
          row.gradeName.toLowerCase().includes(term) ||
          row.subjectName.toLowerCase().includes(term) ||
          row.subdomainName.toLowerCase().includes(term) ||
          row.indicators.some((i) => i.title.toLowerCase().includes(term)),
      ),
    [saved, term],
  );

  async function removeOutcome(row: SavedOutcome) {
    const used = data.achievements.filter((a) =>
      row.indicators.some((i) => i.id === a.indicator_id),
    ).length;
    const ok = await confirmAction({
      title: "حذف ناتج التعلم",
      description: used
        ? `سيُحذف الناتج ومؤشراته و${used} سجل رصد مرتبط به نهائيًا.`
        : "سيُحذف ناتج التعلم وجميع مؤشراته من قاعدة البيانات.",
      confirmLabel: "حذف",
      cancelLabel: "إلغاء",
      destructive: true,
    });
    if (!ok) return;
    const result = await runAction(
      { key: `tanafas-outcome-del:${row.id}`, success: "تم حذف المحتوى" },
      () => deleteCatalogRow("tanafas_outcomes", row.id),
    );
    if (result.ok) {
      if (editing?.id === row.id) setEditing(null);
      onSaved();
    }
  }

  return (
    <div className="space-y-4">
      <QuickContentBuilder
        data={data}
        userId={userId}
        editing={editing}
        onCancelEdit={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          onSaved();
        }}
      />
      <section className="rounded-[var(--radius)] border bg-card p-4">
        <h3 className="mb-3 font-bold">
          المحتوى المحفوظ في قاعدة البيانات ({filtered.length} من {saved.length})
        </h3>
        {saved.length > 0 && (
          <div className="relative mb-3">
            <Search className="absolute right-3 top-2.5 size-4 text-muted-foreground" />
            <Input
              className="pr-9"
              placeholder="بحث عن ناتج التعلم أو المؤشر أو الصف أو المادة"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        )}
        {saved.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            لا يوجد محتوى محفوظ بعد — أضف أول ناتج تعلم من النموذج أعلاه.
          </p>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground">لا توجد نتائج مطابقة للبحث.</p>
        ) : (
          <div className="space-y-2">
            {filtered.map((row) => (
              <div key={row.id} className="rounded-[calc(var(--radius)-4px)] border p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted-foreground">
                      {row.gradeName} ← {row.subjectName} ← {row.subdomainName || "—"}
                    </p>
                    <p className="mt-1 flex items-start gap-1.5 break-words font-bold leading-6">
                      <Target className="mt-1 size-4 shrink-0 text-primary" aria-hidden />{" "}
                      {row.title}
                    </p>
                    <p className="mt-1 break-words text-xs leading-6 text-muted-foreground">
                      {row.indicators.map((i) => i.title).join(" • ") || "—"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Badge variant="secondary" className="gap-1 tabular-nums">
                      <Star className="size-3.5" aria-hidden /> {row.points}
                    </Badge>
                    <Button size="sm" variant="outline" onClick={() => setEditing(row)}>
                      تعديل
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => removeOutcome(row)}>
                      <Trash2 className="size-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

type SavedOutcome = {
  id: string;
  gradeId: string;
  gradeName: string;
  subjectId: string;
  subjectName: string;
  subdomainName: string;
  title: string;
  points: number;
  officialCode: string;
  indicators: { id: string; title: string; points: number }[];
};

/** نموذج واحد مطابق لمسار الرصد: الصف ← المجال ← الفرعي ← الناتج ← المؤشرات ← النقاط. */
function QuickContentBuilder({
  data,
  userId,
  editing,
  onCancelEdit,
  onSaved,
}: {
  data: TanafasData;
  userId: string | undefined;
  editing: SavedOutcome | null;
  onCancelEdit: () => void;
  onSaved: () => void;
}) {
  const [gradeId, setGradeId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [subdomainName, setSubdomainName] = useState("");
  const [outcomeTitle, setOutcomeTitle] = useState("");
  const [officialCode, setOfficialCode] = useState("");
  const [indicators, setIndicators] = useState<{ id?: string; title: string }[]>([{ title: "" }]);
  const [points, setPoints] = useState(5);
  const [saving, setSaving] = useState(false);
  const formRef = useRef<HTMLElement | null>(null);

  // تحميل السجل المحفوظ عند الضغط على «تعديل» ثم الانتقال إلى النموذج
  useEffect(() => {
    if (!editing) return;
    setGradeId(editing.gradeId);
    setSubjectId(editing.subjectId);
    setSubdomainName(editing.subdomainName);
    setOutcomeTitle(editing.title);
    setOfficialCode(editing.officialCode);
    setIndicators(
      editing.indicators.length
        ? editing.indicators.map((row) => ({ id: row.id, title: row.title }))
        : [{ title: "" }],
    );
    setPoints(editing.points);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [editing]);

  function reset() {
    setSubdomainName("");
    setOutcomeTitle("");
    setOfficialCode("");
    setIndicators([{ title: "" }]);
    setPoints(5);
  }

  async function save() {
    if (!gradeId || !tanafasTargetGrades(data.grades).some((g) => g.id === gradeId)) {
      toast.error("تنافس للصفين الثالث والسادس فقط — اختر أحدهما");
      return;
    }
    if (!subjectId) {
      toast.error("اختر المجال");
      return;
    }
    if (!subdomainName.trim()) {
      toast.error("اكتب المجال الفرعي");
      return;
    }
    if (!outcomeTitle.trim()) {
      toast.error("اكتب ناتج التعلم");
      return;
    }
    const filled = indicators.filter((row) => row.title.trim());
    if (!filled.length) {
      toast.error("أضف مؤشرًا واحدًا على الأقل");
      return;
    }
    if (points < 1) {
      toast.error("نقاط الناتج يجب أن تكون نقطة واحدة على الأقل");
      return;
    }

    setSaving(true);
    const subject = data.subjects.find((row) => row.id === subjectId);
    const grade = data.grades.find((row) => row.id === gradeId);
    const result = await runAction(
      {
        key: `tanafas-content:${gradeId}:${subjectId}:${subdomainName}:${outcomeTitle}`,
        success: "تم حفظ محتوى تنافس وظهر في الرصد السريع",
        error: "تعذر حفظ محتوى تنافس",
        summary: [
          { label: "الصف", value: grade?.name ?? "" },
          { label: "المجال", value: subject?.name ?? "" },
          { label: "المجال الفرعي", value: subdomainName },
          { label: "ناتج التعلم", value: outcomeTitle },
          { label: "عدد المؤشرات", value: filled.length },
          { label: "نقاط الناتج", value: points },
        ],
      },
      () =>
        saveTanafasContentBundle({
          ...(editing ? { outcomeId: editing.id } : {}),
          gradeId,
          subjectId,
          subdomainName,
          outcomeTitle,
          officialCode,
          points,
          indicators: filled,
          userId,
        }),
    );
    if (result.ok) {
      await onSaved();
      reset();
    }
    setSaving(false);
  }

  return (
    <section
      ref={formRef}
      className={`rounded-[var(--radius)] border-2 bg-card p-4 ${editing ? "border-warning ring-2 ring-warning/30" : "border-primary/30"}`}
    >
      <div className="mb-4">
        <h3 className="flex items-center gap-2 font-black">
          {editing && <Pencil className="size-4 text-primary" aria-hidden />}
          {editing ? "تعديل محتوى محفوظ" : "إضافة محتوى للرصد السريع"}
        </h3>
        <p className="mt-1 text-xs text-muted-foreground">
          {editing
            ? "عدّل الحقول ثم اضغط «حفظ التعديل» — سيُحدَّث المحتوى في قاعدة البيانات والرصد السريع."
            : "أدخل الحقول بالترتيب، ثم اضغط حفظ مرة واحدة."}
        </p>
      </div>
      <div className="space-y-4">
        <div>
          <Label>الصف</Label>
          <Select
            value={gradeId}
            onValueChange={(value) => {
              setGradeId(value);
              if (!editing) {
                setSubjectId("");
                setSubdomainName("");
              }
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="اختر الصف" />
            </SelectTrigger>
            <SelectContent>
              {tanafasTargetGrades(data.grades)
                .filter((row) => row.is_active)
                .map((row) => (
                  <SelectItem key={row.id} value={row.id}>
                    {row.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>المجال (خيارات متاحة)</Label>
          <Select
            value={subjectId}
            disabled={!gradeId}
            onValueChange={(value) => {
              setSubjectId(value);
              if (!editing) setSubdomainName("");
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="اختر المجال" />
            </SelectTrigger>
            <SelectContent>
              {data.subjects
                .filter((row) => row.is_active)
                .map((row) => (
                  <SelectItem key={row.id} value={row.id}>
                    {row.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>المجال الفرعي</Label>
          <Input
            value={subdomainName}
            onChange={(event) => setSubdomainName(event.target.value)}
            placeholder="اكتب المجال الفرعي يدويًا"
            list="tanafas-subdomains"
          />
          <datalist id="tanafas-subdomains">
            {data.subdomains
              .filter((row) => row.subject_id === subjectId && row.is_active)
              .map((row) => (
                <option key={row.id} value={row.name} />
              ))}
          </datalist>
        </div>
        <div>
          <Label>ناتج التعلم</Label>
          <Input
            value={outcomeTitle}
            onChange={(event) => setOutcomeTitle(event.target.value)}
            placeholder="اكتب ناتج التعلم يدويًا"
          />
        </div>
        <div>
          <Label>الرمز الرسمي للناتج (اختياري)</Label>
          <Input
            value={officialCode}
            onChange={(event) => setOfficialCode(event.target.value)}
            placeholder="اتركه فارغًا لاستخدام الرمز التلقائي في تحليل نافس"
          />
        </div>
        <div className="space-y-2">
          <Label>المؤشر (يمكن إضافة أكثر من مؤشر)</Label>
          {indicators.map((row, index) => (
            <div key={index} className="flex gap-2">
              <Input
                value={row.title}
                onChange={(event) =>
                  setIndicators(
                    indicators.map((item, itemIndex) =>
                      itemIndex === index ? { ...item, title: event.target.value } : item,
                    ),
                  )
                }
                placeholder={`المؤشر ${index + 1}`}
              />
              <Button
                type="button"
                size="icon"
                variant="ghost"
                disabled={indicators.length === 1}
                onClick={() =>
                  setIndicators(indicators.filter((_, itemIndex) => itemIndex !== index))
                }
              >
                <Trash2 className="size-4 text-destructive" />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setIndicators([...indicators, { title: "" }])}
          >
            <Plus className="size-4" /> إضافة مؤشر آخر
          </Button>
        </div>
        <div>
          <Label>نقاط الناتج</Label>
          <Input
            type="number"
            min={1}
            value={points}
            onChange={(event) => setPoints(Number(event.target.value) || 0)}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button className="w-full sm:w-auto" disabled={saving} onClick={save}>
            {saving ? "جارٍ الحفظ…" : editing ? "حفظ التعديل" : "حفظ"}
          </Button>
          {editing && (
            <Button
              variant="outline"
              disabled={saving}
              onClick={() => {
                reset();
                onCancelEdit();
              }}
            >
              إلغاء التعديل
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}

function Section({
  title,
  headers,
  rows,
  onAdd,
}: {
  title: string;
  headers: string[];
  rows: React.ReactNode[][];
  onAdd: () => void;
}) {
  return (
    <section className="rounded-[var(--radius)] border bg-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-bold">{title}</h3>
        <Button size="sm" onClick={onAdd}>
          <Plus className="size-4" /> إضافة
        </Button>
      </div>
      <DataTable headers={headers} rows={rows} />
    </section>
  );
}

function RowActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  return (
    <div className="flex gap-1">
      <Button size="sm" variant="outline" onClick={onEdit}>
        تعديل
      </Button>
      <Button size="sm" variant="ghost" onClick={onDelete}>
        <Trash2 className="size-4 text-destructive" />
      </Button>
    </div>
  );
}

function EditDialog({
  data,
  state,
  close,
  onSaved,
}: {
  data: TanafasData;
  state: NonNullable<EditState>;
  close: () => void;
  onSaved: () => void;
}) {
  const [values, setValues] = useState(state.values);
  const set = (key: string, value: string | number | boolean | null) =>
    setValues((prev) => ({ ...prev, [key]: value }));
  const has = (key: string) => key in values;

  async function save() {
    const payload: Record<string, unknown> = { ...values };
    if (typeof payload["description"] === "string" && !payload["description"])
      payload["description"] = null;
    if (!String(payload["name"] ?? payload["title"] ?? "").trim()) {
      toast.error("الاسم مطلوب");
      return;
    }
    const result = await runAction(
      {
        key: `tanafas-save:${state.table}:${state.id ?? "new"}`,
        success: state.id ? "تم تحديث البيانات" : "تمت الإضافة بنجاح",
      },
      () => saveCatalogRow(state.table, payload, state.id),
    );
    if (result.ok) onSaved();
  }

  return (
    <Dialog open onOpenChange={close}>
      <DialogContent dir="rtl" className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{state.id ? "تعديل" : "إضافة"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {has("name") && (
            <div>
              <Label>الاسم</Label>
              <Input
                value={String(values["name"] ?? "")}
                onChange={(e) => set("name", e.target.value)}
              />
            </div>
          )}
          {has("title") && (
            <div>
              <Label>العنوان</Label>
              <Input
                value={String(values["title"] ?? "")}
                onChange={(e) => set("title", e.target.value)}
              />
            </div>
          )}
          {has("icon") && (
            <div>
              <Label>الأيقونة</Label>
              <Input
                value={String(values["icon"] ?? "")}
                onChange={(e) => set("icon", e.target.value)}
              />
            </div>
          )}
          {has("description") && (
            <div>
              <Label>الوصف</Label>
              <Textarea
                value={String(values["description"] ?? "")}
                onChange={(e) => set("description", e.target.value)}
              />
            </div>
          )}
          {has("stage_id") && (
            <div>
              <Label>المرحلة</Label>
              <Select
                value={String(values["stage_id"] ?? "")}
                onValueChange={(v) => set("stage_id", v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {data.stages.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {has("grade_id") && (
            <div>
              <Label>الصف</Label>
              <Select
                value={String(values["grade_id"] ?? "")}
                onValueChange={(v) => set("grade_id", v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {tanafasTargetGrades(data.grades).map((g) => (
                    <SelectItem key={g.id} value={g.id}>
                      {g.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {has("subject_id") && (
            <div>
              <Label>المادة</Label>
              <Select
                value={String(values["subject_id"] ?? "none")}
                onValueChange={(v) => set("subject_id", v === "none" ? null : v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">بدون</SelectItem>
                  {data.subjects.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {has("outcome_id") && (
            <div>
              <Label>ناتج التعلم</Label>
              <Select
                value={String(values["outcome_id"] ?? "")}
                onValueChange={(v) => set("outcome_id", v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {data.outcomes.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {has("condition_type") && (
            <div>
              <Label>شرط الشارة</Label>
              <Select
                value={String(values["condition_type"] ?? "points")}
                onValueChange={(v) => set("condition_type", v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(conditionLabels).map(([key, label]) => (
                    <SelectItem key={key} value={key}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {has("threshold") && (
            <div>
              <Label>الحد المطلوب</Label>
              <Input
                type="number"
                value={Number(values["threshold"] ?? 0)}
                onChange={(e) => set("threshold", Number(e.target.value))}
              />
            </div>
          )}
          {has("points") && (
            <div>
              <Label>عدد النقاط</Label>
              <Input
                type="number"
                value={Number(values["points"] ?? 10)}
                onChange={(e) => set("points", Number(e.target.value))}
              />
            </div>
          )}
          {has("order_index") && (
            <div>
              <Label>الترتيب</Label>
              <Input
                type="number"
                value={Number(values["order_index"] ?? 0)}
                onChange={(e) => set("order_index", Number(e.target.value))}
              />
            </div>
          )}
          {has("is_active") && (
            <div className="flex items-center justify-between rounded-[calc(var(--radius)-4px)] border p-3">
              <Label>مفعّل</Label>
              <Switch
                checked={Boolean(values["is_active"])}
                onCheckedChange={(v) => set("is_active", v)}
              />
            </div>
          )}
        </div>
        <div className="flex gap-2">
          <Button onClick={save}>حفظ</Button>
          <Button variant="outline" onClick={close}>
            إلغاء
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SettingsPanel({
  data,
  userId,
  onSaved,
}: {
  data: TanafasData;
  userId: string | undefined;
  onSaved: () => void;
}) {
  const [levels, setLevels] = useState<TanafasLevel[]>(data.settings.levels);
  const [quotes, setQuotes] = useState(data.settings.quotes.join("\n"));

  async function save() {
    const result = await runAction(
      { key: "tanafas-settings", success: "تم حفظ إعدادات تنافس" },
      () =>
        saveTanafasSettings({
          id: data.settings.id,
          levels,
          quotes: quotes
            .split("\n")
            .map((q) => q.trim())
            .filter(Boolean),
          userId,
        }),
    );
    if (result.ok) onSaved();
  }

  return (
    <section className="rounded-[var(--radius)] border bg-card p-4">
      <h3 className="mb-3 flex items-center gap-2 font-bold">
        <Settings2 className="size-4" /> المستويات والعبارات التحفيزية
      </h3>
      <div className="space-y-2">
        {levels.map((level, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-[80px_1fr_140px]">
            <Input
              value={level.icon}
              onChange={(e) =>
                setLevels(levels.map((l, j) => (j === i ? { ...l, icon: e.target.value } : l)))
              }
            />
            <Input
              value={level.name}
              onChange={(e) =>
                setLevels(levels.map((l, j) => (j === i ? { ...l, name: e.target.value } : l)))
              }
            />
            <Input
              type="number"
              value={level.min}
              onChange={(e) =>
                setLevels(
                  levels.map((l, j) => (j === i ? { ...l, min: Number(e.target.value) } : l)),
                )
              }
            />
          </div>
        ))}
      </div>
      <Button
        size="sm"
        variant="outline"
        className="mt-2"
        onClick={() => setLevels([...levels, { name: "مستوى جديد", min: 0, icon: "" }])}
      >
        <Plus className="size-4" /> مستوى
      </Button>
      <div className="mt-4">
        <Label>العبارات التحفيزية (عبارة في كل سطر)</Label>
        <Textarea rows={5} value={quotes} onChange={(e) => setQuotes(e.target.value)} />
      </div>
      <Button className="mt-3" onClick={save}>
        حفظ الإعدادات
      </Button>
    </section>
  );
}
