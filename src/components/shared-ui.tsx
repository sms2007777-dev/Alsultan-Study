import { BookOpenCheck } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export function Module({ title, subtitle, actions, children }: { title: string; subtitle: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return <div><div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><h2 className="text-2xl font-black">{title}</h2><p className="mt-1 text-sm text-muted-foreground">{subtitle}</p></div><div className="flex flex-wrap gap-2">{actions}</div></div>{children}</div>;
}

export function DataTable({ headers, rows }: { headers: React.ReactNode[]; rows: React.ReactNode[][] }) {
  if (!rows.length) return <Empty title="لا توجد سجلات" subtitle="أضف أول سجل ليظهر هنا." />;
  return <div className="overflow-x-auto rounded-lg border"><Table><TableHeader><TableRow>{headers.map((h, i) => <TableHead key={i}>{h}</TableHead>)}</TableRow></TableHeader><TableBody>{rows.map((row, i) => <TableRow key={i}>{row.map((cell, j) => <TableCell key={j}>{cell}</TableCell>)}</TableRow>)}</TableBody></Table></div>;
}

export function Empty({ title, subtitle }: { title: string; subtitle: string }) {
  return <div className="rounded-lg border border-dashed p-10 text-center"><BookOpenCheck className="mx-auto text-muted-foreground" /><h3 className="mt-3 font-bold">{title}</h3><p className="mt-1 text-sm text-muted-foreground">{subtitle}</p></div>;
}

export function Loading() {
  return <div className="grid min-h-[50vh] place-items-center"><div className="text-center"><div className="mx-auto size-9 animate-spin rounded-full border-2 border-primary border-t-transparent" /><p className="mt-3 text-sm text-muted-foreground">جارٍ تحميل البيانات...</p></div></div>;
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat("ar-SA", { dateStyle: "medium" }).format(new Date(value));
}

export async function downloadTemplate(fileName: string, headers: string[], sample: Record<string, string>) {
  const XLSX = await import("xlsx");
  const sheet = XLSX.utils.json_to_sheet([sample], { header: headers });
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "النموذج");
  XLSX.writeFile(book, fileName);
}

/** يصدّر بيانات إلى ملف Excel مع إمكانية إضافة ورقة تعليمات */
export async function exportSheet(fileName: string, rows: Record<string, string>[], headers?: string[], notes?: string[]) {
  const XLSX = await import("xlsx");
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows, headers ? { header: headers } : undefined), "البيانات");
  if (notes?.length) XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(notes.map((n) => [n])), "التعليمات");
  XLSX.writeFile(book, fileName);
}

export async function readSheet(file: File) {
  const XLSX = await import("xlsx");
  const book = XLSX.read(await file.arrayBuffer());
  const first = book.SheetNames[0];
  if (!first) return [] as Record<string, unknown>[];
  const sheet = book.Sheets[first];
  if (!sheet) return [] as Record<string, unknown>[];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
}
