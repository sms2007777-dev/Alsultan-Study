import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/shared-ui";
import {
  compareClasses,
  groupSummary,
  historyText,
  nameOf,
  outcomeLabel,
  pctText,
  profileFor,
  schoolSummary,
  type OutcomeRow,
} from "@/lib/nafes-insights";
import { buildNafesReport } from "@/lib/nafes-reports";
import { levelOf, type NafesFilters, type NafesLevel, type OutcomeTrack } from "@/lib/nafes-tests";
import { ReportActions } from "./report-view";
import {
  Kpi,
  LevelBadge,
  Note,
  Panel,
  PctBar,
  Pick,
  TableWrap,
  TrendBadge,
  tableCls,
  usePaged,
  type NafesCtx,
} from "./shared";

type View = "student" | "class" | "grade" | "school";
const CAUTION =
  "تختلف الاختبارات في صعوبتها وظروف تطبيقها؛ اختلاف النسبة وحده ليس دليلًا قطعيًا على التحسن أو التراجع. الناتج غير المقاس لا يُعدّ ضعيفًا.";
const levelFill: Record<NafesLevel, string> = {
  mastered: "var(--success)",
  partial: "var(--warning)",
  support: "var(--destructive)",
};

export function CumulativeTab({ ctx }: { ctx: NafesCtx }) {
  const { data } = ctx;
  const [view, setView] = useState<View>("student");
  const [gradeId, setGradeId] = useState("");
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [studentId, setStudentId] = useState("");
  const classes = data.classes.filter((c) => !gradeId || c.gradeId === gradeId);
  const activeClass = classes.some((c) => c.id === classId) ? classId : "";
  const openStudent = (id: string) => {
    const s = data.students.find((x) => x.id === id);
    if (s) {
      setGradeId(s.gradeId);
      setClassId(s.classId);
    }
    setStudentId(id);
    setView("student");
  };

  return (
    <div className="space-y-4">
      <Panel
        title="التحليل التراكمي"
        hint="ملف دائم يجمع نتائج كل الاختبارات السابقة والقادمة دون استبدال أي نتيجة."
      >
        <Tabs value={view} onValueChange={(v) => setView(v as View)} dir="rtl">
          <TabsList className="flex h-auto flex-wrap justify-start">
            <TabsTrigger value="student">الطالب</TabsTrigger>
            <TabsTrigger value="class">الفصل</TabsTrigger>
            <TabsTrigger value="grade">الصف والمادة</TabsTrigger>
            <TabsTrigger value="school">المدرسة</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {view !== "school" && (
            <Pick
              label="الصف"
              value={gradeId}
              onChange={(v) => {
                setGradeId(v);
                setClassId("");
                setStudentId("");
              }}
              options={data.grades}
              all="كل الصفوف"
            />
          )}
          {(view === "student" || view === "class") && (
            <Pick
              label="الفصل"
              value={activeClass}
              onChange={(v) => {
                setClassId(v);
                setStudentId("");
              }}
              options={classes}
              {...(view === "student" ? { all: "كل الفصول" } : {})}
            />
          )}
          {view === "student" && (
            <StudentPick
              ctx={ctx}
              gradeId={gradeId}
              classId={activeClass}
              value={studentId}
              onChange={setStudentId}
            />
          )}
          <Pick
            label="المادة"
            value={subjectId}
            onChange={setSubjectId}
            options={data.subjects}
            all="كل المواد"
          />
        </div>
      </Panel>
      {view === "student" &&
        (studentId ? (
          <StudentView
            key={`${studentId}-${subjectId}`}
            ctx={ctx}
            studentId={studentId}
            subjectId={subjectId}
          />
        ) : (
          <Empty title="اختر الطالب" subtitle="اختر الصف والفصل ثم الطالب لعرض ملفه التراكمي." />
        ))}
      {view === "class" &&
        (activeClass ? (
          <GroupView
            ctx={ctx}
            filters={{ classId: activeClass, ...(subjectId ? { subjectId } : {}) }}
            title={`فصل ${nameOf(data.classes, activeClass)}`}
            report="class"
            openStudent={openStudent}
          />
        ) : (
          <Empty title="اختر الفصل" subtitle="اختر الصف ثم الفصل لعرض متوسط أدائه ونواتجه." />
        ))}
      {view === "grade" &&
        (gradeId && subjectId ? (
          <GroupView
            ctx={ctx}
            filters={{ gradeId, subjectId }}
            title={`${nameOf(data.grades, gradeId)} — ${nameOf(data.subjects, subjectId)}`}
            report="grade"
            openStudent={openStudent}
            compare
          />
        ) : (
          <Empty title="اختر الصف والمادة" subtitle="لمقارنة الفصول وترتيب النواتج حسب الإتقان." />
        ))}
      {view === "school" && <SchoolView ctx={ctx} filters={subjectId ? { subjectId } : {}} />}
      <Note>{CAUTION}</Note>
    </div>
  );
}

function StudentPick({
  ctx,
  gradeId,
  classId,
  value,
  onChange,
}: {
  ctx: NafesCtx;
  gradeId: string;
  classId: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const list = ctx.data.students
    .filter((s) => (!gradeId || s.gradeId === gradeId) && (!classId || s.classId === classId))
    .sort((a, b) => a.name.localeCompare(b.name, "ar"));
  return (
    <Pick
      label="الطالب"
      value={list.some((s) => s.id === value) ? value : ""}
      onChange={onChange}
      options={list.map((s) => ({ id: s.id, name: `${s.name} — ${s.className} (${s.number})` }))}
      placeholder={list.length ? "اختر الطالب" : "لا يوجد طلاب"}
    />
  );
}

function StudentView({
  ctx,
  studentId,
  subjectId,
}: {
  ctx: NafesCtx;
  studentId: string;
  subjectId: string;
}) {
  const { data } = ctx;
  const student = data.students.find((s) => s.id === studentId);
  const profile = useMemo(
    () => profileFor(data, studentId, subjectId || undefined),
    [data, studentId, subjectId],
  );
  const [track, setTrack] = useState<OutcomeTrack | null>(null);
  const chart = profile.tests
    .filter((t) => t.pct !== null)
    .map((t) => ({ name: t.title, date: t.date, pct: t.pct }));
  const params = { studentId, ...(subjectId ? { subjectId } : {}) };
  if (!profile.tests.length)
    return (
      <Empty
        title="لا توجد نتائج"
        subtitle={`لم يُرصد للطالب ${student?.name ?? ""} أي اختبار${subjectId ? " في هذه المادة" : ""} بعد.`}
      />
    );
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi label="الاختبارات" value={profile.tests.length} />
        <Kpi label="متوسط النسبة" value={pctText(profile.averagePct)} tone="success" />
        <Kpi label="نواتج تحسن فيها" value={profile.improved.length} tone="success" />
        <Kpi
          label="نواتج تراجع فيها"
          value={profile.declined.length}
          tone={profile.declined.length ? "danger" : "muted"}
        />
        <Kpi
          label="ضعف متكرر"
          value={profile.repeatedWeak.length}
          tone={profile.repeatedWeak.length ? "danger" : "muted"}
        />
        <Kpi label="نواتج لم تُقَس" value={profile.unmeasuredOutcomeIds.length} tone="muted" />
      </div>
      <Panel
        title={`اختبارات ${student?.name ?? "الطالب"}`}
        hint={`${nameOf(data.grades, student?.gradeId)} · ${student?.className ?? ""}`}
        actions={<ReportActions build={() => buildNafesReport("cumulative", data, params)} />}
      >
        {chart.length > 1 && (
          <div className="mb-4 h-52" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chart} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} width={32} />
                <Tooltip
                  formatter={(v) => [`${String(v)}٪`, "النسبة"]}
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
        )}
        <TableWrap>
          <table className={`${tableCls} min-w-[620px]`}>
            <thead>
              <tr>
                <th className="w-28">التاريخ</th>
                <th>الاختبار</th>
                <th className="w-24">المادة</th>
                <th className="w-24">الدرجة</th>
                <th className="w-44">النسبة</th>
                <th className="w-24">نمط الرصد</th>
              </tr>
            </thead>
            <tbody>
              {profile.tests.map((t) => (
                <tr key={t.testId}>
                  <td className="tabular-nums">{t.date}</td>
                  <td className="font-medium">{t.title}</td>
                  <td>{nameOf(data.subjects, t.subjectId)}</td>
                  <td className="tabular-nums">
                    {t.isAbsent ? "غائب" : t.score === null ? "—" : `${t.score} / ${t.total}`}
                  </td>
                  <td>
                    {t.pct === null ? (
                      <span className="text-xs text-muted-foreground">—</span>
                    ) : (
                      <PctBar pct={t.pct} settings={data.settings} />
                    )}
                  </td>
                  <td className="text-xs">
                    {t.mode === "detailed" ? "تفصيلي" : "إجمالي — بلا نواتج"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </Panel>
      <Panel
        title="تطور الطالب في نواتج التعلم"
        hint="كل ناتج بنتائجه عبر الاختبارات المتعاقبة من الأقدم إلى الأحدث."
        actions={<ReportActions build={() => buildNafesReport("strengths", data, params)} />}
      >
        {!profile.tracks.length ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            لا توجد نواتج مقيسة تفصيليًا لهذا الطالب؛ الاختبارات المرصودة إجماليًا لا تُظهر إتقان
            النواتج.
          </p>
        ) : (
          <TableWrap>
            <table className={`${tableCls} min-w-[820px]`}>
              <thead>
                <tr>
                  <th className="w-20">الرمز</th>
                  <th>ناتج التعلم</th>
                  <th className="w-16">القياسات</th>
                  <th>النتائج بالترتيب الزمني</th>
                  <th className="w-28">الاتجاه</th>
                  <th className="w-28">المستوى الحالي</th>
                  <th className="w-20" />
                </tr>
              </thead>
              <tbody>
                {[...profile.tracks]
                  .sort((a, b) => a.lastPct - b.lastPct)
                  .map((t) => {
                    const l = outcomeLabel(data, t.outcomeId);
                    return (
                      <tr
                        key={t.outcomeId}
                        className={t.repeatedWeak ? "bg-destructive/5" : undefined}
                      >
                        <td className="font-bold tabular-nums">{l.code}</td>
                        <td>
                          {l.title}
                          {t.repeatedWeak && (
                            <span className="block text-xs font-bold text-destructive">
                              ضعف متكرر
                            </span>
                          )}
                        </td>
                        <td className="tabular-nums">{t.times}</td>
                        <td className="tabular-nums" dir="rtl">
                          {historyText(t)}
                        </td>
                        <td>
                          <TrendBadge trend={t.trend} change={t.change} />
                        </td>
                        <td>
                          <LevelBadge level={t.level} />
                        </td>
                        <td>
                          {t.times > 1 && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setTrack(track?.outcomeId === t.outcomeId ? null : t)}
                            >
                              {track?.outcomeId === t.outcomeId ? "إخفاء" : "المنحنى"}
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </TableWrap>
        )}
        {track && (
          <div className="mt-4 rounded-lg border p-3">
            <p className="mb-2 text-sm font-bold">
              منحنى تطور: {outcomeLabel(data, track.outcomeId).code} —{" "}
              {outcomeLabel(data, track.outcomeId).title}
            </p>
            <div className="h-48" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={track.measures.map((m) => ({ name: m.title, date: m.date, pct: m.pct }))}
                  margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} width={32} />
                  <Tooltip
                    formatter={(v) => [`${String(v)}٪`, "نسبة الناتج"]}
                    labelFormatter={(_l, items) =>
                      String((items[0]?.payload as { name?: string } | undefined)?.name ?? "")
                    }
                  />
                  <Line
                    type="monotone"
                    dataKey="pct"
                    stroke="var(--chart-2)"
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              مقدار التغير من أول قياس إلى آخر قياس: {track.change > 0 ? "+" : ""}
              {track.change} نقطة مئوية.
            </p>
          </div>
        )}
        {profile.unmeasuredOutcomeIds.length > 0 && (
          <details className="mt-3 rounded-lg border p-3 text-sm">
            <summary className="cursor-pointer font-bold">
              نواتج لم تُقَس بعد ({profile.unmeasuredOutcomeIds.length}) — لا تُعدّ ضعفًا
            </summary>
            <ul className="mt-2 space-y-1 text-muted-foreground">
              {profile.unmeasuredOutcomeIds.map((id) => {
                const l = outcomeLabel(data, id);
                return (
                  <li key={id}>
                    <b className="text-foreground">{l.code}</b> — {l.title}
                  </li>
                );
              })}
            </ul>
          </details>
        )}
      </Panel>
    </>
  );
}

function OutcomeTable({ ctx, rows }: { ctx: NafesCtx; rows: OutcomeRow[] }) {
  if (!rows.length)
    return (
      <p className="py-4 text-center text-sm text-muted-foreground">
        لا توجد نواتج مقيسة تفصيليًا ضمن هذا النطاق.
      </p>
    );
  return (
    <TableWrap>
      <table className={`${tableCls} min-w-[760px]`}>
        <thead>
          <tr>
            <th className="w-20">الرمز</th>
            <th>ناتج التعلم</th>
            <th className="w-16">الطلاب</th>
            <th className="w-44">نسبة الإتقان</th>
            <th className="w-16">متقن</th>
            <th className="w-16">متوسط</th>
            <th className="w-24">يحتاج دعمًا</th>
            <th className="w-24">ضعف متكرر</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((o) => (
            <tr key={o.outcomeId}>
              <td className="font-bold tabular-nums">{o.code}</td>
              <td>
                {o.title}
                {o.domain && (
                  <span className="block text-xs text-muted-foreground">{o.domain}</span>
                )}
              </td>
              <td className="tabular-nums">{o.students}</td>
              <td>
                <PctBar pct={o.masteryPct} settings={ctx.data.settings} />
              </td>
              <td className="tabular-nums text-success">{o.mastered}</td>
              <td className="tabular-nums">{o.partial}</td>
              <td className="tabular-nums text-destructive">{o.support}</td>
              <td className="tabular-nums">{o.repeatedWeak}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  );
}

function GroupView({
  ctx,
  filters,
  title,
  report,
  openStudent,
  compare = false,
}: {
  ctx: NafesCtx;
  filters: NafesFilters;
  title: string;
  report: "class" | "grade";
  openStudent: (id: string) => void;
  compare?: boolean;
}) {
  const { data } = ctx;
  const g = useMemo(() => groupSummary(data, filters), [data, filters]);
  const classes = useMemo(
    () => (compare ? compareClasses(data, filters) : []),
    [compare, data, filters],
  );
  const students = useMemo(
    () => [...g.students].sort((a, b) => (a.averagePct ?? 0) - (b.averagePct ?? 0)),
    [g.students],
  );
  const paged = usePaged(students);
  if (!g.participants)
    return (
      <Empty
        title="لا توجد نتائج"
        subtitle="لم تُرصد نتائج ضمن هذا النطاق بعد، أو لا تملك صلاحية الاطلاع عليها."
      />
    );
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label="الاختبارات" value={g.tests.length} />
        <Kpi label="الطلاب المشاركون" value={g.participants} />
        <Kpi label="متوسط الأداء" value={pctText(g.averagePct)} tone="success" />
        <Kpi label="متوسط إتقان النواتج" value={pctText(g.masteryPct)} tone="success" />
        <Kpi
          label="يحتاجون دعمًا"
          value={g.students.filter((s) => s.support > 0).length}
          tone="danger"
        />
      </div>
      {compare && classes.length > 0 && (
        <Panel title="مقارنة الفصول">
          <div className="mb-4 h-52" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={classes.map((c) => ({ name: c.name, pct: c.averagePct ?? 0 }))}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} width={32} />
                <Tooltip formatter={(v) => [`${String(v)}٪`, "متوسط الأداء"]} />
                <Bar dataKey="pct" radius={[4, 4, 0, 0]}>
                  {classes.map((c) => (
                    <Cell
                      key={c.classId}
                      fill={levelFill[levelOf(c.averagePct ?? 0, data.settings)]}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <TableWrap>
            <table className={`${tableCls} min-w-[620px]`}>
              <thead>
                <tr>
                  <th>الفصل</th>
                  <th className="w-24">المشاركون</th>
                  <th className="w-44">متوسط الأداء</th>
                  <th className="w-44">إتقان النواتج</th>
                  <th className="w-24">يحتاجون دعمًا</th>
                  <th>أضعف ناتج</th>
                </tr>
              </thead>
              <tbody>
                {classes.map((c) => (
                  <tr key={c.classId}>
                    <td className="font-medium">{c.name}</td>
                    <td className="tabular-nums">{c.participants}</td>
                    <td>
                      <PctBar pct={c.averagePct} settings={data.settings} />
                    </td>
                    <td>
                      <PctBar pct={c.masteryPct} settings={data.settings} />
                    </td>
                    <td className="tabular-nums text-destructive">{c.support}</td>
                    <td className="tabular-nums">{c.weakest}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </Panel>
      )}
      <Panel
        title={`نواتج التعلم — ${title}`}
        hint="مرتبة من الأضعف إلى الأقوى وفق آخر قياس لكل طالب."
        actions={<ReportActions build={() => buildNafesReport(report, data, filters)} />}
      >
        <OutcomeTable ctx={ctx} rows={g.outcomes} />
      </Panel>
      <Panel title={`الطلاب (${students.length})`} hint="اضغط اسم الطالب لفتح ملفه التراكمي.">
        {paged.controls}
        <TableWrap>
          <table className={`${tableCls} min-w-[640px]`}>
            <thead>
              <tr>
                <th className="w-12">م</th>
                <th>الطالب</th>
                <th className="w-24">الفصل</th>
                <th className="w-20">الاختبارات</th>
                <th className="w-44">متوسط النسبة</th>
                <th className="w-20">متقنة</th>
                <th className="w-24">تحتاج دعمًا</th>
                <th className="w-24">ضعف متكرر</th>
              </tr>
            </thead>
            <tbody>
              {paged.rows.map((s, i) => (
                <tr key={s.studentId}>
                  <td className="tabular-nums text-muted-foreground">{paged.start + i + 1}</td>
                  <td>
                    <button
                      type="button"
                      className="font-medium text-primary underline-offset-4 hover:underline"
                      onClick={() => openStudent(s.studentId)}
                    >
                      {s.name}
                    </button>
                  </td>
                  <td>{s.className}</td>
                  <td className="tabular-nums">{s.tests}</td>
                  <td>
                    <PctBar pct={s.averagePct} settings={data.settings} />
                  </td>
                  <td className="tabular-nums text-success">{s.mastered}</td>
                  <td className="tabular-nums text-destructive">{s.support}</td>
                  <td className="tabular-nums">{s.repeatedWeak}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
        {paged.controls}
      </Panel>
    </>
  );
}

function SchoolView({ ctx, filters }: { ctx: NafesCtx; filters: NafesFilters }) {
  const { data } = ctx;
  const rows = useMemo(() => schoolSummary(data, filters), [data, filters]);
  const all = useMemo(() => groupSummary(data, filters), [data, filters]);
  if (!rows.length) return <Empty title="لا توجد نتائج" subtitle="لم تُرصد نتائج بعد." />;
  return (
    <>
      <Panel
        title="مؤشرات المدرسة حسب الصف والمادة"
        actions={<ReportActions build={() => buildNafesReport("executive", data, filters)} />}
      >
        <TableWrap>
          <table className={`${tableCls} min-w-[680px]`}>
            <thead>
              <tr>
                <th>الصف</th>
                <th>المادة</th>
                <th className="w-24">الاختبارات</th>
                <th className="w-24">المشاركون</th>
                <th className="w-44">متوسط الأداء</th>
                <th className="w-44">إتقان النواتج</th>
                <th className="w-24">يحتاجون دعمًا</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.gradeId}-${r.subjectId}`}>
                  <td className="font-medium">{r.grade}</td>
                  <td>{r.subject}</td>
                  <td className="tabular-nums">{r.tests}</td>
                  <td className="tabular-nums">{r.participants}</td>
                  <td>
                    <PctBar pct={r.averagePct} settings={data.settings} />
                  </td>
                  <td>
                    <PctBar pct={r.masteryPct} settings={data.settings} />
                  </td>
                  <td className="tabular-nums text-destructive">{r.support}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </Panel>
      <Panel title="نواتج التعلم على مستوى المدرسة" hint="مرتبة من الأضعف إلى الأقوى.">
        <OutcomeTable ctx={ctx} rows={all.outcomes} />
      </Panel>
    </>
  );
}
