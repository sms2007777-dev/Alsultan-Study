import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loading } from "@/components/shared-ui";
import { NAFES_REPORTS, buildNafesReport, type ReportParams } from "@/lib/nafes-reports";
import { getTestScores } from "@/lib/nafes-tests-data";
import { ReportActions, ReportBlocks } from "./report-view";
import { Note, Panel, Pick, TestPick, type NafesCtx } from "./shared";

export function ReportsTab({ ctx }: { ctx: NafesCtx }) {
  const { data } = ctx;
  const [reportId, setReportId] = useState("test");
  const [gradeId, setGradeId] = useState("");
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [studentId, setStudentId] = useState("");
  const [planId, setPlanId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const report = NAFES_REPORTS.find((r) => r.id === reportId) ?? NAFES_REPORTS[0];
  const test = data.tests.find((t) => t.id === ctx.testId) ?? null;
  const perTest = report?.needs.includes("test") ?? false;
  const scopeGrade = perTest ? (test?.gradeId ?? "") : gradeId;
  const classes = data.classes.filter((c) => !scopeGrade || c.gradeId === scopeGrade);
  const activeClass = classes.some((c) => c.id === classId) ? classId : "";
  const students = data.students.filter(
    (s) => (!scopeGrade || s.gradeId === scopeGrade) && (!activeClass || s.classId === activeClass),
  );
  const activeStudent = students.some((s) => s.id === studentId) ? studentId : "";
  const needs = report?.needs ?? [];
  const missing = [
    needs.includes("test") && !test ? "الاختبار" : "",
    needs.includes("student") && !activeStudent ? "الطالب" : "",
    needs.includes("class") && !activeClass ? "الفصل" : "",
    needs.includes("grade") && !gradeId ? "الصف" : "",
    needs.includes("subject") && !subjectId ? "المادة" : "",
  ].filter(Boolean);
  const wantsScores = Boolean(report?.scores) && Boolean(test) && test?.entryMode === "detailed";
  const scores = useQuery({
    queryKey: ["nafes-scores", test?.id ?? "", activeClass],
    queryFn: () => getTestScores(test?.id ?? "", activeClass || undefined),
    enabled: wantsScores,
    staleTime: 0,
  });
  const params = useMemo<ReportParams>(
    () => ({
      ...(perTest && test ? { testId: test.id } : {}),
      ...(activeClass ? { classId: activeClass } : {}),
      ...(!perTest && gradeId ? { gradeId } : {}),
      ...(!perTest && subjectId ? { subjectId } : {}),
      ...(activeStudent ? { studentId: activeStudent } : {}),
      ...(planId ? { planId } : {}),
      ...(!perTest && from ? { from } : {}),
      ...(!perTest && to ? { to } : {}),
    }),
    [perTest, test, activeClass, gradeId, subjectId, activeStudent, planId, from, to],
  );
  const doc = useMemo(
    () =>
      report && !missing.length
        ? buildNafesReport(report.id, data, params, scores.data?.scores ?? [])
        : null,
    [report, missing.length, data, params, scores.data],
  );
  const usesStudent = needs.includes("student");
  const usesPlan = reportId === "groups" || reportId === "impact";
  const usesPeriod = !perTest && !usesStudent;

  return (
    <div className="space-y-4 student-nafes-reports">
      <Panel
        title="التقارير"
        hint="اختر التقرير ثم نطاقه؛ ما يظهر في المعاينة هو ما يُطبع ويُصدَّر."
      >
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {NAFES_REPORTS.map((r, i) => (
            <button
              key={r.id}
              type="button"
              aria-pressed={r.id === reportId}
              onClick={() => setReportId(r.id)}
              className={`rounded-lg border p-3 text-right transition ${r.id === reportId ? "border-primary bg-primary/5 ring-1 ring-primary/30" : "hover:border-primary/50"}`}
            >
              <span className="block text-sm font-bold">
                <span className="tabular-nums text-muted-foreground">{i + 1}.</span> {r.title}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{r.hint}</span>
            </button>
          ))}
        </div>
      </Panel>

      <Panel
        title="نطاق التقرير"
        actions={
          doc ? (
            <ReportActions build={() => doc} disabled={wantsScores && scores.isLoading} />
          ) : undefined
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {perTest && <TestPick ctx={ctx} className="sm:col-span-2" />}
          {!perTest && (
            <Pick
              label="الصف"
              value={gradeId}
              onChange={(v) => {
                setGradeId(v);
                setClassId("");
                setStudentId("");
              }}
              options={data.grades}
              {...(needs.includes("grade") ? {} : { all: "كل الصفوف" })}
            />
          )}
          {(!perTest || reportId !== "student") && reportId !== "grade" && (
            <Pick
              label="الفصل"
              value={activeClass}
              onChange={(v) => {
                setClassId(v);
                setStudentId("");
              }}
              options={classes}
              {...(needs.includes("class") ? {} : { all: "كل الفصول" })}
            />
          )}
          {reportId === "student" && (
            <Pick
              label="الفصل"
              value={activeClass}
              onChange={(v) => {
                setClassId(v);
                setStudentId("");
              }}
              options={classes}
              all="كل الفصول"
            />
          )}
          {usesStudent && (
            <Pick
              label="الطالب"
              value={activeStudent}
              onChange={setStudentId}
              options={students.map((s) => ({ id: s.id, name: `${s.name} — ${s.className}` }))}
              placeholder={students.length ? "اختر الطالب" : "لا يوجد طلاب"}
              className="sm:col-span-2"
            />
          )}
          {!perTest && (
            <Pick
              label="المادة"
              value={subjectId}
              onChange={setSubjectId}
              options={data.subjects}
              {...(needs.includes("subject") ? {} : { all: "كل المواد" })}
            />
          )}
          {usesPlan && (
            <Pick
              label="المجموعة العلاجية"
              value={planId}
              onChange={setPlanId}
              options={data.plans.map((p) => ({ id: p.id, name: p.title }))}
              all="كل المجموعات"
            />
          )}
          {usesPeriod && (
            <div>
              <Label htmlFor="nafes-report-from" className="text-xs text-muted-foreground">
                من تاريخ
              </Label>
              <Input
                id="nafes-report-from"
                type="date"
                dir="ltr"
                className="mt-1"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </div>
          )}
          {usesPeriod && (
            <div>
              <Label htmlFor="nafes-report-to" className="text-xs text-muted-foreground">
                إلى تاريخ
              </Label>
              <Input
                id="nafes-report-to"
                type="date"
                dir="ltr"
                className="mt-1"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </div>
          )}
        </div>
        {missing.length > 0 && (
          <div className="mt-3">
            <Note tone="warning">
              لعرض «{report?.title}» اختر: {missing.join("، ")}.
            </Note>
          </div>
        )}
      </Panel>

      {doc &&
        (wantsScores && scores.isLoading ? (
          <Loading />
        ) : (
          <Panel>
            <ReportBlocks doc={doc} />
          </Panel>
        ))}
    </div>
  );
}
