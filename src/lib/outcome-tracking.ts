/** تتبع نواتج التعلم في تنافس — حسابات نقية تشترك فيها الشاشة والطباعة */
import {
  isTanafasTargetGrade,
  isTanafasTargetOutcome,
  type TanafasGrade,
} from "./tanafas-data";

export type TrackingOverride = {
  outcome_id: string;
  needs_reinforcement: boolean | null;
  reinforcement_done: boolean;
};

export type TrackingInput = {
  outcomes: {
    id: string;
    title: string;
    subject_id: string;
    grade_id: string | null;
    is_active: boolean;
    order_index: number;
  }[];
  indicators: { id: string; outcome_id: string; points: number; is_active: boolean }[];
  /** طلاب الفصل المحدد */
  studentIds: string[];
  /** إنجازات المعلم المحدد في الفصل المحدد */
  achievements: { student_id: string; indicator_id: string; points: number }[];
  overrides: TrackingOverride[];
  gradeId?: string | null;
  subjectId?: string | null;
  /** صفوف المدرسة لحصر التتبع في الصفين الثالث والسادس؛ تُمرَّر دائمًا من الشاشة */
  grades?: TanafasGrade[];
};

export type TrackingRow = {
  outcomeId: string;
  title: string;
  indicatorCount: number;
  recorded: number;
  required: number;
  /** اكتمال القياس % — null عند مقام صفر */
  coverage: number | null;
  executed: boolean;
  /** طلاب أتقنوا الناتج (كل مؤشراته ≥80%) / يحتاجون دعمًا (تقييم أقل من 3) / قريبون / لم يكتمل قياسهم */
  mastered: number;
  support: number;
  near: number;
  unmeasured: number;
  /** الإتقان من إجمالي طلاب الفصل */
  masteryRate: number | null;
  /** الإتقان من المكتمل قياسه فقط */
  masteryOfMeasuredRate: number | null;
  totalStudents: number;
  suggestedNeeds: boolean;
  needs: boolean;
  needsIsManual: boolean;
  reinforcementDone: boolean;
};

/** حد إتقان المؤشر: 80% من مقياسه (4/5 أو 8/10) — موحد مع computeTanafas */
export const MASTERY_RATIO = 0.8;
/** حد الدعم: أقل من 3/5 (أقل من 60%؛ يدويًا أقل من 6/10) — موحد مع computeTanafas */
export const SUPPORT_RATIO = 0.6;
const ratioOf = (points: number) => (points > 5 ? points / 10 : points / 5);

export function buildOutcomeTracking(input: TrackingInput): TrackingRow[] {
  // فصل من صف غير الثالث والسادس لا تتبع له في تنافس، صفر صريح لا أرقام مضللة
  if (input.grades && input.gradeId) {
    const grade = input.grades.find((g) => g.id === input.gradeId);
    if (!grade || !isTanafasTargetGrade(grade)) return [];
  }
  const students = new Set(input.studentIds);
  const overrideMap = new Map(input.overrides.map((o) => [o.outcome_id, o]));
  const best = new Map<string, number>();
  for (const a of input.achievements) {
    if (!students.has(a.student_id)) continue;
    const key = `${a.student_id}|${a.indicator_id}`;
    best.set(key, Math.max(best.get(key) ?? 0, a.points));
  }
  return input.outcomes
    .filter(
      (o) =>
        o.is_active &&
        input.indicators.some((i) => i.outcome_id === o.id && i.is_active) &&
        (!input.subjectId || o.subject_id === input.subjectId) &&
        (!input.grades || isTanafasTargetOutcome(o, input.grades)) &&
        (!o.grade_id || !input.gradeId || o.grade_id === input.gradeId),
    )
    .sort((a, b) => a.order_index - b.order_index)
    .map((o) => {
      const inds = input.indicators.filter((i) => i.outcome_id === o.id && i.is_active);
      const required = inds.length * students.size;
      let recorded = 0;
      let mastered = 0;
      let support = 0;
      let near = 0;
      for (const s of students) {
        let below = false;
        let supportScore = false;
        let done = 0;
        for (const ind of inds) {
          const p = best.get(`${s}|${ind.id}`);
          if (p === undefined) continue;
          recorded++;
          done++;
          if (ratioOf(p) < MASTERY_RATIO) below = true;
          if (ratioOf(p) < SUPPORT_RATIO) supportScore = true;
        }
        if (supportScore) support++;
        else if (inds.length > 0 && done === inds.length && below) near++;
        else if (inds.length > 0 && done === inds.length) mastered++;
      }
      const unmeasured = students.size - mastered - support - near;
      const executed = required > 0 && recorded === required;
      // التعزيز يُقترح لوجود طلاب دون حد الإتقان، لا لمجرد نقص القياس
      const suggestedNeeds = support > 0;
      const ov = overrideMap.get(o.id);
      const manual = ov?.needs_reinforcement ?? null;
      return {
        outcomeId: o.id,
        title: o.title,
        indicatorCount: inds.length,
        recorded,
        required,
        coverage: required ? Math.round((recorded / required) * 1000) / 10 : null,
        executed,
        mastered,
        support,
        near,
        unmeasured,
        masteryRate: students.size
          ? Math.round((mastered / students.size) * 1000) / 10
          : null,
        masteryOfMeasuredRate:
          mastered + support + near
            ? Math.round((mastered / (mastered + support + near)) * 1000) / 10
            : null,
        totalStudents: students.size,
        suggestedNeeds,
        needs: manual ?? suggestedNeeds,
        needsIsManual: manual !== null,
        reinforcementDone: ov?.reinforcement_done ?? false,
      };
    });
}
