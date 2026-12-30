import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export function RecordPageControls({
  page,
  count,
  start,
  shown,
  total,
  onPageChange,
}: {
  page: number;
  count: number;
  start: number;
  shown: number;
  total: number;
  onPageChange: (page: number) => void;
}) {
  if (count <= 1) return null;
  return (
    <nav
      data-record-pagination
      aria-label="صفحات السجلات"
      className="my-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-card/70 px-3 py-2.5 text-sm print:hidden"
      dir="rtl"
    >
      <span className="text-muted-foreground">
        {start + 1}–{start + shown} من {total}
      </span>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="الصفحة السابقة"
          title="الصفحة السابقة"
          disabled={page === 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronRight className="size-4" />
        </Button>
        <span className="record-page-current min-w-20 rounded-lg px-3 py-2 text-center font-black tabular-nums">
          {page} / {count}
        </span>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="الصفحة التالية"
          title="الصفحة التالية"
          disabled={page === count}
          onClick={() => onPageChange(page + 1)}
        >
          <ChevronLeft className="size-4" />
        </Button>
      </div>
    </nav>
  );
}
