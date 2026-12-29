import { useMemo, useState } from "react";
import { ReportActions, ReportBlocks } from "@/components/nafes/report-view";
import {
  STANDARD_REPORTS,
  buildStandardReport,
  type StandardReportId,
} from "@/lib/standard-report";
import { Note, Panel, Pick, type StandardCtx } from "./shared";

export function ReportsTab({ ctx }: { ctx: StandardCtx }) {
  const [id, setId] = useState<StandardReportId>("stage");
  const report = STANDARD_REPORTS.find((r) => r.id === id) ?? STANDARD_REPORTS[0];
  const doc = useMemo(
    () =>
      buildStandardReport(
        id,
        ctx.data,
        ctx.cycle,
        ctx.stage,
        new Date().toLocaleDateString("en-CA"),
      ),
    [id, ctx.data, ctx.cycle, ctx.stage],
  );
  const missing = report.needsStage && !ctx.stage;
  return (
    <div className="space-y-5">
      <Panel
        title="التقارير الرسمية"
        actions={<ReportActions build={() => doc} disabled={missing} />}
      >
        <Pick
          className="max-w-md"
          label="نوع التقرير"
          value={id}
          onChange={(v) => setId(v as StandardReportId)}
          options={STANDARD_REPORTS.map((r) => ({ id: r.id, name: r.label }))}
        />
        {report.needsStage && ctx.stage && (
          <p className="mt-2 text-sm text-muted-foreground">الاختبار: {ctx.stage.title}</p>
        )}
      </Panel>
      {missing ? (
        <Note tone="warning">اختر الاختبار من أعلى الصفحة.</Note>
      ) : (
        <Panel>
          <div data-testid="standard-report">
            <ReportBlocks doc={doc} />
          </div>
        </Panel>
      )}
    </div>
  );
}
