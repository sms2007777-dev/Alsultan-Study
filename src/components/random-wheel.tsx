import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Dices, RotateCcw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loading, Module } from "@/components/shared-ui";
import { getStudentList, savePositiveRecord } from "@/lib/people-data";
import { gradeOrderOf } from "@/lib/school-data";

/** تاريخ اليوم بتوقيت الجهاز المحلي لتجنب إزاحة UTC */
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const ARABIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
const COLORS = ["var(--primary)", "var(--accent)", "var(--secondary)", "var(--muted)"];

export function RandomWheelView({ userId }: { userId?: string | undefined }) {
  const students = useQuery({ queryKey: ["student-list"], queryFn: getStudentList });
  const queryClient = useQueryClient();
  const [gradeId, setGradeId] = useState("all");
  const [classId, setClassId] = useState("all");
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<{ id: string; text: string } | null>(null);
  const [exclude, setExclude] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  const [awarding, setAwarding] = useState(false);
  const [awardedMsg, setAwardedMsg] = useState<string | null>(null);

  const active = (students.data ?? []).filter((s) => !s.status || s.status === "active");
  const grades = useMemo(() => {
    const m = new Map<string, string>();
    active.forEach((s) => {
      if (s.classes?.grade_id) m.set(s.classes.grade_id, s.classes.grades?.name ?? "—");
    });
    return [...m.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => gradeOrderOf(a.name) - gradeOrderOf(b.name));
  }, [active]);
  const classes = useMemo(() => {
    const m = new Map<string, string>();
    active.forEach((s) => {
      if (s.class_id && (gradeId === "all" || s.classes?.grade_id === gradeId))
        m.set(s.class_id, s.classes?.name ?? "—");
    });
    return [...m.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, "ar"));
  }, [active, gradeId]);
  const pool = active.filter(
    (s) =>
      (gradeId === "all" || s.classes?.grade_id === gradeId) &&
      (classId === "all" || s.class_id === classId),
  );
  const names = pool.filter((s) => !exclude || !picked.includes(s.id));

  /** منح نقاط (من ١ إلى ٥) للطالب الذي وقع عليه الاختيار — تُسجَّل كسلوك إيجابي فتُحتسب ضمن نجوم المدرسة */
  async function awardWinnerPoints(points: number) {
    if (!winner || !userId || awarding) return;
    setAwarding(true);
    try {
      await savePositiveRecord({
        studentId: winner.id,
        category: "العجلة العشوائية",
        description: "نقاط اختيار العجلة العشوائية",
        points,
        userId,
        occurredOn: today(),
      });
      setAwardedMsg(
        `تم منح ${ARABIC_DIGITS[points]} ${points === 1 ? "نقطة" : points === 2 ? "نقطتين" : "نقاط"} للطالب المختار وستُحتسب ضمن نجوم المدرسة.`,
      );
      await queryClient.invalidateQueries({ queryKey: ["student-list"] });
      await queryClient.invalidateQueries({ queryKey: ["positive-records"] });
      await queryClient.invalidateQueries({ queryKey: ["school-stars"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر منح النقاط");
    } finally {
      setAwarding(false);
    }
  }

  function spin() {
    if (!names.length || spinning) return;
    const idx = Math.floor(Math.random() * names.length);
    const seg = 360 / names.length;
    // المؤشر في الأعلى: نحسب الزاوية لتقع منتصف الشريحة المختارة تحته
    const target = 360 - (idx * seg + seg / 2);
    const next = rotation - (rotation % 360) + 360 * 6 + target;
    setWinner(null);
    setAwardedMsg(null);
    setSpinning(true);
    setRotation(next);
    window.setTimeout(() => {
      setSpinning(false);
      const s = names[idx]!;
      setWinner({
        id: s.id,
        text: `${s.full_name}${s.classes?.name ? ` — ${s.classes.grades?.name ?? ""} ${s.classes.name}` : ""}`,
      });
      setPicked((p) => [...p, s.id]);
    }, 5200);
  }

  if (students.isLoading) return <Loading />;
  const n = names.length;
  const seg = n ? 360 / n : 360;
  const gradient = n
    ? `conic-gradient(${names.map((_, i) => `${COLORS[i % COLORS.length]} ${i * seg}deg ${(i + 1) * seg}deg`).join(",")})`
    : "var(--muted)";

  return (
    <Module
      title="العجلة العشوائية"
      subtitle="اختر الصف ثم الفصل أو الكل، ثم أدر العجلة لاختيار طالب عشوائيًا"
    >
      <div className="mb-5 grid gap-3 rounded-lg border bg-card p-4 md:grid-cols-3">
        <div>
          <Label>الصف</Label>
          <Select
            value={gradeId}
            onValueChange={(v) => {
              setGradeId(v);
              setClassId("all");
              setPicked([]);
              setWinner(null);
            }}
          >
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الصفوف</SelectItem>
              {grades.map((g) => (
                <SelectItem key={g.id} value={g.id}>
                  {g.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>الفصل</Label>
          <Select
            value={classId}
            onValueChange={(v) => {
              setClassId(v);
              setPicked([]);
              setWinner(null);
            }}
          >
            <SelectTrigger className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل الفصول</SelectItem>
              {classes.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-end gap-2">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={exclude}
              onChange={(e) => setExclude(e.target.checked)}
            />
            عدم تكرار من تم اختياره
          </label>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setPicked([]);
              setWinner(null);
            }}
          >
            <RotateCcw className="size-4" />
            إعادة
          </Button>
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="flex flex-col items-center gap-5">
          <div className="relative size-[min(80vw,460px)]">
            <div className="absolute left-1/2 top-[-6px] z-10 -translate-x-1/2 border-x-[14px] border-t-[26px] border-x-transparent border-t-foreground" />
            <div
              className="size-full rounded-full border-8 border-card shadow-[var(--shadow-card)]"
              style={{
                background: gradient,
                transform: `rotate(${rotation}deg)`,
                transition: spinning ? "transform 5s cubic-bezier(0.17,0.67,0.12,0.99)" : "none",
              }}
            >
              {n <= 40 &&
                names.map((s, i) => (
                  <div
                    key={s.id}
                    className="absolute left-0 top-0 size-full"
                    style={{ transform: `rotate(${i * seg + seg / 2}deg)` }}
                  >
                    <span className="absolute left-1/2 top-3 max-w-[40%] -translate-x-1/2 truncate text-[11px] font-bold text-foreground [writing-mode:vertical-rl]">
                      {s.full_name.split(" ").slice(0, 2).join(" ")}
                    </span>
                  </div>
                ))}
            </div>
            <button
              type="button"
              onClick={spin}
              disabled={!n || spinning}
              className="absolute left-1/2 top-1/2 grid size-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-primary font-black text-primary-foreground shadow-lg disabled:opacity-60"
            >
              أدر
            </button>
          </div>
          <Button size="lg" onClick={spin} disabled={!n || spinning}>
            <Dices className="size-5" />
            {spinning ? "جارٍ الاختيار..." : "أدر العجلة"}
          </Button>
          {winner && (
            <div className="w-full max-w-xl rounded-lg border-2 border-primary bg-card px-6 py-4 text-center">
              <p className="text-sm text-muted-foreground">الطالب المختار</p>
              <p className="mt-1 text-2xl font-black">{winner.text}</p>
              {userId && (
                <div className="mt-4 border-t pt-3">
                  <p className="text-sm font-bold">
                    منح نقاط للطالب المختار (١ إلى ٥) وتُحتسب ضمن نجوم المدرسة
                  </p>
                  <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                    {[1, 2, 3, 4, 5].map((p) => (
                      <Button
                        key={p}
                        size="sm"
                        disabled={awarding}
                        onClick={() => awardWinnerPoints(p)}
                      >
                        <Sparkles className="size-4" />
                        منح {ARABIC_DIGITS[p]} {p === 1 ? "نقطة" : p === 2 ? "نقطتين" : "نقاط"}
                      </Button>
                    ))}
                  </div>
                  {awardedMsg && (
                    <p className="mt-2 text-sm font-bold text-primary">{awardedMsg}</p>
                  )}
                </div>
              )}
            </div>
          )}
          {!n && <p className="text-muted-foreground">لا يوجد طلاب متاحون في هذا الاختيار.</p>}
        </div>
        <div className="rounded-lg border bg-card p-4">
          <h3 className="mb-2 font-bold">الأسماء في العجلة ({n})</h3>
          <ol className="max-h-[420px] list-decimal space-y-1 overflow-auto ps-5 text-sm">
            {names.map((s) => (
              <li key={s.id}>{s.full_name}</li>
            ))}
          </ol>
        </div>
      </div>
    </Module>
  );
}
