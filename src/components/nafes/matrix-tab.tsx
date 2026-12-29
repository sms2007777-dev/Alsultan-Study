import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Link2, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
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
import { confirmAction } from "@/components/ui/confirm-dialog";
import { Empty } from "@/components/shared-ui";
import { notifySuccess } from "@/lib/action-feedback";
import { nameOf, outcomeLabel, scopeOutcomes } from "@/lib/nafes-insights";
import {
  addNafesQuestions,
  deleteNafesQuestion,
  nafesError,
  setQuestionLinks,
  updateNafesQuestion,
} from "@/lib/nafes-tests-data";
import {
  checkMatrix,
  normalizeDigits,
  round2,
  type NafesLink,
  type NafesQuestion,
  type NafesTest,
} from "@/lib/nafes-tests";
import { Note, Panel, TableWrap, TestPick, tableCls, type NafesCtx } from "./shared";

export function MatrixTab({ ctx }: { ctx: NafesCtx }) {
  const { data } = ctx;
  const test = data.tests.find((t) => t.id === ctx.testId) ?? null;
  return (
    <div className="space-y-4">
      <Panel
        title="مصفوفة الأسئلة ونواتج التعلم"
        hint="اربط كل سؤال بناتجه من «تنافس»؛ السؤال الذي يقيس أكثر من ناتج تُوزَّع درجته بالأوزان دون تكرار."
      >
        <TestPick ctx={ctx} className="max-w-2xl" />
      </Panel>
      {!test ? (
        <Empty title="اختر اختبارًا" subtitle="اختر الاختبار لعرض أسئلته وربطها بنواتج التعلم." />
      ) : test.entryMode === "total" ? (
        <Note tone="warning">
          هذا الاختبار يُرصد بالدرجة الإجمالية فقط، فلا يحتاج مصفوفة أسئلة ولا يُحلَّل على مستوى
          النواتج. لتحليل النواتج غيّر نمط الرصد إلى «تفصيلي» من بيانات الاختبار قبل رصد أي درجة.
        </Note>
      ) : (
        <Matrix key={test.id} ctx={ctx} test={test} />
      )}
    </div>
  );
}

function Matrix({ ctx, test }: { ctx: NafesCtx; test: NafesTest }) {
  const { data } = ctx;
  const recorded = data.totals.some((r) => r.testId === test.id);
  const editable = ctx.canEditTest(test) && !recorded;
  const questions = useMemo(
    () => data.questions.filter((q) => q.testId === test.id).sort((a, b) => a.number - b.number),
    [data.questions, test.id],
  );
  const links = useMemo(
    () => data.links.filter((l) => l.testId === test.id),
    [data.links, test.id],
  );
  const outcomes = useMemo(
    () => scopeOutcomes(data, test.subjectId, test.gradeId),
    [data, test.subjectId, test.gradeId],
  );
  const matrix = useMemo(
    () =>
      checkMatrix(
        test,
        questions,
        links,
        outcomes.map((o) => o.id),
      ),
    [test, questions, links, outcomes],
  );
  const [selected, setSelected] = useState<string[]>([]);
  const [linking, setLinking] = useState<string[] | null>(null);
  const [addCount, setAddCount] = useState(
    String(Math.max(1, test.questionCount - questions.length)),
  );
  const remainingMarks = round2(test.totalScore - matrix.questionsTotal);
  const [addScore, setAddScore] = useState("1");
  const [busy, setBusy] = useState(false);
  const linksOf = (id: string) => links.filter((l) => l.questionId === id);

  async function run(fn: () => Promise<unknown>, ok?: string) {
    setBusy(true);
    try {
      await fn();
      await ctx.refreshTests();
      if (ok) notifySuccess(ok);
      return true;
    } catch (e) {
      toast.error(nafesError(e, "تعذر حفظ التعديل"));
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function addQuestions() {
    const n = Number(normalizeDigits(addCount));
    const score = Number(normalizeDigits(addScore));
    if (!Number.isInteger(n) || n < 1 || n > 100) {
      toast.error("اكتب عدد الأسئلة (من 1 إلى 100)");
      return;
    }
    if (!(score > 0)) {
      toast.error("اكتب درجة السؤال");
      return;
    }
    const start = Math.max(0, ...questions.map((q) => q.number)) + 1;
    await run(
      () =>
        addNafesQuestions(
          test.id,
          Array.from({ length: n }, (_, i) => ({ number: start + i, maxScore: score })),
        ),
      `تمت إضافة ${n} سؤالًا`,
    );
  }
  async function removeQuestion(q: NafesQuestion) {
    if (!(await confirmAction({ destructive: true, title: `حذف السؤال ${q.number} وروابطه؟` })))
      return;
    if (await run(() => deleteNafesQuestion(q.id), "تم حذف السؤال"))
      setSelected((s) => s.filter((id) => id !== q.id));
  }

  if (!outcomes.length)
    return (
      <Note tone="warning">
        لا توجد نواتج تعلم مسجلة في «تنافس» لمادة {nameOf(data.subjects, test.subjectId)} في{" "}
        {nameOf(data.grades, test.gradeId)}. أضف النواتج من «تنافس» ← إدارة المحتوى ثم عد لربط
        الأسئلة.
      </Note>
    );

  return (
    <>
      {matrix.ready ? (
        <Note>
          <span className="inline-flex items-center gap-2 font-bold text-success">
            <CheckCircle2 className="size-4" />
            المصفوفة مكتملة: كل سؤال مربوط بنواتج مجموع أوزانها ١٠٠٪ ومجموع الدرجات يطابق الدرجة
            الكلية ({test.totalScore}).
          </span>
        </Note>
      ) : (
        <Note tone="danger">
          <b>لا يمكن اعتماد الاختبار قبل معالجة التالي:</b>
          <ul className="mt-1 list-disc space-y-0.5 pr-5">
            {matrix.issues.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </Note>
      )}
      {matrix.warnings.map((w) => (
        <Note key={w} tone="warning">
          {w}
        </Note>
      ))}
      {!editable && (
        <Note>
          {recorded
            ? "بدأ الرصد؛ الأسئلة ودرجاتها وأوزان النواتج محفوظة ثابتة لهذا الاختبار."
            : test.status === "approved"
              ? "الاختبار معتمد؛ ألغِ اعتماده قبل تعديل المصفوفة."
              : "تعديل المصفوفة لمنشئ الاختبار أو الإدارة."}
        </Note>
      )}

      <Panel
        title={`أسئلة الاختبار (${questions.length})`}
        hint={`مجموع درجات الأسئلة ${matrix.questionsTotal} من ${test.totalScore}${remainingMarks > 0 ? ` — المتبقي ${remainingMarks}` : ""}`}
        actions={
          editable && selected.length ? (
            <Button size="sm" onClick={() => setLinking(selected)}>
              <Link2 className="size-4" />
              ربط المحدد ({selected.length}) بناتج
            </Button>
          ) : undefined
        }
      >
        {editable && (
          <div className="mb-4 grid grid-cols-2 items-end gap-3 rounded-lg border border-dashed p-3 sm:grid-cols-[8rem_8rem_auto]">
            <div>
              <Label htmlFor="nafes-add-count" className="text-xs">
                عدد الأسئلة
              </Label>
              <Input
                id="nafes-add-count"
                className="mt-1"
                inputMode="numeric"
                value={addCount}
                onChange={(e) => setAddCount(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="nafes-add-score" className="text-xs">
                درجة كل سؤال
              </Label>
              <Input
                id="nafes-add-score"
                className="mt-1"
                inputMode="decimal"
                value={addScore}
                onChange={(e) => setAddScore(e.target.value)}
              />
            </div>
            <Button
              className="col-span-2 sm:col-span-1 sm:w-fit"
              variant="outline"
              disabled={busy}
              onClick={addQuestions}
            >
              <Plus className="size-4" />
              إضافة أسئلة
            </Button>
          </div>
        )}
        {!questions.length ? (
          <p className="py-6 text-center text-sm text-muted-foreground">لم تُضف أسئلة بعد.</p>
        ) : (
          <TableWrap>
            <table className={`${tableCls} min-w-[760px]`}>
              <thead>
                <tr>
                  {editable && (
                    <th className="w-8">
                      <input
                        type="checkbox"
                        aria-label="تحديد كل الأسئلة"
                        className="size-4"
                        checked={selected.length === questions.length}
                        onChange={(e) =>
                          setSelected(e.target.checked ? questions.map((q) => q.id) : [])
                        }
                      />
                    </th>
                  )}
                  <th className="w-14">السؤال</th>
                  <th>وصف السؤال أو مرجعه</th>
                  <th className="w-20">الدرجة</th>
                  <th className="w-24">الإجابة الصحيحة</th>
                  <th>ناتج التعلم المرتبط</th>
                  {editable && <th className="w-24" />}
                </tr>
              </thead>
              <tbody>
                {questions.map((q) => (
                  <QuestionRow
                    key={q.id}
                    q={q}
                    links={linksOf(q.id)}
                    editable={editable}
                    checked={selected.includes(q.id)}
                    toggle={() =>
                      setSelected((s) =>
                        s.includes(q.id) ? s.filter((id) => id !== q.id) : [...s, q.id],
                      )
                    }
                    save={(patch) => run(() => updateNafesQuestion(q.id, patch))}
                    link={() => setLinking([q.id])}
                    remove={() => removeQuestion(q)}
                  />
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Panel>

      <Panel
        title="النواتج المقيسة في الاختبار"
        hint="تجميع تلقائي للأسئلة المرتبطة بكل ناتج وعددها ودرجتها."
      >
        {!matrix.rows.length ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            لم يُربط أي سؤال بناتج بعد.
          </p>
        ) : (
          <TableWrap>
            <table className={`${tableCls} min-w-[640px]`}>
              <thead>
                <tr>
                  <th className="w-20">الرمز</th>
                  <th>ناتج التعلم</th>
                  <th>المجال</th>
                  <th>الأسئلة</th>
                  <th className="w-20">العدد</th>
                  <th className="w-24">مجموع الدرجات</th>
                </tr>
              </thead>
              <tbody>
                {matrix.rows.map((r) => (
                  <tr key={r.outcomeId}>
                    <td className="font-bold tabular-nums">{r.code}</td>
                    <td>{r.title}</td>
                    <td className="text-muted-foreground">{r.domain || "—"}</td>
                    <td className="tabular-nums">{r.questionNumbers.join("، ")}</td>
                    <td className="tabular-nums">{r.questionCount}</td>
                    <td className="font-bold tabular-nums">{r.score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
        {matrix.unlinkedOutcomeIds.length > 0 && (
          <details className="mt-3 rounded-lg border p-3 text-sm">
            <summary className="cursor-pointer font-bold">
              نواتج لم يُربط بها أي سؤال ({matrix.unlinkedOutcomeIds.length})
            </summary>
            <ul className="mt-2 space-y-1 text-muted-foreground">
              {matrix.unlinkedOutcomeIds.map((id) => {
                const l = outcomeLabel(data, id);
                return (
                  <li key={id}>
                    <b className="text-foreground">{l.code}</b> — {l.title}
                  </li>
                );
              })}
            </ul>
          </details>
        )}
      </Panel>

      {linking && (
        <LinkDialog
          ctx={ctx}
          test={test}
          questions={questions.filter((q) => linking.includes(q.id))}
          current={linking.length === 1 ? linksOf(linking[0] ?? "") : []}
          close={() => setLinking(null)}
          done={() => {
            setLinking(null);
            setSelected([]);
          }}
        />
      )}
    </>
  );
}

function QuestionRow({
  q,
  links,
  editable,
  checked,
  toggle,
  save,
  link,
  remove,
}: {
  q: NafesQuestion;
  links: NafesLink[];
  editable: boolean;
  checked: boolean;
  toggle: () => void;
  save: (patch: {
    maxScore?: number;
    reference?: string | null;
    correctAnswer?: string | null;
  }) => Promise<boolean>;
  link: () => void;
  remove: () => void;
}) {
  const [reference, setReference] = useState(q.reference ?? "");
  const [score, setScore] = useState(String(q.maxScore));
  const [answer, setAnswer] = useState(q.correctAnswer ?? "");
  useEffect(() => {
    setReference(q.reference ?? "");
    setScore(String(q.maxScore));
    setAnswer(q.correctAnswer ?? "");
  }, [q.reference, q.maxScore, q.correctAnswer]);
  const weightSum = links.reduce((n, l) => n + l.weight, 0);
  async function commitScore() {
    const value = Number(normalizeDigits(score));
    if (!(value > 0)) {
      toast.error("درجة السؤال يجب أن تكون أكبر من صفر");
      setScore(String(q.maxScore));
      return;
    }
    if (value !== q.maxScore && !(await save({ maxScore: value }))) setScore(String(q.maxScore));
  }
  const cell =
    "h-8 w-full min-w-0 rounded-md border border-transparent bg-transparent px-2 text-sm outline-hidden hover:border-border focus:border-primary disabled:hover:border-transparent";
  return (
    <tr>
      {editable && (
        <td>
          <input
            type="checkbox"
            aria-label={`تحديد السؤال ${q.number}`}
            className="size-4"
            checked={checked}
            onChange={toggle}
          />
        </td>
      )}
      <td className="font-bold tabular-nums">{q.number}</td>
      <td>
        <input
          aria-label={`وصف السؤال ${q.number}`}
          className={cell}
          disabled={!editable}
          value={reference}
          placeholder={editable ? "اختياري" : ""}
          onChange={(e) => setReference(e.target.value)}
          onBlur={() => {
            if (reference.trim() !== (q.reference ?? "")) void save({ reference });
          }}
        />
      </td>
      <td>
        <input
          aria-label={`درجة السؤال ${q.number}`}
          className={`${cell} tabular-nums`}
          inputMode="decimal"
          disabled={!editable}
          value={score}
          onChange={(e) => setScore(e.target.value)}
          onBlur={commitScore}
        />
      </td>
      <td>
        <input
          aria-label={`الإجابة الصحيحة للسؤال ${q.number}`}
          className={cell}
          disabled={!editable}
          value={answer}
          placeholder={editable ? "اختياري" : ""}
          onChange={(e) => setAnswer(e.target.value)}
          onBlur={() => {
            if (answer.trim() !== (q.correctAnswer ?? "")) void save({ correctAnswer: answer });
          }}
        />
      </td>
      <td>
        {links.length ? (
          <div className="flex flex-wrap gap-1">
            {links.map((l) => (
              <Badge
                key={l.id}
                variant="secondary"
                title={l.outcomeTitle}
                className="max-w-[18rem] gap-1"
              >
                <b className="shrink-0">{l.outcomeCode}</b>
                <span className="truncate font-normal">{l.outcomeTitle}</span>
                {links.length > 1 && <span className="shrink-0 tabular-nums">· {l.weight}٪</span>}
              </Badge>
            ))}
            {Math.abs(weightSum - 100) > 0.001 && (
              <Badge variant="destructive">مجموع الأوزان {round2(weightSum)}٪</Badge>
            )}
          </div>
        ) : (
          <span className="text-xs text-destructive">غير مربوط</span>
        )}
      </td>
      {editable && (
        <td>
          <div className="flex justify-end gap-1">
            <Button size="sm" variant="outline" onClick={link}>
              <Link2 className="size-3.5" />
              ربط
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="size-8 text-destructive"
              aria-label={`حذف السؤال ${q.number}`}
              onClick={remove}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        </td>
      )}
    </tr>
  );
}

/** Splits 100% evenly; the last outcome absorbs the rounding remainder so the sum is exactly 100. */
function evenWeights(count: number): number[] {
  if (!count) return [];
  const base = Math.floor((100 / count) * 100) / 100;
  return Array.from({ length: count }, (_, i) =>
    i === count - 1 ? round2(100 - base * (count - 1)) : base,
  );
}

function LinkDialog({
  ctx,
  test,
  questions,
  current,
  close,
  done,
}: {
  ctx: NafesCtx;
  test: NafesTest;
  questions: NafesQuestion[];
  current: NafesLink[];
  close: () => void;
  done: () => void;
}) {
  const { data } = ctx;
  const outcomes = useMemo(
    () => scopeOutcomes(data, test.subjectId, test.gradeId),
    [data, test.subjectId, test.gradeId],
  );
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<{ outcomeId: string; weight: string }[]>(
    current.map((l) => ({ outcomeId: l.outcomeId, weight: String(l.weight) })),
  );
  const [busy, setBusy] = useState(false);
  const q = search.trim();
  const shown = outcomes.filter(
    (o) =>
      !q ||
      o.title.includes(q) ||
      o.domainName.includes(q) ||
      (data.codes.get(o.id) ?? "").includes(q) ||
      normalizeDigits(data.codes.get(o.id) ?? "").includes(normalizeDigits(q)),
  );
  const sum = round2(picked.reduce((n, p) => n + Number(normalizeDigits(p.weight) || 0), 0));
  function toggle(id: string) {
    setPicked((list) => {
      const next = list.some((p) => p.outcomeId === id)
        ? list.filter((p) => p.outcomeId !== id)
        : [...list, { outcomeId: id, weight: "" }];
      const weights = evenWeights(next.length);
      return next.map((p, i) => ({ ...p, weight: String(weights[i] ?? 0) }));
    });
  }
  async function save() {
    const links = picked.map((p) => ({
      outcomeId: p.outcomeId,
      weight: Number(normalizeDigits(p.weight)),
      code: data.codes.get(p.outcomeId) ?? "",
    }));
    if (!links.length) {
      toast.error("اختر ناتج تعلم واحدًا على الأقل");
      return;
    }
    if (links.some((l) => !(l.weight > 0))) {
      toast.error("اكتب وزنًا أكبر من صفر لكل ناتج");
      return;
    }
    if (Math.abs(sum - 100) > 0.001) {
      toast.error(`مجموع الأوزان ${sum}٪ ويجب أن يساوي ١٠٠٪ حتى لا تُحتسب الدرجة مرتين`);
      return;
    }
    setBusy(true);
    try {
      for (const question of questions)
        await setQuestionLinks({ testId: test.id, questionId: question.id, links });
      await ctx.refreshTests();
      notifySuccess(questions.length > 1 ? `تم ربط ${questions.length} أسئلة` : "تم ربط السؤال");
      done();
    } catch (e) {
      toast.error(nafesError(e, "تعذر حفظ الربط"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={close}>
      <DialogContent dir="rtl" className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            ربط{" "}
            {questions.length > 1
              ? `الأسئلة ${questions.map((x) => x.number).join("، ")}`
              : `السؤال ${questions[0]?.number ?? ""}`}{" "}
            بنواتج التعلم
          </DialogTitle>
          <DialogDescription>
            نواتج «تنافس» لمادة {nameOf(data.subjects, test.subjectId)} —{" "}
            {nameOf(data.grades, test.gradeId)}. اختر ناتجًا واحدًا أو أكثر.
          </DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="بحث في النواتج"
            className="pe-9"
            placeholder="ابحث باسم الناتج أو رمزه أو مجاله"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="max-h-[42vh] space-y-1 overflow-y-auto rounded-lg border p-2">
          {shown.map((o) => {
            const on = picked.some((p) => p.outcomeId === o.id);
            return (
              <label
                key={o.id}
                className={`grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-start gap-2 rounded-md p-2 text-sm hover:bg-muted/60 ${on ? "bg-primary/5" : ""}`}
              >
                <input
                  type="checkbox"
                  className="mt-1 size-4"
                  checked={on}
                  onChange={() => toggle(o.id)}
                />
                <span className="min-w-0">
                  <b className="tabular-nums">{data.codes.get(o.id)}</b> — {o.title}
                  {o.domainName && (
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {o.domainName}
                    </span>
                  )}
                </span>
              </label>
            );
          })}
          {!shown.length && (
            <p className="p-4 text-center text-sm text-muted-foreground">
              لا يوجد ناتج مطابق للبحث.
            </p>
          )}
        </div>
        {picked.length > 1 && (
          <div className="space-y-2 rounded-lg border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold">توزيع درجة السؤال بين النواتج</p>
              <Badge variant={Math.abs(sum - 100) > 0.001 ? "destructive" : "secondary"}>
                المجموع {sum}٪
              </Badge>
            </div>
            {picked.map((p) => (
              <div
                key={p.outcomeId}
                className="grid grid-cols-[minmax(0,1fr)_5.5rem] items-center gap-2 text-sm"
              >
                <span className="truncate">
                  <b>{data.codes.get(p.outcomeId)}</b> — {outcomeLabel(data, p.outcomeId).title}
                </span>
                <Input
                  aria-label={`وزن ${data.codes.get(p.outcomeId) ?? ""}`}
                  inputMode="decimal"
                  className="h-8"
                  value={p.weight}
                  onChange={(e) =>
                    setPicked((list) =>
                      list.map((x) =>
                        x.outcomeId === p.outcomeId ? { ...x, weight: e.target.value } : x,
                      ),
                    )
                  }
                />
              </div>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            إلغاء
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy ? "جارٍ الحفظ..." : "حفظ الربط"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
