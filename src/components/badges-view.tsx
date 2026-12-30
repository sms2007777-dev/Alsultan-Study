import { ClipboardList, Search } from "lucide-react";
import { notifySuccess } from "@/lib/action-feedback";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Award,
  FileSpreadsheet,
  Medal,
  Pencil,
  Plus,
  Printer,
  Settings2,
  Sparkles,
  Undo2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { DataTable, Empty, Loading, Module, SearchField, formatDate, UnitHub } from "@/components/shared-ui";
import { printFontHead } from "@/lib/print-font";
import { officialLetterheadCss, officialLetterheadHtml } from "@/lib/print-letterhead-html";
import { getMyAssignedClasses } from "@/lib/people-data";
import { sortGradeNames } from "@/lib/school-data";
import {
  assignBadgeRanks,
  awardBadge,
  deleteAutoRule,
  getBadgeData,
  revokeBadge,
  saveAutoRule,
  saveBadge,
  setBadgeActive,
  setBadgeQuickAward,
  setQuickBadgeEnabled,
  updateStudentBadge,
  type BadgeRow,
  type StudentBadgeRow,
} from "@/lib/badges-data";

export function BadgesView({ userId, roles }: { userId?: string | undefined; roles: string[] }) {
  const queryClient = useQueryClient();
  const canManage = roles.some((r) => ["main_admin", "principal", "vice_principal"].includes(r));
  const isTeacherOnly = !canManage && roles.includes("teacher");
  const query = useQuery({ queryKey: ["badges-data"], queryFn: getBadgeData });
  const assigned = useQuery({
    queryKey: ["my-classes", userId],
    queryFn: () => getMyAssignedClasses(userId!),
    enabled: !!userId && isTeacherOnly,
  });
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["badges-data"] });
    queryClient.invalidateQueries({ queryKey: ["student-profile"] });
  };

  const data = query.data;
  const allowedClassIds = useMemo(
    () => new Set((assigned.data ?? []).map((a) => a.class_id)),
    [assigned.data],
  );
  const students = useMemo(
    () =>
      (data?.students ?? []).filter(
        (s) => !isTeacherOnly || (s.class_id && allowedClassIds.has(s.class_id)),
      ),
    [data, isTeacherOnly, allowedClassIds],
  );
  const className = (id: string | null) => data?.classes.find((c) => c.id === id)?.name ?? "—";
  const personName = (id: string | null) =>
    data?.profiles.find((p) => p.id === id)?.full_name ?? "—";
  const studentName = (id: string) => data?.students.find((s) => s.id === id)?.full_name ?? "طالب";
  const gradeName = (id: string | null) =>
    data?.classes.find((c) => c.id === id)?.grades?.name ?? "—";

  const grades = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const c of data?.classes ?? []) {
      if (c.grade_id && !map.has(c.grade_id)) {
        map.set(c.grade_id, { id: c.grade_id, name: c.grades?.name ?? c.name });
      }
    }
    return sortGradeNames(Array.from(map.values()), (g) => g.name);
  }, [data?.classes]);

  const [selectedGradeId, setSelectedGradeId] = useState("");
  const [selectedClassId, setSelectedClassId] = useState("");
  const [recGrade, setRecGrade] = useState("all");
  const [recClass, setRecClass] = useState("all");
  const [recSearch, setRecSearch] = useState("");
  const [search, setSearch] = useState("");

  const classById = useMemo(
    () => new Map((data?.classes ?? []).map((c) => [c.id, c])),
    [data?.classes],
  );
  const classOptions = useMemo(
    () => (data?.classes ?? []).filter((c) => !selectedGradeId || c.grade_id === selectedGradeId),
    [data?.classes, selectedGradeId],
  );
  const recClassOptions = useMemo(
    () => (data?.classes ?? []).filter((c) => recGrade === "all" || c.grade_id === recGrade),
    [data?.classes, recGrade],
  );
  const [studentId, setStudentId] = useState("");
  const [badgeId, setBadgeId] = useState("");
  const [reason, setReason] = useState("");
  const [celebrate, setCelebrate] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<StudentBadgeRow | null>(null);
  const [revokeReason, setRevokeReason] = useState("");
  const [editAward, setEditAward] = useState<StudentBadgeRow | null>(null);
  const [awardBadgeId, setAwardBadgeId] = useState("");
  const [awardPoints, setAwardPoints] = useState(0);
  const [awardReason, setAwardReason] = useState("");
  const [editing, setEditing] = useState<Partial<BadgeRow> | null>(null);
  const [rule, setRule] = useState<Record<string, unknown> | null>(null);

  // ===== الرصد السريع للشارات =====
  const quickEnabled = data?.quickBadgeEnabled ?? true;
  const quickBadges = useMemo(
    () => (data?.badges ?? []).filter((b) => b.is_active && (b.quick_award_enabled ?? true)),
    [data?.badges],
  );
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickGrade, setQuickGrade] = useState("all");
  const [quickClass, setQuickClass] = useState("all");
  const [quickSearch, setQuickSearch] = useState("");
  const [quickBadgeId, setQuickBadgeId] = useState("");
  const [quickReason, setQuickReason] = useState("");
  const [quickIds, setQuickIds] = useState<string[]>([]);
  const [quickBusy, setQuickBusy] = useState(false);
  const [quickStatus, setQuickStatus] = useState<
    Record<string, { state: "saving" | "done" | "error"; error?: string }>
  >({});

  const quickClassOptions = useMemo(
    () => (data?.classes ?? []).filter((c) => quickGrade === "all" || c.grade_id === quickGrade),
    [data?.classes, quickGrade],
  );
  const quickStudents = useMemo(
    () =>
      students.filter((s) => {
        const cls = s.class_id ? classById.get(s.class_id) : undefined;
        if (quickGrade !== "all" && cls?.grade_id !== quickGrade) return false;
        if (quickClass !== "all" && s.class_id !== quickClass) return false;
        if (
          quickSearch &&
          !s.full_name.includes(quickSearch) &&
          !(s.student_number ?? "").includes(quickSearch)
        )
          return false;
        return true;
      }),
    [students, quickGrade, quickClass, quickSearch, classById],
  );

  const runQuickAward = async (ids: string[]) => {
    const badge = quickBadges.find((b) => b.id === quickBadgeId);
    if (!badge) {
      toast.error("اختر الشارة");
      return;
    }
    if (!quickReason.trim()) {
      toast.error("سبب المنح إلزامي");
      return;
    }
    if (!userId) {
      toast.error("يجب تسجيل الدخول");
      return;
    }
    if (!ids.length) {
      toast.error("حدد طالبًا واحدًا على الأقل");
      return;
    }
    setQuickBusy(true);
    let ok = 0;
    let failed = 0;
    for (const id of ids) {
      setQuickStatus((p) => ({ ...p, [id]: { state: "saving" } }));
      try {
        await awardBadge({ studentId: id, badge, reason: quickReason, userId });
        setQuickStatus((p) => ({ ...p, [id]: { state: "done" } }));
        ok++;
      } catch (e) {
        setQuickStatus((p) => ({ ...p, [id]: { state: "error", error: (e as Error).message } }));
        failed++;
      }
    }
    setQuickBusy(false);
    refresh();
    if (ok) notifySuccess(`${badge.icon} تم منح «${badge.title}» لـ ${ok} طالب`);
    if (failed) toast.error(`تعذر حفظ ${failed} سجل — استخدم إعادة المحاولة`);
  };
  const quickFailedIds: string[] = Object.entries(quickStatus)
    .filter(([, v]) => v.state === "error")
    .map(([k]) => k);
  const quickDoneIds: string[] = Object.entries(quickStatus)
    .filter(([, v]) => v.state === "done")
    .map(([k]) => k);

  const grant = useMutation({
    mutationFn: async () => {
      const badge = data?.badges.find((b) => b.id === badgeId);
      if (!studentId || !badge) throw new Error("اختر الطالب والشارة");
      if (!reason.trim()) throw new Error("سبب المنح إلزامي — اكتب الموقف أو السبب");
      if (!userId) throw new Error("يجب تسجيل الدخول");
      await awardBadge({ studentId, badge, reason, userId });
      return badge;
    },
    onSuccess: (badge) => {
      setCelebrate(
        `${badge.icon} تم منح «${badge.title}» للطالب ${studentName(studentId)} (+${badge.points} نقطة)`,
      );
      notifySuccess(`${badge.icon} أحسنت! تم منح الشارة بنجاح`);
      setReason("");
      setBadgeId("");
      refresh();
      setTimeout(() => setCelebrate(null), 6000);
    },
    onError: (error: Error) => toast.error(error.message || "تعذر منح الشارة"),
  });

  const revoke = useMutation({
    mutationFn: async () => {
      if (!revoking) return;
      await revokeBadge(revoking.id, revokeReason);
    },
    onSuccess: () => {
      notifySuccess("تم إلغاء الشارة وخصم نقاطها");
      setRevoking(null);
      setRevokeReason("");
      refresh();
    },
    onError: (error: Error) => toast.error(error.message || "تعذر إلغاء الشارة"),
  });

  const openAwardEdit = (a: StudentBadgeRow) => {
    setEditAward(a);
    setAwardBadgeId(a.badge_id ?? "");
    setAwardPoints(a.points_granted);
    setAwardReason(a.reason ?? "");
  };

  const saveAwardEdit = useMutation({
    mutationFn: async () => {
      if (!editAward) return;
      if (!awardReason.trim()) throw new Error("سبب المنح إلزامي");
      const badge = data?.badges.find((b) => b.id === awardBadgeId);
      await updateStudentBadge({
        id: editAward.id,
        badge,
        points: awardPoints,
        reason: awardReason,
      });
    },
    onSuccess: () => {
      notifySuccess("تم حفظ تعديل الشارة الممنوحة");
      setEditAward(null);
      refresh();
    },
    onError: (error: Error) => toast.error(error.message || "تعذر حفظ التعديل"),
  });

  const saveBadgeMutation = useMutation({
    mutationFn: async () => {
      if (!editing?.title?.trim()) throw new Error("اسم الشارة مطلوب");
      await saveBadge({
        ...(editing.id ? { id: editing.id } : {}),
        title: editing.title,
        description: editing.description ?? "",
        icon: editing.icon ?? "🏅",
        points: Number(editing.points ?? 10),
        is_repeatable: editing.is_repeatable ?? true,
        is_active: editing.is_active ?? true,
        display_order: Number(editing.display_order ?? 0),
      });
    },
    onSuccess: () => {
      notifySuccess("تم حفظ الشارة");
      setEditing(null);
      refresh();
    },
    onError: (error: Error) => toast.error(error.message || "تعذر حفظ الشارة"),
  });

  const saveRuleMutation = useMutation({
    mutationFn: async () => {
      if (!rule) return;
      await saveAutoRule({
        ...(rule["id"] ? { id: String(rule["id"]) } : {}),
        threshold_points: Number(rule["threshold_points"] ?? 100),
        badge_name: String(rule["badge_name"] ?? ""),
        badge_icon: String(rule["badge_icon"] ?? "⭐"),
        badge_description: String(rule["badge_description"] ?? ""),
        is_active: Boolean(rule["is_active"] ?? true),
        display_order: Number(rule["display_order"] ?? 0),
      });
    },
    onSuccess: () => {
      notifySuccess("تم حفظ القاعدة التلقائية");
      setRule(null);
      refresh();
    },
    onError: (error: Error) => toast.error(error.message || "تعذر حفظ القاعدة"),
  });

  const visibleStudents = useMemo(() => {
    return students.filter((s) => {
      const cls = s.class_id ? classById.get(s.class_id) : undefined;
      const matchesGrade = !selectedGradeId || cls?.grade_id === selectedGradeId;
      const matchesClass = !selectedClassId || s.class_id === selectedClassId;
      const matchesSearch =
        !search || s.full_name.includes(search) || (s.student_number ?? "").includes(search);
      return matchesGrade && matchesClass && matchesSearch;
    });
  }, [students, selectedGradeId, selectedClassId, search, classById]);
  const awards = (data?.registerAwards ?? []).filter(
    (a) => !isTeacherOnly || students.some((s) => s.id === a.student_id),
  );
  const activeAwards = awards.filter((a) => a.status === "active");
  const filteredAwards = useMemo(() => {
    return awards.filter((a) => {
      const s = data?.students.find((st) => st.id === a.student_id);
      const cls = s?.class_id ? classById.get(s.class_id) : undefined;
      const matchesGrade = recGrade === "all" || cls?.grade_id === recGrade;
      const matchesClass = recClass === "all" || s?.class_id === recClass;
      const matchesSearch =
        !recSearch ||
        (s?.full_name ?? "").includes(recSearch) ||
        (s?.student_number ?? "").includes(recSearch);
      return matchesGrade && matchesClass && matchesSearch;
    });
  }, [awards, data, recGrade, recClass, recSearch, classById]);

  // ===== البحث بالشارة =====
  const [bsBadgeId, setBsBadgeId] = useState("");
  const [bsGrade, setBsGrade] = useState("all");
  const [bsClass, setBsClass] = useState("all");
  const [bsSearch, setBsSearch] = useState("");
  const [bsIncludeRevoked, setBsIncludeRevoked] = useState(false);
  const [bsOrder, setBsOrder] = useState<"rank" | "alpha">("rank");
  const bsBadge = (data?.badges ?? []).find((b) => b.id === bsBadgeId);
  const bsAwards = useMemo(() => {
    if (!bsBadge) return [];
    return awards.filter(
      (a) =>
        (bsIncludeRevoked || a.status === "active") &&
        (a.badge_id === bsBadge.id || (!a.badge_id && a.badge_title === bsBadge.title)),
    );
  }, [awards, bsBadge, bsIncludeRevoked]);
  const bsCount = useMemo(() => {
    const map = new Map<string, { count: number; last: string }>();
    for (const a of bsAwards) {
      const cur = map.get(a.student_id);
      map.set(a.student_id, {
        count: (cur?.count ?? 0) + 1,
        last: !cur || a.awarded_at > cur.last ? a.awarded_at : cur.last,
      });
    }
    return map;
  }, [bsAwards]);
  type BsRow = {
    id: string;
    name: string;
    count: number;
    last: string;
    classId: string | null;
    grade: string;
    klass: string;
  };
  const bsRanked = useMemo(() => {
    const classes = data?.classes ?? [];
    const classById = new Map(classes.map((c) => [c.id, c]));
    const matchSearch = (s: { full_name: string; student_number: string | null }) =>
      !bsSearch || s.full_name.includes(bsSearch) || (s.student_number ?? "").includes(bsSearch);
    const rows: BsRow[] = [];
    for (const s of students) {
      const info = bsCount.get(s.id);
      if (!info || !matchSearch(s)) continue;
      const c = s.class_id ? classById.get(s.class_id) : undefined;
      rows.push({
        id: s.id,
        name: s.full_name,
        count: info.count,
        last: info.last,
        classId: s.class_id ?? null,
        grade: c?.grades?.name ?? "",
        klass: c?.name ?? "",
      });
    }
    rows.sort((x, y) => y.count - x.count || x.name.localeCompare(y.name, "ar"));
    return { rows, ranks: assignBadgeRanks(rows.map((r) => ({ id: r.id, count: r.count }))) };
  }, [data, students, bsSearch, bsCount]);
  const bsGroups = useMemo(() => {
    type BsGroup = { classId: string | null; grade: string; klass: string; rows: BsRow[] };
    const groups: BsGroup[] = [];
    const classes = data?.classes ?? [];
    const rankOf = (r: BsRow) => bsRanked.ranks.get(r.id) ?? Number.MAX_SAFE_INTEGER;
    const rowsFor = (classId: string | null): BsRow[] =>
      bsRanked.rows
        .filter((r) =>
          classId === null
            ? !r.classId || !classes.some((c) => c.id === r.classId)
            : r.classId === classId,
        )
        .sort((x, y) =>
          bsOrder === "rank"
            ? rankOf(x) - rankOf(y) || x.name.localeCompare(y.name, "ar")
            : x.name.localeCompare(y.name, "ar"),
        );
    for (const c of classes) {
      if (bsGrade !== "all" && c.grade_id !== bsGrade) continue;
      if (bsClass !== "all" && c.id !== bsClass) continue;
      const rows = rowsFor(c.id);
      if (rows.length)
        groups.push({ classId: c.id, grade: c.grades?.name ?? "", klass: c.name, rows });
    }
    if (bsClass === "all") {
      const rows = rowsFor(null);
      if (rows.length) groups.push({ classId: null, grade: "", klass: "بدون فصل", rows });
    }
    return groups;
  }, [data, bsGrade, bsClass, bsOrder, bsRanked]);
  const bsOverall = useMemo(
    () =>
      bsGroups
        .flatMap((g) => g.rows)
        .sort((x, y) =>
          bsOrder === "rank"
            ? (bsRanked.ranks.get(x.id) ?? Number.MAX_SAFE_INTEGER) -
                (bsRanked.ranks.get(y.id) ?? Number.MAX_SAFE_INTEGER) ||
              x.name.localeCompare(y.name, "ar")
            : x.name.localeCompare(y.name, "ar"),
        ),
    [bsGroups, bsOrder, bsRanked],
  );
  const bsTotals = useMemo(() => {
    let studentsCount = 0,
      awardsCount = 0;
    for (const g of bsGroups) {
      studentsCount += g.rows.length;
      awardsCount += g.rows.reduce((sum, r) => sum + r.count, 0);
    }
    return { studentsCount, awardsCount };
  }, [bsGroups]);
  const bsEscape = (text: string) =>
    text.replace(
      /[&<>]/g,
      (ch) => ({ "&": "&" + "amp;", "<": "&" + "lt;", ">": "&" + "gt;" })[ch]!,
    );
  const bsRankOf = (r: BsRow) => bsRanked.ranks.get(r.id) ?? "—";

  function printBadgeSearch() {
    if (!bsBadge) return;
    const win = window.open("", "_blank");
    if (!win) {
      toast.error("تعذر فتح نافذة الطباعة — فعّل النوافذ المنبثقة");
      return;
    }
    const summaryRows = bsGroups
      .map(
        (g) =>
          `<tr><td>${bsEscape(`${g.grade}${g.klass ? ` — ${g.klass}` : ""}`)}</td><td>${g.rows.length}</td></tr>`,
      )
      .join("");
    const overallRows = bsOverall
      .map(
        (r) =>
          `<tr><td>${bsRankOf(r)}</td><td>${bsEscape(r.name)}</td><td>${bsEscape(r.grade)}</td><td>${bsEscape(r.klass)}</td><td>${r.count}</td><td>${formatDate(r.last)}</td></tr>`,
      )
      .join("");
    const nameRows = bsGroups
      .flatMap((g) =>
        g.rows.map(
          (r) =>
            `<tr><td>${bsRankOf(r)}</td><td>${bsEscape(g.grade)}</td><td>${bsEscape(g.klass)}</td><td>${bsEscape(r.name)}</td><td>${r.count}</td><td>${formatDate(r.last)}</td></tr>`,
        ),
      )
      .join("");
    win.document
      .write(`<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8" /><title>حاصلون على شارة ${bsEscape(bsBadge.title)}</title><style>
      body { font-family: system-ui, sans-serif; padding: 24px; }
      h1 { font-size: 20px; text-align: center; margin: 0 0 4px; }
      h2 { font-size: 15px; margin: 18px 0 6px; }
      p { text-align: center; color: #666; font-size: 13px; margin: 0 0 16px; }
      table { width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 8px; }
      th, td { border: 1px solid #d2dae4; padding: 6px 8px; text-align: right; vertical-align: top; }
      th { background: #1e407c; color: #fff; }
      tbody tr:nth-child(even) td { background: #f4f7fc; }
      ${officialLetterheadCss}
    </style>${printFontHead()}</head><body>
      ${officialLetterheadHtml()}
      <h1>حاصلون على شارة: ${bsEscape(bsBadge.title)}</h1>
      <p>عدد الطلاب: ${bsTotals.studentsCount} — إجمالي مرات المنح: ${bsTotals.awardsCount} — تاريخ الإصدار: ${formatDate(new Date().toISOString())}</p>
      <h2>الترتيب العام من المركز الأول إلى الأخير</h2>
      <table class="official-table"><thead><tr><th>المركز</th><th>الطالب</th><th>الصف</th><th>الفصل</th><th>عدد مرات الحصول</th><th>آخر منح</th></tr></thead><tbody>${overallRows || '<tr><td colspan="6" style="text-align:center">لا توجد نتائج</td></tr>'}</tbody></table>
      <h2>حصر الفصول</h2>
      <table class="official-table"><thead><tr><th>الفصل</th><th>عدد الطلاب</th></tr></thead><tbody>${summaryRows || '<tr><td colspan="2" style="text-align:center">لا توجد نتائج</td></tr>'}</tbody></table>
      <h2>أسماء الطلاب حسب الفصول</h2>
      <table class="official-table"><thead><tr><th>المركز</th><th>الصف</th><th>الفصل</th><th>الطالب</th><th>عدد مرات الحصول</th><th>آخر منح</th></tr></thead><tbody>${nameRows || '<tr><td colspan="6" style="text-align:center">لا توجد نتائج</td></tr>'}</tbody></table>
      <script>window.onload = function() { document.fonts.ready.then(() => window.print()); };</script>
    </body></html>`);
    win.document.close();
  }

  async function exportBadgeSearchExcel() {
    if (!bsBadge) return;
    const XLSX = await import("xlsx");
    const sheet = XLSX.utils.aoa_to_sheet([
      [`حاصلون على شارة: ${bsBadge.title}`],
      ["الترتيب العام من المركز الأول إلى الأخير"],
      ["المركز", "الطالب", "الصف", "الفصل", "عدد مرات الحصول", "آخر منح"],
      ...bsOverall.map((r) => [
        bsRanked.ranks.get(r.id) ?? "",
        r.name,
        r.grade,
        r.klass,
        r.count,
        formatDate(r.last),
      ]),
      [],
      ["حصر الفصول"],
      ["الفصل", "عدد الطلاب"],
      ...bsGroups.map((g) => [`${g.grade}${g.klass ? ` — ${g.klass}` : ""}`, g.rows.length]),
      [],
      ["أسماء الطلاب حسب الفصول"],
      ["المركز", "الصف", "الفصل", "الطالب", "عدد مرات الحصول", "آخر منح"],
      ...bsGroups.flatMap((g) =>
        g.rows.map((r) => [
          bsRanked.ranks.get(r.id) ?? "",
          g.grade,
          g.klass,
          r.name,
          r.count,
          formatDate(r.last),
        ]),
      ),
    ]);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "حاصلون على الشارة");
    XLSX.writeFile(book, `حاصلون-على-شارة-${bsBadge.title}.xlsx`);
  }

  if (query.isLoading) return <Loading />;

  return (
    <Module
      title="🏅 الشارات"
      subtitle="منح الشارات التحفيزية للطلاب وإدارتها واحتساب نقاطها تلقائيًا"
      actions={
        quickEnabled && quickBadges.length ? (
          <Button
            size="sm"
            onClick={() => {
              setQuickOpen(true);
              setQuickIds([]);
              setQuickStatus({});
            }}
          >
            <Sparkles className="size-4" /> رصد سريع للشارات
          </Button>
        ) : undefined
      }
    >
      {celebrate && (
        <div className="mb-5 animate-in fade-in slide-in-from-top-2 rounded-lg border border-primary bg-primary/10 p-4 text-center text-lg font-black text-primary">
          🎉 {celebrate} 🎉
        </div>
      )}
      <UnitHub defaultValue="grant" items={[
          { value: "grant", label: "منح شارة", icon: Award },
          { value: "records", label: "سجل الشارات", icon: ClipboardList },
          { value: "by-badge", label: "البحث بالشارة", icon: Search },
          ...(canManage ? [{ value: "catalog", label: "إدارة الشارات", icon: Medal }] : []),
          ...(canManage ? [{ value: "rules", label: "القواعد التلقائية", icon: Sparkles }] : []),
          ...(canManage
            ? [{ value: "quick-settings", label: "إعدادات الرصد السريع", icon: Settings2 }]
            : []),
        ]}>
        {(tab, setTab) => (
          <Tabs value={tab} onValueChange={setTab} dir="rtl">

        <TabsContent value="grant">
          <div className="student-badges-grant-form grid gap-4 rounded-lg border bg-card p-5 md:grid-cols-2 lg:grid-cols-3">
            <div>
              <Label>الصف</Label>
              <Select
                value={selectedGradeId || "all"}
                onValueChange={(v) => {
                  setSelectedGradeId(v === "all" ? "" : v);
                  setSelectedClassId("");
                  setStudentId("");
                }}
              >
                <SelectTrigger className="mt-2">
                  <SelectValue placeholder="كل الصفوف" />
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
                value={selectedClassId || "all"}
                onValueChange={(v) => {
                  setSelectedClassId(v === "all" ? "" : v);
                  setStudentId("");
                }}
              >
                <SelectTrigger className="mt-2">
                  <SelectValue placeholder="كل الفصول" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">كل الفصول</SelectItem>
                  {classOptions.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>بحث عن الطالب</Label>
              <SearchField
                className="mt-2"
                value={search}
                onChange={setSearch}
                placeholder="اسم الطالب أو رقمه"
              />
            </div>
            <div className="md:col-span-2 lg:col-span-3">
              <Label>الطالب</Label>
              <Select value={studentId} onValueChange={setStudentId}>
                <SelectTrigger className="mt-2">
                  <SelectValue
                    placeholder={
                      visibleStudents.length ? "اختر الطالب" : "لا توجد نتائج مطابقة للبحث"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {visibleStudents.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.full_name} — {className(s.class_id)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>الشارة</Label>
              <Select value={badgeId} onValueChange={setBadgeId}>
                <SelectTrigger className="mt-2">
                  <SelectValue placeholder="اختر الشارة" />
                </SelectTrigger>
                <SelectContent>
                  {(data?.badges ?? [])
                    .filter((b) => b.is_active)
                    .map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.icon} {b.title} — {b.points} نقطة
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="md:col-span-2">
              <Label>
                سبب المنح / ملاحظة <span className="text-destructive">*</span>
              </Label>
              <Textarea
                className="mt-2"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="اكتب الموقف أو السبب الذي استحق عليه الطالب الشارة"
              />
            </div>
            <div className="md:col-span-2">
              <Button
                disabled={grant.isPending || !studentId || !badgeId || !reason.trim()}
                onClick={() => grant.mutate()}
              >
                <Award /> منح الشارة
              </Button>
            </div>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(data?.badges ?? [])
              .filter((b) => b.is_active)
              .map((b) => (
                <div key={b.id} className="rounded-lg border bg-card p-4">
                  <div className="flex items-center gap-3">
                    <span className="text-3xl">{b.icon}</span>
                    <div>
                      <p className="font-bold">{b.title}</p>
                      <p className="text-xs text-muted-foreground">{b.description ?? ""}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-2 text-xs">
                    <Badge variant="secondary">{b.points} نقطة</Badge>
                    <Badge variant="outline">
                      {b.is_repeatable ? "قابلة للتكرار" : "مرة واحدة"}
                    </Badge>
                    <span className="mr-auto text-muted-foreground">
                      {activeAwards.filter((a) => a.badge_id === b.id).length} ممنوحة
                    </span>
                  </div>
                </div>
              ))}
          </div>
        </TabsContent>

        <TabsContent value="records">
          <div className="student-badges-filters mb-4 grid gap-3 rounded-lg border p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Label>الصف</Label>
              <Select
                value={recGrade}
                onValueChange={(v) => {
                  setRecGrade(v);
                  setRecClass("all");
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
              <Select value={recClass} onValueChange={setRecClass}>
                <SelectTrigger className="mt-2">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">كل الفصول</SelectItem>
                  {recClassOptions.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label>بحث باسم الطالب</Label>
              <SearchField
                className="mt-2"
                value={recSearch}
                onChange={setRecSearch}
                placeholder="اسم الطالب أو رقمه"
              />
            </div>
          </div>
          {(recGrade !== "all" || recClass !== "all" || recSearch) && (
            <div className="mb-4">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setRecGrade("all");
                  setRecClass("all");
                  setRecSearch("");
                }}
              >
                <X className="size-4" /> مسح التصفية
              </Button>
            </div>
          )}
          <DataTable
            headers={[
              "الطالب",
              "الفصل",
              "الشارة",
              "النقاط",
              "السبب",
              "المانح",
              "التاريخ",
              "الحالة",
              "إجراءات",
            ]}
            rows={filteredAwards.map((a) => [
              studentName(a.student_id),
              className(data?.students.find((s) => s.id === a.student_id)?.class_id ?? null),
              `${a.badge_icon} ${a.badge_title}${a.is_automatic ? " (تلقائية)" : ""}`,
              a.points_granted,
              a.status === "revoked" ? `ملغاة: ${a.revoke_reason ?? "—"}` : (a.reason ?? "—"),
              a.is_automatic ? "النظام" : personName(a.awarded_by),
              formatDate(a.awarded_at),
              a.status === "active" ? (
                <Badge>فعّالة</Badge>
              ) : (
                <Badge variant="destructive">ملغاة — {personName(a.revoked_by)}</Badge>
              ),
              a.status === "active" &&
              (canManage || (!a.is_automatic && a.awarded_by === userId)) ? (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => openAwardEdit(a)}>
                    <Pencil className="size-4" /> تعديل
                  </Button>
                  {canManage && (
                    <Button size="sm" variant="outline" onClick={() => setRevoking(a)}>
                      <Undo2 className="size-4" /> إلغاء
                    </Button>
                  )}
                </div>
              ) : (
                "—"
              ),
            ])}
          />
        </TabsContent>

        <TabsContent value="by-badge">
          <div className="student-badges-filters mb-4 grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <Label>الشارة</Label>
              <Select value={bsBadgeId} onValueChange={setBsBadgeId}>
                <SelectTrigger className="mt-2">
                  <SelectValue placeholder="اختر الشارة" />
                </SelectTrigger>
                <SelectContent>
                  {(data?.badges ?? []).map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.icon} {b.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>الصف</Label>
              <Select
                value={bsGrade}
                onValueChange={(v) => {
                  setBsGrade(v);
                  setBsClass("all");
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
              <Select value={bsClass} onValueChange={setBsClass}>
                <SelectTrigger className="mt-2">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">كل الفصول</SelectItem>
                  {(data?.classes ?? [])
                    .filter((c) => bsGrade === "all" || c.grade_id === bsGrade)
                    .map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>بحث باسم الطالب</Label>
              <SearchField
                className="mt-2"
                value={bsSearch}
                onChange={setBsSearch}
                placeholder="اسم الطالب أو رقمه"
              />
            </div>
          </div>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={bsIncludeRevoked}
                onChange={(e) => setBsIncludeRevoked(e.target.checked)}
              />{" "}
              تضمين الشارات الملغاة
            </label>
            <div className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">الترتيب:</span>
              <Button
                size="sm"
                variant={bsOrder === "rank" ? "default" : "outline"}
                onClick={() => setBsOrder("rank")}
              >
                حسب المركز
              </Button>
              <Button
                size="sm"
                variant={bsOrder === "alpha" ? "default" : "outline"}
                onClick={() => setBsOrder("alpha")}
              >
                أبجدي
              </Button>
            </div>
            {(bsGrade !== "all" || bsClass !== "all" || bsSearch) && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setBsGrade("all");
                  setBsClass("all");
                  setBsSearch("");
                }}
              >
                <X className="size-4" /> مسح التصفية
              </Button>
            )}
          </div>
          {!bsBadge && (
            <Empty
              title="اختر الشارة"
              subtitle="اختر الشارة من القائمة أعلاه لعرض قائمة الطلاب الحاصلين عليها"
            />
          )}
          {bsBadge && (
            <>
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <div className="rounded-lg border bg-card px-4 py-2 text-sm">
                  <span className="text-xl">{bsBadge.icon}</span>{" "}
                  <span className="font-bold">{bsBadge.title}</span>
                </div>
                <div className="rounded-lg border bg-card px-4 py-2 text-sm">
                  <span className="text-xl font-black">{bsTotals.studentsCount}</span> طالب حاصل على
                  الشارة
                </div>
                <div className="rounded-lg border bg-card px-4 py-2 text-sm">
                  <span className="text-xl font-black">{bsTotals.awardsCount}</span> إجمالي مرات
                  المنح
                </div>
                <Button size="sm" variant="outline" onClick={printBadgeSearch}>
                  <Printer className="size-4" /> طباعة / PDF
                </Button>
                <Button size="sm" variant="outline" onClick={exportBadgeSearchExcel}>
                  <FileSpreadsheet className="size-4" /> Excel
                </Button>
              </div>
              {bsOverall.length > 0 && (
                <div className="mb-5">
                  <div className="mb-2 flex items-center gap-2">
                    <p className="font-bold">الترتيب العام من المركز الأول إلى الأخير</p>
                    <Badge variant="secondary">{bsOverall.length} طالب</Badge>
                  </div>
                  <DataTable
                    headers={["المركز", "الطالب", "الصف", "الفصل", "عدد مرات الحصول", "آخر منح"]}
                    rows={bsOverall.map((r) => [
                      bsRankOf(r),
                      r.name,
                      r.grade || "—",
                      r.klass || "—",
                      r.count,
                      formatDate(r.last),
                    ])}
                  />
                </div>
              )}
              {bsGroups.length === 0 && (
                <Empty
                  title="لا توجد نتائج"
                  subtitle="لم يحصل أي طالب على هذه الشارة ضمن الفلاتر المحددة"
                />
              )}
              {bsGroups.map((g) => (
                <div key={g.classId ?? "none"} className="mb-5">
                  <div className="mb-2 flex items-center gap-2">
                    <p className="font-bold">
                      {g.grade}
                      {g.klass ? ` — ${g.klass}` : ""}
                    </p>
                    <Badge variant="secondary">{g.rows.length} طالب</Badge>
                  </div>
                  <DataTable
                    headers={["المركز", "الطالب", "عدد مرات الحصول", "آخر منح"]}
                    rows={g.rows.map((r) => [bsRankOf(r), r.name, r.count, formatDate(r.last)])}
                  />
                </div>
              ))}
            </>
          )}
        </TabsContent>

        {canManage && (
          <TabsContent value="catalog">
            <Button
              className="mb-4"
              onClick={() =>
                setEditing({
                  icon: "🏅",
                  points: 10,
                  is_active: true,
                  is_repeatable: true,
                  display_order: (data?.badges.length ?? 0) + 1,
                })
              }
            >
              <Plus /> شارة جديدة
            </Button>
            <DataTable
              headers={["الترتيب", "الشارة", "الوصف", "النقاط", "التكرار", "مفعّلة", "إجراءات"]}
              rows={(data?.badges ?? []).map((b) => [
                b.display_order,
                `${b.icon} ${b.title}`,
                b.description ?? "—",
                b.points,
                b.is_repeatable ? "قابلة للتكرار" : "مرة واحدة",
                <Switch
                  checked={b.is_active}
                  onCheckedChange={(v) =>
                    setBadgeActive(b.id, v)
                      .then(refresh)
                      .catch(() => toast.error("تعذر التحديث"))
                  }
                />,
                <Button size="sm" variant="outline" onClick={() => setEditing(b)}>
                  تعديل
                </Button>,
              ])}
            />
          </TabsContent>
        )}

        {canManage && (
          <TabsContent value="rules">
            <p className="mb-4 text-sm text-muted-foreground">
              تُمنح هذه الشارات تلقائيًا فور بلوغ الطالب حد النقاط المحدد.
            </p>
            <Button
              className="mb-4"
              onClick={() =>
                setRule({
                  threshold_points: 100,
                  badge_icon: "⭐",
                  is_active: true,
                  display_order: (data?.rules.length ?? 0) + 1,
                })
              }
            >
              <Plus /> قاعدة جديدة
            </Button>
            <DataTable
              headers={["حد النقاط", "الشارة", "الوصف", "مفعّلة", "إجراءات"]}
              rows={(data?.rules ?? []).map((r) => [
                r.threshold_points,
                `${r.badge_icon} ${r.badge_name}`,
                r.badge_description ?? "—",
                r.is_active ? "نعم" : "لا",
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setRule(r as unknown as Record<string, unknown>)}
                  >
                    تعديل
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      deleteAutoRule(r.id)
                        .then(refresh)
                        .catch(() => toast.error("تعذر الحذف"))
                    }
                  >
                    حذف
                  </Button>
                </div>,
              ])}
            />
          </TabsContent>
        )}
        {canManage && (
          <TabsContent value="quick-settings">
            <div className="mb-5 flex flex-wrap items-center gap-3 rounded-lg border bg-card p-4">
              <Switch
                checked={quickEnabled}
                disabled={!data?.settingsId}
                onCheckedChange={(v) => {
                  if (!data?.settingsId) {
                    toast.error("تعذر الوصول لإعدادات التحفيز");
                    return;
                  }
                  setQuickBadgeEnabled(data.settingsId, v)
                    .then(() => {
                      notifySuccess(
                        v ? "تم تفعيل الرصد السريع للشارات" : "تم إيقاف الرصد السريع للشارات",
                      );
                      refresh();
                    })
                    .catch(() => toast.error("تعذر التحديث"));
                }}
              />
              <div>
                <p className="font-bold">تفعيل الرصد السريع للشارات</p>
                <p className="text-xs text-muted-foreground">
                  عند الإيقاف يختفي زر «رصد سريع للشارات» لجميع المستخدمين.
                </p>
              </div>
            </div>
            <p className="mb-3 text-sm text-muted-foreground">
              حدد الشارات المتاحة في الرصد السريع — الشارات الموقفة تبقى متاحة في المنح الفردي.
            </p>
            <DataTable
              headers={["الشارة", "النقاط", "مفعّلة", "متاحة في الرصد السريع"]}
              rows={(data?.badges ?? []).map((b) => [
                `${b.icon} ${b.title}`,
                b.points,
                b.is_active ? "نعم" : "لا",
                <Switch
                  checked={b.quick_award_enabled ?? true}
                  onCheckedChange={(v) =>
                    setBadgeQuickAward(b.id, v)
                      .then(refresh)
                      .catch(() => toast.error("تعذر التحديث"))
                  }
                />,
              ])}
            />
          </TabsContent>
        )}
      </Tabs>
        )}
      </UnitHub>

      <Dialog
        open={quickOpen}
        onOpenChange={(open) => {
          if (!open && !quickBusy) setQuickOpen(false);
        }}
      >
        <DialogContent dir="rtl" className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              <Sparkles className="inline size-4" /> رصد سريع للشارات
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>
                  الشارة <span className="text-destructive">*</span>
                </Label>
                <Select value={quickBadgeId} onValueChange={setQuickBadgeId}>
                  <SelectTrigger className="mt-2">
                    <SelectValue placeholder="اختر الشارة" />
                  </SelectTrigger>
                  <SelectContent>
                    {quickBadges.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.icon} {b.title} — {b.points} نقطة
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>بحث عن طالب</Label>
                <SearchField
                  className="mt-2"
                  value={quickSearch}
                  onChange={setQuickSearch}
                  placeholder="اسم الطالب أو رقمه"
                />
              </div>
              <div>
                <Label>الصف</Label>
                <Select
                  value={quickGrade}
                  onValueChange={(v) => {
                    setQuickGrade(v);
                    setQuickClass("all");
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
                <Select value={quickClass} onValueChange={setQuickClass}>
                  <SelectTrigger className="mt-2">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">كل الفصول</SelectItem>
                    {quickClassOptions.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label>
                سبب المنح <span className="text-destructive">*</span>
              </Label>
              <Textarea
                className="mt-2"
                value={quickReason}
                onChange={(e) => setQuickReason(e.target.value)}
                placeholder="الموقف أو السبب المشترك للطلاب المحددين"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setQuickIds(quickStudents.map((s) => s.id))}
              >
                تحديد الكل ({quickStudents.length})
              </Button>
              <Button size="sm" variant="outline" onClick={() => setQuickIds([])}>
                مسح التحديد
              </Button>
              <span className="text-sm text-muted-foreground">المحدد: {quickIds.length}</span>
            </div>
            <div className="max-h-72 overflow-y-auto rounded-lg border p-2">
              {quickStudents.length === 0 && (
                <p className="p-3 text-sm text-muted-foreground">لا توجد نتائج مطابقة.</p>
              )}
              <div className="grid gap-2 sm:grid-cols-2">
                {quickStudents.map((s) => {
                  const st = quickStatus[s.id];
                  const checked = quickIds.includes(s.id);
                  return (
                    <label
                      key={s.id}
                      className={`flex cursor-pointer items-center gap-2 rounded-md border p-2 text-sm ${checked ? "border-primary bg-primary/5" : ""}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={quickBusy}
                        onChange={(e) =>
                          setQuickIds((p) =>
                            e.target.checked ? [...p, s.id] : p.filter((x) => x !== s.id),
                          )
                        }
                      />
                      <span className="min-w-0 flex-1 break-words">
                        {s.full_name}{" "}
                        <span className="text-xs text-muted-foreground">
                          — {className(s.class_id)}
                        </span>
                      </span>
                      {st?.state === "saving" && <Badge variant="secondary">جارٍ الحفظ</Badge>}
                      {st?.state === "done" && <Badge>تم الحفظ</Badge>}
                      {st?.state === "error" && (
                        <Badge variant="destructive" title={st.error ?? ""}>
                          تعذر الحفظ
                        </Badge>
                      )}
                    </label>
                  );
                })}
              </div>
            </div>
            {!quickBusy && (quickDoneIds.length > 0 || quickFailedIds.length > 0) && (
              <div className="rounded-lg border bg-muted/40 p-3 text-sm">
                <p className="font-bold">ملخص الرصد الجماعي</p>
                <p className="mt-1 text-emerald-700 dark:text-emerald-400">
                  تم الحفظ: {quickDoneIds.length} سجل
                </p>
                {quickDoneIds.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    {quickDoneIds.map((id) => studentName(id)).join(" · ")}
                  </p>
                )}
                {quickFailedIds.length > 0 && (
                  <>
                    <p className="mt-2 text-destructive">تعذر الحفظ: {quickFailedIds.length} سجل</p>
                    <ul className="mt-1 list-inside list-disc text-xs text-muted-foreground">
                      {quickFailedIds.map((id) => (
                        <li key={id}>
                          {studentName(id)} — {quickStatus[id]?.error ?? "خطأ غير معروف"}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-1 text-xs text-muted-foreground">
                      إعادة المحاولة تشمل السجلات الفاشلة فقط ولا تُكرر الناجحة.
                    </p>
                  </>
                )}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={quickBusy || !quickIds.length || !quickBadgeId || !quickReason.trim()}
                onClick={() => runQuickAward(quickIds)}
              >
                <Award className="size-4" /> منح الشارة لـ {quickIds.length} طالب
              </Button>
              {quickFailedIds.length > 0 && (
                <Button
                  variant="outline"
                  disabled={quickBusy}
                  onClick={() => runQuickAward(quickFailedIds)}
                >
                  إعادة محاولة الحفظ ({quickFailedIds.length})
                </Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!revoking}
        onOpenChange={(open) => {
          if (!open) {
            setRevoking(null);
            setRevokeReason("");
          }
        }}
      >
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>إلغاء الشارة</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            سيتم خصم {revoking?.points_granted ?? 0} نقطة من الطالب{" "}
            {revoking ? studentName(revoking.student_id) : ""} وتسجيل العملية في سجل التدقيق.
          </p>
          <Label>سبب الإلغاء (إلزامي)</Label>
          <Textarea value={revokeReason} onChange={(e) => setRevokeReason(e.target.value)} />
          <Button
            disabled={!revokeReason.trim() || revoke.isPending}
            onClick={() => revoke.mutate()}
          >
            تأكيد الإلغاء
          </Button>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!editAward}
        onOpenChange={(open) => {
          if (!open) setEditAward(null);
        }}
      >
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>تعديل الشارة الممنوحة</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <p className="text-sm text-muted-foreground">
              الطالب: {editAward ? studentName(editAward.student_id) : ""}
            </p>
            <div>
              <Label>الشارة</Label>
              <Select
                value={awardBadgeId}
                onValueChange={(v) => {
                  setAwardBadgeId(v);
                  const b = data?.badges.find((x) => x.id === v);
                  if (b) setAwardPoints(b.points);
                }}
              >
                <SelectTrigger className="mt-2">
                  <SelectValue placeholder="اختر الشارة" />
                </SelectTrigger>
                <SelectContent>
                  {(data?.badges ?? [])
                    .filter((b) => b.is_active)
                    .map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.icon} {b.title} — {b.points} نقطة
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>النقاط</Label>
              <Input
                type="number"
                className="mt-2"
                value={awardPoints}
                onChange={(e) => setAwardPoints(Number(e.target.value))}
              />
            </div>
            <div>
              <Label>
                سبب المنح <span className="text-destructive">*</span>
              </Label>
              <Textarea
                className="mt-2"
                value={awardReason}
                onChange={(e) => setAwardReason(e.target.value)}
              />
            </div>
            <Button
              disabled={saveAwardEdit.isPending || !awardReason.trim()}
              onClick={() => saveAwardEdit.mutate()}
            >
              حفظ التعديل
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      >
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "تعديل الشارة" : "شارة جديدة"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div>
              <Label>اسم الشارة</Label>
              <Input
                value={editing?.title ?? ""}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              />
            </div>
            <div>
              <Label>الوصف</Label>
              <Input
                value={editing?.description ?? ""}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label>الأيقونة</Label>
                <Input
                  value={editing?.icon ?? ""}
                  onChange={(e) => setEditing({ ...editing, icon: e.target.value })}
                />
              </div>
              <div>
                <Label>النقاط</Label>
                <Input
                  type="number"
                  value={editing?.points ?? 10}
                  onChange={(e) => setEditing({ ...editing, points: Number(e.target.value) })}
                />
              </div>
              <div>
                <Label>الترتيب</Label>
                <Input
                  type="number"
                  value={editing?.display_order ?? 0}
                  onChange={(e) =>
                    setEditing({ ...editing, display_order: Number(e.target.value) })
                  }
                />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Switch
                checked={editing?.is_repeatable ?? true}
                onCheckedChange={(v) => setEditing({ ...editing, is_repeatable: v })}
              />
              <span className="text-sm">قابلة للتكرار لنفس الطالب</span>
            </div>
            <div className="flex items-center gap-3">
              <Switch
                checked={editing?.is_active ?? true}
                onCheckedChange={(v) => setEditing({ ...editing, is_active: v })}
              />
              <span className="text-sm">مفعّلة</span>
            </div>
            <Button
              disabled={saveBadgeMutation.isPending}
              onClick={() => saveBadgeMutation.mutate()}
            >
              حفظ
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!rule}
        onOpenChange={(open) => {
          if (!open) setRule(null);
        }}
      >
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>
              <Medal className="inline size-4" /> قاعدة شارة تلقائية
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <div>
              <Label>حد النقاط</Label>
              <Input
                type="number"
                value={Number(rule?.["threshold_points"] ?? 100)}
                onChange={(e) => setRule({ ...rule, threshold_points: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label>اسم الشارة</Label>
              <Input
                value={String(rule?.["badge_name"] ?? "")}
                onChange={(e) => setRule({ ...rule, badge_name: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>الأيقونة</Label>
                <Input
                  value={String(rule?.["badge_icon"] ?? "⭐")}
                  onChange={(e) => setRule({ ...rule, badge_icon: e.target.value })}
                />
              </div>
              <div>
                <Label>الترتيب</Label>
                <Input
                  type="number"
                  value={Number(rule?.["display_order"] ?? 0)}
                  onChange={(e) => setRule({ ...rule, display_order: Number(e.target.value) })}
                />
              </div>
            </div>
            <div>
              <Label>الوصف</Label>
              <Input
                value={String(rule?.["badge_description"] ?? "")}
                onChange={(e) => setRule({ ...rule, badge_description: e.target.value })}
              />
            </div>
            <div className="flex items-center gap-3">
              <Switch
                checked={Boolean(rule?.["is_active"] ?? true)}
                onCheckedChange={(v) => setRule({ ...rule, is_active: v })}
              />
              <span className="text-sm">مفعّلة</span>
            </div>
            <Button disabled={saveRuleMutation.isPending} onClick={() => saveRuleMutation.mutate()}>
              حفظ
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Module>
  );
}
