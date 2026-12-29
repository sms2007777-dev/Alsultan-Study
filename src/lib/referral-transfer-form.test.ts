import { describe, expect, it } from "vitest";
import {
  buildTransferFormHtml,
  canUseTransferForm,
  matchCaseForViolation,
  mergeTransferValues,
  transferValuesFromCaseActions,
  transferValuesFromViolation,
  type TransferCaseAction,
  type TransferViolation,
} from "./referral-transfer-form";

const v: TransferViolation = {
  id: "v1",
  studentId: "s1",
  category: "العبث أثناء الحصة",
  description: "",
  degree: 1,
  occurredAt: "2026-10-19T05:00:00+00:00",
  period: 2,
  teacherName: "مسعود",
  subject: "العلوم",
};
const act = (
  actionType: string,
  roles: string[],
  name: string,
  at: string,
  notes = "",
): TransferCaseAction => ({
  actionType,
  actorRoles: roles,
  actorName: name,
  notes,
  guidanceAction: null,
  guardianContact: null,
  treatmentPlan: null,
  createdAt: at,
});

describe("referral transfer form", () => {
  it("lets the vice principal, counselor and management use the form, not teachers", () => {
    expect(canUseTransferForm(["vice_principal"])).toBe(true);
    expect(canUseTransferForm(["counselor"])).toBe(true);
    expect(canUseTransferForm(["principal"])).toBe(true);
    expect(canUseTransferForm(["teacher"])).toBe(false);
    expect(canUseTransferForm(["student"])).toBe(false);
  });
  it("reflects a recorded violation into the teacher part", () => {
    const out = transferValuesFromViolation({ name: "أحمد", grade: "سادس / ب" }, v);
    expect(out["studentName"]).toBe("أحمد");
    expect(out["grade"]).toBe("سادس / ب");
    expect(out["subject"]).toBe("العلوم");
    expect(out["period"]).toBe("الحصة الثانية");
    expect(out["teacherName"]).toBe("مسعود");
    expect(out["r_behavior"]).toBe(true);
    expect(out["r_lateness"]).toBeUndefined();
    expect(String(out["problem"])).toContain("العبث أثناء الحصة");
    expect(String(out["problem"])).toContain("الدرجة الأولى");
  });
  it("ticks lateness for a class lateness violation", () => {
    expect(
      transferValuesFromViolation({ name: "أ", grade: "" }, { ...v, category: "التأخر عن الحصة" })[
        "r_lateness"
      ],
    ).toBe(true);
  });
  it("splits referral actions between the vice principal and the counselor", () => {
    const out = transferValuesFromCaseActions([
      act("created", ["teacher"], "مسعود", "2026-10-19T06:00:00Z"),
      act("acknowledged", ["vice_principal"], "خالد", "2026-10-19T07:00:00Z", "تم استدعاء الطالب"),
      act("escalated_to_counselor", ["vice_principal"], "خالد", "2026-10-20T07:00:00Z"),
      act("follow_up", ["counselor"], "فهد", "2026-10-21T07:00:00Z", "جلسة إرشادية"),
    ]);
    expect(out["referredToCounselor"]).toBe(true);
    expect(out["agentName"]).toBe("خالد");
    expect(String(out["agentActions"]).split("\n")).toHaveLength(2);
    expect(String(out["agentActions"])).toContain("تم استدعاء الطالب");
    expect(out["counselorName"]).toBe("فهد");
    expect(String(out["counselorActions"])).toContain("جلسة إرشادية");
    expect(String(out["counselorActions"])).not.toContain("استدعاء");
  });
  it("leaves the staff parts empty when nobody acted", () => {
    const out = transferValuesFromCaseActions([
      act("created", ["teacher"], "مسعود", "2026-10-19T06:00:00Z"),
    ]);
    expect(out["agentActions"]).toBeUndefined();
    expect(out["referredToCounselor"]).toBeUndefined();
  });
  it("links the violation to its own referral", () => {
    const cases = [
      {
        id: "c1",
        student_id: "s1",
        case_type: "behavior_violation",
        occurred_at: "2026-10-19T05:00:00Z",
        title: "مخالفة سلوكية: الضرب",
      },
      {
        id: "c2",
        student_id: "s1",
        case_type: "behavior_violation",
        occurred_at: "2026-10-19T05:00:00Z",
        title: "مخالفة سلوكية: العبث أثناء الحصة",
      },
      {
        id: "c3",
        student_id: "s2",
        case_type: "behavior_violation",
        occurred_at: "2026-10-19T05:00:00Z",
        title: "مخالفة سلوكية: العبث أثناء الحصة",
      },
    ];
    expect(matchCaseForViolation(cases, v)?.id).toBe("c2");
    expect(matchCaseForViolation(cases, { ...v, occurredAt: "2026-10-20T05:00:00Z" })).toBeNull();
  });
  it("keeps manual edits over automatic values and escapes them in print", () => {
    const merged = mergeTransferValues(
      { problem: "آلي", studentName: "أحمد" },
      { problem: "<b>يدوي</b>" },
    );
    expect(merged["studentName"]).toBe("أحمد");
    const html = buildTransferFormHtml(
      { edara: "", school: "طارق بن زياد", logo: "x.png", year: "1447" },
      merged,
    );
    expect(html).toContain("&lt;b&gt;يدوي&lt;/b&gt;");
    expect(html).not.toContain("<b>يدوي</b>");
    expect(html).toContain("مدرسة طارق بن زياد");
  });
});
