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
  it("suggests reinforcement when incomplete, teacher override wins", () => {
    const row = buildOutcomeTracking({ ...base, achievements: all.slice(1) })[0]!;
    expect(row.needs).toBe(true);
    const ov = buildOutcomeTracking({
      ...base,
      achievements: all.slice(1),
      overrides: [{ outcome_id: "o1", needs_reinforcement: false, reinforcement_done: true }],
    })[0]!;
    expect(ov.needs).toBe(false);
    expect(ov.reinforcementDone).toBe(true);
  });
});
