import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Award, ClipboardList, TrendingDown, TrendingUp, UserX, Users } from "lucide-react";
import { Empty, Loading } from "@/components/shared-ui";
import { nameOf, pctText, testAnalysisFor } from "@/lib/nafes-insights";
import { buildNafesReport } from "@/lib/nafes-reports";
import { getTestScores, nafesError } from "@/lib/nafes-tests-data";
import { NAFES_LEVELS, levelOf, type NafesLevel } from "@/lib/nafes-tests";
import { ReportActions } from "./report-view";
import {
  Kpi,
  LevelBadge,
  Note,
  Panel,
  PctBar,
  Pick,
  TableWrap,
  TestPick,
  tableCls,
  usePaged,
  type NafesCtx,
} from "./shared";

const levelFill: Record<NafesLevel, string> = {
  mastered: "var(--success)",
  partial: "var(--warning)",
  support: "var(--destructive)",
};

export function AnalysisTab({ ctx }: { ctx: NafesCtx }) {
  const { data } = ctx;
  const test = data.tests.find((t) => t.id === ctx.testId) ?? null;
  const [classId, setClassId] = useState("");
  const classes = test ? data.classes.filter((c) => c.gradeId === test.gradeId) : [];
  const activeClass = classes.some((c) => c.id === classId) ? classId : "";
  const scores = useQuery({
    queryKey: ["nafes-scores", test?.id ?? "", activeClass],
    queryFn: () => getTestScores(test?.id ?? "", activeClass || undefined),
    enabled: Boolean(test) && test?.entryMode === "detailed",
    staleTime: 0,
  });
  const analysis = useMemo(
    () =>
      test
        ? testAnalysisFor(data, test.id, activeClass || undefined, scores.data?.scores ?? [])
        : null,
    [data, test, activeClass, scores.data],
  );
  const students = useMemo(() => {
    const names = new Map(data.students.map((s) => [s.id, s]));
    return [...(analysis?.students ?? [])]
      .sort((a, b) => b.score - a.score)
      .map((s) => ({
        ...s,
        name: names.get(s.studentId)?.name ?? "—",
        className:
          data.totals.find((t) => t.testId === test?.id && t.studentId === s.studentId)
            ?.className ?? "",
      }));
  }, [analysis, data, test]);
  const paged = usePaged(students);

  return (
    <div className="space-y-4 student-nafes-analysis">
      <Panel
        title="تحليل نتائج الاختبار"
        hint="يُحسب إتقان كل ناتج من درجات أسئلته الفعلية، لا من الدرجة الكلية للاختبار."
        actions={
          test && analysis ? (
            <ReportActions
              build={() =>
                buildNafesReport(
                  "test",
                  data,
                  { testId: test.id, ...(activeClass ? { classId: activeClass } : {}) },
                  scores.data?.scores ?? [],
                )
              }
            />
          ) : undefined
        }
      >
        <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <TestPick ctx={ctx} />
          <Pick
            label="الفصل"
            value={activeClass}
            onChange={setClassId}
            options={classes}
            all="كل الفصول"
            disabled={!test}
          />
        </div>
      </Panel>
      {!test || !analysis ? (
        <Empty title="اختر اختبارًا" subtitle="اختر الاختبار لعرض تحليل نتائجه." />
      ) : scores.isLoading ? (
        <Loading />
      ) : scores.error ? (
        <Empty
          title="تعذر تحميل درجات الأسئلة"
          subtitle={nafesError(scores.error, "تحقق من الاتصال ثم حاول مجددًا.")}
        />
      ) : !analysis.participants ? (
        <Empty
          title="لا توجد درجات مرصودة"
          subtitle={`لم تُرصد درجات ${activeClass ? "لهذا الفصل" : "لهذا الاختبار"} بعد${ctx.access.viewAll ? "" : "، أو لا تملك صلاحية الاطلاع على هذا الفصل"}.`}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
            <Kpi
              label="المشاركون"
              value={analysis.participants}
              hint={`من ${analysis.eligible} طالبًا`}
              icon={Users}
            />
            <Kpi
              label="متوسط الدرجات"
              value={analysis.average ?? "—"}
              hint={`${pctText(analysis.averagePct)} من ${test.totalScore}`}
              icon={ClipboardList}
              tone="success"
            />
            <Kpi
              label="أعلى درجة"
              value={analysis.highest ?? "—"}
              icon={TrendingUp}
              tone="success"
            />
            <Kpi
              label="أقل درجة"
              value={analysis.lowest ?? "—"}
              icon={TrendingDown}
              tone="danger"
            />
            <Kpi label="الغائبون" value={analysis.absent} icon={UserX} tone="warning" />
            <Kpi
              label="لم يُرصدوا"
              value={analysis.notRecorded}
              icon={Award}
              tone={analysis.notRecorded ? "danger" : "muted"}
            />
          </div>

          <Panel
            title="توزيع مستويات الأداء"
            hint={`متقن ${data.settings.masteryMin}٪ فأكثر · متوسط من ${data.settings.supportBelow}٪ · يحتاج دعمًا أقل من ${data.settings.supportBelow}٪`}
          >
            <div className="flex h-4 overflow-hidden rounded-full bg-muted" dir="ltr">
              {(["mastered", "partial", "support"] as const).map(
                (l) =>
                  analysis.levels[l] > 0 && (
                    <div
                      key={l}
                      style={{
                        width: `${(analysis.levels[l] / analysis.participants) * 100}%`,
                        background: levelFill[l],
                      }}
                    />
                  ),
              )}
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {(["mastered", "partial", "support"] as const).map((l) => (
                <div key={l} className="rounded-lg border p-3">
                  <div className="flex items-center justify-between">
                    <LevelBadge level={l} />
                    <b className="text-xl tabular-nums">{analysis.levels[l]}</b>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {Math.round((analysis.levels[l] / analysis.participants) * 100)}٪ من المشاركين
                  </p>
                </div>
              ))}
            </div>
          </Panel>

          {!analysis.outcomesAvailable ? (
            <Note tone="warning">
              رُصد هذا الاختبار بالدرجة الإجمالية فقط، لذا تُعرض الدرجة الكلية دون تحليل للأسئلة أو
              النواتج؛ بيانات نواتج التعلم غير متوفرة ولا تُستنتج من الدرجة النهائية.
            </Note>
          ) : (
            <>
              <Panel
                title="تحليل نواتج التعلم"
                hint="نسبة الإتقان = مجموع درجات الطلاب في أسئلة الناتج ÷ مجموع الدرجات المخصصة له."
                actions={
                  <ReportActions
                    build={() =>
                      buildNafesReport("outcomes", data, {
                        testId: test.id,
                        ...(activeClass ? { classId: activeClass } : {}),
                      })
                    }
                  />
                }
              >
                <TableWrap>
                  <table className={`${tableCls} min-w-[760px]`}>
                    <thead>
                      <tr>
                        <th className="w-20">الرمز</th>
                        <th>ناتج التعلم</th>
                        <th className="w-16">الأسئلة</th>
                        <th className="w-20">درجة الناتج</th>
                        <th className="w-28">المحصّل / الممكن</th>
                        <th className="w-44">نسبة الإتقان</th>
                        <th className="w-20">متقنون</th>
                        <th className="w-24">غير متقنين</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analysis.outcomes.map((o) => (
                        <tr key={o.outcomeId}>
                          <td className="font-bold tabular-nums">{o.code}</td>
                          <td>
                            {o.title}
                            {o.domain && (
                              <span className="block text-xs text-muted-foreground">
                                {o.domain}
                              </span>
                            )}
                          </td>
                          <td className="tabular-nums">{o.questionCount}</td>
                          <td className="tabular-nums">{o.maxScore}</td>
                          <td className="tabular-nums">
                            {o.earned} / {o.possible}
                          </td>
                          <td>
                            <PctBar pct={o.masteryPct} settings={data.settings} />
                          </td>
                          <td className="tabular-nums text-success">{o.mastered}</td>
                          <td className="tabular-nums text-destructive">{o.notMastered}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableWrap>
              </Panel>

              <Panel
                title="تحليل الأسئلة"
                hint="الإجابة الصحيحة = الحصول على درجة السؤال كاملة."
                actions={
                  <ReportActions
                    build={() =>
                      buildNafesReport(
                        "questions",
                        data,
                        { testId: test.id, ...(activeClass ? { classId: activeClass } : {}) },
                        scores.data?.scores ?? [],
                      )
                    }
                  />
                }
              >
                <div className="h-56" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={analysis.questions.map((q) => ({
                        name: `س${q.number}`,
                        pct: q.averagePct ?? 0,
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} width={32} />
                      <Tooltip formatter={(v) => [`${String(v)}٪`, "متوسط الدرجة"]} />
                      <Bar dataKey="pct" radius={[4, 4, 0, 0]}>
                        {analysis.questions.map((q) => (
                          <Cell
                            key={q.questionId}
                            fill={levelFill[levelOf(q.averagePct ?? 0, data.settings)]}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                {analysis.hardest.length > 0 && (
                  <p className="my-3 text-sm">
                    <b>الأسئلة الأكثر صعوبة:</b>{" "}
                    {analysis.hardest
                      .map((q) => `س${q.number} (${pctText(q.averagePct)})`)
                      .join("، ")}
                  </p>
                )}
                <TableWrap>
                  <table className={`${tableCls} min-w-[680px]`}>
                    <thead>
                      <tr>
                        <th className="w-16">السؤال</th>
                        <th className="w-16">الدرجة</th>
                        <th className="w-20">المجيبون</th>
                        <th className="w-20">صحيحة</th>
                        <th className="w-20">خاطئة</th>
                        <th className="w-28">نسبة الصحيحة</th>
                        <th className="w-44">متوسط الدرجة</th>
                        <th>النواتج</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analysis.questions.map((q) => (
                        <tr key={q.questionId}>
                          <td className="font-bold tabular-nums">{q.number}</td>
                          <td className="tabular-nums">{q.maxScore}</td>
                          <td className="tabular-nums">{q.answered}</td>
                          <td className="tabular-nums text-success">{q.correct}</td>
                          <td className="tabular-nums text-destructive">{q.wrong}</td>
                          <td className="tabular-nums">{pctText(q.correctPct)}</td>
                          <td>
                            <PctBar pct={q.averagePct} settings={data.settings} />
                          </td>
                          <td className="text-xs tabular-nums">{q.codes.join("، ") || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableWrap>
              </Panel>
            </>
          )}

          <Panel
            title={`نتائج الطلاب (${students.length})`}
            hint={`${nameOf(data.subjects, test.subjectId)} · ${activeClass ? nameOf(data.classes, activeClass) : "كل الفصول"}`}
          >
            {paged.controls}
            <TableWrap>
              <table className={`${tableCls} min-w-[520px]`}>
                <thead>
                  <tr>
                    <th className="w-12">م</th>
                    <th>الطالب</th>
                    <th className="w-24">الفصل</th>
                    <th className="w-20">الدرجة</th>
                    <th className="w-44">النسبة</th>
                    <th className="w-28">المستوى</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.rows.map((s, i) => (
                    <tr key={s.studentId}>
                      <td className="tabular-nums text-muted-foreground">{paged.start + i + 1}</td>
                      <td className="font-medium">{s.name}</td>
                      <td>{s.className}</td>
                      <td className="tabular-nums">{s.score}</td>
                      <td>
                        <PctBar pct={s.pct} settings={data.settings} />
                      </td>
                      <td>
                        <LevelBadge level={s.level} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
            {paged.controls}
            <p className="mt-2 text-xs text-muted-foreground">
              المستوى هنا للدرجة الكلية في الاختبار ({NAFES_LEVELS.mastered} /{" "}
              {NAFES_LEVELS.partial} / {NAFES_LEVELS.support})، وإتقان كل ناتج يظهر في «التحليل
              التراكمي».
            </p>
          </Panel>
        </>
      )}
    </div>
  );
}
