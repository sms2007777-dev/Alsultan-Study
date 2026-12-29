import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileDown, FilePlus2, Printer, RotateCcw, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { confirmAction } from "@/components/ui/confirm-dialog";
import { notifySuccess } from "@/lib/action-feedback";
import {
  PERIOD_OPTIONS,
  formatHijriDateFromIso,
  resolveHijriYearLabel,
} from "@/lib/behavior-forms";
import { downloadFormHtmlPdf, printFormHtml } from "@/lib/behavior-forms-export";
import { getBehaviorFormLookups } from "@/lib/behavior-forms-data";
import { getLetterhead, defaultMinistryLogoUrl } from "@/lib/letterhead";
import { getStaffList } from "@/lib/people-data";
import { withSelectedPrintFont } from "@/lib/print-font";
import { getCaseActions } from "@/lib/school-data";
import {
  deleteTransferEntry,
  getTransferEntries,
  getTransferStudents,
  saveTransferEntry,
  type TransferEntry,
} from "@/lib/referral-transfer-data";
import {
  TRANSFER_FORM_CODE,
  TRANSFER_FORM_TITLE,
  TRANSFER_NOTES,
  TRANSFER_REASONS,
  buildTransferFormHtml,
  matchCaseForViolation,
  mergeTransferValues,
  transferValuesFromCaseActions,
  transferValuesFromViolation,
  type TransferFormValues,
} from "@/lib/referral-transfer-form";

type CaseLite = {
  id: string;
  student_id: string;
  case_type: string;
  occurred_at: string;
  title: string;
};
export type TransferFormInit = { studentId: string; caseId?: string; occurredAt?: string };

const todayIso = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(new Date());
const field =
  "w-full min-w-0 rounded-none border-0 border-b border-dotted border-foreground/60 px-1 py-1 text-sm outline-hidden focus:border-primary focus:bg-primary/5";
const NONE = "none";

export function ReferralTransferForm({
  userId,
  cases,
  init,
  close,
}: {
  userId?: string;
  cases: readonly CaseLite[];
  init?: TransferFormInit | null;
  close: () => void;
}) {
  const qc = useQueryClient();
  const students = useQuery({ queryKey: ["transfer-form-students"], queryFn: getTransferStudents });
  const entries = useQuery({ queryKey: ["transfer-form-entries"], queryFn: getTransferEntries });
  const head = useQuery({ queryKey: ["letterhead"], queryFn: getLetterhead });
  const lookups = useQuery({
    queryKey: ["behavior-form-lookups"],
    queryFn: getBehaviorFormLookups,
  });
  const staff = useQuery({ queryKey: ["staff-list"], queryFn: getStaffList });

  const [grade, setGrade] = useState("all");
  const [cls, setCls] = useState("all");
  const [studentId, setStudentId] = useState(init?.studentId ?? "");
  const [violationId, setViolationId] = useState("");
  const [pickedInit, setPickedInit] = useState(false);
  const [manual, setManual] = useState<TransferFormValues>({});
  const [entryId, setEntryId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const all = students.data ?? [];
  const student = all.find((s) => s.id === studentId) ?? null;
  // Opened from a referral: start on the violation that created it.
  if (init && !pickedInit && student) {
    setPickedInit(true);
    const at = init.occurredAt ? new Date(init.occurredAt).getTime() : NaN;
    const hit =
      student.violations.find((v) => new Date(v.occurredAt).getTime() === at) ??
      student.violations[0];
    if (hit) setViolationId(hit.id);
  }
  const violation = student?.violations.find((v) => v.id === violationId) ?? null;
  const linkedCase = useMemo(() => {
    if (!violation) return null;
    const direct = init?.caseId
      ? cases.find((c) => c.id === init.caseId && c.student_id === violation.studentId)
      : null;
    const matched = matchCaseForViolation(cases, violation);
    return (
      matched ??
      (direct && new Date(direct.occurred_at).getTime() === new Date(violation.occurredAt).getTime()
        ? direct
        : null)
    );
  }, [cases, violation, init?.caseId]);
  const actions = useQuery({
    queryKey: ["case-actions", linkedCase?.id],
    queryFn: () => getCaseActions(linkedCase?.id ?? ""),
    enabled: Boolean(linkedCase),
  });

  const grades = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of all) if (s.gradeId && !m.has(s.gradeId)) m.set(s.gradeId, s.gradeName);
    return [...m];
  }, [all]);
  const classes = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of all)
      if (s.classId && (grade === "all" || s.gradeId === grade) && !m.has(s.classId))
        m.set(s.classId, grade === "all" ? s.grade : s.className);
    return [...m];
  }, [all, grade]);
  const shown = all.filter(
    (s) => (grade === "all" || s.gradeId === grade) && (cls === "all" || s.classId === cls),
  );

  const auto = useMemo<TransferFormValues>(() => {
    if (!student) return {};
    const rolesById = new Map((staff.data ?? []).map((s) => [s.id, s.roles as string[]]));
    const fromCase =
      linkedCase && actions.data
        ? transferValuesFromCaseActions(
            actions.data.map((a) => ({
              actionType: a.action_type,
              actorName: a.profiles?.full_name ?? "",
              actorRoles: rolesById.get(a.actor_id) ?? [],
              notes: a.notes,
              guidanceAction: a.guidance_action,
              guardianContact: a.guardian_contact,
              treatmentPlan: a.treatment_plan,
              createdAt: a.created_at,
            })),
          )
        : {};
    return {
      ...transferValuesFromViolation({ name: student.name, grade: student.grade }, violation),
      ...fromCase,
    };
  }, [student, violation, linkedCase, actions.data, staff.data]);
  const values = mergeTransferValues(auto, manual);
  const text = (k: string) => (typeof values[k] === "string" ? (values[k] as string) : "");
  const set = (k: string, v: string | boolean) => setManual((m) => ({ ...m, [k]: v }));
  const isAuto = (k: string) =>
    !(k in manual) && auto[k] !== undefined && auto[k] !== "" && auto[k] !== false;

  function pickStudent(id: string) {
    setStudentId(id);
    setViolationId("");
    setManual({});
    setEntryId(null);
  }
  function pickViolation(id: string) {
    setViolationId(id === NONE ? "" : id);
    setManual({});
    setEntryId(null);
  }
  function blank() {
    setStudentId("");
    setViolationId("");
    setManual({});
    setEntryId(null);
  }
  function openEntry(e: TransferEntry) {
    const sid =
      typeof e.values["__studentId"] === "string" ? e.values["__studentId"] : (e.studentId ?? "");
    const vid = typeof e.values["__violationId"] === "string" ? e.values["__violationId"] : "";
    setGrade("all");
    setCls("all");
    setStudentId(sid);
    setViolationId(vid);
    const saved: TransferFormValues = {};
    for (const [k, v] of Object.entries(e.values)) if (!k.startsWith("__")) saved[k] = v;
    setManual(saved);
    setEntryId(e.id);
    toast.info("تم فتح النسخة المحفوظة");
  }

  const school = {
    edara: head.data?.educationDirectorate ?? "",
    school: head.data?.schoolName ?? "",
    logo: head.data?.ministryLogoUrl ?? defaultMinistryLogoUrl,
    year: resolveHijriYearLabel(head.data?.academicYear ?? ""),
  };
  const html = (v: TransferFormValues) => withSelectedPrintFont(buildTransferFormHtml(school, v));
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر تجهيز النموذج");
    } finally {
      setBusy(false);
    }
  }

  const save = useMutation({
    mutationFn: async () => {
      if (!userId || !head.data?.schoolId) throw new Error("تعذر تحديد المدرسة أو المستخدم");
      if (!text("studentName").trim()) throw new Error("اختر الطالب أو اكتب اسمه قبل الحفظ");
      return saveTransferEntry({
        id: entryId,
        schoolId: head.data.schoolId,
        studentId: studentId || null,
        entryDate: todayIso(),
        createdBy: userId,
        values: { ...values, __studentId: studentId, __violationId: violationId },
      });
    },
    onSuccess: (id) => {
      setEntryId(id);
      notifySuccess("تم حفظ النموذج");
      qc.invalidateQueries({ queryKey: ["transfer-form-entries"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "تعذر حفظ النموذج"),
  });
  const remove = useMutation({
    mutationFn: deleteTransferEntry,
    onSuccess: (_d, id) => {
      if (id === entryId) setEntryId(null);
      notifySuccess("تم حذف النسخة");
      qc.invalidateQueries({ queryKey: ["transfer-form-entries"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "تعذر حذف النسخة"),
  });

  const withCurrent = (list: string[], current: string) =>
    current && !list.includes(current) ? [current, ...list] : list;
  const teachers = withCurrent(lookups.data?.teachers ?? [], text("teacherName"));
  const subjects = withCurrent(lookups.data?.subjects ?? [], text("subject"));
  const periods = withCurrent(PERIOD_OPTIONS(7), text("period"));
  const agents = withCurrent(
    (staff.data ?? []).filter((s) => s.roles.includes("vice_principal")).map((s) => s.full_name),
    text("agentName"),
  );
  const counselors = withCurrent(
    (staff.data ?? []).filter((s) => s.roles.includes("counselor")).map((s) => s.full_name),
    text("counselorName"),
  );
  const today = formatHijriDateFromIso(todayIso());
  const saved = (entries.data ?? []).filter((e) => !studentId || e.studentId === studentId);

  const pick = (k: string, label: string, options: string[]) => (
    <select
      aria-label={label}
      className={`${field} ${isAuto(k) ? "bg-emerald-100 dark:bg-emerald-950/40" : "bg-transparent"}`}
      value={text(k)}
      onChange={(e) => set(k, e.target.value)}
    >
      <option value="">— يُعبأ يدويًا —</option>
      {options.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );
  const dateField = (k: string, label: string) => (
    <span className="flex min-w-0 items-end gap-1">
      <input
        aria-label={label}
        className={`${field} ${isAuto(k) ? "bg-emerald-100 dark:bg-emerald-950/40" : "bg-transparent"}`}
        value={text(k)}
        placeholder={`/   / ${school.year}هـ`}
        onChange={(e) => set(k, e.target.value)}
      />
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="h-7 shrink-0 px-2 text-xs"
        onClick={() => set(k, today)}
      >
        اليوم
      </Button>
    </span>
  );
  const area = (k: string, label: string) => (
    <textarea
      aria-label={label}
      rows={3}
      className={`w-full rounded-md border border-dotted border-foreground/60 p-2 text-sm leading-7 outline-hidden focus:border-primary ${isAuto(k) ? "bg-emerald-100 dark:bg-emerald-950/40" : "bg-transparent"}`}
      value={text(k)}
      placeholder="يُترك فارغًا للتعبئة اليدوية بعد الطباعة"
      onChange={(e) => set(k, e.target.value)}
    />
  );

  return (
    <Dialog open onOpenChange={close}>
      <DialogContent dir="rtl" className="max-h-[94vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>نموذج {TRANSFER_FORM_TITLE}</DialogTitle>
          <DialogDescription>
            اختر الطالب ثم المخالفة فتنعكس البيانات تلقائيًا، ويمكن تعديل أي خانة أو تركها فارغة
            للتعبئة اليدوية بعد الطباعة.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 rounded-lg border bg-muted/40 p-3 sm:grid-cols-2">
          <div>
            <Label>الصف</Label>
            <Select
              value={grade}
              onValueChange={(v) => {
                setGrade(v);
                setCls("all");
              }}
            >
              <SelectTrigger className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الصفوف</SelectItem>
                {grades.map(([id, name]) => (
                  <SelectItem key={id} value={id}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>الفصل</Label>
            <Select value={cls} onValueChange={setCls}>
              <SelectTrigger className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الفصول</SelectItem>
                {classes.map(([id, name]) => (
                  <SelectItem key={id} value={id}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>الطالب (ممن رُصدت عليهم مخالفات)</Label>
            <Select value={studentId} onValueChange={pickStudent}>
              <SelectTrigger className="mt-1" aria-label="اختيار الطالب">
                <SelectValue
                  placeholder={
                    students.isLoading ? "جارٍ التحميل..." : `اختر الطالب (${shown.length})`
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {(student && !shown.includes(student) ? [student, ...shown] : shown).map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name} — {s.grade} ({s.violations.length})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>المخالفة المرصودة</Label>
            <Select value={violationId || NONE} onValueChange={pickViolation} disabled={!student}>
              <SelectTrigger className="mt-1" aria-label="اختيار المخالفة">
                <SelectValue placeholder="اختر المخالفة" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>بدون مخالفة محددة</SelectItem>
                {(student?.violations ?? []).map((v) => (
                  <SelectItem key={v.id} value={v.id}>
                    {formatHijriDateFromIso(v.occurredAt)} · {v.category}
                    {v.teacherName ? ` · ${v.teacherName}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {violation && (
            <p className="text-xs text-muted-foreground sm:col-span-2">
              {linkedCase
                ? "هذه المخالفة مرتبطة بإحالة، وإجراءات الوكيل والموجه المسجلة فيها تنعكس في النموذج."
                : "لا توجد إحالة مرتبطة بهذه المخالفة؛ خانات الوكيل والموجه تُعبأ يدويًا."}{" "}
              الخانات الملونة بالأخضر معبأة تلقائيًا.
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => save.mutate()} disabled={save.isPending}>
            <Save className="size-4" />
            {entryId ? "حفظ التعديل" : "حفظ النموذج"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => run(() => printFormHtml(html(values)))}
          >
            <Printer className="size-4" />
            طباعة
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() =>
              run(() =>
                downloadFormHtmlPdf(
                  html(values),
                  `${TRANSFER_FORM_TITLE}${text("studentName") ? ` - ${text("studentName")}` : ""}.pdf`,
                ),
              )
            }
          >
            <FileDown className="size-4" />
            PDF
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => run(() => printFormHtml(html({})))}
          >
            <FilePlus2 className="size-4" />
            طباعة نموذج فارغ
          </Button>
          {Object.keys(manual).length > 0 && (
            <Button size="sm" variant="ghost" onClick={() => setManual({})}>
              <RotateCcw className="size-4" />
              إعادة التعبئة التلقائية
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={blank}>
            نموذج جديد
          </Button>
        </div>

        <div
          className="rounded-xl border bg-card p-4 text-sm sm:p-6"
          data-testid="transfer-form-sheet"
        >
          <div className="flex flex-wrap justify-between gap-2 text-xs font-bold">
            <span>اسم النموذج : {TRANSFER_FORM_TITLE}</span>
            <span>رمز النموذج : {TRANSFER_FORM_CODE}</span>
          </div>
          <h3 className="my-3 text-center text-xl font-bold text-primary">{TRANSFER_FORM_TITLE}</h3>
          <div className="grid grid-cols-1 border border-foreground/70 sm:grid-cols-2">
            <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center border-b border-foreground/70 sm:border-l">
              <span className="whitespace-nowrap px-2 font-bold">اسم الطالب</span>
              <input
                aria-label="اسم الطالب"
                className={`${field} ${isAuto("studentName") ? "bg-emerald-100 dark:bg-emerald-950/40" : "bg-transparent"}`}
                value={text("studentName")}
                onChange={(e) => set("studentName", e.target.value)}
              />
            </div>
            <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center border-b border-foreground/70">
              <span className="whitespace-nowrap px-2 font-bold">المادة</span>
              {pick("subject", "المادة", subjects)}
            </div>
            <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center border-b border-foreground/70 sm:border-b-0 sm:border-l">
              <span className="whitespace-nowrap px-2 font-bold">الصف</span>
              <input
                aria-label="الصف"
                className={`${field} ${isAuto("grade") ? "bg-emerald-100 dark:bg-emerald-950/40" : "bg-transparent"}`}
                value={text("grade")}
                onChange={(e) => set("grade", e.target.value)}
              />
            </div>
            <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center">
              <span className="whitespace-nowrap px-2 font-bold">الحصة</span>
              {pick("period", "الحصة", periods)}
            </div>
          </div>

          <p className="mt-4 font-bold">● سبب التحويل :</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {TRANSFER_REASONS.slice(0, 4).map((r) => (
              <label key={r.key} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4"
                  checked={values[r.key] === true}
                  onChange={(e) => set(r.key, e.target.checked)}
                />
                {r.label}
              </label>
            ))}
            <label className="flex items-center gap-2 sm:col-span-2">
              <input
                type="checkbox"
                className="size-4 shrink-0"
                checked={values["r_other"] === true}
                onChange={(e) => set("r_other", e.target.checked)}
              />
              <span className="shrink-0">أخرى ( تذكر )</span>
              <input
                aria-label="سبب آخر"
                className={`${field} bg-transparent`}
                value={text("otherReason")}
                onChange={(e) =>
                  setManual((m) => ({
                    ...m,
                    otherReason: e.target.value,
                    ...(e.target.value ? { r_other: true } : {}),
                  }))
                }
              />
            </label>
          </div>

          <p className="mt-4 font-bold">● إيضاح المشكلة :</p>
          <div className="mt-2">{area("problem", "إيضاح المشكلة")}</div>
          <div className="mt-2 grid gap-3 sm:grid-cols-[1.3fr_1fr_1fr]">
            <span className="flex min-w-0 items-end gap-1">
              <b className="shrink-0">اسم المعلم /</b>
              {pick("teacherName", "اسم المعلم", teachers)}
            </span>
            <span className="flex items-end gap-1 text-muted-foreground">
              <b className="shrink-0 text-foreground">التوقيع /</b>
              <span className="flex-1 border-b border-dotted border-foreground/60 text-xs">
                بعد الطباعة
              </span>
            </span>
            <span className="flex min-w-0 items-end gap-1">
              <b className="shrink-0">التاريخ :</b>
              {dateField("teacherDate", "تاريخ المعلم")}
            </span>
          </div>

          <p className="mt-5 font-bold">● ما تم حيال الطالب : ( خاص بوكيل المدرسة ) :</p>
          <div className="mt-2">{area("agentActions", "ما تم حيال الطالب من وكيل المدرسة")}</div>
          <label className="mt-2 flex items-center gap-2">
            <input
              type="checkbox"
              className="size-4"
              checked={values["referredToCounselor"] === true}
              onChange={(e) => set("referredToCounselor", e.target.checked)}
            />
            تمت إحالته إلى الموجه الطلابي.
          </label>
          <div className="mt-2 grid gap-3 sm:grid-cols-[1.3fr_1fr_1fr]">
            <span className="flex min-w-0 items-end gap-1">
              <b className="shrink-0">وكيل المدرسة /</b>
              {pick("agentName", "وكيل المدرسة", agents)}
            </span>
            <span className="flex items-end gap-1 text-muted-foreground">
              <b className="shrink-0 text-foreground">التوقيع /</b>
              <span className="flex-1 border-b border-dotted border-foreground/60 text-xs">
                بعد الطباعة
              </span>
            </span>
            <span className="flex min-w-0 items-end gap-1">
              <b className="shrink-0">التاريخ /</b>
              {dateField("agentDate", "تاريخ الوكيل")}
            </span>
          </div>

          <p className="mt-5 font-bold">● ما تم حيال الطالب : ( خاص بالموجه الطلابي ) :</p>
          <div className="mt-2">
            {area("counselorActions", "ما تم حيال الطالب من الموجه الطلابي")}
          </div>
          <div className="mt-2 grid gap-3 sm:grid-cols-[1.3fr_1fr_1fr]">
            <span className="flex min-w-0 items-end gap-1">
              <b className="shrink-0">الموجه الطلابي /</b>
              {pick("counselorName", "الموجه الطلابي", counselors)}
            </span>
            <span className="flex items-end gap-1 text-muted-foreground">
              <b className="shrink-0 text-foreground">التوقيع /</b>
              <span className="flex-1 border-b border-dotted border-foreground/60 text-xs">
                بعد الطباعة
              </span>
            </span>
            <span className="flex min-w-0 items-end gap-1">
              <b className="shrink-0">التاريخ /</b>
              {dateField("counselorDate", "تاريخ الموجه")}
            </span>
          </div>

          <div className="mt-5 text-xs text-muted-foreground">
            <p className="font-bold text-foreground">● ملاحظات :</p>
            <ol className="mt-1 list-decimal space-y-0.5 pr-6">
              {TRANSFER_NOTES.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ol>
          </div>
        </div>

        <div>
          <h3 className="mb-2 font-bold">
            النماذج المحفوظة{student ? ` للطالب ${student.name}` : ""} ({saved.length})
          </h3>
          <div className="grid gap-2">
            {saved.slice(0, 30).map((e) => (
              <div
                key={e.id}
                className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border p-2 text-sm ${e.id === entryId ? "border-primary" : ""}`}
              >
                <button
                  type="button"
                  className="min-w-0 truncate text-right"
                  onClick={() => openEntry(e)}
                >
                  {e.entryDate} ·{" "}
                  {typeof e.values["studentName"] === "string"
                    ? e.values["studentName"]
                    : e.summary}{" "}
                  · <span className="text-muted-foreground">{e.createdByName}</span>
                </button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="حذف النسخة"
                  disabled={remove.isPending}
                  onClick={async () => {
                    if (
                      await confirmAction({
                        destructive: true,
                        title: "حذف هذه النسخة المحفوظة من النموذج؟",
                      })
                    )
                      remove.mutate(e.id);
                  }}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
            {!saved.length && (
              <p className="rounded-lg border border-dashed p-3 text-center text-sm text-muted-foreground">
                لا توجد نماذج محفوظة بعد.
              </p>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
