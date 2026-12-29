import { describe, expect, it } from "vitest";
import {
  participationMetrics,
  checklistMetrics,
  scoreSummary,
  compareStages,
  parseStandardResults,
  primaryStages,
  type StandardScore,
} from "./standard-assessments";
const mark = (
  student_id: string,
  score: number,
  stage_id = "d",
  subject_id = "m",
  domain = "",
): StandardScore => ({
  student_id,
  score,
  max_score: 20,
  stage_id,
  subject_id,
  domain,
  class_id: "c",
});
describe("standard assessment rules", () => {
  it("counts every target, including unobserved students, and deduplicates student ids", () => {
    expect(
      participationMetrics(
        ["a", "b", "c", "d", "a"],
        [
          { stage_id: "d", student_id: "a", class_id: "c", status: "tested" },
          { stage_id: "d", student_id: "b", class_id: "c", status: "absent" },
          { stage_id: "d", student_id: "c", class_id: "c", status: "makeup" },
        ],
      ),
    ).toEqual({
      targeted: 4,
      tested: 2,
      absent: 1,
      makeup: 1,
      initialAbsent: 2,
      pending: 1,
      participationPct: 50,
      absencePct: 25,
      initialAbsencePct: 50,
      coveragePct: 75,
    });
  });
  it("reports an unobserved stage as not recorded, never 0% participation", () => {
    const m = participationMetrics(["a", "b"], []);
    expect(m.participationPct).toBeNull();
    expect(m.absencePct).toBeNull();
    expect(m.coveragePct).toBe(0);
  });
  it("returns no ratio rather than zero with no targets", () => {
    expect(participationMetrics([], []).participationPct).toBeNull();
  });
  it("excludes inapplicable readiness actions", () => {
    expect(checklistMetrics([{ status: "done" }, { status: "doing" }, { status: "na" }])).toEqual({
      total: 2,
      done: 1,
      excluded: 1,
      pct: 50,
    });
  });
  it("does not double count overall scores and domain scores", () => {
    const r = scoreSummary([mark("a", 16), mark("a", 20, "d", "m", "هندسة"), mark("b", 0)]);
    expect(r).toMatchObject({
      count: 2,
      avg: 40,
      mastered: 1,
      needsSupport: 1,
      masteryPct: 50,
      gap: 40,
    });
  });
  it("compares matched student/subject pairs only", () => {
    const r = compareStages(
      [mark("a", 10), mark("b", 2)],
      [mark("a", 16, "p"), mark("c", 20, "p"), mark("b", 10, "p", "s")],
    );
    expect(r).toMatchObject({ count: 1, students: 1, before: 50, after: 80, delta: 30 });
  });
  it("never compares missing measurements as zero", () => {
    expect(compareStages([mark("a", 10)], []).delta).toBeNull();
    expect(scoreSummary([]).gap).toBeNull();
  });
  it("does not mix different rounds or aggregate tests into primary stages", () => {
    expect(
      primaryStages(
        [
          { id: "d1", phase: "diagnostic", round_number: 1, sequence: 1 },
          { id: "d2", phase: "diagnostic", round_number: 2, sequence: 4 },
          { id: "x", phase: "cumulative", round_number: 1, sequence: 7 },
        ],
        2,
      ).map((s) => s?.id ?? null),
    ).toEqual(["d2", null, null]);
  });
  it("imports Arabic marks and zero without guessing participation", () => {
    expect(
      parseStandardResults(
        [
          ["رقم", "مادة", "مجال", "درجة", "عظمى"],
          ["101", "رياضيات", "", "٠", "٢٠"],
          ["102", "m", "هندسة", "١٦", "٢٠"],
        ],
        [
          { id: "a", full_name: "أ", student_number: "101" },
          { id: "b", full_name: "ب", student_number: "102" },
        ],
        [{ id: "m", name: "رياضيات" }],
      ),
    ).toEqual({
      errors: [],
      entries: [
        { studentId: "a", subjectId: "m", domain: "", score: 0, maxScore: 20 },
        { studentId: "b", subjectId: "m", domain: "هندسة", score: 16, maxScore: 20 },
      ],
    });
  });
  it("rejects duplicates, foreign students and marks above maximum before saving", () => {
    const r = parseStandardResults(
      [
        [],
        ["101", "m", "", 10, 20],
        ["101", "m", "", 11, 20],
        ["999", "m", "", 1, 20],
        ["101", "m", "مهارة", 21, 20],
      ],
      [{ id: "a", full_name: "أ", student_number: "101" }],
      [{ id: "m", name: "رياضيات" }],
    );
    expect(r.errors).toHaveLength(3);
    expect(r.entries).toHaveLength(1);
  });
});
