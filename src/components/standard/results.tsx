import { useEffect, useRef, useState } from "react";
import { Download, FileUp, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseStandardResults, scoreSummary, pct } from "@/lib/standard-assessments";
import { stageRoster, saveStandardResults, deleteStandard } from "@/lib/standard-assessments-data";
import {
  className,
  Kpi,
  Note,
  Panel,
  Pick,
  TableWrap,
  tableCls,
  usePaged,
  subjectName,
  type StandardCtx,
} from "./shared";
export function ResultsTab({ ctx }: { ctx: StandardCtx }) {
  const stage = ctx.stage;
  const [subjectId, setSubject] = useState(""),
    [domain, setDomain] = useState(""),
    [max, setMax] = useState("20"),
    [scores, setScores] = useState<Record<string, string>>({}),
    [importErrors, setErrors] = useState<string[]>([]),
    [classId, setClass] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const roster = stageRoster(ctx.data, ctx.cycle.id, stage?.id),
    participation = new Map(
      ctx.data.participation.filter((p) => p.stage_id === stage?.id).map((p) => [p.student_id, p]),
    );
  const rows = ctx.data.results.filter((r) => r.stage_id === stage?.id),
    current = rows.filter((r) => r.subject_id === subjectId && r.domain === domain.trim());
  useEffect(() => {
    const r = ctx.data.results.filter(
      (r) =>
        r.stage_id === ctx.stage?.id && r.subject_id === subjectId && r.domain === domain.trim(),
    );
    setScores(Object.fromEntries(r.map((x) => [x.student_id, String(x.score)])));
    if (r[0]) setMax(String(r[0].max_score));
  }, [ctx.data.results, ctx.stage?.id, subjectId, domain]);
  const visible = roster.filter((s) => !classId || s.class_id === classId),
    paged = usePaged(visible);
  const scoped = rows.filter(
    (r) => (!subjectId || r.subject_id === subjectId) && (!classId || r.class_id === classId),
  );
  const stats = scoreSummary(
    scoped,
    Number(ctx.cycle.mastery_min),
    subjectId,
    domain.trim() || undefined,
  );
  const domains = [
    ...new Set(
      rows
        .filter((r) => !subjectId || r.subject_id === subjectId)
        .map((r) => r.domain)
        .filter(Boolean),
    ),
  ];
  async function save() {
    if (!stage || !subjectId) return;
    const entries = visible
      .filter((s) => scores[s.id] !== undefined && scores[s.id]?.trim() !== "")
      .map((s) => ({
        studentId: s.id,
        classId: s.class_id ?? "",
        subjectId,
        domain: domain.trim(),
        score: Number(scores[s.id]),
        maxScore: Number(max),
      }));
    if (!entries.length) {
      toast.error("أدخل نتيجة واحدة على الأقل");
      return;
    }
    if (
      entries.some(
        (x) =>
          !Number.isFinite(x.score) || x.score < 0 || !(x.maxScore > 0) || x.score > x.maxScore,
      )
    ) {
      toast.error("الدرجة يجب أن تكون بين صفر والدرجة العظمى");
      return;
    }
    await ctx.run(
      () => saveStandardResults(stage.id, ctx.schoolId, ctx.userId, entries),
      "حُفظت النتائج",
    );
  }
  async function template() {
    const XLSX = await import("xlsx");
    const book = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([
      ["رقم الطالب", "المادة", "المجال (فارغ للإجمالي)", "الدرجة", "الدرجة العظمى"],
      ...roster.map((s) => [
        s.student_number,
        ctx.data.subjects.find((x) => x.id === subjectId)?.name ?? "",
        domain,
        "",
        Number(max),
      ]),
    ]);
    XLSX.utils.book_append_sheet(book, sheet, "النتائج");
    XLSX.writeFile(book, "قالب النتائج المعيارية.xlsx");
  }
  async function importFile(f: File) {
    if (!stage) return;
    setErrors([]);
    try {
      const XLSX = await import("xlsx");
      const book = XLSX.read(await f.arrayBuffer(), { type: "array" }),
        name = book.SheetNames[0],
        sheet = name ? book.Sheets[name] : null;
      if (!sheet) throw Error("الملف لا يحتوي ورقة نتائج");
      const grid = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        defval: "",
        raw: false,
      });
      const parsed = parseStandardResults(grid, roster, ctx.data.subjects);
      const errors = [...parsed.errors];
      for (const x of parsed.entries) {
        const p = participation.get(x.studentId);
        if (!p || !["tested", "makeup"].includes(p.status))
          errors.push(
            `الطالب ${roster.find((s) => s.id === x.studentId)?.full_name}: لم يُسجل مختبرًا أو مستكملًا`,
          );
      }
      if (errors.length) {
        setErrors(errors);
        return;
      }
      if (!parsed.entries.length) throw Error("لا توجد نتائج في الملف");
      await ctx.run(
        () =>
          saveStandardResults(
            stage.id,
            ctx.schoolId,
            ctx.userId,
            parsed.entries.map((x) => ({
              ...x,
              classId: roster.find((s) => s.id === x.studentId)?.class_id ?? "",
            })),
          ),
        `استُوردت ${parsed.entries.length} نتيجة`,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر قراءة الملف");
    }
  }
  if (!stage) return <Panel title="تحليل النتائج">لا توجد مرحلة مختارة.</Panel>;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="الطلاب ذوو النتائج" value={stats.students} />
        <Kpi label="متوسط الأداء" value={pct(stats.avg)} tone="success" />
        <Kpi label="إتقان المادة / المجال" value={pct(stats.masteryPct)} tone="success" />
        <Kpi
          label="الفجوة حتى حد الإتقان"
          value={stats.gap === null ? "—" : `${stats.gap} نقطة`}
          tone="warning"
        />
      </div>
      <Panel
        title="النتائج حسب المادة والمجال"
        actions={
          <>
            <Button variant="outline" onClick={template}>
              <Download className="size-4" />
              قالب Excel
            </Button>
            {ctx.data.canWrite && (
              <>
                <Button variant="outline" disabled={ctx.busy} onClick={() => file.current?.click()}>
                  <FileUp className="size-4" />
                  استيراد Excel
                </Button>
                <Button disabled={ctx.busy || !subjectId} onClick={save}>
                  <Save className="size-4" />
                  حفظ النتائج
                </Button>
              </>
            )}
          </>
        }
      >
        <input
          ref={file}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          aria-label="استيراد النتائج"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void importFile(f);
            e.target.value = "";
          }}
        />
        <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Pick
            label="المادة"
            value={subjectId}
            onChange={setSubject}
            options={ctx.data.subjects}
          />
          <div>
            <label className="text-xs text-muted-foreground" htmlFor="standard-domain">
              المجال (فارغ للدرجة الإجمالية)
            </label>
            <Input
              id="standard-domain"
              className="mt-1"
              list="standard-domains"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
            />
            <datalist id="standard-domains">
              {domains.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="text-xs text-muted-foreground" htmlFor="standard-max">
              الدرجة العظمى
            </label>
            <Input
              id="standard-max"
              type="number"
              min="1"
              value={max}
              onChange={(e) => setMax(e.target.value)}
            />
          </div>
          <Pick
            label="الفصل"
            value={classId}
            onChange={setClass}
            options={ctx.data.classes
              .filter((c) =>
                ctx.data.targets.some((t) => t.cycle_id === ctx.cycle.id && t.class_id === c.id),
              )
              .map((c) => ({ id: c.id, name: className(ctx, c.id) }))}
            all="كل الفصول"
          />
        </div>
        {importErrors.length > 0 && (
          <Note tone="danger">
            <b>لم يُحفظ الملف</b>
            <ul className="list-disc pr-5">
              {importErrors.map((error, i) => (
                <li key={i}>{error}</li>
              ))}
            </ul>
          </Note>
        )}
        {subjectId ? (
          <>
            {paged.controls}
            <TableWrap>
              <table className={tableCls} data-testid="standard-results">
                <thead>
                  <tr>
                    <th>الطالب</th>
                    <th>الفصل</th>
                    <th>المشاركة</th>
                    <th>الدرجة</th>
                    <th>النسبة</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {paged.rows.map((s) => {
                    const p = participation.get(s.id),
                      eligible = p && ["tested", "makeup"].includes(p.status),
                      existing = current.find((r) => r.student_id === s.id),
                      value = scores[s.id] ?? "";
                    return (
                      <tr key={s.id}>
                        <td className="font-semibold">{s.full_name}</td>
                        <td>{className(ctx, s.class_id ?? "")}</td>
                        <td>
                          {p?.status === "makeup"
                            ? "استكمل"
                            : p?.status === "tested"
                              ? "اختبر"
                              : p?.status === "absent"
                                ? "غائب"
                                : "لم يُرصد"}
                        </td>
                        <td>
                          <Input
                            className="w-24"
                            type="number"
                            min="0"
                            max={max}
                            aria-label={`درجة ${s.full_name}`}
                            value={value}
                            disabled={!eligible || !ctx.data.canWrite}
                            onChange={(e) => setScores((v) => ({ ...v, [s.id]: e.target.value }))}
                          />
                        </td>
                        <td>
                          {value !== "" && Number(max) > 0
                            ? pct((Number(value) * 100) / Number(max))
                            : "—"}
                        </td>
                        <td>
                          {existing && ctx.data.canWrite && (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="حذف النتيجة"
                              aria-label={`حذف نتيجة ${s.full_name}`}
                              onClick={() =>
                                void ctx.run(
                                  () => deleteStandard("standard_results", existing.id),
                                  "حُذفت النتيجة",
                                )
                              }
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableWrap>
            {paged.controls}
          </>
        ) : (
          <p className="py-8 text-center text-muted-foreground">لم تُحدد المادة.</p>
        )}
      </Panel>
      <Panel title="تحليل المجالات والفصول">
        <TableWrap>
          <table className={tableCls}>
            <thead>
              <tr>
                <th>المادة</th>
                <th>المجال</th>
                <th>الفصل</th>
                <th>النتائج</th>
                <th>المتوسط</th>
                <th>الإتقان</th>
                <th>يحتاج دعمًا</th>
              </tr>
            </thead>
            <tbody>
              {[...new Set(scoped.map((r) => `${r.subject_id}|${r.domain}|${r.class_id}`))].map(
                (key) => {
                  const [sub, dom, cl] = key.split("|");
                  const list = scoped.filter(
                      (r) => r.subject_id === sub && r.domain === dom && r.class_id === cl,
                    ),
                    m = scoreSummary(list, Number(ctx.cycle.mastery_min), sub, dom);
                  return (
                    <tr key={key}>
                      <td>{subjectName(ctx, sub ?? "")}</td>
                      <td>{dom || "إجمالي المادة"}</td>
                      <td>{className(ctx, cl ?? "")}</td>
                      <td>{m.count}</td>
                      <td>{pct(m.avg)}</td>
                      <td>{pct(m.masteryPct)}</td>
                      <td>{m.needsSupport}</td>
                    </tr>
                  );
                },
              )}
            </tbody>
          </table>
        </TableWrap>
      </Panel>
    </div>
  );
}
