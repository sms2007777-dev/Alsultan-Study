import { Trophy, Medal, School, Users, FileBarChart, Gauge, Landmark, FileText } from "lucide-react";
import { notifySuccess } from "@/lib/action-feedback";
import { StudentWhatsAppName } from "@/components/guardian-whatsapp-button";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Eye, FileDown, Printer, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { DataTable, Loading, Module, formatDate, UnitHub } from "@/components/shared-ui";
import {
  getBadgeData,
  getSavedReports,
  periodLabels,
  periodStart,
  saveReportRecord,
  type PeriodKey,
} from "@/lib/badges-data";
import {
  getSchoolContext,
  getTeacherRankingData,
  teacherPointLabels,
  type TeacherPointWeights,
} from "@/lib/people-data";
import {
  downloadOfficialReport,
  previewOfficialReport,
  printOfficialReport,
  type OfficialReportOptions,
} from "@/lib/official-pdf";
import { DirectorateEmbedded } from "@/components/directorate-view";
import { TeacherActivityPanel } from "@/components/teacher-activity-view";

import { logicalPeriodAbsences } from "@/lib/attendance-analytics";

const medals = ["🥇", "🥈", "🥉"];

export function LeaderboardView({
  userId,
  roles,
}: {
  userId?: string | undefined;
  roles: string[];
}) {
  const queryClient = useQueryClient();
  const isAdmin = roles.some((r) =>
    [
      "main_admin",
      "principal",
      "vice_principal",
      "counselor",
      "administrative_staff",
      "activity_leader",
    ].includes(r),
  );
  const query = useQuery({ queryKey: ["badges-data"], queryFn: getBadgeData });
  const context = useQuery({ queryKey: ["school-context"], queryFn: getSchoolContext });
  const saved = useQuery({
    queryKey: ["saved-reports"],
    queryFn: getSavedReports,
    enabled: isAdmin,
  });
  const ranking = useQuery({ queryKey: ["teacher-ranking"], queryFn: getTeacherRankingData });
  const [period, setPeriod] = useState<PeriodKey>("all");
  const data = query.data;

  const stats = useMemo(() => {
    if (!data) return null;
    const start = periodStart(period);
    const awards = data.awards.filter(
      (a) => a.status === "active" && (!start || new Date(a.awarded_at) >= start),
    );
    const positives = (data.positives ?? []).filter(
      (p) => !p.is_cancelled && (!start || new Date(p.awarded_at ?? p.occurred_on) >= start),
    );
    const exams = (data.exams ?? []).filter(
      (e) => !start || new Date(e.exams?.exam_date ?? e.created_at) >= start,
    );
    const deductOn = data.deductViolations !== false;
    const violations = (data.violations ?? []).filter(
      (v) => !start || new Date(v.occurred_at) >= start,
    );
    const periodAbsences = logicalPeriodAbsences(
      (data.periodAbsences ?? []).filter((a) => !start || new Date(a.attendance_date) >= start),
    );
    const className = (id: string | null) => data.classes.find((c) => c.id === id)?.name ?? "—";
    const gradeName = (id: string | null) =>
      (data.classes.find((c) => c.id === id)?.grades as { name?: string } | null)?.name ?? "—";
    const students = data.students.map((s) => {
      const mine = awards.filter((a) => a.student_id === s.id);
      const minePositive = positives.filter((p) => p.student_id === s.id);
      const last = mine[0];
      const lastPositive = minePositive[0];
      const badgePoints = mine.reduce((sum, a) => sum + a.points_granted, 0);
      const positivePoints = minePositive.reduce((sum, p) => sum + (p.points ?? 0), 0);
      const examPoints = exams
        .filter((e) => e.student_id === s.id)
        .reduce((sum, e) => sum + e.points, 0);
      const violationDeducted = deductOn
        ? violations
            .filter((v) => v.student_id === s.id)
            .reduce((sum, v) => sum + (v.deduction_points ?? 0), 0)
        : 0;
      const myAbsences = periodAbsences.filter((a) => a.student_id === s.id);
      const absenceDeducted = deductOn
        ? myAbsences.reduce((sum, a) => sum + ((a.deduction_points ?? 0) || 1), 0)
        : 0;
      return {
        id: s.id,
        name: s.full_name,
        classId: s.class_id,
        className: className(s.class_id),
        gradeName: gradeName(s.class_id),
        points: badgePoints + positivePoints + examPoints - violationDeducted - absenceDeducted,
        badgePoints,
        positivePoints,
        examPoints,
        deducted: violationDeducted + absenceDeducted,
        violationDeducted,
        absenceDeducted,
        periodAbsences: myAbsences.length,
        badges: mine.length,
        positives: minePositive.length,
        last: last ? last.badge_title : lastPositive ? lastPositive.category : "—",
      };
    });
    const byPoints = [...students]
      .filter((s) => s.points > 0 || s.badges > 0 || s.positives > 0 || s.examPoints > 0)
      .sort((a, b) => b.points - a.points || b.badges - a.badges);
    const byBadges = [...students]
      .filter((s) => s.badges > 0)
      .sort((a, b) => b.badges - a.badges || b.points - a.points);
    const classes = data.classes
      .map((c) => {
        const members = students.filter((s) => s.classId === c.id);
        const points = members.reduce((sum, s) => sum + s.points, 0);
        return {
          id: c.id,
          name: c.name,
          grade: (c.grades as { name?: string } | null)?.name ?? "—",
          points,
          average: members.length ? Math.round((points / members.length) * 10) / 10 : 0,
          badges: members.reduce((sum, s) => sum + s.badges, 0),
          distinguished: members.filter((s) => s.points >= 50).length,
        };
      })
      .sort((a, b) => b.points - a.points);
    const badgeCounts = data.badges
      .map((b) => ({ title: b.title, count: awards.filter((a) => a.badge_id === b.id).length }))
      .sort((a, b) => b.count - a.count);
    const teachers = data.profiles
      .map((p) => ({
        name: p.full_name,
        count: awards.filter((a) => a.awarded_by === p.id && !a.is_automatic).length,
        points: awards
          .filter((a) => a.awarded_by === p.id && !a.is_automatic)
          .reduce((s, a) => s + a.points_granted, 0),
      }))
      .filter((t) => t.count > 0)
      .sort((a, b) => b.count - a.count);
    const timeline = Array.from({ length: 8 }, (_, i) => {
      const day = new Date();
      day.setDate(day.getDate() - (7 - i));
      const key = day.toISOString().slice(0, 10);
      return {
        name: new Intl.DateTimeFormat("ar-SA", { weekday: "short" }).format(day),
        شارات: awards.filter((a) => a.awarded_at.slice(0, 10) === key).length,
      };
    });
    return {
      awards,
      positives,
      students,
      byPoints,
      byBadges,
      classes,
      badgeCounts,
      teachers,
      timeline,
      totalDeducted: students.reduce((sum, s) => sum + s.deducted, 0),
      totalPoints:
        awards.reduce((sum, a) => sum + a.points_granted, 0) +
        positives.reduce((sum, p) => sum + (p.points ?? 0), 0) +
        exams.reduce((sum, e) => sum + e.points, 0) -
        students.reduce((sum, s) => sum + s.deducted, 0),
      activeStudents: new Set([
        ...awards.map((a) => a.student_id),
        ...positives.map((p) => p.student_id),
        ...exams.map((e) => e.student_id),
      ]).size,
      revoked: data.awards.filter((a) => a.status === "revoked"),
    };
  }, [data, period]);

  if (query.isLoading || !stats) return <Loading />;

  const base = {
    schoolName: context.data?.school?.name ?? "المدرسة",
    academicYear: context.data?.school?.academic_year_label ?? null,
    subtitle: `الفترة: ${periodLabels[period]}`,
  };
  async function handleReport(
    options: OfficialReportOptions,
    action: "download" | "preview" | "print" | "save",
  ) {
    try {
      if (action === "download") await downloadOfficialReport(options);
      else if (action === "preview") await previewOfficialReport(options);
      else if (action === "print") await printOfficialReport(options);
      else {
        if (!userId) throw new Error("يجب تسجيل الدخول");
        await saveReportRecord({
          title: options.title,
          reportType: "badges",
          filters: { period },
          summary: (options.summary ?? []).join(" · "),
          rowCount: options.rows.length,
          userId,
        });
        queryClient.invalidateQueries({ queryKey: ["saved-reports"] });
        notifySuccess("تم حفظ التقرير داخل المنصة");
      }
    } catch (error) {
      toast.error((error as Error).message || "تعذر إنشاء التقرير");
    }
  }
  const reportBar = (options: OfficialReportOptions) => (
    <div className="mb-4 flex flex-wrap gap-2">
      <Button onClick={() => handleReport(options, "download")}>
        <FileDown /> تحميل PDF رسمي
      </Button>
      <Button variant="outline" onClick={() => handleReport(options, "preview")}>
        <Eye /> معاينة
      </Button>
      <Button variant="outline" onClick={() => handleReport(options, "print")}>
        <Printer /> طباعة
      </Button>
      {isAdmin && (
        <Button variant="outline" onClick={() => handleReport(options, "save")}>
          <Save /> حفظ داخل المنصة
        </Button>
      )}
    </div>
  );

  const studentsReport: OfficialReportOptions = {
    ...base,
    title: "تقرير الطلاب المتصدرين في الشارات والنقاط",
    headers: ["الترتيب", "الطالب", "الصف", "الفصل", "النقاط", "عدد الشارات", "آخر شارة"],
    rows: stats.byPoints.map((s, i) => [
      i + 1,
      s.name,
      s.gradeName,
      s.className,
      s.points,
      s.badges,
      s.last,
    ]),
    summary: [
      `عدد الطلاب المشمولين: ${stats.byPoints.length}`,
      `إجمالي النقاط: ${stats.totalPoints}`,
      `إجمالي الشارات: ${stats.awards.length}`,
    ],
  };
  const classesReport: OfficialReportOptions = {
    ...base,
    title: "تقرير ترتيب الفصول في الشارات والنقاط",
    headers: [
      "الترتيب",
      "الفصل",
      "الصف",
      "مجموع النقاط",
      "متوسط النقاط",
      "عدد الشارات",
      "الطلاب المتميزون",
    ],
    rows: stats.classes.map((c, i) => [
      i + 1,
      c.name,
      c.grade,
      c.points,
      c.average,
      c.badges,
      c.distinguished,
    ]),
    summary: [`عدد الفصول: ${stats.classes.length}`],
  };
  const teachersReport: OfficialReportOptions = {
    ...base,
    title: "تقرير تفاعل المعلمين في منح الشارات",
    headers: ["المعلم", "عدد الشارات الممنوحة", "مجموع النقاط"],
    rows: stats.teachers.map((t) => [t.name, t.count, t.points]),
    summary: [`عدد المعلمين المتفاعلين: ${stats.teachers.length}`],
  };
  const revokedReport: OfficialReportOptions = {
    ...base,
    title: "تقرير الشارات الملغاة",
    headers: ["الطالب", "الشارة", "النقاط المخصومة", "سبب الإلغاء", "تاريخ الإلغاء"],
    rows: stats.revoked.map((a) => [
      data?.students.find((s) => s.id === a.student_id)?.full_name ?? "—",
      a.badge_title,
      a.points_granted,
      a.revoke_reason ?? "—",
      a.revoked_at ? formatDate(a.revoked_at) : "—",
    ]),
    summary: [`عدد الشارات الملغاة: ${stats.revoked.length}`],
  };

  const podium = stats.byPoints.slice(0, 3);
  return (
    <Module
      title="🏆 لوحة المتصدرين"
      subtitle="ترتيب الطلاب والفصول حسب نقاط الشارات مع التقارير الرسمية"
      actions={
        <div className="w-48">
          <Label className="sr-only">الفترة</Label>
          <Select value={period} onValueChange={(v) => setPeriod(v as PeriodKey)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(periodLabels).map(([v, l]) => (
                <SelectItem key={v} value={v}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      }
    >
      <UnitHub defaultValue="students" items={[
          { value: "students", label: "المتصدرون بالنقاط", icon: Trophy },
          { value: "badges", label: "الأكثر شارات", icon: Medal },
          { value: "classes", label: "ترتيب الفصول", icon: School },
          ...(ranking.data?.enabled
            ? [{ value: "staff", label: "ترتيب المعلمين", icon: Users }]
            : []),
          ...(isAdmin
            ? [{ value: "effectiveness", label: "تقرير المعلمين التفصيلي", icon: FileBarChart }]
            : []),
          ...(isAdmin ? [{ value: "admin", label: "إحصائيات المدير", icon: Gauge }] : []),
          ...(isAdmin ? [{ value: "directorate", label: "لوحة المديرية", icon: Landmark }] : []),
          ...(isAdmin ? [{ value: "reports", label: "التقارير الرسمية", icon: FileText }] : []),
        ]}>
        {(tab, setTab) => (
          <Tabs value={tab} onValueChange={setTab} dir="rtl">

        <TabsContent value="students">
          <div className="mb-6 grid gap-3 sm:grid-cols-3">
            {podium.map((s, i) => (
              <div
                key={s.id}
                className={`rounded-lg border bg-card p-5 text-center ${i === 0 ? "border-primary shadow-sm sm:-translate-y-2" : ""}`}
              >
                <p className="text-4xl">{medals[i]}</p>
                <p className="mt-2 font-black">
                  <StudentWhatsAppName
                    studentId={s.id}
                    studentName={s.name}
                    details={`نبارك للطالب تميزه وحصوله على ${s.points} نقطة و${s.badges} شارة.`}
                  />
                </p>
                <p className="text-xs text-muted-foreground">
                  {s.gradeName} — {s.className}
                </p>
                <p className="mt-2 text-2xl font-black text-primary">{s.points}</p>
                <p className="text-xs text-muted-foreground">
                  نقطة · {s.badges} شارة · {s.positives} سلوك إيجابي
                </p>
              </div>
            ))}
          </div>
          {reportBar(studentsReport)}
          <DataTable
            headers={[
              "الترتيب",
              "الطالب",
              "الصف",
              "الفصل",
              "صافي النقاط",
              "نقاط الاختبارات",
              "نقاط الشارات",
              "نقاط السلوك الإيجابي",
              "المحسوم من المخالفات",
              "المحسوم من غياب الحصص",
              "عدد الشارات",
              "آخر تكريم",
            ]}
            rows={stats.byPoints.map((s, i) => [
              i + 1,
              <StudentWhatsAppName
                key="student"
                studentId={s.id}
                studentName={s.name}
                details={`نبارك للطالب تميزه وحصوله على ${s.points} نقطة و${s.badges} شارة.\nآخر تكريم: ${s.last}`}
              />,
              s.gradeName,
              s.className,
              <Badge>{s.points}</Badge>,
              s.examPoints,
              s.badgePoints,
              s.positivePoints,
              s.violationDeducted ? `- ${s.violationDeducted}` : "—",
              s.absenceDeducted ? `- ${s.absenceDeducted} (${s.periodAbsences} حصة)` : "—",
              s.badges,
              s.last,
            ])}
          />
        </TabsContent>

        <TabsContent value="badges">
          <DataTable
            headers={["الترتيب", "الطالب", "الفصل", "عدد الشارات", "النقاط", "آخر شارة"]}
            rows={stats.byBadges.map((s, i) => [
              i + 1,
              <StudentWhatsAppName
                key="student"
                studentId={s.id}
                studentName={s.name}
                details={`نبارك للطالب حصوله على ${s.badges} شارة.\nآخر شارة: ${s.last}`}
              />,
              s.className,
              s.badges,
              s.points,
              s.last,
            ])}
          />
        </TabsContent>

        <TabsContent value="classes">
          {reportBar(classesReport)}
          <DataTable
            headers={[
              "الترتيب",
              "الفصل",
              "الصف",
              "مجموع النقاط",
              "متوسط النقاط",
              "عدد الشارات",
              "الطلاب المتميزون",
            ]}
            rows={stats.classes.map((c, i) => [
              i + 1,
              c.name,
              c.grade,
              c.points,
              c.average,
              c.badges,
              c.distinguished,
            ])}
          />
        </TabsContent>

        {ranking.data?.enabled && (
          <TabsContent value="staff">
            <StaffRanking data={ranking.data} period={period} base={base} reportBar={reportBar} />
          </TabsContent>
        )}

        {isAdmin && (
          <TabsContent value="effectiveness">
            <TeacherActivityPanel embedded />
          </TabsContent>
        )}

        {isAdmin && (
          <TabsContent value="admin">
            <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                ["إجمالي الشارات", stats.awards.length],
                ["إجمالي النقاط", stats.totalPoints],
                ["الطلاب الحاصلون", stats.activeStudents],
                ["أكثر شارة منحًا", stats.badgeCounts[0]?.title ?? "—"],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-lg border bg-card p-5">
                  <p className="text-sm text-muted-foreground">{label}</p>
                  <p className="mt-2 text-2xl font-black">{value}</p>
                </div>
              ))}
            </div>
            <div className="grid gap-5 xl:grid-cols-2">
              <div className="rounded-lg border bg-card p-5">
                <h3 className="mb-4 font-bold">نقاط الفصول</h3>
                <div className="h-72" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={stats.classes
                        .slice(0, 10)
                        .map((c) => ({ name: c.name, نقاط: c.points }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="name" />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="نقاط" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="rounded-lg border bg-card p-5">
                <h3 className="mb-4 font-bold">حركة منح الشارات</h3>
                <div className="h-72" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={stats.timeline}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="name" />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Line dataKey="شارات" stroke="var(--chart-2)" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
            <div className="mt-5 grid gap-5 xl:grid-cols-2">
              <div>
                <h3 className="mb-3 font-bold">أكثر المعلمين تفاعلًا</h3>
                <DataTable
                  headers={["المعلم", "عدد الشارات", "النقاط"]}
                  rows={stats.teachers.slice(0, 10).map((t) => [t.name, t.count, t.points])}
                />
              </div>
              <div>
                <h3 className="mb-3 font-bold">الشارات الأكثر منحًا</h3>
                <DataTable
                  headers={["الشارة", "عدد مرات المنح"]}
                  rows={stats.badgeCounts.map((b) => [b.title, b.count])}
                />
              </div>
            </div>
          </TabsContent>
        )}

        {isAdmin && (
          <TabsContent value="directorate">
            <DirectorateEmbedded />
          </TabsContent>
        )}

        {isAdmin && (
          <TabsContent value="reports">
            <div className="space-y-6">
              <div>
                <h3 className="mb-2 font-bold">تقرير المتصدرين</h3>
                {reportBar(studentsReport)}
              </div>
              <div>
                <h3 className="mb-2 font-bold">تقرير الفصول</h3>
                {reportBar(classesReport)}
              </div>
              <div>
                <h3 className="mb-2 font-bold">تقرير تفاعل المعلمين</h3>
                {reportBar(teachersReport)}
              </div>
              <div>
                <h3 className="mb-2 font-bold">تقرير الشارات الملغاة</h3>
                {reportBar(revokedReport)}
              </div>
              <div>
                <h3 className="mb-3 font-bold">التقارير المحفوظة</h3>
                <DataTable
                  headers={["العنوان", "النوع", "عدد السجلات", "الملخص", "أنشئ بواسطة", "التاريخ"]}
                  rows={(saved.data ?? []).map((r) => [
                    r.title,
                    r.report_type,
                    r.row_count,
                    r.summary ?? "—",
                    (r.profiles as { full_name?: string } | null)?.full_name ?? "—",
                    formatDate(r.created_at),
                  ])}
                />
              </div>
            </div>
          </TabsContent>
        )}
      </Tabs>
        )}
      </UnitHub>
    </Module>
  );
}

const roleLabels: Record<string, string> = {
  main_admin: "المدير الرئيسي",
  principal: "مدير المدرسة",
  vice_principal: "وكيل",
  counselor: "موجه طلابي",
  teacher: "معلم",
  administrative_staff: "إداري",
  activity_leader: "رائد نشاط",
};

function StaffRanking({
  data,
  period,
  base,
  reportBar,
}: {
  data: Awaited<ReturnType<typeof getTeacherRankingData>>;
  period: PeriodKey;
  base: { schoolName: string; academicYear: string | null; subtitle: string };
  reportBar: (options: OfficialReportOptions) => React.ReactNode;
}) {
  const rows = useMemo(() => {
    const start = periodStart(period);
    const entries = data.entries.filter((e) => !start || new Date(e.date) >= start);
    const w = data.weights;
    return data.profiles
      .map((p) => {
        const mine = entries.filter((e) => e.actor === p.id);
        const counts = (Object.keys(w) as (keyof TeacherPointWeights)[]).reduce(
          (acc, k) => {
            acc[k] =
              k === "activeDay"
                ? new Set(mine.map((e) => String(e.date).slice(0, 10))).size
                : mine.filter((e) => e.kind === k).length;
            return acc;
          },
          {} as Record<keyof TeacherPointWeights, number>,
        );
        const points = (Object.keys(w) as (keyof TeacherPointWeights)[]).reduce(
          (sum, k) => sum + counts[k] * w[k],
          0,
        );
        const role = data.roles
          .filter((r) => r.user_id === p.id)
          .map((r) => roleLabels[r.role] ?? r.role)
          .join("، ");
        return {
          id: p.id,
          name: p.full_name,
          role: role || "—",
          total: mine.length,
          counts,
          points,
        };
      })
      .filter((t) => t.total > 0)
      .sort((a, b) => b.points - a.points || b.total - a.total);
  }, [data, period]);

  const keys = Object.keys(data.weights) as (keyof TeacherPointWeights)[];
  const report: OfficialReportOptions = {
    ...base,
    title: "تقرير ترتيب المعلمين في الإدخالات والمتابعة المستمرة",
    headers: [
      "الترتيب",
      "الاسم",
      "الصفة",
      ...keys.map((k) => teacherPointLabels[k]),
      "إجمالي النقاط",
    ],
    rows: rows.map((t, i) => [i + 1, t.name, t.role, ...keys.map((k) => t.counts[k]), t.points]),
    summary: [
      `عدد المشمولين: ${rows.length}`,
      `إجمالي النقاط: ${rows.reduce((s, t) => s + t.points, 0)}`,
    ],
  };

  if (rows.length === 0)
    return <p className="text-sm text-muted-foreground">لا توجد إدخالات ضمن الفترة المختارة.</p>;
  return (
    <div>
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {rows.slice(0, 3).map((t, i) => (
          <div
            key={t.id}
            className={`rounded-lg border bg-card p-5 text-center ${i === 0 ? "border-primary shadow-sm sm:-translate-y-2" : ""}`}
          >
            <p className="text-4xl">{medals[i]}</p>
            <p className="mt-2 font-black">{t.name}</p>
            <p className="text-xs text-muted-foreground">{t.role}</p>
            <p className="mt-2 text-2xl font-black text-primary">{t.points}</p>
            <p className="text-xs text-muted-foreground">نقطة · {t.total} إدخال</p>
          </div>
        ))}
      </div>
      {reportBar(report)}
      <DataTable
        headers={[
          "الترتيب",
          "الاسم",
          "الصفة",
          ...keys.map((k) => teacherPointLabels[k]),
          "إجمالي النقاط",
        ]}
        rows={rows.map((t, i) => [
          i + 1,
          t.name,
          t.role,
          ...keys.map((k) => t.counts[k]),
          <Badge key="p">{t.points}</Badge>,
        ])}
      />
    </div>
  );
}
