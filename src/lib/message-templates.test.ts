import { describe, expect, it } from "vitest";
import {
  activeTemplates,
  canManageMessageTemplates,
  fillMessageTemplate,
  nextUnsentRecipient,
} from "./message-templates";

const ctx = {
  studentName: "محمد علي",
  gradeName: "الصف السادس",
  className: "سادس أ",
  schoolName: "مدرسة الأمل",
};

describe("guardian message templates", () => {
  it("fills only the student name, grade, class and school", () => {
    expect(
      fillMessageTemplate("ولي أمر الطالب / {الطالب}\n{الصف} — {الفصل}\nإدارة {المدرسة}", ctx),
    ).toBe("ولي أمر الطالب / محمد علي\nالصف السادس — سادس أ\nإدارة مدرسة الأمل");
    expect(fillMessageTemplate("غاب يوم {التاريخ}", ctx)).toBe("غاب يوم {التاريخ}");
  });
  it("lets only the general manager, principal and vice principal manage templates", () => {
    for (const role of ["main_admin", "principal", "vice_principal"])
      expect(canManageMessageTemplates([role])).toBe(true);
    for (const role of [
      "administrative_staff",
      "counselor",
      "teacher",
      "activity_leader",
      "student",
    ])
      expect(canManageMessageTemplates([role])).toBe(false);
    expect(canManageMessageTemplates(null)).toBe(false);
  });
  it("offers senders active templates only, in saved order", () => {
    const t = (id: string, sort_order: number, is_active: boolean) => ({
      id,
      title: id,
      category: "عام",
      body: "x",
      sort_order,
      is_active,
    });
    expect(
      activeTemplates([t("b", 20, true), t("off", 5, false), t("a", 10, true)]).map((x) => x.id),
    ).toEqual(["a", "b"]);
  });
  it("walks a class one guardian at a time, skipping students without a number or already opened", () => {
    const list = [
      { studentId: "a", phone: "" },
      { studentId: "b", phone: "9665" },
      { studentId: "c", phone: "9666" },
    ];
    expect(nextUnsentRecipient(list, new Set())?.studentId).toBe("b");
    expect(nextUnsentRecipient(list, new Set(["b"]))?.studentId).toBe("c");
    expect(nextUnsentRecipient(list, new Set(["b", "c"]))).toBeNull();
  });
});
