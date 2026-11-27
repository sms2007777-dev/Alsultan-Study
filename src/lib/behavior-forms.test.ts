import { describe, expect, it } from "vitest";
import {
  BEHAVIOR_FORMS,
  applyViolationToForm,
  countRowChecks,
  resolveHijriYearLabel,
  stripSchoolPrefix,
} from "@/lib/behavior-forms";

describe("behavior rules and attendance forms", () => {
  it("contains all 11 ministerial forms in exact order with expected secret markers", () => {
    expect(BEHAVIOR_FORMS).toHaveLength(11);
    expect(BEHAVIOR_FORMS.map((f) => f.id)).toEqual([
      "commit",
      "agree",
      "plan",
      "watch",
      "refer",
      "pledge",
      "notice",
      "invite",
      "record",
      "committee",
      "guidance",
    ]);
    expect(BEHAVIOR_FORMS.filter((f) => f.secret).map((f) => f.id)).toEqual(["refer", "notice", "record"]);
  });

  it("replaces duplicate teacher name with date in form 4 (watch)", () => {
    const watch = BEHAVIOR_FORMS.find((f) => f.id === "watch");
    const labels = watch?.b[0]?.f?.map((field) => field[0]) ?? [];
    expect(labels.filter((l) => l === "اسم المعلم")).toHaveLength(1);
    expect(labels).toContain("التاريخ");
  });

  it("strips duplicate school prefix for the header pill", () => {
    expect(stripSchoolPrefix("مدرسة طارق بن زياد الابتدائية")).toBe("طارق بن زياد الابتدائية");
    expect(stripSchoolPrefix("مدرسة: طارق بن زياد")).toBe("طارق بن زياد");
    expect(stripSchoolPrefix("طارق بن زياد")).toBe("طارق بن زياد");
  });

  it("counts checked frequency boxes per row", () => {
    const values = {
      b5t0_3_1: true,
      b5t0_3_2: true,
      b5t0_3_3: false,
      b5t0_3_4: true,
    };
    expect(countRowChecks(values, "b5", 0, 5)).toBe(3);
    expect(countRowChecks(values, "b5", 1, 5)).toBe(0);
  });

  it("maps a recorded violation into referral and notice forms", () => {
    const violation = {
      id: "v-1",
      category: "إثارة الفوضى",
      degree: 2,
      description: "تعطيل سير الحصة",
      occurredAt: "2026-11-26T08:00:00Z",
    };
    expect(applyViolationToForm("refer", violation)).toEqual({
      "b1.2": "الثانية",
      "b1.3": "إثارة الفوضى — تعطيل سير الحصة",
    });
    expect(applyViolationToForm("notice", violation)).toEqual({
      "b2.0": "الثانية",
      "b2.1": "إثارة الفوضى — تعطيل سير الحصة",
    });
  });

  it("normalizes hijri year label without duplicating هـ", () => {
    expect(resolveHijriYearLabel("1448هـ")).toBe("1448");
    expect(resolveHijriYearLabel("1447 / 1448")).toBe("1447 / 1448");
  });
});