import { useEffect, useMemo, useState } from "react";
import { Check, CheckCheck, Search, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { PARTICIPATION_STATUSES, participationMetrics, pct } from "@/lib/standard-assessments";
import {
  stageRoster,
  saveStandardParticipation,
  type Participation,
} from "@/lib/standard-assessments-data";
import {
  className,
  Kpi,
  Panel,
  Pick,
  TableWrap,
  tableCls,
  usePaged,
  type StandardCtx,
} from "./shared";
export function ParticipationTab({ ctx }: { ctx: StandardCtx }) {
  const stage = ctx.stage;
  const [search, setSearch] = useState(""),
    [classId, setClassId] = useState(""),
    [selected, setSelected] = useState<string[]>([]);
  const roster = useMemo(
    () => stageRoster(ctx.data, ctx.cycle.id, stage?.id),
    [ctx.data, ctx.cycle.id, stage?.id],
  );
  const rows = ctx.data.participation.filter((p) => p.stage_id === stage?.id),
    byStudent = new Map(rows.map((p) => [p.student_id, p]));
  const scoped = roster.filter(
    (s) =>
      (!classId || s.class_id === classId) &&
      (!search || s.full_name.includes(search) || s.student_number.includes(search)),
  );
  const paged = usePaged(scoped);
  const stats = participationMetrics(
    roster.map((s) => s.id),
    rows,
  );
  const classes = ctx.data.classes.filter((c) =>
    ctx.data.targets.some((t) => t.cycle_id === ctx.cycle.id && t.class_id === c.id),
  );
  async function bulk() {
    if (!stage || !selected.length) return;
    const eligible = roster.filter(
      (s) =>
        selected.includes(s.id) &&
        (!byStudent.get(s.id) || byStudent.get(s.id)?.status === "pending"),
    );
    if (!eligible.length) {
      toast.error("المحددون لديهم حالة محفوظة؛ عدّل حالة الطالب منفردًا");
      return;
    }
    if (
      await ctx.run(
        () =>
          saveStandardParticipation(
            stage.id,
            ctx.schoolId,
            ctx.userId,
            eligible.map((s) => ({
              studentId: s.id,
              classId: s.class_id ?? "",
              status: "tested",
              absenceReason: "",
              action: "",
              makeupOn: "",
            })),
          ),
        `حُفظت مشاركة ${eligible.length} طالبًا`,
      )
    )
      setSelected([]);
  }
  if (!stage) return <Panel title="المشاركة والغياب">لا توجد مرحلة مختارة.</Panel>;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <Kpi label="المستهدفون" value={stats.targeted} />
        <Kpi label="اختبروا" value={stats.tested} tone="success" />
        <Kpi label="الغياب الحالي" value={stats.absent} tone="danger" />
        <Kpi label="لم يُرصد" value={stats.pending} tone="warning" />
        <Kpi label="نسبة المشاركة" value={pct(stats.participationPct)} tone="success" />
        <Kpi label="نسبة الغياب" value={pct(stats.absencePct)} tone="danger" />
      </div>
      <Panel
        title="رصد الطلاب"
        hint={`استكمل الاختبار: ${stats.makeup} · الغياب قبل الاستكمال: ${stats.initialAbsent} · اكتمال الرصد: ${pct(stats.coveragePct)}`}
        actions={
          ctx.data.canWrite && selected.length ? (
            <Button disabled={ctx.busy} onClick={bulk}>
              <CheckCheck className="size-4" />
              تسجيل المحدد مختبرًا ({selected.length})
            </Button>
          ) : undefined
        }
      >
        <div className="mb-3 grid gap-3 sm:grid-cols-2">
          <div className="relative">
            <Search className="absolute right-3 top-3 size-4 text-muted-foreground" />
            <Input
              className="pr-9"
              aria-label="بحث الطلاب"
              placeholder="اسم الطالب أو رقمه"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Pick
            label="الفصل"
            value={classId}
            onChange={setClassId}
            options={classes.map((c) => ({ id: c.id, name: `${c.gradeName} / ${c.name}` }))}
            all="كل الفصول المستهدفة"
          />
        </div>
        {paged.controls}
        <TableWrap>
          <table className={`${tableCls} min-w-[820px]`} data-testid="standard-participation">
            <thead>
              <tr>
                <th>
                  {ctx.data.canWrite && (
                    <input
                      type="checkbox"
                      aria-label="تحديد كل الطلاب الظاهرين"
                      checked={scoped.length > 0 && scoped.every((s) => selected.includes(s.id))}
                      onChange={(e) => setSelected(e.target.checked ? scoped.map((s) => s.id) : [])}
                    />
                  )}
                </th>
                <th>الطالب</th>
                <th>الفصل</th>
                <th>الحالة</th>
                <th>سبب الغياب والإجراء</th>
                <th>تاريخ الاستكمال</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {paged.rows.map((s) => (
                <StudentRow
                  key={s.id}
                  ctx={ctx}
                  student={s}
                  row={byStudent.get(s.id)}
                  selected={selected.includes(s.id)}
                  toggle={() =>
                    setSelected((v) =>
                      v.includes(s.id) ? v.filter((id) => id !== s.id) : [...v, s.id],
                    )
                  }
                />
              ))}
            </tbody>
          </table>
        </TableWrap>
        {paged.controls}
      </Panel>
      <Panel title="المشاركة بحسب الفصول">
        <TableWrap>
          <table className={tableCls}>
            <thead>
              <tr>
                <th>الفصل</th>
                <th>المستهدفون</th>
                <th>اختبروا</th>
                <th>الغائبون</th>
                <th>لم يُرصد</th>
                <th>المشاركة</th>
                <th>الغياب</th>
              </tr>
            </thead>
            <tbody>
              {classes.map((c) => {
                const m = participationMetrics(
                  roster.filter((s) => s.class_id === c.id).map((s) => s.id),
                  rows,
                );
                return (
                  <tr key={c.id}>
                    <td>{className(ctx, c.id)}</td>
                    <td>{m.targeted}</td>
                    <td>{m.tested}</td>
                    <td>{m.absent}</td>
                    <td>{m.pending}</td>
                    <td>{pct(m.participationPct)}</td>
                    <td>{pct(m.absencePct)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      </Panel>
    </div>
  );
}
function StudentRow({
  ctx,
  student,
  row,
  selected,
  toggle,
}: {
  ctx: StandardCtx;
  student: StandardCtx["data"]["students"][number];
  row: Participation | undefined;
  selected: boolean;
  toggle: () => void;
}) {
  const [status, setStatus] = useState<Participation["status"]>(row?.status ?? "pending"),
    [reason, setReason] = useState(row?.absence_reason ?? ""),
    [action, setAction] = useState(row?.action ?? ""),
    [date, setDate] = useState(row?.makeup_on ?? "");
  useEffect(() => {
    setStatus(row?.status ?? "pending");
    setReason(row?.absence_reason ?? "");
    setAction(row?.action ?? "");
    setDate(row?.makeup_on ?? "");
  }, [row]);
  const absence = status === "absent" || status === "makeup";
  const label = `${student.full_name}`;
  const save = () => {
    if (!ctx.stage) return;
    void ctx.run(
      () =>
        saveStandardParticipation(ctx.stage?.id ?? "", ctx.schoolId, ctx.userId, [
          {
            studentId: student.id,
            classId: student.class_id ?? "",
            status,
            absenceReason: absence ? reason : "",
            action,
            makeupOn: status === "makeup" ? date : "",
          },
        ]),
      "حُفظت حالة الطالب",
    );
  };
  return (
    <tr>
      <td>
        {ctx.data.canWrite && (
          <input
            type="checkbox"
            aria-label={`تحديد ${label}`}
            checked={selected}
            onChange={toggle}
          />
        )}
      </td>
      <td className="min-w-44 font-semibold">
        {student.full_name}
        <small className="block text-xs text-muted-foreground">{student.student_number}</small>
      </td>
      <td>{className(ctx, student.class_id ?? "")}</td>
      <td className="min-w-40">
        <Pick
          hideLabel
          label={`حالة ${label}`}
          value={status}
          onChange={(v) => setStatus(v as Participation["status"])}
          options={Object.entries(PARTICIPATION_STATUSES).map(([id, name]) => ({ id, name }))}
          disabled={!ctx.data.canWrite}
        />
      </td>
      <td className="min-w-52">
        {absence && (
          <Input
            aria-label={`سبب غياب ${label}`}
            placeholder="سبب الغياب"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={!ctx.data.canWrite}
          />
        )}
        <Input
          className="mt-1"
          aria-label={`إجراء ${label}`}
          placeholder="الإجراء المتخذ"
          value={action}
          onChange={(e) => setAction(e.target.value)}
          disabled={!ctx.data.canWrite}
        />
      </td>
      <td>
        {status === "makeup" && (
          <Input
            type="date"
            aria-label={`استكمال ${label}`}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            disabled={!ctx.data.canWrite}
          />
        )}
      </td>
      <td>
        {ctx.data.canWrite ? (
          <Button
            variant="outline"
            size="icon"
            title="حفظ حالة الطالب"
            aria-label={`حفظ ${label}`}
            disabled={ctx.busy}
            onClick={save}
          >
            <Save className="size-4" />
          </Button>
        ) : (
          <Check className="size-4" />
        )}
      </td>
    </tr>
  );
}
