import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { DataTable, formatDate } from "@/components/shared-ui";
import { getStudentBadges } from "@/lib/badges-data";

export function StudentAchievements({
  studentId,
  rank,
}: {
  studentId: string;
  rank?: { school: number | null; total: number; classroom: number | null; classTotal: number };
}) {
  const query = useQuery({
    queryKey: ["student-badges", studentId],
    queryFn: () => getStudentBadges(studentId),
  });
  if (!query.data) return null;
  const { awards, catalog } = query.data;
  const active = awards.filter((a) => a.status === "active");
  const points = active.reduce((sum, a) => sum + a.points_granted, 0);
  const earnedIds = new Set(active.map((a) => a.badge_id));

  return (
    <section className="student-achievements-panel">
      <h3 className="mb-3 font-bold">🏅 إنجازاتي وشاراتي</h3>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(
          [
            ["نقاط الشارات", points],
            ["عدد الشارات", active.length],
            ["الترتيب على المدرسة", rank?.school ? `${rank.school} من ${rank.total}` : "—"],
            [
              "الترتيب على الفصل",
              rank?.classroom ? `${rank.classroom} من ${rank.classTotal}` : "—",
            ],
          ] as [string, string | number][]
        ).map(([label, value]) => (
          <div key={label} className="student-achievements-stat rounded-lg border bg-card p-4">
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="mt-1 text-2xl font-bold">{value}</p>
          </div>
        ))}
      </div>
      <div className="mb-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {catalog.map((b) => {
          const earned = earnedIds.has(b.id);
          return (
            <div
              key={b.id}
              className={`student-achievement-badge rounded-lg border p-4 text-center ${earned ? "border-primary bg-card" : "bg-muted/40 opacity-60"}`}
            >
              <p className="text-3xl">{earned ? b.icon : "🔒"}</p>
              <p className="mt-2 text-sm font-bold">{b.title}</p>
              <p className="text-xs text-muted-foreground">{b.points} نقطة</p>
            </div>
          );
        })}
      </div>
      <DataTable
        headers={["التاريخ", "الشارة", "النقاط", "السبب", "المانح", "الحالة"]}
        rows={awards.map((a) => [
          formatDate(a.awarded_at),
          `${a.badge_icon} ${a.badge_title}`,
          a.points_granted,
          a.reason ?? "—",
          a.is_automatic
            ? "النظام"
            : ((a.profiles as { full_name?: string } | null)?.full_name ?? "—"),
          a.status === "active" ? (
            <Badge key="s">فعّالة</Badge>
          ) : (
            <Badge key="s" variant="destructive">
              ملغاة — {a.revoke_reason ?? ""}
            </Badge>
          ),
        ])}
      />
    </section>
  );
}
