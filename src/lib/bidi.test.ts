import { describe, expect, it } from "vitest";
import { FSI, LRI, PDI, parenText, pctText, percentOnly, ratioText, toVisualOrder } from "./bidi";

describe("bidi text helpers — logical order with isolation", () => {
  it("ratio keeps logical reading order «11 من 33» inside an isolate", () => {
    expect(ratioText(11, 33)).toBe(`${FSI}11 من 33${PDI}`);
    expect(ratioText(11, 33, "ناتجًا")).toBe(`${FSI}11 من 33 ناتجًا${PDI}`);
    expect(ratioText(0, 33)).toBe(`${FSI}0 من 33${PDI}`);
  });

  it("percent and parentheses are isolated so signs hug their numbers", () => {
    expect(pctText(33.3)).toBe(`${LRI}33.3%${PDI}`);
    expect(pctText(null)).toBe("—");
    expect(parenText(ratioText(11, 33))).toBe(`${FSI}(${FSI}11 من 33${PDI})${PDI}`);
  });

  it("percentOnly extracts just the number for a donut center", () => {
    expect(percentOnly("اكتمال رصد النواتج 24.2٪ (8 من 33)")).toBe("24.2٪");
    expect(percentOnly("اكتمال رصد النواتج —")).toBe("—");
  });
});

describe("toVisualOrder — PDF drawing order (read right-to-left)", () => {
  it("«مكتمل 11 من 33» draws as «33 من 11 مكتمل» left-to-right", () => {
    expect(toVisualOrder("مكتمل 11 من 33")).toBe("33 من 11 مكتمل");
    expect(toVisualOrder("ناقص 0 من 33")).toBe("33 من 0 ناقص");
    expect(toVisualOrder("لم ينفذ 22 من 33")).toBe("33 من 22 لم ينفذ");
  });

  it("parentheses mirror and hug the ratio", () => {
    expect(toVisualOrder("اكتمال رصد النواتج 33.3% (11 من 33 ناتجًا)")).toBe(
      "(ناتجًا 33 من 11) 33.3% النواتج رصد اكتمال",
    );
    expect(toVisualOrder("طلاب يحتاجون دعمًا (أقل من 3): 67 من 505")).toBe(
      "505 من 67 :(3 من أقل) دعمًا يحتاجون طلاب",
    );
  });

  it("labels, dates and page numbers keep reading order", () => {
    expect(toVisualOrder("المعلم: مذكر — المادة: العلوم")).toBe("العلوم :المادة — مذكر :المعلم");
    expect(toVisualOrder("صفحة 1 من 5")).toBe("5 من 1 صفحة");
    expect(toVisualOrder("العام الدراسي: 1448 هـ")).toBe("هـ 1448 :الدراسي العام");
  });

  it("pure Latin/digit text is untouched", () => {
    expect(toVisualOrder("0534982212")).toBe("0534982212");
    expect(toVisualOrder("2026-12-30")).toBe("2026-12-30");
  });
});
