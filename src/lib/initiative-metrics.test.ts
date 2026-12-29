import { describe, expect, it } from "vitest";
import {
  automaticBaseline,
  dailyStudentRate,
  improvementPct,
  pairComparisonDays,
  violationSummary,
  violationRecordImprovement,
  initiativeMetricKeys,
  positiveActivitySummary,
} from "./initiative-metrics";

describe("automatic initiative comparison", () => {
  it("raises positive coverage when a badge reaches another student", () => {
    const behaviors = [{ student_id: "a", date: "2026-10-11" }];
    const ids = new Set(["a", "b"]),
      days = ["2026-10-11"];
    const before = positiveActivitySummary(behaviors, [], ids, days);
    const after = positiveActivitySummary(
      behaviors,
      [{ student_id: "b", date: "2026-10-11", status: "active" }],
      ids,
      days,
    );
    expect(before.rate).toBe(50);
    expect(after).toEqual({ count: 2, rate: 100, daily: [{ date: "2026-10-11", count: 2 }] });
    expect(improvementPct(before.rate, after.rate, "up")).toBe(100);
  });
  it("does not double count coverage for behavior and badges on the same student-day", () => {
    expect(
      positiveActivitySummary(
        [{ student_id: "a", date: "2026-10-11" }],
        [{ student_id: "a", date: "2026-10-11", status: "active" }],
        new Set(["a", "b"]),
        ["2026-10-11"],
      ),
    ).toMatchObject({ count: 2, rate: 50 });
  });
  it("excludes revoked badges, other students and ineligible dates without deleting awards", () => {
    const badges = [
      { student_id: "a", date: "2026-10-11", status: "revoked" },
      { student_id: "other", date: "2026-10-11", status: "active" },
      { student_id: "b", date: "2026-10-12", status: "active" },
      { student_id: "b", date: "2026-10-11", status: "active" },
    ];
    expect(positiveActivitySummary([], badges, new Set(["a", "b"]), ["2026-10-11"])).toEqual({
      count: 1,
      rate: 50,
      daily: [{ date: "2026-10-11", count: 1 }],
    });
    expect(badges).toHaveLength(4);
  });
  it("normalizes badge-only coverage by student-days and handles no eligible days", () => {
    const badges = [{ student_id: "a", date: "2026-10-11", status: "active" }];
    expect(
      positiveActivitySummary([], badges, new Set(["a", "b"]), ["2026-10-11", "2026-10-12"]).rate,
    ).toBe(25);
    expect(positiveActivitySummary([], badges, new Set(["a", "b"]), []).rate).toBe(0);
  });
  it("keeps teacher impact independent", () => {
    expect(initiativeMetricKeys("teacher_impact")).toEqual([
      "teacherEntries",
      "teacherCoverage",
      "studentReach",
    ]);
  });
  it("includes badges only within the positive behavior domain", () => {
    expect(initiativeMetricKeys("positive")).toEqual(["positive", "badges"]);
  });
  it("limits discipline to attendance, lateness and violations", () => {
    expect(initiativeMetricKeys("discipline")).toEqual(["absence", "late", "violations"]);
  });
  it("keeps disabling violations scoped to discipline", () => {
    expect(initiativeMetricKeys("discipline", false)).toEqual(["absence", "late"]);
    expect(initiativeMetricKeys("positive", false)).toEqual(["positive", "badges"]);
  });
  it("keeps tanafas separate from every other domain", () => {
    expect(initiativeMetricKeys("tanafas")).toEqual(["tanafas"]);
  });
  it("excludes violation dates from both count and denominator without mutating records", () => {
    const rows = [
      { student_id: "a", date: "2026-10-11" },
      { student_id: "b", date: "2026-10-12" },
    ];
    expect(violationSummary(rows, ["2026-10-11", "2026-10-12"], 2, ["2026-10-12"])).toMatchObject({
      count: 1,
      rate: 50,
      days: 1,
    });
    expect(rows.length).toBe(2);
  });
  it("counts repeated entries separately but counts student coverage once", () => {
    expect(
      violationSummary(
        [
          { student_id: "a", date: "2026-10-11" },
          { student_id: "a", date: "2026-10-11" },
        ],
        ["2026-10-11"],
        2,
      ),
    ).toMatchObject({ count: 2, rate: 50, days: 1 });
  });
  it("compares daily recording averages rather than totals over unequal periods", () => {
    expect(violationRecordImprovement(10 / 2, 20 / 4)).toBe(0);
    expect(violationRecordImprovement(10, 5)).toBe(50);
  });
  it("has no eligible violation days after excluding all dates", () => {
    expect(
      violationSummary([{ student_id: "a", date: "2026-10-11" }], ["2026-10-11"], 2, [
        "2026-10-11",
      ]),
    ).toMatchObject({ count: 0, rate: 0, days: 0 });
  });
  it("compares execution with the preceding equal number of school days", () => {
    expect(automaticBaseline("2026-10-11", "2026-10-15")).toEqual({
      baseStart: "2026-10-04",
      baseEnd: "2026-10-08",
    });
  });
  it("expands the preceding period when execution gains another day", () => {
    expect(automaticBaseline("2026-10-11", "2026-10-19")).toEqual({
      baseStart: "2026-09-30",
      baseEnd: "2026-10-08",
    });
  });
  it("handles a previous month without overlapping execution", () => {
    expect(automaticBaseline("2026-10-01", "2026-10-01")).toEqual({
      baseStart: "2026-09-30",
      baseEnd: "2026-09-30",
    });
  });
  it("rejects a future start relative to the evaluation end", () => {
    expect(() => automaticBaseline("2026-10-20", "2026-10-19")).toThrow();
  });
  it("does not select Friday and Saturday for Sunday and Monday execution", () => {
    expect(automaticBaseline("2026-10-18", "2026-10-19")).toEqual({
      baseStart: "2026-10-14",
      baseEnd: "2026-10-15",
    });
  });
  it("skips holidays when selecting previous school days", () => {
    expect(automaticBaseline("2026-10-18", "2026-10-19", new Set(["2026-10-15"]))).toEqual({
      baseStart: "2026-10-13",
      baseEnd: "2026-10-14",
    });
  });
  it("normalizes coverage per day so a longer period alone is not improvement", () => {
    const before = [{ student_id: "a", date: "2026-10-04" }];
    const after = [
      { student_id: "a", date: "2026-10-11" },
      { student_id: "a", date: "2026-10-12" },
    ];
    expect(dailyStudentRate(before, 2, 1)).toBe(50);
    expect(dailyStudentRate(after, 2, 2)).toBe(50);
    expect(
      improvementPct(dailyStudentRate(before, 2, 1), dailyStudentRate(after, 2, 2), "up"),
    ).toBe(0);
  });
  it("deduplicates a student's observations on the same day", () => {
    expect(
      dailyStudentRate(
        [
          { student_id: "a", date: "2026-10-11" },
          { student_id: "a", date: "2026-10-11" },
        ],
        2,
        1,
      ),
    ).toBe(50);
  });
  it("leaves a missing comparison day unknown instead of assuming zero", () => {
    expect(
      pairComparisonDays(
        [{ date: "2026-10-04" }],
        [{ date: "2026-10-11" }, { date: "2026-10-12" }],
      )[1],
    ).toEqual({ before: null, after: { date: "2026-10-12" } });
  });
});
