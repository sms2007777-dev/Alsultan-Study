import { describe, expect, it } from "vitest";
import { buildTeacherNafesReport, nafesReportClasses } from "./teacher-nafes-report";
import type { TanafasData } from "./tanafas-data";

const data: TanafasData = {
  stages: [],
  subdomains: [],
  subjects: [],
  badges: [],
  settings: { id: "", levels: [], quotes: [] },
  grades: [3, 4, 6].map((n) => ({
    id: `g${n}`,
    name: `صف ${n}`,
    stage_id: "stage",
    order_index: n,
    is_active: true,
  })),
  students: [3, 4, 6].flatMap((n) =>
    [1, 2].map((s) => ({
      id: `s${n}-${s}`,
      full_name: `طالب ${s}`,
      student_number: `${s}`,
      class_id: `c${n}`,
      grade_id: `g${n}`,
      class_name: "أ",
      grade_name: `صف ${n}`,
    })),
  ),
  outcomes: [3, 4, 6].map((n) => ({
    id: `o${n}`,
    grade_id: `g${n}`,
    subject_id: "science",
    subdomain_id: null,
    title: `ناتج ${n}`,
    description: null,
    order_index: 1,
    is_active: true,
  })),
  indicators: [3, 4, 6].flatMap((n) =>
    [1, 2].map((i) => ({
      id: `i${n}-${i}`,
      outcome_id: `o${n}`,
      title: `مؤشر ${i}`,
      description: null,
      points: 5,
      order_index: i,
      is_active: true,
    })),
  ),
  achievements: [
    {
      id: "a",
      student_id: "s3-1",
      indicator_id: "i3-1",
      class_id: "c3",
      teacher_id: "teacher",
      teacher_name: "المعلم",
      points: 0,
      note: null,
      achieved_at: "2026-11-01",
    },
    {
      id: "b",
      student_id: "s3-2",
      indicator_id: "i3-1",
      class_id: "c3",
      teacher_id: "other",
      teacher_name: "آخر",
      points: 5,
      note: null,
      achieved_at: "2026-11-01",
    },
  ],
};
describe("teacher Nafes achievement", () => {
  it("limits classes to third and sixth grades", () =>
    expect(nafesReportClasses(data).map((c) => c.id)).toEqual(["c3", "c6"]));
  it("counts only the selected teacher's submissions, including zero points", () => {
    const report = buildTeacherNafesReport(data, "teacher", "science", ["c3"]);
    expect(report.rows[0]?.recorded).toBe(1);
    expect(report.rows[0]?.remaining).toBe(1);
    expect(report.rows[0]?.status).toBe("partial");
    expect(report.rows[0]?.missingStudents.map((s) => s.id)).toEqual(["s3-2"]);
  });
  it("includes never-recorded indicators under their linked outcome", () => {
    const r = buildTeacherNafesReport(data, "teacher", "science", ["c3"]);
    expect(r.rows[1]?.outcomeId).toBe("o3");
    expect(r.rows[1]?.recorded).toBe(0);
    expect(r.rows[1]?.remaining).toBe(2);
    expect(r.unrecorded).toBe(1);
    expect(r.coverage).toBe(25);
  });
  it("requires every class student to be recorded for completion and deduplicates rows", () => {
    const first = data.achievements[0];
    const second = data.achievements[1];
    if (!first || !second) throw new Error("missing fixture");
    const r = buildTeacherNafesReport(
      {
        ...data,
        achievements: [first, { ...first, id: "duplicate" }, { ...second, teacher_id: "teacher" }],
      },
      "teacher",
      "science",
      ["c3"],
    );
    expect(r.rows[0]?.recorded).toBe(2);
    expect(r.rows[0]?.points).toBe(5);
    expect(r.rows[0]?.status).toBe("complete");
    expect(r.complete).toBe(1);
  });
  it("does not mix subjects, grades or inactive indicators", () => {
    expect(buildTeacherNafesReport(data, "teacher", "math", ["c3"]).rows).toHaveLength(0);
    const r = buildTeacherNafesReport(
      { ...data, indicators: data.indicators.map((i) => ({ ...i, is_active: i.id !== "i3-2" })) },
      "teacher",
      "science",
      ["c3", "c4"],
    );
    expect(r.rows.map((i) => i.indicatorId)).toEqual(["i3-1"]);
  });
});

describe("teacher report outcome completion truth", () => {
  it("outcome is complete only when every indicator is recorded for every student", () => {
    const partial = buildTeacherNafesReport(data, "teacher", "science", ["c3"]);
    expect(partial.totalOutcomes).toBe(1);
    expect(partial.completeOutcomes).toBe(0);
    expect(partial.partialOutcomes).toBe(1);
    expect(partial.outcomeCompletionRate).toBe(0);
    expect(partial.outcomeRows[0]?.missingStudents).toEqual(["طالب 1", "طالب 2"]);
    const full = buildTeacherNafesReport(
      {
        ...data,
        achievements: ["s3-1", "s3-2"].flatMap((student_id) =>
          ["i3-1", "i3-2"].map((indicator_id) => ({
            id: `${student_id}-${indicator_id}`,
            student_id,
            indicator_id,
            class_id: "c3",
            teacher_id: "teacher",
            teacher_name: "المعلم",
            points: 5,
            note: null,
            achieved_at: "2026-11-01",
          })),
        ),
      },
      "teacher",
      "science",
      ["c3"],
    );
    expect(full.completeOutcomes).toBe(1);
    expect(full.outcomeCompletionRate).toBe(100);
    expect(full.outcomeRows[0]?.missingStudents).toEqual([]);
  });
});
