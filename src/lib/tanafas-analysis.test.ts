import { describe, expect, it } from "vitest";
import { analysisCatalog, buildIndicatorStatement, UNASSIGNED_DOMAIN } from "./tanafas-analysis";
import type { TanafasData } from "./tanafas-data";

const outcome = {
  id: "o1",
  grade_id: "g3",
  subdomain_id: "d1",
  subject_id: "s1",
  title: "ناتج",
  description: null,
  order_index: 1,
  is_active: true,
};
const indicator = {
  id: "i1",
  outcome_id: "o1",
  title: "مؤشر",
  description: null,
  points: 5,
  order_index: 1,
  is_active: true,
};
const student = {
  id: "a",
  full_name: "أحمد",
  student_number: "1",
  class_id: "c1",
  grade_id: "g3",
  class_name: "أ",
  grade_name: "الثالث",
};
const achievement = {
  id: "r1",
  student_id: "a",
  indicator_id: "i1",
  class_id: "c1",
  points: 0,
  note: null,
  teacher_id: "t",
  teacher_name: "معلم",
  achieved_at: "2026-10-28T07:00:00Z",
};
const data: TanafasData = {
  stages: [],
  grades: [
    { id: "g3", stage_id: "st", name: "الصف الثالث", order_index: 3, is_active: true },
    { id: "g4", stage_id: "st", name: "الصف الرابع", order_index: 4, is_active: true },
    { id: "g6", stage_id: "st", name: "الصف السادس", order_index: 6, is_active: true },
  ],
  subjects: [],
  subdomains: [
    {
      id: "d1",
      subject_id: "s1",
      name: "المجال",
      description: null,
      order_index: 1,
      is_active: true,
    },
  ],
  outcomes: [
    outcome,
    { ...outcome, id: "o2", subject_id: "s2", subdomain_id: "d2" },
    { ...outcome, id: "o3", subdomain_id: null },
  ],
  indicators: [indicator, { ...indicator, id: "i2", outcome_id: "o2" }],
  students: [
    student,
    { ...student, id: "b", full_name: "بدر" },
    { ...student, id: "c", grade_id: "g6", grade_name: "الصف السادس" },
    { ...student, id: "d", grade_id: "g4", grade_name: "الصف الرابع" },
  ],
  achievements: [
    achievement,
    { ...achievement, id: "r2", indicator_id: "i2", student_id: "b", points: 5 },
  ],
  badges: [],
  settings: { id: "", levels: [], quotes: [] },
};

describe("Tanafas indicator analysis", () => {
  it("cascades subject then domain then outcome then indicator without cross-subject content", () => {
    const catalog = analysisCatalog(data, "s1", "d1", "o1");
    expect(catalog.domains.map((d) => d.id)).toEqual(["d1"]);
    expect(catalog.outcomes.map((o) => o.id)).toEqual(["o1"]);
    expect(catalog.indicators.map((i) => i.id)).toEqual(["i1"]);
    expect(analysisCatalog(data, "s1", "d1", "o2").indicators).toEqual([]);
  });
  it("retains outcomes with no domain under a separate domain option", () => {
    expect(analysisCatalog(data, "s1", UNASSIGNED_DOMAIN, "o3").outcomes.map((o) => o.id)).toEqual([
      "o3",
    ]);
  });
  it("includes only the selected outcome grade and selected class", () => {
    expect(buildIndicatorStatement(data, "i1").map((r) => r.student.id)).toEqual(["a", "b"]);
    expect(buildIndicatorStatement(data, "i1", "g6")).toEqual([]);
    expect(buildIndicatorStatement(data, "i1", "", "other-class")).toEqual([]);
  });
  it("shows each student's actual recording status for the selected indicator even with zero points", () => {
    const rows = buildIndicatorStatement(data, "i1");
    expect(rows.find((r) => r.student.id === "a")?.recorded).toBe(true);
    expect(rows.find((r) => r.student.id === "a")?.latest?.points).toBe(0);
    expect(rows.find((r) => r.student.id === "b")?.recorded).toBe(false);
  });
});

describe("Tanafas analysis — target grades only", () => {
  it("excludes grade 4 students and outcomes from statement and catalog", () => {
    const general = {
      ...data,
      outcomes: [{ ...outcome, id: "og", grade_id: null }, { ...outcome, id: "o4", grade_id: "g4" }],
      indicators: [{ ...indicator, id: "ig", outcome_id: "og" }],
    };
    // بيان الناتج العام: ثالث + سادس فقط، لا رابع
    expect(buildIndicatorStatement(general, "ig").map((r) => r.student.id)).toEqual(["a", "b", "c"]);
    expect(analysisCatalog(general, "s1", "d1", "og").outcomes.map((o) => o.id)).toEqual(["og"]);
  });
});
