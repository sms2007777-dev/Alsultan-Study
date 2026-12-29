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
  coverage: number;
  executed: boolean;
  suggestedNeeds: boolean;
  needs: boolean;
  needsIsManual: boolean;
  reinforcementDone: boolean;
};

/** نسبة النقاط التي يُقترح دونها التعزيز */
export const REINFORCEMENT_POINTS_RATIO = 0.7;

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
      let earned = 0;
      let possible = 0;
      for (const ind of inds)
        for (const s of students) {
          const p = best.get(`${s}|${ind.id}`);
          possible += ind.points || 0;
          if (p !== undefined) {
            recorded++;
            earned += p;
          }
        }
      const executed = required > 0 && recorded === required;
      const ratio = possible > 0 ? earned / possible : 0;
      const suggestedNeeds = required > 0 && (!executed || ratio < REINFORCEMENT_POINTS_RATIO);
      const ov = overrideMap.get(o.id);
      const manual = ov?.needs_reinforcement ?? null;
      return {
        outcomeId: o.id,
        title: o.title,
        indicatorCount: inds.length,
        recorded,
        required,
        coverage: required ? Math.round((recorded / required) * 100) : 0,
        executed,
        suggestedNeeds,
        needs: manual ?? suggestedNeeds,
        needsIsManual: manual !== null,
        reinforcementDone: ov?.reinforcement_done ?? false,
      };
    });
}
