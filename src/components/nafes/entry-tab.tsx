import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Download,
  Eraser,
  FileDown,
  FileUp,
  History,
  Printer,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { confirmAction } from "@/components/ui/confirm-dialog";
import { Empty, Loading } from "@/components/shared-ui";
import { notifySuccess } from "@/lib/action-feedback";
import { eligibleStudentIds, nameOf, scopeOutcomes } from "@/lib/nafes-insights";
import {
  getScoreEdits,
  getTestScores,
  nafesError,
  saveScoreBatch,
  setNafesTestStatus,
  type NafesStudent,
  type ScoreEntry,
  type TestScores,
} from "@/lib/nafes-tests-data";
import {
  checkMatrix,
  normalizeDigits,
  parsePastedGrid,
  parseScoreCell,
  percentOf,
  round2,
  type NafesQuestion,
  type NafesTest,
} from "@/lib/nafes-tests";
import { downloadOfficialReport, printOfficialReport } from "@/lib/official-pdf";
import { Kpi, Note, Panel, Pick, TestPick, tableCls, usePaged, type NafesCtx } from "./shared";

type Row = { total: string; absent: boolean; q: Record<string, string>; rev: number };
type SaveState = "saving" | "saved" | "error";
const emptyRow = (rev = 0): Row => ({ total: "", absent: false, q: {}, rev });
const TOTAL = "total";

export function EntryTab({ ctx }: { ctx: NafesCtx }) {
  const { data } = ctx;
  const test = data.tests.find((t) => t.id === ctx.testId) ?? null;
  const [classId, setClassId] = useState("");
  const [opening, setOpening] = useState(false);
  const classes = useMemo(
    () =>
      test
        ? ctx.access.canRecord
          ? ctx.recordClasses(test.gradeId)
          : data.classes.filter((c) => c.gradeId === test.gradeId)
        : [],
    [test, ctx, data.classes],
  );
  const activeClass = classes.some((c) => c.id === classId)
    ? classId
    : classes.length === 1
      ? (classes[0]?.id ?? "")
      : "";
  const matrix =
    test?.entryMode === "detailed"
      ? checkMatrix(
          test,
          data.questions.filter((q) => q.testId === test.id),
          data.links.filter((l) => l.testId === test.id),
          scopeOutcomes(data, test.subjectId, test.gradeId).map((o) => o.id),
        )
      : null;

  async function makeReady() {
    if (!test) return;
    if (matrix && !matrix.ready) {
      toast.error("أكمل مصفوفة الأسئلة والنواتج أولًا");
      ctx.go("matrix", test.id);
      return;
    }
    setOpening(true);
    try {
      await setNafesTestStatus(test.id, "ready");
      await ctx.refreshTests();
      notifySuccess("الاختبار جاهز للرصد");
    } catch (e) {
      toast.error(nafesError(e, "تعذر فتح الرصد"));
    } finally {
      setOpening(false);
    }
  }

  return (
    <div className="space-y-4">
      <Panel title="رصد الدرجات">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <TestPick ctx={ctx} />
          <Pick
            label="الفصل"
            value={activeClass}
            onChange={setClassId}
            options={classes}
            placeholder={
              test
                ? classes.length
                  ? "اختر الفصل"
                  : "لا توجد فصول مسندة إليك"
                : "اختر الاختبار أولًا"
            }
            disabled={!test || !classes.length}
          />
        </div>
        {test && (
          <p className="mt-3 text-sm text-muted-foreground">
            {nameOf(data.subjects, test.subjectId)} · {nameOf(data.grades, test.gradeId)} · الدرجة
            الكلية {test.totalScore} ·{" "}
            {test.entryMode === "detailed"
              ? `رصد تفصيلي لـ${data.questions.filter((q) => q.testId === test.id).length} سؤالًا`
              : "رصد إجمالي"}
          </p>
        )}
      </Panel>
      {!test ? (
        <Empty title="اختر اختبارًا" subtitle="اختر الاختبار ثم الفصل لبدء الرصد." />
      ) : test.status === "draft" ? (
        <Note tone="warning">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>الاختبار «قيد الإعداد» ولم يُفتح للرصد بعد.</span>
            {ctx.canEditTest(test) && (
              <Button size="sm" disabled={opening} onClick={makeReady}>
                جعله جاهزًا للرصد
              </Button>
            )}
          </div>
        </Note>
      ) : matrix && !matrix.ready ? (
        <Note tone="warning">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>المصفوفة غير مكتملة؛ لم يبدأ الرصد.</span>
            <Button size="sm" variant="outline" onClick={() => ctx.go("matrix", test.id)}>
              مصفوفة الأسئلة والنواتج
            </Button>
          </div>
        </Note>
      ) : !classes.length ? (
        <Note tone="warning">
          لا توجد فصول مسندة إليك في {nameOf(data.grades, test.gradeId)}؛ يرصد المعلم لفصوله المسندة
          فقط.
        </Note>
      ) : !activeClass ? (
        <Empty title="اختر الفصل" subtitle="اختر الفصل لتظهر أسماء طلابه." />
      ) : (
        <EntryGrid key={`${test.id}-${activeClass}`} ctx={ctx} test={test} classId={activeClass} />
      )}
    </div>
  );
}

function buildRows(scores: TestScores): { rows: Record<string, Row>; ids: Map<string, string> } {
  const rows: Record<string, Row> = {};
  const ids = new Map<string, string>();
  const byResult = new Map<string, string>();
  for (const r of scores.results) {
    rows[r.studentId] = {
      ...emptyRow(),
      total: r.totalScore === null ? "" : String(r.totalScore),
      absent: r.isAbsent,
    };
    ids.set(r.studentId, r.id);
    byResult.set(r.id, r.studentId);
  }
  for (const s of scores.scores) {
    const row = rows[byResult.get(s.resultId) ?? ""];
    if (row) row.q[s.questionId] = String(s.score);
  }
  return { rows, ids };
}

function EntryGrid({ ctx, test, classId }: { ctx: NafesCtx; test: NafesTest; classId: string }) {
  const { data } = ctx;
  const qc = useQueryClient();
  const detailed = test.entryMode === "detailed";
  const questions = useMemo(
    () =>
      detailed
        ? data.questions.filter((q) => q.testId === test.id).sort((a, b) => a.number - b.number)
        : [],
    [data.questions, test.id, detailed],
  );
  const questionsById = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions]);
  const students = useMemo(() => {
    const byId = new Map(data.students.map((s) => [s.id, s]));
    return eligibleStudentIds(data, test, classId)
      .map((id) => byId.get(id))
      .filter((s): s is NafesStudent => Boolean(s))
      .sort((a, b) => a.name.localeCompare(b.name, "ar"));
  }, [data, test, classId]);
  const scores = useQuery({
    queryKey: ["nafes-scores", test.id, classId],
    queryFn: () => getTestScores(test.id, classId),
    staleTime: 0,
    refetchOnWindowFocus: false,
  });
  const canWrite =
    ctx.access.canRecord &&
    (test.status !== "approved" || ctx.access.canManage) &&
    ctx.recordClasses(test.gradeId).some((c) => c.id === classId);

  const [rows, setRows] = useState<Record<string, Row>>({});
  const [states, setStates] = useState<Record<string, SaveState>>({});
  const [search, setSearch] = useState("");
  const [marks, setMarks] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const idsRef = useRef(new Map<string, string>());
  const loadedAt = useRef(0);
  useEffect(() => {
    if (!scores.data || scores.dataUpdatedAt === loadedAt.current) return;
    loadedAt.current = scores.dataUpdatedAt;
    const built = buildRows(scores.data);
    idsRef.current = built.ids;
    setRows(built.rows);
  }, [scores.data, scores.dataUpdatedAt]);

  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshResults = ctx.refreshResults;
  const scheduleRefresh = useCallback(() => {
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => {
      refreshTimer.current = null;
      void refreshResults();
    }, 1200);
  }, [refreshResults]);
  useEffect(
    () => () => {
      if (refreshTimer.current) {
        clearTimeout(refreshTimer.current);
        void refreshResults();
      }
    },
    [refreshResults],
  );

  const bump = useCallback(
    (ids: string[]) =>
      setRows((prev) => {
        const next = { ...prev };
        for (const id of ids) {
          const r = next[id] ?? emptyRow();
          next[id] = { ...r, rev: r.rev + 1 };
        }
        return next;
      }),
    [],
  );
  // Serialize writes so fast keyboard navigation cannot race result creation or overwrite the next question.
  const writeQueue = useRef<Promise<unknown>>(Promise.resolve());
  const persist = useCallback(
    (entries: ScoreEntry[], nextRows: Record<string, Row>) => {
      if (!entries.length) return Promise.resolve(true);
      const ids = entries.map((e) => e.studentId);
      const before = rowsRef.current;
      rowsRef.current = { ...before, ...nextRows };
      setRows(rowsRef.current);
      setStates((s) => ({ ...s, ...Object.fromEntries(ids.map((id) => [id, "saving" as const])) }));
      const work = async () => {
        try {
          const current = entries.map((e) => ({
            ...e,
            resultId: idsRef.current.get(e.studentId) ?? e.resultId,
          }));
          const saved = await saveScoreBatch({
            testId: test.id,
            userId: ctx.userId,
            entries: current,
          });
          for (const id of ids) {
            const resultId = saved.get(id);
            if (resultId) idsRef.current.set(id, resultId);
            else idsRef.current.delete(id);
          }
          setStates((s) => ({
            ...s,
            ...Object.fromEntries(ids.map((id) => [id, "saved" as const])),
          }));
          scheduleRefresh();
          return true;
        } catch (e) {
          toast.error(nafesError(e, "تعذر حفظ الدرجة"));
          setStates((s) => ({
            ...s,
            ...Object.fromEntries(ids.map((id) => [id, "error" as const])),
          }));
          setRows((prev) => {
            const restored = { ...prev };
            for (const id of ids)
              if (prev[id]?.rev === nextRows[id]?.rev)
                restored[id] = { ...(before[id] ?? emptyRow()), rev: (prev[id]?.rev ?? 0) + 1 };
            rowsRef.current = restored;
            return restored;
          });
          return false;
        }
      };
      const pending = writeQueue.current.then(work, work);
      writeQueue.current = pending;
      return pending;
    },
    [test.id, ctx.userId, scheduleRefresh],
  );

  /** Turns one typed value into a pending change, or null when nothing changes. */
  const plan = useCallback(
    (
      studentId: string,
      col: string,
      raw: string,
      base: Row,
    ): { entry: ScoreEntry; row: Row } | "invalid" | null => {
      const question = col === TOTAL ? null : questionsById.get(col);
      const parsed = parseScoreCell(raw, question ? question.maxScore : test.totalScore);
      const resultId = idsRef.current.get(studentId);
      const prev = col === TOTAL ? base.total : (base.q[col] ?? "");
      if (parsed.kind === "invalid") return "invalid";
      if (parsed.kind === "absent")
        return base.absent
          ? null
          : {
              entry: { studentId, resultId, absent: true, ...(detailed ? {} : { total: null }) },
              row: { ...emptyRow(base.rev + 1), absent: true },
            };
      if (parsed.kind === "empty") {
        if (!prev) return null;
        if (col === TOTAL)
          return { entry: { studentId, resultId, clear: true }, row: emptyRow(base.rev + 1) };
        const q = { ...base.q };
        delete q[col];
        return {
          entry: { studentId, resultId, questions: [{ questionId: col, score: null }] },
          row: { ...base, q, rev: base.rev + 1 },
        };
      }
      const text = String(parsed.value);
      if (text === prev && !base.absent)
        return raw.trim() === prev
          ? null
          : { entry: { studentId, resultId }, row: { ...base, rev: base.rev + 1 } };
      if (col === TOTAL)
        return {
          entry: { studentId, resultId, total: parsed.value, absent: false },
          row: { ...base, absent: false, total: text, rev: base.rev + 1 },
        };
      return {
        entry: {
          studentId,
          resultId,
          ...(base.absent ? { absent: false } : {}),
          questions: [{ questionId: col, score: parsed.value }],
        },
        row: { ...base, absent: false, q: { ...base.q, [col]: text }, rev: base.rev + 1 },
      };
    },
    [questionsById, test.totalScore, detailed],
  );

  const commit = useCallback(
    async (studentId: string, col: string, raw: string) => {
      const change = plan(studentId, col, raw, rowsRef.current[studentId] ?? emptyRow());
      if (change === "invalid") {
        const max = col === TOTAL ? test.totalScore : (questionsById.get(col)?.maxScore ?? 0);
        toast.error(`قيمة غير مقبولة — الدرجة من 0 إلى ${max}، أو «غ» للغائب`);
        bump([studentId]);
        return;
      }
      if (!change) return;
      const hasWrite =
        change.entry.clear ||
        change.entry.total !== undefined ||
        change.entry.absent !== undefined ||
        (change.entry.questions?.length ?? 0) > 0;
      if (!hasWrite) {
        setRows((prev) => ({ ...prev, [studentId]: change.row }));
        return;
      }
      await persist([change.entry], { [studentId]: change.row });
    },
    [plan, persist, bump, test.totalScore, questionsById],
  );

  const setAbsent = useCallback(
    (studentId: string, absent: boolean) => {
      const base = rowsRef.current[studentId] ?? emptyRow();
      void persist(
        [
          {
            studentId,
            resultId: idsRef.current.get(studentId),
            absent,
            ...(detailed ? {} : { total: null }),
          },
        ],
        { [studentId]: { ...emptyRow(base.rev + 1), absent } },
      );
    },
    [persist, detailed],
  );
  const clearRow = useCallback(
    async (student: NafesStudent) => {
      const resultId = idsRef.current.get(student.id);
      if (!resultId) return;
      if (
        !(await confirmAction({
          destructive: true,
          title: `مسح رصد الطالب ${student.name} في هذا الاختبار؟ يُسجَّل المسح في سجل التعديلات.`,
        }))
      )
        return;
      await persist([{ studentId: student.id, resultId, clear: true }], {
        [student.id]: emptyRow((rowsRef.current[student.id]?.rev ?? 0) + 1),
      });
    },
    [persist],
  );

  const q = normalizeDigits(search.trim());
  const visible = useMemo(
    () =>
      students.filter(
        (s) => !q || s.name.includes(search.trim()) || normalizeDigits(s.number).includes(q),
      ),
    [students, q, search],
  );
  const paged = usePaged(visible);
  const columns = useMemo(
    () => (detailed ? questions.map((x) => x.id) : [TOTAL]),
    [detailed, questions],
  );

  /** Applies a block of values (pasted or imported) starting at one cell, validating every value before saving once. */
  const applyGrid = useCallback(
    async (targets: { student: NafesStudent; values: { col: string; raw: string }[] }[]) => {
      const entries = new Map<string, ScoreEntry>();
      const next: Record<string, Row> = {};
      let invalid = 0;
      let applied = 0;
      for (const t of targets) {
        let base = rowsRef.current[t.student.id] ?? emptyRow();
        for (const v of t.values) {
          const change = plan(t.student.id, v.col, v.raw, base);
          if (change === "invalid") {
            invalid += 1;
            continue;
          }
          if (!change) continue;
          base = change.row;
          applied += 1;
          const prev = entries.get(t.student.id);
          entries.set(
            t.student.id,
            change.entry.clear || change.entry.absent
              ? change.entry
              : {
                  ...prev,
                  ...change.entry,
                  questions: [
                    ...(prev?.questions ?? []).filter(
                      (x) => !change.entry.questions?.some((y) => y.questionId === x.questionId),
                    ),
                    ...(change.entry.questions ?? []),
                  ],
                  ...(prev?.absent === false || change.entry.absent === false
                    ? { absent: false }
                    : {}),
                },
          );
          next[t.student.id] = base;
        }
      }
      if (!entries.size) {
        if (invalid) toast.error(`لم تُحفظ ${invalid} قيمة غير مقبولة`);
        else toast.info("لا توجد قيم جديدة للحفظ");
        return;
      }
      if (await persist([...entries.values()], next)) {
        notifySuccess(`تم حفظ ${applied} درجة لـ${entries.size} طالبًا`);
        if (invalid) toast.warning(`تُركت ${invalid} قيمة غير مقبولة دون حفظ`);
      }
    },
    [plan, persist],
  );

  const onPaste = useCallback(
    (e: React.ClipboardEvent<HTMLTableElement>) => {
      const target = e.target as HTMLElement;
      const r = Number(target.dataset["r"]);
      const c = Number(target.dataset["c"]);
      if (!canWrite || Number.isNaN(r) || Number.isNaN(c)) return;
      const grid = parsePastedGrid(e.clipboardData.getData("text"));
      if (grid.length <= 1 && (grid[0]?.length ?? 0) <= 1) return;
      e.preventDefault();
      (target as HTMLInputElement).blur?.();
      void applyGrid(
        grid
          .map((line, i) => ({ student: visible[r + i], line }))
          .filter((x): x is { student: NafesStudent; line: string[] } => Boolean(x.student))
          .map((x) => ({
            student: x.student,
            values: x.line
              .map((raw, j) => ({ col: columns[c + j] ?? "", raw }))
              .filter((v) => v.col),
          })),
      );
    },
    [canWrite, applyGrid, visible, columns],
  );

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTableElement>) => {
      const target = e.target as HTMLElement;
      const r = Number(target.dataset["r"]);
      const c = Number(target.dataset["c"]);
      if (Number.isNaN(r) || Number.isNaN(c) || e.altKey || e.ctrlKey || e.metaKey) return;
      if (!target.hasAttribute("data-r")) return;
      const move =
        e.key === "Enter" || e.key === "ArrowDown"
          ? [1, 0]
          : e.key === "ArrowUp"
            ? [-1, 0]
            : detailed && e.key === "ArrowLeft"
              ? [0, 1]
              : detailed && e.key === "ArrowRight"
                ? [0, -1]
                : null;
      if (!move) return;
      const next = e.currentTarget.querySelector<HTMLElement>(
        `[data-r="${r + (move[0] ?? 0)}"][data-c="${c + (move[1] ?? 0)}"]`,
      );
      if (next) {
        e.preventDefault();
        next.focus();
        if (next instanceof HTMLInputElement) next.select();
      }
    },
    [detailed],
  );

  async function importFile(file: File) {
    try {
      const XLSX = await import("xlsx");
      const book = XLSX.read(await file.arrayBuffer());
      const sheet = book.Sheets[book.SheetNames[0] ?? ""];
      if (!sheet) throw new Error("الملف لا يحتوي على بيانات");
      const table = XLSX.utils
        .sheet_to_json<unknown[]>(sheet, { header: 1, defval: "" })
        .map((line) => line.map((v) => String(v ?? "").trim()));
      const head = table[0] ?? [];
      const numberCol = head.findIndex((h) => h.includes("رقم"));
      const nameCol = head.findIndex((h) => h.includes("اسم"));
      if (numberCol < 0 && nameCol < 0)
        throw new Error("يجب أن يحتوي الصف الأول على عمود «رقم الطالب» أو «اسم الطالب»");
      const scoreCols = detailed
        ? questions
            .map((x) => ({
              col: x.id,
              index: head.findIndex(
                (h) =>
                  normalizeDigits(h).replace(/[^\d]/g, "") === String(x.number) &&
                  !h.includes("رقم"),
              ),
            }))
            .filter((x) => x.index >= 0)
        : [{ col: TOTAL, index: head.findIndex((h) => h.includes("الدرجة")) }].filter(
            (x) => x.index >= 0,
          );
      if (!scoreCols.length)
        throw new Error(
          detailed ? "لم أجد أعمدة بأرقام الأسئلة (1، 2، 3 ...)" : "لم أجد عمود «الدرجة»",
        );
      const byNumber = new Map(students.map((s) => [normalizeDigits(s.number), s]));
      const byName = new Map(students.map((s) => [s.name.trim(), s]));
      let unmatched = 0;
      const targets = table
        .slice(1)
        .filter((line) => line.some(Boolean))
        .flatMap((line) => {
          const student =
            (numberCol >= 0 ? byNumber.get(normalizeDigits(line[numberCol] ?? "")) : undefined) ??
            (nameCol >= 0 ? byName.get(line[nameCol] ?? "") : undefined);
          if (!student) {
            unmatched += 1;
            return [];
          }
          return [
            {
              student,
              values: scoreCols
                .map((x) => ({ col: x.col, raw: line[x.index] ?? "" }))
                .filter((v) => v.raw !== ""),
            },
          ];
        });
      await applyGrid(targets);
      if (unmatched) toast.warning(`${unmatched} صفًا لم يطابق طالبًا في هذا الفصل`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر قراءة الملف");
    }
  }
  async function template() {
    const XLSX = await import("xlsx");
    const head = [
      "رقم الطالب",
      "اسم الطالب",
      ...(detailed ? questions.map((x) => String(x.number)) : ["الدرجة"]),
    ];
    const sheet = XLSX.utils.aoa_to_sheet([head, ...students.map((s) => [s.number, s.name])]);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "الدرجات");
    XLSX.writeFile(book, `قالب رصد ${test.title} - ${nameOf(data.classes, classId)}.xlsx`);
  }

  const rowTotal = (row: Row | undefined) => {
    if (!row || row.absent) return null;
    if (!detailed) return row.total === "" ? null : Number(row.total);
    const values = Object.values(row.q);
    return values.length ? round2(values.reduce((n, v) => n + Number(v), 0)) : null;
  };
  const answered = (row: Row | undefined) =>
    row ? Object.keys(row.q).filter((id) => questionsById.has(id)).length : 0;
  const summary = useMemo(() => {
    let recorded = 0;
    let absent = 0;
    let partial = 0;
    for (const s of students) {
      const row = rows[s.id];
      if (row?.absent) absent += 1;
      else if (rowTotal(row) !== null) {
        recorded += 1;
        if (detailed && answered(row) < questions.length) partial += 1;
      }
    }
    return { recorded, absent, partial, remaining: students.length - recorded - absent };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, students, detailed, questions.length]);

  function sheet() {
    const className = nameOf(data.classes, classId);
    return {
      title: `كشف رصد ${test.title}`,
      subtitle: `${nameOf(data.subjects, test.subjectId)} — ${nameOf(data.grades, test.gradeId)} / ${className} — ${test.testDate}`,
      headers: [
        "م",
        "رقم الطالب",
        "اسم الطالب",
        ...(detailed ? questions.map((x) => `س${x.number}`) : []),
        "الدرجة",
        "النسبة",
      ],
      rows: students.map((s, i) => {
        const row = rows[s.id];
        const total = rowTotal(row);
        return [
          i + 1,
          s.number,
          s.name,
          ...(detailed ? questions.map((x) => row?.q[x.id] ?? "") : []),
          row?.absent ? "غائب" : (total ?? ""),
          total === null ? "" : `${percentOf(total, test.totalScore) ?? 0}٪`,
        ];
      }),
      summary: [
        `الدرجة الكلية: ${test.totalScore}`,
        `المرصودون: ${summary.recorded}`,
        `الغائبون: ${summary.absent}`,
        `المتبقون: ${summary.remaining}`,
      ],
      orientation: (detailed && questions.length > 8 ? "landscape" : "portrait") as
        "landscape" | "portrait",
      compact: detailed && questions.length > 12,
    };
  }
  const report = (fn: typeof printOfficialReport) =>
    fn(sheet()).catch((e: unknown) =>
      toast.error(e instanceof Error ? e.message : "تعذر تجهيز الكشف"),
    );

  if (scores.isLoading) return <Loading />;
  if (scores.error)
    return (
      <Empty
        title="تعذر تحميل الدرجات"
        subtitle={nafesError(scores.error, "تحقق من الاتصال ثم حاول مجددًا.")}
      />
    );
  if (!students.length)
    return <Empty title="لا يوجد طلاب" subtitle="لا يوجد طلاب مسجلون في هذا الفصل." />;

  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="طلاب الفصل" value={students.length} tone="muted" />
        <Kpi
          label="المرصودون"
          value={summary.recorded}
          tone="success"
          {...(summary.partial ? { hint: `${summary.partial} رصد جزئي` } : {})}
        />
        <Kpi label="الغائبون" value={summary.absent} tone="warning" />
        <Kpi
          label="المتبقون"
          value={summary.remaining}
          tone={summary.remaining ? "danger" : "success"}
        />
      </div>
      {!canWrite && (
        <Note>
          {test.status === "approved"
            ? "الاختبار معتمد؛ تعديل الدرجات للمدير والوكيل فقط."
            : "العرض للاطلاع فقط؛ الرصد للمعلم المسند للفصل أو الإدارة."}
        </Note>
      )}
      <Panel>
        <div className="mb-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="بحث عن طالب"
              className="pe-9"
              placeholder="ابحث باسم الطالب أو رقمه"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {detailed && canWrite && (
              <label className="inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm">
                <Switch checked={marks} onCheckedChange={setMarks} aria-label="إدخال صح أو خطأ" />
                صح / خطأ
              </label>
            )}
            {canWrite && (
              <Button size="sm" variant="outline" onClick={template}>
                <Download className="size-4" />
                قالب Excel
              </Button>
            )}
            {canWrite && (
              <Button size="sm" variant="outline" asChild>
                <label className="cursor-pointer">
                  <FileUp className="size-4" />
                  استيراد ملف
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) void importFile(f);
                    }}
                  />
                </label>
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => report(printOfficialReport)}>
              <Printer className="size-4" />
              طباعة الكشف
            </Button>
            <Button size="sm" variant="outline" onClick={() => report(downloadOfficialReport)}>
              <FileDown className="size-4" />
              PDF
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setShowLog(true)}>
              <History className="size-4" />
              سجل التعديلات
            </Button>
          </div>
        </div>
        {canWrite && (
          <p className="mb-3 text-xs text-muted-foreground">
            اكتب الدرجة ثم Enter للانتقال للطالب التالي
            {detailed ? "، والأسهم للتنقل بين الأسئلة" : ""}. «غ» للغائب. للصق من Excel انسخ{" "}
            {detailed ? "أعمدة الأسئلة" : "عمود الدرجات"} بترتيب الطلاب ثم الصقها في أول خانة.
          </p>
        )}
        {paged.controls}
        <div className="max-h-[70vh] overflow-auto rounded-lg border border-border/70">
          <table
            className={`${tableCls} ${detailed ? "min-w-max" : "min-w-[560px]"}`}
            onPaste={onPaste}
            onKeyDown={onKeyDown}
            data-testid="nafes-entry-table"
          >
            <thead className="sticky top-0 z-20">
              <tr>
                <th className="w-10">م</th>
                <th className="w-24">رقم الطالب</th>
                <th className={detailed ? "sticky right-0 z-10 min-w-40 bg-muted" : ""}>
                  اسم الطالب
                </th>
                {detailed ? (
                  questions.map((x) => (
                    <th key={x.id} className="w-14 text-center">
                      <span className="block">س{x.number}</span>
                      <span className="block font-normal">/{x.maxScore}</span>
                    </th>
                  ))
                ) : (
                  <th className="w-28">الدرجة المحصلة</th>
                )}
                {detailed ? <th className="w-20">المجموع</th> : <th className="w-20">الكلية</th>}
                <th className="w-20">النسبة</th>
                <th className="w-14">غائب</th>
                <th className="w-28">حالة الرصد</th>
                {canWrite && <th className="w-10" />}
              </tr>
            </thead>
            <tbody>
              {paged.rows.map((s, i) => (
                <EntryRow
                  key={s.id}
                  index={paged.start + i}
                  student={s}
                  row={rows[s.id]}
                  state={states[s.id]}
                  questions={questions}
                  detailed={detailed}
                  marks={marks}
                  canWrite={canWrite}
                  totalScore={test.totalScore}
                  commit={commit}
                  setAbsent={setAbsent}
                  clearRow={clearRow}
                />
              ))}
            </tbody>
          </table>
        </div>
        {paged.controls}
        {!visible.length && (
          <p className="py-4 text-center text-sm text-muted-foreground">
            لا يوجد طالب مطابق للبحث.
          </p>
        )}
      </Panel>
      {showLog && (
        <EditLog
          testId={test.id}
          close={() => {
            setShowLog(false);
            void qc.removeQueries({ queryKey: ["nafes-score-edits", test.id] });
          }}
        />
      )}
    </>
  );
}

const cellCls =
  "h-9 w-full min-w-0 rounded-md border border-input bg-background text-center text-sm tabular-nums outline-hidden focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:bg-muted/50 disabled:text-muted-foreground";

function ScoreCell({
  value,
  rev,
  r,
  c,
  disabled,
  label,
  onCommit,
}: {
  value: string;
  rev: number;
  r: number;
  c: number;
  disabled: boolean;
  label: string;
  onCommit: (raw: string) => void;
}) {
  const [text, setText] = useState(value);
  useEffect(() => {
    setText(value);
  }, [value, rev]);
  return (
    <input
      aria-label={label}
      data-r={r}
      data-c={c}
      className={cellCls}
      inputMode="decimal"
      autoComplete="off"
      disabled={disabled}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onFocus={(e) => e.target.select()}
      onBlur={() => {
        if (text.trim() !== value) onCommit(text);
      }}
    />
  );
}

const EntryRow = memo(function EntryRow({
  index,
  student,
  row,
  state,
  questions,
  detailed,
  marks,
  canWrite,
  totalScore,
  commit,
  setAbsent,
  clearRow,
}: {
  index: number;
  student: NafesStudent;
  row: Row | undefined;
  state: SaveState | undefined;
  questions: NafesQuestion[];
  detailed: boolean;
  marks: boolean;
  canWrite: boolean;
  totalScore: number;
  commit: (studentId: string, col: string, raw: string) => void;
  setAbsent: (studentId: string, absent: boolean) => void;
  clearRow: (student: NafesStudent) => void;
}) {
  const absent = row?.absent === true;
  const rev = row?.rev ?? 0;
  const answered = detailed ? questions.filter((x) => row?.q[x.id] !== undefined).length : 0;
  const total = absent
    ? null
    : detailed
      ? answered
        ? round2(questions.reduce((n, x) => n + Number(row?.q[x.id] ?? 0), 0))
        : null
      : row?.total
        ? Number(row.total)
        : null;
  const pct = total === null ? null : percentOf(total, totalScore);
  const status =
    state === "saving" ? (
      <span className="text-muted-foreground">جارٍ الحفظ…</span>
    ) : state === "error" ? (
      <span className="text-destructive">لم تُحفظ</span>
    ) : absent ? (
      <Badge variant="outline" className="border-warning/40 bg-warning/10 text-warning">
        غائب
      </Badge>
    ) : total === null ? (
      <span className="text-muted-foreground">لم يُرصد</span>
    ) : detailed && answered < questions.length ? (
      <span className="text-warning">
        جزئي {answered}/{questions.length}
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 text-success">
        <Check className="size-3.5" />
        تم الحفظ
      </span>
    );
  return (
    <tr className={absent ? "bg-warning/5" : undefined}>
      <td className="tabular-nums text-muted-foreground">{index + 1}</td>
      <td className="tabular-nums">{student.number}</td>
      <td className={`font-medium ${detailed ? "sticky right-0 z-10 bg-card" : ""}`}>
        {student.name}
      </td>
      {detailed ? (
        questions.map((x, c) => (
          <td key={x.id} className="!px-1">
            {marks ? (
              <button
                type="button"
                data-r={index}
                data-c={c}
                aria-label={`${student.name} — السؤال ${x.number}`}
                disabled={!canWrite || absent}
                className={`${cellCls} font-bold ${row?.q[x.id] === undefined ? "" : Number(row.q[x.id]) >= x.maxScore ? "border-success/50 bg-success/15 text-success" : "border-destructive/40 bg-destructive/10 text-destructive"}`}
                onClick={() =>
                  commit(
                    student.id,
                    x.id,
                    row?.q[x.id] === undefined
                      ? String(x.maxScore)
                      : Number(row.q[x.id]) >= x.maxScore
                        ? "0"
                        : "",
                  )
                }
              >
                {row?.q[x.id] === undefined
                  ? ""
                  : Number(row.q[x.id]) >= x.maxScore
                    ? "✓"
                    : Number(row.q[x.id]) === 0
                      ? "✗"
                      : row.q[x.id]}
              </button>
            ) : (
              <ScoreCell
                value={row?.q[x.id] ?? ""}
                rev={rev}
                r={index}
                c={c}
                disabled={!canWrite || absent}
                label={`${student.name} — السؤال ${x.number}`}
                onCommit={(raw) => commit(student.id, x.id, raw)}
              />
            )}
          </td>
        ))
      ) : (
        <td>
          <ScoreCell
            value={row?.total ?? ""}
            rev={rev}
            r={index}
            c={0}
            disabled={!canWrite || absent}
            label={`درجة ${student.name}`}
            onCommit={(raw) => commit(student.id, TOTAL, raw)}
          />
        </td>
      )}
      {detailed ? (
        <td className="font-bold tabular-nums">{total ?? "—"}</td>
      ) : (
        <td className="tabular-nums text-muted-foreground">{totalScore}</td>
      )}
      <td className="tabular-nums">{pct === null ? "—" : `${pct}٪`}</td>
      <td>
        <input
          type="checkbox"
          className="size-4"
          aria-label={`غياب ${student.name}`}
          disabled={!canWrite}
          checked={absent}
          onChange={(e) => setAbsent(student.id, e.target.checked)}
        />
      </td>
      <td className="text-xs">{status}</td>
      {canWrite && (
        <td>
          {(total !== null || absent || answered > 0) && (
            <Button
              size="icon"
              variant="ghost"
              className="size-8 text-muted-foreground"
              aria-label={`مسح رصد ${student.name}`}
              onClick={() => clearRow(student)}
            >
              <Eraser className="size-4" />
            </Button>
          )}
        </td>
      )}
    </tr>
  );
});

const changeLabels: Record<string, string> = {
  update: "تعديل درجة",
  delete: "حذف درجة",
  absent: "تسجيل غياب",
  present: "إلغاء غياب",
};
function EditLog({ testId, close }: { testId: string; close: () => void }) {
  const log = useQuery({
    queryKey: ["nafes-score-edits", testId],
    queryFn: () => getScoreEdits(testId),
    staleTime: 0,
  });
  return (
    <Dialog open onOpenChange={close}>
      <DialogContent dir="rtl" className="max-h-[88vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>سجل تعديل الدرجات</DialogTitle>
          <DialogDescription>
            كل تعديل أو حذف لدرجة بعد حفظها يُسجَّل هنا تلقائيًا بمن عدّل ومتى والقيمة السابقة.
          </DialogDescription>
        </DialogHeader>
        {log.isLoading ? (
          <Loading />
        ) : !log.data?.length ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            لا توجد تعديلات مسجلة{log.error ? " أو لا تملك صلاحية الاطلاع" : ""}.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className={`${tableCls} min-w-[620px]`}>
              <thead>
                <tr>
                  <th>الطالب</th>
                  <th>السؤال</th>
                  <th>الإجراء</th>
                  <th>السابقة</th>
                  <th>الجديدة</th>
                  <th>بواسطة</th>
                  <th>الوقت</th>
                </tr>
              </thead>
              <tbody>
                {log.data.map((e) => (
                  <tr key={e.id}>
                    <td className="font-medium">{e.studentName}</td>
                    <td className="tabular-nums">{e.questionNumber ?? "الإجمالي"}</td>
                    <td>{changeLabels[e.change] ?? e.change}</td>
                    <td className="tabular-nums">{e.oldScore ?? "—"}</td>
                    <td className="tabular-nums">{e.newScore ?? "—"}</td>
                    <td>{e.editedBy}</td>
                    <td className="text-xs text-muted-foreground">
                      {new Intl.DateTimeFormat("ar-SA", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      }).format(new Date(e.editedAt))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex justify-end">
          <Button variant="outline" onClick={close}>
            <X className="size-4" />
            إغلاق
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
