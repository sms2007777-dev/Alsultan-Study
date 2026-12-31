import { useEffect, useRef, useState } from "react";
import { BookOpenCheck, LayoutGrid, Search, X } from "lucide-react";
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
        className="data-surface luxury-table-frame overflow-hidden rounded-lg border bg-card"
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
      <div className="app-icon-tile tone-royal mx-auto size-12">
        <BookOpenCheck className="size-6" />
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
  rows: Record<string, string | number>[],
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

/* ===== نظام عرض الأقسام الداخلية: مربعات زرقاء فاتحة تفتح الوحدات ===== */

export type UnitItem = {
  value: string;
  label: string;
  icon?: React.ComponentType<{ className?: string }> | undefined;
  count?: React.ReactNode;
};

/**
 * يعرض وحدات القسم أولًا كشبكة مربعات صغيرة منظمة زرقاء فاتحة (3 في الصف على الجوال)،
 * والضغط على مربع يفتح وحدته نفسها مع شريط رجوع وتنقّل سريع بين الوحدات.
 * يدعم التحكم الخارجي (value/onChange) أو الداخلي (defaultValue + دالة عرض).
 */
export function UnitHub({
  items,
  value: controlledValue,
  onChange,
  defaultValue,
  children,
}: {
  items: UnitItem[];
  value?: string;
  onChange?: (value: string) => void;
  defaultValue?: string;
  children: React.ReactNode | ((value: string, setValue: (v: string) => void) => React.ReactNode);
}) {
  const [internalValue, setInternalValue] = useState(defaultValue ?? items[0]?.value ?? "");
  const value = controlledValue ?? internalValue;
  const setValue = (next: string) => {
    if (controlledValue === undefined) setInternalValue(next);
    onChange?.(next);
  };
  const [open, setOpen] = useState(false);
  const prevValue = useRef(value);
  // أي تغيير خارجي للقيمة (زر من خارج الوحدات) يفتح الوحدة المطلوبة مباشرة.
  useEffect(() => {
    if (prevValue.current !== value) {
      prevValue.current = value;
      setOpen(true);
    }
  }, [value]);

  if (!open) {
    return (
      <div
        className={`unit-tiles grid gap-2.5 sm:gap-3 ${
          items.length <= 2
            ? "max-w-md grid-cols-2"
            : "grid-cols-3 sm:grid-cols-4 lg:grid-cols-6"
        }`}
        role="navigation"
        aria-label="وحدات القسم"
      >
        {items.map(({ value: itemValue, label, icon: Icon, count }) => (
          <button
            key={itemValue}
            type="button"
            onClick={() => {
              setValue(itemValue);
              setOpen(true);
            }}
            className="unit-tile group flex min-h-28 flex-col items-center justify-center gap-1.5 rounded-2xl border border-[#c9a227]/45 bg-gradient-to-b from-[#eef5fd] to-[#d7e8fa] px-2 py-3 text-center shadow-[0_10px_24px_-18px_rgb(14_47_116/55%)] transition hover:-translate-y-0.5 hover:from-[#e3eefc] hover:to-[#c9def8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0e8c86] dark:border-[#c9a227]/35 dark:from-[#12294f] dark:to-[#0d1f3e]"
          >
            {Icon && (
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white/85 text-[#0e2f74] shadow-sm dark:bg-white/10 dark:text-[#bcd6fb]">
                <Icon className="size-5" />
              </span>
            )}
            <span className="text-[13px] font-bold leading-5 text-[#0e2f74] dark:text-[#dbeafe]">
              {label}
            </span>
            {count !== undefined && count !== null && count !== "" && (
              <span className="rounded-full bg-white/75 px-2 py-0.5 text-[11px] font-semibold text-[#155e63] dark:bg-white/10 dark:text-[#9fd8d4]">
                {count}
              </span>
            )}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div>
      <div className="mb-4 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="flex shrink-0 items-center gap-1.5 rounded-full border border-[#c9a227]/50 bg-white px-3 py-1.5 text-xs font-bold text-[#0e2f74] shadow-sm transition hover:bg-[#eef5fd] dark:bg-white/10 dark:text-[#dbeafe]"
        >
          <LayoutGrid className="size-4" />
          كل الوحدات
        </button>
        <div
          className="unit-quick-nav flex gap-1 overflow-x-auto rounded-full border border-[#0e2f74]/10 bg-white/80 p-1 dark:bg-white/5"
          role="tablist"
          aria-label="تنقل سريع بين الوحدات"
        >
          {items.map(({ value: itemValue, label }) => (
            <button
              key={itemValue}
              type="button"
              role="tab"
              aria-selected={value === itemValue}
              onClick={() => setValue(itemValue)}
              className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition ${
                value === itemValue
                  ? "bg-[#0e2f74] text-white shadow-sm"
                  : "text-[#33507e] hover:bg-[#e3eefc] dark:text-[#bcd6fb] dark:hover:bg-white/10"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {typeof children === "function" ? children(value, setValue) : children}
    </div>
  );
}

/** بطاقة مؤشر مدمجة: أيقونة جوهرية هادئة وعنوان ورقم كحلي عريض وشريط تقدم رفيع اختياري. */
export function StatCard({
  label,
  value,
  icon: Icon,
  progress,
  tone = "royal",
}: {
  label: string;
  value: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  progress?: number;
  tone?: string;
}) {
  return (
    <div className="unit-stat rounded-2xl border border-[#c9a227]/40 bg-white p-3 shadow-[0_10px_24px_-20px_rgb(14_47_116/50%)] dark:bg-card">
      <div className="flex items-center gap-2">
        {Icon && (
          <span className={`app-icon-tile tone-${tone} size-8 shrink-0`}>
            <Icon className="size-4" />
          </span>
        )}
        <p className="min-w-0 text-xs font-semibold leading-4 text-muted-foreground">{label}</p>
      </div>
      <p className="mt-1.5 text-2xl font-black leading-7 text-[#0e2f74] dark:text-[#dbeafe]">
        {value}
      </p>
      {progress !== undefined && (
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-[#dbe7f5] dark:bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-l from-[#0e8c86] to-[#2ec4c6]"
            style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
          />
        </div>
      )}
    </div>
  );
}
