import { describe, expect, it } from "vitest";
import { wrapPrintWords } from "./print-text";

describe("Arabic word wrapping", () => {
  it("keeps التنفيذ whole even when its column is narrower than the word", () => {
    expect(wrapPrintWords("التنفيذ", 5, (text) => text.length)).toEqual(["التنفيذ"]);
  });
  it("wraps complete words without losing letters", () => {
    const text = "حالة التنفيذ مكتمل المؤشرات المتبقية";
    const lines = wrapPrintWords(text, 12, (value) => value.length);
    expect(lines).toEqual(["حالة التنفيذ", "مكتمل", "المؤشرات", "المتبقية"]);
    expect(lines.join(" ")).toBe(text);
  });
  it("preserves explicit paragraph breaks and array lines", () => {
    expect(wrapPrintWords(["تم التنفيذ\n", "لم ينفذ"], 40, (text) => text.length)).toEqual([
      "تم التنفيذ",
      "",
      "لم ينفذ",
    ]);
  });
});
