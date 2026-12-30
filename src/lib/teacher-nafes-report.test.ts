import { describe, expect, it } from "vitest";
import {
  buildTeacherNafesReport,
  nafesReportClasses,
  teacherReportClassDiagnostics,
} from "./teacher-nafes-report";
import type { TanafasData } from "./tanafas-data";

const data: TanafasData = {
  stages: [],
  subdomains: [],
  subjects: [],
  badges: [],
  settings: { id: "", levels: [], quotes: [] },
  grades: [3, 4, 6].map((n) => ({
    id: `g${n}`,
    name: `صف ${n}`,
    stage_id: "stage",
    order_index: n,
    is_active: true,
  })),
  students: [3, 4, 6].flatMap((n) =>
    [1, 2].map((s) => ({
      id: `s${n}-${s}`,
      full_name: `طالب ${s}`,
      student_number: `${s}`,
      class_id: `c${n}`,
      grade_id: `g${n}`,
      class_name: "أ",
      grade_name: `صف ${n}`,
    })),
  ),
  outcomes: [3, 4, 6].map((n) => ({
    id: `o${n}`,
    grade_id: `g${n}`,
    subject_id: "science",
    subdomain_id: null,
    title: `ناتج ${n}`,
    description: null,
    order_index: 1,
    is_active: true,
  })),
  indicators: [3, 4, 6].flatMap((n) =>
    [1, 2].map((i) => ({
      id: `i${n}-${i}`,
      outcome_id: `o${n}`,
      title: `مؤشر ${i}`,
      description: null,
      points: 5,
      order_index: i,
      is_active: true,
    })),
  ),
  achievements: [
    {
      id: "a",
      student_id: "s3-1",
      indicator_id: "i3-1",
      class_id: "c3",
      teacher_id: "teacher",
      teacher_name: "المعلم",
      points: 0,
      note: null,
      achieved_at: "2026-11-01",
    },
    {
      id: "b",
      student_id: "s3-2",
      indicator_id: "i3-1",
      class_id: "c3",
      teacher_id: "other",
      teacher_name: "آخر",
      points: 5,
      note: null,
      achieved_at: "2026-11-01",
    },
  ],
};
describe("teacher Nafes achievement", () => {
  it("limits classes to third and sixth grades", () =>
    expect(nafesReportClasses(data).map((c) => c.id)).toEqual(["c3", "c6"]));
  it("counts only the selected teacher's submissions, including zero points", () => {
    const report = buildTeacherNafesReport(data, "teacher", "science", ["c3"]);
    expect(report.rows[0]?.recorded).toBe(1);
    expect(report.rows[0]?.remaining).toBe(1);
    expect(report.rows[0]?.status).toBe("partial");
    expect(report.rows[0]?.missingStudents.map((s) => s.id)).toEqual(["s3-2"]);
  });
  it("includes never-recorded indicators under their linked outcome", () => {
    const r = buildTeacherNafesReport(data, "teacher", "science", ["c3"]);
    expect(r.rows[1]?.outcomeId).toBe("o3");
    expect(r.rows[1]?.recorded).toBe(0);
    expect(r.rows[1]?.remaining).toBe(2);
    expect(r.unrecorded).toBe(1);
    expect(r.coverage).toBe(25);
  });
  it("requires every class student to be recorded for completion and deduplicates rows", () => {
    const first = data.achievements[0];
    const second = data.achievements[1];
    if (!first || !second) throw new Error("missing fixture");
    const r = buildTeacherNafesReport(
      {
        ...data,
        achievements: [first, { ...first, id: "duplicate" }, { ...second, teacher_id: "teacher" }],
      },
      "teacher",
      "science",
      ["c3"],
    );
    expect(r.rows[0]?.recorded).toBe(2);
    expect(r.rows[0]?.points).toBe(5);
    expect(r.rows[0]?.status).toBe("complete");
    expect(r.complete).toBe(1);
  });
  it("does not mix subjects, grades or inactive indicators", () => {
    expect(buildTeacherNafesReport(data, "teacher", "math", ["c3"]).rows).toHaveLength(0);
    const r = buildTeacherNafesReport(
      { ...data, indicators: data.indicators.map((i) => ({ ...i, is_active: i.id !== "i3-2" })) },
      "teacher",
      "science",
      ["c3", "c4"],
    );
    expect(r.rows.map((i) => i.indicatorId)).toEqual(["i3-1"]);
  });
});

describe("teacher report outcome completion truth", () => {
  it("outcome is complete only when every indicator is recorded for every student", () => {
    const partial = buildTeacherNafesReport(data, "teacher", "science", ["c3"]);
    expect(partial.totalOutcomes).toBe(1);
    expect(partial.completeOutcomes).toBe(0);
    expect(partial.partialOutcomes).toBe(1);
    expect(partial.outcomeCompletionRate).toBe(0);
    expect(partial.outcomeRows[0]?.missingStudents).toEqual(["طالب 1", "طالب 2"]);
    const full = buildTeacherNafesReport(
      {
        ...data,
        achievements: ["s3-1", "s3-2"].flatMap((student_id) =>
          ["i3-1", "i3-2"].map((indicator_id) => ({
            id: `${student_id}-${indicator_id}`,
            student_id,
            indicator_id,
            class_id: "c3",
            teacher_id: "teacher",
            teacher_name: "المعلم",
            points: 5,
            note: null,
            achieved_at: "2026-11-01",
          })),
        ),
      },
      "teacher",
      "science",
      ["c3"],
    );
    expect(full.completeOutcomes).toBe(1);
    expect(full.outcomeCompletionRate).toBe(100);
    expect(full.outcomeRows[0]?.missingStudents).toEqual([]);
  });
});

describe("تقرير المعلم: فصل واحد أو الفصلان معًا دون ازدواج", () => {
  // سادس أ (طالبان) وسادس ب (طالبان)، مادة واحدة بناتج واحد ومؤشرين
  const split: TanafasData = {
    ...data,
    grades: [{ id: "g6", name: "السادس", stage_id: "s", order_index: 6, is_active: true }],
    students: ["a", "b"].flatMap((cls) =>
      [1, 2].map((n) => ({
        id: `st-${cls}${n}`,
        full_name: `طالب ${cls}${n}`,
        student_number: `${cls}${n}`,
        class_id: `c6${cls}`,
        grade_id: "g6",
        class_name: cls === "a" ? "أ" : "ب",
        grade_name: "السادس",
      })),
    ),
    outcomes: [
      {
        id: "o6",
        grade_id: "g6",
        subject_id: "arabic",
        subdomain_id: null,
        title: "ناتج لغتي",
        description: null,
        order_index: 1,
        is_active: true,
      },
    ],
    indicators: [1, 2].map((i) => ({
      id: `ind${i}`,
      outcome_id: "o6",
      title: `مؤشر ${i}`,
      description: null,
      points: 5,
      order_index: i,
      is_active: true,
    })),
    // المعلم رصد فصل ب كاملًا، وفصل أ طالبًا واحدًا فقط في المؤشرين
    achievements: [
      ...[1, 2].flatMap((n) =>
        [1, 2].map((i) => ({
          id: `ach-b${n}-${i}`,
          student_id: `st-b${n}`,
          indicator_id: `ind${i}`,
          class_id: "c6b",
          teacher_id: "teacher-b",
          teacher_name: "معلم ب",
          points: 5,
          note: null,
          achieved_at: "2026-11-01",
        })),
      ),
      ...[1, 2].map((i) => ({
        id: `ach-a1-${i}`,
        student_id: "st-a1",
        indicator_id: `ind${i}`,
        class_id: "c6a",
        teacher_id: "teacher-a",
        teacher_name: "معلم أ",
        points: 5,
        note: null,
        achieved_at: "2026-11-01",
      })),
    ],
  };

  it("تقرير فصل ب وحده: اكتمال حقيقي 100% بمقام طلاب ب فقط", () => {
    const r = buildTeacherNafesReport(split, "teacher-b", "arabic", ["c6b"]);
    expect(r.totalOutcomes).toBe(1);
    expect(r.completeOutcomes).toBe(1);
    expect(r.outcomeCompletionRate).toBe(100);
    expect(r.required).toBe(4); // طالبان × مؤشران
    expect(r.recorded).toBe(4);
    expect(r.outcomeRows[0]?.totalStudents).toBe(2);
  });

  it("تقرير فصل أ وحده لمعلمه: ناقص لنقص طالب، ولا يدخل رصد معلم ب", () => {
    const r = buildTeacherNafesReport(split, "teacher-a", "arabic", ["c6a"]);
    expect(r.totalOutcomes).toBe(1);
    expect(r.completeOutcomes).toBe(0);
    expect(r.outcomeCompletionRate).toBe(0);
    expect(r.recorded).toBe(2);
    expect(r.required).toBe(4);
    expect(r.outcomeRows[0]?.missingStudents).toEqual(["طالب a2"]);
  });

  it("الجمع أ + ب: الناتج مرة واحدة والطلاب مرة واحدة والمقام مجموع الفصلين", () => {
    const both = {
      ...split,
      achievements: split.achievements.map((a) => ({ ...a, teacher_id: "teacher-both" })),
    };
    const r = buildTeacherNafesReport(both, "teacher-both", "arabic", ["c6a", "c6b", "c6b"]);
    expect(r.totalOutcomes).toBe(1); // لا يُحتسب الناتج مرتين
    expect(r.outcomeRows).toHaveLength(1);
    expect(r.outcomeRows[0]?.indicators).toBe(2);
    expect(r.outcomeRows[0]?.totalStudents).toBe(4);
    expect(r.required).toBe(8); // 4 طلاب × مؤشران
    expect(r.recorded).toBe(6);
    expect(r.completeOutcomes).toBe(0); // نقص طالب في أ يمنع اكتمال الجمع
    expect(r.outcomeRows[0]?.status).toBe("partial");
    expect(r.outcomeRows[0]?.missingStudents).toEqual(["طالب a2"]);
    expect(r.outcomeRows[0]?.className).toContain("أ");
    expect(r.outcomeRows[0]?.className).toContain("ب");
  });
});

describe("تقرير المعلم منهجيًا لكل معلم ومادة وفصل مقسوم", () => {
  // معلم علوم سادس أ+ب: ب مكتمل، أ ناقص — اختيار فصل لا يخلط الآخر
  // ومعلم رياضيات ثالث، ومعلم رابع لا يظهر له فصل أصلًا
  const multi: TanafasData = {
    ...data,
    grades: [3, 4, 6].map((n) => ({
      id: `g${n}`, name: `الصف ${n}`, stage_id: "s", order_index: n, is_active: true,
    })),
    students: [
      ...["a", "b"].flatMap((cls) =>
        [1, 2, 3].map((n) => ({
          id: `s6${cls}-${n}`, full_name: `طالب سادس ${cls}${n}`, student_number: `${n}`,
          class_id: `c6${cls}`, grade_id: "g6", class_name: cls === "a" ? "أ" : "ب",
          grade_name: "الصف 6",
        })),
      ),
      ...[1, 2].map((n) => ({
        id: `s3-${n}`, full_name: `طالب ثالث ${n}`, student_number: `${n}`,
        class_id: "c3", grade_id: "g3", class_name: "أ", grade_name: "الصف 3",
      })),
      { id: "s4-1", full_name: "طالب رابع", student_number: "1", class_id: "c4", grade_id: "g4", class_name: "أ", grade_name: "الصف 4" },
    ],
    outcomes: [
      { id: "o6sci", grade_id: "g6", subject_id: "science", subdomain_id: null, title: "علوم سادس", description: null, order_index: 1, is_active: true },
      { id: "o3math", grade_id: "g3", subject_id: "math", subdomain_id: null, title: "رياضيات ثالث", description: null, order_index: 1, is_active: true },
    ],
    indicators: [
      { id: "i6sci", outcome_id: "o6sci", title: "مؤشر علوم", description: null, points: 5, order_index: 1, is_active: true },
      { id: "i3math", outcome_id: "o3math", title: "مؤشر رياضيات", description: null, points: 5, order_index: 1, is_active: true },
    ],
    achievements: [
      // علوم ب: الثلاثة كلهم (أحدهم class_id فارغ — عضوية الطالب هي المرجع)
      ...[1, 2, 3].map((n) => ({
        id: `sci-b${n}`, student_id: `s6b-${n}`, indicator_id: "i6sci",
        class_id: n === 3 ? null : "c6b", teacher_id: "sci-teacher", teacher_name: "علوم",
        points: 5, note: null, achieved_at: "2026-11-01",
      })),
      // علوم أ: طالب واحد فقط
      { id: "sci-a1", student_id: "s6a-1", indicator_id: "i6sci", class_id: "c6a", teacher_id: "sci-teacher", teacher_name: "علوم", points: 5, note: null, achieved_at: "2026-11-01" },
      // رياضيات ثالث: الاثنان
      ...[1, 2].map((n) => ({
        id: `math-${n}`, student_id: `s3-${n}`, indicator_id: "i3math", class_id: "c3",
        teacher_id: "math-teacher", teacher_name: "رياضيات", points: 4, note: null,
        achieved_at: "2026-11-01",
      })),
    ],
  };

  it("اختيار سادس ب وحده مكتمل، وسادس أ وحده ناقص، بمقامين مفسرين", () => {
    const b = buildTeacherNafesReport(multi, "sci-teacher", "science", ["c6b"]);
    expect(b.completeOutcomes).toBe(1);
    expect(b.outcomeCompletionRate).toBe(100);
    expect(b.totalStudents).toBe(3);
    expect(b.totalIndicators).toBe(1);
    expect(b.required).toBe(3); // 3 طلاب × مؤشر واحد
    expect(b.classBreakdown).toHaveLength(1);
    expect(b.classBreakdown[0]?.students).toBe(3);
    const a = buildTeacherNafesReport(multi, "sci-teacher", "science", ["c6a"]);
    expect(a.completeOutcomes).toBe(0);
    expect(a.partialOutcomes).toBe(1);
    expect(a.recorded).toBe(1);
    expect(a.required).toBe(3);
    expect(a.outcomeRows[0]?.missingStudents).toHaveLength(2);
  });

  it("الجمع أ + ب: ناتج واحد بمقام 6 طلاب، والتفصيل يبين كل فصل", () => {
    const both = buildTeacherNafesReport(multi, "sci-teacher", "science", ["c6a", "c6b"]);
    expect(both.totalOutcomes).toBe(1);
    expect(both.totalStudents).toBe(6);
    expect(both.required).toBe(6);
    expect(both.recorded).toBe(4);
    expect(both.completeOutcomes).toBe(0);
    expect(both.classBreakdown.map((c) => [c.students, c.recorded, c.required])).toEqual([
      [3, 1, 3],
      [3, 3, 3],
    ]);
  });

  it("معلم مادة وصف آخرين مستقل، وفصل الرابع لا يظهر لأي معلم", () => {
    const math = buildTeacherNafesReport(multi, "math-teacher", "math", ["c3"]);
    expect(math.completeOutcomes).toBe(1);
    expect(math.required).toBe(2);
    expect(nafesReportClasses(multi).map((c) => c.id)).toEqual(["c3", "c6a", "c6b"]);
    expect(buildTeacherNafesReport(multi, "sci-teacher", "science", ["c4"]).rows).toEqual([]);
    expect(buildTeacherNafesReport(multi, "math-teacher", "science", ["c3"]).rows).toEqual([]);
  });
});

describe("حالة مذكر: علوم سادس أ وب — فردي وجمع، والثالث غير مستهدف في العلوم", () => {
  const subject = (id: string, name: string) => ({
    id, name, icon: "", color: "", order_index: 1, is_active: true,
  });
  const student = (id: string, classId: string, gradeId: string, className: string, gradeName: string) => ({
    id, full_name: `طالب ${id}`, student_number: id, class_id: classId,
    grade_id: gradeId, class_name: className, grade_name: gradeName,
  });
  const outcome = (id: string, gradeId: string, subjectId: string) => ({
    id, grade_id: gradeId, subject_id: subjectId, subdomain_id: null,
    title: `ناتج ${id}`, description: null, order_index: 1, is_active: true,
  });
  const indicator = (id: string, outcomeId: string) => ({
    id, outcome_id: outcomeId, title: `مؤشر ${id}`, description: null,
    points: 5, order_index: 1, is_active: true,
  });
  const ach = (studentId: string, indicatorId: string, classId: string) => ({
    id: `${studentId}-${indicatorId}`, student_id: studentId, indicator_id: indicatorId,
    class_id: classId, teacher_id: "mathkar", teacher_name: "مذكر",
    points: 5, note: null, achieved_at: "2026-11-01",
  });
  // سادس أ: طالبان رُصد واحد، سادس ب: 3 طلاب رُصدوا كلهم، ثالث أ: طالبان
  const sci: TanafasData = {
    ...data,
    subjects: [subject("sci", "علوم"), subject("ara", "لغتي"), subject("math", "رياضيات")],
    grades: [3, 6].map((n) => ({
      id: `g${n}`, name: n === 3 ? "الصف الثالث" : "الصف السادس",
      stage_id: "s", order_index: n, is_active: true,
    })),
    students: [
      student("a1", "c6a", "g6", "أ", "الصف السادس"),
      student("a2", "c6a", "g6", "أ", "الصف السادس"),
      student("b1", "c6b", "g6", "ب", "الصف السادس"),
      student("b2", "c6b", "g6", "ب", "الصف السادس"),
      student("b3", "c6b", "g6", "ب", "الصف السادس"),
      student("t1", "c3a", "g3", "أ", "الصف الثالث"),
      student("t2", "c3a", "g3", "أ", "الصف الثالث"),
    ],
    outcomes: [
      outcome("sci6", "g6", "sci"),
      outcome("sci3", "g3", "sci"), // ناتج علوم ثالث: خارج نطاق المادة
      outcome("ara3", "g3", "ara"),
      outcome("ara6", "g6", "ara"),
      outcome("math3", "g3", "math"),
      outcome("math6", "g6", "math"),
    ],
    indicators: ["sci6", "sci3", "ara3", "ara6", "math3", "math6"].map((o) =>
      indicator(`i-${o}`, o),
    ),
    achievements: [
      ach("a1", "i-sci6", "c6a"),
      ach("b1", "i-sci6", "c6b"),
      ach("b2", "i-sci6", "c6b"),
      ach("b3", "i-sci6", "c6b"),
      ach("t1", "i-sci3", "c3a"),
      ach("t2", "i-sci3", "c3a"),
    ],
  };

  it("سادس ب وحده مكتمل، وسادس أ وحده ناقص — اكتمال مختلف لكل فصل", () => {
    const b = buildTeacherNafesReport(sci, "mathkar", "sci", ["c6b"]);
    expect(b.completeOutcomes).toBe(1);
    expect(b.outcomeCompletionRate).toBe(100);
    expect(b.totalStudents).toBe(3);
    const a = buildTeacherNafesReport(sci, "mathkar", "sci", ["c6a"]);
    expect(a.completeOutcomes).toBe(0);
    expect(a.partialOutcomes).toBe(1);
    expect(a.recorded).toBe(1);
    expect(a.required).toBe(2);
  });

  it("الفصلان معًا: الناتج مرة واحدة والمقام طلاب الفصلين والتفصيل لكل فصل", () => {
    const both = buildTeacherNafesReport(sci, "mathkar", "sci", ["c6a", "c6b"]);
    expect(both.totalOutcomes).toBe(1);
    expect(both.outcomeRows).toHaveLength(1);
    expect(both.totalStudents).toBe(5);
    expect(both.required).toBe(5);
    expect(both.recorded).toBe(4);
    expect(both.completeOutcomes).toBe(0);
    expect(both.classBreakdown.map((c) => [c.students, c.recorded, c.required])).toEqual([
      [2, 1, 2],
      [3, 3, 3],
    ]);
    expect(both.scopeLabel).toBe("طلاب الصف السادس");
    expect(both.targetGradeLevels).toEqual([6]);
  });

  it("العلوم تستبعد فصل الثالث وناتجه وطلابه ولو أُسند واختير", () => {
    expect(nafesReportClasses(sci, "sci").map((c) => c.id)).toEqual(["c6a", "c6b"]);
    const r = buildTeacherNafesReport(sci, "mathkar", "sci", ["c3a", "c6a", "c6b"]);
    expect(r.totalStudents).toBe(5);
    expect(r.totalOutcomes).toBe(1);
    expect(r.outcomeRows[0]?.outcome).toBe("ناتج sci6");
    expect(r.recorded).toBe(4); // رصد الثالث لا يدخل
  });

  it("لغتي والرياضيات تشملان الثالث والسادس معًا", () => {
    for (const subjectId of ["ara", "math"]) {
      expect(nafesReportClasses(sci, subjectId).map((c) => c.id)).toEqual([
        "c3a", "c6a", "c6b",
      ]);
      const r = buildTeacherNafesReport(sci, "mathkar", subjectId, ["c3a", "c6a"]);
      expect(r.totalOutcomes).toBe(2); // ناتج ثالث + ناتج سادس
      expect(r.totalStudents).toBe(4);
      expect(r.scopeLabel).toBe("طلاب الصفين الثالث والسادس");
      expect(r.targetGradeLevels).toEqual([3, 6]);
    }
  });

  it("تشخيص فصل مختفٍ: مسند بلا طلاب، وإسناد بلا مادة، وثالث مستبعد من العلوم", () => {
    const diag = teacherReportClassDiagnostics(sci, {
      subjectId: "sci",
      assignedClassIds: ["c6a", "c3a", "c-missing"],
      subjectlessClassIds: ["c6b"],
    });
    expect(diag.classes.map((c) => c.id)).toEqual(["c6a"]);
    expect(diag.missingAssignedClassIds).toEqual(["c-missing"]);
    expect(diag.excludedAssignedClasses.map((c) => c.label)).toEqual(["الصف الثالث / أ"]);
    expect(diag.warnings.join(" ")).toContain("غير مستهدف");
    expect(diag.warnings.join(" ")).toContain("لا طلاب نشطون");
    expect(diag.warnings.join(" ")).toContain("إسناد بلا مادة");
    // فصل واحد بلا دليل آخر: تنبيه صريح لا صمت
    const single = teacherReportClassDiagnostics(sci, {
      subjectId: "sci",
      assignedClassIds: ["c6a"],
    });
    expect(single.warnings.join(" ")).toContain("فصل واحد فقط");
    // فصلان ظاهران: لا تنبيه
    const both = teacherReportClassDiagnostics(sci, {
      subjectId: "sci",
      assignedClassIds: ["c6a", "c6b"],
    });
    expect(both.classes).toHaveLength(2);
    expect(both.warnings).toEqual([]);
  });
});

describe("حالة مذكر بالأرقام الحقيقية: تقاطع الجمع لا مجموع الفصلين", () => {
  // 33 ناتجًا: أ مكتمل 11/ناقص 4/لم ينفذ 18، ب مكتمل 11/ناقص 0/لم ينفذ 22
  // الجمع مكتمل 8 فقط لأنه تقاطع المكتمل في الفصلين معًا
  const students = (["a", "b"] as const).flatMap((c) =>
    [1, 2].map((n) => ({
      id: `${c}${n}`,
      full_name: `طالب ${c}${n}`,
      student_number: `${n}`,
      class_id: `cls-${c}`,
      grade_id: "g6",
      class_name: c === "a" ? "أ" : "ب",
      grade_name: "الصف السادس",
    })),
  );
  const outcomes = Array.from({ length: 33 }, (_, i) => ({
    id: `o${i + 1}`,
    grade_id: "g6",
    subject_id: "science",
    subdomain_id: null,
    title: `ناتج ${i + 1}`,
    description: null,
    order_index: i + 1,
    is_active: true,
  }));
  const indicators = outcomes.map((o, i) => ({
    id: `i${i + 1}`,
    outcome_id: o.id,
    title: `مؤشر ${i + 1}`,
    description: null,
    points: 5,
    order_index: 1,
    is_active: true,
  }));
  const rec = (student: string, ind: number) => ({
    id: `${student}-${ind}`,
    student_id: student,
    indicator_id: `i${ind}`,
    class_id: student.startsWith("a") ? "cls-a" : "cls-b",
    teacher_id: "muthakkar",
    teacher_name: "مذكر",
    points: 5,
    note: null,
    achieved_at: "2026-12-01",
  });
  const achievements = [
    // 1-8 مكتمل في الفصلين
    ...Array.from({ length: 8 }, (_, i) => i + 1).flatMap((n) =>
      ["a1", "a2", "b1", "b2"].map((st) => rec(st, n)),
    ),
    // 9-11 مكتمل في أ فقط
    ...[9, 10, 11].flatMap((n) => ["a1", "a2"].map((st) => rec(st, n))),
    // 12-14 مكتمل في ب فقط وناقص في أ
    ...[12, 13, 14].flatMap((n) => ["b1", "b2", "a1"].map((st) => rec(st, n))),
    // 15 ناقص في أ فقط
    rec("a1", 15),
  ];
  const fixture: TanafasData = {
    ...data,
    subjects: [{ id: "science", name: "العلوم", is_active: true } as TanafasData["subjects"][number]],
    students,
    outcomes,
    indicators,
    achievements,
  };

  it("أ وحده 11/4/18 وب وحده 11/0/22 والجمع 8/7/18 بتفسير التقاطع", () => {
    const a = buildTeacherNafesReport(fixture, "muthakkar", "science", ["cls-a"]);
    expect([a.completeOutcomes, a.partialOutcomes, a.unrecordedOutcomes]).toEqual([11, 4, 18]);
    const b = buildTeacherNafesReport(fixture, "muthakkar", "science", ["cls-b"]);
    expect([b.completeOutcomes, b.partialOutcomes, b.unrecordedOutcomes]).toEqual([11, 0, 22]);
    const both = buildTeacherNafesReport(fixture, "muthakkar", "science", ["cls-a", "cls-b"]);
    expect([both.completeOutcomes, both.partialOutcomes, both.unrecordedOutcomes]).toEqual([8, 7, 18]);
    expect(both.combinedExplanation).toEqual({
      completeInAll: 8,
      completeInSomeOnly: 6,
      partialWithoutComplete: 1,
      unrecordedInAll: 18,
      total: 33,
    });
    // المؤشرات مميزة لا مضاعفة: 33 لا 66
    expect(both.indicatorSummary.total).toBe(33);
    expect(both.totalIndicators).toBe(33);
  });

  it("نص العدد بترتيب قراءة ثابت لا ينعكس", async () => {
    const { formatCountOf } = await import("./teacher-nafes-report");
    expect(formatCountOf(11, 33)).toBe("11 من 33");
    expect(formatCountOf(8, 33, "ناتجًا")).toBe("8 من 33 ناتجًا");
  });
});
