import { describe, expect, it } from "vitest";
import { buildInitiativeReport } from "./initiative-report";
import type { Letterhead } from "./letterhead";

const letterhead: Letterhead = {
  educationDirectorate: "الإدارة العامة للتعليم بالمنطقة الشرقية",
  schoolName: "مدرسة طارق بن زياد الإبتدائية",
  department: "شؤون الطلاب",
  academicYear: "1447هـ",
  principalName: "",
  vicePrincipalName: "",
  ministryLogoPath: null,
  ministryLogoUrl: null,
};

const base = {
  title: "مبادرة الانضباط",
  domain: "انضباط",
  scope: "كل المدرسة",
  description: null,
  evalStart: "2026-10-11",
  focusKeys: ["absence", "late", "violations"],
  analysis: ["انخفضت نسبة الغياب."],
  letterhead,
  detailed: true,
  goal: null,
};

const results = {
  rows: [
    {
      key: "absence",
      label: "الغياب",
      before: 10,
      after: 5,
      rb: 20,
      ra: 10,
      diff: -10,
      imp: 50,
      status: "improved" as const,
    },
  ],
  students: 20,
  baseStart: "2026-10-04",
  baseEnd: "2026-10-08",
  evalEnd: "2026-10-15",
  dBefore: 5,
  dAfter: 5,
  daysBefore: [{ date: "2026-10-04", wd: 0, absenceCount: 2, absence: 10, positive: 0, late: 1 }],
  daysAfter: [{ date: "2026-10-11", wd: 0, absenceCount: 1, absence: 5, positive: 0, late: 0 }],
  excluded: ["2026-10-13"],
  violationsIncluded: true,
  violationMode: "students",
  violationExcluded: ["2026-10-12"],
  violationDaysAfter: [
    { date: "2026-10-11", count: 3, excluded: false },
    { date: "2026-10-12", count: 8, excluded: true },
  ],
  violationDaysBefore: [{ date: "2026-10-04", count: 4, excluded: false }],
};

describe("initiative report printing", () => {
  it("keeps manually excluded days out of the printed report", () => {
    const html = buildInitiativeReport({ ...base, results });
    expect(html).not.toContain("2026-10-13");
    expect(html).not.toContain("الأيام المستبعدة");
  });

  it("keeps violation-only excluded days out of the printed report", () => {
    const html = buildInitiativeReport({ ...base, results });
    expect(html).not.toContain("2026-10-12");
    expect(html).not.toContain("مستبعد");
  });

  it("hides period boundaries and counted-day stats from the printed report", () => {
    const html = buildInitiativeReport({ ...base, results });
    expect(html).not.toContain("أيام الحساب");
    expect(html).not.toContain("الفترة السابقة");
    expect(html).not.toContain("فترة التنفيذ");
    expect(html).not.toContain("2026-10-08");
    expect(html).not.toContain("2026-10-15");
  });

  it("prints no report issue date", () => {
    const html = buildInitiativeReport({ ...base, results });
    expect(html).not.toContain("تاريخ إصدار التقرير");
    expect(html).not.toContain("<footer>");
  });

  it("prints an empty violations table when every day is excluded", () => {
    const html = buildInitiativeReport({
      ...base,
      results: {
        ...results,
        violationDaysAfter: [{ date: "2026-10-12", count: 8, excluded: true }],
        violationExcluded: ["2026-10-12"],
      },
    });
    expect(html).toContain("لا توجد أيام محتسبة للمخالفات في هذه الفترة");
    expect(html).not.toContain("2026-10-12");
  });

  it("stamps no automatic date of the day into the printed report", () => {
    const html = buildInitiativeReport({
      ...base,
      evalStart: "2024-03-03",
      results: {
        ...results,
        baseStart: "2024-02-25",
        baseEnd: "2024-02-29",
        evalEnd: "2024-03-07",
        daysBefore: [
          { date: "2024-02-25", wd: 0, absenceCount: 2, absence: 10, positive: 0, late: 1 },
        ],
        daysAfter: [
          { date: "2024-03-03", wd: 0, absenceCount: 1, absence: 5, positive: 0, late: 0 },
        ],
        excluded: [],
        violationDaysAfter: [],
        violationDaysBefore: [],
        violationExcluded: [],
      },
    });
    const now = new Date();
    const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    expect(html).not.toContain(iso);
    expect(html).not.toContain(new Intl.DateTimeFormat("ar-SA", { dateStyle: "long" }).format(now));
    expect(html).not.toContain(new Intl.DateTimeFormat("en-GB").format(now));
    expect(html).not.toContain(new Intl.DateTimeFormat("en-US").format(now));
  });

  it("omits methodological explanations from the printed report", () => {
    const html = buildInitiativeReport({ ...base, results });
    expect(html).not.toContain("تُستبعد الجمعة والسبت");
    expect(html).not.toContain("أعداد الإدخالات تتأثر");
    expect(html).not.toContain("تُقارن النسب والمتوسطات");
    expect(html).not.toContain("لا تثبت أن المبادرة");
    expect(html).not.toContain("عدد الأيام المحتسبة مختلف");
    expect(html).not.toContain("البيانات غير كافية للمقارنة");
  });
});
