import { describe, expect, it } from "vitest";
import { buildClassAbsenceReport, absenceReportExportRows } from "./class-absence-report";

const classes = [
  { id: "c", name: "أ", grade_id: "g", grades: { name: "الثالث", level_number: 3 } },
];
const students = [
  { id: "s", full_name: "بدر", student_number: "1", class_id: "c" },
  { id: "z", full_name: "أحمد", student_number: "2", class_id: "c" },
];
const record = {
  student_id: "s",
  class_id: "c",
  attendance_date: "2026-11-11",
  status: "absent",
  absence_type: "full_day",
  is_cancelled: false,
  reason: "لم يقدم عذرًا",
};
const base = {
  students,
  classes,
  records: [record],
  observations: [],
  from: "2026-11-10",
  to: "2026-11-11",
  asOf: "2026-11-30",
};
describe("class absence report", () => {
  it("excludes future November days from missing recording counts on November 11", () => {
    const r = buildClassAbsenceReport({
      ...base,
      from: "2026-11-01",
      to: "2026-11-30",
      asOf: "2026-11-11",
      observations: ["01", "02", "03", "04", "05", "08", "09", "10"].map((day) => ({
        class_id: "c",
        attendance_date: `2026-11-${day}`,
      })),
    });
    expect(r.schoolDays).toBe(9);
    expect(r.unobservedClassDays).toBe(0);
    expect(r.rows.map((row) => row.unobservedDays)).toEqual([0, 0]);
  });
  it("treats confirmed no absence as completed recording for every student", () => {
    const r = buildClassAbsenceReport({
      ...base,
      records: [],
      observations: ["2026-11-10", "2026-11-11"].map((attendance_date) => ({
        class_id: "c",
        attendance_date,
      })),
    });
    expect(r.absenceDays).toBe(0);
    expect(r.rows.map((row) => [row.observedDays, row.unobservedDays])).toEqual([
      [2, 0],
      [2, 0],
    ]);
  });
  it("identifies only actual elapsed dates lacking either form of recording", () => {
    const r = buildClassAbsenceReport({ ...base, asOf: "2026-11-11", to: "2026-11-30" });
    expect(r.rows[0]?.unobservedDates).toEqual(["2026-11-10"]);
  });
  it("includes every student alphabetically with zero for students without absence", () => {
    const r = buildClassAbsenceReport(base);
    expect(r.rows.map((s) => [s.full_name, s.count])).toEqual([
      ["أحمد", 0],
      ["بدر", 1],
    ]);
    expect(r.absentStudents).toBe(1);
  });
  it("pairs each date with its own excuse and notes, newest first", () => {
    const r = buildClassAbsenceReport({
      ...base,
      records: [
        record,
        { ...record, attendance_date: "2026-11-10", status: "excused", reason: "موعد طبي" },
      ],
    });
    expect(r.rows[1]?.days.map((d) => [d.date, d.excused, d.notes])).toEqual([
      ["2026-11-11", false, ["لم يقدم عذرًا"]],
      ["2026-11-10", true, ["موعد طبي"]],
    ]);
    expect(
      absenceReportExportRows(r.rows)
        .slice(1)
        .map((r) => r.slice(4, 7)),
    ).toEqual([
      ["2026-11-11", "لا يوجد عذر", "لم يقدم عذرًا"],
      ["2026-11-10", "يوجد عذر", "موعد طبي"],
    ]);
  });
  it("counts distinct full days and excludes cancelled, present, period and out-of-range records", () => {
    const r = buildClassAbsenceReport({
      ...base,
      records: [
        record,
        record,
        { ...record, is_cancelled: true },
        { ...record, status: "present" },
        { ...record, absence_type: "period", attendance_date: "2026-11-10" },
        { ...record, attendance_date: "2026-11-09" },
      ],
    });
    expect(r.absenceDays).toBe(1);
  });
  it("does not equate unobserved days with confirmed zero absence", () => {
    const r = buildClassAbsenceReport(base);
    expect(r.rows[0]?.unobservedDays).toBe(1);
    expect(
      buildClassAbsenceReport({
        ...base,
        observations: [{ class_id: "c", attendance_date: "2026-11-10" }],
      }).rows[0]?.unobservedDays,
    ).toBe(0);
  });
  it("limits the report to the selected class and grade", () => {
    expect(buildClassAbsenceReport({ ...base, classId: "other" }).rows).toHaveLength(0);
    expect(buildClassAbsenceReport({ ...base, gradeId: "other" }).rows).toHaveLength(0);
  });
  it("excludes holidays and Friday/Saturday", () => {
    const r = buildClassAbsenceReport({
      ...base,
      from: "2026-11-11",
      to: "2026-11-14",
      holidays: ["2026-11-11"],
      records: [record, { ...record, attendance_date: "2026-11-13" }],
    });
    expect(r.schoolDays).toBe(1);
    expect(r.absenceDays).toBe(0);
  });
});
