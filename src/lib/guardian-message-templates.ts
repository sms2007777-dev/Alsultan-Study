/** Ready-made guardian messages for dated absence, lateness and violation records (pure, shared by UI and tests). */
export type RecordKind = "absence" | "lateness" | "violation";
export type DatedRecord = {
  id: string;
  kind: RecordKind;
  studentId: string;
  date: string;
  detail: string;
};
export type StudentRecordGroup = {
  studentId: string;
  studentName: string;
  gradeName: string;
  className: string;
  records: DatedRecord[];
};
export type MessageTemplate = {
  id: string;
  kind: RecordKind | "summary";
  title: string;
  body: string;
};
export type MessageContext = {
  studentName: string;
  gradeName: string;
  className: string;
  schoolName: string;
  records: DatedRecord[];
};

export const RECORD_KIND_LABEL: Record<RecordKind, string> = {
  absence: "غياب",
  lateness: "تأخر",
  violation: "مخالفة",
};
const PERIOD_AR = [
  "الأولى",
  "الثانية",
  "الثالثة",
  "الرابعة",
  "الخامسة",
  "السادسة",
  "السابعة",
  "الثامنة",
];
const DEGREE_AR = ["الأولى", "الثانية", "الثالثة", "الرابعة", "الخامسة"];
const WEEKDAY_AR = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

export const periodLabel = (n: number | null | undefined) =>
  n ? `الحصة ${PERIOD_AR[n - 1] ?? n}` : "";

/** YYYY-MM-DD → «الثلاثاء 01/12/2026م» without timezone conversion. */
export function arabicDay(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso;
  const weekday = WEEKDAY_AR[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] ?? "";
  return `${weekday} ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}م`;
}

export function absenceDetail(r: {
  status: string;
  absence_type: string | null;
  period_number: number | null;
  reason: string | null;
}) {
  const base =
    r.absence_type === "period" ? `غياب ${periodLabel(r.period_number) || "حصة"}` : "غياب يوم كامل";
  return `${base}${r.status === "excused" ? " (بعذر)" : ""}${r.reason?.trim() ? ` — ${r.reason.trim()}` : ""}`;
}
export function latenessDetail(r: {
  late_type: string | null;
  minutes_late: number;
  period_number: number | null;
  excused: boolean;
}) {
  const base =
    r.late_type === "class" ? `تأخر عن ${periodLabel(r.period_number) || "الحصة"}` : "تأخر صباحي";
  return `${base}${r.minutes_late ? ` ${r.minutes_late} دقيقة` : ""}${r.excused ? " (بعذر)" : ""}`;
}
export function violationDetail(r: {
  category: string;
  description: string;
  violation_degree: number | null;
}) {
  const name = (r.category || r.description || "مخالفة سلوكية").trim();
  return `${name}${r.violation_degree ? ` (الدرجة ${DEGREE_AR[r.violation_degree - 1] ?? r.violation_degree})` : ""}`;
}

const GRADE_WORDS = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس"];
const gradeRank = (name: string) => {
  const i = GRADE_WORDS.findIndex((w) => name.includes(w));
  return i < 0 ? 99 : i;
};

/** Groups records per student; students sorted by grade, class then Arabic name, records oldest first. */
export function groupRecordsByStudent(
  records: DatedRecord[],
  students: Map<string, { name: string; grade: string; className: string }>,
): StudentRecordGroup[] {
  const groups = new Map<string, StudentRecordGroup>();
  const seen = new Set<string>();
  for (const r of records) {
    const key = `${r.kind}:${r.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const s = students.get(r.studentId);
    if (!s) continue;
    const g = groups.get(r.studentId) ?? {
      studentId: r.studentId,
      studentName: s.name,
      gradeName: s.grade,
      className: s.className,
      records: [],
    };
    g.records.push(r);
    groups.set(r.studentId, g);
  }
  const list = [...groups.values()];
  for (const g of list)
    g.records.sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind));
  return list.sort(
    (a, b) =>
      gradeRank(a.gradeName) - gradeRank(b.gradeName) ||
      a.className.localeCompare(b.className, "ar") ||
      a.studentName.localeCompare(b.studentName, "ar"),
  );
}

const OPEN =
  "السلام عليكم ورحمة الله وبركاته\nالمكرم ولي أمر الطالب/ {الطالب} المحترم\n{الصف} – فصل {الفصل}";
const CLOSE = "شاكرين لكم تعاونكم وحرصكم،\nإدارة {المدرسة}";

export const GUARDIAN_TEMPLATES: MessageTemplate[] = [
  {
    id: "absence-notice",
    kind: "absence",
    title: "إشعار غياب",
    body: `${OPEN}\n\nنحيطكم علمًا بغياب ابنكم عن المدرسة في: {التواريخ}.\n{التفاصيل}\n\nنأمل حثّه على الانتظام في الحضور؛ فالمواظبة أساس تفوقه الدراسي.\n${CLOSE}`,
  },
  {
    id: "absence-excuse",
    kind: "absence",
    title: "طلب عذر الغياب",
    body: `${OPEN}\n\nسُجّل على ابنكم غياب في: {التواريخ}.\n{التفاصيل}\n\nنأمل تزويد المدرسة بعذر الغياب (تقرير طبي أو خطاب) في أقرب وقت ليُحدّث سجله.\n${CLOSE}`,
  },
  {
    id: "absence-repeated",
    kind: "absence",
    title: "تنبيه تكرار الغياب",
    body: `${OPEN}\n\nنود إشعاركم بتكرر غياب ابنكم ({العدد}) مرات في: {التواريخ}.\n{التفاصيل}\n\nتكرار الغياب يؤثر على تحصيله ومواظبته، ونأمل التواصل مع المدرسة أو زيارتها لمناقشة الأسباب ووضع خطة للمتابعة.\n${CLOSE}`,
  },
  {
    id: "lateness-notice",
    kind: "lateness",
    title: "إشعار تأخر",
    body: `${OPEN}\n\nنحيطكم علمًا بتأخر ابنكم في: {التواريخ}.\n{التفاصيل}\n\nنأمل الحرص على حضوره قبل بدء الطابور الصباحي حفاظًا على انضباطه وعدم فوات شيء من دروسه.\n${CLOSE}`,
  },
  {
    id: "lateness-repeated",
    kind: "lateness",
    title: "تنبيه تكرار التأخر",
    body: `${OPEN}\n\nتكرر تأخر ابنكم ({العدد}) مرات في: {التواريخ}.\n{التفاصيل}\n\nالتأخر المتكرر يؤثر على درجة المواظبة، ونأمل متابعته وتنظيم وقت نومه واستيقاظه، والتواصل معنا عند وجود ظرف خاص.\n${CLOSE}`,
  },
  {
    id: "violation-notice",
    kind: "violation",
    title: "إشعار مخالفة سلوكية",
    body: `${OPEN}\n\nنحيطكم علمًا بأنه سُجّل على ابنكم ما يلي في: {التواريخ}.\n{التفاصيل}\n\nنثق في دوركم التربوي، ونأمل توجيهه بالالتزام بقواعد السلوك والمواظبة، والمدرسة شريك معكم في متابعته وتعزيز سلوكه الإيجابي.\n${CLOSE}`,
  },
  {
    id: "violation-meeting",
    kind: "violation",
    title: "دعوة لزيارة المدرسة",
    body: `${OPEN}\n\nسُجّل على ابنكم ({العدد}) مخالفة سلوكية في: {التواريخ}.\n{التفاصيل}\n\nنأمل التكرم بزيارة المدرسة ومقابلة الموجه الطلابي أو وكيل المدرسة لمناقشة وضع ابنكم والتعاون في تعديل سلوكه.\n${CLOSE}`,
  },
  {
    id: "summary",
    kind: "summary",
    title: "ملخص المتابعة",
    body: `${OPEN}\n\nنضع بين أيديكم ملخص ما سُجّل على ابنكم في: {التواريخ}.\n{التفاصيل}\n\nنأمل متابعته ومناقشته في ذلك، والمدرسة ترحب بتواصلكم في أي وقت.\n${CLOSE}`,
  },
];

export function templatesFor(kinds: RecordKind[]) {
  const set = new Set(kinds);
  const list = GUARDIAN_TEMPLATES.filter((t) =>
    t.kind === "summary" ? set.size > 1 : set.has(t.kind),
  );
  return [...list.filter((t) => t.kind === "summary"), ...list.filter((t) => t.kind !== "summary")];
}

/** A type-specific template only mentions records of its own type; the summary mentions all selected records. */
export function recordsForTemplate(template: MessageTemplate, records: DatedRecord[]) {
  return template.kind === "summary" ? records : records.filter((r) => r.kind === template.kind);
}

/** Fills placeholders with the platform's student name, grade, class, school and the selected records. */
export function fillTemplate(body: string, ctx: MessageContext) {
  const records = [...ctx.records].sort((a, b) => a.date.localeCompare(b.date));
  const dates = [...new Set(records.map((r) => r.date))].map(arabicDay).join("، ");
  const multipleKinds = new Set(records.map((r) => r.kind)).size > 1;
  const details = records
    .map(
      (r) =>
        `• ${arabicDay(r.date)}: ${multipleKinds && r.kind !== "absence" && r.kind !== "lateness" ? `${RECORD_KIND_LABEL[r.kind]} — ` : ""}${r.detail}`,
    )
    .join("\n");
  const values: Record<string, string> = {
    "{الطالب}": ctx.studentName.trim(),
    "{الصف}": ctx.gradeName.trim() || "—",
    "{الفصل}": ctx.className.trim() || "—",
    "{المدرسة}": ctx.schoolName.trim() || "المدرسة",
    "{التواريخ}": dates || "—",
    "{التفاصيل}": details,
    "{العدد}": String(records.length),
  };
  return body.replace(
    /\{(الطالب|الصف|الفصل|المدرسة|التواريخ|التفاصيل|العدد)\}/g,
    (m) => values[m] ?? m,
  );
}
