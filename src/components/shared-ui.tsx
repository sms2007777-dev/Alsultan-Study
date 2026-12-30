import { useEffect, useState } from "react";
import { BookOpenCheck, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { tablePage } from "@/lib/table-page";
import { RecordPageControls } from "@/components/record-page-controls";

/** يعرض الاسم المختصر لوصف المخالفة إن وُجد، وإلا الاسم الرسمي الكامل */
export function behaviorTypeLabel(t: { name: string; short_name?: string | null }): string {
  return (t as { short_name?: string | null }).short_name || t.name;
}

/** خانة بحث موحّدة: الكتابة لا تُطبّق فورًا — زر «تطبيق» يثبّت البحث وزر «مسح» يلغيه. */
export function SearchField({
  value,
  onChange,
  placeholder,
  disabled,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    setDraft((d) => (d.trim() === value ? d : value));
  }, [value]);
  const empty = !draft.trim() && !value;
  const apply = (next: string) => {
    setDraft(next);
    onChange(next.trim());
  };
  return (
    <div className={className}>
      <div className="relative">
        <Search className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="pe-9"
          value={draft}
          disabled={disabled}
          placeholder={placeholder}
          onChange={(e) => apply(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              apply(draft);
            }
          }}
        />
      </div>
      <div className="mt-2 flex gap-2">
        <Button
          type="button"
          size="sm"
          className="flex-1"
          disabled={disabled}
          onClick={() => apply(draft)}
        >
          <Search className="size-4" /> تطبيق
        </Button>
        {!empty && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled}
            onClick={() => apply("")}
          >
            <X className="size-4" /> مسح
          </Button>
        )}
      </div>
    </div>
  );
}

export function Module({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="app-enter">
      <div className="module-heading mb-6 grid grid-cols-1 gap-4 border-b border-border/70 pb-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <div className="min-w-0">
          <div className="mb-3 h-1 w-10 rounded-full bg-primary" />
          <h2 className="text-2xl font-black md:text-3xl">{title}</h2>
          <p className="mt-1.5 max-w-3xl text-sm leading-6 text-muted-foreground">{subtitle}</p>
        </div>
        {actions && <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">{actions}</div>}
      </div>
      {children}
    </div>
  );
}

export function DataTable({
  headers,
  rows,
  hideUnderXl,
  hideUnder2xl,
  paginate = true,
}: {
  headers: React.ReactNode[];
  rows: React.ReactNode[][];
  paginate?: boolean;
  /** أسماء أعمدة تُخفى على الشاشات الأضيق من 1280px وتظهر مجددًا عند اتساعها */
  hideUnderXl?: string[];
  /** أسماء أعمدة تُخفى على الشاشات الأضيق من 1536px وتظهر مجددًا عند اتساعها */
  hideUnder2xl?: string[];
}) {
  const [requestedPage, setRequestedPage] = useState(1);
  const { page, count, start, rows: pageRows } = tablePage(rows, requestedPage);
  const visibleRows = paginate ? pageRows : rows;
  const controls = paginate && (
    <RecordPageControls
      page={page}
      count={count}
      start={start}
      shown={pageRows.length}
      total={rows.length}
      onPageChange={setRequestedPage}
    />
  );
  if (!rows.length) return <Empty title="لا توجد سجلات" subtitle="أضف أول سجل ليظهر هنا." />;
  const colCls = headers.map((h) => {
    const name = typeof h === "string" ? h : "";
    if (name && hideUnder2xl?.includes(name)) return "hidden 2xl:table-cell";
    if (name && hideUnderXl?.includes(name)) return "hidden xl:table-cell";
    return "";
  });
  return (
    <div>
      {controls}
      <div
        className="data-surface overflow-hidden rounded-lg border border-border/70 bg-card shadow-[var(--shadow-card)]"
        dir="rtl"
      >
        <Table>
          <TableHeader>
            <TableRow>
              {headers.map((h, i) => (
                <TableHead key={i} className={colCls[i]}>
                  {h}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleRows.map((row, i) => (
              <TableRow key={paginate ? start + i : i}>
                {row.map((cell, j) => (
                  <TableCell key={j} className={j < colCls.length ? colCls[j] : undefined}>
                    {cell}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {controls}
    </div>
  );
}

export function Empty({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="rounded-lg border border-dashed border-primary/25 bg-card/60 p-10 text-center shadow-sm">
      <div className="mx-auto grid size-12 place-items-center rounded-lg bg-secondary">
        <BookOpenCheck className="text-primary" />
      </div>
      <h3 className="mt-4 font-bold">{title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
    </div>
  );
}

export function Loading() {
  return (
    <div className="grid min-h-[50vh] place-items-center">
      <div className="text-center">
        <div className="mx-auto size-9 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <p className="mt-3 text-sm text-muted-foreground">جارٍ تحميل البيانات...</p>
      </div>
    </div>
  );
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat("ar-SA", { dateStyle: "medium" }).format(new Date(value));
}

export async function downloadTemplate(
  fileName: string,
  headers: string[],
  sample: Record<string, string>,
) {
  const XLSX = await import("xlsx");
  const sheet = XLSX.utils.json_to_sheet([sample], { header: headers });
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "النموذج");
  XLSX.writeFile(book, fileName);
}

/** يصدّر بيانات إلى ملف Excel مع إمكانية إضافة ورقة تعليمات */
export async function exportSheet(
  fileName: string,
  rows: Record<string, string>[],
  headers?: string[],
  notes?: string[],
  officialTitle?: string,
) {
  const XLSX = await import("xlsx");
  const book = XLSX.utils.book_new();
  // ترويسة رسمية اختيارية أعلى البيانات؛ بدونها يبقى التصدير كما كان تمامًا.
  const sheet = officialTitle
    ? XLSX.utils.aoa_to_sheet([
        ["المملكة العربية السعودية"],
        ["وزارة التعليم"],
        ["الإدارة العامة للتعليم بالمنطقة الشرقية"],
        ["ابتدائية طارق بن زياد"],
        [officialTitle],
        [],
        ...(headers ? [headers] : []),
        ...rows.map((row) =>
          (headers ?? Object.keys(row)).map((header) => row[header] ?? ""),
        ),
      ])
    : XLSX.utils.json_to_sheet(rows, headers ? { header: headers } : undefined);
  XLSX.utils.book_append_sheet(book, sheet, "البيانات");
  if (notes?.length)
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(notes.map((n) => [n])), "التعليمات");
  XLSX.writeFile(book, fileName);
}

/** يقرأ ملف Excel أو CSV ويعيد صفوفه */
export async function readSheet(file: File) {
  const XLSX = await import("xlsx");
  const isCsv = /\.csv$/i.test(file.name) || file.type === "text/csv";
  const book = isCsv
    ? XLSX.read((await file.text()).replace(/^\uFEFF/, ""), { type: "string", raw: false })
    : XLSX.read(await file.arrayBuffer());
  const first = book.SheetNames[0];
  if (!first) return [] as Record<string, unknown>[];
  const sheet = book.Sheets[first];
  if (!sheet) return [] as Record<string, unknown>[];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
}
