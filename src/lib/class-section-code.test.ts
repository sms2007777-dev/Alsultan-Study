import { describe, expect, it } from "vitest";
import { sectionCodeOf } from "./class-section-code";

describe("student export section number", () => {
  it("exports the stored school class labels as section numbers", () => {
    expect(sectionCodeOf("أول أ")).toBe("1");
    expect(sectionCodeOf("سادس ب")).toBe("2");
    expect(sectionCodeOf("رابع ج")).toBe("3");
    expect(sectionCodeOf("خامس د")).toBe("4");
  });
  it("keeps slash-format and numeric section names compatible", () => {
    expect(sectionCodeOf("الصف الأول / أ")).toBe("1");
    expect(sectionCodeOf("الصف الخامس / هـ")).toBe("5");
    expect(sectionCodeOf("الفصل ٢")).toBe("2");
    expect(sectionCodeOf("")).toBe("");
    expect(sectionCodeOf("الصف السادس")).toBe("");
  });
});
