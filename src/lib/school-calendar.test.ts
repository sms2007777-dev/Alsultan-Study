import { describe, expect, it } from "vitest";
import {
  currentCalendarPosition,
  groupSchoolHolidays,
  holidayBlockMessage,
  holidaysInWeek,
  nonSchoolDayLabel,
  type SchoolHoliday,
  type SchoolTerm,
  type SchoolWeek,
} from "./school-calendar";

const makeHoliday = (
  id: string,
  holiday_date: string,
  label: string,
  week_id: string | null = null,
): SchoolHoliday => ({
  id,
  school_id: "s1",
  week_id,
  holiday_date,
  label,
});

describe("school-calendar official 1448/1449 rules", () => {
  const holidays: SchoolHoliday[] = [
    makeHoliday("h1", "2026-09-23", "إجازة اليوم الوطني", "w5"),
    makeHoliday("h2", "2026-09-24", "إجازة اليوم الوطني", "w5"),
    makeHoliday("h3", "2026-10-25", "إجازة إضافية", "w10"),
    makeHoliday("h4", "2026-11-22", "إجازة الخريف", null),
    makeHoliday("h5", "2026-11-23", "إجازة الخريف", null),
    makeHoliday("h6", "2026-11-24", "إجازة الخريف", null),
    makeHoliday("h7", "2026-11-25", "إجازة الخريف", null),
    makeHoliday("h8", "2026-11-26", "إجازة الخريف", null),
    makeHoliday("h9", "2026-11-29", "إجازة إضافية", "w14"),
    makeHoliday("h10", "2027-02-28", "إجازة عيد الفطر", null),
    makeHoliday("h11", "2027-03-01", "إجازة عيد الفطر", null),
    makeHoliday("h12", "2027-03-02", "إجازة عيد الفطر", null),
    makeHoliday("h13", "2027-03-03", "إجازة عيد الفطر", null),
    makeHoliday("h14", "2027-03-04", "إجازة عيد الفطر", null),
    makeHoliday("h15", "2027-03-07", "إجازة عيد الفطر", null),
    makeHoliday("h16", "2027-03-08", "إجازة عيد الفطر", null),
  ];
  const holidayMap = new Map(holidays.map((h) => [h.holiday_date, h.label]));

  it("blocks recording on official holidays with the holiday reason", () => {
    expect(nonSchoolDayLabel(holidayMap, "2026-11-29")).toBe("إجازة إضافية");
    expect(holidayBlockMessage(holidayMap, "2026-11-29")).toBe(
      "لا يمكن الرصد في هذا التاريخ — السبب: إجازة إضافية",
    );
    expect(holidayBlockMessage(holidayMap, "2026-11-24")).toBe(
      "لا يمكن الرصد في هذا التاريخ — السبب: إجازة الخريف",
    );
    expect(holidayBlockMessage(holidayMap, "2026-11-30")).toBeNull();
  });

  it("groups consecutive holiday workdays across weekends into single periods", () => {
    const groups = groupSchoolHolidays(holidays);
    const eid = groups.find((g) => g.label === "إجازة عيد الفطر");
    expect(eid).toMatchObject({ startsOn: "2027-02-28", endsOn: "2027-03-08", daysCount: 7 });
    const autumn = groups.find((g) => g.label === "إجازة الخريف");
    expect(autumn).toMatchObject({ startsOn: "2026-11-22", endsOn: "2026-11-26", daysCount: 5 });
  });

  it("matches week holidays by date range even when week_id is null", () => {
    const week14: SchoolWeek = {
      id: "w14",
      school_id: "s1",
      term_id: "t1",
      week_number: 14,
      label: "الأسبوع الرابع عشر",
      starts_on: "2026-11-29",
      ends_on: "2026-12-03",
    };
    const unlinked = [makeHoliday("x1", "2026-11-29", "إجازة إضافية", null)];
    expect(holidaysInWeek(unlinked, week14).map((h) => h.holiday_date)).toEqual(["2026-11-29"]);
  });

  it("reports current term, week, and holiday for today", () => {
    const terms: SchoolTerm[] = [
      {
        id: "t1",
        school_id: "s1",
        name: "الفصل الدراسي الأول",
        starts_on: "2026-08-23",
        ends_on: "2027-01-07",
        order_index: 1,
      },
    ];
    const weeks: SchoolWeek[] = [
      {
        id: "w14",
        school_id: "s1",
        term_id: "t1",
        week_number: 14,
        label: "الأسبوع الرابع عشر",
        starts_on: "2026-11-29",
        ends_on: "2026-12-03",
      },
    ];
    const pos = currentCalendarPosition(terms, weeks, "2026-11-29", holidays);
    expect(pos.term?.name).toBe("الفصل الدراسي الأول");
    expect(pos.week?.label).toBe("الأسبوع الرابع عشر");
    expect(pos.holiday?.label).toBe("إجازة إضافية");
  });
});
