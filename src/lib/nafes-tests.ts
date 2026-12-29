/** Pure rules for «تحليل اختبارات نافس»: codes, matrix checks, mastery, cumulative tracking and remediation impact. */

export const NAFES_STATUSES = {
  draft: "قيد الإعداد",
  ready: "جاهز للرصد",
  completed: "مكتمل",
  approved: "معتمد",
} as const;
export type NafesStatus = keyof typeof NAFES_STATUSES;
export type NafesEntryMode = "total" | "detailed";
export const NAFES_MODES: Record<NafesEntryMode, string> = {
  detailed: "تفصيلي — درجة كل سؤال",
  total: "إجمالي — الدرجة النهائية فقط",
};

export type NafesSettings = { masteryMin: number; supportBelow: number; changePoints: number };
export const DEFAULT_NAFES_SETTINGS: NafesSettings = {
  masteryMin: 80,
  supportBelow: 50,
  changePoints: 10,
};

export type NafesLevel = "mastered" | "partial" | "support";
export const NAFES_LEVELS: Record<NafesLevel, string> = {
  mastered: "متقن",
  partial: "متوسط",
  support: "يحتاج دعمًا",
};
export type NafesTrend = "improved" | "declined" | "stable" | "single";
export const NAFES_TRENDS: Record<NafesTrend, string> = {
  improved: "تحسّن",
  declined: "تراجع",
  stable: "مستقر",
  single: "قياس واحد",
};

export type NafesTest = {
  id: string;
  title: string;
  testNumber: number;
  subjectId: string;
  gradeId: string;
  termId: string | null;
  testDate: string;
  totalScore: number;
  questionCount: number;
  description: string | null;
  testFilePath: string | null;
  answerKeyPath: string | null;
  status: NafesStatus;
  entryMode: NafesEntryMode;
  createdBy: string;
  createdByName: string;
  createdAt: string;
};
export type NafesQuestion = {
  id: string;
  testId: string;
  number: number;
  reference: string | null;
  maxScore: number;
  correctAnswer: string | null;
};
export type NafesLink = {
  id: string;
  questionId: string;
  testId: string;
  outcomeId: string;
  weight: number;
  outcomeCode: string;
  outcomeTitle: string;
  domainName: string | null;
};
export type NafesOutcome = {
  id: string;
  subjectId: string;
  gradeId: string | null;
  domainName: string;
  title: string;
  description: string | null;
  orderIndex: number;
  officialCode: string | null;
  isActive: boolean;
};
/** One student's total in one test; `score` is null when absent or nothing is recorded yet. */
export type ResultTotal = {
  resultId: string;
  testId: string;
  studentId: string;
  classId: string | null;
  className: string;
  isAbsent: boolean;
  score: number | null;
  answeredCount: number;
};
/** One student's earned and possible marks on one outcome in one detailed test (answered questions only). */
export type OutcomeResult = {
  testId: string;
  studentId: string;
  classId: string | null;
  outcomeId: string;
  questionCount: number;
  answeredCount: number;
  maxScore: number;
  score: number;
};
export type QuestionScore = { resultId: string; questionId: string; score: number };

const ROLE_MANAGE = ["main_admin", "principal", "vice_principal"];
const ROLE_VIEW_ALL = [...ROLE_MANAGE, "counselor", "administrative_staff"];
const ROLE_STAFF = [...ROLE_VIEW_ALL, "teacher", "activity_leader"];
/** Who may open the unit, record scores, manage tests and see every class. Students never open it. */
export function nafesAccess(roles: readonly string[]) {
  const canManage = roles.some((r) => ROLE_MANAGE.includes(r));
  return {
    canOpen: roles.some((r) => ROLE_STAFF.includes(r)),
    canManage,
    canRecord: canManage || roles.includes("teacher"),
    viewAll: roles.some((r) => ROLE_VIEW_ALL.includes(r)),
  };
}

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
export const toArabicDigits = (value: string | number) =>
  String(value).replace(/\d/g, (d) => AR_DIGITS[Number(d)] ?? d);
export const normalizeDigits = (value: string) =>
  value
    .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/٫/g, ".");
const round1 = (n: number) => Math.round(n * 10) / 10;
export const round2 = (n: number) => Math.round(n * 100) / 100;

/** Percentage of earned over possible marks, or null when nothing was possible. */
export function percentOf(score: number, max: number): number | null {
  return max > 0 ? round1((score / max) * 100) : null;
}
export function levelOf(pct: number, s: NafesSettings): NafesLevel {
  if (pct >= s.masteryMin) return "mastered";
  return pct < s.supportBelow ? "support" : "partial";
}
/** A change counts only when it reaches the configured points; smaller differences are «مستقر». */
export function trendOf(first: number, last: number, times: number, s: NafesSettings): NafesTrend {
  if (times < 2) return "single";
  const diff = last - first;
  if (diff >= s.changePoints) return "improved";
  return diff <= -s.changePoints ? "declined" : "stable";
}

/** Automatic outcome codes (subject letter + grade + order, e.g. ر٦-٠٥); an official code typed in Tanafas wins. */
export function buildOutcomeCodes(
  outcomes: readonly NafesOutcome[],
  subjects: readonly { id: string; name: string }[],
  grades: readonly { id: string; levelNumber: number }[],
): Map<string, string> {
  const letter = new Map(subjects.map((s) => [s.id, s.name.trim().replace(/^ال/u, "")[0] ?? "ن"]));
  const level = new Map(grades.map((g) => [g.id, g.levelNumber]));
  const groups = new Map<string, NafesOutcome[]>();
  for (const o of outcomes) {
    const k = `${o.subjectId}|${o.gradeId ?? ""}`;
    groups.set(k, [...(groups.get(k) ?? []), o]);
  }
  const codes = new Map<string, string>();
  for (const list of groups.values()) {
    [...list]
      .sort(
        (a, b) =>
          a.orderIndex - b.orderIndex ||
          a.title.localeCompare(b.title, "ar") ||
          a.id.localeCompare(b.id),
      )
      .forEach((o, i) => {
        const official = o.officialCode?.trim();
        codes.set(
          o.id,
          official ||
            `${letter.get(o.subjectId) ?? "ن"}${toArabicDigits(level.get(o.gradeId ?? "") ?? "")}-${toArabicDigits(String(i + 1).padStart(2, "0"))}`,
        );
      });
  }
  return codes;
}

export type MatrixRow = {
  outcomeId: string;
  code: string;
  title: string;
  domain: string;
  questionNumbers: number[];
  questionCount: number;
  score: number;
};
export type MatrixCheck = {
  rows: MatrixRow[];
  unlinkedOutcomeIds: string[];
  unlinkedQuestions: number[];
  badWeightQuestions: number[];
  questionsTotal: number;
  issues: string[];
  warnings: string[];
  ready: boolean;
};

/** Groups questions under each outcome and lists what blocks approval. A split question shares its mark by weight, never twice. */
export function checkMatrix(
  test: { totalScore: number; questionCount: number; entryMode: NafesEntryMode },
  questions: readonly NafesQuestion[],
  links: readonly NafesLink[],
  scopeOutcomeIds: readonly string[],
): MatrixCheck {
  const byQuestion = new Map<string, NafesLink[]>();
  for (const l of links) byQuestion.set(l.questionId, [...(byQuestion.get(l.questionId) ?? []), l]);
  const rows = new Map<string, MatrixRow>();
  const unlinkedQuestions: number[] = [];
  const badWeightQuestions: number[] = [];
  const sorted = [...questions].sort((a, b) => a.number - b.number);
  for (const q of sorted) {
    const ls = byQuestion.get(q.id) ?? [];
    if (!ls.length) {
      unlinkedQuestions.push(q.number);
      continue;
    }
    if (Math.abs(ls.reduce((n, l) => n + l.weight, 0) - 100) > 0.001)
      badWeightQuestions.push(q.number);
    for (const l of ls) {
      const row = rows.get(l.outcomeId) ?? {
        outcomeId: l.outcomeId,
        code: l.outcomeCode,
        title: l.outcomeTitle,
        domain: l.domainName ?? "",
        questionNumbers: [],
        questionCount: 0,
        score: 0,
      };
      row.questionNumbers.push(q.number);
      row.questionCount += 1;
      row.score = round2(row.score + (q.maxScore * l.weight) / 100);
      rows.set(l.outcomeId, row);
    }
  }
  const questionsTotal = round2(sorted.reduce((n, q) => n + q.maxScore, 0));
  const issues: string[] = [];
  const warnings: string[] = [];
  if (test.entryMode === "detailed") {
    if (!sorted.length) issues.push("لم تُضف أسئلة الاختبار بعد.");
    if (unlinkedQuestions.length)
      issues.push(`أسئلة غير مربوطة بناتج تعلم: ${unlinkedQuestions.join("، ")}.`);
    if (badWeightQuestions.length)
      issues.push(`أسئلة مجموع أوزان نواتجها لا يساوي ١٠٠٪: ${badWeightQuestions.join("، ")}.`);
    if (sorted.length && Math.abs(questionsTotal - test.totalScore) > 0.001)
      issues.push(
        `مجموع درجات الأسئلة (${questionsTotal}) لا يطابق الدرجة الكلية (${test.totalScore}).`,
      );
    if (sorted.length && test.questionCount && sorted.length !== test.questionCount)
      warnings.push(
        `عدد الأسئلة المضافة (${sorted.length}) يختلف عن العدد المسجل في بيانات الاختبار (${test.questionCount}).`,
      );
  }
  const linked = new Set(rows.keys());
  return {
    rows: [...rows.values()].sort(
      (a, b) => (a.questionNumbers[0] ?? 0) - (b.questionNumbers[0] ?? 0),
    ),
    unlinkedOutcomeIds: scopeOutcomeIds.filter((id) => !linked.has(id)),
    unlinkedQuestions,
    badWeightQuestions,
    questionsTotal,
    issues,
    warnings,
    ready: issues.length === 0,
  };
}

export type QuestionStat = {
  questionId: string;
  number: number;
  maxScore: number;
  answered: number;
  correct: number;
  wrong: number;
  correctPct: number | null;
  averagePct: number | null;
  codes: string[];
};
export type OutcomeStat = {
  outcomeId: string;
  code: string;
  title: string;
  domain: string;
  questionCount: number;
  maxScore: number;
  earned: number;
  possible: number;
  masteryPct: number | null;
  measured: number;
  mastered: number;
  notMastered: number;
  support: number;
};
export type StudentScore = { studentId: string; score: number; pct: number; level: NafesLevel };
export type TestAnalysis = {
  eligible: number;
  participants: number;
  absent: number;
  notRecorded: number;
  average: number | null;
  averagePct: number | null;
  highest: number | null;
  lowest: number | null;
  levels: Record<NafesLevel, number>;
  students: StudentScore[];
  /** False for total-only tests: outcome mastery is never inferred from the final mark. */
  outcomesAvailable: boolean;
  questions: QuestionStat[];
  hardest: QuestionStat[];
  outcomes: OutcomeStat[];
};

/** Full analysis of one test for the given students (a class, a grade or everyone). */
export function analyzeTest(input: {
  test: Pick<NafesTest, "totalScore" | "entryMode">;
  questions: readonly NafesQuestion[];
  links: readonly NafesLink[];
  totals: readonly ResultTotal[];
  outcomeResults: readonly OutcomeResult[];
  questionScores?: readonly QuestionScore[];
  eligibleStudentIds: readonly string[];
  settings: NafesSettings;
}): TestAnalysis {
  const { test, settings } = input;
  const eligible = new Set(input.eligibleStudentIds);
  const totals = input.totals.filter((t) => eligible.has(t.studentId));
  const scored = totals.filter((t) => !t.isAbsent && t.score !== null);
  const students: StudentScore[] = scored.map((t) => {
    const pct = percentOf(t.score ?? 0, test.totalScore) ?? 0;
    return { studentId: t.studentId, score: t.score ?? 0, pct, level: levelOf(pct, settings) };
  });
  const levels: Record<NafesLevel, number> = { mastered: 0, partial: 0, support: 0 };
  for (const s of students) levels[s.level] += 1;
  const scores = students.map((s) => s.score);
  const average = scores.length ? round2(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  const absent = totals.filter((t) => t.isAbsent).length;

  const detailed = test.entryMode === "detailed";
  const linksByQuestion = new Map<string, NafesLink[]>();
  for (const l of input.links)
    linksByQuestion.set(l.questionId, [...(linksByQuestion.get(l.questionId) ?? []), l]);
  const resultIds = new Set(totals.filter((t) => !t.isAbsent).map((t) => t.resultId));
  const byQuestion = new Map<string, number[]>();
  for (const s of input.questionScores ?? [])
    if (resultIds.has(s.resultId))
      byQuestion.set(s.questionId, [...(byQuestion.get(s.questionId) ?? []), s.score]);
  const questions: QuestionStat[] = !detailed
    ? []
    : [...input.questions]
        .sort((a, b) => a.number - b.number)
        .map((q) => {
          const list = byQuestion.get(q.id) ?? [];
          const correct = list.filter((v) => v >= q.maxScore).length;
          return {
            questionId: q.id,
            number: q.number,
            maxScore: q.maxScore,
            answered: list.length,
            correct,
            wrong: list.length - correct,
            correctPct: list.length ? round1((correct / list.length) * 100) : null,
            averagePct: list.length
              ? percentOf(
                  list.reduce((a, b) => a + b, 0),
                  q.maxScore * list.length,
                )
              : null,
            codes: (linksByQuestion.get(q.id) ?? []).map((l) => l.outcomeCode),
          };
        });
  const hardest = questions
    .filter((q) => q.answered > 0)
    .sort((a, b) => (a.averagePct ?? 0) - (b.averagePct ?? 0) || a.number - b.number)
    .slice(0, 5);

  const matrix = checkMatrix(
    { totalScore: test.totalScore, questionCount: 0, entryMode: test.entryMode },
    input.questions,
    input.links,
    [],
  );
  const perOutcome = new Map<string, OutcomeResult[]>();
  for (const r of input.outcomeResults)
    if (eligible.has(r.studentId) && r.answeredCount === r.questionCount)
      perOutcome.set(r.outcomeId, [...(perOutcome.get(r.outcomeId) ?? []), r]);
  const outcomes: OutcomeStat[] = !detailed
    ? []
    : matrix.rows.map((row) => {
        const list = perOutcome.get(row.outcomeId) ?? [];
        const earned = round2(list.reduce((n, r) => n + r.score, 0));
        const possible = round2(list.reduce((n, r) => n + r.maxScore, 0));
        const pcts = list
          .map((r) => percentOf(r.score, r.maxScore))
          .filter((p): p is number => p !== null);
        const mastered = pcts.filter((p) => p >= settings.masteryMin).length;
        return {
          outcomeId: row.outcomeId,
          code: row.code,
          title: row.title,
          domain: row.domain,
          questionCount: row.questionCount,
          maxScore: row.score,
          earned,
          possible,
          masteryPct: percentOf(earned, possible),
          measured: pcts.length,
          mastered,
          notMastered: pcts.length - mastered,
          support: pcts.filter((p) => p < settings.supportBelow).length,
        };
      });

  return {
    eligible: eligible.size,
    participants: scored.length,
    absent,
    notRecorded: Math.max(0, eligible.size - scored.length - absent),
    average,
    averagePct: average === null ? null : percentOf(average, test.totalScore),
    highest: scores.length ? Math.max(...scores) : null,
    lowest: scores.length ? Math.min(...scores) : null,
    levels,
    students,
    outcomesAvailable: detailed,
    questions,
    hardest,
    outcomes,
  };
}

type TestOrder = Pick<NafesTest, "id" | "title" | "testDate" | "testNumber" | "createdAt">;
const byTestOrder = (a: TestOrder, b: TestOrder) =>
  a.testDate.localeCompare(b.testDate) ||
  a.testNumber - b.testNumber ||
  a.createdAt.localeCompare(b.createdAt);

export type OutcomeMeasure = {
  testId: string;
  title: string;
  date: string;
  pct: number;
  score: number;
  maxScore: number;
  classId: string | null;
};
export type OutcomeTrack = {
  studentId: string;
  outcomeId: string;
  measures: OutcomeMeasure[];
  times: number;
  firstPct: number;
  lastPct: number;
  change: number;
  trend: NafesTrend;
  level: NafesLevel;
  supportCount: number;
  repeatedWeak: boolean;
  classId: string | null;
};

/** Follows every student on every outcome across all detailed tests, oldest first. Unmeasured outcomes produce no track. */
export function trackOutcomes(
  outcomeResults: readonly OutcomeResult[],
  tests: readonly TestOrder[],
  settings: NafesSettings,
): OutcomeTrack[] {
  const order = new Map([...tests].sort(byTestOrder).map((t, i) => [t.id, { i, t }]));
  const groups = new Map<string, OutcomeResult[]>();
  for (const r of outcomeResults) {
    if (!order.has(r.testId) || r.maxScore <= 0 || r.answeredCount !== r.questionCount) continue;
    const k = `${r.studentId}|${r.outcomeId}`;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const tracks: OutcomeTrack[] = [];
  for (const list of groups.values()) {
    const measures = [...list]
      .sort((a, b) => (order.get(a.testId)?.i ?? 0) - (order.get(b.testId)?.i ?? 0))
      .map((r): OutcomeMeasure => {
        const t = order.get(r.testId)?.t;
        return {
          testId: r.testId,
          title: t?.title ?? "",
          date: t?.testDate ?? "",
          pct: percentOf(r.score, r.maxScore) ?? 0,
          score: r.score,
          maxScore: r.maxScore,
          classId: r.classId,
        };
      });
    const first = measures[0];
    const last = measures.at(-1);
    if (!first || !last) continue;
    const supportCount = measures.filter((m) => m.pct < settings.supportBelow).length;
    tracks.push({
      studentId: list[0]?.studentId ?? "",
      outcomeId: list[0]?.outcomeId ?? "",
      measures,
      times: measures.length,
      firstPct: first.pct,
      lastPct: last.pct,
      change: round1(last.pct - first.pct),
      trend: trendOf(first.pct, last.pct, measures.length, settings),
      level: levelOf(last.pct, settings),
      supportCount,
      repeatedWeak: supportCount >= 2 && last.pct < settings.masteryMin,
      classId: last.classId,
    });
  }
  return tracks;
}

export type StudentTestRow = {
  testId: string;
  title: string;
  date: string;
  subjectId: string;
  score: number | null;
  total: number;
  pct: number | null;
  isAbsent: boolean;
  mode: NafesEntryMode;
};
export type StudentProfile = {
  tests: StudentTestRow[];
  tracks: OutcomeTrack[];
  improved: OutcomeTrack[];
  declined: OutcomeTrack[];
  repeatedWeak: OutcomeTrack[];
  strengths: OutcomeTrack[];
  weaknesses: OutcomeTrack[];
  unmeasuredOutcomeIds: string[];
  averagePct: number | null;
};

/** The permanent cumulative file of one student. An unmeasured outcome is listed apart and never counted as weak. */
export function studentProfile(input: {
  studentId: string;
  tests: readonly NafesTest[];
  totals: readonly ResultTotal[];
  tracks: readonly OutcomeTrack[];
  scopeOutcomeIds: readonly string[];
}): StudentProfile {
  const testsById = new Map(input.tests.map((t) => [t.id, t]));
  const rows: StudentTestRow[] = input.totals
    .filter((t) => t.studentId === input.studentId && testsById.has(t.testId))
    .map((t) => {
      const test = testsById.get(t.testId) as NafesTest;
      return {
        testId: t.testId,
        title: test.title,
        date: test.testDate,
        subjectId: test.subjectId,
        score: t.score,
        total: test.totalScore,
        pct: t.score === null ? null : percentOf(t.score, test.totalScore),
        isAbsent: t.isAbsent,
        mode: test.entryMode,
      };
    })
    .sort((a, b) =>
      byTestOrder(testsById.get(a.testId) as NafesTest, testsById.get(b.testId) as NafesTest),
    );
  const scope = new Set(input.scopeOutcomeIds);
  const tracks = input.tracks.filter(
    (t) => t.studentId === input.studentId && scope.has(t.outcomeId),
  );
  const measured = new Set(tracks.map((t) => t.outcomeId));
  const pcts = rows.map((r) => r.pct).filter((p): p is number => p !== null);
  return {
    tests: rows,
    tracks,
    improved: tracks.filter((t) => t.trend === "improved"),
    declined: tracks.filter((t) => t.trend === "declined"),
    repeatedWeak: tracks.filter((t) => t.repeatedWeak),
    strengths: tracks.filter((t) => t.level === "mastered"),
    weaknesses: tracks.filter((t) => t.level === "support"),
    unmeasuredOutcomeIds: input.scopeOutcomeIds.filter((id) => !measured.has(id)),
    averagePct: pcts.length ? round1(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null,
  };
}

export type OutcomeGroupStat = {
  outcomeId: string;
  students: number;
  masteryPct: number | null;
  mastered: number;
  partial: number;
  support: number;
  repeatedWeak: number;
  improved: number;
  declined: number;
};
/** Current standing of a group on each outcome, from every student's latest measurement. */
export function summarizeOutcomes(tracks: readonly OutcomeTrack[]): OutcomeGroupStat[] {
  const groups = new Map<string, OutcomeTrack[]>();
  for (const t of tracks) groups.set(t.outcomeId, [...(groups.get(t.outcomeId) ?? []), t]);
  return [...groups.entries()].map(([outcomeId, list]) => {
    const last = list.map((t) => t.measures.at(-1)).filter((m): m is OutcomeMeasure => Boolean(m));
    return {
      outcomeId,
      students: list.length,
      masteryPct: percentOf(
        last.reduce((n, m) => n + m.score, 0),
        last.reduce((n, m) => n + m.maxScore, 0),
      ),
      mastered: list.filter((t) => t.level === "mastered").length,
      partial: list.filter((t) => t.level === "partial").length,
      support: list.filter((t) => t.level === "support").length,
      repeatedWeak: list.filter((t) => t.repeatedWeak).length,
      improved: list.filter((t) => t.trend === "improved").length,
      declined: list.filter((t) => t.trend === "declined").length,
    };
  });
}

export type NafesFilters = {
  subjectId?: string;
  gradeId?: string;
  classId?: string;
  testId?: string;
  from?: string;
  to?: string;
};
/** Narrows tests, totals and outcome results to one filter set so every screen and report reads the same scope. */
export function scopeNafes<
  T extends {
    tests: readonly NafesTest[];
    totals: readonly ResultTotal[];
    outcomeResults: readonly OutcomeResult[];
  },
>(data: T, f: NafesFilters) {
  const tests = data.tests.filter(
    (t) =>
      (!f.subjectId || t.subjectId === f.subjectId) &&
      (!f.gradeId || t.gradeId === f.gradeId) &&
      (!f.testId || t.id === f.testId) &&
      (!f.from || t.testDate >= f.from) &&
      (!f.to || t.testDate <= f.to),
  );
  const ids = new Set(tests.map((t) => t.id));
  return {
    tests,
    totals: data.totals.filter((t) => ids.has(t.testId) && (!f.classId || t.classId === f.classId)),
    outcomeResults: data.outcomeResults.filter(
      (r) => ids.has(r.testId) && (!f.classId || r.classId === f.classId),
    ),
  };
}

/** First-to-last change of each student's overall percentage within a subject (two tests or more). */
export function studentProgress(
  tests: readonly NafesTest[],
  totals: readonly ResultTotal[],
  settings: NafesSettings,
): Map<string, NafesTrend> {
  const sorted = [...tests].sort(byTestOrder);
  const index = new Map(sorted.map((t, i) => [t.id, i]));
  const byId = new Map(sorted.map((t) => [t.id, t]));
  const groups = new Map<string, { i: number; pct: number }[]>();
  for (const r of totals) {
    const t = byId.get(r.testId);
    if (!t || r.score === null) continue;
    const pct = percentOf(r.score, t.totalScore);
    if (pct === null) continue;
    const k = `${r.studentId}|${t.subjectId}`;
    groups.set(k, [...(groups.get(k) ?? []), { i: index.get(t.id) ?? 0, pct }]);
  }
  const rank: Record<NafesTrend, number> = { improved: 3, declined: 2, stable: 1, single: 0 };
  const out = new Map<string, NafesTrend>();
  for (const [key, list] of groups) {
    const student = key.split("|")[0] ?? "";
    const ordered = [...list].sort((a, b) => a.i - b.i);
    const trend = trendOf(ordered[0]?.pct ?? 0, ordered.at(-1)?.pct ?? 0, ordered.length, settings);
    const prev = out.get(student);
    if (!prev || rank[trend] > rank[prev]) out.set(student, trend);
  }
  return out;
}

export type DashboardStats = {
  testsDone: number;
  participants: number;
  averagePct: number | null;
  masteryPct: number | null;
  strongest: OutcomeGroupStat[];
  weakest: OutcomeGroupStat[];
  repeatedWeak: OutcomeGroupStat[];
  needSupport: number;
  improvedStudents: number;
};
export function dashboardStats(
  scope: {
    tests: readonly NafesTest[];
    totals: readonly ResultTotal[];
    outcomeResults: readonly OutcomeResult[];
  },
  settings: NafesSettings,
): DashboardStats {
  const byId = new Map(scope.tests.map((t) => [t.id, t]));
  const scored = scope.totals.filter((t) => t.score !== null && byId.has(t.testId));
  const pcts = scored
    .map((t) => percentOf(t.score ?? 0, byId.get(t.testId)?.totalScore ?? 0))
    .filter((p): p is number => p !== null);
  const tracks = trackOutcomes(scope.outcomeResults, scope.tests, settings);
  const groups = summarizeOutcomes(tracks).filter((g) => g.masteryPct !== null);
  const last = tracks.map((t) => t.measures.at(-1)).filter((m): m is OutcomeMeasure => Boolean(m));
  const ranked = [...groups].sort((a, b) => (b.masteryPct ?? 0) - (a.masteryPct ?? 0));
  const progress = studentProgress(scope.tests, scope.totals, settings);
  return {
    testsDone: new Set(scored.map((t) => t.testId)).size,
    participants: new Set(scored.map((t) => t.studentId)).size,
    averagePct: pcts.length ? round1(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null,
    masteryPct: percentOf(
      last.reduce((n, m) => n + m.score, 0),
      last.reduce((n, m) => n + m.maxScore, 0),
    ),
    strongest: ranked.slice(0, 5),
    weakest: [...ranked].reverse().slice(0, 5),
    repeatedWeak: groups
      .filter((g) => g.repeatedWeak > 0)
      .sort((a, b) => b.repeatedWeak - a.repeatedWeak)
      .slice(0, 5),
    needSupport: new Set(tracks.filter((t) => t.level === "support").map((t) => t.studentId)).size,
    improvedStudents: [...progress.values()].filter((v) => v === "improved").length,
  };
}

export type ImpactRow = {
  studentId: string;
  before: number | null;
  after: number | null;
  change: number | null;
  improved: boolean;
  needsMore: boolean | null;
};
export type PlanImpact = {
  rows: ImpactRow[];
  baselineTestId: string | null;
  followupTestId: string | null;
  beforeAvg: number | null;
  afterAvg: number | null;
  change: number | null;
  improved: number;
  needMore: number;
  pending: number;
};

/** Before/after of a remediation group on its outcome. Without a later test measuring the outcome the result stays «بانتظار القياس». */
export function planImpact(
  plan: {
    outcomeId: string;
    baselineTestId: string | null;
    followupTestId: string | null;
    plannedOn: string | null;
    executedOn: string | null;
  },
  studentIds: readonly string[],
  outcomeResults: readonly OutcomeResult[],
  tests: readonly TestOrder[],
  settings: NafesSettings,
): PlanImpact {
  const sorted = [...tests].sort(byTestOrder);
  const byId = new Map(sorted.map((t) => [t.id, t]));
  const cut = plan.executedOn ?? plan.plannedOn ?? "";
  const rowsOf = (studentId: string) =>
    outcomeResults
      .filter(
        (r) =>
          r.studentId === studentId &&
          r.outcomeId === plan.outcomeId &&
          r.maxScore > 0 &&
          byId.has(r.testId),
      )
      .sort((a, b) =>
        byTestOrder(byId.get(a.testId) as TestOrder, byId.get(b.testId) as TestOrder),
      );
  let baselineTestId = plan.baselineTestId;
  let followupTestId = plan.followupTestId;
  const rows: ImpactRow[] = studentIds.map((studentId) => {
    const list = rowsOf(studentId);
    const beforeRow = plan.baselineTestId
      ? list.find((r) => r.testId === plan.baselineTestId)
      : ([...list]
          .reverse()
          .find(
            (r) =>
              r.testId !== plan.followupTestId &&
              (!cut || (byId.get(r.testId)?.testDate ?? "") <= cut),
          ) ?? (plan.followupTestId ? undefined : list[0]));
    const afterRow = plan.followupTestId
      ? list.find((r) => r.testId === plan.followupTestId)
      : list.find(
          (r) =>
            r.testId !== beforeRow?.testId &&
            beforeRow !== undefined &&
            byTestOrder(byId.get(r.testId) as TestOrder, byId.get(beforeRow.testId) as TestOrder) >
              0 &&
            (!cut || (byId.get(r.testId)?.testDate ?? "") > cut),
        );
    if (!baselineTestId && beforeRow) baselineTestId = beforeRow.testId;
    if (!followupTestId && afterRow) followupTestId = afterRow.testId;
    const before = beforeRow ? percentOf(beforeRow.score, beforeRow.maxScore) : null;
    const after = afterRow ? percentOf(afterRow.score, afterRow.maxScore) : null;
    const change = before !== null && after !== null ? round1(after - before) : null;
    return {
      studentId,
      before,
      after,
      change,
      improved: change !== null && change >= settings.changePoints,
      needsMore: after === null ? null : after < settings.masteryMin,
    };
  });
  const avg = (list: (number | null)[]) => {
    const v = list.filter((n): n is number => n !== null);
    return v.length ? round1(v.reduce((a, b) => a + b, 0) / v.length) : null;
  };
  const paired = rows.filter((r) => r.before !== null && r.after !== null);
  const beforeAvg = avg(paired.map((r) => r.before));
  const afterAvg = avg(paired.map((r) => r.after));
  return {
    rows,
    baselineTestId,
    followupTestId,
    beforeAvg,
    afterAvg,
    change: beforeAvg !== null && afterAvg !== null ? round1(afterAvg - beforeAvg) : null,
    improved: rows.filter((r) => r.improved).length,
    needMore: rows.filter((r) => r.needsMore === true).length,
    pending: rows.filter((r) => r.after === null).length,
  };
}

/** One typed or pasted cell: a mark, «غ» for absent, empty to clear, or invalid. */
export function parseScoreCell(
  raw: string,
  max: number,
):
  | { kind: "score"; value: number }
  | { kind: "absent" }
  | { kind: "empty" }
  | { kind: "invalid"; reason: string } {
  const text = normalizeDigits(raw).trim();
  if (!text) return { kind: "empty" };
  if (/^(غ|غائب|غياب|a|abs)$/iu.test(text)) return { kind: "absent" };
  if (/^(صح|✓|✔|true)$/iu.test(text)) return { kind: "score", value: max };
  if (/^(خطأ|خطا|✗|x|false)$/iu.test(text)) return { kind: "score", value: 0 };
  const value = Number(text.replace(",", "."));
  if (!Number.isFinite(value)) return { kind: "invalid", reason: "قيمة غير رقمية" };
  if (value < 0) return { kind: "invalid", reason: "الدرجة لا تكون سالبة" };
  if (value > max) return { kind: "invalid", reason: `أعلى من الدرجة (${max})` };
  return { kind: "score", value: round2(value) };
}
/** Rows and columns copied from Excel (tab-separated lines). */
export function parsePastedGrid(text: string): string[][] {
  return text
    .replace(/\r/g, "")
    .split("\n")
    .filter((line, i, all) => line.length > 0 || i < all.length - 1)
    .map((line) => line.split("\t").map((c) => c.trim()));
}
