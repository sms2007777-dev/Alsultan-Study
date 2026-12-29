import { describe, expect, it } from "vitest";
import { groupTeacherStudentWatch, teacherStudentWatchValues } from "./teacher-watch-register";
import { captureCaseManualEdits, type StudentCaseRow } from "./behavior-forms";

const rows: StudentCaseRow[] = Array.from({ length: 4 }, (_, i) => ({
  id: `abdulsalam-${i}`,
  teacherId: "abdulsalam",
  teacherName: "عبدالسلام",
  category: "سلوك مخالف",
  description: "",
  degree: 1,
  occurredAt: `2026-11-${20 + i}T05:00:00Z`,
  period: 1,
  occurrence: null,
  status: "open",
  resolution: null,
  subject: "العلوم",
  className: "سادس أ",
}));
const other: StudentCaseRow = {
  ...rows[0],
  id: "other",
  teacherId: "other-teacher",
  teacherName: "معلم آخر",
  category: "مخالفة معلم آخر",
  description: "",
  degree: 1,
  occurredAt: "2026-11-24T05:00:00Z",
  period: 1,
  occurrence: null,
  status: "open",
  resolution: null,
  subject: "الرياضيات",
  className: "سادس أ",
};

describe("teacher/student watch forms", () => {
  it("groups AbdulSalam's four violations of one student into one form", () => {
    const groups = groupTeacherStudentWatch(
      rows.map((r) => ({
        id: r.id,
        student_id: "student",
        reported_by: "abdulsalam",
        occurred_at: r.occurredAt,
        is_cancelled: false,
      })),
    );
    expect(groups).toHaveLength(1);
    expect(groups[0]?.count).toBe(4);
  });
  it("never mixes another teacher into a student's form", () => {
    const values = teacherStudentWatchValues("طالب", "abdulsalam", "عبدالسلام", [...rows, other]);
    expect(values["__cases"]).toBe("4");
    expect(values["b0.0"]).toBe("عبدالسلام");
    expect(values["__teacherId"]).toBe("abdulsalam");
    expect(Object.values(values).join(" ")).not.toContain("معلم آخر");
  });
  it("adds subsequent days to the same form without moving saved actions", () => {
    const previous = teacherStudentWatchValues("طالب", "abdulsalam", "عبدالسلام", rows);
    previous["b1t0_5"] = "تواصل مع ولي الأمر";
    const later = {
      ...other,
      id: "later",
      teacherId: "abdulsalam",
      teacherName: "عبدالسلام",
      occurredAt: "2026-11-30T05:00:00Z",
    };
    const next = teacherStudentWatchValues(
      "طالب",
      "abdulsalam",
      "عبدالسلام",
      [...rows, later],
      captureCaseManualEdits(previous),
    );
    expect(next["__cases"]).toBe("5");
    expect(next["b1t0_5"]).toBe("تواصل مع ولي الأمر");
    expect(next["__case4"]).toBe("later");
  });
  it("keeps separate students and teachers and ignores cancelled and repeated rows", () => {
    const first = {
      id: "a",
      student_id: "student",
      reported_by: "abdulsalam",
      occurred_at: "2026-11-20",
      is_cancelled: false,
    };
    const groups = groupTeacherStudentWatch([
      first,
      first,
      { ...first, id: "b", reported_by: "other" },
      { ...first, id: "c", student_id: "second" },
      { ...first, id: "d", is_cancelled: true },
    ]);
    expect(groups).toHaveLength(3);
    expect(groups.every((g) => g.count === 1)).toBe(true);
  });
});
