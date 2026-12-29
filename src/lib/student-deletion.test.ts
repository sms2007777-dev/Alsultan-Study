import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { assertStudentDeleted, studentDeletionError } from "./student-deletion";

describe("student deletion confirmation", () => {
  it("does not treat an unauthorized zero-row deletion as success", () => {
    expect(() => assertStudentDeleted([])).toThrow();
    expect(() => assertStudentDeleted(null)).toThrow();
  });
  it("accepts a confirmed deletion", () => {
    expect(() => assertStudentDeleted([{ id: "deleted-student" }])).not.toThrow();
  });
  it("distinguishes linked-record conflicts from denied permissions", () => {
    expect(studentDeletionError({ code: "23503" })).not.toEqual(
      studentDeletionError({ code: "42501" }),
    );
  });
});
