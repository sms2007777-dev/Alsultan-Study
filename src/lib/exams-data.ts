import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetch-all";
import { sortGradeNames } from "@/lib/school-data";

export type ExamClassOption = {
  id: string;
  name: string;
  gradeName: string;
  subjectId: string;
  subjectName: string;
};
export type ExamRecord = {
  id: string;
  examId: string;
  title: string;
  date: string;
  subjectId: string;
  subjectName: string;
  classId: string;
  className: string;
  gradeName: string;
  studentId: string;
  studentName: string;
  studentNumber: string;
  score: number;
  maxScore: number;
  points: number;
  teacherName: string;
  createdAt: string;
  updatedAt: string;
};

export async function getExamOptions(userId: string, canSeeAll: boolean) {
  if (canSeeAll) {
    const [classes, subjects] = await Promise.all([
      supabase.from("classes").select("id,name,grades(name)"),
      supabase.from("subjects").select("id,name").eq("is_active", true).order("name"),
    ]);
    if (classes.error || subjects.error) throw classes.error ?? subjects.error;
    const options = (classes.data ?? []).flatMap((cls) =>
      (subjects.data ?? []).map((subject) => ({
        id: cls.id,
        name: cls.name,
        gradeName: cls.grades?.name ?? "",
        subjectId: subject.id,
        subjectName: subject.name,
      })),
    );
    return sortGradeNames(options, (item) => item.gradeName).sort(
      (a, b) =>
        a.name.localeCompare(b.name, "ar") || a.subjectName.localeCompare(b.subjectName, "ar"),
    );
  }
  const { data, error } = await supabase
    .from("staff_class_assignments")
    .select("class_id,subject_id,classes(id,name,grades(name)),subjects(id,name)")
    .eq("staff_id", userId)
    .not("subject_id", "is", null);
  if (error) throw error;
  const unique = new Map<string, ExamClassOption>();
  for (const row of data ?? []) {
    if (!row.classes || !row.subjects || !row.subject_id) continue;
    const item = {
      id: row.class_id,
      name: row.classes.name,
      gradeName: row.classes.grades?.name ?? "",
      subjectId: row.subject_id,
      subjectName: row.subjects.name,
    };
    unique.set(`${item.id}:${item.subjectId}`, item);
  }
  return sortGradeNames([...unique.values()], (item) => item.gradeName).sort(
    (a, b) =>
      a.name.localeCompare(b.name, "ar") || a.subjectName.localeCompare(b.subjectName, "ar"),
  );
}

export async function getExamForEntry(input: {
  teacherId: string;
  subjectId: string;
  classId: string;
  title: string;
  date: string;
}) {
  const { data: exam, error } = await supabase
    .from("exams")
    .select("id,max_score")
    .eq("teacher_id", input.teacherId)
    .eq("subject_id", input.subjectId)
    .eq("class_id", input.classId)
    .eq("title", input.title.trim())
    .eq("exam_date", input.date)
    .maybeSingle();
  if (error) throw error;
  if (!exam)
    return { examId: null, maxScore: null, scores: [] as { student_id: string; score: number }[] };
  const scores = await supabase
    .from("exam_scores")
    .select("student_id,score")
    .eq("exam_id", exam.id);
  if (scores.error) throw scores.error;
  return { examId: exam.id, maxScore: exam.max_score, scores: scores.data ?? [] };
}

export async function saveExamScores(input: {
  schoolId: string;
  teacherId: string;
  subjectId: string;
  classId: string;
  title: string;
  date: string;
  maxScore: 10 | 15 | 20;
  entries: { studentId: string; score: number | null }[];
}) {
  const title = input.title.trim();
  if (!title) throw new Error("اسم الاختبار مطلوب");
  if (![10, 15, 20].includes(input.maxScore))
    throw new Error("الدرجة العظمى يجب أن تكون 10 أو 15 أو 20");
  if (
    input.entries.some(
      (entry) =>
        entry.score !== null &&
        (!Number.isInteger(entry.score) || entry.score < 1 || entry.score > input.maxScore),
    )
  )
    throw new Error(`كل درجة يجب أن تكون من 1 إلى ${input.maxScore}`);
  const examPayload = {
    school_id: input.schoolId,
    teacher_id: input.teacherId,
    subject_id: input.subjectId,
    class_id: input.classId,
    title,
    exam_date: input.date,
    max_score: input.maxScore,
  };
  const examResult = await supabase
    .from("exams")
    .upsert(examPayload, { onConflict: "teacher_id,subject_id,class_id,title,exam_date" })
    .select("id")
    .single();
  if (examResult.error) throw examResult.error;
  const examId = examResult.data.id;
  const scored = input.entries.filter(
    (entry): entry is { studentId: string; score: number } => entry.score !== null,
  );
  if (scored.length) {
    const result = await supabase.from("exam_scores").upsert(
      scored.map((entry) => ({
        exam_id: examId,
        student_id: entry.studentId,
        score: entry.score,
        recorded_by: input.teacherId,
        updated_by: input.teacherId,
      })),
      { onConflict: "exam_id,student_id" },
    );
    if (result.error) throw result.error;
  }
  const keep = new Set(scored.map((entry) => entry.studentId));
  const existing = await supabase.from("exam_scores").select("id,student_id").eq("exam_id", examId);
  if (existing.error) throw existing.error;
  const removeIds = (existing.data ?? [])
    .filter((row) => !keep.has(row.student_id))
    .map((row) => row.id);
  if (removeIds.length) {
    const removed = await supabase.from("exam_scores").delete().in("id", removeIds);
    if (removed.error) throw removed.error;
  }
  return { examId, count: scored.length };
}

export async function updateExamScore(input: {
  scoreId: string;
  score: number;
  maxScore: number;
  userId: string;
}) {
  if (!input.scoreId || !input.userId) throw new Error("بيانات التعديل غير مكتملة");
  if (![10, 15, 20].includes(input.maxScore)) throw new Error("الدرجة العظمى غير صحيحة");
  if (!Number.isInteger(input.score) || input.score < 1 || input.score > input.maxScore)
    throw new Error(`الدرجة يجب أن تكون من 1 إلى ${input.maxScore}`);
  const { error } = await supabase
    .from("exam_scores")
    .update({ score: input.score, updated_by: input.userId })
    .eq("id", input.scoreId);
  if (error) throw error;
}

export async function deleteExamScore(input: { scoreId: string; examId: string }) {
  if (!input.scoreId || !input.examId) throw new Error("بيانات الحذف غير مكتملة");
  const { error } = await supabase.from("exam_scores").delete().eq("id", input.scoreId);
  if (error) throw error;
  const remaining = await supabase.from("exam_scores").select("id").eq("exam_id", input.examId);
  if (remaining.error) throw remaining.error;
  if (!(remaining.data ?? []).length) {
    const removed = await supabase.from("exams").delete().eq("id", input.examId);
    if (removed.error) throw removed.error;
  }
}

export async function deleteExamScores(items: { scoreId: string; examId: string }[]) {
  if (!items.length) return;
  const ids = items.map((i) => i.scoreId);
  for (let i = 0; i < ids.length; i += 200) {
    const { error } = await supabase
      .from("exam_scores")
      .delete()
      .in("id", ids.slice(i, i + 200));
    if (error) throw error;
  }
  const examIds = [...new Set(items.map((i) => i.examId))];
  const remaining = await supabase.from("exam_scores").select("exam_id").in("exam_id", examIds);
  if (remaining.error) throw remaining.error;
  const still = new Set((remaining.data ?? []).map((r) => r.exam_id));
  const empty = examIds.filter((id) => !still.has(id));
  if (empty.length) {
    const removed = await supabase.from("exams").delete().in("id", empty);
    if (removed.error) throw removed.error;
  }
}

export async function getExamRecords(input: {
  teacherId: string;
  all: boolean;
  from?: string;
  to?: string;
}) {
  const { data, error } = await fetchAllRows((from, to) => {
    let query = supabase
      .from("exam_scores")
      .select(
        "id,score,points,created_at,updated_at,student_id,students(full_name,student_number),exams!inner(id,title,exam_date,max_score,subject_id,class_id,teacher_id,subjects(name),classes(name,grades(name)),profiles!exams_teacher_id_fkey(full_name))",
      )
      .order("created_at", { ascending: false });
    if (!input.all) query = query.eq("exams.teacher_id", input.teacherId);
    if (input.from) query = query.gte("exams.exam_date", input.from);
    if (input.to) query = query.lte("exams.exam_date", input.to);
    return query.range(from, to);
  });
  if (error) throw error;
  return (data ?? []).map((row): ExamRecord => ({
    id: row.id,
    examId: row.exams.id,
    title: row.exams.title,
    date: row.exams.exam_date,
    subjectId: row.exams.subject_id,
    subjectName: row.exams.subjects?.name ?? "—",
    classId: row.exams.class_id,
    className: row.exams.classes?.name ?? "—",
    gradeName: row.exams.classes?.grades?.name ?? "—",
    studentId: row.student_id,
    studentName: row.students?.full_name ?? "طالب",
    studentNumber: row.students?.student_number ?? "",
    score: row.score,
    maxScore: row.exams.max_score,
    points: row.points,
    teacherName: row.exams.profiles?.full_name ?? "—",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}
