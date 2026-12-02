import { describe, expect, it } from "vitest";
import { fillTemplate, groupRecordsByStudent, templatesFor, GUARDIAN_TEMPLATES, type DatedRecord } from "./guardian-message-templates";

const students = new Map([["s1", { name: "خالد محمد", grade: "الصف السادس", className: "سادس أ" }]]);
const rec = (id: string, kind: DatedRecord["kind"], date: string, detail: string): DatedRecord => ({ id, kind, studentId: "s1", date, detail });

describe("guardian message templates", () => {
  it("fills the student's name, grade and class from platform data", () => {
    const text = fillTemplate(GUARDIAN_TEMPLATES[0]!.body, { studentName: "خالد محمد", gradeName: "الصف السادس", className: "سادس أ", schoolName: "ابتدائية طارق بن زياد", records: [rec("a", "absence", "2026-12-01", "غياب يوم كامل")] });
    expect(text).toContain("ولي أمر الطالب/ خالد محمد");
    expect(text).toContain("الصف السادس – فصل سادس أ");
    expect(text).toContain("الثلاثاء 01/12/2026م");
    expect(text).toContain("إدارة ابتدائية طارق بن زياد");
    expect(text).not.toMatch(/\{[^}]+\}/);
  });
  it("lists only the selected records and counts them", () => {
    const records = [rec("a", "lateness", "2026-11-30", "تأخر صباحي 10 دقيقة"), rec("b", "lateness", "2026-12-01", "تأخر صباحي 5 دقيقة")];
    const text = fillTemplate(GUARDIAN_TEMPLATES.find((t) => t.id === "lateness-repeated")!.body, { studentName: "خالد", gradeName: "", className: "", schoolName: "", records });
    expect(text).toContain("(2) مرات");
    expect(text.match(/^• /gm)?.length).toBe(2);
  });
  it("groups a student's records once each, oldest first", () => {
    const groups = groupRecordsByStudent([rec("b", "absence", "2026-12-01", "x"), rec("a", "absence", "2026-11-30", "y"), rec("a", "absence", "2026-11-30", "y")], students);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.records.map((r) => r.id)).toEqual(["a", "b"]);
  });
  it("offers templates matching the record types, plus a summary for mixed types", () => {
    expect(templatesFor(["absence"]).every((t) => t.kind === "absence")).toBe(true);
    expect(templatesFor(["absence", "violation"]).some((t) => t.kind === "summary")).toBe(true);
  });
});
