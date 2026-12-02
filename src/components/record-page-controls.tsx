import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export function RecordPageControls({ page, count, start, shown, total, onPageChange }: {
  page: number; count: number; start: number; shown: number; total: number;
  onPageChange: (page: number) => void;
}) {
  if (count <= 1) return null;
  return <nav aria-label="صفحات السجلات" className="my-3 flex flex-wrap items-center justify-between gap-2 text-sm print:hidden" dir="rtl">
    <span className="text-muted-foreground">{start + 1}–{start + shown} من {total}</span>
    <div className="flex items-center gap-2">
      <Button type="button" variant="outline" size="icon" aria-label="الصفحة السابقة" title="الصفحة السابقة" disabled={page === 1} onClick={() => onPageChange(page - 1)}><ChevronRight className="size-4" /></Button>
      <span className="min-w-20 text-center">{page} / {count}</span>
      <Button type="button" variant="outline" size="icon" aria-label="الصفحة التالية" title="الصفحة التالية" disabled={page === count} onClick={() => onPageChange(page + 1)}><ChevronLeft className="size-4" /></Button>
    </div>
  </nav>;
}