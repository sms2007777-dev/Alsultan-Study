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
  id: string;
  name: string;
  number: string;
  classId: string | null;
  className: string;
  gradeName: string;
  points: number;
  achieved: number;
  bySubject: Record<string, number>;
};

export type ClassStat = {
  id: string;
  name: string;
  points: number;
  achieved: number;
  members: number;
  participants: number;
  average: number;
  top: string;
};
/** إحصاء رصْد المعلم: مجموع النقاط التي رصدها وعدد السجلات والطلاب المغطَّين */
export type TeacherStat = {
  id: string;
  name: string;
  points: number;
  records: number;
  students: number;
};

/** تحويل بيانات البرنامج إلى إحصائيات جاهزة للعرض */
export function computeTanafas(data: TanafasData, filters: TanafasFilters = {}) {
  const indicatorById = new Map(data.indicators.map((i) => [i.id, i]));
  const outcomeById = new Map(data.outcomes.map((o) => [o.id, o]));

  const indicatorInScope = (indicatorId: string) => {
    const indicator = indicatorById.get(indicatorId);
    if (!indicator) return false;
    const outcome = outcomeById.get(indicator.outcome_id);
    if (!outcome) return false;
    if (filters.subjectId && outcome.subject_id !== filters.subjectId) return false;
    if (filters.gradeId && outcome.grade_id && outcome.grade_id !== filters.gradeId) return false;
    if (filters.stageId && outcome.grade_id) {
      const grade = data.grades.find((g) => g.id === outcome.grade_id);
      if (!grade || grade.stage_id !== filters.stageId) return false;
    }
    return true;
  };

  const scopedIndicators = data.indicators.filter((i) => indicatorInScope(i.id));
  const achievements = data.achievements.filter((a) => {
    if (!indicatorInScope(a.indicator_id)) return false;
    const day = a.achieved_at.slice(0, 10);
    if (filters.from && day < filters.from) return false;
    if (filters.to && day > filters.to) return false;
    if (filters.classId && a.class_id !== filters.classId) return false;
    return true;
  });

  const subjectOf = (indicatorId: string) => {
    const indicator = indicatorById.get(indicatorId);
    const outcome = indicator ? outcomeById.get(indicator.outcome_id) : undefined;
    return outcome?.subject_id ?? "";
  };

  const studentMap = new Map<string, StudentStat>();
  for (const s of data.students) {
    if (filters.classId && s.class_id !== filters.classId) continue;
    studentMap.set(s.id, {
      id: s.id,
      name: s.full_name,
      number: s.student_number,
      classId: s.class_id,
      className: s.class_name,
      gradeName: s.grade_name,
      points: 0,
      achieved: 0,
      bySubject: {},
    });
  }
  for (const a of achievements) {
    const stat = studentMap.get(a.student_id);
    if (!stat) continue;
    stat.points += a.points;
    stat.achieved += 1;
    const subject = subjectOf(a.indicator_id);
    stat.bySubject[subject] = (stat.bySubject[subject] ?? 0) + a.points;
  }

  const students = [...studentMap.values()].sort(
    (a, b) => b.points - a.points || b.achieved - a.achieved || a.name.localeCompare(b.name, "ar"),
  );

  const classMap = new Map<string, ClassStat>();
  for (const s of students) {
    if (!s.classId) continue;
    const label = [s.gradeName, s.className].filter(Boolean).join(" / ") || s.className;
    const row = classMap.get(s.classId) ?? {
      id: s.classId,
      name: label,
      points: 0,
      achieved: 0,
      members: 0,
      participants: 0,
      average: 0,
      top: "",
    };
    row.points += s.points;
    row.achieved += s.achieved;
    row.members += 1;
    if (s.points > 0) row.participants += 1;
    if (!row.top && s.points > 0) row.top = s.name;
    classMap.set(s.classId, row);
  }
  const classes = [...classMap.values()]
    .map((c) => ({ ...c, average: c.members ? Math.round((c.points / c.members) * 10) / 10 : 0 }))
    .sort((a, b) => b.points - a.points || b.average - a.average);

  const studentGrade = new Map(data.students.map((s) => [s.id, s.grade_id]));
  const perIndicator = scopedIndicators
    .map((indicator) => {
      const outcome = outcomeById.get(indicator.outcome_id);
      const rows = achievements.filter((a) => a.indicator_id === indicator.id);
      const count = rows.length;
      const recordedPoints = rows.reduce((sum, a) => sum + a.points, 0);
      const coveredIds = new Set(rows.map((a) => a.student_id));
      const grade = data.grades.find((g) => g.id === outcome?.grade_id);
      const subject = data.subjects.find((s) => s.id === outcome?.subject_id);
      // نطاق المؤشر: طلاب صف الناتج عند تحديده، وإلا كل الطلاب — حتى لا تُحسب نسبة الرصد على صفوف لا يخصها الناتج
      const scopeStudents = students.filter(
        (s) => !outcome?.grade_id || studentGrade.get(s.id) === outcome.grade_id,
      );
      const covered = scopeStudents.filter((s) => coveredIds.has(s.id)).length;
      const total = scopeStudents.length;
      const rate = total ? Math.round((covered / total) * 100) : 0;
      // حالة المؤشر: منجز بالكامل (رُصد لجميع طلاب النطاق) / يحتاج متابعة / لم يُرصد
      const status: "done" | "follow" | "none" =
        count === 0 ? "none" : total > 0 && covered >= total ? "done" : "follow";
      // تفصيل الفصول داخل النطاق لمعرفة أي فصل ما زال يحتاج متابعة
      const byClass = new Map<string, { name: string; covered: number; total: number }>();
      for (const s of scopeStudents) {
        if (!s.classId) continue;
        const label = [s.gradeName, s.className].filter(Boolean).join(" / ") || s.className || "—";
        const row = byClass.get(s.classId) ?? { name: label, covered: 0, total: 0 };
        row.total += 1;
        if (coveredIds.has(s.id)) row.covered += 1;
        byClass.set(s.classId, row);
      }
      const classBreakdown = [...byClass.values()].sort((a, b) =>
        a.name.localeCompare(b.name, "ar"),
      );
      const pendingClasses = classBreakdown.filter((c) => c.covered < c.total);
      return {
        id: indicator.id,
        title: indicator.title,
        points: indicator.points,
        outcome: outcome?.title ?? "",
        subject: subject?.name ?? "",
        grade: grade?.name ?? "",
        count,
        covered,
        total,
        recordedPoints,
        rate,
        status,
        classBreakdown,
        pendingClasses,
      };
    })
    .sort((a, b) => b.count - a.count);

  const indicatorStatus = {
    done: perIndicator.filter((i) => i.status === "done"),
    follow: perIndicator.filter((i) => i.status === "follow"),
    none: perIndicator.filter((i) => i.status === "none"),
  };

  const perSubject = data.subjects
    .map((subject) => {
      const points = students.reduce((sum, s) => sum + (s.bySubject[subject.id] ?? 0), 0);
      const count = achievements.filter((a) => subjectOf(a.indicator_id) === subject.id).length;
      return { id: subject.id, name: subject.name, icon: subject.icon, points, count };
    })
    .sort((a, b) => b.points - a.points);

  // ترتيب المعلمين: نقطة واحدة لكل طالب مرصود في كل مؤشر (دون تكرار)
  const teacherMap = new Map<
    string,
    { name: string; points: number; records: number; students: Set<string>; pairs: Set<string> }
  >();
  for (const a of achievements) {
    const key = a.teacher_id || a.teacher_name || "—";
    const row = teacherMap.get(key) ?? {
      name: a.teacher_name || "—",
      points: 0,
      records: 0,
      students: new Set<string>(),
      pairs: new Set<string>(),
    };
    row.pairs.add(`${a.student_id}:${a.indicator_id}`);
    row.points = row.pairs.size;
    row.records += 1;
    row.students.add(a.student_id);
    if (!row.name || row.name === "—") row.name = a.teacher_name || row.name;
    teacherMap.set(key, row);
  }
  const perTeacher = [...teacherMap.entries()]
    .map(([id, t]) => ({
      id,
      name: t.name,
      points: t.points,
      records: t.records,
      students: t.students.size,
    }))
    .sort(
      (a, b) => b.points - a.points || b.records - a.records || a.name.localeCompare(b.name, "ar"),
    );

  const participants = students.filter((s) => s.points > 0).length;
  const totalPoints = students.reduce((sum, s) => sum + s.points, 0);
  const possible = students.length * scopedIndicators.length;

  return {
    students,
    classes,
    perIndicator,
    indicatorStatus,
    perSubject,
    perTeacher,
    achievements,
    scopedIndicators,
    totals: {
      students: students.length,
      participants,
      indicators: scopedIndicators.length,
      points: totalPoints,
      achieved: achievements.length,
      participationRate: students.length ? Math.round((participants / students.length) * 100) : 0,
      completionRate: possible ? Math.round((achievements.length / possible) * 100) : 0,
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
