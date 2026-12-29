import { describe, expect, it } from "vitest";
import { sortAbsenceNames } from "./absence-name-order";

describe("absence alphabetical order", () => {
  it("orders names alphabetically regardless of teacher entry order, class or date", () => {
    const rows = [
      { name: "محمد", date: "2026-11-11", className: "أ" },
      { name: "أحمد", date: "2026-11-01", className: "ب" },
      { name: "خالد", date: "2026-11-10", className: "أ" },
    ];
    expect(
      sortAbsenceNames(
        rows,
        (r) => r.name,
        (r) => r.date,
      ).map((r) => r.name),
    ).toEqual(["أحمد", "خالد", "محمد"]);
    expect(rows[0]?.name).toBe("محمد");
  });
  it("keeps the same student's records newest first", () => {
    const rows = [
      { name: "أحمد", date: "2026-11-01" },
      { name: "أحمد", date: "2026-11-11" },
    ];
    expect(
      sortAbsenceNames(
        rows,
        (r) => r.name,
        (r) => r.date,
      ).map((r) => r.date),
    ).toEqual(["2026-11-11", "2026-11-01"]);
  });
});
