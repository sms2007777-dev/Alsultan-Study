import { supabase } from "@/integrations/supabase/client";

/**
 * ربط المعلم بمادته وفصوله في «تنافس».
 *
 * مصدر الإسناد الوحيد هو جدول staff_class_assignments
 * (staff_id + subject_id + class_id) الذي تديره الإدارة من شاشة المعلمين
 * («إسناد احترافي: لكل مادة مجموعة فصول»). لا أسماء أشخاص هنا أبدًا:
 * معلم قد يأخذ مادة في فصل واحد فقط (مثل لغتي سادس ب) وزميله الفصل الآخر
 * (لغتي سادس أ)، ومعلم آخر المادة نفسها في الفصلين معًا — النموذج يمثّل
 * الحالات كلها لأن كل صف إسناد يربط مادة واحدة بفصل واحد.
 *
 * تنبيه بنيوي: subject_id في الإسناد يشير إلى جدول subjects، بينما نواتج
 * تنافس تشير إلى tanafas_subjects — لا مفتاح مشترك بينهما، فالربط يتم
 * بمطابقة اسم المادة بعد التطبيع والمرادفات. الإسناد الذي لا يطابق اسمه أي
 * مادة تنافس يظهر في unmatched ولا يمنح أي صلاحية رصد، حتى تُصحَّح التسمية
 * من الإدارة بدل فتح الرصد صامتًا على مادة خاطئة.
 */

export type AssignmentRow = {
  staff_id: string;
  class_id: string;
  subject_id: string | null;
};

export type CatalogSubject = { id: string; name: string };
export type TanafasSubjectRef = { id: string; name: string };

export type TeacherScopeGroup = {
  /** معرّف المادة في tanafas_subjects */
  tanafasSubjectId: string;
  subjectName: string;
  /** الفصول المسندة للمعلم في هذه المادة فقط */
  classIds: string[];
};

export type TeacherScope = {
  teacherId: string;
  groups: TeacherScopeGroup[];
  /** إسنادات بمادة لا تطابق أي مادة في تنافس (تحتاج تصحيح تسمية من الإدارة) */
  unmatched: { subjectName: string; classIds: string[] }[];
  /** إسنادات بلا مادة (رائد فصل/إسناد سريع) — لا تمنح رصدًا في تنافس */
  subjectlessClassIds: string[];
};

/** مرادفات أسماء المواد بين جدول subjects ومواد تنافس — مواد لا أشخاص */
const subjectAliases: string[][] = [
  ["لغتي", "اللغة العربية", "لغة عربية", "عربي"],
  ["رياضيات", "الرياضيات"],
  ["علوم", "العلوم"],
  ["إنجليزي", "انجليزي", "اللغة الإنجليزية", "لغة إنجليزية"],
  ["اجتماعيات", "الدراسات الاجتماعية", "دراسات اجتماعية"],
  ["إسلامية", "الدراسات الإسلامية", "دراسات إسلامية", "تربية إسلامية", "التربية الإسلامية"],
  ["فنية", "التربية الفنية", "تربية فنية"],
  ["بدنية", "التربية البدنية", "تربية بدنية", "التربية البدنية والدفاع عن النفس"],
  ["حاسب", "المهارات الرقمية", "مهارات رقمية", "تقنية", "التقنية الرقمية"],
  ["أسرية", "التربية الأسرية", "تربية أسرية", "المهارات الحياتية والأسرية"],
  ["قرآن", "القرآن الكريم", "قرآن كريم", "تلاوة"],
];

export function normalizeSubjectName(name: string): string {
  return name
    .trim()
    .replace(/[ً-ٰٟ]/g, "") // التشكيل
    .replace(/ـ/g, "") // التطويل
    .replace(/[إأآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .replace(/^ال/, "")
    .trim();
}

const aliasKeyByName = new Map<string, string>();
for (const group of subjectAliases) {
  const key = normalizeSubjectName(group[0]!);
  for (const alias of group) aliasKeyByName.set(normalizeSubjectName(alias), key);
}

/** مفتاح مقارنة موحّد لاسم المادة عبر الجدولين */
export function subjectNameKey(name: string): string {
  const normalized = normalizeSubjectName(name);
  return aliasKeyByName.get(normalized) ?? normalized;
}

export function subjectsMatch(a: string, b: string): boolean {
  return subjectNameKey(a) === subjectNameKey(b);
}

/** نطاق معلم واحد: مواده في تنافس وفصوله في كل مادة */
export function resolveTeacherScope(
  assignments: AssignmentRow[],
  catalogSubjects: CatalogSubject[],
  tanafasSubjects: TanafasSubjectRef[],
  teacherId: string,
): TeacherScope {
  const catalogById = new Map(catalogSubjects.map((s) => [s.id, s.name]));
  const groups = new Map<string, TeacherScopeGroup>();
  const unmatched = new Map<string, { subjectName: string; classIds: string[] }>();
  const subjectless = new Set<string>();

  for (const row of assignments) {
    if (row.staff_id !== teacherId) continue;
    if (!row.subject_id) {
      subjectless.add(row.class_id);
      continue;
    }
    const catalogName = catalogById.get(row.subject_id);
    if (!catalogName) {
      const entry = unmatched.get(row.subject_id) ?? {
        subjectName: "مادة غير معروفة في الإسناد",
        classIds: [],
      };
      if (!entry.classIds.includes(row.class_id)) entry.classIds.push(row.class_id);
      unmatched.set(row.subject_id, entry);
      continue;
    }
    const tanafasSubject = tanafasSubjects.find((s) => subjectsMatch(s.name, catalogName));
    if (!tanafasSubject) {
      const entry = unmatched.get(catalogName) ?? { subjectName: catalogName, classIds: [] };
      if (!entry.classIds.includes(row.class_id)) entry.classIds.push(row.class_id);
      unmatched.set(catalogName, entry);
      continue;
    }
    const group = groups.get(tanafasSubject.id) ?? {
      tanafasSubjectId: tanafasSubject.id,
      subjectName: tanafasSubject.name,
      classIds: [],
    };
    if (!group.classIds.includes(row.class_id)) group.classIds.push(row.class_id);
    groups.set(tanafasSubject.id, group);
  }

  return {
    teacherId,
    groups: [...groups.values()],
    unmatched: [...unmatched.values()],
    subjectlessClassIds: [...subjectless],
  };
}

export function scopeSubjectIds(scope: TeacherScope): string[] {
  return scope.groups.map((g) => g.tanafasSubjectId);
}

/** فصول المعلم في مادة تنافس محددة — فارغة إن لم تكن المادة مسندة له */
export function scopeClassIds(scope: TeacherScope, tanafasSubjectId: string): string[] {
  return scope.groups.find((g) => g.tanafasSubjectId === tanafasSubjectId)?.classIds ?? [];
}

/** كل فصول المعلم المسندة بأي مادة تنافس */
export function scopeAllClassIds(scope: TeacherScope): string[] {
  return [...new Set(scope.groups.flatMap((g) => g.classIds))];
}

export function canRecordInScope(
  scope: TeacherScope,
  tanafasSubjectId: string,
  classId: string | null,
): boolean {
  if (!classId) return false;
  return scopeClassIds(scope, tanafasSubjectId).includes(classId);
}

/**
 * حارس الحفظ: الإدارة (canManage) لها كامل الصلاحية، والمعلم لا يرصد إلا
 * مادته المسندة وفي فصوله المسندة فيها. يُستدعى قبل أي حفظ رصد/متابعة.
 */
export function assertRecordingAllowed(input: {
  isAdmin: boolean;
  scope: TeacherScope | null;
  tanafasSubjectId: string;
  classIds: (string | null)[];
  subjectName?: string | undefined;
}) {
  if (input.isAdmin) return;
  if (!input.scope || !input.scope.groups.length)
    throw new Error(
      "لا يوجد إسناد مادة وفصول لحسابك في تنافس — تواصل مع إدارة المدرسة لإسناد مادتك وفصولك من شاشة المعلمين.",
    );
  const allowed = scopeClassIds(input.scope, input.tanafasSubjectId);
  if (!allowed.length)
    throw new Error(
      `مادة «${input.subjectName ?? "المحددة"}» ليست مسندة لك — لا يمكنك الرصد إلا في مادتك المسندة.`,
    );
  const outside = [...new Set(input.classIds)].filter((id) => !id || !allowed.includes(id));
  if (outside.length)
    throw new Error(
      "يوجد طلاب من فصول غير مسندة لك في هذه المادة — أُلغي الرصد. الرصد مقصور على فصولك المسندة في المادة.",
    );
}

/** جلب إسنادات معلم واحد وكتالوج المواد وبناء نطاقه في تنافس */
export async function fetchTeacherScope(
  teacherId: string,
  tanafasSubjects: TanafasSubjectRef[],
): Promise<TeacherScope> {
  const [assignments, catalog] = await Promise.all([
    supabase
      .from("staff_class_assignments")
      .select("staff_id,class_id,subject_id")
      .eq("staff_id", teacherId),
    supabase.from("subjects").select("id,name"),
  ]);
  const error = assignments.error ?? catalog.error;
  if (error) throw error;
  return resolveTeacherScope(
    (assignments.data ?? []) as AssignmentRow[],
    (catalog.data ?? []) as CatalogSubject[],
    tanafasSubjects,
    teacherId,
  );
}
