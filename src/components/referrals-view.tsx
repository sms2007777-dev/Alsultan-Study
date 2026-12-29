import { notifySuccess } from "@/lib/action-feedback";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  Clock3,
  FileText,
  Paperclip,
  RotateCcw,
  Send,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Empty, Loading, Module, SearchField, formatDate } from "@/components/shared-ui";
import { getCaseActions } from "@/lib/school-data";
import {
  adminDeleteCase,
  adminReplyCase,
  adminTransferCase,
  getCaseAttachments,
  getReferralCases,
  getStaffList,
  openCaseAttachment,
  performCaseAction,
  uploadCaseAttachment,
} from "@/lib/people-data";
import type { AppRole, CaseStatus } from "@/lib/school-data";
import { confirmAction } from "@/components/ui/confirm-dialog";
import { ReferralTransferForm, type TransferFormInit } from "@/components/referral-transfer-form";
import { canUseTransferForm, caseActionLabel as actionLabel } from "@/lib/referral-transfer-form";

const statusLabels: Record<CaseStatus, string> = {
  new: "جديدة",
  referred: "محالة",
  with_vice_principal: "لدى وكيل شؤون الطلاب",
  returned_for_completion: "معادة لاستكمال البيانات",
  with_counselor: "لدى الموجه الطلابي",
  in_progress: "قيد المعالجة",
  follow_up: "متابعة",
  awaiting_guardian: "بانتظار ولي الأمر",
  resolved: "معالجة",
  closed: "مغلقة",
};
const typeLabels: Record<string, string> = {
  absence: "غياب",
  morning_lateness: "تأخر صباحي",
  class_lateness: "تأخر عن الحصة",
  behavior_violation: "مخالفة سلوكية",
  other: "مخالفة أخرى",
};
type Referral = Awaited<ReturnType<typeof getReferralCases>>[number];
const isAutoAbsenceCase = (c: Referral) =>
  c.title.startsWith("إحالة غياب متكرر") || c.referral_reason === "تكرار الغياب";

export function ReferralsView({
  userId,
  role,
  roles,
}: {
  userId?: string;
  role?: AppRole;
  roles?: AppRole[];
}) {
  const query = useQuery({
    queryKey: ["referrals"],
    queryFn: getReferralCases,
    refetchInterval: 30000,
  });
  const [filter, setFilter] = useState("all");
  const [gradeFilter, setGradeFilter] = useState("all");
  const [classFilter, setClassFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [studentSearch, setStudentSearch] = useState("");
  const [selected, setSelected] = useState<Referral | null>(null);
  const [transfer, setTransfer] = useState<TransferFormInit | null | undefined>(undefined);
  const canTransfer = canUseTransferForm(roles && roles.length ? roles : role ? [role] : []);
  const gradeOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of query.data ?? []) {
      const gid = c.students?.classes?.grade_id;
      const gname = (c.students?.classes as { grades?: { name: string } } | null)?.grades?.name;
      if (gid && gname && !map.has(gid)) map.set(gid, gname);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [query.data]);
  const classOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of query.data ?? []) {
      const cls = c.students?.classes;
      if (!cls || cls.id === classFilter) continue;
      if (gradeFilter !== "all" && cls.grade_id !== gradeFilter) continue;
      if (!map.has(cls.id)) map.set(cls.id, cls.name);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [query.data, gradeFilter, classFilter]);
  const rows = useMemo(() => {
    let all = query.data ?? [];
    if (filter === "absence")
      all = all.filter((c) => c.case_type === "absence" || isAutoAbsenceCase(c));
    else if (filter === "violations")
      all = all.filter((c) => c.case_type === "behavior_violation" || c.case_type === "other");
    else if (filter === "lateness")
      all = all.filter(
        (c) => c.case_type === "morning_lateness" || c.case_type === "class_lateness",
      );
    else if (filter !== "all")
      all =
        filter === "open"
          ? all.filter((c) => !["resolved", "closed"].includes(c.status))
          : all.filter((c) => c.status === filter);
    if (gradeFilter !== "all")
      all = all.filter((c) => c.students?.classes?.grade_id === gradeFilter);
    if (classFilter !== "all") all = all.filter((c) => c.students?.classes?.id === classFilter);
    if (fromDate || toDate)
      all = all.filter((c) => {
        const day = c.occurred_at.slice(0, 10);
        if (fromDate && day < fromDate) return false;
        if (toDate && day > toDate) return false;
        return true;
      });
    const q = studentSearch.trim();
    if (q)
      all = all.filter(
        (c) => c.students?.full_name.includes(q) || c.students?.classes?.name.includes(q),
      );
    return all;
  }, [query.data, filter, gradeFilter, classFilter, fromDate, toDate, studentSearch]);
  if (query.isLoading) return <Loading />;
  return (
    <Module
      title={role === "teacher" ? "متابعة إحالاتي" : "إدارة الإحالات الطلابية"}
      subtitle="مسار موثق من المعلم إلى وكيل شؤون الطلاب ثم الموجه الطلابي"
      {...(canTransfer
        ? {
            actions: (
              <Button onClick={() => setTransfer(null)}>
                <FileText className="size-4" />
                نموذج تحويل طالب لوكيل شؤون الطلاب
              </Button>
            ),
          }
        : {})}
    >
      <div className="student-referral-filters mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
          <Select
            value={classFilter}
            onValueChange={setClassFilter}
            disabled={gradeFilter === "all" && !classOptions.length}
          >
            <SelectTrigger className="mt-2">
              <SelectValue placeholder="اختر الفصل" />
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
        <div className="sm:col-span-2">
          <Label>البحث بالطالب أو الفصل</Label>
          <SearchField
            className="mt-2"
            value={studentSearch}
            onChange={setStudentSearch}
            placeholder="اكتب اسم الطالب أو الفصل"
          />
        </div>
        {(gradeFilter !== "all" || classFilter !== "all" || fromDate || toDate) && (
          <div className="flex items-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setGradeFilter("all");
                setClassFilter("all");
                setFromDate("");
                setToDate("");
              }}
            >
              <RotateCcw className="size-4" />
              مسح التصفية
            </Button>
          </div>
        )}
      </div>
      <Tabs value={filter} onValueChange={setFilter} dir="rtl" className="mb-5">
        <TabsList className="student-referral-tabs flex h-auto flex-wrap">
          <TabsTrigger value="all">الكل</TabsTrigger>
          <TabsTrigger value="absence">🚨 إحالات الغياب</TabsTrigger>
          <TabsTrigger value="violations">⚠️ إحالات المخالفات</TabsTrigger>
          <TabsTrigger value="lateness">⏰ إحالات التأخر</TabsTrigger>
          <TabsTrigger value="open">المفتوحة</TabsTrigger>
          <TabsTrigger value="with_vice_principal">لدى الوكيل</TabsTrigger>
          <TabsTrigger value="with_counselor">لدى الموجه</TabsTrigger>
          <TabsTrigger value="returned_for_completion">معادة</TabsTrigger>
          <TabsTrigger value="resolved">معالجة</TabsTrigger>
          <TabsTrigger value="closed">مغلقة</TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="grid gap-3">
        {rows.map((c) => (
          <button
            type="button"
            key={c.id}
            onClick={() => setSelected(c)}
            className="student-referral-item grid gap-3 rounded-lg border bg-card p-4 text-right transition hover:border-primary md:grid-cols-[1fr_auto] md:items-center"
          >
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-bold">{c.title}</p>
                <Badge variant="outline">{typeLabels[c.case_type] ?? c.case_type}</Badge>
                {isAutoAbsenceCase(c) && <Badge variant="destructive">تلقائية — النظام</Badge>}
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {c.students?.full_name} · {c.students?.classes?.grades?.name} /{" "}
                {c.students?.classes?.name} · {formatDate(c.occurred_at)} ·{" "}
                <span className="font-medium text-foreground">
                  المعلم المدخل: {c.referrer?.full_name ?? "النظام"}
                </span>
              </p>
              <p className="mt-2 line-clamp-2 text-sm">{c.problem_details}</p>
            </div>
            <Badge>{statusLabels[c.status]}</Badge>
          </button>
        ))}
        {!rows.length && (
          <Empty title="لا توجد إحالات" subtitle="لا توجد حالات مطابقة للتصفية الحالية." />
        )}
      </div>
      {selected && (
        <ReferralDialog
          item={selected}
          {...(userId ? { userId } : {})}
          {...(role ? { role } : {})}
          roles={roles && roles.length ? roles : role ? [role] : []}
          close={() => setSelected(null)}
          {...(canTransfer
            ? {
                openTransfer: (init: TransferFormInit) => {
                  setSelected(null);
                  setTransfer(init);
                },
              }
            : {})}
        />
      )}
      {transfer !== undefined && (
        <ReferralTransferForm
          {...(userId ? { userId } : {})}
          cases={query.data ?? []}
          init={transfer}
          close={() => setTransfer(undefined)}
        />
      )}
    </Module>
  );
}

function ReferralDialog({
  item,
  userId,
  role,
  roles,
  close,
  openTransfer,
}: {
  item: Referral;
  userId?: string;
  role?: AppRole;
  roles?: AppRole[];
  close: () => void;
  openTransfer?: (init: TransferFormInit) => void;
}) {
  const qc = useQueryClient();
  const actions = useQuery({
    queryKey: ["case-actions", item.id],
    queryFn: () => getCaseActions(item.id),
  });
  const attachments = useQuery({
    queryKey: ["case-attachments", item.id],
    queryFn: () => getCaseAttachments(item.id),
  });
  const staff = useQuery({ queryKey: ["staff-list"], queryFn: getStaffList });
  const [action, setAction] = useState("");
  const [notes, setNotes] = useState("");
  const [assignee, setAssignee] = useState("");
  const [guidance, setGuidance] = useState("");
  const [guardian, setGuardian] = useState("");
  const [plan, setPlan] = useState("");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState("");
  const [transferTo, setTransferTo] = useState("");
  const [deleteReason, setDeleteReason] = useState("");
  const counselors = (staff.data ?? []).filter((s) => s.roles.includes("counselor"));
  const activeRoles = roles && roles.length ? roles : role ? [role] : [];
  const isAdmin = activeRoles.includes("main_admin") || activeRoles.includes("principal");
  const closedCase = item.status === "closed";
  const optionsFor = (r: AppRole) => {
    if (closedCase) return [] as { v: string; l: string }[];
    if (r === "teacher")
      return item.status === "returned_for_completion"
        ? [{ v: "resubmitted", l: "استكمال البيانات وإعادة الإرسال" }]
        : [];
    if (r === "vice_principal" || r === "main_admin" || r === "principal")
      return [
        ...(item.status === "with_vice_principal"
          ? [{ v: "acknowledged", l: "تأكيد الاستلام" }]
          : []),
        { v: "returned_for_completion", l: "إعادة للمعلم" },
        { v: "escalated_to_counselor", l: "تصعيد للموجه" },
        { v: "follow_up", l: "متابعة" },
        { v: "awaiting_guardian", l: "بانتظار ولي الأمر" },
        { v: "resolved", l: "تسجيل المعالجة" },
        { v: "closed", l: "إغلاق الحالة" },
      ];
    if (r === "counselor")
      return [
        { v: "follow_up", l: "متابعة" },
        { v: "awaiting_guardian", l: "بانتظار ولي الأمر" },
        { v: "returned_to_vice_principal", l: "إعادة للوكيل" },
        { v: "resolved", l: "تسجيل المعالجة" },
      ];
    return [] as { v: string; l: string }[];
  };
  const options = activeRoles
    .flatMap(optionsFor)
    .filter((o, index, list) => list.findIndex((x) => x.v === o.v) === index);
  const notesPlaceholder =
    action === "resolved"
      ? "الإجراء النهائي (مطلوب)"
      : action === "returned_for_completion"
        ? "سبب الإعادة للمعلم (مطلوب)"
        : action === "closed"
          ? "ملاحظة الإغلاق (تُستخدم كإجراء نهائي إن لم يُسجَّل)"
          : action === "awaiting_guardian"
            ? "تفاصيل التواصل مع ولي الأمر (مطلوب)"
            : "الملاحظات وسبب الإجراء";
  async function save() {
    if (!action) {
      toast.error("اختر الإجراء");
      return;
    }
    if (action === "escalated_to_counselor" && !assignee) {
      toast.error("اختر الموجه الطلابي");
      return;
    }
    if (action === "resolved" && !notes.trim()) {
      toast.error("اكتب الإجراء النهائي قبل الحفظ");
      return;
    }
    if (action === "returned_for_completion" && !notes.trim()) {
      toast.error("اكتب سبب الإعادة للمعلم");
      return;
    }
    if (action === "awaiting_guardian" && !notes.trim() && !guardian.trim()) {
      toast.error("اكتب تفاصيل التواصل مع ولي الأمر");
      return;
    }
    if (action === "closed" && !notes.trim() && !item.final_action) {
      toast.error("سجّل الإجراء النهائي قبل الإغلاق");
      return;
    }
    setBusy(true);
    try {
      await performCaseAction({
        caseId: item.id,
        actionType: action,
        notes,
        assigneeId: assignee,
        guidanceAction: guidance,
        guardianContact: guardian,
        treatmentPlan: plan,
      });
      notifySuccess("تم حفظ الإجراء وإرسال التنبيه");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["referrals"] }),
        qc.invalidateQueries({ queryKey: ["dashboard"] }),
        qc.invalidateQueries({ queryKey: ["case-actions", item.id] }),
      ]);
      close();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر حفظ الإجراء");
    } finally {
      setBusy(false);
    }
  }
  async function run(fn: () => Promise<void>, ok: string, fail: string, shouldClose: boolean) {
    setBusy(true);
    try {
      await fn();
      notifySuccess(ok);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["referrals"] }),
        qc.invalidateQueries({ queryKey: ["dashboard"] }),
        qc.invalidateQueries({ queryKey: ["case-actions", item.id] }),
      ]);
      if (shouldClose) close();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : fail);
    } finally {
      setBusy(false);
    }
  }
  async function doReply() {
    if (!reply.trim()) {
      toast.error("اكتب نص الرد");
      return;
    }
    await run(() => adminReplyCase(item.id, reply), "تم إرسال الرد", "تعذر إرسال الرد", false);
    setReply("");
  }
  async function doTransfer() {
    if (!transferTo) {
      toast.error("اختر الموظف المحوّل إليه");
      return;
    }
    await run(
      () => adminTransferCase(item.id, transferTo, notes),
      "تم تحويل الإحالة",
      "تعذر تحويل الإحالة",
      true,
    );
  }
  async function doDelete() {
    if (
      !(await confirmAction({
        destructive: true,
        title: "سيتم حذف الإحالة وسجلها ومرفقاتها نهائيًا. هل أنت متأكد؟",
      }))
    )
      return;
    await run(
      () => adminDeleteCase(item.id, deleteReason),
      "تم حذف الإحالة",
      "تعذر حذف الإحالة",
      true,
    );
  }
  async function upload(file: File) {
    if (!userId) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error("الحد الأقصى للمرفق 10 ميجابايت");
      return;
    }
    try {
      await uploadCaseAttachment({
        caseId: item.id,
        studentId: item.student_id,
        ownerId: userId,
        file,
      });
      notifySuccess("تم رفع المرفق");
      qc.invalidateQueries({ queryKey: ["case-attachments", item.id] });
    } catch {
      toast.error("تعذر رفع المرفق");
    }
  }
  return (
    <Dialog open onOpenChange={close}>
      <DialogContent dir="rtl" className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{item.title}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 rounded-lg border bg-muted/40 p-4 sm:grid-cols-2">
          <Info label="الطالب" value={item.students?.full_name ?? "—"} />
          <Info label="الحالة" value={statusLabels[item.status]} />
          <Info label="نوع الحالة" value={typeLabels[item.case_type] ?? item.case_type} />
          <Info
            label="وقت الواقعة"
            value={new Intl.DateTimeFormat("ar-SA", {
              dateStyle: "medium",
              timeStyle: "short",
            }).format(new Date(item.occurred_at))}
          />
          <Info label="المعلم المحيل" value={item.referrer?.full_name ?? "—"} />
          <Info label="المسؤول الحالي" value={item.assignee?.full_name ?? "—"} />
        </div>
        <div>
          <h3 className="mb-3 font-bold">تفاصيل الحالة</h3>
          <p className="text-sm">{item.problem_details || item.description}</p>
          {item.referrer_action && (
            <p className="mt-2 text-sm">
              <b>إجراء المعلم:</b> {item.referrer_action}
            </p>
          )}
          {openTransfer && ["behavior_violation", "other"].includes(item.case_type) && (
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() =>
                openTransfer({
                  studentId: item.student_id,
                  caseId: item.id,
                  occurredAt: item.occurred_at,
                })
              }
            >
              <FileText className="size-4" />
              فتح نموذج التحويل لوكيل شؤون الطلاب
            </Button>
          )}
        </div>
        <ClosureSummary actions={actions.data ?? []} staff={staff.data ?? []} item={item} />
        <div>
          <h3 className="mb-3 font-bold">الخط الزمني</h3>
          <div className="space-y-3">
            {(actions.data ?? []).map((a) => (
              <div key={a.id} className="border-r-2 border-primary pr-4">
                <div className="flex flex-wrap justify-between gap-2">
                  <p className="font-medium">{actionLabel(a.action_type)}</p>
                  <time className="text-xs text-muted-foreground">
                    {new Intl.DateTimeFormat("ar-SA", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }).format(new Date(a.created_at))}
                  </time>
                </div>
                <p className="text-xs text-muted-foreground">{a.profiles?.full_name ?? "النظام"}</p>
                {a.notes && <p className="mt-1 text-sm">{a.notes}</p>}
                {a.guidance_action && (
                  <p className="text-sm">
                    <b>الإجراء الإرشادي:</b> {a.guidance_action}
                  </p>
                )}
                {a.guardian_contact && (
                  <p className="text-sm">
                    <b>التواصل:</b> {a.guardian_contact}
                  </p>
                )}
                {a.treatment_plan && (
                  <p className="text-sm">
                    <b>الخطة:</b> {a.treatment_plan}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
        <div>
          <h3 className="mb-2 font-bold">الشواهد والمرفقات</h3>
          <div className="flex flex-wrap gap-2">
            {attachments.data?.map((a) => (
              <Button
                key={a.id}
                variant="outline"
                size="sm"
                onClick={() => openCaseAttachment(a.storage_path)}
              >
                <FileText className="size-4" />
                {a.file_name}
              </Button>
            ))}
            <Label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm">
              <Paperclip className="size-4" />
              إضافة مرفق
              <Input
                type="file"
                className="hidden"
                accept="image/*,.pdf,.doc,.docx"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) upload(file);
                }}
              />
            </Label>
          </div>
        </div>
        {options.length > 0 && (
          <div className="space-y-3 border-t pt-4">
            <Label>الإجراء التالي</Label>
            <Select value={action} onValueChange={setAction}>
              <SelectTrigger>
                <SelectValue placeholder="اختر الإجراء" />
              </SelectTrigger>
              <SelectContent>
                {options.map((o) => (
                  <SelectItem key={o.v} value={o.v}>
                    {o.l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {action === "escalated_to_counselor" && (
              <Select value={assignee} onValueChange={setAssignee}>
                <SelectTrigger>
                  <SelectValue placeholder="اختر الموجه الطلابي" />
                </SelectTrigger>
                <SelectContent>
                  {counselors.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Textarea
              placeholder={notesPlaceholder}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
            {activeRoles.includes("counselor") && (
              <>
                <Textarea
                  placeholder="الإجراء الإرشادي"
                  value={guidance}
                  onChange={(e) => setGuidance(e.target.value)}
                />
                <Textarea
                  placeholder="تفاصيل التواصل مع ولي الأمر"
                  value={guardian}
                  onChange={(e) => setGuardian(e.target.value)}
                />
                <Textarea
                  placeholder="الخطة العلاجية أو الإرشادية"
                  value={plan}
                  onChange={(e) => setPlan(e.target.value)}
                />
              </>
            )}
            <Button onClick={save} disabled={busy}>
              {action === "returned_for_completion" ? (
                <RotateCcw />
              ) : action === "closed" ? (
                <CheckCircle2 />
              ) : action === "escalated_to_counselor" ? (
                <Send />
              ) : (
                <Clock3 />
              )}
              {busy ? "جارٍ الحفظ..." : "حفظ الإجراء"}
            </Button>
          </div>
        )}
        {options.length === 0 && !isAdmin && (
          <div className="flex items-center gap-2 rounded-lg bg-muted p-3 text-sm">
            <AlertCircle className="size-4" />
            يمكنك متابعة الإحالة والخط الزمني، ولا يوجد إجراء مطلوب منك الآن.
          </div>
        )}
        {isAdmin && (
          <div className="space-y-3 border-t pt-4">
            <h3 className="font-bold">صلاحيات الإدارة</h3>
            <div className="space-y-2">
              <Label>الرد على الإحالة</Label>
              <Textarea
                placeholder="اكتب رد الإدارة"
                value={reply}
                onChange={(e) => setReply(e.target.value)}
              />
              <Button variant="secondary" disabled={busy} onClick={doReply}>
                <Send className="size-4" />
                إرسال الرد
              </Button>
            </div>
            <div className="space-y-2">
              <Label>تحويل الإحالة</Label>
              <Select value={transferTo} onValueChange={setTransferTo}>
                <SelectTrigger>
                  <SelectValue placeholder="اختر الوكيل أو الموجه" />
                </SelectTrigger>
                <SelectContent>
                  {(staff.data ?? []).map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button variant="secondary" disabled={busy} onClick={doTransfer}>
                <RotateCcw className="size-4" />
                تحويل
              </Button>
            </div>
            <div className="space-y-2">
              <Label>حذف الإحالة نهائيًا</Label>
              <Input
                placeholder="سبب الحذف (اختياري)"
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
              />
              <Button variant="destructive" disabled={busy} onClick={doDelete}>
                <Trash2 className="size-4" />
                حذف الإحالة
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-medium">{value}</p>
    </div>
  );
}

type CaseAction = Awaited<ReturnType<typeof getCaseActions>>[number];
type StaffMember = Awaited<ReturnType<typeof getStaffList>>[number];
const stageMeta = [
  {
    key: "vice_principal" as AppRole,
    title: "ما قام به وكيل شؤون الطلاب",
    empty: "لم يسجّل وكيل شؤون الطلاب أي إجراء بعد.",
  },
  {
    key: "counselor" as AppRole,
    title: "ما قام به الموجه الطلابي",
    empty: "لم تُحوّل الإحالة إلى الموجه الطلابي بعد.",
  },
];

function ClosureSummary({
  actions,
  staff,
  item,
}: {
  actions: CaseAction[];
  staff: StaffMember[];
  item: Referral;
}) {
  const rolesById = new Map(staff.map((s) => [s.id, s.roles]));
  const dateOf = (value: string) =>
    new Intl.DateTimeFormat("ar-SA", { dateStyle: "medium", timeStyle: "short" }).format(
      new Date(value),
    );
  const done = (role: AppRole) =>
    actions.filter((a) => (rolesById.get(a.actor_id) ?? []).includes(role));
  const closed = item.status === "closed" || item.status === "resolved";
  return (
    <div className="rounded-xl border bg-muted/30 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold">سير معالجة الإحالة حتى الإغلاق</h3>
        <Badge variant={closed ? "default" : "outline"}>
          {closed
            ? `اكتملت المعالجة · ${statusLabels[item.status]}`
            : `قيد المعالجة · ${statusLabels[item.status]}`}
        </Badge>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {stageMeta.map((stage) => {
          const list = done(stage.key);
          return (
            <div key={stage.key} className="rounded-lg border bg-card p-3">
              <p className="mb-2 text-sm font-bold">{stage.title}</p>
              {list.length ? (
                <ol className="space-y-2">
                  {list.map((a, index) => (
                    <li key={a.id} className="rounded-md bg-muted/50 p-2 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-medium">
                          {index + 1}. {actionLabel(a.action_type)}
                        </span>
                        <time className="text-[11px] text-muted-foreground">
                          {dateOf(a.created_at)}
                        </time>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {a.profiles?.full_name ?? "—"}
                      </p>
                      {a.notes && <p className="mt-1">{a.notes}</p>}
                      {a.guidance_action && (
                        <p>
                          <b>الإجراء الإرشادي:</b> {a.guidance_action}
                        </p>
                      )}
                      {a.guardian_contact && (
                        <p>
                          <b>التواصل مع ولي الأمر:</b> {a.guardian_contact}
                        </p>
                      )}
                      {a.treatment_plan && (
                        <p>
                          <b>الخطة العلاجية:</b> {a.treatment_plan}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted-foreground">{stage.empty}</p>
              )}
            </div>
          );
        })}
      </div>
      {item.final_action && (
        <p className="mt-3 rounded-lg border bg-card p-3 text-sm">
          <b>الإجراء النهائي المعتمد:</b> {item.final_action}
        </p>
      )}
    </div>
  );
}
