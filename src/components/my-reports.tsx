import { useMemo, useState } from "react";
import { StudentWhatsAppName } from "@/components/guardian-whatsapp-button";
import { useQuery } from "@tanstack/react-query";
import { FileDown, FileSpreadsheet, Printer, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTable, Empty, Loading, Module, SearchField } from "@/components/shared-ui";
import { getClassList } from "@/lib/people-data";
import {
  getMyRecords,
  myRecordKindLabels,
  type MyRecordKind,
  type MyRecordRow,
} from "@/lib/my-reports-data";
import { downloadOfficialReport, printOfficialReport } from "@/lib/official-pdf";

const PAGE = 100;
const kinds: MyRecordKind[] = ["attendance", "lateness", "positive", "violation", "referral"];

export function MyReportsView({
  userId,
  canSeeAll,
  teacherName,
}: {
  userId: string | undefined;
  canSeeAll: boolean;
  teacherName: string | undefined;
}) {
  const [kind, setKind] = useState<"all" | MyRecordKind>("all");
  const [gradeName, setGradeName] = useState("all");
  const [className, setClassName] = useState("all");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [visible, setVisible] = useState(PAGE);

  const classes = useQuery({ queryKey: ["class-list"], queryFn: getClassList });
  const records = useQuery({
    queryKey: ["my-records", userId, canSeeAll, from, to],
    queryFn: () =>
      getMyRecords({
        userId: userId!,
        all: canSeeAll,
        from: from || undefined,
        to: to || undefined,
      }),
    enabled: Boolean(userId),
  });

  const grades = useMemo(
    () => [...new Set((classes.data ?? []).map((c) => c.grades?.name).filter(Boolean) as string[])],
    [classes.data],
  );
  const classOptions = useMemo(
    () =>
      (classes.data ?? [])
        .filter((c) => gradeName === "all" || c.grades?.name === gradeName)
        .map((c) => c.name),
    [classes.data, gradeName],
  );

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (records.data ?? []).filter(
      (r) =>
        (kind === "all" || r.kind === kind) &&
        (gradeName === "all" || r.gradeName === gradeName) &&
        (className === "all" || r.className === className) &&
        (!term ||
          r.studentName.toLowerCase().includes(term) ||
          r.studentNumber.toLowerCase().includes(term)),
    );
  }, [records.data, kind, gradeName, className, search]);

  const stats = useMemo(() => {
    const count = (k: MyRecordKind) => rows.filter((r) => r.kind === k).length;
    return [
      ["إجمالي السجلات", rows.length],
      ["عدد الطلاب", new Set(rows.map((r) => r.studentId)).size],
      ["الغياب", count("attendance")],
      ["التأخر", count("lateness")],
      ["السلوك الإيجابي", count("positive")],
      ["المخالفات", count("violation")],
      ["الإحالات", count("referral")],
      ["عدد الفصول", new Set(rows.map((r) => r.className)).size],
    ] as [string, number][];
  }, [rows]);

  const criteria = [
    kind === "all" ? "كل الأنواع" : myRecordKindLabels[kind],
    gradeName === "all" ? "كل الصفوف" : gradeName,
    className === "all" ? "كل الفصول" : className,
    search ? `بحث: ${search}` : "",
    from || to ? `الفترة: ${from || "البداية"} إلى ${to || "اليوم"}` : "كل الفترات",
  ]
    .filter(Boolean)
    .join(" · ");

  const headers = [
    "رقم الطالب",
    "اسم الطالب",
    "الصف",
    "الفصل",
    "التاريخ",
    "نوع السجل",
    "التفاصيل",
    "حالة العذر",
    "مدة التأخر",
    "درجة الحسم",
    "النقاط",
    "المسجِّل",
    "تاريخ الإدخال",
  ];
  const exportRow = (r: MyRecordRow) => [
    r.studentNumber,
    r.studentName,
    r.gradeName,
    r.className,
    r.date,
    myRecordKindLabels[r.kind],
    r.detail,
    r.excuse,
    r.minutes != null ? `${r.minutes} د` : "—",
    r.deduction != null ? String(r.deduction) : "—",
    r.points != null ? String(r.points) : "—",
    r.recorder,
    (r.createdAt ?? "").slice(0, 16).replace("T", " "),
  ];
  const summary = stats.map(([label, value]) => `${label}: ${value}`);
  const title = canSeeAll ? "تقرير السجلات" : `تقرير سجلات المعلم — ${teacherName ?? ""}`.trim();

  async function exportExcel() {
    if (!rows.length) {
      toast.error("لا توجد نتائج للتصدير");
      return;
    }
    const XLSX = await import("xlsx");
    const sheet = XLSX.utils.aoa_to_sheet([headers, ...rows.map(exportRow)]);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "التقرير");
    XLSX.writeFile(book, `${title}.xlsx`);
  }

  async function exportPdf(print: boolean) {
    if (!rows.length) {
      toast.error("لا توجد نتائج للتصدير");
      return;
    }
    const options = {
      title,
      subtitle: criteria,
      headers,
      rows: rows.map(exportRow),
      summary,
      orientation: "landscape" as const,
    };
    try {
      await (print ? printOfficialReport(options) : downloadOfficialReport(options));
    } catch {
      toast.error("تعذر إنشاء ملف PDF");
    }
  }

  function clearFilters() {
    setKind("all");
    setGradeName("all");
    setClassName("all");
    setSearch("");
    setFrom("");
    setTo("");
    setVisible(PAGE);
  }

  if (records.isLoading) return <Loading />;

  return (
    <Module
      title="التقارير"
      subtitle={
        canSeeAll
          ? "جميع السجلات المدخلة في المنصة مع بحث وفرز وتصدير"
          : "جميع السجلات التي أدخلتها في المنصة مع بحث وفرز وتصدير"
      }
      actions={
        <div className="export-actions">
          <Button size="sm" variant="outline" className="export-btn export-excel" onClick={exportExcel}>
            <FileSpreadsheet className="size-4" /> تصدير Excel
          </Button>
          <Button size="sm" variant="outline" className="export-btn export-pdf" onClick={() => exportPdf(false)}>
            <FileDown className="size-4" /> تصدير PDF
          </Button>
          <Button size="sm" variant="outline" className="export-btn export-print" onClick={() => exportPdf(true)}>
            <Printer className="size-4" /> طباعة التقرير
          </Button>
          <Button size="sm" variant="ghost" onClick={clearFilters}>
            <RotateCcw className="size-4" /> مسح الفلاتر
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
        {stats.map(([label, value]) => (
          <div key={label} className="luxury-kpi p-3 text-center">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-1 text-xl font-black text-card-foreground">{value}</p>
          </div>
        ))}
      </div>

      <div className="student-my-reports-filters mt-5 grid gap-3 md:grid-cols-3 xl:grid-cols-6">
        <div>
          <Label>نوع السجل</Label>
          <Select
            value={kind}
            onValueChange={(v) => {
              setKind(v as typeof kind);
              setVisible(PAGE);
            }}
          >
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">الكل</SelectItem>
              {kinds.map((k) => (
                <SelectItem key={k} value={k}>
                  {myRecordKindLabels[k]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>الصف</Label>
          <Select
            value={gradeName}
            onValueChange={(v) => {
              setGradeName(v);
              setClassName("all");
              setVisible(PAGE);
            }}
          >
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الصفوف</SelectItem>
              {grades.map((g) => (
                <SelectItem key={g} value={g}>
                  {g}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>الفصل</Label>
          <Select
            value={className}
            onValueChange={(v) => {
              setClassName(v);
              setVisible(PAGE);
            }}
          >
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الفصول</SelectItem>
              {classOptions.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>الطالب (الاسم أو الرقم)</Label>
          <SearchField
            className="mt-2"
            value={search}
            onChange={(v) => {
              setSearch(v);
              setVisible(PAGE);
            }}
            placeholder="ابحث باسم الطالب أو رقمه"
          />
        </div>
        <div>
          <Label>من تاريخ</Label>
          <Input
            className="mt-2"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </div>
        <div>
          <Label>إلى تاريخ</Label>
          <Input className="mt-2" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>

      <p className="mt-4 text-sm text-muted-foreground">
        النتائج: {rows.length} سجل — {criteria}
      </p>

      {rows.length === 0 ? (
        <div className="mt-4">
          <Empty
            title="لا توجد سجلات مطابقة"
            subtitle="غيّر معايير البحث أو امسح الفلاتر لعرض جميع سجلاتك."
          />
        </div>
      ) : (
        <div className="mt-3">
          <DataTable
            headers={headers}
            rows={rows
              .slice(0, visible)
              .map((r) =>
                exportRow(r).map((cell, column) =>
                  column === 1 && r.kind !== "referral" ? (
                    <StudentWhatsAppName
                      key="student"
                      studentId={r.studentId}
                      studentName={r.studentName}
                      details={`${myRecordKindLabels[r.kind]}\nالتاريخ: ${r.date}\n${r.detail}\n${r.excuse !== "—" ? `العذر: ${r.excuse}` : ""}${r.minutes != null ? `\nمدة التأخر: ${r.minutes} دقيقة` : ""}${r.points != null ? `\nالنقاط: ${r.points}` : ""}`}
                    />
                  ) : (
                    cell
                  ),
                ),
              )}
          />
          {rows.length > visible && (
            <Button
              variant="outline"
              className="mt-4 w-full"
              onClick={() => setVisible(visible + PAGE)}
            >
              عرض المزيد ({rows.length - visible})
            </Button>
          )}
        </div>
      )}
    </Module>
  );
}
