import { useMemo, useState } from "react";
import {
  BarChart3,
  CheckCircle2,
  ClipboardPenLine,
  FileText,
  FileUp,
  Grid3X3,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { confirmAction } from "@/components/ui/confirm-dialog";
import { Empty } from "@/components/shared-ui";
import { notifySuccess } from "@/lib/action-feedback";
import { nameOf, scopeOutcomes, testProgress } from "@/lib/nafes-insights";
import {
  deleteNafesTest,
  nafesError,
  openNafesFile,
  removeNafesFile,
  saveNafesTest,
  setNafesTestStatus,
  uploadNafesFile,
} from "@/lib/nafes-tests-data";
import {
  NAFES_MODES,
  NAFES_STATUSES,
  checkMatrix,
  type NafesEntryMode,
  type NafesStatus,
  type NafesTest,
} from "@/lib/nafes-tests";
import { Note, Panel, Pick, StatusBadge, type NafesCtx } from "./shared";

const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(new Date());

export function TestsTab({ ctx }: { ctx: NafesCtx }) {
  const { data } = ctx;
  const [subject, setSubject] = useState("");
  const [grade, setGrade] = useState("");
  const [status, setStatus] = useState("");
  const [form, setForm] = useState<NafesTest | "new" | null>(null);
  const [removing, setRemoving] = useState<NafesTest | null>(null);
  const [busy, setBusy] = useState("");
  const list = useMemo(
    () =>
      data.tests.filter(
        (t) =>
          (!subject || t.subjectId === subject) &&
          (!grade || t.gradeId === grade) &&
          (!status || t.status === status),
      ),
    [data.tests, subject, grade, status],
  );

  async function run(key: string, fn: () => Promise<unknown>, ok: string, refreshResults = false) {
    setBusy(key);
    try {
      await fn();
      await Promise.all([ctx.refreshTests(), ...(refreshResults ? [ctx.refreshResults()] : [])]);
      notifySuccess(ok);
    } catch (e) {
      toast.error(nafesError(e, "تعذر تنفيذ الإجراء"));
    } finally {
      setBusy("");
    }
  }
  function matrixOf(t: NafesTest) {
    return checkMatrix(
      t,
      data.questions.filter((q) => q.testId === t.id),
      data.links.filter((l) => l.testId === t.id),
      [],
    );
  }
  async function changeStatus(t: NafesTest, next: NafesStatus) {
    const m = matrixOf(t);
    if (
      t.entryMode === "detailed" &&
      next === "ready" &&
      !data.questions.some((q) => q.testId === t.id)
    ) {
      toast.error("أضف أسئلة الاختبار في «مصفوفة الأسئلة والنواتج» قبل فتح الرصد التفصيلي");
      return;
    }
    if (next === "approved" && !m.ready) {
      toast.error(m.issues[0] ?? "أكمل ربط الأسئلة قبل الاعتماد");
      return;
    }
    if (next === "completed") {
      const p = testProgress(data, t);
      if (
        p.remaining > 0 &&
        !(await confirmAction({
          title: `بقي ${p.remaining} طالبًا لم تُرصد درجاتهم. هل تريد اعتبار الاختبار مكتملًا؟`,
        }))
      )
        return;
    }
    await run(
      t.id,
      () => setNafesTestStatus(t.id, next),
      `أصبحت حالة الاختبار «${NAFES_STATUSES[next]}»`,
    );
  }
  async function upload(t: NafesTest, kind: "test" | "key", file: File) {
    await run(
      `${t.id}-${kind}`,
      () =>
        uploadNafesFile({
          schoolId: ctx.schoolId,
          testId: t.id,
          kind,
          file,
          previousPath: kind === "test" ? t.testFilePath : t.answerKeyPath,
        }),
      "تم رفع الملف",
    );
  }

  return (
    <div className="space-y-4">
      <Panel
        title="الاختبارات المحاكية"
        hint="أضف أي عدد من الاختبارات؛ كل اختبار يحتفظ بنتائجه ولا يستبدل ما قبله."
        actions={
          ctx.access.canRecord ? (
            <Button onClick={() => setForm("new")}>
              <Plus className="size-4" />
              اختبار جديد
            </Button>
          ) : undefined
        }
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <Pick
            label="المادة"
            value={subject}
            onChange={setSubject}
            options={data.subjects}
            all="كل المواد"
          />
          <Pick
            label="الصف"
            value={grade}
            onChange={setGrade}
            options={data.grades}
            all="كل الصفوف"
          />
          <Pick
            label="الحالة"
            value={status}
            onChange={setStatus}
            options={Object.entries(NAFES_STATUSES).map(([id, name]) => ({ id, name }))}
            all="كل الحالات"
          />
        </div>
      </Panel>

      {!list.length && (
        <Empty
          title="لا توجد اختبارات"
          subtitle={
            data.tests.length
              ? "لا توجد اختبارات مطابقة للتصفية."
              : "أضف أول اختبار محاكٍ لنافس لتبدأ الرصد والتحليل."
          }
        />
      )}
      <div className="grid gap-3">
        {list.map((t) => {
          const p = testProgress(data, t);
          const m = matrixOf(t);
          const editable = ctx.canEditTest(t);
          const pct = p.eligible ? Math.round(((p.recorded + p.absent) / p.eligible) * 100) : 0;
          return (
            <article
              key={t.id}
              className="student-nafes-test-card rounded-xl border border-border/70 bg-card p-4 shadow-[var(--shadow-card)]"
              data-testid="nafes-test-card"
            >
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-black">{t.title}</h4>
                    <Badge variant="outline">رقم {t.testNumber}</Badge>
                    <StatusBadge status={t.status} />
                    <Badge variant="secondary">
                      {t.entryMode === "detailed" ? "رصد تفصيلي" : "رصد إجمالي"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {nameOf(data.subjects, t.subjectId)} · {nameOf(data.grades, t.gradeId)}
                    {t.termId ? ` · ${nameOf(ctx.catalog.terms, t.termId)}` : ""} · {t.testDate} ·
                    الدرجة الكلية {t.totalScore} · {t.questionCount} سؤالًا
                    {t.createdByName ? ` · ${t.createdByName}` : ""}
                  </p>
                  {t.description && <p className="mt-1 text-sm">{t.description}</p>}
                </div>
                {editable && (
                  <div className="flex shrink-0 gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="تعديل الاختبار"
                      onClick={() => setForm(t)}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="حذف الاختبار"
                      className="text-destructive"
                      onClick={() => setRemoving(t)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                )}
              </div>

              <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-xs text-muted-foreground">
                <div className="h-2 overflow-hidden rounded-full bg-muted" dir="ltr">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                </div>
                <span>
                  رُصد {p.recorded} من {p.eligible}
                  {p.absent ? ` · غائب ${p.absent}` : ""}
                  {p.remaining ? ` · متبقٍ ${p.remaining}` : ""}
                </span>
              </div>
              {t.entryMode === "detailed" && !m.ready && (
                <p className="mt-2 text-xs text-destructive">{m.issues[0]}</p>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                {(["test", "key"] as const).map((kind) => {
                  const path = kind === "test" ? t.testFilePath : t.answerKeyPath;
                  const name = kind === "test" ? "ملف الاختبار" : "نموذج الإجابة";
                  return (
                    <span
                      key={kind}
                      className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs"
                    >
                      {path ? (
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 font-medium text-primary"
                          onClick={() =>
                            openNafesFile(path).catch((e) =>
                              toast.error(nafesError(e, "تعذر فتح الملف")),
                            )
                          }
                        >
                          <FileText className="size-3.5" />
                          {name}
                        </button>
                      ) : (
                        <span className="text-muted-foreground">{name}: لا يوجد</span>
                      )}
                      {editable && (
                        <label className="inline-flex cursor-pointer items-center gap-1 text-muted-foreground hover:text-foreground">
                          <FileUp className="size-3.5" />
                          {path ? "استبدال" : "رفع PDF"}
                          <input
                            type="file"
                            accept="application/pdf"
                            className="hidden"
                            disabled={busy === `${t.id}-${kind}`}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = "";
                              if (f) void upload(t, kind, f);
                            }}
                          />
                        </label>
                      )}
                      {editable && path && (
                        <button
                          type="button"
                          aria-label={`حذف ${name}`}
                          className="text-destructive"
                          onClick={() =>
                            run(
                              `${t.id}-${kind}`,
                              () => removeNafesFile(t.id, kind, path),
                              "تم حذف الملف",
                            )
                          }
                        >
                          <X className="size-3.5" />
                        </button>
                      )}
                    </span>
                  );
                })}
              </div>

              <div className="mt-3 flex flex-wrap gap-2 border-t border-border/60 pt-3">
                {t.entryMode === "detailed" && (
                  <Button size="sm" variant="outline" onClick={() => ctx.go("matrix", t.id)}>
                    <Grid3X3 className="size-4" />
                    المصفوفة
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={() => ctx.go("entry", t.id)}>
                  <ClipboardPenLine className="size-4" />
                  رصد الدرجات
                </Button>
                <Button size="sm" variant="outline" onClick={() => ctx.go("analysis", t.id)}>
                  <BarChart3 className="size-4" />
                  التحليل
                </Button>
                {editable && t.status === "draft" && (
                  <Button
                    size="sm"
                    disabled={busy === t.id}
                    onClick={() => changeStatus(t, "ready")}
                  >
                    جاهز للرصد
                  </Button>
                )}
                {editable && t.status === "ready" && (
                  <Button
                    size="sm"
                    disabled={busy === t.id}
                    onClick={() => changeStatus(t, "completed")}
                  >
                    <CheckCircle2 className="size-4" />
                    اكتمل الرصد
                  </Button>
                )}
                {editable && t.status === "ready" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy === t.id}
                    onClick={() => changeStatus(t, "draft")}
                  >
                    إعادة لقيد الإعداد
                  </Button>
                )}
                {editable && t.status === "completed" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy === t.id}
                    onClick={() => changeStatus(t, "ready")}
                  >
                    <RotateCcw className="size-4" />
                    إعادة فتح الرصد
                  </Button>
                )}
                {ctx.access.canManage && t.status === "completed" && (
                  <Button
                    size="sm"
                    disabled={busy === t.id}
                    onClick={() => changeStatus(t, "approved")}
                  >
                    <CheckCircle2 className="size-4" />
                    اعتماد الاختبار
                  </Button>
                )}
                {ctx.access.canManage && t.status === "approved" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy === t.id}
                    onClick={() => changeStatus(t, "completed")}
                  >
                    <RotateCcw className="size-4" />
                    إلغاء الاعتماد
                  </Button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {form && (
        <TestForm ctx={ctx} test={form === "new" ? null : form} close={() => setForm(null)} />
      )}
      {removing && <DeleteDialog ctx={ctx} test={removing} close={() => setRemoving(null)} />}
    </div>
  );
}

function TestForm({
  ctx,
  test,
  close,
}: {
  ctx: NafesCtx;
  test: NafesTest | null;
  close: () => void;
}) {
  const { data } = ctx;
  const hasResults = test ? data.totals.some((t) => t.testId === test.id) : false;
  const hasLinks = test ? data.links.some((l) => l.testId === test.id) : false;
  const [title, setTitle] = useState(test?.title ?? "");
  const [subjectId, setSubjectId] = useState(test?.subjectId ?? "");
  const [gradeId, setGradeId] = useState(test?.gradeId ?? "");
  const nextNumber = (s: string, g: string) =>
    Math.max(
      0,
      ...data.tests.filter((t) => t.subjectId === s && t.gradeId === g).map((t) => t.testNumber),
    ) + 1;
  const [number, setNumber] = useState(String(test?.testNumber ?? ""));
  const currentTerm =
    ctx.catalog.terms.find((t) => t.startsOn <= today() && t.endsOn >= today())?.id ?? "";
  const [termId, setTermId] = useState(test ? (test.termId ?? "") : currentTerm);
  const [date, setDate] = useState(test?.testDate ?? today());
  const [total, setTotal] = useState(String(test?.totalScore ?? ""));
  const [count, setCount] = useState(String(test?.questionCount ?? ""));
  const [description, setDescription] = useState(test?.description ?? "");
  const [mode, setMode] = useState<NafesEntryMode>(test?.entryMode ?? "detailed");
  const [busy, setBusy] = useState(false);
  const outcomes = subjectId && gradeId ? scopeOutcomes(data, subjectId, gradeId) : [];

  async function save() {
    const totalScore = Number(total);
    const questionCount = Number(count || 0);
    const testNumber = Number(number || nextNumber(subjectId, gradeId));
    if (!title.trim()) {
      toast.error("اكتب اسم الاختبار");
      return;
    }
    if (!subjectId || !gradeId) {
      toast.error("اختر المادة والصف");
      return;
    }
    if (!(totalScore > 0)) {
      toast.error("اكتب الدرجة الكلية");
      return;
    }
    if (
      !Number.isInteger(questionCount) ||
      questionCount < 0 ||
      !Number.isInteger(testNumber) ||
      testNumber < 1
    ) {
      toast.error("تحقق من رقم الاختبار وعدد الأسئلة");
      return;
    }
    setBusy(true);
    try {
      const id = await saveNafesTest({
        id: test?.id,
        schoolId: ctx.schoolId,
        userId: ctx.userId,
        title,
        testNumber,
        subjectId,
        gradeId,
        termId: termId || null,
        testDate: date,
        totalScore,
        questionCount,
        description,
        entryMode: mode,
      });
      await ctx.refreshTests();
      notifySuccess(test ? "تم حفظ تعديل الاختبار" : "تمت إضافة الاختبار");
      close();
      if (!test) ctx.go(mode === "detailed" ? "matrix" : "tests", id);
    } catch (e) {
      toast.error(nafesError(e, "تعذر حفظ الاختبار"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={close}>
      <DialogContent dir="rtl" className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{test ? "تعديل الاختبار" : "اختبار محاكٍ جديد"}</DialogTitle>
          <DialogDescription>
            عند اختيار المادة والصف تُستدعى نواتج التعلم المسجلة في «تنافس» تلقائيًا.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="nafes-title">اسم الاختبار</Label>
            <Input
              id="nafes-title"
              className="mt-1"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: الاختبار المحاكي الأول"
            />
          </div>
          <Pick
            label="المادة"
            value={subjectId}
            onChange={setSubjectId}
            options={data.subjects}
            disabled={hasResults || hasLinks}
          />
          <Pick
            label="الصف المستهدف"
            value={gradeId}
            onChange={setGradeId}
            options={data.grades}
            disabled={hasResults || hasLinks}
          />
          {subjectId && gradeId && (
            <div className="sm:col-span-2">
              {outcomes.length ? (
                <Note>
                  تم استدعاء <b>{outcomes.length}</b> ناتج تعلم من «تنافس» لهذه المادة والصف، وتظهر
                  عند ربط الأسئلة.
                </Note>
              ) : (
                <Note tone="warning">
                  لا توجد نواتج تعلم مسجلة في «تنافس» لهذه المادة والصف. أضفها من «تنافس» ← إدارة
                  المحتوى، أو استخدم الرصد الإجمالي.
                </Note>
              )}
            </div>
          )}
          <div>
            <Label htmlFor="nafes-number">رقم الاختبار</Label>
            <Input
              id="nafes-number"
              className="mt-1"
              inputMode="numeric"
              value={number}
              onChange={(e) => setNumber(e.target.value)}
              placeholder={subjectId && gradeId ? String(nextNumber(subjectId, gradeId)) : "تلقائي"}
            />
          </div>
          <Pick
            label="الفصل الدراسي"
            value={termId}
            onChange={setTermId}
            options={ctx.catalog.terms}
            all="غير محدد"
          />
          <div>
            <Label htmlFor="nafes-date">تاريخ الاختبار</Label>
            <Input
              id="nafes-date"
              type="date"
              dir="ltr"
              className="mt-1"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="nafes-total">الدرجة الكلية</Label>
            <Input
              id="nafes-total"
              className="mt-1"
              inputMode="decimal"
              value={total}
              onChange={(e) => setTotal(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="nafes-count">عدد الأسئلة</Label>
            <Input
              id="nafes-count"
              className="mt-1"
              inputMode="numeric"
              value={count}
              onChange={(e) => setCount(e.target.value)}
            />
          </div>
          <Pick
            label="نمط الرصد"
            value={mode}
            onChange={(v) => setMode(v as NafesEntryMode)}
            options={Object.entries(NAFES_MODES).map(([id, name]) => ({ id, name }))}
            disabled={hasResults}
          />
          <div className="sm:col-span-2">
            <Label htmlFor="nafes-desc">وصف الاختبار</Label>
            <Textarea
              id="nafes-desc"
              className="mt-1"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          {mode === "total" && (
            <div className="sm:col-span-2">
              <Note tone="warning">
                الرصد الإجمالي يعرض الدرجة الكلية فقط، ولا يُستنتج منه إتقان الطالب لأي ناتج تعلم.
              </Note>
            </div>
          )}
          {(hasResults || hasLinks) && (
            <div className="sm:col-span-2">
              <Note>
                لا يمكن تغيير المادة أو الصف{hasResults ? " أو نمط الرصد" : ""} بعد ربط الأسئلة أو
                رصد الدرجات.
              </Note>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            إلغاء
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy ? "جارٍ الحفظ..." : test ? "حفظ التعديل" : "إضافة الاختبار"}
          </Button>
        </DialogFooter>
        {!test && (
          <p className="text-xs text-muted-foreground">
            ملف الاختبار ونموذج الإجابة (PDF) يُرفعان من بطاقة الاختبار بعد إضافته.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({ ctx, test, close }: { ctx: NafesCtx; test: NafesTest; close: () => void }) {
  const results = ctx.data.totals.filter((t) => t.testId === test.id).length;
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const blocked = results > 0 && !ctx.access.canManage;
  async function remove() {
    if (results > 0 && !reason.trim()) {
      toast.error("اكتب سبب الحذف");
      return;
    }
    setBusy(true);
    try {
      await deleteNafesTest(test, reason);
      await Promise.all([ctx.refreshTests(), ctx.refreshResults(), ctx.refreshPlans()]);
      notifySuccess("تم حذف الاختبار");
      close();
    } catch (e) {
      toast.error(nafesError(e, "تعذر حذف الاختبار"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={close}>
      <DialogContent dir="rtl" className="max-w-md">
        <DialogHeader>
          <DialogTitle>حذف «{test.title}»</DialogTitle>
          <DialogDescription>
            {results
              ? `لهذا الاختبار ${results} نتيجة مرصودة ستُحذف معه من الملفات التراكمية. يُوثَّق الحذف وسببه في سجل التدقيق.`
              : "لم تُرصد لهذا الاختبار أي نتائج."}
          </DialogDescription>
        </DialogHeader>
        {blocked ? (
          <Note tone="danger">حذف اختبار رُصدت له نتائج متاح للمدير والوكيل فقط.</Note>
        ) : (
          results > 0 && (
            <div>
              <Label htmlFor="nafes-delete-reason">سبب الحذف</Label>
              <Textarea
                id="nafes-delete-reason"
                className="mt-1"
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
          )
        )}
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            إلغاء
          </Button>
          {!blocked && (
            <Button variant="destructive" onClick={remove} disabled={busy}>
              <Trash2 className="size-4" />
              {busy ? "جارٍ الحذف..." : "حذف الاختبار"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
