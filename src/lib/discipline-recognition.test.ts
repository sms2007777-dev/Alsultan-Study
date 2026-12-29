import { describe, expect, it } from "vitest";
import { buildRecognition, recognitionDays } from "./discipline-recognition";
const student = { id: "s", full_name: "أحمد", class_id: "c", status: "active" };
const base = {
  students: [student],
  classes: [{ id: "c", name: "أ", grades: { name: "الأول", level_number: 1 } }],
  days: ["2026-11-08"],
  attendance: [],
  lateness: [],
  violations: [],
  observations: [{ class_id: "c", attendance_date: "2026-11-08" }],
};
describe("discipline recognition", () => {
  it("qualifies 100% only without absence, lateness or violations", () => {
    expect(buildRecognition(base)[0]?.eligible).toBe(true);
  });
  it("excludes any absence including excused and period absence", () => {
    for (const status of ["absent", "excused"])
      expect(
        buildRecognition({
          ...base,
          attendance: [{ student_id: "s", date: "2026-11-08", status }],
        })[0]?.eligible,
      ).toBe(false);
  });
  it("excludes any lateness", () => {
    expect(
      buildRecognition({ ...base, lateness: [{ student_id: "s", date: "2026-11-08" }] })[0]
        ?.eligible,
    ).toBe(false);
  });
  it("excludes violations regardless of handling status", () => {
    expect(
      buildRecognition({ ...base, violations: [{ student_id: "s", date: "2026-11-08" }] })[0]
        ?.eligible,
    ).toBe(false);
  });
  it("ignores cancelled and outside-period records", () => {
    expect(
      buildRecognition({
        ...base,
        violations: [
          { student_id: "s", date: "2026-11-08", is_cancelled: true },
          { student_id: "s", date: "2026-11-01" },
        ],
      })[0]?.eligible,
    ).toBe(true);
  });
  it("never equates missing observation with perfect attendance", () => {
    expect(buildRecognition({ ...base, observations: [] })[0]?.eligible).toBe(false);
  });
  it("allows explicit confirmation of complete historical records but never overrides incidents", () => {
    expect(
      buildRecognition({ ...base, observations: [], confirmedComplete: true })[0]?.eligible,
    ).toBe(true);
    expect(
      buildRecognition({
        ...base,
        observations: [],
        confirmedComplete: true,
        violations: [{ student_id: "s", date: "2026-11-08" }],
      })[0]?.eligible,
    ).toBe(false);
  });
  it("selects multiple weeks without filling gaps, holidays, weekends or future days", () => {
    expect(
      recognitionDays(
        [
          { starts_on: "2026-11-01", ends_on: "2026-11-07" },
          { starts_on: "2026-11-15", ends_on: "2026-11-21" },
        ],
        ["2026-11-02"],
        "2026-11-16",
      ),
    ).toEqual(["2026-11-01", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-15", "2026-11-16"]);
  });
  it("does not issue certificates for empty periods or inactive students", () => {
    expect(buildRecognition({ ...base, days: [] })[0]?.eligible).toBe(false);
    expect(buildRecognition({ ...base, students: [{ ...student, status: "inactive" }] })).toEqual(
      [],
    );
  });
});
