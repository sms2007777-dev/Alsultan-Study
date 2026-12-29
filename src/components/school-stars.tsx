import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Award, Check, Copy, Printer, Sparkles, Star, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import { DataTable, Empty, Loading, Module, SearchField } from "@/components/shared-ui";
import { getBadgeData } from "@/lib/badges-data";
import { logicalPeriodAbsences, type AttendanceAnalyticsRow } from "@/lib/attendance-analytics";
import { printStarCertificates, type CertificateStudent } from "@/lib/star-certificates";
import { getLetterhead } from "@/lib/letterhead";
import { starsGradeGroup } from "@/lib/stars-grade-groups";

/** زر نسخ رابط شاشة العرض العامة /stars لمشاركتها مع أولياء الأمور */
function CopyPublicStarsLink() {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const url = `${window.location.origin}/stars`;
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
  return (
    <Button type="button" variant="outline" size="sm" onClick={copy}>
      {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
      {copied ? "تم نسخ الرابط!" : "نسخ رابط المشاركة العامة"}
    </Button>
  );
}

/** نجوم المدرسة: ترتيب الطلاب بمجموع نقاط السلوك الإيجابي + نقاط الشارات */
export function SchoolStarsBoard({
  canPrintCertificates = false,
}: {
  canPrintCertificates?: boolean;
}) {
  const query = useQuery({
    queryKey: ["school-stars"],
    queryFn: getBadgeData,
    refetchInterval: 60000,
  });
  const letterhead = useQuery({
    queryKey: ["report-letterhead"],
    queryFn: getLetterhead,
    enabled: canPrintCertificates,
  });
  const [search, setSearch] = useState("");
  const [certificateGroup, setCertificateGroup] = useState<{
    label: string;
    students: CertificateStudent[];
  } | null>(null);
  const [schoolName, setSchoolName] = useState("");
  const [vicePrincipalName, setVicePrincipalName] = useState("");
  const [principalName, setPrincipalName] = useState("");

  const stats = useMemo(() => {
    const data = query.data;
    if (!data) return null;
    const className = (id: string | null) => {
      const c = data.classes.find((x) => x.id === id);
      if (!c) return "—";
      const grade = c.grades?.name ?? "";
      return c.name.includes(grade) ? c.name : `${grade} / ${c.name}`.trim();
    };
    const deductOn = data.deductViolations !== false;
    const periodAbsences = logicalPeriodAbsences(
      (data.periodAbsences ?? []) as AttendanceAnalyticsRow[],
    );
    const rows = data.students
      .map((s) => {
        const behavior = data.positives
          .filter((p) => p.student_id === s.id)
          .reduce((sum, p) => sum + (p.points ?? 0), 0);
        const awards = data.awards.filter((a) => a.student_id === s.id && a.status !== "revoked");
        const badgePoints = awards.reduce((sum, a) => sum + (a.points_granted ?? 0), 0);
        const examPoints = (data.exams ?? [])
          .filter((exam) => exam.student_id === s.id)
          .reduce((sum, exam) => sum + exam.points, 0);
        const violationDeducted = deductOn
          ? (data.violations ?? [])
              .filter((v) => v.student_id === s.id)
              .reduce((sum, v) => sum + (v.deduction_points ?? 0), 0)
          : 0;
        const absenceDeducted = deductOn
          ? periodAbsences
              .filter((a) => a.student_id === s.id)
              .reduce((sum, a) => sum + ((a.deduction_points ?? 0) || 1), 0)
          : 0;
        const deducted = violationDeducted + absenceDeducted;
        const studentClass = data.classes.find((item) => item.id === s.class_id);
        const gradeName = studentClass?.grades?.name ?? "";
        return {
          id: s.id,
          name: s.full_name,
          className: className(s.class_id),
          gradeName,
          behavior,
          badgePoints,
          examPoints,
          badges: awards.length,
          deducted,
          total: behavior + badgePoints + examPoints - deducted,
        };
      })
      .filter((r) => r.total > 0)
      .sort((a, b) => b.total - a.total || b.badges - a.badges);
    return {
      rows,
      totalPoints: rows.reduce((sum, r) => sum + r.total, 0),
      totalBadges: rows.reduce((sum, r) => sum + r.badges, 0),
      stars: rows.length,
      max: rows[0]?.total ?? 1,
    };
  }, [query.data]);

  if (query.isLoading) return <Loading />;
  if (!stats)
    return (
      <Empty
        title="لا توجد بيانات"
        subtitle="سجّل السلوكيات الإيجابية أو امنح الشارات لتظهر نجوم المدرسة."
      />
    );

  const term = search.trim();
  const groups = (["primary", "upper"] as const).map((group) => {
    const rows = stats.rows.filter((row) => starsGradeGroup(row.gradeName) === group);
    return {
      group,
      label: group === "primary" ? "نجوم الصفوف الأولية" : "نجوم الصفوف العليا",
      rows,
      filtered: rows
        .map((row, index) => ({ ...row, rank: index + 1 }))
        .filter((row) => !term || row.name.includes(term) || row.className.includes(term)),
      max: rows[0]?.total ?? 1,
    };
  });
  const certificateRows = (group: "primary" | "upper") =>
    stats.rows
      .filter((row) => starsGradeGroup(row.gradeName) === group)
      .slice(0, 10)
      .map((row, index) => ({
        name: row.name,
        className: row.className,
        points: row.total,
        rank: index + 1,
      }));
  const primaryCertificates = certificateRows("primary");
  const upperCertificates = certificateRows("upper");

  function openCertificates(students: typeof primaryCertificates, label: string) {
    setSchoolName(letterhead.data?.schoolName ?? "");
    setVicePrincipalName(letterhead.data?.vicePrincipalName ?? "");
    setPrincipalName(letterhead.data?.principalName ?? "");
    setCertificateGroup({ students, label });
  }

  function exportCertificates() {
    if (!certificateGroup) return;
    const values = [schoolName.trim(), vicePrincipalName.trim(), principalName.trim()];
    if (values.some((value) => value.length === 0)) {
      toast.error("أكمل اسم المدرسة واسم الوكيل واسم المدير");
      return;
    }
    if (values.some((value) => value.length > 120)) {
      toast.error("يجب ألا يتجاوز أي اسم 120 حرفًا");
      return;
    }
    const opened = printStarCertificates(certificateGroup.students, certificateGroup.label, {
      schoolName: values[0] ?? "",
      vicePrincipalName: values[1] ?? "",
      principalName: values[2] ?? "",
    });
    if (!opened) {
      toast.error("تعذر فتح الشهادات؛ اسمح بالنوافذ المنبثقة ثم أعد المحاولة");
      return;
    }
    setCertificateGroup(null);
  }

  const actions = (
    <>
      <CopyPublicStarsLink />
      {canPrintCertificates && primaryCertificates.length > 0 && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => openCertificates(primaryCertificates, "نجوم الصفوف الأولية")}
        >
          <Printer className="size-4" /> شهادات أول 10 في الصفوف الأولية
        </Button>
      )}
      {canPrintCertificates && upperCertificates.length > 0 && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => openCertificates(upperCertificates, "نجوم الصفوف العليا")}
        >
          <Printer className="size-4" /> شهادات أول 10 في الصفوف العليا
        </Button>
      )}
    </>
  );

  return (
    <Module
      title="نجوم المدرسة"
      subtitle="ترتيب الطلاب بمجموع نقاط السلوك الإيجابي والشارات والاختبارات"
      actions={actions}
    >
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {(
            [
              ["إجمالي النقاط", stats.totalPoints, Sparkles],
              ["عدد النجوم", stats.stars, Star],
              ["الشارات الممنوحة", stats.totalBadges, Award],
              ["الطلاب المسجلون", query.data?.students.length ?? 0, Users],
            ] as const
          ).map(([label, value, Icon]) => (
            <div key={label} className="student-stars-metric rounded-lg border bg-card p-5">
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

        <SearchField
          className="max-w-sm"
          value={search}
          onChange={setSearch}
          placeholder="ابحث باسم الطالب أو الفصل"
        />

        {groups.map((group) => (
          <section key={group.group} aria-label={group.label} className="space-y-4">
            <h2 className="text-xl font-black">{group.label}</h2>
            {group.rows.length > 0 && (
              <div className="grid gap-4 md:grid-cols-3">
                {group.rows.slice(0, 3).map((s, i) => (
                  <div key={s.id} className="student-stars-leader rounded-xl border bg-card p-6 text-center">
                    <div className="mx-auto grid size-14 place-items-center rounded-full bg-primary/10 text-2xl">
                      {["🥇", "🥈", "🥉"][i]}
                    </div>
                    <p className="mt-3 text-lg font-black break-words leading-snug">{s.name}</p>
                    <p className="text-xs text-muted-foreground break-words">{s.className}</p>
                    <p className="mt-2 text-3xl font-black text-primary">{s.total}</p>
                    <p className="text-xs text-muted-foreground">
                      سلوك {s.behavior} · شارات {s.badgePoints} · اختبارات {s.examPoints}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <DataTable
              headers={[
                "#",
                "الطالب",
                "الفصل",
                "نقاط السلوك الإيجابي",
                "نقاط الشارات",
                "نقاط الاختبارات",
                "عدد الشارات",
                "المحسوم",
                "المجموع",
                "التقدم",
              ]}
              rows={group.filtered.map((s) => [
                s.rank,
                <span key="n" className="break-words text-[.85rem] font-semibold leading-snug">
                  {s.name}
                </span>,
                <span key="c" className="break-words text-[.8rem] leading-snug">
                  {s.className}
                </span>,
                s.behavior,
                s.badgePoints,
                s.examPoints,
                <Badge key="b" variant="secondary">
                  {s.badges}
                </Badge>,
                <span key="d" className="text-destructive">
                  {s.deducted ? `- ${s.deducted}` : "—"}
                </span>,
                <span key="t" className="font-black text-primary">
                  {s.total}
                </span>,
                <Progress
                  key="p"
                  value={Math.round((s.total / group.max) * 100)}
                  className="h-2 min-w-24"
                />,
              ])}
            />
          </section>
        ))}
        <Dialog
          open={Boolean(certificateGroup)}
          onOpenChange={(open) => {
            if (!open) setCertificateGroup(null);
          }}
        >
          <DialogContent dir="rtl">
            <DialogHeader>
              <DialogTitle>بيانات شهادات {certificateGroup?.label}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="certificate-school">اسم المدرسة</Label>
                <Input
                  id="certificate-school"
                  className="mt-2"
                  value={schoolName}
                  onChange={(event) => setSchoolName(event.target.value)}
                  maxLength={120}
                  placeholder="اكتب اسم المدرسة"
                />
              </div>
              <div>
                <Label htmlFor="certificate-vice">اسم وكيل الشؤون التعليمية</Label>
                <Input
                  id="certificate-vice"
                  className="mt-2"
                  value={vicePrincipalName}
                  onChange={(event) => setVicePrincipalName(event.target.value)}
                  maxLength={120}
                  placeholder="اكتب اسم الوكيل"
                />
              </div>
              <div>
                <Label htmlFor="certificate-principal">اسم مدير المدرسة</Label>
                <Input
                  id="certificate-principal"
                  className="mt-2"
                  value={principalName}
                  onChange={(event) => setPrincipalName(event.target.value)}
                  maxLength={120}
                  placeholder="اكتب اسم المدير"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCertificateGroup(null)}>
                إلغاء
              </Button>
              <Button onClick={exportCertificates}>
                <Printer />
                إصدار الشهادات
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </Module>
  );
}
