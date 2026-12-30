import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  CalendarOff,
  CalendarRange,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTable, Empty, Loading, formatDate } from "@/components/shared-ui";
import { notifySuccess } from "@/lib/action-feedback";
import {
  currentCalendarPosition,
  deleteHolidaysByIds,
  deleteTerm,
  deleteWeek,
  generateTermWeeks,
  getDisciplineStartWeek,
  getSchoolCalendar,
  groupSchoolHolidays,
  holidaysInWeek,
  saveDisciplineStartWeek,
  saveHolidayRange,
  saveTerm,
  saveWeek,
  saveWeekHolidays,
  type SchoolTerm,
  type SchoolWeek,
} from "@/lib/school-calendar";

export function useSchoolCalendar() {
  return useQuery({ queryKey: ["school-calendar"], queryFn: getSchoolCalendar, staleTime: 60_000 });
}

export function useHolidayMap() {
  const calendar = useSchoolCalendar();
  return useMemo(
    () =>
      new Map(
        (calendar.data?.holidays ?? []).map((holiday) => [holiday.holiday_date, holiday.label]),
      ),
    [calendar.data?.holidays],
  );
}

/** شارة تظهر أعلى الإحصائيات والجداول: الفترة الحالية والأسبوع الحالي. */
export function CalendarNowBadge() {
  const calendar = useSchoolCalendar();
  const { term, week, holiday } = currentCalendarPosition(
    calendar.data?.terms ?? [],
    calendar.data?.weeks ?? [],
    undefined,
    calendar.data?.holidays ?? [],
  );
  if (!term && !week && !holiday) return null;
  return (
    <div className="student-calendar-current calendar-now-capsule flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 rounded-full px-5 py-3 text-sm">
      <CalendarDays className="size-4.5 shrink-0 text-[#E3B959]" />
      {term && <span className="font-black text-white">{term.name}</span>}
      {term && week && <span className="size-1.5 shrink-0 rounded-full bg-[#E3B959]" aria-hidden="true" />}
      {week && <span className="font-black text-[#7FE3E4]">{week.label}</span>}
      {holiday && (
        <span className="rounded-full border border-[#E3B959]/60 bg-white/10 px-2.5 py-0.5 text-xs font-black text-white">
          إجازة اليوم: {holiday.label}
        </span>
      )}
      {week && (
        <span className="text-xs font-bold text-white/65">
          {formatDate(week.starts_on)} — {formatDate(week.ends_on)}
        </span>
      )}
      {!week && term && (
        <span className="text-xs font-bold text-white/65">
          {formatDate(term.starts_on)} — {formatDate(term.ends_on)}
        </span>
      )}
    </div>
  );
}

export function weekLabelForDate(weeks: SchoolWeek[], date: string): string | null {
  return weeks.find((w) => w.starts_on <= date && w.ends_on >= date)?.label ?? null;
}

export function SchoolCalendarManager({
  schoolId,
  canManage,
}: {
  schoolId: string;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const calendar = useSchoolCalendar();
  const terms = calendar.data?.terms ?? [];
  const weeks = calendar.data?.weeks ?? [];
  const holidays = calendar.data?.holidays ?? [];
  const [termName, setTermName] = useState("");
  const [termStart, setTermStart] = useState("");
  const [termEnd, setTermEnd] = useState("");
  const [weekNumber, setWeekNumber] = useState("");
  const [weekStart, setWeekStart] = useState("");
  const [weekEnd, setWeekEnd] = useState("");
  const [weekTerm, setWeekTerm] = useState<string>("none");
  const [holidayLabel, setHolidayLabel] = useState("");
  const [holidayStart, setHolidayStart] = useState("");
  const [holidayEnd, setHolidayEnd] = useState("");
  const [busy, setBusy] = useState(false);
  const [editingWeek, setEditingWeek] = useState<SchoolWeek | null>(null);
  const [editNumber, setEditNumber] = useState("");
  const [editLabel, setEditLabel] = useState("");
  const [editStart, setEditStart] = useState("");
  const [editEnd, setEditEnd] = useState("");
  const [editTerm, setEditTerm] = useState("none");
  const [editHolidays, setEditHolidays] = useState<Record<string, string>>({});
  const startWeek = useQuery({
    queryKey: ["discipline-start-week", schoolId],
    queryFn: () => getDisciplineStartWeek(schoolId),
  });

  const holidayPeriods = useMemo(() => groupSchoolHolidays(holidays), [holidays]);

  async function refresh() {
    await qc.invalidateQueries({ queryKey: ["school-calendar"] });
  }

  async function changeStartWeek(value: string) {
    setBusy(true);
    try {
      await saveDisciplineStartWeek(schoolId, value === "none" ? null : Number(value));
      notifySuccess(
        value === "none"
          ? "تم إلغاء تحديد أسبوع البداية"
          : `يبدأ احتساب الانضباط من الأسبوع ${value}`,
      );
      await qc.invalidateQueries({ queryKey: ["discipline-start-week", schoolId] });
      await qc.invalidateQueries({ queryKey: ["discipline-source"] });
    } catch {
      toast.error("تعذر حفظ أسبوع البداية — هذه الصلاحية للقيادة المدرسية فقط");
    } finally {
      setBusy(false);
    }
  }

  async function addTerm() {
    if (!termName.trim() || !termStart || !termEnd) return;
    if (termEnd < termStart) {
      toast.error("تاريخ نهاية الفترة قبل بدايتها");
      return;
    }
    setBusy(true);
    try {
      await saveTerm({
        schoolId,
        name: termName.trim(),
        startsOn: termStart,
        endsOn: termEnd,
        orderIndex: terms.length + 1,
      });
      notifySuccess("تمت إضافة الفترة الدراسية");
      setTermName("");
      setTermStart("");
      setTermEnd("");
      await refresh();
    } catch {
      toast.error("تعذر حفظ الفترة — هذه الصلاحية للقيادة المدرسية فقط");
    } finally {
      setBusy(false);
    }
  }

  async function addWeek() {
    const num = Number(weekNumber);
    if (!num || num < 1 || !weekStart || !weekEnd) {
      toast.error("أكمل رقم الأسبوع وتاريخيه");
      return;
    }
    if (weekEnd < weekStart) {
      toast.error("تاريخ نهاية الأسبوع قبل بدايته");
      return;
    }
    if (
      new Date(`${weekStart}T00:00:00`).getDay() !== 0 ||
      new Date(`${weekEnd}T00:00:00`).getDay() !== 4
    ) {
      toast.error("يجب أن يبدأ الأسبوع يوم الأحد وينتهي يوم الخميس");
      return;
    }
    setBusy(true);
    try {
      await saveWeek({
        schoolId,
        termId: weekTerm === "none" ? null : weekTerm,
        weekNumber: num,
        label: `الأسبوع ${num}`,
        startsOn: weekStart,
        endsOn: weekEnd,
      });
      notifySuccess("تمت إضافة الأسبوع");
      setWeekNumber("");
      setWeekStart("");
      setWeekEnd("");
      await refresh();
    } catch {
      toast.error("تعذر حفظ الأسبوع");
    } finally {
      setBusy(false);
    }
  }

  async function generate(term: SchoolTerm) {
    setBusy(true);
    try {
      const count = await generateTermWeeks({ schoolId, term, existingWeeks: weeks });
      notifySuccess(`تم توليد ${count} أسبوعًا للفترة «${term.name}»`);
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر توليد الأسابيع");
    } finally {
      setBusy(false);
    }
  }

  async function removeTerm(term: SchoolTerm) {
    if (!window.confirm(`حذف الفترة «${term.name}» وأسابيعها؟`)) return;
    try {
      await deleteTerm(term.id);
      notifySuccess("تم حذف الفترة");
      await refresh();
    } catch {
      toast.error("تعذر الحذف");
    }
  }

  async function removeWeek(week: SchoolWeek) {
    if (!window.confirm(`حذف «${week.label}»؟`)) return;
    try {
      await deleteWeek(week.id);
      notifySuccess("تم حذف الأسبوع");
      await refresh();
    } catch {
      toast.error("تعذر الحذف");
    }
  }

  async function addHoliday() {
    if (!holidayLabel.trim() || !holidayStart) {
      toast.error("أدخل اسم الإجازة وتاريخ البداية");
      return;
    }
    const end = holidayEnd || holidayStart;
    if (end < holidayStart) {
      toast.error("تاريخ نهاية الإجازة قبل بدايتها");
      return;
    }
    setBusy(true);
    try {
      const count = await saveHolidayRange({
        schoolId,
        startDate: holidayStart,
        endDate: end,
        label: holidayLabel.trim(),
        weeks,
      });
      notifySuccess(`تمت إضافة «${holidayLabel.trim()}» (${count} يوم دوام)`);
      setHolidayLabel("");
      setHolidayStart("");
      setHolidayEnd("");
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر حفظ الإجازة");
    } finally {
      setBusy(false);
    }
  }

  async function removeHolidayPeriod(label: string, ids: string[]) {
    if (!window.confirm(`حذف إجازة «${label}»؟`)) return;
    setBusy(true);
    try {
      await deleteHolidaysByIds(ids);
      notifySuccess("تم حذف الإجازة");
      await refresh();
    } catch {
      toast.error("تعذر حذف الإجازة");
    } finally {
      setBusy(false);
    }
  }

  function openWeekEditor(week: SchoolWeek) {
    setEditingWeek(week);
    setEditNumber(String(week.week_number));
    setEditLabel(week.label);
    setEditStart(week.starts_on);
    setEditEnd(week.ends_on);
    setEditTerm(week.term_id ?? "none");
    setEditHolidays(
      Object.fromEntries(
        holidaysInWeek(holidays, week).map((holiday) => [holiday.holiday_date, holiday.label]),
      ),
    );
  }

  function weekDays(start: string, end: string) {
    if (!start || !end || end < start) return [];
    const result: string[] = [];
    const cursor = new Date(`${start}T00:00:00`);
    const last = new Date(`${end}T00:00:00`);
    while (cursor <= last) {
      const day = cursor.getDay();
      if (day >= 0 && day <= 4)
        result.push(
          `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`,
        );
      cursor.setDate(cursor.getDate() + 1);
    }
    return result;
  }

  async function updateWeek() {
    if (!editingWeek) return;
    const number = Number(editNumber);
    const days = weekDays(editStart, editEnd);
    if (!number || !editLabel.trim() || !editStart || !editEnd || editEnd < editStart) {
      toast.error("تحقق من بيانات الأسبوع وتواريخه");
      return;
    }
    if (
      new Date(`${editStart}T00:00:00`).getDay() !== 0 ||
      new Date(`${editEnd}T00:00:00`).getDay() !== 4
    ) {
      toast.error("يجب أن يبدأ الأسبوع يوم الأحد وينتهي يوم الخميس");
      return;
    }
    if (!days.length) {
      toast.error("يجب أن يتضمن الأسبوع يومًا دراسيًا من الأحد إلى الخميس");
      return;
    }
    setBusy(true);
    try {
      await saveWeek({
        id: editingWeek.id,
        schoolId,
        termId: editTerm === "none" ? null : editTerm,
        weekNumber: number,
        label: editLabel.trim(),
        startsOn: editStart,
        endsOn: editEnd,
      });
      await saveWeekHolidays({
        schoolId,
        weekId: editingWeek.id,
        holidays: days
          .filter((date) => editHolidays[date] !== undefined)
          .map((date) => ({ date, label: editHolidays[date] || "إجازة" })),
      });
      notifySuccess("تم تعديل الأسبوع وأيام الإجازة");
      setEditingWeek(null);
      await refresh();
      await qc.invalidateQueries({ queryKey: ["discipline-source"] });
      await qc.invalidateQueries({ queryKey: ["detailed-reports"] });
      await qc.invalidateQueries({ queryKey: ["dashboard"] });
      await qc.invalidateQueries({ queryKey: ["boards"] });
      await qc.invalidateQueries({ queryKey: ["dashboard-badges"] });
      await qc.invalidateQueries({ queryKey: ["motivation-board"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر تعديل الأسبوع");
    } finally {
      setBusy(false);
    }
  }

  if (calendar.isLoading) return <Loading />;

  return (
    <div className="student-calendar-manager space-y-5 rounded-lg border p-5 lg:col-span-2">
      <div className="flex items-center gap-2">
        <CalendarRange className="size-5 text-primary" />
        <div>
          <h3 className="font-bold">تقويم المدرسة — الفترات والأسابيع</h3>
          <p className="text-xs text-muted-foreground">
            يظهر الأسبوع والفترة الحالية تلقائيًا في الإحصائيات والجداول.
          </p>
        </div>
      </div>

      <div className="student-calendar-settings grid gap-3 rounded-lg border bg-primary/5 p-4 sm:grid-cols-2">
        <div>
          <Label>بداية احتساب الانضباط المدرسي</Label>
          <Select
            value={startWeek.data ? String(startWeek.data) : "none"}
            onValueChange={changeStartWeek}
            disabled={!canManage || busy}
          >
            <SelectTrigger className="mt-1.5">
              <SelectValue placeholder="من بداية العام" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">من بداية العام (بدون تحديد)</SelectItem>
              {weeks.map((w) => (
                <SelectItem key={w.id} value={String(w.week_number)}>
                  {w.label} — {formatDate(w.starts_on)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <p className="self-end text-xs text-muted-foreground">
          عند اختيار أسبوع، يبدأ احتساب مؤشر الانضباط (الحضور والمخالفات) من تاريخ بداية ذلك
          الأسبوع، ويُهمل كل ما قبله في لوحة الانضباط وتقاريرها.
        </p>
      </div>

      {canManage && (
        <div className="grid gap-3 rounded-lg border bg-muted/30 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Label>اسم الفترة</Label>
            <Input
              className="mt-1.5"
              placeholder="الفترة الأولى"
              value={termName}
              onChange={(e) => setTermName(e.target.value)}
            />
          </div>
          <div>
            <Label>من تاريخ</Label>
            <Input
              className="mt-1.5"
              type="date"
              value={termStart}
              onChange={(e) => setTermStart(e.target.value)}
            />
          </div>
          <div>
            <Label>إلى تاريخ</Label>
            <Input
              className="mt-1.5"
              type="date"
              value={termEnd}
              onChange={(e) => setTermEnd(e.target.value)}
            />
          </div>
          <div className="flex items-end">
            <Button
              className="w-full"
              onClick={addTerm}
              disabled={busy || !termName.trim() || !termStart || !termEnd}
            >
              <Plus /> إضافة فترة
            </Button>
          </div>
        </div>
      )}

      {terms.length ? (
        <DataTable
          headers={["الفترة", "من", "إلى", "الأسابيع", ...(canManage ? ["إجراءات"] : [])]}
          rows={terms.map((term) => [
            <span className="font-semibold">{term.name}</span>,
            formatDate(term.starts_on),
            formatDate(term.ends_on),
            <Badge variant="secondary">
              {weeks.filter((w) => w.term_id === term.id).length} أسبوع
            </Badge>,
            ...(canManage
              ? [
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => generate(term)}
                    >
                      <Sparkles /> توليد الأسابيع تلقائيًا
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => removeTerm(term)}>
                      <Trash2 className="text-destructive" />
                    </Button>
                  </div>,
                ]
              : []),
          ])}
        />
      ) : (
        <Empty
          title="لا توجد فترات"
          subtitle="أضف الفترات الدراسية ثم ولّد أسابيعها تلقائيًا أو أدخلها يدويًا."
        />
      )}

      {canManage && (
        <div className="grid gap-3 rounded-lg border bg-muted/30 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <Label>رقم الأسبوع</Label>
            <Input
              className="mt-1.5"
              type="number"
              min={1}
              placeholder="1"
              value={weekNumber}
              onChange={(e) => setWeekNumber(e.target.value)}
            />
          </div>
          <div>
            <Label>من تاريخ</Label>
            <Input
              className="mt-1.5"
              type="date"
              value={weekStart}
              onChange={(e) => setWeekStart(e.target.value)}
            />
          </div>
          <div>
            <Label>إلى تاريخ</Label>
            <Input
              className="mt-1.5"
              type="date"
              value={weekEnd}
              onChange={(e) => setWeekEnd(e.target.value)}
            />
          </div>
          <div>
            <Label>الفترة (اختياري)</Label>
            <Select value={weekTerm} onValueChange={setWeekTerm}>
              <SelectTrigger className="mt-1.5">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">بدون فترة</SelectItem>
                {terms.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end">
            <Button className="w-full" variant="outline" onClick={addWeek} disabled={busy}>
              <Plus /> إضافة أسبوع يدويًا
            </Button>
          </div>
        </div>
      )}

      <div className="student-calendar-holidays space-y-3 rounded-lg border bg-muted/20 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarOff className="size-4 text-primary" />
            <h4 className="font-bold">الإجازات الرسمية في التقويم الدراسي</h4>
          </div>
          <Badge variant="secondary">
            {holidayPeriods.length} إجازة · {holidays.length} يوم دوام
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          يتوقف الرصد تلقائيًا في جميع أيام الإجازات المسجلة مع إظهار سبب الإجازة في شاشات الرصد
          والتقارير.
        </p>

        {canManage && (
          <div className="grid gap-3 rounded-lg border bg-background p-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Label>اسم الإجازة</Label>
              <Input
                className="mt-1.5"
                placeholder="مثال: إجازة إضافية"
                value={holidayLabel}
                onChange={(e) => setHolidayLabel(e.target.value)}
              />
            </div>
            <div>
              <Label>من تاريخ</Label>
              <Input
                className="mt-1.5"
                type="date"
                value={holidayStart}
                onChange={(e) => setHolidayStart(e.target.value)}
              />
            </div>
            <div>
              <Label>إلى تاريخ (اختياري)</Label>
              <Input
                className="mt-1.5"
                type="date"
                value={holidayEnd}
                onChange={(e) => setHolidayEnd(e.target.value)}
              />
            </div>
            <div className="flex items-end">
              <Button
                className="w-full"
                variant="outline"
                onClick={addHoliday}
                disabled={busy || !holidayLabel.trim() || !holidayStart}
              >
                <Plus /> إضافة إجازة
              </Button>
            </div>
          </div>
        )}

        {holidayPeriods.length > 0 ? (
          <DataTable
            headers={[
              "الإجازة",
              "من تاريخ",
              "إلى تاريخ",
              "أيام الدوام",
              ...(canManage ? ["إجراءات"] : []),
            ]}
            rows={holidayPeriods.map((period) => [
              <span className="font-semibold">{period.label}</span>,
              formatDate(period.startsOn),
              formatDate(period.endsOn),
              <Badge variant="secondary">
                {period.daysCount}{" "}
                {period.daysCount === 1 ? "يوم" : period.daysCount === 2 ? "يومان" : "أيام"}
              </Badge>,
              ...(canManage
                ? [
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => removeHolidayPeriod(period.label, period.ids)}
                      aria-label="حذف الإجازة"
                    >
                      <Trash2 className="text-destructive" />
                    </Button>,
                  ]
                : []),
            ])}
          />
        ) : (
          <Empty
            title="لا توجد إجازات مسجلة"
            subtitle="أضف الإجازات الرسمية هنا أو داخل الأسابيع الدراسية."
          />
        )}
      </div>

      {weeks.length > 0 && (
        <DataTable
          headers={[
            "#",
            "الأسبوع",
            "من",
            "إلى",
            "أيام الإجازة",
            "الفترة",
            ...(canManage ? ["إجراءات"] : []),
          ]}
          rows={weeks.map((week) => [
            String(week.week_number),
            <span className="font-semibold">{week.label}</span>,
            <span>
              <span className="font-semibold">
                {new Intl.DateTimeFormat("ar-SA", { weekday: "long" }).format(
                  new Date(`${week.starts_on}T00:00:00`),
                )}
              </span>{" "}
              {formatDate(week.starts_on)}
            </span>,
            <span>
              <span className="font-semibold">
                {new Intl.DateTimeFormat("ar-SA", { weekday: "long" }).format(
                  new Date(`${week.ends_on}T00:00:00`),
                )}
              </span>{" "}
              {formatDate(week.ends_on)}
            </span>,
            <div className="flex max-w-xs flex-wrap gap-1">
              {holidaysInWeek(holidays, week).map((holiday) => (
                <Badge key={holiday.id} variant="secondary">
                  {formatDate(holiday.holiday_date)} · {holiday.label}
                </Badge>
              ))}
              {!holidaysInWeek(holidays, week).length && "—"}
            </div>,
            terms.find((t) => t.id === week.term_id)?.name ?? "—",
            ...(canManage
              ? [
                  <div className="flex gap-1">
                    <Button size="sm" variant="outline" onClick={() => openWeekEditor(week)}>
                      <Pencil className="size-4" /> تعديل
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => removeWeek(week)}
                      aria-label="حذف الأسبوع"
                    >
                      <Trash2 className="text-destructive" />
                    </Button>
                  </div>,
                ]
              : []),
          ])}
        />
      )}

      <Dialog open={Boolean(editingWeek)} onOpenChange={(open) => !open && setEditingWeek(null)}>
        <DialogContent dir="rtl" className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>تعديل الأسبوع وإضافة أيام الإجازة</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>رقم الأسبوع</Label>
              <Input
                className="mt-1.5"
                type="number"
                min={1}
                value={editNumber}
                onChange={(e) => setEditNumber(e.target.value)}
              />
            </div>
            <div>
              <Label>اسم الأسبوع</Label>
              <Input
                className="mt-1.5"
                value={editLabel}
                onChange={(e) => setEditLabel(e.target.value)}
              />
            </div>
            <div>
              <Label>من تاريخ</Label>
              <Input
                className="mt-1.5"
                type="date"
                value={editStart}
                onChange={(e) => {
                  setEditStart(e.target.value);
                  setEditHolidays({});
                }}
              />
            </div>
            <div>
              <Label>إلى تاريخ</Label>
              <Input
                className="mt-1.5"
                type="date"
                value={editEnd}
                onChange={(e) => {
                  setEditEnd(e.target.value);
                  setEditHolidays({});
                }}
              />
            </div>
            <div className="sm:col-span-2">
              <Label>الفترة</Label>
              <Select value={editTerm} onValueChange={setEditTerm}>
                <SelectTrigger className="mt-1.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">بدون فترة</SelectItem>
                  {terms.map((term) => (
                    <SelectItem key={term.id} value={term.id}>
                      {term.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-3 rounded-xl border bg-muted/30 p-4">
            <div>
              <h4 className="font-bold">أيام الإجازة داخل الأسبوع</h4>
              <p className="text-xs text-muted-foreground">
                حدد اليوم واكتب اسم المناسبة. أيام الجمعة والسبت لا تظهر لأنها خارج الأسبوع الدراسي.
              </p>
            </div>
            {weekDays(editStart, editEnd).map((date) => {
              const selected = editHolidays[date] !== undefined;
              return (
                <div
                  key={date}
                  className="grid items-center gap-2 rounded-lg border bg-background p-3 sm:grid-cols-[auto_1fr_1.4fr]"
                >
                  <Checkbox
                    checked={selected}
                    onCheckedChange={(checked) =>
                      setEditHolidays((current) => {
                        const next = { ...current };
                        if (checked) next[date] = next[date] ?? "إجازة";
                        else delete next[date];
                        return next;
                      })
                    }
                  />
                  <span className="text-sm font-medium">
                    {new Intl.DateTimeFormat("ar-SA", {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                    }).format(new Date(`${date}T00:00:00`))}
                  </span>
                  <Input
                    disabled={!selected}
                    value={editHolidays[date] ?? ""}
                    onChange={(e) =>
                      setEditHolidays((current) => ({ ...current, [date]: e.target.value }))
                    }
                    placeholder="اسم الإجازة"
                  />
                </div>
              );
            })}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setEditingWeek(null)}>
              إلغاء
            </Button>
            <Button onClick={updateWeek} disabled={busy}>
              حفظ التعديلات
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
