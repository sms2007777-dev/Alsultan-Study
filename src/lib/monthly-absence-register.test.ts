import { describe, expect, it } from "vitest";
import {
  buildMonthlyRegister,
  canAccessMonthlyRegister,
  hijriMonthOptions,
  monthlyRegisterExcelRows,
  monthlyRegisterTitle,
  paginateMonthlyRegister,
} from "./monthly-absence-register";
import { buildMonthlyRegisterHtml } from "./monthly-absence-register-export";

describe("monthly absence register", () => {
  it("restricts access to principal, vice principal, and main admin", () => {
    expect(canAccessMonthlyRegister("principal")).toBe(true);
    expect(canAccessMonthlyRegister("vice_principal")).toBe(true);
    expect(canAccessMonthlyRegister("main_admin")).toBe(true);
    expect(canAccessMonthlyRegister("teacher")).toBe(false);
    expect(canAccessMonthlyRegister("counselor")).toBe(false);
    expect(canAccessMonthlyRegister(undefined)).toBe(false);
  });

  it("builds a full 35-student monthly register with accurate absences, stats, pagination, and print HTML", () => {
    const year = { starts_on: "2026-08-23", ends_on: "2027-06-24" };
    const months = hijriMonthOptions(year);
    const month = months.find((m) => m.label.includes("ربيع الأول"));
    expect(month).toBeDefined();

    const students = Array.from({ length: 35 }, (_, i) => ({
      id: `st-${String(i + 1).padStart(2, "0")}`,
      full_name: `طالب اختبار رقم ${String(i + 1).padStart(2, "0")} العتيبي`,
      student_number: String(1000 + i),
      class_id: "class-3a",
      status: "active",
    }));
    students.push({
      id: "other-class",
      full_name: "طالب فصل آخر",
      student_number: "9991",
      class_id: "class-3b",
      status: "active",
    });
    students.push({
      id: "inactive-st",
      full_name: "طالب منقول",
      student_number: "9992",
      class_id: "class-3a",
      status: "inactive",
    });

    const records = [
      {
        student_id: "st-01",
        class_id: "class-3a",
        attendance_date: "2026-08-23",
        status: "absent",
        absence_type: "full_day",
        is_cancelled: false,
        reason: null,
      },
      {
        student_id: "st-01",
        class_id: "class-3a",
        attendance_date: "2026-08-24",
        status: "excused",
        absence_type: "full_day",
        is_cancelled: false,
        reason: "عذر طبي",
      },
      {
        student_id: "st-01",
        class_id: "class-3a",
        attendance_date: "2026-08-25",
        status: "absent",
        absence_type: "full_day",
        is_cancelled: false,
        reason: null,
      },
      {
        student_id: "st-02",
        class_id: "class-3a",
        attendance_date: "2026-08-23",
        status: "absent",
        absence_type: "full_day",
        is_cancelled: true,
        reason: null,
      },
      {
        student_id: "st-02",
        class_id: "class-3a",
        attendance_date: "2026-08-24",
        status: "absent",
        absence_type: "period",
        is_cancelled: false,
        reason: null,
      },
      {
        student_id: "st-03",
        class_id: "class-3a",
        attendance_date: "2026-08-28",
        status: "absent",
        absence_type: "full_day",
        is_cancelled: false,
        reason: null,
      },
      {
        student_id: "st-03",
        class_id: "class-3a",
        attendance_date: "2026-08-26",
        status: "absent",
        absence_type: "full_day",
        is_cancelled: false,
        reason: null,
      },
      {
        student_id: "st-05",
        class_id: "class-3a",
        attendance_date: "2026-08-24",
        status: "absent",
        absence_type: "full_day",
        is_cancelled: false,
        reason: null,
      },
      {
        student_id: "other-class",
        class_id: "class-3b",
        attendance_date: "2026-08-23",
        status: "absent",
        absence_type: "full_day",
        is_cancelled: false,
        reason: null,
      },
    ];

    const observations = [{ class_id: "class-3a", attendance_date: "2026-08-27" }];
    const report = buildMonthlyRegister({
      students,
      records,
      observations,
      classId: "class-3a",
      from: month!.from,
      to: month!.to,
      asOf: "2026-08-31",
      holidays: ["2026-08-26"],
      year,
      weeks: [],
      calendarOnly: false,
    });

    expect(report.rows).toHaveLength(35);
    expect(report.absentStudents).toBe(2);
    expect(report.withoutAbsence).toBe(33);
    expect(report.totalAbsences).toBe(4);
    expect(report.mostAbsent.map((s) => s.id)).toEqual(["st-01"]);
    expect(report.mostAbsent[0]?.total).toBe(3);
    expect(report.days.some((d) => d.date === "2026-08-26")).toBe(false);
    expect(report.days.some((d) => d.date === "2026-08-28")).toBe(false);
    expect(report.days.find((d) => d.date === "2026-08-27")?.recording).toBe("observed");
    expect(report.days.find((d) => d.date === "2026-08-30")?.recording).toBe("unobserved");
    expect(report.days.find((d) => d.date === "2026-09-01")?.recording).toBe("future");

    const pages = paginateMonthlyRegister(report, 18, 12);
    expect(pages.length).toBeGreaterThanOrEqual(2);
    const part1Rows = pages.filter((p) => p.dayPart === 1).flatMap((p) => p.rows);
    expect(part1Rows).toHaveLength(35);
    expect(part1Rows[0]?.number).toBe(1);
    expect(part1Rows[34]?.number).toBe(35);

    const meta = {
      schoolName: "ابتدائية طارق بن زياد",
      gradeName: "الصف الثالث الابتدائي",
      className: "ثالث أ",
      monthLabel: month!.label,
      yearLabel: "1448 هـ",
      termLabel: "الفترة الأولى",
      principalName: "عبدالحكيم الأحمري",
    };
    expect(monthlyRegisterTitle(meta.gradeName, meta.monthLabel)).toContain(
      "سجل غياب طلاب الصف الثالث الابتدائي – شهر ربيع الأول",
    );

    const onePageHtml = buildMonthlyRegisterHtml(report, meta, { fitOnePage: true });
    expect((onePageHtml.match(/class="sheet/g) ?? []).length).toBe(1);
    expect(onePageHtml).toContain("صفحة 1 من 1");
    expect(onePageHtml).toContain("طالب اختبار رقم 35 العتيبي");

    const html = buildMonthlyRegisterHtml(report, meta, { fitOnePage: false });
    expect((html.match(/class="sheet"/g) ?? []).length).toBe(pages.length);
    expect(html).toContain("صفحة 1 من " + pages.length);
    expect(html).toContain(`صفحة ${pages.length} من ${pages.length}`);
    expect(html).toContain("إعداد وكيل الشؤون التعليمية");
    expect(html).toContain("اعتماد مدير المدرسة");
    expect(html).toContain("غائب");

    const excel = monthlyRegisterExcelRows(report, meta);
    expect(excel[0]?.[0]).toContain("سجل غياب طلاب الصف الثالث الابتدائي");
    expect(excel).toHaveLength(35 + 5);
  });
});
