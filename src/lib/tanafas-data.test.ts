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

describe("computeTanafas — قاموس التعريفات والإتقان", () => {
  const ach = (id: string, student_id: string, points: number, teacher_id = "t") => ({
    id, student_id, indicator_id: "ind", class_id: null, points, note: null,
    teacher_id, teacher_name: "معلم", achieved_at: "2026-01-01",
  });
  it("اكتمال القياس مقامه طلاب صف المؤشر فقط فيصل 100 لا 17", () => {
    const c = computeTanafas({ ...base, achievements: [ach("a1", "s1", 5), ach("a2", "s2", 4)] });
    expect(c.totals.requiredPairs).toBe(2);
    expect(c.totals.completionRate).toBe(100);
    expect(c.totals.masteryRate).toBe(100);
    expect(c.totals.mastered).toBe(2);
  });
  it("يفصل متقنًا ويحتاج دعمًا ولم يكتمل قياسه، والغائب لا يذوب في الضعيف", () => {
    const c = computeTanafas({ ...base, achievements: [ach("a1", "s1", 5), ach("a2", "s2", 2)] });
    expect(c.totals.mastered).toBe(1);
    expect(c.totals.support).toBe(1);
    expect(c.totals.masteryRate).toBe(50);
    expect(c.supportList.map((e) => e.studentId)).toEqual(["s2"]);
    const none = computeTanafas({ ...base, achievements: [] });
    expect(none.totals.masteryRate).toBeNull();
    expect(none.totals.unmeasured).toBe(2);
  });
  it("نقاط المعلم مجموع فعلي لا عدد سجلات، ومراكز مشتركة عند التعادل", () => {
    const c = computeTanafas({
      ...base,
      achievements: [ach("a1", "s1", 5, "t1"), ach("a2", "s2", 5, "t2")],
    });
    expect(c.perTeacher.map((t) => t.points)).toEqual([5, 5]);
    expect(c.perTeacher.map((t) => t.rank)).toEqual([1, 1]);
    expect(c.students.filter((s) => s.points === 5).map((s) => s.rank)).toEqual([1, 1]);
  });
  it("سجل طالب من صف آخر أو مؤشر موقوف لا يدخل أي بسط", () => {
    const wrongGrade = computeTanafas({ ...base, achievements: [ach("a1", "s3", 5)] });
    expect(wrongGrade.totals.achieved).toBe(0);
    expect(wrongGrade.totals.points).toBe(0);
    const inactive = computeTanafas({
      ...base,
      indicators: [{ ...base.indicators[0]!, is_active: false }],
      achievements: [ach("a1", "s1", 5)],
    });
    expect(inactive.totals.completionRate).toBeNull();
    expect(inactive.totals.achieved).toBe(0);
  });
  it("ترتيب الفصول بالإتقان لا بالمجموع", () => {
    const c = computeTanafas({ ...base, achievements: [ach("a1", "s1", 5), ach("a2", "s2", 1)] });
    expect(c.classes[0]!.id).toBe("c1");
    expect(c.classes[0]!.masteryRate).toBe(100);
  });
});
