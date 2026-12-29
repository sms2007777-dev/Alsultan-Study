import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileDown, FileSpreadsheet, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTable, Loading, Module, SearchField } from "@/components/shared-ui";
import { getStudentList, getStudentProfile } from "@/lib/people-data";
import { getExcuseUrl } from "@/lib/school-data";
import { toast } from "sonner";
import { StudentAchievements } from "@/components/student-achievements";
import {
  logicalAbsenceDays,
  logicalAbsenceDeduction,
  logicalFullDayAbsences,
  logicalPeriodAbsences,
} from "@/lib/attendance-analytics";
import { downloadOfficialReport } from "@/lib/official-pdf";

async function openAttachment(path: string) {
  try {
    window.open(await getExcuseUrl(path), "_blank", "noopener");
  } catch {
    toast.error("تعذر فتح المرفق");
  }
}

const terms = {
  all: { label: "كل العام الدراسي", from: "01-01", to: "12-31" },
  t1: { label: "الفصل الدراسي الأول", from: "08-01", to: "11-30" },
  t2: { label: "الفصل الدراسي الثاني", from: "12-01", to: "03-15" },
  t3: { label: "الفصل الدراسي الثالث", from: "03-16", to: "06-30" },
} as const;
type TermKey = keyof typeof terms;

function inTerm(date: string, term: TermKey) {
  if (term === "all") return true;
  const md = date.slice(5, 10);
  const { from, to } = terms[term];
  return from <= to ? md >= from && md <= to : md >= from || md <= to;
}

export function StudentProfileView() {
  const students = useQuery({ queryKey: ["student-list"], queryFn: getStudentList });
  const [gradeId, setGradeId] = useState("");
  const [classId, setClassId] = useState("");
  const [nameSearch, setNameSearch] = useState("");
  const [studentId, setStudentId] = useState("");
  const [term, setTerm] = useState<TermKey>("all");
  const profile = useQuery({
    queryKey: ["student-profile", studentId],
    queryFn: () => getStudentProfile(studentId),
    enabled: Boolean(studentId),
  });

  const gradeOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of students.data ?? []) {
      if (s.classes?.grade_id && s.classes.grades?.name && !map.has(s.classes.grade_id))
        map.set(s.classes.grade_id, s.classes.grades.name);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [students.data]);

  const classOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of students.data ?? []) {
      if (
        s.class_id &&
        s.classes?.name &&
        (!gradeId || s.classes?.grade_id === gradeId) &&
        !map.has(s.class_id)
      )
        map.set(s.class_id, s.classes.name);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [students.data, gradeId]);

  const filteredStudents = useMemo(() => {
    let list = students.data ?? [];
    if (gradeId) list = list.filter((s) => s.classes?.grade_id === gradeId);
    if (classId) list = list.filter((s) => s.class_id === classId);
    const q = nameSearch.trim();
    if (q) list = list.filter((s) => s.full_name.includes(q) || s.student_number.includes(q));
    return list;
  }, [students.data, gradeId, classId, nameSearch]);

  const data = profile.data;
  const view = useMemo(() => {
    if (!data) return null;
    const attendance = data.attendance.filter((r) => inTerm(r.attendance_date, term));
    const lateness = data.lateness.filter((r) => inTerm(r.late_date, term));
    const positives = data.positives.filter((r) => inTerm(r.awarded_at.slice(0, 10), term));
    const violations = data.violations.filter((r) => inTerm(r.occurred_at.slice(0, 10), term));
    const exams = data.exams.filter((r) =>
      inTerm(r.exams?.exam_date ?? r.created_at.slice(0, 10), term),
    );
    const absenceRows = attendance.filter((r) => r.status !== "present");
    const absenceDays = logicalAbsenceDays(absenceRows);
    const fullDayAbsences = logicalFullDayAbsences(absenceRows);
    const periodAbsences = logicalPeriodAbsences(absenceRows);
    const absenceDeduction = logicalAbsenceDeduction(absenceRows);
    const latenessDeduction = lateness.reduce((s, r) => s + (r.deduction_points ?? 0), 0);
    const violationDeduction = violations.reduce((s, r) => s + (r.deduction_points ?? 0), 0);
    return {
      attendance,
      lateness,
      positives,
      violations,
      exams,
      absences: absenceDays.length,
      excusedAbsences: absenceDays.filter((r) => r.status === "excused").length,
      unexcusedAbsences: absenceDays.filter((r) => r.status === "absent").length,
      fullDayAbsences: fullDayAbsences.length,
      periodAbsences: periodAbsences.length,
      morningLate: lateness.filter((r) => (r.late_type ?? "morning") === "morning").length,
      classLate: lateness.filter((r) => r.late_type === "class").length,
      minutes: lateness.reduce((s, r) => s + r.minutes_late, 0),
      points: positives.reduce((s, r) => s + r.points, 0),
      examPoints: exams.reduce((s, r) => s + r.points, 0),
      absenceDeduction,
      latenessDeduction,
      violationDeduction,
      deductions: absenceDeduction + latenessDeduction + violationDeduction,
    };
  }, [data, term]);

  const duration = (total: number) => {
    const h = Math.floor(total / 60);
    return h ? `${h} ساعة و${total % 60} دقيقة` : `${total} دقيقة`;
  };

  const studentName = data?.student?.full_name ?? "";
  const sheet = () => {
    if (!view) return [] as (string | number)[][];
    return [
      ["ملف الطالب", studentName, terms[term].label],
      [],
      ["الغياب", "التاريخ", "الحالة", "السبب"],
      ...view.attendance.map((r) => [
        "",
        r.attendance_date,
        r.status === "absent" ? "غائب" : r.status === "excused" ? "بعذر" : "حاضر",
        r.reason ?? "",
      ]),
      [],
      ["التأخر", "التاريخ", "النوع", "الدقائق"],
      ...view.lateness.map((r) => [
        "",
        r.late_date,
        r.late_type === "class" ? `عن الحصة ${r.period_number ?? ""}` : "صباحي",
        r.minutes_late,
      ]),
      [],
      ["السلوك الإيجابي", "التاريخ", "السلوك", "النقاط"],
      ...view.positives.map((r) => ["", r.awarded_at.slice(0, 10), r.category, r.points]),
      [],
      ["الاختبارات", "التاريخ", "المادة", "الاختبار", "الدرجة والنقاط"],
      ...view.exams.map((r) => [
        "",
        r.exams?.exam_date ?? r.created_at.slice(0, 10),
        r.exams?.subjects?.name ?? "—",
        r.exams?.title ?? "—",
        `${r.score} من ${r.exams?.max_score ?? 20} (${r.points} نقطة)`,
      ]),
      [],
      ["المخالفات", "التاريخ", "المخالفة", "الدرجة", "الحسم"],
      ...view.violations.map((r) => [
        "",
        r.occurred_at.slice(0, 10),
        r.category,
        r.violation_degree ?? "",
        r.deduction_points ?? 0,
      ]),
      [],
      ["الإحالات", "التاريخ", "الموضوع", "الحالة", "الإجراء النهائي"],
      ...data!.cases.map((r) => [
        "",
        r.created_at.slice(0, 10),
        r.title,
        r.status,
        r.final_action ?? "",
      ]),
    ];
  };

  async function excel() {
    const XLSX = await import("xlsx");
    const ws = XLSX.utils.aoa_to_sheet(sheet());
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "ملف الطالب");
    XLSX.writeFile(wb, `ملف-${studentName}.xlsx`);
  }

  async function pdf() {
    await downloadOfficialReport({
      title: `ملف الطالب — ${studentName}`,
      subtitle: terms[term].label,
      orientation: "portrait",
      headers: ["البند", "القيمة"],
      rows: [
        ["مجموع الغياب", String(view?.absences ?? 0)],
        ["مرات التأخر", String(view?.lateness.length ?? 0)],
        ["دقائق التأخر", String(view?.minutes ?? 0)],
        ["نقاط السلوك الإيجابي", String(view?.points ?? 0)],
        ["نقاط الاختبارات", String(view?.examPoints ?? 0)],
        ["عدد المخالفات", String(view?.violations.length ?? 0)],
        ["مجموع درجات الحسم", String(view?.deductions ?? 0)],
      ],
    });
  }

  return (
    <Module
      title="ملف الطالب"
      subtitle="ملخص شامل للغياب والتأخر والمخالفات والسلوك الإيجابي مع تقارير فصلية"
    >
      <div className="student-profile-filters mb-5 grid gap-3 rounded-lg border bg-card p-4 md:grid-cols-2 lg:grid-cols-3">
        <div>
          <Label>الصف</Label>
          <Select
            value={gradeId}
            onValueChange={(v) => {
              setGradeId(v);
              setClassId("");
              setStudentId("");
            }}
          >
            <SelectTrigger className="mt-2">
              <SelectValue placeholder="اختر الصف" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">الكل</SelectItem>
              {gradeOptions.map((g) => (
                <SelectItem key={g.id} value={g.id}>
                  {g.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>الفصل</Label>
          <Select
            value={classId}
            onValueChange={(v) => {
              setClassId(v);
              setStudentId("");
            }}
          >
            <SelectTrigger className="mt-2">
              <SelectValue placeholder={gradeId ? "اختر الفصل" : "اختر الصف أولًا"} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">الكل</SelectItem>
              {classOptions.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>البحث بالاسم أو الرقم</Label>
          <SearchField
            className="mt-2"
            value={nameSearch}
            onChange={setNameSearch}
            placeholder="اكتب اسم الطالب أو رقمه"
          />
        </div>
        <div>
          <Label>الطالب</Label>
          <Select value={studentId} onValueChange={setStudentId}>
            <SelectTrigger className="mt-2">
              <SelectValue
                placeholder={
                  gradeId || classId || nameSearch
                    ? "اختر الطالب"
                    : "اختر الصف أو الفصل أو اكتب اسمًا"
                }
              />
            </SelectTrigger>
            <SelectContent>
              {filteredStudents.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.full_name} — {s.student_number}
                  {s.classes?.name ? ` (${s.classes.name})` : ""}
                </SelectItem>
              ))}
              {!filteredStudents.length && (
                <div className="p-3 text-center text-sm text-muted-foreground">
                  لا يوجد طلاب مطابقون
                </div>
              )}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>الفصل الدراسي</Label>
          <Select value={term} onValueChange={(v) => setTerm(v as TermKey)}>
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(terms).map(([k, t]) => (
                <SelectItem key={k} value={k}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {!studentId && <p className="text-muted-foreground">اختر طالبًا لعرض ملفه الكامل.</p>}
      {studentId && profile.isLoading && <Loading />}
      {studentId && view && (
        <div className="space-y-6">
          <div className="student-profile-stats grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                ["إجمالي الغياب بعذر", view.excusedAbsences],
                ["إجمالي الغياب بدون عذر", view.unexcusedAbsences],
                ["إجمالي أيام الغياب الفعلية", view.absences],
                ["غياب اليوم الكامل", view.fullDayAbsences],
                ["إجمالي الحصص الغائب عنها", view.periodAbsences],
                ["إجمالي مرات التأخر", view.lateness.length],
                ["التأخر عن الطابور", view.morningLate],
                ["التأخر عن الحصص", view.classLate],
                ["إجمالي مدة التأخر", duration(view.minutes)],
                ["حسم الغياب", view.absenceDeduction],
                ["حسم التأخر", view.latenessDeduction],
                ["حسم المخالفات", view.violationDeduction],
                ["إجمالي الحسم الكلي", view.deductions],
                ["نقاط السلوك الإيجابي", view.points],
                ["نقاط الاختبارات", view.examPoints],
                ["عدد المخالفات", view.violations.length],
                [
                  "الإحالات المفتوحة",
                  data!.cases.filter((c) => !["resolved", "closed"].includes(c.status)).length,
                ],
                ["الإحالات المغلقة", data!.cases.filter((c) => c.status === "closed").length],
              ] as [string, string | number][]
            ).map(([label, value]) => (
              <div key={label} className="student-profile-stat rounded-lg border bg-card p-4">
                <p className="text-sm text-muted-foreground">{label}</p>
                <p className="mt-1 text-2xl font-bold">{value}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={excel}>
              <FileSpreadsheet /> Excel
            </Button>
            <Button variant="outline" onClick={pdf}>
              <FileDown /> PDF
            </Button>
            <Button variant="outline" onClick={() => window.print()}>
              <Printer /> طباعة
            </Button>
          </div>
          <section className="student-profile-section">
            <h3 className="mb-3 font-bold">جميع عمليات تسجيل الغياب</h3>
            <DataTable
              headers={[
                "التاريخ",
                "نوع العذر",
                "نوع الغياب",
                "الحصة",
                "وقت التسجيل",
                "المعلم المسجل",
                "صفته",
                "آخر تعديل",
                "المستخدم المعدّل",
                "درجة الحسم",
                "الملاحظات",
              ]}
              rows={view.attendance
                .filter((r) => r.status !== "present")
                .map((r) => [
                  r.attendance_date,
                  r.status === "excused" ? "بعذر" : "بدون عذر",
                  (r.absence_type ?? "full_day") === "period" ? "حصة دراسية" : "يوم كامل",
                  r.period_number ? `الحصة ${r.period_number}` : "—",
                  new Date(r.recorded_at).toLocaleTimeString("ar-SA"),
                  r.recorder?.full_name ?? "—",
                  r.recorder?.user_roles?.map((item) => item.role).join("، ") || "—",
                  r.updated_by ? new Date(r.updated_at).toLocaleString("ar-SA") : "—",
                  r.editor?.full_name ?? "—",
                  r.deduction_points ?? 0,
                  r.reason ?? "—",
                ])}
            />
          </section>
          <section>
            <h3 className="mb-3 font-bold">سجل التأخر</h3>
            <DataTable
              headers={[
                "التاريخ",
                "نوع العذر",
                "نوع التأخر",
                "الحصة",
                "مدة التأخر",
                "درجة الحسم",
                "الملاحظات",
              ]}
              rows={view.lateness.map((r) => [
                r.late_date,
                r.excused ? "بعذر" : "بدون عذر",
                r.late_type === "class" ? "عن حصة" : "عن الطابور",
                r.period_number ? `الحصة ${r.period_number}` : "—",
                duration(r.minutes_late),
                r.deduction_points ?? 0,
                r.reason ?? "—",
              ])}
            />
          </section>
          <section>
            <h3 className="mb-3 font-bold">سجل السلوك الإيجابي والتحفيز</h3>
            {data!.ranking && (
              <div className="mb-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {(
                  [
                    ["نقاط التحفيز الكلية", data!.ranking.points],
                    ["حسم المخالفات", data!.ranking.deduction],
                    ["الرصيد الصافي", data!.ranking.net],
                    [
                      "الترتيب على المدرسة",
                      data!.ranking.schoolNet.rank
                        ? `${data!.ranking.schoolNet.rank} من ${data!.ranking.schoolNet.total}`
                        : "—",
                    ],
                    [
                      "الترتيب على الفصل",
                      data!.ranking.classroom.rank
                        ? `${data!.ranking.classroom.rank} من ${data!.ranking.classroom.total}`
                        : "—",
                    ],
                  ] as [string, string | number][]
                ).map(([label, value]) => (
                  <div key={label} className="rounded-lg border bg-card p-4">
                    <p className="text-sm text-muted-foreground">{label}</p>
                    <p className="mt-1 text-2xl font-bold">{value}</p>
                  </div>
                ))}
              </div>
            )}
            <DataTable
              headers={["التاريخ", "السلوك", "الحصة", "النقاط", "رسالة التحفيز", "مرفق"]}
              rows={view.positives.map((r) => [
                r.occurred_on ?? r.awarded_at.slice(0, 10),
                r.category,
                r.period_number ? `الحصة ${r.period_number}` : "—",
                r.points,
                r.encouragement_message ?? "—",
                r.attachment_path ? (
                  <Button
                    key="f"
                    size="sm"
                    variant="outline"
                    onClick={() => openAttachment(r.attachment_path!)}
                  >
                    عرض المرفق
                  </Button>
                ) : (
                  "—"
                ),
              ])}
            />
          </section>
          <StudentAchievements
            studentId={studentId}
            rank={{
              school: data!.ranking?.schoolNet.rank ?? null,
              total: data!.ranking?.schoolNet.total ?? 0,
              classroom: data!.ranking?.classroom.rank ?? null,
              classTotal: data!.ranking?.classroom.total ?? 0,
            }}
          />
          <section>
            <h3 className="mb-3 font-bold">المخالفات</h3>
            <DataTable
              headers={["التاريخ", "المخالفة", "الدرجة", "درجة الحسم", "الحالة"]}
              rows={view.violations.map((r) => [
                r.occurred_at.slice(0, 10),
                r.category,
                `الدرجة ${r.violation_degree ?? 1}`,
                r.deduction_points != null ? `${r.deduction_points}` : "بدون حسم",
                r.status === "open" ? "مفتوحة" : "تمت المعالجة",
              ])}
            />
          </section>
          <section>
            <h3 className="mb-3 font-bold">الإحالات</h3>
            <DataTable
              headers={["التاريخ", "الموضوع", "الحالة"]}
              rows={data!.cases.map((c) => [c.created_at.slice(0, 10), c.title, c.status])}
            />
          </section>
          <section>
            <h3 className="mb-3 font-bold">الإجراءات والتواصل الإرشادي</h3>
            <DataTable
              headers={["التاريخ", "المنفذ", "الإجراء", "الملاحظات"]}
              rows={data!.caseActions.map((a) => [
                a.created_at.slice(0, 10),
                a.profiles?.full_name ?? "—",
                a.guidance_action || a.guardian_contact || a.treatment_plan || a.action_type,
                a.notes ?? "—",
              ])}
            />
          </section>
        </div>
      )}
    </Module>
  );
}
