import { describe, expect, it } from "vitest";
import { computeTanafas, type TanafasData } from "./tanafas-data";

const base: TanafasData = {
  stages: [],
  grades: [
    { id: "g1", stage_id: "st", name: "الصف الأول", order_index: 1, is_active: true },
    { id: "g2", stage_id: "st", name: "الصف الثاني", order_index: 2, is_active: true },
  ],
  subjects: [
    { id: "sub", name: "الرياضيات", icon: "📐", color: "", order_index: 1, is_active: true },
  ],
  subdomains: [],
  outcomes: [
    {
      id: "out",
      grade_id: "g1",
      subdomain_id: null,
      subject_id: "sub",
      title: "ناتج",
      description: null,
      order_index: 1,
      is_active: true,
    },
  ],
  indicators: [
    {
      id: "ind",
      outcome_id: "out",
      title: "مؤشر",
      description: null,
      points: 5,
      order_index: 1,
      is_active: true,
    },
  ],
  badges: [],
  settings: { id: "set", levels: [], quotes: [] },
  achievements: [],
  students: [
    {
      id: "s1",
      full_name: "طالب أ",
      student_number: "1",
      class_id: "c1",
      grade_id: "g1",
      class_name: "1/أ",
      grade_name: "الصف الأول",
    },
    {
      id: "s2",
      full_name: "طالب ب",
      student_number: "2",
      class_id: "c2",
      grade_id: "g1",
      class_name: "1/ب",
      grade_name: "الصف الأول",
    },
    {
      id: "s3",
      full_name: "طالب ج",
      student_number: "3",
      class_id: "c3",
      grade_id: "g2",
      class_name: "2/أ",
      grade_name: "الصف الثاني",
    },
  ],
};

describe("computeTanafas — نطاق المؤشر والفصول المتبقية", () => {
  it("يحسب نسبة الرصد على طلاب صف الناتج فقط ويحدد الفصل الذي يحتاج متابعة", () => {
    const data: TanafasData = {
      ...base,
      achievements: [
        {
          id: "a1",
          student_id: "s1",
          indicator_id: "ind",
          class_id: "c1",
          points: 5,
          note: null,
          teacher_id: "t",
          teacher_name: "معلم",
          achieved_at: "2026-01-01",
        },
        // رصد لطالب من صف آخر لا يدخل في نسبة هذا المؤشر
        {
          id: "a2",
          student_id: "s3",
          indicator_id: "ind",
          class_id: "c3",
          points: 5,
          note: null,
          teacher_id: "t",
          teacher_name: "معلم",
          achieved_at: "2026-01-01",
        },
      ],
    };
    const indicator = computeTanafas(data).perIndicator[0]!;
    expect(indicator.total).toBe(2);
    expect(indicator.covered).toBe(1);
    expect(indicator.rate).toBe(50);
    expect(indicator.status).toBe("follow");
    expect(indicator.pendingClasses).toEqual([{ name: "الصف الأول / 1/ب", covered: 0, total: 1 }]);
  });

  it("يعد المؤشر منجزًا بالكامل عند رصد جميع طلاب الصف ولا يبقى فصل متبقٍ", () => {
    const data: TanafasData = {
      ...base,
      achievements: [
        {
          id: "a1",
          student_id: "s1",
          indicator_id: "ind",
          class_id: "c1",
          points: 5,
          note: null,
          teacher_id: "t",
          teacher_name: "معلم",
          achieved_at: "2026-01-01",
        },
        {
          id: "a2",
          student_id: "s2",
          indicator_id: "ind",
          class_id: "c2",
          points: 5,
          note: null,
          teacher_id: "t",
          teacher_name: "معلم",
          achieved_at: "2026-01-01",
        },
      ],
    };
    const indicator = computeTanafas(data).perIndicator[0]!;
    expect(indicator.status).toBe("done");
    expect(indicator.rate).toBe(100);
    expect(indicator.pendingClasses).toEqual([]);
  });
});
