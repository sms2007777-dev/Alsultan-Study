import {
  isSubjectTargetOutcome,
  isSubjectTargetStudent,
  outcomeLevelsForSubject,
  type TanafasData,
} from "./tanafas-data";

export const UNASSIGNED_DOMAIN = "unassigned-domain";

export function analysisCatalog(
  data: TanafasData,
  subjectId: string,
  domainId: string,
  outcomeId: string,
) {
  // نواتج المادة في صفوفها المستهدفة فقط: ناتج علوم ثالث لا يظهر في التحليل
  const subjectName = data.subjects.find((s) => s.id === subjectId)?.name;
  const hints = { outcomeLevels: outcomeLevelsForSubject(data, subjectId) };
  const outcomes = data.outcomes.filter(
    (o) =>
      o.is_active &&
      o.subject_id === subjectId &&
      isSubjectTargetOutcome(subjectName, o, data.grades, hints),
  );
  return {
    domains: data.subdomains
      .filter(
        (d) =>
          d.is_active &&
          d.subject_id === subjectId &&
          outcomes.some((o) => o.subdomain_id === d.id),
      )
      .sort((a, b) => a.order_index - b.order_index),
    hasUnassigned: outcomes.some((o) => !o.subdomain_id),
    outcomes: outcomes
      .filter((o) =>
        domainId === UNASSIGNED_DOMAIN ? !o.subdomain_id : o.subdomain_id === domainId,
      )
      .sort((a, b) => a.order_index - b.order_index),
    indicators: data.indicators
      .filter(
        (i) =>
          i.is_active &&
          i.outcome_id === outcomeId &&
          outcomes.some(
            (o) =>
              o.id === outcomeId &&
              (domainId === UNASSIGNED_DOMAIN ? !o.subdomain_id : o.subdomain_id === domainId),
          ),
      )
      .sort((a, b) => a.order_index - b.order_index),
  };
}

/** وجود سجل للمؤشر يعني تم الرصد؛ لا يُستنتج الإتقان من النقاط. */
export function buildIndicatorStatement(
  data: Pick<TanafasData, "students" | "outcomes" | "indicators" | "achievements" | "grades" | "subjects">,
  indicatorId: string,
  gradeId = "",
  classId = "",
) {
  const indicator = data.indicators.find((i) => i.id === indicatorId && i.is_active);
  const outcome = data.outcomes.find((o) => o.id === indicator?.outcome_id && o.is_active);
  const subjectName = data.subjects.find((s) => s.id === outcome?.subject_id)?.name;
  const hints = outcome
    ? { outcomeLevels: outcomeLevelsForSubject(data, outcome.subject_id) }
    : {};
  if (
    !indicator ||
    !outcome ||
    !isSubjectTargetOutcome(subjectName, outcome, data.grades, hints)
  )
    return [];
  const records = new Map<string, typeof data.achievements>();
  for (const record of data.achievements) {
    if (record.indicator_id !== indicatorId) continue;
    const rows = records.get(record.student_id) ?? [];
    rows.push(record);
    records.set(record.student_id, rows);
  }
  const gradeOrder = new Map(data.grades.map((g) => [g.id, g.order_index]));
  return data.students
    .filter(
      (s) =>
        // مقام البيان طلاب صفوف المادة المستهدفة: عام العلوم للسادس وحده
        isSubjectTargetStudent(subjectName, s, data.grades, hints) &&
        (!outcome.grade_id || s.grade_id === outcome.grade_id) &&
        (!gradeId || s.grade_id === gradeId) &&
        (!classId || s.class_id === classId),
    )
    .sort(
      (a, b) =>
        (gradeOrder.get(a.grade_id ?? "") ?? 999) - (gradeOrder.get(b.grade_id ?? "") ?? 999) ||
        a.class_name.localeCompare(b.class_name, "ar") ||
        a.full_name.localeCompare(b.full_name, "ar"),
    )
    .map((student) => {
      const history = [...(records.get(student.id) ?? [])].sort((a, b) =>
        b.achieved_at.localeCompare(a.achieved_at),
      );
      return { student, recorded: history.length > 0, latest: history[0] ?? null, history };
    });
}
