import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CalendarX2, Bell } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getStudentProfile } from "@/lib/people-data";
import { violationDegreeLabels, occurrenceLabels } from "@/lib/school-data";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { DataTable, Loading, formatDate } from "@/components/shared-ui";
import { logicalAbsenceDays } from "@/lib/attendance-analytics";

/** نافذة ملف الطالب السريعة للهيئة الإدارية: تفاصيل المخالفات والغيابات والتأخر بدل الاكتفاء بالاسم والنقاط */
export function StudentFileDialog({ studentId, onClose }: { studentId: string | null; onClose: () => void }) {
  const profile = useQuery({
    queryKey: ["student-profile", studentId],
    queryFn: () => getStudentProfile(studentId!),
    enabled: Boolean(studentId),
  });
  const data = profile.data;
  const absenceDays = useMemo(() => logicalAbsenceDays(data?.attendance ?? []), [data]);

  return (
    <Dialog open={Boolean(studentId)} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent dir="rtl" className="max-h-[90vh] max-w-3xl overflow-y-auto overflow-x-hidden">
        <DialogHeader>
          <DialogTitle>
            ملف الطالب{data?.student ? ` — ${data.student.full_name}` : ""}
          </DialogTitle>
        </DialogHeader>
        {profile.isLoading && <Loading />}
        {data && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {([
                ["أيام الغياب", absenceDays.length],
                ["مرات التأخر", data.lateness.length],
                ["المخالفات", data.violations.length],
                ["نقاط السلوك الإيجابي", data.positives.reduce((s, r) => s + r.points, 0)],
              ] as [string, number][]).map(([label, value]) => (
                <div key={label} className="rounded-lg border bg-muted/50 p-3 text-center">
                  <p className="text-[11px] text-muted-foreground">{label}</p>
                  <p className="mt-1 text-xl font-black tabular-nums">{value}</p>
                </div>
              ))}
            </div>

            <section>
              <h4 className="mb-2 flex items-center gap-2 font-bold"><AlertTriangle className="size-4 text-destructive" /> تفاصيل المخالفات ({data.violations.length})</h4>
              {data.violations.length === 0
                ? <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">لا توجد مخالفات مسجلة.</p>
                : <DataTable
                    headers={["التاريخ", "المخالفة", "الدرجة", "التكرار", "درجة الحسم", "الحالة"]}
                    rows={data.violations.map((r) => [
                      formatDate(r.occurred_at), r.category,
                      violationDegreeLabels[r.violation_degree ?? 1] ?? `الدرجة ${r.violation_degree ?? 1}`,
                      occurrenceLabels[r.occurrence ?? 1] ?? "—",
                      r.deduction_points != null ? `حسم ${r.deduction_points}` : "بدون حسم",
                      r.status === "open" ? "مفتوحة" : r.status === "referred" ? "محوّلة للموجه" : "تمت المعالجة",
                    ])} />}
            </section>

            <section>
              <h4 className="mb-2 flex items-center gap-2 font-bold"><CalendarX2 className="size-4 text-primary" /> تفاصيل الغياب ({absenceDays.length} يوم)</h4>
              {absenceDays.length === 0
                ? <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">لا توجد أيام غياب مسجلة.</p>
                : <DataTable
                    headers={["التاريخ", "العذر", "نوع الغياب", "الحصة", "المعلم المسجل", "الملاحظات"]}
                    rows={absenceDays.map((r) => [
                      r.attendance_date,
                      <Badge key="s" variant={r.status === "excused" ? "secondary" : "destructive"}>{r.status === "excused" ? "بعذر" : "بدون عذر"}</Badge>,
                      (r.absence_type ?? "full_day") === "period" ? "حصة دراسية" : "يوم كامل",
                      r.period_number ? `الحصة ${r.period_number}` : "—",
                      r.recorder?.full_name ?? "—",
                      r.reason ?? "—",
                    ])} />}
            </section>

            <section>
              <h4 className="mb-2 font-bold">تفاصيل التأخر ({data.lateness.length})</h4>
              {data.lateness.length === 0
                ? <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">لا توجد سجلات تأخر.</p>
                : <DataTable
                    headers={["التاريخ", "النوع", "الحصة", "الدقائق", "العذر", "الملاحظات"]}
                    rows={data.lateness.map((r) => [
                      r.late_date,
                      r.late_type === "class" ? "عن الحصة" : "عن الطابور",
                      r.period_number ? `الحصة ${r.period_number}` : "—",
                      `${r.minutes_late} دقيقة`,
                      r.excused ? "بعذر" : "بدون عذر",
                      r.reason ?? "—",
                    ])} />}
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** حالة لإدارة فتح ملف الطالب من أي بطاقة */
export function useStudentFileDialog() {
  const [studentId, setStudentId] = useState<string | null>(null);
  return { studentId, openStudent: setStudentId, closeStudent: () => setStudentId(null) };
}

type FeedItem = {
  id: string;
  kind: "violation" | "absence";
  student: string;
  studentId: string | null;
  className: string;
  label: string;
  detail: string;
  date: string;
  sortKey: string;
};

async function getAdminLiveFeed(): Promise<FeedItem[]> {
  const [violations, absences] = await Promise.all([
    supabase
      .from("behavior_violations")
      .select("id,student_id,occurred_at,category,violation_degree,deduction_points,students!inner(full_name,classes(name))")
      .eq("is_cancelled", false)
      .order("occurred_at", { ascending: false })
      .limit(12),
    supabase
      .from("attendance")
      .select("id,student_id,attendance_date,status,absence_type,period_number,recorded_at,students!inner(full_name,classes(name))")
      .eq("is_cancelled", false)
      .neq("status", "present")
      .order("recorded_at", { ascending: false })
      .limit(12),
  ]);
  const error = violations.error ?? absences.error;
  if (error) throw error;
  const items: FeedItem[] = [];
  for (const v of violations.data ?? []) {
    const st = v.students as { full_name: string; classes: { name: string } | null } | null;
    items.push({
      id: `v-${v.id}`, kind: "violation", studentId: v.student_id ?? null,
      student: st?.full_name ?? "طالب", className: st?.classes?.name ?? "—",
      label: `مخالفة: ${v.category}`,
      detail: `${violationDegreeLabels[v.violation_degree ?? 1] ?? ""}${v.deduction_points != null ? ` · حسم ${v.deduction_points} درجة` : ""}`,
      date: (v.occurred_at ?? "").slice(0, 10), sortKey: v.occurred_at ?? "",
    });
  }
  for (const a of (absences.data ?? []).slice(0, 12)) {
    const st = a.students as { full_name: string; classes: { name: string } | null } | null;
    const isPeriod = (a.absence_type ?? "full_day") === "period";
    items.push({
      id: `a-${a.id}`, kind: "absence", studentId: a.student_id ?? null,
      student: st?.full_name ?? "طالب", className: st?.classes?.name ?? "—",
      label: `غياب ${isPeriod ? `عن الحصة ${a.period_number ?? ""}` : "يوم كامل"}`,
      detail: a.status === "excused" ? "بعذر" : "بدون عذر",
      date: a.attendance_date ?? "", sortKey: a.recorded_at ?? a.attendance_date ?? "",
    });
  }
  return items.sort((a, b) => b.sortKey.localeCompare(a.sortKey)).slice(0, 18);
}

/** شريط إشعارات متحرك يعرض أحدث المخالفات والغيابات بتفاصيلها دون فتح أي نافذة: تمريرة كاملة واحدة ثم توقف حتى التحديث التالي */
export function AdminLiveTicker() {
  const feed = useQuery({ queryKey: ["admin-live-feed"], queryFn: getAdminLiveFeed, refetchInterval: 60_000 });
  const items = feed.data ?? [];
  if (!items.length) return null;
  /* مدة التمريرة تتناسب مع عدد المدخلات (٤ ثوانٍ لكل إشعار تقريبًا) */
  const passSeconds = Math.min(90, Math.max(20, items.length * 4));
  const row = (item: FeedItem, key: string) => (
    <span key={key} className="mx-3 inline-flex items-center gap-2 rounded-full border border-border/60 bg-card px-3 py-1 text-xs shadow-sm">
      <span className={`size-2 shrink-0 rounded-full ${item.kind === "violation" ? "bg-destructive" : "bg-amber-500"}`} />
      <span className="font-bold">{item.student}</span>
      <span className="text-muted-foreground">{item.className}</span>
      <span>{item.label}</span>
      {item.detail && <span className="text-muted-foreground">· {item.detail}</span>}
      <span className="text-muted-foreground">· {item.date}</span>
    </span>
  );
  return (
    <section className="app-panel overflow-hidden p-0" aria-label="آخر المخالفات والغيابات">
      <div className="flex items-center gap-2 border-b bg-muted/50 px-4 py-2">
        <Bell className="size-4 text-primary" />
        <p className="text-xs font-bold">آخر المخالفات والغيابات</p>
        <span className="text-[10px] text-muted-foreground">يتحدث تلقائيًا كل دقيقة</span>
      </div>
      <div className="ticker-track" dir="ltr">
        {/* المفتاح dataUpdatedAt يعيد تشغيل التمريرة من البداية عند كل تحديث للبيانات */}
        <div key={feed.dataUpdatedAt} className="ticker-inner" dir="rtl" style={{ animationDuration: `${passSeconds}s` }}>
          {items.map((item) => row(item, item.id))}
          {items.map((item) => row(item, `${item.id}-dup`))}
        </div>
      </div>
    </section>
  );
}

/** جدول تلقائي للمخالفات والغيابات يتحدث كل دقيقة، بديل ثابت عن شريط الإشعارات المتحرك */
export function AdminLiveTable({ onOpenStudent }: { onOpenStudent?: (id: string) => void }) {
  const feed = useQuery({ queryKey: ["admin-live-feed"], queryFn: getAdminLiveFeed, refetchInterval: 60_000, refetchOnWindowFocus: true });
  const items = feed.data ?? [];
  if (!items.length) return null;
  return (
    <section className="app-panel overflow-hidden p-0" aria-label="جدول المخالفات والغيابات">
      <div className="flex items-center gap-2 border-b bg-muted/50 px-4 py-2">
        <Bell className="size-4 text-primary" />
        <p className="text-xs font-bold">جدول المخالفات والغيابات</p>
        <span className="text-[10px] text-muted-foreground">يتحدث تلقائيًا كل دقيقة · يصل إشعار للمعلم عند كل تسجيل</span>
      </div>
      <div className="p-3">
        <DataTable
          headers={["النوع", "الطالب", "الفصل", "التفاصيل", "البيان", "التاريخ"]}
          rows={items.map((item) => [
            <Badge key="k" variant={item.kind === "violation" ? "destructive" : "secondary"}>{item.kind === "violation" ? "مخالفة" : "غياب"}</Badge>,
            onOpenStudent && item.studentId
              ? <button key="s" className="font-bold text-primary underline-offset-2 hover:underline" onClick={() => onOpenStudent(item.studentId!)}>{item.student}</button>
              : <span key="s" className="font-bold">{item.student}</span>,
            item.className,
            item.label,
            item.detail || "—",
            item.date,
          ])}
        />
      </div>
    </section>
  );
}
