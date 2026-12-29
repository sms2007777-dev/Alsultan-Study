import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Upload, FileSpreadsheet } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getStudentList, getClassList } from "@/lib/people-data";
import { getMadrasatiAliases } from "@/lib/madrasati-aliases-data";
import {
  buildMadrasatiImport,
  madrasatiClassStudents,
  matchMadrasati,
  readMadrasatiFile,
  type MadrasatiRow,
} from "@/lib/madrasati-import";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { PagedRecordTable } from "@/components/paged-record-table";

type SaveResult = { student_id: string; status: string; records: number };
export function MadrasatiImportTab() {
  const client = useQueryClient();
  const students = useQuery({ queryKey: ["student-list"], queryFn: getStudentList });
  const classes = useQuery({ queryKey: ["class-list"], queryFn: getClassList });
  const aliases = useQuery({ queryKey: ["madrasati-aliases"], queryFn: getMadrasatiAliases });
  const [rows, setRows] = useState<MadrasatiRow[]>([]);
  const [date, setDate] = useState("");
  const [filename, setFilename] = useState("");
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const [results, setResults] = useState<SaveResult[] | null>(null);
  const [overrides, setOverrides] = useState<Record<number, string>>({});
  const matched = useMemo(
    () =>
      matchMadrasati(rows, students.data ?? [], classes.data ?? [], overrides, aliases.data ?? []),
    [rows, students.data, classes.data, overrides, aliases.data],
  );
  const similar = matched.filter((r) => r.how === "similar").length,
    manual = matched.filter((r) => r.how === "manual").length;
  const confirmed = matched.filter((r) => r.how === "confirmed").length;
  const ready = matched.filter((r) => r.student && !r.issue);
  const groups = useMemo(() => {
    const map = new Map<string, MadrasatiRow[]>();
    for (const row of rows) {
      const grade = row.classroom.split(/\s*[-–]\s*/)[0] ?? row.classroom;
      const group = map.get(grade) ?? [];
      group.push(row);
      map.set(grade, group);
    }
    return [...map.entries()];
  }, [rows]);
  const save = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc(
        "import_madrasati_absence",
        buildMadrasatiImport(date, ready),
      );
      if (error) throw error;
      return data as unknown as SaveResult[];
    },
    onSuccess: async (data) => {
      setResults(data);
      await Promise.all(
        [
          "attendance-records",
          "class-attendance-observations",
          "monthly-register-sources",
          "dashboard",
          "student-profile",
          "school-stars",
          "public-stars",
          "school-shell",
          "teacher-activity",
          "sidebar-counts",
          "discipline-source",
          "boards",
          "motivation-board",
          "badges-data",
          "dashboard-badges",
          "reports-data",
          "directorate",
          "school-alerts",
          "my-records",
          "notifications",
          "referrals",
        ].map((key) => client.invalidateQueries({ queryKey: [key] })),
      );
      toast.success("اكتمل حفظ غياب مدرستي؛ بقيت السجلات الموجودة كما هي.");
    },
    onError: (e) => {
      setError(
        e instanceof Error ? e.message : "تعذّر الحفظ؛ لم تعتمد الدفعة، يمكنك إعادة المحاولة.",
      );
    },
  });
  async function read(file?: File) {
    if (!file) return;
    setReading(true);
    setError("");
    setRows([]);
    setOverrides({});
    setResults(null);
    setFilename(file.name);
    try {
      setRows(await readMadrasatiFile(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذّرت قراءة الملف.");
    } finally {
      setReading(false);
    }
  }
  const busy = reading || save.isPending;
  return (
    <div className="space-y-5">
      <div className="rounded-lg border bg-card p-4 space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <FileSpreadsheet className="size-5 text-primary" />
          رفع الغياب من منصة مدرستي
        </h2>
        <p className="text-sm text-muted-foreground">
          اختر الملف ثم راجع الأسماء وحدد تاريخ الغياب قبل الحفظ. يبقى سجل المنصة إذا سبق تسجيل
          الطالب في اليوم نفسه. التأخر لا يتغير.
        </p>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="madrasati-file">ملف الغياب (Excel أو PDF)</Label>
            <Input
              id="madrasati-file"
              type="file"
              accept=".xlsx,.xls,.pdf"
              disabled={busy}
              onChange={(e) => {
                void read(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>
          <div>
            <Label htmlFor="madrasati-date">تاريخ الغياب</Label>
            <Input
              id="madrasati-date"
              type="date"
              value={date}
              disabled={busy || !!results}
              onChange={(e) => {
                setDate(e.target.value);
                setError("");
              }}
            />
          </div>
          <div className="rounded-md bg-muted p-3 text-sm">
            <b>غياب يوم كامل</b>
            <p className="mt-1">كل طالب مطابق يُحفظ غائبًا لليوم كاملًا، بغض النظر عن حصص الملف.</p>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          PDF النصي بجدول واضح مدعوم؛ إذا تعذرت قراءته استخدم Excel. لا يُسجل حضور لمن لم يرد اسمه
          في الملف.
        </p>
        {reading && <p role="status">جارٍ قراءة الملف…</p>}
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
      </div>
      {!!rows.length && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold">تقرير غياب مدرستي</h3>
              <p className="text-xs text-muted-foreground">
                {filename} — {date || "حدد تاريخ الغياب"} — أعداد الطلاب، وليست مجموع الحصص
              </p>
            </div>
            <Button
              disabled={
                busy ||
                !!results ||
                !date ||
                !ready.length ||
                students.isPending ||
                classes.isPending ||
                aliases.isPending ||
                students.isError ||
                classes.isError ||
                aliases.isError
              }
              onClick={() => {
                setError("");
                save.mutate();
              }}
            >
              <Upload className="me-2 size-4" />
              {save.isPending ? "جارٍ الحفظ…" : "اعتماد وحفظ الغياب"}
            </Button>
          </div>
          {(students.isError || classes.isError || aliases.isError) && (
            <p role="alert" className="text-destructive">
              تعذّر تحميل الطلاب والفصول أو روابط الأسماء المؤكدة. أعد فتح الشاشة قبل الحفظ.
            </p>
          )}
          <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
            {[
              ["إجمالي الطلاب في الملف", new Set(rows.map((r) => `${r.name}|${r.classroom}`)).size],
              ["جاهز للحفظ", ready.length],
              ["تم حفظ غيابهم", results?.filter((r) => r.status === "imported").length ?? 0],
              ["مكرر بسجل المنصة", results?.filter((r) => r.status === "duplicate").length ?? 0],
            ].map(([label, count]) => (
              <div key={label} className="rounded-lg border bg-card p-3">
                <p className="text-xs text-muted-foreground">{label}</p>
                <strong className="text-2xl">{count}</strong>
              </div>
            ))}
          </div>
          <div className="rounded-lg border bg-card p-3 text-sm leading-7">
            <p>
              <b>طريقة الربط:</b> {ready.length - similar - manual - confirmed} مطابقة تامة للاسم،{" "}
              {similar} بتشابه ٣ أسماء أو أكثر داخل الفصل نفسه، {confirmed} بروابط أسماء مؤكدة،{" "}
              {manual} باختيارك.
            </p>
            {!!confirmed && (
              <p className="text-muted-foreground">
                الربط المؤكد يستخدم الطالب المسجل دون تغيير اسمه أو فصله؛ اختلاف فصل الملف لا ينقل
                الطالب.
              </p>
            )}
            {!!similar && (
              <p className="text-muted-foreground">
                راجع عمود «الطالب في المنصة» للأسماء المربوطة بالتشابه، وغيّر الطالب أو استبعد السطر
                إن لزم قبل الحفظ.
              </p>
            )}
            {!!(matched.length - ready.length) && (
              <p role="alert" className="text-destructive">
                {matched.length - ready.length} سطرًا لم يُربط؛ اختر الطالب من القائمة في الجدول
                ليُحفظ غيابه، وإلا فلن يُحفظ.
              </p>
            )}
          </div>
          <div className="space-y-2">
            {groups.map(([grade, group]) => (
              <details key={grade} className="rounded-lg border p-3">
                <summary className="cursor-pointer font-bold">
                  {grade} — {new Set(group.map((r) => `${r.name}|${r.classroom}`)).size} طالبًا في
                  الملف
                </summary>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {[...new Set(group.map((r) => r.classroom))].map((cls) => (
                    <div key={cls} className="rounded-md bg-muted p-3">
                      <b className="text-sm">
                        {cls} —{" "}
                        {new Set(group.filter((r) => r.classroom === cls).map((r) => r.name)).size}
                      </b>
                      <p className="mt-2 text-sm leading-7">
                        {[
                          ...new Set(group.filter((r) => r.classroom === cls).map((r) => r.name)),
                        ].join("، ")}
                      </p>
                    </div>
                  ))}
                </div>
              </details>
            ))}
          </div>
          <PagedRecordTable
            records={[...matched].sort(
              (x, y) =>
                Number(!!y.issue) - Number(!!x.issue) ||
                Number(y.how !== "exact") - Number(x.how !== "exact"),
            )}
            headers={[
              "الاسم في ملف مدرستي",
              "الصف والفصل",
              "العذر",
              "الطالب في المنصة",
              "نتيجة المطابقة والحفظ",
            ]}
            renderRow={(r) => {
              const result = results?.find((v) => v.student_id === r.student?.id);
              const pool = madrasatiClassStudents(r, students.data ?? [], classes.data ?? []);
              const choices =
                r.student && !pool.some((s) => s.id === r.student?.id)
                  ? [r.student, ...pool]
                  : pool;
              const picker = (
                <Select
                  dir="rtl"
                  disabled={busy || !!results}
                  value={
                    r.student && !r.issue ? r.student.id : overrides[r.index] === "" ? "none" : ""
                  }
                  onValueChange={(value) =>
                    setOverrides((prev) => ({ ...prev, [r.index]: value === "none" ? "" : value }))
                  }
                >
                  <SelectTrigger aria-label={`الطالب في المنصة: ${r.name}`} className="min-w-52">
                    <SelectValue placeholder="اختر الطالب" />
                  </SelectTrigger>
                  <SelectContent>
                    {choices.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.full_name}
                      </SelectItem>
                    ))}
                    <SelectItem value="none">استبعاد هذا السطر</SelectItem>
                  </SelectContent>
                </Select>
              );
              const how =
                r.how === "confirmed"
                  ? "مربوط باسم مؤكد"
                  : r.how === "similar"
                    ? "مربوط بتشابه الأسماء"
                    : r.how === "manual"
                      ? "مربوط باختيارك"
                      : "مطابق";
              return [
                r.name,
                r.classroom,
                r.excused ? "بعذر" : "بدون عذر",
                picker,
                r.issue ||
                  (result?.status === "duplicate"
                    ? "مكرر — بقي سجل المنصة"
                    : result?.status === "imported"
                      ? "تم الحفظ"
                      : `${how} — لم يُحفظ بعد`),
              ];
            }}
          />
          {results && (
            <p role="status" className="text-sm">
              اكتمل الاستيراد. تظهر السجلات كغياب يوم كامل في شاشات الغياب والتقارير.
            </p>
          )}
        </>
      )}
    </div>
  );
}
