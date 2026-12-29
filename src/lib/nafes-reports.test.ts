import { describe, expect, it } from "vitest";
import { buildNafesReport, nafesReportSheets, NAFES_REPORTS } from "./nafes-reports";
import type { NafesData } from "./nafes-insights";
import { DEFAULT_NAFES_SETTINGS } from "./nafes-tests";

const data: NafesData = {
  subjects: [{ id: "math", name: "الرياضيات" }],
  grades: [{ id: "g3", name: "الصف الثالث", levelNumber: 3 }],
  classes: [{ id: "c1", name: "ثالث أ", gradeId: "g3" }],
  students: [
    {
      id: "s1",
      name: "أحمد",
      number: "101",
      classId: "c1",
      gradeId: "g3",
      className: "ثالث أ",
      active: true,
    },
  ],
  outcomes: [
    {
      id: "o1",
      title: "الناتج الحالي",
      subjectId: "math",
      gradeId: "g3",
      domainName: "مجال",
      description: null,
      orderIndex: 1,
      officialCode: "NEW",
      isActive: true,
    },
  ],
  codes: new Map([["o1", "NEW"]]),
  tests: [
    {
      id: "t1",
      title: "اختبار",
      testNumber: 1,
      subjectId: "math",
      gradeId: "g3",
      termId: null,
      testDate: "2026-09-01",
      totalScore: 2,
      questionCount: 1,
      description: null,
      testFilePath: null,
      answerKeyPath: null,
      status: "ready",
      entryMode: "detailed",
      createdBy: "u1",
      createdByName: "معلم",
      createdAt: "2026-09-01",
    },
  ],
  questions: [
    { id: "q1", testId: "t1", number: 1, maxScore: 2, reference: null, correctAnswer: null },
  ],
  links: [
    {
      id: "l1",
      testId: "t1",
      questionId: "q1",
      outcomeId: "o1",
      weight: 100,
      outcomeCode: "OLD",
      outcomeTitle: "الناتج التاريخي",
      domainName: "مجال",
    },
  ],
  totals: [
    {
      resultId: "r1",
      testId: "t1",
      studentId: "s1",
      classId: "c1",
      className: "ثالث أ",
      isAbsent: false,
      score: 1,
      answeredCount: 1,
    },
  ],
  outcomeResults: [
    {
      testId: "t1",
      studentId: "s1",
      classId: "c1",
      outcomeId: "o1",
      score: 1,
      maxScore: 2,
      questionCount: 1,
      answeredCount: 1,
    },
  ],
  plans: [
    {
      id: "p1",
      title: "معالجة",
      outcomeId: "o1",
      subjectId: "math",
      gradeId: "g3",
      classId: "c1",
      baselineTestId: "t1",
      followupTestId: null,
      skill: "",
      action: "تدريب",
      activities: "",
      teacherId: "u1",
      teacherName: "المعلم",
      plannedOn: "2026-10-01",
      executedOn: "2026-10-02",
      status: "done",
      notes: "",
      createdBy: "u1",
      studentIds: ["s1"],
    },
  ],
  settings: DEFAULT_NAFES_SETTINGS,
};

describe("Nafes report data", () => {
  it("keeps the historical code and description in the per-test student report", () => {
    const report = buildNafesReport("student", data, { testId: "t1", studentId: "s1" });
    const rows = report.blocks.flatMap((b) => (b.kind === "table" ? b.rows : []));
    expect(rows.some((r) => r[0] === "OLD" && r[1] === "الناتج التاريخي")).toBe(true);
    expect(rows.some((r) => r[0] === "NEW")).toBe(false);
  });
  it("generates all twelve report types from saved tests, students and outcome results", () => {
    const params = {
      testId: "t1",
      studentId: "s1",
      classId: "c1",
      gradeId: "g3",
      subjectId: "math",
      planId: "p1",
    };
    expect(NAFES_REPORTS).toHaveLength(12);
    for (const kind of NAFES_REPORTS) {
      const report = buildNafesReport(kind.id, data, params, [
        { resultId: "r1", questionId: "q1", score: 1 },
      ]);
      expect(report.blocks.length).toBeGreaterThan(0);
      const sheets = nafesReportSheets(report);
      expect(sheets.length).toBeGreaterThan(0);
      expect(sheets[0]?.rows.length).toBeGreaterThan(0);
      expect(new Set(sheets.map((s) => s.name)).size).toBe(sheets.length);
    }
  });
  it("never emits outcome mastery for total-only records", () => {
    const t = data.tests[0];
    if (!t) throw new Error("missing fixture");
    const totalData = {
      ...data,
      tests: [{ ...t, entryMode: "total" as const }],
      outcomeResults: [],
    };
    const report = buildNafesReport("outcomes", totalData, { testId: "t1" });
    expect(report.blocks.some((b) => b.kind === "table")).toBe(false);
  });
});
