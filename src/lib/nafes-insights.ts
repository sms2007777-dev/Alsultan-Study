import type { NafesPlan, NafesStudent } from "@/lib/nafes-tests-data";
import {
  analyzeTest,
  percentOf,
  planImpact,
  scopeNafes,
  studentProfile,
  summarizeOutcomes,
  trackOutcomes,
  type NafesFilters,
  type NafesLevel,
  type NafesLink,
  type NafesOutcome,
  type NafesQuestion,
  type NafesSettings,
  type NafesTest,
  type NafesTrend,
  type OutcomeGroupStat,
  type OutcomeResult,
  type OutcomeTrack,
  type QuestionScore,
  type ResultTotal,
} from "@/lib/nafes-tests";

/** Everything the screens and the printed reports read, so both always describe the same data. */
export type NafesData = {
  subjects: { id: string; name: string }[];
  grades: { id: string; name: string; levelNumber: number }[];
  classes: { id: string; name: string; gradeId: string }[];
  students: NafesStudent[];
  outcomes: NafesOutcome[];
  codes: Map<string, string>;
  tests: NafesTest[];
  questions: NafesQuestion[];
  links: NafesLink[];
  totals: ResultTotal[];
  outcomeResults: OutcomeResult[];
  plans: NafesPlan[];
  settings: NafesSettings;
};

const round1 = (n: number) => Math.round(n * 10) / 10;
const avg = (list: number[]) =>
  list.length ? round1(list.reduce((a, b) => a + b, 0) / list.length) : null;
export const nameOf = <T extends { id: string; name: string }>(
  list: readonly T[],
  id: string | null | undefined,
) => list.find((x) => x.id === id)?.name ?? "—";

export type OutcomeLabel = { code: string; title: string; domain: string };
/** Live Tanafas text for an outcome; falls back to the copy saved with a test when the outcome is no longer listed. */
export function outcomeLabel(
  data: Pick<NafesData, "outcomes" | "codes" | "links">,
  outcomeId: string,
): OutcomeLabel {
  const o = data.outcomes.find((x) => x.id === outcomeId);
  if (o) return { code: data.codes.get(o.id) ?? "", title: o.title, domain: o.domainName };
  const l = data.links.find((x) => x.outcomeId === outcomeId);
  return {
    code: l?.outcomeCode ?? "",
    title: l?.outcomeTitle ?? "ناتج غير موجود",
    domain: l?.domainName ?? "",
  };
}
export const scopeOutcomes = (
  data: Pick<NafesData, "outcomes">,
  subjectId?: string,
  gradeId?: string,
) =>
  data.outcomes.filter(
    (o) =>
      o.isActive &&
      (!subjectId || o.subjectId === subjectId) &&
      (!gradeId || o.gradeId === gradeId),
  );

/** Students counted for a test: active students of its grade (or one class) plus anyone already recorded there. */
export function eligibleStudentIds(
  data: Pick<NafesData, "students" | "totals">,
  test: Pick<NafesTest, "id" | "gradeId">,
  classId?: string,
): string[] {
  const recorded = data.totals.filter((t) => t.testId === test.id);
  const elsewhere = new Set(
    classId ? recorded.filter((t) => t.classId !== classId).map((t) => t.studentId) : [],
  );
  const ids = new Set(
    data.students
      .filter(
        (s) =>
          s.active &&
          s.gradeId === test.gradeId &&
          (!classId || s.classId === classId) &&
          !elsewhere.has(s.id),
      )
      .map((s) => s.id),
  );
  for (const t of recorded) if (!classId || t.classId === classId) ids.add(t.studentId);
  return [...ids];
}
export type TestProgress = {
  eligible: number;
  recorded: number;
  absent: number;
  remaining: number;
  complete: boolean;
};
export function testProgress(
  data: Pick<NafesData, "students" | "totals">,
  test: Pick<NafesTest, "id" | "gradeId">,
  classId?: string,
): TestProgress {
  const eligible = new Set(eligibleStudentIds(data, test, classId));
  const rows = data.totals.filter((t) => t.testId === test.id && eligible.has(t.studentId));
  const absent = rows.filter((t) => t.isAbsent).length;
  const recorded = rows.filter((t) => !t.isAbsent && t.score !== null).length;
  const remaining = Math.max(0, eligible.size - recorded - absent);
  return {
    eligible: eligible.size,
    recorded,
    absent,
    remaining,
    complete: eligible.size > 0 && remaining === 0,
  };
}

export function testAnalysisFor(
  data: NafesData,
  testId: string,
  classId: string | undefined,
  questionScores: readonly QuestionScore[],
) {
  const test = data.tests.find((t) => t.id === testId);
  if (!test) return null;
  return analyzeTest({
    test,
    questions: data.questions.filter((q) => q.testId === testId),
    links: data.links.filter((l) => l.testId === testId),
    totals: data.totals.filter((t) => t.testId === testId),
    outcomeResults: data.outcomeResults.filter((r) => r.testId === testId),
    questionScores,
    eligibleStudentIds: eligibleStudentIds(data, test, classId),
    settings: data.settings,
  });
}

export type OutcomeRow = OutcomeGroupStat & OutcomeLabel;
const withLabels = (data: NafesData, stats: OutcomeGroupStat[]): OutcomeRow[] =>
  stats
    .map((s) => ({ ...s, ...outcomeLabel(data, s.outcomeId) }))
    .sort(
      (a, b) => (a.masteryPct ?? 101) - (b.masteryPct ?? 101) || a.code.localeCompare(b.code, "ar"),
    );

export type GroupStudentRow = {
  studentId: string;
  name: string;
  className: string;
  tests: number;
  averagePct: number | null;
  mastered: number;
  partial: number;
  support: number;
  repeatedWeak: number;
  progress: NafesTrend | null;
};
export type GroupSummary = {
  tests: NafesTest[];
  participants: number;
  averagePct: number | null;
  masteryPct: number | null;
  outcomes: OutcomeRow[];
  students: GroupStudentRow[];
  tracks: OutcomeTrack[];
};

/** One group's standing (a class, a grade, a subject or the whole school) inside a filter. */
export function groupSummary(data: NafesData, filters: NafesFilters): GroupSummary {
  const scope = scopeNafes(data, filters);
  const byId = new Map(scope.tests.map((t) => [t.id, t]));
  const tracks = trackOutcomes(scope.outcomeResults, scope.tests, data.settings);
  const stats = summarizeOutcomes(tracks);
  const scored = scope.totals.filter((t) => t.score !== null);
  const perStudent = new Map<string, number[]>();
  for (const t of scored) {
    const pct = percentOf(t.score ?? 0, byId.get(t.testId)?.totalScore ?? 0);
    if (pct !== null) perStudent.set(t.studentId, [...(perStudent.get(t.studentId) ?? []), pct]);
  }
  const students = new Map(data.students.map((s) => [s.id, s]));
  const lastClass = new Map(scope.totals.map((t) => [t.studentId, t.className]));
  const rows: GroupStudentRow[] = [...perStudent.entries()]
    .map(([studentId, pcts]) => {
      const own = tracks.filter((t) => t.studentId === studentId);
      return {
        studentId,
        name: students.get(studentId)?.name ?? "—",
        className: students.get(studentId)?.className || lastClass.get(studentId) || "",
        tests: pcts.length,
        averagePct: avg(pcts),
        mastered: own.filter((t) => t.level === "mastered").length,
        partial: own.filter((t) => t.level === "partial").length,
        support: own.filter((t) => t.level === "support").length,
        repeatedWeak: own.filter((t) => t.repeatedWeak).length,
        progress: null,
      };
    })
    .sort(
      (a, b) => (a.averagePct ?? 0) - (b.averagePct ?? 0) || a.name.localeCompare(b.name, "ar"),
    );
  const last = tracks
    .map((t) => t.measures.at(-1))
    .filter((m): m is NonNullable<typeof m> => Boolean(m));
  return {
    tests: scope.tests,
    participants: perStudent.size,
    averagePct: avg([...perStudent.values()].flat()),
    masteryPct: percentOf(
      last.reduce((n, m) => n + m.score, 0),
      last.reduce((n, m) => n + m.maxScore, 0),
    ),
    outcomes: withLabels(data, stats),
    students: rows,
    tracks,
  };
}

export type ClassCompareRow = {
  classId: string;
  name: string;
  participants: number;
  averagePct: number | null;
  masteryPct: number | null;
  support: number;
  weakest: string;
};
export function compareClasses(data: NafesData, filters: NafesFilters): ClassCompareRow[] {
  return data.classes
    .filter((c) => !filters.gradeId || c.gradeId === filters.gradeId)
    .map((c) => {
      const g = groupSummary(data, { ...filters, classId: c.id });
      const weakest = g.outcomes.find((o) => o.masteryPct !== null);
      return {
        classId: c.id,
        name: c.name,
        participants: g.participants,
        averagePct: g.averagePct,
        masteryPct: g.masteryPct,
        support: new Set(g.tracks.filter((t) => t.level === "support").map((t) => t.studentId))
          .size,
        weakest: weakest ? `${weakest.code} (${weakest.masteryPct}٪)` : "—",
      };
    })
    .filter((r) => r.participants > 0);
}

export type SchoolRow = {
  gradeId: string;
  grade: string;
  subjectId: string;
  subject: string;
  tests: number;
  participants: number;
  averagePct: number | null;
  masteryPct: number | null;
  support: number;
};
export function schoolSummary(data: NafesData, filters: NafesFilters): SchoolRow[] {
  const rows: SchoolRow[] = [];
  for (const g of data.grades)
    for (const s of data.subjects) {
      if (
        (filters.gradeId && filters.gradeId !== g.id) ||
        (filters.subjectId && filters.subjectId !== s.id)
      )
        continue;
      const sum = groupSummary(data, { ...filters, gradeId: g.id, subjectId: s.id });
      const done = new Set(
        scopeNafes(data, { ...filters, gradeId: g.id, subjectId: s.id })
          .totals.filter((t) => t.score !== null)
          .map((t) => t.testId),
      ).size;
      if (!done) continue;
      rows.push({
        gradeId: g.id,
        grade: g.name,
        subjectId: s.id,
        subject: s.name,
        tests: done,
        participants: sum.participants,
        averagePct: sum.averagePct,
        masteryPct: sum.masteryPct,
        support: new Set(sum.tracks.filter((t) => t.level === "support").map((t) => t.studentId))
          .size,
      });
    }
  return rows;
}

export type SupportRow = {
  studentId: string;
  name: string;
  className: string;
  outcomes: (OutcomeLabel & {
    outcomeId: string;
    lastPct: number;
    times: number;
    repeatedWeak: boolean;
    history: string;
  })[];
};
export const historyText = (t: OutcomeTrack) => t.measures.map((m) => `${m.pct}٪`).join(" ← ");
/** Students whose latest measurement on at least one outcome is below the support line. */
export function supportList(data: NafesData, filters: NafesFilters): SupportRow[] {
  const g = groupSummary(data, filters);
  const students = new Map(data.students.map((s) => [s.id, s]));
  const map = new Map<string, SupportRow>();
  for (const t of g.tracks.filter((x) => x.level === "support")) {
    const row = map.get(t.studentId) ?? {
      studentId: t.studentId,
      name: students.get(t.studentId)?.name ?? "—",
      className: students.get(t.studentId)?.className ?? "",
      outcomes: [],
    };
    row.outcomes.push({
      outcomeId: t.outcomeId,
      ...outcomeLabel(data, t.outcomeId),
      lastPct: t.lastPct,
      times: t.times,
      repeatedWeak: t.repeatedWeak,
      history: historyText(t),
    });
    map.set(t.studentId, row);
  }
  return [...map.values()].sort(
    (a, b) =>
      b.outcomes.length - a.outcomes.length ||
      a.className.localeCompare(b.className, "ar") ||
      a.name.localeCompare(b.name, "ar"),
  );
}

export type OutcomeStudentRow = {
  studentId: string;
  name: string;
  className: string;
  lastPct: number;
  level: NafesLevel;
  times: number;
  trend: NafesTrend;
  history: string;
  repeatedWeak: boolean;
  lastTestId: string;
};
/** Everyone measured on one outcome, weakest first — the pool a remediation group is drawn from. */
export function studentsForOutcome(
  data: NafesData,
  outcomeId: string,
  classId?: string,
): OutcomeStudentRow[] {
  const students = new Map(data.students.map((s) => [s.id, s]));
  return trackOutcomes(
    data.outcomeResults.filter((r) => r.outcomeId === outcomeId),
    data.tests,
    data.settings,
  )
    .filter((t) => !classId || (students.get(t.studentId)?.classId ?? t.classId) === classId)
    .map((t) => ({
      studentId: t.studentId,
      name: students.get(t.studentId)?.name ?? "—",
      className: students.get(t.studentId)?.className ?? "",
      lastPct: t.lastPct,
      level: t.level,
      times: t.times,
      trend: t.trend,
      history: historyText(t),
      repeatedWeak: t.repeatedWeak,
      lastTestId: t.measures.at(-1)?.testId ?? "",
    }))
    .sort((a, b) => a.lastPct - b.lastPct || a.name.localeCompare(b.name, "ar"));
}

export function profileFor(data: NafesData, studentId: string, subjectId?: string) {
  const student = data.students.find((s) => s.id === studentId);
  const tests = data.tests.filter((t) => !subjectId || t.subjectId === subjectId);
  const ids = new Set(tests.map((t) => t.id));
  const tracks = trackOutcomes(
    data.outcomeResults.filter((r) => r.studentId === studentId && ids.has(r.testId)),
    tests,
    data.settings,
  );
  const gradeId =
    student?.gradeId ||
    tests.find((t) => data.totals.some((x) => x.testId === t.id && x.studentId === studentId))
      ?.gradeId;
  const scope = scopeOutcomes(data, subjectId, gradeId).map((o) => o.id);
  const measuredElsewhere = tracks.map((t) => t.outcomeId).filter((id) => !scope.includes(id));
  return studentProfile({
    studentId,
    tests,
    totals: data.totals,
    tracks,
    scopeOutcomeIds: [...scope, ...measuredElsewhere],
  });
}

export function planImpactFor(data: NafesData, plan: NafesPlan) {
  return planImpact(plan, plan.studentIds, data.outcomeResults, data.tests, data.settings);
}
/** Tests that measured an outcome, oldest first — used to pick a plan's before and after tests. */
export function testsMeasuring(
  data: Pick<NafesData, "tests" | "links">,
  outcomeId: string,
): NafesTest[] {
  const ids = new Set(data.links.filter((l) => l.outcomeId === outcomeId).map((l) => l.testId));
  return data.tests
    .filter((t) => ids.has(t.id))
    .sort((a, b) => a.testDate.localeCompare(b.testDate) || a.testNumber - b.testNumber);
}
export const pctText = (pct: number | null | undefined) =>
  pct === null || pct === undefined ? "—" : `${pct}٪`;
