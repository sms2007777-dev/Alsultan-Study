import { describe, expect, it, vi } from "vitest";
const tables = vi.hoisted(() => ({}) as Record<string, unknown[]>);
vi.mock("@/integrations/supabase/client", () => {
  type Result = { data: unknown[]; error: null };
  interface Query {
    select: () => Query;
    eq: () => Query;
    neq: () => Query;
    order: () => Query;
    range: () => Query;
    limit: () => Query;
    maybeSingle: () => Promise<{ data: unknown; error: null }>;
    then: Promise<Result>["then"];
  }
  return {
    supabase: {
      from: (table: string) => {
        const rows = tables[table] ?? [];
        const promise = Promise.resolve({ data: rows, error: null });
        const query: Query = {
          select: () => query,
          eq: () => query,
          neq: () => query,
          order: () => query,
          range: () => query,
          limit: () => query,
          maybeSingle: () => Promise.resolve({ data: rows[0] ?? null, error: null }),
          then: promise.then.bind(promise),
        };
        return query;
      },
    },
  };
});
import { getBadgeData } from "./badges-data";
import { getMotivationBoard } from "./people-data";

describe("pause only excludes points, not badge management", () => {
  it("keeps both badges in the register but excludes the new badge and every new point source from totals", async () => {
    const before = "2026-12-17T08:06:00Z",
      after = "2026-12-17T08:08:00Z";
    tables["motivation_settings"] = [
      { points_paused_at: "2026-12-17T08:07:00Z", season_starts_on: null },
    ];
    tables["student_badges"] = [
      { id: "old", awarded_at: before, created_at: before },
      { id: "new", awarded_at: after, created_at: after },
    ];
    tables["positive_behaviors"] = [
      { id: "old", occurred_on: "2026-12-17", created_at: before },
      { id: "new", occurred_on: "2026-12-16", created_at: after },
    ];
    tables["behavior_violations"] = [
      { id: "old", occurred_at: before, created_at: before },
      { id: "new", occurred_at: before, created_at: after },
    ];
    tables["exam_scores"] = [
      { id: "old", created_at: before },
      { id: "new", created_at: after },
    ];
    tables["attendance"] = [];
    const badges = await getBadgeData();
    expect(badges.registerAwards.map((r) => r.id)).toEqual(["old", "new"]);
    expect(badges.awards.map((r) => r.id)).toEqual(["old"]);
    expect(badges.positives.map((r) => r.id)).toEqual(["old"]);
    expect(badges.violations.map((r) => r.id)).toEqual(["old"]);
    expect(badges.exams.map((r) => r.id)).toEqual(["old"]);
    const board = await getMotivationBoard();
    expect(board.positives).toHaveLength(1);
    expect(board.violations).toHaveLength(1);
    expect(board.exams).toHaveLength(1);
  });
});
