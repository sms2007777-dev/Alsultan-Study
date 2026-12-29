import { describe, it, expect } from "vitest";
import { behaviorAlert, currentYearViolations, shareIsActive, schoolDay } from "./behavior-card";
describe("behavior card rules", () => {
  it("warns at 3 registered violations", () => {
    expect(behaviorAlert(2)).toBe("normal");
    expect(behaviorAlert(3)).toBe("warning");
    expect(behaviorAlert(4)).toBe("warning");
  });
  it("prioritizes follow-up at 5 or more", () => {
    expect(behaviorAlert(5)).toBe("urgent");
    expect(behaviorAlert(6)).toBe("urgent");
  });
  it("counts only current school year noncancelled past records", () => {
    const rows = [
      { id: 1, occurred_at: "2026-08-22" },
      { id: 2, occurred_at: "2026-08-23" },
      { id: 3, occurred_at: "2026-11-25", is_cancelled: true },
      { id: 4, occurred_at: "2026-11-27" },
      { id: 5, occurred_at: "2026-11-26" },
    ];
    expect(
      currentYearViolations(
        rows,
        { starts_on: "2026-08-23", ends_on: "2027-06-24" },
        "2026-11-26",
      ).map((r) => r.id),
    ).toEqual([2, 5]);
  });
  it("never guesses year when none is current", () => {
    expect(currentYearViolations([{ occurred_at: "2026-11-26" }], undefined, "2026-11-26")).toEqual(
      [],
    );
  });
  it("uses school local date", () => {
    expect(schoolDay("2026-11-25T22:30:00Z")).toBe("2026-11-26");
  });
  it("rejects expired and revoked shares", () => {
    const now = Date.parse("2026-11-26T09:00:00Z");
    expect(shareIsActive({ revoked_at: null, expires_at: "2026-11-26T09:00:00Z" }, now)).toBe(
      false,
    );
    expect(shareIsActive({ revoked_at: "2026-11-25", expires_at: "2026-12-01" }, now)).toBe(false);
    expect(shareIsActive({ revoked_at: null, expires_at: "2026-12-01" }, now)).toBe(true);
  });
});
