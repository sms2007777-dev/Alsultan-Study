import { supabase } from "@/integrations/supabase/client";
import {
  isTanafasTargetGrade,
  isTanafasTargetOutcome,
  isTanafasTargetStudent,
  type TanafasData,
  type TanafasGrade,
} from "./tanafas-data";

/** خطة نافس — خطة تنفيذية لكل مادة مبنية على تحليل نواتج التعلم ومؤشراتها الفعلية */

export type NafesPlanItem = {
  id: string;
  subject_id: string;
  grade_id: string | null;
  class_id: string | null;
  teacher_id: string | null;
  outcome_id: string;
  indicator_id: string | null;
  current_level: string | null;
  target: string | null;
  week_label: string | null;
  day_label: string | null;
  plan_date: string | null;
  practices: string[];
  execution_result: string | null;
  completion_percent: number;
  corrective_actions: string | null;
  status: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type NafesPlanEvidence = {
  id: string;
  plan_item_id: string;
  file_path: string | null;
  file_name: string | null;
  file_type: string | null;
  execution_date: string | null;
  pre_score: number | null;
  post_score: number | null;
  note: string | null;
  uploaded_by: string | null;
  created_at: string;
};

export type NafesPractice = { id: string; name: string; order_index: number; is_active: boolean };

export const planStatusLabels: Record<string, string> = {
  planned: "مخطط",
  in_progress: "قيد التنفيذ",
  done: "مكتمل",
};

export const planStatusOrder = ["planned", "in_progress", "done"];

/** جلب بنود الخطة وشواهدها وقائمة الممارسات */
export async function getNafesPlanData() {
  const [items, evidence, practices] = await Promise.all([
    supabase.from("tanafas_plan_items").select("*").order("created_at", { ascending: false }),
    supabase.from("tanafas_plan_evidence").select("*").order("created_at", { ascending: false }),
    supabase.from("tanafas_plan_practices").select("*").eq("is_active", true).order("order_index"),
  ]);
  const first = [items, evidence, practices].find((r) => r.error);
  if (first?.error) throw first.error;
  return {
    items: (items.data ?? []) as NafesPlanItem[],
    evidence: (evidence.data ?? []) as NafesPlanEvidence[],
    practices: (practices.data ?? []) as NafesPractice[],
  };
}

export type NafesPlanData = Awaited<ReturnType<typeof getNafesPlanData>>;

export type PlanItemInput = {
  id?: string;
  subjectId: string;
  gradeId?: string | null;
  classId?: string | null;
  teacherId?: string | null;
  outcomeId: string;
  indicatorId?: string | null;
  currentLevel?: string | null;
  target?: string | null;
  weekLabel?: string | null;
  dayLabel?: string | null;
  planDate?: string | null;
  practices?: string[];
  executionResult?: string | null;
  completionPercent?: number;
  correctiveActions?: string | null;
  status?: string;
  userId?: string | undefined;
};

/** كل خطة مستقلة بمادتها وصفها، والناتج هو مصدر نطاقها. */
export function validatePlanScope(
  input: Pick<PlanItemInput, "subjectId" | "gradeId" | "classId" | "outcomeId" | "indicatorId">,
  outcome: { subject_id: string; grade_id: string | null } | null,
  classGradeId?: string | null,
  indicatorOutcomeId?: string | null,
  grades?: TanafasGrade[],
) {
  if (!outcome) throw new Error("ناتج التعلم غير موجود");
  if (outcome.subject_id !== input.subjectId)
    throw new Error("يجب أن تكون جميع نواتج الخطة من المادة نفسها");
  const gradeId = input.gradeId || outcome.grade_id;
  if (!gradeId || (outcome.grade_id && outcome.grade_id !== gradeId))
    throw new Error("ناتج التعلم لا يتوافق مع صف الخطة");
  if (input.classId && classGradeId !== gradeId) throw new Error("الفصل لا يتوافق مع صف الخطة");
  // خطة نافس داخل تنافس: الصفان الثالث والسادس فقط، لكل معلم وإدارة
  if (grades) {
    const grade = grades.find((g) => g.id === gradeId);
    if (!grade || !isTanafasTargetGrade(grade))
      throw new Error("خطة نافس مقصورة على الصفين الثالث والسادس فقط");
    if (!isTanafasTargetOutcome(outcome, grades))
      throw new Error("ناتج التعلم خارج الصفين الثالث والسادس — لا يدخل خطة نافس");
  }
  if (input.indicatorId && indicatorOutcomeId !== input.outcomeId)
    throw new Error("المؤشر لا يتبع ناتج التعلم المختار");
  return { subjectId: outcome.subject_id, gradeId };
}

export function nafesPlanTitle(gradeName?: string | null, subjectName?: string | null) {
  const grade = gradeName?.trim().replace(/^الصف\s+/, "");
  const schoolGrade =
    grade && !/ابتدائي|إبتدائي|متوسط|ثانوي/.test(grade) ? `${grade} الابتدائي` : grade;
  return [
    `خطة نافس${schoolGrade ? ` للصف ${schoolGrade}` : " التنفيذية"}`,
    subjectName ? `مادة ${subjectName}` : "",
  ]
    .filter(Boolean)
    .join(" - ");
}

/** حفظ بند خطة (إضافة أو تعديل) */
export async function savePlanItem(input: PlanItemInput) {
  if (!input.subjectId) throw new Error("اختر المادة");
  if (!input.outcomeId) throw new Error("اختر ناتج التعلم");
  const [outcome, selectedClass, indicator, gradeRows] = await Promise.all([
    supabase
      .from("tanafas_outcomes")
      .select("subject_id,grade_id")
      .eq("id", input.outcomeId)
      .maybeSingle(),
    input.classId
      ? supabase.from("classes").select("grade_id").eq("id", input.classId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    input.indicatorId
      ? supabase
          .from("tanafas_indicators")
          .select("outcome_id")
          .eq("id", input.indicatorId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase.from("grades").select("id,name,level_number,stage_id"),
  ]);
  const readError = [outcome, selectedClass, indicator, gradeRows].find(
    (result) => result.error,
  )?.error;
  if (readError) throw readError;
  const scope = validatePlanScope(
    input,
    outcome.data,
    selectedClass.data?.grade_id,
    indicator.data?.outcome_id,
    (gradeRows.data ?? []).map((g) => ({
      id: g.id,
      stage_id: g.stage_id,
      name: g.name,
      order_index: g.level_number,
      is_active: true,
    })),
  );
  const row = {
    subject_id: input.subjectId,
    grade_id: scope.gradeId,
    class_id: input.classId ?? null,
    teacher_id: input.teacherId ?? null,
    outcome_id: input.outcomeId,
    indicator_id: input.indicatorId ?? null,
    current_level: input.currentLevel?.trim() || null,
    target: input.target?.trim() || null,
    week_label: input.weekLabel?.trim() || null,
    day_label: input.dayLabel?.trim() || null,
    plan_date: input.planDate || null,
    practices: input.practices ?? [],
    execution_result: input.executionResult?.trim() || null,
    completion_percent: Math.min(100, Math.max(0, Math.round(input.completionPercent ?? 0))),
    corrective_actions: input.correctiveActions?.trim() || null,
    status: input.status ?? "planned",
  };
  const { error } = input.id
    ? await supabase.from("tanafas_plan_items").update(row).eq("id", input.id)
    : await supabase
        .from("tanafas_plan_items")
        .insert({ ...row, created_by: input.userId ?? null });
  if (error) throw error;
}

export async function deletePlanItem(id: string) {
  const { error } = await supabase.from("tanafas_plan_items").delete().eq("id", id);
  if (error) throw error;
}

/** إضافة ممارسة جديدة للقائمة المنسدلة */
export async function addPractice(name: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("اكتب اسم الممارسة");
  const { error } = await supabase
    .from("tanafas_plan_practices")
    .insert({ name: trimmed, order_index: 100 });
  if (error) {
    if (error.code === "23505") throw new Error("هذه الممارسة موجودة مسبقًا");
    throw error;
  }
}

const EVIDENCE_BUCKET = "school-attachments";

/** رفع شاهد (صورة أو PDF أو Word أو Excel) مع بيانات القياس */
export async function uploadPlanEvidence(input: {
  planItemId: string;
  file: File;
  executionDate?: string | null;
  preScore?: number | null;
  postScore?: number | null;
  note?: string;
  userId?: string | undefined;
}) {
  if (!input.userId) throw new Error("سجّل الدخول لرفع الشواهد");
  const safeName = input.file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  // سياسة المخزن تشترط أن يكون المجلد الأول هو معرف المستخدم
  const path = `${input.userId}/nafes-plans/${input.planItemId}/${crypto.randomUUID()}-${safeName}`;
  const upload = await supabase.storage
    .from(EVIDENCE_BUCKET)
    .upload(path, input.file, { contentType: input.file.type, upsert: false });
  if (upload.error) throw upload.error;
  const { error } = await supabase.from("tanafas_plan_evidence").insert({
    plan_item_id: input.planItemId,
    file_path: path,
    file_name: input.file.name,
    file_type: input.file.type || "application/octet-stream",
    execution_date: input.executionDate || null,
    pre_score: input.preScore ?? null,
    post_score: input.postScore ?? null,
    note: input.note?.trim() || null,
    uploaded_by: input.userId ?? null,
  });
  if (error) {
    await supabase.storage.from(EVIDENCE_BUCKET).remove([path]);
    throw error;
  }
}

export async function deletePlanEvidence(id: string, filePath: string | null) {
  const { error } = await supabase.from("tanafas_plan_evidence").delete().eq("id", id);
  if (error) throw error;
  if (filePath) await supabase.storage.from(EVIDENCE_BUCKET).remove([filePath]);
}

export async function openPlanEvidence(path: string) {
  const { data, error } = await supabase.storage.from(EVIDENCE_BUCKET).createSignedUrl(path, 120);
  if (error) throw error;
  window.open(data.signedUrl, "_blank", "noopener,noreferrer");
}

// ================= الأداء الحالي من بيانات تنافس =================

export type PerformanceLevel = {
  label: string;
  tone: "danger" | "warning" | "info" | "success" | "muted";
};

/** تصنيف مستوى الأداء من نسبة التغطية ونسبة النقاط */
export function performanceLevel(
  coverage: number,
  pointsRatio: number,
  hasData: boolean,
): PerformanceLevel {
  if (!hasData) return { label: "لا توجد بيانات", tone: "muted" };
  const score = coverage * 0.6 + pointsRatio * 0.4;
  if (score < 0.5) return { label: "متعثر", tone: "danger" };
  if (score < 0.7) return { label: "يحتاج تحسين", tone: "warning" };
  if (score < 0.9) return { label: "جيد", tone: "info" };
  return { label: "ممتاز", tone: "success" };
}

export type OutcomePerformance = {
  students: number;
  indicators: number;
  required: number;
  recorded: number;
  coverage: number;
  pointsRatio: number;
  level: PerformanceLevel;
};

/**
 * مستوى الأداء الحالي لناتج تعلم (أو مؤشر محدد) من سجلات الرصد الفعلية:
 * التغطية = السجلات المرصودة ÷ (المؤشرات النشطة × طلاب النطاق)، ونسبة النقاط = المكتسب ÷ الممكن.
 */
export function outcomePerformance(
  data: Pick<TanafasData, "students" | "outcomes" | "indicators" | "achievements" | "grades">,
  outcomeId: string,
  indicatorId?: string | null,
  classId?: string | null,
): OutcomePerformance {
  const outcome = data.outcomes.find((o) => o.id === outcomeId && o.is_active);
  const empty: OutcomePerformance = {
    students: 0,
    indicators: 0,
    required: 0,
    recorded: 0,
    coverage: 0,
    pointsRatio: 0,
    level: performanceLevel(0, 0, false),
  };
  if (!outcome || !isTanafasTargetOutcome(outcome, data.grades)) return empty;
  const indicators = data.indicators.filter(
    (i) => i.is_active && i.outcome_id === outcomeId && (!indicatorId || i.id === indicatorId),
  );
  const students = data.students.filter(
    (s) =>
      isTanafasTargetStudent(s, data.grades) &&
      (!outcome.grade_id || s.grade_id === outcome.grade_id) &&
      (!classId || s.class_id === classId),
  );
  if (!indicators.length || !students.length) return empty;
  const indicatorIds = new Set(indicators.map((i) => i.id));
  const studentIds = new Set(students.map((s) => s.id));
  // أزواج مميزة (طالب×مؤشر) بأحدث سجل، ومقام نسبة النقاط هو المطلوب كله
  // لا المرصود فقط، حتى لا تتضخم النسبة عند نقص القياس.
  const pairMap = new Map<string, (typeof data.achievements)[number]>();
  for (const a of data.achievements) {
    if (!indicatorIds.has(a.indicator_id) || !studentIds.has(a.student_id)) continue;
    const key = `${a.student_id}|${a.indicator_id}`;
    const old = pairMap.get(key);
    if (!old || a.achieved_at > old.achieved_at) pairMap.set(key, a);
  }
  const relevant = [...pairMap.values()];
  const required = indicators.length * students.length;
  const earnedRatio = relevant.reduce(
    (sum, a) => sum + Math.min(1, a.points > 5 ? a.points / 10 : a.points / 5),
    0,
  );
  const coverage = relevant.length / required;
  const pointsRatio = required ? earnedRatio / required : 0;
  return {
    students: students.length,
    indicators: indicators.length,
    required,
    recorded: relevant.length,
    coverage,
    pointsRatio,
    level: performanceLevel(coverage, pointsRatio, true),
  };
}

// ================= لوحة المؤشرات =================

export type PlanDashboard = {
  total: number;
  done: number;
  inProgress: number;
  planned: number;
  completionRate: number;
  averageCompletion: number;
  late: NafesPlanItem[];
  bySubject: Map<string, { total: number; done: number; completion: number }>;
  byTeacher: Map<string, { total: number; done: number; completion: number }>;
  byClass: Map<string, { total: number; done: number; completion: number }>;
  improvedOutcomeIds: Set<string>;
  strugglingOutcomeIds: Set<string>;
};

function groupStats(items: NafesPlanItem[], keyOf: (item: NafesPlanItem) => string | null) {
  const map = new Map<string, { total: number; done: number; completion: number; sum: number }>();
  for (const item of items) {
    const key = keyOf(item);
    if (!key) continue;
    const entry = map.get(key) ?? { total: 0, done: 0, completion: 0, sum: 0 };
    entry.total += 1;
    if (item.status === "done") entry.done += 1;
    entry.sum += item.completion_percent;
    entry.completion = Math.round(entry.sum / entry.total);
    map.set(key, entry);
  }
  return map;
}

/** تجميع مؤشرات الخطة: نسب التنفيذ حسب المادة والمعلم والفصل، والنواتج المتحسنة والمتعثرة من الشواهد */
export function planDashboard(
  items: NafesPlanItem[],
  evidence: NafesPlanEvidence[],
  today: string,
): PlanDashboard {
  const done = items.filter((i) => i.status === "done").length;
  const inProgress = items.filter((i) => i.status === "in_progress").length;
  const late = items.filter((i) => i.status !== "done" && i.plan_date && i.plan_date < today);

  const improvedOutcomeIds = new Set<string>();
  const strugglingOutcomeIds = new Set<string>();
  const byItem = new Map<string, NafesPlanEvidence[]>();
  for (const e of evidence) {
    const rows = byItem.get(e.plan_item_id) ?? [];
    rows.push(e);
    byItem.set(e.plan_item_id, rows);
  }
  for (const item of items) {
    const measurements = (byItem.get(item.id) ?? []).filter(
      (e) => e.pre_score != null && e.post_score != null,
    );
    if (!measurements.length) continue;
    const pre = measurements.reduce((s, e) => s + Number(e.pre_score), 0) / measurements.length;
    const post = measurements.reduce((s, e) => s + Number(e.post_score), 0) / measurements.length;
    if (post > pre) improvedOutcomeIds.add(item.outcome_id);
    else strugglingOutcomeIds.add(item.outcome_id);
  }
  // نواتج متعثرة بلا قياس: بنود قيد التنفيذ أو متأخرة بإنجاز منخفض
  for (const item of items) {
    if (
      !improvedOutcomeIds.has(item.outcome_id) &&
      item.status !== "done" &&
      item.completion_percent < 50
    ) {
      strugglingOutcomeIds.add(item.outcome_id);
    }
  }

  return {
    total: items.length,
    done,
    inProgress,
    planned: items.length - done - inProgress,
    completionRate: items.length ? Math.round((done / items.length) * 100) : 0,
    averageCompletion: items.length
      ? Math.round(items.reduce((s, i) => s + i.completion_percent, 0) / items.length)
      : 0,
    late,
    bySubject: groupStats(items, (i) => i.subject_id),
    byTeacher: groupStats(items, (i) => i.teacher_id),
    byClass: groupStats(items, (i) => i.class_id),
    improvedOutcomeIds,
    strugglingOutcomeIds,
  };
}
