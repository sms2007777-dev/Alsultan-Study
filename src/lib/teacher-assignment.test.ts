import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: vi.fn() } }));

import {
  assertRecordingAllowed,
  canRecordInScope,
  resolveTeacherScope,
  scopeClassIds,
  subjectsMatch,
  type AssignmentRow,
} from "./teacher-assignment";

// مواد جدول الإسناد (subjects) بأسماء قد تختلف عن مواد تنافس
const catalog = [
  { id: "cat-math", name: "رياضيات" },
  { id: "cat-science", name: "علوم" },
  { id: "cat-arabic", name: "لغتي" },
];
const tanafasSubjects = [
  { id: "tan-math", name: "الرياضيات" },
  { id: "tan-science", name: "العلوم" },
  { id: "tan-arabic", name: "لغتي" },
];

// فصول: سادس أ/ب وثالث أ/ب
const [g6a, g6b, g3a, g3b] = ["class-6a", "class-6b", "class-3a", "class-3b"];
const row = (staff_id: string, subject_id: string | null, class_id: string): AssignmentRow => ({
  staff_id,
  subject_id,
  class_id,
});

// نماذج إسناد عامة: مادة مقسومة أ/ب بين معلمين، ومعلمون بالفصلين معًا
const assignments: AssignmentRow[] = [
  row("math-both", "cat-math", g6a),
  row("math-both", "cat-math", g6b),
  row("science-both", "cat-science", g6a),
  row("science-both", "cat-science", g6b),
  row("arabic-6b-only", "cat-arabic", g6b),
  row("arabic-6a-only", "cat-arabic", g6a),
  row("math-3-both", "cat-math", g3a),
  row("math-3-both", "cat-math", g3b),
  row("arabic-3-both", "cat-arabic", g3a),
  row("arabic-3-both", "cat-arabic", g3b),
  row("homeroom-only", null, g6a),
];
const scopeOf = (teacherId: string) =>
  resolveTeacherScope(assignments, catalog, tanafasSubjects, teacherId);

describe("ربط المعلم بمادته وفصوله", () => {
  it("يطابق أسماء المواد بين جدول الإسناد وتنافس رغم اختلاف التسمية", () => {
    expect(subjectsMatch("رياضيات", "الرياضيات")).toBe(true);
    expect(subjectsMatch("علوم", "العلوم")).toBe(true);
    expect(subjectsMatch("لغتي", "اللغة العربية")).toBe(true);
    expect(subjectsMatch("لغتي", "الرياضيات")).toBe(false);
  });

  it("معلم الفصلين معًا: مادته في أ وب", () => {
    const scope = scopeOf("math-both");
    expect(scopeClassIds(scope, "tan-math").sort()).toEqual([g6a, g6b].sort());
    expect(scopeClassIds(scope, "tan-arabic")).toEqual([]);
    expect(canRecordInScope(scope, "tan-math", g6a)).toBe(true);
    expect(canRecordInScope(scope, "tan-math", g6b)).toBe(true);
  });

  it("مادة مقسومة: معلم ب فقط لا يرصد في أ، ومعلم أ فقط لا يرصد في ب", () => {
    const bOnly = scopeOf("arabic-6b-only");
    const aOnly = scopeOf("arabic-6a-only");
    expect(scopeClassIds(bOnly, "tan-arabic")).toEqual([g6b]);
    expect(scopeClassIds(aOnly, "tan-arabic")).toEqual([g6a]);
    expect(canRecordInScope(bOnly, "tan-arabic", g6a)).toBe(false);
    expect(canRecordInScope(aOnly, "tan-arabic", g6b)).toBe(false);
    // ولا يرصد أيٌّ منهما مادة زميله في فصله نفسه
    expect(canRecordInScope(bOnly, "tan-math", g6b)).toBe(false);
    expect(canRecordInScope(bOnly, "tan-science", g6b)).toBe(false);
  });

  it("لغتي ثالث أ وب ورياضيات ثالث أ وب لمعلمين مختلفين", () => {
    expect(scopeClassIds(scopeOf("arabic-3-both"), "tan-arabic").sort()).toEqual(
      [g3a, g3b].sort(),
    );
    expect(scopeClassIds(scopeOf("math-3-both"), "tan-math").sort()).toEqual([g3a, g3b].sort());
    expect(canRecordInScope(scopeOf("arabic-3-both"), "tan-arabic", g6a)).toBe(false);
  });

  it("إسناد بلا مادة (رائد فصل) لا يمنح رصدًا، والمادة غير المطابقة تظهر ولا تفتح الرصد", () => {
    const homeroom = scopeOf("homeroom-only");
    expect(homeroom.groups).toEqual([]);
    expect(homeroom.subjectlessClassIds).toEqual([g6a]);
    const unknown = resolveTeacherScope(
      [row("t", "cat-unknown", g6a)],
      [{ id: "cat-unknown", name: "مادة غير موجودة في تنافس" }],
      tanafasSubjects,
      "t",
    );
    expect(unknown.groups).toEqual([]);
    expect(unknown.unmatched[0]?.subjectName).toBe("مادة غير موجودة في تنافس");
  });
});

describe("منع الرصد خارج الإسناد", () => {
  it("يُمنع رصد فصل غير مسند أو مادة غير مسندة، ويُسمح داخل الإسناد", () => {
    const bOnly = scopeOf("arabic-6b-only");
    expect(() =>
      assertRecordingAllowed({
        isAdmin: false,
        scope: bOnly,
        tanafasSubjectId: "tan-arabic",
        classIds: [g6b],
      }),
    ).not.toThrow();
    expect(() =>
      assertRecordingAllowed({
        isAdmin: false,
        scope: bOnly,
        tanafasSubjectId: "tan-arabic",
        classIds: [g6b, g6a],
      }),
    ).toThrow(/غير مسندة لك/);
    expect(() =>
      assertRecordingAllowed({
        isAdmin: false,
        scope: bOnly,
        tanafasSubjectId: "tan-math",
        classIds: [g6b],
        subjectName: "الرياضيات",
      }),
    ).toThrow(/ليست مسندة لك/);
    expect(() =>
      assertRecordingAllowed({
        isAdmin: false,
        scope: scopeOf("homeroom-only"),
        tanafasSubjectId: "tan-arabic",
        classIds: [g6a],
      }),
    ).toThrow(/لا يوجد إسناد/);
  });

  it("الإدارة لها كامل الصلاحية خارج أي إسناد", () => {
    expect(() =>
      assertRecordingAllowed({
        isAdmin: true,
        scope: null,
        tanafasSubjectId: "tan-math",
        classIds: [g6a, g3b, null],
      }),
    ).not.toThrow();
  });
});
