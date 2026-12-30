import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetch-all";

/** برنامج «تنافس» — نواتج التعلم والمؤشرات ونقاط الطلاب */

export type TanafasStage = { id: string; name: string; order_index: number; is_active: boolean };
export type TanafasGrade = {
  id: string;
  stage_id: string;
  name: string;
  order_index: number;
  is_active: boolean;
};
export type TanafasSubject = {
  id: string;
  name: string;
  icon: string;
  color: string;
  order_index: number;
  is_active: boolean;
};
/** المجال الفرعي — يتفرع من المادة (المجال) */
export type TanafasSubdomain = {
  id: string;
  subject_id: string;
  name: string;
  description: string | null;
  order_index: number;
  is_active: boolean;
};
export type TanafasOutcome = {
  id: string;
  grade_id: string | null;
  subdomain_id: string | null;
  subject_id: string;
  title: string;
  description: string | null;
  order_index: number;
  is_active: boolean;
  official_code?: string | null;
};
export type TanafasIndicator = {
  id: string;
  outcome_id: string;
  title: string;
  description: string | null;
  points: number;
  order_index: number;
  is_active: boolean;
};
export type TanafasBadge = {
  id: string;
  title: string;
  icon: string;
  description: string | null;
  condition_type: string;
  threshold: number;
  subject_id: string | null;
  order_index: number;
  is_active: boolean;
};
export type TanafasLevel = { name: string; min: number; icon: string };
export type TanafasSettings = { id: string; levels: TanafasLevel[]; quotes: string[] };

export type TanafasAchievement = {
  id: string;
  student_id: string;
  indicator_id: string;
  class_id: string | null;
  points: number;
  note: string | null;
  teacher_id: string;
  teacher_name: string;
  achieved_at: string;
};

export type TanafasStudent = {
  id: string;
  full_name: string;
  student_number: string;
  class_id: string | null;
  grade_id: string | null;
  class_name: string;
  grade_name: string;
};

/**
 * نطاق «تنافس» المستهدف: الصفان الثالث والسادس الابتدائي فقط.
 * كل مقام طالب في البرنامج (مشاركة، دعم، إتقان، ترتيب، تقارير، طباعة،
 * Excel، خطط) يُحسب من طلاب هذين الصفين النشطين وحدهم، وكل ناتج مربوط
 * بصف آخر يخرج من كون النواتج؛ الناتج بلا صف «عام» يُحسب لطلاب الصفين
 * المستهدفين فقط. مصدر الصف هو grades.level_number (يصل هنا order_index)
 * عبر classes.grade_id للطالب وtanafas_outcomes.grade_id للناتج، وعند غياب
 * المستوى يُقرأ من اسم الصف («الثالث»/«السادس»/«الصف 3»/«٦») مع استبعاد
 * المتوسط والثانوي صراحة حتى لا يدخل «الثالث المتوسط» في النطاق.
 */
export const TANAFAS_TARGET_GRADE_LEVELS = [3, 6] as const;
export const TANAFAS_SCOPE_LABEL = "طلاب الصفين الثالث والسادس";

const gradeLevelWords = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس"];

/** مستوى الصف من اسمه وحده: 1–6 ابتدائي، وnull لغير الابتدائي أو غير المفهوم */
export function parseGradeLevelName(name?: string | null): number | null {
  if (!name) return null;
  const text = name
    .replace(/[ً-ٰٟ]/g, "")
    .replace(/ـ/g, "")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .trim();
  if (/متوسط|ثانوي|ثانوية/.test(text)) return null;
  const wordIndex = gradeLevelWords.findIndex(
    (w) => text.includes(w) || text.includes(w.replace(/^ال/, "")),
  );
  if (wordIndex >= 0) return wordIndex + 1;
  const digit = text.match(/(?:^|\D)([1-6])(?!\d)/);
  return digit ? Number(digit[1]) : null;
}

/** مستوى صف: level_number أولًا، واسم الصف عند غيابه أو عدم صلاحيته */
export function gradeLevelOf(
  grade: { order_index?: number | null; name?: string | null } | null | undefined,
): number | null {
  if (!grade) return null;
  const level = grade.order_index;
  if (typeof level === "number" && Number.isInteger(level) && level >= 1) return level;
  return parseGradeLevelName(grade.name);
}

export function isTanafasTargetGrade(
  grade: { order_index?: number | null; name?: string | null } | null | undefined,
): boolean {
  const level = gradeLevelOf(grade);
  return level !== null && (TANAFAS_TARGET_GRADE_LEVELS as readonly number[]).includes(level);
}

/** صفوف النطاق المستهدف من قائمة الصفوف، مرتبة بالمستوى */
export function tanafasTargetGrades(grades: TanafasGrade[]): TanafasGrade[] {
  return grades
    .filter(isTanafasTargetGrade)
    .sort((a, b) => (gradeLevelOf(a) ?? 99) - (gradeLevelOf(b) ?? 99));
}

export function tanafasTargetGradeIds(grades: TanafasGrade[]): Set<string> {
  return new Set(tanafasTargetGrades(grades).map((g) => g.id));
}

/**
 * طالب داخل النطاق؟ بصفّه المسجل في grades، وإن غاب سجل الصف فباسم صفه.
 * طالب بلا صف أو بصف غير مفهوم خارج النطاق، لا يدخل أي مقام.
 */
export function isTanafasTargetStudent(
  student: Pick<TanafasStudent, "grade_id" | "grade_name">,
  grades: TanafasGrade[],
): boolean {
  const grade = student.grade_id ? grades.find((g) => g.id === student.grade_id) : undefined;
  if (grade) return isTanafasTargetGrade(grade);
  const level = parseGradeLevelName(student.grade_name);
  return level !== null && (TANAFAS_TARGET_GRADE_LEVELS as readonly number[]).includes(level);
}

/** ناتج داخل النطاق؟ بلا صف «عام» للصفين المستهدفين، أو مربوط بأحدهما */
export function isTanafasTargetOutcome(
  outcome: Pick<TanafasOutcome, "grade_id">,
  grades: TanafasGrade[],
): boolean {
  if (!outcome.grade_id) return true;
  const grade = grades.find((g) => g.id === outcome.grade_id);
  return grade ? isTanafasTargetGrade(grade) : false;
}

/**
 * الصفوف المستهدفة لكل مادة — ليست كل مادة للثالث والسادس معًا:
 * العلوم للسادس فقط (الثالث غير مستهدف فيها)، ولغتي والرياضيات
 * للثالث والسادس. مادة بلا إعداد صريح تُشتق صفوفها من صفوف نواتجها
 * النشطة (ثم من صفوف فصول المعلم المسندة) مقاطعةً مع [3, 6]، فإن لم
 * يوجد مصدر فالنطاق العام [3, 6]. الكون العام لتنافس يبقى الثالث
 * والسادس؛ التضييق هنا لمقام المادة وحدها.
 */
const subjectTargetConfig: Record<string, readonly number[]> = {
  علوم: [6],
  لغتي: [3, 6],
  "لغه عربيه": [3, 6],
  عربي: [3, 6],
  رياضيات: [3, 6],
};

function normalizeSubjectKey(name: string): string {
  return name
    .trim()
    .replace(/[ً-ٰٟ]/g, "")
    .replace(/ـ/g, "")
    .replace(/[إأآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .replace(/^ال/, "")
    .trim();
}

export type SubjectTargetHints = {
  /** مستويات صفوف نواتج المادة النشطة */
  outcomeLevels?: readonly number[];
  /** مستويات صفوف فصول المعلم المسندة في المادة */
  assignedLevels?: readonly number[];
};

/** مستويات الصفوف المستهدفة في مادة بعينها، مرتبة */
export function subjectTargetGradeLevels(
  subjectName: string | null | undefined,
  hints: SubjectTargetHints = {},
): number[] {
  const configured = subjectName ? subjectTargetConfig[normalizeSubjectKey(subjectName)] : undefined;
  if (configured) return [...configured];
  for (const source of [hints.outcomeLevels, hints.assignedLevels]) {
    const levels = [...new Set(source ?? [])]
      .filter((level) => (TANAFAS_TARGET_GRADE_LEVELS as readonly number[]).includes(level))
      .sort((a, b) => a - b);
    if (levels.length) return levels;
  }
  return [...TANAFAS_TARGET_GRADE_LEVELS];
}

/** مستويات صفوف نواتج مادة نشطة — مصدر اشتقاق المواد غير المعدّة صراحة */
export function outcomeLevelsForSubject(
  data: Pick<TanafasData, "outcomes" | "grades">,
  subjectId: string,
): number[] {
  const levels = new Set<number>();
  for (const outcome of data.outcomes) {
    if (!outcome.is_active || outcome.subject_id !== subjectId || !outcome.grade_id) continue;
    const level = gradeLevelOf(data.grades.find((g) => g.id === outcome.grade_id));
    if (level !== null) levels.add(level);
  }
  return [...levels].sort((a, b) => a - b);
}

/** مستويات مادة من بيانات تنافس مباشرة (الاسم للإعداد، والنواتج للاشتقاق) */
export function subjectTargetLevelsFor(
  data: Pick<TanafasData, "subjects" | "outcomes" | "grades">,
  subjectId: string,
  assignedLevels?: readonly number[],
): number[] {
  return subjectTargetGradeLevels(data.subjects.find((s) => s.id === subjectId)?.name, {
    outcomeLevels: outcomeLevelsForSubject(data, subjectId),
    ...(assignedLevels ? { assignedLevels } : {}),
  });
}

const gradeLevelNames: Record<number, string> = {
  1: "الأول", 2: "الثاني", 3: "الثالث", 4: "الرابع", 5: "الخامس", 6: "السادس",
};

/** وصف نطاق مستويات: «طلاب الصف السادس» أو «طلاب الصفين الثالث والسادس» */
export function scopeLabelForLevels(levels: readonly number[]): string {
  const sorted = [...new Set(levels)].sort((a, b) => a - b);
  if (sorted.length === 2 && sorted[0] === 3 && sorted[1] === 6) return TANAFAS_SCOPE_LABEL;
  if (sorted.length === 1) return `طلاب الصف ${gradeLevelNames[sorted[0]!] ?? sorted[0]}`;
  if (sorted.length === 2)
    return `طلاب الصفين ${gradeLevelNames[sorted[0]!] ?? sorted[0]} و${gradeLevelNames[sorted[1]!] ?? sorted[1]}`;
  return `طلاب الصفوف ${sorted.map((l) => gradeLevelNames[l] ?? l).join(" و")}`;
}

export function subjectScopeLabel(
  subjectName: string | null | undefined,
  hints: SubjectTargetHints = {},
): string {
  return scopeLabelForLevels(subjectTargetGradeLevels(subjectName, hints));
}

/** مستوى صف طالب: بسجل صفه، وإن غاب فباسم صفه */
export function studentGradeLevel(
  student: Pick<TanafasStudent, "grade_id" | "grade_name">,
  grades: TanafasGrade[],
): number | null {
  const grade = student.grade_id ? grades.find((g) => g.id === student.grade_id) : undefined;
  return grade ? gradeLevelOf(grade) : parseGradeLevelName(student.grade_name);
}

/** طالب داخل نطاق مادة بعينها؟ (طالب الثالث خارج العلوم ولو كان في كون تنافس) */
export function isSubjectTargetStudent(
  subjectName: string | null | undefined,
  student: Pick<TanafasStudent, "grade_id" | "grade_name">,
  grades: TanafasGrade[],
  hints: SubjectTargetHints = {},
): boolean {
  const level = studentGradeLevel(student, grades);
  return level !== null && subjectTargetGradeLevels(subjectName, hints).includes(level);
}

/** ناتج داخل نطاق مادة؟ العام داخل، والمربوط بصف غير مستهدف في المادة خارج */
export function isSubjectTargetOutcome(
  subjectName: string | null | undefined,
  outcome: Pick<TanafasOutcome, "grade_id">,
  grades: TanafasGrade[],
  hints: SubjectTargetHints = {},
): boolean {
  if (!outcome.grade_id) return true;
  const level = gradeLevelOf(grades.find((g) => g.id === outcome.grade_id));
  return level !== null && subjectTargetGradeLevels(subjectName, hints).includes(level);
}

export const conditionLabels: Record<string, string> = {
  first: "أول مؤشر مُنجز",
  indicators: "عدد المؤشرات المنجزة",
  points: "مجموع النقاط",
  subject_points: "نقاط مادة محددة",
};

export const defaultLevels: TanafasLevel[] = [
  { name: "مشارك", min: 0, icon: "🔹" },
  { name: "متقدم", min: 50, icon: "🔸" },
  { name: "متميز", min: 120, icon: "⭐" },
  { name: "متقن", min: 250, icon: "🎖" },
  { name: "بطل تنافس", min: 400, icon: "🏆" },
];

export const defaultQuotes = [
  "كل مؤشر تنجزه… خطوة نحو التميز",
  "تنافس اليوم… تتميز غدًا",
  "إنجازك يصنع الفرق",
  "أتقن، نافس، تميز",
];

/** جلب جميع بيانات البرنامج دفعة واحدة */
export async function getTanafasData() {
  const achievementsQuery = fetchAllRows((from, to) =>
    supabase
      .from("tanafas_achievements")
      .select(
        "id,student_id,indicator_id,class_id,points,note,teacher_id,achieved_at,profiles!tanafas_achievements_teacher_id_fkey(full_name)",
      )
      .order("achieved_at", { ascending: false })
      .range(from, to),
  );
  const studentsQuery = fetchAllRows((from, to) =>
    supabase
      .from("students")
      .select("id,full_name,student_number,class_id,classes(name,grade_id,grades(name))")
      .eq("status", "active")
      .range(from, to),
  );
  const [
    stages,
    grades,
    subjects,
    subdomains,
    outcomes,
    indicators,
    badges,
    settings,
    achievements,
    students,
  ] = await Promise.all([
    supabase.from("school_stages").select("id,name,order_index").order("order_index"),
    supabase.from("grades").select("id,name,level_number,stage_id").order("level_number"),
    supabase.from("tanafas_subjects").select("*").order("order_index"),
    supabase.from("tanafas_subdomains").select("*").order("order_index"),
    supabase.from("tanafas_outcomes").select("*").order("order_index"),
    supabase.from("tanafas_indicators").select("*").order("order_index"),
    supabase.from("tanafas_badges").select("*").order("order_index"),
    supabase.from("tanafas_settings").select("*").limit(1).maybeSingle(),
    achievementsQuery,
    studentsQuery,
  ]);

  const first = [
    stages,
    grades,
    subjects,
    subdomains,
    outcomes,
    indicators,
    badges,
    achievements,
    students,
  ].find((r) => r.error);
  if (first?.error) throw first.error;

  const settingsRow = settings.data
    ? {
        id: settings.data.id,
        levels: (Array.isArray(settings.data.levels)
          ? settings.data.levels
          : defaultLevels) as TanafasLevel[],
        quotes: (Array.isArray(settings.data.quotes)
          ? settings.data.quotes
          : defaultQuotes) as string[],
      }
    : { id: "", levels: defaultLevels, quotes: defaultQuotes };

  return {
    stages: (stages.data ?? []).map((s): TanafasStage => ({
      id: s.id,
      name: s.name,
      order_index: s.order_index,
      is_active: true,
    })),
    grades: (grades.data ?? []).map((g): TanafasGrade => ({
      id: g.id,
      stage_id: g.stage_id,
      name: g.name,
      order_index: g.level_number,
      is_active: true,
    })),
    subjects: (subjects.data ?? []) as TanafasSubject[],
    subdomains: (subdomains.data ?? []) as TanafasSubdomain[],
    outcomes: (outcomes.data ?? []) as TanafasOutcome[],
    indicators: (indicators.data ?? []) as TanafasIndicator[],
    badges: (badges.data ?? []) as TanafasBadge[],
    settings: settingsRow as TanafasSettings,
    achievements: (achievements.data ?? []).map((row): TanafasAchievement => ({
      id: row.id,
      student_id: row.student_id,
      indicator_id: row.indicator_id,
      class_id: row.class_id,
      points: row.points,
      note: row.note,
      teacher_id: row.teacher_id,
      teacher_name: (row as { profiles?: { full_name?: string } | null }).profiles?.full_name ?? "",
      achieved_at: row.achieved_at,
    })),
    students: (students.data ?? []).map((s): TanafasStudent => ({
      id: s.id,
      full_name: s.full_name,
      student_number: s.student_number,
      class_id: s.class_id,
      grade_id: s.classes?.grade_id ?? null,
      class_name: s.classes?.name ?? "",
      grade_name: s.classes?.grades?.name ?? "",
    })),
  };
}

export type TanafasData = Awaited<ReturnType<typeof getTanafasData>>;

/** رصد إنجاز المؤشر لعدة طلاب دفعة واحدة (منع التكرار عبر المفتاح الفريد) */
export async function awardIndicator(input: {
  indicatorId: string;
  points: number;
  teacherId: string;
  students: { id: string; classId: string | null }[];
  note?: string;
}) {
  if (!Number.isInteger(input.points) || input.points < 1 || input.points > 10)
    throw new Error("النقاط يجب أن تكون عددًا صحيحًا من 1 إلى 10");
  if (!input.students.length) return 0;
  const rows = input.students.map((s) => ({
    indicator_id: input.indicatorId,
    student_id: s.id,
    class_id: s.classId,
    points: input.points,
    teacher_id: input.teacherId,
    note: input.note?.trim() || null,
  }));
  const { data, error } = await supabase
    .from("tanafas_achievements")
    .upsert(rows, { onConflict: "student_id,indicator_id", ignoreDuplicates: true })
    .select("id");
  if (error) throw error;
  return data?.length ?? 0;
}

/** رصد ناتج التعلم كاملًا: يمنح التقييم نفسه لجميع مؤشرات الناتج دفعة واحدة */
export async function awardOutcome(input: {
  indicatorIds: string[];
  points: number;
  teacherId: string;
  students: { id: string; classId: string | null }[];
  note?: string;
}) {
  if (!input.indicatorIds.length) throw new Error("لا توجد مؤشرات محفوظة لهذا الناتج");
  let total = 0;
  for (const indicatorId of input.indicatorIds) {
    total += await awardIndicator({
      indicatorId,
      points: input.points,
      teacherId: input.teacherId,
      students: input.students,
      ...(input.note ? { note: input.note } : {}),
    });
  }
  return total;
}

export async function removeAchievement(id: string) {
  const { error } = await supabase.from("tanafas_achievements").delete().eq("id", id);
  if (error) throw error;
}

export async function removeAchievements(ids: string[]) {
  if (!ids.length) return;
  const { error } = await supabase.from("tanafas_achievements").delete().in("id", ids);
  if (error) throw error;
}

type TableName =
  | "tanafas_stages"
  | "tanafas_grades"
  | "tanafas_subjects"
  | "tanafas_subdomains"
  | "tanafas_outcomes"
  | "tanafas_indicators"
  | "tanafas_badges";

const duplicateMessage = "يوجد سجل مطابق محفوظ مسبقًا بنفس البيانات.";

function wrapError(error: { code?: string; message: string }): Error {
  if (error.code === "23505") return new Error(duplicateMessage);
  return new Error(error.message);
}

/** حفظ المادة/المجال (المادة هي المجال نفسه) */
export async function saveSubject(input: {
  id?: string;
  name: string;
  icon?: string;
  orderIndex: number;
  isActive?: boolean;
  schoolId?: string | null;
}) {
  const name = input.name.trim();
  if (!name) throw new Error("اكتب اسم المادة / المجال");
  const row = {
    name,
    icon: input.icon?.trim() || "📘",
    order_index: input.orderIndex,
    is_active: input.isActive ?? true,
  };
  const { error } = input.id
    ? await supabase.from("tanafas_subjects").update(row).eq("id", input.id)
    : await supabase.from("tanafas_subjects").insert({ ...row, school_id: input.schoolId ?? null });
  if (error) throw wrapError(error);
}

/** حفظ المجال الفرعي تحت المادة/المجال */
export async function saveSubdomain(input: {
  id?: string;
  subjectId: string;
  name: string;
  orderIndex: number;
  isActive?: boolean;
  userId?: string | undefined;
}) {
  const name = input.name.trim();
  if (!input.subjectId) throw new Error("اختر المادة / المجال أولًا");
  if (!name) throw new Error("اكتب اسم المجال الفرعي");
  const row = {
    subject_id: input.subjectId,
    name,
    order_index: input.orderIndex,
    is_active: input.isActive ?? true,
  };
  const { data, error } = input.id
    ? await supabase.from("tanafas_subdomains").update(row).eq("id", input.id).select("id").single()
    : await supabase
        .from("tanafas_subdomains")
        .insert({ ...row, created_by: input.userId ?? null })
        .select("id")
        .single();
  if (error) throw wrapError(error);
  return data.id;
}

/** حفظ النموذج اليدوي الكامل وإرجاع العناصر المحفوظة للرصد السريع. */
export async function saveTanafasContentBundle(input: {
  /** عند التعديل: معرف ناتج التعلم المحفوظ سابقًا */
  outcomeId?: string;
  gradeId: string;
  subjectId: string;
  subdomainName: string;
  outcomeTitle: string;
  officialCode?: string;
  points: number;
  indicators: { id?: string; title: string }[];
  userId?: string | undefined;
}) {
  if (!input.gradeId) throw new Error("اختر الصف");
  if (!input.subjectId) throw new Error("اختر المجال");
  const subdomainName = input.subdomainName.trim();
  if (!subdomainName) throw new Error("اكتب المجال الفرعي");

  const existingSubdomain = await supabase
    .from("tanafas_subdomains")
    .select("id,is_active")
    .eq("subject_id", input.subjectId)
    .ilike("name", subdomainName)
    .maybeSingle();
  if (existingSubdomain.error) throw existingSubdomain.error;

  let subdomainId = existingSubdomain.data?.id;
  if (subdomainId && !existingSubdomain.data?.is_active) {
    const { error } = await supabase
      .from("tanafas_subdomains")
      .update({ is_active: true })
      .eq("id", subdomainId);
    if (error) throw error;
  }
  if (!subdomainId) {
    const countResult = await supabase
      .from("tanafas_subdomains")
      .select("id", { count: "exact", head: true })
      .eq("subject_id", input.subjectId);
    if (countResult.error) throw countResult.error;
    subdomainId = await saveSubdomain({
      subjectId: input.subjectId,
      name: subdomainName,
      orderIndex: (countResult.count ?? 0) + 1,
      userId: input.userId,
    });
  }

  const duplicateOutcome = await supabase
    .from("tanafas_outcomes")
    .select("id")
    .eq("subdomain_id", subdomainId)
    .ilike("title", input.outcomeTitle.trim())
    .maybeSingle();
  if (duplicateOutcome.error) throw duplicateOutcome.error;
  if (duplicateOutcome.data && duplicateOutcome.data.id !== input.outcomeId) {
    throw new Error("ناتج التعلم محفوظ مسبقًا داخل هذا المجال الفرعي.");
  }

  const outcomeCount = await supabase
    .from("tanafas_outcomes")
    .select("id", { count: "exact", head: true })
    .eq("subdomain_id", subdomainId);
  if (outcomeCount.error) throw outcomeCount.error;

  // المجال الفرعي السابق (عند التعديل) لتنظيفه إن أصبح فارغًا بعد النقل
  let previousSubdomainId: string | null = null;
  if (input.outcomeId) {
    const previous = await supabase
      .from("tanafas_outcomes")
      .select("subdomain_id")
      .eq("id", input.outcomeId)
      .maybeSingle();
    if (previous.error) throw previous.error;
    previousSubdomainId = previous.data?.subdomain_id ?? null;
  }

  const outcomeId = await saveOutcomeWithIndicators({
    ...(input.outcomeId ? { outcomeId: input.outcomeId } : {}),
    subdomainId,
    subjectId: input.subjectId,
    gradeId: input.gradeId,
    title: input.outcomeTitle,
    ...(input.officialCode !== undefined ? { officialCode: input.officialCode } : {}),
    orderIndex: (outcomeCount.count ?? 0) + 1,
    points: input.points,
    splitPoints: false,
    indicators: input.indicators,
    userId: input.userId,
  });
  if (previousSubdomainId && previousSubdomainId !== subdomainId) {
    const left = await supabase
      .from("tanafas_outcomes")
      .select("id", { count: "exact", head: true })
      .eq("subdomain_id", previousSubdomainId);
    if (!left.error && (left.count ?? 0) === 0) {
      await supabase.from("tanafas_subdomains").delete().eq("id", previousSubdomainId);
    }
  }
  return { subdomainId, outcomeId };
}

/** إعادة ترتيب عناصر أي مستوى */
export async function reorderRow(table: TableName, id: string, orderIndex: number) {
  const { error } = await supabase
    .from(table)
    .update({ order_index: orderIndex } as never)
    .eq("id", id);
  if (error) throw error;
}

export async function saveCatalogRow(
  table: TableName,
  values: Record<string, unknown>,
  id?: string,
) {
  const query = id
    ? supabase
        .from(table)
        .update(values as never)
        .eq("id", id)
    : supabase.from(table).insert(values as never);
  const { error } = await query;
  if (error) throw error;
}

/**
 * حفظ ناتج التعلم ومؤشراته تحت المجال الفرعي.
 * التسلسل: المادة/المجال ← المجال الفرعي ← ناتج التعلم ← المؤشر ← نقاط الناتج.
 */
export async function saveOutcomeWithIndicators(input: {
  outcomeId?: string;
  subdomainId: string;
  subjectId: string;
  gradeId?: string | null;
  title: string;
  description?: string | null;
  officialCode?: string;
  orderIndex: number;
  points: number;
  splitPoints: boolean;
  indicators: { id?: string; title: string }[];
  userId?: string | undefined;
}) {
  const list = input.indicators
    .map((i) => ({ ...i, title: i.title.trim() }))
    .filter((i) => i.title);
  if (!input.subdomainId) throw new Error("اختر المجال الفرعي");
  if (!input.title.trim()) throw new Error("اكتب ناتج التعلم");
  if (!list.length) throw new Error("أضف مؤشرًا واحدًا على الأقل");
  const seen = new Set<string>();
  for (const item of list) {
    const key = item.title.toLowerCase();
    if (seen.has(key)) throw new Error(`المؤشر «${item.title}» مكرر داخل هذا الناتج.`);
    seen.add(key);
  }

  let outcomeId = input.outcomeId;
  const outcomeRow = {
    subdomain_id: input.subdomainId,
    subject_id: input.subjectId,
    grade_id: input.gradeId ?? null,
    title: input.title.trim(),
    description: input.description?.trim() || null,
    ...(input.officialCode !== undefined
      ? { official_code: input.officialCode.trim() || null }
      : {}),
    order_index: input.orderIndex,
    is_active: true,
  };
  if (outcomeId) {
    const { error } = await supabase
      .from("tanafas_outcomes")
      .update(outcomeRow)
      .eq("id", outcomeId);
    if (error) throw wrapError(error);
    // حذف المؤشرات التي أزالها المستخدم من النموذج
    const keep = list.map((i) => i.id).filter((id): id is string => Boolean(id));
    const removal = supabase.from("tanafas_indicators").delete().eq("outcome_id", outcomeId);
    const { error: removeError } = keep.length
      ? await removal.not("id", "in", `(${keep.join(",")})`)
      : await removal;
    if (removeError) throw wrapError(removeError);
  } else {
    const { data, error } = await supabase
      .from("tanafas_outcomes")
      .insert({ ...outcomeRow, created_by: input.userId ?? null })
      .select("id")
      .single();
    if (error) throw wrapError(error);
    outcomeId = data.id;
  }

  const base = input.splitPoints
    ? Math.max(1, Math.round(input.points / list.length))
    : Math.max(1, input.points);
  const existing = list.filter((i) => i.id);
  const fresh = list.filter((i) => !i.id);

  for (const [index, item] of existing.entries()) {
    const { error } = await supabase
      .from("tanafas_indicators")
      .update({ title: item.title, points: base, order_index: index + 1, is_active: true })
      .eq("id", item.id!);
    if (error) throw wrapError(error);
  }
  if (fresh.length) {
    const { error } = await supabase.from("tanafas_indicators").insert(
      fresh.map((item, index) => ({
        outcome_id: outcomeId!,
        title: item.title,
        description: null,
        points: base,
        order_index: existing.length + index + 1,
        is_active: true,
        created_by: input.userId ?? null,
      })),
    );
    if (error) throw wrapError(error);
  }
  return outcomeId!;
}

/** حذف مؤشر واحد من ناتج التعلم */
export async function deleteIndicator(id: string) {
  const { error } = await supabase.from("tanafas_indicators").delete().eq("id", id);
  if (error) throw error;
}

/** عدد سجلات الرصد المرتبطة بعنصر قبل الحذف */
export async function countAchievementsFor(
  scope: { subjectId?: string; subdomainId?: string; outcomeId?: string; indicatorId?: string },
  data: TanafasData,
) {
  const outcomeIds = new Set(
    data.outcomes
      .filter(
        (o) =>
          (scope.outcomeId ? o.id === scope.outcomeId : true) &&
          (scope.subdomainId ? o.subdomain_id === scope.subdomainId : true) &&
          (scope.subjectId ? o.subject_id === scope.subjectId : true),
      )
      .map((o) => o.id),
  );
  const indicatorIds = new Set(
    data.indicators
      .filter((i) =>
        scope.indicatorId ? i.id === scope.indicatorId : outcomeIds.has(i.outcome_id),
      )
      .map((i) => i.id),
  );
  return data.achievements.filter((a) => indicatorIds.has(a.indicator_id)).length;
}

export async function deleteCatalogRow(table: TableName, id: string) {
  const { error } = await supabase.from(table).delete().eq("id", id);
  if (error) throw error;
}

export async function saveTanafasSettings(input: {
  id: string;
  levels: TanafasLevel[];
  quotes: string[];
  userId?: string | undefined;
}) {
  const payload = {
    levels: input.levels as unknown as never,
    quotes: input.quotes as unknown as never,
    updated_by: input.userId ?? null,
  };
  const { error } = input.id
    ? await supabase.from("tanafas_settings").update(payload).eq("id", input.id)
    : await supabase.from("tanafas_settings").insert(payload);
  if (error) throw error;
}

// ================= الحسابات =================
/**
 * قاموس تعريفات تنافس (مصدر حساب واحد للشاشة والتقرير والطباعة وExcel):
 * - الكون: طلاب الصفين الثالث والسادس النشطون فقط (النطاق المستهدف)،
 *   ومحتوى مفعّل فقط (مادة/مجال فرعي/ناتج/مؤشر) مربوط بالصفين المستهدفين
 *   أو بلا صف «عام» لهما وحدهما؛ ناتج بصف محدد لا يُحسب إلا لطلاب صفه،
 *   وطالب أي صف آخر لا يدخل مقامًا ولا بسطًا ولا ترتيبًا.
 * - اكتمال القياس = أزواج (طالب×مؤشر) مرصودة صحيحة ÷ الأزواج المطلوبة
 *   (مجموع طلاب صف كل مؤشر)، فلا تتجاوز 100 ولا تستحيل.
 * - عدّ النواتج بعددها الحقيقي: الناتج الواحد = 1 مهما كان عدد طلابه،
 *   ولا تُعرض أزواج (طالب×ناتج) باسم «نواتج» أبدًا؛ أعداد الطلاب تحمل
 *   اسم «طالب» صراحة. «ناتج مكتمل القياس» رُصدت كل مؤشراته لجميع طلاب
 *   صفه النشطين، و«ناتج متقن» اكتمل قياسه وأتقنه 90% فأكثر من طلابه.
 *   تصنيف النواتج تقسيم كامل لا يضيع منه ناتج: متقن + مكتمل غير متقن
 *   + لم يكتمل قياسه = إجمالي النواتج. المؤشر الرئيس «الإتقان من إجمالي
 *   النواتج» = متقنة ÷ الإجمالي، و«الإتقان من المكتمل قياسه» = متقنة ÷
 *   مكتملة ولا يُعرض أبدًا باسم عام. اكتمال قياس النواتج = مكتملة ÷ الإجمالي.
 * - كل نسبة تُعرض مع بسطها ومقامها بجانبها («15 من 73»)، في الشاشة
 *   والتقرير والطباعة وExcel. مشاركة الطلاب = طلاب رُصد لهم مؤشر واحد
 *   فأكثر ÷ الطلاب النشطين في النطاق.
 * - إتقان الطالب للناتج: رُصدت كل مؤشراته وكلها ≥80% من مقياسها
 *   (4/5 أو 8/10 يدويًا). «يحتاج دعمًا» من رُصد له تقييم أقل من 3 على
 *   مقياس 1–5 (أقل من 60%؛ وما يعادلها يدويًا أقل من 6 على مقياس 1–10)،
 *   فتقييم 3 لا يدخل الدعم بل «قريب من الإتقان» إن اكتمل قياسه، ومن لم
 *   تكتمل مؤشراته «لم يكتمل قياسه» ولا يذوب في الضعيف.
 * - نقاط الطالب مجموع تحفيزي كما هي تاريخيًا، لكن ترتيب الفصول بالإتقان
 *   ثم اكتمال القياس ثم متوسط النقاط، لا بالمجموع الذي يتوّج الأكبر عددًا.
 * - نقاط المعلم = مجموع النقاط الفعلية التي رصدها، وعمليات الرصد عددها.
 * - النسب بخانة عشرية واحدة، والمقام صفر يعرض «—» لا 0%.
 */
export const MASTERY_RATIO = 0.8;
/** حد الدعم: تقييم أقل من 3/5 (أقل من 60%)؛ يدويًا أقل من 6/10 */
export const SUPPORT_RATIO = 0.6;
/** الناتج متقن إن اكتمل قياسه وأتقنه هذا الحد فأكثر من طلابه */
export const OUTCOME_MASTERY_STUDENT_RATE = 90;
export const CLASS_MASTERY_BADGE = { mastery: 90, coverage: 90 } as const;

export function percent(part: number, whole: number): number | null {
  if (!whole) return null;
  return Math.round((part / whole) * 1000) / 10;
}
export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${Number.isInteger(value) ? value : value.toFixed(1)}%`;
}
/** نسبة تقييم مؤشر من مقياسه: 1-5 تقييم، و6-10 يدوي */
export function scoreRatio(points: number): number {
  return points > 5 ? points / 10 : points / 5;
}
export function isMasteredScore(points: number): boolean {
  return scoreRatio(points) >= MASTERY_RATIO;
}
export function isSupportScore(points: number): boolean {
  return scoreRatio(points) < SUPPORT_RATIO;
}

export function levelFor(points: number, levels: TanafasLevel[]) {
  const sorted = [...levels].sort((a, b) => a.min - b.min);
  let current = sorted[0] ?? defaultLevels[0]!;
  for (const level of sorted) if (points >= level.min) current = level;
  return current;
}

export type TanafasFilters = {
  stageId?: string | undefined;
  gradeId?: string | undefined;
  subjectId?: string | undefined;
  classId?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
};

export type StudentStat = {
  id: string; name: string; number: string; classId: string | null;
  className: string; gradeName: string; gradeId: string | null;
  points: number; achieved: number; bySubject: Record<string, number>;
  rank: number; masteredOutcomes: number; supportOutcomes: number; nearOutcomes: number;
  unmeasuredOutcomes: number; requiredIndicators: number;
  completionRate: number | null; masteryRate: number | null;
  masteryOfMeasuredRate: number | null; measuredOutcomes: number; totalOutcomes: number;
};
export type ClassStat = {
  id: string; name: string; points: number; achieved: number; members: number;
  participants: number; average: number; top: string; rank: number;
  mastered: number; support: number; near: number; unmeasured: number;
  supportStudents: number; measuredPairs: number; totalPairs: number;
  masteryRate: number | null; masteryOfMeasuredRate: number | null; coverageRate: number | null;
  completionRate: number | null; isMasteredClass: boolean;
};
export type TeacherStat = {
  id: string; name: string; points: number; records: number; students: number; rank: number;
};
export type SupportEntry = {
  studentId: string; studentName: string; className: string; gradeName: string;
  outcomeId: string; outcomeTitle: string; subjectName: string;
  weakestScore: number; recordedIndicators: number; totalIndicators: number;
};

/** مراكز مشتركة عند التعادل: 1،1،3 */
function assignRanks<T>(rows: T[], key: (r: T) => string, set: (r: T, rank: number) => void) {
  let rank = 0; let prev = "";
  rows.forEach((row, i) => {
    const k = key(row);
    if (k !== prev) { rank = i + 1; prev = k; }
    set(row, rank);
  });
}

export function computeTanafas(data: TanafasData, filters: TanafasFilters = {}) {
  const subjectById = new Map(data.subjects.map((s) => [s.id, s]));
  const subdomainById = new Map(data.subdomains.map((s) => [s.id, s]));
  const outcomeById = new Map(data.outcomes.map((o) => [o.id, o]));
  const indicatorById = new Map(data.indicators.map((i) => [i.id, i]));
  const studentById = new Map(data.students.map((s) => [s.id, s]));

  const outcomeActive = (o: TanafasOutcome) =>
    o.is_active &&
    (subjectById.get(o.subject_id)?.is_active ?? false) &&
    (!o.subdomain_id || (subdomainById.get(o.subdomain_id)?.is_active ?? false));
  // مستويات كل مادة مرة واحدة: العلوم سادس فقط، وغير المعدّة من نواتجها
  const levelsBySubject = new Map(
    data.subjects.map((subject) => [subject.id, subjectTargetLevelsFor(data, subject.id)]),
  );
  const outcomeInScope = (o: TanafasOutcome) => {
    if (!outcomeActive(o)) return false;
    // ناتج مربوط بصف غير مستهدف في مادته خارج الكون (ناتج علوم ثالث مثلًا)
    if (!isSubjectTargetOutcome(subjectById.get(o.subject_id)?.name, o, data.grades, {
      outcomeLevels: outcomeLevelsForSubject(data, o.subject_id),
    })) return false;
    if (filters.subjectId && o.subject_id !== filters.subjectId) return false;
    if (filters.gradeId && o.grade_id && o.grade_id !== filters.gradeId) return false;
    if (filters.stageId && o.grade_id) {
      const grade = data.grades.find((g) => g.id === o.grade_id);
      if (!grade || grade.stage_id !== filters.stageId) return false;
    }
    return true;
  };
  const scopedOutcomes = data.outcomes.filter(outcomeInScope);
  const scopedOutcomeIds = new Set(scopedOutcomes.map((o) => o.id));
  const scopedIndicators = data.indicators.filter(
    (i) => i.is_active && scopedOutcomeIds.has(i.outcome_id),
  );
  const scopedIndicatorIds = new Set(scopedIndicators.map((i) => i.id));
  const indicatorsOfOutcome = new Map<string, TanafasIndicator[]>();
  for (const i of scopedIndicators) {
    const list = indicatorsOfOutcome.get(i.outcome_id) ?? [];
    list.push(i); indicatorsOfOutcome.set(i.outcome_id, list);
  }
  // ناتج بلا مؤشرات مفعّلة لا يدخل كون الإتقان
  const measurableOutcomes = scopedOutcomes.filter((o) => indicatorsOfOutcome.has(o.id));

  const inClassScope = (s: TanafasStudent) => !filters.classId || s.class_id === filters.classId;
  // المقام دائمًا طلاب الصفين الثالث والسادس النشطون؛ فلتر صف/مرحلة يضيّق
  // داخل النطاق فقط، وفلتر بصف غير مستهدف يعطي صفرًا صريحًا لا المدرسة كلها.
  // فلتر مادة واحدة يضيّق المقام لصفوفها المستهدفة (علوم = سادس فقط)،
  // وبلا فلتر مادة يبقى الكون العام ثالثًا وسادسًا
  const filterSubjectLevels = filters.subjectId
    ? (levelsBySubject.get(filters.subjectId) ?? [...TANAFAS_TARGET_GRADE_LEVELS])
    : null;
  const scopedStudents = data.students.filter(
    (s) =>
      isTanafasTargetStudent(s, data.grades) &&
      (!filterSubjectLevels ||
        filterSubjectLevels.includes(studentGradeLevel(s, data.grades) ?? -1)) &&
      inClassScope(s) &&
      (!filters.gradeId || s.grade_id === filters.gradeId) &&
      (!filters.stageId ||
        data.grades.find((g) => g.id === s.grade_id)?.stage_id === filters.stageId),
  );
  const scopedStudentIds = new Set(scopedStudents.map((s) => s.id));
  // الناتج العام يطبق على صفوف مادته المستهدفة فقط: عام العلوم للسادس
  // وحده، فلا يدخل طالب الثالث في مقام العلوم أبدًا
  const outcomeAppliesTo = (o: TanafasOutcome, s: TanafasStudent) =>
    (levelsBySubject.get(o.subject_id) ?? [...TANAFAS_TARGET_GRADE_LEVELS]).includes(
      studentGradeLevel(s, data.grades) ?? -1,
    ) &&
    (!o.grade_id || s.grade_id === o.grade_id);

  // سجلات صحيحة فقط: طالب نشط في النطاق، مؤشر مفعّل، صف الطالب يطابق صف الناتج
  const seenPair = new Set<string>();
  const achievements = data.achievements.filter((a) => {
    if (!scopedIndicatorIds.has(a.indicator_id)) return false;
    const student = studentById.get(a.student_id);
    if (!student || !scopedStudentIds.has(student.id)) return false;
    const indicator = indicatorById.get(a.indicator_id)!;
    const outcome = outcomeById.get(indicator.outcome_id)!;
    if (!outcomeAppliesTo(outcome, student)) return false;
    const day = a.achieved_at.slice(0, 10);
    if (filters.from && day < filters.from) return false;
    if (filters.to && day > filters.to) return false;
    const pair = `${a.student_id}|${a.indicator_id}`;
    if (seenPair.has(pair)) return false;
    seenPair.add(pair);
    return true;
  });
  const recordOf = new Map(achievements.map((a) => [`${a.student_id}|${a.indicator_id}`, a]));

  // حالة ناتج لكل طالب
  type OutcomeState = "mastered" | "support" | "near" | "unmeasured";
  const stateOf = (s: TanafasStudent, o: TanafasOutcome): { state: OutcomeState; weakest: number; recorded: number } => {
    const inds = indicatorsOfOutcome.get(o.id) ?? [];
    let recorded = 0; let weakest = Infinity; let support = false; let belowMastery = false;
    for (const ind of inds) {
      const rec = recordOf.get(`${s.id}|${ind.id}`);
      if (!rec) continue;
      recorded++;
      weakest = Math.min(weakest, rec.points);
      if (isSupportScore(rec.points)) support = true;
      if (!isMasteredScore(rec.points)) belowMastery = true;
    }
    if (support) return { state: "support", weakest, recorded };
    if (recorded === inds.length && inds.length > 0)
      return { state: belowMastery ? "near" : "mastered", weakest, recorded };
    return { state: "unmeasured", weakest: recorded ? weakest : 0, recorded };
  };

  const supportList: SupportEntry[] = [];
  let totalMastered = 0, totalSupport = 0, totalNear = 0, totalUnmeasured = 0;
  const studentMap = new Map<string, StudentStat>();
  for (const s of scopedStudents) {
    let mastered = 0, support = 0, near = 0, unmeasured = 0, required = 0;
    for (const o of measurableOutcomes) {
      if (!outcomeAppliesTo(o, s)) continue;
      required += indicatorsOfOutcome.get(o.id)?.length ?? 0;
      const { state, weakest, recorded } = stateOf(s, o);
      if (state === "mastered") mastered++;
      else if (state === "support") {
        support++;
        supportList.push({
          studentId: s.id, studentName: s.full_name,
          className: s.class_name, gradeName: s.grade_name,
          outcomeId: o.id, outcomeTitle: o.title,
          subjectName: subjectById.get(o.subject_id)?.name ?? "",
          weakestScore: weakest, recordedIndicators: recorded,
          totalIndicators: indicatorsOfOutcome.get(o.id)?.length ?? 0,
        });
      } else if (state === "near") near++;
      else unmeasured++;
    }
    totalMastered += mastered; totalSupport += support; totalNear += near; totalUnmeasured += unmeasured;
    studentMap.set(s.id, {
      id: s.id, name: s.full_name, number: s.student_number, classId: s.class_id,
      className: s.class_name, gradeName: s.grade_name, gradeId: s.grade_id,
      points: 0, achieved: 0, bySubject: {}, rank: 0,
      masteredOutcomes: mastered, supportOutcomes: support, nearOutcomes: near, unmeasuredOutcomes: unmeasured,
      requiredIndicators: required, completionRate: null,
      masteryRate: percent(mastered, mastered + support + near + unmeasured),
      masteryOfMeasuredRate: percent(mastered, mastered + support + near),
      measuredOutcomes: mastered + support + near,
      totalOutcomes: mastered + support + near + unmeasured,
    });
  }
  for (const a of achievements) {
    const stat = studentMap.get(a.student_id);
    if (!stat) continue;
    stat.points += a.points;
    stat.achieved += 1;
    const subject = outcomeById.get(indicatorById.get(a.indicator_id)!.outcome_id)?.subject_id ?? "";
    stat.bySubject[subject] = (stat.bySubject[subject] ?? 0) + a.points;
  }
  for (const stat of studentMap.values())
    stat.completionRate = percent(stat.achieved, stat.requiredIndicators);

  const students = [...studentMap.values()].sort(
    (a, b) => b.points - a.points || b.achieved - a.achieved || a.name.localeCompare(b.name, "ar"),
  );
  assignRanks(students, (s) => `${s.points}|${s.achieved}`, (s, r) => { s.rank = r; });
  supportList.sort((a, b) => a.weakestScore - b.weakestScore || a.studentName.localeCompare(b.studentName, "ar"));

  const classMap = new Map<string, ClassStat & { requiredPairs: number }>();
  for (const s of students) {
    if (!s.classId) continue;
    const label = [s.gradeName, s.className].filter(Boolean).join(" / ") || s.className;
    const row = classMap.get(s.classId) ?? {
      id: s.classId, name: label, points: 0, achieved: 0, members: 0, participants: 0,
      average: 0, top: "", rank: 0, mastered: 0, support: 0, near: 0, unmeasured: 0,
      supportStudents: 0, measuredPairs: 0, totalPairs: 0,
      masteryRate: null, masteryOfMeasuredRate: null, coverageRate: null, completionRate: null,
      isMasteredClass: false, requiredPairs: 0,
    };
    row.points += s.points; row.achieved += s.achieved; row.members += 1;
    row.mastered += s.masteredOutcomes; row.support += s.supportOutcomes; row.near += s.nearOutcomes;
    row.unmeasured += s.unmeasuredOutcomes; row.requiredPairs += s.requiredIndicators;
    if (s.supportOutcomes > 0) row.supportStudents += 1;
    if (s.achieved > 0) row.participants += 1;
    if (!row.top && s.points > 0) row.top = s.name;
    classMap.set(s.classId, row);
  }
  const classes = [...classMap.values()]
    .map((c) => {
      const measuredPairs = c.mastered + c.support + c.near;
      const totalPairs = measuredPairs + c.unmeasured;
      const masteryOfMeasuredRate = percent(c.mastered, measuredPairs);
      const masteryRate = percent(c.mastered, totalPairs);
      const coverageRate = percent(measuredPairs, totalPairs);
      return {
        ...c,
        measuredPairs, totalPairs,
        average: c.members ? Math.round((c.points / c.members) * 10) / 10 : 0,
        masteryRate, masteryOfMeasuredRate, coverageRate,
        completionRate: percent(c.achieved, c.requiredPairs),
        isMasteredClass:
          (masteryOfMeasuredRate ?? 0) >= CLASS_MASTERY_BADGE.mastery &&
          (coverageRate ?? 0) >= CLASS_MASTERY_BADGE.coverage,
      };
    })
    .sort((a, b) =>
      (b.masteryRate ?? -1) - (a.masteryRate ?? -1) ||
      (b.coverageRate ?? -1) - (a.coverageRate ?? -1) ||
      b.average - a.average || a.name.localeCompare(b.name, "ar"));
  assignRanks(classes, (c) => `${c.masteryRate}|${c.coverageRate}|${c.average}`, (c, r) => { c.rank = r; });

  const perIndicator = scopedIndicators
    .map((indicator) => {
      const outcome = outcomeById.get(indicator.outcome_id)!;
      const scopeStudents = scopedStudents.filter((s) => outcomeAppliesTo(outcome, s));
      const rows = scopeStudents
        .map((s) => recordOf.get(`${s.id}|${indicator.id}`))
        .filter((a): a is TanafasAchievement => Boolean(a));
      const covered = rows.length;
      const total = scopeStudents.length;
      const mastered = rows.filter((a) => isMasteredScore(a.points)).length;
      const support = rows.filter((a) => isSupportScore(a.points)).length;
      const grade = data.grades.find((g) => g.id === outcome.grade_id);
      const byClass = new Map<string, { name: string; covered: number; total: number }>();
      for (const s of scopeStudents) {
        if (!s.class_id) continue;
        const label = [s.grade_name, s.class_name].filter(Boolean).join(" / ") || "—";
        const row = byClass.get(s.class_id) ?? { name: label, covered: 0, total: 0 };
        row.total += 1;
        if (recordOf.has(`${s.id}|${indicator.id}`)) row.covered += 1;
        byClass.set(s.class_id, row);
      }
      const classBreakdown = [...byClass.values()].sort((a, b) => a.name.localeCompare(b.name, "ar"));
      return {
        id: indicator.id, title: indicator.title, points: indicator.points,
        outcome: outcome.title, outcomeId: outcome.id,
        subject: subjectById.get(outcome.subject_id)?.name ?? "",
        grade: grade?.name ?? "عام",
        count: covered, covered, total,
        recordedPoints: rows.reduce((sum, a) => sum + a.points, 0),
        rate: percent(covered, total),
        mastered, support, near: covered - mastered - support, unmeasured: total - covered,
        masteryRate: percent(mastered, total),
        masteryOfMeasuredRate: percent(mastered, covered),
        status: (covered === 0 ? "none" : total > 0 && covered >= total ? "done" : "follow") as "done" | "follow" | "none",
        classBreakdown,
        pendingClasses: classBreakdown.filter((c) => c.covered < c.total),
      };
    })
    .sort((a, b) => (a.rate ?? 101) - (b.rate ?? 101) || b.covered - a.covered);
  const indicatorStatus = {
    done: perIndicator.filter((i) => i.status === "done"),
    follow: perIndicator.filter((i) => i.status === "follow"),
    none: perIndicator.filter((i) => i.status === "none"),
  };

  const perOutcome = measurableOutcomes
    .map((o) => {
      const scope = scopedStudents.filter((s) => outcomeAppliesTo(o, s));
      const totalIndicators = indicatorsOfOutcome.get(o.id)?.length ?? 0;
      let mastered = 0, support = 0, near = 0, unmeasured = 0;
      const pendingStudents: {
        studentId: string; studentName: string; className: string; gradeName: string;
        recordedIndicators: number; totalIndicators: number;
      }[] = [];
      for (const s of scope) {
        const { state, recorded } = stateOf(s, o);
        if (state === "mastered") mastered++;
        else if (state === "support") support++;
        else if (state === "near") near++;
        else unmeasured++;
        if (recorded < totalIndicators)
          pendingStudents.push({
            studentId: s.id, studentName: s.full_name,
            className: s.class_name, gradeName: s.grade_name,
            recordedIndicators: recorded, totalIndicators,
          });
      }
      pendingStudents.sort(
        (a, b) =>
          a.className.localeCompare(b.className, "ar") ||
          a.studentName.localeCompare(b.studentName, "ar"),
      );
      // الناتج يُحسب واحدًا: مكتمل إن رُصد لجميع طلاب صفه، ومتقن إن أتقنه 90% فأكثر منهم
      const complete = scope.length > 0 && pendingStudents.length === 0;
      const studentMasteryRate = percent(mastered, scope.length);
      return {
        id: o.id, title: o.title, subject: subjectById.get(o.subject_id)?.name ?? "",
        grade: data.grades.find((g) => g.id === o.grade_id)?.name ?? "عام",
        total: scope.length, mastered, support, near, unmeasured,
        pendingStudents, pendingCount: pendingStudents.length,
        complete,
        masteredOutcome:
          complete && (studentMasteryRate ?? 0) >= OUTCOME_MASTERY_STUDENT_RATE,
        studentMasteryRate,
        measuredStudents: mastered + support + near,
        masteryRate: percent(mastered, scope.length),
        masteryOfMeasuredRate: percent(mastered, mastered + support + near),
        coverageRate: percent(mastered + support + near, scope.length),
      };
    })
    .sort((a, b) => (a.masteryRate ?? 101) - (b.masteryRate ?? 101));
  const pendingOutcomes = perOutcome
    .filter((o) => !o.complete)
    .sort((a, b) => b.pendingCount - a.pendingCount || a.title.localeCompare(b.title, "ar"));
  const completeOutcomes = perOutcome.filter((o) => o.complete).length;
  const masteredOutcomes = perOutcome.filter((o) => o.masteredOutcome).length;

  const perSubject = data.subjects
    .filter((s) => s.is_active)
    .map((subject) => {
      const rows = achievements.filter(
        (a) => outcomeById.get(indicatorById.get(a.indicator_id)!.outcome_id)?.subject_id === subject.id,
      );
      const targetGradeLevels = levelsBySubject.get(subject.id) ?? [...TANAFAS_TARGET_GRADE_LEVELS];
      return {
        id: subject.id, name: subject.name, icon: subject.icon,
        points: rows.reduce((sum, a) => sum + a.points, 0), count: rows.length,
        // مقام المادة وحدها: صفوفها المستهدفة وطلابها، لا الكون العام
        targetGradeLevels,
        scopeLabel: scopeLabelForLevels(targetGradeLevels),
        targetStudents: scopedStudents.filter((s) =>
          targetGradeLevels.includes(studentGradeLevel(s, data.grades) ?? -1),
        ).length,
        outcomes: measurableOutcomes.filter((o) => o.subject_id === subject.id).length,
      };
    })
    .sort((a, b) => b.points - a.points);

  const teacherMap = new Map<string, { name: string; points: number; records: number; students: Set<string> }>();
  for (const a of achievements) {
    const key = a.teacher_id || a.teacher_name || "—";
    const row = teacherMap.get(key) ?? { name: a.teacher_name || "—", points: 0, records: 0, students: new Set<string>() };
    row.points += a.points;
    row.records += 1;
    row.students.add(a.student_id);
    if (!row.name || row.name === "—") row.name = a.teacher_name || row.name;
    teacherMap.set(key, row);
  }
  const perTeacher: TeacherStat[] = [...teacherMap.entries()]
    .map(([id, t]) => ({ id, name: t.name, points: t.points, records: t.records, students: t.students.size, rank: 0 }))
    .sort((a, b) => b.points - a.points || b.records - a.records || a.name.localeCompare(b.name, "ar"));
  assignRanks(perTeacher, (t) => `${t.points}|${t.records}`, (t, r) => { t.rank = r; });

  const participants = students.filter((s) => s.achieved > 0).length;
  const requiredPairs = students.reduce((sum, s) => sum + s.requiredIndicators, 0);
  const measuredPairs = totalMastered + totalSupport + totalNear;
  const totalOutcomePairs = measuredPairs + totalUnmeasured;

  return {
    students, classes, perIndicator, indicatorStatus, perOutcome, pendingOutcomes, perSubject, perTeacher,
    achievements, scopedIndicators, supportList,
    totals: {
      // كل أعداد الطلاب هنا من الصفين الثالث والسادس فقط
      scopeLabel: TANAFAS_SCOPE_LABEL,
      students: students.length,
      participants,
      indicators: scopedIndicators.length,
      outcomes: measurableOutcomes.length,
      points: students.reduce((sum, s) => sum + s.points, 0),
      achieved: achievements.length,
      requiredPairs,
      participationRate: percent(participants, students.length),
      completionRate: percent(achievements.length, requiredPairs),
      // عدّ النواتج الحقيقي: الناتج الواحد = 1
      totalOutcomes: measurableOutcomes.length,
      completeOutcomes,
      incompleteOutcomes: measurableOutcomes.length - completeOutcomes,
      masteredOutcomes,
      completeNotMasteredOutcomes: completeOutcomes - masteredOutcomes,
      outcomeMasteryRate: percent(masteredOutcomes, measurableOutcomes.length),
      outcomeMasteryOfCompleteRate: percent(masteredOutcomes, completeOutcomes),
      outcomeCoverageRate: percent(completeOutcomes, measurableOutcomes.length),
      // أزواج طالب×ناتج بأسمائها الصريحة، لا تُعرض باسم نواتج
      masteredPairs: totalMastered,
      supportPairs: totalSupport,
      nearPairs: totalNear,
      unmeasuredPairs: totalUnmeasured,
      supportStudents: new Set(supportList.map((e) => e.studentId)).size,
      studentMasteryRate: percent(totalMastered, totalOutcomePairs),
      studentMasteryOfMeasuredRate: percent(totalMastered, measuredPairs),
      measuredPairs,
      totalOutcomePairs,
      studentCoverageRate: percent(measuredPairs, totalOutcomePairs),
    },
  };
}

export type TanafasComputed = ReturnType<typeof computeTanafas>;

/** الشارات التي حققها الطالب حسب شروط المدير */
export function earnedBadges(stat: StudentStat | undefined, badges: TanafasBadge[]) {
  if (!stat) return [];
  return badges.filter((badge) => {
    if (!badge.is_active) return false;
    if (badge.condition_type === "first") return stat.achieved >= 1;
    if (badge.condition_type === "indicators") return stat.achieved >= badge.threshold;
    if (badge.condition_type === "points") return stat.points >= badge.threshold;
    if (badge.condition_type === "subject_points")
      return badge.subject_id ? (stat.bySubject[badge.subject_id] ?? 0) >= badge.threshold : false;
    return false;
  });
}
