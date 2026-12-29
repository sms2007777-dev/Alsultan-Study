import { it, expect } from "vitest";
import { archivedPeriod, replaceArchiveBaseline } from "./archive-initiative-metrics";
import type { ArchivePayload } from "./school-archive";
const payload: ArchivePayload = {
  version: 1,
  captured_at: "2026-11-01",
  source_files: [],
  tables: {
    students: [
      { id: "a", class_id: "c", status: "active" },
      { id: "b", class_id: "c", status: "active" },
    ],
    attendance: [{ student_id: "a", attendance_date: "2026-11-01", status: "absent" }],
    positive_behaviors: [{ student_id: "a", occurred_on: "2026-11-01" }],
    student_badges: [
      { student_id: "a", awarded_at: "2026-11-01T08:00:00+03:00", status: "active" },
      { student_id: "b", awarded_at: "2026-11-01T08:00:00+03:00", status: "active" },
    ],
    classes: [],
    grades: [],
  },
};
it("archived positive initiatives include badges without duplicating student-day coverage", () => {
  expect(archivedPeriod(payload, "positive", "2026-11-01", "2026-11-01").values.positive.rate).toBe(
    100,
  );
});
it("archived period excludes weekends, holidays and zero-absence days", () => {
  expect(archivedPeriod(payload, "positive", "2026-10-30", "2026-11-02").schoolDays).toBe(1);
});
it("replaces baseline using archived population without changing live execution", () => {
  const before = archivedPeriod(payload, "positive", "2026-11-01", "2026-11-01");
  const live = {
    rows: [
      {
        key: "positive",
        label: "السلوك",
        before: 0,
        after: 3,
        rb: 0,
        ra: 75,
        diff: 75,
        imp: 75,
        status: "improved" as const,
      },
    ],
    students: 4,
    baseStart: "x",
    baseEnd: "x",
    evalEnd: "2026-11-05",
    dBefore: 1,
    dAfter: 1,
    daysBefore: [],
    daysAfter: [],
    excluded: [],
  };
  const result = replaceArchiveBaseline(live, before, "positive", "2026-11-01", "2026-11-01");
  expect(result.rows[0]?.rb).toBe(100);
  expect(result.rows[0]?.after).toBe(3);
  expect(live.rows[0]?.rb).toBe(0);
});
