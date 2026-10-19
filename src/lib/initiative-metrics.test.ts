import { describe, expect, it } from "vitest";
import { automaticBaseline, dailyStudentRate, improvementPct, pairComparisonDays } from "./initiative-metrics";

describe("automatic initiative comparison", () => {
  it("compares execution with the immediately preceding equal interval", () => {
    expect(automaticBaseline("2026-10-11", "2026-10-15")).toEqual({ baseStart: "2026-10-06", baseEnd: "2026-10-10" });
  });
  it("expands the preceding period when execution gains another day", () => {
    expect(automaticBaseline("2026-10-11", "2026-10-19")).toEqual({ baseStart: "2026-10-02", baseEnd: "2026-10-10" });
  });
  it("handles a previous month without overlapping execution", () => {
    expect(automaticBaseline("2026-10-01", "2026-10-01")).toEqual({ baseStart: "2026-09-30", baseEnd: "2026-09-30" });
  });
  it("rejects a future start relative to the evaluation end", () => {
    expect(() => automaticBaseline("2026-10-20", "2026-10-19")).toThrow();
  });
  it("normalizes coverage per day so a longer period alone is not improvement", () => {
    const before = [{ student_id: "a", date: "2026-10-04" }];
    const after = [{ student_id: "a", date: "2026-10-11" }, { student_id: "a", date: "2026-10-12" }];
    expect(dailyStudentRate(before, 2, 1)).toBe(50);
    expect(dailyStudentRate(after, 2, 2)).toBe(50);
    expect(improvementPct(dailyStudentRate(before, 2, 1), dailyStudentRate(after, 2, 2), "up")).toBe(0);
  });
  it("deduplicates a student's observations on the same day", () => {
    expect(dailyStudentRate([{ student_id: "a", date: "2026-10-11" }, { student_id: "a", date: "2026-10-11" }], 2, 1)).toBe(50);
  });
  it("leaves a missing comparison day unknown instead of assuming zero", () => {
    expect(pairComparisonDays([{ date: "2026-10-04" }], [{ date: "2026-10-11" }, { date: "2026-10-12" }])[1]).toEqual({ before: null, after: { date: "2026-10-12" } });
  });
});