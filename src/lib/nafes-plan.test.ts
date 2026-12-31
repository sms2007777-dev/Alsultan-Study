import { describe, expect, it } from "vitest";
import {
  outcomePerformance,
  performanceLevel,
  planDashboard,
  validatePlanScope,
  type NafesPlanItem,
} from "./nafes-plan";
import type { TanafasData } from "./tanafas-data";

const baseData: Pick<
  TanafasData,
  "students" | "outcomes" | "indicators" | "achievements" | "grades"
> = {
  // تنافس محصور في الصفين الثالث والسادس، فتمثل بيانات الاختبار هذين الصفين.
  grades: [
    { id: "g1", stage_id: "st", name: "الثالث", order_index: 3, is_active: true },
    { id: "g2", stage_id: "st", name: "السادس", order_index: 6, is_active: true },
  ],
  students: [
    {
      id: "s1",
      full_name: "طالب 1",
      student_number: "1",
      class_id: "c1",
      grade_id: "g1",
      class_name: "أ",
      grade_name: "الثالث",
    },
    {
      id: "s2",
      full_name: "طالب 2",
      student_number: "2",
      class_id: "c1",
      grade_id: "g1",
      class_name: "أ",
      grade_name: "الثالث",
    },
    {
      id: "s3",
      full_name: "طالب 3",
      student_number: "3",
      class_id: "c2",
      grade_id: "g2",
      class_name: "أ",
      grade_name: "السادس",
    },
  ],
  outcomes: [
    {
      id: "o1",
      grade_id: "g1",
      subdomain_id: null,
      subject_id: "sub1",
      title: "ناتج 1",
      description: null,
      order_index: 1,
      is_active: true,
    },
  ],
  indicators: [
    {
      id: "i1",
      outcome_id: "o1",
      title: "مؤشر 1",
      description: null,
      points: 10,
      order_index: 1,
      is_active: true,
    },
    {
      id: "i2",
      outcome_id: "o1",
      title: "مؤشر 2",
      description: null,
      points: 10,
      order_index: 2,
      is_active: true,
    },
  ],
  achievements: [
    {
      id: "a1",
      student_id: "s1",
      indicator_id: "i1",
      class_id: "c1",
      points: 10,
      note: null,
      teacher_id: "t1",
      teacher_name: "معلم",
      achieved_at: "2026-10-01",
    },
    {
      id: "a2",
      student_id: "s1",
      indicator_id: "i2",
      class_id: "c1",
      points: 5,
      note: null,
      teacher_id: "t1",
      teacher_name: "معلم",
      achieved_at: "2026-10-01",
    },
    {
      id: "a3",
      student_id: "s2",
      indicator_id: "i1",
      class_id: "c1",
      points: 10,
      note: null,
      teacher_id: "t1",
      teacher_name: "معلم",
      achieved_at: "2026-10-01",
    },
  ],
};

describe("نطاق خطة نافس", () => {
  const scienceThird = { subject_id: "science", grade_id: "third" };
  it("يرفض ناتج مادة مختلفة", () => {
    expect(() =>
      validatePlanScope({ subjectId: "math", gradeId: "third", outcomeId: "o3" }, scienceThird),
    ).toThrow("المادة نفسها");
  });
  it("يرفض ناتج الثالث في خطة السادس والعكس", () => {
    expect(() =>
      validatePlanScope({ subjectId: "science", gradeId: "sixth", outcomeId: "o3" }, scienceThird),
    ).toThrow("صف الخطة");
    expect(() =>
      validatePlanScope(
        { subjectId: "science", gradeId: "third", outcomeId: "o6" },
        { subject_id: "science", grade_id: "sixth" },
      ),
    ).toThrow("صف الخطة");
  });
  it("يستمد صف الخطة من الناتج عند عدم تحديده", () => {
    expect(validatePlanScope({ subjectId: "science", outcomeId: "o3" }, scienceThird)).toEqual({
      subjectId: "science",
      gradeId: "third",
    });
  });
  it("يرفض فصل السادس مع ناتج الثالث", () => {
    expect(() =>
      validatePlanScope(
        { subjectId: "science", gradeId: "third", classId: "c6", outcomeId: "o3" },
        scienceThird,
        "sixth",
      ),
    ).toThrow("الفصل لا يتوافق");
  });
  it("يرفض مؤشرًا من ناتج آخر", () => {
    expect(() =>
      validatePlanScope(
        { subjectId: "science", gradeId: "third", outcomeId: "o3", indicatorId: "i6" },
        scienceThird,
        null,
        "o6",
      ),
    ).toThrow("المؤشر لا يتبع");
  });
});

describe("performanceLevel", () => {
  it("يصنف المستويات حسب التغطية والنقاط", () => {
    expect(performanceLevel(0.2, 0.2, true).label).toBe("متعثر");
    expect(performanceLevel(0.6, 0.6, true).label).toBe("يحتاج تحسين");
    expect(performanceLevel(0.8, 0.8, true).label).toBe("جيد");
    expect(performanceLevel(0.95, 0.95, true).label).toBe("ممتاز");
    expect(performanceLevel(0, 0, false).label).toBe("لا توجد بيانات");
  });
});

describe("outcomePerformance", () => {
  it("يحسب التغطية من طلاب صف الناتج فقط", () => {
    const perf = outcomePerformance(baseData, "o1");
    // طالبان في صف الناتج × مؤشران = 4 مطلوب، 3 مرصودة
    expect(perf.required).toBe(4);
    expect(perf.recorded).toBe(3);
    expect(perf.coverage).toBeCloseTo(0.75);
  });

  it("يصفّي حسب مؤشر محدد", () => {
    const perf = outcomePerformance(baseData, "o1", "i1");
    expect(perf.required).toBe(2);
    expect(perf.recorded).toBe(2);
    expect(perf.coverage).toBe(1);
    expect(perf.level.label).toBe("ممتاز");
  });

  it("يعيد بلا بيانات عند غياب الناتج", () => {
    expect(outcomePerformance(baseData, "missing").level.label).toBe("لا توجد بيانات");
  });
});

describe("planDashboard", () => {
  const item = (over: Partial<NafesPlanItem>): NafesPlanItem => ({
    id: "p1",
    subject_id: "sub1",
    grade_id: "g1",
    class_id: "c1",
    teacher_id: "t1",
    outcome_id: "o1",
    indicator_id: null,
    current_level: null,
    target: null,
    week_label: null,
    day_label: null,
    plan_date: null,
    practices: [],
    execution_result: null,
    completion_percent: 0,
    corrective_actions: null,
    status: "planned",
    created_by: null,
    created_at: "",
    updated_at: "",
    ...over,
  });

  it("يحسب نسب التنفيذ ويرصد المتأخر", () => {
    const items = [
      item({ id: "p1", status: "done", completion_percent: 100 }),
      item({ id: "p2", status: "in_progress", completion_percent: 50 }),
      item({ id: "p3", status: "planned", plan_date: "2026-10-01" }),
    ];
    const dash = planDashboard(items, [], "2026-11-01");
    expect(dash.total).toBe(3);
    expect(dash.done).toBe(1);
    expect(dash.completionRate).toBe(33);
    expect(dash.averageCompletion).toBe(50);
    expect(dash.late.map((i) => i.id)).toEqual(["p3"]);
  });

  it("يميز النواتج المتحسنة من المتعثرة عبر القياس القبلي والبعدي", () => {
    const items = [
      item({ id: "p1", outcome_id: "o1", status: "done", completion_percent: 100 }),
      item({ id: "p2", outcome_id: "o2", status: "in_progress", completion_percent: 20 }),
    ];
    const evidence = [
      {
        id: "e1",
        plan_item_id: "p1",
        file_path: null,
        file_name: null,
        file_type: null,
        execution_date: null,
        pre_score: 40,
        post_score: 75,
        note: null,
        uploaded_by: null,
        created_at: "",
      },
    ];
    const dash = planDashboard(items, evidence, "2026-11-01");
    expect(dash.improvedOutcomeIds.has("o1")).toBe(true);
    expect(dash.strugglingOutcomeIds.has("o2")).toBe(true);
    expect(dash.strugglingOutcomeIds.has("o1")).toBe(false);
  });
});
