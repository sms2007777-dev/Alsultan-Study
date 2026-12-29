import { describe, expect, it } from "vitest";
import {
  DEFAULT_NAFES_SETTINGS as S,
  analyzeTest,
  buildOutcomeCodes,
  checkMatrix,
  dashboardStats,
  levelOf,
  nafesAccess,
  parsePastedGrid,
  parseScoreCell,
  planImpact,
  scopeNafes,
  studentProfile,
  trackOutcomes,
  trendOf,
  type NafesLink,
  type NafesOutcome,
  type NafesQuestion,
  type NafesTest,
  type OutcomeResult,
  type ResultTotal,
} from "./nafes-tests";

const test = (id: string, date: string, extra: Partial<NafesTest> = {}): NafesTest => ({
  id,
  title: `اختبار ${id}`,
  testNumber: 1,
  subjectId: "math",
  gradeId: "g6",
  termId: null,
  testDate: date,
  totalScore: 10,
  questionCount: 3,
  description: null,
  testFilePath: null,
  answerKeyPath: null,
  status: "ready",
  entryMode: "detailed",
  createdBy: "u",
  createdByName: "",
  createdAt: `${date}T00:00:00Z`,
  ...extra,
});
const q = (id: string, number: number, maxScore: number): NafesQuestion => ({
  id,
  testId: "t1",
  number,
  reference: null,
  maxScore,
  correctAnswer: null,
});
const link = (questionId: string, outcomeId: string, weight = 100): NafesLink => ({
  id: `${questionId}-${outcomeId}`,
  questionId,
  testId: "t1",
  outcomeId,
  weight,
  outcomeCode: outcomeId.toUpperCase(),
  outcomeTitle: outcomeId,
  domainName: null,
});
const total = (
  testId: string,
  studentId: string,
  score: number | null,
  extra: Partial<ResultTotal> = {},
): ResultTotal => ({
  resultId: `${testId}-${studentId}`,
  testId,
  studentId,
  classId: "c1",
  className: "سادس أ",
  isAbsent: false,
  score,
  answeredCount: 3,
  ...extra,
});
const res = (
  testId: string,
  studentId: string,
  outcomeId: string,
  score: number,
  maxScore: number,
): OutcomeResult => ({
  testId,
  studentId,
  classId: "c1",
  outcomeId,
  questionCount: 1,
  answeredCount: 1,
  maxScore,
  score,
});

describe("nafes access", () => {
  it("lets management manage, teachers record, counselors only view and keeps students out", () => {
    expect(nafesAccess(["principal"])).toMatchObject({
      canOpen: true,
      canManage: true,
      canRecord: true,
      viewAll: true,
    });
    expect(nafesAccess(["teacher"])).toMatchObject({
      canOpen: true,
      canManage: false,
      canRecord: true,
      viewAll: false,
    });
    expect(nafesAccess(["counselor"])).toMatchObject({
      canOpen: true,
      canManage: false,
      canRecord: false,
      viewAll: true,
    });
    expect(nafesAccess(["student"]).canOpen).toBe(false);
  });
});

describe("outcome codes", () => {
  const o = (id: string, orderIndex: number, officialCode: string | null = null): NafesOutcome => ({
    id,
    subjectId: "math",
    gradeId: "g6",
    domainName: "",
    title: id,
    description: null,
    orderIndex,
    officialCode,
    isActive: true,
  });
  it("builds a code from subject, grade and order and prefers the official code", () => {
    const codes = buildOutcomeCodes(
      [o("b", 2), o("a", 1), o("c", 3, "MA.6.1")],
      [{ id: "math", name: "الرياضيات" }],
      [{ id: "g6", levelNumber: 6 }],
    );
    expect(codes.get("a")).toBe("ر٦-٠١");
    expect(codes.get("b")).toBe("ر٦-٠٢");
    expect(codes.get("c")).toBe("MA.6.1");
  });
});

describe("question matrix", () => {
  const questions = [q("q1", 1, 2), q("q2", 2, 4), q("q3", 3, 4)];
  it("shares a split question by weight so marks are never counted twice", () => {
    const m = checkMatrix(
      { totalScore: 10, questionCount: 3, entryMode: "detailed" },
      questions,
      [link("q1", "o1"), link("q2", "o1", 50), link("q2", "o2", 50), link("q3", "o2")],
      ["o1", "o2", "o3"],
    );
    expect(m.rows.find((r) => r.outcomeId === "o1")).toMatchObject({
      questionNumbers: [1, 2],
      questionCount: 2,
      score: 4,
    });
    expect(m.rows.find((r) => r.outcomeId === "o2")).toMatchObject({
      questionNumbers: [2, 3],
      score: 6,
    });
    expect(m.rows.reduce((n, r) => n + r.score, 0)).toBe(10);
    expect(m.unlinkedOutcomeIds).toEqual(["o3"]);
    expect(m.ready).toBe(true);
  });
  it("blocks approval for unlinked questions, wrong weights and a marks mismatch", () => {
    const m = checkMatrix(
      { totalScore: 12, questionCount: 3, entryMode: "detailed" },
      questions,
      [link("q1", "o1"), link("q2", "o1", 60), link("q2", "o2", 30)],
      [],
    );
    expect(m.unlinkedQuestions).toEqual([3]);
    expect(m.badWeightQuestions).toEqual([2]);
    expect(m.issues).toHaveLength(3);
    expect(m.ready).toBe(false);
  });
  it("needs no matrix for a total-only test", () => {
    expect(
      checkMatrix({ totalScore: 20, questionCount: 0, entryMode: "total" }, [], [], []).ready,
    ).toBe(true);
  });
});

describe("levels and trends", () => {
  it("uses 80 for mastery and 50 for support", () => {
    expect(levelOf(80, S)).toBe("mastered");
    expect(levelOf(79.9, S)).toBe("partial");
    expect(levelOf(50, S)).toBe("partial");
    expect(levelOf(49.9, S)).toBe("support");
  });
  it("counts a change only from ten points", () => {
    expect(trendOf(40, 50, 2, S)).toBe("improved");
    expect(trendOf(40, 49, 2, S)).toBe("stable");
    expect(trendOf(70, 60, 3, S)).toBe("declined");
    expect(trendOf(70, 90, 1, S)).toBe("single");
  });
});

describe("test analysis", () => {
  const questions = [q("q1", 1, 5), q("q2", 2, 5)];
  const links = [link("q1", "o1"), link("q2", "o2")];
  it("computes each outcome from its own marks, not the test total", () => {
    const a = analyzeTest({
      test: { totalScore: 10, entryMode: "detailed" },
      questions,
      links,
      settings: S,
      eligibleStudentIds: ["s1", "s2", "s3", "s4"],
      totals: [
        total("t1", "s1", 10),
        total("t1", "s2", 5),
        total("t1", "s3", null, { isAbsent: true }),
      ],
      outcomeResults: [
        res("t1", "s1", "o1", 5, 5),
        res("t1", "s1", "o2", 5, 5),
        res("t1", "s2", "o1", 5, 5),
        res("t1", "s2", "o2", 0, 5),
      ],
      questionScores: [
        { resultId: "t1-s1", questionId: "q1", score: 5 },
        { resultId: "t1-s1", questionId: "q2", score: 5 },
        { resultId: "t1-s2", questionId: "q1", score: 5 },
        { resultId: "t1-s2", questionId: "q2", score: 0 },
      ],
    });
    expect(a).toMatchObject({
      eligible: 4,
      participants: 2,
      absent: 1,
      notRecorded: 1,
      average: 7.5,
      averagePct: 75,
      highest: 10,
      lowest: 5,
    });
    expect(a.levels).toEqual({ mastered: 1, partial: 1, support: 0 });
    expect(a.outcomes.find((o) => o.outcomeId === "o1")).toMatchObject({
      masteryPct: 100,
      mastered: 2,
      notMastered: 0,
    });
    expect(a.outcomes.find((o) => o.outcomeId === "o2")).toMatchObject({
      masteryPct: 50,
      mastered: 1,
      notMastered: 1,
      support: 1,
    });
    expect(a.questions.find((x) => x.number === 2)).toMatchObject({
      answered: 2,
      correct: 1,
      wrong: 1,
      correctPct: 50,
    });
    expect(a.hardest[0]?.number).toBe(2);
  });
  it("never infers outcome mastery from a total-only test", () => {
    const a = analyzeTest({
      test: { totalScore: 20, entryMode: "total" },
      questions: [],
      links: [],
      settings: S,
      eligibleStudentIds: ["s1"],
      totals: [total("t1", "s1", 18)],
      outcomeResults: [],
    });
    expect(a.outcomesAvailable).toBe(false);
    expect(a.outcomes).toEqual([]);
    expect(a.averagePct).toBe(90);
  });
});

describe("cumulative tracking", () => {
  const tests = [
    test("t1", "2026-09-01"),
    test("t2", "2026-10-01"),
    test("t3", "2026-11-01"),
    test("t4", "2026-12-01"),
  ];
  const rows = [
    res("t1", "s1", "o1", 4, 10),
    res("t2", "s1", "o1", 6, 10),
    res("t3", "s1", "o1", 7.5, 10),
    res("t4", "s1", "o1", 9, 10),
    res("t1", "s1", "o2", 3, 10),
    res("t3", "s1", "o2", 3.5, 10),
  ];
  const tracks = trackOutcomes([...rows].reverse(), tests, S);
  it("follows the same outcome across successive tests", () => {
    const t = tracks.find((x) => x.outcomeId === "o1");
    expect(t?.measures.map((m) => m.pct)).toEqual([40, 60, 75, 90]);
    expect(t).toMatchObject({
      times: 4,
      firstPct: 40,
      lastPct: 90,
      change: 50,
      trend: "improved",
      level: "mastered",
      repeatedWeak: false,
    });
  });
  it("flags repeated weakness and keeps unmeasured outcomes apart from weak ones", () => {
    const p = studentProfile({
      studentId: "s1",
      tests,
      totals: [total("t1", "s1", 4), total("t4", "s1", 9)],
      tracks,
      scopeOutcomeIds: ["o1", "o2", "o3"],
    });
    expect(p.repeatedWeak.map((t) => t.outcomeId)).toEqual(["o2"]);
    expect(p.weaknesses.map((t) => t.outcomeId)).toEqual(["o2"]);
    expect(p.unmeasuredOutcomeIds).toEqual(["o3"]);
    expect(p.improved.map((t) => t.outcomeId)).toEqual(["o1"]);
    expect(p.tests.map((t) => t.pct)).toEqual([40, 90]);
  });
  it("keeps earlier results when a new test is added and scopes by filter", () => {
    const all = {
      tests,
      totals: [total("t1", "s1", 4), total("t4", "s1", 9), total("t4", "s2", 2, { classId: "c2" })],
      outcomeResults: rows,
    };
    expect(scopeNafes(all, { from: "2026-10-15" }).tests.map((t) => t.id)).toEqual(["t3", "t4"]);
    expect(scopeNafes(all, { classId: "c2" }).totals).toHaveLength(1);
    const d = dashboardStats(all, S);
    expect(d).toMatchObject({ testsDone: 2, participants: 2, needSupport: 1, improvedStudents: 1 });
    expect(d.masteryPct).toBe(62.5);
  });
});

describe("remediation impact", () => {
  const tests = [test("t1", "2026-09-01"), test("t2", "2026-11-01")];
  const rows = [
    res("t1", "s1", "o1", 3, 10),
    res("t2", "s1", "o1", 8, 10),
    res("t1", "s2", "o1", 4, 10),
    res("t2", "s2", "o1", 4.5, 10),
    res("t1", "s3", "o1", 2, 10),
  ];
  it("compares before and after the intervention on the same outcome", () => {
    const i = planImpact(
      {
        outcomeId: "o1",
        baselineTestId: null,
        followupTestId: null,
        plannedOn: "2026-09-10",
        executedOn: "2026-10-01",
      },
      ["s1", "s2", "s3"],
      rows,
      tests,
      S,
    );
    expect(i.rows.find((r) => r.studentId === "s1")).toMatchObject({
      before: 30,
      after: 80,
      change: 50,
      improved: true,
      needsMore: false,
    });
    expect(i.rows.find((r) => r.studentId === "s2")).toMatchObject({
      before: 40,
      after: 45,
      improved: false,
      needsMore: true,
    });
    expect(i.rows.find((r) => r.studentId === "s3")).toMatchObject({
      before: 20,
      after: null,
      needsMore: null,
    });
    expect(i).toMatchObject({
      baselineTestId: "t1",
      followupTestId: "t2",
      beforeAvg: 35,
      afterAvg: 62.5,
      improved: 1,
      needMore: 1,
      pending: 1,
    });
  });
  it("stays pending until a later test measures the outcome", () => {
    const i = planImpact(
      {
        outcomeId: "o1",
        baselineTestId: null,
        followupTestId: null,
        plannedOn: null,
        executedOn: "2026-11-15",
      },
      ["s1"],
      rows,
      tests,
      S,
    );
    expect(i.rows[0]).toMatchObject({ before: 80, after: null });
    expect(i.pending).toBe(1);
  });
});

describe("score entry parsing", () => {
  it("reads marks, Arabic digits, absence and rejects out-of-range values", () => {
    expect(parseScoreCell("٧٫٥", 10)).toEqual({ kind: "score", value: 7.5 });
    expect(parseScoreCell("غ", 10)).toEqual({ kind: "absent" });
    expect(parseScoreCell("", 10)).toEqual({ kind: "empty" });
    expect(parseScoreCell("صح", 2)).toEqual({ kind: "score", value: 2 });
    expect(parseScoreCell("11", 10).kind).toBe("invalid");
    expect(parseScoreCell("-1", 10).kind).toBe("invalid");
  });
  it("splits rows and columns pasted from Excel", () => {
    expect(parsePastedGrid("1\t0\t2\r\n2\t1\t\r\n")).toEqual([
      ["1", "0", "2"],
      ["2", "1", ""],
    ]);
  });
});

describe("partial recording", () => {
  it("does not classify a partially recorded outcome as mastered or weak", () => {
    const partial = { ...res("t1", "s1", "o1", 1, 1), questionCount: 2, answeredCount: 1 };
    expect(trackOutcomes([partial], [test("t1", "2026-09-01")], S)).toEqual([]);
    const analysis = analyzeTest({
      test: test("t1", "2026-09-01"),
      questions: [q("q1", 1, 5), q("q2", 2, 5)],
      links: [link("q1", "o1"), link("q2", "o1")],
      totals: [total("t1", "s1", null, { answeredCount: 1 })],
      outcomeResults: [partial],
      settings: S,
      eligibleStudentIds: ["s1"],
    });
    expect(analysis.outcomes[0]?.measured).toBe(0);
    expect(analysis.outcomes[0]?.masteryPct).toBeNull();
  });
});
