import { describe, expect, it } from "vitest";
import {
  BEHAVIOR_FORMS,
  applyViolationToForm,
  countRowChecks,
  resolveHijriYearLabel,
  stripSchoolPrefix,
  snapshotBehaviorFormValues,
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
    expect(BEHAVIOR_FORMS.filter((f) => f.secret).map((f) => f.id)).toEqual([
      "refer",
      "notice",
      "record",
    ]);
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
import { teacherViolationsToWatchValues as tw, tableRowCount as trc } from "./behavior-forms";
describe("teacher violation register in watch form", () => {
  it("preserves automatically filled student and date values when saving for later access", () => {
    const form = BEHAVIOR_FORMS.find((f) => f.id === "watch");
    if (!form) throw new Error("Missing watch form");
    const saved = snapshotBehaviorFormValues(form, { "b0.0": "مسعود", b1t0_1: "أحمد" }, (src) =>
      src === "stu.grade" ? "سادس / ب" : "1448/06/17",
    );
    expect(saved["b0.2"]).toBe("سادس / ب");
    expect(saved["b0.3"]).toBe("1448/06/17");
    expect(saved["b0.0"]).toBe("مسعود");
    expect(saved["b1t0_1"]).toBe("أحمد");
  });
  it("lists every student the teacher recorded, one row each, and grows the table past 10 rows", () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({
      studentName: `طالب ${i}`,
      className: "سادس / أ",
      category: "النوم داخل الفصل",
      degree: 1,
      occurredAt: `2026-11-${String(10 + i).padStart(2, "0")}T08:00:00Z`,
      period: 2,
      occurrence: 1,
      status: "open",
    }));
    const v = tw("مسعود", rows);
    expect(v["b0.0"]).toBe("مسعود");
    expect(v["b1t11_1"]).toBe("طالب 11");
    expect(v["b1t0_4"]).toBe("الأولى");
    expect(trc({ rows: 10 }, "b1", v)).toBe(12);
  });
});
