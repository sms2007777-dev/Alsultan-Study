import { StudentWhatsAppName } from "@/components/guardian-whatsapp-button";
import { BehaviorFollowupTab } from "@/components/behavior-followup-tab";
import { notifyError, notifySuccess } from "@/lib/action-feedback";
import { lazy, Suspense, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Award,
  FileText,
  FolderLock,
  Medal,
  Pencil,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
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
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DataTable,
  Empty,
  Loading,
  Module,
  behaviorTypeLabel,
  formatDate,
} from "@/components/shared-ui";
import {
  BulkDeleteBar,
  CancelledBadge,
  RecordActions,
  useRecordPolicy,
} from "@/components/record-actions";
import { Checkbox } from "@/components/ui/checkbox";
import {
  addPositive,
  addViolation,
  addViolations,
  occurrenceLabels,
  severityLabels,
  sortGradeNames,
  violationDegreeLabels,
  violationSystems,
  type Severity,
} from "@/lib/school-data";
import {
  deleteBehaviorType,
  setBehaviorTypeActive,
  deletePositiveRecord,
  deleteViolationRecord,
  getBehaviorTypes,
  getBoardsData,
  getPositiveRecords,
  getSchoolContext,
  getStaffDirectory,
  getStudentList,
  getViolationRecords,
  respondToViolation,
  saveBehaviorType,
  updatePositiveRecord,
  updateViolationRecord,
} from "@/lib/people-data";
import { logicalAbsenceDays } from "@/lib/attendance-analytics";
import { confirmAction } from "@/components/ui/confirm-dialog";
import { useHolidayMap } from "@/components/school-calendar";
import { holidayBlockMessage } from "@/lib/school-calendar";
const TeacherWatchRegister = lazy(() =>
  import("@/components/teacher-watch-register").then((module) => ({
    default: module.TeacherWatchRegister,
  })),
);

function useStudents() {
  return useQuery({ queryKey: ["student-list"], queryFn: getStudentList });
}

type PendingViolation = {
  key: string;
  studentId: string;
  studentName: string;
  system: string;
  degree: number;
  category: string;
  behaviorTypeId?: string | undefined;
  guideCategory?: string | null | undefined;
  severity: Severity;
  deduction: number | null;
  occurrence: number;
  periodNumber: number | null;
  occurredAt: string;
  notes: string;
};

export function ViolationsView({
  userId,
  canManage = false,
  roles = [],
}: {
  userId: string | undefined;
  canManage?: boolean;
  roles?: string[];
}) {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState(
    roles.some((r) => ["vice_principal", "main_admin", "principal"].includes(r))
      ? "inbox"
      : "records",
  );
  const students = useStudents();
  const types = useQuery({ queryKey: ["behavior-types"], queryFn: getBehaviorTypes });
  const records = useQuery({ queryKey: ["violation-records"], queryFn: getViolationRecords });
  const context = useQuery({ queryKey: ["school-context"], queryFn: getSchoolContext });
  const [open, setOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{
    category: string;
    description: string;
    severity: Severity;
    status: string;
    degree: number;
    deduction: number | null;
    system: string;
    occurrence: number;
    periodNumber: number | null;
  }>({
    category: "",
    description: "",
    severity: "medium",
    status: "open",
    degree: 1,
    deduction: null,
    system: violationSystems[0],
    occurrence: 1,
    periodNumber: null,
  });
  const [editManual, setEditManual] = useState("");

  const policy = useRecordPolicy(roles, userId);
  const [editReason, setEditReason] = useState("");
  const [showCancelled, setShowCancelled] = useState(false);
  const [gradeFilter, setGradeFilter] = useState("all");
  const [classFilter, setClassFilter] = useState("all");
  const [studentSearch, setStudentSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const violationTypes = (types.data ?? []).filter((t) => t.kind === "violation" && t.is_active);
  const staff = useQuery({ queryKey: ["staff-directory"], queryFn: getStaffDirectory });
  const studentName = (id: string) => students.data?.find((s) => s.id === id)?.full_name ?? "طالب";
  const staffName = (id: string | null | undefined) =>
    staff.data?.find((s) => s.id === id)?.full_name ?? "—";
  const isLeadership = roles.some((r) => ["main_admin", "principal", "vice_principal"].includes(r));
  const sourceTeachers = isLeadership
    ? (staff.data ?? [])
        .filter((s) => s.id !== userId)
        .map((s) => ({ id: s.id, full_name: s.full_name }))
        .sort((a, b) => a.full_name.localeCompare(b.full_name, "ar"))
    : [];

  const gradeOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of students.data ?? []) {
      const gid = s.classes?.grade_id;
      const gname = s.classes?.grades?.name;
      if (gid && gname && !map.has(gid)) map.set(gid, gname);
    }
    return sortGradeNames(
      Array.from(map.entries()).map(([id, name]) => ({ id, name })),
      (g) => g.name,
    );
  }, [students.data]);
  const classOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of students.data ?? []) {
      const cls = s.classes;
      if (!cls) continue;
      if (gradeFilter !== "all" && cls.grade_id !== gradeFilter) continue;
      if (!map.has(cls.grade_id + cls.name)) map.set(cls.grade_id + cls.name, cls.name);
    }
    return Array.from(map.values());
  }, [students.data, gradeFilter]);
  const filteredRecords = useMemo(() => {
    const info = new Map((students.data ?? []).map((s) => [s.id, s]));
    let all = (records.data ?? []).filter((r) => showCancelled || !r.is_cancelled);
    if (gradeFilter !== "all")
      all = all.filter((r) => info.get(r.student_id)?.classes?.grade_id === gradeFilter);
    if (classFilter !== "all")
      all = all.filter(
        (r) =>
          info.get(r.student_id)?.classes?.name === classFilter &&
          (gradeFilter === "all" || info.get(r.student_id)?.classes?.grade_id === gradeFilter),
      );
    const q = studentSearch.trim();
    if (q)
      all = all.filter(
        (r) =>
          (info.get(r.student_id)?.full_name ?? "").includes(q) ||
          (info.get(r.student_id)?.student_number ?? "").includes(q),
      );
    if (fromDate || toDate)
      all = all.filter((r) => {
        const day = r.occurred_at.slice(0, 10);
        if (fromDate && day < fromDate) return false;
        if (toDate && day > toDate) return false;
        return true;
      });
    return all;
  }, [
    records.data,
    students.data,
    showCancelled,
    gradeFilter,
    classFilter,
    studentSearch,
    fromDate,
    toDate,
  ]);
  const hasViolationFilters =
    gradeFilter !== "all" ||
    classFilter !== "all" ||
    studentSearch.trim() !== "" ||
    fromDate !== "" ||
    toDate !== "";
  const canBulkDelete = policy.isAdmin && canManage;
  const deletableIds = canBulkDelete ? filteredRecords.map((r) => r.id) : [];

  async function saveEdit() {
    if (!userId || !editId) return;
    const finalCategory = editManual.trim() || editForm.category.trim();
    if (!finalCategory) {
      toast.error("اختر وصف السلوك أو اكتبه يدويًا");
      return;
    }

    if (
      !(await confirmAction({
        destructive: true,
        title: "هل أنت متأكد من تعديل هذا السجل؟ سيتم تحديث البيانات والإحصائيات المرتبطة به.",
      }))
    )
      return;
    try {
      await updateViolationRecord(editId, {
        category: finalCategory,
        description: editForm.description,
        severity: editForm.severity,
        status: editForm.status,
        degree: editForm.degree,
        deduction: editForm.deduction,
        system: editForm.system,
        occurrence: editForm.occurrence,
        periodNumber: editForm.periodNumber,
        userId,
        editReason,
      });
      notifySuccess("تم تعديل السجل بنجاح");
      setOpen(false);
      setEditId(null);
      setEditReason("");
      setEditManual("");
      invalidate();
    } catch {
      toast.error("تعذر الحفظ");
    }
  }
  function invalidate() {
    qc.invalidateQueries({ queryKey: ["violation-records"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["boards"] });
  }
  async function remove(id: string) {
    try {
      await deleteViolationRecord(id);
      notifySuccess("تم حذف السجل بنجاح");
      qc.invalidateQueries({ queryKey: ["violation-records"] });
      qc.invalidateQueries({ queryKey: ["boards"] });
    } catch {
      toast.error("تعذر الحذف");
    }
  }
  /** فتح نموذج تعديل المخالفة — يُستخدم من زر التعديل في الصف ومن زر «تعديل المحدد» أعلى الجدول */
  function openViolationEdit(r: (typeof filteredRecords)[number]) {
    setEditId(r.id);
    setEditReason("");
    setEditManual("");
    setEditForm({
      category: r.category,
      description: r.description,
      severity: r.severity,
      status: r.status,
      degree: r.violation_degree ?? 1,
      deduction: r.deduction_points,
      system: r.violation_system ?? violationSystems[0],
      occurrence: r.occurrence ?? 1,
      periodNumber: r.period_number ?? null,
    });
    setOpen(true);
  }

  const canRespond = roles.some((r) => ["vice_principal", "main_admin", "principal"].includes(r));
  const pendingCount = (records.data ?? []).filter(
    (r) => !r.is_cancelled && (r.status === "open" || !r.status),
  ).length;
  const canSeeSaved = roles.some((r) => ["vice_principal", "main_admin"].includes(r));
  const savedWithTeacher = (records.data ?? [])
    .filter(
      (r) => !r.is_cancelled && (r as { sent_to_vice?: boolean | null }).sent_to_vice === false,
    )
    .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));

  if (records.isLoading) return <Loading />;
  return (
    <Module
      title="المخالفات"
      subtitle="تسجيل المخالفات حسب النظام والدرجة وسلوك الدليل ومرة التكرار"
      actions={
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setActiveTab("watch-register")}>
            <FileText />
            رصد السلوك المخالف
          </Button>
          <Button variant="outline" onClick={() => setBulkOpen(true)}>
            <Users /> رصد جماعي
          </Button>
          <Button
            onClick={() => {
              setEditId(null);
              setOpen(true);
            }}
          >
            <Plus /> تسجيل مخالفة
          </Button>
        </div>
      }
    >
      <Tabs value={activeTab} onValueChange={setActiveTab} dir="rtl">
        <TabsList className="student-behavior-tabs flex h-auto flex-wrap">
          {canRespond && (
            <TabsTrigger value="inbox">
              الواردة للوكيل{pendingCount ? ` (${pendingCount})` : ""}
            </TabsTrigger>
          )}
          <TabsTrigger value="records">السجلات</TabsTrigger>
          <TabsTrigger value="watch-register" className="gap-1">
            <FileText className="size-4" />
            رصد السلوك المخالف
          </TabsTrigger>
          {canSeeSaved && (
            <TabsTrigger value="saved" className="gap-1">
              <FolderLock className="size-4" />
              المحفوظة لدى المعلم ({savedWithTeacher.length})
            </TabsTrigger>
          )}
          <TabsTrigger value="repeat-offenders" className="gap-1">
            <ShieldAlert className="size-4" />
            الأكثر مخالفات · بطاقة المتابعة
          </TabsTrigger>
          <TabsTrigger value="degrees">سجل الدرجات</TabsTrigger>
          <TabsTrigger value="types">أنواع المخالفات</TabsTrigger>
        </TabsList>
        <TabsContent value="watch-register">
          <Suspense fallback={<Loading />}>
            <TeacherWatchRegister
              records={records.data ?? []}
              students={students.data ?? []}
              staff={staff.data ?? []}
              schoolId={context.data?.school?.id}
              userId={userId}
              roles={roles}
            />
          </Suspense>
        </TabsContent>
        {canRespond && (
          <TabsContent value="inbox">
            <ViolationInbox
              records={(records.data ?? []).filter(
                (r) =>
                  !r.is_cancelled &&
                  (r as { sent_to_vice?: boolean | null }).sent_to_vice !== false,
              )}
              studentName={studentName}
              userId={userId}
              onSaved={invalidate}
            />
          </TabsContent>
        )}
        {canSeeSaved && (
          <TabsContent value="saved">
            <SavedWithTeacher
              records={savedWithTeacher}
              studentName={studentName}
              staffName={staffName}
            />
          </TabsContent>
        )}
        <TabsContent value="repeat-offenders">
          <BehaviorFollowupTab
            records={records.data ?? []}
            students={students.data ?? []}
            userId={userId}
            roles={roles}
          />
        </TabsContent>
        <TabsContent value="degrees">
          <DegreeRegister
            records={(records.data ?? []).filter((r) => !r.is_cancelled)}
            students={students.data ?? []}
          />
        </TabsContent>
        <TabsContent value="records">
          <div className="mb-3 flex justify-end">
            <Button
              variant={showCancelled ? "secondary" : "outline"}
              size="sm"
              onClick={() => setShowCancelled(!showCancelled)}
            >
              {showCancelled ? "إخفاء الملغاة" : "عرض السجلات الملغاة"}
            </Button>
          </div>
          <div className="student-behavior-filters mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <Label>الصف</Label>
              <Select
                value={gradeFilter}
                onValueChange={(v) => {
                  setGradeFilter(v);
                  setClassFilter("all");
                }}
              >
                <SelectTrigger className="mt-2">
                  <SelectValue placeholder="اختر الصف" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">كل الصفوف</SelectItem>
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
              <Select value={classFilter} onValueChange={setClassFilter}>
                <SelectTrigger className="mt-2">
                  <SelectValue placeholder="اختر الفصل" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">كل الفصول</SelectItem>
                  {classOptions.map((name) => (
                    <SelectItem key={name} value={name}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>البحث بالطالب</Label>
              <Input
                className="mt-2"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="اسم الطالب أو رقمه"
              />
            </div>
            <div>
              <Label>من تاريخ</Label>
              <Input
                type="date"
                dir="ltr"
                className="mt-2"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>
            <div>
              <Label>إلى تاريخ</Label>
              <Input
                type="date"
                dir="ltr"
                className="mt-2"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
            {hasViolationFilters && (
              <div className="flex items-end">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setGradeFilter("all");
                    setClassFilter("all");
                    setStudentSearch("");
                    setFromDate("");
                    setToDate("");
                  }}
                >
                  <Trash2 className="size-4" />
                  مسح التصفية
                </Button>
              </div>
            )}
          </div>
          {deletableIds.length > 0 && (
            <BulkDeleteBar
              ids={selected.filter((id) => deletableIds.includes(id))}
              total={deletableIds.length}
              onToggleAll={(checked) => setSelected(checked ? deletableIds : [])}
              onClear={() => setSelected([])}
              noun="مخالفة"
              onDelete={deleteViolationRecord}
              onEdit={() => {
                const r =
                  selected.length === 1
                    ? filteredRecords.find((x) => x.id === selected[0])
                    : undefined;
                if (!r) return;
                if (r.is_cancelled || !policy.canEdit(r.reported_by, r.created_at)) {
                  toast.error("لا تملك صلاحية تعديل هذا السجل");
                  return;
                }
                openViolationEdit(r);
              }}
              invalidate={[
                ["violation-records"],
                ["dashboard"],
                ["boards"],
                ["student-profile"],
                ["cancelled-records"],
              ]}
            />
          )}
          <DataTable
            hideUnder2xl={["مرة التكرار", "الحصة", "الاعتماد"]}
            headers={[
              ...(deletableIds.length > 0 ? ["تحديد"] : []),
              "النظام",
              "الدرجة",
              "وصف السلوك",
              "درجة الحسم",
              "مرة التكرار",
              "الحصة",
              "الطالب",
              "المعلم المدخل",
              "الحالة",
              "التاريخ",
              "الاعتماد",
              "إجراءات",
            ]}
            rows={filteredRecords.map((r) => [
              ...(deletableIds.length > 0
                ? [
                    <Checkbox
                      key="s"
                      aria-label="تحديد السجل"
                      checked={selected.includes(r.id)}
                      onCheckedChange={(v) =>
                        setSelected((prev) =>
                          v ? [...new Set([...prev, r.id])] : prev.filter((id) => id !== r.id),
                        )
                      }
                    />,
                  ]
                : []),
              r.violation_system ?? "داخل المدرسة",
              violationDegreeLabels[r.violation_degree ?? 1] ?? `الدرجة ${r.violation_degree ?? 1}`,
              r.category,
              r.deduction_points != null ? `حسم ${r.deduction_points} درجة` : "بدون حسم",
              r.occurrence ? occurrenceLabels[r.occurrence] : "—",
              r.period_number ? `الحصة ${r.period_number}` : "—",
              <StudentWhatsAppName
                key="student"
                studentId={r.student_id}
                studentName={studentName(r.student_id)}
                details={`المخالفة: ${r.category}\nالتاريخ: ${formatDate(r.occurred_at)}\n${r.description}`}
              />,
              staffName(r.reported_by),
              r.status === "open"
                ? "مفتوحة"
                : r.status === "referred"
                  ? "محوّلة للموجه الطلابي"
                  : "تمت المعالجة",
              formatDate(r.occurred_at),
              r.is_cancelled ? (
                <CancelledBadge key="c" reason={r.cancel_reason} />
              ) : (
                <Badge key="c" variant="secondary">
                  معتمد
                </Badge>
              ),
              <div key="a" className="flex gap-1">
                {!r.is_cancelled && policy.canEdit(r.reported_by, r.created_at) && (
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="تعديل"
                    title="تعديل"
                    onClick={() => openViolationEdit(r)}
                  >
                    <Pencil className="size-4" />
                  </Button>
                )}
                <RecordActions
                  entity="behavior_violations"
                  id={r.id}
                  isCancelled={r.is_cancelled}
                  canCancel={policy.canCancel(r.reported_by, r.created_at)}
                  canRestore={policy.isAdmin}
                  canDelete={policy.isMainAdmin}
                  invalidate={[
                    ["violation-records"],
                    ["dashboard"],
                    ["boards"],
                    ["student-profile"],
                    ["cancelled-records"],
                  ]}
                />
                {policy.isAdmin && canManage && (
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="حذف نهائي"
                    title="حذف نهائي"
                    onClick={() => remove(r.id)}
                  >
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                )}
              </div>,
            ])}
          />
        </TabsContent>
        <TabsContent value="types">
          <TypesManager
            kind="violation"
            schoolId={context.data?.school?.id}
            canManage={canManage}
          />
        </TabsContent>
      </Tabs>

      <Dialog
        open={open}
        onOpenChange={(v) => {
          setOpen(v);
          if (!v) setEditId(null);
        }}
      >
        <DialogContent dir="rtl" className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editId ? "تعديل مخالفة" : "تسجيل مخالفة"}</DialogTitle>
          </DialogHeader>
          {editId ? (
            <div className="space-y-4">
              <div>
                <Label>النظام</Label>
                <Select
                  value={editForm.system}
                  onValueChange={(v) => setEditForm({ ...editForm, system: v })}
                >
                  <SelectTrigger className="mt-2">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {violationSystems.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>الدرجة</Label>
                <Select
                  value={String(editForm.degree)}
                  onValueChange={(v) => setEditForm({ ...editForm, degree: Number(v) })}
                >
                  <SelectTrigger className="mt-2">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                      <SelectItem key={d} value={String(d)}>
                        {violationDegreeLabels[d]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>وصف السلوك</Label>
                <Select
                  value={editManual.trim() ? "" : editForm.category}
                  onValueChange={(v) => {
                    const t = violationTypes.find((x) => x.name === v);
                    setEditManual("");
                    setEditForm({
                      ...editForm,
                      category: v,
                      severity: t?.severity ?? editForm.severity,
                      deduction: t?.deduction_points ?? editForm.deduction,
                    });
                  }}
                >
                  <SelectTrigger className="mt-2">
                    <SelectValue placeholder="اختر وصف السلوك" />
                  </SelectTrigger>
                  <SelectContent>
                    {violationTypes
                      .filter(
                        (t) =>
                          (t.violation_degree ?? 1) === editForm.degree &&
                          (t.violation_system ?? "داخل المدرسة") === editForm.system,
                      )
                      .map((t) => (
                        <SelectItem key={t.id} value={t.name}>
                          {behaviorTypeLabel(t)}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>أو اكتب وصف السلوك يدويًا</Label>
                <Input
                  className="mt-2"
                  value={editManual}
                  onChange={(e) => setEditManual(e.target.value)}
                  placeholder="إذا لم يكن السلوك المناسب موجودًا في القائمة"
                />
                {editManual.trim() ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    سيُعتمد الوصف اليدوي: «{editManual.trim()}»
                  </p>
                ) : null}
              </div>
              <div>
                <Label>درجة الحسم</Label>
                {canRespond ? (
                  <Input
                    className="mt-2"
                    type="number"
                    min={0}
                    max={100}
                    value={editForm.deduction ?? 0}
                    onChange={(e) =>
                      setEditForm({ ...editForm, deduction: Number(e.target.value) || null })
                    }
                  />
                ) : (
                  <Input
                    className="mt-2"
                    type="number"
                    min={0}
                    max={100}
                    value={editForm.deduction ?? 0}
                    readOnly
                    disabled
                  />
                )}
                {!canRespond && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    درجة الحسم ثابتة بعد الإدخال — تُعدَّل من صلاحية المدير أو وكيل شؤون الطلاب فقط.
                  </p>
                )}
              </div>
              <div>
                <Label>مرة التكرار</Label>
                <Select
                  value={String(editForm.occurrence)}
                  onValueChange={(v) => setEditForm({ ...editForm, occurrence: Number(v) })}
                >
                  <SelectTrigger className="mt-2">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[1, 2, 3, 4].map((o) => (
                      <SelectItem key={o} value={String(o)}>
                        {occurrenceLabels[o]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>رقم الحصة (اختياري)</Label>
                <Select
                  value={editForm.periodNumber == null ? "none" : String(editForm.periodNumber)}
                  onValueChange={(v) =>
                    setEditForm({ ...editForm, periodNumber: v === "none" ? null : Number(v) })
                  }
                >
                  <SelectTrigger className="mt-2">
                    <SelectValue placeholder="اختر الحصة" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">بدون تحديد</SelectItem>
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((p) => (
                      <SelectItem key={p} value={String(p)}>
                        الحصة {p}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>الحالة</Label>
                <Select
                  value={editForm.status}
                  onValueChange={(v) => setEditForm({ ...editForm, status: v })}
                >
                  <SelectTrigger className="mt-2">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="open">مفتوحة</SelectItem>
                    <SelectItem value="resolved">تمت المعالجة</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>ملاحظات</Label>
                <Textarea
                  className="mt-2"
                  value={editForm.description}
                  onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                />
              </div>
              <div>
                <Label>سبب التعديل (اختياري)</Label>
                <Textarea
                  className="mt-2"
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="مثال: تصحيح وصف السلوك"
                />
              </div>
              <Button className="w-full" onClick={saveEdit}>
                حفظ
              </Button>
            </div>
          ) : (
            <ViolationComposer
              userId={userId}
              teachers={sourceTeachers}
              students={students.data ?? []}
              types={violationTypes}
              onSaved={() => {
                invalidate();
                setOpen(false);
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      {bulkOpen && (
        <ViolationBulkDialog
          userId={userId}
          teachers={sourceTeachers}
          students={students.data ?? []}
          types={violationTypes}
          onSaved={() => {
            invalidate();
          }}
          close={() => setBulkOpen(false)}
        />
      )}
    </Module>
  );
}

/** اختيار المعلم مصدر المخالفة عند إدخالها من الإدارة */
function SourceTeacherSelect({
  teachers,
  value,
  onChange,
}: {
  teachers: { id: string; full_name: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
      <Label>المعلم مصدر المخالفة</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="mt-2">
          <SelectValue placeholder="أنا (المُدخل الحالي)" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="">أنا (المُدخل الحالي)</SelectItem>
          {teachers.map((t) => (
            <SelectItem key={t.id} value={t.id}>
              {t.full_name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="mt-1 text-xs text-muted-foreground">
        تُسجَّل المخالفة باسم المعلم المختار ليظهر كمصدر أساسي لها في السجلات والتنبيهات.
      </p>
    </div>
  );
}

/** رصد جماعي: نفس المخالفة لعدة طلاب دفعة واحدة، مع حالة حفظ لكل طالب وإعادة محاولة */
function ViolationBulkDialog({
  userId: accountId,
  teachers = [],
  students,
  types,
  onSaved,
  close,
}: {
  userId: string | undefined;
  teachers?: { id: string; full_name: string }[];
  students: Awaited<ReturnType<typeof getStudentList>>;
  types: Awaited<ReturnType<typeof getBehaviorTypes>>;
  onSaved: () => void;
  close: () => void;
}) {
  const [sourceTeacher, setSourceTeacher] = useState("");
  const userId = sourceTeacher || accountId;
  const [gradeId, setGradeId] = useState("");
  const [classId, setClassId] = useState("");
  const [nameSearch, setNameSearch] = useState("");
  const [system, setSystem] = useState<string>(violationSystems[0]);
  const [degree, setDegree] = useState(1);
  const [category, setCategory] = useState("");
  const [manualCategory, setManualCategory] = useState("");
  const [occurrence, setOccurrence] = useState(1);
  const [periodNumber, setPeriodNumber] = useState<number | null>(null);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  type SaveState = { state: "saving" | "saved" | "failed"; message?: string | undefined };
  const [saveStatus, setSaveStatus] = useState<Map<string, SaveState>>(new Map());

  const priorRecords = useQuery({ queryKey: ["violation-records"], queryFn: getViolationRecords });
  const options = types.filter(
    (t) =>
      (t.violation_degree ?? 1) === degree && (t.violation_system ?? "داخل المدرسة") === system,
  );
  const requiredActions = degree === 1 ? 3 : degree === 2 ? 2 : 0;

  const gradeOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of students) {
      if (s.classes?.grade_id && s.classes.grades?.name && !map.has(s.classes.grade_id))
        map.set(s.classes.grade_id, s.classes.grades.name);
    }
    return sortGradeNames(
      Array.from(map.entries()).map(([id, name]) => ({ id, name })),
      (g) => g.name,
    );
  }, [students]);
  const classOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of students) {
      if (
        s.class_id &&
        s.classes?.name &&
        (!gradeId || s.classes?.grade_id === gradeId) &&
        !map.has(s.class_id)
      )
        map.set(s.class_id, s.classes.name);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [students, gradeId]);
  const filteredStudents = useMemo(() => {
    let list = students;
    if (gradeId) list = list.filter((s) => s.classes?.grade_id === gradeId);
    if (classId) list = list.filter((s) => s.class_id === classId);
    const q = nameSearch.trim();
    if (q) list = list.filter((s) => s.full_name.includes(q) || s.student_number.includes(q));
    return list;
  }, [students, gradeId, classId, nameSearch]);

  // قواعد لكل طالب: إجراء واحد في اليوم، واستكمال إجراءات الدرجة قبل التحويل
  const hasSameDay = (sid: string) =>
    (priorRecords.data ?? []).some(
      (r) =>
        r.student_id === sid &&
        !r.is_cancelled &&
        r.reported_by === userId &&
        r.category === (degree === 1 && manualCategory.trim() ? manualCategory.trim() : category) &&
        new Date(r.occurred_at).toISOString().slice(0, 10) === date,
    );
  const actionNumberOf = (sid: string) =>
    (priorRecords.data ?? []).filter(
      (r) =>
        r.student_id === sid &&
        !r.is_cancelled &&
        (r.violation_degree ?? 1) === degree &&
        r.reported_by === userId,
    ).length + 1;
  const canSend = (sid: string) => requiredActions === 0 || actionNumberOf(sid) >= requiredActions;

  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const eligible = filteredStudents.filter(
    (s) => !hasSameDay(s.id) && saveStatus.get(s.id)?.state !== "saved",
  );
  const holidayMap = useHolidayMap();
  const holidayBlock = holidayBlockMessage(holidayMap, date);

  async function save(sendToVice: boolean, ids?: string[]) {
    const targets = ids ?? selected;
    const finalCategory = degree === 1 && manualCategory.trim() ? manualCategory.trim() : category;
    if (!finalCategory) {
      toast.error("اختر وصف السلوك أو اكتبه يدويًا");
      return;
    }
    if (!userId) return;
    if (holidayBlock) {
      toast.error(holidayBlock);
      return;
    }
    if (!targets.length) {
      toast.error("حدد الطلاب أولًا");
      return;
    }
    const chosen = manualCategory.trim() ? undefined : options.find((t) => t.name === category);
    setBusy(true);
    setSaveStatus((prev) => {
      const next = new Map(prev);
      for (const id of targets) next.set(id, { state: "saving" });
      return next;
    });
    let done = 0;
    const failedIds: string[] = [];
    const failures: string[] = [];
    for (const sid of targets) {
      if (hasSameDay(sid)) {
        const message = "سُجّلت له هذه المخالفة نفسها في هذا التاريخ";
        failedIds.push(sid);
        failures.push(message);
        setSaveStatus((prev) => new Map(prev).set(sid, { state: "failed", message }));
        continue;
      }
      // من لم تكتمل إجراءاته تُحفظ مخالفته لدى المعلم حتى وإن طُلب الإرسال
      const sendThis = sendToVice && canSend(sid);
      try {
        await addViolation({
          studentId: sid,
          category: finalCategory,
          description: notes || finalCategory,
          severity: (chosen?.severity ?? "medium") as Severity,
          userId,
          sentToVice: sendThis,
          degree,
          ...(chosen
            ? {
                behaviorTypeId: chosen.id,
                guideCategory: chosen.guide_category,
                deduction: chosen.deduction_points ?? null,
              }
            : {}),
          system,
          occurrence,
          periodNumber,
          occurredAt: new Date(`${date}T08:00:00`).toISOString(),
        });
        done += 1;
        setSaveStatus((prev) =>
          new Map(prev).set(sid, {
            state: "saved",
            message:
              sendToVice && !sendThis ? "حُفظت لدى المعلم — لم تكتمل إجراءات التحويل" : undefined,
          }),
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : "تعذر الحفظ";
        failedIds.push(sid);
        failures.push(message);
        setSaveStatus((prev) => new Map(prev).set(sid, { state: "failed", message }));
      }
    }
    setBusy(false);
    setSelected(failedIds);
    if (done) {
      notifySuccess(
        sendToVice ? "تم رصد المخالفات وإرسال المستوفية للوكيل" : "تم حفظ المخالفات لديك",
        [
          { label: "عدد المخالفات", value: done },
          { label: "التاريخ", value: date },
          { label: "تعذر حفظه", value: failures.length || null },
        ],
      );
      onSaved();
    }
    if (failedIds.length)
      notifyError(
        `تعذر حفظ ${failedIds.length} سجل — بقيت محددة لإعادة المحاولة`,
        failures[0],
        () => {
          void save(sendToVice, failedIds);
        },
      );
  }

  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!busy && !v) close();
      }}
    >
      <DialogContent dir="rtl" className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>رصد جماعي — نفس المخالفة لعدة طلاب</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {teachers.length > 0 && (
            <SourceTeacherSelect
              teachers={teachers}
              value={sourceTeacher}
              onChange={setSourceTeacher}
            />
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>النظام</Label>
              <Select
                value={system}
                onValueChange={(v) => {
                  setSystem(v);
                  setCategory("");
                  setManualCategory("");
                }}
              >
                <SelectTrigger className="mt-2">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {violationSystems.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>الدرجة</Label>
              <Select
                value={String(degree)}
                onValueChange={(v) => {
                  setDegree(Number(v));
                  setCategory("");
                  setManualCategory("");
                }}
              >
                <SelectTrigger className="mt-2">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                    <SelectItem key={d} value={String(d)}>
                      {violationDegreeLabels[d]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label>وصف السلوك</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger className="mt-2">
                  <SelectValue
                    placeholder={options.length ? "اختر وصف السلوك" : "لا توجد بنود لهذه الدرجة"}
                  />
                </SelectTrigger>
                <SelectContent>
                  {options.map((t) => (
                    <SelectItem key={t.id} value={t.name}>
                      {behaviorTypeLabel(t)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {degree === 1 && (
              <div className="sm:col-span-2">
                <Label>أو اكتب وصف السلوك يدويًا</Label>
                <Input
                  className="mt-2"
                  value={manualCategory}
                  onChange={(e) => setManualCategory(e.target.value)}
                  placeholder="اكتب وصف السلوك للدرجة الأولى"
                />
              </div>
            )}
            <div>
              <Label>مرة التكرار</Label>
              <Select value={String(occurrence)} onValueChange={(v) => setOccurrence(Number(v))}>
                <SelectTrigger className="mt-2">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[1, 2, 3, 4].map((o) => (
                    <SelectItem key={o} value={String(o)}>
                      {occurrenceLabels[o]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>رقم الحصة (اختياري)</Label>
              <Select
                value={periodNumber == null ? "none" : String(periodNumber)}
                onValueChange={(v) => setPeriodNumber(v === "none" ? null : Number(v))}
              >
                <SelectTrigger className="mt-2">
                  <SelectValue placeholder="اختر الحصة" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">بدون تحديد</SelectItem>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((p) => (
                    <SelectItem key={p} value={String(p)}>
                      الحصة {p}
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
              {holidayBlock && (
                <p className="mt-1 rounded-md border border-destructive/40 bg-destructive/10 px-2 py-1 text-xs font-semibold text-destructive">
                  {holidayBlock}
                </p>
              )}
            </div>
            <div className="sm:col-span-2">
              <Label>ملاحظات (تُطبق على جميع المحددين)</Label>
              <Textarea className="mt-2" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </div>

          {requiredActions > 0 && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-3 text-xs">
              {violationDegreeLabels[degree]} تتطلب {requiredActions} إجراءات من المعلم قبل التحويل
              لوكيل شؤون الطلاب. من لم تكتمل إجراءاته من الطلاب المحددين تُحفظ مخالفته لديك تلقائيًا
              حتى وإن اخترت الإرسال.
            </div>
          )}

          <div className="grid gap-3 rounded-lg border p-3 sm:grid-cols-3">
            <div>
              <Label>الصف</Label>
              <Select
                value={gradeId}
                onValueChange={(v) => {
                  setGradeId(v);
                  setClassId("");
                }}
              >
                <SelectTrigger className="mt-2">
                  <SelectValue placeholder="كل الصفوف" />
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
              <Select value={classId} onValueChange={setClassId}>
                <SelectTrigger className="mt-2">
                  <SelectValue placeholder="كل الفصول" />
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
              <Label>بحث</Label>
              <Input
                className="mt-2"
                value={nameSearch}
                onChange={(e) => setNameSearch(e.target.value)}
                placeholder="اسم الطالب أو رقمه"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSelected(eligible.map((s) => s.id))}
            >
              تحديد الكل
            </Button>
            <Button variant="outline" size="sm" onClick={() => setSelected([])}>
              إلغاء التحديد
            </Button>
            <Badge variant="secondary">المحددون: {selected.length}</Badge>
          </div>
          <div className="grid max-h-72 gap-2 overflow-y-auto pe-1 sm:grid-cols-2">
            {filteredStudents.map((s) => {
              const sameDay = hasSameDay(s.id);
              const save = saveStatus.get(s.id);
              return (
                <label
                  key={s.id}
                  className={`flex items-start gap-2 rounded-lg border p-2.5 text-sm ${sameDay ? "cursor-not-allowed border-amber-300 bg-amber-50 dark:bg-amber-950/20" : save?.state === "saved" ? "cursor-default border-emerald-400 bg-emerald-50 dark:bg-emerald-950/20" : save?.state === "failed" ? "cursor-pointer border-destructive bg-destructive/5" : `cursor-pointer ${selected.includes(s.id) ? "border-primary bg-primary/5" : ""}`}`}
                >
                  <input
                    type="checkbox"
                    className="mt-1 size-4"
                    disabled={sameDay || save?.state === "saved"}
                    checked={selected.includes(s.id)}
                    onChange={() => toggle(s.id)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{s.full_name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {s.student_number}
                      {s.classes?.name ? ` — ${s.classes.name}` : ""}
                    </span>
                    {sameDay && (
                      <span className="mt-1 block text-xs text-amber-700 dark:text-amber-400">
                        سُجّلت له هذه المخالفة نفسها في هذا التاريخ
                      </span>
                    )}
                    {save?.state === "failed" && save.message && (
                      <span className="mt-1 block text-xs text-destructive">{save.message}</span>
                    )}
                    {save?.state === "saved" && save.message && (
                      <span className="mt-1 block text-xs text-amber-700 dark:text-amber-400">
                        {save.message}
                      </span>
                    )}
                  </span>
                  {save?.state === "saving" && (
                    <Badge variant="secondary" className="shrink-0">
                      جارٍ الحفظ...
                    </Badge>
                  )}
                  {save?.state === "saved" && (
                    <Badge className="shrink-0 border-emerald-500 bg-emerald-600 text-white">
                      تم الحفظ
                    </Badge>
                  )}
                  {save?.state === "failed" && (
                    <Badge variant="destructive" className="shrink-0">
                      تعذر الحفظ
                    </Badge>
                  )}
                </label>
              );
            })}
            {!filteredStudents.length && (
              <p className="col-span-full p-4 text-center text-sm text-muted-foreground">
                لا يوجد طلاب مطابقون
              </p>
            )}
          </div>

          {(() => {
            const failedIds = [...saveStatus.entries()]
              .filter(([, v]) => v.state === "failed")
              .map(([k]) => k);
            return (
              failedIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3">
                  <Badge variant="destructive">تعذر حفظ {failedIds.length} سجل</Badge>
                  <p className="text-xs text-muted-foreground">بقيت محددة دون فقدان البيانات.</p>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={busy}
                    onClick={() => void save(false, failedIds)}
                  >
                    {busy ? "جارٍ إعادة المحاولة..." : `إعادة محاولة الحفظ (${failedIds.length})`}
                  </Button>
                </div>
              )
            );
          })()}

          <div className="grid gap-2 sm:grid-cols-2">
            <Button
              variant="outline"
              className="w-full"
              onClick={() => save(false)}
              disabled={busy || selected.length === 0 || Boolean(holidayBlock)}
            >
              {busy ? "جارٍ الحفظ..." : `حفظ لدى المعلم فقط (${selected.length})`}
            </Button>
            <Button
              className="w-full"
              onClick={() => save(true)}
              disabled={busy || selected.length === 0 || Boolean(holidayBlock)}
            >
              {busy ? "جارٍ الإرسال..." : `إضافة وإرسال للوكيل (${selected.length})`}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            تُطبَّق القواعد نفسها على كل طالب: إجراء واحد في اليوم، واستكمال إجراءات الدرجة قبل
            إرساله للوكيل — ومن لم يستوفِ يُحفظ لديك تلقائيًا.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ViolationComposer({
  userId: accountId,
  teachers = [],
  students,
  types,
  onSaved,
}: {
  userId: string | undefined;
  teachers?: { id: string; full_name: string }[];
  students: Awaited<ReturnType<typeof getStudentList>>;
  types: Awaited<ReturnType<typeof getBehaviorTypes>>;
  onSaved: () => void;
}) {
  const [sourceTeacher, setSourceTeacher] = useState("");
  const userId = sourceTeacher || accountId;
  const [gradeId, setGradeId] = useState("");
  const [classId, setClassId] = useState("");
  const [nameSearch, setNameSearch] = useState("");
  const [studentId, setStudentId] = useState("");
  const [system, setSystem] = useState<string>(violationSystems[0]);
  const [degree, setDegree] = useState(1);
  const [category, setCategory] = useState("");
  const [manualCategory, setManualCategory] = useState("");
  const [deduction, setDeduction] = useState<number | null>(null);
  const [occurrence, setOccurrence] = useState(1);
  const [periodNumber, setPeriodNumber] = useState<number | null>(null);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [pending, setPending] = useState<PendingViolation[]>([]);
  const [busy, setBusy] = useState(false);

  const options = types.filter(
    (t) =>
      (t.violation_degree ?? 1) === degree && (t.violation_system ?? "داخل المدرسة") === system,
  );

  // قاعدة الإجراءات: الدرجة الأولى تتطلب ثلاثة إجراءات من المعلم، والثانية إجراءين، قبل التحويل لوكيل شؤون الطلاب
  const priorRecords = useQuery({ queryKey: ["violation-records"], queryFn: getViolationRecords });
  const requiredActions = degree === 1 ? 3 : degree === 2 ? 2 : 0;
  const priorCount = useMemo(
    () =>
      (priorRecords.data ?? []).filter(
        (r) =>
          r.student_id === studentId &&
          !r.is_cancelled &&
          (r.violation_degree ?? 1) === degree &&
          r.reported_by === userId,
      ).length,
    [priorRecords.data, studentId, degree, userId],
  );
  const actionNumber = priorCount + 1;
  const canSendToVice = requiredActions === 0 || actionNumber >= requiredActions;
  // لا يُقبل أكثر من إجراء واحد لنفس الطالب في اليوم الواحد من المعلم نفسه
  const hasSameDayAction = useMemo(
    () =>
      (priorRecords.data ?? []).some(
        (r) =>
          r.student_id === studentId &&
          !r.is_cancelled &&
          r.reported_by === userId &&
          r.category ===
            (degree === 1 && manualCategory.trim() ? manualCategory.trim() : category) &&
          new Date(r.occurred_at).toISOString().slice(0, 10) === date,
      ),
    [priorRecords.data, studentId, userId, date, degree, manualCategory, category],
  );

  const gradeOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of students) {
      if (s.classes?.grade_id && s.classes.grades?.name && !map.has(s.classes.grade_id))
        map.set(s.classes.grade_id, s.classes.grades.name);
    }
    return sortGradeNames(
      Array.from(map.entries()).map(([id, name]) => ({ id, name })),
      (g) => g.name,
    );
  }, [students]);

  const classOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of students) {
      if (
        s.class_id &&
        s.classes?.name &&
        (!gradeId || s.classes?.grade_id === gradeId) &&
        !map.has(s.class_id)
      )
        map.set(s.class_id, s.classes.name);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [students, gradeId]);

  const filteredStudents = useMemo(() => {
    let list = students;
    if (gradeId) list = list.filter((s) => s.classes?.grade_id === gradeId);
    if (classId) list = list.filter((s) => s.class_id === classId);
    const q = nameSearch.trim();
    if (q) list = list.filter((s) => s.full_name.includes(q) || s.student_number.includes(q));
    return list;
  }, [students, gradeId, classId, nameSearch]);

  function buildCurrent(): PendingViolation | null {
    const finalCategory = degree === 1 && manualCategory.trim() ? manualCategory.trim() : category;
    if (!studentId || !finalCategory) return null;
    const t = manualCategory.trim() ? undefined : options.find((x) => x.name === category);
    return {
      key: `${Date.now()}-${pending.length}`,
      studentId,
      studentName: students.find((s) => s.id === studentId)?.full_name ?? "طالب",
      system,
      degree,
      category: finalCategory,
      behaviorTypeId: t?.id,
      guideCategory: t?.guide_category ?? null,
      severity: (t?.severity ?? "medium") as Severity,
      deduction,
      occurrence,
      periodNumber,
      occurredAt: date,
      notes,
    };
  }

  const holidayMap = useHolidayMap();
  const holidayBlock = holidayBlockMessage(holidayMap, date);

  async function save(sendToVice: boolean) {
    if (!userId) return;
    if (holidayBlock) {
      toast.error(holidayBlock);
      return;
    }
    const current = buildCurrent();
    const list = current ? [current] : [];
    if (!list.length) {
      toast.error(!studentId ? "اختر الطالب" : "اختر وصف السلوك");
      return;
    }
    if (hasSameDayAction) {
      toast.error("سُجّلت هذه المخالفة نفسها لهذا الطالب منك في هذا اليوم.");
      return;
    }
    if (sendToVice && !canSendToVice) {
      toast.error(
        `لا يمكن التحويل قبل استكمال الإجراءات: ${violationDegreeLabels[degree]} تتطلب ${requiredActions} إجراءات من المعلم، وهذا الإجراء رقم ${actionNumber}.`,
      );
      return;
    }

    setBusy(true);
    try {
      await addViolations(
        list.map((p) => ({
          studentId: p.studentId,
          category: p.category,
          description: p.notes || p.category,
          severity: p.severity,
          userId,
          behaviorTypeId: p.behaviorTypeId,
          degree: p.degree,
          guideCategory: p.guideCategory,
          deduction: p.deduction,
          system: p.system,
          occurrence: p.occurrence,
          periodNumber: p.periodNumber,
          occurredAt: new Date(`${p.occurredAt}T08:00:00`).toISOString(),
          sentToVice: sendToVice,
        })),
      );
      notifySuccess(
        sendToVice
          ? "تم تسجيل المخالفة وإرسالها لوكيل شؤون الطلاب"
          : "تم حفظ المخالفة لديك دون إرسالها للوكيل",
        [
          { label: "عدد المخالفات", value: list.length },
          { label: "التاريخ", value: list[0]?.occurredAt },
        ],
      );
      onSaved();
    } catch (error) {
      notifyError("تعذر حفظ المخالفة", error instanceof Error ? error.message : undefined, () => {
        void save(sendToVice);
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {teachers.length > 0 && (
        <SourceTeacherSelect
          teachers={teachers}
          value={sourceTeacher}
          onChange={setSourceTeacher}
        />
      )}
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
        <Input
          className="mt-2"
          value={nameSearch}
          onChange={(e) => setNameSearch(e.target.value)}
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
      {studentId && (
        <StudentWhatsAppName
          studentId={studentId}
          studentName={students.find((s) => s.id === studentId)?.full_name ?? "طالب"}
          details={`متابعة بشأن السلوك: ${manualCategory.trim() || category || "يُحدد عند التسجيل"}\nالتاريخ: ${date}${notes ? `\n${notes}` : ""}`}
        />
      )}
      <div>
        <Label>النظام</Label>
        <Select
          value={system}
          onValueChange={(v) => {
            setSystem(v);
            setCategory("");
            setManualCategory("");
            setDeduction(null);
          }}
        >
          <SelectTrigger className="mt-2">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {violationSystems.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label>الدرجة</Label>
        <Select
          value={String(degree)}
          onValueChange={(v) => {
            setDegree(Number(v));
            setCategory("");
            setManualCategory("");
            setDeduction(null);
          }}
        >
          <SelectTrigger className="mt-2">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[1, 2, 3, 4, 5, 6, 7].map((d) => (
              <SelectItem key={d} value={String(d)}>
                {violationDegreeLabels[d]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label>وصف السلوك</Label>
        <Select
          value={category}
          onValueChange={(v) => {
            setCategory(v);
            setDeduction(options.find((t) => t.name === v)?.deduction_points ?? null);
          }}
        >
          <SelectTrigger className="mt-2">
            <SelectValue
              placeholder={options.length ? "اختر وصف السلوك" : "لا توجد بنود لهذه الدرجة"}
            />
          </SelectTrigger>
          <SelectContent>
            {options.map((t) => (
              <SelectItem key={t.id} value={t.name}>
                {behaviorTypeLabel(t)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {degree === 1 && (
        <div>
          <Label>أو اكتب وصف السلوك يدويًا</Label>
          <Input
            className="mt-2"
            value={manualCategory}
            onChange={(e) => {
              setManualCategory(e.target.value);
              if (e.target.value.trim()) setDeduction(null);
            }}
            placeholder="اكتب وصف السلوك للدرجة الأولى"
          />
        </div>
      )}
      <div>
        <Label>درجة الحسم (ثابتة)</Label>
        <Input
          className="mt-2"
          type="number"
          min={0}
          max={100}
          value={deduction ?? 0}
          readOnly
          disabled
        />
        <p className="mt-1 text-xs text-muted-foreground">
          تُحدَّد تلقائيًا حسب وصف السلوك ولا يمكن تغييرها عند الإدخال، وتُعدَّل بعد الإدخال من قبل
          المدير أو وكيل شؤون الطلاب فقط.
        </p>
      </div>
      <div>
        <Label>مرة التكرار</Label>
        <Select value={String(occurrence)} onValueChange={(v) => setOccurrence(Number(v))}>
          <SelectTrigger className="mt-2">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[1, 2, 3, 4].map((o) => (
              <SelectItem key={o} value={String(o)}>
                {occurrenceLabels[o]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label>رقم الحصة (اختياري)</Label>
        <Select
          value={periodNumber == null ? "none" : String(periodNumber)}
          onValueChange={(v) => setPeriodNumber(v === "none" ? null : Number(v))}
        >
          <SelectTrigger className="mt-2">
            <SelectValue placeholder="اختر الحصة" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">بدون تحديد</SelectItem>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((p) => (
              <SelectItem key={p} value={String(p)}>
                الحصة {p}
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
        {holidayBlock && (
          <p className="mt-1 rounded-md border border-destructive/40 bg-destructive/10 px-2 py-1 text-xs font-semibold text-destructive">
            {holidayBlock}
          </p>
        )}
      </div>
      <div>
        <Label>ملاحظات (اختياري)</Label>
        <Textarea className="mt-2" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      {requiredActions > 0 && studentId && (
        <div
          className={`rounded-xl border p-3 text-xs ${canSendToVice ? "border-primary/40 bg-primary/5" : "border-amber-500/40 bg-amber-500/5"}`}
        >
          <b>إجراءات المعلم:</b> {violationDegreeLabels[degree]} تتطلب {requiredActions} إجراءات من
          المعلم قبل التحويل لوكيل شؤون الطلاب. هذا هو <b>الإجراء رقم {actionNumber}</b> لهذا الطالب
          في هذه الدرجة.
          {canSendToVice
            ? " يمكنك الآن التحويل للوكيل."
            : " احفظه لديك، وبعد استكمال الإجراءات يُفعَّل زر التحويل."}
        </div>
      )}
      {hasSameDayAction && studentId && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive">
          سُجّلت هذه المخالفة نفسها لهذا الطالب في هذا التاريخ — يمكنك تسجيل مخالفة مختلفة أو اختيار
          تاريخ آخر.
        </div>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        <Button
          variant="outline"
          className="w-full"
          onClick={() => save(false)}
          disabled={busy || hasSameDayAction || Boolean(holidayBlock)}
        >
          {busy ? "جارٍ الحفظ..." : "حفظ لدى المعلم فقط"}
        </Button>
        <Button
          className="w-full"
          onClick={() => save(true)}
          disabled={busy || !canSendToVice || hasSameDayAction || Boolean(holidayBlock)}
        >
          {busy
            ? "جارٍ الإرسال..."
            : canSendToVice
              ? "إضافة وإرسال للوكيل"
              : `أكمل الإجراءات (${actionNumber}/${requiredActions})`}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        «حفظ لدى المعلم فقط» يحفظ المخالفة في سجلاتك دون أن تظهر لوكيل شؤون الطلاب، و«إضافة وإرسال
        للوكيل» تُظهرها في صندوق وارد الوكيل مباشرة.
      </p>
    </div>
  );
}

/** تبويب المخالفات داخل لوحة التحفيز: عدد المخالفات لكل فصل ولكل طالب */
export function ViolationCountsBoard() {
  const students = useStudents();
  const records = useQuery({ queryKey: ["violation-records"], queryFn: getViolationRecords });
  if (records.isLoading || students.isLoading) return <Loading />;
  const all = (records.data ?? []).filter((r) => !r.is_cancelled);
  const info = new Map((students.data ?? []).map((s) => [s.id, s]));
  const classMap = new Map<
    string,
    { grade: string; name: string; count: number; students: Set<string> }
  >();
  const studentMap = new Map<string, number>();
  for (const r of all) {
    studentMap.set(r.student_id, (studentMap.get(r.student_id) ?? 0) + 1);
    const cls = info.get(r.student_id)?.classes;
    const key = cls ? `${cls.grade_id}|${cls.name}` : "بدون فصل";
    const entry = classMap.get(key) ?? {
      grade: (cls?.grades as { name?: string } | null | undefined)?.name ?? "—",
      name: cls?.name ?? "بدون فصل",
      count: 0,
      students: new Set<string>(),
    };
    entry.count += 1;
    entry.students.add(r.student_id);
    classMap.set(key, entry);
  }
  const classRows = [...classMap.values()]
    .sort((a, b) => b.count - a.count || a.grade.localeCompare(b.grade, "ar"))
    .map((c) => [c.grade, c.name, c.count, c.students.size]);
  const studentRows = [...studentMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id, count], i) => {
      const s = info.get(id);
      return [
        i + 1,
        s?.full_name ?? "طالب",
        (s?.classes as { name?: string } | null | undefined)?.name ?? "—",
        count,
      ];
    });
  return (
    <div className="space-y-8">
      <section>
        <h3 className="mb-3 font-bold">المخالفات حسب الفصل ({classRows.length})</h3>
        {classRows.length === 0 ? (
          <Empty title="لا توجد مخالفات مسجلة" subtitle="ستظهر أعداد المخالفات هنا فور تسجيلها." />
        ) : (
          <DataTable
            headers={["الصف", "الفصل", "عدد المخالفات", "عدد الطلاب المخالفين"]}
            rows={classRows}
          />
        )}
      </section>
      <section>
        <h3 className="mb-3 font-bold">المخالفات حسب الطالب ({studentRows.length})</h3>
        {studentRows.length === 0 ? (
          <Empty
            title="لا توجد مخالفات مسجلة"
            subtitle="ستظهر أعداد الطلاب هنا فور تسجيل المخالفات."
          />
        ) : (
          <DataTable headers={["الترتيب", "الطالب", "الفصل", "عدد المخالفات"]} rows={studentRows} />
        )}
      </section>
    </div>
  );
}

/** صفحة وكيل شؤون الطلاب الرئيسية: ملخص المخالفات الواردة + الرد والتحويل */
export function ViceInboxView({ userId }: { userId: string | undefined }) {
  const qc = useQueryClient();
  const students = useStudents();
  const records = useQuery({ queryKey: ["violation-records"], queryFn: getViolationRecords });
  const studentName = (id: string) => students.data?.find((s) => s.id === id)?.full_name ?? "طالب";
  function invalidate() {
    qc.invalidateQueries({ queryKey: ["violation-records"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["boards"] });
  }
  if (records.isLoading) return <Loading />;
  const all = (records.data ?? []).filter(
    (r) => !r.is_cancelled && (r as { sent_to_vice?: boolean | null }).sent_to_vice !== false,
  );
  const pendingN = all.filter((r) => r.status === "open" || !r.status).length;
  const referredN = all.filter((r) => r.status === "referred").length;
  const resolvedN = all.filter((r) => r.status === "resolved").length;
  const stats: [string, number, string][] = [
    ["بانتظار الرد", pendingN, "مخالفات مسجلة من المعلمين لم يُرد عليها"],
    ["محوّلة للموجه الطلابي", referredN, "تم تحويلها لاستكمال المعالجة"],
    ["مغلقة لدى الوكيل", resolvedN, "تم الرد عليها بدون تحويل"],
    ["إجمالي المخالفات", all.length, "كل المخالفات غير الملغاة"],
  ];
  return (
    <Module
      title="صفحة وكيل شؤون الطلاب"
      subtitle="المخالفات المدخلة من المعلمين — الرد عليها ثم تحويلها للموجه الطلابي أو إغلاقها"
    >
      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(([label, value, hint]) => (
          <div key={label} className="rounded-xl border bg-card p-4 shadow-sm">
            <p className="text-xs font-semibold text-muted-foreground">{label}</p>
            <p className="mt-1 text-3xl font-black tabular-nums">{value}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>
          </div>
        ))}
      </div>
      <ViolationInbox
        records={all}
        studentName={studentName}
        userId={userId}
        onSaved={invalidate}
      />
    </Module>
  );
}

/** صندوق وارد وكيل شؤون الطلاب: الرد على المخالفة ثم تحويلها للموجه الطلابي أو إغلاقها بدون تحويل */
type ViolationRow = Awaited<ReturnType<typeof getViolationRecords>>[number];

function ViolationInbox({
  records,
  studentName,
  userId,
  onSaved,
}: {
  records: ViolationRow[];
  studentName: (id: string) => string;
  userId: string | undefined;
  onSaved: () => void;
}) {
  const staff = useQuery({ queryKey: ["staff-directory"], queryFn: getStaffDirectory });
  const counselors = (staff.data ?? []).filter((s) => s.roles.includes("counselor"));
  const staffName = (id: string | null | undefined) =>
    staff.data?.find((s) => s.id === id)?.full_name ?? "—";
  const [current, setCurrent] = useState<ViolationRow | null>(null);
  const [reply, setReply] = useState("");
  const [target, setTarget] = useState("none");
  const [busy, setBusy] = useState(false);

  const pending = records.filter((r) => r.status === "open" || !r.status);
  const handled = records.filter((r) => r.status && r.status !== "open" && r.status !== "closed");
  const closedRows = records.filter((r) => r.status === "closed");

  async function closeNow(r: ViolationRow) {
    if (!userId) return;
    setBusy(true);
    try {
      await respondToViolation({
        violationId: r.id,
        actorId: userId,
        reply: (r.resolution ?? "").trim() || "تم إغلاق المخالفة بعد الرد",
        counselorId: null,
        close: true,
      });
      notifySuccess("تم إغلاق المخالفة");
      onSaved();
    } catch (e) {
      notifyError("تعذر إغلاق المخالفة", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!current || !userId) return;
    if (!reply.trim()) {
      toast.error("اكتب الرد أو الإجراء المتخذ");
      return;
    }
    const toCounselor = target !== "none" && target !== "close";
    const closeNow = target === "close";
    setBusy(true);
    try {
      await respondToViolation({
        violationId: current.id,
        actorId: userId,
        reply: reply.trim(),
        counselorId: toCounselor ? target : null,
        close: closeNow,
      });
      notifySuccess(
        toCounselor
          ? "تم الرد وتحويل المخالفة للموجه الطلابي"
          : closeNow
            ? "تم الرد وإغلاق المخالفة مباشرة"
            : "تم حفظ الرد بدون تحويل",
      );
      setCurrent(null);
      setReply("");
      setTarget("none");
      onSaved();
    } catch (e) {
      notifyError(
        toCounselor ? "تعذر تحويل المخالفة" : "تعذر حفظ الرد",
        e instanceof Error ? e.message : undefined,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <section>
        <h3 className="mb-3 font-bold">بانتظار الرد ({pending.length})</h3>
        {pending.length === 0 ? (
          <Empty
            title="لا توجد مخالفات بانتظار الرد"
            subtitle="جميع المخالفات المسجلة تمت معالجتها."
          />
        ) : (
          <DataTable
            headers={["الطالب", "المخالفة", "الدرجة", "المعلم المدخل", "التاريخ", "إجراء الوكيل"]}
            rows={pending.map((r) => [
              <StudentWhatsAppName
                key="student"
                studentId={r.student_id}
                studentName={studentName(r.student_id)}
                details={`المخالفة: ${r.category}\nالتاريخ: ${formatDate(r.occurred_at)}\n${r.description}`}
              />,
              r.category,
              violationDegreeLabels[r.violation_degree ?? 1] ?? `الدرجة ${r.violation_degree ?? 1}`,
              staffName(r.reported_by),
              formatDate(r.occurred_at),
              <Button
                key="a"
                size="sm"
                onClick={() => {
                  setCurrent(r);
                  setReply("");
                  setTarget("none");
                }}
              >
                الرد على المخالفة
              </Button>,
            ])}
          />
        )}
      </section>
      <section>
        <h3 className="mb-3 font-bold">تمت معالجتها ({handled.length})</h3>
        {handled.length === 0 ? (
          <Empty
            title="لا توجد مخالفات معالجة بعد"
            subtitle="ستظهر هنا المخالفات بعد رد وكيل شؤون الطلاب."
          />
        ) : (
          <div className="grid gap-3">
            {handled.map((r) => (
              <div key={r.id} className="rounded-xl border bg-card p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold">
                    <StudentWhatsAppName
                      studentId={r.student_id}
                      studentName={studentName(r.student_id)}
                      details={`المخالفة: ${r.category}\nالتاريخ: ${formatDate(r.occurred_at)}\n${r.resolution ?? r.description}`}
                    />
                  </p>
                  <Badge variant={r.status === "referred" ? "default" : "secondary"}>
                    {r.status === "referred" ? "محوّلة للموجه الطلابي" : "تمت المعالجة"}
                  </Badge>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {r.category} · المعلم المدخل: {staffName(r.reported_by)} ·{" "}
                  {formatDate(r.occurred_at)}
                </p>
                <p className="mt-2 text-sm">
                  <b>رد الوكيل:</b> {r.resolution ?? "—"}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" disabled={busy} onClick={() => closeNow(r)}>
                    إغلاق المخالفة
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setCurrent(r);
                      setReply(r.resolution ?? "");
                      setTarget("close");
                    }}
                  >
                    تعديل الرد ثم الإغلاق
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      <section>
        <h3 className="mb-3 font-bold">المخالفات المغلقة ({closedRows.length})</h3>
        {closedRows.length === 0 ? (
          <Empty
            title="لا توجد مخالفات مغلقة"
            subtitle="ستظهر هنا المخالفات بعد إغلاقها من الوكيل."
          />
        ) : (
          <div className="grid gap-3">
            {closedRows.map((r) => (
              <div key={r.id} className="rounded-xl border bg-muted/30 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold">
                    <StudentWhatsAppName
                      studentId={r.student_id}
                      studentName={studentName(r.student_id)}
                      details={`المخالفة: ${r.category}\nالتاريخ: ${formatDate(r.occurred_at)}\n${r.resolution ?? r.description}`}
                    />
                  </p>
                  <Badge variant="secondary">تم الإغلاق</Badge>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {r.category} · المعلم المدخل: {staffName(r.reported_by)} ·{" "}
                  {formatDate(r.occurred_at)}
                </p>
                <p className="mt-2 text-sm">
                  <b>رد الوكيل:</b> {r.resolution ?? "—"}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      <Dialog
        open={!!current}
        onOpenChange={(v) => {
          if (!v) setCurrent(null);
        }}
      >
        <DialogContent dir="rtl" className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>الرد على المخالفة</DialogTitle>
          </DialogHeader>
          {current && (
            <div className="space-y-4">
              <div className="rounded-lg border bg-muted/40 p-3 text-sm">
                <p className="font-bold">
                  <StudentWhatsAppName
                    studentId={current.student_id}
                    studentName={studentName(current.student_id)}
                    details={`المخالفة: ${current.category}\n${current.description}`}
                  />
                </p>
                <p className="mt-1 text-muted-foreground">
                  {current.category} · {violationDegreeLabels[current.violation_degree ?? 1] ?? ""}{" "}
                  · {formatDate(current.occurred_at)}
                </p>
                {current.description && <p className="mt-2">{current.description}</p>}
              </div>
              <div>
                <Label>رد الوكيل / الإجراء المتخذ</Label>
                <Textarea
                  className="mt-2"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="اكتب الإجراء الذي تم اتخاذه"
                />
              </div>
              <div>
                <Label>التحويل</Label>
                <Select value={target} onValueChange={setTarget}>
                  <SelectTrigger className="mt-2">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="close">بدون تحويل — رد وإغلاق مباشرة</SelectItem>
                    <SelectItem value="none">بدون تحويل (تسجيل معالجة لدى الوكيل)</SelectItem>
                    {counselors.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        تحويل إلى الموجه: {c.full_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button className="w-full" onClick={save} disabled={busy}>
                {busy
                  ? "جارٍ الحفظ..."
                  : target === "close"
                    ? "حفظ الرد وإغلاق المخالفة"
                    : target === "none"
                      ? "حفظ الرد بدون تحويل"
                      : "حفظ وتحويل للموجه الطلابي"}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

const emptyType = (kind: "positive" | "violation") => ({
  name: "",
  points: kind === "positive" ? 5 : 0,
  severity: "low" as Severity,
  degree: 1,
  guideCategory: "مخالفات طلاب المرحلة الابتدائية",
  hasDeduction: false,
  deduction: 1,
  system: "داخل المدرسة",
});

export function TypesManager({
  kind,
  schoolId,
  canManage = true,
}: {
  kind: "positive" | "violation";
  schoolId: string | undefined;
  canManage?: boolean;
}) {
  const qc = useQueryClient();
  const types = useQuery({ queryKey: ["behavior-types"], queryFn: getBehaviorTypes });
  const [form, setForm] = useState<{
    id?: string;
    name: string;
    points: number;
    severity: Severity;
    degree: number;
    guideCategory: string;
    hasDeduction: boolean;
    deduction: number;
    system: string;
  }>(emptyType(kind));
  const items = (types.data ?? []).filter((t) => t.kind === kind);
  const formRef = useRef<HTMLDivElement>(null);

  async function save() {
    if (!schoolId || !form.name.trim()) {
      toast.error(kind === "positive" ? "أدخل اسم السلوك الإيجابي" : "أدخل اسم المخالفة");
      return;
    }
    try {
      await saveBehaviorType({
        ...(form.id ? { id: form.id } : {}),
        schoolId,
        kind,
        name: form.name,
        points: form.points,
        severity: form.severity,
        degree: kind === "violation" ? form.degree : null,
        guideCategory: kind === "violation" ? form.guideCategory : null,
        system: kind === "violation" ? form.system : null,
        deduction: kind === "violation" && form.hasDeduction ? form.deduction : null,
      });
      notifySuccess("تم الحفظ");
      setForm(emptyType(kind));
      qc.invalidateQueries({ queryKey: ["behavior-types"] });
    } catch {
      toast.error(
        kind === "positive"
          ? "تعذر الحفظ، تأكد من صلاحيتك"
          : "تعذر الحفظ، الصلاحية للقيادة المدرسية",
      );
    }
  }
  async function remove(id: string, name: string) {
    if (
      !(await confirmAction({
        title: kind === "positive" ? "حذف السلوك الإيجابي" : "حذف المخالفة",
        description: `سيتم حذف «${name}» من القائمة. السجلات المسجلة سابقًا تبقى كما هي.`,
        confirmLabel: "حذف",
        cancelLabel: "إلغاء",
        destructive: true,
      }))
    )
      return;
    try {
      await deleteBehaviorType(id);
      notifySuccess("تم الحذف");
      qc.invalidateQueries({ queryKey: ["behavior-types"] });
    } catch {
      toast.error("تعذر الحذف");
    }
  }
  const edit = (t: (typeof items)[number]) => {
    setForm({
      id: t.id,
      name: t.name,
      points: t.points,
      severity: t.severity,
      degree: t.violation_degree ?? 1,
      guideCategory: t.guide_category ?? "مخالفات طلاب المرحلة الابتدائية",
      hasDeduction: t.deduction_points != null,
      deduction: t.deduction_points ?? 1,
      system: t.violation_system ?? "داخل المدرسة",
    });
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
  };

  const rows = items.map((t) =>
    kind === "positive"
      ? [
          t.name,
          <Badge key="p">+{t.points}</Badge>,
          t.is_active ? "نشط" : "متوقف",
          canManage ? actions(t) : "—",
        ]
      : [
          t.violation_system ?? "داخل المدرسة",
          violationDegreeLabels[t.violation_degree ?? 1] ?? "—",
          t.name,
          t.deduction_points != null ? `حسم ${t.deduction_points} درجة` : "بدون حسم",
          canManage ? actions(t) : "—",
        ],
  );

  function actions(t: (typeof items)[number]) {
    return (
      <div key="a" className="flex gap-1">
        <Button size="icon" variant="ghost" aria-label="تعديل" onClick={() => edit(t)}>
          <Pencil className="size-4" />
        </Button>
        <Button size="icon" variant="ghost" aria-label="حذف" onClick={() => remove(t.id, t.name)}>
          <Trash2 className="size-4 text-destructive" />
        </Button>
      </div>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
      <DataTable
        headers={
          kind === "positive"
            ? ["السلوك الإيجابي", "النقاط", "الحالة", "إجراءات"]
            : ["النظام", "الدرجة", "وصف السلوك", "درجة الحسم", "إجراءات"]
        }
        rows={rows}
      />
      {canManage && (
        <div ref={formRef} className="space-y-4 rounded-lg border p-5">
          <h3 className="font-bold">
            {form.id ? "تعديل البند" : kind === "positive" ? "إضافة سلوك إيجابي" : "إضافة مخالفة"}
          </h3>
          {kind === "positive" ? (
            <>
              <div>
                <Label>السلوك الإيجابي</Label>
                <Input
                  className="mt-2"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div>
                <Label>النقاط (الحد الأقصى 5)</Label>
                <Input
                  className="mt-2"
                  type="number"
                  min={1}
                  max={5}
                  value={form.points}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      points: Math.min(5, Math.max(1, Number(e.target.value) || 1)),
                    })
                  }
                />
              </div>
            </>
          ) : (
            <>
              <div>
                <Label>النظام</Label>
                <Select value={form.system} onValueChange={(v) => setForm({ ...form, system: v })}>
                  <SelectTrigger className="mt-2">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {violationSystems.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>الدرجة</Label>
                <Select
                  value={String(form.degree)}
                  onValueChange={(v) =>
                    setForm({
                      ...form,
                      degree: Number(v),
                      guideCategory:
                        Number(v) >= 6
                          ? "مخالفات تجاه الهيئة التعليمية والإدارية"
                          : form.guideCategory,
                    })
                  }
                >
                  <SelectTrigger className="mt-2">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[1, 2, 3, 4, 5, 6, 7].map((degree) => (
                      <SelectItem key={degree} value={String(degree)}>
                        {violationDegreeLabels[degree]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>وصف السلوك</Label>
                <Input
                  className="mt-2"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="flex items-center justify-between rounded-md border p-3">
                <Label htmlFor="has-deduction">هل عليها حسم درجات؟</Label>
                <input
                  id="has-deduction"
                  type="checkbox"
                  className="size-4"
                  checked={form.hasDeduction}
                  onChange={(e) => setForm({ ...form, hasDeduction: e.target.checked })}
                />
              </div>
              {form.hasDeduction && (
                <div>
                  <Label>درجة الحسم</Label>
                  <Input
                    className="mt-2"
                    type="number"
                    min={1}
                    max={100}
                    value={form.deduction}
                    onChange={(e) => setForm({ ...form, deduction: Number(e.target.value) })}
                  />
                </div>
              )}
              <div>
                <Label>فئة الدليل</Label>
                <Select
                  value={form.guideCategory}
                  onValueChange={(v) => setForm({ ...form, guideCategory: v })}
                >
                  <SelectTrigger className="mt-2">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="مخالفات طلاب المرحلة الابتدائية">
                      مخالفات طلاب المرحلة الابتدائية
                    </SelectItem>
                    <SelectItem value="مخالفات طلاب المرحلة المتوسطة">
                      مخالفات طلاب المرحلة المتوسطة
                    </SelectItem>
                    <SelectItem value="مخالفات طلاب المرحلة الثانوية">
                      مخالفات طلاب المرحلة الثانوية
                    </SelectItem>
                    <SelectItem value="مخالفات تجاه الهيئة التعليمية والإدارية">
                      تجاه الهيئة التعليمية والإدارية
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>درجة الخطورة</Label>
                <Select
                  value={form.severity}
                  onValueChange={(v) => setForm({ ...form, severity: v as Severity })}
                >
                  <SelectTrigger className="mt-2">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(severityLabels).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </>
          )}
          <div className="flex gap-2">
            <Button onClick={save}>حفظ</Button>
            {form.id && (
              <Button variant="outline" onClick={() => setForm(emptyType(kind))}>
                إلغاء
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function BoardsView({ canSeeViolations }: { canSeeViolations: boolean }) {
  const boards = useQuery({ queryKey: ["boards"], queryFn: getBoardsData });
  if (boards.isLoading) return <Loading />;
  const data = boards.data;
  if (!data)
    return <Empty title="لا توجد بيانات" subtitle="ستظهر اللوحات بعد تسجيل الحضور والسلوك." />;
  const className = (id: string | null) => data.classes.find((c) => c.id === id)?.name ?? "—";

  const discipline = data.students
    .map((s) => {
      const records = logicalAbsenceDays(data.attendance.filter((a) => a.student_id === s.id));
      const late = data.lateness.filter((l) => l.student_id === s.id).length;
      const rate = Math.max(0, 100 - records.length * 5 - late * 2);
      return {
        id: s.id,
        name: s.full_name,
        class_id: s.class_id,
        rate,
        late,
        total: records.length,
      };
    })
    .sort((a, b) => b.rate - a.rate || a.total - b.total || a.late - b.late)
    .slice(0, 10);

  const positives = data.students
    .map((s) => ({
      id: s.id,
      name: s.full_name,
      class_id: s.class_id,
      points: data.positives
        .filter((p) => p.student_id === s.id)
        .reduce((sum, p) => sum + p.points, 0),
    }))
    .filter((s) => s.points > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, 10);

  const offenders = data.students
    .map((s) => {
      const items = data.violations.filter((v) => v.student_id === s.id);
      const worst = items.some((v) => v.severity === "critical")
        ? "critical"
        : items.some((v) => v.severity === "high")
          ? "high"
          : items.some((v) => v.severity === "medium")
            ? "medium"
            : "low";
      return {
        id: s.id,
        name: s.full_name,
        class_id: s.class_id,
        count: items.length,
        worst: worst as Severity,
      };
    })
    .filter((s) => s.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  return (
    <Module title="لوحات الشرف والمتابعة" subtitle="الأكثر انضباطًا وتميزًا سلوكيًا في المدرسة">
      <div className="grid gap-5 xl:grid-cols-2">
        <Board title="المتميزون في الانضباط" icon={Medal} subtitle="حسب نسبة الحضور وقلة التأخر">
          <DataTable
            headers={["#", "الطالب", "الفصل", "نسبة الحضور", "مرات التأخر"]}
            rows={discipline.map((s, i) => [
              i + 1,
              <StudentWhatsAppName key="student" studentId={s.id} studentName={s.name} />,
              className(s.class_id),
              `${s.rate}%`,
              s.late,
            ])}
          />
        </Board>
        <Board title="المتميزون في السلوك الإيجابي" icon={Award} subtitle="حسب مجموع النقاط">
          <DataTable
            headers={["#", "الطالب", "الفصل", "النقاط"]}
            rows={positives.map((s, i) => [
              i + 1,
              <StudentWhatsAppName key="student" studentId={s.id} studentName={s.name} />,
              className(s.class_id),
              <Badge key="p">+{s.points}</Badge>,
            ])}
          />
        </Board>
        {canSeeViolations && (
          <Board title="الطلاب المخالفون" icon={ShieldAlert} subtitle="للإدارة والمرشد الطلابي فقط">
            <DataTable
              headers={["#", "الطالب", "الفصل", "عدد المخالفات", "أعلى خطورة"]}
              rows={offenders.map((s, i) => [
                i + 1,
                <StudentWhatsAppName key="student" studentId={s.id} studentName={s.name} />,
                className(s.class_id),
                s.count,
                <Badge key="s" variant="destructive">
                  {severityLabels[s.worst]}
                </Badge>,
              ])}
            />
          </Board>
        )}
      </div>
    </Module>
  );
}

function Board({
  title,
  subtitle,
  icon: Icon,
  children,
}: {
  title: string;
  subtitle: string;
  icon: typeof Medal;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border bg-card p-5">
      <div className="mb-4 flex items-center gap-3">
        <div className="rounded-md bg-secondary p-3 text-primary">
          <Icon className="size-5" />
        </div>
        <div>
          <h3 className="font-bold">{title}</h3>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

export const behaviorIcons = { positive: Sparkles, violation: AlertTriangle };

export function BehaviorRulesView({ canManage }: { canManage: boolean }) {
  const qc = useQueryClient();
  const types = useQuery({ queryKey: ["behavior-types"], queryFn: getBehaviorTypes });
  const context = useQuery({ queryKey: ["school-context"], queryFn: getSchoolContext });
  const [category, setCategory] = useState("all");
  const [degree, setDegree] = useState("all");

  const violations = (types.data ?? []).filter((t) => t.kind === "violation");
  const categories = [...new Set(violations.map((t) => t.guide_category ?? "غير مصنفة"))];
  const filtered = violations.filter(
    (t) =>
      (category === "all" || (t.guide_category ?? "غير مصنفة") === category) &&
      (degree === "all" || String(t.violation_degree ?? 1) === degree),
  );

  async function toggle(id: string, value: boolean) {
    try {
      await setBehaviorTypeActive(id, value);
      qc.invalidateQueries({ queryKey: ["behavior-types"] });
      notifySuccess(value ? "تم تفعيل البند" : "تم تعطيل البند");
    } catch {
      toast.error("تعذر تحديث البند");
    }
  }

  if (types.isLoading) return <Loading />;
  return (
    <Module
      title="قواعد السلوك والمواظبة"
      subtitle="بنود المخالفات لكل مرحلة ودرجة، مع التفعيل والتعطيل والتعديل"
    >
      <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:w-2/3">
        <div>
          <Label>المرحلة / الفئة</Label>
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الفئات</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>الدرجة</Label>
          <Select value={degree} onValueChange={setDegree}>
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الدرجات</SelectItem>
              {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                <SelectItem key={d} value={String(d)}>
                  {violationDegreeLabels[d]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <DataTable
        headers={["النظام", "الدرجة", "وصف السلوك", "درجة الحسم", "الفئة", "الحالة"]}
        rows={filtered.map((t) => [
          t.violation_system ?? "داخل المدرسة",
          violationDegreeLabels[t.violation_degree ?? 1] ?? "—",
          t.name,
          t.deduction_points != null ? `حسم ${t.deduction_points} درجة` : "بدون حسم",
          t.guide_category ?? "—",
          canManage ? (
            <label key="s" className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4"
                checked={t.is_active}
                onChange={(e) => toggle(t.id, e.target.checked)}
              />
              {t.is_active ? "مفعّل" : "معطّل"}
            </label>
          ) : t.is_active ? (
            "مفعّل"
          ) : (
            "معطّل"
          ),
        ])}
      />
      {canManage && (
        <div className="mt-7">
          <h3 className="mb-4 font-bold">تعديل البنود وإضافة بند جديد</h3>
          <TypesManager kind="violation" schoolId={context.data?.school?.id} canManage />
        </div>
      )}
    </Module>
  );
}

type DegreeRecord = {
  student_id: string;
  violation_degree: number | null;
  category: string;
  occurred_at: string;
};
type DegreeStudent = {
  id: string;
  full_name: string;
  classes?: {
    name?: string | null;
    grade_id?: string | null;
    grades?: { name?: string | null } | null;
  } | null;
};
function DegreeRegister({
  records,
  students,
}: {
  records: DegreeRecord[];
  students: DegreeStudent[];
}) {
  const [degree, setDegree] = useState(1);
  const [gradeFilter, setGradeFilter] = useState("all");
  const [classFilter, setClassFilter] = useState("all");
  const [search, setSearch] = useState("");
  const info = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const counts = [1, 2, 3, 4, 5].map(
    (d) =>
      new Set(records.filter((r) => (r.violation_degree ?? 1) === d).map((r) => r.student_id)).size,
  );
  const gradeOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of students) {
      const gid = s.classes?.grade_id;
      const gname = s.classes?.grades?.name;
      if (gid && gname && !map.has(gid)) map.set(gid, gname);
    }
    return sortGradeNames(
      Array.from(map.entries()).map(([id, name]) => ({ id, name })),
      (g) => g.name,
    );
  }, [students]);
  const classOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of students) {
      const cls = s.classes;
      if (!cls?.name) continue;
      if (gradeFilter !== "all" && cls.grade_id !== gradeFilter) continue;
      if (!map.has((cls.grade_id ?? "") + cls.name))
        map.set((cls.grade_id ?? "") + cls.name, cls.name);
    }
    return Array.from(map.values());
  }, [students, gradeFilter]);
  const rows = useMemo(() => {
    const map = new Map<string, { count: number; last: string; items: string[] }>();
    for (const r of records) {
      if ((r.violation_degree ?? 1) !== degree) continue;
      const e = map.get(r.student_id) ?? { count: 0, last: "", items: [] };
      e.count++;
      if (r.occurred_at > e.last) e.last = r.occurred_at;
      if (!e.items.includes(r.category)) e.items.push(r.category);
      map.set(r.student_id, e);
    }
    const q = search.trim();
    return Array.from(map.entries())
      .map(([id, e]) => ({ id, s: info.get(id), ...e }))
      .filter((x) => gradeFilter === "all" || x.s?.classes?.grade_id === gradeFilter)
      .filter(
        (x) =>
          classFilter === "all" ||
          (x.s?.classes?.name === classFilter &&
            (gradeFilter === "all" || x.s?.classes?.grade_id === gradeFilter)),
      )
      .filter(
        (x) =>
          !q ||
          (x.s?.full_name ?? "").includes(q) ||
          (x.s?.full_name ?? "").split(" ").some((w) => w.startsWith(q)),
      )
      .sort(
        (a, b) =>
          b.last.localeCompare(a.last) ||
          (a.s?.full_name ?? "").localeCompare(b.s?.full_name ?? "", "ar"),
      );
  }, [records, degree, gradeFilter, classFilter, search, info]);
  const hasFilters = gradeFilter !== "all" || classFilter !== "all" || search.trim() !== "";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {[1, 2, 3, 4, 5].map((d, i) =>
          counts[i] || d <= 4 ? (
            <Button
              key={d}
              size="sm"
              variant={degree === d ? "default" : "outline"}
              onClick={() => setDegree(d)}
            >
              {violationDegreeLabels[d] ?? `الدرجة ${d}`} ({counts[i]})
            </Button>
          ) : null,
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Label>الصف</Label>
          <Select
            value={gradeFilter}
            onValueChange={(v) => {
              setGradeFilter(v);
              setClassFilter("all");
            }}
          >
            <SelectTrigger className="mt-2">
              <SelectValue placeholder="اختر الصف" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الصفوف</SelectItem>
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
          <Select value={classFilter} onValueChange={setClassFilter}>
            <SelectTrigger className="mt-2">
              <SelectValue placeholder={gradeFilter === "all" ? "اختر الصف أولًا" : "اختر الفصل"} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الفصول</SelectItem>
              {classOptions.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>البحث بالطالب</Label>
          <Input
            className="mt-2"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="اسم الطالب"
          />
        </div>
        {hasFilters && (
          <div className="flex items-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setGradeFilter("all");
                setClassFilter("all");
                setSearch("");
              }}
            >
              <Trash2 className="size-4" />
              مسح التصفية
            </Button>
          </div>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        عدد الطلاب الحاصلين على مخالفات {violationDegreeLabels[degree] ?? `الدرجة ${degree}`}:{" "}
        {rows.length}
      </p>
      {rows.length ? (
        <DataTable
          headers={["م", "الطالب", "الصف", "الفصل", "عدد المخالفات", "المخالفات", "آخر مخالفة"]}
          rows={rows.map((x, i) => [
            i + 1,
            x.s?.full_name ?? "طالب",
            x.s?.classes?.grades?.name ?? "—",
            x.s?.classes?.name ?? "—",
            x.count,
            x.items.join("، "),
            formatDate(x.last),
          ])}
        />
      ) : (
        <Empty title="لا يوجد طلاب في هذه الدرجة" subtitle="لم تُسجل مخالفات من هذه الدرجة." />
      )}
    </div>
  );
}

function RepeatOffendersRegister({
  records,
  students,
}: {
  records: DegreeRecord[];
  students: DegreeStudent[];
}) {
  const [bucket, setBucket] = useState<"3" | "4" | "5" | "more">("3");
  const [gradeFilter, setGradeFilter] = useState("all");
  const [classFilter, setClassFilter] = useState("all");
  const [search, setSearch] = useState("");
  const info = useMemo(() => new Map(students.map((student) => [student.id, student])), [students]);
  const totals = useMemo(() => {
    const map = new Map<string, { count: number; last: string; items: string[] }>();
    for (const record of records) {
      const current = map.get(record.student_id) ?? { count: 0, last: "", items: [] };
      current.count += 1;
      if (record.occurred_at > current.last) current.last = record.occurred_at;
      if (!current.items.includes(record.category)) current.items.push(record.category);
      map.set(record.student_id, current);
    }
    return map;
  }, [records]);
  const bucketCount = (value: "3" | "4" | "5" | "more") =>
    [...totals.values()].filter((item) =>
      value === "more" ? item.count > 5 : item.count === Number(value),
    ).length;
  const gradeOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const student of students) {
      const gradeId = student.classes?.grade_id;
      const gradeName = student.classes?.grades?.name;
      if (gradeId && gradeName) map.set(gradeId, gradeName);
    }
    return sortGradeNames(
      [...map.entries()].map(([id, name]) => ({ id, name })),
      (grade) => grade.name,
    );
  }, [students]);
  const classOptions = useMemo(() => {
    const names = new Set<string>();
    for (const student of students) {
      if (gradeFilter !== "all" && student.classes?.grade_id !== gradeFilter) continue;
      if (student.classes?.name) names.add(student.classes.name);
    }
    return [...names].sort((a, b) => a.localeCompare(b, "ar"));
  }, [students, gradeFilter]);
  const rows = useMemo(() => {
    const query = search.trim();
    return [...totals.entries()]
      .map(([id, total]) => ({ id, student: info.get(id), ...total }))
      .filter((item) => (bucket === "more" ? item.count > 5 : item.count === Number(bucket)))
      .filter((item) => gradeFilter === "all" || item.student?.classes?.grade_id === gradeFilter)
      .filter((item) => classFilter === "all" || item.student?.classes?.name === classFilter)
      .filter((item) => !query || (item.student?.full_name ?? "").includes(query))
      .sort(
        (a, b) =>
          b.count - a.count ||
          b.last.localeCompare(a.last) ||
          (a.student?.full_name ?? "").localeCompare(b.student?.full_name ?? "", "ar"),
      );
  }, [totals, info, bucket, gradeFilter, classFilter, search]);
  const hasFilters = gradeFilter !== "all" || classFilter !== "all" || search.trim() !== "";
  const options: { value: "3" | "4" | "5" | "more"; label: string }[] = [
    { value: "3", label: "٣ مخالفات" },
    { value: "4", label: "٤ مخالفات" },
    { value: "5", label: "٥ مخالفات" },
    { value: "more", label: "أكثر من ٥" },
  ];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <Button
            key={option.value}
            size="sm"
            variant={bucket === option.value ? "default" : "outline"}
            onClick={() => setBucket(option.value)}
          >
            {option.label} ({bucketCount(option.value)})
          </Button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Label>الصف</Label>
          <Select
            value={gradeFilter}
            onValueChange={(value) => {
              setGradeFilter(value);
              setClassFilter("all");
            }}
          >
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الصفوف</SelectItem>
              {gradeOptions.map((grade) => (
                <SelectItem key={grade.id} value={grade.id}>
                  {grade.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>الفصل</Label>
          <Select value={classFilter} onValueChange={setClassFilter}>
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الفصول</SelectItem>
              {classOptions.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>البحث بالطالب</Label>
          <Input
            className="mt-2"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="اسم الطالب"
          />
        </div>
        {hasFilters && (
          <div className="flex items-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setGradeFilter("all");
                setClassFilter("all");
                setSearch("");
              }}
            >
              <Trash2 className="size-4" />
              مسح التصفية
            </Button>
          </div>
        )}
      </div>
      <p className="text-sm text-muted-foreground">عدد الطلاب في الفئة المحددة: {rows.length}</p>
      {rows.length ? (
        <DataTable
          headers={[
            "م",
            "الطالب",
            "الصف",
            "الفصل",
            "عدد المخالفات",
            "أنواع المخالفات",
            "آخر مخالفة",
          ]}
          rows={rows.map((item, index) => [
            index + 1,
            item.student?.full_name ?? "طالب",
            item.student?.classes?.grades?.name ?? "—",
            item.student?.classes?.name ?? "—",
            item.count,
            item.items.join("، "),
            formatDate(item.last),
          ])}
        />
      ) : (
        <Empty
          title="لا يوجد طلاب في هذه الفئة"
          subtitle="لا توجد نتائج مطابقة للفئة أو عوامل البحث المحددة."
        />
      )}
    </div>
  );
}

type SavedRow = {
  id: string;
  student_id: string;
  category: string;
  reported_by: string;
  occurred_at: string;
  period_number?: number | null;
  students?: unknown;
};
function SavedWithTeacher({
  records,
  studentName,
  staffName,
}: {
  records: SavedRow[];
  studentName: (id: string) => string;
  staffName: (id: string) => string;
}) {
  const [teacher, setTeacher] = useState("all");
  const [grade, setGrade] = useState("all");
  const [cls, setCls] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const info = (r: SavedRow) =>
    r.students as {
      full_name?: string;
      classes?: { name?: string; grades?: { name?: string } | null } | null;
    } | null;
  const teachers = [...new Set(records.map((r) => r.reported_by))]
    .map((id) => ({ id, name: staffName(id) }))
    .sort((a, b) => a.name.localeCompare(b.name, "ar"));
  const grades = sortGradeNames(
    [
      ...new Set(records.map((r) => info(r)?.classes?.grades?.name).filter(Boolean) as string[]),
    ].map((name) => ({ name })),
    (g) => g.name,
  ).map((g) => g.name);
  const classes = [
    ...new Set(
      records
        .filter((r) => grade === "all" || info(r)?.classes?.grades?.name === grade)
        .map((r) => info(r)?.classes?.name)
        .filter(Boolean) as string[],
    ),
  ].sort((a, b) => a.localeCompare(b, "ar"));
  const repeatMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of records) {
      const key = r.student_id + "||" + r.category;
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [records]);
  const rows = records.filter((r) => {
    const s = info(r);
    const d = r.occurred_at.slice(0, 10);
    return (
      (teacher === "all" || r.reported_by === teacher) &&
      (grade === "all" || s?.classes?.grades?.name === grade) &&
      (cls === "all" || s?.classes?.name === cls) &&
      (!from || d >= from) &&
      (!to || d <= to)
    );
  });
  const has = teacher !== "all" || grade !== "all" || cls !== "all" || from || to;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        المخالفات التي سجّلها المعلمون وبقيت محفوظة لديهم ولم تُحوَّل للوكيل. «عدد التكرار» = كم مرة
        تكررت المخالفة نفسها لنفس الطالب.
      </p>
      <div className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div>
          <Label>المعلم</Label>
          <Select value={teacher} onValueChange={setTeacher}>
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل المعلمين</SelectItem>
              {teachers.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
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
          <Label>الصف</Label>
          <Select
            value={grade}
            onValueChange={(v) => {
              setGrade(v);
              setCls("all");
            }}
          >
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الصفوف</SelectItem>
              {grades.map((g) => (
                <SelectItem key={g} value={g}>
                  {g}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>الفصل</Label>
          <Select value={cls} onValueChange={setCls}>
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الفصول</SelectItem>
              {classes.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {has && (
          <div className="flex items-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setTeacher("all");
                setGrade("all");
                setCls("all");
                setFrom("");
                setTo("");
              }}
            >
              <Trash2 className="size-4" />
              مسح التصفية
            </Button>
          </div>
        )}
      </div>
      <p className="text-sm text-muted-foreground">عدد المخالفات: {rows.length}</p>
      {rows.length ? (
        <DataTable
          headers={[
            "م",
            "الطالب",
            "الصف",
            "الفصل",
            "المخالفة",
            "عدد التكرار",
            "المعلم",
            "التاريخ",
            "الحصة",
          ]}
          rows={rows.map((r, i) => {
            const st = info(r);
            const repeat = repeatMap.get(r.student_id + "||" + r.category) ?? 1;
            return [
              i + 1,
              st?.full_name ?? studentName(r.student_id),
              st?.classes?.grades?.name ?? "—",
              st?.classes?.name ?? "—",
              r.category,
              repeat > 1 ? `متكررة ×${repeat}` : "أول مرة",
              staffName(r.reported_by),
              formatDate(r.occurred_at),
              r.period_number ? `الحصة ${r.period_number}` : "—",
            ];
          })}
        />
      ) : (
        <Empty
          title="لا توجد مخالفات مطابقة"
          subtitle="غيّر التصفية أو لا توجد مخالفات محفوظة لدى المعلمين."
        />
      )}
    </div>
  );
}
