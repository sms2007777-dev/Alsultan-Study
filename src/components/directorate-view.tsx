import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileDown, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { DataTable, Loading } from "@/components/shared-ui";
import { getReportsData } from "@/lib/people-data";
import { downloadOfficialReport } from "@/lib/official-pdf";
import { logicalAbsenceDays, logicalAbsenceDeduction } from "@/lib/attendance-analytics";

export const monthLabel = (month: string) =>
  month
    ? new Intl.DateTimeFormat("ar-SA", { month: "long", year: "numeric" }).format(
        new Date(`${month}-01T00:00:00`),
      )
    : "—";

export function termLabel(month: string) {
  const m = Number(month.slice(5, 7));
  if (!m) return "—";
  if (m >= 8 && m <= 11) return "الفصل الدراسي الأول";
  if (m === 12 || m <= 3) return "الفصل الدراسي الثاني";
  return "الفصل الدراسي الثالث";
}

const headers = [
  "الترتيب",
  "الفصل",
  "الصف / المرحلة",
  "عدد الطلاب",
  "نقاط التحفيز",
  "عدد المخالفات",
  "حسم المخالفات",
  "مرات الغياب",
  "مرات التأخر",
  "دقائق التأخر",
  "صافي النقاط",
];

export function DirectorateEmbedded() {
  const query = useQuery({ queryKey: ["detailed-reports"], queryFn: getReportsData });
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [scope, setScope] = useState<"month" | "all">("month");
  const data = query.data;

  const inScope = (date?: string | null) =>
    scope === "all" ? true : Boolean(date) && date!.slice(0, 7) === month;
  const period =
    scope === "all" ? "كامل العام الدراسي" : `${monthLabel(month)} — ${termLabel(month)}`;

  const rows = useMemo(() => {
    if (!data)
      return [] as {
        id: string;
        name: string;
        grade: string;
        students: number;
        points: number;
        violations: number;
        deduction: number;
        absences: number;
        lateness: number;
        minutes: number;
        net: number;
      }[];
    const list = data.classes.map((c) => {
      const classStudents = data.students.filter((s) => s.class_id === c.id);
      const ids = new Set(classStudents.map((s) => s.id));
      const positives = data.positives.filter(
        (r) => ids.has(r.student_id) && inScope(r.awarded_at),
      );
      const violations = data.violations.filter(
        (r) => ids.has(r.student_id) && inScope(r.occurred_at),
      );
      const absenceRows = data.attendance.filter(
        (r) => ids.has(r.student_id) && r.status !== "present" && inScope(r.attendance_date),
      );
      const absences = logicalAbsenceDays(absenceRows);
      const late = data.lateness.filter((r) => ids.has(r.student_id) && inScope(r.late_date));
      const badgePoints = data.badges
        .filter((b) => ids.has(b.student_id) && inScope(b.awarded_at))
        .reduce((s, b) => s + (b.points_granted ?? 0), 0);
      const points = positives.reduce((s, r) => s + r.points, 0) + badgePoints;
      const deduction =
        violations.reduce((s, r) => s + (r.deduction_points ?? 0), 0) +
        logicalAbsenceDeduction(absenceRows) +
        late.reduce((s, r) => s + (r.deduction_points ?? 0), 0);
      const grade = c.grades
        ? `${c.grades.name}${c.grades.school_stages?.name ? ` / ${c.grades.school_stages.name}` : ""}`
        : "—";
      return {
        id: c.id,
        name: c.name,
        grade,
        students: classStudents.length,
        points,
        violations: violations.length,
        deduction,
        absences: absences.length,
        lateness: late.length,
        minutes: late.reduce((s, r) => s + r.minutes_late, 0),
        net: points - deduction,
      };
    });
    return list.sort((a, b) => b.net - a.net || b.points - a.points || a.violations - b.violations);
  }, [data, month, scope]);

  const tableRows = rows.map(
    (r, i) =>
      [
        i + 1,
        r.name,
        r.grade,
        r.students,
        r.points,
        r.violations,
        r.deduction,
        r.absences,
        r.lateness,
        r.minutes,
        r.net,
      ] as (string | number)[],
  );

  async function exportAll() {
    await downloadOfficialReport({
      title: "لوحة المديرية — ترتيب الفصول",
      schoolName: data?.school?.name ?? null,
      academicYear: data?.school?.academic_year_label ?? null,
      subtitle: period,
      headers,
      rows: tableRows,
      summary: [
        `عدد الفصول: ${rows.length}`,
        `إجمالي نقاط التحفيز: ${rows.reduce((s, r) => s + r.points, 0)} · إجمالي المخالفات: ${rows.reduce((s, r) => s + r.violations, 0)}`,
        `إجمالي الغياب: ${rows.reduce((s, r) => s + r.absences, 0)} · إجمالي التأخر: ${rows.reduce((s, r) => s + r.lateness, 0)}`,
      ],
    });
  }

  async function exportClass(classId: string) {
    if (!data) return;
    const info = rows.find((r) => r.id === classId);
    const classStudents = data.students.filter((s) => s.class_id === classId);
    const studentRows = classStudents
      .map((s) => {
        const positives = data.positives.filter(
          (r) => r.student_id === s.id && inScope(r.awarded_at),
        );
        const badgePoints = data.badges
          .filter((b) => b.student_id === s.id && inScope(b.awarded_at))
          .reduce((sum, b) => sum + (b.points_granted ?? 0), 0);
        const violations = data.violations.filter(
          (r) => r.student_id === s.id && inScope(r.occurred_at),
        );
        const absenceRows = data.attendance.filter(
          (r) => r.student_id === s.id && r.status !== "present" && inScope(r.attendance_date),
        );
        const absences = logicalAbsenceDays(absenceRows);
        const late = data.lateness.filter((r) => r.student_id === s.id && inScope(r.late_date));
        const points = positives.reduce((sum, r) => sum + r.points, 0) + badgePoints;
        const deduction =
          violations.reduce((sum, r) => sum + (r.deduction_points ?? 0), 0) +
          logicalAbsenceDeduction(absenceRows) +
          late.reduce((sum, r) => sum + (r.deduction_points ?? 0), 0);
        return {
          name: s.full_name,
          number: s.student_number,
          points,
          violations: violations.length,
          absences: absences.length,
          late: late.length,
          minutes: late.reduce((sum, r) => sum + r.minutes_late, 0),
          net: points - deduction,
        };
      })
      .sort((a, b) => b.net - a.net);
    await downloadOfficialReport({
      title: `تقرير الفصل — ${info?.name ?? ""}`,
      schoolName: data.school?.name ?? null,
      academicYear: data.school?.academic_year_label ?? null,
      subtitle: `${info?.grade ?? ""} — ${period}`,
      headers: [
        "الترتيب في الفصل",
        "الطالب",
        "رقم الطالب",
        "نقاط التحفيز",
        "عدد المخالفات",
        "مرات الغياب",
        "مرات التأخر",
        "دقائق التأخر",
        "صافي النقاط",
      ],
      rows: studentRows.map((s, i) => [
        i + 1,
        s.name,
        s.number,
        s.points,
        s.violations,
        s.absences,
        s.late,
        s.minutes,
        s.net,
      ]),
      summary: [
        `ترتيب الفصل على مستوى المدرسة: ${rows.findIndex((r) => r.id === classId) + 1} من ${rows.length}`,
        `عدد الطلاب: ${studentRows.length} · صافي نقاط الفصل: ${info?.net ?? 0}`,
      ],
    });
  }

  if (query.isLoading) return <Loading />;

  return (
    <>
      <div className="student-directorate-toolbar mb-4 flex flex-wrap items-center gap-2">
        <Label>النطاق</Label>
        <Button
          size="sm"
          variant={scope === "month" ? "default" : "outline"}
          onClick={() => setScope("month")}
        >
          شهري
        </Button>
        <Button
          size="sm"
          variant={scope === "all" ? "default" : "outline"}
          onClick={() => setScope("all")}
        >
          كامل العام
        </Button>
        {scope === "month" && (
          <>
            <input
              type="month"
              className="h-9 rounded-md border bg-background px-2"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            />
            <span className="text-sm text-muted-foreground">{termLabel(month)}</span>
          </>
        )}
        <span className="mr-auto text-sm font-bold">{period}</span>
        <Button onClick={exportAll}>
          <FileDown /> PDF ترتيب الفصول
        </Button>
        <Button variant="outline" onClick={() => window.print()}>
          <Printer /> طباعة
        </Button>
      </div>
      <DataTable
        headers={[...headers, "تقرير الفصل"]}
        rows={rows.map((r, i) => [
          i + 1,
          r.name,
          r.grade,
          r.students,
          r.points,
          r.violations,
          r.deduction,
          r.absences,
          r.lateness,
          r.minutes,
          r.net,
          <Button key={r.id} size="sm" variant="outline" onClick={() => exportClass(r.id)}>
            <FileDown /> PDF
          </Button>,
        ])}
      />
    </>
  );
}
