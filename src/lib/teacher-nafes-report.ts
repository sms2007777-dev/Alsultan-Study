import {
  gradeLevelOf,
  isTanafasTargetGrade,
  scopeLabelForLevels,
  subjectTargetLevelsFor,
  type TanafasData,
} from "./tanafas-data";

/**
 * فصول التقرير مشتقة من الطلاب النشطين في الصفوف المستهدفة. بمادة
 * محددة تُضيَّق لصفوف المادة المستهدفة وحدها: فصول الثالث لا تظهر في
 * تقرير العلوم أصلًا ولو أُسندت لمعلمها، وتظهر في لغتي والرياضيات.
 * فصل مسند بلا طلاب نشطين لا يظهر هنا — تشخيصه في
 * teacherReportClassDiagnostics حتى لا يختفي صامتًا.
 */
export function nafesReportClasses(data: TanafasData, subjectId?: string) {
  const levels = subjectId ? subjectTargetLevelsFor(data, subjectId) : null;
  const grades = new Map(
    data.grades
      .filter(
        (g) =>
          isTanafasTargetGrade(g) &&
          (!levels || levels.includes(gradeLevelOf(g) ?? -1)),
      )
      .map((g) => [g.id, g]),
  );
  const classes = new Map<
    string,
    {
      id: string;
      name: string;
      gradeId: string;
      gradeName: string;
      order: number;
      students: number;
    }
  >();
  for (const s of data.students) {
    const grade = grades.get(s.grade_id ?? "");
    if (grade && s.class_id) {
      const row = classes.get(s.class_id) ?? {
        id: s.class_id,
        name: s.class_name,
        gradeId: grade.id,
        gradeName: grade.name,
        order: grade.order_index,
        students: 0,
      };
      row.students += 1;
      classes.set(s.class_id, row);
    }
  }
  return [...classes.values()].sort(
    (a, b) => a.order - b.order || a.name.localeCompare(b.name, "ar"),
  );
}

export type TeacherReportClassDiagnostics = {
  /** فصول المعلم المسندة في المادة والظاهرة فعلًا في التقرير */
  classes: ReturnType<typeof nafesReportClasses>;
  /** فصول مسندة في المادة لا تظهر: لا طلاب نشطون لها في البيانات */
  missingAssignedClassIds: string[];
  /** فصول مسندة مستبعدة لأن صفها غير مستهدف في المادة (ثالث في العلوم) */
  excludedAssignedClasses: { id: string; label: string }[];
  /** تنبيهات صريحة بدل اختفاء فصل صامتًا */
  warnings: string[];
};

/**
 * تشخيص فصول معلم في مادة: لماذا قد يظهر فصل واحد رغم أن المعلم يدرّس
 * فصلين؟ الإسناد صف لكل مادة×فصل، فالفصل الثاني يختفي إن غاب صف
 * إسناده في المادة، أو أُسند بلا مادة، أو بلا طلاب نشطين في البيانات،
 * أو صفه غير مستهدف في المادة. كل حالة تُسمّى هنا بدل تقرير صامت
 * بفصل واحد يوهم أنه الكل.
 */
export function teacherReportClassDiagnostics(
  data: TanafasData,
  input: {
    subjectId: string;
    assignedClassIds: string[];
    subjectlessClassIds?: string[];
    unmatchedSubjectNames?: string[];
  },
): TeacherReportClassDiagnostics {
  const assigned = [...new Set(input.assignedClassIds)];
  const subjectClasses = nafesReportClasses(data, input.subjectId);
  const allClasses = nafesReportClasses(data);
  const classes = subjectClasses.filter((c) => assigned.includes(c.id));
  const excludedAssignedClasses = allClasses
    .filter((c) => assigned.includes(c.id) && !classes.some((x) => x.id === c.id))
    .map((c) => ({ id: c.id, label: `${c.gradeName} / ${c.name}` }));
  const missingAssignedClassIds = assigned.filter(
    (id) => !allClasses.some((c) => c.id === id),
  );
  const subjectName = data.subjects.find((s) => s.id === input.subjectId)?.name ?? "المادة";
  const scopeLabel = scopeLabelForLevels(subjectTargetLevelsFor(data, input.subjectId));
  const warnings: string[] = [];
  if (excludedAssignedClasses.length)
    warnings.push(
      `فصول مسندة مستبعدة من تقرير ${subjectName} لأن صفها غير مستهدف فيها (${scopeLabel} فقط): ${excludedAssignedClasses.map((c) => c.label).join("، ")}.`,
    );
  if (missingAssignedClassIds.length)
    warnings.push(
      `يوجد ${missingAssignedClassIds.length} فصل مسند في ${subjectName} لا يظهر في التقرير: لا طلاب نشطون له في البيانات الحالية — تحقق من طلاب الفصل وحالتهم، أو من صحة إسناده من شاشة المعلمين.`,
    );
  const subjectless = [...new Set(input.subjectlessClassIds ?? [])].filter(
    (id) => !assigned.includes(id),
  );
  if (subjectless.length && classes.length <= 1)
    warnings.push(
      `يوجد إسناد بلا مادة لهذا المعلم (${subjectless.length} فصل) — إن كان أحدها فصله الثاني في ${subjectName} فلن يظهر في التقرير حتى يُسند بالمادة من شاشة المعلمين (إسناد لكل مادة مجموعة فصول).`,
    );
  if (input.unmatchedSubjectNames?.length && classes.length <= 1)
    warnings.push(
      `مادة الإسناد «${input.unmatchedSubjectNames.join("، ")}» لا تطابق أي مادة في تنافس — إن كانت فصولها هي فصوله في ${subjectName} فلن تظهر حتى تُصحَّح التسمية.`,
    );
  if (classes.length === 1 && !warnings.length)
    warnings.push(
      `يظهر فصل واحد فقط في ${subjectName} (${classes[0]!.gradeName} / ${classes[0]!.name}) — إن كان المعلم يدرّس فصلًا آخر في المادة نفسها فإسناده ناقص: تحقق من إسناد المادة والفصلين معًا من شاشة المعلمين.`,
    );
  return { classes, missingAssignedClassIds, excludedAssignedClasses, warnings };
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
  const classes = nafesReportClasses(data, subjectId).filter((c) => selectedClassIds.includes(c.id));
  const rows = classes.flatMap((cls) => {
    const students = data.students.filter(
      (s) => s.class_id === cls.id && s.grade_id === cls.gradeId,
    );
    const studentIds = new Set(students.map((s) => s.id));
    const outcomes = data.outcomes
      .filter(
        (o) =>
          o.is_active &&
          o.subject_id === subjectId &&
          // الناتج العام يطبق على صفوف المادة المستهدفة (فصولها هنا)،
          // والمربوط بصف آخر — ثالث في العلوم — لا يدخل أبدًا
          (!o.grade_id || o.grade_id === cls.gradeId),
      )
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
            gradeName: cls.gradeName,
            classShort: cls.name,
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
      gradeName: [...new Set(group.map((r) => r.gradeName))].join(" + "),
      classShort: [...new Set(group.map((r) => r.classShort))].join(" + "),
      outcome: first.outcome,
      indicators: new Set(group.map((r) => r.indicatorId)).size,
      totalStudents,
      recordedPairs,
      requiredPairs,
      missingStudents: [...missingByStudent.values()].sort((a, b) => a.localeCompare(b, "ar")),
      status,
    };
  });
  // ترتيب العرض والطباعة: المكتمل أولًا، ثم الناقص، ثم لم ينفذ أخيرًا
  const statusRank = { complete: 0, partial: 1, unrecorded: 2 } as const;
  outcomeRows.sort((a, b) => statusRank[a.status] - statusRank[b.status]);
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
      students: cls.students,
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
  // تفسير الجمع: الناتج مكتمل في الفصول مجتمعة فقط إذا اكتمل في كل فصل
  // وحده (تقاطع)، فقد ينقص عدد المكتمل عند الجمع عمّا في كل فصل منفردًا.
  // التصنيف التالي يقسّم النواتج كلها بلا فقد حتى يُقرأ الفرق صراحة.
  const combinedExplanation = (() => {
    if (classes.length < 2) return null;
    let completeInAll = 0,
      completeInSomeOnly = 0,
      partialWithoutComplete = 0,
      unrecordedInAll = 0;
    for (const outcomeId of outcomeMap.keys()) {
      const states = classes.map((cls) => {
        const group = rows.filter((r) => r.classId === cls.id && r.outcomeId === outcomeId);
        const rec = group.reduce((sum, r) => sum + r.recorded, 0);
        const req = group.reduce((sum, r) => sum + r.total, 0);
        return req === 0 || rec === 0 ? "unrecorded" : rec === req ? "complete" : "partial";
      });
      if (states.every((x) => x === "complete")) completeInAll += 1;
      else if (states.every((x) => x === "unrecorded")) unrecordedInAll += 1;
      else if (states.some((x) => x === "complete")) completeInSomeOnly += 1;
      else partialWithoutComplete += 1;
    }
    return {
      completeInAll,
      completeInSomeOnly,
      partialWithoutComplete,
      unrecordedInAll,
      total: outcomeRows.length,
    };
  })();
  // المؤشرات مميزة لا مضاعفة بعدد الفصول: 114 مؤشرًا لا 228 عند جمع فصلين.
  // حالة المؤشر مجمّعًا: مكتمل برصد جميع طلاب الفصول المختارة، ولم ينفذ
  // إن لم يُرصد لأي طالب، وناقص فيما بينهما.
  const indicatorSummary = (() => {
    const byIndicator = new Map<string, typeof rows>();
    for (const r of rows)
      byIndicator.set(r.indicatorId, [...(byIndicator.get(r.indicatorId) ?? []), r]);
    let complete = 0,
      partial = 0,
      unrecorded = 0;
    for (const group of byIndicator.values()) {
      const rec = group.reduce((sum, r) => sum + r.recorded, 0);
      const req = group.reduce((sum, r) => sum + r.total, 0);
      if (rec === 0) unrecorded += 1;
      else if (rec === req) complete += 1;
      else partial += 1;
    }
    return { total: byIndicator.size, complete, partial, unrecorded };
  })();
  const targetGradeLevels = subjectTargetLevelsFor(data, subjectId);
  return {
    // نطاق المادة وحدها: «طلاب الصف السادس» للعلوم، لا الثالث والسادس
    scopeLabel: scopeLabelForLevels(targetGradeLevels),
    targetGradeLevels,
    classBreakdown,
    combinedExplanation,
    indicatorSummary,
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

/** نص «11 من 33» بترتيبه المنطقي؛ يُعرض معزولًا بـ <bdi> (انظر components/bidi) لا dir="ltr" */
export function formatCountOf(a: number, b: number, unit?: string) {
  return `${a} من ${b}${unit ? ` ${unit}` : ""}`;
}

export const teacherReportStatus = { complete: "مكتمل", partial: "ناقص", unrecorded: "لم ينفذ" };
