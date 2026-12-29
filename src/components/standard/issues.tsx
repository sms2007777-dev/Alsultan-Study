import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { confirmAction } from "@/components/ui/confirm-dialog";
import { ISSUE_KINDS, ISSUE_STATUSES } from "@/lib/standard-assessments";
import {
  deleteStandard,
  insertStandard,
  updateStandard,
  type Issue,
} from "@/lib/standard-assessments-data";
import { EvidenceCell, StudentPicker } from "./pieces";
import {
  Kpi,
  Panel,
  Pick,
  TableWrap,
  tableCls,
  canEdit,
  personName,
  studentName,
  type StandardCtx,
} from "./shared";

export function IssuesTab({ ctx }: { ctx: StandardCtx }) {
  const stage = ctx.stage;
  const [kind, setKind] = useState<string>(ISSUE_KINDS[0]);
  const [title, setTitle] = useState("");
  const [action, setAction] = useState("");
  const [students, setStudents] = useState<string[]>([]);
  const [responsible, setResponsible] = useState("");
  if (!stage) return <Panel title="المشكلات التقنية">لا توجد مرحلة مختارة.</Panel>;
  const rows = ctx.data.issues
    .filter((x) => x.stage_id === stage.id)
    .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
  const affected = new Set(rows.flatMap((x) => x.student_ids)).size;
  const add = async () => {
    if (
      await ctx.run(
        () =>
          insertStandard("standard_issues", {
            stage_id: stage.id,
            school_id: ctx.schoolId,
            created_by: ctx.userId,
            kind,
            title: title.trim(),
            action,
            student_ids: students,
            responsible_id: responsible || null,
          }),
        "سُجلت المشكلة",
      )
    ) {
      setTitle("");
      setAction("");
      setStudents([]);
    }
  };
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi label="المشكلات" value={rows.length} />
        <Kpi
          label="لم تُعالج"
          value={rows.filter((x) => x.status !== "resolved").length}
          tone="danger"
        />
        <Kpi
          label="تمت معالجتها"
          value={rows.filter((x) => x.status === "resolved").length}
          tone="success"
        />
        <Kpi label="الطلاب المتأثرون" value={affected} tone="warning" />
      </div>
      {ctx.data.canWrite && (
        <Panel title="تسجيل مشكلة تقنية">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Pick
              label="نوع المشكلة"
              value={kind}
              onChange={setKind}
              options={ISSUE_KINDS.map((k) => ({ id: k, name: k }))}
            />
            <div>
              <label className="text-xs text-muted-foreground" htmlFor="standard-issue-title">
                وصف المشكلة
              </label>
              <Input
                id="standard-issue-title"
                className="mt-1"
                value={title}
                maxLength={200}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div>
              <span className="text-xs text-muted-foreground">الطلاب المتأثرون</span>
              <div className="mt-1">
                <StudentPicker
                  ctx={ctx}
                  stageId={stage.id}
                  value={students}
                  onChange={setStudents}
                  label="الطلاب المتأثرون"
                />
              </div>
            </div>
            <Pick
              label="مسؤول المعالجة"
              value={responsible}
              onChange={setResponsible}
              options={ctx.data.staff.map((p) => ({ id: p.id, name: p.full_name }))}
              all="غير محدد"
            />
            <div className="sm:col-span-2 xl:col-span-3">
              <label className="text-xs text-muted-foreground" htmlFor="standard-issue-action">
                الإجراء المتخذ
              </label>
              <Textarea
                id="standard-issue-action"
                className="mt-1"
                rows={2}
                value={action}
                onChange={(e) => setAction(e.target.value)}
              />
            </div>
            <Button className="self-end" disabled={ctx.busy || !title.trim()} onClick={add}>
              <Plus className="size-4" />
              تسجيل المشكلة
            </Button>
          </div>
        </Panel>
      )}
      <Panel title="سجل المشكلات التقنية">
        {!rows.length ? (
          <p className="py-6 text-center text-sm text-muted-foreground">لا توجد مشكلات مسجلة.</p>
        ) : (
          <TableWrap>
            <table className={`${tableCls} min-w-[900px]`} data-testid="standard-issues">
              <thead>
                <tr>
                  <th>المشكلة</th>
                  <th>النوع</th>
                  <th>الطلاب المتأثرون</th>
                  <th>الإجراء المتخذ</th>
                  <th className="w-36">حالة المعالجة</th>
                  <th>المسؤول</th>
                  <th>الشاهد</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <IssueRow key={r.id} ctx={ctx} row={r} />
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Panel>
    </div>
  );
}
function IssueRow({ ctx, row }: { ctx: StandardCtx; row: Issue }) {
  const [action, setAction] = useState(row.action);
  const editable = canEdit(ctx, row.created_by);
  return (
    <tr>
      <td className="font-semibold">
        {row.title}
        <small className="block text-xs font-normal text-muted-foreground">
          {new Date(row.occurred_at).toLocaleString("ar-SA")}
        </small>
      </td>
      <td>{row.kind}</td>
      <td title={row.student_ids.map((id) => studentName(ctx, id)).join("، ")}>
        {row.student_ids.length
          ? `${row.student_ids.length}: ${row.student_ids
              .slice(0, 2)
              .map((id) => studentName(ctx, id))
              .join("، ")}${row.student_ids.length > 2 ? "…" : ""}`
          : "—"}
      </td>
      <td>
        <Input
          aria-label={`إجراء ${row.title}`}
          value={action}
          disabled={!editable}
          onChange={(e) => setAction(e.target.value)}
          onBlur={() => {
            if (action !== row.action)
              void ctx.run(() => updateStandard("standard_issues", row.id, { action }));
          }}
        />
      </td>
      <td>
        <Pick
          hideLabel
          label={`حالة ${row.title}`}
          value={row.status}
          onChange={(status) =>
            void ctx.run(() => updateStandard("standard_issues", row.id, { status }))
          }
          options={Object.entries(ISSUE_STATUSES).map(([id, name]) => ({ id, name }))}
          disabled={!editable || ctx.busy}
        />
      </td>
      <td>{personName(ctx, row.responsible_id)}</td>
      <td>
        <EvidenceCell
          ctx={ctx}
          stageId={row.stage_id}
          link={{ issueId: row.id }}
          label={row.title}
        />
      </td>
      <td>
        {editable && (
          <Button
            variant="ghost"
            size="icon"
            title="حذف المشكلة"
            aria-label={`حذف ${row.title}`}
            onClick={async () => {
              if (await confirmAction({ destructive: true, title: "حذف المشكلة وشواهدها؟" }))
                void ctx.run(() => deleteStandard("standard_issues", row.id), "حُذفت المشكلة");
            }}
          >
            <Trash2 className="size-4" />
          </Button>
        )}
      </td>
    </tr>
  );
}
