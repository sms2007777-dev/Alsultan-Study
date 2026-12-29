import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Award, Download, FileText, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetch-all";
import { buildRecognition, recognitionDays } from "@/lib/discipline-recognition";
import {
  buildRecognitionCertificates,
  buildRecognitionReport,
  deliverRecognitionFile,
} from "@/lib/recognition-files";
import type { getClassList, getStudentList } from "@/lib/people-data";
import type {
  AttendanceRecord,
  LatenessRecord,
  ClassAttendanceObservation,
} from "@/lib/school-data";
import type { SchoolWeek, SchoolHoliday } from "@/lib/school-calendar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { PagedRecordTable } from "@/components/paged-record-table";
import { toast } from "sonner";

export function DisciplineRecognitionTab({
  students,
  classes,
  attendance,
  lateness,
  observations,
  weeks,
  holidays,
  loading,
}: {
  students: Awaited<ReturnType<typeof getStudentList>>;
  classes: Awaited<ReturnType<typeof getClassList>>;
  attendance: AttendanceRecord[];
  lateness: LatenessRecord[];
  observations: ClassAttendanceObservation[];
  weeks: SchoolWeek[];
  holidays: SchoolHoliday[];
  loading: boolean;
}) {
  const [selectedWeeks, setSelectedWeeks] = useState<string[]>([]);
  const [gradeId, setGradeId] = useState("all");
  const [classId, setClassId] = useState("all");
  const [confirmationKey, setConfirmationKey] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [prepared, setPrepared] = useState<{ blob: Blob; filename: string; key: string } | null>(
    null,
  );
  const violations = useQuery({
    queryKey: ["recognition-violations"],
    queryFn: async () => {
      const result = await fetchAllRows((from, to) =>
        supabase
          .from("behavior_violations")
          .select("id,student_id,occurred_at,is_cancelled")
          .order("id")
          .range(from, to),
      );
      if (result.error) throw result.error;
      return result.data ?? [];
    },
  });
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Riyadh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const chosenWeeks = weeks.filter((w) => selectedWeeks.includes(w.id));
  const days = recognitionDays(
    chosenWeeks,
    holidays.map((h) => h.holiday_date),
    today,
  );
  const period = `${chosenWeeks.map((w) => w.label || `الأسبوع ${w.week_number}`).join("، ")}${days.length ? ` | حتى ${days[days.length - 1]}` : ""}`;
  const scopeKey = JSON.stringify([selectedWeeks, gradeId, classId]);
  const confirmedComplete = confirmationKey === scopeKey;
  const key = JSON.stringify([
    scopeKey,
    confirmedComplete,
    students,
    classes,
    days,
    attendance,
    lateness,
    observations,
    violations.data,
  ]);
  const rows = useMemo(
    () =>
      buildRecognition({
        students,
        classes,
        days,
        attendance: attendance.map((r) => ({ ...r, date: r.attendance_date })),
        lateness: lateness.map((r) => ({ ...r, date: r.late_date })),
        violations: (violations.data ?? []).map((r) => ({
          ...r,
          date: new Intl.DateTimeFormat("en-CA", {
            timeZone: "Asia/Riyadh",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          }).format(new Date(r.occurred_at)),
        })),
        observations,
        confirmedComplete,
      }),
    [
      students,
      classes,
      days.join(),
      attendance,
      lateness,
      observations,
      violations.data,
      confirmedComplete,
    ],
  );
  const scoped = rows.filter(
    (s) =>
      (gradeId === "all" || classes.find((c) => c.id === s.class_id)?.grade_id === gradeId) &&
      (classId === "all" || s.class_id === classId),
  );
  const eligible = scoped.filter((s) => s.eligible);
  const pending = scoped.filter((s) => !s.hasIncident && s.missingDays > 0);
  const gradeOptions = [
    ...new Map(classes.map((c) => [c.grade_id, c.grades?.name ?? "—"])).entries(),
  ];
  const classOptions = classes.filter((c) => gradeId === "all" || c.grade_id === gradeId);
  const blocked =
    loading ||
    violations.isPending ||
    Boolean(violations.error) ||
    !eligible.length ||
    !days.length ||
    busy !== null;
  async function prepare(kind: "report" | "certificates", targetClass?: string) {
    const selected = targetClass ? eligible.filter((s) => s.class_id === targetClass) : eligible;
    if (!selected.length || blocked) return;
    setBusy(kind);
    setPrepared(null);
    try {
      const blob =
        kind === "report"
          ? await buildRecognitionReport(selected, period)
          : await buildRecognitionCertificates(selected, period);
      const cls = classes.find((c) => c.id === targetClass);
      const filename = `${kind === "report" ? "تقرير المنضبطين" : "شهادات الانضباط"}${cls ? ` - ${cls.grades?.name} - ${cls.name}` : ""}.pdf`;
      setPrepared({ blob, filename, key });
    } catch {
      toast.error("تعذر تجهيز الملف؛ حاول مرة أخرى");
    } finally {
      setBusy(null);
    }
  }
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <Award className="size-5 text-primary" />
        <h2 className="text-lg font-bold">تكريم المنضبطين ١٠٠٪</h2>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Select
          value={gradeId}
          onValueChange={(v) => {
            setGradeId(v);
            setClassId("all");
          }}
        >
          <SelectTrigger aria-label="صف التكريم">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">جميع الصفوف</SelectItem>
            {gradeOptions.map(([id, name]) => (
              <SelectItem key={id} value={id}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={classId} onValueChange={setClassId}>
          <SelectTrigger aria-label="فصل التكريم">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">جميع الفصول</SelectItem>
            {classOptions.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.grades?.name} / {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <fieldset className="space-y-2">
        <legend className="mb-2 font-semibold">أسابيع التكريم</legend>
        <div className="grid max-h-48 gap-3 overflow-y-auto sm:grid-cols-3">
          {weeks.map((w) => (
            <label key={w.id} className="flex items-start gap-2 text-sm">
              <Checkbox
                checked={selectedWeeks.includes(w.id)}
                onCheckedChange={(v) =>
                  setSelectedWeeks((prev) =>
                    v ? [...prev, w.id] : prev.filter((id) => id !== w.id),
                  )
                }
              />
              <span>
                {w.label || `الأسبوع ${w.week_number}`}
                <span className="block text-xs text-muted-foreground">
                  {w.starts_on} — {w.ends_on}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {violations.error && (
        <p role="alert" className="text-destructive">
          تعذر قراءة المخالفات؛ إصدار التكريم متوقف حتى اكتمال البيانات.
          <Button
            variant="ghost"
            onClick={() => {
              void violations.refetch();
            }}
          >
            إعادة المحاولة
          </Button>
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Badge variant="secondary">المستحقون: {eligible.length}</Badge>
        <Badge variant="outline">أيام الدوام: {days.length}</Badge>
        {pending.length > 0 && (
          <Badge variant="outline">بانتظار اكتمال رصد الحضور: {pending.length}</Badge>
        )}
      </div>
      {pending.length > 0 && (
        <label className="flex items-start gap-2 text-sm">
          <Checkbox
            checked={confirmedComplete}
            onCheckedChange={(v) => setConfirmationKey(v ? scopeKey : null)}
          />
          <span>
            أؤكد بعد المراجعة اكتمال سجلات الغياب والتأخر والمخالفات للفترة والفصول المختارة، بما
            فيها أيام الحضور غير المعتمدة.
          </span>
        </label>
      )}
      {selectedWeeks.length > 0 && chosenWeeks.some((w) => w.ends_on > today) && (
        <p role="status" className="text-sm text-muted-foreground">
          الفترة الحالية محسوبة حتى اليوم؛ الأيام القادمة لم تدخل في التكريم.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={blocked}
          onClick={() => {
            void prepare("report");
          }}
        >
          <FileText className="size-4" />
          تجهيز تقرير PDF
        </Button>
        <Button
          disabled={blocked}
          variant="outline"
          onClick={() => {
            void prepare("certificates");
          }}
        >
          <Award className="size-4" />
          تجهيز جميع الشهادات
        </Button>
        {busy && <Loader2 className="size-5 animate-spin text-primary" />}
      </div>
      {prepared?.key === key && (
        <div className="flex flex-wrap items-center gap-3 border-y py-3">
          <span className="text-sm">{prepared.filename}</span>
          <Button
            onClick={() => {
              void deliverRecognitionFile(prepared.blob, prepared.filename);
            }}
          >
            <Download className="size-4" />
            تحميل الملف
          </Button>
        </div>
      )}
      <PagedRecordTable
        key={`${selectedWeeks.join()}|${gradeId}|${classId}`}
        headers={["الطالب", "الصف", "الفصل", "الانضباط"]}
        records={eligible}
        renderRow={(s) => [
          s.full_name,
          s.grade,
          s.className,
          <Badge key="rate" variant="secondary">
            ١٠٠٪
          </Badge>,
        ]}
      />
      <div className="space-y-2">
        <h3 className="font-semibold">شهادات الفصول</h3>
        {classOptions
          .filter((c) => eligible.some((s) => s.class_id === c.id))
          .map((c) => (
            <div
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-2 border-b py-2"
            >
              <span>
                {c.grades?.name} / {c.name}{" "}
                <span className="text-muted-foreground">
                  ({eligible.filter((s) => s.class_id === c.id).length} طالبًا)
                </span>
              </span>
              <Button
                variant="outline"
                disabled={blocked}
                onClick={() => {
                  void prepare("certificates", c.id);
                }}
              >
                <Award className="size-4" />
                تجهيز شهادات الفصل
              </Button>
            </div>
          ))}
      </div>
    </div>
  );
}
