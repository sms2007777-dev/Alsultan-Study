import { describe, expect, it } from "vitest";
import { beforeMotivationPause } from "./motivation-pause";

describe("immediate motivation points stop", () => {
  const stopped = "2026-12-17T08:07:00Z";
  it("keeps points recorded before stopping", () => {
    expect(beforeMotivationPause("2026-12-17T08:06:59Z", stopped)).toBe(true);
  });
  it("excludes new points and deductions at or after the stop, even for backdated entries", () => {
    for (const source of ["behavior", "badge", "exam", "violation", "period absence"]) {
      expect(beforeMotivationPause("2026-12-17T08:07:00Z", stopped), source).toBe(false);
      expect(beforeMotivationPause("2026-12-17T08:08:00Z", stopped), source).toBe(false);
    }
  });
  it("compares the actual instant regardless of timezone", () => {
    expect(beforeMotivationPause("2026-12-17T11:06:59+03:00", stopped)).toBe(true);
    expect(beforeMotivationPause("2026-12-17T11:07:01+03:00", stopped)).toBe(false);
  });
  it("does not change eligibility when not stopped, including after cancelling the stop", () => {
    expect(beforeMotivationPause("2026-12-17T09:00:00Z", null)).toBe(true);
    expect(beforeMotivationPause(null, null)).toBe(true);
  });
  it("does not count unknown entry times during a stop", () => {
    expect(beforeMotivationPause(null, stopped)).toBe(false);
  });
});
