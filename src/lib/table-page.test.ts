import { describe, expect, it } from "vitest";
import { tablePage } from "./table-page";

describe("bounded record table pages", () => {
  it("bounds the observed 3421 attendance records while retaining every record in order", () => {
    const records = Array.from({ length: 3421 }, (_, i) => i);
    const first = tablePage(records, 1);
    expect(first.rows).toHaveLength(50);
    expect(first.count).toBe(69);
    const collected = Array.from({ length: first.count }, (_, i) => tablePage(records, i + 1).rows).flat();
    expect(collected).toEqual(records);
    expect(tablePage(records, 69).rows).toHaveLength(21);
  });
  it("clamps the current page after filtering or deleting records", () => {
    expect(tablePage(["a", "b"], 69)).toEqual({ page: 1, count: 1, start: 0, rows: ["a", "b"] });
    expect(tablePage([], 5)).toEqual({ page: 1, count: 1, start: 0, rows: [] });
  });
});