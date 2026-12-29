import { notifySuccess } from "@/lib/action-feedback";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, FolderKanban, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import { Empty, Loading, Module, behaviorTypeLabel } from "@/components/shared-ui";
import {
  addCase,
  addPositive,
  addViolation,
  severityLabels,
  type Severity,
} from "@/lib/school-data";
import {
  getBehaviorTypes,
  getClassStudentPoints,
  getMyAssignedClasses,
  getStudentList,
  getViolationRecords,
} from "@/lib/people-data";
import { Badge } from "@/components/ui/badge";

type Kind = "positive" | "violation" | "referral";

export function TeacherWorkspace({ userId }: { userId: string | undefined }) {
  const qc = useQueryClient();
  const assigned = useQuery({
    queryKey: ["my-classes", userId],
    queryFn: () => getMyAssignedClasses(userId!),
    enabled: Boolean(userId),
  });
  const students = useQuery({ queryKey: ["student-list"], queryFn: getStudentList });
  const types = useQuery({ queryKey: ["behavior-types"], queryFn: getBehaviorTypes });
  const [classId, setClassId] = useState("");
  // نقاط طلاب الفصل: الإيجابية والسالبة، وتشمل المخالفات المغلقة، مع تحديث تلقائي
  const pointsQuery = useQuery({
    queryKey: ["class-student-points", classId],
    queryFn: () => getClassStudentPoints(classId),
    enabled: Boolean(classId),
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
  const [dialog, setDialog] = useState<{ kind: Kind; studentId: string; name: string } | null>(
    null,
  );
  // مخالفات المعلم وحالتها لدى الوكيل (تمت المعالجة / محوّلة / مغلقة)
  const myViolations = useQuery({
    queryKey: ["violation-records"],
    queryFn: getViolationRecords,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });

  const myClasses = assigned.data ?? [];
  useEffect(() => {
    if (!classId && myClasses[0]?.class_id) setClassId(myClasses[0].class_id);
  }, [myClasses, classId]);
  const classStudents = (students.data ?? []).filter((s) => s.class_id === classId);

  if (assigned.isLoading || students.isLoading) return <Loading />;
  if (!myClasses.length)
    return (
      <Module title="صفحة المعلم" subtitle="تسجيل الحضور والتأخر والسلوك لفصولك">
        <Empty
          title="لا توجد فصول مسندة لك"
          subtitle="تواصل مع إدارة المدرسة لإسناد الفصول إلى حسابك."
        />
      </Module>
    );

  return (
    <Module title="صفحة المعلم" subtitle="تسجيل الحضور والتأخر والسلوك لطلاب فصولك">
      <div className="mb-5 max-w-sm">
        <Label>الفصل</Label>
        <Select value={classId} onValueChange={setClassId}>
          <SelectTrigger className="mt-2">
            <SelectValue placeholder="اختر الفصل" />
          </SelectTrigger>
          <SelectContent>
            {myClasses.map((a) => (
              <SelectItem key={a.id} value={a.class_id}>
                {a.classes?.name ?? "فصل"}
                {a.is_homeroom ? " · ريادة" : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {classStudents.length === 0 ? (
        <Empty title="لا يوجد طلاب في هذا الفصل" subtitle="أضف الطلاب من صفحة الطلاب." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {classStudents.map((s) => (
            <div key={s.id} className="overflow-hidden rounded-lg border bg-card shadow-sm">
              <div className="brand-teacher-workspace-card-header border-b bg-muted/40 px-4 py-3">
                <p className="break-words text-base font-bold text-card-foreground">
                  {s.full_name}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  رقم الطالب: {s.student_number ?? s.national_id ?? "غير مسجل"}
                </p>
                {(() => {
                  const pt = pointsQuery.data?.get(s.id);
                  if (!pt) return null;
                  return (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[.72rem]">
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 font-bold text-primary">
                        النقاط الحالية: {pt.net}
                      </span>
                      <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-emerald-700 dark:text-emerald-400">
                        إيجابية +{pt.positive + pt.badge}
                      </span>
                      <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-destructive">
                        سالبة −{pt.deduction}
                      </span>
                      {pt.closed > 0 && (
                        <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
                          منها مخالفات مغلقة −{pt.closed}
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>
              <div className="grid gap-2 p-3 sm:grid-cols-3 md:grid-cols-1 lg:grid-cols-3">
                <Button
                  className="w-full justify-start sm:justify-center md:justify-start lg:justify-center"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setDialog({ kind: "positive", studentId: s.id, name: s.full_name })
                  }
                >
                  <Sparkles className="size-4 shrink-0 text-primary" /> السلوك الإيجابي
                </Button>
                <Button
                  className="w-full justify-start sm:justify-center md:justify-start lg:justify-center"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setDialog({ kind: "violation", studentId: s.id, name: s.full_name })
                  }
                >
                  <AlertTriangle className="size-4 shrink-0 text-destructive" /> مخالفة
                </Button>
                <Button
                  className="w-full justify-start sm:justify-center md:justify-start lg:justify-center"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setDialog({ kind: "referral", studentId: s.id, name: s.full_name })
                  }
                >
                  <FolderKanban className="size-4 shrink-0" /> إحالة
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {(() => {
        const mine = (myViolations.data ?? [])
          .filter((v) => v.reported_by === userId && !v.is_cancelled)
          .slice(0, 12);
        if (!mine.length) return null;
        return (
          <section className="mt-8">
            <h3 className="mb-3 font-bold">حالة مخالفاتك لدى وكيل شؤون الطلاب</h3>
            <div className="grid gap-3 md:grid-cols-2">
              {mine.map((v) => (
                <div key={v.id} className="rounded-xl border bg-card p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold">{v.students?.full_name ?? "طالب"}</p>
                    <Badge
                      variant={
                        v.status === "closed"
                          ? "secondary"
                          : v.status === "referred"
                            ? "default"
                            : v.status === "resolved"
                              ? "secondary"
                              : "outline"
                      }
                    >
                      {v.status === "closed"
                        ? "تم الإغلاق"
                        : v.status === "referred"
                          ? "محوّلة للموجه الطلابي"
                          : v.status === "resolved"
                            ? "تمت المعالجة"
                            : "بانتظار رد الوكيل"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {v.category} · حسم {v.deduction_points ?? 0} ·{" "}
                    {new Date(v.occurred_at).toLocaleDateString("ar-SA")}
                  </p>
                  {v.resolution && (
                    <p className="mt-2 text-sm">
                      <b>رد الوكيل:</b> {v.resolution}
                    </p>
                  )}
                  {v.status === "closed" && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      المخالفة مغلقة ويبقى حسمها محتسبًا في النقاط الصافية للطالب.
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        );
      })()}

      {dialog && (
        <RecordDialog
          entry={dialog}
          classId={classId}
          userId={userId}
          types={types.data ?? []}
          close={() => setDialog(null)}
          onSaved={() => {
            qc.invalidateQueries({ queryKey: ["dashboard"] });
            qc.invalidateQueries({ queryKey: ["boards"] });
            qc.invalidateQueries({ queryKey: ["positive-records"] });
            qc.invalidateQueries({ queryKey: ["violation-records"] });
            qc.invalidateQueries({ queryKey: ["class-student-points"] });
            setDialog(null);
          }}
        />
      )}
    </Module>
  );
}

function RecordDialog({
  entry,
  classId,
  userId,
  types,
  close,
  onSaved,
}: {
  entry: { kind: Kind; studentId: string; name: string };
  classId: string;
  userId: string | undefined;
  types: Awaited<ReturnType<typeof getBehaviorTypes>>;
  close: () => void;
  onSaved: () => void;
}) {
  const positiveTypes = types.filter((t) => t.kind === "positive" && t.is_active);
  const violationTypes = types.filter((t) => t.kind === "violation" && t.is_active);
  const [category, setCategory] = useState(
    entry.kind === "positive" ? (positiveTypes[0]?.name ?? "") : (violationTypes[0]?.name ?? ""),
  );
  const [points, setPoints] = useState(Math.min(5, positiveTypes[0]?.points ?? 5));
  const [severity, setSeverity] = useState<Severity>(violationTypes[0]?.severity ?? "medium");
  const [notes, setNotes] = useState("");
  const [manualViolation, setManualViolation] = useState("");
  const [caseType, setCaseType] = useState("other");
  const [occurredAt, setOccurredAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [busy, setBusy] = useState(false);

  const titles: Record<Kind, string> = {
    positive: "سلوك إيجابي",
    violation: "مخالفة",
    referral: "إحالة لوكيل شؤون الطلاب",
  };

  // قاعدة الإجراءات قبل التحويل: الدرجة الأولى ثلاثة إجراءات، الدرجة الثانية إجراءان
  const prior = useQuery({ queryKey: ["violation-records"], queryFn: getViolationRecords });
  const currentDegree = violationTypes.find((t) => t.name === category)?.violation_degree ?? 1;
  const requiredActions = currentDegree === 1 ? 3 : currentDegree === 2 ? 2 : 0;
  const actionNumber =
    (prior.data ?? []).filter(
      (r) =>
        r.student_id === entry.studentId &&
        !r.is_cancelled &&
        (r.violation_degree ?? 1) === currentDegree &&
        r.reported_by === userId,
    ).length + 1;
  const canSendToVice = requiredActions === 0 || actionNumber >= requiredActions;
  // لا يُقبل أكثر من إجراء واحد لنفس الطالب في اليوم الواحد
  const todayKey = new Date().toISOString().slice(0, 10);
  const hasSameDayAction = (prior.data ?? []).some(
    (r) =>
      r.student_id === entry.studentId &&
      !r.is_cancelled &&
      r.reported_by === userId &&
      r.category === category &&
      new Date(r.occurred_at).toISOString().slice(0, 10) === todayKey,
  );

  async function save(sendToVice = true) {
    if (!userId || !classId) return;
    if (entry.kind === "violation" && hasSameDayAction) {
      toast.error("سُجّلت هذه المخالفة نفسها لهذا الطالب منك في هذا اليوم.");
      return;
    }
    if (entry.kind === "violation" && sendToVice && !canSendToVice) {
      toast.error(
        `لا يمكن التحويل قبل استكمال ${requiredActions} إجراءات من المعلم — هذا الإجراء رقم ${actionNumber}.`,
      );
      return;
    }

    setBusy(true);
    try {
      if (entry.kind === "positive")
        await addPositive({
          studentId: entry.studentId,
          category,
          description: notes || category,
          points,
          userId,
        });
      if (entry.kind === "violation") {
        const chosen = violationTypes.find((type) => type.name === category);
        const isFirstDegree = (chosen?.violation_degree ?? 1) === 1;
        const finalCategory =
          isFirstDegree && manualViolation.trim() ? manualViolation.trim() : category;
        if (!finalCategory) {
          toast.error("اختر وصف السلوك أو اكتبه يدويًا");
          return;
        }
        const selected = manualViolation.trim() ? undefined : chosen;
        await addViolation({
          studentId: entry.studentId,
          category: finalCategory,
          description: notes || finalCategory,
          severity,
          userId,
          sentToVice: sendToVice,
          degree: chosen?.violation_degree ?? 1,
          ...(selected
            ? {
                behaviorTypeId: selected.id,
                guideCategory: selected.guide_category,
                deduction: selected.deduction_points ?? null,
              }
            : {}),
        });
      }
      if (entry.kind === "referral")
        await addCase({
          studentId: entry.studentId,
          title: category || "إحالة طالب",
          reason: category || "إحالة طالب",
          description: notes,
          referrerAction: notes,
          priority: severity,
          userId,
          caseType,
          occurredAt: new Date(occurredAt).toISOString(),
        });
      notifySuccess("تم حفظ السجل");
      onSaved();
    } catch (e) {
      const msg = (e as { message?: string })?.message ?? "";
      const reason = /row-level security/i.test(msg)
        ? "ليست لديك صلاحية التسجيل لهذا الطالب (تأكد من إسناد الفصل لحسابك)."
        : msg;
      toast.error("تعذر حفظ السجل", { description: reason || undefined });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={close}>
      <DialogContent dir="rtl">
        <DialogHeader>
          <DialogTitle>
            {titles[entry.kind]} — {entry.name}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {entry.kind === "positive" && (
            <>
              <div>
                <Label>نوع السلوك</Label>
                <Select
                  value={category}
                  onValueChange={(v) => {
                    setCategory(v);
                    setPoints(
                      Math.min(5, positiveTypes.find((t) => t.name === v)?.points ?? points),
                    );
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
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>النقاط (الحد الأقصى 5)</Label>
                <Input
                  className="mt-2"
                  type="number"
                  min={1}
                  max={5}
                  value={points}
                  onChange={(e) => setPoints(Math.min(5, Math.max(1, Number(e.target.value) || 1)))}
                />
              </div>
            </>
          )}
          {entry.kind === "violation" && (
            <>
              <div>
                <Label>نوع المخالفة</Label>
                <Select
                  value={category}
                  onValueChange={(v) => {
                    setCategory(v);
                    setManualViolation("");
                    setSeverity(violationTypes.find((t) => t.name === v)?.severity ?? severity);
                  }}
                >
                  <SelectTrigger className="mt-2">
                    <SelectValue placeholder="اختر المخالفة" />
                  </SelectTrigger>
                  <SelectContent>
                    {violationTypes.map((t) => (
                      <SelectItem key={t.id} value={t.name}>
                        {behaviorTypeLabel(t)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {(violationTypes.find((t) => t.name === category)?.violation_degree ?? 1) === 1 && (
                <div>
                  <Label>أو اكتب وصف السلوك يدويًا</Label>
                  <Input
                    className="mt-2"
                    value={manualViolation}
                    onChange={(e) => setManualViolation(e.target.value)}
                    placeholder="اكتب وصف السلوك للدرجة الأولى"
                  />
                </div>
              )}
              <div>
                <Label>درجة الخطورة</Label>
                <Select value={severity} onValueChange={(v) => setSeverity(v as Severity)}>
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
          {entry.kind === "referral" && (
            <>
              <div>
                <Label>نوع الحالة</Label>
                <Select value={caseType} onValueChange={setCaseType}>
                  <SelectTrigger className="mt-2">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="absence">غياب</SelectItem>
                    <SelectItem value="morning_lateness">تأخر صباحي</SelectItem>
                    <SelectItem value="class_lateness">تأخر عن الحصة</SelectItem>
                    <SelectItem value="behavior_violation">مخالفة سلوكية</SelectItem>
                    <SelectItem value="other">مخالفة أخرى</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>التاريخ والوقت</Label>
                <Input
                  className="mt-2"
                  type="datetime-local"
                  value={occurredAt}
                  onChange={(e) => setOccurredAt(e.target.value)}
                />
              </div>
              <div>
                <Label>سبب التحويل</Label>
                <Input
                  className="mt-2"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                />
              </div>
              <div>
                <Label>الأولوية</Label>
                <Select value={severity} onValueChange={(v) => setSeverity(v as Severity)}>
                  <SelectTrigger className="mt-2">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(severityLabels).map(([v, l]) => (
                      <SelectItem key={v} value={v}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </>
          )}
          <div>
            <Label>ملاحظات</Label>
            <Textarea className="mt-2" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          {entry.kind === "violation" ? (
            <>
              {hasSameDayAction && (
                <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive">
                  سُجّلت هذه المخالفة نفسها لهذا الطالب منك اليوم — يمكنك تسجيل مخالفة مختلفة.
                </div>
              )}
              {requiredActions > 0 && (
                <div
                  className={`rounded-xl border p-3 text-xs ${canSendToVice ? "border-primary/40 bg-primary/5" : "border-amber-500/40 bg-amber-500/5"}`}
                >
                  هذه الدرجة تتطلب {requiredActions} إجراءات من المعلم قبل التحويل لوكيل شؤون
                  الطلاب، وهذا <b>الإجراء رقم {actionNumber}</b>.
                  {canSendToVice ? " يمكنك الآن التحويل." : " احفظه لديك أولًا."}
                </div>
              )}
              <div className="grid gap-2 sm:grid-cols-2">
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => save(false)}
                  disabled={busy || hasSameDayAction}
                >
                  {busy ? "جارٍ الحفظ..." : "حفظ لدى المعلم فقط"}
                </Button>
                <Button
                  className="w-full"
                  onClick={() => save(true)}
                  disabled={busy || !canSendToVice || hasSameDayAction}
                >
                  {busy
                    ? "جارٍ الإرسال..."
                    : canSendToVice
                      ? "إضافة وإرسال للوكيل"
                      : `أكمل الإجراءات (${actionNumber}/${requiredActions})`}
                </Button>
              </div>
            </>
          ) : (
            <Button className="w-full" onClick={() => save()} disabled={busy}>
              {busy ? "جارٍ الحفظ..." : "حفظ"}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
