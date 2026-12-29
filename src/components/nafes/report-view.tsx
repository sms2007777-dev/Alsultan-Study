import { useState } from "react";
import { FileDown, FileSpreadsheet, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  downloadNafesReportExcel,
  downloadNafesReportPdf,
  printNafesReport,
  type ReportDoc,
} from "@/lib/nafes-reports";
import { PctBar, TableWrap, tableCls } from "./shared";

/** Print, PDF and Excel for one report; `build` may load extra marks first. */
export function ReportActions({
  build,
  disabled,
  size = "sm",
}: {
  build: () => Promise<ReportDoc> | ReportDoc;
  disabled?: boolean;
  size?: "sm" | "default";
}) {
  const [busy, setBusy] = useState("");
  const run = async (key: string, fn: (doc: ReportDoc) => Promise<void>) => {
    setBusy(key);
    try {
      await fn(await build());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر تجهيز التقرير");
    } finally {
      setBusy("");
    }
  };
  const off = Boolean(disabled) || busy !== "";
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        size={size}
        variant="outline"
        disabled={off}
        onClick={() => run("print", printNafesReport)}
      >
        <Printer className="size-4" />
        {busy === "print" ? "جارٍ التجهيز..." : "طباعة"}
      </Button>
      <Button
        size={size}
        variant="outline"
        disabled={off}
        onClick={() => run("pdf", downloadNafesReportPdf)}
      >
        <FileDown className="size-4" />
        {busy === "pdf" ? "جارٍ التجهيز..." : "PDF"}
      </Button>
      <Button
        size={size}
        variant="outline"
        disabled={off}
        onClick={() => run("excel", downloadNafesReportExcel)}
      >
        <FileSpreadsheet className="size-4" />
        {busy === "excel" ? "جارٍ التجهيز..." : "Excel"}
      </Button>
    </div>
  );
}

/** On-screen view of exactly what the report prints. */
export function ReportBlocks({ doc }: { doc: ReportDoc }) {
  return (
    <div className="brand-nafes-report space-y-5" data-testid="nafes-report-preview">
      <div>
        <h3 className="text-lg font-black text-primary">{doc.title}</h3>
        <p className="text-sm text-muted-foreground">{doc.subtitle}</p>
      </div>
      {doc.meta.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {doc.meta.map(([k, v]) => (
            <div key={k} className="brand-nafes-report-meta rounded-lg border bg-muted/40 px-3 py-2 text-sm">
              <span className="block text-xs text-muted-foreground">{k}</span>
              {v}
            </div>
          ))}
        </div>
      )}
      {doc.blocks.map((b, i) =>
        b.kind === "kpis" ? (
          <div key={i} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {b.items.map((x) => (
              <div key={x.label} className="brand-nafes-report-kpi rounded-lg border p-3 text-center">
                <span className="block text-xs text-muted-foreground">{x.label}</span>
                <b className="text-lg tabular-nums">{x.value}</b>
              </div>
            ))}
          </div>
        ) : b.kind === "text" ? (
          b.lines.length ? (
            <div key={i}>
              <h4 className="brand-nafes-report-heading mb-1 border-r-4 border-primary pr-2 font-bold">{b.title}</h4>
              <ul className="list-disc space-y-0.5 pr-6 text-sm text-muted-foreground">
                {b.lines.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
          ) : null
        ) : b.kind === "bars" ? (
          b.items.length ? (
            <div key={i}>
              <h4 className="brand-nafes-report-heading mb-2 border-r-4 border-primary pr-2 font-bold">{b.title}</h4>
              <div className="space-y-2">
                {b.items.map((x) => (
                  <div
                    key={x.label}
                    className="grid gap-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)] sm:items-center"
                  >
                    <span className="truncate text-sm" title={x.label}>
                      {x.label}
                    </span>
                    <PctBar pct={x.pct} settings={doc.settings} />
                  </div>
                ))}
              </div>
            </div>
          ) : null
        ) : (
          <div key={i}>
            <h4 className="mb-2 border-r-4 border-primary pr-2 font-bold">
              {b.title}{" "}
              {b.rows.length > 0 && (
                <span className="text-xs font-normal text-muted-foreground">({b.rows.length})</span>
              )}
            </h4>
            {b.rows.length ? (
              <TableWrap>
                <table className={`${tableCls} min-w-[560px]`}>
                  <thead>
                    <tr>
                      {b.head.map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, j) => (
                      <tr key={j}>
                        {r.map((c, k) => (
                          <td key={k} className={typeof c === "number" ? "tabular-nums" : ""}>
                            {c}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            ) : (
              <p className="brand-nafes-report-empty rounded-lg border border-dashed p-3 text-center text-sm text-muted-foreground">
                {b.empty ?? "لا توجد بيانات."}
              </p>
            )}
          </div>
        ),
      )}
    </div>
  );
}
