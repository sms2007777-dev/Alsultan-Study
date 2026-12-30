import { StudentWhatsAppName } from "@/components/guardian-whatsapp-button";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Award, Crown, Medal, Monitor, Sparkles, Target, Trophy, Users, X } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { DataTable, Empty, Loading, Module } from "@/components/shared-ui";
import { classChallengeMilestones, getMotivationBoard } from "@/lib/people-data";

const badgeTiers = [
  {
    label: "شارة ذهبية",
    min: 100,
    className: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  },
  { label: "شارة فضية", min: 50, className: "bg-slate-500/15 text-slate-600 dark:text-slate-300" },
  {
    label: "شارة برونزية",
    min: 20,
    className: "bg-orange-500/15 text-orange-600 dark:text-orange-400",
  },
  { label: "شارة المشاركة", min: 1, className: "bg-primary/10 text-primary" },
];
const badgeFor = (points: number) => badgeTiers.find((tier) => points >= tier.min);
const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

export function useMotivationStats() {
  const board = useQuery({
    queryKey: ["motivation-board"],
    queryFn: getMotivationBoard,
    refetchInterval: 60000,
  });
  const data = board.data;
  const stats = useMemo(() => {
    if (!data) return null;
    const pointsOf = (studentId: string) =>
      data.positives.filter((p) => p.student_id === studentId).reduce((s, p) => s + p.points, 0);
    const examPointsOf = (studentId: string) =>
      data.exams
        .filter((exam) => exam.student_id === studentId)
        .reduce((sum, exam) => sum + exam.points, 0);
    const deductionOf = (studentId: string) =>
      data.violations
        .filter((v) => v.student_id === studentId)
        .reduce((s, v) => s + (v.deduction_points ?? 0), 0);

    const students = data.students.map((s) => {
      const behaviorPoints = pointsOf(s.id);
      const examPoints = examPointsOf(s.id);
      const points = behaviorPoints + examPoints;
      const deduction = deductionOf(s.id);
      return {
        id: s.id,
        name: s.full_name,
        class_id: s.class_id,
        points,
        behaviorPoints,
        examPoints,
        deduction,
        net: points - deduction,
        entries: data.positives.filter((p) => p.student_id === s.id).length,
      };
    });
    const ranked = [...students]
      .filter((s) => s.points > 0)
      .sort((a, b) => b.net - a.net || b.points - a.points);

    const classes = data.classes
      .map((c) => {
        const members = students.filter((s) => s.class_id === c.id);
        const points = members.reduce((sum, s) => sum + s.points, 0);
        const participants = members.filter((s) => s.points > 0).length;
        const completed = classChallengeMilestones.filter((m) => points >= m).length;
        const next = classChallengeMilestones.find((m) => points < m) ?? null;
        return {
          id: c.id,
          name: c.name.includes(c.grades?.name ?? "\u0000")
            ? c.name
            : `${c.grades?.name ?? ""} / ${c.name}`.trim(),
          points,
          members: members.length,
          participants,
          rate: members.length ? Math.round((participants / members.length) * 100) : 0,
          completed,
          next,
          progress: next ? Math.round((points / next) * 100) : 100,
        };
      })
      .filter((c) => c.members > 0)
      .sort((a, b) => b.points - a.points);

    const weekStart = daysAgo(7);
    const weekly = new Map<string, number>();
    for (const p of data.positives)
      if (p.occurred_on >= weekStart)
        weekly.set(p.student_id, (weekly.get(p.student_id) ?? 0) + p.points);
    for (const exam of data.exams)
      if ((exam.exams?.exam_date ?? exam.created_at).slice(0, 10) >= weekStart)
        weekly.set(exam.student_id, (weekly.get(exam.student_id) ?? 0) + exam.points);
    const starId = [...weekly.entries()].sort((a, b) => b[1] - a[1])[0];
    const star = starId
      ? { ...students.find((s) => s.id === starId[0]), weekPoints: starId[1] }
      : null;

    const totalPoints =
      data.positives.reduce((s, p) => s + p.points, 0) +
      data.exams.reduce((sum, exam) => sum + exam.points, 0);
    const participants = students.filter((s) => s.points > 0).length;
    return {
      students,
      ranked,
      classes,
      star,
      totalPoints,
      entries: data.positives.length,
      participants,
      participationRate: students.length ? Math.round((participants / students.length) * 100) : 0,
      challenges: classes.reduce((sum, c) => sum + c.completed, 0),
      attachments: data.positives.filter((p) => p.attachment_path).length,
      season: data.settings?.season_label ?? "الفصل الدراسي الحالي",
      className: (id: string | null) => classes.find((c) => c.id === id)?.name ?? "—",
    };
  }, [data]);
  return { loading: board.isLoading, stats };
}

export function MotivationBoardView() {
  const { loading, stats } = useMotivationStats();
  const [screen, setScreen] = useState(false);
  if (loading) return <Loading />;
  if (!stats)
    return (
      <Empty
        title="لا توجد بيانات تحفيز"
        subtitle="ابدأ بتسجيل السلوكيات الإيجابية لتظهر اللوحة."
      />
    );
  if (screen) return <DisplayScreen onClose={() => setScreen(false)} />;

  const chart = stats.classes.slice(0, 10).map((c) => ({ name: c.name, نقاط: c.points }));

  return (
    <Module
      title="لوحة التحفيز المدرسية"
      subtitle={`تقدم الفصول ونسبة المشاركة والتحديات المكتملة — ${stats.season}`}
      actions={
        <Button onClick={() => setScreen(true)}>
          <Monitor /> شاشة العرض
        </Button>
      }
    >
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {(
            [
              ["إجمالي نقاط التحفيز", stats.totalPoints, Sparkles],
              ["مشاركة الطلاب (لهم نقاط تحفيز)", `${stats.participationRate}% (${stats.participants} من ${stats.students.length})`, Users],
              ["التحديات المكتملة", stats.challenges, Target],
              ["مواقف موثّقة بمرفقات", stats.attachments, Award],
            ] as const
          ).map(([label, value, Icon]) => (
            <div key={label} className="student-motivation-metric rounded-lg border bg-card p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">{label}</p>
                  <p className="mt-2 text-3xl font-black">{value}</p>
                </div>
                <div className="rounded-md bg-secondary p-3 text-primary">
                  <Icon className="size-5" />
                </div>
              </div>
            </div>
          ))}
        </div>

        {stats.star?.id && (
          <div className="student-motivation-star rounded-lg border bg-card p-5">
            <div className="flex flex-wrap items-center gap-4">
              <div className="grid size-14 place-items-center rounded-full bg-primary/10 text-primary">
                <Crown className="size-7" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">نجم الأسبوع</p>
                <p className="text-2xl font-black">
                  <StudentWhatsAppName
                    studentId={stats.star.id}
                    studentName={stats.star.name ?? "طالب"}
                    details={`نبارك للطالب حصوله على لقب نجم الأسبوع بـ${stats.star.weekPoints} نقطة.`}
                  />
                </p>
              </div>
              <Badge className="mr-auto text-base">+{stats.star.weekPoints} نقطة هذا الأسبوع</Badge>
            </div>
          </div>
        )}

        <div className="grid gap-5 xl:grid-cols-2">
          <section className="student-motivation-panel rounded-lg border bg-card p-5">
            <h3 className="mb-4 font-bold">تقدم الفصول في السلوك الإيجابي</h3>
            <div className="h-72" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" hide />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="نقاط" radius={[4, 4, 0, 0]}>
                    {chart.map((_, i) => (
                      <Cell key={i} fill={`var(--chart-${(i % 5) + 1})`} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
          <section className="rounded-lg border bg-card p-5">
            <h3 className="mb-4 font-bold">أعلى عشرة طلاب في النقاط</h3>
            {stats.ranked.length === 0 ? (
              <p className="text-sm text-muted-foreground">لا توجد نقاط مسجلة بعد.</p>
            ) : (
              <ol className="space-y-2.5">
                {stats.ranked.slice(0, 10).map((s, i) => {
                  const maxPoints = stats.ranked[0]?.points || 1;
                  return (
                    <li
                      key={s.id}
                      className="flex items-center gap-3 rounded-lg border bg-background/40 p-2.5"
                    >
                      <span
                        className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-black ${i < 3 ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"}`}
                      >
                        {i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="min-w-0 text-sm font-bold">
                            <StudentWhatsAppName
                              studentId={s.id}
                              studentName={s.name}
                              details={`نبارك للطالب حصوله على ${s.points} نقطة تحفيز.`}
                            />
                          </p>
                          <p className="shrink-0 text-sm font-black text-primary">
                            {s.points}{" "}
                            <span className="text-xs font-normal text-muted-foreground">نقطة</span>
                          </p>
                        </div>
                        <div className="mt-1.5 flex items-center gap-2">
                          <Progress
                            value={Math.round((s.points / maxPoints) * 100)}
                            className="h-2 min-w-0 flex-1"
                          />
                          <span className="shrink-0 truncate text-xs text-muted-foreground">
                            {stats.className(s.class_id)}
                          </span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>

        <section className="space-y-3">
          <h3 className="font-bold">تقدم كل فصل نحو التحدي القادم</h3>
          <div className="grid gap-3 md:grid-cols-2">
            {stats.classes.map((c) => (
              <div key={c.id} className="student-motivation-class rounded-lg border bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold">{c.name}</p>
                  <Badge variant="secondary">{c.completed} تحدٍ مكتمل</Badge>
                </div>
                <Progress value={Math.min(c.progress, 100)} className="my-3" />
                <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                  <span>{c.points} نقطة</span>
                  <span>
                    المشاركون: {c.participants}/{c.members} ({c.rate}%)
                  </span>
                  <span>{c.next ? `التحدي القادم: ${c.next} نقطة` : "أكمل جميع التحديات"}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h3 className="mb-3 font-bold">جدار التميز والشارات</h3>
          <DataTable
            headers={["#", "الطالب", "الفصل", "النقاط", "الحسم", "الصافي", "الشارة"]}
            rows={stats.ranked.slice(0, 20).map((s, i) => [
              i + 1,
              <StudentWhatsAppName
                key="student"
                studentId={s.id}
                studentName={s.name}
                details={`نبارك للطالب حصوله على ${s.points} نقطة تحفيز.`}
              />,
              stats.className(s.class_id),
              <Badge key="p">+{s.points}</Badge>,
              s.deduction || "—",
              s.net,
              <span
                key="b"
                className={`rounded-md px-2 py-1 text-xs font-bold ${badgeFor(s.points)?.className ?? ""}`}
              >
                {badgeFor(s.points)?.label ?? "—"}
              </span>,
            ])}
          />
        </section>
      </div>
    </Module>
  );
}

export function DisplayScreen({ onClose }: { onClose: () => void }) {
  const { stats } = useMotivationStats();
  const [slide, setSlide] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSlide((s) => (s + 1) % 3), 12000);
    return () => clearInterval(t);
  }, []);
  if (!stats) return <Loading />;
  const top = stats.ranked.slice(0, 8);
  const chart = top.map((s) => ({ name: s.name, نقاط: s.points }));

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-background p-6 md:p-10" dir="rtl">
      <div className="mx-auto max-w-6xl space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">منصة السلطان الذكية</p>
            <h2 className="text-3xl font-black md:text-4xl">لوحة السلوك والانضباط</h2>
          </div>
          <Button variant="outline" size="icon" aria-label="إغلاق شاشة العرض" onClick={onClose}>
            <X />
          </Button>
        </div>

        {slide === 0 && (
          <div className="space-y-6">
            <div className="grid gap-4 md:grid-cols-3">
              {top.slice(0, 3).map((s, i) => (
                <div key={s.id} className="rounded-xl border bg-card p-6 text-center">
                  <div className="mx-auto grid size-16 place-items-center rounded-full bg-primary/10 text-primary">
                    {i === 0 ? (
                      <Trophy className="size-8" />
                    ) : i === 1 ? (
                      <Medal className="size-8" />
                    ) : (
                      <Award className="size-8" />
                    )}
                  </div>
                  <p className="mt-4 text-2xl font-black">{s.name}</p>
                  <p className="text-muted-foreground">{stats.className(s.class_id)}</p>
                  <p className="mt-3 text-4xl font-black text-primary">{s.points}</p>
                  <p className="text-xs text-muted-foreground">نقطة تحفيز</p>
                </div>
              ))}
            </div>
            <div className="h-80 rounded-xl border bg-card p-5" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="نقاط" fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {slide === 1 && (
          <div className="grid gap-4 md:grid-cols-2">
            {stats.classes.slice(0, 8).map((c) => (
              <div key={c.id} className="rounded-xl border bg-card p-6">
                <div className="flex items-center justify-between">
                  <p className="text-xl font-black">{c.name}</p>
                  <Badge className="text-base">{c.points} نقطة</Badge>
                </div>
                <Progress value={Math.min(c.progress, 100)} className="my-4 h-3" />
                <p className="text-sm text-muted-foreground">
                  المشاركون {c.rate}% — التحديات المكتملة {c.completed}
                </p>
              </div>
            ))}
          </div>
        )}

        {slide === 2 && (
          <div className="grid gap-4 md:grid-cols-4">
            {top.map((s) => (
              <div key={s.id} className="rounded-xl border bg-card p-6 text-center">
                <span
                  className={`inline-block rounded-md px-3 py-1 text-sm font-bold ${badgeFor(s.points)?.className ?? ""}`}
                >
                  {badgeFor(s.points)?.label ?? "—"}
                </span>
                <p className="mt-3 text-lg font-black">{s.name}</p>
                <p className="text-3xl font-black text-primary">{s.points}</p>
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-center gap-2">
          {[0, 1, 2].map((i) => (
            <button
              key={i}
              type="button"
              aria-label={`الشريحة ${i + 1}`}
              onClick={() => setSlide(i)}
              className={`size-3 rounded-full ${slide === i ? "bg-primary" : "bg-muted"}`}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
