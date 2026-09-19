import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, CalendarRange, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DataTable, Empty, Loading, formatDate } from "@/components/shared-ui";
import { notifySuccess } from "@/lib/action-feedback";
import {
  currentCalendarPosition, deleteTerm, deleteWeek, generateTermWeeks, getDisciplineStartWeek, getSchoolCalendar,
  saveDisciplineStartWeek, saveTerm, saveWeek,
  type SchoolTerm, type SchoolWeek,
} from "@/lib/school-calendar";

export function useSchoolCalendar() {
  return useQuery({ queryKey: ["school-calendar"], queryFn: getSchoolCalendar, staleTime: 60_000 });
}

/** شارة تظهر أعلى الإحصائيات والجداول: الفترة الحالية والأسبوع الحالي. */
export function CalendarNowBadge() {
  const calendar = useSchoolCalendar();
  const { term, week } = currentCalendarPosition(calendar.data?.terms ?? [], calendar.data?.weeks ?? []);
  if (!term && !week) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card px-4 py-2.5 text-sm shadow-sm">
      <CalendarDays className="size-4 text-primary" />
      {term && <Badge variant="secondary">{term.name}</Badge>}
      {week && <Badge>{week.label}</Badge>}
      {week && <span className="text-xs text-muted-foreground">{formatDate(week.starts_on)} — {formatDate(week.ends_on)}</span>}
      {!week && term && <span className="text-xs text-muted-foreground">{formatDate(term.starts_on)} — {formatDate(term.ends_on)}</span>}
    </div>
  );
}

export function weekLabelForDate(weeks: SchoolWeek[], date: string): string | null {
  return weeks.find((w) => w.starts_on <= date && w.ends_on >= date)?.label ?? null;
}

export function SchoolCalendarManager({ schoolId, canManage }: { schoolId: string; canManage: boolean }) {
  const qc = useQueryClient();
  const calendar = useSchoolCalendar();
  const terms = calendar.data?.terms ?? [];
  const weeks = calendar.data?.weeks ?? [];
  const [termName, setTermName] = useState("");
  const [termStart, setTermStart] = useState("");
  const [termEnd, setTermEnd] = useState("");
  const [weekNumber, setWeekNumber] = useState("");
  const [weekStart, setWeekStart] = useState("");
  const [weekEnd, setWeekEnd] = useState("");
  const [weekTerm, setWeekTerm] = useState<string>("none");
  const [busy, setBusy] = useState(false);
  const startWeek = useQuery({ queryKey: ["discipline-start-week", schoolId], queryFn: () => getDisciplineStartWeek(schoolId) });

  async function refresh() { await qc.invalidateQueries({ queryKey: ["school-calendar"] }); }

  async function changeStartWeek(value: string) {
    setBusy(true);
    try {
      await saveDisciplineStartWeek(schoolId, value === "none" ? null : Number(value));
      notifySuccess(value === "none" ? "تم إلغاء تحديد أسبوع البداية" : `يبدأ احتساب الانضباط من الأسبوع ${value}`);
      await qc.invalidateQueries({ queryKey: ["discipline-start-week", schoolId] });
      await qc.invalidateQueries({ queryKey: ["discipline-source"] });
    } catch { toast.error("تعذر حفظ أسبوع البداية — هذه الصلاحية للقيادة المدرسية فقط"); }
    finally { setBusy(false); }
  }

  async function addTerm() {
    if (!termName.trim() || !termStart || !termEnd) return;
    if (termEnd < termStart) { toast.error("تاريخ نهاية الفترة قبل بدايتها"); return; }
    setBusy(true);
    try {
      await saveTerm({ schoolId, name: termName.trim(), startsOn: termStart, endsOn: termEnd, orderIndex: terms.length + 1 });
      notifySuccess("تمت إضافة الفترة الدراسية");
      setTermName(""); setTermStart(""); setTermEnd("");
      await refresh();
    } catch { toast.error("تعذر حفظ الفترة — هذه الصلاحية للقيادة المدرسية فقط"); }
    finally { setBusy(false); }
  }

  async function addWeek() {
    const num = Number(weekNumber);
    if (!num || num < 1 || !weekStart || !weekEnd) { toast.error("أكمل رقم الأسبوع وتاريخيه"); return; }
    if (weekEnd < weekStart) { toast.error("تاريخ نهاية الأسبوع قبل بدايته"); return; }
    setBusy(true);
    try {
      await saveWeek({ schoolId, termId: weekTerm === "none" ? null : weekTerm, weekNumber: num, label: `الأسبوع ${num}`, startsOn: weekStart, endsOn: weekEnd });
      notifySuccess("تمت إضافة الأسبوع");
      setWeekNumber(""); setWeekStart(""); setWeekEnd("");
      await refresh();
    } catch { toast.error("تعذر حفظ الأسبوع"); }
    finally { setBusy(false); }
  }

  async function generate(term: SchoolTerm) {
    setBusy(true);
    try {
      const count = await generateTermWeeks({ schoolId, term, existingWeeks: weeks });
      notifySuccess(`تم توليد ${count} أسبوعًا للفترة «${term.name}»`);
      await refresh();
    } catch (error) { toast.error(error instanceof Error ? error.message : "تعذر توليد الأسابيع"); }
    finally { setBusy(false); }
  }

  async function removeTerm(term: SchoolTerm) {
    if (!window.confirm(`حذف الفترة «${term.name}» وأسابيعها؟`)) return;
    try { await deleteTerm(term.id); notifySuccess("تم حذف الفترة"); await refresh(); }
    catch { toast.error("تعذر الحذف"); }
  }

  async function removeWeek(week: SchoolWeek) {
    if (!window.confirm(`حذف «${week.label}»؟`)) return;
    try { await deleteWeek(week.id); notifySuccess("تم حذف الأسبوع"); await refresh(); }
    catch { toast.error("تعذر الحذف"); }
  }

  if (calendar.isLoading) return <Loading />;

  return (
    <div className="space-y-5 rounded-lg border p-5 lg:col-span-2">
      <div className="flex items-center gap-2">
        <CalendarRange className="size-5 text-primary" />
        <div>
          <h3 className="font-bold">تقويم المدرسة — الفترات والأسابيع</h3>
          <p className="text-xs text-muted-foreground">يظهر الأسبوع والفترة الحالية تلقائيًا في الإحصائيات والجداول.</p>
        </div>
      </div>

      <div className="grid gap-3 rounded-lg border bg-primary/5 p-4 sm:grid-cols-2">
        <div>
          <Label>بداية احتساب الانضباط المدرسي</Label>
          <Select value={startWeek.data ? String(startWeek.data) : "none"} onValueChange={changeStartWeek} disabled={!canManage || busy}>
            <SelectTrigger className="mt-1.5"><SelectValue placeholder="من بداية العام" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">من بداية العام (بدون تحديد)</SelectItem>
              {weeks.map((w) => <SelectItem key={w.id} value={String(w.week_number)}>{w.label} — {formatDate(w.starts_on)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <p className="self-end text-xs text-muted-foreground">
          عند اختيار أسبوع، يبدأ احتساب مؤشر الانضباط (الحضور والمخالفات) من تاريخ بداية ذلك الأسبوع، ويُهمل كل ما قبله في لوحة الانضباط وتقاريرها.
        </p>
      </div>

      {canManage && (
        <div className="grid gap-3 rounded-lg border bg-muted/30 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div><Label>اسم الفترة</Label><Input className="mt-1.5" placeholder="الفترة الأولى" value={termName} onChange={(e) => setTermName(e.target.value)} /></div>
          <div><Label>من تاريخ</Label><Input className="mt-1.5" type="date" value={termStart} onChange={(e) => setTermStart(e.target.value)} /></div>
          <div><Label>إلى تاريخ</Label><Input className="mt-1.5" type="date" value={termEnd} onChange={(e) => setTermEnd(e.target.value)} /></div>
          <div className="flex items-end"><Button className="w-full" onClick={addTerm} disabled={busy || !termName.trim() || !termStart || !termEnd}><Plus /> إضافة فترة</Button></div>
        </div>
      )}

      {terms.length ? (
        <DataTable
          headers={["الفترة", "من", "إلى", "الأسابيع", ...(canManage ? ["إجراءات"] : [])]}
          rows={terms.map((term) => [
            <span className="font-semibold">{term.name}</span>,
            formatDate(term.starts_on),
            formatDate(term.ends_on),
            <Badge variant="secondary">{weeks.filter((w) => w.term_id === term.id).length} أسبوع</Badge>,
            ...(canManage ? [
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={busy} onClick={() => generate(term)}><Sparkles /> توليد الأسابيع تلقائيًا</Button>
                <Button size="sm" variant="ghost" onClick={() => removeTerm(term)}><Trash2 className="text-destructive" /></Button>
              </div>,
            ] : []),
          ])}
        />
      ) : <Empty title="لا توجد فترات" subtitle="أضف الفترات الدراسية ثم ولّد أسابيعها تلقائيًا أو أدخلها يدويًا." />}

      {canManage && (
        <div className="grid gap-3 rounded-lg border bg-muted/30 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <div><Label>رقم الأسبوع</Label><Input className="mt-1.5" type="number" min={1} placeholder="1" value={weekNumber} onChange={(e) => setWeekNumber(e.target.value)} /></div>
          <div><Label>من تاريخ</Label><Input className="mt-1.5" type="date" value={weekStart} onChange={(e) => setWeekStart(e.target.value)} /></div>
          <div><Label>إلى تاريخ</Label><Input className="mt-1.5" type="date" value={weekEnd} onChange={(e) => setWeekEnd(e.target.value)} /></div>
          <div>
            <Label>الفترة (اختياري)</Label>
            <Select value={weekTerm} onValueChange={setWeekTerm}>
              <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">بدون فترة</SelectItem>
                {terms.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end"><Button className="w-full" variant="outline" onClick={addWeek} disabled={busy}><Plus /> إضافة أسبوع يدويًا</Button></div>
        </div>
      )}

      {weeks.length > 0 && (
        <DataTable
          headers={["#", "الأسبوع", "من", "إلى", "الفترة", ...(canManage ? [""] : [])]}
          rows={weeks.map((week) => [
            String(week.week_number),
            <span className="font-semibold">{week.label}</span>,
            formatDate(week.starts_on),
            formatDate(week.ends_on),
            terms.find((t) => t.id === week.term_id)?.name ?? "—",
            ...(canManage ? [<Button size="sm" variant="ghost" onClick={() => removeWeek(week)}><Trash2 className="text-destructive" /></Button>] : []),
          ])}
        />
      )}
    </div>
  );
}
