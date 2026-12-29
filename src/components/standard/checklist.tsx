import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { confirmAction } from "@/components/ui/confirm-dialog";
import { CHECK_STATUSES, checklistMetrics, pct } from "@/lib/standard-assessments";
import {
  deleteStandard,
  insertStandard,
  updateStandard,
  type Checklist,
} from "@/lib/standard-assessments-data";
import { EvidenceCell } from "./pieces";
import { Kpi, Panel, Pick, TableWrap, tableCls, canEdit, type StandardCtx } from "./shared";

const CATS = [
  { id: "preparation", name: "إجراءات الاستعداد" },
  { id: "execution", name: "إجراءات التنفيذ" },
];
export function ChecklistTab({ ctx }: { ctx: StandardCtx }) {
  const stage = ctx.stage;
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("preparation");
  if (!stage) return <Panel title="قائمة التحقق">لا توجد مرحلة مختارة.</Panel>;
  const rows = ctx.data.checklist.filter((c) => c.stage_id === stage.id);
  const all = checklistMetrics(rows);
  const add = async () => {
    if (
      await ctx.run(
        () =>
          insertStandard("standard_checklist", {
            stage_id: stage.id,
            school_id: ctx.schoolId,
            created_by: ctx.userId,
            category,
            title: title.trim(),
          }),
        "أُضيف الإجراء",
      )
    )
      setTitle("");
  };
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[
          { name: "الإنجاز الكلي", m: all },
          ...CATS.map((c) => ({
            name: c.name,
            m: checklistMetrics(rows.filter((r) => r.category === c.id)),
          })),
        ].map((x) => (
          <Kpi
            key={x.name}
            label={x.name}
            value={pct(x.m.pct)}
            hint={`${x.m.done} من ${x.m.total}${x.m.excluded ? ` · لا ينطبق ${x.m.excluded}` : ""}`}
            tone={x.m.pct === 100 ? "success" : "warning"}
          />
        ))}
      </div>
      {CATS.map((cat) => (
        <Panel key={cat.id} title={cat.name}>
          <TableWrap>
            <table
              className={`${tableCls} min-w-[760px]`}
              data-testid={`standard-checklist-${cat.id}`}
            >
              <thead>
                <tr>
                  <th>الإجراء</th>
                  <th className="w-36">حالة الإنجاز</th>
                  <th className="w-44">المسؤول</th>
                  <th>ملاحظات</th>
                  <th className="w-20">الشاهد</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody>
                {rows
                  .filter((r) => r.category === cat.id)
                  .map((r) => (
                    <Row key={r.id} ctx={ctx} row={r} />
                  ))}
              </tbody>
            </table>
          </TableWrap>
        </Panel>
      ))}
      {ctx.data.canWrite && (
        <Panel title="إجراء إضافي">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-end">
            <div>
              <label className="text-xs text-muted-foreground" htmlFor="standard-new-check">
                الإجراء
              </label>
              <Input
                id="standard-new-check"
                className="mt-1"
                value={title}
                maxLength={200}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <Pick label="النوع" value={category} onChange={setCategory} options={CATS} />
            <Button disabled={ctx.busy || !title.trim()} onClick={add}>
              <Plus className="size-4" />
              إضافة
            </Button>
          </div>
        </Panel>
      )}
    </div>
  );
}
function Row({ ctx, row }: { ctx: StandardCtx; row: Checklist }) {
  const [notes, setNotes] = useState(row.notes);
  const editable = ctx.data.canWrite;
  const save = (patch: Partial<Checklist>) =>
    void ctx.run(() => updateStandard("standard_checklist", row.id, patch));
  return (
    <tr>
      <td className="font-semibold">{row.title}</td>
      <td>
        <Pick
          hideLabel
          label={`حالة ${row.title}`}
          value={row.status}
          onChange={(status) => save({ status })}
          options={Object.entries(CHECK_STATUSES).map(([id, name]) => ({ id, name }))}
          disabled={!editable || ctx.busy}
        />
      </td>
      <td>
        <Pick
          hideLabel
          label={`مسؤول ${row.title}`}
          value={row.responsible_id ?? ""}
          onChange={(v) => save({ responsible_id: v || null })}
          options={ctx.data.staff.map((p) => ({ id: p.id, name: p.full_name }))}
          all="غير محدد"
          disabled={!editable || ctx.busy}
        />
      </td>
      <td>
        <Input
          aria-label={`ملاحظات ${row.title}`}
          value={notes}
          disabled={!editable}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={() => {
            if (notes !== row.notes) save({ notes });
          }}
        />
      </td>
      <td>
        <EvidenceCell
          ctx={ctx}
          stageId={row.stage_id}
          link={{ checklistId: row.id }}
          label={row.title}
        />
      </td>
      <td>
        {canEdit(ctx, row.created_by) && (
          <Button
            variant="ghost"
            size="icon"
            title="حذف الإجراء"
            aria-label={`حذف ${row.title}`}
            onClick={async () => {
              if (await confirmAction({ destructive: true, title: "حذف الإجراء وشواهده؟" }))
                void ctx.run(() => deleteStandard("standard_checklist", row.id), "حُذف الإجراء");
            }}
          >
            <Trash2 className="size-4" />
          </Button>
        )}
      </td>
    </tr>
  );
}
