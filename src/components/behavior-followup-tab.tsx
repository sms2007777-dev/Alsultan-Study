import { GuardianWhatsAppButton, StudentWhatsAppName } from "@/components/guardian-whatsapp-button";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FileDown, Link, Save, ShieldAlert, Plus, Copy, Ban, Eye } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DataTable, Loading, Empty, formatDate } from "@/components/shared-ui";
import { getStaffDirectory, getStudentList, getViolationRecords } from "@/lib/people-data";
import { getLetterhead } from "@/lib/letterhead";
import {
  addBehaviorCardAction,
  getBehaviorCards,
  getBehaviorCardHistory,
  getBehaviorCardYears,
  getBehaviorCardStaff,
  revokeBehaviorShare,
  saveBehaviorCard,
} from "@/lib/behavior-card-data";
import {
  behaviorAlert,
  behaviorRecommendation,
  behaviorStaffRole,
  currentYearViolations,
  schoolDay,
  shareIsActive,
  type BehaviorCardSnapshot,
} from "@/lib/behavior-card";
import { buildBehaviorCardReport } from "@/lib/behavior-card-report";
import { exportBehaviorCardPdf } from "@/lib/behavior-card-export";
import { createBehaviorShare } from "@/lib/behavior-card.functions";
import { sortGradeNames } from "@/lib/school-data";
type Props = {
  records: Awaited<ReturnType<typeof getViolationRecords>>;
  students: Awaited<ReturnType<typeof getStudentList>>;
  userId: string | undefined;
  roles: string[];
};
const actionLabels: Record<string, string> = {
  follow_up: "متابعة",
  guardian_contact: "تواصل مع ولي الأمر",
  improved: "تحسّن السلوك",
  needs_follow_up: "يحتاج متابعة",
};
function AlertBadge({ count }: { count: number }) {
  const level = behaviorAlert(count);
  return (
    <Badge
      variant="outline"
      className={
        level === "urgent"
          ? "border-destructive bg-destructive/10 text-destructive"
          : level === "warning"
            ? "border-warning bg-warning/15 text-warning"
            : "text-muted-foreground"
      }
    >
      <ShieldAlert className="size-3" />
      {count} ·{" "}
      {level === "urgent" ? "أولوية متابعة" : level === "warning" ? "تنبيه للمتابعة" : "متابعة"}
    </Badge>
  );
}
export function BehaviorFollowupTab({ records, students, userId, roles }: Props) {
  const years = useQuery({ queryKey: ["behavior-card-years"], queryFn: getBehaviorCardYears });
  const year = years.data?.[0];
  const [search, setSearch] = useState("");
  const [grade, setGrade] = useState("all");
  const [classId, setClassId] = useState("all");
  const [level, setLevel] = useState("all");
  const [studentId, setStudentId] = useState("");
  const current = useMemo(() => currentYearViolations(records, year), [records, year]);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of current) m.set(r.student_id, (m.get(r.student_id) ?? 0) + 1);
    return m;
  }, [current]);
  const grades = sortGradeNames(
    [...new Set(students.map((s) => s.classes?.grades?.name).filter((n): n is string => !!n))],
    (n) => n,
  );
  const classes = [
    ...new Map(
      students
        .filter((s) => grade === "all" || s.classes?.grades?.name === grade)
        .filter((s) => s.class_id)
        .map((s) => [s.class_id, { id: s.class_id ?? "", name: s.classes?.name ?? "—" }]),
    ).values(),
  ];
  const rows = students
    .filter((s) => (counts.get(s.id) ?? 0) > 0)
    .filter((s) => grade === "all" || s.classes?.grades?.name === grade)
    .filter((s) => classId === "all" || s.class_id === classId)
    .filter((s) => !search || s.full_name.includes(search) || s.student_number.includes(search))
    .filter(
      (s) =>
        level === "all" ||
        (level === "urgent"
          ? (counts.get(s.id) ?? 0) >= 5
          : (counts.get(s.id) ?? 0) >= 3 && (counts.get(s.id) ?? 0) < 5),
    )
    .sort(
      (a, b) =>
        (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) ||
        a.full_name.localeCompare(b.full_name, "ar"),
    );
  const canWrite = roles.some((r) =>
    ["main_admin", "principal", "vice_principal", "counselor"].includes(r),
  );
  const student = students.find((s) => s.id === studentId);
  if (years.isLoading) return <Loading />;
  return (
    <div className="space-y-4 student-behavior-followup">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-bold">بطاقة متابعة السلوك</h3>
        <Badge variant="secondary">{year?.label ?? "لم يُحدد عام دراسي حالي"}</Badge>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Label>البحث بالطالب</Label>
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="اسم الطالب أو رقمه"
          />
        </div>
        <div>
          <Label>الصف</Label>
          <Select
            value={grade}
            onValueChange={(v) => {
              setGrade(v);
              setClassId("all");
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الصفوف</SelectItem>
              {grades.map((n) => (
                <SelectItem key={n} value={n}>
                  {n}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>الفصل</Label>
          <Select value={classId} onValueChange={setClassId}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الفصول</SelectItem>
              {classes.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>حالة المتابعة</Label>
          <Select value={level} onValueChange={setLevel}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">الجميع</SelectItem>
              <SelectItem value="warning">٣ – ٤ مخالفات</SelectItem>
              <SelectItem value="urgent">٥ مخالفات فأكثر</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">{rows.length} طالبًا · العام الدراسي الحالي</p>
      {rows.length ? (
        <DataTable
          headers={["الطالب", "الصف", "الفصل", "المخالفات", "البطاقة"]}
          rows={rows.map((s) => [
            <span key="name" className="inline-flex flex-wrap items-center gap-1">
              <Button
                variant="link"
                className="h-auto whitespace-normal p-0 text-right"
                onClick={() => setStudentId(s.id)}
              >
                {s.full_name}
              </Button>
              <GuardianWhatsAppButton
                studentId={s.id}
                studentName={s.full_name}
                details={`عدد المخالفات: ${counts.get(s.id) ?? 0}\n${current
                  .filter((r) => r.student_id === s.id)
                  .map((r) => `${formatDate(r.occurred_at)}: ${r.category}`)
                  .join("\n")}\n${behaviorRecommendation}`}
              />
            </span>,
            s.classes?.grades?.name ?? "—",
            s.classes?.name ?? "—",
            <AlertBadge key="count" count={counts.get(s.id) ?? 0} />,
            <Button key="open" size="sm" variant="outline" onClick={() => setStudentId(s.id)}>
              <Eye className="size-4" />
              فتح
            </Button>,
          ])}
        />
      ) : (
        <Empty title="لا توجد نتائج" subtitle="لا توجد مخالفات مطابقة في العام الدراسي الحالي." />
      )}
      <Dialog
        open={!!studentId}
        onOpenChange={(open) => {
          if (!open) setStudentId("");
        }}
      >
        <DialogContent dir="rtl" className="max-h-[92dvh] overflow-y-auto sm:max-w-5xl">
          <DialogHeader>
            <DialogTitle>بطاقة متابعة السلوك — {student?.full_name}</DialogTitle>
          </DialogHeader>
          {student && year && (
            <CardEditor
              key={student.id}
              student={student}
              records={current.filter((r) => r.student_id === student.id)}
              year={year}
              userId={userId}
              canWrite={canWrite}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
function CardEditor({
  student,
  records,
  year,
  userId,
  canWrite,
}: {
  student: Props["students"][number];
  records: Props["records"];
  year: Awaited<ReturnType<typeof getBehaviorCardYears>>[number];
  userId: string | undefined;
  canWrite: boolean;
}) {
  const qc = useQueryClient();
  const shareFn = useServerFn(createBehaviorShare);
  const staff = useQuery({ queryKey: ["staff-directory"], queryFn: getStaffDirectory });
  const activeStaff = useQuery({
    queryKey: ["behavior-card-staff"],
    queryFn: getBehaviorCardStaff,
  });
  const head = useQuery({ queryKey: ["letterhead"], queryFn: getLetterhead });
  const cards = useQuery({
    queryKey: ["behavior-cards", student.id],
    queryFn: () => getBehaviorCards(student.id),
    enabled: canWrite,
  });
  const people = (staff.data ?? []).filter(
    (p) => activeStaff.data?.some((a) => a.id === p.id) && p.roles.some((r) => r !== "student"),
  );
  const defaultPerson =
    people.find((p) => p.roles.includes("vice_principal")) ?? people.find((p) => p.id === userId);
  const [responsible, setResponsible] = useState("");
  const person = people.find((p) => p.id === (responsible || defaultPerson?.id));
  const [selected, setSelected] = useState(records.map((r) => r.id));
  const [recommendation, setRecommendation] = useState(behaviorRecommendation);
  const [review, setReview] = useState("");
  const [cardId, setCardId] = useState("draft");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const [shareDays, setShareDays] = useState("7");
  const [link, setLink] = useState("");
  const [notes, setNotes] = useState("");
  const [action, setAction] = useState("follow_up");
  const history = useQuery({
    queryKey: ["behavior-card-history", cardId],
    queryFn: () => getBehaviorCardHistory(cardId),
    enabled: cardId !== "draft" && canWrite,
  });
  const draft: BehaviorCardSnapshot = {
    studentName: student.full_name,
    className: student.classes?.name ?? "—",
    gradeName: student.classes?.grades?.name ?? "—",
    schoolName: head.data?.schoolName ?? "",
    directorate: head.data?.educationDirectorate ?? "",
    yearLabel: year.label,
    yearStartsOn: year.starts_on,
    yearEndsOn: year.ends_on,
    yearCount: records.length,
    issuedOn: schoolDay(new Date().toISOString()),
    responsibleName: person?.full_name ?? "",
    responsibleRole: behaviorStaffRole(person?.roles ?? []),
    recommendation,
    reviewDate: review || null,
    records: records
      .filter((r) => selected.includes(r.id))
      .map((r) => ({
        id: r.id,
        date: schoolDay(r.occurred_at),
        category: r.category,
        description: r.description,
        teacher: staff.data?.find((p) => p.id === r.reported_by)?.full_name ?? "—",
        degree: r.violation_degree,
        status: r.status,
        resolution: r.resolution,
      })),
  };
  const snapshot = cardId === "draft" ? draft : cards.data?.find((c) => c.id === cardId)?.snapshot;
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر إكمال الإجراء");
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!person || !selected.length || !recommendation.trim()) {
      toast.error("اختر المخالفات والمسؤول وأدخل التوصية");
      return;
    }
    await run(async () => {
      const id = await saveBehaviorCard({
        studentId: student.id,
        recordIds: selected,
        responsibleId: person.id,
        recommendation,
        reviewDate: review,
      });
      await qc.invalidateQueries({ queryKey: ["behavior-cards", student.id] });
      setCardId(id);
      setLink("");
      toast.success("حُفظت نسخة ثابتة من البطاقة");
    });
  }
  async function share() {
    if (cardId === "draft") return;
    await run(async () => {
      const result = await shareFn({
        data: { cardId, days: shareDays === "1" ? 1 : shareDays === "30" ? 30 : 7 },
      });
      setLink(new URL(`/behavior-card/${result.token}`, window.location.origin).href);
      await qc.invalidateQueries({ queryKey: ["behavior-card-history", cardId] });
      toast.success("تم إنشاء رابط خاص؛ نسخ الرابط لا يعني استلام ولي الأمر");
    });
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <AlertBadge count={records.length} />
          <GuardianWhatsAppButton
            studentId={student.id}
            studentName={student.full_name}
            details={`عدد المخالفات: ${snapshot?.records.length ?? selected.length}\n${(snapshot ?? draft).records.map((r) => `${r.date}: ${r.category}`).join("\n")}\n${snapshot?.recommendation ?? recommendation}${link ? `\nرابط بطاقة المتابعة: ${link}` : ""}`}
          />
        </div>
        {canWrite && (
          <Select
            value={cardId}
            onValueChange={(v) => {
              setCardId(v);
              setLink("");
              setPreview(false);
            }}
          >
            <SelectTrigger className="w-full sm:w-80">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="draft">بطاقة جديدة</SelectItem>
              {cards.data?.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  بطاقة {formatDate(c.created_at)} · {c.snapshot.records.length} مخالفات
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      {cardId === "draft" ? (
        <>
          <div className="flex items-center gap-2">
            <Checkbox
              checked={selected.length === records.length}
              onCheckedChange={(v) => setSelected(v ? records.map((r) => r.id) : [])}
              aria-label="تحديد جميع المخالفات"
            />
            <Label>تحديد الجميع ({records.length})</Label>
          </div>
          <DataTable
            headers={["تحديد", "التاريخ", "المخالفة", "التفاصيل", "المعلم الراصد"]}
            rows={records.map((r) => [
              <Checkbox
                key="select"
                aria-label={`تحديد ${r.category}`}
                checked={selected.includes(r.id)}
                onCheckedChange={(v) =>
                  setSelected((p) => (v ? [...p, r.id] : p.filter((id) => id !== r.id)))
                }
              />,
              formatDate(r.occurred_at),
              r.category,
              r.description,
              staff.data?.find((p) => p.id === r.reported_by)?.full_name ?? "—",
            ])}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label>المسؤول عن المتابعة</Label>
              <Select value={responsible || defaultPerson?.id || ""} onValueChange={setResponsible}>
                <SelectTrigger>
                  <SelectValue placeholder="اختر المسؤول" />
                </SelectTrigger>
                <SelectContent>
                  {people.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {behaviorStaffRole(p.roles)} / {p.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>موعد المراجعة المقترح</Label>
              <Input type="date" value={review} onChange={(e) => setReview(e.target.value)} />
            </div>
          </div>
          <div>
            <Label>التوصية التربوية</Label>
            <Textarea
              value={recommendation}
              maxLength={4000}
              onChange={(e) => setRecommendation(e.target.value)}
              rows={4}
            />
          </div>
        </>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={!snapshot || !snapshot.records.length}
          onClick={() => setPreview(!preview)}
        >
          <Eye />
          معاينة البطاقة
        </Button>
        {canWrite && cardId === "draft" && (
          <Button disabled={busy || !head.data || !person || !selected.length} onClick={save}>
            <Save />
            حفظ البطاقة
          </Button>
        )}
        {snapshot && cardId !== "draft" && (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => run(() => exportBehaviorCardPdf(snapshot))}
          >
            <FileDown />
            تحميل PDF
          </Button>
        )}
      </div>
      {preview && snapshot && (
        <iframe
          title="معاينة بطاقة متابعة السلوك"
          className="h-[75dvh] w-full border"
          sandbox="allow-same-origin"
          srcDoc={buildBehaviorCardReport(snapshot)}
        />
      )}
      {canWrite && cardId !== "draft" && (
        <>
          <div className="flex flex-wrap items-end gap-3 border-t pt-4">
            <div>
              <Label>صلاحية الرابط</Label>
              <Select value={shareDays} onValueChange={setShareDays}>
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">يوم واحد</SelectItem>
                  <SelectItem value="7">٧ أيام</SelectItem>
                  <SelectItem value="30">٣٠ يومًا</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button disabled={busy} onClick={share}>
              <Link />
              إنشاء رابط خاص
            </Button>
          </div>
          {link && (
            <div className="flex gap-2">
              <Input aria-label="رابط البطاقة الخاص" dir="ltr" value={link} readOnly />
              <Button
                variant="outline"
                aria-label="نسخ الرابط"
                title="نسخ الرابط"
                onClick={() =>
                  run(async () => {
                    await navigator.clipboard.writeText(link);
                    toast.success("نُسخ الرابط");
                  })
                }
              >
                <Copy />
              </Button>
            </div>
          )}
          {history.data?.shares.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between gap-2 border-b py-2 text-sm"
            >
              <span>
                {s.revoked_at ? "رابط مُلغى" : shareIsActive(s) ? "رابط نشط" : "منتهي الصلاحية"} ·
                حتى {formatDate(s.expires_at)}
              </span>
              {shareIsActive(s) && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await revokeBehaviorShare(s.id);
                      setLink("");
                      await qc.invalidateQueries({ queryKey: ["behavior-card-history", cardId] });
                      toast.success("أُلغي الرابط");
                    })
                  }
                >
                  <Ban />
                  إلغاء الرابط
                </Button>
              )}
            </div>
          ))}
          <h3 className="border-t pt-4 font-bold">سجل المتابعة</h3>
          <div className="grid gap-3 sm:grid-cols-[220px_1fr]">
            <Select value={action} onValueChange={setAction}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(actionLabels).map(([k, v]) => (
                  <SelectItem key={k} value={k}>
                    {v}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Textarea
              aria-label="تفاصيل المتابعة"
              placeholder="تفاصيل المتابعة"
              value={notes}
              maxLength={4000}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <Button
            disabled={busy || !notes.trim() || !userId}
            onClick={() =>
              run(async () => {
                if (!userId) return;
                await addBehaviorCardAction(cardId, notes, action, userId);
                setNotes("");
                await qc.invalidateQueries({ queryKey: ["behavior-card-history", cardId] });
                toast.success("حُفظ إجراء المتابعة");
              })
            }
          >
            <Plus />
            حفظ إجراء المتابعة
          </Button>
          {history.data?.actions.map((a) => (
            <div key={a.id} className="border-b py-3">
              <div className="text-sm text-muted-foreground">
                {actionLabels[a.action_type]} · {formatDate(a.created_at)} ·{" "}
                {staff.data?.find((p) => p.id === a.created_by)?.full_name ?? "—"}
              </div>
              <p className="whitespace-pre-wrap">{a.notes}</p>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
