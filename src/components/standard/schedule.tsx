import { useState } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { confirmAction } from "@/components/ui/confirm-dialog";
import {
  STANDARD_PHASES,
  checklistMetrics,
  gregorian,
  hijri,
  participationMetrics,
  pct,
  stageState,
  type StandardPhase,
} from "@/lib/standard-assessments";
import {
  createStandardStage,
  deleteStandard,
  setTargetClasses,
  stageRoster,
  updateStandard,
  type Stage,
} from "@/lib/standard-assessments-data";
import { Kpi, Panel, Pick, TableWrap, tableCls, className, type StandardCtx } from "./shared";

export function ScheduleTab({ ctx, open }: { ctx: StandardCtx; open: (stageId: string) => void }) {
  const { data, cycle } = ctx;
  const today = new Date().toLocaleDateString("en-CA");
  const stages = data.stages
    .filter((s) => s.cycle_id === cycle.id)
    .sort((a, b) => a.sequence - b.sequence);
  const info = stages.map((s) => {
    const m = participationMetrics(
      stageRoster(data, cycle.id, s.id).map((x) => x.id),
      data.participation.filter((p) => p.stage_id === s.id),
    );
    return { s, m, state: stageState(s.scheduled_on, m.targeted - m.pending, today) };
  });
  const next = info.find((x) => x.state === "قادم" || x.state === "اليوم");
  const [phase, setPhase] = useState<string>("cumulative");
  const [round, setRound] = useState("1");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const targets = new Set(
    data.targets.filter((t) => t.cycle_id === cycle.id).map((t) => t.class_id),
  );
  const add = async () => {
    if (
      await ctx.run(
        () =>
          createStandardStage({
            schoolId: ctx.schoolId,
            userId: ctx.userId,
            cycleId: cycle.id,
            phase: phase as StandardPhase,
            round: Number(round) || 1,
            title,
            date,
            sequence: Math.max(0, ...stages.map((s) => s.sequence)) + 1,
          }),
        "أُضيف الاختبار",
      )
    )
      setTitle("");
  };
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="الاختبارات" value={stages.length} />
        <Kpi label="طُبّقت" value={info.filter((x) => x.state === "طُبّق").length} tone="success" />
        <Kpi
          label="مضى موعدها ولم تُرصد"
          value={info.filter((x) => x.state === "مضى موعده ولم يُرصد").length}
          tone="danger"
        />
        <Kpi
          label="الاختبار القادم"
          value={next ? gregorian(next.s.scheduled_on) : "—"}
          hint={next ? `${next.s.title} · ${hijri(next.s.scheduled_on)}` : ""}
          tone="warning"
        />
      </div>
      <Panel title="الجدول الزمني والمتابعة">
        <TableWrap>
          <table className={`${tableCls} min-w-[940px]`} data-testid="standard-schedule">
            <thead>
              <tr>
                <th>الاختبار</th>
                <th>التاريخ</th>
                <th>هجريًا</th>
                <th>الحالة</th>
                <th>المشاركة</th>
                <th>الاستعداد</th>
                <th>المعالجة بعده</th>
                <th>نُفذت؟</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {info.map(({ s, m, state }) => (
                <StageRow
                  key={s.id}
                  ctx={ctx}
                  stage={s}
                  state={state}
                  participation={pct(m.participationPct)}
                  open={open}
                />
              ))}
            </tbody>
          </table>
        </TableWrap>
      </Panel>
      {ctx.stage && <StageNotes key={ctx.stage.id} ctx={ctx} stage={ctx.stage} />}
      {ctx.data.canManage && (
        <>
          <Panel title="الفصول المستهدفة" hint="لا يُزال فصل له مشاركة أو نتائج محفوظة.">
            <div className="flex flex-wrap gap-2">
              {data.classes.map((c) => (
                <label
                  key={c.id}
                  className={`cursor-pointer rounded-lg border px-3 py-1.5 text-sm ${targets.has(c.id) ? "border-primary bg-primary/10 font-bold text-primary" : "border-border"}`}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={targets.has(c.id)}
                    disabled={ctx.busy}
                    onChange={() =>
                      void ctx.run(
                        () =>
                          setTargetClasses(
                            cycle.id,
                            targets.has(c.id) ? [] : [c.id],
                            targets.has(c.id) ? [c.id] : [],
                          ),
                        "حُدّثت الفصول المستهدفة",
                      )
                    }
                  />
                  {className(ctx, c.id)}
                </label>
              ))}
            </div>
          </Panel>
          <Panel title="اختبار إضافي">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[12rem_7rem_minmax(0,1fr)_11rem_auto] xl:items-end">
              <Pick
                label="المرحلة"
                value={phase}
                onChange={setPhase}
                options={Object.entries(STANDARD_PHASES).map(([id, name]) => ({ id, name }))}
              />
              <div>
                <label className="text-xs text-muted-foreground" htmlFor="standard-stage-round">
                  الحلقة
                </label>
                <Input
                  id="standard-stage-round"
                  className="mt-1"
                  type="number"
                  min="1"
                  value={round}
                  onChange={(e) => setRound(e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground" htmlFor="standard-stage-title">
                  اسم الاختبار
                </label>
                <Input
                  id="standard-stage-title"
                  className="mt-1"
                  value={title}
                  maxLength={160}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground" htmlFor="standard-stage-date">
                  التاريخ
                </label>
                <Input
                  id="standard-stage-date"
                  className="mt-1"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
              <Button disabled={ctx.busy || !title.trim()} onClick={add}>
                <Plus className="size-4" />
                إضافة
              </Button>
            </div>
          </Panel>
        </>
      )}
      <Guide />
    </div>
  );
}
function StageRow({
  ctx,
  stage,
  state,
  participation,
  open,
}: {
  ctx: StandardCtx;
  stage: Stage;
  state: string;
  participation: string;
  open: (id: string) => void;
}) {
  const plans = ctx.data.plans.filter((p) => p.stage_id === stage.id);
  const done = plans.filter((p) => p.status === "done").length;
  const tone =
    state === "طُبّق"
      ? "text-success"
      : state === "مضى موعده ولم يُرصد"
        ? "text-destructive"
        : "text-muted-foreground";
  return (
    <tr className={ctx.stage?.id === stage.id ? "bg-primary/5" : ""}>
      <td className="font-semibold">
        {stage.title}
        <small className="block text-xs font-normal text-muted-foreground">
          {(STANDARD_PHASES as Record<string, string>)[stage.phase]}
        </small>
      </td>
      <td>
        {ctx.data.canManage ? (
          <Input
            type="date"
            className="w-40"
            aria-label={`تاريخ ${stage.title}`}
            defaultValue={stage.scheduled_on ?? ""}
            onBlur={(e) => {
              if (e.target.value !== (stage.scheduled_on ?? ""))
                void ctx.run(
                  () =>
                    updateStandard("standard_stages", stage.id, {
                      scheduled_on: e.target.value || null,
                    }),
                  "حُدّث التاريخ",
                );
            }}
          />
        ) : (
          gregorian(stage.scheduled_on)
        )}
      </td>
      <td>{hijri(stage.scheduled_on)}</td>
      <td className={`font-bold ${tone}`}>{state}</td>
      <td className="tabular-nums">{participation}</td>
      <td className="tabular-nums">
        {pct(checklistMetrics(ctx.data.checklist.filter((c) => c.stage_id === stage.id)).pct)}
      </td>
      <td>
        {stage.notes
          .split("\n")
          .find((l) => l.startsWith("المعالجة بعده:"))
          ?.replace("المعالجة بعده:", "")
          .trim() || "—"}
      </td>
      <td>{plans.length ? `${done} من ${plans.length}` : "—"}</td>
      <td className="whitespace-nowrap">
        <Button
          size="sm"
          variant={ctx.stage?.id === stage.id ? "default" : "outline"}
          onClick={() => open(stage.id)}
        >
          فتح
        </Button>
        {ctx.data.canManage && (
          <Button
            variant="ghost"
            size="icon"
            title="حذف الاختبار"
            aria-label={`حذف ${stage.title}`}
            onClick={async () => {
              if (
                await confirmAction({
                  destructive: true,
                  title: `حذف «${stage.title}» وكل ما رُصد فيه؟`,
                  description:
                    "يُحذف رصد المشاركة والنتائج والإجراءات والمشكلات والمعالجات والشواهد المرتبطة بهذا الاختبار.",
                })
              )
                void ctx.run(() => deleteStandard("standard_stages", stage.id), "حُذف الاختبار");
            }}
          >
            <Trash2 className="size-4" />
          </Button>
        )}
      </td>
    </tr>
  );
}
function StageNotes({ ctx, stage }: { ctx: StandardCtx; stage: Stage }) {
  const [notes, setNotes] = useState(stage.notes);
  return (
    <Panel
      title={`ملاحظات وتوصيات: ${stage.title}`}
      hint="تظهر في تقرير الاختبار."
      actions={
        ctx.data.canManage ? (
          <Button
            size="sm"
            disabled={ctx.busy || notes === stage.notes}
            onClick={() =>
              void ctx.run(
                () => updateStandard("standard_stages", stage.id, { notes }),
                "حُفظت الملاحظات",
              )
            }
          >
            <Save className="size-4" />
            حفظ
          </Button>
        ) : undefined
      }
    >
      <Textarea
        aria-label="ملاحظات الاختبار"
        rows={3}
        value={notes}
        disabled={!ctx.data.canManage}
        onChange={(e) => setNotes(e.target.value)}
      />
    </Panel>
  );
}
const LOOP = [
  ["القياس التشخيصي", "تحديد مستوى الطالب ونقاط القوة والاحتياج في كل مهارة"],
  ["المعالجة الموجهة", "معالجة المهارات الأكثر احتياجًا"],
  ["قياس التقدم", "رصد التحسن وتحديد ما يحتاج دعمًا"],
  ["المعالجة المعمقة", "معالجة المهارات المستعصية ورفع التمكن"],
  ["قياس الأثر", "قياس مقدار التحسن مقارنة بالتشخيصي"],
  ["التحليل والتحسين", "استخلاص الدروس وتوجيه الحلقة التالية"],
];
const SPECS = [
  ["عدد الفقرات", "25 فقرة لكل مادة"],
  ["زمن الاختبار", "80 دقيقة للمادتين في جلسة واحدة"],
  ["مدة الإتاحة", "24 ساعة وفق الجدول الزمني"],
  ["طبيعة الفقرات", "سياقات حياتية وجداول ورسوم بيانية"],
  ["نوع الأسئلة", "اختيار من متعدد"],
  ["طريقة التطبيق", "إلكتروني عن بُعد"],
  ["التصحيح", "آلي وفوري"],
  ["اللغة", "العربية، والإنجليزية لطلاب المدارس العالمية"],
];
const GOALS = [
  "تنمية قدرة الطالب على توظيف المفاهيم الرياضية والعلمية في حل مشكلات حياتية متعددة الخطوات.",
  "تعزيز مهارات التفكير العليا كالتحليل والاستدلال وتفسير البيانات والتمثيلات البيانية.",
  "تهيئة الطالب للاختبارات الرقمية وأدواتها وإدارة الوقت ورفع ثقته بنفسه.",
  "تزويد المعلمين ببيانات تشخيصية دقيقة لتوجيه المعالجة وفق احتياج كل فئة.",
  "رصد تقدم الطلاب بالمقارنة بين القياس التشخيصي وقياس الأثر.",
  "تزويد متخذي القرار بمؤشرات دقيقة تدعم خطط التحسين.",
];
function Guide() {
  return (
    <details className="border-t border-border/70 py-4">
      <summary className="cursor-pointer font-black">
        دليل الاختبارات المعيارية: الحلقة المتكاملة والمواصفات والأهداف
      </summary>
      <ol className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {LOOP.map(([t, d], i) => (
          <li
            key={t}
            className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-lg border border-border/70 p-3"
          >
            <span className="grid size-8 place-items-center rounded-full bg-primary text-sm font-black text-primary-foreground">
              {i + 1}
            </span>
            <span>
              <b className="block">{t}</b>
              <span className="text-sm text-muted-foreground">{d}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className="mt-4 grid gap-5 lg:grid-cols-2">
        <TableWrap>
          <table className={tableCls}>
            <thead>
              <tr>
                <th>البند</th>
                <th>الوصف</th>
              </tr>
            </thead>
            <tbody>
              {SPECS.map(([k, v]) => (
                <tr key={k}>
                  <td className="font-semibold">{k}</td>
                  <td>{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
        <ul className="list-disc space-y-1 pr-5 text-sm leading-6">
          {GOALS.map((g) => (
            <li key={g}>{g}</li>
          ))}
        </ul>
      </div>
    </details>
  );
}
