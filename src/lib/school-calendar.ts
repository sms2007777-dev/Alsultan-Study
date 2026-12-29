import { supabase } from "@/integrations/supabase/client";

export type SchoolTerm = {
  id: string;
  school_id: string;
  name: string;
  starts_on: string;
  ends_on: string;
  order_index: number;
};

export type SchoolWeek = {
  id: string;
  school_id: string;
  term_id: string | null;
  week_number: number;
  label: string;
  starts_on: string;
  ends_on: string;
};

export type SchoolHoliday = {
  id: string;
  school_id: string;
  week_id: string | null;
  holiday_date: string;
  label: string;
};

export async function getSchoolCalendar(): Promise<{
  terms: SchoolTerm[];
  weeks: SchoolWeek[];
  holidays: SchoolHoliday[];
}> {
  const [terms, weeks, holidays] = await Promise.all([
    supabase
      .from("school_terms")
      .select("id,school_id,name,starts_on,ends_on,order_index")
      .order("order_index")
      .order("starts_on"),
    supabase
      .from("school_weeks")
      .select("id,school_id,term_id,week_number,label,starts_on,ends_on")
      .order("week_number"),
    supabase
      .from("school_holidays")
      .select("id,school_id,week_id,holiday_date,label")
      .order("holiday_date"),
  ]);
  if (terms.error) throw terms.error;
  if (weeks.error) throw weeks.error;
  if (holidays.error) throw holidays.error;
  return { terms: terms.data ?? [], weeks: weeks.data ?? [], holidays: holidays.data ?? [] };
}

export function holidayForDate(holidays: SchoolHoliday[], date: string) {
  return holidays.find((holiday) => holiday.holiday_date === date) ?? null;
}

/** الدوام من الأحد إلى الخميس: الجمعة والسبت عطلة أسبوعية. */
export function weekendLabel(date: string): string | null {
  if (!date) return null;
  const day = new Date(`${date.slice(0, 10)}T00:00:00`).getDay();
  if (day === 5) return "الجمعة (عطلة أسبوعية)";
  if (day === 6) return "السبت (عطلة أسبوعية)";
  return null;
}

/** اسم سبب توقف الدوام في تاريخ محدد (إجازة رسمية أو عطلة نهاية الأسبوع). */
export function nonSchoolDayLabel(holidayMap: Map<string, string>, date: string): string | null {
  if (!date) return null;
  return holidayMap.get(date.slice(0, 10)) ?? weekendLabel(date);
}

/** رسالة المنع الواضحة عند محاولة الرصد في يوم إجازة أو عطلة أسبوعية. */
export function holidayBlockMessage(holidayMap: Map<string, string>, date: string): string | null {
  const reason = nonSchoolDayLabel(holidayMap, date);
  return reason ? `لا يمكن الرصد في هذا التاريخ — السبب: ${reason}` : null;
}

/** الإجازات الواقعة داخل أسبوع دراسي (بالربط المباشر أو بالتاريخ). */
export function holidaysInWeek(
  holidays: SchoolHoliday[],
  week: Pick<SchoolWeek, "id" | "starts_on" | "ends_on">,
): SchoolHoliday[] {
  return holidays.filter(
    (h) =>
      h.week_id === week.id || (h.holiday_date >= week.starts_on && h.holiday_date <= week.ends_on),
  );
}

export type HolidayPeriod = {
  key: string;
  label: string;
  startsOn: string;
  endsOn: string;
  daysCount: number;
  ids: string[];
  dates: string[];
};

/** تجميع أيام الإجازات المتتابعة لنفس المناسبة (مع تجاوز الجمعة والسبت) لعرضها بوضوح في التقويم. */
export function groupSchoolHolidays(holidays: SchoolHoliday[]): HolidayPeriod[] {
  const sorted = [...holidays].sort((a, b) => a.holiday_date.localeCompare(b.holiday_date));
  const groups: HolidayPeriod[] = [];
  const dayDiff = (a: string, b: string) =>
    Math.round(
      (new Date(`${b}T12:00:00Z`).getTime() - new Date(`${a}T12:00:00Z`).getTime()) / 86_400_000,
    );

  for (const h of sorted) {
    const last = groups[groups.length - 1];
    if (last && last.label === h.label) {
      const diff = dayDiff(last.endsOn, h.holiday_date);
      const prevDay = new Date(`${last.endsOn}T12:00:00Z`).getUTCDay();
      const isConsecutiveWorkday = diff === 1 || (prevDay === 4 && diff === 3);
      if (isConsecutiveWorkday) {
        last.endsOn = h.holiday_date;
        last.daysCount += 1;
        last.ids.push(h.id);
        last.dates.push(h.holiday_date);
        continue;
      }
    }
    groups.push({
      key: `${h.holiday_date}:${h.label}`,
      label: h.label,
      startsOn: h.holiday_date,
      endsOn: h.holiday_date,
      daysCount: 1,
      ids: [h.id],
      dates: [h.holiday_date],
    });
  }
  return groups;
}

export async function saveHolidayRange(input: {
  schoolId: string;
  startDate: string;
  endDate: string;
  label: string;
  weeks: SchoolWeek[];
}) {
  const start = new Date(`${input.startDate}T12:00:00Z`);
  const end = new Date(`${input.endDate}T12:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    throw new Error("تحقق من تاريخي بداية ونهاية الإجازة");
  }
  const rows: { school_id: string; week_id: string | null; holiday_date: string; label: string }[] =
    [];
  const cursor = new Date(start);
  while (cursor <= end) {
    const day = cursor.getUTCDay();
    if (day >= 0 && day <= 4) {
      const iso = cursor.toISOString().slice(0, 10);
      const week = input.weeks.find((w) => w.starts_on <= iso && w.ends_on >= iso) ?? null;
      rows.push({
        school_id: input.schoolId,
        week_id: week?.id ?? null,
        holiday_date: iso,
        label: input.label.trim() || "إجازة",
      });
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  if (!rows.length) throw new Error("الفترة المختارة لا تحتوي على أيام دوام (الأحد–الخميس)");
  const { error } = await supabase
    .from("school_holidays")
    .upsert(rows, { onConflict: "school_id,holiday_date" });
  if (error) throw error;
  return rows.length;
}

export async function deleteHolidaysByIds(ids: string[]) {
  if (!ids.length) return;
  const { error } = await supabase.from("school_holidays").delete().in("id", ids);
  if (error) throw error;
}

/** أسبوع بداية احتساب الانضباط المدرسي (يختاره المدير من الإعدادات). */
export async function getDisciplineStartWeek(schoolId?: string): Promise<number | null> {
  let query = supabase.from("schools").select("discipline_start_week").limit(1);
  if (schoolId) query = query.eq("id", schoolId);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return (data as { discipline_start_week: number | null } | null)?.discipline_start_week ?? null;
}

export async function saveDisciplineStartWeek(schoolId: string, weekNumber: number | null) {
  const { error } = await supabase
    .from("schools")
    .update({ discipline_start_week: weekNumber })
    .eq("id", schoolId);
  if (error) throw error;
}

export async function saveTerm(input: {
  id?: string;
  schoolId: string;
  name: string;
  startsOn: string;
  endsOn: string;
  orderIndex: number;
}) {
  const row = {
    school_id: input.schoolId,
    name: input.name,
    starts_on: input.startsOn,
    ends_on: input.endsOn,
    order_index: input.orderIndex,
  };
  const { error } = input.id
    ? await supabase.from("school_terms").update(row).eq("id", input.id)
    : await supabase.from("school_terms").insert(row);
  if (error) throw error;
}

export async function deleteTerm(id: string) {
  const { error } = await supabase.from("school_terms").delete().eq("id", id);
  if (error) throw error;
}

export async function saveWeek(input: {
  id?: string;
  schoolId: string;
  termId: string | null;
  weekNumber: number;
  label: string;
  startsOn: string;
  endsOn: string;
}) {
  const row = {
    school_id: input.schoolId,
    term_id: input.termId,
    week_number: input.weekNumber,
    label: input.label,
    starts_on: input.startsOn,
    ends_on: input.endsOn,
  };
  const { error } = input.id
    ? await supabase.from("school_weeks").update(row).eq("id", input.id)
    : await supabase.from("school_weeks").upsert(row, { onConflict: "school_id,week_number" });
  if (error) throw error;
}

export async function deleteWeek(id: string) {
  const { error: holidayError } = await supabase.from("school_holidays").delete().eq("week_id", id);
  if (holidayError) throw holidayError;
  const { error } = await supabase.from("school_weeks").delete().eq("id", id);
  if (error) throw error;
}

export async function saveWeekHolidays(input: {
  schoolId: string;
  weekId: string;
  holidays: { date: string; label: string }[];
}) {
  const { error: deleteError } = await supabase
    .from("school_holidays")
    .delete()
    .eq("week_id", input.weekId);
  if (deleteError) throw deleteError;
  if (!input.holidays.length) return;
  const { error } = await supabase.from("school_holidays").insert(
    input.holidays.map((holiday) => ({
      school_id: input.schoolId,
      week_id: input.weekId,
      holiday_date: holiday.date,
      label: holiday.label.trim() || "إجازة",
    })),
  );
  if (error) throw error;
}

/** يولّد أسابيع دراسية (الأحد–الخميس، دون الجمعة والسبت) داخل فترة دراسية، مع ترقيم متسلسل على مستوى المدرسة. */
export async function generateTermWeeks(input: {
  schoolId: string;
  term: SchoolTerm;
  existingWeeks: SchoolWeek[];
}) {
  const start = new Date(input.term.starts_on + "T00:00:00");
  const end = new Date(input.term.ends_on + "T00:00:00");
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start)
    throw new Error("تأكد من تاريخي الفترة");
  // حذف الأسابيع السابقة المرتبطة بهذه الفترة لتفادي التكرار
  const termWeekIds = input.existingWeeks
    .filter((w) => w.term_id === input.term.id)
    .map((w) => w.id);
  if (termWeekIds.length) {
    const { error: delError } = await supabase.from("school_weeks").delete().in("id", termWeekIds);
    if (delError) throw delError;
  }
  let nextNumber =
    input.existingWeeks
      .filter((w) => w.term_id !== input.term.id)
      .reduce((max, w) => Math.max(max, w.week_number), 0) + 1;
  const rows: {
    school_id: string;
    term_id: string;
    week_number: number;
    label: string;
    starts_on: string;
    ends_on: string;
  }[] = [];
  const cursor = new Date(start);
  // محاذاة البداية إلى يوم الأحد
  while (cursor.getDay() !== 0) cursor.setDate(cursor.getDate() + 1);
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  while (cursor <= end) {
    const weekStart = new Date(cursor);
    const weekEnd = new Date(cursor);
    weekEnd.setDate(weekEnd.getDate() + 4); // الخميس
    if (weekEnd > end) weekEnd.setTime(end.getTime());
    rows.push({
      school_id: input.schoolId,
      term_id: input.term.id,
      week_number: nextNumber,
      label: `الأسبوع ${nextNumber}`,
      starts_on: fmt(weekStart),
      ends_on: fmt(weekEnd),
    });
    nextNumber += 1;
    cursor.setDate(cursor.getDate() + 7);
  }
  const { error } = await supabase
    .from("school_weeks")
    .upsert(rows, { onConflict: "school_id,week_number" });
  if (error) throw error;
  return rows.length;
}

export function riyadhTodayIso() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Riyadh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function currentCalendarPosition(
  terms: SchoolTerm[],
  weeks: SchoolWeek[],
  today = riyadhTodayIso(),
  holidays: SchoolHoliday[] = [],
) {
  const term = terms.find((t) => t.starts_on <= today && t.ends_on >= today) ?? null;
  // الأسبوع الحالي، وإن كان اليوم في إجازة نهاية الأسبوع (جمعة/سبت) يُعرض الأسبوع القادم
  const week =
    weeks.find((w) => w.starts_on <= today && w.ends_on >= today) ??
    weeks.find((w) => w.starts_on > today) ??
    weeks[weeks.length - 1] ??
    null;
  const holiday = holidays.find((h) => h.holiday_date === today) ?? null;
  return { term, week, holiday };
}
