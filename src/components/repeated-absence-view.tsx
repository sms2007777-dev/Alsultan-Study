import { StudentWhatsAppName } from "@/components/guardian-whatsapp-button";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Clock3, FileDown, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTable, Empty, Loading } from "@/components/shared-ui";
import { getClassList, getSchoolContext, getStudentList } from "@/lib/people-data";
import { gradeOrderOf } from "@/lib/school-data";
import type { AttendanceRecord, LatenessRecord } from "@/lib/school-data";
import {
  downloadOfficialReport,
  printOfficialReport,
  type OfficialReportOptions,
} from "@/lib/official-pdf";
import { logicalAbsenceDays } from "@/lib/attendance-analytics";

const buckets = [
  { key: "3", label: "3 أيام غياب", test: (n: number) => n >= 3 && n < 5 },
  { key: "5", label: "5 أيام غياب", test: (n: number) => n >= 5 && n < 10 },
  { key: "10", label: "10 أيام غياب", test: (n: number) => n === 10 },
  { key: "more", label: "أكثر من 10 أيام", test: (n: number) => n > 10 },
] as const;

const periodText = (p: number | null | undefined) => (p ? `الحصة ${p}` : "—");

export function RepeatedAbsenceTab({
  attendance,
  lateness,
  loading,
}: {
  attendance: AttendanceRecord[];
  lateness: LatenessRecord[];
  loading: boolean;
}) {
  const students = useQuery({ queryKey: ["student-list"], queryFn: getStudentList });
  const classes = useQuery({ queryKey: ["class-list"], queryFn: getClassList });
  const context = useQuery({ queryKey: ["school-context"], queryFn: getSchoolContext });
  const [bucket, setBucket] = useState<(typeof buckets)[number]["key"]>("3");
  const [gradeId, setGradeId] = useState("all");
  const [classId, setClassId] = useState("all");
  const [search, setSearch] = useState("");

  const classList = classes.data ?? [];
  const grades = useMemo(() => {
    const map = new Map<string, string>();
    classList.forEach((c) => {
      if (c.grade_id) map.set(c.grade_id, c.grades?.name ?? "—");
    });
    return [...map.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => gradeOrderOf(a.name) - gradeOrderOf(b.name));
  }, [classList]);
  const scopedClasses =
    gradeId === "all" ? classList : classList.filter((c) => c.grade_id === gradeId);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of logicalAbsenceDays(attendance))
      map.set(r.student_id, (map.get(r.student_id) ?? 0) + 1);
    return map;
  }, [attendance]);

  const active = (students.data ?? []).filter((s) => !s.status || s.status === "active");
  const bucketCounts = buckets.map(
    (b) => active.filter((s) => b.test(counts.get(s.id) ?? 0)).length,
  );
  const current = buckets.find((b) => b.key === bucket)!;
  const rows = active
    .filter((s) => {
      if (!current.test(counts.get(s.id) ?? 0)) return false;
      if (classId !== "all" && s.class_id !== classId) return false;
      if (gradeId !== "all" && !scopedClasses.some((c) => c.id === s.class_id)) return false;
      if (search.trim() && !s.full_name.includes(search.trim())) return false;
      return true;
    })
    .sort(
      (a, b) =>
        (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) ||
        gradeOrderOf(a.classes?.grades?.name) - gradeOrderOf(b.classes?.grades?.name) ||
        (a.classes?.name ?? "").localeCompare(b.classes?.name ?? "", "ar") ||
        a.full_name.localeCompare(b.full_name, "ar"),
    );

  const base = {
    schoolName: context.data?.school?.name ?? null,
    academicYear: context.data?.school?.academic_year_label ?? null,
  };
  const headers = ["م", "الطالب", "الصف", "الفصل", "أيام الغياب", "آخر غياب"];
  const lastAbsence = (id: string) =>
    attendance
      .filter((r) => r.student_id === id && !r.is_cancelled && r.status !== "present")
      .map((r) => r.attendance_date)
      .sort()
      .pop() ?? "—";
  const tableRows = rows.map(
    (s, i) =>
      [
        i + 1,
        s.full_name,
        s.classes?.grades?.name ?? "—",
        s.classes?.name ?? "—",
        counts.get(s.id) ?? 0,
        lastAbsence(s.id),
      ] as (string | number)[],
  );
  const listReport: OfficialReportOptions = {
    ...base,
    title: `سجل الطلاب متكرري الغياب — ${current.label}`,
    headers,
    rows: tableRows,
    summary: [`عدد الطلاب: ${rows.length}`],
  };

  function studentAbsenceReport(s: (typeof rows)[number]): OfficialReportOptions {
    const recs = attendance
      .filter((r) => r.student_id === s.id && !r.is_cancelled && r.status !== "present")
      .sort((a, b) => b.attendance_date.localeCompare(a.attendance_date));
    return {
      ...base,
      title: `تقرير غياب الطالب: ${s.full_name}`,
      subtitle: `${s.classes?.grades?.name ?? ""} — ${s.classes?.name ?? ""}`,
      headers: ["م", "التاريخ", "نوع الغياب", "الحصة", "الحالة", "السبب"],
      rows: recs.map((r, i) => [
        i + 1,
        r.attendance_date,
        (r.absence_type ?? "full_day") === "period" ? "غياب حصة" : "يوم كامل",
        periodText(r.period_number),
        r.status === "excused" ? "بعذر" : "بدون عذر",
        r.reason ?? "—",
      ]),
      summary: [`إجمالي أيام الغياب: ${counts.get(s.id) ?? 0}`],
    };
  }
  function studentLateReport(s: (typeof rows)[number]): OfficialReportOptions {
    const recs = lateness
      .filter((r) => r.student_id === s.id && !r.is_cancelled)
      .sort((a, b) => b.late_date.localeCompare(a.late_date));
    return {
      ...base,
      title: `تقرير تأخر الطالب: ${s.full_name}`,
      subtitle: `${s.classes?.grades?.name ?? ""} — ${s.classes?.name ?? ""}`,
      headers: ["م", "التاريخ", "نوع التأخر", "الحصة", "الدقائق", "الحالة", "السبب"],
      rows: recs.map((r, i) => [
        i + 1,
        r.late_date,
        r.late_type === "class" ? "تأخر عن حصة" : "تأخر صباحي",
        periodText(r.period_number),
        r.minutes_late ?? 0,
        r.excused ? "بعذر" : "بدون عذر",
        r.reason ?? "—",
      ]),
      summary: [`إجمالي مرات التأخر: ${recs.length}`],
    };
  }

  if (loading || students.isLoading) return <Loading />;

  return (
    <div className="student-repeated-absence space-y-4">
      <div className="student-repeated-absence-buckets flex flex-wrap gap-2">
        {buckets.map((b, i) => (
          <Button
            key={b.key}
            size="sm"
            variant={bucket === b.key ? "default" : "outline"}
            onClick={() => setBucket(b.key)}
          >
            {b.label} ({bucketCounts[i]})
          </Button>
        ))}
      </div>
      <div className="student-repeated-absence-filters grid gap-3 rounded-lg border bg-card p-4 md:grid-cols-4">
        <div>
          <Label>الصف</Label>
          <Select
            value={gradeId}
            onValueChange={(v) => {
              setGradeId(v);
              setClassId("all");
            }}
          >
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الصفوف</SelectItem>
              {grades.map((g) => (
                <SelectItem key={g.id} value={g.id}>
                  {g.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>الفصل</Label>
          <Select value={classId} onValueChange={setClassId}>
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الفصول</SelectItem>
              {scopedClasses.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>اسم الطالب</Label>
          <Input
            className="mt-2"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث بالاسم"
          />
        </div>
        <div className="flex items-end gap-2">
          <Button variant="outline" onClick={() => void printOfficialReport(listReport)}>
            <Printer className="size-4" />
            طباعة
          </Button>
          <Button variant="outline" onClick={() => void downloadOfficialReport(listReport)}>
            <FileDown className="size-4" />
            PDF
          </Button>
        </div>
      </div>
      {rows.length ? (
        <DataTable
          headers={[...headers, "تقارير الطالب"]}
          rows={rows.map((s, i) => [
            i + 1,
            <StudentWhatsAppName
              key="student"
              studentId={s.id}
              studentName={s.full_name}
              details={`عدد أيام الغياب: ${counts.get(s.id) ?? 0}\n${studentAbsenceReport(s)
                .rows.map((r) => `${r[1]}: ${r[4]} ${r[5]}`)
                .join("\n")}`}
            />,
            ...(tableRows[i]?.slice(2) ?? []),
            <div key={s.id} className="flex flex-wrap gap-1">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void printOfficialReport(studentAbsenceReport(s))}
              >
                <Printer className="size-4" />
                الغياب
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void printOfficialReport(studentLateReport(s))}
              >
                <Clock3 className="size-4" />
                التأخر
              </Button>
            </div>,
          ])}
        />
      ) : (
        <Empty title="لا يوجد طلاب في هذه الفئة" subtitle="غيّر الفئة أو التصفية." />
      )}
    </div>
  );
}
