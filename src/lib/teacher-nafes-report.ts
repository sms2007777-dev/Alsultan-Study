import {
  isTanafasTargetGrade,
  TANAFAS_SCOPE_LABEL,
  type TanafasData,
} from "./tanafas-data";

export function nafesReportClasses(data: TanafasData) {
  const grades = new Map(
    data.grades.filter(isTanafasTargetGrade).map((g) => [g.id, g]),
  );
  const classes = new Map<
    string,
    { id: string; name: string; gradeId: string; gradeName: string; order: number }
  >();
  for (const s of data.students) {
    const grade = grades.get(s.grade_id ?? "");
    if (grade && s.class_id)
      classes.set(s.class_id, {
        id: s.class_id,
        name: s.class_name,
        gradeId: grade.id,
        gradeName: grade.name,
        order: grade.order_index,
      });
  }
  return [...classes.values()].sort(
    (a, b) => a.order - b.order || a.name.localeCompare(b.name, "ar"),
  );
}

/** Count distinct student/indicator submissions owned by the selected teacher, never inferred mastery. */
export function buildTeacherNafesReport(
  data: TanafasData,
  teacherId: string,
  subjectId: string,
  classIds: string[],
) {
  // إزالة تكرار الفصول المختارة حتى لا يتضاعف أي مقام عند جمع الفصلين
  const selectedClassIds = [...new Set(classIds)];
  const classes = nafesReportClasses(data).filter((c) => selectedClassIds.includes(c.id));
  const rows = classes.flatMap((cls) => {
    const students = data.students.filter(
      (s) => s.class_id === cls.id && s.grade_id === cls.gradeId,
    );
    const studentIds = new Set(students.map((s) => s.id));
    const outcomes = data.outcomes
      .filter((o) => o.is_active && o.subject_id === subjectId && o.grade_id === cls.gradeId)
      .sort((a, b) => a.order_index - b.order_index);
    return outcomes.flatMap((outcome) =>
      data.indicators
        .filter((i) => i.is_active && i.outcome_id === outcome.id)
        .sort((a, b) => a.order_index - b.order_index)
        .map((indicator) => {
          const records = new Map<string, TanafasData["achievements"][number]>();
          for (const a of data.achievements) {
            // عضوية الطالب الحالية في الفصل المختار هي المرجع، لا لقطة
            // class_id وقت الرصد (قد تكون فارغة أو لفصل سابق)؛ وبذلك لا
            // يتسرب رصد فصل لآخر ولا يضيع رصد صحيح، لكل معلم ومادة.
            if (
              a.teacher_id !== teacherId ||
              a.indicator_id !== indicator.id ||
              !studentIds.has(a.student_id)
            )
              continue;
            const old = records.get(a.student_id);
            if (!old || a.achieved_at > old.achieved_at) records.set(a.student_id, a);
          }
          const recorded = records.size,
            total = students.length;
          const missingStudents = students
            .filter((s) => !records.has(s.id))
            .sort((a, b) => a.full_name.localeCompare(b.full_name, "ar"));
          const entries = [...records.values()];
          return {
            key: `${cls.id}:${indicator.id}`,
            classId: cls.id,
            className: `${cls.gradeName} / ${cls.name}`,
            outcomeId: outcome.id,
            outcome: outcome.title,
            indicatorId: indicator.id,
            indicator: indicator.title,
            total,
            recorded,
            remaining: total - recorded,
            coverage: total ? Math.round((recorded / total) * 1000) / 10 : null,
            points: entries.reduce((sum, a) => sum + a.points, 0),
            mastered: entries.filter((a) => (a.points > 5 ? a.points / 10 : a.points / 5) >= 0.8).length,
            support: entries.filter((a) => (a.points > 5 ? a.points / 10 : a.points / 5) < 0.8).length,
            lastRecorded:
              entries
                .map((a) => a.achieved_at)
                .sort()
                .at(-1) ?? null,
            status:
              recorded === 0
                ? ("unrecorded" as const)
                : recorded === total
                  ? ("complete" as const)
                  : ("partial" as const),
            missingStudents,
            entries,
          };
        }),
    );
  });
  // الناتج مكتمل للمعلم فقط إذا رصد كل مؤشراته لجميع طلابه؛ نقص طالب واحد = غير مكتمل.
  // عند جمع فصلين (أ + ب) يُحتسب الناتج مرة واحدة لا مرتين: مقامه كل طلاب
  // الفصول المختارة، ولا يكتمل إلا برصد جميعهم في الفصلين معًا. الطالب ينتمي
  // لفصل واحد فلا يتكرر، والمؤشرات تُعدّ مميزة لا بعدد الفصول.
  const outcomeMap = new Map<string, typeof rows>();
  for (const r of rows) {
    outcomeMap.set(r.outcomeId, [...(outcomeMap.get(r.outcomeId) ?? []), r]);
  }
  const outcomeRows = [...outcomeMap.values()].map((group) => {
    const first = group[0]!;
    const missingByStudent = new Map<string, string>();
    for (const r of group)
      for (const st of r.missingStudents) missingByStudent.set(st.id, st.full_name);
    const recordedPairs = group.reduce((sum, r) => sum + r.recorded, 0);
    const requiredPairs = group.reduce((sum, r) => sum + r.total, 0);
    const classNames = [...new Set(group.map((r) => r.className))];
    const totalStudents = [...new Map(group.map((r) => [r.classId, r.total])).values()].reduce(
      (sum, n) => sum + n,
      0,
    );
    const status =
      recordedPairs === 0
        ? ("unrecorded" as const)
        : recordedPairs === requiredPairs
          ? ("complete" as const)
          : ("partial" as const);
    return {
      key: first.outcomeId,
      className: classNames.join(" + "),
      outcome: first.outcome,
      indicators: new Set(group.map((r) => r.indicatorId)).size,
      totalStudents,
      recordedPairs,
      requiredPairs,
      missingStudents: [...missingByStudent.values()].sort((a, b) => a.localeCompare(b, "ar")),
      status,
    };
  });
  const required = rows.reduce((sum, r) => sum + r.total, 0);
  const recorded = rows.reduce((sum, r) => sum + r.recorded, 0);
  // تفصيل كل فصل مختار وحده حتى يظهر أن اختيار فصل واحد لا يخلط غيره،
  // وأن الجمع (أ + ب أو ثالث + سادس) مجموع مقاماته بلا ازدواج.
  const classBreakdown = classes.map((cls) => {
    const classRows = rows.filter((r) => r.classId === cls.id);
    const byOutcome = new Map<string, typeof classRows>();
    for (const r of classRows)
      byOutcome.set(r.outcomeId, [...(byOutcome.get(r.outcomeId) ?? []), r]);
    const outcomeStates = [...byOutcome.values()].map((group) => {
      const rec = group.reduce((sum, r) => sum + r.recorded, 0);
      const req = group.reduce((sum, r) => sum + r.total, 0);
      return rec === 0 ? "unrecorded" : rec === req ? "complete" : "partial";
    });
    const classRequired = classRows.reduce((sum, r) => sum + r.total, 0);
    const classRecorded = classRows.reduce((sum, r) => sum + r.recorded, 0);
    return {
      classId: cls.id,
      className: `${cls.gradeName} / ${cls.name}`,
      gradeName: cls.gradeName,
      students: classRows[0]?.total ?? 0,
      indicators: classRows.length,
      outcomes: byOutcome.size,
      completeOutcomes: outcomeStates.filter((x) => x === "complete").length,
      partialOutcomes: outcomeStates.filter((x) => x === "partial").length,
      unrecordedOutcomes: outcomeStates.filter((x) => x === "unrecorded").length,
      recorded: classRecorded,
      required: classRequired,
      coverage: classRequired
        ? Math.round((classRecorded / classRequired) * 1000) / 10
        : null,
    };
  });
  return {
    scopeLabel: TANAFAS_SCOPE_LABEL,
    classBreakdown,
    totalStudents: classBreakdown.reduce((sum, c) => sum + c.students, 0),
    totalIndicators: new Set(rows.map((r) => r.indicatorId)).size,
    rows,
    required,
    recorded,
    remaining: required - recorded,
    coverage: required ? Math.round((recorded / required) * 1000) / 10 : null,
    complete: rows.filter((r) => r.status === "complete").length,
    partial: rows.filter((r) => r.status === "partial").length,
    unrecorded: rows.filter((r) => r.status === "unrecorded").length,
    points: rows.reduce((sum, r) => sum + r.points, 0),
    outcomeRows,
    totalOutcomes: outcomeRows.length,
    completeOutcomes: outcomeRows.filter((r) => r.status === "complete").length,
    partialOutcomes: outcomeRows.filter((r) => r.status === "partial").length,
    unrecordedOutcomes: outcomeRows.filter((r) => r.status === "unrecorded").length,
    outcomeCompletionRate: outcomeRows.length
      ? Math.round(
          (outcomeRows.filter((r) => r.status === "complete").length / outcomeRows.length) * 1000,
        ) / 10
      : null,
  };
}

export const teacherReportStatus = { complete: "مكتمل", partial: "ناقص", unrecorded: "لم ينفذ" };
