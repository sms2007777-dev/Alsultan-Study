import { describe, expect, it } from "vitest";
import { summarizeImpact } from "./teacher-impact";
describe("teacher impact", () => {
  const teachers = [{ id: "t", name: "معلم" }];
  it("reflects entries and follow-up without needing any absence", () => {
    const r = summarizeImpact(
      [
        { teacher: "t", date: "2026-10-25", kind: "actions", student: "s" },
        { teacher: "t", date: "2026-10-25", kind: "positive", student: "s" },
      ],
      ["2026-10-25"],
      teachers,
    );
    expect(r.total).toBe(2);
    expect(r.counts["actions"]).toBe(1);
    expect(r.students).toBe(1);
  });
  it("excludes other staff and dates outside the comparison", () => {
    expect(
      summarizeImpact(
        [
          { teacher: "admin", date: "2026-10-25", kind: "positive" },
          { teacher: "t", date: "2026-10-24", kind: "actions" },
        ],
        ["2026-10-25"],
        teachers,
      ).total,
    ).toBe(0);
  });
  it("retains zero days and counts each actual record once", () => {
    const r = summarizeImpact(
      [{ teacher: "t", date: "2026-10-25", kind: "observations" }],
      ["2026-10-25", "2026-10-26"],
      teachers,
    );
    expect(r.daily.map((d) => d.count)).toEqual([1, 0]);
    expect(r.rows[0]?.activeDays).toBe(1);
  });
});
