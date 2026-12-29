import { useRef, useState } from "react";
import { ExternalLink, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { confirmAction } from "@/components/ui/confirm-dialog";
import { STANDARD_PHASES } from "@/lib/standard-assessments";
import {
  openStandardEvidence,
  removeStandardEvidence,
  standardError,
  uploadStandardEvidence,
  type Evidence,
} from "@/lib/standard-assessments-data";
import {
  Kpi,
  Panel,
  Pick,
  TableWrap,
  tableCls,
  canEdit,
  personName,
  usePaged,
  type StandardCtx,
} from "./shared";

/** One centre for every proof of the programme; each row names its stage and the action it documents. */
export function EvidenceTab({ ctx }: { ctx: StandardCtx }) {
  const stages = ctx.data.stages.filter((s) => s.cycle_id === ctx.cycle.id);
  const stageIds = new Set(stages.map((s) => s.id));
  const [stageFilter, setStageFilter] = useState("");
  const [kind, setKind] = useState("");
  const [search, setSearch] = useState("");
  const [title, setTitle] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const linkOf = (e: Evidence) => {
    if (e.checklist_id)
      return {
        kind: "check",
        type: "إجراء استعداد أو تنفيذ",
        name: ctx.data.checklist.find((c) => c.id === e.checklist_id)?.title ?? "—",
      };
    if (e.issue_id)
      return {
        kind: "issue",
        type: "مشكلة تقنية",
        name: ctx.data.issues.find((c) => c.id === e.issue_id)?.title ?? "—",
      };
    if (e.plan_id)
      return {
        kind: "plan",
        type: "معالجة تعليمية",
        name: ctx.data.plans.find((c) => c.id === e.plan_id)?.skill ?? "—",
      };
    return { kind: "general", type: "شاهد عام للمرحلة", name: "—" };
  };
  const all = ctx.data.evidence
    .filter((e) => stageIds.has(e.stage_id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const rows = all.filter(
    (e) =>
      (!stageFilter || e.stage_id === stageFilter) &&
      (!kind || linkOf(e).kind === kind) &&
      (!search || e.title.includes(search) || linkOf(e).name.includes(search)),
  );
  const paged = usePaged(rows);
  const stage = (id: string) => stages.find((s) => s.id === id);
  const count = (k: string) => all.filter((e) => linkOf(e).kind === k).length;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Kpi label="كل الشواهد" value={all.length} />
        <Kpi label="الاستعداد والتنفيذ" value={count("check")} />
        <Kpi label="المشكلات التقنية" value={count("issue")} />
        <Kpi label="المعالجة التعليمية" value={count("plan")} />
        <Kpi label="شواهد عامة" value={count("general")} />
      </div>
      {ctx.data.canWrite && ctx.stage && (
        <Panel
          title="شاهد عام للمرحلة"
          hint={`يُحفظ ضمن «${ctx.stage.title}». شواهد الإجراءات والمشكلات والمعالجات تُرفق من صفوفها مباشرة.`}
        >
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <div>
              <label className="text-xs text-muted-foreground" htmlFor="standard-evidence-title">
                عنوان الشاهد
              </label>
              <Input
                id="standard-evidence-title"
                className="mt-1"
                value={title}
                maxLength={160}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <Button disabled={ctx.busy || !title.trim()} onClick={() => file.current?.click()}>
              <Upload className="size-4" />
              رفع صورة أو PDF
            </Button>
          </div>
          <input
            ref={file}
            type="file"
            className="hidden"
            accept="application/pdf,image/png,image/jpeg,image/webp"
            aria-label="ملف الشاهد العام"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              const st = ctx.stage;
              if (
                f &&
                st &&
                (await ctx.run(
                  () =>
                    uploadStandardEvidence({
                      file: f,
                      stageId: st.id,
                      schoolId: ctx.schoolId,
                      userId: ctx.userId,
                      title,
                      description: "",
                    }),
                  "حُفظ الشاهد",
                ))
              )
                setTitle("");
            }}
          />
        </Panel>
      )}
      <Panel title="مركز الشواهد">
        <div className="mb-3 grid gap-3 sm:grid-cols-3">
          <Pick
            label="المرحلة"
            value={stageFilter}
            onChange={setStageFilter}
            options={stages.map((s) => ({ id: s.id, name: s.title }))}
            all="كل المراحل"
          />
          <Pick
            label="نوع الارتباط"
            value={kind}
            onChange={setKind}
            options={[
              { id: "check", name: "الاستعداد والتنفيذ" },
              { id: "issue", name: "المشكلات التقنية" },
              { id: "plan", name: "المعالجة التعليمية" },
              { id: "general", name: "شواهد عامة" },
            ]}
            all="كل الأنواع"
          />
          <div>
            <label className="text-xs text-muted-foreground" htmlFor="standard-evidence-search">
              بحث
            </label>
            <Input
              id="standard-evidence-search"
              className="mt-1"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        {!rows.length ? (
          <p className="py-6 text-center text-sm text-muted-foreground">لا توجد شواهد.</p>
        ) : (
          <>
            {paged.controls}
            <TableWrap>
              <table className={`${tableCls} min-w-[820px]`} data-testid="standard-evidence">
                <thead>
                  <tr>
                    <th>الشاهد</th>
                    <th>المرحلة</th>
                    <th>نوع الارتباط</th>
                    <th>الإجراء المرتبط</th>
                    <th>أضافه</th>
                    <th>التاريخ</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {paged.rows.map((e) => {
                    const l = linkOf(e);
                    const st = stage(e.stage_id);
                    return (
                      <tr key={e.id}>
                        <td className="font-semibold">{e.title}</td>
                        <td>
                          {st?.title ?? "—"}
                          <small className="block text-xs text-muted-foreground">
                            {st ? (STANDARD_PHASES as Record<string, string>)[st.phase] : ""}
                          </small>
                        </td>
                        <td>{l.type}</td>
                        <td>{l.name}</td>
                        <td>{personName(ctx, e.created_by)}</td>
                        <td>{new Date(e.created_at).toLocaleDateString("ar-SA")}</td>
                        <td className="whitespace-nowrap">
                          <Button
                            variant="ghost"
                            size="icon"
                            title="فتح الشاهد"
                            aria-label={`فتح ${e.title}`}
                            onClick={() =>
                              void openStandardEvidence(e).catch((err) =>
                                toast.error(standardError(err)),
                              )
                            }
                          >
                            <ExternalLink className="size-4" />
                          </Button>
                          {canEdit(ctx, e.created_by) && (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="حذف الشاهد"
                              aria-label={`حذف ${e.title}`}
                              onClick={async () => {
                                if (
                                  await confirmAction({
                                    destructive: true,
                                    title: "حذف الشاهد نهائيًا؟",
                                  })
                                )
                                  void ctx.run(() => removeStandardEvidence(e), "حُذف الشاهد");
                              }}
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
        )}
      </Panel>
    </div>
  );
}
