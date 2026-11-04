import { describe, expect, it } from "vitest";
import { assignBadgeRanks } from "./badges-data";

describe("assignBadgeRanks", () => {
  it("يرتب من المركز الأول للأخير حسب عدد المرات", () => {
    const ranks = assignBadgeRanks([
      { id: "a", count: 1 },
      { id: "b", count: 3 },
      { id: "c", count: 2 },
    ]);
    expect(ranks.get("b")).toBe(1);
    expect(ranks.get("c")).toBe(2);
    expect(ranks.get("a")).toBe(3);
  });

  it("يتشارك المتساويون في العدد المركز نفسه دون تخطي المراكز التالية", () => {
    const ranks = assignBadgeRanks([
      { id: "a", count: 5 },
      { id: "b", count: 3 },
      { id: "c", count: 3 },
      { id: "d", count: 1 },
    ]);
    expect(ranks.get("a")).toBe(1);
    expect(ranks.get("b")).toBe(2);
    expect(ranks.get("c")).toBe(2);
    expect(ranks.get("d")).toBe(4);
  });

  it("يعيد خريطة لكل طالب حتى لو كانت القائمة فارغة", () => {
    expect(assignBadgeRanks([]).size).toBe(0);
  });
});
