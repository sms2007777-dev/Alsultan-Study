import { describe, expect, it } from "vitest";
import { buildTeacherNafesReport, nafesReportClasses } from "./teacher-nafes-report";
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
