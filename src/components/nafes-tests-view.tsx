import { lazy, Suspense, useCallback, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  ClipboardList,
  Grid3X3,
  HeartHandshake,
  LayoutDashboard,
  LineChart,
  RefreshCw,
  FileSpreadsheet,
  PenLine,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Empty, Loading, Module } from "@/components/shared-ui";
import {
  getNafesCatalog,
  getNafesPlans,
  getNafesResults,
  getNafesTests,
  nafesError,
} from "@/lib/nafes-tests-data";
import { nafesAccess, type NafesTest } from "@/lib/nafes-tests";
import type { NafesData } from "@/lib/nafes-insights";
import type { NafesCtx, NafesTab } from "@/components/nafes/shared";

const DashboardTab = lazy(() =>
  import("./nafes/dashboard-tab").then((m) => ({ default: m.DashboardTab })),
);
const TestsTab = lazy(() => import("./nafes/tests-tab").then((m) => ({ default: m.TestsTab })));
const MatrixTab = lazy(() => import("./nafes/matrix-tab").then((m) => ({ default: m.MatrixTab })));
const EntryTab = lazy(() => import("./nafes/entry-tab").then((m) => ({ default: m.EntryTab })));
const AnalysisTab = lazy(() =>
  import("./nafes/analysis-tab").then((m) => ({ default: m.AnalysisTab })),
);
const CumulativeTab = lazy(() =>
  import("./nafes/cumulative-tab").then((m) => ({ default: m.CumulativeTab })),
);
const RemediationTab = lazy(() =>
  import("./nafes/remediation-tab").then((m) => ({ default: m.RemediationTab })),
);
const ReportsTab = lazy(() =>
  import("./nafes/reports-tab").then((m) => ({ default: m.ReportsTab })),
);

const tabs = [
  { id: "dashboard", label: "لوحة القيادة", icon: LayoutDashboard },
  { id: "tests", label: "إدارة الاختبارات", icon: ClipboardList },
  { id: "matrix", label: "مصفوفة الأسئلة والنواتج", icon: Grid3X3 },
  { id: "entry", label: "رصد الدرجات", icon: PenLine },
  { id: "analysis", label: "تحليل النتائج", icon: BarChart3 },
  { id: "cumulative", label: "التحليل التراكمي", icon: LineChart },
  { id: "remediation", label: "المعالجة وقياس الأثر", icon: HeartHandshake },
  { id: "reports", label: "التقارير", icon: FileSpreadsheet },
] as const;

export function NafesTestsView({ userId, roles }: { userId?: string; roles: string[] }) {
  const access = nafesAccess(roles);
  if (!userId || !access.canOpen)
    return (
      <Empty
        title="تحليل اختبارات نافس غير متاح"
        subtitle="هذا القسم مخصص لمنسوبي المدرسة المخولين."
      />
    );
  return <NafesUnit key={userId} userId={userId} roles={roles} />;
}

function NafesUnit({ userId, roles }: { userId: string; roles: string[] }) {
  const qc = useQueryClient();
  const access = useMemo(() => nafesAccess(roles), [roles]);
  const [tab, setTab] = useState<NafesTab>("dashboard");
  const [testId, setTestId] = useState("");
  const catalog = useQuery({
    queryKey: ["nafes-catalog", userId],
    queryFn: () => getNafesCatalog(userId),
    staleTime: 60_000,
  });
  const tests = useQuery({
    queryKey: ["nafes-tests", userId],
    queryFn: getNafesTests,
    staleTime: 30_000,
  });
  const results = useQuery({
    queryKey: ["nafes-results", userId],
    queryFn: getNafesResults,
    staleTime: 15_000,
  });
  const plans = useQuery({
    queryKey: ["nafes-plans", userId],
    queryFn: getNafesPlans,
    staleTime: 30_000,
  });
  const refreshTests = useCallback(() => qc.invalidateQueries({ queryKey: ["nafes-tests"] }), [qc]);
  const refreshResults = useCallback(
    () => qc.invalidateQueries({ queryKey: ["nafes-results"] }),
    [qc],
  );
  const refreshPlans = useCallback(() => qc.invalidateQueries({ queryKey: ["nafes-plans"] }), [qc]);
  const refreshCatalog = useCallback(
    () => qc.invalidateQueries({ queryKey: ["nafes-catalog"] }),
    [qc],
  );
  const go = useCallback((next: NafesTab, id?: string) => {
    if (id) setTestId(id);
    setTab(next);
  }, []);

  const data = useMemo<NafesData | null>(
    () =>
      catalog.data && tests.data && results.data && plans.data
        ? {
            subjects: catalog.data.subjects,
            grades: catalog.data.grades,
            classes: catalog.data.classes,
            students: catalog.data.students,
            outcomes: catalog.data.outcomes,
            codes: catalog.data.codes,
            settings: catalog.data.settings,
            ...tests.data,
            ...results.data,
            plans: plans.data,
          }
        : null,
    [catalog.data, tests.data, results.data, plans.data],
  );
  const canEditTest = useCallback(
    (test: NafesTest) =>
      access.canManage ||
      (access.canRecord && test.createdBy === userId && test.status !== "approved"),
    [access.canManage, access.canRecord, userId],
  );
  const recordClasses = useCallback(
    (gradeId: string) =>
      (catalog.data?.classes ?? []).filter(
        (c) =>
          c.gradeId === gradeId && (access.canManage || catalog.data?.myClassIds.includes(c.id)),
      ),
    [catalog.data, access.canManage],
  );
  const ctx = useMemo<NafesCtx | null>(
    () =>
      data && catalog.data?.schoolId
        ? {
            data,
            catalog: catalog.data,
            schoolId: catalog.data.schoolId,
            userId,
            access,
            testId: data.tests.some((t) => t.id === testId) ? testId : (data.tests[0]?.id ?? ""),
            setTestId,
            go,
            refreshTests,
            refreshResults,
            refreshPlans,
            refreshCatalog,
            canEditTest,
            recordClasses,
          }
        : null,
    [
      data,
      catalog.data,
      userId,
      access,
      testId,
      go,
      refreshTests,
      refreshResults,
      refreshPlans,
      refreshCatalog,
      canEditTest,
      recordClasses,
    ],
  );
  const error = catalog.error ?? tests.error ?? results.error ?? plans.error;

  return (
    <Module
      title="تحليل اختبارات نافس"
      subtitle={
        data
          ? `${data.tests.length} اختبار · ${data.outcomes.filter((o) => o.isActive).length} ناتج تعلم`
          : ""
      }
      actions={
        <Button
          variant="outline"
          size="icon"
          aria-label="تحديث بيانات نافس"
          title="تحديث البيانات"
          onClick={() => {
            void Promise.all([refreshCatalog(), refreshTests(), refreshResults(), refreshPlans()]);
          }}
        >
          <RefreshCw className="size-4" />
        </Button>
      }
    >
      {error ? (
        <Empty
          title="تعذر تحميل تحليل نافس"
          subtitle={nafesError(error, "تحقق من الاتصال ثم اضغط تحديث البيانات.")}
        />
      ) : !ctx ? (
        <Loading />
      ) : (
        <Tabs value={tab} onValueChange={(v) => setTab(v as NafesTab)} dir="rtl">
          <TabsList className="student-nafes-tabs mb-5 flex h-auto w-full justify-start gap-1 overflow-x-auto whitespace-nowrap p-1 xl:flex-wrap [&>*]:shrink-0 [&>*]:text-xs">
            {tabs.map(({ id, label, icon: Icon }) => (
              <TabsTrigger key={id} value={id}>
                <Icon className="ml-1 size-3.5" />
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
          <Suspense fallback={<Loading />}>
            {tab === "dashboard" && <DashboardTab ctx={ctx} />}
            {tab === "tests" && <TestsTab ctx={ctx} />}
            {tab === "matrix" && <MatrixTab ctx={ctx} />}
            {tab === "entry" && <EntryTab ctx={ctx} />}
            {tab === "analysis" && <AnalysisTab ctx={ctx} />}
            {tab === "cumulative" && <CumulativeTab ctx={ctx} />}
            {tab === "remediation" && <RemediationTab ctx={ctx} />}
            {tab === "reports" && <ReportsTab ctx={ctx} />}
          </Suspense>
        </Tabs>
      )}
    </Module>
  );
}
