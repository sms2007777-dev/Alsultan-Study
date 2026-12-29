export const STANDARD_PHASES = {
  diagnostic: "القياس التشخيصي",
  progress: "قياس التقدم",
  impact: "قياس الأثر",
  cumulative: "اختبار تجميعي",
} as const;
export type StandardPhase = keyof typeof STANDARD_PHASES;
export const PARTICIPATION_STATUSES = {
  pending: "لم يُرصد",
  tested: "اختبر",
  absent: "غائب",
  makeup: "استكمل الاختبار",
} as const;
export const CHECK_STATUSES = {
  pending: "لم يبدأ",
  doing: "جارٍ",
  done: "مكتمل",
  na: "لا ينطبق",
} as const;
export const ISSUE_STATUSES = {
  open: "مفتوحة",
  doing: "قيد المعالجة",
  resolved: "تمت المعالجة",
} as const;
export const PLAN_STATUSES = { planned: "مخططة", doing: "قيد التنفيذ", done: "منفذة" } as const;
export const CHECKLIST_DEFAULTS = [
  { category: "preparation", title: "اعتماد الفصول والطلاب المستهدفين وجدول الاختبار" },
  { category: "preparation", title: "التحقق من حسابات دخول جميع الطلاب" },
  { category: "preparation", title: "فحص جاهزية الأجهزة والاتصال بالإنترنت" },
  { category: "preparation", title: "إبلاغ الطلاب وأولياء الأمور بالموعد والمدة" },
  { category: "preparation", title: "تدريب الطلاب على أداة الاختبار الرقمي" },
  { category: "preparation", title: "تكليف مسؤول الدخول والدعم التقني" },
  { category: "preparation", title: "تهيئة مكان الاختبار والتسهيلات للطلاب المحتاجين" },
  { category: "execution", title: "التحقق من الدخول الصحيح وبدء الاختبار" },
  { category: "execution", title: "متابعة مشاركة جميع الطلاب وتوثيق الغياب" },
  { category: "execution", title: "توثيق المشكلات التقنية والإجراءات المتخذة" },
  { category: "execution", title: "التحقق من اكتمال الاختبارات وإرسال الإجابات" },
  { category: "execution", title: "متابعة استكمال اختبارات الغائبين" },
  { category: "execution", title: "مراجعة النتائج واعتماد خطة المعالجة والتوصيات" },
] as const;
export type StandardParticipation = {
  stage_id: string;
  student_id: string;
  class_id: string;
  status: string;
};
export type StandardScore = {
  stage_id: string;
  student_id: string;
  class_id: string;
  subject_id: string;
  domain: string;
  score: number;
  max_score: number;
};
export type StandardStage = { id: string; phase: string; round_number: number; sequence: number };
export const round = (v: number) => Math.round(v * 10) / 10;
export const ratio = (n: number, d: number) => (d > 0 ? round((100 * n) / d) : null);
export const pct = (v: number | null) => (v === null ? "—" : `${round(v)}٪`);
export function participationMetrics(
  studentIds: readonly string[],
  rows: readonly StandardParticipation[],
) {
  const unique = new Set(studentIds);
  const byStudent = new Map(
    rows.filter((r) => unique.has(r.student_id)).map((r) => [r.student_id, r]),
  );
  let tested = 0,
    absent = 0,
    makeup = 0,
    pending = 0;
  for (const id of unique) {
    const s = byStudent.get(id)?.status ?? "pending";
    if (s === "tested") tested++;
    else if (s === "absent") absent++;
    else if (s === "makeup") makeup++;
    else pending++;
  }
  // Nothing observed yet means "not recorded", never 0% participation.
  const observed = unique.size - pending > 0;
  return {
    targeted: unique.size,
    tested: tested + makeup,
    absent,
    makeup,
    initialAbsent: absent + makeup,
    pending,
    participationPct: observed ? ratio(tested + makeup, unique.size) : null,
    absencePct: observed ? ratio(absent, unique.size) : null,
    initialAbsencePct: observed ? ratio(absent + makeup, unique.size) : null,
    coveragePct: ratio(unique.size - pending, unique.size),
  };
}
export function checklistMetrics(rows: readonly { status: string }[]) {
  const applicable = rows.filter((r) => r.status !== "na");
  const done = applicable.filter((r) => r.status === "done").length;
  return {
    total: applicable.length,
    done,
    excluded: rows.length - applicable.length,
    pct: ratio(done, applicable.length),
  };
}
/** One normalized value per student/subject. A reported total takes priority over domain rows, never double-counted. */
export function scoreCells(rows: readonly StandardScore[], subjectId = "", domain?: string) {
  const scoped = rows.filter(
    (r) =>
      (!subjectId || r.subject_id === subjectId) &&
      (domain === undefined || r.domain === domain) &&
      r.max_score > 0,
  );
  const groups = new Map<string, StandardScore[]>();
  for (const r of scoped) {
    const key = `${r.student_id}|${r.subject_id}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.entries()].map(([key, items]) => {
    const overall = domain === undefined ? items.find((r) => r.domain === "") : undefined;
    const selected = overall ? [overall] : items;
    return {
      key,
      studentId: items[0]?.student_id ?? "",
      subjectId: items[0]?.subject_id ?? "",
      classId: items[0]?.class_id ?? "",
      value: round(
        selected.reduce((a, r) => a + (100 * r.score) / r.max_score, 0) / selected.length,
      ),
    };
  });
}
export function scoreSummary(
  rows: readonly StandardScore[],
  mastery = 80,
  subjectId = "",
  domain?: string,
) {
  const cells = scoreCells(rows, subjectId, domain);
  const avg = cells.length ? round(cells.reduce((a, r) => a + r.value, 0) / cells.length) : null;
  const mastered = cells.filter((r) => r.value >= mastery).length;
  return {
    count: cells.length,
    students: new Set(cells.map((r) => r.studentId)).size,
    avg,
    mastered,
    needsSupport: cells.length - mastered,
    masteryPct: ratio(mastered, cells.length),
    gap: avg === null ? null : round(Math.max(0, mastery - avg)),
  };
}
/** Compare the same students and subject only; missing stages and missing results are never zeros. */
export function compareStages(
  before: readonly StandardScore[],
  after: readonly StandardScore[],
  subjectId = "",
  domain?: string,
) {
  const b = new Map(scoreCells(before, subjectId, domain).map((r) => [r.key, r]));
  const a = scoreCells(after, subjectId, domain);
  const pairs = a.flatMap((r) => {
    const p = b.get(r.key);
    return p
      ? [
          {
            studentId: r.studentId,
            subjectId: r.subjectId,
            before: p.value,
            after: r.value,
            delta: round(r.value - p.value),
          },
        ]
      : [];
  });
  const count = pairs.length;
  const beforeAvg = count ? round(pairs.reduce((s, p) => s + p.before, 0) / count) : null;
  const afterAvg = count ? round(pairs.reduce((s, p) => s + p.after, 0) / count) : null;
  return {
    pairs,
    count,
    students: new Set(pairs.map((p) => p.studentId)).size,
    before: beforeAvg,
    after: afterAvg,
    delta: beforeAvg === null || afterAvg === null ? null : round(afterAvg - beforeAvg),
  };
}
export function primaryStages<T extends StandardStage>(
  stages: readonly T[],
  roundNumber: number,
): (T | null)[] {
  return (["diagnostic", "progress", "impact"] as const).map(
    (phase) =>
      [...stages]
        .filter((s) => s.round_number === roundNumber && s.phase === phase)
        .sort((a, b) => a.sequence - b.sequence)[0] ?? null,
  );
}
export function normalizeNumber(value: unknown) {
  return Number(
    String(value ?? "")
      .trim()
      .replace(/[٠-٩]/g, (x) => String("٠١٢٣٤٥٦٧٨٩".indexOf(x)))
      .replace(/[۰-۹]/g, (x) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(x)))
      .replace(/[٫,]/g, "."),
  );
}
export type ImportStudent = { id: string; full_name: string; student_number: string };
/** Header: student number, subject, domain (blank=total), score, maximum. Validate everything before writing. */
export function parseStandardResults(
  grid: unknown[][],
  students: readonly ImportStudent[],
  subjects: readonly { id: string; name: string }[],
) {
  const errors: string[] = [];
  const entries: {
    studentId: string;
    subjectId: string;
    domain: string;
    score: number;
    maxScore: number;
  }[] = [];
  const byNumber = new Map(students.map((s) => [s.student_number, s]));
  const seen = new Set<string>();
  for (const [i, row] of grid.slice(1).entries()) {
    if (!row.some((x) => String(x ?? "").trim())) continue;
    const number = String(row[0] ?? "")
      .trim()
      .replace(/[٠-٩]/g, (x) => String("٠١٢٣٤٥٦٧٨٩".indexOf(x)));
    const student = byNumber.get(number);
    const subject = subjects.find(
      (s) => s.id === String(row[1] ?? "").trim() || s.name === String(row[1] ?? "").trim(),
    );
    const domain = String(row[2] ?? "").trim();
    const score = normalizeNumber(row[3]),
      maxScore = normalizeNumber(row[4]);
    const key = `${student?.id}|${subject?.id}|${domain}`;
    if (!student) errors.push(`الصف ${i + 2}: رقم طالب غير موجود في الفصول المستهدفة (${number})`);
    else if (!subject) errors.push(`الصف ${i + 2}: مادة غير معروفة`);
    else if (
      row[3] === undefined ||
      String(row[3]).trim() === "" ||
      !Number.isFinite(score) ||
      !Number.isFinite(maxScore) ||
      score < 0 ||
      maxScore <= 0 ||
      score > maxScore
    )
      errors.push(`الصف ${i + 2}: درجة أو درجة عظمى غير صحيحة`);
    else if (seen.has(key)) errors.push(`الصف ${i + 2}: نتيجة مكررة للطالب والمادة والمجال`);
    else {
      seen.add(key);
      entries.push({ studentId: student.id, subjectId: subject.id, domain, score, maxScore });
    }
  }
  return { entries, errors };
}

export const ISSUE_KINDS = [
  "تعذر الدخول أو الحساب",
  "انقطاع الاتصال",
  "عطل جهاز",
  "منصة الاختبار",
  "أخرى",
] as const;
const ORD = ["الأولى", "الثانية"];
/** The reference schedule: two rounds of diagnostic, progress and impact, then eight cumulative tests. */
export const FULL_SCHEDULE: {
  phase: StandardPhase;
  round: number;
  title: string;
  date: string;
  notes: string;
}[] = [
  ...[
    ["2026-12-01", "2026-12-15", "2026-12-29"],
    ["2027-01-19", "2027-02-02", "2027-02-16"],
  ].flatMap((dates, i) => [
    {
      phase: "diagnostic" as const,
      round: i + 1,
      title: `القياس التشخيصي — الحلقة ${ORD[i]}`,
      date: dates[0] ?? "",
      notes: "المعالجة بعده: المعالجة الموجهة",
    },
    {
      phase: "progress" as const,
      round: i + 1,
      title: `قياس التقدم — الحلقة ${ORD[i]}`,
      date: dates[1] ?? "",
      notes: "المعالجة بعده: المعالجة المعمقة",
    },
    {
      phase: "impact" as const,
      round: i + 1,
      title: `قياس الأثر — الحلقة ${ORD[i]}`,
      date: dates[2] ?? "",
      notes: "",
    },
  ]),
  ...[
    "2027-03-16",
    "2027-03-23",
    "2027-03-30",
    "2027-04-06",
    "2027-04-13",
    "2027-04-20",
    "2027-04-27",
    "2027-05-04",
  ].map((date, i) => ({
    phase: "cumulative" as const,
    round: 3,
    title: `الاختبار التجميعي ${i + 1} — المرحلة التراكمية`,
    date,
    notes: i < 7 ? "المعالجة بعده: تدريبات متنوعة" : "",
  })),
];
export const hijri = (date: string | null) =>
  date
    ? new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(new Date(`${date}T12:00:00`))
    : "—";
export const gregorian = (date: string | null) =>
  date
    ? new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(new Date(`${date}T12:00:00`))
    : "لم يُحدد";
/** A stage is applied once any student is recorded; a past date with nothing recorded is flagged, never assumed done. */
export function stageState(date: string | null, observed: number, today: string) {
  return observed > 0
    ? "طُبّق"
    : !date
      ? "بلا موعد"
      : date < today
        ? "مضى موعده ولم يُرصد"
        : date === today
          ? "اليوم"
          : "قادم";
}
