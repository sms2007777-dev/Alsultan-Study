import { beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[] }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      upsert: (rows: Record<string, unknown>[], options: { ignoreDuplicates: boolean }) => ({
        select: async () => {
          const added: { id: string }[] = [];
          for (const row of rows) {
            const existing = store.rows.find(
              (r) =>
                r["student_id"] === row["student_id"] && r["indicator_id"] === row["indicator_id"],
            );
            if (existing && options.ignoreDuplicates) continue;
            if (existing) Object.assign(existing, row);
            else {
              store.rows.push({ ...row });
              added.push({ id: String(store.rows.length) });
            }
          }
          return { data: added, error: null };
        },
      }),
      delete: () => ({
        eq: async (_column: string, id: string) => {
          store.rows = store.rows.filter((r) => r["student_id"] !== id);
          return { error: null };
        },
      }),
    }),
  },
}));

import { awardIndicator, awardOutcome, removeAchievement } from "./tanafas-data";
const input = {
  indicatorId: "i1",
  points: 5,
  teacherId: "teacher",
  students: [{ id: "student", classId: "class" }],
};

describe("حفظ نقاط المؤشرات", () => {
  beforeEach(() => {
    store.rows = [];
  });
  it("preserves the original five points and recorder on repeat recording by another staff member", async () => {
    expect(await awardIndicator(input)).toBe(1);
    expect(await awardIndicator({ ...input, points: 2, teacherId: "supervisor" })).toBe(0);
    expect(store.rows).toHaveLength(1);
    expect(store.rows[0]).toMatchObject({ points: 5, teacher_id: "teacher" });
  });
  it("allows new recording only after deleting the original points", async () => {
    await awardIndicator(input);
    await removeAchievement("student");
    expect(await awardIndicator({ ...input, points: 3 })).toBe(1);
    expect(store.rows[0]?.["points"]).toBe(3);
  });
  it("bulk outcome recording adds missing indicators without changing saved points", async () => {
    await awardIndicator(input);
    expect(
      await awardOutcome({
        indicatorIds: ["i1", "i2"],
        points: 2,
        teacherId: "supervisor",
        students: input.students,
      }),
    ).toBe(1);
    expect(store.rows.find((r) => r["indicator_id"] === "i1")).toMatchObject({
      points: 5,
      teacher_id: "teacher",
    });
    expect(store.rows.find((r) => r["indicator_id"] === "i2")?.["points"]).toBe(2);
  });
});
