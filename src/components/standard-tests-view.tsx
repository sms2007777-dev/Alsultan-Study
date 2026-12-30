import { CalendarRange, ListChecks, Users, Wrench, BarChart3, HeartHandshake, Gauge, FolderCheck, FileBarChart } from "lucide-react";
import { lazy, Suspense, useCallback, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs } from "@/components/ui/tabs";
import { Empty, Loading, UnitHub } from "@/components/shared-ui";
import { notifySuccess } from "@/lib/action-feedback";
import {
  createStandardCycle,
  getStandardData,
  standardError,
} from "@/lib/standard-assessments-data";
import { STANDARD_PHASES, gregorian } from "@/lib/standard-assessments";
import { Note, Panel, Pick, type StandardCtx } from "@/components/standard/shared";

const DashboardTab = lazy(() =>
  import("./standard/dashboard").then((m) => ({ default: m.DashboardTab })),
);
const ScheduleTab = lazy(() =>
  import("./standard/schedule").then((m) => ({ default: m.ScheduleTab })),
);
const ParticipationTab = lazy(() =>
  import("./standard/participation").then((m) => ({ default: m.ParticipationTab })),
);
const ChecklistTab = lazy(() =>
  import("./standard/checklist").then((m) => ({ default: m.ChecklistTab })),
);
const IssuesTab = lazy(() => import("./standard/issues").then((m) => ({ default: m.IssuesTab })));
const ResultsTab = lazy(() =>
  import("./standard/results").then((m) => ({ default: m.ResultsTab })),
);
const PlansTab = lazy(() => import("./standard/plans").then((m) => ({ default: m.PlansTab })));
const EvidenceTab = lazy(() =>
  import("./standard/evidence").then((m) => ({ default: m.EvidenceTab })),
);
const ReportsTab = lazy(() =>
  import("./standard/reports").then((m) => ({ default: m.ReportsTab })),
);
const TABS = [
  ["schedule", "الجدول الزمني"],
  ["checklist", "قائمة التحقق"],
  ["participation", "رصد الطلاب"],
  ["issues", "المشكلات التقنية"],
  ["results", "تحليل النتائج"],
  ["plans", "المعالجة التعليمية"],
  ["dashboard", "لوحة المؤشرات"],
  ["evidence", "مركز الشواهد"],
  ["reports", "التقارير"],
] as const;

/** Standard-test follow-up lives inside the exams section and never touches exam scores or motivation points. */
export function StandardTestsView({ userId, schoolId }: { userId: string; schoolId: string }) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["standard-tests", userId, schoolId],
    queryFn: () => getStandardData(userId, schoolId),
    staleTime: 15_000,
  });
  const [cycleId, setCycleId] = useState("");
  const [stageId, setStageId] = useState("");
  const [tab, setTab] = useState<string>("schedule");
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: ["standard-tests"] }), [qc]);
  const run = useCallback(
    async (fn: () => Promise<unknown>, message?: string) => {
      setBusy(true);
      try {
        await fn();
        await refresh();
        if (message) notifySuccess(message);
        return true;
      } catch (e) {
        toast.error(standardError(e));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );
  const data = query.data;
  const ctx = useMemo<StandardCtx | null>(() => {
    if (!data) return null;
    const cycle = data.cycles.find((c) => c.id === cycleId) ?? data.cycles[0];
    if (!cycle) return null;
    const stages = data.stages
      .filter((s) => s.cycle_id === cycle.id)
      .sort((a, b) => a.sequence - b.sequence);
    const today = new Date().toLocaleDateString("en-CA");
    const stage =
      stages.find((s) => s.id === stageId) ??
      stages.find((s) => (s.scheduled_on ?? "") >= today) ??
      stages.at(-1) ??
      null;
    return { data, cycle, stage, schoolId, userId, busy, run, refresh };
  }, [data, cycleId, stageId, schoolId, userId, busy, run, refresh]);

  if (query.error)
    return (
      <Empty title="تعذر تحميل متابعة الاختبارات المعيارية" subtitle={standardError(query.error)} />
    );
  if (!data) return <Loading />;
  if (!ctx)
    return data.canManage ? (
      <Setup
        data={data}
        busy={busy}
        create={(title, year, classIds) =>
          run(
            () => createStandardCycle({ schoolId, userId, title, academicYear: year, classIds }),
            "أُنشئت المتابعة بجدولها الكامل",
          )
        }
      />
    ) : (
      <Empty
        title="لا توجد متابعة معيارية لفصولك"
        subtitle="تظهر هنا بعد أن تضيف الإدارة فصولك إلى الفصول المستهدفة."
      />
    );
  const stages = data.stages
    .filter((s) => s.cycle_id === ctx.cycle.id)
    .sort((a, b) => a.sequence - b.sequence);
  return (
    <div className="mt-4 space-y-4 student-standard-tests-shell">
      <div className="student-standard-test-selectors grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        {data.cycles.length > 1 ? (
          <Pick
            label="برنامج المتابعة"
            value={ctx.cycle.id}
            onChange={(v) => {
              setCycleId(v);
              setStageId("");
            }}
            options={data.cycles.map((c) => ({ id: c.id, name: c.title }))}
          />
        ) : (
          <div>
            <span className="text-xs text-muted-foreground">برنامج المتابعة</span>
            <p className="mt-1 truncate py-2 font-bold">{ctx.cycle.title}</p>
          </div>
        )}
        <Pick
          label="الاختبار"
          value={ctx.stage?.id ?? ""}
          onChange={setStageId}
          options={stages.map((s) => ({
            id: s.id,
            name: `${s.title} · ${gregorian(s.scheduled_on)}`,
          }))}
          placeholder="لا توجد اختبارات"
        />
      </div>
      {ctx.stage && (
        <p className="text-sm text-muted-foreground">
          {(STANDARD_PHASES as Record<string, string>)[ctx.stage.phase]} · يُطبق كل ما في التبويبات
          التالية على هذا الاختبار، عدا لوحة المؤشرات ومركز الشواهد.
        </p>
      )}
      <UnitHub
        value={tab}
        onChange={setTab}
        items={TABS.map(([id, label], i) => ({
          value: id,
          label,
          icon: [
            CalendarRange,
            ListChecks,
            Users,
            Wrench,
            BarChart3,
            HeartHandshake,
            Gauge,
            FolderCheck,
            FileBarChart,
          ][i],
        }))}
      >
        <Tabs value={tab} onValueChange={setTab} dir="rtl">
        <Suspense fallback={<Loading />}>
          {tab === "schedule" && (
            <ScheduleTab
              ctx={ctx}
              open={(id) => {
                setStageId(id);
                setTab("checklist");
              }}
            />
          )}
          {tab === "checklist" && <ChecklistTab key={ctx.stage?.id} ctx={ctx} />}
          {tab === "participation" && <ParticipationTab key={ctx.stage?.id} ctx={ctx} />}
          {tab === "issues" && <IssuesTab key={ctx.stage?.id} ctx={ctx} />}
          {tab === "results" && <ResultsTab key={ctx.stage?.id} ctx={ctx} />}
          {tab === "plans" && <PlansTab key={ctx.stage?.id} ctx={ctx} />}
          {tab === "dashboard" && <DashboardTab key={ctx.cycle.id} ctx={ctx} />}
          {tab === "evidence" && <EvidenceTab ctx={ctx} />}
          {tab === "reports" && <ReportsTab ctx={ctx} />}
        </Suspense>
      </Tabs>
      </UnitHub>
    </div>
  );
}

function Setup({
  data,
  busy,
  create,
}: {
  data: Awaited<ReturnType<typeof getStandardData>>;
  busy: boolean;
  create: (title: string, year: string, classIds: string[]) => Promise<boolean>;
}) {
  const [title, setTitle] = useState("متابعة الاختبارات المعيارية");
  const [year, setYear] = useState("1448هـ");
  const [classes, setClasses] = useState<string[]>([]);
  return (
    <div className="mt-4 student-standard-tests-view">
      <Panel title="إعداد متابعة الاختبارات المعيارية">
        <Note>
          يُنشأ الجدول كاملًا: حلقتان من القياس التشخيصي وقياس التقدم وقياس الأثر، ثم ثمانية
          اختبارات تجميعية، مع قائمة التحقق لكل اختبار. يمكن تعديل التواريخ لاحقًا.
        </Note>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="text-xs text-muted-foreground" htmlFor="standard-title">
              عنوان البرنامج
            </label>
            <Input
              id="standard-title"
              className="mt-1"
              value={title}
              maxLength={160}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div>
            <label className="text-xs text-muted-foreground" htmlFor="standard-year">
              العام الدراسي
            </label>
            <Input
              id="standard-year"
              className="mt-1"
              value={year}
              maxLength={40}
              onChange={(e) => setYear(e.target.value)}
            />
          </div>
        </div>
        <p className="mb-2 mt-4 text-sm font-bold">الفصول المستهدفة ({classes.length})</p>
        <div className="flex flex-wrap gap-2">
          {data.classes.map((c) => {
            const on = classes.includes(c.id);
            return (
              <label
                key={c.id}
                className={`cursor-pointer rounded-lg border px-3 py-1.5 text-sm ${on ? "border-primary bg-primary/10 font-bold text-primary" : "border-border"}`}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={on}
                  onChange={() =>
                    setClasses((v) => (on ? v.filter((x) => x !== c.id) : [...v, c.id]))
                  }
                />
                {c.gradeName} / {c.name}
              </label>
            );
          })}
        </div>
        <Button
          className="mt-5"
          disabled={busy || !title.trim() || !classes.length}
          onClick={() => void create(title, year, classes)}
        >
          إنشاء المتابعة
        </Button>
      </Panel>
    </div>
  );
}
