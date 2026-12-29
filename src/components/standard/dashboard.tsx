import { useState } from "react";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  STANDARD_PHASES,
  checklistMetrics,
  compareStages,
  participationMetrics,
  pct,
  primaryStages,
  scoreCells,
  scoreSummary,
} from "@/lib/standard-assessments";
import { stageRoster, updateStandard } from "@/lib/standard-assessments-data";
import { roundComparison } from "@/lib/standard-report";
import {
  Kpi,
  Note,
  Panel,
  Pick,
  TableWrap,
  tableCls,
  className,
  studentName,
  type StandardCtx,
} from "./shared";

const delta = (v: number | null) =>
  v === null ? (
    <span className="text-muted-foreground">—</span>
  ) : (
    <b className={v > 0 ? "text-success" : v < 0 ? "text-destructive" : ""}>
      {v > 0 ? "+" : ""}
      {v}
    </b>
  );
function Bars({ values }: { values: (number | null)[] }) {
  const tones = ["bg-muted-foreground/50", "bg-primary/60", "bg-primary"];
  return (
    <div className="grid min-w-32 gap-1" dir="ltr">
      {values.map((v, i) => (
        <div key={i} className="h-1.5 overflow-hidden rounded-full bg-muted">
          {v !== null && (
            <div
              className={`h-full rounded-full ${tones[i]}`}
              style={{ width: `${Math.max(2, Math.min(100, v))}%` }}
            />
          )}
        </div>
      ))}
    </div>
  );
}

export function DashboardTab({ ctx }: { ctx: StandardCtx }) {
  const { data, cycle } = ctx;
  const mastery = Number(cycle.mastery_min);
  const stages = data.stages
    .filter((s) => s.cycle_id === cycle.id)
    .sort((a, b) => a.sequence - b.sequence);
  const rounds = [
    ...new Set(stages.filter((s) => s.phase !== "cumulative").map((s) => s.round_number)),
  ].sort();
  const [round, setRound] = useState(
    String(
      ctx.stage && ctx.stage.phase !== "cumulative" ? ctx.stage.round_number : (rounds[0] ?? 1),
    ),
  );
  const [notes, setNotes] = useState(cycle.recommendations);
  const trio = primaryStages(stages, Number(round));
  const [d, , i] = trio;
  const of = (id: string | undefined) => (id ? data.results.filter((r) => r.stage_id === id) : []);
  const comparison = roundComparison(data, cycle, Number(round));
  const subjects = comparison.filter((x) => x.domain === undefined);
  const domains = comparison.filter((x) => x.domain !== undefined);
  const latest = [...trio].reverse().find((s) => s && of(s.id).length) ?? null;
  const overall = compareStages(of(d?.id), of(i?.id));
  const students = overall.pairs.reduce(
    (m, p) => m.set(p.studentId, [...(m.get(p.studentId) ?? []), p.delta]),
    new Map<string, number[]>(),
  );
  const studentDelta = [...students]
    .map(([id, list]) => ({
      id,
      delta: Math.round((10 * list.reduce((a, b) => a + b, 0)) / list.length) / 10,
    }))
    .sort((a, b) => a.delta - b.delta);
  const support = latest
    ? [
        ...scoreCells(of(latest.id)).reduce(
          (m, c) => m.set(c.studentId, [...(m.get(c.studentId) ?? []), c.value]),
          new Map<string, number[]>(),
        ),
      ]
        .map(([id, v]) => ({
          id,
          avg: Math.round((10 * v.reduce((a, b) => a + b, 0)) / v.length) / 10,
        }))
        .filter((x) => x.avg < mastery)
        .sort((a, b) => a.avg - b.avg)
    : [];
  const classes = data.classes.filter((c) =>
    data.targets.some((t) => t.cycle_id === cycle.id && t.class_id === c.id),
  );
  const decisions: string[] = [];
  for (const s of trio)
    if (s) {
      const m = participationMetrics(
        stageRoster(data, cycle.id, s.id).map((x) => x.id),
        data.participation.filter((p) => p.stage_id === s.id),
      );
      if (m.absent > 0)
        decisions.push(
          `${s.title}: عدد الغائبين الذين لم يستكملوا الاختبار ${m.absent} (${pct(m.absencePct)}).`,
        );
      if (m.pending > 0 && m.pending < m.targeted)
        decisions.push(`${s.title}: ${m.pending} طالبًا لم تُرصد مشاركتهم بعد.`);
      const open = data.issues.filter((x) => x.stage_id === s.id && x.status !== "resolved").length;
      if (open) decisions.push(`${s.title}: ${open} مشكلة تقنية لم تُعالج.`);
    }
  for (const x of [...(domains.length ? domains : subjects)]
    .filter((x) => (x.gap ?? 0) > 0)
    .sort((a, b) => (b.gap ?? 0) - (a.gap ?? 0))
    .slice(0, 3))
    decisions.push(
      `أولوية معالجة: ${x.subject}${x.domain ? ` — ${x.domain}` : ""} (فجوة ${x.gap} نقطة، ${x.needsSupport} يحتاجون دعمًا).`,
    );
  for (const x of comparison.filter((x) => (x.toImpact.delta ?? x.toProgress.delta ?? 0) < 0))
    decisions.push(`تراجع يستدعي المراجعة: ${x.subject}${x.domain ? ` — ${x.domain}` : ""}.`);
  const pendingPlans = data.plans.filter(
    (p) => trio.some((s) => s?.id === p.stage_id) && p.status !== "done",
  ).length;
  if (pendingPlans) decisions.push(`${pendingPlans} معالجة تعليمية لم تُنفذ بعد.`);
  const cumulative = stages.filter((s) => s.phase === "cumulative");

  return (
    <div className="brand-standard-dashboard space-y-5">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] sm:items-end">
        <Pick
          label="الحلقة"
          value={round}
          onChange={setRound}
          options={rounds.map((r) => ({ id: String(r), name: `الحلقة ${r}` }))}
        />
        <p className="text-xs text-muted-foreground">
          المقارنة للطلاب أنفسهم في المرحلتين وللمادة نفسها؛ المرحلة غير المرصودة تظهر «—» ولا تُحسب
          صفرًا.
        </p>
      </div>
      <div className="grid gap-3 lg:grid-cols-3">
        {trio.map((s, n) => {
          const phase = (["diagnostic", "progress", "impact"] as const)[n] ?? "diagnostic";
          if (!s)
            return (
              <Kpi key={phase} label={STANDARD_PHASES[phase]} value="غير مجدول" tone="muted" />
            );
          const m = participationMetrics(
            stageRoster(data, cycle.id, s.id).map((x) => x.id),
            data.participation.filter((p) => p.stage_id === s.id),
          );
          const sc = scoreSummary(of(s.id), mastery);
          const ck = checklistMetrics(data.checklist.filter((c) => c.stage_id === s.id));
          return (
            <section key={s.id} className="brand-standard-stage-card rounded-xl border border-border/70 bg-card p-4">
              <p className="brand-standard-stage-label text-xs font-bold text-primary">
                {n + 1} · {STANDARD_PHASES[phase]}
              </p>
              <p className="brand-standard-stage-score mt-1 text-3xl font-black tabular-nums">{pct(sc.avg)}</p>
              <p className="text-xs text-muted-foreground">متوسط الأداء · {sc.students} طالبًا</p>
              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                <dt className="text-muted-foreground">المشاركة</dt>
                <dd className="font-bold tabular-nums">{pct(m.participationPct)}</dd>
                <dt className="text-muted-foreground">الغياب</dt>
                <dd className="font-bold tabular-nums">{pct(m.absencePct)}</dd>
                <dt className="text-muted-foreground">الإتقان</dt>
                <dd className="font-bold tabular-nums">{pct(sc.masteryPct)}</dd>
                <dt className="text-muted-foreground">الاستعداد</dt>
                <dd className="font-bold tabular-nums">{pct(ck.pct)}</dd>
              </dl>
            </section>
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Kpi
          label="التحسن من التشخيصي إلى الأثر"
          value={
            overall.delta === null ? "—" : `${overall.delta > 0 ? "+" : ""}${overall.delta} نقطة`
          }
          hint={
            overall.count ? `${overall.students} طالبًا لهم نتيجتان` : "يُحسب بعد رصد المرحلتين"
          }
          tone={(overall.delta ?? 0) < 0 ? "danger" : "success"}
        />
        <Kpi
          label="الفجوة عن حد الإتقان"
          value={latest ? `${scoreSummary(of(latest.id), mastery).gap ?? 0} نقطة` : "—"}
          hint={latest ? `وفق ${latest.title}` : "لا توجد نتائج"}
          tone="warning"
        />
        <Kpi
          label="طلاب يحتاجون دعمًا"
          value={latest ? support.length : "—"}
          hint={`دون ${mastery}٪ في آخر قياس مرصود`}
          tone="danger"
        />
      </div>
      <Panel title="أولويات القرار">
        {decisions.length ? (
          <ul
            className="list-disc space-y-1 pr-5 text-sm leading-6"
            data-testid="standard-decisions"
          >
            {decisions.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        ) : (
          <Note>لا توجد أولويات مفتوحة وفق البيانات المرصودة لهذه الحلقة.</Note>
        )}
      </Panel>
      {[
        { title: "مقارنة المواد", rows: subjects },
        { title: "مقارنة المجالات التعليمية", rows: domains },
      ].map((g) => (
        <Panel key={g.title} title={g.title}>
          {!g.rows.length ? (
            <p className="py-4 text-center text-sm text-muted-foreground">لم تُرصد نتائج بعد.</p>
          ) : (
            <TableWrap>
              <table
                className={`${tableCls} min-w-[760px]`}
                data-testid={
                  g.title === "مقارنة المواد" ? "standard-compare" : "standard-compare-domains"
                }
              >
                <thead>
                  <tr>
                    <th>المادة</th>
                    {g.title !== "مقارنة المواد" && <th>المجال</th>}
                    <th>التشخيصي</th>
                    <th>التقدم</th>
                    <th>الأثر</th>
                    <th>الاتجاه</th>
                    <th>تحسن التقدم</th>
                    <th>تحسن الأثر</th>
                    <th>الفجوة</th>
                  </tr>
                </thead>
                <tbody>
                  {g.rows.map((x) => (
                    <tr key={`${x.subjectId}|${x.domain}`}>
                      <td className="font-semibold">{x.subject}</td>
                      {g.title !== "مقارنة المواد" && <td>{x.domain}</td>}
                      <td>{pct(x.diagnostic)}</td>
                      <td>{pct(x.progress)}</td>
                      <td>{pct(x.impact)}</td>
                      <td>
                        <Bars values={[x.diagnostic, x.progress, x.impact]} />
                      </td>
                      <td>{delta(x.toProgress.delta)}</td>
                      <td>{delta(x.toImpact.delta)}</td>
                      <td>{x.gap === null ? "—" : `${x.gap}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Panel>
      ))}
      <Panel title="مقارنة الفصول">
        <TableWrap>
          <table className={`${tableCls} min-w-[640px]`}>
            <thead>
              <tr>
                <th>الفصل</th>
                <th>التشخيصي</th>
                <th>التقدم</th>
                <th>الأثر</th>
                <th>التحسن حتى الأثر</th>
              </tr>
            </thead>
            <tbody>
              {classes.map((c) => {
                const f = (id: string | undefined) => of(id).filter((r) => r.class_id === c.id);
                return (
                  <tr key={c.id}>
                    <td className="font-semibold">{className(ctx, c.id)}</td>
                    {trio.map((s, n) => (
                      <td key={n}>{pct(scoreSummary(f(s?.id), mastery).avg)}</td>
                    ))}
                    <td>{delta(compareStages(f(d?.id), f(i?.id)).delta)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      </Panel>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="طلاب يحتاجون دعمًا" hint={latest ? latest.title : ""}>
          {!support.length ? (
            <p className="py-4 text-center text-sm text-muted-foreground">لا يوجد.</p>
          ) : (
            <ol className="max-h-72 space-y-1 overflow-y-auto text-sm">
              {support.map((x) => (
                <li
                  key={x.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 border-b border-border/50 py-1"
                >
                  <span className="truncate">{studentName(ctx, x.id)}</span>
                  <b className="tabular-nums">{x.avg}٪</b>
                </li>
              ))}
            </ol>
          )}
        </Panel>
        <Panel title="تغيّر الطلاب من التشخيصي إلى الأثر">
          {!studentDelta.length ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              يظهر بعد رصد المرحلتين للطلاب أنفسهم.
            </p>
          ) : (
            <ol className="max-h-72 space-y-1 overflow-y-auto text-sm">
              {studentDelta.map((x) => (
                <li
                  key={x.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 border-b border-border/50 py-1"
                >
                  <span className="truncate">{studentName(ctx, x.id)}</span>
                  {delta(x.delta)}
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
      {cumulative.length > 0 && (
        <Panel title="المرحلة التراكمية">
          <TableWrap>
            <table className={tableCls}>
              <thead>
                <tr>
                  <th>الاختبار</th>
                  <th>المشاركة</th>
                  <th>متوسط الأداء</th>
                  <th>الإتقان</th>
                </tr>
              </thead>
              <tbody>
                {cumulative.map((s) => {
                  const m = participationMetrics(
                    stageRoster(data, cycle.id, s.id).map((x) => x.id),
                    data.participation.filter((p) => p.stage_id === s.id),
                  );
                  const sc = scoreSummary(of(s.id), mastery);
                  return (
                    <tr key={s.id}>
                      <td>{s.title}</td>
                      <td>{pct(m.participationPct)}</td>
                      <td>{pct(sc.avg)}</td>
                      <td>{pct(sc.masteryPct)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
        </Panel>
      )}
      <Panel
        title="التوصيات العامة"
        hint="تظهر في التقرير العام."
        actions={
          ctx.data.canManage ? (
            <Button
              size="sm"
              disabled={ctx.busy || notes === cycle.recommendations}
              onClick={() =>
                void ctx.run(
                  () => updateStandard("standard_cycles", cycle.id, { recommendations: notes }),
                  "حُفظت التوصيات",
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
          aria-label="التوصيات العامة"
          rows={4}
          value={notes}
          disabled={!ctx.data.canManage}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="توصية في كل سطر"
        />
      </Panel>
    </div>
  );
}
