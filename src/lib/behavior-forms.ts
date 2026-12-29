export type BehaviorFormId =
  | "commit"
  | "agree"
  | "plan"
  | "watch"
  | "refer"
  | "pledge"
  | "notice"
  | "invite"
  | "record"
  | "committee"
  | "guidance";

export type FieldSpec = readonly [label: string, src: string, flags?: string];
export type CheckOption = string | { t: string; x?: boolean };
export type FixedCell = { s?: string; src?: string };

export type TableSpec = {
  head: string[];
  cols: ("n" | "in" | "chk5" | "tot")[];
  rows: number;
  list?: number;
  fx?: Record<number, FixedCell>[];
};

export type FormBlock = {
  h?: string;
  p?: string;
  f?: FieldSpec[];
  cols?: { h?: string; f: FieldSpec[] }[];
  sec?: string;
  b?: FormBlock[];
  lines?: number;
  chk?: { l: string; o: CheckOption[]; radio?: boolean };
  table?: TableSpec;
  note?: string[];
  qr?: boolean;
};

export type BehaviorFormDef = {
  id: BehaviorFormId;
  t: string;
  secret?: boolean;
  b: FormBlock[];
};

export type FormSchoolInfo = {
  edara: string;
  school: string;
  year: string;
  principal: string;
  agent: string;
  counselor: string;
  link: string;
  logo: string;
};

export type FormStudentInfo = {
  id?: string;
  name: string;
  stage: string;
  grade: string;
  dob: string;
  guardian: string;
  mobile: string;
  home: string;
  work: string;
  workphone: string;
  other: string;
};

export type FormValues = Record<string, string | boolean>;

export type FormViolationSummary = {
  id: string;
  category: string;
  degree: number | null;
  description: string;
  occurredAt: string;
};

const SG = (h: string, src: string) => ({
  h,
  f: [
    ["الاسم", src],
    ["التوقيع", ""],
    ["التاريخ", "date"],
  ] as FieldSpec[],
});
const PR = "sch.principal";
const AG = "sch.agent";
const CO = "sch.counselor";
const freq = (): FormBlock => ({
  table: {
    head: ["اليوم", "التاريخ", "فترة الملاحظة", "التكرار", "المجموع"],
    cols: ["in", "in", "in", "chk5", "tot"],
    rows: 4,
  },
});

export const BEHAVIOR_FORMS: BehaviorFormDef[] = [
  {
    id: "commit",
    t: "نموذج الالتزام المدرسي",
    b: [
      {
        sec: "بيانات الطالب",
        b: [
          {
            f: [
              ["الاسم", "stu.name", "full"],
              ["المرحلة", "stu.stage"],
              ["الصف", "stu.grade"],
            ],
          },
        ],
      },
      {
        sec: "خاص بإدارة المدرسة",
        b: [
          {
            cols: [
              {
                h: "وكيل شؤون الطلاب",
                f: [
                  ["الاسم", AG],
                  ["المرحلة", "stu.stage"],
                  ["الصف", "stu.grade"],
                  ["التوقيع", ""],
                  ["التاريخ", "date"],
                ],
              },
              {
                h: "مدير المدرسة",
                f: [
                  ["الاسم", PR],
                  ["المرحلة", "stu.stage"],
                  ["الصف", "stu.grade"],
                  ["التوقيع", ""],
                  ["التاريخ", "date"],
                ],
              },
            ],
          },
        ],
      },
      {
        sec: "خاص لولي الأمر",
        b: [
          {
            p: "نعم أنا ولي أمر الطالب الموضح اسمه وبياناته أدناه. قد اطلعت على محتوى قواعد السلوك والمواظبة وبناء عليه أتعهد أن أتعاون مع إدارة المدرسة في سبيل مصلحة ابني، ليكون ملتزماً بالأنظمة والتعليمات الخاصة بقواعد السلوك والمواظبة، وأتحمل مسؤولية صحة أرقام التواصل التالية :",
          },
          {
            f: [
              ["الاسم", "stu.guardian", "full"],
              ["التوقيع", ""],
              ["التاريخ", "date"],
              ["العمل", "stu.work"],
              ["هاتف العمل", "stu.workphone"],
              ["هاتف المنزل", "stu.home"],
              ["رقم الجوال", "stu.mobile"],
              ["رقم آخر", "stu.other"],
            ],
          },
        ],
      },
      {
        note: [
          "يؤخذ توقيع ولي الأمر في بداية العام الدراسي.",
          "تحفظ النماذج في ملف خاص لدى وكيل شؤون الطلاب.",
        ],
      },
      { qr: true },
    ],
  },
  {
    id: "agree",
    t: "نموذج الاتفاق السلوكي",
    b: [
      {
        f: [
          ["هذه الاتفاقية بين الطالب", "stu.name"],
          ["و", ""],
          ["وتبدأ هذه الاتفاقية في يوم", ""],
          ["وتنتهي في يوم", ""],
        ],
      },
      { h: "وبنود هذه الاتفاقية :" },
      {
        f: [
          ["المهمة التي سيؤديها الطالب", "", "full"],
          ["المكافأة التي سيحصل عليها", "", "full"],
        ],
      },
      { h: "ملاحظات :" },
      {
        f: [
          ["أ )", "", "full"],
          ["ب )", "", "full"],
        ],
      },
      {
        cols: [
          {
            h: "الطالب",
            f: [
              ["الاسم", "stu.name"],
              ["التوقيع", ""],
            ],
          },
          {
            h: "المعلم – الموجه الطلابي",
            f: [
              ["الاسم", CO],
              ["التوقيع", ""],
            ],
          },
        ],
      },
    ],
  },
  {
    id: "plan",
    t: "نموذج خطة تعديل السلوك",
    b: [
      { h: "أولاً / البيانات الأولية:" },
      {
        f: [
          ["اسم الطالب", "stu.name"],
          ["المرحلة", "stu.stage"],
          ["اسم المدرسة", "sch.name"],
          ["الفصل", "stu.grade"],
          ["تاريخ الميلاد", "stu.dob"],
          ["العمر الزمني", ""],
          ["تاريخ البداية", "date"],
          ["تاريخ النهاية", ""],
        ],
      },
      { h: "ثانياً / تحديد المشكلة السلوكية:" },
      {
        f: [
          ["المشكلة السلوكية", ""],
          ["درجتها", ""],
          ["وصف السلوك غير المرغوب فيه", "", "full ta"],
          ["المظاهر السلوكية التي تبدو عند الطالب", "", "full ta"],
        ],
      },
      { h: "ثالثاً / قياس شدة أو تكرار السلوك:" },
      freq(),
      { h: "رابعاً / التحليل الوظيفي للسلوك:" },
      {
        f: [
          [
            "1) المثيرات القبلية للسلوك: اذكر الأسباب التي تسبب السلوك غير المرغوب فيه من خلال ملاحظتك للسلوك؟",
            "",
            "full ta",
          ],
          ["2) المثيرات البعدية: ماذا يحدث بعد السلوك غير المرغوب فيه؟", "", "full ta"],
          ["3) ما الذي يحققه الطالب من خلال السلوك غير المرغوب فيه؟", "", "full ta"],
          ["4) الإجراءات السابقة التي تم استخدامها للحد من السلوك من قبل المعلم؟", "", "full ta"],
        ],
      },
      { h: "خامساً / تصميم خطة تعديل السلوك:" },
      { f: [["تعريف السلوك المرغوب في إكسابه للطالب إجرائياً", "", "full ta"]] },
      { p: "الإجراءات المستخدمة للحد من السلوك غير المرغوب فيه وتساعد على تحقيق السلوك المرغوب." },
      {
        f: [
          ["الإجراء الأول", ""],
          ["الإجراء الرابع", ""],
          ["الإجراء الثاني", ""],
          ["الإجراء الخامس", ""],
          ["الإجراء الثالث", ""],
          ["الإجراء السادس", ""],
        ],
      },
      { h: "متابعة السلوك:" },
      freq(),
      { h: "سادساً / تقييم فاعلية الخطة أو البرنامج:" },
      {
        f: [
          ["رأي وكيل المدرسة", "", "full"],
          ["رأي معلم الفصل", "", "full"],
          ["رأي ولي الأمر", "", "full"],
          ["رأي مشرف التوجيه الطلابي", "", "full"],
        ],
      },
      { cols: [SG("القائم بتعديل السلوك (معلم - موجه)", CO)] },
    ],
  },
  {
    id: "watch",
    t: "نموذج رصد السلوك المخالف",
    b: [
      {
        f: [
          ["اسم المعلم", ""],
          ["المادة", ""],
          ["الصف", "stu.grade"],
          ["التاريخ", "date"],
          ["التوقيع", ""],
        ],
      },
      {
        table: {
          head: [
            "م",
            "اسم الطالب",
            "زمن الحدوث",
            "السلوك غير المرغوب فيه",
            "درجة المشكلة",
            "الإجراء المتخذ",
            "مدى استجابة الطالب",
            "عدد مرات تكرار السلوك غير المرغوب فيه",
            "اليوم / التاريخ",
          ],
          cols: ["n", "in", "in", "in", "in", "in", "in", "in", "in"],
          rows: 10,
          list: 1,
        },
      },
    ],
  },
  {
    id: "refer",
    t: "إحالة طالب/ة",
    secret: true,
    b: [
      { p: "المكرم الموجه الطلابي\nالسلام عليكم ورحمة الله وبركاته" },
      {
        f: [
          ["نحيل إليكم الطالب", "stu.name"],
          ["بالصف", "stu.grade"],
          ["ذي المشكلة السلوكية من الدرجة", ""],
          ["وهي", "", "full"],
        ],
      },
      {
        p: "يرجى منكم متابعة الطالب ودراسة حالته، ووضع الحلول التربوية والعلاجية المناسبة.\nوالسلام عليكم ورحمة الله وبركاته،،،",
      },
      {
        cols: [
          {
            h: "وكيل شؤون الطلاب",
            f: [
              ["الاسم", AG],
              ["الختم", ""],
              ["التوقيع", ""],
              ["التاريخ", "date"],
            ],
          },
        ],
      },
    ],
  },
  {
    id: "pledge",
    t: "تعهد",
    b: [
      {
        f: [
          ["أنا الطالب", "stu.name", "full"],
          ["بالصف", "stu.grade", "full"],
          ["أنني قمت في يوم", ""],
          ["الموافق", "date"],
          ["بمشكلة سلوكية من الدرجة", ""],
          ["وهي", "", "full"],
        ],
      },
      { p: "وأتعهد بعدم تكرار أي مشكلة سلوكية مستقبلاً.\nوعلى ذلك جرى التوقيع،،،" },
      { cols: [SG("الطالب", "stu.name"), SG("ولي الأمر", "stu.guardian"), SG("مدير المدرسة", PR)] },
    ],
  },
  {
    id: "notice",
    t: "إشعار ولي أمر الطالب",
    secret: true,
    b: [
      {
        f: [
          ["المكرم ولي أمر الطالب", "stu.guardian"],
          ["بالصف", "stu.grade"],
        ],
      },
      { p: "السلام عليكم ورحمة الله وبركاته" },
      {
        f: [
          ["نشعركم بأن الطالب قام بمشكلة سلوكية من الدرجة", ""],
          ["وهي", "", "full"],
        ],
      },
      { p: "وقد قررت الإجراءات التالية حياله وفق ما ورد في قواعد السلوك والمواظبة:" },
      { lines: 5 },
      { p: "لذا يرجى منكم المتابعة والتعاون مع المدرسة بما يسهم في انضباط سلوك ابنكم." },
      { cols: [SG("مدير المدرسة", PR)] },
    ],
  },
  {
    id: "invite",
    t: "خطاب دعوة",
    b: [
      {
        f: [
          ["المكرم ولي أمر الطالب", "stu.guardian"],
          ["بالصف", "stu.grade"],
        ],
      },
      { p: "السلام عليكم ورحمة الله وبركاته" },
      {
        f: [
          ["نأمل منكم الحضور إلى المدرسة في يوم", ""],
          ["الموافق", ""],
        ],
      },
      {
        p: "لمقابلة مدير المدرسة لأمر مهم يتصل بابنكم.\nشاكرين لكم تعاونكم وحسن تجاوبكم معنا لتحقيق مصلحة الطالب.",
      },
      { cols: [SG("مدير المدرسة", PR)] },
    ],
  },
  {
    id: "record",
    t: "محضر ضبط الواقعة",
    secret: true,
    b: [
      {
        f: [
          ["اسم الطالب", "stu.name"],
          ["المرحلة", "stu.stage"],
          ["الصف", "stu.grade"],
          ["المشكلة السلوكية", ""],
          ["درجتها", ""],
        ],
      },
      {
        chk: {
          l: "نوع المشاهدة المضبوطة :",
          o: ["صور", "مقاطع فيديو", "محادثات", { t: "أخرى", x: true }],
        },
      },
      { f: [["مكان ضبط الواقعة", "", "full"]] },
      { h: "شهود الواقعة:" },
      {
        table: {
          head: ["م", "الاسم", "الوظيفة", "العمل المسند إليه", "التوقيع"],
          cols: ["n", "in", "in", "in", "in"],
          rows: 5,
        },
      },
      {
        cols: [
          SG("الطالب", "stu.name"),
          {
            h: "ولي الأمر",
            f: [
              ["الاسم", "stu.guardian"],
              ["التوقيع بالعلم", ""],
              ["التاريخ", "date"],
            ],
          },
          SG("مدير المدرسة", PR),
        ],
      },
    ],
  },
  {
    id: "committee",
    t: "محضر اجتماع لجنة التوجيه الطلابي بالمدرسة",
    b: [
      { h: "قرارات اللجنة :" },
      { lines: 3 },
      { h: "أعضاء لجنة التوجيه الطلابي" },
      {
        table: {
          head: ["م", "اسم العضو المشارك", "الوظيفة", "العمل المسند إليه", "التوقيع"],
          cols: ["n", "in", "in", "in", "in"],
          rows: 6,
          fx: [
            { 1: { src: AG }, 2: { s: "وكيل المدرسة لشؤون الطلبة" }, 3: { s: "رئيس" } },
            { 2: { s: "وكيل المدرسة للشؤون التعليمية" }, 3: { s: "عضو" } },
            { 1: { src: CO }, 2: { s: "الموجه الطلابي" }, 3: { s: "مقرر" } },
            { 2: { s: "معلم متميز" }, 3: { s: "عضو" } },
            { 2: { s: "معلم متميز" }, 3: { s: "عضو" } },
            { 2: { s: "معلم متميز" }, 3: { s: "عضو" } },
          ],
        },
      },
      { cols: [SG("مدير المدرسة", PR)] },
    ],
  },
  {
    id: "guidance",
    t: "نموذج إحالة لإدارة / قسم التوجيه الطلابي",
    b: [
      {
        f: [
          ["اسم الطالب", "stu.name"],
          ["الصف الدراسي", "stu.grade"],
          ["سبب الإحالة", "", "full ta"],
          ["المشكلة السلوكية", "", "full"],
          ["درجتها", "", "full"],
        ],
      },
      { h: "الإجراءات المتخذة من قبل لجنة التوجيه الطلابي:" },
      {
        f: [
          ["الإجراء الأول", "", "full"],
          ["الإجراء الثاني", "", "full"],
          ["أسباب عدم استجابة الطالب لإجراء تعديل السلوك", "", "full ta"],
        ],
      },
      {
        chk: { l: "إرفاق دراسة الحالة وخطة تعديل السلوك: مرفقة /", o: ["نعم", "لا"], radio: true },
      },
      {
        f: [
          ["اذكر سبب عدم الإرفاق", "", "full"],
          ["أرقام مهمة للتواصل", "stu.mobile", "full"],
        ],
      },
      { cols: [SG("رئيس لجنة التوجيه الطلابي", AG), SG("مدير المدرسة", PR)] },
    ],
  },
];

export function getUmAlQuraHijri(now = new Date()): {
  d: string;
  m: string;
  y: string;
  formatted: string;
} {
  try {
    const parts = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "Asia/Riyadh",
    }).formatToParts(now);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    const d = get("day");
    const m = get("month");
    const y = get("year").replace(/\D/g, "");
    return { d, m, y: y || "1448", formatted: d && m && y ? `${d} / ${m} / ${y}هـ` : "" };
  } catch {
    return { d: "", m: "", y: "1448", formatted: "" };
  }
}

export function formatHijriDateFromIso(iso: string | null | undefined): string {
  if (!iso) return "";
  const parsed = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return getUmAlQuraHijri(parsed).formatted;
}

export function formatArabicWeekday(iso: string): string {
  const parsed = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  if (Number.isNaN(parsed.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("ar-SA", { weekday: "long", timeZone: "Asia/Riyadh" }).format(
      parsed,
    );
  } catch {
    return "";
  }
}

export function stripSchoolPrefix(schoolName: string): string {
  const clean = schoolName.trim();
  if (!clean) return "";
  return clean.replace(/^مدرسة\s*[:：-]?\s*/u, "").trim() || clean;
}

export function resolveHijriYearLabel(yearSetting: string, now = new Date()): string {
  const trimmed = yearSetting.trim();
  if (!trimmed) return getUmAlQuraHijri(now).y;
  return trimmed.replace(/هـ$/u, "").trim() || getUmAlQuraHijri(now).y;
}

export function resolveAutoValue(
  src: string,
  school: FormSchoolInfo,
  student: FormStudentInfo,
  todayHijri: string,
): string {
  if (!src) return "";
  if (src === "date") return todayHijri;
  if (src === "sch.name") return school.school;
  const [scope, key] = src.split(".");
  if (scope === "sch") {
    if (key === "principal") return school.principal;
    if (key === "agent") return school.agent;
    if (key === "counselor") return school.counselor;
    return "";
  }
  if (scope === "stu") {
    const map: Record<string, string> = {
      name: student.name,
      stage: student.stage,
      grade: student.grade,
      dob: student.dob,
      guardian: student.guardian,
      mobile: student.mobile,
      home: student.home,
      work: student.work,
      workphone: student.workphone,
      other: student.other,
    };
    return map[key ?? ""] ?? "";
  }
  return "";
}

export function countRowChecks(
  values: FormValues,
  tableKey: string,
  rowIndex: number,
  colCount: number,
): number {
  let count = 0;
  for (let col = 0; col < colCount; col += 1) {
    for (let n = 1; n <= 5; n += 1) {
      if (values[`${tableKey}t${rowIndex}_${col}_${n}`] === true) count += 1;
    }
  }
  return count;
}

const DEGREE_LABELS: Record<number, string> = {
  1: "الأولى",
  2: "الثانية",
  3: "الثالثة",
  4: "الرابعة",
  5: "الخامسة",
  6: "السادسة",
};

export function formatViolationDegree(degree: number | null): string {
  if (!degree) return "";
  return DEGREE_LABELS[degree] ?? String(degree);
}

/** Maps a recorded student violation into the matching manual fields of the active form. */
export function applyViolationToForm(
  formId: BehaviorFormId,
  v: FormViolationSummary,
  studentName = "",
): FormValues {
  const deg = formatViolationDegree(v.degree);
  const fullText =
    v.description && v.description !== v.category ? `${v.category} — ${v.description}` : v.category;
  const hijriDate = formatHijriDateFromIso(v.occurredAt);
  const dayName = formatArabicWeekday(v.occurredAt);

  switch (formId) {
    case "plan":
      return { "b3.0": v.category, "b3.1": deg, "b3.2": v.description || v.category };
    case "watch":
      return {
        b1t0_1: studentName,
        b1t0_3: fullText,
        b1t0_4: deg,
        b1t0_8: [dayName, hijriDate].filter(Boolean).join(" / "),
      };
    case "refer":
      return { "b1.2": deg, "b1.3": fullText };
    case "pledge":
      return { "b0.2": dayName, "b0.3": hijriDate, "b0.4": deg, "b0.5": fullText };
    case "notice":
      return { "b2.0": deg, "b2.1": fullText };
    case "record":
      return { "b0.3": fullText, "b0.4": deg };
    case "guidance":
      return { "b0.2": `تكرار المخالفة السلوكية (${v.category})`, "b0.3": fullText, "b0.4": deg };
    default:
      return {};
  }
}

export function emptyStudentInfo(): FormStudentInfo {
  return {
    name: "",
    stage: "",
    grade: "",
    dob: "",
    guardian: "",
    mobile: "",
    home: "",
    work: "",
    workphone: "",
    other: "",
  };
}
export type SmartList =
  | "students"
  | "teachers"
  | "staff"
  | "subjects"
  | "classes"
  | "violations"
  | "degrees"
  | "periods"
  | "actions"
  | "responses"
  | "counts"
  | "days"
  | "recentDays"
  | "jobs"
  | "places";

/** Decides which platform/official pick list a form field offers, from its label and auto-source. */
export function smartListFor(label: string, src = ""): SmartList | undefined {
  const l = label.trim();
  if (src === "stu.name") return "students";
  if (src === "stu.grade") return "classes";
  if (src.startsWith("stu.")) return undefined;
  if (l === "اسم المعلم") return "teachers";
  if (l === "المادة") return "subjects";
  if (["الصف", "بالصف", "الصف الدراسي", "الفصل"].includes(l)) return "classes";
  if (l === "اسم الطالب") return "students";
  if (["السلوك غير المرغوب فيه", "المشكلة السلوكية", "وهي"].includes(l)) return "violations";
  if (l.includes("درج")) return "degrees";
  if (l === "زمن الحدوث") return "periods";
  if (l.startsWith("الإجراء")) return "actions";
  if (l === "مدى استجابة الطالب") return "responses";
  if (l.includes("تكرار")) return "counts";
  if (l === "اليوم / التاريخ") return "recentDays";
  if (l === "اليوم" || l.includes("في يوم")) return "days";
  if (l === "الوظيفة") return "jobs";
  if (l === "مكان ضبط الواقعة") return "places";
  if (["الاسم", "اسم العضو المشارك", "و"].includes(l)) return "staff";
  return undefined;
}

export const PERIOD_OPTIONS = (count = 7) => [
  "الطابور الصباحي",
  ...["الأولى", "الثانية", "الثالثة", "الرابعة", "الخامسة", "السادسة", "السابعة", "الثامنة"]
    .slice(0, count)
    .map((n) => `الحصة ${n}`),
  "الفسحة",
  "وقت الصلاة",
  "الانصراف",
  "النقل المدرسي",
];

export const DEGREE_OPTIONS = ["الأولى", "الثانية", "الثالثة", "الرابعة", "الخامسة"];

/** Official procedures from the primary-stage behavior & attendance rules (articles 6–9, 15–16), grouped by violation degree. */
export const ACTIONS_BY_DEGREE: Record<number, string[]> = {
  1: [
    "الإجراء الأول: التنبيه الشفهي الأول بأسلوب تربوي حكيم",
    "الإجراء الثاني: التنبيه الشفهي الثاني وتعزيز السلوك الإيجابي",
    "الإجراء الثاني: ملاحظة الطالب وحصر السلوكيات ومسبباتها",
    "الإجراء الثالث: تدوين المشكلة في سجل المشكلات السلوكية وتوقيع الطالب",
    "الإجراء الثالث: إشعار ولي الأمر هاتفيًا",
    "الإجراء الثالث: حسم درجة من السلوك الإيجابي مع فرص التعويض",
    "الإجراء الثالث: تحويل الطالب إلى الموجه الطلابي لدراسة حالته",
    "الإجراء الرابع: دعوة ولي الأمر والاتفاق على خطة لتعديل السلوك",
    "الإجراء الرابع: حسم درجة من السلوك الإيجابي مع فرص التعويض",
    "الإجراء الرابع: تحويل الطالب إلى لجنة التوجيه الطلابي",
    "الإجراء الرابع: متابعة الحالة من الموجه الطلابي",
  ],
  2: [
    "الإجراء الأول: إشعار ولي الأمر هاتفيًا بالمشكلة والإجراءات المتخذة",
    "الإجراء الأول: حسم درجتين من السلوك الإيجابي مع فرص التعويض",
    "الإجراء الأول: الاعتذار إلى من أساء إليهم",
    "الإجراء الأول: إصلاح ما أتلفه الطالب أو إحضار بديل عنه",
    "الإجراء الأول: إحالة الطالب للموجه الطلابي لدراسة حالته",
    "الإجراء الثاني: جميع ما في الإجراء الأول مع تغيير خطة تعديل السلوك",
    "الإجراء الثاني: دعوة ولي الأمر ووضع برنامج وقائي وأخذ تعهد خطي",
    "الإجراء الثاني: متابعة الحالة من الموجه الطلابي",
    "الإجراء الثالث: تحويل الطالب إلى لجنة التوجيه الطلابي",
    "الإجراء الثالث: نقل الطالب إلى فصل آخر وفق قرار لجنة التوجيه",
    "في جميع الإجراءات: استدعاء الهلال الأحمر عند الحاجة",
    "في جميع الإجراءات: إبلاغ الجهات الأمنية المختصة بعد إشعار ولي الأمر",
  ],
  3: [
    "الإجراء الأول: دعوة ولي الأمر ووضع برنامج وقائي وأخذ تعهد خطي",
    "الإجراء الأول: حسم ثلاث درجات من السلوك الإيجابي مع فرص التعويض",
    "الإجراء الأول: الاعتذار إلى من أساء إليهم",
    "الإجراء الأول: إصلاح ما أتلفه الطالب أو إحضار بديل عنه",
    "الإجراء الأول: مصادرة المواد الممنوعة وإتلافها بمحضر من لجنة التوجيه",
    "الإجراء الأول: إحالة الطالب إلى الموجه الطلابي لدراسة حالته",
    "الإجراء الثاني: جميع ما في الإجراء الأول مع تغيير خطة تعديل السلوك",
    "الإجراء الثاني: نقل الطالب إلى فصل آخر وفق قرار لجنة التوجيه",
    "الإجراء الثاني: متابعة الحالة من الموجه الطلابي",
    "الإجراء الثالث: رفع محضر لجنة التوجيه لإدارة التعليم بصفة عاجلة",
    "الإجراء الثالث: نقل الطالب إلى مدرسة أخرى بقرار مدير التعليم",
    "في جميع الإجراءات: استدعاء الهلال الأحمر عند الحاجة",
    "في جميع الإجراءات: إبلاغ الجهات الأمنية المختصة بعد إشعار ولي الأمر",
  ],
  4: [
    "دعوة ولي الأمر وتوضيح الإجراءات ووضع برنامج وقائي وأخذ تعهد خطي",
    "حسم عشر درجات من السلوك الإيجابي مع فرص التعويض",
    "الاعتذار إلى من أساء إليهم",
    "تحويل الطالب إلى الموجه الطلابي لدراسة حالته",
    "نقل الطالب إلى فصل آخر وفق قرار لجنة التوجيه (تجاه الهيئة التعليمية)",
    "رفع محضر اجتماع لجنة التوجيه لإدارة التعليم بصفة عاجلة",
    "نقل الطالب إلى مدرسة أخرى بقرار مدير التعليم",
    "إحالة الحالة للموجه الطلابي في المدرسة المنقول إليها",
    "كتابة تعهد خطي بحضور ولي الأمر بعد البرنامج التربوي",
    "استدعاء الهلال الأحمر عند الحاجة",
    "إبلاغ الجهات الأمنية المختصة بعد إشعار ولي الأمر",
    "التواصل مع مركز البلاغات (1919) في حالات الإيذاء أو الإهمال",
  ],
  5: [
    "تدوين محضر لإثبات الواقعة",
    "دعوة ولي الأمر وإبلاغه بالمشكلة والإجراءات",
    "حسم خمس عشرة درجة من السلوك الإيجابي مع فرص التعويض",
    "اجتماع لجنة التوجيه الطلابي بعد الواقعة مباشرة",
    "إصلاح ما أتلفه الطالب أو إحضار بديل عنه",
    "تقديم الاعتذار لمن أسيء إليهم",
    "رفع محضر اجتماع لجنة التوجيه لإدارة التعليم بصفة عاجلة",
    "نقل الطالب إلى مدرسة أخرى بقرار مدير التعليم",
    "متابعة الحالة من الموجه الطلابي في المدرسة المنقول إليها",
    "إبلاغ الجهات الأمنية المختصة بعد إشعار ولي الأمر",
  ],
};

export function degreeNumberFromLabel(label: string): number | null {
  const i = DEGREE_OPTIONS.indexOf(label.trim());
  if (i >= 0) return i + 1;
  const n = Number(label.replace(/\D/g, ""));
  return n >= 1 && n <= 5 ? n : null;
}

export function actionsForDegree(degreeLabel: string): string[] {
  const n = degreeNumberFromLabel(degreeLabel);
  if (n) return ACTIONS_BY_DEGREE[n] ?? [];
  return [...new Set(Object.values(ACTIONS_BY_DEGREE).flat())];
}

export const STATIC_LISTS: Partial<Record<SmartList, string[]>> = {
  degrees: DEGREE_OPTIONS,
  responses: ["استجاب", "استجاب جزئيًا", "لم يستجب"],
  counts: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
  days: ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس"],
  jobs: [
    "معلم",
    "وكيل شؤون الطلاب",
    "وكيل الشؤون التعليمية",
    "الموجه الطلابي",
    "رائد النشاط",
    "إداري",
    "حارس",
  ],
  places: [
    "الفصل الدراسي",
    "الساحة",
    "المقصف",
    "دورات المياه",
    "الممرات",
    "المصلى",
    "الملعب",
    "النقل المدرسي",
  ],
};

/** Rows a form table shows: its printed minimum, grown to fit every filled row (e.g. a teacher's full violation register). */
export function tableRowCount(T: { rows: number }, tableKey: string, values: FormValues): number {
  let max = T.rows;
  const re = new RegExp(`^${tableKey}t(\\d+)_`);
  for (const [key, v] of Object.entries(values)) {
    const m = re.exec(key);
    if (m && v !== "" && v !== false) max = Math.max(max, Number(m[1]) + 1);
  }
  return max;
}

export type TeacherViolationRow = {
  studentName: string;
  className: string;
  category: string;
  degree: number | null;
  occurredAt: string;
  period: number | null;
  occurrence: number | null;
  status: string;
};

/** Fills the "watch" form with every violation a teacher recorded (one row each, oldest first) plus the teacher header. */
export function teacherViolationsToWatchValues(
  teacherName: string,
  rows: TeacherViolationRow[],
): FormValues {
  const out: FormValues = { "b0.0": teacherName };
  const sorted = [...rows].sort(
    (a, b) =>
      a.occurredAt.localeCompare(b.occurredAt) || a.studentName.localeCompare(b.studentName, "ar"),
  );
  const classes = [...new Set(sorted.map((r) => r.className).filter(Boolean))];
  if (classes.length === 1 && classes[0]) out["b0.2"] = classes[0];
  sorted.forEach((r, i) => {
    const k = `b1t${i}_`;
    out[`${k}1`] = r.studentName;
    if (r.period)
      out[`${k}2`] =
        `الحصة ${["الأولى", "الثانية", "الثالثة", "الرابعة", "الخامسة", "السادسة", "السابعة", "الثامنة"][r.period - 1] ?? r.period}`;
    out[`${k}3`] = r.category;
    out[`${k}4`] = formatViolationDegree(r.degree);
    if (r.occurrence) out[`${k}7`] = String(r.occurrence);
    out[`${k}8`] = [formatArabicWeekday(r.occurredAt), formatHijriDateFromIso(r.occurredAt)]
      .filter(Boolean)
      .join(" / ");
  });
  return out;
}

/** Preserve auto-filled student/staff/date fields at save time, not only handwritten values. */
export function snapshotBehaviorFormValues(
  form: BehaviorFormDef,
  values: FormValues,
  resolve: (source: string) => string,
): FormValues {
  const result = { ...values };
  const capture = (key: string, source: string) => {
    if (source && typeof result[key] !== "string") result[key] = resolve(source);
  };
  const walk = (blocks: FormBlock[], prefix: string) =>
    blocks.forEach((block, i) => {
      const key = `${prefix}${i}`;
      block.f?.forEach((field, j) => capture(`${key}.${j}`, field[1]));
      block.cols?.forEach((column, j) =>
        column.f.forEach((field, m) => capture(`${key}c${j}.${m}`, field[1])),
      );
      block.table?.fx?.forEach((row, r) =>
        Object.entries(row).forEach(([c, cell]) => {
          if (cell.src) capture(`${key}t${r}_${c}`, cell.src);
        }),
      );
      if (block.b) walk(block.b, `${key}s`);
    });
  walk(form.b, "b");
  return result;
}

/** One original violation row of a student, gathered from every teacher and both registers (teacher-held and sent to the vice principal). */
export type StudentCaseRow = {
  id: string;
  category: string;
  description: string;
  degree: number | null;
  occurredAt: string;
  period: number | null;
  occurrence: number | null;
  status: string;
  resolution: string | null;
  teacherName: string;
  teacherId?: string;
  subject: string;
  className: string;
};

const STATUS_AR: Record<string, string> = {
  open: "قيد المتابعة",
  referred: "محالة",
  resolved: "تمت المعالجة",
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

/** Riyadh clock time of the recorded occurrence, never the time the form is opened or printed. */
export function riyadhClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Riyadh",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

/** Manual column keys (action taken / student response) stored per original violation id so new cases never shift them. */
export const caseManualKey = (violationId: string, col: 5 | 6) => `__m_${violationId}_${col}`;

/**
 * Builds one student's "watch" form: every non-cancelled violation becomes a numbered case, oldest first,
 * deduplicated by the original violation id. Header teacher/subject list every distinct recorder.
 */
export function studentCasesToWatchValues(
  studentName: string,
  rows: StudentCaseRow[],
  saved: FormValues = {},
): FormValues {
  const seen = new Set<string>();
  const sorted = [...rows]
    .filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)))
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.id.localeCompare(b.id));
  const out: FormValues = {};
  for (const [k, v] of Object.entries(saved)) if (k.startsWith("__m_")) out[k] = v;
  const teachers = [...new Set(sorted.map((r) => r.teacherName).filter(Boolean))];
  const subjects = [...new Set(sorted.map((r) => r.subject).filter(Boolean))];
  const classes = [...new Set(sorted.map((r) => r.className).filter(Boolean))];
  if (teachers.length) out["b0.0"] = teachers.join("، ");
  if (subjects.length) out["b0.1"] = subjects.join("، ");
  if (classes.length === 1 && classes[0]) out["b0.2"] = classes[0];
  const perCategory = new Map<string, number>();
  sorted.forEach((r, i) => {
    const k = `b1t${i}_`;
    const n = (perCategory.get(r.category) ?? 0) + 1;
    perCategory.set(r.category, n);
    const period = r.period
      ? `الحصة ${PERIOD_AR[r.period - 1] ?? r.period}`
      : slotForOccurrence(r.occurredAt);
    const clock = riyadhClock(r.occurredAt);
    const text =
      r.description && r.description !== r.category
        ? `${r.category} — ${r.description}`
        : r.category;
    const who = [r.teacherName && `المعلم: ${r.teacherName}`, r.subject && `المادة: ${r.subject}`]
      .filter(Boolean)
      .join(" · ");
    out[`${k}1`] = studentName;
    out[`${k}2`] = [period, clock].filter(Boolean).join(" — ");
    out[`${k}3`] = who ? `${text} (${who})` : text;
    out[`${k}4`] = formatViolationDegree(r.degree);
    const m5 = saved[caseManualKey(r.id, 5)];
    const m6 = saved[caseManualKey(r.id, 6)];
    out[`${k}5`] =
      typeof m5 === "string"
        ? m5
        : [r.resolution?.trim(), STATUS_AR[r.status] ?? r.status].filter(Boolean).join(" — ");
    if (typeof m6 === "string") out[`${k}6`] = m6;
    out[`${k}7`] = String(r.occurrence ?? n);
    out[`${k}8`] = [formatArabicWeekday(r.occurredAt), formatHijriDateFromIso(r.occurredAt)]
      .filter(Boolean)
      .join(" / ");
    out[`__case${i}`] = r.id;
  });
  out["__cases"] = String(sorted.length);
  return out;
}

/** Moves edited action/response cells back onto their violation ids before saving. */
export function captureCaseManualEdits(values: FormValues): FormValues {
  const out = { ...values };
  const total = Number(values["__cases"] ?? 0);
  for (let i = 0; i < total; i += 1) {
    const id = values[`__case${i}`];
    if (typeof id !== "string") continue;
    for (const c of [5, 6] as const) {
      const v = values[`b1t${i}_${c}`];
      if (typeof v === "string") out[caseManualKey(id, c)] = v;
    }
  }
  return out;
}

/** Official winter timetable (Riyadh time, minutes from midnight). */
export const WINTER_SLOTS: { label: string; from: number; to: number }[] = [
  ["الطابور", "7:00", "7:15"],
  ["الحصة الأولى", "7:15", "8:00"],
  ["الحصة الثانية", "8:00", "8:45"],
  ["الحصة الثالثة", "8:45", "9:30"],
  ["الفسحة", "9:30", "9:50"],
  ["الحصة الرابعة", "9:50", "10:35"],
  ["الحصة الخامسة", "10:35", "11:20"],
  ["الحصة السادسة", "11:20", "12:05"],
  ["الصلاة", "12:05", "12:15"],
  ["الحصة السابعة", "12:15", "12:55"],
].map(([label = "", a = "", b = ""]) => {
  const minutes = (time: string) => {
    const [hour = 0, minute = 0] = time.split(":").map(Number);
    return hour * 60 + minute;
  };
  return { label, from: minutes(a), to: minutes(b) };
});

/** Official summer timetable. */
export const SUMMER_SLOTS: { label: string; from: number; to: number }[] = [
  { label: "الطابور", from: 405, to: 420 },
  { label: "الحصة الأولى", from: 420, to: 465 },
  { label: "الحصة الثانية", from: 465, to: 510 },
  { label: "الحصة الثالثة", from: 510, to: 555 },
  { label: "الفسحة", from: 555, to: 575 },
  { label: "الحصة الرابعة", from: 575, to: 620 },
  { label: "الحصة الخامسة", from: 620, to: 665 },
  { label: "الحصة السادسة", from: 665, to: 710 },
  { label: "الحصة السابعة", from: 710, to: 755 },
];

/** Maps an HH:mm clock time to its official slot, or "" outside school hours. */
export function slotForClock(clock: string, slots = WINTER_SLOTS): string {
  const [h, m] = clock.split(":").map(Number);
  if (h === undefined || m === undefined || Number.isNaN(h) || Number.isNaN(m)) return "";
  const t = h * 60 + m;
  return slots.find((s) => t >= s.from && t < s.to)?.label ?? "";
}

/** 28 Jumada I 1448, verified against Umm al-Qura and the school's Sunday start. */
export const WINTER_START_DATE = "2026-11-08";

/** Use the occurrence's Riyadh date and clock, preserving the original timestamp. */
export function slotForOccurrence(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Riyadh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  const localDate = `${part("year")}-${part("month")}-${part("day")}`;
  return slotForClock(
    riyadhClock(iso),
    localDate >= WINTER_START_DATE ? WINTER_SLOTS : SUMMER_SLOTS,
  );
}
