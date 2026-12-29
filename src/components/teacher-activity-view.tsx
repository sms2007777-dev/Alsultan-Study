import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Eye, FileDown, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTable, Empty, Loading, Module } from "@/components/shared-ui";
import {
  getTeacherActivityData,
  monthLabel,
  staffRoleLabels,
  type TeacherActivityRow,
} from "@/lib/teacher-activity";
import { getSchoolContext } from "@/lib/people-data";
import { resolveCurrentUserId } from "@/lib/school-data";
import {
  downloadOfficialReport,
  previewOfficialReport,
  printOfficialReport,
  type OfficialReportOptions,
} from "@/lib/official-pdf";

const reportHeaders = [
  "الترتيب",
  "المعلم",
  "الصفة",
  "الحضور والغياب",
  "التأخر",
  "الاستئذان",
  "التحفيز",
  "المشاركة الصفية",
  "نقاط التحفيز",
  "المخالفات",
  "الإحالات",
  "متابعة الإحالات",
  "إجمالي العمليات",
  "نسبة التفاعل",
];

function reportRows(rows: TeacherActivityRow[]) {
  return rows.map((r, i) => [
    i + 1,
    r.name,
    r.role,
    r.attendance,
    r.lateness,
    r.permits,
    r.positives,
    r.participation,
    r.positivePoints,
    r.violations,
    r.cases,
    r.casesDone,
    r.total,
    `${r.share}%`,
  ]);
}

export function TeacherActivityPanel({ embedded = false }: { embedded?: boolean }) {
  const query = useQuery({ queryKey: ["teacher-activity"], queryFn: getTeacherActivityData });
  const context = useQuery({ queryKey: ["school-context"], queryFn: getSchoolContext });
  const meQuery = useQuery({
    queryKey: ["current-user-id"],
    queryFn: () => resolveCurrentUserId(),
  });
  const meId = meQuery.data ?? null;
  const [search, setSearch] = useState("");
  const [month, setMonth] = useState("all");
  const [selected, setSelected] = useState<string | null>(null);

  const months = useMemo(() => {
    const set = new Set<string>();
    for (const row of query.data?.rows ?? []) for (const m of row.monthly) set.add(m.month);
    return [...set].sort((a, b) => b.localeCompare(a));
  }, [query.data]);

  const rows = useMemo(() => {
    const source = query.data?.rows ?? [];
    const scoped =
      month === "all"
        ? source
        : source
            .map((row) => {
              const m = row.monthly.find((x) => x.month === month);
              return {
                ...row,
                attendance: m?.attendance ?? 0,
                lateness: m?.lateness ?? 0,
                permits: m?.permits ?? 0,
                positives: m?.positives ?? 0,
                participation: m?.participation ?? 0,
                violations: m?.violations ?? 0,
                cases: m?.cases ?? 0,
                casesDone: m?.followUps ?? 0,
                total: m?.total ?? 0,
              };
            })
            .filter(
              (row) => row.total > 0 || row.violations > 0 || row.cases > 0 || row.casesDone > 0,
            );
    const grand = scoped.reduce((sum, r) => sum + r.total, 0) || 1;
    return scoped
      .map((row) => ({ ...row, share: Math.round((row.total / grand) * 1000) / 10 }))
      .filter((row) => row.name.includes(search.trim()))
      .sort((a, b) => b.total - a.total);
  }, [query.data, month, search]);

  const detail = query.data?.rows.find((r) => r.id === selected) ?? null;
  const top = rows[0];
  const meDataRow = meId ? (rows.find((r) => r.id === meId) ?? null) : null;
  const meProfileQuery = useQuery({
    queryKey: ["me-activity-profile", meId],
    enabled: Boolean(meId) && query.isSuccess && !meDataRow,
    queryFn: async () => {
      const { supabase } = await import("@/integrations/supabase/client");
      const [profile, roleRows] = await Promise.all([
        supabase.from("profiles").select("full_name").eq("id", meId!).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", meId!),
      ]);
      const roles = (roleRows.data ?? []).map((r) => r.role as string);
      if (
        roles.some((r) => ["main_admin", "principal", "vice_principal"].includes(r)) ||
        !roles.length
      )
        return null;
      return {
        name: profile.data?.full_name ?? "",
        role: staffRoleLabels[roles[0] ?? ""] ?? "منسوب",
      };
    },
  });
  const meRow: TeacherActivityRow | null =
    meDataRow ??
    (meProfileQuery.data
      ? {
          id: meId!,
          name: meProfileQuery.data.name,
          role: meProfileQuery.data.role,
          attendance: 0,
          lateness: 0,
          permits: 0,
          positives: 0,
          participation: 0,
          positivePoints: 0,
          violations: 0,
          cases: 0,
          casesDone: 0,
          total: 0,
          share: 0,
          lastActivity: null,
          monthly: [],
        }
      : null);
  const meRank = meDataRow ? rows.findIndex((r) => r.id === meDataRow.id) + 1 : 0;
  const totals = rows.reduce(
    (acc, r) => ({
      total: acc.total + r.total,
      attendance: acc.attendance + r.attendance,
      lateness: acc.lateness + r.lateness,
      permits: acc.permits + r.permits,
      positives: acc.positives + r.positives,
      participation: acc.participation + r.participation,
      violations: acc.violations + r.violations,
    }),
    {
      total: 0,
      attendance: 0,
      lateness: 0,
      permits: 0,
      positives: 0,
      participation: 0,
      violations: 0,
    },
  );

  const report: OfficialReportOptions = {
    title:
      month === "all" ? "تقرير فعالية المعلمين" : `تقرير فعالية المعلمين — ${monthLabel(month)}`,
    schoolName: context.data?.school?.name ?? null,
    academicYear: context.data?.school?.academic_year_label ?? null,
    subtitle: month === "all" ? "جميع الفترات" : monthLabel(month),
    headers: reportHeaders,
    rows: reportRows(rows),
    summary: [
      `عدد المنسوبين المتفاعلين: ${rows.length}`,
      `إجمالي العمليات: ${totals.total}`,
      `الحضور والغياب: ${totals.attendance} · التأخر: ${totals.lateness} · الاستئذان: ${totals.permits} · التحفيز: ${totals.positives} · المشاركة الصفية: ${totals.participation}`,
      `المخالفات والإحالات تظهر للمتابعة والتنظيم فقط ولا تدخل في الإجمالي أو الترتيب`,
      top ? `الأعلى تفاعلاً: ${top.name} (${top.total} عملية · ${top.share}%)` : "لا توجد بيانات",
    ],
  };

  async function run(action: "download" | "preview" | "print", options: OfficialReportOptions) {
    try {
      if (action === "download") await downloadOfficialReport(options);
      else if (action === "preview") await previewOfficialReport(options);
      else await printOfficialReport(options);
    } catch (error) {
      toast.error((error as Error).message || "تعذر إنشاء التقرير");
    }
  }

  const detailReport: OfficialReportOptions | null = detail
    ? {
        title: `تقرير فعالية المعلم — ${detail.name}`,
        schoolName: context.data?.school?.name ?? null,
        academicYear: context.data?.school?.academic_year_label ?? null,
        subtitle: detail.role,
        orientation: "portrait",
        headers: [
          "الشهر",
          "الحضور والغياب",
          "التأخر",
          "الاستئذان",
          "التحفيز",
          "المشاركة الصفية",
          "المخالفات",
          "الإحالات",
          "متابعة الإحالات",
          "الإجمالي",
        ],
        rows: detail.monthly.map((m) => [
          monthLabel(m.month),
          m.attendance,
          m.lateness,
          m.permits,
          m.positives,
          m.participation,
          m.violations,
          m.cases,
          m.followUps,
          m.total,
        ]),
        summary: [
          `إجمالي العمليات: ${detail.total}`,
          `نقاط التحفيز الممنوحة: ${detail.positivePoints}`,
          `المهام المكتملة: ${detail.casesDone}`,
          `نسبة التفاعل من إجمالي المدرسة: ${detail.share}%`,
        ],
      }
    : null;

  if (query.isLoading) return <Loading />;

  const body = (
    <>
      {meRow && (
        <div className="mb-5 rounded-xl border-2 border-primary/40 bg-primary/5 p-5 shadow-[var(--shadow-card)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm text-muted-foreground">انعكاس عملياتك في المنصة</p>
              <h3 className="mt-1 text-lg font-black">{meRow.name}</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {[
                  meRow.role,
                  meRank ? `ترتيبك ${meRank} من ${rows.length}` : "لا توجد عمليات مسجلة بعد",
                  `نسبة تفاعلك ${meRow.share}%`,
                  month !== "all" ? monthLabel(month) : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <div className="text-center">
              <p className="text-xs text-muted-foreground">إجمالي عملياتك</p>
              <p className="text-3xl font-black text-primary">{meRow.total}</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-7">
            {[
              ["الحضور والغياب", meRow.attendance],
              ["التأخر", meRow.lateness],
              ["الاستئذان", meRow.permits],
              ["التحفيز", meRow.positives],
              ["المشاركة الصفية", meRow.participation],
            ].map(([label, value]) => (
              <div
                key={String(label)}
                className="rounded-lg border border-border/60 bg-card p-3 text-center"
              >
                <p className="text-[11px] text-muted-foreground">{label}</p>
                <p className="mt-1 text-xl font-black">{value}</p>
              </div>
            ))}
            {[
              ["المخالفات", meRow.violations],
              ["الإحالات", meRow.cases],
            ].map(([label, value]) => (
              <div
                key={String(label)}
                className="rounded-lg border border-dashed border-border/70 bg-muted/40 p-3 text-center"
              >
                <p className="text-[11px] text-muted-foreground">{label} (للمتابعة)</p>
                <p className="mt-1 text-xl font-black">{value}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-muted-foreground">
            المخالفات والإحالات تظهر كأرقام للمتابعة والتنظيم فقط ولا تدخل في إجمالي العمليات ولا في
            الترتيب.
          </p>
        </div>
      )}

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["إجمالي العمليات", totals.total],
          ["الحضور والغياب", totals.attendance],
          ["المشاركة الصفية", totals.participation],
          ["المخالفات (للمتابعة)", totals.violations],
        ].map(([label, value]) => (
          <div
            key={String(label)}
            className="rounded-xl border border-border/70 bg-card p-5 shadow-[var(--shadow-card)]"
          >
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="mt-2 text-2xl font-black">{value}</p>
          </div>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-56">
          <Label className="mb-1 block text-xs">بحث باسم المعلم</Label>
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="اسم المعلم"
          />
        </div>
        <div className="w-full sm:w-56">
          <Label className="mb-1 block text-xs">الشهر</Label>
          <Select value={month} onValueChange={setMonth}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الفترات</SelectItem>
              {months.map((m) => (
                <SelectItem key={m} value={m}>
                  {monthLabel(m)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => run("download", report)}>
            <FileDown /> تحميل PDF رسمي
          </Button>
          <Button variant="outline" onClick={() => run("preview", report)}>
            <Eye /> معاينة
          </Button>
          <Button variant="outline" onClick={() => run("print", report)}>
            <Printer /> طباعة
          </Button>
        </div>
      </div>

      {rows.length ? (
        <>
          <div className="mb-5 space-y-2">
            {rows.slice(0, 6).map((row, i) => (
              <button
                type="button"
                key={row.id}
                onClick={() => setSelected(row.id)}
                className="w-full rounded-xl border border-border/70 bg-card p-4 text-right shadow-[var(--shadow-card)] transition hover:border-primary/30"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-bold">
                      {i + 1}. {row.name}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {row.role} · {row.total} عملية · {row.positives} تحفيز · {row.participation}{" "}
                      مشاركة صفية · {row.violations} مخالفة
                    </p>
                  </div>
                  <Badge variant="outline">{row.share}%</Badge>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${Math.min(row.share * 2, 100)}%` }}
                  />
                </div>
              </button>
            ))}
          </div>

          <div className="mb-5 rounded-xl border border-border/70 bg-card p-5 shadow-[var(--shadow-card)]">
            <h3 className="mb-4 font-bold">مقارنة عمليات المعلمين</h3>
            <div className="h-72" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rows.slice(0, 10).map((r) => ({ name: r.name, عمليات: r.total }))}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" hide />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="عمليات" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <DataTable
            headers={reportHeaders}
            rows={rows.map((r, i) => [
              i + 1,
              <button
                type="button"
                className="font-bold text-primary underline-offset-4 hover:underline"
                onClick={() => setSelected(r.id)}
              >
                {r.name}
              </button>,
              r.role,
              r.attendance,
              r.lateness,
              r.permits,
              r.positives,
              r.participation,
              r.positivePoints,
              r.violations,
              r.cases,
              r.casesDone,
              <Badge>{r.total}</Badge>,
              `${r.share}%`,
            ])}
          />
        </>
      ) : (
        <Empty title="لا توجد عمليات مسجلة" subtitle="ستظهر فعالية المعلمين بعد تسجيل أول عملية." />
      )}

      {detail && (
        <div className="mt-6 rounded-xl border border-border/70 bg-card p-5 shadow-[var(--shadow-card)]">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-black">التفاصيل الشهرية — {detail.name}</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {detail.role} · {detail.total} عملية · {detail.positivePoints} نقطة تحفيز ·{" "}
                {detail.casesDone} مهمة مكتملة
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {detailReport && (
                <Button size="sm" onClick={() => run("download", detailReport)}>
                  <FileDown /> PDF للمعلم
                </Button>
              )}
              {detailReport && (
                <Button size="sm" variant="outline" onClick={() => run("print", detailReport)}>
                  <Printer /> طباعة
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => setSelected(null)}>
                إغلاق
              </Button>
            </div>
          </div>
          <DataTable
            headers={[
              "الشهر",
              "الحضور والغياب",
              "التأخر",
              "الاستئذان",
              "التحفيز",
              "المشاركة الصفية",
              "المخالفات",
              "الإحالات",
              "متابعة الإحالات",
              "الإجمالي",
            ]}
            rows={detail.monthly.map((m) => [
              monthLabel(m.month),
              m.attendance,
              m.lateness,
              m.permits,
              m.positives,
              m.participation,
              m.violations,
              m.cases,
              m.followUps,
              <Badge variant="outline">{m.total}</Badge>,
            ])}
          />
        </div>
      )}
    </>
  );

  if (embedded) return body;
  return (
    <Module
      title="فعالية المعلم"
      subtitle="تفاعل المعلمين في التحفيز والاستئذان والحضور والمخالفات مع تقارير PDF رسمية"
    >
      {body}
    </Module>
  );
}

export function TeacherActivityView() {
  return <TeacherActivityPanel />;
}
