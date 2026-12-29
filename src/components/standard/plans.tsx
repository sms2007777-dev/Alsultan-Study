import { useState } from "react";
import { Plus, Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { confirmAction } from "@/components/ui/confirm-dialog";
import { PLAN_STATUSES, pct, scoreCells, scoreSummary } from "@/lib/standard-assessments";
import {
  deleteStandard,
  insertStandard,
  updateStandard,
  type Plan,
} from "@/lib/standard-assessments-data";
import { EvidenceCell, StudentPicker } from "./pieces";
import {
  Kpi,
  Note,
  Panel,
  Pick,
  TableWrap,
  tableCls,
  canEdit,
  personName,
  studentName,
  subjectName,
  type StandardCtx,
} from "./shared";

export function PlansTab({ ctx }: { ctx: StandardCtx }) {
  const stage = ctx.stage;
  const mastery = Number(ctx.cycle.mastery_min);
  const [subjectId, setSubject] = useState("");
  const [domain, setDomain] = useState("");
  const [skill, setSkill] = useState("");
  const [students, setStudents] = useState<string[]>([]);
  const [teacher, setTeacher] = useState("");
  const [action, setAction] = useState("");
  const [planned, setPlanned] = useState("");
  if (!stage) return <Panel title="المعالجة التعليمية">لا توجد مرحلة مختارة.</Panel>;
  const results = ctx.data.results.filter((r) => r.stage_id === stage.id);
  const rows = ctx.data.plans.filter((x) => x.stage_id === stage.id);
  const combos = [...new Set(results.map((r) => `${r.subject_id}|${r.domain}`))]
    .map((k) => {
      const [sid = "", dom = ""] = k.split("|");
      return { sid, dom, m: scoreSummary(results, mastery, sid, dom) };
    })
    .filter((x) => x.m.needsSupport > 0)
    .sort((a, b) => (a.m.avg ?? 0) - (b.m.avg ?? 0));
  const below = (sid: string, dom: string) =>
    scoreCells(results, sid, dom)
      .filter((c) => c.value < mastery)
      .map((c) => c.studentId);
  const suggest = () => {
    if (!subjectId) {
      toast.error("حدد المادة أولًا");
      return;
    }
    const ids = below(subjectId, domain.trim());
    setStudents(ids);
    if (!ids.length) toast.info("لا يوجد طلاب دون حد الإتقان في هذه المادة والمجال");
  };
  const add = async () => {
    if (
      await ctx.run(
        () =>
          insertStandard("standard_plans", {
            stage_id: stage.id,
            school_id: ctx.schoolId,
            created_by: ctx.userId,
            subject_id: subjectId,
            domain: domain.trim(),
            skill: skill.trim(),
            student_ids: students,
            teacher_id: teacher,
            action,
            planned_on: planned || null,
          }),
        "أُضيفت المعالجة",
      )
    ) {
      setSkill("");
      setAction("");
      setStudents([]);
    }
  };
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi label="خطط المعالجة" value={rows.length} />
        <Kpi label="منفذة" value={rows.filter((x) => x.status === "done").length} tone="success" />
        <Kpi
          label="قيد التنفيذ والمخططة"
          value={rows.filter((x) => x.status !== "done").length}
          tone="warning"
        />
        <Kpi label="الطلاب المستهدفون" value={new Set(rows.flatMap((x) => x.student_ids)).size} />
      </div>
      <Panel
        title="المجالات التي تحتاج تحسينًا"
        hint={`مرتبة من الأضعف، وفق نتائج «${stage.title}» وحد الإتقان ${mastery}٪`}
      >
        {!combos.length ? (
          <Note>
            {results.length
              ? "جميع النتائج المرصودة عند حد الإتقان أو أعلى."
              : "لم تُرصد نتائج هذا الاختبار بعد؛ تظهر الفجوات هنا تلقائيًا بعد رصدها."}
          </Note>
        ) : (
          <TableWrap>
            <table className={tableCls}>
              <thead>
                <tr>
                  <th>المادة</th>
                  <th>المجال</th>
                  <th>المتوسط</th>
                  <th>الفجوة</th>
                  <th>يحتاجون دعمًا</th>
                  <th>معالجات مسجلة</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {combos.map((x) => (
                  <tr key={`${x.sid}|${x.dom}`}>
                    <td>{subjectName(ctx, x.sid)}</td>
                    <td>{x.dom || "إجمالي المادة"}</td>
                    <td>{pct(x.m.avg)}</td>
                    <td>{x.m.gap} نقطة</td>
                    <td>{x.m.needsSupport}</td>
                    <td>
                      {rows.filter((p) => p.subject_id === x.sid && p.domain === x.dom).length}
                    </td>
                    <td>
                      {ctx.data.canWrite && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setSubject(x.sid);
                            setDomain(x.dom);
                            setStudents(below(x.sid, x.dom));
                          }}
                        >
                          إعداد معالجة
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Panel>
      {ctx.data.canWrite && (
        <Panel title="معالجة تعليمية جديدة">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Pick
              label="المادة"
              value={subjectId}
              onChange={setSubject}
              options={ctx.data.subjects}
            />
            <div>
              <label className="text-xs text-muted-foreground" htmlFor="standard-plan-domain">
                المجال
              </label>
              <Input
                id="standard-plan-domain"
                className="mt-1"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground" htmlFor="standard-plan-skill">
                المهارة المستهدفة
              </label>
              <Input
                id="standard-plan-skill"
                className="mt-1"
                value={skill}
                maxLength={200}
                onChange={(e) => setSkill(e.target.value)}
              />
            </div>
            <Pick
              label="المعلم المسؤول"
              value={teacher}
              onChange={setTeacher}
              options={ctx.data.teachers.map((p) => ({ id: p.id, name: p.full_name }))}
            />
            <div>
              <span className="text-xs text-muted-foreground">الطلاب المستهدفون</span>
              <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <StudentPicker
                  ctx={ctx}
                  stageId={stage.id}
                  value={students}
                  onChange={setStudents}
                  label="الطلاب المستهدفون"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  title="تحديد من هم دون حد الإتقان"
                  aria-label="تحديد من هم دون حد الإتقان"
                  onClick={suggest}
                >
                  <Wand2 className="size-4" />
                </Button>
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground" htmlFor="standard-plan-date">
                تاريخ البدء
              </label>
              <Input
                id="standard-plan-date"
                className="mt-1"
                type="date"
                value={planned}
                onChange={(e) => setPlanned(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs text-muted-foreground" htmlFor="standard-plan-action">
                الإجراءات العلاجية
              </label>
              <Textarea
                id="standard-plan-action"
                className="mt-1"
                rows={2}
                value={action}
                onChange={(e) => setAction(e.target.value)}
              />
            </div>
            <Button
              disabled={ctx.busy || !subjectId || !skill.trim() || !teacher || !students.length}
              onClick={add}
            >
              <Plus className="size-4" />
              إضافة المعالجة
            </Button>
          </div>
        </Panel>
      )}
      <Panel title="متابعة المعالجة">
        {!rows.length ? (
          <p className="py-6 text-center text-sm text-muted-foreground">لم تُسجل معالجة تعليمية.</p>
        ) : (
          <TableWrap>
            <table className={`${tableCls} min-w-[920px]`} data-testid="standard-plans">
              <thead>
                <tr>
                  <th>المهارة</th>
                  <th>المادة والمجال</th>
                  <th>الطلاب</th>
                  <th>المعلم المسؤول</th>
                  <th>الإجراءات</th>
                  <th className="w-36">الحالة</th>
                  <th>الشواهد</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <PlanRow key={r.id} ctx={ctx} row={r} />
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Panel>
    </div>
  );
}
function PlanRow({ ctx, row }: { ctx: StandardCtx; row: Plan }) {
  const editable = canEdit(ctx, row.created_by);
  const setStatus = (status: string) =>
    void ctx.run(() =>
      updateStandard("standard_plans", row.id, {
        status,
        completed_on:
          status === "done" ? (row.completed_on ?? new Date().toLocaleDateString("en-CA")) : null,
      }),
    );
  return (
    <tr>
      <td className="font-semibold">{row.skill}</td>
      <td>
        {subjectName(ctx, row.subject_id)}
        <small className="block text-xs text-muted-foreground">
          {row.domain || "إجمالي المادة"}
        </small>
      </td>
      <td title={row.student_ids.map((id) => studentName(ctx, id)).join("، ")}>
        {row.student_ids.length}
      </td>
      <td>{personName(ctx, row.teacher_id)}</td>
      <td className="max-w-64 whitespace-pre-wrap">{row.action || "—"}</td>
      <td>
        <Pick
          hideLabel
          label={`حالة ${row.skill}`}
          value={row.status}
          onChange={setStatus}
          options={Object.entries(PLAN_STATUSES).map(([id, name]) => ({ id, name }))}
          disabled={!editable || ctx.busy}
        />
        {row.completed_on && (
          <small className="text-xs text-muted-foreground">نُفذت {row.completed_on}</small>
        )}
      </td>
      <td>
        <EvidenceCell
          ctx={ctx}
          stageId={row.stage_id}
          link={{ planId: row.id }}
          label={row.skill}
        />
      </td>
      <td>
        {canEdit(ctx, row.created_by) && (
          <Button
            variant="ghost"
            size="icon"
            title="حذف المعالجة"
            aria-label={`حذف ${row.skill}`}
            onClick={async () => {
              if (await confirmAction({ destructive: true, title: "حذف المعالجة وشواهدها؟" }))
                void ctx.run(() => deleteStandard("standard_plans", row.id), "حُذفت المعالجة");
            }}
          >
            <Trash2 className="size-4" />
          </Button>
        )}
      </td>
    </tr>
  );
}
