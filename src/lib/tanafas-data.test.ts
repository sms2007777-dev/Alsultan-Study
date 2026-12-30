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
    expect(c.totals.studentMasteryRate).toBe(100);
    expect(c.totals.masteredPairs).toBe(2);
    expect(c.totals.totalOutcomes).toBe(1);
    expect(c.totals.masteredOutcomes).toBe(1);
    expect(c.totals.outcomeMasteryRate).toBe(100);
  });
  it("يفصل متقنًا ويحتاج دعمًا ولم يكتمل قياسه، والغائب لا يذوب في الضعيف", () => {
    const c = computeTanafas({ ...base, achievements: [ach("a1", "s1", 5), ach("a2", "s2", 2)] });
    expect(c.totals.masteredPairs).toBe(1);
    expect(c.totals.supportPairs).toBe(1);
    expect(c.totals.studentMasteryRate).toBe(50);
    expect(c.supportList.map((e) => e.studentId)).toEqual(["s2"]);
    const none = computeTanafas({ ...base, achievements: [] });
    expect(none.totals.studentMasteryRate).toBe(0);
    expect(none.totals.studentMasteryOfMeasuredRate).toBeNull();
    expect(none.totals.unmeasuredPairs).toBe(2);
    expect(none.totals.incompleteOutcomes).toBe(1);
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

describe("computeTanafas — عدّ النواتج الحقيقي ودعم أقل من 3", () => {
  const ach = (id: string, student_id: string, points: number) => ({
    id, student_id, indicator_id: "ind", class_id: null, points, note: null,
    teacher_id: "t", teacher_name: "معلم", achieved_at: "2026-01-01",
  });
  const tenStudents: TanafasData = {
    ...base,
    students: Array.from({ length: 10 }, (_, i) => ({
      id: `st${i}`, full_name: `طالب ${i + 1}`, student_number: String(i + 1),
      class_id: "c1", grade_id: "g1", class_name: "1/أ", grade_name: "الصف الأول",
    })),
  };
  it("ناتج واحد لعشرة طلاب يُحسب ناتجًا واحدًا لا عشرة", () => {
    const c = computeTanafas({
      ...tenStudents,
      achievements: tenStudents.students.map((s, i) => ach(`a${i}`, s.id, 5)),
    });
    expect(c.totals.totalOutcomes).toBe(1);
    expect(c.totals.completeOutcomes).toBe(1);
    expect(c.totals.incompleteOutcomes).toBe(0);
    expect(c.totals.masteredOutcomes).toBe(1);
    expect(c.totals.masteredPairs).toBe(10);
    expect(c.pendingOutcomes).toEqual([]);
  });
  it("ناتج ناقص بطالبين يظهر عددهما وأسماءهما", () => {
    const c = computeTanafas({
      ...tenStudents,
      achievements: tenStudents.students.slice(0, 8).map((s, i) => ach(`a${i}`, s.id, 5)),
    });
    expect(c.totals.incompleteOutcomes).toBe(1);
    expect(c.totals.masteredOutcomes).toBe(0);
    expect(c.pendingOutcomes).toHaveLength(1);
    expect(c.pendingOutcomes[0]!.pendingCount).toBe(2);
    expect(c.pendingOutcomes[0]!.pendingStudents.map((s) => s.studentName)).toEqual([
      "طالب 10",
      "طالب 9",
    ]);
  });
  it("الدعم أقل من 3 فقط: تقييم 3 ويدوي 6 لا يدخلان الدعم", () => {
    const c = computeTanafas({
      ...base,
      achievements: [ach("a1", "s1", 3), ach("a2", "s2", 2)],
    });
    expect(c.supportList.map((e) => e.studentId)).toEqual(["s2"]);
    expect(c.totals.supportPairs).toBe(1);
    expect(c.totals.nearPairs).toBe(1);
    const manual = computeTanafas({
      ...base,
      achievements: [ach("a1", "s1", 6), ach("a2", "s2", 5)],
    });
    expect(manual.supportList).toEqual([]);
    expect(manual.totals.nearPairs).toBe(1);
  });
});

describe("computeTanafas — صدق المؤشرات (أرقام لقطة 73 ناتجًا)", () => {
  it("التقسيم كامل: 15 متقن + 3 مكتمل غير متقن + 55 لم يكتمل = 73، والإتقان الرئيس من الإجمالي", () => {
    const students = Array.from({ length: 10 }, (_, i) => ({
      id: `st${i}`, full_name: `طالب ${i + 1}`, student_number: String(i + 1),
      class_id: "c1", grade_id: "g1", class_name: "1/أ", grade_name: "الصف الأول",
    }));
    const outcomes = Array.from({ length: 73 }, (_, i) => ({
      id: `out${i}`, grade_id: "g1", subdomain_id: null, subject_id: "sub",
      title: `ناتج ${i + 1}`, description: null, order_index: i + 1, is_active: true,
    }));
    const indicators = outcomes.map((o, i) => ({
      id: `ind${i}`, outcome_id: o.id, title: `مؤشر ${i + 1}`, description: null,
      points: 5, order_index: 1, is_active: true,
    }));
    const achievements: TanafasData["achievements"] = [];
    let n = 0;
    const push = (student: number, indicator: number, points: number) =>
      achievements.push({
        id: `a${n++}`, student_id: `st${student}`, indicator_id: `ind${indicator}`,
        class_id: "c1", points, note: null, teacher_id: "t", teacher_name: "معلم",
        achieved_at: "2026-01-01",
      });
    for (let o = 0; o < 15; o++) for (let s = 0; s < 10; s++) push(s, o, 5);
    for (let o = 15; o < 18; o++) for (let s = 0; s < 10; s++) push(s, o, 3);
    for (let o = 18; o < 73; o++) for (let s = 0; s < 9; s++) push(s, o, 5);
    const c = computeTanafas({ ...base, students, outcomes, indicators, achievements });
    expect(c.totals.totalOutcomes).toBe(73);
    expect(c.totals.masteredOutcomes).toBe(15);
    expect(c.totals.completeOutcomes).toBe(18);
    expect(c.totals.completeNotMasteredOutcomes).toBe(3);
    expect(c.totals.incompleteOutcomes).toBe(55);
    expect(
      c.totals.masteredOutcomes +
        c.totals.completeNotMasteredOutcomes +
        c.totals.incompleteOutcomes,
    ).toBe(c.totals.totalOutcomes);
    expect(c.totals.outcomeMasteryRate).toBe(20.5);
    expect(c.totals.outcomeMasteryOfCompleteRate).toBe(83.3);
    expect(c.totals.outcomeCoverageRate).toBe(24.7);
  });

  it("المشاركة = رُصد لهم مؤشر فأكثر من النشطين: 131 من 505 = 25.9%", () => {
    const students = Array.from({ length: 505 }, (_, i) => ({
      id: `st${i}`, full_name: `طالب ${i + 1}`, student_number: String(i + 1),
      class_id: "c1", grade_id: "g1", class_name: "1/أ", grade_name: "الصف الأول",
    }));
    const achievements = students.slice(0, 131).map((s, i) => ({
      id: `a${i}`, student_id: s.id, indicator_id: "ind", class_id: "c1", points: 5,
      note: null, teacher_id: "t", teacher_name: "معلم", achieved_at: "2026-01-01",
    }));
    const c = computeTanafas({ ...base, students, achievements });
    expect(c.totals.participants).toBe(131);
    expect(c.totals.students).toBe(505);
    expect(c.totals.participationRate).toBe(25.9);
  });
});
