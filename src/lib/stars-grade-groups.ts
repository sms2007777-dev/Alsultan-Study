export type StarsGradeGroup = "primary" | "upper";

export function starsGradeGroup(
  gradeName: string | null | undefined,
  gradeLevel?: number,
): StarsGradeGroup | null {
  const normalized = (gradeName ?? "").replace(/[أإآ]/g, "ا").replace(/[\u064B-\u065F\u0670]/g, "");
  const words = normalized.split(/\s+/);
  const names = ["الاول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس"];
  const namedLevel = names.findIndex((name) => words.includes(name)) + 1;
  const level = gradeLevel ?? namedLevel;
  if (level >= 1 && level <= 3) return "primary";
  if (level >= 4 && level <= 6) return "upper";
  return null;
}

/** Rank the complete group before limiting leaders or searching. Keep tied points tied. */
export function rankStarsGroup<
  T extends { grade_name: string | null; grade_level?: number; points: number },
>(students: readonly T[], group: StarsGradeGroup) {
  const rows = students
    .filter((student) => starsGradeGroup(student.grade_name, student.grade_level) === group)
    .sort((a, b) => b.points - a.points);
  let rank = 0;
  return rows.map((student, index) => {
    if (index === 0 || student.points !== rows[index - 1]?.points) rank = index + 1;
    return { ...student, rank, total_students: rows.length };
  });
}
