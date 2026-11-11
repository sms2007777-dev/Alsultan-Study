import { useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/shared-ui";
import { tablePage } from "@/lib/table-page";

export function PagedRecordTable<T>({ records, renderRow, headers, hideUnder2xl }: {
  records: T[];
  renderRow: (record: T) => ReactNode[];
  headers: ReactNode[];
  hideUnder2xl?: string[];
}) {
  const [requestedPage, setRequestedPage] = useState(1);
  const { page, count, start, rows } = tablePage(records, requestedPage);
  const controls = count > 1 && <nav aria-label="صفحات السجلات" className="my-3 flex flex-wrap items-center justify-between gap-2 text-sm">
    <span className="text-muted-foreground">{start + 1}–{start + rows.length} من {records.length}</span>
    <div className="flex items-center gap-2">
      <Button type="button" variant="outline" size="icon" aria-label="الصفحة السابقة" title="الصفحة السابقة" disabled={page === 1} onClick={() => setRequestedPage(page - 1)}><ChevronRight className="size-4" /></Button>
      <span className="min-w-20 text-center">{page} / {count}</span>
      <Button type="button" variant="outline" size="icon" aria-label="الصفحة التالية" title="الصفحة التالية" disabled={page === count} onClick={() => setRequestedPage(page + 1)}><ChevronLeft className="size-4" /></Button>
    </div>
  </nav>;
  return <div>{controls}<DataTable headers={headers} {...(hideUnder2xl ? { hideUnder2xl } : {})} rows={rows.map(renderRow)} />{controls}</div>;
}