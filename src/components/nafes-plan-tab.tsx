import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  ClipboardList,
  FileSpreadsheet,
  FileUp,
  Loader2,
  Paperclip,
  Pencil,
  Plus,
  Printer,
  Target,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { DataTable, Empty, Loading, exportSheet, formatDate } from "@/components/shared-ui";
import { confirmAction } from "@/components/ui/confirm-dialog";
import { runAction } from "@/lib/action-feedback";
import { printOfficialReport } from "@/lib/official-pdf";
import { getTeacherList } from "@/lib/people-data";
import {
  addPractice,
  deletePlanEvidence,
  deletePlanItem,
  getNafesPlanData,
  openPlanEvidence,
  outcomePerformance,
  nafesPlanTitle,
  planDashboard,
  planStatusLabels,
  planStatusOrder,
  savePlanItem,
  uploadPlanEvidence,
  type NafesPlanItem,
  type PerformanceLevel,
} from "@/lib/nafes-plan";
import {
  isTanafasTargetOutcome,
  isTanafasTargetStudent,
  tanafasTargetGrades,
  TANAFAS_SCOPE_LABEL,
  type TanafasData,
} from "@/lib/tanafas-data";

const wrap =
  "h-auto min-h-11 whitespace-normal py-2 text-start [&>span]:whitespace-normal [&>span]:break-words";
const itemWrap = "whitespace-normal break-words py-2 leading-relaxed";
const levelTones: Record<PerformanceLevel["tone"], string> = {
  danger: "border-destructive/30 bg-destructive/10 text-destructive",
  warning: "border-warning/30 bg-warning/10 text-foreground",
  info: "border-info/30 bg-info/10 text-info",
  success: "border-success/30 bg-success/10 text-success",
  muted: "border-border bg-muted text-muted-foreground",
};
const statusTones: Record<string, string> = {
  planned: "border-border bg-muted text-muted-foreground",
  in_progress: "border-info/30 bg-info/10 text-info",
  done: "border-success/30 bg-success/10 text-success",
};

type PlanForm = {
  subjectId: string;
  outcomeId: string;
  indicatorId: string;
  gradeId: string;
  classId: string;
  teacherId: string;
  target: string;
  weekLabel: string;
  dayLabel: string;
  planDate: string;
  practices: string[];
  executionResult: string;
  completionPercent: number;
  correctiveActions: string;
  status: string;
};
const emptyForm: PlanForm = {
  subjectId: "",
  outcomeId: "",
  indicatorId: "",
  gradeId: "",
  classId: "",
  teacherId: "",
  target: "",
  weekLabel: "",
  dayLabel: "",
  planDate: "",
  practices: [],
  executionResult: "",
  completionPercent: 0,
  correctiveActions: "",
  status: "planned",
};

export function NafesPlanTab({
  data,
  userId,
  canManage,
}: {
  data: TanafasData;
  userId: string | undefined;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const planQuery = useQuery({ queryKey: ["nafes-plan"], queryFn: getNafesPlanData });
  const teachersQuery = useQuery({ queryKey: ["nafes-teachers"], queryFn: getTeacherList });
  const [filters, setFilters] = useState({
    subjectId: "",
    gradeId: "",
    classId: "",
    teacherId: "",
  });
  const [editing, setEditing] = useState<NafesPlanItem | null>(null);
  const [form, setForm] = useState<PlanForm | null>(null);
  const [evidenceFor, setEvidenceFor] = useState<NafesPlanItem | null>(null);
  const [printing, setPrinting] = useState(false);

  const plan = planQuery.data;
  const teachers = teachersQuery.data?.teachers ?? [];
  const teacherName = (id: string | null) => teachers.find((t) => t.id === id)?.full_name ?? "—";

  const classOptions = useMemo(() => {
    const map = new Map<string, { id: string; gradeId: string | null; name: string }>();
    for (const s of data.students) {
      if (s.class_id && isTanafasTargetStudent(s, data.grades) && !map.has(s.class_id))
        map.set(s.class_id, {
          id: s.class_id,
          gradeId: s.grade_id,
          name: [s.grade_name, s.class_name].filter(Boolean).join(" / "),
        });
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "ar"));
  }, [data.students, data.grades]);
  const className = (id: string | null) => classOptions.find((c) => c.id === id)?.name ?? "—";

  const visibleItems = useMemo(() => {
    const items = plan?.items ?? [];
    const owned = canManage ? items : items.filter((i) => i.teacher_id === userId);
    return owned.filter(
      (i) =>
        tanafasTargetGrades(data.grades).some(
          (g) =>
            g.id ===
            (i.grade_id ?? data.outcomes.find((o) => o.id === i.outcome_id)?.grade_id),
        ) &&
        (!filters.subjectId || i.subject_id === filters.subjectId) &&
        (!filters.gradeId ||
          (i.grade_id ?? data.outcomes.find((o) => o.id === i.outcome_id)?.grade_id) ===
            filters.gradeId) &&
        (!filters.classId || i.class_id === filters.classId) &&
        (!filters.teacherId || i.teacher_id === filters.teacherId),
    );
  }, [plan?.items, canManage, userId, filters, data.outcomes, data.grades]);

  const today = new Date().toISOString().slice(0, 10);
  const dashboard = useMemo(
    () => planDashboard(visibleItems, plan?.evidence ?? [], today),
    [visibleItems, plan?.evidence, today],
  );

  /** فجوات التحليل: نواتج المادة المختارة مرتبة من الأضعف أداءً */
  const gaps = useMemo(() => {
    const outcomes = data.outcomes.filter(
      (o) =>
        o.is_active &&
        isTanafasTargetOutcome(o, data.grades) &&
        (!filters.subjectId || o.subject_id === filters.subjectId) &&
        (!filters.gradeId || o.grade_id === filters.gradeId),
    );
    return outcomes
      .map((o) => ({
        outcome: o,
        perf: outcomePerformance(data, o.id, null, filters.classId || null),
      }))
      .filter((g) => g.perf.required > 0)
      .sort((a, b) => a.perf.coverage - b.perf.coverage || a.perf.pointsRatio - b.perf.pointsRatio);
  }, [data, filters.subjectId, filters.gradeId, filters.classId]);

  if (planQuery.isLoading || teachersQuery.isLoading) return <Loading />;
  if (!plan) return <Empty title="تعذر تحميل خطة نافس" subtitle="حاول تحديث الصفحة." />;

  const outcomeTitle = (id: string) => data.outcomes.find((o) => o.id === id)?.title ?? "—";
  const indicatorTitle = (id: string | null) =>
    id ? (data.indicators.find((i) => i.id === id)?.title ?? "—") : "كل المؤشرات";
  const subjectName = (id: string) => data.subjects.find((s) => s.id === id)?.name ?? "—";
  const gradeName = (id: string | null) =>
    id ? (data.grades.find((g) => g.id === id)?.name ?? "—") : "—";
  const planTitle = nafesPlanTitle(
    filters.gradeId ? gradeName(filters.gradeId) : null,
    filters.subjectId ? subjectName(filters.subjectId) : null,
  );
  const scopedPlan = Boolean(filters.subjectId && filters.gradeId);
  const itemGradeId = (item: NafesPlanItem) =>
    item.grade_id ?? data.outcomes.find((o) => o.id === item.outcome_id)?.grade_id ?? null;

  function openNew(outcomeId?: string, subjectId?: string) {
    setEditing(null);
    const outcome = data.outcomes.find((o) => o.id === outcomeId);
    setForm({
      ...emptyForm,
      subjectId: outcome?.subject_id ?? subjectId ?? filters.subjectId,
      gradeId: outcome?.grade_id ?? filters.gradeId,
      classId: !outcome || outcome.grade_id === filters.gradeId ? filters.classId : "",
      outcomeId: outcomeId ?? "",
      teacherId: canManage ? "" : (userId ?? ""),
    });
  }
  function openEdit(item: NafesPlanItem) {
    setEditing(item);
    setForm({
      subjectId: item.subject_id,
      outcomeId: item.outcome_id,
      indicatorId: item.indicator_id ?? "",
      gradeId: itemGradeId(item) ?? "",
      classId: item.class_id ?? "",
      teacherId: item.teacher_id ?? "",
      target: item.target ?? "",
      weekLabel: item.week_label ?? "",
      dayLabel: item.day_label ?? "",
      planDate: item.plan_date ?? "",
      practices: item.practices ?? [],
      executionResult: item.execution_result ?? "",
      completionPercent: item.completion_percent,
      correctiveActions: item.corrective_actions ?? "",
      status: item.status,
    });
  }

  async function save() {
    if (!form) return;
    const perf = outcomePerformance(
      data,
      form.outcomeId,
      form.indicatorId || null,
      form.classId || null,
    );
    const result = await runAction({ key: "nafes-plan-save", success: "تم حفظ بند الخطة" }, () =>
      savePlanItem({
        ...(editing ? { id: editing.id } : {}),
        subjectId: form.subjectId,
        outcomeId: form.outcomeId,
        indicatorId: form.indicatorId || null,
        gradeId: form.gradeId || null,
        classId: form.classId || null,
        teacherId: form.teacherId || null,
        currentLevel: perf.level.label,
        target: form.target,
        weekLabel: form.weekLabel,
        dayLabel: form.dayLabel,
        planDate: form.planDate || null,
        practices: form.practices,
        executionResult: form.executionResult,
        completionPercent: form.completionPercent,
        correctiveActions: form.correctiveActions,
        status: form.status,
        userId,
      }),
    );
    if (result.ok) {
      setFilters((f) => ({
        ...f,
        subjectId: form.subjectId,
        gradeId: form.gradeId,
        classId: form.classId,
      }));
      setForm(null);
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["nafes-plan"] });
    }
  }

  async function remove(item: NafesPlanItem) {
    const ok = await confirmAction({
      title: "حذف بند الخطة",
      description: `سيُحذف بند «${outcomeTitle(item.outcome_id)}» وشواهده نهائيًا.`,
      confirmLabel: "حذف",
      cancelLabel: "إلغاء",
      destructive: true,
    });
    if (!ok) return;
    const result = await runAction(
      { key: `nafes-plan-delete:${item.id}`, success: "تم حذف البند" },
      () => deletePlanItem(item.id),
    );
    if (result.ok) qc.invalidateQueries({ queryKey: ["nafes-plan"] });
  }

  const printHeaders = [
    "المادة",
    "الصف / الفصل",
    "المعلم",
    "ناتج التعلم",
    "المؤشر",
    "الأداء الحالي",
    "المستهدف",
    "الأسبوع",
    "اليوم",
    "التاريخ",
    "الممارسات والإجراءات",
    "نسبة الإنجاز",
    "حالة التنفيذ",
  ];
  const printRows = visibleItems.map((i) => [
    subjectName(i.subject_id),
    i.class_id ? className(i.class_id) : gradeName(itemGradeId(i)),
    teacherName(i.teacher_id),
    outcomeTitle(i.outcome_id),
    indicatorTitle(i.indicator_id),
    i.current_level ?? "—",
    i.target ?? "—",
    i.week_label ?? "—",
    i.day_label ?? "—",
    i.plan_date ? formatDate(i.plan_date) : "—",
    i.practices.join("، ") || "—",
    `${i.completion_percent}%`,
    planStatusLabels[i.status] ?? i.status,
  ]);
  async function print() {
    if (!scopedPlan) return;
    setPrinting(true);
    try {
      await printOfficialReport({
        title: planTitle,
        subtitle: [
          filters.teacherId && teacherName(filters.teacherId),
          filters.classId && className(filters.classId),
        ]
          .filter(Boolean)
          .join(" — "),
        headers: printHeaders,
        rows: printRows,
        orientation: "landscape",
        summary: [
          `النطاق: ${TANAFAS_SCOPE_LABEL} فقط — بنود الخطة: ${dashboard.total} بندًا`,
          `نسبة تنفيذ بنود الخطة: ${dashboard.completionRate}% (${dashboard.done} من ${dashboard.total} بندًا مكتملًا)`,
          `متوسط إنجاز البنود: ${dashboard.averageCompletion}% (متوسط نسب إنجاز ${dashboard.total} بندًا)`,
          `إجراءات متأخرة: ${dashboard.late.length}`,
        ],
      });
    } finally {
      setPrinting(false);
    }
  }

  return (
    <div className="mt-5 space-y-6" dir="rtl">
      {/* لوحة المؤشرات */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="flex min-w-0 items-center gap-2 break-words text-lg font-bold">
            <Target className="size-5 shrink-0 text-primary" />
            {planTitle}
          </h3>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => openNew()}>
              <Plus className="size-4" />
              إضافة بند للخطة
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!scopedPlan || !visibleItems.length || printing}
              title={!scopedPlan ? "اختر مادة وصفًا للخطة" : undefined}
              onClick={print}
            >
              <Printer className="size-4" />
              {printing ? "جارٍ التجهيز" : "طباعة / PDF"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!scopedPlan || !visibleItems.length}
              title={!scopedPlan ? "اختر مادة وصفًا للخطة" : undefined}
              onClick={() =>
                exportSheet(
                  `${planTitle}.xlsx`,
                  printRows.map((r) =>
                    Object.fromEntries(printHeaders.map((h, idx) => [h, String(r[idx] ?? "")])),
                  ),
                  printHeaders,
                )
              }
            >
              <FileSpreadsheet className="size-4" />
              Excel
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[
            {
              label: "تنفيذ بنود الخطة (مكتمل من الكل)",
              value: `${dashboard.completionRate}% (${dashboard.done} من ${dashboard.total})`,
              icon: TrendingUp,
              tone: "text-primary bg-primary/10",
            },
            {
              label: "متوسط إنجاز البنود",
              value: `${dashboard.averageCompletion}%`,
              icon: ClipboardList,
              tone: "text-info bg-info/10",
            },
            {
              label: "بنود مكتملة",
              value: `${dashboard.done} من ${dashboard.total}`,
              icon: CheckCircle2,
              tone: "text-success bg-success/10",
            },
            {
              label: "قيد التنفيذ",
              value: `${dashboard.inProgress} من ${dashboard.total}`,
              icon: CircleDashed,
              tone: "text-warning bg-warning/10",
            },
            {
              label: "إجراءات متأخرة",
              value: dashboard.late.length,
              icon: AlertTriangle,
              tone: "text-destructive bg-destructive/10",
            },
          ].map(({ label, value, icon: Icon, tone }) => (
            <div key={label} className="luxury-kpi flex items-center gap-3 p-4">
              <span className={`grid size-9 shrink-0 place-items-center rounded-md ${tone}`}>
                <Icon className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="mt-1 text-2xl font-black tabular-nums">{value}</p>
              </div>
            </div>
          ))}
        </div>
        {dashboard.total > 0 && (
          <div className="grid gap-4 lg:grid-cols-3">
            {(
              [
                { title: "الإنجاز حسب المادة", stats: dashboard.bySubject, nameOf: subjectName },
                { title: "الإنجاز حسب المعلم", stats: dashboard.byTeacher, nameOf: teacherName },
                { title: "الإنجاز حسب الفصل", stats: dashboard.byClass, nameOf: className },
              ] as const
            ).map(({ title, stats, nameOf }) => (
              <section key={title} className="luxury-card p-4">
                <h4 className="mb-3 font-bold">{title}</h4>
                {stats.size ? (
                  <ul className="space-y-2">
                    {[...stats.entries()].map(([id, s]) => (
                      <li key={id}>
                        <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                          <span className="min-w-0 break-words">{nameOf(id)}</span>
                          <span className="shrink-0 tabular-nums text-muted-foreground">
                            {s.done}/{s.total} · {s.completion}%
                          </span>
                        </div>
                        <Progress value={s.completion} className="h-1.5" />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">لا توجد بيانات.</p>
                )}
              </section>
            ))}
          </div>
        )}
        {(dashboard.improvedOutcomeIds.size > 0 || dashboard.strugglingOutcomeIds.size > 0) && (
          <div className="grid gap-4 sm:grid-cols-2">
            <section className="rounded-xl border border-success/30 bg-success/5 p-4">
              <h4 className="mb-2 flex items-center gap-2 font-bold text-success">
                <CheckCircle2 className="size-4" />
                النواتج التي تحسنت
              </h4>
              <div className="flex flex-wrap gap-2">
                {[...dashboard.improvedOutcomeIds].map((id) => (
                  <Badge key={id} variant="outline" className="border-success/30 bg-success/10">
                    {outcomeTitle(id)}
                  </Badge>
                ))}
              </div>
            </section>
            <section className="rounded-xl border border-destructive/30 bg-destructive/5 p-4">
              <h4 className="mb-2 flex items-center gap-2 font-bold text-destructive">
                <AlertTriangle className="size-4" />
                النواتج المتعثرة
              </h4>
              <div className="flex flex-wrap gap-2">
                {[...dashboard.strugglingOutcomeIds].map((id) => (
                  <Badge
                    key={id}
                    variant="outline"
                    className="border-destructive/30 bg-destructive/10"
                  >
                    {outcomeTitle(id)}
                  </Badge>
                ))}
              </div>
            </section>
          </div>
        )}
      </section>

      {/* الفلاتر */}
      <section className="grid items-end gap-3 border-y border-border bg-secondary/30 py-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-2">
          <Label htmlFor="plan-f-subject">المادة</Label>
          <Select
            value={filters.subjectId || "all"}
            onValueChange={(v) => setFilters((f) => ({ ...f, subjectId: v === "all" ? "" : v }))}
          >
            <SelectTrigger id="plan-f-subject" className={wrap}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent dir="rtl">
              <SelectItem value="all">كل المواد</SelectItem>
              {data.subjects
                .filter((s) => s.is_active)
                .map((s) => (
                  <SelectItem key={s.id} value={s.id} className={itemWrap}>
                    {s.icon} {s.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="plan-f-grade">الصف</Label>
          <Select
            value={filters.gradeId || "all"}
            onValueChange={(v) =>
              setFilters((f) => ({ ...f, gradeId: v === "all" ? "" : v, classId: "" }))
            }
          >
            <SelectTrigger id="plan-f-grade">
              <SelectValue />
            </SelectTrigger>
            <SelectContent dir="rtl">
              <SelectItem value="all">الصفان الثالث والسادس</SelectItem>
              {tanafasTargetGrades(data.grades).map((g) => (
                <SelectItem key={g.id} value={g.id}>
                  {g.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="plan-f-class">الفصل</Label>
          <Select
            value={filters.classId || "all"}
            onValueChange={(v) =>
              setFilters((f) => ({
                ...f,
                classId: v === "all" ? "" : v,
                gradeId:
                  v === "all"
                    ? f.gradeId
                    : (classOptions.find((c) => c.id === v)?.gradeId ?? f.gradeId),
              }))
            }
          >
            <SelectTrigger id="plan-f-class">
              <SelectValue />
            </SelectTrigger>
            <SelectContent dir="rtl">
              <SelectItem value="all">كل الفصول</SelectItem>
              {classOptions
                .filter((c) => !filters.gradeId || c.gradeId === filters.gradeId)
                .map((c) => (
                  <SelectItem key={c.id} value={c.id} className={itemWrap}>
                    {c.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="plan-f-teacher">المعلم</Label>
          <Select
            value={filters.teacherId || "all"}
            onValueChange={(v) => setFilters((f) => ({ ...f, teacherId: v === "all" ? "" : v }))}
          >
            <SelectTrigger id="plan-f-teacher">
              <SelectValue />
            </SelectTrigger>
            <SelectContent dir="rtl">
              <SelectItem value="all">كل المعلمين</SelectItem>
              {teachers.map((t) => (
                <SelectItem key={t.id} value={t.id} className={itemWrap}>
                  {t.full_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </section>

      {/* فجوات التحليل وأولويات التحسين */}
      {gaps.length > 0 && (
        <section className="luxury-card space-y-3 p-4">
          <details>
            <summary className="flex cursor-pointer items-center gap-2 font-bold">
              <TrendingUp className="size-5 text-primary" />
              فجوات التحليل وأولويات التحسين ({gaps.length} ناتجًا) — اضغط للعرض
            </summary>
          <ul className="mt-3 grid gap-2 md:grid-cols-2">
            {gaps.map(({ outcome, perf }) => (
              <li
                key={outcome.id}
                className="flex items-center justify-between gap-3 rounded-lg border p-3"
              >
                <div className="min-w-0">
                  <p className="break-words text-sm font-bold leading-relaxed">{outcome.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {subjectName(outcome.subject_id)} · تغطية {Math.round(perf.coverage * 100)}% (
                    {perf.recorded}/{perf.required})
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge variant="outline" className={levelTones[perf.level.tone]}>
                    {perf.level.label}
                  </Badge>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openNew(outcome.id, outcome.subject_id)}
                  >
                    <Plus className="size-4" />
                    للخطة
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          </details>
        </section>
      )}

      {/* جدول الخطة */}
      <section className="space-y-3">
        <h4 className="flex items-center gap-2 font-bold">
          <ClipboardList className="size-5 text-primary" />
          بنود الخطة <Badge variant="secondary">{visibleItems.length}</Badge>
        </h4>
        {visibleItems.length ? (
          <DataTable
            headers={[
              "المادة",
              "الصف / الفصل",
              "المعلم",
              "ناتج التعلم",
              "المؤشر",
              "الأداء الحالي",
              "المستهدف",
              "التوقيت",
              "الممارسات",
              "الإنجاز",
              "الحالة",
              "الشواهد",
              "إجراءات",
            ]}
            rows={visibleItems.map((item) => {
              const evidenceRows = plan.evidence.filter((e) => e.plan_item_id === item.id);
              const editable = canManage || item.teacher_id === userId;
              const isLate = item.status !== "done" && item.plan_date && item.plan_date < today;
              return [
                <span className="whitespace-nowrap">{subjectName(item.subject_id)}</span>,
                item.class_id ? className(item.class_id) : gradeName(itemGradeId(item)),
                <span className="break-words">{teacherName(item.teacher_id)}</span>,
                <span className="min-w-40 break-words leading-relaxed">
                  {outcomeTitle(item.outcome_id)}
                </span>,
                <span className="min-w-32 break-words leading-relaxed">
                  {indicatorTitle(item.indicator_id)}
                </span>,
                item.current_level ? (
                  <Badge
                    variant="outline"
                    className={levelTones[performanceTone(item.current_level)]}
                  >
                    {item.current_level}
                  </Badge>
                ) : (
                  "—"
                ),
                <span className="break-words">{item.target ?? "—"}</span>,
                <div className="whitespace-nowrap text-xs">
                  <p>{[item.week_label, item.day_label].filter(Boolean).join(" — ") || "—"}</p>
                  <p className={isLate ? "font-bold text-destructive" : "text-muted-foreground"}>
                    {item.plan_date ? formatDate(item.plan_date) : ""}
                    {isLate ? " (متأخر)" : ""}
                  </p>
                </div>,
                <span className="min-w-32 break-words text-xs leading-relaxed">
                  {item.practices.join("، ") || "—"}
                </span>,
                <div className="min-w-24">
                  <p className="mb-1 text-xs tabular-nums">{item.completion_percent}%</p>
                  <Progress value={item.completion_percent} className="h-1.5" />
                </div>,
                <Badge variant="outline" className={statusTones[item.status] ?? ""}>
                  {planStatusLabels[item.status] ?? item.status}
                </Badge>,
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1"
                  onClick={() => setEvidenceFor(item)}
                >
                  <Paperclip className="size-4" />
                  {evidenceRows.length ? `${evidenceRows.length} شاهد` : "إرفاق"}
                </Button>,
                editable ? (
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="تعديل البند"
                      onClick={() => openEdit(item)}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="حذف البند"
                      className="text-destructive"
                      onClick={() => remove(item)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                ) : (
                  "—"
                ),
              ];
            })}
          />
        ) : (
          <Empty
            title="لا توجد بنود في الخطة"
            subtitle="أضف بندًا جديدًا أو اختر ناتجًا من فجوات التحليل أعلاه."
          />
        )}
      </section>

      {/* نموذج إضافة/تعديل بند */}
      <Dialog
        open={Boolean(form)}
        onOpenChange={(open) => {
          if (!open) {
            setForm(null);
            setEditing(null);
          }
        }}
      >
        <DialogContent dir="rtl" className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="break-words leading-relaxed">
              {form
                ? nafesPlanTitle(
                    form.gradeId ? gradeName(form.gradeId) : null,
                    form.subjectId ? subjectName(form.subjectId) : null,
                  )
                : "خطة نافس"}
            </DialogTitle>
          </DialogHeader>
          {form && (
            <PlanFormFields
              form={form}
              setForm={setForm}
              data={data}
              teachers={teachers}
              practices={plan.practices}
              classOptions={classOptions}
              canManage={canManage}
              onSaved={() => qc.invalidateQueries({ queryKey: ["nafes-plan"] })}
            />
          )}
          <div className="flex justify-end gap-2 border-t pt-4">
            <Button
              variant="outline"
              onClick={() => {
                setForm(null);
                setEditing(null);
              }}
            >
              إلغاء
            </Button>
            <Button
              onClick={save}
              disabled={!form?.subjectId || !form?.gradeId || !form?.outcomeId}
            >
              حفظ البند
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* الشواهد والمتابعة */}
      <Dialog
        open={Boolean(evidenceFor)}
        onOpenChange={(open) => {
          if (!open) setEvidenceFor(null);
        }}
      >
        <DialogContent dir="rtl" className="max-h-[88vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="break-words text-start leading-relaxed">
              شواهد ومتابعة: {evidenceFor ? outcomeTitle(evidenceFor.outcome_id) : ""}
            </DialogTitle>
          </DialogHeader>
          {evidenceFor && (
            <EvidencePanel
              item={evidenceFor}
              evidence={plan.evidence.filter((e) => e.plan_item_id === evidenceFor.id)}
              userId={userId}
              canManage={canManage}
              onChanged={() => qc.invalidateQueries({ queryKey: ["nafes-plan"] })}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function performanceTone(label: string): PerformanceLevel["tone"] {
  if (label === "متعثر") return "danger";
  if (label === "يحتاج تحسين") return "warning";
  if (label === "جيد") return "info";
  if (label === "ممتاز") return "success";
  return "muted";
}

function PlanFormFields({
  form,
  setForm,
  data,
  teachers,
  practices,
  classOptions,
  canManage,
  onSaved,
}: {
  form: PlanForm;
  setForm: (f: PlanForm) => void;
  data: TanafasData;
  teachers: { id: string; full_name: string }[];
  practices: { id: string; name: string }[];
  classOptions: { id: string; gradeId: string | null; name: string }[];
  canManage: boolean;
  onSaved: () => void;
}) {
  const [newPractice, setNewPractice] = useState("");
  const outcomes = data.outcomes.filter(
    (o) =>
      o.is_active &&
      isTanafasTargetOutcome(o, data.grades) &&
      o.subject_id === form.subjectId &&
      (!form.gradeId || !o.grade_id || o.grade_id === form.gradeId),
  );
  const indicators = data.indicators.filter((i) => i.is_active && i.outcome_id === form.outcomeId);
  const perf = form.outcomeId
    ? outcomePerformance(data, form.outcomeId, form.indicatorId || null, form.classId || null)
    : null;

  async function addNewPractice() {
    const result = await runAction({ key: "nafes-practice-add", success: "أُضيفت الممارسة" }, () =>
      addPractice(newPractice),
    );
    if (result.ok) {
      const name = newPractice.trim();
      setNewPractice("");
      setForm({ ...form, practices: [...new Set([...form.practices, name])] });
      onSaved();
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="plan-subject">المادة *</Label>
          <Select
            value={form.subjectId}
            onValueChange={(v) =>
              setForm({ ...form, subjectId: v, outcomeId: "", indicatorId: "" })
            }
          >
            <SelectTrigger id="plan-subject" className={wrap}>
              <SelectValue placeholder="اختر المادة" />
            </SelectTrigger>
            <SelectContent dir="rtl">
              {data.subjects
                .filter((s) => s.is_active)
                .map((s) => (
                  <SelectItem key={s.id} value={s.id} className={itemWrap}>
                    {s.icon} {s.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="plan-outcome">ناتج التعلم *</Label>
          <Select
            value={form.outcomeId}
            disabled={!form.subjectId}
            onValueChange={(v) => {
              const outcome = outcomes.find((o) => o.id === v);
              if (!outcome) return;
              const gradeId = outcome.grade_id ?? form.gradeId;
              setForm({
                ...form,
                subjectId: outcome.subject_id,
                gradeId,
                classId: gradeId === form.gradeId ? form.classId : "",
                outcomeId: v,
                indicatorId: "",
              });
            }}
          >
            <SelectTrigger id="plan-outcome" className={wrap}>
              <SelectValue placeholder="اختر الناتج" />
            </SelectTrigger>
            <SelectContent dir="rtl" className="max-w-[min(92vw,44rem)]">
              {outcomes.map((o) => (
                <SelectItem key={o.id} value={o.id} className={itemWrap}>
                  {o.title}
                  {!form.gradeId && o.grade_id
                    ? ` — ${data.grades.find((g) => g.id === o.grade_id)?.name ?? ""}`
                    : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="plan-indicator">مؤشر نافس</Label>
          <Select
            value={form.indicatorId || "all"}
            disabled={!form.outcomeId}
            onValueChange={(v) => setForm({ ...form, indicatorId: v === "all" ? "" : v })}
          >
            <SelectTrigger id="plan-indicator" className={wrap}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent dir="rtl" className="max-w-[min(92vw,44rem)]">
              <SelectItem value="all" className={itemWrap}>
                كل مؤشرات الناتج
              </SelectItem>
              {indicators.map((i) => (
                <SelectItem key={i.id} value={i.id} className={itemWrap}>
                  {i.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="plan-teacher">المعلم</Label>
          <Select
            value={form.teacherId || "none"}
            disabled={!canManage}
            onValueChange={(v) => setForm({ ...form, teacherId: v === "none" ? "" : v })}
          >
            <SelectTrigger id="plan-teacher" className={wrap}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent dir="rtl">
              <SelectItem value="none">بدون تحديد</SelectItem>
              {teachers.map((t) => (
                <SelectItem key={t.id} value={t.id} className={itemWrap}>
                  {t.full_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="plan-grade">الصف *</Label>
          <Select
            value={form.gradeId}
            onValueChange={(v) =>
              setForm({ ...form, gradeId: v, classId: "", outcomeId: "", indicatorId: "" })
            }
          >
            <SelectTrigger id="plan-grade">
              <SelectValue placeholder="اختر الصف" />
            </SelectTrigger>
            <SelectContent dir="rtl">
              {tanafasTargetGrades(data.grades).map((g) => (
                <SelectItem key={g.id} value={g.id}>
                  {g.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="plan-class">الفصل</Label>
          <Select
            value={form.classId || "none"}
            disabled={!form.gradeId}
            onValueChange={(v) => setForm({ ...form, classId: v === "none" ? "" : v })}
          >
            <SelectTrigger id="plan-class">
              <SelectValue />
            </SelectTrigger>
            <SelectContent dir="rtl">
              <SelectItem value="none">كل فصول الصف</SelectItem>
              {classOptions
                .filter((c) => c.gradeId === form.gradeId)
                .map((c) => (
                  <SelectItem key={c.id} value={c.id} className={itemWrap}>
                    {c.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {perf && (
        <div
          className={`flex flex-wrap items-center gap-3 rounded-lg border p-3 ${levelTones[perf.level.tone]}`}
        >
          <span className="text-sm font-bold">مستوى الأداء الحالي: {perf.level.label}</span>
          <span className="text-xs">
            تغطية {Math.round(perf.coverage * 100)}% ({perf.recorded}/{perf.required}) · نسبة النقاط{" "}
            {Math.round(perf.pointsRatio * 100)}%
          </span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="plan-target">المستهدف</Label>
          <Input
            id="plan-target"
            placeholder="مثال: رفع التغطية إلى 90%"
            value={form.target}
            onChange={(e) => setForm({ ...form, target: e.target.value })}
          />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className="space-y-2">
            <Label htmlFor="plan-week">الأسبوع</Label>
            <Input
              id="plan-week"
              placeholder="الخامس"
              value={form.weekLabel}
              onChange={(e) => setForm({ ...form, weekLabel: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="plan-day">اليوم</Label>
            <Input
              id="plan-day"
              placeholder="الأحد"
              value={form.dayLabel}
              onChange={(e) => setForm({ ...form, dayLabel: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="plan-date">التاريخ</Label>
            <Input
              id="plan-date"
              type="date"
              value={form.planDate}
              onChange={(e) => setForm({ ...form, planDate: e.target.value })}
            />
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <Label>الممارسات والإجراءات</Label>
        <div className="flex flex-wrap gap-2">
          {practices.map((p) => {
            const active = form.practices.includes(p.name);
            return (
              <Button
                key={p.id}
                type="button"
                size="sm"
                variant={active ? "default" : "outline"}
                aria-pressed={active}
                onClick={() =>
                  setForm({
                    ...form,
                    practices: active
                      ? form.practices.filter((x) => x !== p.name)
                      : [...form.practices, p.name],
                  })
                }
              >
                {p.name}
              </Button>
            );
          })}
        </div>
        <div className="flex gap-2">
          <Input
            placeholder="إضافة ممارسة جديدة للقائمة"
            value={newPractice}
            onChange={(e) => setNewPractice(e.target.value)}
          />
          <Button
            type="button"
            variant="outline"
            disabled={!newPractice.trim()}
            onClick={addNewPractice}
          >
            <Plus className="size-4" />
            إضافة
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="plan-status">حالة التنفيذ</Label>
          <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
            <SelectTrigger id="plan-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent dir="rtl">
              {planStatusOrder.map((s) => (
                <SelectItem key={s} value={s}>
                  {planStatusLabels[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="plan-completion">نسبة الإنجاز: {form.completionPercent}%</Label>
          <Input
            id="plan-completion"
            type="range"
            min={0}
            max={100}
            step={5}
            value={form.completionPercent}
            onChange={(e) => setForm({ ...form, completionPercent: Number(e.target.value) })}
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="plan-result">نتائج التنفيذ</Label>
        <Textarea
          id="plan-result"
          rows={2}
          value={form.executionResult}
          onChange={(e) => setForm({ ...form, executionResult: e.target.value })}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="plan-corrective">التحسين والإجراءات التصحيحية</Label>
        <Textarea
          id="plan-corrective"
          rows={2}
          value={form.correctiveActions}
          onChange={(e) => setForm({ ...form, correctiveActions: e.target.value })}
        />
      </div>
    </div>
  );
}

function EvidencePanel({
  item,
  evidence,
  userId,
  canManage,
  onChanged,
}: {
  item: NafesPlanItem;
  evidence: import("@/lib/nafes-plan").NafesPlanEvidence[];
  userId: string | undefined;
  canManage: boolean;
  onChanged: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [executionDate, setExecutionDate] = useState("");
  const [preScore, setPreScore] = useState("");
  const [postScore, setPostScore] = useState("");
  const [note, setNote] = useState("");
  const [uploading, setUploading] = useState(false);
  const canEdit = canManage || item.teacher_id === userId;

  async function upload() {
    if (!file) {
      toast.info("اختر ملفًا أولًا");
      return;
    }
    setUploading(true);
    try {
      await uploadPlanEvidence({
        planItemId: item.id,
        file,
        executionDate: executionDate || null,
        preScore: preScore ? Number(preScore) : null,
        postScore: postScore ? Number(postScore) : null,
        note,
        userId,
      });
      toast.success("تم إرفاق الشاهد");
      setFile(null);
      setExecutionDate("");
      setPreScore("");
      setPostScore("");
      setNote("");
      if (fileRef.current) fileRef.current.value = "";
      onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر رفع الملف");
    } finally {
      setUploading(false);
    }
  }

  async function remove(id: string, path: string | null) {
    const ok = await confirmAction({
      title: "حذف الشاهد",
      description: "سيُحذف الملف نهائيًا.",
      confirmLabel: "حذف",
      cancelLabel: "إلغاء",
      destructive: true,
    });
    if (!ok) return;
    const result = await runAction(
      { key: `nafes-evidence-delete:${id}`, success: "تم حذف الشاهد" },
      () => deletePlanEvidence(id, path),
    );
    if (result.ok) onChanged();
  }

  return (
    <div className="space-y-5">
      {evidence.length ? (
        <ul className="space-y-3">
          {evidence.map((e) => (
            <li key={e.id} className="space-y-2 rounded-lg border p-3">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  className="flex min-w-0 items-center gap-2 text-start text-sm font-bold text-primary underline-offset-4 hover:underline"
                  onClick={() =>
                    e.file_path &&
                    openPlanEvidence(e.file_path).catch(() => toast.error("تعذر فتح الملف"))
                  }
                >
                  <Paperclip className="size-4 shrink-0" />
                  <span className="break-all">{e.file_name ?? "شاهد بدون ملف"}</span>
                </button>
                {(canManage || e.uploaded_by === userId) && (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="حذف الشاهد"
                    className="shrink-0 text-destructive"
                    onClick={() => remove(e.id, e.file_path)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
                {e.execution_date && (
                  <>
                    <dt className="text-muted-foreground">تاريخ التنفيذ</dt>
                    <dd>{formatDate(e.execution_date)}</dd>
                  </>
                )}
                {(e.pre_score != null || e.post_score != null) && (
                  <>
                    <dt className="text-muted-foreground">القياس قبلي / بعدي</dt>
                    <dd className="tabular-nums">
                      {e.pre_score ?? "—"} ← {e.post_score ?? "—"}
                      {e.pre_score != null &&
                        e.post_score != null &&
                        (Number(e.post_score) > Number(e.pre_score)
                          ? " (تحسن)"
                          : Number(e.post_score) < Number(e.pre_score)
                            ? " (تراجع)"
                            : " (ثبات)")}
                    </dd>
                  </>
                )}
                {e.note && (
                  <>
                    <dt className="text-muted-foreground">ملاحظات</dt>
                    <dd className="whitespace-pre-wrap break-words">{e.note}</dd>
                  </>
                )}
              </dl>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-4 text-center text-sm text-muted-foreground">لا توجد شواهد مرفقة بعد.</p>
      )}

      {canEdit && (
        <div className="space-y-3 border-t pt-4">
          <h4 className="flex items-center gap-2 text-sm font-bold">
            <FileUp className="size-4 text-primary" />
            إرفاق شاهد جديد (صورة، PDF، Word، Excel)
          </h4>
          <Input
            ref={fileRef}
            type="file"
            accept="image/*,.pdf,.doc,.docx,.xls,.xlsx"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="ev-date" className="text-xs">
                تاريخ التنفيذ
              </Label>
              <Input
                id="ev-date"
                type="date"
                value={executionDate}
                onChange={(e) => setExecutionDate(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ev-pre" className="text-xs">
                القياس القبلي
              </Label>
              <Input
                id="ev-pre"
                type="number"
                inputMode="decimal"
                value={preScore}
                onChange={(e) => setPreScore(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ev-post" className="text-xs">
                القياس البعدي
              </Label>
              <Input
                id="ev-post"
                type="number"
                inputMode="decimal"
                value={postScore}
                onChange={(e) => setPostScore(e.target.value)}
              />
            </div>
          </div>
          <Textarea
            rows={2}
            placeholder="ملاحظات حول الشاهد أو مدى تحقق ناتج التعلم"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <Button onClick={upload} disabled={!file || uploading}>
            {uploading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <FileUp className="size-4" />
            )}
            رفع الشاهد
          </Button>
        </div>
      )}
    </div>
  );
}
