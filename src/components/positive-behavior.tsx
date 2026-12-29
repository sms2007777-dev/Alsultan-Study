import { StudentWhatsAppName } from "@/components/guardian-whatsapp-button";
import { errorReason, notifyError, notifySuccess } from "@/lib/action-feedback";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Paperclip, Pencil, Plus, Sparkles, Trash2, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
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
import { DataTable, Empty, Loading, Module, SearchField, formatDate } from "@/components/shared-ui";
import {
  BulkDeleteBar,
  CancelledBadge,
  RecordActions,
  useRecordPolicy,
} from "@/components/record-actions";
import { Checkbox } from "@/components/ui/checkbox";
const TypesManager = lazy(() =>
  import("@/components/behavior-views").then((module) => ({ default: module.TypesManager })),
);
import { getExcuseUrl, uploadExcuseFile } from "@/lib/school-data";
import {
  countTeacherEntriesForDay,
  deletePositiveRecord,
  findDuplicatePositive,
  getBehaviorTypes,
  getMotivationSettings,
  getPositiveRecords,
  getSchoolContext,
  getStudentList,
  getTeacherList,
  savePositiveRecord,
  savePositiveRecordsBulk,
  updatePositiveRecord,
} from "@/lib/people-data";
import { confirmAction } from "@/components/ui/confirm-dialog";
import { useHolidayMap } from "@/components/school-calendar";
import { holidayBlockMessage } from "@/lib/school-calendar";
import { RECORD_PAGE_SIZE } from "@/lib/table-page";

const periods = [1, 2, 3, 4, 5, 6, 7];
const today = () => new Date().toISOString().slice(0, 10);

const emptyForm = {
  gradeId: "",
  classId: "",
  studentId: "",
  occurredOn: today(),
  periodNumber: "" as string,
  category: "",
  description: "",
  points: 5,
  attachmentPath: null as string | null,
  encouragement: "",
};

export function PositiveModule({
  userId,
  canManage = false,
  roles = [],
}: {
  userId: string | undefined;
  canManage?: boolean;
  roles?: string[];
}) {
  const qc = useQueryClient();
  const students = useQuery({ queryKey: ["student-list"], queryFn: getStudentList });
  const types = useQuery({ queryKey: ["behavior-types"], queryFn: getBehaviorTypes });
  const records = useQuery({ queryKey: ["positive-records"], queryFn: getPositiveRecords });
  const context = useQuery({ queryKey: ["school-context"], queryFn: getSchoolContext });
  const settings = useQuery({ queryKey: ["motivation-settings"], queryFn: getMotivationSettings });
  const teachers = useQuery({ queryKey: ["teacher-list"], queryFn: getTeacherList });
  const canWriteEncouragement =
    settings.data?.encouragement_enabled !== false &&
    (roles.length === 0 ||
      roles.some((role) =>
        ["teacher", "vice_principal", "counselor", "principal", "main_admin"].includes(role),
      ));

  const [open, setOpen] = useState(false);
  const [customType, setCustomType] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ ...emptyForm });
  const [filters, setFilters] = useState({
    search: "",
    classId: "all",
    category: "all",
    from: "",
    to: "",
  });
  const [editReason, setEditReason] = useState("");
  const [showCancelled, setShowCancelled] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [page, setPage] = useState(0);
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickSaving, setQuickSaving] = useState(false);
  const [quick, setQuick] = useState({
    gradeId: "",
    classId: "",
    occurredOn: today(),
    periodNumber: "" as string,
    category: "",
    points: 5,
    description: "",
    studentIds: [] as string[],
  });
  const policy = useRecordPolicy(roles, userId);
  const activeRecords = useMemo(
    () => (records.data ?? []).filter((r) => !r.is_cancelled),
    [records.data],
  );

  const positiveTypes = (types.data ?? []).filter((t) => t.kind === "positive" && t.is_active);
  const allStudents = students.data ?? [];
  const classesOfGrade = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const s of allStudents) {
      const cls = s.classes;
      if (!cls || !s.class_id) continue;
      if (form.gradeId && cls.grade_id !== form.gradeId) continue;
      map.set(s.class_id, { id: s.class_id, name: cls.name });
    }
    return [...map.values()];
  }, [allStudents, form.gradeId]);
  const studentsOfClass = allStudents.filter(
    (s) => (form.classId ? s.class_id === form.classId : true) && s.status === "active",
  );
  const quickClasses = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const s of allStudents) {
      const cls = s.classes;
      if (!cls || !s.class_id) continue;
      if (quick.gradeId && cls.grade_id !== quick.gradeId) continue;
      map.set(s.class_id, { id: s.class_id, name: cls.name });
    }
    return [...map.values()];
  }, [allStudents, quick.gradeId]);
  const quickStudents = allStudents.filter(
    (s) => (quick.classId ? s.class_id === quick.classId : true) && s.status === "active",
  );

  const classOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of allStudents)
      if (s.class_id && s.classes)
        map.set(s.class_id, `${s.classes.grades?.name ?? ""} / ${s.classes.name}`);
    return [...map.entries()];
  }, [allStudents]);

  const rows = useMemo(() => {
    const term = filters.search.trim();
    return (records.data ?? []).filter((r) => {
      const student = r.students;
      if (filters.classId !== "all" && student?.class_id !== filters.classId) return false;
      if (filters.category !== "all" && r.category !== filters.category) return false;
      if (filters.from && r.occurred_on < filters.from) return false;
      if (filters.to && r.occurred_on > filters.to) return false;
      if (
        term &&
        !`${student?.full_name ?? ""} ${student?.student_number ?? ""} ${r.category}`.includes(term)
      )
        return false;
      if (!showCancelled && r.is_cancelled) return false;
      return true;
    });
  }, [records.data, filters, showCancelled]);
  useEffect(() => {
    setPage(0);
  }, [filters, showCancelled]);
  const pageCount = Math.max(1, Math.ceil(rows.length / RECORD_PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const visibleRows = rows.slice(
    currentPage * RECORD_PAGE_SIZE,
    (currentPage + 1) * RECORD_PAGE_SIZE,
  );
  const deletableIds = policy.isAdmin ? rows.map((r) => r.id) : [];

  const teacherName = (id: string | null) =>
    (teachers.data?.teachers ?? []).find((t) => t.id === id)?.full_name ?? "—";

  /** فتح نموذج تعديل السلوك الإيجابي — يُستخدم من زر التعديل في الصف ومن زر «تعديل المحدد» أعلى الجدول */
  function openEditRecord(r: (typeof rows)[number]) {
    setEditId(r.id);
    setEditReason("");
    setCustomType(!positiveTypes.some((t) => t.name === r.category));
    setForm({
      gradeId: "",
      classId: r.students?.class_id ?? "",
      studentId: r.student_id,
      occurredOn: r.occurred_on,
      periodNumber: r.period_number ? String(r.period_number) : "",
      category: r.category,
      description: r.description,
      points: r.points,
      attachmentPath: r.attachment_path,
      encouragement: r.encouragement_message ?? "",
    });
    setOpen(true);
  }

  function openNew() {
    setEditId(null);
    setCustomType(false);
    setForm({
      ...emptyForm,
      occurredOn: today(),
      category: positiveTypes[0]?.name ?? "",
      points: Math.min(5, positiveTypes[0]?.points ?? 5),
    });
    setOpen(true);
  }

  function openQuick() {
    setQuick({
      gradeId: "",
      classId: "",
      occurredOn: today(),
      periodNumber: "",
      category: positiveTypes[0]?.name ?? "",
      points: Math.min(5, positiveTypes[0]?.points ?? 5),
      description: "",
      studentIds: [],
    });
    setQuickOpen(true);
  }

  const holidayMap = useHolidayMap();
  const formHolidayBlock = holidayBlockMessage(holidayMap, form.occurredOn);
  const quickHolidayBlock = holidayBlockMessage(holidayMap, quick.occurredOn);

  async function saveQuick() {
    if (!userId) return;
    if (quickHolidayBlock) {
      toast.error(quickHolidayBlock);
      return;
    }
    if (!quick.studentIds.length) {
      toast.error("اختر طالبًا واحدًا على الأقل");
      return;
    }
    if (!quick.category.trim()) {
      toast.error("اختر نوع السلوك الإيجابي");
      return;
    }
    if (quick.points < 1 || quick.points > 5) {
      toast.error("أعلى نقطة في السلوك الإيجابي هي 5 نقاط");
      return;
    }
    const limit = settings.data?.daily_entry_limit ?? 20;
    const count = await countTeacherEntriesForDay(userId, quick.occurredOn);
    if (count + quick.studentIds.length > limit) {
      toast.error(`سيؤدي هذا الرصد لتجاوز الحد اليومي للتسجيلات (${limit})`);
      return;
    }
    setQuickSaving(true);
    try {
      const type = positiveTypes.find((t) => t.name === quick.category);
      await savePositiveRecordsBulk(
        quick.studentIds.map((studentId) => ({
          studentId,
          category: quick.category,
          description: quick.description || quick.category,
          points: quick.points,
          userId,
          occurredOn: quick.occurredOn,
          periodNumber: quick.periodNumber ? Number(quick.periodNumber) : null,
          behaviorTypeId: type?.id ?? null,
          encouragement: null,
        })),
      );
      notifySuccess(`تم منح ${quick.points} نقاط لـ ${quick.studentIds.length} طالب`, [
        { label: "نوع السلوك", value: quick.category },
        { label: "عدد الطلاب", value: quick.studentIds.length },
        { label: "التاريخ", value: quick.occurredOn },
      ]);
      setQuickOpen(false);
      qc.invalidateQueries({ queryKey: ["positive-records"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["boards"] });
    } catch (error) {
      notifyError("تعذر حفظ الرصد السريع", errorReason(error), () => {
        void saveQuick();
      });
    }
    setQuickSaving(false);
  }

  async function upload(file: File) {
    if (!userId) return;
    try {
      const path = await uploadExcuseFile(file, userId);
      setForm((f) => ({ ...f, attachmentPath: path }));
      notifySuccess("تم رفع المرفق");
    } catch {
      toast.error("تعذر رفع المرفق");
    }
  }

  async function save() {
    if (!userId) return;
    if (formHolidayBlock) {
      toast.error(formHolidayBlock);
      return;
    }
    if (!editId && !form.studentId) {
      toast.error("اختر الطالب");
      return;
    }
    if (!form.category.trim()) {
      toast.error("اختر نوع السلوك الإيجابي");
      return;
    }
    if (form.points < 1 || form.points > 5) {
      toast.error("أعلى نقطة في السلوك الإيجابي هي 5 نقاط");
      return;
    }
    setSaving(true);
    try {
      if (editId) {
        if (
          !(await confirmAction({
            destructive: true,
            title: "هل أنت متأكد من تعديل هذا السجل؟ سيتم تحديث البيانات والإحصائيات المرتبطة به.",
          }))
        ) {
          setSaving(false);
          return;
        }
        await updatePositiveRecord(editId, {
          editReason,
          userId,
          category: form.category,
          description: form.description,
          points: form.points,
          occurredOn: form.occurredOn,
          periodNumber: form.periodNumber ? Number(form.periodNumber) : null,
          attachmentPath: form.attachmentPath,
          encouragement: canWriteEncouragement ? form.encouragement.trim() || null : null,
        });
      } else {
        const limit = settings.data?.daily_entry_limit ?? 20;
        const count = await countTeacherEntriesForDay(userId, form.occurredOn);
        if (count >= limit) {
          toast.error(`تجاوزت الحد اليومي للتسجيلات (${limit})`);
          setSaving(false);
          return;
        }
        if (
          await findDuplicatePositive({
            studentId: form.studentId,
            category: form.category,
            date: form.occurredOn,
          })
        ) {
          if (
            !(await confirmAction({
              destructive: true,
              title: "يوجد تسجيل مشابه لنفس الطالب في نفس اليوم. هل تريد المتابعة؟",
            }))
          ) {
            setSaving(false);
            return;
          }
        }
        const message = canWriteEncouragement ? form.encouragement.trim() || null : null;
        const type = positiveTypes.find((t) => t.name === form.category);
        await savePositiveRecord({
          studentId: form.studentId,
          category: form.category,
          description: form.description || form.category,
          points: form.points,
          userId,
          occurredOn: form.occurredOn,
          periodNumber: form.periodNumber ? Number(form.periodNumber) : null,
          behaviorTypeId: type?.id ?? null,
          attachmentPath: form.attachmentPath,
          encouragement: message,
        });
        if (message) toast.success(message, { duration: 6000 });
      }
      notifySuccess(editId ? "تم تعديل السجل بنجاح" : "تم تسجيل السلوك الإيجابي بنجاح", [
        { label: "نوع السلوك", value: form.category },
        { label: "النقاط", value: form.points },
        { label: "التاريخ", value: form.occurredOn },
      ]);
      setOpen(false);
      setEditReason("");
      qc.invalidateQueries({ queryKey: ["positive-records"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["boards"] });
    } catch (error) {
      notifyError("تعذر حفظ العملية", errorReason(error), () => {
        void save();
      });
    }
    setSaving(false);
  }

  async function remove(id: string) {
    if (!(await confirmAction({ destructive: true, title: "هل تريد حذف السجل؟" }))) return;
    try {
      await deletePositiveRecord(id);
      notifySuccess("تم حذف السجل بنجاح");
      qc.invalidateQueries({ queryKey: ["positive-records"] });
      qc.invalidateQueries({ queryKey: ["boards"] });
    } catch {
      toast.error("تعذر الحذف، الصلاحية للمدير");
    }
  }

  async function openAttachment(path: string) {
    try {
      window.open(await getExcuseUrl(path), "_blank", "noopener");
    } catch {
      toast.error("تعذر فتح المرفق");
    }
  }

  if (records.isLoading || students.isLoading) return <Loading />;

  return (
    <Module
      title="السلوك الإيجابي"
      subtitle="منظومة تحفيز متكاملة للطلاب والفصول والمعلمين"
      actions={
        <>
          <Button variant="outline" onClick={openQuick}>
            <Sparkles /> رصد سريع جماعي
          </Button>
          <Button onClick={openNew}>
            <Plus /> تسجيل سلوك إيجابي
          </Button>
        </>
      }
    >
      <Tabs defaultValue="records" dir="rtl" className="max-w-full">
        <TabsList className="student-positive-tabs flex-nowrap overflow-x-auto pb-1 max-w-full">
          <TabsTrigger value="records" className="whitespace-nowrap">
            السجلات
          </TabsTrigger>
          <TabsTrigger value="students" className="whitespace-nowrap">
            متصدرو الطلاب
          </TabsTrigger>
          <TabsTrigger value="classes" className="whitespace-nowrap">
            متصدرو الفصول
          </TabsTrigger>
          <TabsTrigger value="teachers" className="whitespace-nowrap">
            تفاعل المعلمين
          </TabsTrigger>
          <TabsTrigger value="types" className="whitespace-nowrap">
            أنواع السلوك
          </TabsTrigger>
        </TabsList>

        <TabsContent value="records" className="student-positive-records space-y-4 max-w-full overflow-hidden">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <SearchField
              placeholder="بحث باسم الطالب أو رقمه"
              value={filters.search}
              onChange={(v) => setFilters({ ...filters, search: v })}
              className="min-w-0"
            />
            <Select
              value={filters.classId}
              onValueChange={(v) => setFilters({ ...filters, classId: v })}
            >
              <SelectTrigger className="min-w-0">
                <SelectValue placeholder="الفصل" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الفصول</SelectItem>
                {classOptions.map(([id, label]) => (
                  <SelectItem key={id} value={id}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={filters.category}
              onValueChange={(v) => setFilters({ ...filters, category: v })}
            >
              <SelectTrigger className="min-w-0">
                <SelectValue placeholder="نوع السلوك" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل السلوكيات</SelectItem>
                {positiveTypes.map((t) => (
                  <SelectItem key={t.id} value={t.name}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              type="date"
              aria-label="من تاريخ"
              value={filters.from}
              onChange={(e) => setFilters({ ...filters, from: e.target.value })}
              className="min-w-0"
            />
            <Input
              type="date"
              aria-label="إلى تاريخ"
              value={filters.to}
              onChange={(e) => setFilters({ ...filters, to: e.target.value })}
              className="min-w-0"
            />
            <Button
              variant={showCancelled ? "secondary" : "outline"}
              onClick={() => setShowCancelled(!showCancelled)}
            >
              {showCancelled ? "إخفاء الملغاة" : "عرض السجلات الملغاة"}
            </Button>
          </div>
          {rows.length === 0 ? (
            <Empty title="لا توجد سجلات" subtitle="ابدأ بتسجيل السلوكيات الإيجابية لطلابك" />
          ) : (
            <>
              {deletableIds.length > 0 && (
                <BulkDeleteBar
                  ids={selected.filter((id) => deletableIds.includes(id))}
                  total={deletableIds.length}
                  onToggleAll={(checked) => setSelected(checked ? deletableIds : [])}
                  onClear={() => setSelected([])}
                  noun="سلوك إيجابي"
                  onDelete={deletePositiveRecord}
                  onEdit={() => {
                    const r =
                      selected.length === 1 ? rows.find((x) => x.id === selected[0]) : undefined;
                    if (!r) return;
                    if (r.is_cancelled || !policy.canEdit(r.awarded_by, r.created_at)) {
                      toast.error("لا تملك صلاحية تعديل هذا السجل");
                      return;
                    }
                    openEditRecord(r);
                  }}
                  invalidate={[
                    ["positive-records"],
                    ["dashboard"],
                    ["boards"],
                    ["student-profile"],
                    ["cancelled-records"],
                  ]}
                />
              )}
              <div className="hidden md:block overflow-x-auto rounded-lg border">
                <DataTable
                  hideUnder2xl={["الحصة", "مرفق", "الاعتماد"]}
                  headers={[
                    ...(deletableIds.length > 0 ? ["تحديد"] : []),
                    "التاريخ",
                    "الطالب",
                    "الفصل",
                    "السلوك",
                    "الحصة",
                    "النقاط",
                    "المسجِّل",
                    "مرفق",
                    "الاعتماد",
                    "إجراءات",
                  ]}
                  rows={visibleRows.map((r) => [
                    ...(deletableIds.length > 0
                      ? [
                          <Checkbox
                            key="s"
                            aria-label="تحديد السجل"
                            checked={selected.includes(r.id)}
                            onCheckedChange={(v) =>
                              setSelected((prev) =>
                                v
                                  ? [...new Set([...prev, r.id])]
                                  : prev.filter((id) => id !== r.id),
                              )
                            }
                          />,
                        ]
                      : []),
                    formatDate(r.occurred_on),
                    <StudentWhatsAppName
                      key="student"
                      studentId={r.student_id}
                      studentName={r.students?.full_name ?? "طالب"}
                      details={`نبارك للطالب سلوكه الإيجابي: ${r.category}\nالتاريخ: ${formatDate(r.occurred_on)}\nالنقاط: ${r.points}\n${r.encouragement_message ?? r.description}`}
                    />,
                    r.students?.classes
                      ? `${r.students.classes.grades?.name ?? ""} / ${r.students.classes.name}`
                      : "—",
                    r.category,
                    r.period_number ? `الحصة ${r.period_number}` : "—",
                    <Badge key="p">+{r.points}</Badge>,
                    teacherName(r.awarded_by),
                    r.attachment_path ? (
                      <Button
                        key="f"
                        size="icon"
                        variant="ghost"
                        aria-label="عرض المرفق"
                        onClick={() => openAttachment(r.attachment_path!)}
                      >
                        <Paperclip className="size-4" />
                      </Button>
                    ) : (
                      "—"
                    ),
                    r.is_cancelled ? (
                      <CancelledBadge key="c" reason={r.cancel_reason} />
                    ) : (
                      <Badge key="c" variant="secondary">
                        معتمد
                      </Badge>
                    ),
                    <div key="a" className="flex gap-1">
                      {!r.is_cancelled && policy.canEdit(r.awarded_by, r.created_at) && (
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label="تعديل"
                          title="تعديل"
                          onClick={() => openEditRecord(r)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                      )}
                      <RecordActions
                        entity="positive_behaviors"
                        id={r.id}
                        isCancelled={r.is_cancelled}
                        canCancel={policy.canCancel(r.awarded_by, r.created_at)}
                        canRestore={policy.isAdmin}
                        canDelete={policy.isAdmin}
                        invalidate={[
                          ["positive-records"],
                          ["dashboard"],
                          ["boards"],
                          ["student-profile"],
                          ["cancelled-records"],
                        ]}
                      />
                      {policy.isAdmin && (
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
              </div>
              <div className="md:hidden space-y-3 max-w-full">
                {visibleRows.map((r) => {
                  const student = r.students;
                  const clsLabel = student?.classes
                    ? `${student.classes.grades?.name ?? ""} / ${student.classes.name}`
                    : "—";
                  return (
                    <div
                      key={r.id}
                      className="rounded-lg border bg-card p-4 shadow-sm max-w-full overflow-hidden"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 flex-1 items-start gap-2">
                          {deletableIds.length > 0 && (
                            <Checkbox
                              className="mt-1"
                              aria-label="تحديد السجل"
                              checked={selected.includes(r.id)}
                              onCheckedChange={(v) =>
                                setSelected((prev) =>
                                  v
                                    ? [...new Set([...prev, r.id])]
                                    : prev.filter((id) => id !== r.id),
                                )
                              }
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="break-words font-bold">
                              <StudentWhatsAppName
                                studentId={r.student_id}
                                studentName={student?.full_name ?? "طالب"}
                                details={`نبارك للطالب سلوكه الإيجابي: ${r.category}\nالتاريخ: ${formatDate(r.occurred_on)}\nالنقاط: ${r.points}\n${r.encouragement_message ?? r.description}`}
                              />
                            </p>
                            <p className="text-xs text-muted-foreground break-words">{clsLabel}</p>
                          </div>
                        </div>
                        <Badge className="shrink-0">+{r.points}</Badge>
                      </div>
                      <div className="mt-2 grid grid-cols-1 gap-1 text-sm">
                        <div className="break-words">
                          <span className="text-muted-foreground">التاريخ:</span>{" "}
                          {formatDate(r.occurred_on)}
                        </div>
                        <div className="break-words">
                          <span className="text-muted-foreground">السلوك:</span> {r.category}
                        </div>
                        {r.period_number ? (
                          <div className="break-words">
                            <span className="text-muted-foreground">الحصة:</span> {r.period_number}
                          </div>
                        ) : null}
                        <div className="break-words">
                          <span className="text-muted-foreground">المسجِّل:</span>{" "}
                          {teacherName(r.awarded_by)}
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {r.is_cancelled ? (
                          <CancelledBadge reason={r.cancel_reason} />
                        ) : (
                          <Badge variant="secondary">معتمد</Badge>
                        )}
                        {r.attachment_path && (
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label="عرض المرفق"
                            onClick={() => openAttachment(r.attachment_path!)}
                          >
                            <Paperclip className="size-4" />
                          </Button>
                        )}
                        {!r.is_cancelled && policy.canEdit(r.awarded_by, r.created_at) && (
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label="تعديل"
                            title="تعديل"
                            onClick={() => openEditRecord(r)}
                          >
                            <Pencil className="size-4" />
                          </Button>
                        )}
                        <RecordActions
                          entity="positive_behaviors"
                          id={r.id}
                          isCancelled={r.is_cancelled}
                          canCancel={policy.canCancel(r.awarded_by, r.created_at)}
                          canRestore={policy.isAdmin}
                          canDelete={policy.isAdmin}
                          invalidate={[
                            ["positive-records"],
                            ["dashboard"],
                            ["boards"],
                            ["student-profile"],
                            ["cancelled-records"],
                          ]}
                        />
                        {policy.isAdmin && (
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
                      </div>
                    </div>
                  );
                })}
              </div>
              <div
                className="flex flex-wrap items-center justify-between gap-3"
                aria-label="صفحات السجلات"
              >
                <p className="text-sm text-muted-foreground">
                  {currentPage * RECORD_PAGE_SIZE + 1}–
                  {Math.min((currentPage + 1) * RECORD_PAGE_SIZE, rows.length)} من {rows.length} سجل
                </p>
                <div className="flex items-center gap-3">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage === 0}
                    onClick={() => setPage(currentPage - 1)}
                  >
                    السابق
                  </Button>
                  <span className="text-sm tabular-nums">
                    {currentPage + 1} / {pageCount}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage + 1 >= pageCount}
                    onClick={() => setPage(currentPage + 1)}
                  >
                    التالي
                  </Button>
                </div>
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="students">
          <StudentLeaders records={activeRecords} />
        </TabsContent>
        <TabsContent value="classes">
          <ClassLeaders records={activeRecords} />
        </TabsContent>
        <TabsContent value="teachers">
          <TeacherLeaders records={activeRecords} nameOf={teacherName} />
        </TabsContent>
        <TabsContent value="types">
          <Suspense fallback={<Loading />}>
            <TypesManager kind="positive" schoolId={context.data?.school?.id} canManage />
          </Suspense>
        </TabsContent>
      </Tabs>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dir="rtl" className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editId ? "تعديل سلوك إيجابي" : "تسجيل سلوك إيجابي"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {!editId && (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label>الصف</Label>
                    <Select
                      value={form.gradeId}
                      onValueChange={(v) =>
                        setForm({ ...form, gradeId: v, classId: "", studentId: "" })
                      }
                    >
                      <SelectTrigger className="mt-2">
                        <SelectValue placeholder="اختر الصف" />
                      </SelectTrigger>
                      <SelectContent>
                        {(context.data?.grades ?? []).map((g) => (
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
                      onValueChange={(v) => setForm({ ...form, classId: v, studentId: "" })}
                    >
                      <SelectTrigger className="mt-2">
                        <SelectValue placeholder="اختر الفصل" />
                      </SelectTrigger>
                      <SelectContent>
                        {classesOfGrade.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <Label>الطالب</Label>
                  <Select
                    value={form.studentId}
                    onValueChange={(v) => setForm({ ...form, studentId: v })}
                  >
                    <SelectTrigger className="mt-2">
                      <SelectValue placeholder="اختر الطالب" />
                    </SelectTrigger>
                    <SelectContent>
                      {studentsOfClass.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.full_name} — {s.student_number}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>التاريخ</Label>
                <Input
                  className="mt-2"
                  type="date"
                  value={form.occurredOn}
                  onChange={(e) => setForm({ ...form, occurredOn: e.target.value })}
                />
                {formHolidayBlock && (
                  <p className="mt-1 rounded-md border border-destructive/40 bg-destructive/10 px-2 py-1 text-xs font-semibold text-destructive">
                    {formHolidayBlock}
                  </p>
                )}
              </div>
              <div>
                <Label>الحصة (اختياري)</Label>
                <Select
                  value={form.periodNumber || "none"}
                  onValueChange={(v) => setForm({ ...form, periodNumber: v === "none" ? "" : v })}
                >
                  <SelectTrigger className="mt-2">
                    <SelectValue placeholder="بدون حصة" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">بدون حصة</SelectItem>
                    {periods.map((p) => (
                      <SelectItem key={p} value={String(p)}>
                        الحصة {p}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label>نوع السلوك الإيجابي</Label>
              {customType ? (
                <div className="mt-2 space-y-2">
                  <Input
                    placeholder="اكتب اسم السلوك الإيجابي"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setCustomType(false);
                      setForm({
                        ...form,
                        category: positiveTypes[0]?.name ?? "",
                        points: positiveTypes[0]?.points ?? form.points,
                      });
                    }}
                  >
                    اختيار من القائمة الجاهزة
                  </Button>
                </div>
              ) : (
                <Select
                  value={form.category}
                  onValueChange={(v) => {
                    if (v === "__custom") {
                      setCustomType(true);
                      setForm({ ...form, category: "" });
                      return;
                    }
                    setForm({
                      ...form,
                      category: v,
                      points: Math.min(
                        5,
                        positiveTypes.find((t) => t.name === v)?.points ?? form.points,
                      ),
                    });
                  }}
                >
                  <SelectTrigger className="mt-2">
                    <SelectValue placeholder="اختر السلوك" />
                  </SelectTrigger>
                  <SelectContent>
                    {positiveTypes.map((t) => (
                      <SelectItem key={t.id} value={t.name}>
                        {t.name} (+{t.points})
                      </SelectItem>
                    ))}
                    <SelectItem value="__custom">✍️ سلوك آخر (كتابة يدوية)</SelectItem>
                  </SelectContent>
                </Select>
              )}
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
            <div>
              <Label>وصف الموقف</Label>
              <Textarea
                className="mt-2"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
            {canWriteEncouragement && (
              <div>
                <Label>رسالة تشجيعية (اختيارية — يكتبها المعلم أو الوكيل أو الموجه الطلابي)</Label>
                <Textarea
                  className="mt-2"
                  placeholder="اكتب رسالة تشجيعية للطالب إن رغبت"
                  value={form.encouragement}
                  onChange={(e) => setForm({ ...form, encouragement: e.target.value })}
                />
              </div>
            )}
            {editId && (
              <div>
                <Label>سبب التعديل (اختياري)</Label>
                <Textarea
                  className="mt-2"
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder="مثال: تصحيح عدد النقاط"
                />
              </div>
            )}
            <div>
              <Label>مرفق (صورة أو مستند)</Label>
              <Input
                className="mt-2"
                type="file"
                accept="image/*,.pdf"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void upload(file);
                }}
              />
              {form.attachmentPath && (
                <p className="mt-1 text-xs text-muted-foreground">تم إرفاق ملف</p>
              )}
            </div>
            <Button
              className="w-full"
              disabled={saving || Boolean(formHolidayBlock)}
              onClick={save}
            >
              {saving ? "جارٍ الحفظ…" : "حفظ"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={quickOpen} onOpenChange={setQuickOpen}>
        <DialogContent dir="rtl" className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>الرصد السريع للسلوك الإيجابي — عدة طلاب دفعة واحدة</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>الصف</Label>
                <Select
                  value={quick.gradeId}
                  onValueChange={(v) => setQuick({ ...quick, gradeId: v, classId: "" })}
                >
                  <SelectTrigger className="mt-2">
                    <SelectValue placeholder="اختر الصف" />
                  </SelectTrigger>
                  <SelectContent>
                    {(context.data?.grades ?? []).map((g) => (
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
                  value={quick.classId}
                  onValueChange={(v) => setQuick({ ...quick, classId: v })}
                >
                  <SelectTrigger className="mt-2">
                    <SelectValue placeholder="اختر الفصل" />
                  </SelectTrigger>
                  <SelectContent>
                    {quickClasses.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label>
                  الطلاب ({quick.studentIds.length} من {quickStudents.length} محدد)
                </Label>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!quickStudents.length}
                    onClick={() =>
                      setQuick({ ...quick, studentIds: quickStudents.map((s) => s.id) })
                    }
                  >
                    تحديد الكل
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={!quick.studentIds.length}
                    onClick={() => setQuick({ ...quick, studentIds: [] })}
                  >
                    مسح التحديد
                  </Button>
                </div>
              </div>
              {!quick.classId ? (
                <p className="mt-2 rounded-lg border border-dashed p-3 text-center text-sm text-muted-foreground">
                  اختر الصف والفصل لعرض الطلاب
                </p>
              ) : (
                <div className="mt-2 max-h-64 space-y-1 overflow-y-auto rounded-lg border p-2">
                  {quickStudents.map((s) => (
                    <label
                      key={s.id}
                      className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 hover:bg-accent"
                    >
                      <Checkbox
                        checked={quick.studentIds.includes(s.id)}
                        onCheckedChange={(v) =>
                          setQuick((q) => ({
                            ...q,
                            studentIds: v
                              ? [...q.studentIds, s.id]
                              : q.studentIds.filter((id) => id !== s.id),
                          }))
                        }
                      />
                      <span className="min-w-0 break-words text-sm">{s.full_name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {s.student_number}
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>التاريخ</Label>
                <Input
                  className="mt-2"
                  type="date"
                  value={quick.occurredOn}
                  onChange={(e) => setQuick({ ...quick, occurredOn: e.target.value })}
                />
                {quickHolidayBlock && (
                  <p className="mt-1 rounded-md border border-destructive/40 bg-destructive/10 px-2 py-1 text-xs font-semibold text-destructive">
                    {quickHolidayBlock}
                  </p>
                )}
              </div>
              <div>
                <Label>الحصة (اختياري)</Label>
                <Select
                  value={quick.periodNumber || "none"}
                  onValueChange={(v) => setQuick({ ...quick, periodNumber: v === "none" ? "" : v })}
                >
                  <SelectTrigger className="mt-2">
                    <SelectValue placeholder="بدون حصة" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">بدون حصة</SelectItem>
                    {periods.map((p) => (
                      <SelectItem key={p} value={String(p)}>
                        الحصة {p}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label>نوع السلوك الإيجابي</Label>
              <Select
                value={quick.category}
                onValueChange={(v) =>
                  setQuick({
                    ...quick,
                    category: v,
                    points: Math.min(
                      5,
                      positiveTypes.find((t) => t.name === v)?.points ?? quick.points,
                    ),
                  })
                }
              >
                <SelectTrigger className="mt-2">
                  <SelectValue placeholder="اختر السلوك" />
                </SelectTrigger>
                <SelectContent>
                  {positiveTypes.map((t) => (
                    <SelectItem key={t.id} value={t.name}>
                      {t.name} (+{t.points})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>النقاط لكل طالب (الحد الأقصى 5)</Label>
              <Input
                className="mt-2"
                type="number"
                min={1}
                max={5}
                value={quick.points}
                onChange={(e) =>
                  setQuick({
                    ...quick,
                    points: Math.min(5, Math.max(1, Number(e.target.value) || 1)),
                  })
                }
              />
            </div>
            <div>
              <Label>وصف الموقف (يُطبّق على جميع الطلاب المحددين)</Label>
              <Textarea
                className="mt-2"
                value={quick.description}
                onChange={(e) => setQuick({ ...quick, description: e.target.value })}
              />
            </div>
            <Button
              className="w-full"
              disabled={quickSaving || Boolean(quickHolidayBlock)}
              onClick={saveQuick}
            >
              {quickSaving
                ? "جارٍ الحفظ…"
                : `منح ${quick.points} نقاط لـ ${quick.studentIds.length} طالب`}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Module>
  );
}

type Rec = Awaited<ReturnType<typeof getPositiveRecords>>[number];

function medal(index: number) {
  return index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : `${index + 1}`;
}

function StudentLeaders({ records }: { records: Rec[] }) {
  const totals = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        name: string;
        className: string;
        gradeName: string;
        points: number;
        count: number;
      }
    >();
    for (const r of records) {
      const key = r.student_id;
      const prev = map.get(key) ?? {
        id: r.student_id,
        name: r.students?.full_name ?? "طالب",
        className: r.students?.classes?.name ?? "—",
        gradeName: r.students?.classes?.grades?.name ?? "—",
        points: 0,
        count: 0,
      };
      map.set(key, { ...prev, points: prev.points + r.points, count: prev.count + 1 });
    }
    return [...map.values()].sort((a, b) => b.points - a.points);
  }, [records]);

  const improved = useMemo(() => {
    const now = Date.now();
    const month = 30 * 24 * 3600 * 1000;
    const map = new Map<string, { id: string; name: string; current: number; previous: number }>();
    for (const r of records) {
      const time = new Date(r.occurred_on).getTime();
      const prev = map.get(r.student_id) ?? {
        id: r.student_id,
        name: r.students?.full_name ?? "طالب",
        current: 0,
        previous: 0,
      };
      if (time >= now - month) prev.current += r.points;
      else if (time >= now - 2 * month) prev.previous += r.points;
      map.set(r.student_id, prev);
    }
    return [...map.values()]
      .map((s) => ({ ...s, growth: s.current - s.previous }))
      .filter((s) => s.growth > 0)
      .sort((a, b) => b.growth - a.growth)
      .slice(0, 10);
  }, [records]);

  if (totals.length === 0)
    return <Empty title="لا توجد نقاط بعد" subtitle="سجّل سلوكيات إيجابية لتظهر لوحة المتصدرين" />;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        {totals.slice(0, 3).map((s, index) => (
          <div key={s.name} className="rounded-xl border bg-card p-5 text-center shadow-sm">
            <div className="text-3xl">{medal(index)}</div>
            <p className="mt-2 font-bold">
              <StudentWhatsAppName
                studentId={s.id}
                studentName={s.name}
                details={`نبارك للطالب تميزه في السلوك الإيجابي وحصوله على ${s.points} نقطة.`}
              />
            </p>
            <p className="text-sm text-muted-foreground">
              {s.gradeName} / {s.className}
            </p>
            <p className="mt-2 text-2xl font-bold text-primary">{s.points} نقطة</p>
            <p className="text-xs text-muted-foreground">{s.count} سلوك إيجابي</p>
          </div>
        ))}
      </div>
      <DataTable
        headers={["الترتيب", "الطالب", "الصف", "الفصل", "النقاط", "عدد السلوكيات"]}
        rows={totals
          .slice(0, 10)
          .map((s, index) => [
            medal(index),
            <StudentWhatsAppName
              key="student"
              studentId={s.id}
              studentName={s.name}
              details={`نبارك للطالب تميزه في السلوك الإيجابي وحصوله على ${s.points} نقطة.`}
            />,
            s.gradeName,
            s.className,
            <Badge key="p">{s.points}</Badge>,
            s.count,
          ])}
      />
      <div>
        <h3 className="mb-3 flex items-center gap-2 font-bold">
          <TrendingUp className="size-4" /> الطلاب الأكثر تحسنًا
        </h3>
        {improved.length === 0 ? (
          <Empty title="لا توجد بيانات كافية" subtitle="يظهر التحسن بعد مرور شهر من التسجيلات" />
        ) : (
          <DataTable
            headers={["الطالب", "الشهر الماضي", "الشهر الحالي", "مقدار التحسن"]}
            rows={improved.map((s) => [
              <StudentWhatsAppName
                key="student"
                studentId={s.id}
                studentName={s.name}
                details={`نشكر الطالب على تحسن سلوكه الإيجابي وارتفاع نقاطه بمقدار ${s.growth} نقطة.`}
              />,
              s.previous,
              s.current,
              <Badge key="g" variant="outline">
                +{s.growth}
              </Badge>,
            ])}
          />
        )}
      </div>
    </div>
  );
}

function ClassLeaders({ records }: { records: Rec[] }) {
  const [range, setRange] = useState("term");
  const totals = useMemo(() => {
    const now = Date.now();
    const window = range === "week" ? 7 : range === "month" ? 30 : 120;
    const map = new Map<string, { name: string; points: number; count: number }>();
    for (const r of records) {
      if (new Date(r.occurred_on).getTime() < now - window * 24 * 3600 * 1000) continue;
      const cls = r.students?.classes;
      if (!cls) continue;
      const label = `${cls.grades?.name ?? ""} / ${cls.name}`;
      const prev = map.get(label) ?? { name: label, points: 0, count: 0 };
      map.set(label, { name: label, points: prev.points + r.points, count: prev.count + 1 });
    }
    return [...map.values()].sort((a, b) => b.points - a.points);
  }, [records, range]);

  return (
    <div className="space-y-4">
      <Select value={range} onValueChange={setRange}>
        <SelectTrigger className="w-56">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="week">أسبوعي</SelectItem>
          <SelectItem value="month">شهري</SelectItem>
          <SelectItem value="term">الفصل الدراسي</SelectItem>
        </SelectContent>
      </Select>
      {totals.length === 0 ? (
        <Empty title="لا توجد نقاط في هذه الفترة" subtitle="اختر فترة أخرى أو سجّل سلوكيات جديدة" />
      ) : (
        <DataTable
          headers={["الترتيب", "الفصل", "مجموع النقاط", "عدد السلوكيات"]}
          rows={totals.map((c, index) => [
            medal(index),
            c.name,
            <Badge key="p">{c.points}</Badge>,
            c.count,
          ])}
        />
      )}
    </div>
  );
}

function TeacherLeaders({
  records,
  nameOf,
}: {
  records: Rec[];
  nameOf: (id: string | null) => string;
}) {
  const totals = useMemo(() => {
    const map = new Map<
      string,
      { name: string; entries: number; points: number; students: Set<string>; described: number }
    >();
    for (const r of records) {
      if (!r.awarded_by) continue;
      const prev = map.get(r.awarded_by) ?? {
        name: nameOf(r.awarded_by),
        entries: 0,
        points: 0,
        students: new Set<string>(),
        described: 0,
      };
      prev.entries += 1;
      prev.points += r.points;
      prev.students.add(r.student_id);
      if ((r.description ?? "").trim().length >= 20) prev.described += 1;
      map.set(r.awarded_by, prev);
    }
    return [...map.values()]
      .map((t) => ({
        name: t.name,
        entries: t.entries,
        points: t.points,
        variety: t.students.size,
        quality: t.entries ? Math.round((t.described / t.entries) * 100) : 0,
        score:
          t.students.size * 3 +
          (t.entries ? Math.round((t.described / t.entries) * 10) : 0) +
          Math.min(t.entries, 40),
      }))
      .sort((a, b) => b.score - a.score);
  }, [records, nameOf]);

  if (totals.length === 0)
    return (
      <Empty
        title="لا يوجد تفاعل بعد"
        subtitle="تظهر هنا مؤشرات تفاعل المعلمين مع السلوك الإيجابي"
      />
    );
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        يُحتسب التفاعل من تنوع الطلاب وجودة وصف السلوك وعدد التسجيلات معًا، وليس من العدد فقط.
      </p>
      <DataTable
        headers={[
          "الترتيب",
          "المعلم",
          "عدد التسجيلات",
          "عدد الطلاب المرصودين",
          "جودة التوثيق",
          "نقاط التفاعل",
        ]}
        rows={totals.map((t, index) => [
          medal(index),
          t.name,
          t.entries,
          t.variety,
          `${t.quality}%`,
          <Badge key="s">{t.score}</Badge>,
        ])}
      />
    </div>
  );
}
