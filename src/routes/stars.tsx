import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Award, Check, Copy, Medal, Printer, RefreshCw, Search, ShieldCheck, Sparkles, Star, Trophy, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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
      { name: "description", content: "لوحة العرض العامة لمتصدري السلوك الإيجابي: الطلاب والفصول الأعلى نقاطًا، تُحدَّث تلقائيًا." },
      { property: "og:title", content: "نجوم السلوك الإيجابي — منصة السلطان الذكية" },
      { property: "og:description", content: "تابع أبناءك المتصدرين في السلوك الإيجابي أولًا بأول." },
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

function escapeHtml(value: string | number | null | undefined) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function printCertificates(students: StarStudent[], groupLabel: string) {
  if (students.length === 0) return;
  const printWindow = window.open("", "_blank");
  if (!printWindow) return;
  printWindow.opener = null;
  const issuedOn = new Intl.DateTimeFormat("ar-SA", { dateStyle: "long" }).format(new Date());
  const certificates = students.slice(0, 10).map((student) => `
    <article class="certificate">
      <div class="corner corner-one"></div><div class="corner corner-two"></div>
      <div class="inner">
        <img class="logo" src="${window.location.origin}/icons/pwa-512.png" alt="شعار منصة السلطان الذكية" />
        <p class="school">مدرسة طارق بن زياد الابتدائية</p>
        <p class="platform">منصة السلطان الذكية</p>
        <h1>شهادة شكر وتقدير</h1>
        <div class="ornament"><span></span><b>✦</b><span></span></div>
        <p class="intro">تتشرف إدارة المدرسة بتكريم الطالب</p>
        <h2>${escapeHtml(studentDisplayName(student))}</h2>
        <p class="class-name">${escapeHtml(classLabel(student.grade_name, student.class_name))}</p>
        <p class="copy">لتفوقه ضمن <strong>${escapeHtml(groupLabel)}</strong>، وحصوله على المركز
          <strong>${escapeHtml(student.rank)}</strong> برصيد <strong>${escapeHtml(student.points)} نقطة</strong>،<br />
          تقديرًا لسلوكه الإيجابي وتميّزه، مع أطيب الأمنيات له بدوام النجاح والتألق.</p>
        <div class="footer-row">
          <div><span>تاريخ الإصدار</span><strong>${escapeHtml(issuedOn)}</strong></div>
          <div class="seal"><b>نجم</b><small>${escapeHtml(groupLabel.replace("نجوم ", ""))}</small></div>
          <div><span>وكيل المدرسة</span><strong>سلطان الخيبري</strong></div>
        </div>
      </div>
    </article>`).join("");

  printWindow.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8" />
    <title>شهادات تكريم ${escapeHtml(groupLabel)}</title>
    <style>
      @page{size:A4 landscape;margin:0}*{box-sizing:border-box}body{margin:0;background:#e9efeb;color:#17211c;font-family:"Tahoma","Arial",sans-serif}
      .toolbar{position:sticky;top:0;z-index:5;display:flex;align-items:center;justify-content:center;gap:14px;padding:12px;background:#163e31;color:#fff}.toolbar button{border:0;border-radius:7px;background:#d6a836;color:#18241d;padding:10px 24px;font:700 15px Tahoma;cursor:pointer}.toolbar span{font-size:13px}
      .certificate{position:relative;width:297mm;height:210mm;margin:14px auto;background:#fff;overflow:hidden;break-after:page;page-break-after:always;padding:12mm}.certificate:last-child{break-after:auto;page-break-after:auto}.inner{height:100%;border:2px solid #b98a24;outline:7px double #184f3d;outline-offset:-12px;padding:13mm 21mm;text-align:center;position:relative;background:linear-gradient(135deg,#fff 0%,#fbf8ee 48%,#fff 100%)}
      .corner{position:absolute;width:74mm;height:74mm;border:18px solid rgba(24,79,61,.08);transform:rotate(45deg);z-index:1}.corner-one{right:-45mm;top:-45mm}.corner-two{left:-45mm;bottom:-45mm}.logo{width:31mm;height:31mm;object-fit:contain}.school{margin:3mm 0 0;color:#174f3d;font-size:17px;font-weight:800}.platform{margin:1mm 0;color:#9b751e;font-size:12px;font-weight:700}h1{margin:5mm 0 1mm;color:#174f3d;font-size:34px} .ornament{display:flex;align-items:center;justify-content:center;gap:4mm;color:#b98a24}.ornament span{width:35mm;border-top:1px solid #b98a24}.ornament b{font-size:19px}.intro{margin:5mm 0 2mm;font-size:17px;color:#4d5b53}h2{margin:0;color:#9b751e;font-size:31px;border-bottom:1px solid #d6bf86;display:inline-block;min-width:105mm;padding:0 8mm 2mm}.class-name{margin:2mm 0 4mm;color:#355248;font-size:15px;font-weight:700}.copy{margin:0 auto;max-width:205mm;line-height:2;font-size:16px}.copy strong{color:#174f3d}.footer-row{position:absolute;right:20mm;left:20mm;bottom:14mm;display:grid;grid-template-columns:1fr auto 1fr;align-items:end;gap:16mm}.footer-row>div:not(.seal){display:flex;flex-direction:column;gap:2mm;border-top:1px solid #b98a24;padding-top:3mm}.footer-row span{font-size:12px;color:#66736c}.footer-row strong{font-size:15px}.seal{width:24mm;height:24mm;border:2px solid #b98a24;border-radius:50%;display:grid;place-content:center;color:#174f3d}.seal b{font-size:15px}.seal small{font-size:8px;color:#9b751e}
      @media print{body{background:#fff}.toolbar{display:none}.certificate{margin:0}}
    </style></head><body><div class="toolbar"><button onclick="window.print()">طباعة الشهادات</button><span>${students.slice(0, 10).length} شهادات — كل شهادة في صفحة مستقلة</span></div>${certificates}</body></html>`);
  printWindow.document.close();
}

function StarsPage() {
  const query = useQuery({ queryKey: ["public-stars"], queryFn: fetchStars, refetchInterval: 30000 });
  const [copied, setCopied] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  const [primarySearch, setPrimarySearch] = useState("");

  const top3 = useMemo(() => (query.data?.students ?? []).slice(0, 3), [query.data]);
  const rest = useMemo(() => (query.data?.students ?? []).slice(3), [query.data]);
  const classes = useMemo(() => query.data?.classes ?? [], [query.data]);
  const discipline = useMemo(() => query.data?.discipline ?? [], [query.data]);
  const searchedStudents = useMemo(() => {
    const term = normalizeArabic(studentSearch);
    if (!term) return [];
    return (query.data?.all_students ?? [])
      .filter((student) => normalizeArabic(student.full_name ?? studentDisplayName(student)).includes(term))
      .slice(0, 20);
  }, [query.data, studentSearch]);
  const totalStudents = query.data?.all_students.length ?? 0;
  const primaryLeaders = useMemo(
    () => (query.data?.primary_students ?? []).filter((student) => student.points > 0).slice(0, 30),
    [query.data],
  );
  const primaryTop3 = primaryLeaders.slice(0, 3);
  const primaryRest = primaryLeaders.slice(3);
  const searchedPrimaryStudents = useMemo(() => {
    const term = normalizeArabic(primarySearch);
    if (!term) return [];
    return (query.data?.primary_students ?? [])
      .filter((student) => normalizeArabic(student.full_name ?? studentDisplayName(student)).includes(term))
      .slice(0, 20);
  }, [query.data, primarySearch]);
  const totalPrimaryStudents = query.data?.primary_students.length ?? 0;
  const upperLeaders = useMemo(
    () => (query.data?.all_students ?? [])
      .filter((student) => (student.grade_level ?? 0) >= 4 && (student.grade_level ?? 0) <= 6 && student.points > 0)
      .map((student, index) => ({ ...student, rank: index + 1 }))
      .slice(0, 10),
    [query.data],
  );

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
    ? new Intl.DateTimeFormat("ar-SA", { dateStyle: "medium", timeStyle: "short" }).format(new Date(query.data.generated_at))
    : null;

  return (
    <div dir="rtl" className="min-h-screen bg-gradient-to-b from-amber-50 via-background to-emerald-50/60 text-foreground">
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
            لوحة الشرف لطلابنا وفصولنا المتألقة — النقاط تجمع السلوك الإيجابي والشارات والاختبارات، وتُحدَّث تلقائيًا من سجلات المدرسة لحظة بلحظة.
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
            <p>وكيل المدرسة / سلطان الخيبري</p>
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
            <p className="mt-1 text-sm text-muted-foreground">ستظهر لوحة الشرف هنا فور تسجيل أول سلوك إيجابي.</p>
          </div>
        )}

        {query.data && query.data.students.length > 0 && (
          <>
            <section aria-labelledby="student-rank-search-title">
              <div className="mb-4 text-center">
                <h2 id="student-rank-search-title" className="flex items-center justify-center gap-2 text-xl font-black sm:text-2xl">
                  <Search className="size-5 text-emerald-600 sm:size-6" /> ابحث عن ترتيبك
                </h2>
                <p className="mt-1 text-xs text-muted-foreground sm:text-sm">ابحث باسم الطالب لمعرفة مركزه من إجمالي طلاب المدرسة</p>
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
                  <div className="mt-3 overflow-hidden rounded-lg border bg-card shadow-sm" aria-live="polite">
                    <ul className="divide-y divide-border/60">
                      {searchedStudents.map((student, index) => (
                        <li key={student.student_id ?? `${student.full_name}-${index}`} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap">
                          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-emerald-100 font-black text-emerald-700">
                            {student.rank}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="break-words font-bold">{studentDisplayName(student)}</p>
                            <p className="text-xs text-muted-foreground">{classLabel(student.grade_name, student.class_name)}</p>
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
                  <div className="mt-3 rounded-lg border border-dashed bg-card px-4 py-5 text-center text-sm text-muted-foreground" aria-live="polite">
                    لم يُعثر على طالب بهذا الاسم
                  </div>
                )}
              </div>
            </section>

            {/* منصة التتويج */}
            <section aria-label="المراكز الثلاثة الأولى">
              <h2 className="mb-5 flex items-center justify-center gap-2 text-xl font-black sm:text-2xl">
                <Medal className="size-6 text-amber-500" /> منصة التتويج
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
                      <div className={`mx-auto grid place-items-center rounded-full ${first ? "size-14 bg-amber-100 text-3xl sm:size-20 sm:text-4xl" : "size-11 bg-secondary text-2xl sm:size-16 sm:text-3xl"}`}>
                        {MEDALS[idx]}
                      </div>
                      <p className={`mt-2 break-words font-black leading-snug ${first ? "text-base sm:text-xl" : "text-sm sm:text-lg"}`}>
                        {studentDisplayName(s)}
                      </p>
                      <p className="mt-0.5 break-words text-[.7rem] text-muted-foreground sm:text-xs">
                        {classLabel(s.grade_name, s.class_name)}
                      </p>
                      <p className={`mt-2 font-black text-emerald-600 ${first ? "text-2xl sm:text-4xl" : "text-xl sm:text-3xl"}`}>
                        {s.points}
                      </p>
                      <p className="text-[.65rem] text-muted-foreground sm:text-xs">نقطة</p>
                      <p className="mt-1 text-[.65rem] text-muted-foreground sm:text-[.7rem]">سلوك {s.behavior_points} · شارات {s.badge_points} · اختبارات {s.exam_points}</p>
                      <span className={`mt-2 inline-block rounded-full px-3 py-1 text-[.65rem] font-bold sm:text-xs ${first ? "bg-amber-100 text-amber-800" : "bg-secondary text-secondary-foreground"}`}>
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
                  <Star className="size-5 text-amber-500" /> قائمة المتصدرين
                </h2>
                <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
                  <ul className="divide-y divide-border/60">
                    {rest.map((s, i) => (
                      <li key={`${s.rank}-${s.first_name}-${s.class_name ?? ""}-${i}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-emerald-50/50 sm:px-5">
                        <span className={`grid size-9 shrink-0 place-items-center rounded-full text-sm font-black ${s.rank <= 10 ? "bg-emerald-100 text-emerald-700" : "bg-secondary text-secondary-foreground"}`}>
                          {s.rank}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="break-words text-sm font-bold leading-snug sm:text-base">{studentDisplayName(s)}</p>
                          <p className="break-words text-[.7rem] text-muted-foreground sm:text-xs">{classLabel(s.grade_name, s.class_name)}</p>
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
              <section aria-labelledby="primary-stars-title" className="border-y border-emerald-200 bg-emerald-50/70 py-8 sm:py-10">
                <div className="mx-auto max-w-4xl px-3 sm:px-6">
                  <div className="text-center">
                    <h2 id="primary-stars-title" className="flex items-center justify-center gap-2 text-xl font-black text-emerald-800 sm:text-2xl">
                      <Sparkles className="size-6 text-amber-500" /> نجوم الصفوف الأولية
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground sm:text-sm">متصدرو الصف الأول والثاني والثالث بترتيب مستقل</p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      <Button variant="outline" onClick={() => printCertificates(primaryLeaders.slice(0, 10), "نجوم الصفوف الأولية")}>
                        <Printer /> شهادات أول 10 في الصفوف الأولية
                      </Button>
                      {upperLeaders.length > 0 && (
                        <Button variant="outline" onClick={() => printCertificates(upperLeaders, "نجوم الصفوف العليا")}>
                          <Printer /> شهادات أول 10 في الصفوف العليا
                        </Button>
                      )}
                    </div>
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
                      <div className="mt-3 overflow-hidden rounded-lg border bg-card shadow-sm" aria-live="polite">
                        <ul className="divide-y divide-border/60">
                          {searchedPrimaryStudents.map((student, index) => (
                            <li key={student.student_id ?? `${student.full_name}-primary-${index}`} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap">
                              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-amber-100 font-black text-amber-800">{student.rank}</span>
                              <div className="min-w-0 flex-1">
                                <p className="break-words font-bold">{studentDisplayName(student)}</p>
                                <p className="text-xs text-muted-foreground">{classLabel(student.grade_name, student.class_name)}</p>
                              </div>
                              <div className="mr-[3.25rem] flex w-full items-center justify-between gap-3 sm:mr-0 sm:w-auto sm:flex-col sm:items-end">
                                <p className="text-sm font-black text-emerald-700">المركز {student.rank} من {student.total_students ?? totalPrimaryStudents}</p>
                                <p className="text-xs text-muted-foreground">{student.points} نقطة</p>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {primarySearch.trim() && searchedPrimaryStudents.length === 0 && (
                      <div className="mt-3 rounded-lg border border-dashed bg-card px-4 py-5 text-center text-sm text-muted-foreground" aria-live="polite">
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
                            <div key={student.student_id ?? `${student.rank}-${idx}`} className={`rounded-lg border bg-card text-center shadow-sm ${first ? "border-amber-300 p-4 sm:p-6" : "border-border p-3 sm:p-5"}`}>
                              <div className={`mx-auto grid place-items-center rounded-full ${first ? "size-14 bg-amber-100 text-3xl sm:size-20 sm:text-4xl" : "size-11 bg-secondary text-2xl sm:size-16 sm:text-3xl"}`}>{MEDALS[idx]}</div>
                              <p className={`mt-2 break-words font-black leading-snug ${first ? "text-base sm:text-xl" : "text-sm sm:text-lg"}`}>{studentDisplayName(student)}</p>
                              <p className="mt-0.5 break-words text-[.7rem] text-muted-foreground sm:text-xs">{classLabel(student.grade_name, student.class_name)}</p>
                              <p className={`mt-2 font-black text-emerald-700 ${first ? "text-2xl sm:text-4xl" : "text-xl sm:text-3xl"}`}>{student.points}</p>
                              <p className="text-[.65rem] text-muted-foreground sm:text-xs">نقطة</p>
                              <span className="mt-2 inline-block rounded-full bg-amber-100 px-3 py-1 text-[.65rem] font-bold text-amber-800 sm:text-xs">المركز {student.rank}</span>
                            </div>
                          );
                        })}
                      </div>

                      {primaryRest.length > 0 && (
                        <div className="mt-5 overflow-hidden rounded-lg border bg-card shadow-sm">
                          <ul className="divide-y divide-border/60">
                            {primaryRest.map((student, index) => (
                              <li key={student.student_id ?? `${student.rank}-primary-list-${index}`} className="flex items-center gap-3 px-4 py-3">
                                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-emerald-100 text-sm font-black text-emerald-700">{student.rank}</span>
                                <div className="min-w-0 flex-1">
                                  <p className="break-words text-sm font-bold sm:text-base">{studentDisplayName(student)}</p>
                                  <p className="text-[.7rem] text-muted-foreground sm:text-xs">{classLabel(student.grade_name, student.class_name)}</p>
                                </div>
                                <span className="shrink-0 rounded-full bg-amber-100 px-3 py-1 text-sm font-black text-amber-800">{student.points} نقطة</span>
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
                      <div className={`mx-auto grid place-items-center rounded-full ${first ? "size-14 bg-amber-100 text-3xl sm:size-20 sm:text-4xl" : "size-11 bg-secondary text-2xl sm:size-16 sm:text-3xl"}`}>
                        {MEDALS[idx]}
                      </div>
                      <p className={`mt-2 break-words font-black leading-snug ${first ? "text-base sm:text-xl" : "text-sm sm:text-lg"}`}>
                        {classLabel(c.grade_name, c.class_name)}
                      </p>
                      <p className={`mt-2 font-black text-emerald-600 ${first ? "text-2xl sm:text-4xl" : "text-xl sm:text-3xl"}`}>
                        {c.points}
                      </p>
                      <p className="text-[.65rem] text-muted-foreground sm:text-xs">نقطة</p>
                      <span className={`mt-2 inline-block rounded-full px-3 py-1 text-[.65rem] font-bold sm:text-xs ${first ? "bg-amber-100 text-amber-800" : "bg-secondary text-secondary-foreground"}`}>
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
                      <li key={`${c.class_name}-${c.rank}-${i}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-emerald-50/50 sm:px-5">
                        <span className={`grid size-9 shrink-0 place-items-center rounded-full text-sm font-black ${c.rank <= 10 ? "bg-emerald-100 text-emerald-700" : "bg-secondary text-secondary-foreground"}`}>
                          {c.rank}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="break-words text-sm font-bold leading-snug sm:text-base">{classLabel(c.grade_name, c.class_name)}</p>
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
              مؤشر الانضباط من 100 = الحضور (50) + السلوك والمخالفات (50)، مرتبًا من الأعلى انضباطًا.
            </p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {discipline.map((d, i) => (
                <div key={`${d.first_name}-${d.class_name ?? ""}-${i}`} className="flex items-center gap-3 rounded-xl border border-sky-100 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-sky-100 text-sky-700">
                    <ShieldCheck className="size-4.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-bold leading-snug">{studentDisplayName(d)}</p>
                    <p className="break-words text-[.7rem] text-muted-foreground">{classLabel(d.grade_name, d.class_name)}</p>
                    <p className="break-words text-[.68rem] text-muted-foreground">
                      مخالفات: {d.violation_count ?? 0} · غياب: {d.absent_days ?? 0} · حصص: {d.period_absences ?? 0} · تأخر: {d.late_count ?? 0}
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
