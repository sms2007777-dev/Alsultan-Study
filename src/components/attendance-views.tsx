import { GuardianWhatsAppButton, StudentWhatsAppName } from "@/components/guardian-whatsapp-button";
import { notifyError, notifySuccess } from "@/lib/action-feedback";
import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileDown,
  FileSpreadsheet,
  Paperclip,
  Pencil,
  Plus,
  Printer,
  Repeat2,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DataTable, Loading, Module, SearchField } from "@/components/shared-ui";
import {
  BulkDeleteBar,
  CancelledBadge,
  RecordActions,
  useRecordPolicy,
} from "@/components/record-actions";
import { Checkbox } from "@/components/ui/checkbox";
import {
  PeriodAbsenceTab,
  DailyAbsenceBoard,
  NoAbsenceTab,
} from "@/components/absence-detail-views";
import { CalendarNowBadge, useSchoolCalendar } from "@/components/school-calendar";
import { holidayBlockMessage, nonSchoolDayLabel } from "@/lib/school-calendar";
import { getStudentList, getClassList } from "@/lib/people-data";
import {
  listAttendanceRecords,
  listLatenessRecords,
  saveAttendance,
  saveLateness,
  listClassAttendanceObservations,
  markClassAttendanceObserved,
  updateAttendanceRecord,
  updateLatenessRecord,
  findDuplicateLateness,
  uploadExcuseFile,
  getExcuseUrl,
  resolveCurrentUserId,
  gradeOrderOf,
  type AttendanceRecord,
  type LatenessRecord,
} from "@/lib/school-data";
import {
  logicalAbsenceDays,
  logicalAbsenceDeduction,
  logicalFullDayAbsences,
  logicalPeriodAbsences,
} from "@/lib/attendance-analytics";
import { RepeatedAbsenceTab } from "@/components/repeated-absence-view";
import { DailyAbsenceCountTab } from "@/components/daily-absence-count";
import { confirmAction } from "@/components/ui/confirm-dialog";
import { downloadOfficialReport } from "@/lib/official-pdf";
import { PagedRecordTable } from "@/components/paged-record-table";
import { ClassAbsenceReportTab } from "@/components/class-absence-report-tab";
import { sortAbsenceNames } from "@/lib/absence-name-order";
import { DisciplineRecognitionTab } from "@/components/discipline-recognition-tab";
import { canAccessMonthlyRegister } from "@/lib/monthly-absence-register";

const MadrasatiImportTab = lazy(() =>
  import("@/components/madrasati-import-tab").then((m) => ({ default: m.MadrasatiImportTab })),
);

const MonthlyAbsenceRegisterTab = lazy(() =>
  import("@/components/monthly-absence-register-tab").then((m) => ({
    default: m.MonthlyAbsenceRegisterTab,
  })),
);

const periods = [1, 2, 3, 4, 5, 6, 7];
const periodLabels: Record<number, string> = {
  1: "الحصة الأولى",
  2: "الحصة الثانية",
  3: "الحصة الثالثة",
  4: "الحصة الرابعة",
  5: "الحصة الخامسة",
  6: "الحصة السادسة",
  7: "الحصة السابعة",
};
const managementRoles = [
  "main_admin",
  "principal",
  "vice_principal",
  "counselor",
  "administrative_staff",
  "activity_leader",
];
const today = () => new Date().toISOString().slice(0, 10);

function minutesLabel(total: number) {
  const hours = Math.floor(total / 60);
  const mins = total % 60;
  return hours ? `${hours} ساعة و${mins} دقيقة` : `${mins} دقيقة`;
}

type FormState = {
  id?: string;
  gradeId: string;
  classId: string;
  studentId: string;
  date: string;
  excused: boolean;
  absenceType: "full_day" | "period";
  lateType: "morning" | "class";
  period: number;
  hours: number;
  minutes: number;
  deduction: number;
  notes: string;
  attachmentPath: string | null;
  editReason: string;
};

const emptyForm = (): FormState => ({
  gradeId: "",
  classId: "",
  studentId: "",
  date: today(),
  excused: false,
  absenceType: "full_day",
  lateType: "morning",
  period: 1,
  hours: 0,
  minutes: 5,
  deduction: 0,
  notes: "",
  attachmentPath: null,
  editReason: "",
});

export function AttendanceModule({
  userId,
  role,
}: {
  userId?: string | undefined;
  role?: string | undefined;
}) {
  const queryClient = useQueryClient();
  // كل قسم صفحة مستقلة برابط خاص (?t=)، و"menu" هي صفحة الأيقونات
  const readTab = () =>
    typeof window === "undefined" ? "menu" : (new URLSearchParams(window.location.search).get("t") ?? "menu");
  const [tab, setTabState] = useState(readTab);
  useEffect(() => {
    const onPop = () => setTabState(readTab());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  function setTab(next: string) {
    const url = new URL(window.location.href);
    if (next === "menu") url.searchParams.delete("t");
    else url.searchParams.set("t", next);
    window.history.pushState({ ...window.history.state, schoolSection: true }, "", url.toString());
    setTabState(next);
    window.scrollTo(0, 0);
  }
  const [dialogKind, setDialogKind] = useState<"absence" | "late" | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());

  const students = useQuery({ queryKey: ["student-list"], queryFn: getStudentList });
  const classes = useQuery({ queryKey: ["class-list"], queryFn: getClassList });
  const attendance = useQuery({ queryKey: ["attendance-records"], queryFn: listAttendanceRecords });
  const observations = useQuery({
    queryKey: ["class-attendance-observations"],
    queryFn: listClassAttendanceObservations,
  });
  const lateness = useQuery({ queryKey: ["lateness-records"], queryFn: listLatenessRecords });
  const calendar = useSchoolCalendar();
  const holidayMap = useMemo(
    () =>
      new Map(
        (calendar.data?.holidays ?? []).map((holiday) => [holiday.holiday_date, holiday.label]),
      ),
    [calendar.data?.holidays],
  );

  const isManagement = Boolean(role && managementRoles.includes(role));
  const canSeeRepeated = Boolean(
    role && ["vice_principal", "counselor", "main_admin"].includes(role),
  );
  const canSeeMonthlyRegister = canAccessMonthlyRegister(role);
  const policy = useRecordPolicy(role ? [role] : [], userId);
  const canModify = (recordedBy: string, createdAt?: string | null) =>
    policy.canEdit(recordedBy, createdAt ?? null) || (isManagement && !createdAt);

  const grades = useMemo(() => {
    const map = new Map<string, string>();
    (classes.data ?? []).forEach((c) => {
      if (c.grade_id && c.grades?.name) map.set(c.grade_id, c.grades.name);
    });
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [classes.data]);

  const formClasses = (classes.data ?? []).filter(
    (c) => !form.gradeId || c.grade_id === form.gradeId,
  );
  const formStudents = (students.data ?? []).filter(
    (s) => (!form.classId || s.class_id === form.classId) && s.status === "active",
  );
  const selectedStudent = (students.data ?? []).find((s) => s.id === form.studentId);

  function openCreate(kind: "absence" | "late") {
    setForm(emptyForm());
    setDialogKind(kind);
  }

  function openEditAttendance(record: AttendanceRecord) {
    const student = (students.data ?? []).find((s) => s.id === record.student_id);
    setForm({
      id: record.id,
      gradeId: student?.classes?.grade_id ?? "",
      classId: record.class_id,
      studentId: record.student_id,
      date: record.attendance_date,
      excused: record.status === "excused",
      absenceType: (record.absence_type as "full_day" | "period") ?? "full_day",
      lateType: "morning",
      period: record.period_number ?? 1,
      hours: 0,
      minutes: 0,
      deduction: record.deduction_points ?? 0,
      notes: record.reason ?? "",
      attachmentPath: record.attachment_path,
      editReason: "",
    });
    setDialogKind("absence");
  }

  function openEditLateness(record: LatenessRecord) {
    const student = (students.data ?? []).find((s) => s.id === record.student_id);
    setForm({
      id: record.id,
      gradeId: student?.classes?.grade_id ?? "",
      classId: record.class_id,
      studentId: record.student_id,
      date: record.late_date,
      excused: record.excused,
      absenceType: "full_day",
      lateType: (record.late_type as "morning" | "class") ?? "morning",
      period: record.period_number ?? 1,
      hours: Math.floor(record.minutes_late / 60),
      minutes: record.minutes_late % 60,
      deduction: record.deduction_points ?? 0,
      notes: record.reason ?? "",
      attachmentPath: record.attachment_path,
      editReason: "",
    });
    setDialogKind("late");
  }

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["attendance-records"] });
    queryClient.invalidateQueries({ queryKey: ["class-attendance-observations"] });
    queryClient.invalidateQueries({ queryKey: ["monthly-register-sources"] });
    queryClient.invalidateQueries({ queryKey: ["lateness-records"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["student-profile"] });
  };

  /** تحويل الغياب من «بعذر» إلى «بدون عذر» والعكس */
  async function toggleAttendanceExcuse(record: AttendanceRecord) {
    const toExcused = record.status !== "excused";
    const ok = await confirmAction({
      title: toExcused ? "تحويل الغياب إلى بعذر؟" : "تحويل الغياب إلى بدون عذر؟",
      description: `سيتم تغيير حالة عذر الغياب للطالب ${record.students?.full_name ?? ""} بتاريخ ${record.attendance_date}.`,
      confirmLabel: "تأكيد التحويل",
    });
    if (!ok) return;
    try {
      const actorId = await resolveCurrentUserId(userId);
      if (!actorId) {
        toast.error("انتهت الجلسة، سجّل الدخول مرة أخرى");
        return;
      }
      await updateAttendanceRecord(record.id, {
        studentId: record.student_id,
        classId: record.class_id,
        status: toExcused ? "excused" : "absent",
        absenceType: (record.absence_type as "full_day" | "period") ?? "full_day",
        periodNumber: record.period_number ?? null,
        deduction: record.deduction_points ?? 0,
        reason: record.reason ?? "",
        userId: actorId,
        date: record.attendance_date,
        attachmentPath: record.attachment_path,
        editReason: toExcused ? "تحويل الغياب إلى بعذر" : "تحويل الغياب إلى بدون عذر",
      });
      notifySuccess(toExcused ? "تم تحويل الغياب إلى بعذر" : "تم تحويل الغياب إلى بدون عذر");
      refresh();
    } catch {
      notifyError("تعذر تحويل حالة العذر");
    }
  }

  /** تحويل التأخر من «بعذر» إلى «بدون عذر» والعكس */
  async function toggleLatenessExcuse(record: LatenessRecord) {
    const toExcused = !record.excused;
    const ok = await confirmAction({
      title: toExcused ? "تحويل التأخر إلى بعذر؟" : "تحويل التأخر إلى بدون عذر؟",
      description: `سيتم تغيير حالة عذر التأخر للطالب ${record.students?.full_name ?? ""} بتاريخ ${record.late_date}.`,
      confirmLabel: "تأكيد التحويل",
    });
    if (!ok) return;
    try {
      const actorId = await resolveCurrentUserId(userId);
      if (!actorId) {
        toast.error("انتهت الجلسة، سجّل الدخول مرة أخرى");
        return;
      }
      await updateLatenessRecord(record.id, {
        studentId: record.student_id,
        classId: record.class_id,
        minutes: record.minutes_late,
        lateType: (record.late_type as "morning" | "class") ?? "morning",
        periodNumber: record.period_number ?? null,
        excused: toExcused,
        deduction: record.deduction_points ?? 0,
        reason: record.reason ?? "",
        userId: actorId,
        date: record.late_date,
        attachmentPath: record.attachment_path,
        editReason: toExcused ? "تحويل التأخر إلى بعذر" : "تحويل التأخر إلى بدون عذر",
      });
      notifySuccess(toExcused ? "تم تحويل التأخر إلى بعذر" : "تم تحويل التأخر إلى بدون عذر");
      refresh();
    } catch {
      notifyError("تعذر تحويل حالة العذر");
    }
  }

  async function openAttachment(path: string) {
    try {
      window.open(await getExcuseUrl(path), "_blank", "noopener");
    } catch {
      toast.error("تعذر فتح المرفق");
    }
  }

  if (students.isLoading || classes.isLoading) return <Loading />;

  return (
    <Module title="الغياب والتأخر" subtitle="تسجيل ومتابعة سجلات الغياب والتأخر وربطها بملف الطالب">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CalendarNowBadge />
        {isManagement && role !== "activity_leader" && (
          <Button variant="outline" onClick={() => setTab("madrasati")}>
            <FileSpreadsheet className="me-2 size-4" />
            رفع غياب مدرستي
          </Button>
        )}
      </div>
      <div className="h-4" />
      <Tabs value={tab} onValueChange={setTab}>
        {tab !== "menu" && (
          <Button variant="outline" className="mb-4" onClick={() => setTab("menu")}>
            رجوع إلى أقسام الحضور
          </Button>
        )}
        <div className={tab === "menu" ? "mb-5" : "hidden"}>
          <TabsList className="section-tiles">
            <TabsTrigger className="shrink-0 whitespace-nowrap text-xs sm:text-sm" value="quick">
              <Users className="me-1 size-4" /> رصد سريع
            </TabsTrigger>
            <TabsTrigger className="shrink-0 whitespace-nowrap text-xs sm:text-sm" value="absence">
              <CalendarDays className="me-1 size-4" /> الغياب
            </TabsTrigger>
            {canSeeMonthlyRegister && (
              <TabsTrigger
                className="shrink-0 whitespace-nowrap text-xs sm:text-sm"
                value="monthly-register"
              >
                سجل الغياب الشهري
              </TabsTrigger>
            )}
            <TabsTrigger className="shrink-0 whitespace-nowrap text-xs sm:text-sm" value="periods">
              غياب الحصص
            </TabsTrigger>
            <TabsTrigger className="shrink-0 whitespace-nowrap text-xs sm:text-sm" value="daily">
              الغياب اليومي للفصول
            </TabsTrigger>
            <TabsTrigger
              className="shrink-0 whitespace-nowrap text-xs sm:text-sm"
              value="class-report"
            >
              تقرير غياب الفصل
            </TabsTrigger>
            <TabsTrigger
              className="shrink-0 whitespace-nowrap text-xs sm:text-sm"
              value="daily-count"
            >
              إحصائية الغياب اليومي
            </TabsTrigger>
            <TabsTrigger
              className="shrink-0 whitespace-nowrap text-xs sm:text-sm"
              value="no-absence"
            >
              <ShieldCheck className="me-1 size-4" /> طلاب بدون غياب
            </TabsTrigger>
            {canSeeRepeated && (
              <TabsTrigger
                className="shrink-0 whitespace-nowrap text-xs sm:text-sm"
                value="repeated"
              >
                متكررو الغياب
              </TabsTrigger>
            )}
            <TabsTrigger className="shrink-0 whitespace-nowrap text-xs sm:text-sm" value="late">
              <Clock3 className="me-1 size-4" /> التأخر
            </TabsTrigger>
            <TabsTrigger className="shrink-0 whitespace-nowrap text-xs sm:text-sm" value="stats">
              الإحصائيات
            </TabsTrigger>
            {isManagement && (
              <TabsTrigger
                className="shrink-0 whitespace-nowrap text-xs sm:text-sm"
                value="recognition"
              >
                تكريم المنضبطين ١٠٠٪
              </TabsTrigger>
            )}
          </TabsList>
        </div>

        {isManagement && role !== "activity_leader" && tab === "madrasati" && (
          <TabsContent value="madrasati">
            <Suspense fallback={<Loading />}>
              <MadrasatiImportTab />
            </Suspense>
          </TabsContent>
        )}

        <TabsContent value="quick">
          <QuickTab
            classes={classes.data ?? []}
            students={students.data ?? []}
            grades={grades}
            userId={userId}
            onSaved={refresh}
            attendance={attendance.data ?? []}
            lateness={lateness.data ?? []}
            observations={observations.data ?? []}
            holidayMap={holidayMap}
          />
        </TabsContent>

        <TabsContent value="absence">
          <AbsenceTab
            records={attendance.data ?? []}
            loading={attendance.isLoading}
            onCreate={() => openCreate("absence")}
            onEdit={openEditAttendance}
            onToggleExcuse={(r) => {
              void toggleAttendanceExcuse(r);
            }}
            canModify={canModify}
            onAttachment={openAttachment}
            policy={policy}
            grades={grades}
            classes={classes.data ?? []}
          />
        </TabsContent>

        {canSeeMonthlyRegister && tab === "monthly-register" && (
          <TabsContent value="monthly-register">
            <Suspense fallback={<Loading />}>
              <MonthlyAbsenceRegisterTab
                classes={classes.data ?? []}
                terms={calendar.data?.terms ?? []}
                weeks={calendar.data?.weeks ?? []}
                holidays={calendar.data?.holidays ?? []}
                calendarLoading={calendar.isLoading}
              />
            </Suspense>
          </TabsContent>
        )}

        <TabsContent value="periods">
          <PeriodAbsenceTab
            records={attendance.data ?? []}
            loading={attendance.isLoading}
            policy={policy}
          />
        </TabsContent>

        <TabsContent value="daily">
          <DailyAbsenceBoard
            records={attendance.data ?? []}
            observations={observations.data ?? []}
            loading={attendance.isLoading || observations.isLoading}
          />
        </TabsContent>

        <TabsContent value="daily-count">
          <DailyAbsenceCountTab records={attendance.data ?? []} loading={attendance.isLoading} />
        </TabsContent>

        <TabsContent value="class-report">
          <ClassAbsenceReportTab
            students={students.data ?? []}
            classes={classes.data ?? []}
            records={attendance.data ?? []}
            observations={observations.data ?? []}
            holidays={(calendar.data?.holidays ?? []).map((h) => h.holiday_date)}
            loading={attendance.isLoading || observations.isLoading || calendar.isLoading}
          />
        </TabsContent>

        <TabsContent value="no-absence">
          <NoAbsenceTab records={attendance.data ?? []} loading={attendance.isLoading} />
        </TabsContent>

        {canSeeRepeated && (
          <TabsContent value="repeated">
            <RepeatedAbsenceTab
              attendance={attendance.data ?? []}
              lateness={lateness.data ?? []}
              loading={attendance.isLoading || lateness.isLoading}
            />
          </TabsContent>
        )}

        <TabsContent value="late">
          <LatenessTab
            records={lateness.data ?? []}
            loading={lateness.isLoading}
            onCreate={() => openCreate("late")}
            onEdit={openEditLateness}
            onToggleExcuse={(r) => {
              void toggleLatenessExcuse(r);
            }}
            canModify={canModify}
            onAttachment={openAttachment}
            policy={policy}
          />
        </TabsContent>

        <TabsContent value="stats">
          <StatsTab
            attendance={(attendance.data ?? []).filter((r) => !r.is_cancelled)}
            lateness={(lateness.data ?? []).filter((r) => !r.is_cancelled)}
            classes={classes.data ?? []}
            holidayMap={holidayMap}
          />
        </TabsContent>
        {isManagement && tab === "recognition" && (
          <TabsContent value="recognition">
            <DisciplineRecognitionTab
              students={students.data ?? []}
              classes={classes.data ?? []}
              attendance={attendance.data ?? []}
              lateness={lateness.data ?? []}
              observations={observations.data ?? []}
              weeks={calendar.data?.weeks ?? []}
              holidays={calendar.data?.holidays ?? []}
              loading={
                attendance.isPending ||
                lateness.isPending ||
                observations.isPending ||
                calendar.isPending ||
                Boolean(attendance.error || lateness.error || observations.error || calendar.error)
              }
            />
          </TabsContent>
        )}
      </Tabs>

      <RecordDialog
        kind={dialogKind}
        form={form}
        setForm={setForm}
        onClose={() => setDialogKind(null)}
        grades={grades}
        classes={formClasses}
        students={formStudents}
        studentNumber={selectedStudent?.student_number ?? ""}
        userId={userId}
        onSaved={() => {
          setDialogKind(null);
          refresh();
        }}
        periodOptions={periods}
        holidayMap={holidayMap}
      />
    </Module>
  );
}

function Toolbar({
  search,
  setSearch,
  filters,
  onCreate,
  createLabel,
}: {
  search: string;
  setSearch: (v: string) => void;
  filters: React.ReactNode;
  onCreate: () => void;
  createLabel: string;
}) {
  return (
    <div className="student-attendance-filters mb-4 grid gap-3 rounded-lg border bg-card p-4 md:grid-cols-[1fr_auto]">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <SearchField
          placeholder="بحث بالاسم أو الفصل أو التاريخ"
          value={search}
          onChange={setSearch}
        />
        {filters}
      </div>
      <Button onClick={onCreate}>
        <Plus className="size-4" /> {createLabel}
      </Button>
    </div>
  );
}

/** بحث نصي يتحمل الأرقام العربية وصيغ التاريخ المختلفة (17/09/2026 أو 2026-9-17). */
function matchesQuery(text: string, query: string) {
  const digits = (v: string) =>
    v
      .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
  const q = digits(query.trim());
  if (!q) return true;
  const haystack = digits(text);
  if (haystack.includes(q)) return true;
  const parts = q.split(/[/.-\s]+/).filter(Boolean);
  if (parts.length === 3 && parts.every((p) => /^\d+$/.test(p))) {
    const [a, b, c] = parts as [string, string, string];
    const iso =
      a.length === 4
        ? `${a}-${b.padStart(2, "0")}-${c.padStart(2, "0")}`
        : `${c}-${b.padStart(2, "0")}-${a.padStart(2, "0")}`;
    return haystack.includes(iso);
  }
  return false;
}

function studentText(record: {
  students: {
    full_name: string;
    student_number: string;
    classes: { name: string; grades: { name: string } | null } | null;
  } | null;
}) {
  return {
    name: record.students?.full_name ?? "—",
    number: record.students?.student_number ?? "—",
    className: record.students?.classes?.name ?? "—",
    grade: record.students?.classes?.grades?.name ?? "—",
  };
}

/** ترتيب السجلات حسب التاريخ (الأحدث أولًا) ثم الصف ثم الفصل ثم اسم الطالب */
function sortStudentRows<T>(
  rows: T[],
  info: (r: T) => { grade: string; className: string; name: string },
): T[] {
  const dateOf = (r: T) =>
    String(
      (r as { attendance_date?: string; late_date?: string }).attendance_date ??
        (r as { late_date?: string }).late_date ??
        "",
    );
  return [...rows].sort((a, b) => {
    const ia = info(a);
    const ib = info(b);
    return (
      dateOf(b).localeCompare(dateOf(a)) ||
      gradeOrderOf(ia.grade) - gradeOrderOf(ib.grade) ||
      ia.className.localeCompare(ib.className, "ar") ||
      ia.name.localeCompare(ib.name, "ar")
    );
  });
}

function AbsenceTab({
  records,
  loading,
  onCreate,
  onEdit,
  onToggleExcuse,
  canModify,
  onAttachment,
  policy,
  grades,
  classes,
}: {
  records: AttendanceRecord[];
  loading: boolean;
  onCreate: () => void;
  onEdit: (r: AttendanceRecord) => void;
  onToggleExcuse: (r: AttendanceRecord) => void;
  canModify: (recordedBy: string, createdAt?: string | null) => boolean;
  onAttachment: (path: string) => void;
  policy: ReturnType<typeof useRecordPolicy>;
  grades: { id: string; name: string }[];
  classes: Awaited<ReturnType<typeof getClassList>>;
}) {
  const [search, setSearch] = useState("");
  const [excuse, setExcuse] = useState("all");
  const [type, setType] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [gradeId, setGradeId] = useState("all");
  const [classId, setClassId] = useState("all");
  const [showCancelled, setShowCancelled] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const canDeleteRow = (r: AttendanceRecord) =>
    policy.isMainAdmin || Boolean(policy.userId && r.recorded_by === policy.userId);

  const classGrade = useMemo(() => new Map(classes.map((c) => [c.id, c.grade_id])), [classes]);
  /** عدد أيام الغياب الكامل بدون عذر لكل طالب — لتمييز من تجاوز حد الغياب (أكثر من ١٠ أيام) */
  const absenceDaysByStudent = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const r of records) {
      if (r.is_cancelled || r.status !== "absent" || (r.absence_type ?? "full_day") !== "full_day")
        continue;
      const set = map.get(r.student_id) ?? new Set<string>();
      set.add(r.attendance_date);
      map.set(r.student_id, set);
    }
    return new Map(Array.from(map.entries()).map(([id, set]) => [id, set.size]));
  }, [records]);
  const classOptions = useMemo(
    () => classes.filter((c) => gradeId === "all" || c.grade_id === gradeId),
    [classes, gradeId],
  );

  const rows = useMemo(
    () =>
      sortAbsenceNames(
        records.filter((r) => {
          if (r.status === "present") return false;
          if (fromDate && r.attendance_date < fromDate) return false;
          if (toDate && r.attendance_date > toDate) return false;
          if (classId !== "all" && r.class_id !== classId) return false;
          if (gradeId !== "all" && classGrade.get(r.class_id) !== gradeId) return false;
          const info = studentText(r);
          const text = `${info.name} ${info.number} ${info.className} ${info.grade} ${r.attendance_date}`;
          if (search && !matchesQuery(text, search)) return false;
          if (excuse === "excused" && r.status !== "excused") return false;
          if (excuse === "unexcused" && r.status !== "absent") return false;
          if (type !== "all" && (r.absence_type ?? "full_day") !== type) return false;
          if (!showCancelled && r.is_cancelled) return false;
          return true;
        }),
        (r) => studentText(r).name,
        (r) => r.attendance_date,
      ),
    [records, search, excuse, type, fromDate, toDate, showCancelled, gradeId, classId, classGrade],
  );

  const active = rows.filter((r) => !r.is_cancelled);
  const logicalDays = logicalAbsenceDays(active);
  const logicalPeriods = logicalPeriodAbsences(active);
  const deletableIds = rows.filter(canDeleteRow).map((r) => r.id);
  /** السجل المحدد الوحيد — لتمكين زر «تعديل المحدد» أعلى الجدول */
  const selectedSingle = selected.length === 1 ? rows.find((r) => r.id === selected[0]) : undefined;

  if (loading) return <Loading />;

  return (
    <div>
      <Toolbar
        search={search}
        setSearch={setSearch}
        onCreate={onCreate}
        createLabel="تسجيل غياب"
        filters={
          <>
            <div className="grid gap-1">
              <span className="text-xs font-medium text-muted-foreground">من تاريخ</span>
              <Input
                type="date"
                dir="ltr"
                className="w-full"
                value={fromDate}
                max={toDate || undefined}
                onChange={(e) => {
                  const v = e.target.value;
                  setFromDate(v);
                  if (v && toDate && v > toDate) setToDate(v);
                }}
                title="عرض الغائبين من هذا التاريخ"
                aria-label="من تاريخ"
              />
            </div>
            <div className="grid gap-1">
              <span className="text-xs font-medium text-muted-foreground">إلى تاريخ</span>
              <Input
                type="date"
                dir="ltr"
                className="w-full"
                value={toDate}
                min={fromDate || undefined}
                onChange={(e) => {
                  const v = e.target.value;
                  setToDate(v);
                  if (v && fromDate && v < fromDate) setFromDate(v);
                }}
                title="عرض الغائبين إلى هذا التاريخ"
                aria-label="إلى تاريخ"
              />
            </div>
            <div className="grid gap-1">
              <span className="text-xs font-medium text-transparent">.</span>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => {
                  const t = new Date();
                  const d = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
                  setFromDate(d);
                  setToDate(d);
                }}
              >
                اليوم
              </Button>
            </div>
            {(fromDate || toDate) && (
              <div className="grid gap-1">
                <span className="text-xs font-medium text-transparent">.</span>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => {
                    setFromDate("");
                    setToDate("");
                  }}
                >
                  مسح التاريخ
                </Button>
              </div>
            )}
            <Select
              value={gradeId}
              onValueChange={(v) => {
                setGradeId(v);
                setClassId("all");
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="كل الصفوف" />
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
            <Select value={classId} onValueChange={setClassId}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="كل الفصول" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الفصول</SelectItem>
                {classOptions.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={excuse} onValueChange={setExcuse}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل حالات العذر</SelectItem>
                <SelectItem value="excused">غياب بعذر</SelectItem>
                <SelectItem value="unexcused">غياب بدون عذر</SelectItem>
              </SelectContent>
            </Select>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الأنواع</SelectItem>
                <SelectItem value="full_day">يوم كامل</SelectItem>
                <SelectItem value="period">حصة دراسية</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant={showCancelled ? "secondary" : "outline"}
              onClick={() => setShowCancelled(!showCancelled)}
            >
              {showCancelled ? "إخفاء الملغاة" : "عرض السجلات الملغاة"}
            </Button>
          </>
        }
      />
      <div className="student-attendance-stats mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="أيام الغياب الفعلية" value={logicalDays.length} />
        <Stat label="حصص الغياب الفعلية" value={logicalPeriods.length} />
        <Stat label="عمليات التسجيل" value={active.length} />
        <Stat
          label="بعذر / بدون عذر"
          value={`${logicalDays.filter((r) => r.status === "excused").length} / ${logicalDays.filter((r) => r.status === "absent").length}`}
        />
        <Stat label="مجموع درجات الحسم" value={logicalAbsenceDeduction(active)} />
      </div>
      {deletableIds.length > 0 && (
        <BulkDeleteBar
          entity="attendance"
          mode={policy.isMainAdmin ? "admin" : "self"}
          ids={selected.filter((id) => deletableIds.includes(id))}
          total={deletableIds.length}
          onToggleAll={(checked) => setSelected(checked ? deletableIds : [])}
          onClear={() => setSelected([])}
          noun="سجل غياب"
          onEdit={() => {
            const r = selectedSingle;
            if (!r) return;
            if (r.is_cancelled || !canModify(r.recorded_by, r.recorded_at)) {
              toast.error("لا تملك صلاحية تعديل هذا السجل");
              return;
            }
            onEdit(r);
          }}
          invalidate={[
            ["attendance-records"],
            ["dashboard"],
            ["boards"],
            ["student-profile"],
            ["cancelled-records"],
          ]}
        />
      )}
      <PagedRecordTable
        key={`${search}|${excuse}|${type}|${fromDate}|${toDate}|${showCancelled}|${gradeId}|${classId}`}
        hideUnder2xl={["الحصة", "درجة الحسم", "الملاحظات", "آخر تعديل"]}
        headers={[
          ...(deletableIds.length > 0 ? ["تحديد"] : []),
          "الطالب",
          "الصف/الفصل",
          "التاريخ",
          "نوع العذر",
          "نوع الغياب",
          "الحصة",
          "درجة الحسم",
          "الملاحظات",
          "الحالة",
          "آخر تعديل",
          "الإجراءات",
        ]}
        records={rows}
        renderRow={(r) => {
          const info = studentText(r);
          return [
            ...(deletableIds.length > 0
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
              <span className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`font-medium ${(absenceDaysByStudent.get(r.student_id) ?? 0) > 10 ? "text-destructive" : ""}`}
                >
                  {info.name}
                </span>
                <GuardianWhatsAppButton
                  studentId={r.student_id}
                  studentName={info.name}
                  details={`غياب بتاريخ ${r.attendance_date} — ${r.status === "excused" ? "بعذر" : "بدون عذر"}${r.reason ? `\nالملاحظات: ${r.reason}` : ""}`}
                />
                {(absenceDaysByStudent.get(r.student_id) ?? 0) > 10 && (
                  <Badge variant="destructive">
                    تجاوز حد الغياب · {absenceDaysByStudent.get(r.student_id)} يومًا
                  </Badge>
                )}
              </span>
              <span className="block text-xs text-muted-foreground">{info.number}</span>
            </span>,
            `${info.grade} / ${info.className}`,
            r.attendance_date,
            <Badge key="e" variant={r.status === "excused" ? "secondary" : "destructive"}>
              {r.status === "excused" ? "بعذر" : "بدون عذر"}
            </Badge>,
            (r.absence_type ?? "full_day") === "period" ? "حصة دراسية" : "يوم كامل",
            r.period_number ? periodLabels[r.period_number] : "يوم كامل",
            r.deduction_points ?? 0,
            <span key="r" className="flex items-center gap-2">
              {r.reason || "—"}
              {r.attachment_path && (
                <button
                  type="button"
                  onClick={() => onAttachment(r.attachment_path!)}
                  className="text-primary"
                >
                  <Paperclip className="size-4" />
                </button>
              )}
            </span>,
            r.is_cancelled ? (
              <CancelledBadge key="c" reason={r.cancel_reason} />
            ) : (
              <Badge key="c" variant="secondary">
                معتمد
              </Badge>
            ),
            r.updated_by ? new Date(r.updated_at).toLocaleString("ar-SA") : "—",
            <span key="a" className="flex gap-1">
              {!r.is_cancelled && canModify(r.recorded_by, r.recorded_at) && (
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => onEdit(r)}
                  aria-label="تعديل"
                  title="تعديل"
                >
                  <Pencil className="size-4" />
                </Button>
              )}
              {!r.is_cancelled && canModify(r.recorded_by, r.recorded_at) && (
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => onToggleExcuse(r)}
                  aria-label={r.status === "excused" ? "تحويل إلى بدون عذر" : "تحويل إلى بعذر"}
                  title={
                    r.status === "excused" ? "تحويل الغياب إلى بدون عذر" : "تحويل الغياب إلى بعذر"
                  }
                >
                  <Repeat2 className="size-4" />
                </Button>
              )}
              <RecordActions
                entity="attendance"
                id={r.id}
                isCancelled={r.is_cancelled}
                canCancel={policy.canCancel(r.recorded_by, r.recorded_at)}
                canRestore={policy.isAdmin}
                canDelete={policy.isMainAdmin}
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
          ];
        }}
      />
    </div>
  );
}

function LatenessTab({
  records,
  loading,
  onCreate,
  onEdit,
  onToggleExcuse,
  canModify,
  onAttachment,
  policy,
}: {
  records: LatenessRecord[];
  loading: boolean;
  onCreate: () => void;
  onEdit: (r: LatenessRecord) => void;
  onToggleExcuse: (r: LatenessRecord) => void;
  canModify: (recordedBy: string, createdAt?: string | null) => boolean;
  onAttachment: (path: string) => void;
  policy: ReturnType<typeof useRecordPolicy>;
}) {
  const [search, setSearch] = useState("");
  const [excuse, setExcuse] = useState("all");
  const [type, setType] = useState("all");
  const [date, setDate] = useState("");
  const [showCancelled, setShowCancelled] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const canDeleteRow = (r: LatenessRecord) =>
    policy.isMainAdmin || Boolean(policy.userId && r.recorded_by === policy.userId);

  const rows = useMemo(
    () =>
      sortStudentRows(
        records.filter((r) => {
          if (date && r.late_date !== date) return false;
          const info = studentText(r);
          const text = `${info.name} ${info.number} ${info.className} ${info.grade} ${r.late_date}`;
          if (search && !matchesQuery(text, search)) return false;
          if (excuse === "excused" && !r.excused) return false;
          if (excuse === "unexcused" && r.excused) return false;
          if (type !== "all" && (r.late_type ?? "morning") !== type) return false;
          if (!showCancelled && r.is_cancelled) return false;
          return true;
        }),
        studentText,
      ),
    [records, search, excuse, type, date, showCancelled],
  );

  const active = rows.filter((r) => !r.is_cancelled);
  const deletableIds = rows.filter(canDeleteRow).map((r) => r.id);
  /** السجل المحدد الوحيد — لتمكين زر «تعديل المحدد» أعلى الجدول */
  const selectedSingle = selected.length === 1 ? rows.find((r) => r.id === selected[0]) : undefined;

  if (loading) return <Loading />;

  return (
    <div>
      <Toolbar
        search={search}
        setSearch={setSearch}
        onCreate={onCreate}
        createLabel="تسجيل تأخر"
        filters={
          <>
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              title="عرض المتأخرين في تاريخ محدد"
              aria-label="البحث بالتاريخ"
            />
            <Select value={excuse} onValueChange={setExcuse}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل حالات العذر</SelectItem>
                <SelectItem value="excused">بعذر</SelectItem>
                <SelectItem value="unexcused">بدون عذر</SelectItem>
              </SelectContent>
            </Select>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الأنواع</SelectItem>
                <SelectItem value="morning">تأخر عن الطابور</SelectItem>
                <SelectItem value="class">تأخر عن حصة</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant={showCancelled ? "secondary" : "outline"}
              onClick={() => setShowCancelled(!showCancelled)}
            >
              {showCancelled ? "إخفاء الملغاة" : "عرض السجلات الملغاة"}
            </Button>
          </>
        }
      />
      <div className="student-attendance-stats mb-4 grid gap-3 sm:grid-cols-3">
        <Stat label="عدد السجلات المعتمدة" value={active.length} />
        <Stat
          label="إجمالي مدة التأخر"
          value={minutesLabel(active.reduce((s, r) => s + r.minutes_late, 0))}
        />
        <Stat
          label="مجموع درجات الحسم"
          value={active.reduce((s, r) => s + (r.deduction_points ?? 0), 0)}
        />
      </div>
      {deletableIds.length > 0 && (
        <BulkDeleteBar
          entity="lateness"
          mode={policy.isMainAdmin ? "admin" : "self"}
          ids={selected.filter((id) => deletableIds.includes(id))}
          total={deletableIds.length}
          onToggleAll={(checked) => setSelected(checked ? deletableIds : [])}
          onClear={() => setSelected([])}
          noun="سجل تأخر"
          onEdit={() => {
            const r = selectedSingle;
            if (!r) return;
            if (r.is_cancelled || !canModify(r.recorded_by, r.created_at)) {
              toast.error("لا تملك صلاحية تعديل هذا السجل");
              return;
            }
            onEdit(r);
          }}
          invalidate={[
            ["lateness-records"],
            ["dashboard"],
            ["boards"],
            ["student-profile"],
            ["cancelled-records"],
          ]}
        />
      )}
      <PagedRecordTable
        key={`${search}|${excuse}|${type}|${date}|${showCancelled}`}
        hideUnder2xl={["الحصة", "مدة التأخر", "درجة الحسم", "الملاحظات", "آخر تعديل"]}
        headers={[
          ...(deletableIds.length > 0 ? ["تحديد"] : []),
          "الطالب",
          "الصف/الفصل",
          "التاريخ",
          "نوع العذر",
          "نوع التأخر",
          "الحصة",
          "مدة التأخر",
          "درجة الحسم",
          "الملاحظات",
          "الحالة",
          "آخر تعديل",
          "الإجراءات",
        ]}
        records={rows}
        renderRow={(r) => {
          const info = studentText(r);
          return [
            ...(deletableIds.length > 0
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
                studentName={info.name}
                details={`تأخر بتاريخ ${r.late_date} لمدة ${r.minutes_late} دقيقة${r.reason ? `\nالملاحظات: ${r.reason}` : ""}`}
              />
              <span className="block text-xs text-muted-foreground">{info.number}</span>
            </span>,
            `${info.grade} / ${info.className}`,
            r.late_date,
            <Badge key="e" variant={r.excused ? "secondary" : "destructive"}>
              {r.excused ? "بعذر" : "بدون عذر"}
            </Badge>,
            (r.late_type ?? "morning") === "class" ? "تأخر عن حصة" : "تأخر عن الطابور",
            r.period_number ? periodLabels[r.period_number] : "—",
            minutesLabel(r.minutes_late),
            r.deduction_points ?? 0,
            <span key="r" className="flex items-center gap-2">
              {r.reason || "—"}
              {r.attachment_path && (
                <button
                  type="button"
                  onClick={() => onAttachment(r.attachment_path!)}
                  className="text-primary"
                >
                  <Paperclip className="size-4" />
                </button>
              )}
            </span>,
            r.is_cancelled ? (
              <CancelledBadge key="c" reason={r.cancel_reason} />
            ) : (
              <Badge key="c" variant="secondary">
                معتمد
              </Badge>
            ),
            r.updated_by ? new Date(r.updated_at).toLocaleString("ar-SA") : "—",
            <span key="a" className="flex gap-1">
              {!r.is_cancelled && canModify(r.recorded_by, r.created_at) && (
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => onEdit(r)}
                  aria-label="تعديل"
                  title="تعديل"
                >
                  <Pencil className="size-4" />
                </Button>
              )}
              {!r.is_cancelled && canModify(r.recorded_by, r.created_at) && (
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => onToggleExcuse(r)}
                  aria-label={r.excused ? "تحويل إلى بدون عذر" : "تحويل إلى بعذر"}
                  title={r.excused ? "تحويل التأخر إلى بدون عذر" : "تحويل التأخر إلى بعذر"}
                >
                  <Repeat2 className="size-4" />
                </Button>
              )}
              <RecordActions
                entity="lateness"
                id={r.id}
                isCancelled={r.is_cancelled}
                canCancel={policy.canCancel(r.recorded_by, r.created_at)}
                canRestore={policy.isAdmin}
                canDelete={policy.isMainAdmin}
                canSelfDelete={Boolean(policy.userId && r.recorded_by === policy.userId)}
                invalidate={[
                  ["lateness-records"],
                  ["dashboard"],
                  ["boards"],
                  ["student-profile"],
                  ["cancelled-records"],
                ]}
              />
            </span>,
          ];
        }}
      />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-black">{value}</p>
    </div>
  );
}

/** رصد سريع: اختيار عدة طلاب وتسجيل الغياب أو التأخر لهم دفعة واحدة */
function QuickTab({
  classes,
  students,
  grades,
  userId,
  onSaved,
  attendance,
  lateness,
  observations,
  holidayMap,
}: {
  classes: Awaited<ReturnType<typeof getClassList>>;
  students: Awaited<ReturnType<typeof getStudentList>>;
  grades: { id: string; name: string }[];
  userId?: string | undefined;
  onSaved: () => void;
  attendance: AttendanceRecord[];
  lateness: LatenessRecord[];
  observations: Awaited<ReturnType<typeof listClassAttendanceObservations>>;
  holidayMap: Map<string, string>;
}) {
  const [gradeId, setGradeId] = useState("");
  const [classId, setClassId] = useState("");
  const [date, setDate] = useState(today());
  const [kind, setKind] = useState<"absence" | "late">("absence");
  const [excused, setExcused] = useState(false);
  const [absenceType, setAbsenceType] = useState<"full_day" | "period">("full_day");
  const [lateType, setLateType] = useState<"morning" | "class">("morning");
  const [period, setPeriod] = useState(1);
  const [minutes, setMinutes] = useState(5);
  const [deduction, setDeduction] = useState(0);
  const [notes, setNotes] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [markingNoAbsence, setMarkingNoAbsence] = useState(false);
  // حالة حفظ كل طالب: جارٍ الحفظ / تم الحفظ / تعذر الحفظ مع سببه
  type SaveState = { state: "saving" | "saved" | "failed"; message?: string };
  const [saveStatus, setSaveStatus] = useState<Map<string, SaveState>>(new Map());

  // مسح مؤشرات الحفظ القديمة عند تغيير الفصل أو التاريخ أو نوع الرصد
  useEffect(() => {
    setSaveStatus(new Map());
  }, [classId, date, kind, absenceType, lateType, period]);

  const classOptions = classes.filter((c) => !gradeId || c.grade_id === gradeId);
  const classStudents = students.filter((s) => s.class_id === classId && s.status === "active");
  const classObserved = observations.some(
    (r) => r.class_id === classId && r.attendance_date === date,
  );
  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  // السجلات المحفوظة مسبقًا لهذا الفصل والتاريخ — يراها جميع المعلمين وتمنع تكرار الإدخال
  const existing = new Map<string, { label: string; by: string }>();
  const otherKinds = new Map<string, { label: string; by: string }>();
  if (classId && date) {
    const put = (
      map: Map<string, { label: string; by: string }>,
      id: string,
      label: string,
      by?: string | null,
    ) => {
      const current = map.get(id);
      if (!current) map.set(id, { label, by: by || "معلم آخر" });
      else if (!current.label.includes(label))
        map.set(id, { label: `${current.label} · ${label}`, by: current.by });
    };
    attendance.forEach((r) => {
      if (
        r.is_cancelled ||
        r.class_id !== classId ||
        r.attendance_date !== date ||
        r.status === "present"
      )
        return;
      const rowType = (r.absence_type ?? "full_day") as "full_day" | "period";
      const base =
        rowType === "period"
          ? `غياب ${periodLabels[r.period_number ?? 1] ?? "حصة"}`
          : "تم تسجيل غيابه مسبقاً";
      const label = r.status === "excused" ? `${base} بعذر` : base;
      const sameSlot =
        kind === "absence" &&
        rowType === absenceType &&
        (absenceType !== "period" || r.period_number === period);
      put(sameSlot ? existing : otherKinds, r.student_id, label, r.recorder?.full_name);
    });
    lateness.forEach((r) => {
      if (r.is_cancelled || r.class_id !== classId || r.late_date !== date) return;
      const rowType = (r.late_type ?? "morning") as "morning" | "class";
      const label =
        rowType === "class" ? `تأخر ${periodLabels[r.period_number ?? 1] ?? "حصة"}` : "تأخر صباحي";
      const sameSlot =
        kind === "late" &&
        rowType === lateType &&
        (lateType !== "class" || r.period_number === period);
      put(sameSlot ? existing : otherKinds, r.student_id, label, r.recorder?.full_name);
    });
  }

  // كل ما سُجّل في هذا التاريخ على مستوى المدرسة (يشمل ما أدخله بقية المعلمين والأيام السابقة)
  const dayRecords = date
    ? [
        ...attendance
          .filter((r) => !r.is_cancelled && r.attendance_date === date && r.status !== "present")
          .map((r) => ({
            id: `a-${r.id}`,
            student: r.students?.full_name ?? "—",
            className: r.students?.classes?.name ?? "—",
            grade: r.students?.classes?.grades?.name ?? "—",
            label: `${(r.absence_type ?? "full_day") === "period" ? `غياب ${periodLabels[r.period_number ?? 1] ?? "حصة"}` : "غياب يوم كامل"}${r.status === "excused" ? " بعذر" : ""}`,
            by: r.recorder?.full_name ?? "—",
          })),
        ...lateness
          .filter((r) => !r.is_cancelled && r.late_date === date)
          .map((r) => ({
            id: `l-${r.id}`,
            student: r.students?.full_name ?? "—",
            className: r.students?.classes?.name ?? "—",
            grade: r.students?.classes?.grades?.name ?? "—",
            label:
              (r.late_type ?? "morning") === "class"
                ? `تأخر ${periodLabels[r.period_number ?? 1] ?? "حصة"}`
                : "تأخر صباحي",
            by: r.recorder?.full_name ?? "—",
          })),
      ]
    : [];
  // ترتيب سجلات اليوم: الصف من الأول حتى السادس، ثم الفصل، ثم اسم الطالب
  const dayRows = [...dayRecords].sort(
    (a, b) =>
      gradeOrderOf(a.grade) - gradeOrderOf(b.grade) ||
      a.className.localeCompare(b.className, "ar") ||
      a.student.localeCompare(b.student, "ar"),
  );

  async function submit(ids?: string[]) {
    const targets = ids ?? selected;
    if (!classId || targets.length === 0) {
      toast.error("اختر الفصل وحدد الطلاب");
      return;
    }
    const blockMsg = holidayBlockMessage(holidayMap, date);
    if (blockMsg) {
      toast.error(blockMsg);
      return;
    }
    // نقرأ هوية المستخدم من الجلسة إن لم تكن بيانات الحساب قد اكتملت بعد
    const actorId = await resolveCurrentUserId(userId);
    if (!actorId) {
      toast.error("انتهت الجلسة، سجّل الدخول مرة أخرى");
      return;
    }
    setBusy(true);
    setSaveStatus((prev) => {
      const next = new Map(prev);
      for (const id of targets) next.set(id, { state: "saving" });
      return next;
    });
    let done = 0;
    const failedIds: string[] = [];
    const failures: string[] = [];
    for (const studentId of targets) {
      try {
        if (kind === "absence") {
          await saveAttendance({
            studentId,
            classId,
            status: excused ? "excused" : "absent",
            reason: notes,
            userId: actorId,
            date,
            absenceType,
            periodNumber: absenceType === "period" ? period : null,
            deduction,
          });
        } else {
          await saveLateness({
            studentId,
            classId,
            minutes,
            reason: notes,
            userId: actorId,
            date,
            lateType,
            periodNumber: lateType === "class" ? period : null,
            excused,
            deduction,
          });
        }
        done += 1;
        setSaveStatus((prev) => new Map(prev).set(studentId, { state: "saved" }));
      } catch (error) {
        const message = error instanceof Error ? error.message : "تعذر الحفظ";
        failedIds.push(studentId);
        failures.push(message);
        setSaveStatus((prev) => new Map(prev).set(studentId, { state: "failed", message }));
      }
    }
    setBusy(false);
    // نبقي الطلاب المتعذر حفظهم محددين لإعادة المحاولة دون فقدان البيانات، ونزيل من نجح حفظه
    setSelected(failedIds);
    if (done) {
      notifySuccess(kind === "absence" ? "تم تسجيل الغياب بنجاح" : "تم تسجيل التأخر بنجاح", [
        { label: "عدد الطلاب", value: done },
        { label: "الفصل", value: classOptions.find((c) => c.id === classId)?.name },
        { label: "التاريخ", value: date },
        { label: "تعذر حفظه", value: failures.length || null },
      ]);
      onSaved();
    }
    if (failedIds.length)
      notifyError(
        `تعذر حفظ ${failedIds.length} سجل — بقيت محددة لإعادة المحاولة`,
        failures[0],
        () => {
          void submit(failedIds);
        },
      );
  }

  async function markNoAbsence() {
    if (!classId) {
      toast.error("اختر الصف والفصل");
      return;
    }
    const blockMsg = holidayBlockMessage(holidayMap, date);
    if (blockMsg) {
      toast.error(blockMsg);
      return;
    }
    const fullDayAbsences = attendance.filter(
      (r) =>
        !r.is_cancelled &&
        r.class_id === classId &&
        r.attendance_date === date &&
        r.status !== "present" &&
        (r.absence_type ?? "full_day") === "full_day",
    );
    if (fullDayAbsences.length) {
      toast.error("يوجد غياب مسجل لهذا الفصل في التاريخ المحدد");
      return;
    }
    const ok = await confirmAction({
      title: "اعتماد عدم وجود غياب؟",
      description: `سيتم اعتماد عدم وجود غياب في ${classOptions.find((c) => c.id === classId)?.name ?? "الفصل"} بتاريخ ${date}.`,
      confirmLabel: "اعتماد لا يوجد غياب",
    });
    if (!ok) return;
    const actorId = await resolveCurrentUserId(userId);
    if (!actorId) {
      toast.error("انتهت الجلسة، سجّل الدخول مرة أخرى");
      return;
    }
    setMarkingNoAbsence(true);
    try {
      await markClassAttendanceObserved({ classId, date, userId: actorId });
      notifySuccess("تم اعتماد عدم وجود غياب", [
        { label: "الفصل", value: classOptions.find((c) => c.id === classId)?.name },
        { label: "التاريخ", value: date },
      ]);
      onSaved();
    } catch (error) {
      notifyError("تعذر اعتماد عدم وجود غياب", error instanceof Error ? error.message : undefined);
    } finally {
      setMarkingNoAbsence(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Label>الصف</Label>
          <Select
            value={gradeId}
            onValueChange={(v) => {
              setGradeId(v);
              setClassId("");
              setSelected([]);
            }}
          >
            <SelectTrigger className="mt-2">
              <SelectValue placeholder="اختر الصف" />
            </SelectTrigger>
            <SelectContent>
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
          <Select
            value={classId}
            onValueChange={(v) => {
              setClassId(v);
              setSelected([]);
            }}
          >
            <SelectTrigger className="mt-2">
              <SelectValue placeholder="اختر الفصل" />
            </SelectTrigger>
            <SelectContent>
              {classOptions.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>التاريخ</Label>
          <Input
            className="mt-2"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          {holidayBlockMessage(holidayMap, date) && (
            <p className="mt-1 rounded-md border border-destructive/40 bg-destructive/10 px-2 py-1 text-xs font-semibold text-destructive">
              {holidayBlockMessage(holidayMap, date)}
            </p>
          )}
        </div>
        <div>
          <Label>نوع الرصد</Label>
          <Select value={kind} onValueChange={(v) => setKind(v as "absence" | "late")}>
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="absence">غياب</SelectItem>
              <SelectItem value="late">تأخر</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>حالة العذر</Label>
          <Select
            value={excused ? "excused" : "unexcused"}
            onValueChange={(v) => setExcused(v === "excused")}
          >
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="unexcused">بدون عذر</SelectItem>
              <SelectItem value="excused">بعذر</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {kind === "absence" ? (
          <div>
            <Label>نوع الغياب</Label>
            <Select
              value={absenceType}
              onValueChange={(v) => setAbsenceType(v as "full_day" | "period")}
            >
              <SelectTrigger className="mt-2">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="full_day">يوم كامل</SelectItem>
                <SelectItem value="period">حصة دراسية</SelectItem>
              </SelectContent>
            </Select>
          </div>
        ) : (
          <div>
            <Label>نوع التأخر</Label>
            <Select value={lateType} onValueChange={(v) => setLateType(v as "morning" | "class")}>
              <SelectTrigger className="mt-2">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="morning">تأخر عن الطابور</SelectItem>
                <SelectItem value="class">تأخر عن حصة</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
        {((kind === "absence" && absenceType === "period") ||
          (kind === "late" && lateType === "class")) && (
          <div>
            <Label>الحصة</Label>
            <Select value={String(period)} onValueChange={(v) => setPeriod(Number(v))}>
              <SelectTrigger className="mt-2">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {periods.map((p) => (
                  <SelectItem key={p} value={String(p)}>
                    {periodLabels[p]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        {kind === "late" && (
          <div>
            <Label>مدة التأخر (دقيقة)</Label>
            <LateMinutesPicker value={minutes} onChange={setMinutes} />
          </div>
        )}
        <div>
          <Label>درجة الحسم</Label>
          <Input
            className="mt-2"
            type="number"
            min={0}
            max={10}
            value={deduction}
            onChange={(e) => setDeduction(Number(e.target.value))}
          />
        </div>
        <div className="sm:col-span-2 lg:col-span-4">
          <Label>ملاحظات (تُطبق على جميع المحددين)</Label>
          <Textarea className="mt-2" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </div>

      <div className="rounded-lg border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-bold">سجلات هذا التاريخ ({date}) — من جميع المعلمين</p>
          <Badge variant="secondary">{dayRows.length} سجل</Badge>
        </div>
        {dayRows.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">لا توجد سجلات محفوظة في هذا التاريخ.</p>
        ) : (
          <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pe-1">
            {dayRows.map((row) => (
              <div
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2 text-xs"
              >
                <span className="font-medium">
                  {row.student} <span className="text-muted-foreground">— {row.className}</span>
                </span>
                <span className="flex items-center gap-2">
                  <Badge variant="outline">{row.label}</Badge>
                  <span className="text-muted-foreground">سجّله: {row.by}</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {!classId ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          اختر الصف والفصل لعرض الطلاب.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setSelected(classStudents.filter((s) => !existing.has(s.id)).map((s) => s.id))
              }
            >
              تحديد الكل
            </Button>
            <Button variant="outline" size="sm" onClick={() => setSelected([])}>
              إلغاء التحديد
            </Button>
            <Badge variant="secondary">
              المحددون: {selected.length} من {classStudents.length}
            </Badge>
            {existing.size > 0 && (
              <Badge variant="outline">مثبّت مسبقًا في هذا التاريخ: {existing.size}</Badge>
            )}
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {classStudents.map((s) => {
              const recorded = existing.get(s.id);
              const other = otherKinds.get(s.id);
              const save = saveStatus.get(s.id);
              return (
                <label
                  key={s.id}
                  className={`flex items-start gap-3 rounded-lg border p-3 text-sm ${recorded ? "cursor-not-allowed border-amber-300 bg-amber-50 dark:bg-amber-950/20" : save?.state === "saved" ? "cursor-default border-emerald-400 bg-emerald-50 dark:bg-emerald-950/20" : save?.state === "failed" ? "cursor-pointer border-destructive bg-destructive/5" : `cursor-pointer ${selected.includes(s.id) ? "border-primary bg-primary/5" : ""}`}`}
                >
                  <input
                    type="checkbox"
                    className="mt-1 size-4"
                    disabled={!!recorded || save?.state === "saved"}
                    checked={selected.includes(s.id)}
                    onChange={() => toggle(s.id)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{s.full_name}</span>
                    <span className="block text-xs text-muted-foreground">{s.student_number}</span>
                    {recorded && (
                      <span className="mt-1 block text-xs text-amber-700 dark:text-amber-400">
                        سجّله: {recorded.by}
                      </span>
                    )}
                    {!recorded && other && (
                      <span className="mt-1 block text-xs text-muted-foreground">
                        مسجّل مسبقًا: {other.label} — {other.by}
                      </span>
                    )}
                    {save?.state === "failed" && save.message && (
                      <span className="mt-1 block text-xs text-destructive">{save.message}</span>
                    )}
                  </span>
                  {recorded && (
                    <Badge
                      variant="outline"
                      className="shrink-0 border-amber-400 text-amber-700 dark:text-amber-400"
                    >
                      {recorded.label}
                    </Badge>
                  )}
                  {!recorded && save?.state === "saving" && (
                    <Badge variant="secondary" className="shrink-0">
                      جارٍ الحفظ...
                    </Badge>
                  )}
                  {!recorded && save?.state === "saved" && (
                    <Badge className="shrink-0 border-emerald-500 bg-emerald-600 text-white">
                      تم الحفظ
                    </Badge>
                  )}
                  {!recorded && save?.state === "failed" && (
                    <Badge variant="destructive" className="shrink-0">
                      تعذر الحفظ
                    </Badge>
                  )}
                </label>
              );
            })}
          </div>

          {(() => {
            const failedIds = [...saveStatus.entries()]
              .filter(([, v]) => v.state === "failed")
              .map(([k]) => k);
            return (
              failedIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3">
                  <Badge variant="destructive">تعذر حفظ {failedIds.length} سجل</Badge>
                  <p className="text-xs text-muted-foreground">
                    بقيت محددة دون فقدان البيانات — أعد المحاولة الآن.
                  </p>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={busy}
                    onClick={() => void submit(failedIds)}
                  >
                    {busy ? "جارٍ إعادة المحاولة..." : `إعادة محاولة الحفظ (${failedIds.length})`}
                  </Button>
                </div>
              )
            );
          })()}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              className="w-full sm:w-auto"
              onClick={() => setConfirming(true)}
              disabled={busy || selected.length === 0}
            >
              {busy
                ? "جارٍ الحفظ..."
                : `تأكيد ${kind === "absence" ? "الغياب" : "التأخر"} للمحددين (${selected.length})`}
            </Button>
            {kind === "absence" && (
              <Button
                className="w-full sm:w-auto"
                variant="outline"
                onClick={() => void markNoAbsence()}
                disabled={busy || markingNoAbsence || classObserved || selected.length > 0}
              >
                <CheckCircle2 className="size-4" />
                {classObserved
                  ? "تم رصد الفصل"
                  : markingNoAbsence
                    ? "جارٍ الاعتماد..."
                    : "لا يوجد غياب"}
              </Button>
            )}
          </div>

          <Dialog
            open={confirming}
            onOpenChange={(open) => {
              if (!busy) setConfirming(open);
            }}
          >
            <DialogContent dir="rtl">
              <DialogHeader>
                <DialogTitle>{kind === "absence" ? "تأكيد الغياب" : "تأكيد التأخر"}</DialogTitle>
              </DialogHeader>
              <div className="space-y-3 text-sm">
                <p className="text-muted-foreground">
                  سيتم تثبيت السجل وسيظهر لجميع المعلمين، ولن يتمكن معلم آخر من إدخاله مرة أخرى.
                </p>
                <div className="rounded-lg border bg-muted/40 p-3">
                  <p>
                    <span className="text-muted-foreground">الفصل:</span>{" "}
                    {classOptions.find((c) => c.id === classId)?.name ?? "—"}
                  </p>
                  <p>
                    <span className="text-muted-foreground">التاريخ:</span> {date}
                  </p>
                  <p>
                    <span className="text-muted-foreground">النوع:</span>{" "}
                    {kind === "absence"
                      ? absenceType === "period"
                        ? `غياب ${periodLabels[period]}`
                        : "غياب يوم كامل"
                      : lateType === "class"
                        ? `تأخر ${periodLabels[period]}`
                        : "تأخر صباحي"}{" "}
                    — {excused ? "بعذر" : "بدون عذر"}
                  </p>
                  <p>
                    <span className="text-muted-foreground">عدد الطلاب:</span> {selected.length}
                  </p>
                </div>
                <div className="max-h-40 overflow-y-auto rounded-lg border p-3">
                  {classStudents
                    .filter((s) => selected.includes(s.id))
                    .map((s) => (
                      <p key={s.id} className="truncate">
                        {s.full_name}
                      </p>
                    ))}
                </div>
                <div className="flex gap-2">
                  <Button
                    className="flex-1"
                    disabled={busy}
                    onClick={() => {
                      void submit().finally(() => setConfirming(false));
                    }}
                  >
                    {busy ? "جارٍ الحفظ..." : "تأكيد الغياب"}
                  </Button>
                  <Button
                    className="flex-1"
                    variant="outline"
                    disabled={busy}
                    onClick={() => setConfirming(false)}
                  >
                    رجوع
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
}

function StatsTab({
  attendance,
  lateness,
  classes,
  holidayMap,
}: {
  attendance: AttendanceRecord[];
  lateness: LatenessRecord[];
  classes: Awaited<ReturnType<typeof getClassList>>;
  holidayMap: Map<string, string>;
}) {
  const [classId, setClassId] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");

  const inRange = (date: string) =>
    !nonSchoolDayLabel(holidayMap, date) && (!from || date >= from) && (!to || date <= to);
  const absences = attendance.filter((r) => {
    const info = studentText(r);
    return (
      r.status !== "present" &&
      inRange(r.attendance_date) &&
      (classId === "all" || r.class_id === classId) &&
      (!search.trim() || `${info.name} ${info.number}`.includes(search.trim()))
    );
  });
  const lates = lateness.filter(
    (r) => inRange(r.late_date) && (classId === "all" || r.class_id === classId),
  );
  const absenceDays = logicalAbsenceDays(absences);
  const fullDays = logicalFullDayAbsences(absences);
  const periodAbsences = logicalPeriodAbsences(absences);

  const topBy = <T,>(items: T[], key: (item: T) => string, name: (item: T) => string) => {
    const map = new Map<string, { name: string; count: number }>();
    items.forEach((item) => {
      const id = key(item);
      const current = map.get(id) ?? { name: name(item), count: 0 };
      current.count += 1;
      map.set(id, current);
    });
    return [...map.values()].sort((a, b) => b.count - a.count).slice(0, 8);
  };

  const topAbsent = topBy(
    absenceDays,
    (r) => r.student_id,
    (r) => studentText(r).name,
  );
  const topLate = topBy(
    lates,
    (r) => r.student_id,
    (r) => studentText(r).name,
  );
  const deductions =
    logicalAbsenceDeduction(absences) + lates.reduce((s, r) => s + (r.deduction_points ?? 0), 0);
  const topClasses = topBy(
    absenceDays,
    (r) => r.class_id ?? "—",
    (r) => classes.find((c) => c.id === r.class_id)?.name ?? "—",
  );
  const topDates = topBy(
    absenceDays,
    (r) => r.attendance_date,
    (r) => r.attendance_date,
  );
  const weekdays = topBy(
    absenceDays,
    (r) => String(new Date(`${r.attendance_date}T00:00:00`).getDay()),
    (r) =>
      new Intl.DateTimeFormat("ar-SA", { weekday: "long" }).format(
        new Date(`${r.attendance_date}T00:00:00`),
      ),
  );

  async function exportExcel() {
    const XLSX = await import("xlsx");
    const rows: (string | number)[][] = [
      ["إحصائيات الغياب والتأخر"],
      [],
      ["البند", "القيمة"],
      ["أيام الغياب الفعلية", absenceDays.length],
      ["غياب بعذر", absenceDays.filter((r) => r.status === "excused").length],
      ["غياب بدون عذر", absenceDays.filter((r) => r.status === "absent").length],
      ["غياب يوم كامل", fullDays.length],
      ["حصص الغياب", periodAbsences.length],
      ["عمليات تسجيل الغياب", absences.length],
      ["إجمالي التأخر", lates.length],
      ["تأخر بعذر", lates.filter((r) => r.excused).length],
      ["تأخر بدون عذر", lates.filter((r) => !r.excused).length],
      ["إجمالي مدة التأخر", minutesLabel(lates.reduce((s, r) => s + r.minutes_late, 0))],
      ["إجمالي درجات الحسم", deductions],
      [],
      ["أكثر الطلاب غيابًا", "عدد المرات"],
      ...topAbsent.map((s) => [s.name, s.count]),
      [],
      ["أكثر الطلاب تأخرًا", "عدد المرات"],
      ...topLate.map((s) => [s.name, s.count]),
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "الإحصائيات");
    XLSX.writeFile(wb, "احصائيات-الغياب-والتأخر.xlsx");
  }

  async function exportPdf() {
    await downloadOfficialReport({
      title: "تقرير الغياب والتأخر",
      orientation: "portrait",
      headers: ["البند", "القيمة"],
      rows: [
        ["أيام الغياب الفعلية", String(absenceDays.length)],
        ["غياب بعذر", String(absenceDays.filter((r) => r.status === "excused").length)],
        ["غياب بدون عذر", String(absenceDays.filter((r) => r.status === "absent").length)],
        ["غياب يوم كامل", String(fullDays.length)],
        ["حصص الغياب", String(periodAbsences.length)],
        ["عمليات التسجيل", String(absences.length)],
        ["إجمالي التأخر", String(lates.length)],
        ["تأخر بعذر", String(lates.filter((r) => r.excused).length)],
        ["تأخر بدون عذر", String(lates.filter((r) => !r.excused).length)],
        ["إجمالي مدة التأخر", minutesLabel(lates.reduce((s, r) => s + r.minutes_late, 0))],
        ["إجمالي درجات الحسم", String(deductions)],
      ],
      summary: [
        `الفترة: ${from || "البداية"} إلى ${to || "اليوم"}`,
        `الفصل: ${classId === "all" ? "كل الفصول" : (classes.find((c) => c.id === classId)?.name ?? "—")}`,
      ],
    });
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 rounded-lg border bg-card p-4 md:grid-cols-4">
        <div>
          <Label>الفصل</Label>
          <Select value={classId} onValueChange={setClassId}>
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الفصول</SelectItem>
              {classes.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.grades?.name} / {c.name}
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
        <div className="flex items-end gap-2">
          <Button variant="outline" onClick={exportExcel}>
            <FileSpreadsheet className="size-4" /> Excel
          </Button>
          <Button variant="outline" onClick={exportPdf}>
            <FileDown className="size-4" /> PDF
          </Button>
          <Button variant="outline" onClick={() => window.print()}>
            <Printer className="size-4" />
          </Button>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="أيام الغياب الفعلية" value={absenceDays.length} />
        <Stat label="غياب بعذر" value={absenceDays.filter((r) => r.status === "excused").length} />
        <Stat
          label="غياب بدون عذر"
          value={absenceDays.filter((r) => r.status === "absent").length}
        />
        <Stat label="غياب يوم كامل" value={fullDays.length} />
        <Stat label="حصص الغياب الفعلية" value={periodAbsences.length} />
        <Stat label="عمليات تسجيل الغياب" value={absences.length} />
        <Stat label="إجمالي التأخر" value={lates.length} />
        <Stat label="تأخر بعذر" value={lates.filter((r) => r.excused).length} />
        <Stat label="تأخر بدون عذر" value={lates.filter((r) => !r.excused).length} />
        <Stat
          label="إجمالي مدة التأخر"
          value={minutesLabel(lates.reduce((s, r) => s + r.minutes_late, 0))}
        />
        <Stat label="إجمالي درجات الحسم" value={deductions} />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="student-attendance-insight rounded-lg border bg-card p-5">
          <h3 className="mb-3 font-bold">أكثر الطلاب غيابًا</h3>
          <DataTable
            headers={["الطالب", "عدد مرات الغياب"]}
            rows={topAbsent.map((s) => [s.name, s.count])}
          />
        </section>
        <section className="rounded-lg border bg-card p-5">
          <h3 className="mb-3 font-bold">أكثر الطلاب تأخرًا</h3>
          <DataTable
            headers={["الطالب", "عدد مرات التأخر"]}
            rows={topLate.map((s) => [s.name, s.count])}
          />
        </section>
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <section className="rounded-lg border bg-card p-5">
          <h3 className="mb-3 font-bold">أكثر الفصول غيابًا</h3>
          <DataTable
            headers={["الفصل", "أيام الغياب"]}
            rows={topClasses.map((s) => [s.name, s.count])}
          />
        </section>
        <section className="rounded-lg border bg-card p-5">
          <h3 className="mb-3 font-bold">أكثر التواريخ غيابًا</h3>
          <DataTable
            headers={["التاريخ", "عدد الطلاب"]}
            rows={topDates.map((s) => [s.name, s.count])}
          />
        </section>
        <section className="rounded-lg border bg-card p-5">
          <h3 className="mb-3 font-bold">أكثر أيام الأسبوع غيابًا</h3>
          <DataTable
            headers={["اليوم", "أيام الغياب"]}
            rows={weekdays.map((s) => [s.name, s.count])}
          />
        </section>
      </div>
    </div>
  );
}

function RecordDialog({
  kind,
  form,
  setForm,
  onClose,
  grades,
  classes,
  students,
  studentNumber,
  userId,
  onSaved,
  periodOptions,
  holidayMap,
}: {
  kind: "absence" | "late" | null;
  form: FormState;
  setForm: (updater: (prev: FormState) => FormState) => void;
  onClose: () => void;
  grades: { id: string; name: string }[];
  classes: Awaited<ReturnType<typeof getClassList>>;
  students: Awaited<ReturnType<typeof getStudentList>>;
  studentNumber: string;
  userId?: string | undefined;
  onSaved: () => void;
  periodOptions: number[];
  holidayMap: Map<string, string>;
}) {
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  async function submit() {
    if (!kind) return;
    if (!form.studentId || !form.classId || !form.date) {
      toast.error("اختر الصف والفصل والطالب والتاريخ");
      return;
    }
    const blockMsg = holidayBlockMessage(holidayMap, form.date);
    if (blockMsg) {
      toast.error(blockMsg);
      return;
    }
    // نقرأ هوية المستخدم من الجلسة إن لم تكن بيانات الحساب قد اكتملت بعد
    const actorId = await resolveCurrentUserId(userId);
    if (!actorId) {
      toast.error("انتهت الجلسة، سجّل الدخول مرة أخرى");
      return;
    }
    const totalMinutes = form.hours * 60 + form.minutes;
    if (
      kind === "late" &&
      (totalMinutes <= 0 ||
        totalMinutes > 600 ||
        form.minutes > 59 ||
        form.minutes < 0 ||
        form.hours < 0)
    ) {
      toast.error("أدخل مدة تأخر صحيحة (الدقائق من 0 إلى 59)");
      return;
    }
    if (form.deduction < 0 || form.deduction > 10) {
      toast.error("درجة الحسم يجب أن تكون بين 0 و10");
      return;
    }
    if (form.id) {
      if (
        !(await confirmAction({
          destructive: true,
          title: "هل أنت متأكد من تعديل هذا السجل؟ سيتم تحديث البيانات والإحصائيات المرتبطة به.",
        }))
      )
        return;
    }
    setBusy(true);
    try {
      if (kind === "late") {
        const duplicate = await findDuplicateLateness({
          studentId: form.studentId,
          date: form.date,
          lateType: form.lateType,
          periodNumber: form.lateType === "class" ? form.period : null,
          ...(form.id ? { ignoreId: form.id } : {}),
        });
        if (
          duplicate &&
          !(await confirmAction({
            destructive: true,
            title: "يوجد سجل تأخر مطابق لنفس الطالب والتاريخ. هل تريد المتابعة؟",
          }))
        ) {
          setBusy(false);
          return;
        }
      }

      let attachmentPath = form.attachmentPath;
      if (file) attachmentPath = await uploadExcuseFile(file, actorId);

      if (kind === "absence") {
        const payload = {
          studentId: form.studentId,
          classId: form.classId,
          userId: actorId,
          status: (form.excused ? "excused" : "absent") as "excused" | "absent",
          date: form.date,
          absenceType: form.absenceType,
          periodNumber: form.absenceType === "period" ? form.period : null,
          deduction: form.deduction,
          reason: form.notes,
          attachmentPath,
          editReason: form.editReason,
        };
        if (form.id) await updateAttendanceRecord(form.id, payload);
        else await saveAttendance(payload);
      } else {
        const payload = {
          studentId: form.studentId,
          classId: form.classId,
          userId: actorId,
          minutes: totalMinutes,
          date: form.date,
          lateType: form.lateType,
          periodNumber: form.lateType === "class" ? form.period : null,
          excused: form.excused,
          deduction: form.deduction,
          reason: form.notes,
          attachmentPath,
          editReason: form.editReason,
        };
        if (form.id) await updateLatenessRecord(form.id, payload);
        else await saveLateness(payload);
      }
      notifySuccess(
        form.id
          ? "تم تعديل السجل بنجاح"
          : kind === "absence"
            ? "تم تسجيل الغياب بنجاح"
            : "تم تسجيل التأخر بنجاح",
        [
          { label: "نوع السجل", value: kind === "absence" ? "غياب" : "تأخر" },
          { label: "التاريخ", value: form.date },
        ],
      );
      setFile(null);
      onSaved();
    } catch (error) {
      notifyError("تعذر حفظ السجل", error instanceof Error ? error.message : undefined, () => {
        void submit();
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={Boolean(kind)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent dir="rtl" className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {kind === "late"
              ? form.id
                ? "تعديل سجل تأخر"
                : "تسجيل تأخر جديد"
              : form.id
                ? "تعديل سجل غياب"
                : "تسجيل غياب جديد"}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label>الصف</Label>
            <Select
              value={form.gradeId}
              onValueChange={(v) =>
                setForm((prev) => ({ ...prev, gradeId: v, classId: "", studentId: "" }))
              }
            >
              <SelectTrigger className="mt-2">
                <SelectValue placeholder="اختر الصف" />
              </SelectTrigger>
              <SelectContent>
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
            <Select
              value={form.classId}
              onValueChange={(v) => setForm((prev) => ({ ...prev, classId: v, studentId: "" }))}
            >
              <SelectTrigger className="mt-2">
                <SelectValue placeholder="اختر الفصل" />
              </SelectTrigger>
              <SelectContent>
                {classes.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>الطالب</Label>
            <Select value={form.studentId} onValueChange={(v) => set("studentId", v)}>
              <SelectTrigger className="mt-2">
                <SelectValue placeholder="اختر الطالب" />
              </SelectTrigger>
              <SelectContent>
                {students.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.full_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>رقم الطالب</Label>
            <Input className="mt-2" value={studentNumber} readOnly />
          </div>
          <div>
            <Label>التاريخ</Label>
            <Input
              className="mt-2"
              type="date"
              value={form.date}
              onChange={(e) => set("date", e.target.value)}
            />
            {holidayBlockMessage(holidayMap, form.date) && (
              <p className="mt-1 rounded-md border border-destructive/40 bg-destructive/10 px-2 py-1 text-xs font-semibold text-destructive">
                {holidayBlockMessage(holidayMap, form.date)}
              </p>
            )}
          </div>
          <div>
            <Label>نوع العذر</Label>
            <Select
              value={form.excused ? "excused" : "unexcused"}
              onValueChange={(v) => set("excused", v === "excused")}
            >
              <SelectTrigger className="mt-2">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="excused">
                  {kind === "late" ? "تأخر بعذر" : "غياب بعذر"}
                </SelectItem>
                <SelectItem value="unexcused">
                  {kind === "late" ? "تأخر بدون عذر" : "غياب بدون عذر"}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {kind === "absence" && (
            <div>
              <Label>نوع الغياب</Label>
              <Select
                value={form.absenceType}
                onValueChange={(v) => set("absenceType", v as FormState["absenceType"])}
              >
                <SelectTrigger className="mt-2">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="full_day">يوم دراسي كامل</SelectItem>
                  <SelectItem value="period">حصة دراسية محددة</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
          {kind === "late" && (
            <div>
              <Label>نوع التأخر</Label>
              <Select
                value={form.lateType}
                onValueChange={(v) => set("lateType", v as FormState["lateType"])}
              >
                <SelectTrigger className="mt-2">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="morning">تأخر عن الطابور الصباحي</SelectItem>
                  <SelectItem value="class">تأخر عن حصة دراسية</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          {((kind === "absence" && form.absenceType === "period") ||
            (kind === "late" && form.lateType === "class")) && (
            <div>
              <Label>رقم الحصة</Label>
              <Select value={String(form.period)} onValueChange={(v) => set("period", Number(v))}>
                <SelectTrigger className="mt-2">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {periodOptions.map((p) => (
                    <SelectItem key={p} value={String(p)}>
                      {periodLabels[p]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {kind === "late" && (
            <>
              <div className="sm:col-span-2">
                <Label>مدة التأخر</Label>
                <LateMinutesPicker
                  value={form.hours * 60 + form.minutes || 1}
                  max={600}
                  onChange={(v) => {
                    set("hours", Math.floor(v / 60));
                    set("minutes", v % 60);
                  }}
                />
              </div>
            </>
          )}

          <div>
            <Label>درجة الخصم</Label>
            <Input
              className="mt-2"
              type="number"
              min={0}
              step="0.5"
              value={form.deduction}
              onChange={(e) => set("deduction", Number(e.target.value))}
            />
          </div>
          <div>
            <Label>مرفق العذر (اختياري)</Label>
            <Input
              className="mt-2"
              type="file"
              accept="image/*,application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </div>
          <div className="sm:col-span-2">
            <Label>ملاحظات (اختياري)</Label>
            <Textarea
              className="mt-2"
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
              rows={3}
            />
          </div>
          {form.id && (
            <div className="sm:col-span-2">
              <Label>سبب التعديل (اختياري)</Label>
              <Textarea
                className="mt-2"
                value={form.editReason}
                onChange={(e) => set("editReason", e.target.value)}
                rows={2}
                placeholder="مثال: تصحيح رقم الحصة"
              />
            </div>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>
            إلغاء
          </Button>
          <Button
            onClick={submit}
            disabled={busy || Boolean(holidayBlockMessage(holidayMap, form.date))}
          >
            {busy ? "جارٍ الحفظ..." : "حفظ"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LateMinutesPicker({
  value,
  onChange,
  max = 480,
}: {
  value: number;
  onChange: (v: number) => void;
  max?: number;
}) {
  const clamp = (v: number) => Math.max(1, Math.min(max, v));
  return (
    <div className="mt-2 space-y-2">
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => onChange(clamp(value - 1))}
          aria-label="إنقاص دقيقة"
        >
          −
        </Button>
        <div className="flex min-w-24 flex-1 items-center justify-center gap-1 rounded-md border bg-muted/40 py-2 text-lg font-bold">
          <Clock3 className="size-4" />
          {value} دقيقة
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => onChange(clamp(value + 1))}
          aria-label="زيادة دقيقة"
        >
          +
        </Button>
      </div>
      <div className="flex flex-wrap gap-1">
        {[5, 10, 15, 20, 30, 45, 60].map((m) => (
          <Button
            key={m}
            type="button"
            size="sm"
            variant={value === m ? "default" : "outline"}
            onClick={() => onChange(m)}
          >
            {m}
          </Button>
        ))}
      </div>
    </div>
  );
}
