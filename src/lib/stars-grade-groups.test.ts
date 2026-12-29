import { describe, expect, it } from "vitest";
import { rankStarsGroup, starsGradeGroup } from "./stars-grade-groups";

describe("independent positive stars grade boards", () => {
  const students = Array.from({ length: 6 }, (_, index) => ({
    id: index + 1,
    grade_name: ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس"][index] ?? null,
    grade_level: index + 1,
    points: 100 - index * 10,
  }));
  it("keeps grades one, two and three only in primary results", () => {
    expect(rankStarsGroup(students, "primary").map((student) => student.id)).toEqual([1, 2, 3]);
  });
  it("excludes primary students from upper results and starts upper rank at one", () => {
    expect(
      rankStarsGroup(students, "upper").map((student) => [
        student.id,
        student.rank,
        student.total_students,
      ]),
    ).toEqual([
      [4, 1, 3],
      [5, 2, 3],
      [6, 3, 3],
    ]);
  });
  it("classifies Arabic grade names when numeric levels are unavailable, leaving unknown grades out", () => {
    expect(starsGradeGroup("الصف الأول الابتدائي")).toBe("primary");
    expect(starsGradeGroup("الصف السادس الابتدائي")).toBe("upper");
    expect(starsGradeGroup(null)).toBeNull();
  });
  it("preserves tied ranks and does not change the school-wide input", () => {
    const tied = students.map((student) => ({ ...student, points: 50 }));
    expect(rankStarsGroup(tied, "upper").map((student) => student.rank)).toEqual([1, 1, 1]);
    expect(tied).toHaveLength(6);
  });
});
