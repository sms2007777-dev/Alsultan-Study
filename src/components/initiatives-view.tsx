import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Minus, Pencil, Plus, Printer, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Module } from "@/components/shared-ui";

const db = supabase as any;
const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const DOMAINS: Record<string, string> = { positive: "السلوك الإيجابي", discipline: "الانضباط", tanafas: "تنافس" };

type Initiative = { id: string; title: string; description: string | null; domain: string; class_id: string | null; class_ids?: string[] | null; stage_ids?: string[] | null; base_start: string; base_end: string; eval_start: string; eval_end: string | null; target_percent: number | null; created_at: string; updated_at?: string; created_by: string };
type Metric = { key: string; label: string; better: "up" | "down" };
const METRICS: Metric[] = [
  { key: "absence", label: "الغياب", better: "down" },
  { key: "late", label: "التأخر", better: "down" },
  { key: "violations", label: "المخالفات", better: "down" },
  { key: "positive", label: "السلوك الإيجابي", better: "up" },
  { key: "badges", label: "الشارات", better: "up" },
  { key: "tanafas", label: "نقاط تنافس", better: "up" },
];

const DAY_NAMES = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس"];
function dayList(from: string, to: string, holidays: Set<string>) {
  const out: string[] = []; const d = new Date(`${from}T12:00:00`); const end = new Date(`${to}T12:00:00`);
  while (d <= end && out.length < 400) { const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; if (d.getDay() <= 4 && !holidays.has(k)) out.push(k); d.setDate(d.getDate() + 1); }
  return out;
}
async function dailySeries(from: string, to: string, studentIds: string[] | null, holidays: Set<string>) {
  const scope = (q: any) => (studentIds ? q.in("student_id", studentIds.length ? studentIds : ["00000000-0000-0000-0000-000000000000"]) : q);
  const [a, p] = await Promise.all([
    scope(db.from("attendance").select("attendance_date").eq("status", "absent").eq("is_cancelled", false).gte("attendance_date", from).lte("attendance_date", to)).limit(10000),
    scope(db.from("positive_behaviors").select("occurred_on").eq("is_cancelled", false).gte("occurred_on", from).lte("occurred_on", to)).limit(10000),
  ]);
  const ca: Record<string, number> = {}, cp: Record<string, number> = {};
  (a.data ?? []).forEach((r: any) => { ca[r.attendance_date] = (ca[r.attendance_date] ?? 0) + 1; });
  (p.data ?? []).forEach((r: any) => { cp[r.occurred_on] = (cp[r.occurred_on] ?? 0) + 1; });
  return dayList(from, to, holidays).map((d) => ({ date: d, wd: new Date(`${d}T12:00:00`).getDay(), absence: ca[d] ?? 0, positive: cp[d] ?? 0 }));
}
function weekdayAvg(days: { wd: number; absence: number; positive: number }[], key: "absence" | "positive") {
  return DAY_NAMES.map((_, i) => { const ds = days.filter((d) => d.wd === i); return ds.length ? ds.reduce((s, d) => s + d[key], 0) / ds.length : 0; });
}

function schoolDays(from: string, to: string, holidays: Set<string>) {
  let n = 0; const d = new Date(`${from}T12:00:00`); const end = new Date(`${to}T12:00:00`);
  while (d <= end) { const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; if (d.getDay() <= 4 && !holidays.has(k)) n++; d.setDate(d.getDate() + 1); }
  return Math.max(n, 1);
}

async function periodCounts(from: string, to: string, studentIds: string[] | null, holidays: string[]) {
  const scope = (q: any) => (studentIds ? q.in("student_id", studentIds.length ? studentIds : ["00000000-0000-0000-0000-000000000000"]) : q);
  const noHol = (q: any, col: string) => (holidays.length ? q.not(col, "in", `(${holidays.join(",")})`) : q);
  const ts = (d: string, end = false) => `${d}T${end ? "23:59:59" : "00:00:00"}+03:00`;
  const [a, l, v, p, b, t] = await Promise.all([
    noHol(scope(db.from("attendance").select("id", { count: "exact", head: true }).eq("status", "absent").eq("is_cancelled", false).gte("attendance_date", from).lte("attendance_date", to)), "attendance_date"),
    noHol(scope(db.from("lateness").select("id", { count: "exact", head: true }).eq("is_cancelled", false).gte("late_date", from).lte("late_date", to)), "late_date"),
    scope(db.from("behavior_violations").select("id", { count: "exact", head: true }).eq("is_cancelled", false).gte("occurred_at", ts(from)).lte("occurred_at", ts(to, true))),
    scope(db.from("positive_behaviors").select("points").eq("is_cancelled", false).gte("occurred_on", from).lte("occurred_on", to)),
    scope(db.from("student_badges").select("id", { count: "exact", head: true }).neq("status", "revoked").gte("awarded_at", ts(from)).lte("awarded_at", ts(to, true))),
    scope(db.from("tanafas_achievements").select("points").gte("achieved_at", ts(from)).lte("achieved_at", ts(to, true))),
  ]);
  const sum = (r: any) => (r.data ?? []).reduce((s: number, x: any) => s + (x.points ?? 0), 0);
  return { absence: a.count ?? 0, late: l.count ?? 0, violations: v.count ?? 0, positive: (p.data ?? []).length, positivePoints: sum(p), badges: b.count ?? 0, tanafas: sum(t) } as Record<string, number>;
}

async function computeResults(ini: Initiative) {
  const evalEnd = ini.eval_end ?? localToday();
  let ids: string[] | null = null;
  const classIds = ini.class_ids?.length ? ini.class_ids : ini.class_id ? [ini.class_id] : [];
  const stageIds = ini.stage_ids ?? [];
  if (classIds.length) { const { data } = await db.from("students").select("id").in("class_id", classIds); ids = (data ?? []).map((s: any) => s.id); }
  else if (stageIds.length) {
    const { data: cls } = await db.from("classes").select("id,grades!inner(stage_id)").in("grades.stage_id", stageIds);
    const cids = (cls ?? []).map((c: any) => c.id);
    if (cids.length) { const { data } = await db.from("students").select("id").in("class_id", cids); ids = (data ?? []).map((s: any) => s.id); }
    else ids = [];
  }
  const minD = ini.base_start < ini.eval_start ? ini.base_start : ini.eval_start;
  const { data: hol } = await db.from("school_holidays").select("holiday_date").gte("holiday_date", minD).lte("holiday_date", evalEnd);
  const holidays: string[] = (hol ?? []).map((h: any) => h.holiday_date);
  const hs = new Set(holidays);
  const [before, after, daysBefore, daysAfter] = await Promise.all([periodCounts(ini.base_start, ini.base_end, ids, holidays), periodCounts(ini.eval_start, evalEnd, ids, holidays), dailySeries(ini.base_start, ini.base_end, ids, hs), dailySeries(ini.eval_start, evalEnd, ids, hs)]);
  const dBefore = schoolDays(ini.base_start, ini.base_end, hs), dAfter = schoolDays(ini.eval_start, evalEnd, hs);
  const rows = METRICS.map((m) => {
    const b = before[m.key] ?? 0, a = after[m.key] ?? 0;
    const rb = b / dBefore, ra = a / dAfter; // متوسط يومي لعدالة المقارنة بين فترتين مختلفتي الطول
    const noBase = rb === 0;
    const change = noBase ? 0 : ((ra - rb) / rb) * 100;
    const improved = m.better === "down" ? change < 0 : change > 0;
    return { ...m, before: b, after: a, rb, ra, change, noBase, improved: noBase ? (m.better === "up" ? ra > 0 : ra === 0) : improved, flat: noBase ? ra === 0 : Math.abs(change) < 0.5 };
  });
  return { rows, dBefore, dAfter, evalEnd, daysBefore, daysAfter };
}

const emptyForm = { title: "", description: "", domain: "positive", scope_mode: "all", class_ids: [] as string[], stage_ids: [] as string[], base_start: "", base_end: "", eval_start: "", eval_end: "", ongoing: true, target_percent: "" };

export function InitiativesView({ userId, schoolId }: { userId?: string; schoolId?: string }) {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["initiatives"], queryFn: async () => { const { data, error } = await db.from("initiatives").select("*").order("eval_start", { ascending: false }); if (error) throw error; return data as Initiative[]; } });
  const classes = useQuery({ queryKey: ["initiative-classes"], queryFn: async () => { const { data } = await db.from("classes").select("id,name,grades(name,level_number)"); return (data ?? []).sort((a: any, b: any) => (a.grades?.level_number ?? 0) - (b.grades?.level_number ?? 0) || a.name.localeCompare(b.name, "ar")); } });
  const stages = useQuery({ queryKey: ["initiative-stages"], queryFn: async () => { const { data } = await db.from("school_stages").select("id,name").order("order_index"); return data ?? []; } });
  const [selected, setSelected] = useState<string | null>(null);
  const [form, setForm] = useState<typeof emptyForm | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const current = useMemo(() => (list.data ?? []).find((i) => i.id === (selected ?? list.data?.[0]?.id)) ?? null, [list.data, selected]);
  const results = useQuery({ queryKey: ["initiative-results", current?.id, current?.updated_at ?? current?.created_at, current?.base_start, current?.base_end, current?.eval_start, current?.eval_end, (current?.class_ids ?? []).join(), (current?.stage_ids ?? []).join()], enabled: !!current, queryFn: () => computeResults(current!) });
  const scopeName = (i: Initiative) => {
    const cids = i.class_ids?.length ? i.class_ids : i.class_id ? [i.class_id] : [];
    if (cids.length) return cids.map((id) => { const c = (classes.data ?? []).find((x: any) => x.id === id); return c ? `${c.grades?.name ?? ""} / ${c.name}` : "—"; }).join("، ");
    if (i.stage_ids?.length) return `المراحل: ${i.stage_ids.map((id) => (stages.data ?? []).find((s: any) => s.id === id)?.name ?? "—").join("، ")}`;
    return "جميع الفصول";
  };

  async function save(): Promise<void> {
    if (!form || !userId || !schoolId) return undefined;
    if (!form.title.trim() || !form.base_start || !form.base_end || !form.eval_start) { toast.error("أكمل الاسم وتواريخ الفترتين"); return; }
    if (form.base_end < form.base_start || (!form.ongoing && form.eval_end && form.eval_end < form.eval_start)) { toast.error("تاريخ النهاية قبل البداية"); return; }
    if (form.scope_mode === "classes" && !form.class_ids.length) { toast.error("اختر فصلًا واحدًا على الأقل"); return; }
    if (form.scope_mode === "stages" && !form.stage_ids.length) { toast.error("اختر مرحلة واحدة على الأقل"); return; }
    const row = { title: form.title.trim(), description: form.description || null, domain: form.domain, class_id: null, class_ids: form.scope_mode === "classes" ? form.class_ids : null, stage_ids: form.scope_mode === "stages" ? form.stage_ids : null, base_start: form.base_start, base_end: form.base_end, eval_start: form.eval_start, eval_end: form.ongoing ? null : form.eval_end || null, target_percent: form.target_percent ? Number(form.target_percent) : null };
    const res = editId ? await db.from("initiatives").update(row).eq("id", editId).select().single() : await db.from("initiatives").insert({ ...row, school_id: schoolId, created_by: userId }).select().single();
    if (res.error) { toast.error("تعذر حفظ المبادرة"); return; }
    toast.success("حُفظت المبادرة"); setForm(null); setEditId(null); setSelected(res.data.id);
    qc.invalidateQueries({ queryKey: ["initiatives"] }); qc.invalidateQueries({ queryKey: ["initiative-results"] });
  }
  async function remove(i: Initiative): Promise<void> {
    if (!confirm(`حذف المبادرة «${i.title}»؟`)) return;
    const { error } = await db.from("initiatives").delete().eq("id", i.id);
    if (error) { toast.error("تعذر الحذف"); return; }
    toast.success("حُذفت المبادرة"); setSelected(null); qc.invalidateQueries({ queryKey: ["initiatives"] });
  }
  function startEdit(i: Initiative) {
    setEditId(i.id);
    setForm({ title: i.title, description: i.description ?? "", domain: i.domain, scope_mode: i.class_ids?.length ? "classes" : i.stage_ids?.length ? "stages" : i.class_id ? "classes" : "all", class_ids: i.class_ids ?? (i.class_id ? [i.class_id] : []), stage_ids: i.stage_ids ?? [], base_start: i.base_start, base_end: i.base_end, eval_start: i.eval_start, eval_end: i.eval_end ?? "", ongoing: !i.eval_end, target_percent: i.target_percent?.toString() ?? "" });
  }

  const focusKeys = current?.domain === "discipline" ? ["absence", "late", "violations"] : current?.domain === "tanafas" ? ["tanafas"] : ["positive", "badges"];
  const goal = (() => {
    if (!current?.target_percent || !results.data) return null;
    const main = results.data.rows.find((r) => r.key === focusKeys[0])!;
    if (main.noBase) return { main, achieved: 0, pct: 0, invalid: true, met: false };
    const achieved = main.better === "down" ? -main.change : main.change;
    const pct = Math.max(0, Math.min(100, (achieved / current.target_percent) * 100));
    return { main, achieved, pct, invalid: false, met: achieved >= current.target_percent };
  })();

  function print() {
    if (!current || !results.data) return;
    const r = results.data;
    const rows = r.rows.map((x) => `<tr><td>${x.label}</td><td>${x.before}</td><td>${x.after}</td><td>${x.rb.toFixed(2)}</td><td>${x.ra.toFixed(2)}</td><td style="color:${x.flat ? "#555" : x.improved ? "#15803d" : "#b91c1c"}">${x.noBase ? "لا يوجد أساس" : `${x.change > 0 ? "+" : ""}${x.change.toFixed(1)}%`}</td><td>${x.flat ? "ثابت" : x.improved ? "تحسن" : "تراجع"}</td></tr>`).join("");
    const bars = r.rows.map((x) => { const mx = Math.max(x.rb, x.ra, 0.0001); return `<div class="bar"><b>${x.label}</b><div><span style="width:${(x.rb / mx) * 100}%;background:#94a3b8"></span></div><div><span style="width:${(x.ra / mx) * 100}%;background:#0f766e"></span></div></div>`; }).join("");
    const wa = (k: "absence" | "positive") => [weekdayAvg(r.daysBefore, k), weekdayAvg(r.daysAfter, k)] as const;
    const [ab, aa] = wa("absence"), [pb, pa] = wa("positive");
    const wdTable = `<h3 style="font-size:14px;margin-top:20px">مقارنة أيام الأسبوع (متوسط يومي)</h3><table><tr><th>اليوم</th><th>الغياب قبل</th><th>الغياب بعد</th><th>السلوك الإيجابي قبل</th><th>السلوك الإيجابي بعد</th></tr>${DAY_NAMES.map((n, i) => `<tr><td>${n}</td><td>${(ab[i] ?? 0).toFixed(1)}</td><td>${(aa[i] ?? 0).toFixed(1)}</td><td>${(pb[i] ?? 0).toFixed(1)}</td><td>${(pa[i] ?? 0).toFixed(1)}</td></tr>`).join("")}</table>`;
    const dayRows = (ds: typeof r.daysBefore) => ds.map((d) => `<tr><td>${DAY_NAMES[d.wd]}</td><td>${d.date}</td><td>${d.absence}</td><td>${d.positive}</td></tr>`).join("");
    const daysHtml = `<h3 style="font-size:14px;margin-top:20px">الأيام — فترة الأساس</h3><table><tr><th>اليوم</th><th>التاريخ</th><th>الغياب</th><th>السلوك الإيجابي</th></tr>${dayRows(r.daysBefore)}</table><h3 style="font-size:14px;margin-top:20px">الأيام — فترة التقييم</h3><table><tr><th>اليوم</th><th>التاريخ</th><th>الغياب</th><th>السلوك الإيجابي</th></tr>${dayRows(r.daysAfter)}</table>`;
    const old = document.getElementById("ini-print-frame"); old?.remove();
    const frame = document.createElement("iframe"); frame.id = "ini-print-frame";
    frame.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0"; document.body.appendChild(frame);
    const w = frame.contentWindow; if (!w) return;
    w.document.open();
    w.document.write(`<html dir="rtl"><head><title>${current.title}</title><style>body{font-family:Tahoma,Arial;padding:24px;color:#111}h1{font-size:20px;margin:0}table{width:100%;border-collapse:collapse;margin-top:14px;font-size:12px}td,th{border:1px solid #999;padding:6px;text-align:center}th{background:#e2e8f0}.meta{font-size:12px;margin:8px 0;line-height:1.8}.bar{display:grid;grid-template-columns:110px 1fr 1fr;gap:8px;align-items:center;font-size:12px;margin:6px 0}.bar div{background:#f1f5f9;height:14px}.bar span{display:block;height:14px}@page{size:A4;margin:12mm}</style></head><body><h1>تقرير أثر مبادرة: ${current.title}</h1><div class="meta">المجال: ${DOMAINS[current.domain]} — النطاق: ${scopeName(current)}<br/>فترة الأساس: ${current.base_start} إلى ${current.base_end} (${r.dBefore} يوم دراسي) — فترة التقييم: ${current.eval_start} إلى ${r.evalEnd} (${r.dAfter} يوم دراسي)${current.description ? `<br/>${current.description}` : ""}${goal ? `<br/>الهدف: ${current.target_percent}% — ${goal.invalid ? "لا يمكن الحساب لعدم وجود بيانات في فترة الأساس" : `المتحقق: ${goal.achieved.toFixed(1)}% ${goal.met ? "(تحقق الهدف)" : "(لم يتحقق بعد)"}`}` : ""}</div><table><tr><th>المؤشر</th><th>قبل</th><th>بعد</th><th>متوسط يومي قبل</th><th>متوسط يومي بعد</th><th>التغير</th><th>الحالة</th></tr>${rows}</table><h3 style="font-size:14px;margin-top:20px">المقارنة البيانية (رمادي: قبل — أخضر: بعد)</h3>${bars}<p style="font-size:11px;color:#555;margin-top:16px">المقارنة على أساس المتوسط اليومي لأيام الدوام (الأحد–الخميس) مع استبعاد الإجازات والسجلات الملغاة.</p></body></html>`.replace("</table><h3 style=\"font-size:14px;margin-top:20px\">المقارنة البيانية", "</table>" + wdTable + "<h3 style=\"font-size:14px;margin-top:20px\">المقارنة البيانية").replace("</body>", daysHtml + "</body>"));
    w.document.close();
    setTimeout(() => { w.focus(); w.print(); }, 400);
  }

  const set = (k: string, v: any) => setForm((f) => (f ? { ...f, [k]: v } : f));
  return (
    <Module title="المبادرات" subtitle="قِس أثر مبادراتك بمقارنة الأرقام قبل التنفيذ وبعده تلقائيًا من الإدخالات اليومية" actions={<Button onClick={() => { setEditId(null); setForm({ ...emptyForm, eval_start: localToday() }); }}><Plus className="size-4" /> مبادرة جديدة</Button>}>
      {form && (
        <div className="mb-6 grid gap-3 rounded-xl border bg-card p-4 md:grid-cols-2">
          <div className="md:col-span-2"><Label>اسم المبادرة</Label><Input value={form.title} onChange={(e) => set("title", e.target.value)} /></div>
          <div className="md:col-span-2"><Label>الوصف</Label><Textarea value={form.description} onChange={(e) => set("description", e.target.value)} /></div>
          <div><Label>المجال</Label><Select value={form.domain} onValueChange={(v) => set("domain", v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Object.entries(DOMAINS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>
          <div><Label>نطاق التنفيذ</Label><Select value={form.scope_mode} onValueChange={(v) => set("scope_mode", v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">جميع الفصول</SelectItem><SelectItem value="classes">فصول محددة</SelectItem><SelectItem value="stages">مراحل محددة</SelectItem></SelectContent></Select></div>
          {form.scope_mode === "classes" && (
            <div className="md:col-span-2"><Label>اختر الفصول</Label><div className="flex flex-wrap gap-2">{(classes.data ?? []).map((c: any) => { const on = form.class_ids.includes(c.id); return <button key={c.id} type="button" onClick={() => set("class_ids", on ? form.class_ids.filter((x) => x !== c.id) : [...form.class_ids, c.id])} className={`rounded-full border px-3 py-1 text-sm transition ${on ? "border-primary bg-primary/10 font-bold" : "bg-card hover:bg-muted"}`}>{c.grades?.name} / {c.name}</button>; })}</div></div>
          )}
          {form.scope_mode === "stages" && (
            <div className="md:col-span-2"><Label>اختر المراحل</Label><div className="flex flex-wrap gap-2">{(stages.data ?? []).map((s: any) => { const on = form.stage_ids.includes(s.id); return <button key={s.id} type="button" onClick={() => set("stage_ids", on ? form.stage_ids.filter((x) => x !== s.id) : [...form.stage_ids, s.id])} className={`rounded-full border px-3 py-1 text-sm transition ${on ? "border-primary bg-primary/10 font-bold" : "bg-card hover:bg-muted"}`}>{s.name}</button>; })}</div></div>
          )}
          <div><Label>بداية فترة الأساس (قبل)</Label><Input type="date" value={form.base_start} onChange={(e) => set("base_start", e.target.value)} /></div>
          <div><Label>نهاية فترة الأساس</Label><Input type="date" value={form.base_end} onChange={(e) => set("base_end", e.target.value)} /></div>
          <div><Label>بداية التنفيذ (بعد)</Label><Input type="date" value={form.eval_start} onChange={(e) => set("eval_start", e.target.value)} /></div>
          <div><Label>نهاية التقييم</Label><div className="flex items-center gap-2"><Input type="date" disabled={form.ongoing} value={form.eval_end} onChange={(e) => set("eval_end", e.target.value)} /><label className="flex shrink-0 items-center gap-1 text-sm"><input type="checkbox" checked={form.ongoing} onChange={(e) => set("ongoing", e.target.checked)} /> حتى اليوم</label></div></div>
          <div><Label>الهدف (نسبة تحسن %) — اختياري</Label><Input type="number" min={1} max={100} value={form.target_percent} onChange={(e) => set("target_percent", e.target.value)} /></div>
          <div className="flex items-end gap-2"><Button onClick={save}>حفظ</Button><Button variant="outline" onClick={() => { setForm(null); setEditId(null); }}>إلغاء</Button></div>
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="space-y-2">
          {(list.data ?? []).length === 0 && <p className="rounded-xl border p-4 text-sm text-muted-foreground">لا توجد مبادرات بعد.</p>}
          {(list.data ?? []).map((i) => (
            <button key={i.id} onClick={() => { setSelected(i.id); setForm(null); setEditId(null); }} className={`w-full rounded-xl border p-3 text-right transition ${current?.id === i.id ? "border-primary bg-primary/5" : "bg-card hover:bg-muted"}`}>
              <div className="font-bold">{i.title}</div>
              <div className="text-xs text-muted-foreground">{DOMAINS[i.domain]} — {scopeName(i)}</div>
              <div className="text-xs text-muted-foreground">{i.eval_start} ← {i.eval_end ?? "حتى اليوم"}</div>
            </button>
          ))}
        </div>
        {current && (
          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-4">
              <div><h3 className="text-lg font-black">{current.title}</h3><p className="text-xs text-muted-foreground">الأساس: {current.base_start} – {current.base_end} ({results.data?.dBefore ?? "…"} يوم) • التقييم: {current.eval_start} – {current.eval_end ?? "اليوم"} ({results.data?.dAfter ?? "…"} يوم)</p></div>
              <div className="flex gap-2"><Button size="sm" variant="outline" onClick={print} disabled={!results.data}><Printer className="size-4" /> طباعة / PDF</Button>{(current.created_by === userId) && <><Button size="sm" variant="outline" onClick={() => startEdit(current)}><Pencil className="size-4" /></Button><Button size="sm" variant="outline" onClick={() => remove(current)}><Trash2 className="size-4" /></Button></>}</div>
            </div>
            {results.isLoading && <p className="text-sm text-muted-foreground">جارٍ حساب الأثر...</p>}
            {results.data && (<>
              {goal && (
                <div className="rounded-xl border bg-card p-4"><div className="mb-2 flex justify-between text-sm"><span>الهدف: تحسن {goal.main.label} بنسبة {current.target_percent}%</span><b>{goal.invalid ? "لا يمكن الحساب" : `${goal.achieved.toFixed(1)}% ${goal.met ? "✓ تحقق" : ""}`}</b></div>{goal.invalid && <p className="mb-2 text-xs text-muted-foreground">لا توجد سجلات {goal.main.label} في فترة الأساس، اختر فترة أساس تحتوي بيانات.</p>}<div className="h-3 rounded-full bg-muted"><div className="h-3 rounded-full bg-primary" style={{ width: `${goal.pct}%` }} /></div></div>
              )}
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {results.data.rows.map((x) => (
                  <div key={x.key} className={`rounded-xl border bg-card p-4 ${focusKeys.includes(x.key) ? "ring-1 ring-primary/40" : ""}`}>
                    <div className="flex items-center justify-between"><span className="font-bold">{x.label}</span>
                      <span className={`flex items-center gap-1 text-sm font-bold ${x.flat ? "text-muted-foreground" : x.improved ? "text-primary" : "text-destructive"}`}>{x.flat ? <Minus className="size-4" /> : x.change > 0 ? <ArrowUp className="size-4" /> : <ArrowDown className="size-4" />}{x.noBase ? "لا يوجد أساس" : `${Math.abs(x.change).toFixed(1)}%`}</span></div>
                    <div className="mt-2 flex justify-between text-sm"><span className="text-muted-foreground">قبل: <b className="text-foreground">{x.before}</b></span><span className="text-muted-foreground">بعد: <b className="text-foreground">{x.after}</b></span></div>
                    <div className="mt-3 space-y-1">{[["قبل", x.rb, "bg-muted-foreground/40"], ["بعد", x.ra, "bg-primary"]].map(([l, v, c]) => { const mx = Math.max(x.rb, x.ra, 0.0001); return <div key={l as string} className="flex items-center gap-2 text-xs"><span className="w-7">{l}</span><div className="h-2.5 flex-1 rounded bg-muted"><div className={`h-2.5 rounded ${c}`} style={{ width: `${((v as number) / mx) * 100}%` }} /></div><span className="w-10 text-left">{(v as number).toFixed(2)}</span></div>; })}</div>
                  </div>
                ))}
              </div>
              <DailyCompare before={results.data.daysBefore} after={results.data.daysAfter} />
              <p className="text-xs text-muted-foreground">النسب محسوبة على المتوسط اليومي لأيام الدوام (الأحد–الخميس) مع استبعاد الإجازات والسجلات الملغاة، لتكون المقارنة عادلة بين فترتين مختلفتي الطول.</p>
            </>)}
          </div>
        )}
      </div>
    </Module>
  );
}

type Day = { date: string; wd: number; absence: number; positive: number };
function DailyCompare({ before, after }: { before: Day[]; after: Day[] }) {
  const [k, setK] = useState<"absence" | "positive">("absence");
  const wb = weekdayAvg(before, k), wa = weekdayAvg(after, k);
  const mx = Math.max(...wb, ...wa, 0.0001);
  const all = [...before.map((d) => ({ ...d, p: "قبل" })), ...after.map((d) => ({ ...d, p: "بعد" }))];
  const dmx = Math.max(...all.map((d) => d[k]), 1);
  return (
    <div className="space-y-4 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="font-black">المقارنة بين الأيام</h4>
        <div className="flex gap-1">{([["absence", "الغياب"], ["positive", "السلوك الإيجابي"]] as const).map(([v, l]) => <Button key={v} size="sm" variant={k === v ? "default" : "outline"} onClick={() => setK(v)}>{l}</Button>)}</div></div>
      <div><p className="mb-2 text-sm font-bold">متوسط كل يوم من أيام الأسبوع (قبل / بعد)</p>
        <div className="space-y-2">{DAY_NAMES.map((n, i) => <div key={n} className="grid grid-cols-[70px_1fr] items-center gap-2 text-xs"><span className="font-bold">{n}</span><div className="space-y-1">{[["قبل", wb[i], "bg-muted-foreground/40"], ["بعد", wa[i], "bg-primary"]].map(([l, v, c]) => <div key={l as string} className="flex items-center gap-2"><span className="w-7">{l}</span><div className="h-2.5 flex-1 rounded bg-muted"><div className={`h-2.5 rounded ${c}`} style={{ width: `${((v as number) / mx) * 100}%` }} /></div><span className="w-8 text-left">{(v as number).toFixed(1)}</span></div>)}</div></div>)}</div></div>
      <div><p className="mb-2 text-sm font-bold">يومًا بيوم</p>
        <div className="max-h-80 overflow-y-auto rounded-lg border"><table className="w-full text-xs"><thead className="sticky top-0 bg-muted"><tr><th className="p-2 text-right">الفترة</th><th className="p-2 text-right">اليوم</th><th className="p-2 text-right">التاريخ</th><th className="p-2">العدد</th></tr></thead>
          <tbody>{all.map((d) => <tr key={d.p + d.date} className="border-t"><td className="p-2">{d.p}</td><td className="p-2">{DAY_NAMES[d.wd]}</td><td className="p-2">{d.date}</td><td className="p-2"><div className="flex items-center gap-2"><div className="h-2 flex-1 rounded bg-muted"><div className={`h-2 rounded ${d.p === "بعد" ? "bg-primary" : "bg-muted-foreground/40"}`} style={{ width: `${(d[k] / dmx) * 100}%` }} /></div><b className="w-6 text-left">{d[k]}</b></div></td></tr>)}</tbody></table></div></div>
    </div>
  );
}
