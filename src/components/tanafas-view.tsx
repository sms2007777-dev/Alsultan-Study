import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileDown, FileSpreadsheet, Plus, Printer, Search, Settings2, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataTable, Empty, Loading, Module, exportSheet, formatDate } from "@/components/shared-ui";
import { confirmAction } from "@/components/ui/confirm-dialog";
import { runAction } from "@/lib/action-feedback";
import { downloadOfficialReport, printOfficialReport } from "@/lib/official-pdf";
import {
  awardIndicator, computeTanafas, conditionLabels, deleteCatalogRow,
  earnedBadges, getTanafasData, levelFor, removeAchievement, removeAchievements, saveCatalogRow,
  saveTanafasContentBundle, saveTanafasSettings,
  type TanafasComputed, type TanafasData, type TanafasFilters, type TanafasLevel,
} from "@/lib/tanafas-data";

const medals = ["🥇", "🥈", "🥉"];

export function TanafasView({ userId, roles }: { userId: string | undefined; roles: string[] }) {
  const canManage = roles.some((r) => ["main_admin", "principal", "vice_principal"].includes(r));
  const canRecord = canManage || roles.includes("teacher");
  const isStudent = roles.includes("student") && roles.length === 1;
  const query = useQuery({ queryKey: ["tanafas"], queryFn: getTanafasData });
  const [filters, setFilters] = useState<TanafasFilters>({});

  const data = query.data;
  const computed = useMemo(() => (data ? computeTanafas(data, filters) : null), [data, filters]);
  const quote = useMemo(() => {
    const list = data?.settings.quotes ?? [];
    return list.length ? list[Math.floor(Date.now() / 60000) % list.length] : "أتقن، نافس، تميز";
  }, [data?.settings.quotes]);

  if (query.isLoading) return <Loading />;
  if (!data || !computed) return <Empty title="تعذر تحميل برنامج تنافس" subtitle="حاول تحديث الصفحة." />;

  return <Module title="🏆 تنافس" subtitle="نتعلم، نتقن، نتنافس، نتميز">
    <div className="mb-5 rounded-xl border bg-gradient-to-l from-primary/10 to-transparent p-5">
      <p className="text-lg font-black text-primary">«{quote}»</p>
      <p className="mt-1 text-sm text-muted-foreground">برنامج تحفيزي لرفع التحصيل وإتقان نواتج التعلم ومؤشرات الأداء.</p>
    </div>
    <ScopeFilters data={data} filters={filters} setFilters={setFilters} />
    <Tabs defaultValue={isStudent ? "student" : canRecord ? "record" : "heroes"} dir="rtl" className="mt-5">
      <TabsList className="flex h-auto w-full justify-start gap-1 overflow-x-auto whitespace-nowrap p-1 sm:flex-wrap sm:justify-center [&>*]:shrink-0 [&>*]:text-xs sm:[&>*]:text-sm">
        {canRecord && <TabsTrigger value="record">⚡ الرصد السريع</TabsTrigger>}
        <TabsTrigger value="heroes">🏆 أبطال تنافس</TabsTrigger>
        <TabsTrigger value="classes">🏫 تنافس الفصول</TabsTrigger>
        <TabsTrigger value="student">🎓 لوحة الطالب</TabsTrigger>
        {!isStudent && <TabsTrigger value="analysis">📊 تحليل تنافس</TabsTrigger>}
        {!isStudent && <TabsTrigger value="reports">🖨 التقارير</TabsTrigger>}
        {canManage && <TabsTrigger value="manage">⚙ إدارة المحتوى</TabsTrigger>}
      </TabsList>
      {canRecord && <TabsContent value="record"><RecordTab data={data} computed={computed} userId={userId} /></TabsContent>}
      <TabsContent value="heroes"><HeroesTab data={data} computed={computed} /></TabsContent>
      <TabsContent value="classes"><ClassesTab data={data} computed={computed} /></TabsContent>
      <TabsContent value="student"><StudentTab data={data} computed={computed} /></TabsContent>
      {!isStudent && <TabsContent value="analysis"><AnalysisTab computed={computed} /></TabsContent>}
      {!isStudent && <TabsContent value="reports"><ReportsTab data={data} computed={computed} canManage={canManage} /></TabsContent>}
      {canManage && <TabsContent value="manage"><ManageTab data={data} userId={userId} /></TabsContent>}
    </Tabs>
  </Module>;
}

function ScopeFilters({ data, filters, setFilters }: { data: TanafasData; filters: TanafasFilters; setFilters: (f: TanafasFilters) => void }) {
  const grades = data.grades.filter((g) => !filters.stageId || g.stage_id === filters.stageId);
  const classes = [...new Map(data.students.filter((s) => s.class_id).map((s) => [s.class_id!, [s.grade_name, s.class_name].filter(Boolean).join(" / ")])).entries()];
  return <div className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2 lg:grid-cols-6">
    <div><Label>المرحلة</Label><Select value={filters.stageId ?? "all"} onValueChange={(v) => setFilters({ ...filters, stageId: v === "all" ? undefined : v, gradeId: undefined })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">الكل</SelectItem>{data.stages.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select></div>
    <div><Label>الصف</Label><Select value={filters.gradeId ?? "all"} onValueChange={(v) => setFilters({ ...filters, gradeId: v === "all" ? undefined : v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">الكل</SelectItem>{grades.map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}</SelectContent></Select></div>
    <div><Label>المادة</Label><Select value={filters.subjectId ?? "all"} onValueChange={(v) => setFilters({ ...filters, subjectId: v === "all" ? undefined : v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">الكل</SelectItem>{data.subjects.map((s) => <SelectItem key={s.id} value={s.id}>{s.icon} {s.name}</SelectItem>)}</SelectContent></Select></div>
    <div><Label>الفصل</Label><Select value={filters.classId ?? "all"} onValueChange={(v) => setFilters({ ...filters, classId: v === "all" ? undefined : v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">الكل</SelectItem>{classes.map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}</SelectContent></Select></div>
    <div><Label>من تاريخ</Label><Input type="date" value={filters.from ?? ""} onChange={(e) => setFilters({ ...filters, from: e.target.value || undefined })} /></div>
    <div><Label>إلى تاريخ</Label><Input type="date" value={filters.to ?? ""} onChange={(e) => setFilters({ ...filters, to: e.target.value || undefined })} /></div>
  </div>;
}

function Stats({ items }: { items: [string, string | number][] }) {
  return <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{items.map(([label, value]) => <div key={label} className="rounded-lg border bg-card p-4"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-black">{value}</p></div>)}</div>;
}

function Podium({ rows }: { rows: { name: string; note: string; points: number }[] }) {
  if (!rows.length) return null;
  return <div className="grid gap-3 sm:grid-cols-3">{rows.slice(0, 3).map((row, i) => <div key={row.name + i} className="rounded-xl border bg-card p-5 text-center shadow-sm">
    <p className="text-4xl">{medals[i]}</p>
    <p className="mt-2 truncate font-black">{row.name}</p>
    <p className="text-xs text-muted-foreground">{row.note}</p>
    <p className="mt-2 text-2xl font-black text-primary">{row.points}</p>
    <p className="text-xs text-muted-foreground">نقطة</p>
  </div>)}</div>;
}

// ================= الرصد السريع =================
const scoreLabels: Record<number, string> = { 1: "مقبول", 2: "جيد", 3: "جيد جدًا", 4: "متميز", 5: "ممتاز" };
const scoreColors: Record<number, string> = {
  1: "bg-destructive/10 text-destructive border-destructive/40",
  2: "bg-amber-500/10 text-amber-600 border-amber-500/40",
  3: "bg-sky-500/10 text-sky-600 border-sky-500/40",
  4: "bg-emerald-500/10 text-emerald-600 border-emerald-500/40",
  5: "bg-primary/15 text-primary border-primary/50",
};

function RecordTab({ data, computed, userId }: { data: TanafasData; computed: TanafasComputed; userId: string | undefined }) {
  const qc = useQueryClient();
  const [gradeId, setGradeId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [subdomainId, setSubdomainId] = useState("");
  const [outcomeId, setOutcomeId] = useState("");
  const [indicatorId, setIndicatorId] = useState("");
  const [classId, setClassId] = useState("");
  const [contentSearch, setContentSearch] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  const term = contentSearch.trim().toLowerCase();
  const eligibleOutcomes = data.outcomes.filter((o) => o.is_active && (!gradeId || !o.grade_id || o.grade_id === gradeId));
  const eligibleSubdomainIds = new Set(eligibleOutcomes.map((o) => o.subdomain_id).filter(Boolean));
  const eligibleSubjectIds = new Set(eligibleOutcomes.map((o) => o.subject_id));
  const subjects = data.subjects.filter((s) => s.is_active && (!gradeId || eligibleSubjectIds.has(s.id)));
  const subdomains = data.subdomains
    .filter((d) => d.is_active && (!subjectId || d.subject_id === subjectId) && (!gradeId || eligibleSubdomainIds.has(d.id)))
    .sort((a, b) => a.order_index - b.order_index);
  const outcomes = data.outcomes
    .filter((o) => o.is_active && (!gradeId || !o.grade_id || o.grade_id === gradeId) && (!subdomainId || o.subdomain_id === subdomainId) && (!term || o.title.toLowerCase().includes(term)))
    .sort((a, b) => a.order_index - b.order_index);
  const indicators = data.indicators
    .filter((i) => i.is_active && i.outcome_id === outcomeId)
    .sort((a, b) => a.order_index - b.order_index);
  const indicator = data.indicators.find((i) => i.id === indicatorId);
  const classes = [...new Map(data.students.filter((s) => s.class_id && (!gradeId || s.grade_id === gradeId)).map((s) => [s.class_id ?? "", [s.grade_name, s.class_name].filter(Boolean).join(" / ")])).entries()];

  const doneRows = useMemo(() => new Map(data.achievements.filter((a) => a.indicator_id === indicatorId).map((a) => [a.student_id, a])), [data.achievements, indicatorId]);
  const students = useMemo(() => {
    const term = search.trim().toLowerCase();
    return data.students
      .filter((s) => (!gradeId || s.grade_id === gradeId) && (!classId || s.class_id === classId) && (!term || s.full_name.toLowerCase().includes(term) || s.student_number.includes(term)))
      .sort((a, b) => a.full_name.localeCompare(b.full_name, "ar"));
  }, [data.students, gradeId, classId, search]);

  const toggle = (id: string) => setSelected((prev) => { const next = new Set(prev); next.has(id) ? next.delete(id) : next.add(id); return next; });

  async function submit(ids: string[], score: number) {
    if (!userId) return;
    if (!indicator) { toast.error("اختر المؤشر أولًا"); return; }
    if (!ids.length) { toast.error("حدد طالبًا واحدًا على الأقل"); return; }
    if (ids.length > 1 && !(await confirmAction({ title: "رصد التقييم", description: `سيتم منح ${score} نقاط (${scoreLabels[score]}) لعدد ${ids.length} طالب.`, confirmLabel: "رصد الإنجاز", cancelLabel: "إلغاء" }))) return;
    setSaving(true);
    const result = await runAction(
      {
        key: `tanafas:${indicatorId}:${score}:${ids.join(",").slice(0, 60)}`,
        success: "تم رصد التقييم بنجاح",
        error: "تعذر رصد الإنجاز",
        summary: [{ label: "المؤشر", value: indicator.title }, { label: "عدد الطلاب", value: ids.length }, { label: "التقييم", value: `${score} — ${scoreLabels[score]}` }],
      },
      () => awardIndicator({ indicatorId, points: score, teacherId: userId, overwrite: true, students: ids.map((id) => ({ id, classId: data.students.find((s) => s.id === id)?.class_id ?? null })) }),
    );
    setSaving(false);
    if (result.ok) { setSelected(new Set()); qc.invalidateQueries({ queryKey: ["tanafas"] }); }
  }

  async function undo(studentId: string) {
    const row = doneRows.get(studentId);
    if (!row) return;
    if (!(await confirmAction({ title: "حذف التقييم", description: "سيتم حذف تقييم هذا المؤشر للطالب وخصم نقاطه.", confirmLabel: "حذف", cancelLabel: "إلغاء", destructive: true }))) return;
    await runAction({ key: `tanafas-undo:${row.id}`, success: "تم حذف التقييم" }, () => removeAchievement(row.id));
    qc.invalidateQueries({ queryKey: ["tanafas"] });
  }

  async function clearAll() {
    const ids = students.map((s) => doneRows.get(s.id)?.id).filter((v): v is string => Boolean(v));
    if (!ids.length) { toast.error("لا توجد تقييمات لحذفها"); return; }
    if (!(await confirmAction({ title: "حذف تقييمات الجميع", description: `سيتم حذف ${ids.length} تقييمًا لهذا المؤشر.`, confirmLabel: "حذف الكل", cancelLabel: "إلغاء", destructive: true }))) return;
    await runAction({ key: `tanafas-clear:${indicatorId}`, success: "تم حذف تقييمات الجميع" }, () => removeAchievements(ids));
    setSelected(new Set());
    qc.invalidateQueries({ queryKey: ["tanafas"] });
  }

  const targets = selected.size ? [...selected] : students.map((s) => s.id);
  const rated = students.filter((s) => doneRows.has(s.id)).length;

  return <div className="mt-4 space-y-5">
    <div className="rounded-lg border bg-card p-3">
      <p className="mb-2 text-xs font-bold text-muted-foreground">🎓 الصف ← 📚 المادة / المجال ← 📂 المجال الفرعي ← 🎯 ناتج التعلم ← 🔢 المؤشر ← 🏫 الفصل</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div><Label>🎓 الصف</Label><Select value={gradeId} onValueChange={(v) => { setGradeId(v); setSubjectId(""); setSubdomainId(""); setOutcomeId(""); setIndicatorId(""); setClassId(""); }}><SelectTrigger><SelectValue placeholder="اختر الصف" /></SelectTrigger><SelectContent>{data.grades.filter((g) => g.is_active).map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}</SelectContent></Select></div>
        <div><Label>📚 المادة / المجال</Label><Select value={subjectId} disabled={!gradeId} onValueChange={(v) => { setSubjectId(v); setSubdomainId(""); setOutcomeId(""); setIndicatorId(""); }}><SelectTrigger><SelectValue placeholder="اختر المجال" /></SelectTrigger><SelectContent>{subjects.map((s) => <SelectItem key={s.id} value={s.id}>{s.icon} {s.name}</SelectItem>)}</SelectContent></Select></div>
        <div><Label>📂 المجال الفرعي</Label><Select value={subdomainId} onValueChange={(v) => { setSubdomainId(v); setOutcomeId(""); setIndicatorId(""); }}><SelectTrigger><SelectValue placeholder="اختر المجال الفرعي" /></SelectTrigger><SelectContent>{subdomains.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}</SelectContent></Select></div>
        <div><Label>🎯 ناتج التعلم</Label><Select value={outcomeId} onValueChange={(v) => { setOutcomeId(v); setIndicatorId(""); }}><SelectTrigger><SelectValue placeholder="اختر الناتج" /></SelectTrigger><SelectContent>{outcomes.map((o) => <SelectItem key={o.id} value={o.id}>{o.title}</SelectItem>)}</SelectContent></Select></div>
        <div><Label>🔢 المؤشر</Label><Select value={indicatorId} onValueChange={setIndicatorId}><SelectTrigger><SelectValue placeholder="اختر المؤشر" /></SelectTrigger><SelectContent>{indicators.map((i) => <SelectItem key={i.id} value={i.id}>{i.title} — {i.points} نقطة</SelectItem>)}</SelectContent></Select></div>
        <div><Label>الفصل</Label><Select value={classId} onValueChange={setClassId}><SelectTrigger><SelectValue placeholder="اختر الفصل" /></SelectTrigger><SelectContent>{classes.map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}</SelectContent></Select></div>
        <div className="sm:col-span-2 lg:col-span-6"><Label>بحث سريع في نواتج التعلم</Label><div className="relative"><Search className="absolute right-3 top-2.5 size-4 text-muted-foreground" /><Input className="pr-9" placeholder="اكتب جزءًا من ناتج التعلم" value={contentSearch} onChange={(e) => setContentSearch(e.target.value)} /></div></div>
      </div>
      {indicator && <p className="mt-2 text-xs text-muted-foreground">⭐ نقاط الناتج المحفوظة لهذا المؤشر: <span className="font-bold text-primary">{indicator.points}</span> — التقييم أدناه يمنح من ١ إلى ٥ نقاط.</p>}
    </div>

    {!indicatorId ? <Empty title="اختر المؤشر للبدء" subtitle="الصف ← المادة / المجال ← المجال الفرعي ← ناتج التعلم ← المؤشر ← رصد الطلاب." /> : <>
      <div className="space-y-3 rounded-lg border bg-muted/40 p-3">
        <div className="relative"><Search className="absolute right-3 top-2.5 size-4 text-muted-foreground" /><Input className="pr-9" placeholder="بحث باسم الطالب أو رقمه" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <Button variant="outline" size="sm" onClick={() => setSelected(new Set(students.map((s) => s.id)))}>تحديد الجميع</Button>
          <Button variant="outline" size="sm" onClick={() => setSelected(new Set())}>مسح التحديد</Button>
          <Button size="sm" disabled={saving} onClick={() => submit(targets, 5)}><Sparkles className="size-4" /> منح ٥ للجميع{selected.size ? ` (${selected.size})` : ""}</Button>
          <Button size="sm" variant="destructive" onClick={clearAll}><Trash2 className="size-4" /> حذف تقييمات الجميع</Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {[1, 2, 3, 4, 5].map((n) => <Button key={n} size="sm" variant="outline" disabled={saving} className={scoreColors[n]} onClick={() => submit(targets, n)}>
            {n} · {scoreLabels[n]}
          </Button>)}
        </div>
        <p className="text-xs text-muted-foreground">التقييم من ١ (مقبول) إلى ٥ (ممتاز). الأزرار أعلاه تُطبَّق على الطلاب المحددين، أو على جميع طلاب القائمة عند عدم التحديد.</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{students.map((s) => {
        const row = doneRows.get(s.id);
        const checked = selected.has(s.id);
        return <div key={s.id} className={`rounded-lg border p-3 ${row ? "border-primary/50 bg-primary/5" : checked ? "border-primary bg-muted" : "bg-card"}`}>
          <div className="flex items-center gap-2">
            <button type="button" className="min-w-0 flex-1 text-right" onClick={() => toggle(s.id)}>
              <span className="block truncate font-bold">{s.full_name}</span>
              <span className="block truncate text-xs text-muted-foreground">{s.student_number} · {[s.grade_name, s.class_name].filter(Boolean).join(" / ")}</span>
            </button>
            {row && <><Badge variant="secondary" className="shrink-0">{row.points} · {scoreLabels[row.points] ?? "—"}</Badge>
              <Button size="icon" variant="ghost" className="shrink-0" onClick={() => undo(s.id)}><Trash2 className="size-4 text-destructive" /></Button></>}
          </div>
          <div className="mt-2 grid grid-cols-5 gap-1">
            {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" disabled={saving} onClick={() => submit([s.id], n)}
              className={`rounded-md border py-1.5 text-sm font-bold transition ${row?.points === n ? scoreColors[n] : "bg-background text-muted-foreground hover:bg-muted"}`}>{n}</button>)}
          </div>
        </div>;
      })}{!students.length && <p className="text-sm text-muted-foreground">لا يوجد طلاب مطابقون.</p>}</div>
      <Stats items={[["طلاب القائمة", students.length], ["تم تقييمهم", rated], ["المتبقون", students.length - rated], ["المحددون", selected.size]]} />
      <p className="text-xs text-muted-foreground">إجمالي نقاط البرنامج حتى الآن: {computed.totals.points} نقطة.</p>
    </>}
  </div>;
}

// ================= أبطال تنافس =================
function HeroesTab({ data, computed }: { data: TanafasData; computed: TanafasComputed }) {
  const top = computed.students.filter((s) => s.points > 0);

  const heroesReport = () => {
    const headers = ["المركز", "الاسم", "الصف / الفصل", "المؤشرات", "النقاط", "المستوى والشارات"];
    const rows: (string | number)[][] = [];
    rows.push(["", "👨‍🎓 أبطال الطلاب", "", "", "", ""]);
    top.forEach((s, i) => {
      const level = levelFor(s.points, data.settings.levels);
      const badges = earnedBadges(s, data.badges).map((b) => `${b.icon} ${b.title}`).join(" · ") || "—";
      rows.push([`${medals[i] ?? i + 1}`, s.name, [s.gradeName, s.className].filter(Boolean).join(" / "), s.achieved, s.points, `${level.icon} ${level.name} — ${badges}`]);
    });
    rows.push(["", "🏫 أبطال الفصول", "", "", "", ""]);
    computed.classes.forEach((c, i) => {
      rows.push([`${medals[i] ?? i + 1}`, c.name, `${c.members} طالب · ${c.participants} مشارك`, c.achieved, c.points, `متوسط ${c.average} — الأعلى: ${c.top || "—"}`]);
    });
    return {
      title: "لوحة أبطال تنافس — الطلاب والفصول",
      headers,
      rows,
      summary: [`عدد المشاركين: ${computed.totals.participants}`, `المؤشرات المنجزة: ${computed.totals.achieved}`, `إجمالي النقاط: ${computed.totals.points}`, `نسبة الإنجاز: ${computed.totals.completionRate}%`],
    };
  };

  return <div className="mt-4 space-y-5">
    <div className="flex flex-wrap justify-end gap-2">
      <Button onClick={() => downloadOfficialReport(heroesReport())}><FileDown /> تصدير لوحة الأبطال PDF</Button>
      <Button variant="outline" onClick={() => printOfficialReport(heroesReport())}><Printer /> طباعة</Button>
    </div>
    <Stats items={[["الطلاب المشاركون", computed.totals.participants], ["إجمالي النقاط", computed.totals.points], ["المؤشرات المنجزة", computed.totals.achieved], ["نسبة الإنجاز", `${computed.totals.completionRate}%`]]} />
    <Podium rows={top.map((s) => ({ name: s.name, note: [s.gradeName, s.className].filter(Boolean).join(" / "), points: s.points }))} />
    <DataTable headers={["المركز", "الطالب", "الصف / الفصل", "المؤشرات", "النقاط", "المستوى"]}
      rows={top.map((s, i) => {
        const level = levelFor(s.points, data.settings.levels);
        return [i + 1, s.name, [s.gradeName, s.className].filter(Boolean).join(" / "), s.achieved, s.points, `${level.icon} ${level.name}`];
      })} />
    <section><h3 className="mb-3 font-bold">📚 أبطال المواد</h3>
      <div className="grid gap-3 sm:grid-cols-3">{computed.perSubject.map((sub) => {
        const leader = [...computed.students].sort((a, b) => (b.bySubject[sub.id] ?? 0) - (a.bySubject[sub.id] ?? 0))[0];
        return <div key={sub.id} className="rounded-lg border bg-card p-4">
          <p className="text-2xl">{sub.icon}</p><p className="font-bold">{sub.name}</p>
          <p className="mt-1 text-sm text-muted-foreground">{sub.points} نقطة · {sub.count} مؤشر</p>
          <p className="mt-2 text-sm">البطل: <b>{leader && (leader.bySubject[sub.id] ?? 0) > 0 ? leader.name : "—"}</b></p>
        </div>;
      })}</div>
    </section>
  </div>;
}

function ClassesTab({ data, computed }: { data: TanafasData; computed: TanafasComputed }) {
  return <div className="mt-4 space-y-5">
    <Podium rows={computed.classes.map((c) => ({ name: c.name, note: `${c.members} طالب · متوسط ${c.average}`, points: c.points }))} />
    <DataTable headers={["المركز", "الفصل", "عدد الطلاب", "المشاركون", "المؤشرات المنجزة", "متوسط النقاط", "مجموع النقاط", "أكثر الطلاب إنجازًا"]}
      rows={computed.classes.map((c, i) => [i + 1, c.name, c.members, c.participants, c.achieved, c.average, c.points, c.top || "—"])} />
    <ClassBoard data={data} computed={computed} />
  </div>;
}

// ================= اللوحة الفصلية =================
function ClassBoard({ data, computed }: { data: TanafasData; computed: TanafasComputed }) {
  const [classId, setClassId] = useState(computed.classes[0]?.id ?? "");
  const current = computed.classes.find((c) => c.id === classId) ?? computed.classes[0];
  const activeId = current?.id ?? "";

  const students = useMemo(() => computed.students.filter((s) => s.classId === activeId), [computed.students, activeId]);
  const topIndicators = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of computed.achievements) {
      if (a.class_id !== activeId) continue;
      counts.set(a.indicator_id, (counts.get(a.indicator_id) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([id, count]) => {
        const indicator = data.indicators.find((i) => i.id === id);
        const outcome = data.outcomes.find((o) => o.id === indicator?.outcome_id);
        const subject = data.subjects.find((su) => su.id === outcome?.subject_id);
        return { id, title: indicator?.title ?? "—", subject: subject ? `${subject.icon} ${subject.name}` : "—", outcome: outcome?.title ?? "—", count, rate: students.length ? Math.round((count / students.length) * 100) : 0 };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [computed.achievements, data, activeId, students.length]);

  if (!computed.classes.length) return <Empty title="لا توجد بيانات فصول" subtitle="ابدأ برصد إنجازات المؤشرات." />;

  const report = {
    title: `اللوحة الفصلية في تنافس — ${current?.name ?? ""}`,
    headers: ["المركز", "الطالب", "رقم الطالب", "المؤشرات", "النقاط", "المستوى"],
    rows: students.map((s, i) => [i + 1, s.name, s.number, s.achieved, s.points, levelFor(s.points, data.settings.levels).name] as (string | number)[]),
    summary: [`مجموع نقاط الفصل: ${current?.points ?? 0}`, `عدد الطلاب: ${current?.members ?? 0}`, `المشاركون: ${current?.participants ?? 0}`, `متوسط النقاط: ${current?.average ?? 0}`],
  };

  return <section className="rounded-xl border bg-card p-4">
    <div className="mb-4 flex flex-wrap items-end gap-3">
      <div className="min-w-56 flex-1">
        <Label>🏫 اللوحة الفصلية</Label>
        <Select value={activeId} onValueChange={setClassId}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{computed.classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select>
      </div>
      <Button onClick={() => downloadOfficialReport(report)}><FileDown /> PDF</Button>
      <Button variant="outline" onClick={() => printOfficialReport(report)}><Printer /> طباعة</Button>
    </div>
    <Stats items={[["مجموع نقاط الفصل", current?.points ?? 0], ["عدد الطلاب", current?.members ?? 0], ["المشاركون", current?.participants ?? 0], ["متوسط النقاط", current?.average ?? 0]]} />
    <div className="mt-4 grid gap-5 lg:grid-cols-2">
      <Panel title="🎖 ترتيب طلاب الفصل" headers={["المركز", "الطالب", "المؤشرات", "النقاط", "المستوى"]}
        rows={students.map((s, i) => [`${medals[i] ?? i + 1}`, s.name, s.achieved, s.points, `${levelFor(s.points, data.settings.levels).icon} ${levelFor(s.points, data.settings.levels).name}`])} />
      <Panel title="📈 أعلى المؤشرات إنجازًا في الفصل" headers={["المؤشر", "المادة", "منجزون", "النسبة"]}
        rows={topIndicators.map((i) => [i.title, i.subject, i.count, `${i.rate}%`])} />
    </div>
  </section>;
}

// ================= لوحة الطالب =================
function StudentTab({ data, computed }: { data: TanafasData; computed: TanafasComputed }) {
  const [studentId, setStudentId] = useState("");
  const [search, setSearch] = useState("");
  const [gradeName, setGradeName] = useState("all");
  const [classId, setClassId] = useState("all");
  const gradeNames = [...new Set(computed.students.map((s) => s.gradeName).filter(Boolean))];
  const classOptions = [...new Map(computed.students
    .filter((s) => gradeName === "all" || s.gradeName === gradeName)
    .filter((s) => s.classId)
    .map((s) => [s.classId!, [s.gradeName, s.className].filter(Boolean).join(" / ")])).entries()];
  const options = computed.students
    .filter((s) => gradeName === "all" || s.gradeName === gradeName)
    .filter((s) => classId === "all" || s.classId === classId)
    .filter((s) => !search.trim() || s.name.includes(search.trim()) || s.number.includes(search.trim()))
    .slice(0, 100);
  const stat = computed.students.find((s) => s.id === studentId);
  const rank = stat ? computed.students.findIndex((s) => s.id === studentId) + 1 : 0;
  const classPeers = stat ? computed.students.filter((s) => s.classId === stat.classId) : [];
  const gradePeers = stat ? computed.students.filter((s) => s.gradeName === stat.gradeName) : [];
  const badges = earnedBadges(stat, data.badges);
  const level = stat ? levelFor(stat.points, data.settings.levels) : null;
  const rows = stat ? computed.achievements.filter((a) => a.student_id === stat.id) : [];
  const indicatorTitle = (id: string) => data.indicators.find((i) => i.id === id)?.title ?? "مؤشر";

  return <div className="mt-4 space-y-5">
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div><Label>الصف</Label><Select value={gradeName} onValueChange={(v) => { setGradeName(v); setClassId("all"); setStudentId(""); }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">كل الصفوف</SelectItem>{gradeNames.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent></Select></div>
      <div><Label>الفصل</Label><Select value={classId} onValueChange={(v) => { setClassId(v); setStudentId(""); }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">كل الفصول</SelectItem>{classOptions.map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}</SelectContent></Select></div>
      <div><Label>بحث بالاسم</Label><Input placeholder="اسم الطالب أو رقمه" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
      <div><Label>الطالب</Label><Select value={studentId} onValueChange={setStudentId}><SelectTrigger><SelectValue placeholder="اختر الطالب" /></SelectTrigger><SelectContent>{options.map((s) => <SelectItem key={s.id} value={s.id}>{s.name} — {s.className}</SelectItem>)}</SelectContent></Select></div>
    </div>
    {!stat ? <Empty title="اختر طالبًا" subtitle="ستظهر نقاطه ومستواه وشاراته وترتيبه." /> : <>
      <div className="rounded-xl border bg-gradient-to-l from-primary/10 to-transparent p-5">
        <p className="text-sm text-muted-foreground">🏆 إنجازي في تنافس</p>
        <h3 className="text-2xl font-black">{stat.name}</h3>
        <p className="mt-1 text-sm">{[stat.gradeName, stat.className].filter(Boolean).join(" / ")} · المستوى: <b>{level?.icon} {level?.name}</b></p>
      </div>
      <Stats items={[
        ["إجمالي النقاط", stat.points], ["المؤشرات المنجزة", stat.achieved],
        ["المؤشرات المتبقية", Math.max(computed.totals.indicators - stat.achieved, 0)],
        ["نسبة الإنجاز", `${computed.totals.indicators ? Math.round((stat.achieved / computed.totals.indicators) * 100) : 0}%`],
        ["الترتيب في المدرسة", `${rank} من ${computed.students.length}`],
        ["الترتيب في الصف", `${gradePeers.findIndex((s) => s.id === stat.id) + 1} من ${gradePeers.length}`],
        ["الترتيب في الفصل", `${classPeers.findIndex((s) => s.id === stat.id) + 1} من ${classPeers.length}`],
        ["أعلى مادة", computed.perSubject.map((s) => ({ name: s.name, v: stat.bySubject[s.id] ?? 0 })).sort((a, b) => b.v - a.v)[0]?.name ?? "—"],
      ]} />
      <section><h3 className="mb-2 font-bold">🏅 شارات الإنجاز</h3>
        <div className="flex flex-wrap gap-2">{data.badges.filter((b) => b.is_active).map((b) => {
          const earned = badges.some((e) => e.id === b.id);
          return <div key={b.id} className={`rounded-lg border p-3 text-center ${earned ? "border-primary bg-card" : "bg-muted/40 opacity-60"}`}>
            <p className="text-2xl">{earned ? b.icon : "🔒"}</p><p className="text-sm font-bold">{b.title}</p>
            <p className="text-xs text-muted-foreground">{b.description ?? conditionLabels[b.condition_type]}</p>
          </div>;
        })}</div>
      </section>
      <DataTable headers={["التاريخ", "المؤشر", "النقاط", "الراصد"]} rows={rows.map((a) => [formatDate(a.achieved_at), indicatorTitle(a.indicator_id), a.points, a.teacher_name || "—"])} />
    </>}
  </div>;
}

// ================= التحليل =================
function AnalysisTab({ computed }: { computed: TanafasComputed }) {
  const best = [...computed.perIndicator].slice(0, 10);
  const weakest = [...computed.perIndicator].reverse().slice(0, 10);
  const needSupport = computed.students.filter((s) => s.points === 0).slice(0, 20);
  const advanced = computed.students.filter((s) => s.points > 0).slice(0, 10);
  const weakClasses = [...computed.classes].reverse().slice(0, 5);
  return <div className="mt-4 space-y-5">
    <Stats items={[["نسبة المشاركة", `${computed.totals.participationRate}%`], ["نسبة إنجاز المؤشرات", `${computed.totals.completionRate}%`], ["إجمالي المؤشرات", computed.totals.indicators], ["يحتاجون دعمًا", computed.students.filter((s) => s.points === 0).length]]} />
    <div className="grid gap-5 lg:grid-cols-2">
      <Panel title="📈 المؤشرات الأعلى إتقانًا" headers={["المؤشر", "المادة", "منجزون", "النسبة"]} rows={best.map((i) => [i.title, i.subject, i.count, `${i.rate}%`])} />
      <Panel title="📉 المؤشرات الأقل إتقانًا" headers={["المؤشر", "المادة", "منجزون", "النسبة"]} rows={weakest.map((i) => [i.title, i.subject, i.count, `${i.rate}%`])} />
      <Panel title="🌟 الطلاب المتقدمون" headers={["الطالب", "الفصل", "النقاط"]} rows={advanced.map((s) => [s.name, s.className, s.points])} />
      <Panel title="🤝 طلاب يحتاجون دعمًا" headers={["الطالب", "الفصل", "النقاط"]} rows={needSupport.map((s) => [s.name, s.className, s.points])} />
      <Panel title="🏫 الفصول الأعلى أداءً" headers={["الفصل", "النقاط", "المتوسط"]} rows={computed.classes.slice(0, 5).map((c) => [c.name, c.points, c.average])} />
      <Panel title="🚧 فصول تحتاج تدخلًا" headers={["الفصل", "النقاط", "المتوسط"]} rows={weakClasses.map((c) => [c.name, c.points, c.average])} />
    </div>
  </div>;
}

function Panel({ title, headers, rows }: { title: string; headers: string[]; rows: (string | number)[][] }) {
  return <section className="rounded-lg border bg-card p-4"><h3 className="mb-3 font-bold">{title}</h3><DataTable headers={headers} rows={rows} /></section>;
}

// ================= التقارير =================
function ReportsTab({ data, computed, canManage }: { data: TanafasData; computed: TanafasComputed; canManage: boolean }) {
  const reports = useMemo(() => ({
    students: { title: "تقرير إنجاز الطلاب في تنافس", headers: ["الطالب", "الصف / الفصل", "المؤشرات", "النقاط", "المستوى"], rows: computed.students.map((s) => [s.name, [s.gradeName, s.className].filter(Boolean).join(" / "), s.achieved, s.points, levelFor(s.points, data.settings.levels).name]) },
    classes: { title: "تقرير إنجاز الفصول في تنافس", headers: ["الفصل", "الطلاب", "المشاركون", "المؤشرات", "المتوسط", "النقاط"], rows: computed.classes.map((c) => [c.name, c.members, c.participants, c.achieved, c.average, c.points]) },
    subjects: { title: "تقرير المواد في تنافس", headers: ["المادة", "المؤشرات المنجزة", "النقاط"], rows: computed.perSubject.map((s) => [s.name, s.count, s.points]) },
    indicators: { title: "تقرير المؤشرات في تنافس", headers: ["المؤشر", "ناتج التعلم", "المادة", "الصف", "منجزون", "النسبة"], rows: computed.perIndicator.map((i) => [i.title, i.outcome, i.subject, i.grade, i.count, `${i.rate}%`]) },
    support: { title: "تقرير الطلاب الذين يحتاجون دعمًا", headers: ["الطالب", "الصف / الفصل", "النقاط"], rows: computed.students.filter((s) => s.points === 0).map((s) => [s.name, [s.gradeName, s.className].filter(Boolean).join(" / "), s.points]) },
    log: { title: "سجل رصد تنافس", headers: ["التاريخ", "الطالب", "المؤشر", "النقاط", "الراصد"], rows: computed.achievements.map((a) => [formatDate(a.achieved_at), data.students.find((s) => s.id === a.student_id)?.full_name ?? "", data.indicators.find((i) => i.id === a.indicator_id)?.title ?? "", a.points, a.teacher_name]) },
  }), [computed, data]);

  const [kind, setKind] = useState<keyof typeof reports>("students");
  const report = reports[kind];
  const summary = [`عدد الطلاب: ${computed.totals.students}`, `المؤشرات المنجزة: ${computed.totals.achieved}`, `إجمالي النقاط: ${computed.totals.points}`];

  return <div className="mt-4 space-y-4">
    <div className="grid gap-3 sm:grid-cols-2">
      <div><Label>نوع التقرير</Label><Select value={kind} onValueChange={(v) => setKind(v as keyof typeof reports)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Object.entries(reports).map(([key, r]) => <SelectItem key={key} value={key}>{r.title}</SelectItem>)}</SelectContent></Select></div>
      <div className="flex flex-wrap items-end gap-2">
        <Button onClick={() => downloadOfficialReport({ ...report, summary })}><FileDown /> PDF</Button>
        <Button variant="outline" onClick={() => printOfficialReport({ ...report, summary })}><Printer /> طباعة</Button>
        <Button variant="outline" onClick={() => exportSheet(`${report.title}.xlsx`, report.rows.map((row) => Object.fromEntries(report.headers.map((h, i) => [h, String(row[i] ?? "")]))), report.headers)}><FileSpreadsheet /> Excel</Button>
      </div>
    </div>
    <DataTable headers={report.headers} rows={report.rows.slice(0, 200)} />
    {canManage && report.rows.length > 200 && <p className="text-xs text-muted-foreground">يعرض أول 200 صف — التصدير يشمل جميع السجلات.</p>}
  </div>;
}

// ================= إدارة المحتوى =================
type EditState = { table: "tanafas_stages" | "tanafas_grades" | "tanafas_subjects" | "tanafas_outcomes" | "tanafas_indicators" | "tanafas_badges"; id?: string; values: Record<string, string | number | boolean | null> } | null;

function ManageTab({ data, userId }: { data: TanafasData; userId: string | undefined }) {
  const qc = useQueryClient();
  const [edit, setEdit] = useState<EditState>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["tanafas"] });

  async function remove(table: NonNullable<EditState>["table"], id: string) {
    if (!(await confirmAction({ title: "حذف العنصر", description: "سيُحذف العنصر وكل ما يتفرع عنه من نواتج ومؤشرات وسجلات رصد.", confirmLabel: "حذف", cancelLabel: "إلغاء", destructive: true }))) return;
    await runAction({ key: `tanafas-del:${id}`, success: "تم الحذف بنجاح" }, () => deleteCatalogRow(table, id));
    refresh();
  }

  const subjectName = (id: string) => data.subjects.find((s) => s.id === id)?.name ?? "";

  return <div className="mt-4 space-y-6">
    <div className="rounded-xl border-2 border-primary/30 bg-primary/5 p-4">
      <h2 className="text-lg font-black">إدارة المحتوى في تنافس</h2>
      <p className="mt-1 text-xs leading-6 text-muted-foreground">
        📚 المادة / المجال ← 📂 المجال الفرعي ← 🎯 ناتج التعلم ← 🔢 المؤشر ← ⭐ نقاط الناتج
        <br />كل ما تحفظه هنا يظهر مباشرة في «الرصد السريع» بالترتيب نفسه.
      </p>
    </div>

    <QuickContentBuilder data={data} userId={userId} onSaved={refresh} />
    <ContentTree data={data} />

    <Section title="المراحل التعليمية" onAdd={() => setEdit({ table: "tanafas_stages", values: { name: "", order_index: data.stages.length + 1, is_active: true } })}
      headers={["المرحلة", "الترتيب", "الحالة", "إجراءات"]}
      rows={data.stages.map((s) => [s.name, s.order_index, s.is_active ? "فعالة" : "موقوفة", <RowActions key="a" onEdit={() => setEdit({ table: "tanafas_stages", id: s.id, values: { name: s.name, order_index: s.order_index, is_active: s.is_active } })} onDelete={() => remove("tanafas_stages", s.id)} />])} />

    <Section title="الصفوف" onAdd={() => setEdit({ table: "tanafas_grades", values: { stage_id: data.stages[0]?.id ?? "", name: "", order_index: data.grades.length + 1, is_active: true } })}
      headers={["الصف", "المرحلة", "الترتيب", "الحالة", "إجراءات"]}
      rows={data.grades.map((g) => [g.name, data.stages.find((s) => s.id === g.stage_id)?.name ?? "", g.order_index, g.is_active ? "فعال" : "موقوف", <RowActions key="a" onEdit={() => setEdit({ table: "tanafas_grades", id: g.id, values: { stage_id: g.stage_id, name: g.name, order_index: g.order_index, is_active: g.is_active } })} onDelete={() => remove("tanafas_grades", g.id)} />])} />

    <Section title="شارات تنافس" onAdd={() => setEdit({ table: "tanafas_badges", values: { title: "", icon: "🏅", description: "", condition_type: "points", threshold: 100, subject_id: null, order_index: data.badges.length + 1, is_active: true } })}
      headers={["الشارة", "الشرط", "الحد", "المادة", "الحالة", "إجراءات"]}
      rows={data.badges.map((b) => [`${b.icon} ${b.title}`, conditionLabels[b.condition_type] ?? b.condition_type, b.threshold, b.subject_id ? subjectName(b.subject_id) : "—", b.is_active ? "فعالة" : "موقوفة", <RowActions key="a" onEdit={() => setEdit({ table: "tanafas_badges", id: b.id, values: { title: b.title, icon: b.icon, description: b.description ?? "", condition_type: b.condition_type, threshold: b.threshold, subject_id: b.subject_id, order_index: b.order_index, is_active: b.is_active } })} onDelete={() => remove("tanafas_badges", b.id)} />])} />

    <SettingsPanel data={data} userId={userId} onSaved={refresh} />
    {edit && <EditDialog data={data} state={edit} close={() => setEdit(null)} onSaved={() => { setEdit(null); refresh(); }} />}
  </div>;
}

/** نموذج واحد مطابق لمسار الرصد: المجال ← الفرعي ← الناتج ← المؤشرات ← النقاط. */
function QuickContentBuilder({ data, userId, onSaved }: { data: TanafasData; userId: string | undefined; onSaved: () => void }) {
  const [subjectId, setSubjectId] = useState("");
  const [subdomainName, setSubdomainName] = useState("");
  const [outcomeTitle, setOutcomeTitle] = useState("");
  const [indicators, setIndicators] = useState([{ title: "" }]);
  const [points, setPoints] = useState(5);
  const [saving, setSaving] = useState(false);

  function reset() {
    setSubdomainName("");
    setOutcomeTitle("");
    setIndicators([{ title: "" }]);
    setPoints(5);
  }

  async function save() {
    if (!subjectId) { toast.error("اختر المجال"); return; }
    if (!subdomainName.trim()) { toast.error("اكتب المجال الفرعي"); return; }
    if (!outcomeTitle.trim()) { toast.error("اكتب ناتج التعلم"); return; }
    const filled = indicators.filter((row) => row.title.trim());
    if (!filled.length) { toast.error("أضف مؤشرًا واحدًا على الأقل"); return; }
    if (points < 1) { toast.error("نقاط الناتج يجب أن تكون نقطة واحدة على الأقل"); return; }

    setSaving(true);
    const subject = data.subjects.find((row) => row.id === subjectId);
    const result = await runAction({
      key: `tanafas-content:${subjectId}:${subdomainName}:${outcomeTitle}`,
      success: "تم حفظ محتوى تنافس وظهر في الرصد السريع",
      error: "تعذر حفظ محتوى تنافس",
      summary: [
        { label: "المجال", value: subject?.name ?? "" },
        { label: "المجال الفرعي", value: subdomainName },
        { label: "ناتج التعلم", value: outcomeTitle },
        { label: "عدد المؤشرات", value: filled.length },
        { label: "نقاط الناتج", value: points },
      ],
    }, () => saveTanafasContentBundle({ subjectId, subdomainName, outcomeTitle, points, indicators: filled, userId }));
    setSaving(false);
    if (result.ok) { reset(); onSaved(); }
  }

  return <section className="rounded-lg border-2 border-primary/30 bg-card p-4">
    <div className="mb-4">
      <h3 className="font-black">إضافة محتوى للرصد السريع</h3>
      <p className="mt-1 text-xs text-muted-foreground">أدخل الحقول بالترتيب، ثم اضغط حفظ مرة واحدة.</p>
    </div>
    <div className="space-y-4">
      <div><Label>المجال (خيارات متاحة)</Label><Select value={subjectId} onValueChange={setSubjectId}><SelectTrigger><SelectValue placeholder="اختر المجال" /></SelectTrigger><SelectContent>{data.subjects.filter((row) => row.is_active).map((row) => <SelectItem key={row.id} value={row.id}>{row.icon} {row.name}</SelectItem>)}</SelectContent></Select></div>
      <div><Label>المجال الفرعي</Label><Input value={subdomainName} onChange={(event) => setSubdomainName(event.target.value)} placeholder="اكتب المجال الفرعي يدويًا" list="tanafas-subdomains" /><datalist id="tanafas-subdomains">{data.subdomains.filter((row) => row.subject_id === subjectId && row.is_active).map((row) => <option key={row.id} value={row.name} />)}</datalist></div>
      <div><Label>ناتج التعلم</Label><Input value={outcomeTitle} onChange={(event) => setOutcomeTitle(event.target.value)} placeholder="اكتب ناتج التعلم يدويًا" /></div>
      <div className="space-y-2"><Label>المؤشر (يمكن إضافة أكثر من مؤشر)</Label>{indicators.map((row, index) => <div key={index} className="flex gap-2"><Input value={row.title} onChange={(event) => setIndicators(indicators.map((item, itemIndex) => itemIndex === index ? { title: event.target.value } : item))} placeholder={`المؤشر ${index + 1}`} /><Button type="button" size="icon" variant="ghost" disabled={indicators.length === 1} onClick={() => setIndicators(indicators.filter((_, itemIndex) => itemIndex !== index))}><Trash2 className="size-4 text-destructive" /></Button></div>)}<Button type="button" size="sm" variant="outline" onClick={() => setIndicators([...indicators, { title: "" }])}><Plus className="size-4" /> إضافة مؤشر آخر</Button></div>
      <div><Label>نقاط الناتج</Label><Input type="number" min={1} value={points} onChange={(event) => setPoints(Number(event.target.value) || 0)} /></div>
      <Button className="w-full sm:w-auto" disabled={saving} onClick={save}>{saving ? "جارٍ الحفظ…" : "حفظ"}</Button>
    </div>
  </section>;
}

/** 📚 المادة / المجال — إدخال يدوي */
function SubjectsPanel({ data, onSaved }: { data: TanafasData; onSaved: () => void }) {
  const [id, setId] = useState<string>("");
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("📘");

  function reset() { setId(""); setName(""); setIcon("📘"); }

  async function save() {
    const result = await runAction({ key: `tanafas-subject:${id || name}`, success: id ? "تم تحديث المادة / المجال" : "تمت إضافة المادة / المجال", error: "تعذر حفظ المادة / المجال" }, () =>
      saveSubject({ ...(id ? { id } : {}), name, icon, orderIndex: id ? (data.subjects.find((s) => s.id === id)?.order_index ?? 1) : data.subjects.length + 1 }));
    if (result.ok) { reset(); onSaved(); }
  }

  async function remove(subjectId: string, label: string) {
    const used = await countAchievementsFor({ subjectId }, data);
    const ok = await confirmAction({
      title: "حذف المادة / المجال",
      description: used
        ? `المادة «${label}» مرتبطة بـ ${used} سجل رصد. الحذف يزيل مجالاتها الفرعية ونواتجها ومؤشراتها وسجلات رصدها نهائيًا.`
        : `سيتم حذف «${label}» وكل ما يتفرع عنها.`,
      confirmLabel: "حذف", cancelLabel: "إلغاء", destructive: true,
    });
    if (!ok) return;
    await runAction({ key: `tanafas-subject-del:${subjectId}`, success: "تم حذف المادة / المجال" }, () => deleteCatalogRow("tanafas_subjects", subjectId));
    if (id === subjectId) reset();
    onSaved();
  }

  return <section className="rounded-lg border bg-card p-4">
    <h3 className="mb-3 font-bold">📚 المادة / المجال</h3>
    <div className="grid gap-3 sm:grid-cols-[100px_1fr_auto] sm:items-end">
      <div><Label>الأيقونة</Label><Input value={icon} onChange={(e) => setIcon(e.target.value)} /></div>
      <div><Label>اسم المادة / المجال</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: القراءة" /></div>
      <div className="flex gap-2"><Button onClick={save}>💾 {id ? "تحديث" : "إضافة"}</Button>{id && <Button variant="outline" onClick={reset}>إدخال جديد</Button>}</div>
    </div>
    <div className="mt-4">
      <DataTable headers={["المادة / المجال", "المجالات الفرعية", "الترتيب", "إجراءات"]}
        rows={[...data.subjects].sort((a, b) => a.order_index - b.order_index).map((s) => [
          `${s.icon} ${s.name}`,
          data.subdomains.filter((d) => d.subject_id === s.id).length,
          s.order_index,
          <div key="a" className="flex gap-1">
            <OrderButtons table="tanafas_subjects" id={s.id} order={s.order_index} onSaved={onSaved} />
            <Button size="sm" variant="outline" onClick={() => { setId(s.id); setName(s.name); setIcon(s.icon); }}>✏️</Button>
            <Button size="sm" variant="ghost" onClick={() => remove(s.id, s.name)}><Trash2 className="size-4 text-destructive" /></Button>
          </div>,
        ])} />
    </div>
  </section>;
}

/** 📂 المجال الفرعي */
function SubdomainsPanel({ data, userId, onSaved }: { data: TanafasData; userId: string | undefined; onSaved: () => void }) {
  const [subjectId, setSubjectId] = useState(data.subjects[0]?.id ?? "");
  const [id, setId] = useState("");
  const [name, setName] = useState("");

  const rows = data.subdomains.filter((d) => d.subject_id === subjectId).sort((a, b) => a.order_index - b.order_index);
  function reset() { setId(""); setName(""); }

  async function save() {
    const result = await runAction({ key: `tanafas-subdomain:${id || subjectId}:${name}`, success: id ? "تم تحديث المجال الفرعي" : "تمت إضافة المجال الفرعي", error: "تعذر حفظ المجال الفرعي" }, () =>
      saveSubdomain({ ...(id ? { id } : {}), subjectId, name, orderIndex: id ? (data.subdomains.find((d) => d.id === id)?.order_index ?? 1) : rows.length + 1, userId }));
    if (result.ok) { reset(); onSaved(); }
  }

  async function remove(rowId: string, label: string) {
    const used = await countAchievementsFor({ subdomainId: rowId }, data);
    const ok = await confirmAction({
      title: "حذف المجال الفرعي",
      description: used ? `«${label}» مرتبط بـ ${used} سجل رصد، وسيُحذف مع نواتجه ومؤشراته وسجلاته.` : `سيتم حذف «${label}» وكل نواتجه ومؤشراته.`,
      confirmLabel: "حذف", cancelLabel: "إلغاء", destructive: true,
    });
    if (!ok) return;
    await runAction({ key: `tanafas-subdomain-del:${rowId}`, success: "تم حذف المجال الفرعي" }, () => deleteCatalogRow("tanafas_subdomains", rowId));
    if (id === rowId) reset();
    onSaved();
  }

  return <section className="rounded-lg border bg-card p-4">
    <h3 className="mb-3 font-bold">📂 المجال الفرعي</h3>
    <div className="grid gap-3 sm:grid-cols-[220px_1fr_auto] sm:items-end">
      <div><Label>المادة / المجال</Label><Select value={subjectId} onValueChange={(v) => { setSubjectId(v); reset(); }}><SelectTrigger><SelectValue placeholder="اختر المادة" /></SelectTrigger><SelectContent>{data.subjects.map((s) => <SelectItem key={s.id} value={s.id}>{s.icon} {s.name}</SelectItem>)}</SelectContent></Select></div>
      <div><Label>اسم المجال الفرعي</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: اكتساب المفردات وتوظيف الدلالات اللفظية" /></div>
      <div className="flex gap-2"><Button onClick={save}>💾 {id ? "تحديث" : "إضافة"}</Button>{id && <Button variant="outline" onClick={reset}>إدخال جديد</Button>}</div>
    </div>
    <div className="mt-4">
      {rows.length ? <DataTable headers={["المجال الفرعي", "نواتج التعلم", "الترتيب", "إجراءات"]}
        rows={rows.map((d) => [
          d.name,
          data.outcomes.filter((o) => o.subdomain_id === d.id).length,
          d.order_index,
          <div key="a" className="flex gap-1">
            <OrderButtons table="tanafas_subdomains" id={d.id} order={d.order_index} onSaved={onSaved} />
            <Button size="sm" variant="outline" onClick={() => { setId(d.id); setName(d.name); }}>✏️</Button>
            <Button size="sm" variant="ghost" onClick={() => remove(d.id, d.name)}><Trash2 className="size-4 text-destructive" /></Button>
          </div>,
        ])} /> : <Empty title="لا توجد مجالات فرعية" subtitle="أضف المجال الفرعي الأول لهذه المادة." />}
    </div>
  </section>;
}

function OrderButtons({ table, id, order, onSaved }: { table: "tanafas_subjects" | "tanafas_subdomains" | "tanafas_outcomes"; id: string; order: number; onSaved: () => void }) {
  async function move(delta: number) {
    const next = Math.max(1, order + delta);
    await runAction({ key: `tanafas-order:${id}:${next}`, success: "تم تحديث الترتيب" }, () => reorderRow(table, id, next));
    onSaved();
  }
  return <>
    <Button size="sm" variant="ghost" title="تقديم" onClick={() => move(-1)}>↑</Button>
    <Button size="sm" variant="ghost" title="تأخير" onClick={() => move(1)}>↓</Button>
  </>;
}

/** 🎯 ناتج التعلم + 🔢 المؤشر + ⭐ نقاط الناتج */
function OutcomeBuilder({ data, userId, onSaved }: { data: TanafasData; userId: string | undefined; onSaved: () => void }) {
  const [subjectId, setSubjectId] = useState(data.subjects[0]?.id ?? "");
  const [subdomainId, setSubdomainId] = useState("");
  const [gradeId, setGradeId] = useState("");
  const [outcomeId, setOutcomeId] = useState<string>("");
  const [title, setTitle] = useState("");
  const [points, setPoints] = useState(5);
  const [splitPoints, setSplitPoints] = useState(false);
  const [rows, setRows] = useState<{ id?: string; title: string }[]>([{ title: "1" }]);

  const subdomains = data.subdomains.filter((d) => d.subject_id === subjectId).sort((a, b) => a.order_index - b.order_index);
  const outcomeList = data.outcomes.filter((o) => o.subdomain_id && (!subdomainId || o.subdomain_id === subdomainId)).sort((a, b) => a.order_index - b.order_index);

  function reset() { setOutcomeId(""); setTitle(""); setPoints(5); setSplitPoints(false); setRows([{ title: "1" }]); }

  function load(id: string) {
    if (id === "new") { reset(); return; }
    const outcome = data.outcomes.find((o) => o.id === id);
    if (!outcome) return;
    const list = data.indicators.filter((i) => i.outcome_id === id).sort((a, b) => a.order_index - b.order_index);
    setOutcomeId(id);
    setSubjectId(outcome.subject_id);
    setSubdomainId(outcome.subdomain_id ?? "");
    setGradeId(outcome.grade_id ?? "");
    setTitle(outcome.title);
    setRows(list.length ? list.map((i) => ({ id: i.id, title: i.title })) : [{ title: "1" }]);
    setPoints(list[0]?.points ?? 5);
    setSplitPoints(false);
  }

  const filled = rows.filter((r) => r.title.trim()).length;
  const perIndicator = filled ? (splitPoints ? Math.max(1, Math.round(points / filled)) : Math.max(1, points)) : 0;

  async function save() {
    const result = await runAction({ key: `tanafas-outcome:${outcomeId || "new"}:${title}`, success: outcomeId ? "تم تحديث ناتج التعلم ومؤشراته" : "تمت إضافة ناتج التعلم ومؤشراته", error: "تعذر حفظ ناتج التعلم" }, () =>
      saveOutcomeWithIndicators({
        ...(outcomeId ? { outcomeId } : {}), subdomainId, subjectId, gradeId: gradeId || null, title, points, splitPoints,
        orderIndex: outcomeId ? (data.outcomes.find((o) => o.id === outcomeId)?.order_index ?? 1) : outcomeList.length + 1,
        indicators: rows, userId,
      }));
    if (result.ok) { reset(); onSaved(); }
  }

  async function removeIndicator(index: number) {
    const row = rows[index];
    if (row?.id) {
      if (!(await confirmAction({ title: "حذف المؤشر", description: `سيُحذف المؤشر «${row.title}» وسجلات رصده.`, confirmLabel: "حذف", cancelLabel: "إلغاء", destructive: true }))) return;
      await runAction({ key: `tanafas-ind-del:${row.id}`, success: "تم حذف المؤشر" }, () => deleteIndicator(row.id!));
      onSaved();
    }
    setRows(rows.length > 1 ? rows.filter((_, j) => j !== index) : [{ title: "" }]);
  }

  return <section className="rounded-lg border-2 border-primary/30 bg-card p-4">
    <h3 className="mb-1 flex items-center gap-2 font-bold"><Plus className="size-4" /> 🎯 ناتج التعلم ومؤشراته ونقاطه</h3>
    <p className="mb-4 text-xs text-muted-foreground">اختر المادة والمجال الفرعي، ثم اكتب ناتج التعلم ومؤشراته (رقم المؤشر أو نصه) وحدّد نقاط الناتج.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <div><Label>📚 المادة / المجال</Label><Select value={subjectId} onValueChange={(v) => { setSubjectId(v); setSubdomainId(""); reset(); }}><SelectTrigger><SelectValue placeholder="اختر المادة" /></SelectTrigger><SelectContent>{data.subjects.map((s) => <SelectItem key={s.id} value={s.id}>{s.icon} {s.name}</SelectItem>)}</SelectContent></Select></div>
      <div><Label>📂 المجال الفرعي</Label><Select value={subdomainId} onValueChange={(v) => { setSubdomainId(v); reset(); }}><SelectTrigger><SelectValue placeholder="اختر المجال الفرعي" /></SelectTrigger><SelectContent>{subdomains.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}</SelectContent></Select></div>
      <div><Label>الصف (اختياري)</Label><Select value={gradeId || "none"} onValueChange={(v) => setGradeId(v === "none" ? "" : v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">لجميع الصفوف</SelectItem>{data.grades.map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}</SelectContent></Select></div>
      <div><Label>ناتج التعلم الحالي</Label><Select value={outcomeId || "new"} onValueChange={load}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="new">➕ ناتج تعلم جديد</SelectItem>{outcomeList.map((o) => <SelectItem key={o.id} value={o.id}>{o.title}</SelectItem>)}</SelectContent></Select></div>
      <div className="sm:col-span-2"><Label>🎯 ناتج التعلم</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثال: ٣-٢-١-١-١ تحديد معاني المفردات" /></div>
    </div>

    <div className="mt-4 space-y-2">
      <Label>🔢 المؤشرات</Label>
      {rows.map((row, i) => <div key={i} className="flex items-center gap-2">
        <span className="w-6 text-center text-xs text-muted-foreground">{i + 1}</span>
        <Input value={row.title} onChange={(e) => setRows(rows.map((r, j) => j === i ? { ...r, title: e.target.value } : r))} placeholder="رقم المؤشر أو نصه — مثال: 1" />
        <Button size="icon" variant="ghost" onClick={() => removeIndicator(i)}><Trash2 className="size-4 text-destructive" /></Button>
      </div>)}
      <Button size="sm" variant="outline" onClick={() => setRows([...rows, { title: "" }])}><Plus className="size-4" /> إضافة مؤشر</Button>
    </div>

    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      <div><Label>⭐ نقاط الناتج</Label><Input type="number" min={1} value={points} onChange={(e) => setPoints(Number(e.target.value) || 0)} /></div>
      <div className="flex items-center justify-between rounded-md border p-3">
        <Label className="text-xs">توزيع النقاط على المؤشرات بالتساوي</Label>
        <Switch checked={splitPoints} onCheckedChange={setSplitPoints} />
      </div>
    </div>
    <p className="mt-2 text-xs text-muted-foreground">عدد المؤشرات: {filled} — نصيب كل مؤشر: {perIndicator} نقطة</p>
    <div className="mt-3 flex gap-2"><Button onClick={save}>💾 حفظ الناتج ومؤشراته</Button>{outcomeId && <Button variant="outline" onClick={reset}>إدخال جديد</Button>}</div>
  </section>;
}

/** شجرة المحتوى المحفوظ */
function ContentTree({ data }: { data: TanafasData }) {
  const subjects = [...data.subjects].sort((a, b) => a.order_index - b.order_index);
  return <section className="rounded-lg border bg-card p-4">
    <h3 className="mb-3 font-bold">🗂 شجرة المحتوى المحفوظ</h3>
    {!subjects.length ? <Empty title="لا يوجد محتوى بعد" subtitle="ابدأ بإضافة المادة / المجال." /> : <div className="space-y-4">
      {subjects.map((s) => <div key={s.id} className="rounded-lg border p-3">
        <p className="font-bold">📚 {s.icon} {s.name}</p>
        <div className="mt-2 space-y-2 pr-4">
          {data.subdomains.filter((d) => d.subject_id === s.id).sort((a, b) => a.order_index - b.order_index).map((d) => <div key={d.id}>
            <p className="text-sm font-semibold">📂 {d.name}</p>
            <div className="mt-1 space-y-1 pr-5">
              {data.outcomes.filter((o) => o.subdomain_id === d.id).sort((a, b) => a.order_index - b.order_index).map((o) => <div key={o.id} className="text-sm">
                <p>🎯 {o.title}</p>
                <div className="flex flex-wrap gap-2 pr-5 pt-1">
                  {data.indicators.filter((i) => i.outcome_id === o.id).sort((a, b) => a.order_index - b.order_index).map((i) => <Badge key={i.id} variant="outline">🔢 {i.title} · ⭐ {i.points} نقطة</Badge>)}
                </div>
              </div>)}
              {!data.outcomes.some((o) => o.subdomain_id === d.id) && <p className="text-xs text-muted-foreground">لا توجد نواتج تعلم بعد.</p>}
            </div>
          </div>)}
          {!data.subdomains.some((d) => d.subject_id === s.id) && <p className="text-xs text-muted-foreground">لا توجد مجالات فرعية بعد.</p>}
        </div>
      </div>)}
    </div>}
  </section>;
}


function Section({ title, headers, rows, onAdd }: { title: string; headers: string[]; rows: React.ReactNode[][]; onAdd: () => void }) {
  return <section className="rounded-lg border bg-card p-4">
    <div className="mb-3 flex items-center justify-between"><h3 className="font-bold">{title}</h3><Button size="sm" onClick={onAdd}><Plus className="size-4" /> إضافة</Button></div>
    <DataTable headers={headers} rows={rows} />
  </section>;
}

function RowActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  return <div className="flex gap-1"><Button size="sm" variant="outline" onClick={onEdit}>تعديل</Button><Button size="sm" variant="ghost" onClick={onDelete}><Trash2 className="size-4 text-destructive" /></Button></div>;
}

function EditDialog({ data, state, close, onSaved }: { data: TanafasData; state: NonNullable<EditState>; close: () => void; onSaved: () => void }) {
  const [values, setValues] = useState(state.values);
  const set = (key: string, value: string | number | boolean | null) => setValues((prev) => ({ ...prev, [key]: value }));
  const has = (key: string) => key in values;

  async function save() {
    const payload: Record<string, unknown> = { ...values };
    if (typeof payload["description"] === "string" && !payload["description"]) payload["description"] = null;
    if (!String(payload["name"] ?? payload["title"] ?? "").trim()) { toast.error("الاسم مطلوب"); return; }
    const result = await runAction({ key: `tanafas-save:${state.table}:${state.id ?? "new"}`, success: state.id ? "تم تحديث البيانات" : "تمت الإضافة بنجاح" }, () => saveCatalogRow(state.table, payload, state.id));
    if (result.ok) onSaved();
  }

  return <Dialog open onOpenChange={close}><DialogContent dir="rtl" className="max-h-[85vh] overflow-y-auto">
    <DialogHeader><DialogTitle>{state.id ? "تعديل" : "إضافة"}</DialogTitle></DialogHeader>
    <div className="space-y-3">
      {has("name") && <div><Label>الاسم</Label><Input value={String(values["name"] ?? "")} onChange={(e) => set("name", e.target.value)} /></div>}
      {has("title") && <div><Label>العنوان</Label><Input value={String(values["title"] ?? "")} onChange={(e) => set("title", e.target.value)} /></div>}
      {has("icon") && <div><Label>الأيقونة</Label><Input value={String(values["icon"] ?? "")} onChange={(e) => set("icon", e.target.value)} /></div>}
      {has("description") && <div><Label>الوصف</Label><Textarea value={String(values["description"] ?? "")} onChange={(e) => set("description", e.target.value)} /></div>}
      {has("stage_id") && <div><Label>المرحلة</Label><Select value={String(values["stage_id"] ?? "")} onValueChange={(v) => set("stage_id", v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{data.stages.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select></div>}
      {has("grade_id") && <div><Label>الصف</Label><Select value={String(values["grade_id"] ?? "")} onValueChange={(v) => set("grade_id", v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{data.grades.map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}</SelectContent></Select></div>}
      {has("subject_id") && <div><Label>المادة</Label><Select value={String(values["subject_id"] ?? "none")} onValueChange={(v) => set("subject_id", v === "none" ? null : v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">بدون</SelectItem>{data.subjects.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select></div>}
      {has("outcome_id") && <div><Label>ناتج التعلم</Label><Select value={String(values["outcome_id"] ?? "")} onValueChange={(v) => set("outcome_id", v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{data.outcomes.map((o) => <SelectItem key={o.id} value={o.id}>{o.title}</SelectItem>)}</SelectContent></Select></div>}
      {has("condition_type") && <div><Label>شرط الشارة</Label><Select value={String(values["condition_type"] ?? "points")} onValueChange={(v) => set("condition_type", v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Object.entries(conditionLabels).map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent></Select></div>}
      {has("threshold") && <div><Label>الحد المطلوب</Label><Input type="number" value={Number(values["threshold"] ?? 0)} onChange={(e) => set("threshold", Number(e.target.value))} /></div>}
      {has("points") && <div><Label>عدد النقاط</Label><Input type="number" value={Number(values["points"] ?? 10)} onChange={(e) => set("points", Number(e.target.value))} /></div>}
      {has("order_index") && <div><Label>الترتيب</Label><Input type="number" value={Number(values["order_index"] ?? 0)} onChange={(e) => set("order_index", Number(e.target.value))} /></div>}
      {has("is_active") && <div className="flex items-center justify-between rounded-md border p-3"><Label>مفعّل</Label><Switch checked={Boolean(values["is_active"])} onCheckedChange={(v) => set("is_active", v)} /></div>}
    </div>
    <div className="flex gap-2"><Button onClick={save}>حفظ</Button><Button variant="outline" onClick={close}>إلغاء</Button></div>
  </DialogContent></Dialog>;
}

function SettingsPanel({ data, userId, onSaved }: { data: TanafasData; userId: string | undefined; onSaved: () => void }) {
  const [levels, setLevels] = useState<TanafasLevel[]>(data.settings.levels);
  const [quotes, setQuotes] = useState(data.settings.quotes.join("\n"));

  async function save() {
    const result = await runAction({ key: "tanafas-settings", success: "تم حفظ إعدادات تنافس" }, () => saveTanafasSettings({ id: data.settings.id, levels, quotes: quotes.split("\n").map((q) => q.trim()).filter(Boolean), userId }));
    if (result.ok) onSaved();
  }

  return <section className="rounded-lg border bg-card p-4">
    <h3 className="mb-3 flex items-center gap-2 font-bold"><Settings2 className="size-4" /> المستويات والعبارات التحفيزية</h3>
    <div className="space-y-2">{levels.map((level, i) => <div key={i} className="grid gap-2 sm:grid-cols-[80px_1fr_140px]">
      <Input value={level.icon} onChange={(e) => setLevels(levels.map((l, j) => j === i ? { ...l, icon: e.target.value } : l))} />
      <Input value={level.name} onChange={(e) => setLevels(levels.map((l, j) => j === i ? { ...l, name: e.target.value } : l))} />
      <Input type="number" value={level.min} onChange={(e) => setLevels(levels.map((l, j) => j === i ? { ...l, min: Number(e.target.value) } : l))} />
    </div>)}</div>
    <Button size="sm" variant="outline" className="mt-2" onClick={() => setLevels([...levels, { name: "مستوى جديد", min: 0, icon: "🔹" }])}><Plus className="size-4" /> مستوى</Button>
    <div className="mt-4"><Label>العبارات التحفيزية (عبارة في كل سطر)</Label><Textarea rows={5} value={quotes} onChange={(e) => setQuotes(e.target.value)} /></div>
    <Button className="mt-3" onClick={save}>حفظ الإعدادات</Button>
  </section>;
}
