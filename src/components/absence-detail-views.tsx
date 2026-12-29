import { StudentWhatsAppName } from "@/components/guardian-whatsapp-button";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileDown, FileSpreadsheet, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTable, Loading, SearchField } from "@/components/shared-ui";
import { BulkDeleteBar, RecordActions } from "@/components/record-actions";
import {
  getStaffDirectory,
  getClassList,
  getSchoolContext,
  getStudentList,
} from "@/lib/people-data";
import { roleLabels, gradeOrderOf } from "@/lib/school-data";
import { downloadOfficialReport } from "@/lib/official-pdf";
import type { AttendanceRecord, ClassAttendanceObservation } from "@/lib/school-data";
import {
  logicalAbsenceDays,
  logicalFullDayAbsences,
  logicalPeriodAbsences,
} from "@/lib/attendance-analytics";

const periodLabels: Record<number, string> = {
  1: "الحصة الأولى",
  2: "الحصة الثانية",
  3: "الحصة الثالثة",
  4: "الحصة الرابعة",
  5: "الحصة الخامسة",
  6: "الحصة السادسة",
  7: "الحصة السابعة",
};
const isPeriod = (r: AttendanceRecord) => (r.absence_type ?? "full_day") === "period";
const timeText = (value: string | null | undefined) =>
  value
    ? new Intl.DateTimeFormat("ar-SA", { hour: "2-digit", minute: "2-digit" }).format(
        new Date(value),
      )
    : "—";

function useLookups() {
  const staff = useQuery({ queryKey: ["staff-directory"], queryFn: getStaffDirectory });
  const classes = useQuery({ queryKey: ["class-list"], queryFn: getClassList });
  const context = useQuery({ queryKey: ["school-context"], queryFn: getSchoolContext });
  const recorder = (id: string | null) => {
    const person = staff.data?.find((p) => p.id === id);
    if (!person) return { name: "—", role: "—" };
    return {
      name: person.full_name,
      role: person.roles.map((r) => roleLabels[r] ?? r).join("، ") || "—",
    };
  };
  return { staff, classes, context, recorder };
}

async function exportExcel(name: string, headers: string[], rows: (string | number)[][]) {
  const XLSX = await import("xlsx");
  const sheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "التقرير");
  XLSX.writeFile(book, `${name}.xlsx`);
}

export function PeriodAbsenceTab({
  records,
  loading,
  policy,
}: {
  records: AttendanceRecord[];
  loading: boolean;
  policy?: { isMainAdmin: boolean; userId?: string | undefined };
}) {
  const { classes, context, recorder } = useLookups();
  const [selected, setSelected] = useState<string[]>([]);
  const [gradeId, setGradeId] = useState("all");
  const [classId, setClassId] = useState("all");
  const [period, setPeriod] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");

  const classList = classes.data ?? [];
  const grades = useMemo(() => {
    const map = new Map<string, string>();
    classList.forEach((c) => {
      if (c.grade_id) map.set(c.grade_id, c.grades?.name ?? "—");
    });
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [classList]);
  const scopedClasses =
    gradeId === "all" ? classList : classList.filter((c) => c.grade_id === gradeId);

  const rows = useMemo(
    () =>
      records
        .filter((r) => {
          if (r.is_cancelled || r.status === "present" || !isPeriod(r)) return false;
          if (classId !== "all" && r.class_id !== classId) return false;
          if (gradeId !== "all" && !scopedClasses.some((c) => c.id === r.class_id)) return false;
          if (period !== "all" && String(r.period_number ?? "") !== period) return false;
          if (from && r.attendance_date < from) return false;
          if (to && r.attendance_date > to) return false;
          const text = `${r.students?.full_name ?? ""} ${r.students?.student_number ?? ""} ${r.students?.classes?.name ?? ""}`;
          if (search && !text.includes(search.trim())) return false;
          return true;
        })
        .sort(
          (a, b) =>
            gradeOrderOf(a.students?.classes?.grades?.name) -
              gradeOrderOf(b.students?.classes?.grades?.name) ||
            (a.students?.classes?.name ?? "").localeCompare(
              b.students?.classes?.name ?? "",
              "ar",
            ) ||
            (a.students?.full_name ?? "").localeCompare(b.students?.full_name ?? "", "ar") ||
            b.attendance_date.localeCompare(a.attendance_date) ||
            (a.period_number ?? 0) - (b.period_number ?? 0),
        ),
    [records, classId, gradeId, period, from, to, search, scopedClasses],
  );

  const headers = [
    "الطالب",
    "الصف/الفصل",
    "التاريخ",
    "الحصة",
    "وقت الرصد",
    "نوع العذر",
    "السبب",
    "درجة الحسم",
    "الراصد",
    "صفة الراصد",
  ];
  const isMainAdmin = policy?.isMainAdmin ?? false;
  const canDeleteRow = (r: AttendanceRecord) =>
    isMainAdmin || Boolean(policy?.userId && r.recorded_by === policy.userId);
  const deletableIds = rows.filter(canDeleteRow).map((r) => r.id);
  const canDelete = deletableIds.length > 0;
  const tableHeaders = canDelete ? ["تحديد", ...headers, "الإجراءات"] : headers;
  const exportRows = rows.map((r) => {
    const who = recorder(r.recorded_by);
    return [
      r.students?.full_name ?? "—",
      `${r.students?.classes?.grades?.name ?? "—"} / ${r.students?.classes?.name ?? "—"}`,
      r.attendance_date,
      r.period_number ? (periodLabels[r.period_number] ?? `الحصة ${r.period_number}`) : "—",
      timeText(r.recorded_at),
      r.status === "excused" ? "بعذر" : "بدون عذر",
      r.reason || "—",
      r.deduction_points ?? 0,
      who.name,
      who.role,
    ] as (string | number)[];
  });
  const logicalPeriods = logicalPeriodAbsences(rows);
  const summary = `عمليات التسجيل: ${rows.length} · حصص الغياب الفعلية: ${logicalPeriods.length} · الطلاب: ${new Set(rows.map((r) => r.student_id)).size} · مجموع الحسم: ${logicalPeriods.reduce((s, r) => s + (r.deduction_points ?? 0), 0)}`;

  async function pdf() {
    await downloadOfficialReport({
      title: "تقرير غياب الحصص المفصل",
      schoolName: context.data?.school?.name ?? null,
      academicYear: context.data?.school?.academic_year_label ?? null,
      subtitle: `${from || "البداية"} إلى ${to || "اليوم"}`,
      headers,
      rows: exportRows,
      summary: [summary],
    });
  }

  if (loading) return <Loading />;

  return (
    <div>
      <div className="student-absence-filters mb-4 grid gap-3 rounded-lg border bg-card p-4 md:grid-cols-3">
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
          <Label>الحصة</Label>
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الحصص</SelectItem>
              {[1, 2, 3, 4, 5, 6, 7].map((p) => (
                <SelectItem key={p} value={String(p)}>
                  {periodLabels[p]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>من تاريخ</Label>
          <Input
            className="mt-2"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </div>
        <div>
          <Label>إلى تاريخ</Label>
          <Input className="mt-2" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div>
          <Label>بحث بالطالب</Label>
          <SearchField
            className="mt-2"
            placeholder="الاسم أو رقم الطالب"
            value={search}
            onChange={setSearch}
          />
        </div>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button onClick={() => exportExcel("غياب الحصص", headers, exportRows)}>
          <FileSpreadsheet /> Excel
        </Button>
        <Button variant="outline" onClick={pdf}>
          <FileDown /> PDF
        </Button>
        <Button variant="outline" onClick={() => window.print()}>
          <Printer /> طباعة
        </Button>
        <span className="mr-auto text-sm font-bold">{summary}</span>
      </div>
      {canDelete && (
        <BulkDeleteBar
          entity="attendance"
          mode={isMainAdmin ? "admin" : "self"}
          ids={selected.filter((id) => deletableIds.includes(id))}
          total={deletableIds.length}
          onToggleAll={(checked) => setSelected(checked ? deletableIds : [])}
          onClear={() => setSelected([])}
          noun="سجل غياب حصة"
          invalidate={[
            ["attendance-records"],
            ["dashboard"],
            ["boards"],
            ["student-profile"],
            ["cancelled-records"],
          ]}
        />
      )}
      <DataTable
        headers={tableHeaders}
        rows={rows.map((r) => {
          const who = recorder(r.recorded_by);
          return [
            ...(canDelete
              ? [
                  canDeleteRow(r) ? (
                    <Checkbox
                      key="s"
                      aria-label="تحديد السجل"
                      checked={selected.includes(r.id)}
                      onCheckedChange={(v) =>
                        setSelected((prev) =>
                          v ? [...new Set([...prev, r.id])] : prev.filter((id) => id !== r.id),
                        )
                      }
                    />
                  ) : (
                    <span key="s" />
                  ),
                ]
              : []),
            <span key="n">
              <StudentWhatsAppName
                studentId={r.student_id}
                studentName={r.students?.full_name ?? "—"}
                details={`غياب الحصة ${r.period_number ?? "—"} بتاريخ ${r.attendance_date}\n${r.reason ?? ""}`}
              />
              <span className="block text-xs text-muted-foreground">
                {r.students?.student_number ?? "—"}
              </span>
            </span>,
            `${r.students?.classes?.grades?.name ?? "—"} / ${r.students?.classes?.name ?? "—"}`,
            r.attendance_date,
            <Badge key="p" variant="outline">
              {r.period_number
                ? (periodLabels[r.period_number] ?? `الحصة ${r.period_number}`)
                : "—"}
            </Badge>,
            timeText(r.recorded_at),
            <Badge key="e" variant={r.status === "excused" ? "secondary" : "destructive"}>
              {r.status === "excused" ? "بعذر" : "بدون عذر"}
            </Badge>,
            r.reason || "—",
            r.deduction_points ?? 0,
            who.name,
            <span key="r" className="text-xs text-muted-foreground">
              {who.role}
            </span>,
            ...(canDelete
              ? [
                  <span key="a" className="flex gap-1">
                    <RecordActions
                      entity="attendance"
                      id={r.id}
                      isCancelled={r.is_cancelled}
                      canCancel={false}
                      canRestore={false}
                      canDelete={isMainAdmin}
                      canSelfDelete={canDeleteRow(r)}
                      invalidate={[
                        ["attendance-records"],
                        ["dashboard"],
                        ["boards"],
                        ["student-profile"],
                        ["cancelled-records"],
                      ]}
                    />
                  </span>,
                ]
              : []),
          ];
        })}
      />
    </div>
  );
}

export function DailyAbsenceBoard({
  records,
  observations,
  loading,
}: {
  records: AttendanceRecord[];
  observations: ClassAttendanceObservation[];
  loading: boolean;
}) {
  const { classes, context, recorder } = useLookups();
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [gradeId, setGradeId] = useState("all");
  const [classId, setClassId] = useState("all");
  const classList = classes.data ?? [];
  const grades = useMemo(() => {
    const map = new Map<string, string>();
    classList.forEach((c) => {
      if (c.grade_id) map.set(c.grade_id, c.grades?.name ?? "—");
    });
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [classList]);
  const classOptions = useMemo(
    () => (gradeId === "all" ? classList : classList.filter((c) => c.grade_id === gradeId)),
    [classList, gradeId],
  );

  const dayRecords = records.filter(
    (r) => !r.is_cancelled && r.status !== "present" && r.attendance_date === date,
  );
  const scoped = classOptions.filter((c) => classId === "all" || c.id === classId);

  const board = scoped.map((c) => {
    const mine = dayRecords.filter((r) => r.class_id === c.id);
    const fullDay = logicalFullDayAbsences(mine);
    const periodsMissed = logicalPeriodAbsences(mine);
    const observation = observations.find((r) => r.class_id === c.id && r.attendance_date === date);
    const observed = mine.length > 0 || Boolean(observation);
    const recorders =
      [
        ...new Set(mine.map((r) => recorder(r.recorded_by).name).filter((n) => n && n !== "—")),
      ].join("، ") || "—";
    return {
      id: c.id,
      grade: c.grades?.name ?? "—",
      name: c.name,
      fullDay,
      periodsMissed,
      names: fullDay
        .map((r) => r.students?.full_name ?? "—")
        .sort((a, b) => a.localeCompare(b, "ar")),
      periodsText:
        [...new Set(periodsMissed.map((r) => r.period_number).filter(Boolean))]
          .sort((a, b) => (a ?? 0) - (b ?? 0))
          .map((p) => periodLabels[p as number] ?? `الحصة ${p}`)
          .join("، ") || "—",
      recorders,
      observed,
      observationRecorder: observation?.recorder?.full_name ?? "—",
    };
  });
  const noAbsenceText = "لا يوجد غياب";
  const notObservedText = "لم يتم الرصد";
  const statusText = (row: (typeof board)[number]) =>
    row.names.length ? row.names.join("، ") : row.observed ? noAbsenceText : notObservedText;
  const recorderText = (row: (typeof board)[number]) =>
    row.recorders !== "—" ? row.recorders : row.observationRecorder;

  const headers = [
    "الصف",
    "الفصل",
    "غياب يوم كامل",
    "أسماء الغائبين",
    "سجلات غياب الحصص",
    "الحصص المفقودة",
    "المعلم المُدخل",
  ];
  const exportRows = board.map(
    (c) =>
      [
        c.grade,
        c.name,
        c.fullDay.length,
        statusText(c),
        c.periodsMissed.length,
        c.periodsText,
        recorderText(c),
      ] as (string | number)[],
  );
  const summary = `التاريخ: ${date} · غياب يوم كامل: ${board.reduce((s, c) => s + c.fullDay.length, 0)} · غياب حصص: ${board.reduce((s, c) => s + c.periodsMissed.length, 0)}`;

  async function pdf() {
    const pdfRows = board.flatMap((c) => {
      const sortedNames = [...c.names].sort((a, b) => a.localeCompare(b, "ar"));
      if (!sortedNames.length) {
        return [
          [
            c.grade,
            c.name,
            0,
            c.observed ? noAbsenceText : notObservedText,
            c.periodsMissed.length,
            c.periodsText,
            recorderText(c),
          ] as (string | number)[],
        ];
      }
      return sortedNames.map(
        (studentName, index) =>
          [
            c.grade,
            c.name,
            1,
            studentName,
            index === 0 ? c.periodsMissed.length : "—",
            index === 0 ? c.periodsText : "—",
            index === 0 ? recorderText(c) : "—",
          ] as (string | number)[],
      );
    });
    await downloadOfficialReport({
      title: "غياب اليوم الكامل حسب الصف والفصل",
      schoolName: context.data?.school?.name ?? null,
      academicYear: context.data?.school?.academic_year_label ?? null,
      subtitle: date,
      headers,
      rows: pdfRows,
      summary: [summary],
    });
  }

  if (loading) return <Loading />;

  return (
    <div className="student-full-day-absence">
      <div className="student-full-day-filters mb-4 grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="min-w-0">
          <Label>التاريخ</Label>
          <Input
            className="mt-2"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        <div className="min-w-0">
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
        <div className="min-w-0">
          <Label>الفصل</Label>
          <Select value={classId} onValueChange={setClassId}>
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الفصول</SelectItem>
              {classOptions.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.grades?.name ?? "—"} / {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="mb-4 space-y-3">
        <p className="rounded-lg border bg-muted/40 p-3 text-xs font-bold sm:text-sm">{summary}</p>
        <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
          <Button
            className="w-full sm:w-auto"
            onClick={() => exportExcel("غياب اليوم الكامل", headers, exportRows)}
          >
            <FileSpreadsheet /> Excel
          </Button>
          <Button className="w-full sm:w-auto" variant="outline" onClick={pdf}>
            <FileDown /> PDF
          </Button>
          <Button className="w-full sm:w-auto" variant="outline" onClick={() => window.print()}>
            <Printer /> طباعة
          </Button>
        </div>
      </div>
      <div className="hidden md:block">
        <DataTable
          headers={headers}
          rows={board.map((c) => [
            c.grade,
            c.name,
            <Badge key="f" variant={c.fullDay.length ? "destructive" : "secondary"}>
              {c.fullDay.length}
            </Badge>,
            <div key="s" className="flex max-w-md flex-wrap gap-1.5">
              {c.names.length ? (
                [...c.fullDay]
                  .sort((a, b) =>
                    (a.students?.full_name ?? "").localeCompare(b.students?.full_name ?? "", "ar"),
                  )
                  .map((r) => (
                    <StudentWhatsAppName
                      key={r.student_id}
                      studentId={r.student_id}
                      studentName={r.students?.full_name ?? "طالب"}
                      details={`غياب بتاريخ ${date} — ${r.status === "excused" ? "بعذر" : "بدون عذر"}\n${r.reason ?? ""}`}
                    />
                  ))
              ) : (
                <span
                  className={
                    c.observed
                      ? "rounded-md border border-success/40 bg-success/10 px-2.5 py-1 text-xs font-bold leading-5 text-success"
                      : "rounded-md border border-warning/40 bg-warning/10 px-2.5 py-1 text-xs font-bold leading-5 text-warning-foreground"
                  }
                >
                  {c.observed ? noAbsenceText : notObservedText}
                </span>
              )}
            </div>,
            c.periodsMissed.length,
            <span key="p" className="text-xs text-muted-foreground">
              {c.periodsText}
            </span>,
            <span key="rec" className="text-xs text-muted-foreground">
              {recorderText(c)}
            </span>,
          ])}
        />
      </div>
      <div className="grid gap-3 md:hidden">
        {board.map((c) => (
          <div key={c.id} className="rounded-xl border bg-card p-4">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
              <p className="min-w-0 truncate font-black">
                {c.grade} / {c.name}
              </p>
              <Badge className="shrink-0" variant={c.fullDay.length ? "destructive" : "secondary"}>
                {c.fullDay.length
                  ? `${c.fullDay.length} غياب`
                  : c.observed
                    ? noAbsenceText
                    : notObservedText}
              </Badge>
            </div>
            {c.names.length > 0 && (
              <div className="mt-3">
                <p className="mb-2 text-xs font-bold text-muted-foreground">الغائبون:</p>
                <div className="flex flex-wrap gap-1.5">
                  {[...c.fullDay]
                    .sort((a, b) =>
                      (a.students?.full_name ?? "").localeCompare(
                        b.students?.full_name ?? "",
                        "ar",
                      ),
                    )
                    .map((r) => (
                      <StudentWhatsAppName
                        key={r.student_id}
                        studentId={r.student_id}
                        studentName={r.students?.full_name ?? "طالب"}
                        details={`غياب بتاريخ ${date} — ${r.status === "excused" ? "بعذر" : "بدون عذر"}\n${r.reason ?? ""}`}
                      />
                    ))}
                </div>
              </div>
            )}
            <p className="mt-2 break-words text-xs leading-6 text-muted-foreground">
              سجلات غياب الحصص: {c.periodsMissed.length} — {c.periodsText}
            </p>
            <p className="mt-1 break-words text-xs leading-6 text-muted-foreground">
              المعلم المُدخل:{" "}
              <span className="font-medium text-foreground/80">{recorderText(c)}</span>
            </p>
          </div>
        ))}
      </div>
      {!board.length && (
        <p className="mt-4 text-sm text-muted-foreground">لا توجد فصول مطابقة للفلاتر المحددة.</p>
      )}
    </div>
  );
}

export function NoAbsenceTab({
  records,
  loading,
}: {
  records: AttendanceRecord[];
  loading: boolean;
}) {
  const { classes, context } = useLookups();
  const students = useQuery({ queryKey: ["student-list"], queryFn: getStudentList });
  const [gradeId, setGradeId] = useState("all");
  const [classId, setClassId] = useState("all");
  const [scope, setScope] = useState<"all" | "full" | "period">("all");
  const [countFilter, setCountFilter] = useState("0");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");

  const classList = classes.data ?? [];
  const grades = useMemo(() => {
    const map = new Map<string, string>();
    classList.forEach((c) => {
      if (c.grade_id) map.set(c.grade_id, c.grades?.name ?? "—");
    });
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [classList]);
  const scopedClasses =
    gradeId === "all" ? classList : classList.filter((c) => c.grade_id === gradeId);

  const absenceCounts = useMemo(() => {
    const filtered = records.filter((r) => {
      if (r.is_cancelled || r.status === "present") return false;
      if (scope === "full" && isPeriod(r)) return false;
      if (scope === "period" && !isPeriod(r)) return false;
      if (from && r.attendance_date < from) return false;
      if (to && r.attendance_date > to) return false;
      return true;
    });
    const logical = logicalAbsenceDays(filtered);
    const map = new Map<string, number>();
    for (const r of logical) map.set(r.student_id, (map.get(r.student_id) ?? 0) + 1);
    return map;
  }, [records, scope, from, to]);

  const rows = useMemo(
    () =>
      (students.data ?? [])
        .filter((s) => {
          if (s.status && s.status !== "active") return false;
          const count = absenceCounts.get(s.id) ?? 0;
          if (count > 5) return false;
          if (countFilter !== "all" && count !== Number(countFilter)) return false;
          if (classId !== "all" && s.class_id !== classId) return false;
          if (gradeId !== "all" && !scopedClasses.some((c) => c.id === s.class_id)) return false;
          const text = `${s.full_name} ${s.student_number ?? ""} ${s.classes?.name ?? ""}`;
          if (search && !text.includes(search.trim())) return false;
          return true;
        })
        .sort(
          (a, b) =>
            (absenceCounts.get(a.id) ?? 0) - (absenceCounts.get(b.id) ?? 0) ||
            gradeOrderOf(a.classes?.grades?.name) - gradeOrderOf(b.classes?.grades?.name) ||
            (a.classes?.name ?? "").localeCompare(b.classes?.name ?? "", "ar") ||
            a.full_name.localeCompare(b.full_name, "ar"),
        ),
    [students.data, absenceCounts, countFilter, classId, gradeId, scopedClasses, search],
  );

  const countOf = (id: string) => absenceCounts.get(id) ?? 0;
  const countText = (n: number) =>
    n === 0 ? "بدون غياب" : n === 1 ? "غياب يوم واحد" : n === 2 ? "غياب يومين" : `غياب ${n} أيام`;
  const scopeText = scope === "full" ? "اليوم الكامل" : scope === "period" ? "الحصص" : "أي نوع";
  const filterText =
    countFilter === "all" ? "من صفر حتى خمسة أيام" : countText(Number(countFilter));
  const headers = ["م", "الطالب", "رقم الطالب", "الصف", "الفصل", "أيام الغياب", "الحالة"];
  const exportRows = rows.map(
    (s, i) =>
      [
        i + 1,
        s.full_name,
        s.student_number ?? "—",
        s.classes?.grades?.name ?? "—",
        s.classes?.name ?? "—",
        countOf(s.id),
        countText(countOf(s.id)),
      ] as (string | number)[],
  );
  const summary = `عدد الطلاب (${filterText} — غياب ${scopeText}): ${rows.length} · الفترة: ${from || "البداية"} إلى ${to || "اليوم"}`;

  async function pdf() {
    await downloadOfficialReport({
      title: "تقرير الطلاب حسب أيام الغياب",
      schoolName: context.data?.school?.name ?? null,
      academicYear: context.data?.school?.academic_year_label ?? null,
      subtitle: `${filterText} — غياب ${scopeText} — ${from || "البداية"} إلى ${to || "اليوم"}`,
      headers,
      rows: exportRows,
      summary: [summary],
    });
  }

  if (loading || students.isLoading) return <Loading />;

  return (
    <div className="student-absence-count-report">
      <div className="student-absence-count-filters mb-4 grid gap-3 rounded-lg border bg-card p-4 md:grid-cols-3">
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
          <Label>أيام الغياب</Label>
          <Select value={countFilter} onValueChange={setCountFilter}>
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="0">بدون غياب</SelectItem>
              <SelectItem value="1">غياب يوم واحد</SelectItem>
              <SelectItem value="2">غياب يومين</SelectItem>
              <SelectItem value="3">غياب ٣ أيام</SelectItem>
              <SelectItem value="4">غياب ٤ أيام</SelectItem>
              <SelectItem value="5">غياب ٥ أيام</SelectItem>
              <SelectItem value="all">الكل (من صفر إلى خمسة)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>نوع الغياب</Label>
          <Select value={scope} onValueChange={(v) => setScope(v as "all" | "full" | "period")}>
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">أي نوع</SelectItem>
              <SelectItem value="full">يوم كامل فقط</SelectItem>
              <SelectItem value="period">حصص فقط</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>من تاريخ</Label>
          <Input
            className="mt-2"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </div>
        <div>
          <Label>إلى تاريخ</Label>
          <Input className="mt-2" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div>
          <Label>بحث بالطالب</Label>
          <SearchField
            className="mt-2"
            placeholder="الاسم أو رقم الطالب"
            value={search}
            onChange={setSearch}
          />
        </div>
      </div>
      <div className="student-absence-count-actions mb-4 flex flex-wrap items-center gap-2">
        <Button onClick={() => exportExcel("الطلاب حسب أيام الغياب", headers, exportRows)}>
          <FileSpreadsheet /> Excel
        </Button>
        <Button variant="outline" onClick={pdf}>
          <FileDown /> PDF
        </Button>
        <Button variant="outline" onClick={() => window.print()}>
          <Printer /> طباعة
        </Button>
        <span className="mr-auto text-sm font-bold">{summary}</span>
      </div>
      <DataTable
        headers={headers}
        rows={rows.map((s, i) => [
          i + 1,
          <span key="n">
            <StudentWhatsAppName
              studentId={s.id}
              studentName={s.full_name}
              details={`عدد أيام الغياب: ${countOf(s.id)}\nالفترة: ${from || "البداية"} إلى ${to || "اليوم"}`}
            />
          </span>,
          s.student_number ?? "—",
          s.classes?.grades?.name ?? "—",
          s.classes?.name ?? "—",
          countOf(s.id),
          <Badge
            key="b"
            variant={
              countOf(s.id) === 0 ? "secondary" : countOf(s.id) >= 3 ? "destructive" : "outline"
            }
          >
            {countText(countOf(s.id))}
          </Badge>,
        ])}
      />
      {!rows.length && (
        <p className="mt-4 text-sm text-muted-foreground">لا يوجد طلاب مطابقون للحصر المحدد.</p>
      )}
    </div>
  );
}
