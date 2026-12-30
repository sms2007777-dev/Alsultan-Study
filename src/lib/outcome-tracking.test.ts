import { describe, expect, it } from "vitest";
import { buildOutcomeTracking } from "./outcome-tracking";

const base = {
  outcomes: [
    { id: "o1", title: "ناتج", subject_id: "s", grade_id: null, is_active: true, order_index: 1 },
  ],
  indicators: [
    { id: "i1", outcome_id: "o1", points: 5, is_active: true },
    { id: "i2", outcome_id: "o1", points: 5, is_active: true },
  ],
  studentIds: ["a", "b"],
  overrides: [],
};
const all = ["a", "b"].flatMap((s) =>
  ["i1", "i2"].map((i) => ({ student_id: s, indicator_id: i, points: 5 })),
);

describe("outcome tracking", () => {
  it("executed only when every student has every indicator", () => {
    expect(buildOutcomeTracking({ ...base, achievements: all })[0]!.executed).toBe(true);
    expect(buildOutcomeTracking({ ...base, achievements: all.slice(1) })[0]!.executed).toBe(false);
  });
  it("incomplete measurement alone does not suggest reinforcement; below-mastery does", () => {
    const incomplete = buildOutcomeTracking({ ...base, achievements: all.slice(1) })[0]!;
    expect(incomplete.needs).toBe(false);
    expect(incomplete.unmeasured).toBe(1);
    const weak = buildOutcomeTracking({
      ...base,
      achievements: all.map((a, i) => (i === 0 ? { ...a, points: 2 } : a)),
    })[0]!;
    expect(weak.needs).toBe(true);
    expect(weak.support).toBe(1);
    const row = weak;
    const ov = buildOutcomeTracking({
      ...base,
      achievements: all.slice(1),
      overrides: [{ outcome_id: "o1", needs_reinforcement: false, reinforcement_done: true }],
    })[0]!;
    expect(ov.needs).toBe(false);
    expect(ov.reinforcementDone).toBe(true);
  });
});

describe("outcome tracking — دعم أقل من 3", () => {
  it("تقييم 3 قريب من الإتقان لا يحتاج دعمًا، وأقل من 3 يحتاج", () => {
    const near = buildOutcomeTracking({
      ...base,
      achievements: all.map((a, i) => (i === 0 ? { ...a, points: 3 } : a)),
    })[0]!;
    expect(near.support).toBe(0);
    expect(near.near).toBe(1);
    expect(near.needs).toBe(false);
  });
});

describe("outcome tracking — target grades only", () => {
  const grades = [3, 4, 6].map((n) => ({
    id: `g${n}`,
    stage_id: "st",
    name: `صف ${n}`,
    order_index: n,
    is_active: true,
  }));
  it("grade 4 class gets no tracking rows; grade 3/6 outcomes only", () => {
    expect(buildOutcomeTracking({ ...base, achievements: all, grades, gradeId: "g4" })).toEqual([]);
    const rows = buildOutcomeTracking({
      ...base,
      outcomes: [
        ...base.outcomes,
        { id: "o4", title: "رابع", subject_id: "s", grade_id: "g4", is_active: true, order_index: 2 },
        { id: "o6", title: "سادس", subject_id: "s", grade_id: "g6", is_active: true, order_index: 3 },
      ],
      indicators: [
        ...base.indicators,
        { id: "i4", outcome_id: "o4", points: 5, is_active: true },
        { id: "i6", outcome_id: "o6", points: 5, is_active: true },
      ],
      achievements: all,
      grades,
      gradeId: "g6",
    });
    expect(rows.map((r) => r.outcomeId)).toEqual(["o1", "o6"]);
  });
});
