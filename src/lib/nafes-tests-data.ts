import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetch-all";
import {
  DEFAULT_NAFES_SETTINGS,
  buildOutcomeCodes,
  type NafesEntryMode,
  type NafesLink,
  type NafesOutcome,
  type NafesQuestion,
  type NafesSettings,
  type NafesStatus,
  type NafesTest,
  type OutcomeResult,
  type QuestionScore,
  type ResultTotal,
} from "@/lib/nafes-tests";

/** Nafes simulation tests target the third and sixth grades only. */
const NAFES_GRADE_LEVELS = [3, 6];
const BUCKET = "nafes-tests";

export type NafesStudent = {
  id: string;
  name: string;
  number: string;
  classId: string;
  gradeId: string;
  className: string;
  active: boolean;
};
export type NafesCatalog = Awaited<ReturnType<typeof getNafesCatalog>>;

/** Subjects, grades and outcomes come straight from Tanafas; students and classes from the platform. Nothing is copied. */
export async function getNafesCatalog(userId: string) {
  const [
    profile,
    subjects,
    grades,
    terms,
    outcomes,
    subdomains,
    settings,
    assignments,
    people,
    roles,
  ] = await Promise.all([
    supabase.from("profiles").select("school_id").eq("id", userId).maybeSingle(),
    supabase.from("tanafas_subjects").select("id,name,order_index,is_active").order("order_index"),
    supabase
      .from("grades")
      .select("id,name,level_number")
      .in("level_number", NAFES_GRADE_LEVELS)
      .order("level_number"),
    supabase
      .from("school_terms")
      .select("id,name,starts_on,ends_on,order_index")
      .order("order_index"),
    supabase
      .from("tanafas_outcomes")
      .select(
        "id,subject_id,grade_id,subdomain_id,title,description,order_index,is_active,official_code",
      )
      .order("order_index"),
    supabase.from("tanafas_subdomains").select("id,name"),
    supabase
      .from("nafes_settings")
      .select("mastery_min,support_below,change_points")
      .limit(1)
      .maybeSingle(),
    supabase.from("staff_class_assignments").select("class_id").eq("staff_id", userId),
    supabase.from("profiles").select("id,full_name").eq("is_active", true).order("full_name"),
    supabase.rpc("get_staff_roles"),
  ]);
  const failed = [
    profile,
    subjects,
    grades,
    terms,
    outcomes,
    subdomains,
    settings,
    assignments,
    people,
  ].find((r) => r.error);
  if (failed?.error) throw failed.error;
  const gradeIds = (grades.data ?? []).map((g) => g.id);
  const classes = gradeIds.length
    ? await supabase
        .from("classes")
        .select("id,name,grade_id")
        .in("grade_id", gradeIds)
        .order("name")
    : { data: [], error: null };
  if (classes.error) throw classes.error;
  const classIds = (classes.data ?? []).map((c) => c.id);
  const students = classIds.length
    ? await fetchAllRows((from, to) =>
        supabase
          .from("students")
          .select("id,full_name,student_number,class_id,status")
          .in("class_id", classIds)
          .order("full_name")
          .order("id")
          .range(from, to),
      )
    : { data: [] };
  const classById = new Map((classes.data ?? []).map((c) => [c.id, c]));
  const domains = new Map((subdomains.data ?? []).map((d) => [d.id, d.name]));
  const outcomeList: NafesOutcome[] = (outcomes.data ?? [])
    .filter((o) => o.grade_id && gradeIds.includes(o.grade_id))
    .map((o) => ({
      id: o.id,
      subjectId: o.subject_id,
      gradeId: o.grade_id,
      domainName: domains.get(o.subdomain_id ?? "") ?? "",
      title: o.title,
      description: o.description,
      orderIndex: o.order_index,
      officialCode: o.official_code,
      isActive: o.is_active,
    }));
  const subjectList = (subjects.data ?? [])
    .filter((s) => s.is_active)
    .map((s) => ({ id: s.id, name: s.name }));
  const gradeList = (grades.data ?? []).map((g) => ({
    id: g.id,
    name: g.name,
    levelNumber: g.level_number,
  }));
  const teacherIds = new Set(
    (roles.data ?? []).filter((r) => r.role === "teacher").map((r) => r.user_id),
  );
  const s = settings.data;
  return {
    schoolId: profile.data?.school_id ?? null,
    subjects: subjectList,
    grades: gradeList,
    terms: (terms.data ?? []).map((t) => ({
      id: t.id,
      name: t.name,
      startsOn: t.starts_on,
      endsOn: t.ends_on,
    })),
    outcomes: outcomeList,
    codes: buildOutcomeCodes(outcomeList, subjectList, gradeList),
    classes: (classes.data ?? []).map((c) => ({ id: c.id, name: c.name, gradeId: c.grade_id })),
    students: students.data.map((st): NafesStudent => ({
      id: st.id,
      name: st.full_name,
      number: st.student_number,
      classId: st.class_id ?? "",
      gradeId: classById.get(st.class_id ?? "")?.grade_id ?? "",
      className: classById.get(st.class_id ?? "")?.name ?? "",
      active: st.status === "active",
    })),
    settings: (s
      ? { masteryMin: s.mastery_min, supportBelow: s.support_below, changePoints: s.change_points }
      : DEFAULT_NAFES_SETTINGS) as NafesSettings,
    myClassIds: (assignments.data ?? []).map((a) => a.class_id),
    teachers: (people.data ?? [])
      .filter((p) => teacherIds.has(p.id))
      .map((p) => ({ id: p.id, name: p.full_name })),
  };
}

export async function getNafesTests() {
  const [tests, questions, links] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase
        .from("nafes_tests")
        .select(
          "id,title,test_number,subject_id,grade_id,term_id,test_date,total_score,question_count,description,test_file_path,answer_key_path,status,entry_mode,created_by,created_at,creator:profiles!nafes_tests_created_by_fkey(full_name)",
        )
        .order("test_date", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase
        .from("nafes_test_questions")
        .select("id,test_id,question_number,reference,max_score,correct_answer")
        .order("test_id")
        .order("question_number")
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase
        .from("nafes_question_outcomes")
        .select("id,question_id,test_id,outcome_id,weight,outcome_code,outcome_title,domain_name")
        .order("id")
        .range(from, to),
    ),
  ]);
  return {
    tests: tests.data.map((t): NafesTest => ({
      id: t.id,
      title: t.title,
      testNumber: t.test_number,
      subjectId: t.subject_id,
      gradeId: t.grade_id,
      termId: t.term_id,
      testDate: t.test_date,
      totalScore: Number(t.total_score),
      questionCount: t.question_count,
      description: t.description,
      testFilePath: t.test_file_path,
      answerKeyPath: t.answer_key_path,
      status: t.status as NafesStatus,
      entryMode: t.entry_mode as NafesEntryMode,
      createdBy: t.created_by,
      createdByName: (t.creator as unknown as { full_name?: string } | null)?.full_name ?? "",
      createdAt: t.created_at,
    })),
    questions: questions.data.map((q): NafesQuestion => ({
      id: q.id,
      testId: q.test_id,
      number: q.question_number,
      reference: q.reference,
      maxScore: Number(q.max_score),
      correctAnswer: q.correct_answer,
    })),
    links: links.data.map((l): NafesLink => ({
      id: l.id,
      questionId: l.question_id,
      testId: l.test_id,
      outcomeId: l.outcome_id,
      weight: Number(l.weight),
      outcomeCode: l.outcome_code,
      outcomeTitle: l.outcome_title,
      domainName: l.domain_name,
    })),
  };
}

/** Totals and per-outcome marks of every result the user may see, always derived from the recorded marks. */
export async function getNafesResults() {
  const [totals, outcomes] = await Promise.all([
    fetchAllRows((from, to) =>
      supabase
        .from("nafes_result_totals")
        .select("result_id,test_id,student_id,class_id,class_name,is_absent,score,answered_count")
        .order("result_id")
        .range(from, to),
    ),
    fetchAllRows((from, to) =>
      supabase
        .from("nafes_outcome_results")
        .select(
          "test_id,student_id,class_id,outcome_id,question_count,answered_count,max_score,score",
        )
        .order("result_id")
        .order("outcome_id")
        .range(from, to),
    ),
  ]);
  return {
    totals: totals.data
      .filter((t) => t.result_id && t.test_id && t.student_id)
      .map((t): ResultTotal => ({
        resultId: t.result_id ?? "",
        testId: t.test_id ?? "",
        studentId: t.student_id ?? "",
        classId: t.class_id,
        className: t.class_name ?? "",
        isAbsent: t.is_absent === true,
        score: t.score === null ? null : Number(t.score),
        answeredCount: t.answered_count ?? 0,
      })),
    outcomeResults: outcomes.data
      .filter((r) => r.test_id && r.student_id && r.outcome_id)
      .map((r): OutcomeResult => ({
        testId: r.test_id ?? "",
        studentId: r.student_id ?? "",
        classId: r.class_id,
        outcomeId: r.outcome_id ?? "",
        questionCount: r.question_count ?? 0,
        answeredCount: r.answered_count ?? 0,
        maxScore: Number(r.max_score ?? 0),
        score: Number(r.score ?? 0),
      })),
  };
}

export type TestScores = {
  results: { id: string; studentId: string; totalScore: number | null; isAbsent: boolean }[];
  scores: QuestionScore[];
};
/** Raw marks of one test (optionally one class) for the entry grid and question analysis. */
export async function getTestScores(testId: string, classId?: string): Promise<TestScores> {
  const results = await fetchAllRows((from, to) => {
    let query = supabase
      .from("nafes_student_results")
      .select("id,student_id,total_score,is_absent")
      .eq("test_id", testId)
      .order("id")
      .range(from, to);
    if (classId) query = query.eq("class_id", classId);
    return query;
  });
  const ids = new Set(results.data.map((r) => r.id));
  const scores = await fetchAllRows((from, to) =>
    supabase
      .from("nafes_question_scores")
      .select("result_id,question_id,score")
      .eq("test_id", testId)
      .order("id")
      .range(from, to),
  );
  return {
    results: results.data.map((r) => ({
      id: r.id,
      studentId: r.student_id,
      totalScore: r.total_score === null ? null : Number(r.total_score),
      isAbsent: r.is_absent,
    })),
    scores: scores.data
      .filter((s) => ids.has(s.result_id))
      .map((s) => ({ resultId: s.result_id, questionId: s.question_id, score: Number(s.score) })),
  };
}

export type TestInput = {
  id?: string | undefined;
  schoolId: string;
  userId: string;
  title: string;
  testNumber: number;
  subjectId: string;
  gradeId: string;
  termId: string | null;
  testDate: string;
  totalScore: number;
  questionCount: number;
  description: string;
  entryMode: NafesEntryMode;
};
export async function saveNafesTest(input: TestInput): Promise<string> {
  const row = {
    title: input.title.trim(),
    test_number: input.testNumber,
    subject_id: input.subjectId,
    grade_id: input.gradeId,
    term_id: input.termId,
    test_date: input.testDate,
    total_score: input.totalScore,
    question_count: input.questionCount,
    description: input.description.trim() || null,
    entry_mode: input.entryMode,
  };
  if (input.id) {
    const { error } = await supabase
      .from("nafes_tests")
      .update(row)
      .eq("id", input.id)
      .select("id")
      .single();
    if (error) throw error;
    return input.id;
  }
  const { data, error } = await supabase
    .from("nafes_tests")
    .insert({ ...row, school_id: input.schoolId, created_by: input.userId })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}
export async function setNafesTestStatus(id: string, status: NafesStatus) {
  const { error } = await supabase
    .from("nafes_tests")
    .update({ status })
    .eq("id", id)
    .select("id")
    .single();
  if (error) throw error;
}
/** Deleting a test that has results is a management action recorded with its reason. */
export async function deleteNafesTest(
  test: Pick<NafesTest, "id" | "testFilePath" | "answerKeyPath">,
  reason: string,
) {
  const { error } = await supabase.rpc("nafes_delete_test", { _test_id: test.id, _reason: reason });
  if (error) throw error;
  const paths = [test.testFilePath, test.answerKeyPath].filter((p): p is string => Boolean(p));
  if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
}

export async function uploadNafesFile(input: {
  schoolId: string;
  testId: string;
  kind: "test" | "key";
  file: File;
  previousPath?: string | null;
}) {
  if (input.file.type !== "application/pdf") throw new Error("ارفع الملف بصيغة PDF");
  if (input.file.size > 20 * 1024 * 1024) throw new Error("الحد الأقصى للملف 20 ميجابايت");
  const path = `${input.schoolId}/${input.testId}/${input.kind}-${Date.now()}.pdf`;
  const up = await supabase.storage
    .from(BUCKET)
    .upload(path, input.file, { contentType: "application/pdf" });
  if (up.error) throw up.error;
  const { error } = await supabase
    .from("nafes_tests")
    .update(input.kind === "test" ? { test_file_path: path } : { answer_key_path: path })
    .eq("id", input.testId)
    .select("id")
    .single();
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    throw error;
  }
  if (input.previousPath) await supabase.storage.from(BUCKET).remove([input.previousPath]);
  return path;
}
export async function removeNafesFile(testId: string, kind: "test" | "key", path: string) {
  const { error } = await supabase
    .from("nafes_tests")
    .update(kind === "test" ? { test_file_path: null } : { answer_key_path: null })
    .eq("id", testId)
    .select("id")
    .single();
  if (error) throw error;
  await supabase.storage.from(BUCKET).remove([path]);
}
export async function openNafesFile(path: string) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 600);
  if (error || !data?.signedUrl) throw error ?? new Error("تعذر فتح الملف");
  window.open(data.signedUrl, "_blank", "noopener");
}

export async function addNafesQuestions(
  testId: string,
  items: { number: number; maxScore: number; reference?: string; correctAnswer?: string }[],
) {
  if (!items.length) return;
  const { error } = await supabase
    .from("nafes_test_questions")
    .insert(
      items.map((q) => ({
        test_id: testId,
        question_number: q.number,
        max_score: q.maxScore,
        reference: q.reference?.trim() || null,
        correct_answer: q.correctAnswer?.trim() || null,
      })),
    );
  if (error) throw error;
}
export async function updateNafesQuestion(
  id: string,
  patch: {
    number?: number;
    maxScore?: number;
    reference?: string | null;
    correctAnswer?: string | null;
  },
) {
  const row = {
    ...(patch.number !== undefined ? { question_number: patch.number } : {}),
    ...(patch.maxScore !== undefined ? { max_score: patch.maxScore } : {}),
    ...(patch.reference !== undefined ? { reference: patch.reference?.trim() || null } : {}),
    ...(patch.correctAnswer !== undefined
      ? { correct_answer: patch.correctAnswer?.trim() || null }
      : {}),
  };
  const { error } = await supabase
    .from("nafes_test_questions")
    .update(row)
    .eq("id", id)
    .select("id")
    .single();
  if (error) throw error;
}
export async function deleteNafesQuestion(id: string) {
  const { error } = await supabase.from("nafes_test_questions").delete().eq("id", id);
  if (error) throw error;
}
/** Replaces the outcomes of one question; the database snapshots each outcome's code, text and domain at link time. */
export async function setQuestionLinks(input: {
  testId: string;
  questionId: string;
  links: { outcomeId: string; weight: number; code: string }[];
}) {
  const keep = input.links.map((l) => l.outcomeId);
  const existing = await supabase
    .from("nafes_question_outcomes")
    .select("id,outcome_id")
    .eq("question_id", input.questionId);
  if (existing.error) throw existing.error;
  const drop = (existing.data ?? []).filter((l) => !keep.includes(l.outcome_id)).map((l) => l.id);
  if (drop.length) {
    const { error } = await supabase.from("nafes_question_outcomes").delete().in("id", drop);
    if (error) throw error;
  }
  if (input.links.length) {
    const { error } = await supabase.from("nafes_question_outcomes").upsert(
      input.links.map((l) => ({
        question_id: input.questionId,
        test_id: input.testId,
        outcome_id: l.outcomeId,
        weight: l.weight,
        outcome_code: l.code,
      })),
      { onConflict: "question_id,outcome_id" },
    );
    if (error) throw error;
  }
}

export type ScoreEntry = {
  studentId: string;
  resultId?: string | undefined;
  total?: number | null;
  absent?: boolean;
  clear?: boolean;
  questions?: { questionId: string; score: number | null }[];
};
/** Saves typed, pasted or imported marks in one pass and returns each student's result id. Earlier tests are never touched. */
export async function saveScoreBatch(input: {
  testId: string;
  userId: string;
  entries: ScoreEntry[];
}): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const e of input.entries) if (e.resultId) ids.set(e.studentId, e.resultId);
  const clears = input.entries.filter((e) => e.clear && e.resultId);
  if (clears.length) {
    const { error } = await supabase
      .from("nafes_student_results")
      .delete()
      .in(
        "id",
        clears.map((e) => e.resultId as string),
      );
    if (error) throw error;
    for (const e of clears) ids.delete(e.studentId);
  }
  const writes = input.entries.filter((e) => !e.clear);
  const missing = writes.filter((e) => !ids.has(e.studentId));
  /** Rows another user created meanwhile: they still need this entry's total or absence applied. */
  const raced = new Set<string>();
  if (missing.length) {
    const rows = missing.map((e) => ({
      test_id: input.testId,
      student_id: e.studentId,
      recorded_by: input.userId,
      is_absent: e.absent === true,
      total_score: e.absent ? null : (e.total ?? null),
    }));
    let createdRows: { id: string; student_id: string }[] = [];
    const first = await supabase.from("nafes_student_results").insert(rows).select("id,student_id");
    if (first.error?.code === "23505") {
      const found = await supabase
        .from("nafes_student_results")
        .select("id,student_id")
        .eq("test_id", input.testId)
        .in(
          "student_id",
          missing.map((e) => e.studentId),
        );
      if (found.error) throw found.error;
      for (const r of found.data ?? []) {
        ids.set(r.student_id, r.id);
        raced.add(r.student_id);
      }
      const rest = rows.filter((r) => !ids.has(r.student_id));
      if (rest.length) {
        const again = await supabase
          .from("nafes_student_results")
          .insert(rest)
          .select("id,student_id");
        if (again.error) throw again.error;
        createdRows = again.data ?? [];
      }
    } else if (first.error) throw first.error;
    else createdRows = first.data ?? [];
    for (const r of createdRows) ids.set(r.student_id, r.id);
  }
  const inserted = new Set(missing.map((e) => e.studentId).filter((id) => !raced.has(id)));
  const updates = writes.filter(
    (e) =>
      ids.has(e.studentId) &&
      !inserted.has(e.studentId) &&
      (e.total !== undefined || e.absent !== undefined),
  );
  const updated = await Promise.all(
    updates.map((e) =>
      supabase
        .from("nafes_student_results")
        .update({
          ...(e.absent !== undefined ? { is_absent: e.absent } : {}),
          ...(e.total !== undefined ? { total_score: e.absent ? null : e.total } : {}),
        })
        .eq("id", ids.get(e.studentId) as string)
        .select("id")
        .single(),
    ),
  );
  const failedUpdate = updated.find((r) => r.error);
  if (failedUpdate?.error) throw failedUpdate.error;

  const upserts: { result_id: string; question_id: string; test_id: string; score: number }[] = [];
  const removals: { resultId: string; questionId: string }[] = [];
  for (const e of writes) {
    const resultId = ids.get(e.studentId);
    if (!resultId || e.absent) continue;
    for (const q of e.questions ?? []) {
      if (q.score === null) removals.push({ resultId, questionId: q.questionId });
      else
        upserts.push({
          result_id: resultId,
          question_id: q.questionId,
          test_id: input.testId,
          score: q.score,
        });
    }
  }
  for (let i = 0; i < upserts.length; i += 500) {
    const { error } = await supabase
      .from("nafes_question_scores")
      .upsert(upserts.slice(i, i + 500), { onConflict: "result_id,question_id" });
    if (error) throw error;
  }
  const byResult = new Map<string, string[]>();
  for (const r of removals)
    byResult.set(r.resultId, [...(byResult.get(r.resultId) ?? []), r.questionId]);
  const removed = await Promise.all(
    [...byResult].map(([resultId, questionIds]) =>
      supabase
        .from("nafes_question_scores")
        .delete()
        .eq("result_id", resultId)
        .in("question_id", questionIds),
    ),
  );
  const failedRemove = removed.find((r) => r.error);
  if (failedRemove?.error) throw failedRemove.error;
  return ids;
}

export type ScoreEdit = {
  id: number;
  studentName: string;
  questionNumber: number | null;
  oldScore: number | null;
  newScore: number | null;
  change: string;
  editedBy: string;
  editedAt: string;
};
export async function getScoreEdits(testId: string): Promise<ScoreEdit[]> {
  const { data, error } = await supabase
    .from("nafes_score_edits")
    .select(
      "id,question_number,old_score,new_score,change,edited_at,students(full_name),editor:profiles!nafes_score_edits_edited_by_fkey(full_name)",
    )
    .eq("test_id", testId)
    .order("edited_at", { ascending: false })
    .limit(300);
  if (error) throw error;
  return (data ?? []).map((e) => ({
    id: e.id,
    studentName: (e.students as unknown as { full_name?: string } | null)?.full_name ?? "—",
    questionNumber: e.question_number,
    oldScore: e.old_score === null ? null : Number(e.old_score),
    newScore: e.new_score === null ? null : Number(e.new_score),
    change: e.change,
    editedBy: (e.editor as unknown as { full_name?: string } | null)?.full_name ?? "—",
    editedAt: e.edited_at,
  }));
}

export async function saveNafesSettings(schoolId: string, userId: string, s: NafesSettings) {
  const { error } = await supabase
    .from("nafes_settings")
    .upsert(
      {
        school_id: schoolId,
        mastery_min: s.masteryMin,
        support_below: s.supportBelow,
        change_points: s.changePoints,
        updated_by: userId,
      },
      { onConflict: "school_id" },
    );
  if (error) throw error;
}

export type NafesPlan = {
  id: string;
  outcomeId: string;
  subjectId: string;
  gradeId: string;
  classId: string | null;
  baselineTestId: string | null;
  followupTestId: string | null;
  title: string;
  skill: string;
  action: string;
  activities: string;
  teacherId: string | null;
  teacherName: string;
  plannedOn: string | null;
  executedOn: string | null;
  status: "planned" | "in_progress" | "done";
  notes: string;
  createdBy: string;
  studentIds: string[];
};
export const NAFES_PLAN_STATUSES: Record<NafesPlan["status"], string> = {
  planned: "مخططة",
  in_progress: "قيد التنفيذ",
  done: "منفذة",
};
export async function getNafesPlans(): Promise<NafesPlan[]> {
  const [plans, students] = await Promise.all([
    supabase
      .from("nafes_remediation_plans")
      .select(
        "id,outcome_id,subject_id,grade_id,class_id,baseline_test_id,followup_test_id,title,skill,action,activities,teacher_id,planned_on,executed_on,status,notes,created_by,teacher:profiles!nafes_remediation_plans_teacher_id_fkey(full_name)",
      )
      .order("created_at", { ascending: false }),
    fetchAllRows((from, to) =>
      supabase
        .from("nafes_remediation_students")
        .select("plan_id,student_id")
        .order("plan_id")
        .order("student_id")
        .range(from, to),
    ),
  ]);
  if (plans.error) throw plans.error;
  const members = new Map<string, string[]>();
  for (const s of students.data)
    members.set(s.plan_id, [...(members.get(s.plan_id) ?? []), s.student_id]);
  return (plans.data ?? []).map((p) => ({
    id: p.id,
    outcomeId: p.outcome_id,
    subjectId: p.subject_id,
    gradeId: p.grade_id,
    classId: p.class_id,
    baselineTestId: p.baseline_test_id,
    followupTestId: p.followup_test_id,
    title: p.title,
    skill: p.skill ?? "",
    action: p.action ?? "",
    activities: p.activities ?? "",
    teacherId: p.teacher_id,
    teacherName: (p.teacher as unknown as { full_name?: string } | null)?.full_name ?? "",
    plannedOn: p.planned_on,
    executedOn: p.executed_on,
    status: p.status as NafesPlan["status"],
    notes: p.notes ?? "",
    createdBy: p.created_by,
    studentIds: members.get(p.id) ?? [],
  }));
}
export type PlanInput = Omit<NafesPlan, "id" | "teacherName" | "createdBy"> & {
  id?: string | undefined;
  schoolId: string;
  userId: string;
};
export async function saveNafesPlan(input: PlanInput): Promise<string> {
  const row = {
    outcome_id: input.outcomeId,
    subject_id: input.subjectId,
    grade_id: input.gradeId,
    class_id: input.classId,
    baseline_test_id: input.baselineTestId,
    followup_test_id: input.followupTestId,
    title: input.title.trim(),
    skill: input.skill.trim() || null,
    action: input.action.trim() || null,
    activities: input.activities.trim() || null,
    teacher_id: input.teacherId,
    planned_on: input.plannedOn,
    executed_on: input.executedOn,
    status: input.status,
    notes: input.notes.trim() || null,
  };
  let id = input.id;
  if (id) {
    const { error } = await supabase
      .from("nafes_remediation_plans")
      .update(row)
      .eq("id", id)
      .select("id")
      .single();
    if (error) throw error;
  } else {
    const { data, error } = await supabase
      .from("nafes_remediation_plans")
      .insert({ ...row, school_id: input.schoolId, created_by: input.userId })
      .select("id")
      .single();
    if (error) throw error;
    id = data.id;
  }
  const current = await supabase
    .from("nafes_remediation_students")
    .select("student_id")
    .eq("plan_id", id);
  if (current.error) throw current.error;
  const have = new Set((current.data ?? []).map((s) => s.student_id));
  const want = new Set(input.studentIds);
  const drop = [...have].filter((s) => !want.has(s));
  const add = [...want].filter((s) => !have.has(s));
  if (drop.length) {
    const { error } = await supabase
      .from("nafes_remediation_students")
      .delete()
      .eq("plan_id", id)
      .in("student_id", drop);
    if (error) throw error;
  }
  if (add.length) {
    const { error } = await supabase
      .from("nafes_remediation_students")
      .insert(add.map((student_id) => ({ plan_id: id as string, student_id })));
    if (error) throw error;
  }
  return id;
}
export async function deleteNafesPlan(id: string) {
  const { error } = await supabase.from("nafes_remediation_plans").delete().eq("id", id);
  if (error) throw error;
}

/** Friendly Arabic text for database guard and permission errors. */
export function nafesError(e: unknown, fallback: string): string {
  const message =
    e && typeof e === "object" && "message" in e
      ? String((e as { message?: unknown }).message ?? "")
      : "";
  if (/[\u0600-\u06FF]/.test(message)) return message;
  if (/row-level security|permission denied/i.test(message))
    return "لا تملك صلاحية تنفيذ هذا الإجراء";
  if (/foreign key|violates/i.test(message))
    return "لا يمكن إتمام الإجراء لارتباط السجل ببيانات أخرى";
  return fallback;
}
