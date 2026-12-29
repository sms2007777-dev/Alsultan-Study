import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ClipboardCheck,
  GraduationCap,
  HeartHandshake,
  Plus,
  Settings2,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Empty } from "@/components/shared-ui";
import { notifySuccess } from "@/lib/action-feedback";
import { nameOf, outcomeLabel, pctText, testProgress } from "@/lib/nafes-insights";
import { nafesError, saveNafesSettings } from "@/lib/nafes-tests-data";
import {
  dashboardStats,
  normalizeDigits,
  percentOf,
  scopeNafes,
  type NafesFilters,
  type OutcomeGroupStat,
} from "@/lib/nafes-tests";
import { Kpi, Note, Panel, PctBar, Pick, StatusBadge, testLabel, type NafesCtx } from "./shared";

export function DashboardTab({ ctx }: { ctx: NafesCtx }) {
  const { data } = ctx;
  const [f, setF] = useState<NafesFilters>({});
  const [settingsOpen, setSettingsOpen] = useState(false);
  const set = (key: keyof NafesFilters, value: string) =>
    setF((prev) => {
      const next = { ...prev };
      if (value) next[key] = value;
      else delete next[key];
      if (key === "gradeId") delete next.classId;
      return next;
    });
  const scope = useMemo(() => scopeNafes(data, f), [data, f]);
  const d = useMemo(() => dashboardStats(scope, data.settings), [scope, data.settings]);
  const trend = useMemo(
    () =>
      [...scope.tests]
        .sort((a, b) => a.testDate.localeCompare(b.testDate) || a.testNumber - b.testNumber)
        .map((t) => {
          const pcts = scope.totals
            .filter((x) => x.testId === t.id && x.score !== null)
            .map((x) => percentOf(x.score ?? 0, t.totalScore) ?? 0);
          return pcts.length
            ? {
                name: t.title,
                date: t.testDate,
                pct: Math.round((pcts.reduce((a, b) => a + b, 0) / pcts.length) * 10) / 10,
              }
            : null;
        })
        .filter((x): x is { name: string; date: string; pct: number } => Boolean(x)),
    [scope],
  );
  const latest = useMemo(
    () => [...scope.tests].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5),
    [scope.tests],
  );
  const open = useMemo(
    () =>
      scope.tests
        .filter((t) => t.status !== "approved")
        .map((t) => ({ t, p: testProgress(data, t, f.classId) }))
        .filter((x) => x.t.status === "draft" || x.p.remaining > 0),
    [scope.tests, data, f.classId],
  );
  const classes = data.classes.filter((c) => !f.gradeId || c.gradeId === f.gradeId);

  const outcomeList = (items: OutcomeGroupStat[], empty: string) =>
    items.length ? (
      <div className="space-y-3">
        {items.map((o) => {
          const l = outcomeLabel(data, o.outcomeId);
          return (
            <div key={o.outcomeId}>
              <p className="truncate text-sm" title={l.title}>
                <b className="tabular-nums">{l.code}</b> — {l.title}
              </p>
              <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                <PctBar pct={o.masteryPct} settings={data.settings} />
                <span className="text-xs text-muted-foreground">{o.students} طالبًا</span>
              </div>
            </div>
          );
        })}
      </div>
    ) : (
      <p className="py-4 text-center text-sm text-muted-foreground">{empty}</p>
    );

  if (!data.tests.length)
    return (
      <div className="space-y-4 student-nafes-dashboard">
        <Empty
          title="لم تُضف اختبارات بعد"
          subtitle="ابدأ بإضافة اختبار محاكٍ لنافس، ثم اربط أسئلته بنواتج «تنافس» وارصد درجات الطلاب ليظهر التحليل هنا."
        />
        {ctx.access.canRecord && (
          <div className="flex justify-center">
            <Button onClick={() => ctx.go("tests")}>
              <Plus className="size-4" />
              إضافة اختبار
            </Button>
          </div>
        )}
      </div>
    );

  return (
    <div className="space-y-4">
      <Panel
        actions={
          ctx.access.canManage ? (
            <Button size="sm" variant="outline" onClick={() => setSettingsOpen(true)}>
              <Settings2 className="size-4" />
              مستويات الأداء
            </Button>
          ) : undefined
        }
        title="لوحة القيادة"
        hint="المؤشرات تتبع التصفية المختارة."
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <Pick
            label="المادة"
            value={f.subjectId ?? ""}
            onChange={(v) => set("subjectId", v)}
            options={data.subjects}
            all="كل المواد"
          />
          <Pick
            label="الصف"
            value={f.gradeId ?? ""}
            onChange={(v) => set("gradeId", v)}
            options={data.grades}
            all="كل الصفوف"
          />
          <Pick
            label="الفصل"
            value={f.classId ?? ""}
            onChange={(v) => set("classId", v)}
            options={classes}
            all="كل الفصول"
          />
          <Pick
            label="الاختبار"
            value={f.testId ?? ""}
            onChange={(v) => set("testId", v)}
            options={data.tests.map((t) => ({ id: t.id, name: testLabel(data, t) }))}
            all="كل الاختبارات"
          />
          <div>
            <Label htmlFor="nafes-from" className="text-xs text-muted-foreground">
              من تاريخ
            </Label>
            <Input
              id="nafes-from"
              type="date"
              dir="ltr"
              className="mt-1"
              value={f.from ?? ""}
              onChange={(e) => set("from", e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="nafes-to" className="text-xs text-muted-foreground">
              إلى تاريخ
            </Label>
            <Input
              id="nafes-to"
              type="date"
              dir="ltr"
              className="mt-1"
              value={f.to ?? ""}
              onChange={(e) => set("to", e.target.value)}
            />
          </div>
        </div>
      </Panel>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi
          label="الاختبارات المنفذة"
          value={d.testsDone}
          hint={`من ${scope.tests.length} اختبارًا`}
          icon={ClipboardCheck}
        />
        <Kpi label="الطلاب المشاركون" value={d.participants} icon={Users} />
        <Kpi
          label="متوسط الأداء العام"
          value={pctText(d.averagePct)}
          icon={GraduationCap}
          tone="success"
        />
        <Kpi
          label="متوسط إتقان النواتج"
          value={pctText(d.masteryPct)}
          icon={Target}
          tone="success"
        />
        <Kpi
          label="يحتاجون إلى دعم"
          value={d.needSupport}
          icon={HeartHandshake}
          tone={d.needSupport ? "danger" : "muted"}
        />
        <Kpi label="تحسن أداؤهم" value={d.improvedStudents} icon={TrendingUp} tone="success" />
      </div>

      {trend.length > 1 && (
        <Panel title="متوسط الأداء عبر الاختبارات">
          <div className="h-60" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} width={32} />
                <Tooltip
                  formatter={(v) => [`${String(v)}٪`, "متوسط الأداء"]}
                  labelFormatter={(_l, items) =>
                    String((items[0]?.payload as { name?: string } | undefined)?.name ?? "")
                  }
                />
                <Line
                  type="monotone"
                  dataKey="pct"
                  stroke="var(--chart-1)"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            تختلف الاختبارات في صعوبتها، فاختلاف المتوسط وحده ليس دليلًا قطعيًا على التحسن أو
            التراجع.
          </p>
        </Panel>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="أقوى خمسة نواتج">
          {outcomeList(d.strongest, "لا توجد نواتج مقيسة تفصيليًا بعد.")}
        </Panel>
        <Panel title="أضعف خمسة نواتج">
          {outcomeList(d.weakest, "لا توجد نواتج مقيسة تفصيليًا بعد.")}
        </Panel>
        <Panel
          title="الأكثر تكرارًا في الضعف"
          hint="نواتج ضعف فيها الطالب نفسه في اختبارين أو أكثر."
        >
          {d.repeatedWeak.length ? (
            <ul className="space-y-2 text-sm">
              {d.repeatedWeak.map((o) => {
                const l = outcomeLabel(data, o.outcomeId);
                return (
                  <li key={o.outcomeId} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                    <span className="truncate" title={l.title}>
                      <b className="tabular-nums">{l.code}</b> — {l.title}
                    </span>
                    <span className="font-bold text-destructive tabular-nums">
                      {o.repeatedWeak} طالبًا
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="py-4 text-center text-sm text-muted-foreground">لا يوجد ضعف متكرر.</p>
          )}
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="آخر الاختبارات المضافة">
          <ul className="divide-y divide-border/60">
            {latest.map((t) => (
              <li
                key={t.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2"
              >
                <button
                  type="button"
                  className="min-w-0 text-right"
                  onClick={() => ctx.go("analysis", t.id)}
                >
                  <span className="block truncate font-medium text-primary">{t.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {nameOf(data.subjects, t.subjectId)} · {nameOf(data.grades, t.gradeId)} ·{" "}
                    {t.testDate}
                  </span>
                </button>
                <StatusBadge status={t.status} />
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="اختبارات لم يكتمل رصدها">
          {open.length ? (
            <ul className="divide-y divide-border/60">
              {open.map(({ t, p }) => (
                <li
                  key={t.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2"
                >
                  <button
                    type="button"
                    className="min-w-0 text-right"
                    onClick={() => ctx.go(t.status === "draft" ? "tests" : "entry", t.id)}
                  >
                    <span className="block truncate font-medium text-primary">{t.title}</span>
                    <span className="block text-xs text-muted-foreground">
                      {t.status === "draft"
                        ? "قيد الإعداد"
                        : `رُصد ${p.recorded} من ${p.eligible} — المتبقي ${p.remaining}`}
                    </span>
                  </button>
                  <StatusBadge status={t.status} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-4 text-center text-sm text-muted-foreground">
              كل الاختبارات مكتملة الرصد.
            </p>
          )}
        </Panel>
      </div>
      {!ctx.access.viewAll && <Note>تظهر لك نتائج فصولك المسندة فقط.</Note>}
      {settingsOpen && <SettingsDialog ctx={ctx} close={() => setSettingsOpen(false)} />}
    </div>
  );
}

function SettingsDialog({ ctx, close }: { ctx: NafesCtx; close: () => void }) {
  const s = ctx.data.settings;
  const [mastery, setMastery] = useState(String(s.masteryMin));
  const [support, setSupport] = useState(String(s.supportBelow));
  const [change, setChange] = useState(String(s.changePoints));
  const [busy, setBusy] = useState(false);
  async function save() {
    const masteryMin = Number(normalizeDigits(mastery));
    const supportBelow = Number(normalizeDigits(support));
    const changePoints = Number(normalizeDigits(change));
    if (
      ![masteryMin, supportBelow, changePoints].every(Number.isInteger) ||
      masteryMin < 1 ||
      masteryMin > 100 ||
      supportBelow < 0 ||
      supportBelow >= masteryMin ||
      changePoints < 1 ||
      changePoints > 50
    ) {
      toast.error("تحقق من القيم: حد الدعم أقل من حد الإتقان، وحد التغير من 1 إلى 50");
      return;
    }
    setBusy(true);
    try {
      await saveNafesSettings(ctx.schoolId, ctx.userId, { masteryMin, supportBelow, changePoints });
      await ctx.refreshCatalog();
      notifySuccess("تم حفظ مستويات الأداء");
      close();
    } catch (e) {
      toast.error(nafesError(e, "تعذر حفظ الإعدادات"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={close}>
      <DialogContent dir="rtl" className="max-w-md">
        <DialogHeader>
          <DialogTitle>مستويات الأداء</DialogTitle>
          <DialogDescription>
            تُطبَّق على كل الشاشات والتقارير فور الحفظ، ولا تغيّر الدرجات المرصودة.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div>
            <Label htmlFor="nafes-mastery">حد الإتقان (٪ فأكثر = متقن)</Label>
            <Input
              id="nafes-mastery"
              className="mt-1"
              inputMode="numeric"
              value={mastery}
              onChange={(e) => setMastery(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="nafes-support">حد الدعم (أقل منه = يحتاج دعمًا)</Label>
            <Input
              id="nafes-support"
              className="mt-1"
              inputMode="numeric"
              value={support}
              onChange={(e) => setSupport(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="nafes-change">حد التحسن أو التراجع (نقاط مئوية)</Label>
            <Input
              id="nafes-change"
              className="mt-1"
              inputMode="numeric"
              value={change}
              onChange={(e) => setChange(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            إلغاء
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy ? "جارٍ الحفظ..." : "حفظ"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
