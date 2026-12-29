import { exportInitiativeReportPdf, printInitiativeReport } from "@/lib/initiative-report";
import { getLetterhead } from "@/lib/letterhead";
import {
  compareClasses,
  eligibleStudentIds,
  groupSummary,
  historyText,
  nameOf,
  outcomeLabel,
  pctText,
  planImpactFor,
  profileFor,
  schoolSummary,
  scopeOutcomes,
  supportList,
  testAnalysisFor,
  testProgress,
  type NafesData,
} from "@/lib/nafes-insights";
import { NAFES_PLAN_STATUSES } from "@/lib/nafes-tests-data";
import {
  NAFES_LEVELS,
  NAFES_MODES,
  NAFES_STATUSES,
  NAFES_TRENDS,
  checkMatrix,
  dashboardStats,
  levelOf,
  percentOf,
  scopeNafes,
  type NafesFilters,
  type NafesSettings,
  type QuestionScore,
} from "@/lib/nafes-tests";

export type ReportBlock =
  | { kind: "kpis"; items: { label: string; value: string }[] }
  | { kind: "table"; title: string; head: string[]; rows: (string | number)[][]; empty?: string }
  | { kind: "bars"; title: string; items: { label: string; pct: number | null }[] }
  | { kind: "text"; title: string; lines: string[] };
export type ReportDoc = {
  title: string;
  subtitle: string;
  meta: [string, string][];
  blocks: ReportBlock[];
  settings: NafesSettings;
  unitLabel?: string;
  footNote?: string;
};

export type ReportParams = NafesFilters & { studentId?: string; planId?: string };
type Need = "test" | "student" | "class" | "subject" | "grade";
export const NAFES_REPORTS: {
  id: string;
  title: string;
  hint: string;
  needs: Need[];
  scores?: boolean;
}[] = [
  {
    id: "test",
    title: "تقرير تحليل الاختبار كاملًا",
    hint: "المؤشرات والمستويات والأسئلة والنواتج وكشف الطلاب.",
    needs: ["test"],
    scores: true,
  },
  {
    id: "questions",
    title: "تقرير تحليل الأسئلة",
    hint: "الإجابات الصحيحة والخاطئة ونسبتها والأسئلة الأصعب.",
    needs: ["test"],
    scores: true,
  },
  {
    id: "outcomes",
    title: "تقرير تحليل نواتج التعلم",
    hint: "إتقان كل ناتج بدرجاته الفعلية في الاختبار.",
    needs: ["test"],
  },
  {
    id: "student",
    title: "تقرير الطالب الفردي",
    hint: "نتيجة طالب في اختبار واحد بأسئلته ونواتجه.",
    needs: ["test", "student"],
    scores: true,
  },
  {
    id: "cumulative",
    title: "تقرير التطور التراكمي للطالب",
    hint: "كل اختبارات الطالب وتطوره في كل ناتج.",
    needs: ["student"],
  },
  {
    id: "strengths",
    title: "تقرير نقاط القوة والضعف",
    hint: "النواتج المتقنة والضعيفة وغير المقاسة للطالب.",
    needs: ["student"],
  },
  {
    id: "class",
    title: "تقرير الفصل",
    hint: "متوسط الفصل وإتقان النواتج وأداء طلابه.",
    needs: ["class"],
  },
  {
    id: "grade",
    title: "تقرير الصف والمادة",
    hint: "مقارنة الفصول وترتيب النواتج حسب الإتقان.",
    needs: ["grade", "subject"],
  },
  {
    id: "support",
    title: "تقرير الطلاب المحتاجين إلى دعم",
    hint: "الطلاب ونواتجهم دون حد الدعم.",
    needs: [],
  },
  {
    id: "groups",
    title: "تقرير مجموعات المعالجة",
    hint: "المجموعات العلاجية وطلابها وإجراءاتها.",
    needs: [],
  },
  {
    id: "impact",
    title: "تقرير قياس أثر المعالجة",
    hint: "مقارنة قبل وبعد لكل مجموعة علاجية.",
    needs: [],
  },
  {
    id: "executive",
    title: "تقرير تنفيذي لقائد المدرسة",
    hint: "ملخص المؤشرات والصفوف والمواد والأولويات.",
    needs: [],
  },
];

const levelText = (pct: number | null, s: NafesSettings) =>
  pct === null ? "—" : NAFES_LEVELS[levelOf(pct, s)];
const CAUTION =
  "تنبيه: تختلف الاختبارات في صعوبتها وظروف تطبيقها، فاختلاف النسبة وحده ليس دليلًا قطعيًا على التحسن أو التراجع.";

function filterMeta(data: NafesData, p: ReportParams): [string, string][] {
  const meta: [string, string][] = [];
  if (p.subjectId) meta.push(["المادة", nameOf(data.subjects, p.subjectId)]);
  if (p.gradeId) meta.push(["الصف", nameOf(data.grades, p.gradeId)]);
  if (p.classId) meta.push(["الفصل", nameOf(data.classes, p.classId)]);
  if (p.from || p.to) meta.push(["الفترة", `${p.from ?? "البداية"} — ${p.to ?? "اليوم"}`]);
  return meta;
}

/** Builds one of the twelve reports from the same summaries the screens show. */
export function buildNafesReport(
  id: string,
  data: NafesData,
  p: ReportParams,
  questionScores: readonly QuestionScore[] = [],
): ReportDoc {
  const s = data.settings;
  const base = (
    title: string,
    subtitle: string,
    meta: [string, string][],
    blocks: ReportBlock[],
  ): ReportDoc => ({ title, subtitle, meta, blocks, settings: s });
  const students = new Map(data.students.map((x) => [x.id, x]));
  const test = data.tests.find((t) => t.id === p.testId);
  const testMeta = (): [string, string][] =>
    test
      ? [
          ["المادة", nameOf(data.subjects, test.subjectId)],
          ["الصف", nameOf(data.grades, test.gradeId)],
          ["الفصل", p.classId ? nameOf(data.classes, p.classId) : "كل الفصول"],
          ["تاريخ الاختبار", test.testDate],
          ["الدرجة الكلية", String(test.totalScore)],
          ["نمط الرصد", NAFES_MODES[test.entryMode]],
          ["الحالة", NAFES_STATUSES[test.status]],
        ]
      : [];
  const analysis = test ? testAnalysisFor(data, test.id, p.classId, questionScores) : null;
  const questionsBlock = (): ReportBlock[] =>
    !analysis
      ? []
      : !analysis.outcomesAvailable
        ? [
            {
              kind: "text",
              title: "تحليل الأسئلة",
              lines: ["رُصد هذا الاختبار بالدرجة الإجمالية فقط؛ بيانات الأسئلة غير متوفرة."],
            },
          ]
        : [
            {
              kind: "table",
              title: "تحليل الأسئلة",
              head: [
                "السؤال",
                "الدرجة",
                "المجيبون",
                "صحيحة",
                "خاطئة",
                "نسبة الصحيحة",
                "متوسط الدرجة",
                "النواتج",
              ],
              rows: analysis.questions.map((q) => [
                q.number,
                q.maxScore,
                q.answered,
                q.correct,
                q.wrong,
                pctText(q.correctPct),
                pctText(q.averagePct),
                q.codes.join("، "),
              ]),
            },
            {
              kind: "table",
              title: "الأسئلة الأكثر صعوبة",
              head: ["السؤال", "متوسط الدرجة", "نسبة الصحيحة", "النواتج"],
              rows: analysis.hardest.map((q) => [
                q.number,
                pctText(q.averagePct),
                pctText(q.correctPct),
                q.codes.join("، "),
              ]),
              empty: "لا توجد درجات أسئلة مرصودة.",
            },
          ];
  const outcomesBlock = (): ReportBlock[] =>
    !analysis
      ? []
      : !analysis.outcomesAvailable
        ? [
            {
              kind: "text",
              title: "تحليل نواتج التعلم",
              lines: [
                "بيانات النواتج غير متوفرة: الاختبار مرصود بالدرجة الإجمالية، ولا يُستنتج منها إتقان أي ناتج تعلم.",
              ],
            },
          ]
        : [
            {
              kind: "table",
              title: "تحليل نواتج التعلم",
              head: [
                "الرمز",
                "ناتج التعلم",
                "الأسئلة",
                "درجة الناتج",
                "مجموع المحصّل",
                "مجموع الممكن",
                "نسبة الإتقان",
                "متقنون",
                "غير متقنين",
              ],
              rows: analysis.outcomes.map((o) => [
                o.code,
                o.title,
                o.questionCount,
                o.maxScore,
                o.earned,
                o.possible,
                pctText(o.masteryPct),
                o.mastered,
                o.notMastered,
              ]),
            },
            {
              kind: "bars",
              title: "نسبة إتقان كل ناتج",
              items: analysis.outcomes.map((o) => ({
                label: `${o.code} — ${o.title}`,
                pct: o.masteryPct,
              })),
            },
          ];

  if (id === "test" || id === "questions" || id === "outcomes") {
    if (!test || !analysis) return base("تقرير", "اختر الاختبار", [], []);
    const kpis: ReportBlock = {
      kind: "kpis",
      items: [
        { label: "الطلاب المستهدفون", value: String(analysis.eligible) },
        { label: "المشاركون", value: String(analysis.participants) },
        { label: "الغائبون", value: String(analysis.absent) },
        {
          label: "متوسط الدرجات",
          value:
            analysis.average === null
              ? "—"
              : `${analysis.average} (${pctText(analysis.averagePct)})`,
        },
        { label: "أعلى درجة", value: String(analysis.highest ?? "—") },
        { label: "أقل درجة", value: String(analysis.lowest ?? "—") },
      ],
    };
    if (id === "questions")
      return base("تقرير تحليل الأسئلة", test.title, testMeta(), [kpis, ...questionsBlock()]);
    if (id === "outcomes") {
      const matrix = checkMatrix(
        test,
        data.questions.filter((q) => q.testId === test.id),
        data.links.filter((l) => l.testId === test.id),
        scopeOutcomes(data, test.subjectId, test.gradeId).map((o) => o.id),
      );
      return base("تقرير تحليل نواتج التعلم", test.title, testMeta(), [
        kpis,
        ...outcomesBlock(),
        ...(analysis.outcomesAvailable && matrix.unlinkedOutcomeIds.length
          ? [
              {
                kind: "text" as const,
                title: `نواتج لم تُقَس في هذا الاختبار (${matrix.unlinkedOutcomeIds.length})`,
                lines: matrix.unlinkedOutcomeIds.map((x) => {
                  const l = outcomeLabel(data, x);
                  return `${l.code} — ${l.title}`;
                }),
              },
            ]
          : []),
      ]);
    }
    const n = analysis.participants || 1;
    return base("تقرير تحليل الاختبار", test.title, testMeta(), [
      kpis,
      {
        kind: "table",
        title: "توزيع مستويات الأداء",
        head: ["المستوى", "المعيار", "عدد الطلاب", "النسبة"],
        rows: [
          [
            NAFES_LEVELS.mastered,
            `${s.masteryMin}٪ فأكثر`,
            analysis.levels.mastered,
            `${Math.round((analysis.levels.mastered / n) * 100)}٪`,
          ],
          [
            NAFES_LEVELS.partial,
            `من ${s.supportBelow}٪ إلى أقل من ${s.masteryMin}٪`,
            analysis.levels.partial,
            `${Math.round((analysis.levels.partial / n) * 100)}٪`,
          ],
          [
            NAFES_LEVELS.support,
            `أقل من ${s.supportBelow}٪`,
            analysis.levels.support,
            `${Math.round((analysis.levels.support / n) * 100)}٪`,
          ],
        ],
      },
      ...outcomesBlock(),
      ...questionsBlock(),
      {
        kind: "table",
        title: "كشف نتائج الطلاب",
        head: ["م", "الطالب", "الفصل", "الدرجة", "النسبة", "المستوى"],
        rows: [...analysis.students]
          .sort((a, b) => b.score - a.score)
          .map((x, i) => [
            i + 1,
            students.get(x.studentId)?.name ?? "—",
            data.totals.find((t) => t.testId === test.id && t.studentId === x.studentId)
              ?.className ?? "",
            x.score,
            `${x.pct}٪`,
            NAFES_LEVELS[x.level],
          ]),
        empty: "لم تُرصد درجات بعد.",
      },
    ]);
  }

  if (id === "student") {
    const student = students.get(p.studentId ?? "");
    if (!test || !student) return base("تقرير الطالب الفردي", "اختر الاختبار والطالب", [], []);
    const total = data.totals.find((t) => t.testId === test.id && t.studentId === student.id);
    const pct = total && total.score !== null ? percentOf(total.score, test.totalScore) : null;
    const own = data.outcomeResults.filter(
      (r) => r.testId === test.id && r.studentId === student.id,
    );
    const questions = data.questions
      .filter((q) => q.testId === test.id)
      .sort((a, b) => a.number - b.number);
    const marks = new Map(
      questionScores
        .filter((x) => x.resultId === total?.resultId)
        .map((x) => [x.questionId, x.score]),
    );
    return base(
      "تقرير الطالب الفردي",
      `${student.name} — ${test.title}`,
      [
        ["الطالب", student.name],
        ["رقم الطالب", student.number],
        ["الفصل", total?.className || student.className],
        ...testMeta().filter(([k]) => k !== "الفصل"),
      ],
      [
        {
          kind: "kpis",
          items: [
            {
              label: "الدرجة",
              value: total?.isAbsent
                ? "غائب"
                : total?.score === null || !total
                  ? "لم تُرصد"
                  : `${total.score} من ${test.totalScore}`,
            },
            { label: "النسبة", value: pctText(pct) },
            { label: "المستوى", value: levelText(pct, s) },
          ],
        },
        test.entryMode === "total"
          ? {
              kind: "text",
              title: "نواتج التعلم",
              lines: ["بيانات النواتج غير متوفرة لهذا الاختبار لأنه مرصود بالدرجة الإجمالية فقط."],
            }
          : {
              kind: "table",
              title: "أداء الطالب في نواتج التعلم",
              head: ["الرمز", "ناتج التعلم", "الدرجة", "من", "النسبة", "المستوى"],
              rows: own.map((r) => {
                const snapshot = data.links.find(
                  (link) => link.testId === test.id && link.outcomeId === r.outcomeId,
                );
                const l = snapshot
                  ? { code: snapshot.outcomeCode, title: snapshot.outcomeTitle }
                  : outcomeLabel(data, r.outcomeId);
                const x = percentOf(r.score, r.maxScore);
                return [l.code, l.title, r.score, r.maxScore, pctText(x), levelText(x, s)];
              }),
              empty: "لم تُرصد درجات الأسئلة لهذا الطالب.",
            },
        ...(test.entryMode === "detailed"
          ? [
              {
                kind: "table" as const,
                title: "درجات الأسئلة",
                head: ["السؤال", "الوصف", "الدرجة", "من", "النتيجة"],
                rows: questions.map((q) => {
                  const m = marks.get(q.id);
                  return [
                    q.number,
                    q.reference ?? "",
                    m ?? "—",
                    q.maxScore,
                    m === undefined
                      ? "لم يُرصد"
                      : m >= q.maxScore
                        ? "صحيحة"
                        : m > 0
                          ? "جزئية"
                          : "خاطئة",
                  ];
                }),
              },
            ]
          : []),
      ],
    );
  }

  if (id === "cumulative" || id === "strengths") {
    const student = students.get(p.studentId ?? "");
    if (!student)
      return base(
        id === "cumulative" ? "تقرير التطور التراكمي للطالب" : "تقرير نقاط القوة والضعف",
        "اختر الطالب",
        [],
        [],
      );
    const profile = profileFor(data, student.id, p.subjectId);
    const meta: [string, string][] = [
      ["الطالب", student.name],
      ["رقم الطالب", student.number],
      ["الصف", nameOf(data.grades, student.gradeId)],
      ["الفصل", student.className],
      ["المادة", p.subjectId ? nameOf(data.subjects, p.subjectId) : "كل المواد"],
    ];
    const trackRows = (list: typeof profile.tracks) =>
      list.map((t) => {
        const l = outcomeLabel(data, t.outcomeId);
        return [
          l.code,
          l.title,
          t.times,
          historyText(t),
          t.times > 1 ? `${t.change > 0 ? "+" : ""}${t.change}` : "—",
          NAFES_TRENDS[t.trend],
          NAFES_LEVELS[t.level],
        ];
      });
    const trackHead = [
      "الرمز",
      "ناتج التعلم",
      "مرات القياس",
      "النتائج بالترتيب الزمني",
      "التغير",
      "الاتجاه",
      "المستوى الحالي",
    ];
    const unmeasured: ReportBlock = {
      kind: "text",
      title: `نواتج لم تُقَس بعد (${profile.unmeasuredOutcomeIds.length}) — لا تُعدّ ضعفًا`,
      lines: profile.unmeasuredOutcomeIds.map((x) => {
        const l = outcomeLabel(data, x);
        return `${l.code} — ${l.title}`;
      }),
    };
    if (id === "strengths")
      return base("تقرير نقاط القوة والضعف", student.name, meta, [
        {
          kind: "kpis",
          items: [
            { label: "نواتج متقنة", value: String(profile.strengths.length) },
            { label: "نواتج تحتاج دعمًا", value: String(profile.weaknesses.length) },
            { label: "ضعف متكرر", value: String(profile.repeatedWeak.length) },
            { label: "لم تُقَس", value: String(profile.unmeasuredOutcomeIds.length) },
          ],
        },
        {
          kind: "table",
          title: "نقاط القوة — نواتج متقنة",
          head: trackHead,
          rows: trackRows(profile.strengths),
          empty: "لا توجد نواتج متقنة بعد.",
        },
        {
          kind: "table",
          title: "نقاط الضعف — نواتج تحتاج دعمًا",
          head: trackHead,
          rows: trackRows(profile.weaknesses),
          empty: "لا توجد نواتج دون حد الدعم.",
        },
        {
          kind: "table",
          title: "ضعف متكرر في أكثر من اختبار",
          head: trackHead,
          rows: trackRows(profile.repeatedWeak),
          empty: "لا يوجد ضعف متكرر.",
        },
        unmeasured,
      ]);
    return base("تقرير التطور التراكمي للطالب", student.name, meta, [
      {
        kind: "kpis",
        items: [
          { label: "الاختبارات", value: String(profile.tests.length) },
          { label: "متوسط النسبة", value: pctText(profile.averagePct) },
          { label: "نواتج تحسنت", value: String(profile.improved.length) },
          { label: "نواتج تراجعت", value: String(profile.declined.length) },
          { label: "ضعف متكرر", value: String(profile.repeatedWeak.length) },
        ],
      },
      {
        kind: "table",
        title: "الاختبارات التي شارك فيها",
        head: ["التاريخ", "الاختبار", "المادة", "الدرجة", "من", "النسبة", "نمط الرصد"],
        rows: profile.tests.map((t) => [
          t.date,
          t.title,
          nameOf(data.subjects, t.subjectId),
          t.isAbsent ? "غائب" : (t.score ?? "—"),
          t.total,
          pctText(t.pct),
          t.mode === "detailed" ? "تفصيلي" : "إجمالي",
        ]),
        empty: "لم يشارك في أي اختبار.",
      },
      {
        kind: "table",
        title: "تطور الطالب في نواتج التعلم",
        head: trackHead,
        rows: trackRows(profile.tracks),
        empty: "لا توجد نواتج مقيسة تفصيليًا.",
      },
      unmeasured,
      { kind: "text", title: "ملاحظة", lines: [CAUTION] },
    ]);
  }

  if (id === "class" || id === "grade") {
    const filters: NafesFilters =
      id === "class"
        ? {
            ...p,
            gradeId: data.classes.find((c) => c.id === p.classId)?.gradeId ?? p.gradeId ?? "",
          }
        : { ...p, classId: "" };
    const clean = Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) as NafesFilters;
    const g = groupSummary(data, clean);
    const kpis: ReportBlock = {
      kind: "kpis",
      items: [
        { label: "الاختبارات", value: String(g.tests.length) },
        { label: "الطلاب المشاركون", value: String(g.participants) },
        { label: "متوسط الأداء", value: pctText(g.averagePct) },
        { label: "متوسط إتقان النواتج", value: pctText(g.masteryPct) },
        { label: "يحتاجون دعمًا", value: String(g.students.filter((x) => x.support > 0).length) },
      ],
    };
    const outcomeTable: ReportBlock = {
      kind: "table",
      title: "النواتج مرتبة من الأضعف إلى الأقوى",
      head: [
        "الرمز",
        "ناتج التعلم",
        "الطلاب",
        "نسبة الإتقان",
        "متقن",
        "متوسط",
        "يحتاج دعمًا",
        "ضعف متكرر",
      ],
      rows: g.outcomes.map((o) => [
        o.code,
        o.title,
        o.students,
        pctText(o.masteryPct),
        o.mastered,
        o.partial,
        o.support,
        o.repeatedWeak,
      ]),
      empty: "لا توجد نواتج مقيسة تفصيليًا.",
    };
    if (id === "class")
      return base("تقرير الفصل", nameOf(data.classes, p.classId), filterMeta(data, clean), [
        kpis,
        outcomeTable,
        {
          kind: "bars",
          title: "إتقان النواتج في الفصل",
          items: g.outcomes.map((o) => ({ label: `${o.code} — ${o.title}`, pct: o.masteryPct })),
        },
        {
          kind: "table",
          title: "أداء طلاب الفصل",
          head: [
            "م",
            "الطالب",
            "الاختبارات",
            "متوسط النسبة",
            "نواتج متقنة",
            "نواتج تحتاج دعمًا",
            "ضعف متكرر",
          ],
          rows: [...g.students]
            .sort((a, b) => a.name.localeCompare(b.name, "ar"))
            .map((x, i) => [
              i + 1,
              x.name,
              x.tests,
              pctText(x.averagePct),
              x.mastered,
              x.support,
              x.repeatedWeak,
            ]),
          empty: "لا توجد نتائج.",
        },
      ]);
    const classes = compareClasses(data, clean);
    return base(
      "تقرير الصف والمادة",
      `${nameOf(data.grades, p.gradeId)} — ${nameOf(data.subjects, p.subjectId)}`,
      filterMeta(data, clean),
      [
        kpis,
        {
          kind: "table",
          title: "مقارنة الفصول",
          head: [
            "الفصل",
            "المشاركون",
            "متوسط الأداء",
            "إتقان النواتج",
            "يحتاجون دعمًا",
            "أضعف ناتج",
          ],
          rows: classes.map((c) => [
            c.name,
            c.participants,
            pctText(c.averagePct),
            pctText(c.masteryPct),
            c.support,
            c.weakest,
          ]),
          empty: "لا توجد نتائج.",
        },
        {
          kind: "bars",
          title: "متوسط أداء الفصول",
          items: classes.map((c) => ({ label: c.name, pct: c.averagePct })),
        },
        outcomeTable,
        {
          kind: "text",
          title: "أولويات التحسين",
          lines: g.outcomes
            .filter((o) => o.masteryPct !== null && o.masteryPct < s.masteryMin)
            .slice(0, 5)
            .map(
              (o) =>
                `${o.code} — ${o.title}: إتقان ${o.masteryPct}٪، ${o.support} طالبًا يحتاجون دعمًا.`,
            ),
        },
      ],
    );
  }

  if (id === "support") {
    const list = supportList(data, p);
    return base("تقرير الطلاب المحتاجين إلى دعم", `${list.length} طالبًا`, filterMeta(data, p), [
      {
        kind: "table",
        title: `طلاب لديهم نواتج دون ${s.supportBelow}٪ في آخر قياس`,
        head: ["م", "الطالب", "الفصل", "عدد النواتج", "النواتج ونسبة آخر قياس"],
        rows: list.map((r, i) => [
          i + 1,
          r.name,
          r.className,
          r.outcomes.length,
          r.outcomes
            .map((o) => `${o.code} (${o.lastPct}٪${o.repeatedWeak ? " — متكرر" : ""})`)
            .join("، "),
        ]),
        empty: "لا يوجد طلاب دون حد الدعم ضمن هذا النطاق.",
      },
    ]);
  }

  const plans = data.plans.filter(
    (x) =>
      (!p.planId || x.id === p.planId) &&
      (!p.subjectId || x.subjectId === p.subjectId) &&
      (!p.gradeId || x.gradeId === p.gradeId) &&
      (!p.classId || x.classId === p.classId),
  );
  if (id === "groups") {
    return base("تقرير مجموعات المعالجة", `${plans.length} مجموعة`, filterMeta(data, p), [
      {
        kind: "table",
        title: "المجموعات العلاجية",
        head: [
          "المجموعة",
          "الناتج المستهدف",
          "المعلم المسؤول",
          "الحالة",
          "تاريخ التنفيذ",
          "الطلاب",
        ],
        rows: plans.map((x) => {
          const l = outcomeLabel(data, x.outcomeId);
          return [
            x.title,
            `${l.code} — ${l.title}`,
            x.teacherName || "—",
            NAFES_PLAN_STATUSES[x.status],
            x.executedOn ?? x.plannedOn ?? "—",
            x.studentIds.length,
          ];
        }),
        empty: "لا توجد مجموعات علاجية.",
      },
      ...plans.flatMap((x): ReportBlock[] => [
        {
          kind: "text",
          title: `${x.title} — الإجراء والأنشطة`,
          lines: [
            x.skill ? `المهارة المستهدفة: ${x.skill}` : "",
            x.action ? `إجراء المعالجة: ${x.action}` : "",
            x.activities ? `الأنشطة والتدريبات: ${x.activities}` : "",
          ].filter(Boolean),
        },
        {
          kind: "table",
          title: `${x.title} — الطلاب`,
          head: ["م", "الطالب", "الفصل"],
          rows: x.studentIds.map((sid, i) => [
            i + 1,
            students.get(sid)?.name ?? "—",
            students.get(sid)?.className ?? "",
          ]),
        },
      ]),
    ]);
  }
  if (id === "impact") {
    return base(
      "تقرير قياس أثر المعالجة",
      `${plans.length} مجموعة`,
      filterMeta(data, p),
      plans.length
        ? plans
            .flatMap((x): ReportBlock[] => {
              const impact = planImpactFor(data, x);
              const l = outcomeLabel(data, x.outcomeId);
              return [
                {
                  kind: "kpis",
                  items: [
                    { label: x.title, value: `${l.code}` },
                    { label: "قبل المعالجة", value: pctText(impact.beforeAvg) },
                    { label: "بعد المعالجة", value: pctText(impact.afterAvg) },
                    {
                      label: "مقدار التغير",
                      value:
                        impact.change === null
                          ? "بانتظار القياس"
                          : `${impact.change > 0 ? "+" : ""}${impact.change}`,
                    },
                    { label: "تحسنوا", value: String(impact.improved) },
                    { label: "يحتاجون تدخلًا إضافيًا", value: String(impact.needMore) },
                  ],
                },
                {
                  kind: "table",
                  title: `${x.title} — ${l.title}`,
                  head: ["م", "الطالب", "قبل", "بعد", "التغير", "النتيجة"],
                  rows: impact.rows.map((r, i) => [
                    i + 1,
                    students.get(r.studentId)?.name ?? "—",
                    pctText(r.before),
                    pctText(r.after),
                    r.change === null ? "—" : `${r.change > 0 ? "+" : ""}${r.change}`,
                    r.after === null
                      ? "بانتظار اختبار لاحق يقيس الناتج"
                      : r.needsMore
                        ? r.improved
                          ? "تحسن ويحتاج متابعة"
                          : "يحتاج تدخلًا إضافيًا"
                        : "أتقن الناتج",
                  ]),
                },
              ];
            })
            .concat([{ kind: "text", title: "ملاحظة", lines: [CAUTION] }])
        : [
            {
              kind: "text",
              title: "لا توجد مجموعات علاجية",
              lines: ["أنشئ مجموعة علاجية من تبويب «المعالجة وقياس الأثر»."],
            },
          ],
    );
  }

  // executive
  const scope = scopeNafes(data, p);
  const d = dashboardStats(scope, s);
  const label = (x: { outcomeId: string; masteryPct: number | null }) => {
    const l = outcomeLabel(data, x.outcomeId);
    return `${l.code} — ${l.title}`;
  };
  const open = scope.tests
    .filter((t) => t.status !== "approved")
    .map((t) => ({ t, pr: testProgress(data, t) }))
    .filter((x) => x.pr.remaining > 0 || x.t.status === "draft");
  return base("التقرير التنفيذي لتحليل اختبارات نافس", "ملخص لقائد المدرسة", filterMeta(data, p), [
    {
      kind: "kpis",
      items: [
        { label: "الاختبارات المنفذة", value: String(d.testsDone) },
        { label: "الطلاب المشاركون", value: String(d.participants) },
        { label: "متوسط الأداء العام", value: pctText(d.averagePct) },
        { label: "متوسط إتقان النواتج", value: pctText(d.masteryPct) },
        { label: "يحتاجون دعمًا", value: String(d.needSupport) },
        { label: "تحسن أداؤهم", value: String(d.improvedStudents) },
      ],
    },
    {
      kind: "table",
      title: "المؤشرات حسب الصف والمادة",
      head: [
        "الصف",
        "المادة",
        "الاختبارات",
        "المشاركون",
        "متوسط الأداء",
        "إتقان النواتج",
        "يحتاجون دعمًا",
      ],
      rows: schoolSummary(data, p).map((r) => [
        r.grade,
        r.subject,
        r.tests,
        r.participants,
        pctText(r.averagePct),
        pctText(r.masteryPct),
        r.support,
      ]),
      empty: "لا توجد نتائج مرصودة.",
    },
    {
      kind: "table",
      title: "مقارنة الفصول",
      head: ["الفصل", "المشاركون", "متوسط الأداء", "إتقان النواتج", "يحتاجون دعمًا", "أضعف ناتج"],
      rows: compareClasses(data, p).map((c) => [
        c.name,
        c.participants,
        pctText(c.averagePct),
        pctText(c.masteryPct),
        c.support,
        c.weakest,
      ]),
      empty: "لا توجد نتائج.",
    },
    {
      kind: "bars",
      title: "أضعف خمسة نواتج",
      items: d.weakest.map((x) => ({ label: label(x), pct: x.masteryPct })),
    },
    {
      kind: "bars",
      title: "أقوى خمسة نواتج",
      items: d.strongest.map((x) => ({ label: label(x), pct: x.masteryPct })),
    },
    {
      kind: "table",
      title: "النواتج الأكثر تكرارًا في الضعف",
      head: ["ناتج التعلم", "طلاب بضعف متكرر", "نسبة الإتقان"],
      rows: d.repeatedWeak.map((x) => [label(x), x.repeatedWeak, pctText(x.masteryPct)]),
      empty: "لا يوجد ضعف متكرر.",
    },
    {
      kind: "table",
      title: "المعالجة",
      head: ["الحالة", "عدد المجموعات"],
      rows: (Object.keys(NAFES_PLAN_STATUSES) as (keyof typeof NAFES_PLAN_STATUSES)[]).map((k) => [
        NAFES_PLAN_STATUSES[k],
        plans.filter((x) => x.status === k).length,
      ]),
    },
    {
      kind: "table",
      title: "اختبارات لم يكتمل رصدها",
      head: ["الاختبار", "الحالة", "المرصود", "المتبقي"],
      rows: open.map((x) => [
        x.t.title,
        NAFES_STATUSES[x.t.status],
        `${x.pr.recorded} من ${x.pr.eligible}`,
        x.pr.remaining,
      ]),
      empty: "كل الاختبارات مكتملة الرصد.",
    },
    { kind: "text", title: "ملاحظة", lines: [CAUTION] },
  ]);
}

const esc = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c,
  );
const barColor = (pct: number, s: NafesSettings) =>
  ({ mastered: "#15803d", partial: "#b45309", support: "#b91c1c" })[levelOf(pct, s)];

function blockHtml(b: ReportBlock, s: NafesSettings): string {
  if (b.kind === "kpis")
    return `<div class="kpis">${b.items.map((i) => `<div><span>${esc(i.label)}</span><b>${esc(i.value)}</b></div>`).join("")}</div>`;
  if (b.kind === "text")
    return b.lines.length
      ? `<h2>${esc(b.title)}</h2>${b.lines.map((l) => `<p class="li">• ${esc(l)}</p>`).join("")}`
      : "";
  if (b.kind === "bars")
    return b.items.length
      ? `<h2>${esc(b.title)}</h2><div class="bars">${b.items.map((i) => `<div class="bar"><span class="bl">${esc(i.label)}</span><span class="bt"><i style="width:${i.pct ?? 0}%;background:${i.pct === null ? "#94a3b8" : barColor(i.pct, s)}"></i></span><b>${i.pct === null ? "—" : `${i.pct}٪`}</b></div>`).join("")}</div>`
      : "";
  return `<h2>${esc(b.title)}</h2>${b.rows.length ? `<table><thead><tr>${b.head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>` : `<p class="muted">${esc(b.empty ?? "لا توجد بيانات.")}</p>`}`;
}

export type ReportLetterhead = {
  educationDirectorate: string;
  schoolName: string;
  academicYear: string;
  ministryLogoUrl: string | null;
  principalName: string;
  vicePrincipalName: string;
};
/** One escaped HTML document used for both printing and the PDF, with the school's letterhead. */
export function nafesReportHtml(doc: ReportDoc, h: ReportLetterhead): string {
  const today = new Intl.DateTimeFormat("ar-SA", { dateStyle: "long" }).format(new Date());
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(doc.title)} — ${esc(doc.subtitle)}</title><style>
@page{size:A4;margin:12mm}
*{box-sizing:border-box}body{margin:0;background:#fff;color:#172a35;font-family:Tajawal,Tahoma,Arial,sans-serif;font-size:11.5px;line-height:1.5;padding:8mm}
@media print{body{padding:0}}
.letterhead{display:flex;flex-direction:column;align-items:center;gap:6px;border-bottom:1px solid #c8d5d8;padding-bottom:10px;font-weight:700}
.letterhead .official{display:flex;align-items:center;justify-content:center;gap:14px;width:100%;min-height:72px}
.letterhead img{width:82px;height:66px;object-fit:contain;flex-shrink:0}
.letterhead .divider{width:2px;height:56px;background:#159b97;flex-shrink:0}
.letterhead .identity-text{text-align:right;line-height:1.8}
.letterhead .left{text-align:center;font-weight:400;font-size:10.5px;width:100%}
h1{font-size:21px;margin:14px 0 2px;text-align:center;color:#0f766e}.sub{text-align:center;color:#52636b;margin:0 0 10px;font-size:13px}
.meta{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:8px 0}.meta div{border:1px solid #c8d5d8;border-radius:6px;padding:4px 8px;background:#f6fafa}.meta span{display:block;font-size:10px;color:#52636b}
.kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0;break-inside:avoid}.kpis div{border:1px solid #c8d5d8;border-radius:8px;padding:7px 10px;text-align:center}.kpis span{display:block;font-size:10.5px;color:#52636b}.kpis b{font-size:17px}
h2{font-size:14px;margin:14px 0 6px;border-right:3px solid #0f766e;padding-right:8px;break-after:avoid}
table{width:100%;border-collapse:collapse;font-size:11px;margin-bottom:6px}th{background:#0f766e;color:#fff;padding:5px 4px;border:1px solid #0f766e}td{border:1px solid #c8d5d8;padding:4px 5px;text-align:center;vertical-align:top}
td:nth-child(2){text-align:right}tr{break-inside:avoid}thead{display:table-header-group}.letterhead,.meta{break-inside:avoid}tbody tr:nth-child(even){background:#f6fafa}
.bars{display:grid;gap:5px}.bar{display:grid;grid-template-columns:minmax(0,1fr) 34% 44px;gap:8px;align-items:center;break-inside:avoid}.bl{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.bt{height:9px;background:#e5ecee;border-radius:5px;overflow:hidden;direction:ltr}.bt i{display:block;height:100%;border-radius:5px}
.li{margin:2px 0}.muted{color:#52636b}.foot{margin-top:10px;color:#52636b;font-size:10.5px}
.sign{display:flex;justify-content:space-between;margin-top:16px;font-weight:700;break-inside:avoid}.sign div{text-align:center;min-width:190px}.sign span{display:block;margin-top:4px;font-weight:400}
*{print-color-adjust:exact;-webkit-print-color-adjust:exact}
</style></head><body>
<header class="letterhead"><div class="official">${h.ministryLogoUrl ? `<img alt="شعار وزارة التعليم" src="${esc(h.ministryLogoUrl)}">` : ""}<span class="divider" aria-hidden="true"></span><div class="identity-text">المملكة العربية السعودية<br>وزارة التعليم<br>${esc(h.educationDirectorate || "الإدارة العامة للتعليم بالمنطقة الشرقية")}<br><b>${esc(h.schoolName || "اسم المدرسة")}</b></div></div><div class="left">${esc(h.academicYear)} · ${esc(doc.unitLabel ?? "تحليل اختبارات نافس")} · ${esc(today)}</div></header>
<h1>${esc(doc.title)}</h1><p class="sub">${esc(doc.subtitle)}</p>
${doc.meta.length ? `<div class="meta">${doc.meta.map(([k, v]) => `<div><span>${esc(k)}</span>${esc(v)}</div>`).join("")}</div>` : ""}
${doc.blocks.map((b) => blockHtml(b, doc.settings)).join("")}
<p class="foot">${esc(doc.footNote ?? `مستويات الأداء: متقن ${doc.settings.masteryMin}٪ فأكثر · متوسط من ${doc.settings.supportBelow}٪ إلى أقل من ${doc.settings.masteryMin}٪ · يحتاج دعمًا أقل من ${doc.settings.supportBelow}٪.`)}</p>
<div class="sign"><div>وكيل الشؤون التعليمية<span>${esc(h.vicePrincipalName)}</span></div><div>مدير المدرسة<span>${esc(h.principalName)}</span></div></div>
</body></html>`;
}

async function htmlFor(doc: ReportDoc) {
  const h = await getLetterhead();
  return nafesReportHtml(doc, {
    educationDirectorate: h.educationDirectorate,
    schoolName: h.schoolName,
    academicYear: h.academicYear,
    ministryLogoUrl: h.ministryLogoUrl,
    principalName: h.principalName,
    vicePrincipalName: h.vicePrincipalName,
  });
}
const fileName = (doc: ReportDoc) =>
  `${doc.title} - ${doc.subtitle}`.replace(/[\\/:*?"<>|]/g, " ").slice(0, 120);
export async function printNafesReport(doc: ReportDoc) {
  await printInitiativeReport(await htmlFor(doc));
}
export async function downloadNafesReportPdf(doc: ReportDoc) {
  const blob = await exportInitiativeReportPdf(await htmlFor(doc), {
    unlimitedPages: true,
    fitSinglePage: true,
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${fileName(doc)}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
/** Sheets of the Excel export: a summary plus one sheet per table or chart. */
export function nafesReportSheets(doc: ReportDoc): { name: string; rows: (string | number)[][] }[] {
  const summary: (string | number)[][] = [
    [doc.title],
    [doc.subtitle],
    [],
    ...doc.meta.map(([k, v]) => [k, v]),
  ];
  const sheets: { name: string; rows: (string | number)[][] }[] = [];
  const used = new Set<string>(["ملخص"]);
  const unique = (title: string) => {
    const base = title.replace(/[\\/?*[\]:]/g, " ").slice(0, 28) || "جدول";
    let name = base;
    let i = 2;
    while (used.has(name)) {
      name = `${base.slice(0, 25)} ${i}`;
      i += 1;
    }
    used.add(name);
    return name;
  };
  for (const b of doc.blocks) {
    if (b.kind === "kpis") summary.push([], ...b.items.map((i) => [i.label, i.value]));
    else if (b.kind === "text") {
      if (b.lines.length) summary.push([], [b.title], ...b.lines.map((l) => [l]));
    } else if (b.kind === "bars") {
      if (b.items.length)
        sheets.push({
          name: unique(b.title),
          rows: [["البند", "النسبة"], ...b.items.map((i) => [i.label, i.pct ?? ""])],
        });
    } else sheets.push({ name: unique(b.title), rows: [b.head, ...b.rows] });
  }
  return [{ name: "ملخص", rows: summary }, ...sheets];
}
export async function downloadNafesReportExcel(doc: ReportDoc) {
  const XLSX = await import("xlsx");
  const book = XLSX.utils.book_new();
  for (const s of nafesReportSheets(doc)) {
    const sheet = XLSX.utils.aoa_to_sheet(s.rows);
    sheet["!views"] = [{ RTL: true }];
    XLSX.utils.book_append_sheet(book, sheet, s.name);
  }
  XLSX.writeFile(book, `${fileName(doc)}.xlsx`);
}
/** Students a per-test report may be printed for. */
export const reportStudentIds = (data: NafesData, testId: string, classId?: string) => {
  const t = data.tests.find((x) => x.id === testId);
  return t ? eligibleStudentIds(data, t, classId) : [];
};
