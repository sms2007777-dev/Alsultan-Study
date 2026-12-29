import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Award,
  Check,
  Copy,
  Medal,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
  Users,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { schoolLeadership } from "@/lib/school-leadership";
import { rankStarsGroup } from "@/lib/stars-grade-groups";

/**
 * شاشة عرض عامة مستقلة «نجوم السلوك الإيجابي» — للعرض والمشاركة فقط.
 * تقرأ من دالة public_positive_stars (قراءة فقط) ولا تتيح أي تعديل.
 */

type StarStudent = {
  student_id?: string;
  full_name?: string;
  first_name: string;
  second_name: string | null;
  grade_name: string | null;
  grade_level?: number;
  class_name: string | null;
  behavior_points: number;
  badge_points: number;
  exam_points: number;
  points: number;
  rank: number;
  total_students?: number;
};

type StarClass = {
  grade_name: string | null;
  class_name: string | null;
  points: number;
  rank: number;
};

type DisciplineStar = {
  first_name: string;
  second_name: string | null;
  grade_name: string | null;
  class_name: string | null;
  absent_days?: number;
  period_absences?: number;
  late_count?: number;
  violation_count?: number;
  score?: number;
  rank?: number;
};

type StarsPayload = {
  students: StarStudent[];
  all_students: StarStudent[];
  primary_students: StarStudent[];
  classes: StarClass[];
  discipline: DisciplineStar[];
  generated_at: string;
};

async function fetchStars(): Promise<StarsPayload> {
  const { data, error } = await supabase.rpc("public_positive_stars");
  if (error) throw error;
  const payload = data as StarsPayload | null;
  return {
    students: payload?.students ?? [],
    all_students: payload?.all_students ?? [],
    primary_students: payload?.primary_students ?? [],
    classes: payload?.classes ?? [],
    discipline: payload?.discipline ?? [],
    generated_at: payload?.generated_at ?? new Date().toISOString(),
  };
}

export const Route = createFileRoute("/stars")({
  head: () => ({
    meta: [
      { title: "نجوم السلوك الإيجابي — منصة السلطان الذكية" },
      {
        name: "description",
        content:
          "لوحة العرض العامة لمتصدري السلوك الإيجابي: الطلاب والفصول الأعلى نقاطًا، تُحدَّث تلقائيًا.",
      },
      { property: "og:title", content: "نجوم السلوك الإيجابي — منصة السلطان الذكية" },
      {
        property: "og:description",
        content: "تابع أبناءك المتصدرين في السلوك الإيجابي أولًا بأول.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StarsPage,
});

const MEDALS = ["١", "٢", "٣"];
const PODIUM_ORDER = [1, 0, 2]; // الثاني يسارًا، الأول منتصفًا، الثالث يمينًا (RTL)

function studentDisplayName(s: { first_name: string; second_name: string | null }) {
  if ("full_name" in s && typeof s.full_name === "string" && s.full_name.trim()) return s.full_name;
  return [s.first_name, s.second_name].filter(Boolean).join(" ");
}

function normalizeArabic(value: string) {
  return value
    .trim()
    .toLocaleLowerCase("ar")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/\s+/g, " ");
}

function classLabel(grade: string | null, cls: string | null) {
  if (!cls) return "—";
  if (grade && !cls.includes(grade)) return `${grade} / ${cls}`;
  return cls;
}

function StarsPage() {
  const query = useQuery({
    queryKey: ["public-stars"],
    queryFn: fetchStars,
    refetchInterval: 30000,
  });
  const [copied, setCopied] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  const [primarySearch, setPrimarySearch] = useState("");

  const upperStudents = useMemo(
    () => rankStarsGroup(query.data?.all_students ?? [], "upper"),
    [query.data],
  );
  const upperLeaders = upperStudents.filter((student) => student.points > 0).slice(0, 30);
  const top3 = upperLeaders.slice(0, 3);
  const rest = upperLeaders.slice(3);
  const classes = useMemo(() => query.data?.classes ?? [], [query.data]);
  const discipline = useMemo(() => query.data?.discipline ?? [], [query.data]);
  const searchedStudents = useMemo(() => {
    const term = normalizeArabic(studentSearch);
    if (!term) return [];
    return (query.data?.all_students ?? [])
      .filter((student) =>
        normalizeArabic(student.full_name ?? studentDisplayName(student)).includes(term),
      )
      .slice(0, 20);
  }, [query.data, studentSearch]);
  const totalStudents = query.data?.all_students.length ?? 0;
  const primaryStudents = useMemo(
    () => rankStarsGroup(query.data?.all_students ?? [], "primary"),
    [query.data],
  );
  const primaryLeaders = primaryStudents.filter((student) => student.points > 0).slice(0, 30);
  const primaryTop3 = primaryLeaders.slice(0, 3);
  const primaryRest = primaryLeaders.slice(3);
  const searchedPrimaryStudents = useMemo(() => {
    const term = normalizeArabic(primarySearch);
    if (!term) return [];
    return primaryStudents
      .filter((student) =>
        normalizeArabic(student.full_name ?? studentDisplayName(student)).includes(term),
      )
      .slice(0, 20);
  }, [primaryStudents, primarySearch]);
  const totalPrimaryStudents = primaryStudents.length;
  const copyLink = async () => {
    const url = window.location.href.split(/[?#]/)[0] ?? window.location.href;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const updatedAt = query.data
    ? new Intl.DateTimeFormat("ar-SA", { dateStyle: "medium", timeStyle: "short" }).format(
        new Date(query.data.generated_at),
      )
    : null;

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-gradient-to-b from-amber-50 via-background to-emerald-50/60 text-foreground"
    >
      {/* الترويسة */}
      <header className="relative overflow-hidden bg-gradient-to-l from-emerald-700 via-emerald-600 to-teal-600 text-white">
        <div className="pointer-events-none absolute inset-0 opacity-15" aria-hidden>
          <Star className="absolute right-[8%] top-6 size-10 rotate-12" />
          <Star className="absolute left-[12%] top-16 size-6 -rotate-12" />
          <Sparkles className="absolute right-[30%] bottom-4 size-7" />
          <Trophy className="absolute left-[28%] top-8 size-8 rotate-6" />
        </div>
        <div className="relative mx-auto max-w-5xl px-4 py-10 text-center sm:py-14">
          <div className="mx-auto mb-4 grid size-16 place-items-center rounded-2xl bg-white/15 shadow-lg backdrop-blur">
            <Trophy className="size-8" />
          </div>
          <h1 className="text-3xl font-black sm:text-4xl">نجوم السلوك الإيجابي</h1>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-emerald-50 sm:text-base">
            لوحة الشرف لطلابنا وفصولنا المتألقة — النقاط تجمع السلوك الإيجابي والشارات والاختبارات،
            وتُحدَّث تلقائيًا من سجلات المدرسة لحظة بلحظة.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={copyLink}
              className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-emerald-700 shadow-md transition hover:bg-emerald-50 active:scale-95"
            >
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copied ? "تم نسخ الرابط!" : "نسخ رابط المشاركة"}
            </button>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-xs text-emerald-50">
              <RefreshCw className={`size-3.5 ${query.isFetching ? "animate-spin" : ""}`} />
              {updatedAt ? `آخر تحديث: ${updatedAt}` : "جارٍ التحديث..."}
            </span>
          </div>
          <div className="mt-4 space-y-1 text-sm font-bold text-emerald-50 sm:text-base">
            <p>مدرسة طارق بن زياد الإبتدائية</p>
            <p>مدير المدرسة / {schoolLeadership.principalName}</p>
            <p>
              {schoolLeadership.vicePrincipalTitle} / {schoolLeadership.vicePrincipalName} — مسؤول
              المنصة
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-10 px-4 py-8 sm:py-12">
        {query.isLoading && (
          <div className="grid min-h-[40vh] place-items-center">
            <div className="text-center">
              <div className="mx-auto size-10 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent" />
              <p className="mt-3 text-sm text-muted-foreground">جارٍ تحميل لوحة الشرف...</p>
            </div>
          </div>
        )}

        {query.isError && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center">
            <p className="font-bold text-red-700">تعذر تحميل البيانات حاليًا</p>
            <p className="mt-1 text-sm text-red-600">يرجى تحديث الصفحة بعد قليل.</p>
          </div>
        )}

        {query.data && query.data.students.length === 0 && (
          <div className="rounded-2xl border border-dashed border-emerald-300 bg-white/70 p-10 text-center">
            <Star className="mx-auto size-10 text-emerald-500" />
            <p className="mt-3 font-bold">لا توجد نقاط مسجلة بعد</p>
            <p className="mt-1 text-sm text-muted-foreground">
              ستظهر لوحة الشرف هنا فور تسجيل أول سلوك إيجابي.
            </p>
          </div>
        )}

        {query.data && query.data.students.length > 0 && (
          <>
            <section aria-labelledby="student-rank-search-title">
              <div className="mb-4 text-center">
                <h2
                  id="student-rank-search-title"
                  className="flex items-center justify-center gap-2 text-xl font-black sm:text-2xl"
                >
                  <Search className="size-5 text-emerald-600 sm:size-6" /> ابحث عن ترتيبك
                </h2>
                <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
                  ابحث باسم الطالب لمعرفة مركزه من إجمالي طلاب المدرسة
                </p>
              </div>
              <div className="mx-auto max-w-2xl">
                <div className="relative">
                  <Search className="pointer-events-none absolute right-3.5 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={studentSearch}
                    onChange={(event) => setStudentSearch(event.target.value)}
                    placeholder="اكتب اسم الطالب..."
                    aria-label="البحث عن طالب في نجوم المدرسة"
                    className="h-12 bg-card pr-11 text-base shadow-sm"
                  />
                </div>

                {studentSearch.trim() && searchedStudents.length > 0 && (
                  <div
                    className="mt-3 overflow-hidden rounded-lg border bg-card shadow-sm"
                    aria-live="polite"
                  >
                    <ul className="divide-y divide-border/60">
                      {searchedStudents.map((student, index) => (
                        <li
                          key={student.student_id ?? `${student.full_name}-${index}`}
                          className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap"
                        >
                          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-emerald-100 font-black text-emerald-700">
                            {student.rank}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="break-words font-bold">{studentDisplayName(student)}</p>
                            <p className="text-xs text-muted-foreground">
                              {classLabel(student.grade_name, student.class_name)}
                            </p>
                          </div>
                          <div className="mr-[3.25rem] flex w-full items-center justify-between gap-3 sm:mr-0 sm:w-auto sm:flex-col sm:items-end">
                            <p className="text-sm font-black text-emerald-700">
                              المركز {student.rank} من {student.total_students ?? totalStudents}
                            </p>
                            <p className="text-xs text-muted-foreground">{student.points} نقطة</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {studentSearch.trim() && searchedStudents.length === 0 && (
                  <div
                    className="mt-3 rounded-lg border border-dashed bg-card px-4 py-5 text-center text-sm text-muted-foreground"
                    aria-live="polite"
                  >
                    لم يُعثر على طالب بهذا الاسم
                  </div>
                )}
              </div>
            </section>

            {/* منصة التتويج */}
            <section aria-label="نجوم الصفوف العليا">
              <h2 className="mb-5 flex items-center justify-center gap-2 text-xl font-black sm:text-2xl">
                <Medal className="size-6 text-amber-500" /> نجوم الصفوف العليا
              </h2>
              <div className="grid grid-cols-3 items-end gap-2 sm:gap-4">
                {PODIUM_ORDER.map((idx) => {
                  const s = top3[idx];
                  if (!s) return <div key={idx} />;
                  const first = idx === 0;
                  return (
                    <div
                      key={s.rank}
                      className={`rounded-2xl border bg-white text-center shadow-md transition hover:-translate-y-1 ${
                        first ? "border-amber-300 p-4 sm:p-6" : "border-border/70 p-3 sm:p-5"
                      }`}
                    >
                      <div
                        className={`mx-auto grid place-items-center rounded-full ${first ? "size-14 bg-amber-100 text-3xl sm:size-20 sm:text-4xl" : "size-11 bg-secondary text-2xl sm:size-16 sm:text-3xl"}`}
                      >
                        {MEDALS[idx]}
                      </div>
                      <p
                        className={`mt-2 break-words font-black leading-snug ${first ? "text-base sm:text-xl" : "text-sm sm:text-lg"}`}
                      >
                        {studentDisplayName(s)}
                      </p>
                      <p className="mt-0.5 break-words text-[.7rem] text-muted-foreground sm:text-xs">
                        {classLabel(s.grade_name, s.class_name)}
                      </p>
                      <p
                        className={`mt-2 font-black text-emerald-600 ${first ? "text-2xl sm:text-4xl" : "text-xl sm:text-3xl"}`}
                      >
                        {s.points}
                      </p>
                      <p className="text-[.65rem] text-muted-foreground sm:text-xs">نقطة</p>
                      <p className="mt-1 text-[.65rem] text-muted-foreground sm:text-[.7rem]">
                        سلوك {s.behavior_points} · شارات {s.badge_points} · اختبارات {s.exam_points}
                      </p>
                      <span
                        className={`mt-2 inline-block rounded-full px-3 py-1 text-[.65rem] font-bold sm:text-xs ${first ? "bg-amber-100 text-amber-800" : "bg-secondary text-secondary-foreground"}`}
                      >
                        المركز {s.rank}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* بقية المتصدرين */}
            {rest.length > 0 && (
              <section aria-label="قائمة المتصدرين">
                <h2 className="mb-4 flex items-center gap-2 text-lg font-black sm:text-xl">
                  <Star className="size-5 text-amber-500" /> متصدرو الصفوف العليا
                </h2>
                <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
                  <ul className="divide-y divide-border/60">
                    {rest.map((s, i) => (
                      <li
                        key={`${s.rank}-${s.first_name}-${s.class_name ?? ""}-${i}`}
                        className="flex items-center gap-3 px-4 py-3 transition hover:bg-emerald-50/50 sm:px-5"
                      >
                        <span
                          className={`grid size-9 shrink-0 place-items-center rounded-full text-sm font-black ${s.rank <= 10 ? "bg-emerald-100 text-emerald-700" : "bg-secondary text-secondary-foreground"}`}
                        >
                          {s.rank}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="break-words text-sm font-bold leading-snug sm:text-base">
                            {studentDisplayName(s)}
                          </p>
                          <p className="break-words text-[.7rem] text-muted-foreground sm:text-xs">
                            {classLabel(s.grade_name, s.class_name)}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-amber-100 px-3 py-1 text-sm font-black text-amber-800">
                          {s.points} نقطة
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            )}

            {primaryLeaders.length > 0 && (
              <section
                aria-labelledby="primary-stars-title"
                className="border-y border-emerald-200 bg-emerald-50/70 py-8 sm:py-10"
              >
                <div className="mx-auto max-w-4xl px-3 sm:px-6">
                  <div className="text-center">
                    <h2
                      id="primary-stars-title"
                      className="flex items-center justify-center gap-2 text-xl font-black text-emerald-800 sm:text-2xl"
                    >
                      <Sparkles className="size-6 text-amber-500" /> نجوم الصفوف الأولية
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
                      متصدرو الصف الأول والثاني والثالث بترتيب مستقل
                    </p>
                  </div>

                  <div className="mx-auto mt-5 max-w-2xl">
                    <div className="relative">
                      <Search className="pointer-events-none absolute right-3.5 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        value={primarySearch}
                        onChange={(event) => setPrimarySearch(event.target.value)}
                        placeholder="ابحث عن طالب في الصفوف الأولية..."
                        aria-label="البحث في نجوم الصفوف الأولية"
                        className="h-12 bg-card pr-11 text-base shadow-sm"
                      />
                    </div>

                    {primarySearch.trim() && searchedPrimaryStudents.length > 0 && (
                      <div
                        className="mt-3 overflow-hidden rounded-lg border bg-card shadow-sm"
                        aria-live="polite"
                      >
                        <ul className="divide-y divide-border/60">
                          {searchedPrimaryStudents.map((student, index) => (
                            <li
                              key={student.student_id ?? `${student.full_name}-primary-${index}`}
                              className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap"
                            >
                              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-amber-100 font-black text-amber-800">
                                {student.rank}
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="break-words font-bold">
                                  {studentDisplayName(student)}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {classLabel(student.grade_name, student.class_name)}
                                </p>
                              </div>
                              <div className="mr-[3.25rem] flex w-full items-center justify-between gap-3 sm:mr-0 sm:w-auto sm:flex-col sm:items-end">
                                <p className="text-sm font-black text-emerald-700">
                                  المركز {student.rank} من{" "}
                                  {student.total_students ?? totalPrimaryStudents}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  {student.points} نقطة
                                </p>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {primarySearch.trim() && searchedPrimaryStudents.length === 0 && (
                      <div
                        className="mt-3 rounded-lg border border-dashed bg-card px-4 py-5 text-center text-sm text-muted-foreground"
                        aria-live="polite"
                      >
                        لم يُعثر على طالب بهذا الاسم ضمن الصفوف الأولية
                      </div>
                    )}
                  </div>

                  {!primarySearch.trim() && (
                    <>
                      <div className="mt-7 grid grid-cols-3 items-end gap-2 sm:gap-4">
                        {PODIUM_ORDER.map((idx) => {
                          const student = primaryTop3[idx];
                          if (!student) return <div key={idx} />;
                          const first = idx === 0;
                          return (
                            <div
                              key={student.student_id ?? `${student.rank}-${idx}`}
                              className={`rounded-lg border bg-card text-center shadow-sm ${first ? "border-amber-300 p-4 sm:p-6" : "border-border p-3 sm:p-5"}`}
                            >
                              <div
                                className={`mx-auto grid place-items-center rounded-full ${first ? "size-14 bg-amber-100 text-3xl sm:size-20 sm:text-4xl" : "size-11 bg-secondary text-2xl sm:size-16 sm:text-3xl"}`}
                              >
                                {MEDALS[idx]}
                              </div>
                              <p
                                className={`mt-2 break-words font-black leading-snug ${first ? "text-base sm:text-xl" : "text-sm sm:text-lg"}`}
                              >
                                {studentDisplayName(student)}
                              </p>
                              <p className="mt-0.5 break-words text-[.7rem] text-muted-foreground sm:text-xs">
                                {classLabel(student.grade_name, student.class_name)}
                              </p>
                              <p
                                className={`mt-2 font-black text-emerald-700 ${first ? "text-2xl sm:text-4xl" : "text-xl sm:text-3xl"}`}
                              >
                                {student.points}
                              </p>
                              <p className="text-[.65rem] text-muted-foreground sm:text-xs">نقطة</p>
                              <span className="mt-2 inline-block rounded-full bg-amber-100 px-3 py-1 text-[.65rem] font-bold text-amber-800 sm:text-xs">
                                المركز {student.rank}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      {primaryRest.length > 0 && (
                        <div className="mt-5 overflow-hidden rounded-lg border bg-card shadow-sm">
                          <ul className="divide-y divide-border/60">
                            {primaryRest.map((student, index) => (
                              <li
                                key={student.student_id ?? `${student.rank}-primary-list-${index}`}
                                className="flex items-center gap-3 px-4 py-3"
                              >
                                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-emerald-100 text-sm font-black text-emerald-700">
                                  {student.rank}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <p className="break-words text-sm font-bold sm:text-base">
                                    {studentDisplayName(student)}
                                  </p>
                                  <p className="text-[.7rem] text-muted-foreground sm:text-xs">
                                    {classLabel(student.grade_name, student.class_name)}
                                  </p>
                                </div>
                                <span className="shrink-0 rounded-full bg-amber-100 px-3 py-1 text-sm font-black text-amber-800">
                                  {student.points} نقطة
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </section>
            )}
          </>
        )}

        {/* الفصول المتصدرة — بنفس طريقة الطلاب المتصدرين */}
        {classes.length > 0 && (
          <>
            <section aria-label="منصة تتويج الفصول">
              <h2 className="mb-5 flex items-center justify-center gap-2 text-xl font-black sm:text-2xl">
                <Users className="size-6 text-emerald-600" /> الفصول المتصدرة
              </h2>
              <div className="grid grid-cols-3 items-end gap-2 sm:gap-4">
                {PODIUM_ORDER.map((idx) => {
                  const c = classes[idx];
                  if (!c) return <div key={idx} />;
                  const first = idx === 0;
                  return (
                    <div
                      key={`${c.class_name}-${c.rank}`}
                      className={`rounded-2xl border bg-white text-center shadow-md transition hover:-translate-y-1 ${
                        first ? "border-amber-300 p-4 sm:p-6" : "border-border/70 p-3 sm:p-5"
                      }`}
                    >
                      <div
                        className={`mx-auto grid place-items-center rounded-full ${first ? "size-14 bg-amber-100 text-3xl sm:size-20 sm:text-4xl" : "size-11 bg-secondary text-2xl sm:size-16 sm:text-3xl"}`}
                      >
                        {MEDALS[idx]}
                      </div>
                      <p
                        className={`mt-2 break-words font-black leading-snug ${first ? "text-base sm:text-xl" : "text-sm sm:text-lg"}`}
                      >
                        {classLabel(c.grade_name, c.class_name)}
                      </p>
                      <p
                        className={`mt-2 font-black text-emerald-600 ${first ? "text-2xl sm:text-4xl" : "text-xl sm:text-3xl"}`}
                      >
                        {c.points}
                      </p>
                      <p className="text-[.65rem] text-muted-foreground sm:text-xs">نقطة</p>
                      <span
                        className={`mt-2 inline-block rounded-full px-3 py-1 text-[.65rem] font-bold sm:text-xs ${first ? "bg-amber-100 text-amber-800" : "bg-secondary text-secondary-foreground"}`}
                      >
                        المركز {c.rank}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {classes.length > 3 && (
              <section aria-label="قائمة الفصول المتصدرة">
                <h2 className="mb-4 flex items-center gap-2 text-lg font-black sm:text-xl">
                  <Users className="size-5 text-emerald-600" /> قائمة الفصول المتصدرة
                </h2>
                <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
                  <ul className="divide-y divide-border/60">
                    {classes.slice(3).map((c, i) => (
                      <li
                        key={`${c.class_name}-${c.rank}-${i}`}
                        className="flex items-center gap-3 px-4 py-3 transition hover:bg-emerald-50/50 sm:px-5"
                      >
                        <span
                          className={`grid size-9 shrink-0 place-items-center rounded-full text-sm font-black ${c.rank <= 10 ? "bg-emerald-100 text-emerald-700" : "bg-secondary text-secondary-foreground"}`}
                        >
                          {c.rank}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="break-words text-sm font-bold leading-snug sm:text-base">
                            {classLabel(c.grade_name, c.class_name)}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-amber-100 px-3 py-1 text-sm font-black text-amber-800">
                          {c.points} نقطة
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            )}
          </>
        )}
        {/* نجوم الانضباط: بلا غياب وبلا مخالفات */}
        {discipline.length > 0 && (
          <section aria-label="نجوم الانضباط">
            <h2 className="mb-1 flex items-center gap-2 text-lg font-black sm:text-xl">
              <ShieldCheck className="size-5 text-sky-600" /> نجوم الانضباط
            </h2>
            <p className="mb-4 text-xs text-muted-foreground sm:text-sm">
              مؤشر الانضباط من 100 = الحضور (50) + السلوك والمخالفات (50)، مرتبًا من الأعلى
              انضباطًا.
            </p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {discipline.map((d, i) => (
                <div
                  key={`${d.first_name}-${d.class_name ?? ""}-${i}`}
                  className="flex items-center gap-3 rounded-xl border border-sky-100 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-sky-100 text-sky-700">
                    <ShieldCheck className="size-4.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-bold leading-snug">
                      {studentDisplayName(d)}
                    </p>
                    <p className="break-words text-[.7rem] text-muted-foreground">
                      {classLabel(d.grade_name, d.class_name)}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-sky-50 px-2.5 py-1 text-[.7rem] font-black text-sky-700">
                    {d.score ?? 0}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <footer className="border-t bg-white/60 py-6 text-center">
        <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <Award className="size-4 text-emerald-600" />
          مبادرة السلوك الإيجابي — شاشة عرض ومشاركة فقط، تُحدَّث تلقائيًا من منصة السلطان الذكية.
        </p>
      </footer>
    </div>
  );
}
