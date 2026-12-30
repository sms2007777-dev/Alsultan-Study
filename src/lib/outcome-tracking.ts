/** تتبع نواتج التعلم في تنافس — حسابات نقية تشترك فيها الشاشة والطباعة */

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
  /** طلاب أتقنوا الناتج (كل مؤشراته ≥80%) / يحتاجون دعمًا / لم يكتمل قياسهم */
  mastered: number;
  support: number;
  unmeasured: number;
  masteryRate: number | null;
  suggestedNeeds: boolean;
  needs: boolean;
  needsIsManual: boolean;
  reinforcementDone: boolean;
};

/** حد إتقان المؤشر: 80% من مقياسه (4/5 أو 8/10) — موحد مع computeTanafas */
export const MASTERY_RATIO = 0.8;
const ratioOf = (points: number) => (points > 5 ? points / 10 : points / 5);

export function buildOutcomeTracking(input: TrackingInput): TrackingRow[] {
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
        (!input.subjectId || o.subject_id === input.subjectId) &&
        (!o.grade_id || !input.gradeId || o.grade_id === input.gradeId),
    )
    .sort((a, b) => a.order_index - b.order_index)
    .map((o) => {
      const inds = input.indicators.filter((i) => i.outcome_id === o.id && i.is_active);
      const required = inds.length * students.size;
      let recorded = 0;
      let mastered = 0;
      let support = 0;
      for (const s of students) {
        let below = false;
        let done = 0;
        for (const ind of inds) {
          const p = best.get(`${s}|${ind.id}`);
          if (p === undefined) continue;
          recorded++;
          done++;
          if (ratioOf(p) < MASTERY_RATIO) below = true;
        }
        if (below) support++;
        else if (inds.length > 0 && done === inds.length) mastered++;
      }
      const unmeasured = students.size - mastered - support;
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
        unmeasured,
        masteryRate:
          mastered + support
            ? Math.round((mastered / (mastered + support)) * 1000) / 10
            : null,
        suggestedNeeds,
        needs: manual ?? suggestedNeeds,
        needsIsManual: manual !== null,
        reinforcementDone: ov?.reinforcement_done ?? false,
      };
    });
}
