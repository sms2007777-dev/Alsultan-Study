import { useState, type ReactNode } from "react";
import { DataTable } from "@/components/shared-ui";
import { tablePage } from "@/lib/table-page";
import { RecordPageControls } from "@/components/record-page-controls";

export function PagedRecordTable<T>({
  records,
  renderRow,
  headers,
  hideUnder2xl,
}: {
  records: T[];
  renderRow: (record: T) => ReactNode[];
  headers: ReactNode[];
  hideUnder2xl?: string[];
}) {
  const [requestedPage, setRequestedPage] = useState(1);
  const { page, count, start, rows } = tablePage(records, requestedPage);
  const controls = (
    <RecordPageControls
      page={page}
      count={count}
      start={start}
      shown={rows.length}
      total={records.length}
      onPageChange={setRequestedPage}
    />
  );
  return (
    <div>
      {controls}
      <DataTable
        paginate={false}
        headers={headers}
        {...(hideUnder2xl ? { hideUnder2xl } : {})}
        rows={rows.map(renderRow)}
      />
      {controls}
    </div>
  );
}
