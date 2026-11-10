import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loading } from "@/components/shared-ui";
import { notifySuccess } from "@/lib/action-feedback";
import { getMotivationSettings, saveMotivationSettings, readTeacherPoints, teacherPointLabels, type TeacherPointWeights } from "@/lib/people-data";

export function MotivationSettingsSection({ schoolId, userId }: { schoolId: string; userId: string | undefined }) {
  const qc = useQueryClient();
  const settings = useQuery({ queryKey: ["motivation-settings"], queryFn: getMotivationSettings });
  return <section className="space-y-4 lg:col-span-2">
    <h3 className="flex items-center gap-2 font-bold">إعدادات التحفيز</h3>
    {settings.isPending ? <Loading /> : settings.isError ? <p role="alert" className="text-destructive">تعذر تحميل إعدادات التحفيز</p> :
      <MotivationSettings schoolId={schoolId} userId={userId} current={settings.data} onSaved={() => {
        for (const key of ["motivation-settings", "teacher-ranking", "school-stars", "badges-data", "motivation-board"])
          void qc.invalidateQueries({ queryKey: [key] });
      }} />}
  </section>;
}

function MotivationSettings({ schoolId, userId, current, onSaved }: {
  schoolId: string | undefined; userId: string | undefined;
  current: { daily_entry_limit: number; encouragement_enabled: boolean; season_label: string; deduct_violations_from_points?: boolean; teacher_ranking_enabled?: boolean; teacher_points?: unknown; season_starts_on?: string | null } | null | undefined;
  onSaved: () => void;
}) {
  const [dailyLimit, setDailyLimit] = useState(current?.daily_entry_limit ?? 20);
  const [encouragement, setEncouragement] = useState(current?.encouragement_enabled ?? true);
  const [deductViolations, setDeductViolations] = useState(current?.deduct_violations_from_points ?? true);
  const [season, setSeason] = useState(current?.season_label ?? "الفصل الدراسي الحالي");
  const [rankingEnabled, setRankingEnabled] = useState(current?.teacher_ranking_enabled ?? false);
  const [weights, setWeights] = useState<TeacherPointWeights>(readTeacherPoints(current?.teacher_points));
  const [startDate, setStartDate] = useState<string>(current?.season_starts_on ?? "");
  const weeks = useQuery({ queryKey: ["school-weeks-list"], queryFn: async () => {
    const { data, error } = await supabase.from("school_weeks").select("id,week_number,label,starts_on").order("starts_on");
    if (error) throw error; return data ?? [];
  } });

  async function save() {
    if (!schoolId || !userId) return;
    try { await saveMotivationSettings({ schoolId, dailyLimit, encouragementEnabled: encouragement, seasonLabel: season, userId, deductViolations, teacherRankingEnabled: rankingEnabled, teacherPoints: weights, pointsStartDate: startDate || null }); notifySuccess("تم حفظ الإعدادات"); onSaved(); }
    catch { toast.error("تعذر الحفظ، الصلاحية للمدير الرئيسي"); }
  }

  return <div className="max-w-xl space-y-4 rounded-lg border p-5">
    <div><Label>الحد الأقصى لتسجيلات المعلم يوميًا</Label><Input className="mt-2" type="number" min={1} max={200} value={dailyLimit} onChange={(e) => setDailyLimit(Number(e.target.value))} /></div>
    <div><Label>اسم الفترة التنافسية</Label><Input className="mt-2" value={season} onChange={(e) => setSeason(e.target.value)} /></div>
    <div className="rounded-md border p-3">
      <Label>بداية احتساب النقاط (نجوم المدرسة والتحفيز)</Label>
      <p className="mt-1 text-xs text-muted-foreground">تبدأ النقاط والشارات من الأسبوع المختار (تصفير)، وتبقى بيانات الأسابيع السابقة محفوظة وتعود عند اختيار أسبوع أقدم أو «منذ البداية».</p>
      <Select value={startDate || "all"} onValueChange={(v) => setStartDate(v === "all" ? "" : v)}>
        <SelectTrigger className="mt-2"><SelectValue placeholder="منذ البداية" /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">منذ البداية (كل البيانات)</SelectItem>
          {startDate && !(weeks.data ?? []).some((w) => w.starts_on === startDate) && <SelectItem value={startDate}>{startDate}</SelectItem>}
          {(weeks.data ?? []).map((w) => <SelectItem key={w.id} value={w.starts_on}>{w.label || `الأسبوع ${w.week_number}`} — {w.starts_on}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
    <div className="flex items-center justify-between rounded-md border p-3">
      <div><Label htmlFor="enc">السماح بكتابة رسالة تشجيعية اختيارية</Label><p className="mt-1 text-xs text-muted-foreground">يكتبها المعلم أو وكيل المدرسة أو الموجه الطلابي عند التسجيل، ولا تُنشأ أي رسالة تلقائية.</p></div>
      <Switch id="enc" checked={encouragement} onCheckedChange={setEncouragement} />
    </div>
    <div className="flex items-center justify-between rounded-md border p-3">
      <div><Label htmlFor="ded">حسم درجات المخالفات من نقاط السلوك الإيجابي</Label><p className="mt-1 text-xs text-muted-foreground">عند التفعيل تُخصم درجة الحسم المحددة لكل مخالفة من رصيد الطالب، ويظهر صافي النقاط في لوحة المتصدرين وملف الطالب.</p></div>
      <Switch id="ded" checked={deductViolations} onCheckedChange={setDeductViolations} />
    </div>
    <div className="rounded-md border p-3">
      <div className="flex items-center justify-between">
        <div><Label htmlFor="rank">نقاط ترتيب المعلمين في الإدخالات والمتابعة المستمرة</Label><p className="mt-1 text-xs text-muted-foreground">عند التشغيل تظهر لوحة «ترتيب المعلمين» في لوحة المتصدرين، وتُحتسب نقاط لكل إدخال ونقاط إضافية لكل يوم فيه متابعة.</p></div>
        <Switch id="rank" checked={rankingEnabled} onCheckedChange={setRankingEnabled} />
      </div>
      {rankingEnabled && <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {(Object.keys(weights) as (keyof TeacherPointWeights)[]).map((key) => <div key={key}>
          <Label className="text-xs">{teacherPointLabels[key]}</Label>
          <Input className="mt-1" type="number" min={0} max={100} value={weights[key]}
            onChange={(e) => setWeights({ ...weights, [key]: Number(e.target.value) || 0 })} />
        </div>)}
      </div>}
    </div>
    <Button className="w-full" onClick={save}>حفظ الإعدادات</Button>
  </div>;
}
