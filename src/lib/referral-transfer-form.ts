import {
  formatArabicWeekday,
  formatHijriDateFromIso,
  formatViolationDegree,
} from "@/lib/behavior-forms";

/** «تحويل طالب لوكيل شؤون الطلاب» — رمز النموذج (و.ط.ع.ن - ٠٤ - ٠٣). */
export const TRANSFER_FORM_ID = "transfer";
export const TRANSFER_FORM_TITLE = "تحويل طالب لوكيل شؤون الطلاب";
export const TRANSFER_FORM_CODE = "( و.ط.ع.ن - ٠٤ - ٠٣ )";

export const TRANSFER_REASONS = [
  { key: "r_homework", label: "عدم أداء الواجب" },
  { key: "r_behavior", label: "سلوكية" },
  { key: "r_lateness", label: "تأخر عن الحصة" },
  { key: "r_weak", label: "ضعف دراسي" },
  { key: "r_other", label: "أخرى ( تذكر )" },
] as const;

export const TRANSFER_NOTES = [
  "يتم إخطار وكيل شؤون الطلاب حسب هذا النموذج بعد انتهاء الحصة الدراسية.",
  "يقوم وكيل شؤون الطلاب باستدعاء الطالب في وقت لا يؤثر عليه دراسياً.",
  "يتم تحويل الطالب إلى الموجه الطلابي في حالة تكرار السلوك أو الضعف الدراسي.",
  "يقوم الموجه الطلابي بإخطار المعلم بما تم حيال الطالب.",
  "يحفظ هذا النموذج لدى وكيل شؤون الطلاب ونسخة لدى الموجه الطلابي.",
];

export type TransferFormValues = Record<string, string | boolean>;

/** Text fields of the form, in screen order. Reasons and the counselor checkbox are booleans. */
export const TRANSFER_TEXT_KEYS = [
  "studentName",
  "subject",
  "grade",
  "period",
  "otherReason",
  "problem",
  "teacherName",
  "teacherDate",
  "agentActions",
  "agentName",
  "agentDate",
  "counselorActions",
  "counselorName",
  "counselorDate",
] as const;

export type TransferViolation = {
  id: string;
  studentId: string;
  category: string;
  description: string;
  degree: number | null;
  occurredAt: string;
  period: number | null;
  teacherName: string;
  subject: string;
};

export type TransferCaseAction = {
  actionType: string;
  actorName: string;
  actorRoles: string[];
  notes: string | null;
  guidanceAction: string | null;
  guardianContact: string | null;
  treatmentPlan: string | null;
  createdAt: string;
};

const MANAGE_ROLES = ["main_admin", "principal", "vice_principal", "counselor"];
/** Vice principal (student affairs), counselor and school management open, fill and print the transfer form. */
export function canUseTransferForm(roles: readonly string[]): boolean {
  return roles.some((r) => MANAGE_ROLES.includes(r));
}

const ORDINALS = [
  "الأولى",
  "الثانية",
  "الثالثة",
  "الرابعة",
  "الخامسة",
  "السادسة",
  "السابعة",
  "الثامنة",
];
export function periodLabel(period: number | null): string {
  if (!period) return "";
  return `الحصة ${ORDINALS[period - 1] ?? period}`;
}

/** Which printed reason box a recorded violation ticks. */
export function reasonKeyForViolation(
  category: string,
): "r_homework" | "r_behavior" | "r_lateness" {
  if (category.includes("تأخر") || category.includes("التأخر")) return "r_lateness";
  if (category.includes("واجب")) return "r_homework";
  return "r_behavior";
}

export function transferValuesFromViolation(
  student: { name: string; grade: string },
  v: TransferViolation | null,
): TransferFormValues {
  const base: TransferFormValues = { studentName: student.name, grade: student.grade };
  if (!v) return base;
  const degree = formatViolationDegree(v.degree);
  const text =
    v.description && v.description !== v.category ? `${v.category} — ${v.description}` : v.category;
  const day = formatArabicWeekday(v.occurredAt);
  const date = formatHijriDateFromIso(v.occurredAt);
  const when = [day, date].filter(Boolean).join(" ");
  const problem = [
    `${text}${degree ? ` (مخالفة سلوكية من الدرجة ${degree})` : ""}`,
    when ? `تاريخ الواقعة: ${when}${v.period ? ` — ${periodLabel(v.period)}` : ""}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  return {
    ...base,
    subject: v.subject,
    period: periodLabel(v.period),
    [reasonKeyForViolation(v.category)]: true,
    problem,
    teacherName: v.teacherName,
    teacherDate: date,
  };
}

export const CASE_ACTION_LABELS: Record<string, string> = {
  created: "تسجيل وإرسال الإحالة",
  acknowledged: "تأكيد الاستلام",
  returned_for_completion: "إعادة لاستكمال البيانات",
  resubmitted: "استكمال وإعادة إرسال",
  escalated_to_counselor: "تصعيد للموجه الطلابي",
  follow_up: "متابعة الحالة",
  awaiting_guardian: "التواصل مع ولي الأمر",
  returned_to_vice_principal: "إعادة لوكيل شؤون الطلاب",
  resolved: "تسجيل الإجراء النهائي",
  closed: "اعتماد وإغلاق الحالة",
};
export function caseActionLabel(action: string): string {
  return CASE_ACTION_LABELS[action] ?? action;
}

function actionLine(a: TransferCaseAction, withCounselorDetails: boolean): string {
  const parts = [`${caseActionLabel(a.actionType)}${a.notes?.trim() ? `: ${a.notes.trim()}` : ""}`];
  if (withCounselorDetails) {
    if (a.guidanceAction?.trim()) parts.push(`الإجراء الإرشادي: ${a.guidanceAction.trim()}`);
    if (a.guardianContact?.trim()) parts.push(`التواصل مع ولي الأمر: ${a.guardianContact.trim()}`);
    if (a.treatmentPlan?.trim()) parts.push(`الخطة العلاجية: ${a.treatmentPlan.trim()}`);
  }
  return parts.join(" — ");
}

/** The vice-principal and counselor sections, taken from what each actually recorded on the linked referral. */
export function transferValuesFromCaseActions(actions: TransferCaseAction[]): TransferFormValues {
  const sorted = [...actions].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const skip = new Set(["created", "resubmitted"]);
  const agent = sorted.filter(
    (a) =>
      !skip.has(a.actionType) &&
      a.actorRoles.includes("vice_principal") &&
      !a.actorRoles.includes("counselor"),
  );
  const counselor = sorted.filter(
    (a) => !skip.has(a.actionType) && a.actorRoles.includes("counselor"),
  );
  const out: TransferFormValues = {};
  if (sorted.some((a) => a.actionType === "escalated_to_counselor"))
    out["referredToCounselor"] = true;
  const lastAgent = agent.at(-1);
  if (lastAgent) {
    out["agentActions"] = agent.map((a) => actionLine(a, false)).join("\n");
    out["agentName"] = lastAgent.actorName;
    out["agentDate"] = formatHijriDateFromIso(lastAgent.createdAt);
  }
  const lastCounselor = counselor.at(-1);
  if (lastCounselor) {
    out["counselorActions"] = counselor.map((a) => actionLine(a, true)).join("\n");
    out["counselorName"] = lastCounselor.actorName;
    out["counselorDate"] = formatHijriDateFromIso(lastCounselor.createdAt);
  }
  return out;
}

/** Finds the referral the violation created: same student and moment, preferring the one titled with its category. */
export function matchCaseForViolation<
  T extends {
    id: string;
    student_id: string;
    case_type: string;
    occurred_at: string;
    title: string;
  },
>(cases: readonly T[], v: TransferViolation): T | null {
  const at = new Date(v.occurredAt).getTime();
  const same = cases.filter(
    (c) =>
      c.student_id === v.studentId &&
      ["behavior_violation", "other"].includes(c.case_type) &&
      new Date(c.occurred_at).getTime() === at,
  );
  return same.find((c) => c.title.includes(v.category)) ?? same[0] ?? null;
}

/** Manual edits win over automatic values; untouched fields keep following the records. */
export function mergeTransferValues(
  auto: TransferFormValues,
  manual: TransferFormValues,
): TransferFormValues {
  return { ...auto, ...manual };
}

const esc = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c,
  );
const str = (values: TransferFormValues, key: string) =>
  typeof values[key] === "string" ? (values[key] as string) : "";

export type TransferPrintSchool = { edara: string; school: string; logo: string; year: string };

function lines(text: string, count: number): string {
  const rows = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const filled = Math.max(count, rows.length);
  return Array.from(
    { length: filled },
    (_, i) => `<div class="ln">${esc(rows[i] ?? "") || "&nbsp;"}</div>`,
  ).join("");
}

function hijriSlot(value: string, year: string): string {
  return value ? esc(value) : `&nbsp;&nbsp;&nbsp;/&nbsp;&nbsp;&nbsp;&nbsp;/ ${esc(year)}هـ`;
}

/** One A4 sheet, laid out like the official paper form; empty fields stay as dotted lines for handwriting. */
export function buildTransferFormHtml(
  school: TransferPrintSchool,
  values: TransferFormValues,
): string {
  const year = school.year.replace(/هـ$/u, "").trim();
  const box = (on: boolean) => `<span class="cb${on ? " on" : ""}">${on ? "✓" : ""}</span>`;
  const reason = (key: string, label: string) =>
    `<span class="op">${box(values[key] === true)}<span>${esc(label)}</span></span>`;
  const schoolName = school.school.trim();
  return `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>${esc(TRANSFER_FORM_TITLE)}${str(values, "studentName") ? ` - ${esc(str(values, "studentName"))}` : ""}</title><style>
*{box-sizing:border-box}
:root{--hd:#061d32;--bl:#1e407c;--gr:#149b97;--ink:#192b3f;--green:#0e7c74}
body{margin:0;background:#fff;color:var(--ink);font-family:Tahoma,Arial,sans-serif;font-size:13px;line-height:1.6}
.sheet{width:794px;height:1123px;margin:0 auto;background:#fff;overflow:hidden;display:flex;flex-direction:column}
.hd{background:var(--hd);color:#fff;border-radius:0 0 34px 34px;padding:16px 24px 34px;border-top:7px solid transparent;background-image:linear-gradient(var(--hd),var(--hd)),linear-gradient(90deg,var(--bl),var(--gr));background-origin:border-box;background-clip:padding-box,border-box}
.hd-in{display:flex;align-items:center;justify-content:center;gap:18px}
.hd-txt{font-weight:700;font-size:15px;line-height:1.45;max-width:260px}
.hd-sep{width:2px;height:56px;background:var(--gr)}
.hd img{max-height:56px;max-width:150px;object-fit:contain;filter:brightness(0) invert(1)}
.pill{width:fit-content;min-width:360px;margin:-22px auto 0;position:relative;background:var(--hd);color:#fff;border:1.5px solid var(--gr);border-radius:0 0 12px 12px;padding:6px 28px;font-size:17px;text-align:center}
.body{flex:1;padding:12px 44px 10px;display:flex;flex-direction:column;gap:9px}
.meta{display:flex;justify-content:space-between;font-weight:700;font-size:12.5px}
.ttl{text-align:center;font-size:22px;color:var(--green);margin:4px 0 2px}
table{border-collapse:collapse;width:100%}
td{border:1px solid var(--ink);padding:4px 8px;height:30px;vertical-align:middle}
td.l{font-weight:700;width:15%;white-space:nowrap}
td.v{width:35%}
h3{margin:2px 0 0;font-size:14px;font-weight:700}
h3::before{content:"●";margin-left:8px;font-size:10px;vertical-align:middle}
.ops{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px 18px;padding:2px 22px}
.op{display:inline-flex;align-items:center;gap:6px}
.op.wide{grid-column:span 2}
.cb{display:inline-grid;place-items:center;width:17px;height:17px;border:2px solid var(--ink);font-size:12px;font-weight:700;flex:none}
.cb.on{background:var(--bl);border-color:var(--bl);color:#fff}
.dots{flex:1;border-bottom:1.5px dotted var(--ink);min-height:20px;padding:0 6px}
.ln{border-bottom:1.5px dotted var(--ink);min-height:24px;padding:2px 6px;margin:0 22px 0 0}
.sig{display:grid;grid-template-columns:1.3fr 1fr 1fr;gap:16px;padding:4px 22px 0;font-weight:700}
.sig>div{display:flex;align-items:flex-end;gap:6px;min-width:0}
.sig .dots{font-weight:400}
.chkline{display:flex;align-items:center;gap:8px;padding:2px 22px}
.notes{font-size:12px;margin-top:auto}
.notes ol{margin:2px 0 0;padding-inline-start:30px}
.ft{border-radius:22px 22px 0 0;background:linear-gradient(90deg,var(--bl),var(--gr));color:#fff;text-align:center;padding:9px 12px;font-size:13px;font-weight:700}
@page{size:A4;margin:0}
@media print{html,body{margin:0;width:210mm}.sheet{width:210mm;height:297mm}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
</style></head><body>
<article class="sheet">
  <header class="hd"><div class="hd-in"><div class="hd-txt">المملكة العربية السعودية<br>وزارة التعليم<br>${esc(school.edara || "الإدارة العامة للتعليم بالمنطقة الشرقية")}<br><b>${esc(schoolName || "ابتدائية طارق بن زياد")}</b></div><div class="hd-sep"></div><img src="${esc(school.logo)}" alt="شعار وزارة التعليم" /></div></header>
  ${schoolName ? `<div class="pill">${esc(schoolName)}</div>` : ""}
  <div class="body">
    <div class="meta"><span>اسم النموذج : ${esc(TRANSFER_FORM_TITLE)}</span><span>رمز النموذج : ${esc(TRANSFER_FORM_CODE)}</span></div>
    <div class="ttl">${esc(TRANSFER_FORM_TITLE)}</div>
    <table><tbody>
      <tr><td class="l">اسم الطالب</td><td class="v">${esc(str(values, "studentName"))}</td><td class="l">المادة</td><td class="v">${esc(str(values, "subject"))}</td></tr>
      <tr><td class="l">الصف</td><td class="v">${esc(str(values, "grade"))}</td><td class="l">الحصة</td><td class="v">${esc(str(values, "period"))}</td></tr>
    </tbody></table>
    <h3>سبب التحويل :</h3>
    <div class="ops">
      ${TRANSFER_REASONS.slice(0, 4)
        .map((r) => reason(r.key, r.label))
        .join("")}
      <span class="op wide">${box(values["r_other"] === true)}<span>أخرى ( تذكر )</span><span class="dots">${esc(str(values, "otherReason"))}</span></span>
    </div>
    <h3>إيضاح المشكلة :</h3>
    ${lines(str(values, "problem"), 3)}
    <div class="sig"><div>اسم المعلم /<span class="dots">${esc(str(values, "teacherName"))}</span></div><div>التوقيع /<span class="dots"></span></div><div>التاريخ :<span class="dots">${hijriSlot(str(values, "teacherDate"), year)}</span></div></div>
    <h3>ما تم حيال الطالب : ( خاص بوكيل المدرسة ) :</h3>
    ${lines(str(values, "agentActions"), 3)}
    <div class="chkline">${box(values["referredToCounselor"] === true)}<span>تمت إحالته إلى الموجه الطلابي.</span></div>
    <div class="sig"><div>وكيل المدرسة /<span class="dots">${esc(str(values, "agentName"))}</span></div><div>التوقيع /<span class="dots"></span></div><div>التاريخ /<span class="dots">${hijriSlot(str(values, "agentDate"), year)}</span></div></div>
    <h3>ما تم حيال الطالب : ( خاص بالموجه الطلابي ) :</h3>
    ${lines(str(values, "counselorActions"), 3)}
    <div class="sig"><div>الموجه الطلابي /<span class="dots">${esc(str(values, "counselorName"))}</span></div><div>التوقيع /<span class="dots"></span></div><div>التاريخ /<span class="dots">${hijriSlot(str(values, "counselorDate"), year)}</span></div></div>
    <div class="notes"><h3>ملاحظات :</h3><ol>${TRANSFER_NOTES.map((n) => `<li>${esc(n)}</li>`).join("")}</ol></div>
  </div>
  <footer class="ft">نماذج وكيل شؤون الطلاب للعام الدراسي ${esc(year)}هـ</footer>
</article>
</body></html>`;
}
