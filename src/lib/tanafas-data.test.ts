import { describe, expect, it } from "vitest";
import {
  computeTanafas,
  isTanafasTargetGrade,
  parseGradeLevelName,
  type TanafasData,
} from "./tanafas-data";

const base: TanafasData = {
  stages: [],
  grades: [
    { id: "g1", stage_id: "st", name: "الصف الثالث", order_index: 3, is_active: true },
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
      class_name: "3/أ",
      grade_name: "الصف الثالث",
    },
    {
      id: "s2",
      full_name: "طالب ب",
      student_number: "2",
      class_id: "c2",
      grade_id: "g1",
      class_name: "3/ب",
      grade_name: "الصف الثالث",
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
    expect(indicator.pendingClasses).toEqual([{ name: "الصف الثالث / 3/ب", covered: 0, total: 1 }]);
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
      class_id: "c1", grade_id: "g1", class_name: "3/أ", grade_name: "الصف الثالث",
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
      class_id: "c1", grade_id: "g1", class_name: "3/أ", grade_name: "الصف الثالث",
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
      class_id: "c1", grade_id: "g1", class_name: "3/أ", grade_name: "الصف الثالث",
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

describe("computeTanafas — النطاق المستهدف: الثالث والسادس فقط", () => {
  const gradeNames = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس"];
  const scoped: TanafasData = {
    ...base,
    grades: gradeNames.map((name, i) => ({
      id: `g${i + 1}`,
      stage_id: "st",
      name: `الصف ${name}`,
      order_index: i + 1,
      is_active: true,
    })),
    // طالبان في كل صف من الأول إلى السادس = 12، المستهدف 4 فقط
    students: gradeNames.flatMap((name, gi) =>
      [0, 1].map((k) => ({
        id: `s${gi + 1}-${k}`,
        full_name: `طالب ${name} ${k + 1}`,
        student_number: `${gi + 1}${k}`,
        class_id: `c${gi + 1}`,
        grade_id: `g${gi + 1}`,
        class_name: `${gi + 1}/أ`,
        grade_name: `الصف ${name}`,
      })),
    ),
    outcomes: [
      { ...base.outcomes[0]!, id: "out3", grade_id: "g3" },
      { ...base.outcomes[0]!, id: "out6", grade_id: "g6" },
      { ...base.outcomes[0]!, id: "out4", grade_id: "g4" },
      { ...base.outcomes[0]!, id: "outGeneral", grade_id: null },
    ],
    indicators: ["out3", "out6", "out4", "outGeneral"].map((outcome_id, i) => ({
      ...base.indicators[0]!,
      id: `ind-${outcome_id}`,
      outcome_id,
      order_index: i + 1,
    })),
    achievements: [
      // ثالث: إتقان، سادس: يحتاج دعمًا، رابع وخامس: رصد يجب أن يُستبعد كليًا
      { id: "a1", student_id: "s3-0", indicator_id: "ind-out3", class_id: "c3", points: 5, note: null, teacher_id: "t", teacher_name: "معلم", achieved_at: "2026-01-01" },
      { id: "a2", student_id: "s3-1", indicator_id: "ind-out3", class_id: "c3", points: 5, note: null, teacher_id: "t", teacher_name: "معلم", achieved_at: "2026-01-01" },
      { id: "a3", student_id: "s6-0", indicator_id: "ind-out6", class_id: "c6", points: 2, note: null, teacher_id: "t", teacher_name: "معلم", achieved_at: "2026-01-01" },
      { id: "a4", student_id: "s4-0", indicator_id: "ind-out4", class_id: "c4", points: 5, note: null, teacher_id: "t", teacher_name: "معلم", achieved_at: "2026-01-01" },
      { id: "a5", student_id: "s5-0", indicator_id: "ind-outGeneral", class_id: "c5", points: 1, note: null, teacher_id: "t", teacher_name: "معلم", achieved_at: "2026-01-01" },
      { id: "a6", student_id: "s1-0", indicator_id: "ind-outGeneral", class_id: "c1", points: 5, note: null, teacher_id: "t", teacher_name: "معلم", achieved_at: "2026-01-01" },
    ],
  };

  it("المقامات من الثالث والسادس فقط: مشاركة ودعم وإتقان وترتيب", () => {
    const c = computeTanafas(scoped);
    expect(c.totals.scopeLabel).toBe("طلاب الصفين الثالث والسادس");
    expect(c.totals.students).toBe(4);
    expect(c.students.map((s) => s.id).sort()).toEqual(["s3-0", "s3-1", "s6-0", "s6-1"]);
    expect(c.classes.map((x) => x.id).sort()).toEqual(["c3", "c6"]);
    // مشاركون: طالبا الثالث + طالب سادس = 3 من 4 (لا 6 من 12)
    expect(c.totals.participants).toBe(3);
    expect(c.totals.participationRate).toBe(75);
    // دعم: طالب السادس وحده؛ تقييم الخامس 1 لا يدخل
    expect(c.totals.supportStudents).toBe(1);
    expect(c.supportList.map((e) => e.studentId)).toEqual(["s6-0"]);
    // نواتج الكون: ثالث + سادس + عام = 3؛ ناتج الرابع خارج
    expect(c.totals.totalOutcomes).toBe(3);
    expect(c.perOutcome.map((o) => o.id).sort()).toEqual(["out3", "out6", "outGeneral"]);
    // ناتج الثالث مكتمل ومتقن، والعام مقامه طلاب الثالث والسادس الأربعة
    expect(c.totals.completeOutcomes).toBe(1);
    expect(c.totals.masteredOutcomes).toBe(1);
    expect(c.perOutcome.find((o) => o.id === "outGeneral")!.total).toBe(4);
    expect(c.perIndicator.find((i) => i.id === "ind-outGeneral")!.total).toBe(4);
    // نقاط المعلم من رصد المستهدفين فقط: 5+5+2
    expect(c.totals.points).toBe(12);
    expect(c.perTeacher[0]!.students).toBe(3);
  });

  it("فلتر صف غير مستهدف يعطي صفرًا، وفلتر الثالث يضيّق داخل النطاق", () => {
    const fourth = computeTanafas(scoped, { gradeId: "g4" });
    expect(fourth.totals.students).toBe(0);
    expect(fourth.totals.participationRate).toBeNull();
    const third = computeTanafas(scoped, { gradeId: "g3" });
    expect(third.totals.students).toBe(2);
    expect(third.totals.participants).toBe(2);
  });

  it("تطبيع الصف: مستوى أو اسم عربي أو رقم، والمتوسط خارج", () => {
    expect(parseGradeLevelName("الصف الثالث الابتدائي")).toBe(3);
    expect(parseGradeLevelName("سادس")).toBe(6);
    expect(parseGradeLevelName("الصف 3")).toBe(3);
    expect(parseGradeLevelName("٦")).toBe(6);
    expect(parseGradeLevelName("الثالث المتوسط")).toBeNull();
    expect(isTanafasTargetGrade({ order_index: 6, name: "الصف السادس" })).toBe(true);
    expect(isTanafasTargetGrade({ order_index: 4, name: "الصف الرابع" })).toBe(false);
    expect(isTanafasTargetGrade({ order_index: 0, name: "الصف الثالث" })).toBe(true);
  });
});

describe("computeTanafas — صفوف مستهدفة لكل مادة: العلوم سادس فقط", () => {
  const subject = (id: string, name: string) => ({
    id, name, icon: "", color: "", order_index: 1, is_active: true,
  });
  const mixed: TanafasData = {
    ...base,
    grades: [3, 6].map((n) => ({
      id: `g${n}`, stage_id: "st",
      name: n === 3 ? "الصف الثالث" : "الصف السادس",
      order_index: n, is_active: true,
    })),
    subjects: [subject("sci", "علوم"), subject("ara", "لغتي"), subject("math", "رياضيات")],
    students: [
      { id: "t1", full_name: "ثالث 1", student_number: "1", class_id: "c3", grade_id: "g3", class_name: "أ", grade_name: "الصف الثالث" },
      { id: "t2", full_name: "ثالث 2", student_number: "2", class_id: "c3", grade_id: "g3", class_name: "أ", grade_name: "الصف الثالث" },
      { id: "s1", full_name: "سادس 1", student_number: "3", class_id: "c6", grade_id: "g6", class_name: "أ", grade_name: "الصف السادس" },
      { id: "s2", full_name: "سادس 2", student_number: "4", class_id: "c6", grade_id: "g6", class_name: "أ", grade_name: "الصف السادس" },
      { id: "s3", full_name: "سادس 3", student_number: "5", class_id: "c6b", grade_id: "g6", class_name: "ب", grade_name: "الصف السادس" },
    ],
    outcomes: [
      { ...base.outcomes[0]!, id: "sci6", grade_id: "g6", subject_id: "sci" },
      { ...base.outcomes[0]!, id: "sci3", grade_id: "g3", subject_id: "sci" },
      { ...base.outcomes[0]!, id: "sciGeneral", grade_id: null, subject_id: "sci" },
      { ...base.outcomes[0]!, id: "ara3", grade_id: "g3", subject_id: "ara" },
      { ...base.outcomes[0]!, id: "ara6", grade_id: "g6", subject_id: "ara" },
    ],
    indicators: ["sci6", "sci3", "sciGeneral", "ara3", "ara6"].map((o) => ({
      ...base.indicators[0]!, id: `i-${o}`, outcome_id: o,
    })),
    achievements: [
      { id: "a1", student_id: "t1", indicator_id: "i-sci3", class_id: "c3", points: 5, note: null, teacher_id: "t", teacher_name: "م", achieved_at: "2026-01-01" },
      { id: "a2", student_id: "t1", indicator_id: "i-sciGeneral", class_id: "c3", points: 5, note: null, teacher_id: "t", teacher_name: "م", achieved_at: "2026-01-01" },
      { id: "a3", student_id: "s1", indicator_id: "i-sci6", class_id: "c6", points: 5, note: null, teacher_id: "t", teacher_name: "م", achieved_at: "2026-01-01" },
    ],
  };

  it("الكون العام ثالث+سادس، ومقام العلوم سادس فقط في perSubject والمؤشرات", () => {
    const c = computeTanafas(mixed);
    expect(c.totals.students).toBe(5); // الكون العام لم يتغير
    expect(c.totals.scopeLabel).toBe("طلاب الصفين الثالث والسادس");
    const sci = c.perSubject.find((s) => s.id === "sci")!;
    expect(sci.targetGradeLevels).toEqual([6]);
    expect(sci.scopeLabel).toBe("طلاب الصف السادس");
    expect(sci.targetStudents).toBe(3);
    expect(sci.outcomes).toBe(2); // سادس + عام، لا ثالث
    expect(sci.count).toBe(1); // رصد طالب الثالث في العلوم لا يدخل
    const ara = c.perSubject.find((s) => s.id === "ara")!;
    expect(ara.targetGradeLevels).toEqual([3, 6]);
    expect(ara.targetStudents).toBe(5);
    // الناتج العام للعلوم مقامه السادس وحده، وناتج علوم ثالث خارج الكون
    expect(c.perIndicator.find((i) => i.id === "i-sciGeneral")!.total).toBe(3);
    expect(c.perOutcome.map((o) => o.id)).not.toContain("sci3");
    // طالب الثالث مطلوب منه لغتي فقط، وطالب السادس علوم (2) + لغتي (1)
    expect(c.students.find((s) => s.id === "t1")!.requiredIndicators).toBe(1);
    expect(c.students.find((s) => s.id === "s1")!.requiredIndicators).toBe(3);
    expect(c.students.find((s) => s.id === "t1")!.achieved).toBe(0);
  });

  it("فلتر مادة العلوم يضيّق مقام الطلاب للسادس فقط", () => {
    const c = computeTanafas(mixed, { subjectId: "sci" });
    expect(c.totals.students).toBe(3);
    expect(c.students.map((s) => s.id).sort()).toEqual(["s1", "s2", "s3"]);
    const ara = computeTanafas(mixed, { subjectId: "ara" });
    expect(ara.totals.students).toBe(5);
  });
});
