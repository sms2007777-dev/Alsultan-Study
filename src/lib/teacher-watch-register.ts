import {
  studentCasesToWatchValues,
  type StudentCaseRow,
  type FormValues,
} from "@/lib/behavior-forms";

export type WatchRegisterSource = {
  id: string;
  student_id: string;
  reported_by: string | null;
  occurred_at: string;
  is_cancelled: boolean;
};
export type TeacherStudentWatchGroup = {
  teacherId: string;
  studentId: string;
  count: number;
  firstDate: string;
  lastDate: string;
};

/** One live register item per actual recorder/student pair; never copy violation rows. */
export function groupTeacherStudentWatch(
  records: WatchRegisterSource[],
): TeacherStudentWatchGroup[] {
  const groups = new Map<string, TeacherStudentWatchGroup>();
  const seen = new Set<string>();
  for (const row of records) {
    if (row.is_cancelled || !row.reported_by || seen.has(row.id)) continue;
    seen.add(row.id);
    const key = `${row.reported_by}:${row.student_id}`;
    const current = groups.get(key);
    if (current) {
      current.count += 1;
      if (row.occurred_at < current.firstDate) current.firstDate = row.occurred_at;
      if (row.occurred_at > current.lastDate) current.lastDate = row.occurred_at;
    } else
      groups.set(key, {
        teacherId: row.reported_by,
        studentId: row.student_id,
        count: 1,
        firstDate: row.occurred_at,
        lastDate: row.occurred_at,
      });
  }
  return [...groups.values()].sort(
    (a, b) => b.lastDate.localeCompare(a.lastDate) || a.studentId.localeCompare(b.studentId),
  );
}

export function teacherStudentWatchValues(
  studentName: string,
  teacherId: string,
  teacherName: string,
  rows: StudentCaseRow[],
  saved: FormValues = {},
): FormValues {
  const own = rows.filter((row) => row.teacherId === teacherId);
  return {
    ...studentCasesToWatchValues(studentName, own, saved),
    "b0.0": teacherName,
    __teacherId: teacherId,
  };
}
