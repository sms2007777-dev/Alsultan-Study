import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Pencil, Plus, Trash2, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { confirmAction } from "@/components/ui/confirm-dialog";
import { notifySuccess } from "@/lib/action-feedback";
import {
  groupSummary,
  nameOf,
  outcomeLabel,
  pctText,
  planImpactFor,
  scopeOutcomes,
  studentsForOutcome,
  testsMeasuring,
} from "@/lib/nafes-insights";
import { buildNafesReport } from "@/lib/nafes-reports";
import {
  NAFES_PLAN_STATUSES,
  deleteNafesPlan,
  nafesError,
  saveNafesPlan,
  type NafesPlan,
} from "@/lib/nafes-tests-data";
import { ReportActions } from "./report-view";
import {
  LevelBadge,
  Note,
  Panel,
  PctBar,
  Pick,
  TableWrap,
  tableCls,
  testLabel,
  type NafesCtx,
} from "./shared";

const SUGGESTIONS = [
  "إعادة شرح المفهوم بأمثلة محسوسة ووسائل مرئية",
  "أوراق عمل متدرجة الصعوبة على الناتج",
  "تدريبات قصيرة يومية (5 دقائق) على أسئلة بنمط نافس",
  "تعليم الأقران: طالب متقن مع طالب يحتاج دعمًا",
  "حل نماذج أسئلة محاكية ومناقشة الأخطاء الشائعة",
  "اختبار قصير تكويني بعد أسبوع لقياس التقدم",
  "واجب منزلي مركّز مع إشعار ولي الأمر",
];
const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(new Date());

export function RemediationTab({ ctx }: { ctx: NafesCtx }) {
  const { data } = ctx;
  const [subjectId, setSubjectId] = useState("");
  const [gradeId, setGradeId] = useState("");
  const [classId, setClassId] = useState("");
  const [form, setForm] = useState<{ plan: NafesPlan | null; outcomeId: string } | null>(null);
  const [expanded, setExpanded] = useState("");
  const classes = data.classes.filter((c) => !gradeId || c.gradeId === gradeId);
  const activeClass = classes.some((c) => c.id === classId) ? classId : "";
  const filters = useMemo(
    () => ({
      ...(subjectId ? { subjectId } : {}),
      ...(gradeId ? { gradeId } : {}),
      ...(activeClass ? { classId: activeClass } : {}),
    }),
    [subjectId, gradeId, activeClass],
  );
  const weak = useMemo(
    () =>
      groupSummary(data, filters)
        .outcomes.filter((o) => o.support > 0)
        .sort((a, b) => b.support - a.support || (a.masteryPct ?? 0) - (b.masteryPct ?? 0)),
    [data, filters],
  );
  const plans = data.plans.filter(
    (p) =>
      (!subjectId || p.subjectId === subjectId) &&
      (!gradeId || p.gradeId === gradeId) &&
      (!activeClass || p.classId === activeClass),
  );
  const canEdit = (p: NafesPlan) =>
    ctx.access.canManage ||
    (ctx.access.canRecord && (p.createdBy === ctx.userId || p.teacherId === ctx.userId));
  async function remove(p: NafesPlan) {
    if (
      !(await confirmAction({
        destructive: true,
        title: `حذف المجموعة العلاجية «${p.title}»؟ لا تُحذف درجات الطلاب.`,
      }))
    )
      return;
    try {
      await deleteNafesPlan(p.id);
      await ctx.refreshPlans();
      notifySuccess("تم حذف المجموعة");
    } catch (e) {
      toast.error(nafesError(e, "تعذر حذف المجموعة"));
    }
  }

  return (
    <div className="space-y-4 student-nafes-remediation">
      <Panel
        title="المعالجة وقياس الأثر"
        hint="حدّد النواتج الضعيفة، كوّن مجموعة علاجية، ثم قارن النتائج قبل المعالجة وبعدها عند اختبار لاحق يقيس الناتج نفسه."
        actions={
          ctx.access.canRecord ? (
            <Button onClick={() => setForm({ plan: null, outcomeId: "" })}>
              <Plus className="size-4" />
              مجموعة علاجية
            </Button>
          ) : undefined
        }
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <Pick
            label="المادة"
            value={subjectId}
            onChange={setSubjectId}
            options={data.subjects}
            all="كل المواد"
          />
          <Pick
            label="الصف"
            value={gradeId}
            onChange={(v) => {
              setGradeId(v);
              setClassId("");
            }}
            options={data.grades}
            all="كل الصفوف"
          />
          <Pick
            label="الفصل"
            value={activeClass}
            onChange={setClassId}
            options={classes}
            all="كل الفصول"
          />
        </div>
      </Panel>

      <Panel
        title="نواتج تحتاج إلى معالجة"
        hint={`نواتج لدى طلاب نسبة آخر قياس فيها أقل من ${data.settings.supportBelow}٪.`}
      >
        {!weak.length ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            لا توجد نواتج دون حد الدعم ضمن هذا النطاق (أو لم تُرصد اختبارات تفصيلية بعد).
          </p>
        ) : (
          <TableWrap>
            <table className={`${tableCls} min-w-[720px]`}>
              <thead>
                <tr>
                  <th className="w-20">الرمز</th>
                  <th>ناتج التعلم</th>
                  <th className="w-44">نسبة الإتقان</th>
                  <th className="w-24">يحتاجون دعمًا</th>
                  <th className="w-24">ضعف متكرر</th>
                  <th className="w-24">مجموعات</th>
                  {ctx.access.canRecord && <th className="w-36" />}
                </tr>
              </thead>
              <tbody>
                {weak.map((o) => (
                  <tr key={o.outcomeId}>
                    <td className="font-bold tabular-nums">{o.code}</td>
                    <td>{o.title}</td>
                    <td>
                      <PctBar pct={o.masteryPct} settings={data.settings} />
                    </td>
                    <td className="font-bold tabular-nums text-destructive">{o.support}</td>
                    <td className="tabular-nums">{o.repeatedWeak}</td>
                    <td className="tabular-nums">
                      {data.plans.filter((p) => p.outcomeId === o.outcomeId).length}
                    </td>
                    {ctx.access.canRecord && (
                      <td>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setForm({ plan: null, outcomeId: o.outcomeId })}
                        >
                          <UsersRound className="size-4" />
                          تكوين مجموعة
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Panel>

      <Panel title={`المجموعات العلاجية (${plans.length})`}>
        {!plans.length ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            لا توجد مجموعات علاجية بعد.
          </p>
        ) : (
          <div className="space-y-3">
            {plans.map((p) => {
              const impact = planImpactFor(data, p);
              const l = outcomeLabel(data, p.outcomeId);
              const open = expanded === p.id;
              const names = new Map(data.students.map((s) => [s.id, s]));
              return (
                <article
                  key={p.id}
                  className="rounded-lg border border-border/70 p-4"
                  data-testid="nafes-plan-card"
                >
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-black">{p.title}</h4>
                        <Badge variant="outline">{NAFES_PLAN_STATUSES[p.status]}</Badge>
                        <Badge variant="secondary">{p.studentIds.length} طالبًا</Badge>
                      </div>
                      <p className="mt-1 text-sm">
                        <b className="tabular-nums">{l.code}</b> — {l.title}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {nameOf(data.subjects, p.subjectId)} · {nameOf(data.grades, p.gradeId)}
                        {p.classId ? ` · ${nameOf(data.classes, p.classId)}` : ""}
                        {p.teacherName ? ` · المعلم المسؤول: ${p.teacherName}` : ""}
                        {p.executedOn
                          ? ` · نُفذت ${p.executedOn}`
                          : p.plannedOn
                            ? ` · مخططة ${p.plannedOn}`
                            : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      {canEdit(p) && (
                        <>
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label="تعديل المجموعة"
                            onClick={() => setForm({ plan: p, outcomeId: p.outcomeId })}
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="text-destructive"
                            aria-label="حذف المجموعة"
                            onClick={() => remove(p)}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-center text-sm sm:grid-cols-5">
                    <div className="rounded-md bg-muted/50 p-2">
                      <span className="block text-xs text-muted-foreground">قبل المعالجة</span>
                      <b className="tabular-nums">{pctText(impact.beforeAvg)}</b>
                    </div>
                    <div className="rounded-md bg-muted/50 p-2">
                      <span className="block text-xs text-muted-foreground">بعد المعالجة</span>
                      <b className="tabular-nums">{pctText(impact.afterAvg)}</b>
                    </div>
                    <div className="rounded-md bg-muted/50 p-2">
                      <span className="block text-xs text-muted-foreground">مقدار التغير</span>
                      <b
                        className={`tabular-nums ${impact.change === null ? "" : impact.change > 0 ? "text-success" : impact.change < 0 ? "text-destructive" : ""}`}
                      >
                        {impact.change === null
                          ? "بانتظار القياس"
                          : `${impact.change > 0 ? "+" : ""}${impact.change}`}
                      </b>
                    </div>
                    <div className="rounded-md bg-muted/50 p-2">
                      <span className="block text-xs text-muted-foreground">تحسنوا</span>
                      <b className="tabular-nums text-success">{impact.improved}</b>
                    </div>
                    <div className="rounded-md bg-muted/50 p-2">
                      <span className="block text-xs text-muted-foreground">
                        يحتاجون تدخلًا إضافيًا
                      </span>
                      <b className="tabular-nums text-destructive">{impact.needMore}</b>
                    </div>
                  </div>
                  {impact.pending > 0 && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      {impact.pending} طالبًا بانتظار اختبار لاحق يقيس الناتج نفسه بعد المعالجة.
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
                    <Button size="sm" variant="ghost" onClick={() => setExpanded(open ? "" : p.id)}>
                      {open ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                      {open ? "إخفاء التفاصيل" : "عرض الطلاب والأثر"}
                    </Button>
                    <ReportActions
                      build={() => buildNafesReport("impact", data, { planId: p.id })}
                    />
                  </div>
                  {open && (
                    <div className="mt-3 space-y-3">
                      {(p.skill || p.action || p.activities) && (
                        <div className="rounded-md bg-muted/40 p-3 text-sm leading-7">
                          {p.skill && (
                            <p>
                              <b>المهارة المستهدفة:</b> {p.skill}
                            </p>
                          )}
                          {p.action && (
                            <p>
                              <b>إجراء المعالجة:</b> {p.action}
                            </p>
                          )}
                          {p.activities && (
                            <p className="whitespace-pre-line">
                              <b>الأنشطة والتدريبات:</b> {p.activities}
                            </p>
                          )}
                          {p.notes && (
                            <p>
                              <b>ملاحظات:</b> {p.notes}
                            </p>
                          )}
                        </div>
                      )}
                      <p className="text-xs text-muted-foreground">
                        القياس القبلي:{" "}
                        {impact.baselineTestId
                          ? (data.tests.find((t) => t.id === impact.baselineTestId)?.title ?? "—")
                          : "لا يوجد"}{" "}
                        · القياس البعدي:{" "}
                        {impact.followupTestId
                          ? (data.tests.find((t) => t.id === impact.followupTestId)?.title ?? "—")
                          : "لم يُجرَ بعد"}
                      </p>
                      <TableWrap>
                        <table className={`${tableCls} min-w-[560px]`}>
                          <thead>
                            <tr>
                              <th className="w-12">م</th>
                              <th>الطالب</th>
                              <th className="w-24">الفصل</th>
                              <th className="w-20">قبل</th>
                              <th className="w-20">بعد</th>
                              <th className="w-20">التغير</th>
                              <th>النتيجة</th>
                            </tr>
                          </thead>
                          <tbody>
                            {impact.rows.map((r, i) => (
                              <tr key={r.studentId}>
                                <td className="tabular-nums text-muted-foreground">{i + 1}</td>
                                <td className="font-medium">
                                  {names.get(r.studentId)?.name ?? "—"}
                                </td>
                                <td>{names.get(r.studentId)?.className ?? ""}</td>
                                <td className="tabular-nums">{pctText(r.before)}</td>
                                <td className="tabular-nums">{pctText(r.after)}</td>
                                <td
                                  className={`tabular-nums ${r.change === null ? "" : r.change > 0 ? "text-success" : r.change < 0 ? "text-destructive" : ""}`}
                                >
                                  {r.change === null
                                    ? "—"
                                    : `${r.change > 0 ? "+" : ""}${r.change}`}
                                </td>
                                <td className="text-xs">
                                  {r.after === null
                                    ? "بانتظار اختبار لاحق"
                                    : r.needsMore
                                      ? r.improved
                                        ? "تحسن ويحتاج متابعة"
                                        : "يحتاج تدخلًا إضافيًا"
                                      : "أتقن الناتج"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </TableWrap>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </Panel>
      {form && (
        <PlanDialog
          ctx={ctx}
          plan={form.plan}
          initialOutcomeId={form.outcomeId}
          defaults={{ subjectId, gradeId, classId: activeClass }}
          close={() => setForm(null)}
        />
      )}
    </div>
  );
}

function PlanDialog({
  ctx,
  plan,
  initialOutcomeId,
  defaults,
  close,
}: {
  ctx: NafesCtx;
  plan: NafesPlan | null;
  initialOutcomeId: string;
  defaults: { subjectId: string; gradeId: string; classId: string };
  close: () => void;
}) {
  const { data } = ctx;
  const seed = data.outcomes.find((o) => o.id === initialOutcomeId);
  const [subjectId, setSubjectId] = useState(
    plan?.subjectId ?? seed?.subjectId ?? defaults.subjectId,
  );
  const [gradeId, setGradeId] = useState(plan?.gradeId ?? seed?.gradeId ?? defaults.gradeId);
  const [outcomeId, setOutcomeId] = useState(plan?.outcomeId ?? initialOutcomeId);
  const [classId, setClassId] = useState(plan ? (plan.classId ?? "") : defaults.classId);
  const pool = useMemo(
    () => (outcomeId ? studentsForOutcome(data, outcomeId, classId || undefined) : []),
    [data, outcomeId, classId],
  );
  const [picked, setPicked] = useState<string[] | null>(plan ? plan.studentIds : null);
  const selected = picked ?? pool.filter((s) => s.level === "support").map((s) => s.studentId);
  const label = outcomeId ? outcomeLabel(data, outcomeId) : null;
  const [title, setTitle] = useState(plan?.title ?? "");
  const [skill, setSkill] = useState(plan?.skill ?? "");
  const [action, setAction] = useState(plan?.action ?? "");
  const [activities, setActivities] = useState(plan?.activities ?? "");
  const [teacherId, setTeacherId] = useState(
    plan
      ? (plan.teacherId ?? "")
      : ctx.catalog.teachers.some((t) => t.id === ctx.userId)
        ? ctx.userId
        : "",
  );
  const [plannedOn, setPlannedOn] = useState(plan?.plannedOn ?? today());
  const [executedOn, setExecutedOn] = useState(plan?.executedOn ?? "");
  const [status, setStatus] = useState<NafesPlan["status"]>(plan?.status ?? "planned");
  const [baseline, setBaseline] = useState(plan?.baselineTestId ?? "");
  const [followup, setFollowup] = useState(plan?.followupTestId ?? "");
  const [notes, setNotes] = useState(plan?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const outcomes = scopeOutcomes(data, subjectId || undefined, gradeId || undefined);
  const measuring = outcomeId ? testsMeasuring(data, outcomeId) : [];
  const classes = data.classes.filter((c) => !gradeId || c.gradeId === gradeId);
  const extra = (plan?.studentIds ?? []).filter((id) => !pool.some((s) => s.studentId === id));

  async function save() {
    const outcome = data.outcomes.find((o) => o.id === outcomeId);
    if (!outcome?.gradeId) {
      toast.error("اختر ناتج التعلم المستهدف");
      return;
    }
    if (!selected.length) {
      toast.error("اختر طالبًا واحدًا على الأقل");
      return;
    }
    if (baseline && baseline === followup) {
      toast.error("اختبار القياس البعدي يجب أن يختلف عن القبلي");
      return;
    }
    setBusy(true);
    try {
      await saveNafesPlan({
        id: plan?.id,
        schoolId: ctx.schoolId,
        userId: ctx.userId,
        outcomeId,
        subjectId: outcome.subjectId,
        gradeId: outcome.gradeId,
        classId: classId || null,
        baselineTestId: baseline || null,
        followupTestId: followup || null,
        title:
          title.trim() ||
          `معالجة ${label?.code ?? ""}${classId ? ` — ${nameOf(data.classes, classId)}` : ""}`,
        skill,
        action,
        activities,
        teacherId: teacherId || null,
        plannedOn: plannedOn || null,
        executedOn: executedOn || null,
        status: executedOn && status === "planned" ? "done" : status,
        notes,
        studentIds: selected,
      });
      await ctx.refreshPlans();
      notifySuccess(plan ? "تم حفظ المجموعة" : "تم تكوين المجموعة العلاجية");
      close();
    } catch (e) {
      toast.error(nafesError(e, "تعذر حفظ المجموعة"));
    } finally {
      setBusy(false);
    }
  }
  const toggle = (id: string) =>
    setPicked(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  return (
    <Dialog open onOpenChange={close}>
      <DialogContent dir="rtl" className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{plan ? "تعديل المجموعة العلاجية" : "مجموعة علاجية جديدة"}</DialogTitle>
          <DialogDescription>تضم الطلاب ذوي الضعف المشترك في ناتج تعلم واحد.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Pick
            label="المادة"
            value={subjectId}
            onChange={(v) => {
              setSubjectId(v);
              setOutcomeId("");
              setPicked(null);
            }}
            options={data.subjects}
            disabled={Boolean(plan)}
          />
          <Pick
            label="الصف"
            value={gradeId}
            onChange={(v) => {
              setGradeId(v);
              setOutcomeId("");
              setClassId("");
              setPicked(null);
            }}
            options={data.grades}
            disabled={Boolean(plan)}
          />
          <Pick
            label="ناتج التعلم المستهدف"
            value={outcomeId}
            onChange={(v) => {
              setOutcomeId(v);
              setPicked(null);
              setBaseline("");
              setFollowup("");
            }}
            options={outcomes.map((o) => ({
              id: o.id,
              name: `${data.codes.get(o.id) ?? ""} — ${o.title}`,
            }))}
            placeholder={
              subjectId && gradeId
                ? outcomes.length
                  ? "اختر الناتج"
                  : "لا توجد نواتج في تنافس"
                : "اختر المادة والصف"
            }
            disabled={Boolean(plan) || !subjectId || !gradeId}
            className="sm:col-span-2"
          />
          <Pick
            label="الفصل"
            value={classId}
            onChange={(v) => {
              setClassId(v);
              setPicked(null);
            }}
            options={classes}
            all="كل فصول الصف"
          />
          <div>
            <Label htmlFor="nafes-plan-title">اسم المجموعة</Label>
            <Input
              id="nafes-plan-title"
              className="mt-1"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={label ? `معالجة ${label.code}` : "اختياري"}
            />
          </div>
        </div>

        {outcomeId && (
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold">
                الطلاب ونتائجهم السابقة في الناتج ({selected.length} محدد)
              </p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setPicked(pool.filter((s) => s.level !== "mastered").map((s) => s.studentId))
                  }
                >
                  كل غير المتقنين
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setPicked(pool.filter((s) => s.level === "support").map((s) => s.studentId))
                  }
                >
                  المحتاجون للدعم فقط
                </Button>
              </div>
            </div>
            {!pool.length ? (
              <Note tone="warning">
                لم يُقَس هذا الناتج لأي طالب ضمن هذا النطاق بعد؛ ارصد اختبارًا تفصيليًا يقيسه أولًا.
              </Note>
            ) : (
              <div className="max-h-64 overflow-y-auto rounded-lg border">
                <table className={tableCls}>
                  <thead className="sticky top-0">
                    <tr>
                      <th className="w-8" />
                      <th>الطالب</th>
                      <th className="w-20">الفصل</th>
                      <th>النتائج السابقة</th>
                      <th className="w-28">المستوى</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pool.map((s) => (
                      <tr key={s.studentId}>
                        <td>
                          <input
                            type="checkbox"
                            className="size-4"
                            aria-label={`تحديد ${s.name}`}
                            checked={selected.includes(s.studentId)}
                            onChange={() => toggle(s.studentId)}
                          />
                        </td>
                        <td className="font-medium">
                          {s.name}
                          {s.repeatedWeak && (
                            <span className="mr-2 text-xs font-bold text-destructive">
                              ضعف متكرر
                            </span>
                          )}
                        </td>
                        <td>{s.className}</td>
                        <td className="tabular-nums">{s.history}</td>
                        <td>
                          <LevelBadge level={s.level} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {extra.length > 0 && (
              <p className="mt-1 text-xs text-muted-foreground">
                {extra.length} طالبًا من المجموعة خارج الفصل المحدد ويبقون فيها ما داموا محددين.
              </p>
            )}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="nafes-plan-skill">المهارة المستهدفة</Label>
            <Input
              id="nafes-plan-skill"
              className="mt-1"
              value={skill}
              onChange={(e) => setSkill(e.target.value)}
              placeholder={label?.domain || ""}
            />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="nafes-plan-action">إجراء المعالجة</Label>
            <Input
              id="nafes-plan-action"
              className="mt-1"
              value={action}
              onChange={(e) => setAction(e.target.value)}
              placeholder="مثال: حصة علاجية أسبوعية لمدة ثلاثة أسابيع"
            />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="nafes-plan-activities">الأنشطة والتدريبات العلاجية</Label>
            <Textarea
              id="nafes-plan-activities"
              className="mt-1"
              rows={3}
              value={activities}
              onChange={(e) => setActivities(e.target.value)}
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {SUGGESTIONS.filter((x) => !activities.includes(x)).map((x) => (
                <button
                  key={x}
                  type="button"
                  className="rounded-full border px-2.5 py-1 text-xs text-muted-foreground hover:border-primary hover:text-primary"
                  onClick={() => setActivities((a) => (a.trim() ? `${a.trim()}\n${x}` : x))}
                >
                  + {x}
                </button>
              ))}
            </div>
          </div>
          <Pick
            label="المعلم المسؤول"
            value={teacherId}
            onChange={setTeacherId}
            options={ctx.catalog.teachers}
            all="غير محدد"
          />
          <Pick
            label="الحالة"
            value={status}
            onChange={(v) => setStatus(v as NafesPlan["status"])}
            options={Object.entries(NAFES_PLAN_STATUSES).map(([id, name]) => ({ id, name }))}
          />
          <div>
            <Label htmlFor="nafes-plan-planned">تاريخ التخطيط</Label>
            <Input
              id="nafes-plan-planned"
              type="date"
              dir="ltr"
              className="mt-1"
              value={plannedOn}
              onChange={(e) => setPlannedOn(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="nafes-plan-executed">تاريخ تنفيذ المعالجة</Label>
            <Input
              id="nafes-plan-executed"
              type="date"
              dir="ltr"
              className="mt-1"
              value={executedOn}
              onChange={(e) => setExecutedOn(e.target.value)}
            />
          </div>
          <Pick
            label="اختبار القياس القبلي"
            value={baseline}
            onChange={setBaseline}
            options={measuring.map((t) => ({ id: t.id, name: testLabel(data, t) }))}
            all="تلقائي: آخر قياس قبل المعالجة"
            disabled={!outcomeId}
          />
          <Pick
            label="اختبار قياس الأثر (البعدي)"
            value={followup}
            onChange={setFollowup}
            options={measuring.map((t) => ({ id: t.id, name: testLabel(data, t) }))}
            all="تلقائي: أول اختبار لاحق يقيس الناتج"
            disabled={!outcomeId}
          />
          <div className="sm:col-span-2">
            <Label htmlFor="nafes-plan-notes">ملاحظات</Label>
            <Textarea
              id="nafes-plan-notes"
              className="mt-1"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            إلغاء
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy ? "جارٍ الحفظ..." : plan ? "حفظ التعديل" : "تكوين المجموعة"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
