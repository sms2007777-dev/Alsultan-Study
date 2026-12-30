import { notifySuccess } from "@/lib/action-feedback";
import { schoolLeadership } from "@/lib/school-leadership";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { coalesceRefresh } from "@/lib/coalesce-refresh";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  UserX,
  Activity,
  AlertTriangle,
  ArrowRight,
  Award,
  Bell,
  BookOpenCheck,
  CheckCircle2,
  ChevronLeft,
  ClipboardCheck,
  Clock3,
  FileDown,
  FileSpreadsheet,
  FolderKanban,
  GraduationCap,
  Inbox,
  Menu,
  MessageCircle,
  Moon,
  Plus,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Upload,
  UserRoundCheck,
  Users,
  Download,
  ImagePlus,
  Trash2,
  PartyPopper,
  Undo2,
  Trophy,
  Medal,
  Hand,
  ClipboardPenLine,
  Dices,
  TableProperties,
  Rocket,
} from "lucide-react";

import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { canSendWhatsApp } from "@/lib/whatsapp-access";
import {
  getCurrentProfile,
  getSchoolShellData,
  getDashboardData,
  getStudentsForClass,
  getGuardianCommunications,
  getAuditLogs,
  getCaseActions,
  updateCaseStatus,
  saveSchoolSettings,
  uploadSchoolLogo,
  removeSchoolLogo,
  getSchoolLogoUrl,
  uploadOccasionImage,
  removeOccasionImage,
  importStudents,
  saveAttendance,
  saveLateness,
  addViolation,
  addPositive,
  addCase,
  severityLabels,
  roleLabels,
  type AttendanceStatus,
  type Severity,
  type CaseStatus,
} from "@/lib/school-data";
import { updateMyAccount, changeMyPassword } from "@/lib/admin.functions";
import { getBadgeData } from "@/lib/badges-data";
const StudentsView = lazy(() =>
  import("@/components/people-views").then((module) => ({ default: module.StudentsView })),
);
const TeachersView = lazy(() =>
  import("@/components/people-views").then((module) => ({ default: module.TeachersView })),
);
const ClassesView = lazy(() =>
  import("@/components/people-views").then((module) => ({ default: module.ClassesView })),
);
const StaffView = lazy(() =>
  import("@/components/people-views").then((module) => ({ default: module.StaffView })),
);
const ViolationsView = lazy(() =>
  import("@/components/behavior-views").then((module) => ({ default: module.ViolationsView })),
);
const BoardsView = lazy(() =>
  import("@/components/behavior-views").then((module) => ({ default: module.BoardsView })),
);
const BehaviorRulesView = lazy(() =>
  import("@/components/behavior-views").then((module) => ({ default: module.BehaviorRulesView })),
);
const ViceInboxView = lazy(() =>
  import("@/components/behavior-views").then((module) => ({ default: module.ViceInboxView })),
);
const ViolationCountsBoard = lazy(() =>
  import("@/components/behavior-views").then((module) => ({
    default: module.ViolationCountsBoard,
  })),
);
const SchoolStarsBoard = lazy(() =>
  import("@/components/school-stars").then((module) => ({ default: module.SchoolStarsBoard })),
);
const CancelledRecordsView = lazy(() =>
  import("@/components/cancelled-records").then((module) => ({
    default: module.CancelledRecordsView,
  })),
);
const MotivationSettingsSection = lazy(() =>
  import("@/components/motivation-settings").then((module) => ({
    default: module.MotivationSettingsSection,
  })),
);
const PositiveModule = lazy(() =>
  import("@/components/positive-behavior").then((module) => ({ default: module.PositiveModule })),
);
const TeacherWorkspace = lazy(() =>
  import("@/components/teacher-workspace").then((module) => ({ default: module.TeacherWorkspace })),
);
const MotivationBoardView = lazy(() =>
  import("@/components/motivation-board").then((module) => ({
    default: module.MotivationBoardView,
  })),
);
const BadgesView = lazy(() =>
  import("@/components/badges-view").then((module) => ({ default: module.BadgesView })),
);
const TeacherActivityView = lazy(() =>
  import("@/components/teacher-activity-view").then((module) => ({
    default: module.TeacherActivityView,
  })),
);
import { getTeacherActivityData } from "@/lib/teacher-activity";
const LeaderboardView = lazy(() =>
  import("@/components/leaderboard-view").then((module) => ({ default: module.LeaderboardView })),
);
const DetailedReportsView = lazy(() =>
  import("@/components/reports-view").then((module) => ({ default: module.DetailedReportsView })),
);
const MyReportsView = lazy(() =>
  import("@/components/my-reports").then((module) => ({ default: module.MyReportsView })),
);
const ParticipationView = lazy(() =>
  import("@/components/participation-view").then((module) => ({
    default: module.ParticipationView,
  })),
);
const NafesTestsView = lazy(() =>
  import("@/components/nafes-tests-view").then((module) => ({ default: module.NafesTestsView })),
);
const ExamsView = lazy(() =>
  import("@/components/exams-view").then((module) => ({ default: module.ExamsView })),
);
const RandomWheelView = lazy(() =>
  import("@/components/random-wheel").then((module) => ({ default: module.RandomWheelView })),
);
const FollowUpRecordsView = lazy(() =>
  import("@/components/follow-up-records").then((module) => ({
    default: module.FollowUpRecordsView,
  })),
);
const InitiativesView = lazy(() =>
  import("@/components/initiatives-view").then((module) => ({ default: module.InitiativesView })),
);
const SchoolArchiveView = lazy(() =>
  import("@/components/school-archive-view").then((module) => ({
    default: module.SchoolArchiveView,
  })),
);
const TanafasView = lazy(() =>
  import("@/components/tanafas-view").then((module) => ({ default: module.TanafasView })),
);
const AlertsView = lazy(() =>
  import("@/components/alerts-view").then((module) => ({ default: module.AlertsView })),
);
import { NotificationBody } from "@/components/notification-body";
import { CalendarNowBadge, SchoolCalendarManager } from "@/components/school-calendar";
import { BehaviorFormsView } from "@/components/behavior-forms-view";
import { DisciplineView, DisciplineSummaryCard } from "@/components/discipline-view";
import { LetterheadSettings } from "@/components/letterhead-settings";
const CommunicationsView = lazy(() =>
  import("@/components/communications-view").then((module) => ({
    default: module.CommunicationsView,
  })),
);

const StudentProfileView = lazy(() =>
  import("@/components/student-profile").then((module) => ({ default: module.StudentProfileView })),
);
import {
  AdminLiveTable,
  StudentFileDialog,
  useStudentFileDialog,
} from "@/components/admin-student-file";
const ReferralsView = lazy(() =>
  import("@/components/referrals-view").then((module) => ({ default: module.ReferralsView })),
);
const AttendanceModule = lazy(() =>
  import("@/components/attendance-views").then((module) => ({ default: module.AttendanceModule })),
);
const PermitsView = lazy(() =>
  import("@/components/permits-view").then((module) => ({ default: module.PermitsView })),
);
import {
  applyPrimaryColor,
  colorPresets,
  fontOptions,
  fontScales,
  useAppearance,
} from "@/lib/appearance";
import {
  primaryRole,
  getStaffList,
  getSidebarCounts,
  routeCase,
  acknowledgeCase,
  getMyNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  getBehaviorTypes,
  getMyTanafasAccess,
  getViolationRecords,
} from "@/lib/people-data";
import { logicalFullDayAbsences, logicalPeriodAbsences } from "@/lib/attendance-analytics";
import officialLogoAsset from "@/assets/sultan-smart-official-logo.png.asset.json";
import { downloadOfficialReport } from "@/lib/official-pdf";

type Section =
  | "nafes-tests"
  | "behavior-forms"
  | "archive"
  | "dashboard"
  | "teacher"
  | "teacher-activity"
  | "vice-inbox"
  | "students"
  | "teachers"
  | "staff"
  | "classes"
  | "alerts"
  | "attendance"
  | "permits"
  | "participation"
  | "exams"
  | "wheel"
  | "follow-up"
  | "initiatives"
  | "tanafas"
  | "positive"
  | "violations"
  | "boards"
  | "motivation"
  | "badges"
  | "leaderboard"
  | "cases"
  | "communications"
  | "directorate"
  | "reports"
  | "my-reports"
  | "student-file"
  | "rules"
  | "settings"
  | "audit"
  | "cancelled";
const navigation = [
  { id: "dashboard" as const, label: "نظرة عامة", icon: Activity },
  { id: "alerts" as const, label: "التنبيهات", icon: Bell },
  { id: "students" as const, label: "الطلاب", icon: Users },
  { id: "teachers" as const, label: "المعلمون", icon: GraduationCap },
  { id: "staff" as const, label: "الهيئة الإدارية", icon: ShieldCheck },
  { id: "classes" as const, label: "إدارة الفصول", icon: BookOpenCheck },
  { id: "attendance" as const, label: "الحضور والتأخر", icon: ClipboardCheck },
  { id: "permits" as const, label: "الاستئذان والملاحظات", icon: ClipboardCheck },
  { id: "violations" as const, label: "المخالفات", icon: AlertTriangle },
  { id: "behavior-forms" as const, label: "نماذج قواعد السلوك والمواظبة", icon: FileSpreadsheet },
  { id: "boards" as const, label: "لوحة السلوك والانضباط", icon: Award },
  { id: "motivation" as const, label: "لوحة التحفيز", icon: Trophy },
  { id: "badges" as const, label: "الشارات", icon: Medal },
  { id: "leaderboard" as const, label: "لوحة المتصدرين", icon: Trophy },

  { id: "reports" as const, label: "التقارير", icon: FileSpreadsheet },
  { id: "teacher" as const, label: "صفحة المعلم", icon: UserRoundCheck },
  { id: "vice-inbox" as const, label: "وكيل شؤون الطلاب", icon: Inbox },
  { id: "participation" as const, label: "المشاركة الصفية", icon: Hand },
  { id: "exams" as const, label: "الاختبارات", icon: ClipboardPenLine },
  { id: "wheel" as const, label: "العجلة العشوائية", icon: Dices },
  { id: "follow-up" as const, label: "سجلات المتابعة", icon: TableProperties },
  { id: "initiatives" as const, label: "المبادرات", icon: Rocket },
  { id: "archive" as const, label: "ذاكرة المدرسة", icon: FolderKanban },
  { id: "tanafas" as const, label: "تنافس", icon: Trophy },
  { id: "nafes-tests" as const, label: "تحليل اختبارات نافس", icon: FileSpreadsheet },
  { id: "positive" as const, label: "السلوكيات الإيجابية", icon: Sparkles },
  { id: "cases" as const, label: "الحالات والإحالات", icon: FolderKanban },
  { id: "communications" as const, label: "التواصل", icon: MessageCircle },
  { id: "student-file" as const, label: "ملف الطالب", icon: UserRoundCheck },
  { id: "teacher-activity" as const, label: "فعالية المعلم", icon: Activity },
  { id: "rules" as const, label: "قواعد السلوك", icon: BookOpenCheck },
  { id: "cancelled" as const, label: "السجلات الملغاة", icon: Undo2 },
  { id: "audit" as const, label: "سجل التدقيق", icon: ShieldCheck },
  { id: "settings" as const, label: "الإعدادات", icon: Settings },
];

/** تجميع الأيقونات في مجموعات مرتبة داخل القائمة الجانبية */
const navGroups: { id: string; label: string; icon: typeof Activity; items: Section[] }[] = [
  {
    id: "g-users",
    label: "إدارة المستخدمين",
    icon: Users,
    items: ["students", "teachers", "staff", "classes"],
  },
  {
    id: "g-discipline",
    label: "الانضباط المدرسي",
    icon: ShieldCheck,
    items: ["attendance", "permits", "violations", "behavior-forms"],
  },
  {
    id: "g-motivation",
    label: "التحفيز",
    icon: Trophy,
    items: ["positive", "boards", "motivation", "badges", "leaderboard"],
  },
  {
    id: "g-records",
    label: "الملفات والسجلات",
    icon: FolderKanban,
    items: ["archive", "rules", "cancelled", "audit"],
  },
];
const groupedIds = new Set<string>(navGroups.flatMap((g) => g.items));
const topOrder: Section[] = ["dashboard", "alerts", "teacher", "vice-inbox"];
const bottomOrder: Section[] = ["reports", "settings"];

function allowed(code: string, item: (typeof navigation)[number]) {
  if (item.id === "nafes-tests")
    return [
      "main_admin",
      "principal",
      "vice_principal",
      "counselor",
      "teacher",
      "administrative_staff",
      "activity_leader",
    ].includes(code);
  if (item.id === "archive")
    return [
      "main_admin",
      "principal",
      "vice_principal",
      "counselor",
      "administrative_staff",
      "activity_leader",
    ].includes(code);
  if (item.id === "wheel" || item.id === "follow-up") return code !== "student";
  if (item.id === "initiatives") return code !== "student";
  if (code === "student")
    return ["dashboard", "boards", "motivation", "leaderboard", "tanafas"].includes(item.id);
  if (item.id === "teacher") return code === "teacher";
  if (item.id === "vice-inbox")
    return ["vice_principal", "main_admin", "principal"].includes(code);
  if (item.id === "rules" || item.id === "behavior-forms") return code !== "student";
  if (item.id === "teacher-activity")
    return [
      "main_admin",
      "principal",
      "vice_principal",
      "counselor",
      "activity_leader",
      "teacher",
      "administrative_staff",
    ].includes(code);
  if (code === "teacher")
    return [
      "dashboard",
      "teacher",
      "attendance",
      "participation",
      "exams",
      "wheel",
      "positive",
      "violations",
      "behavior-forms",
      "boards",
      "motivation",
      "badges",
      "leaderboard",
      "cases",
      "reports",
      "student-file",
      "rules",
      "tanafas",
    ].includes(item.id);
  if (item.id === "communications") return canSendWhatsApp([code]);
  if (item.id === "alerts") return code === "main_admin" || code === "principal";
  if (item.id === "exams")
    return [
      "main_admin",
      "principal",
      "vice_principal",
      "counselor",
      "administrative_staff",
    ].includes(code);
  if (item.id === "participation") return code === "main_admin" || code === "principal";
  if (item.id === "audit" || item.id === "cancelled")
    return code === "main_admin" || code === "principal";
  if (item.id === "settings" || item.id === "staff" || item.id === "teachers")
    return code === "main_admin";
  return true;
}

function visibleSections(codes: string[], canTanafas: boolean) {
  return navigation.filter((item) =>
    item.id === "tanafas" && !canTanafas ? false : codes.some((code) => allowed(code, item)),
  );
}

const tileTones: Partial<Record<Section, string>> = {
  students: "tone-sky", teachers: "tone-sky", staff: "tone-sky", classes: "tone-sky",
  attendance: "tone-coral", permits: "tone-coral", violations: "tone-gold", "behavior-forms": "tone-gold",
  positive: "tone-mint", boards: "tone-mint", motivation: "tone-mint", badges: "tone-mint", leaderboard: "tone-mint",
};

/** بطاقات الأقسام: كل بطاقة تفتح صفحة القسم المستقلة، وحسب صلاحيات المستخدم فقط */
function SectionTiles({ codes, canTanafas, navigate }: { codes: string[]; canTanafas: boolean; navigate: (s: Section) => void }) {
  const items = visibleSections(codes, canTanafas).filter((item) => item.id !== "dashboard");
  return (
    <nav aria-label="أقسام المنصة" className="bento-grid">
      {items.map((item) => (
        <button key={item.id} type="button" className={`bento-tile ${tileTones[item.id] ?? "tone-lilac"}`} onClick={() => navigate(item.id)}>
          <span className="bento-icon"><item.icon className="size-5" /></span>
          <span className="bento-label">{item.label}</span>
        </button>
      ))}
    </nav>
  );
}

/** شريط التنقل السفلي على الجوال */
function BottomNav({ codes, canTanafas, section, navigate }: { codes: string[]; canTanafas: boolean; section: Section; navigate: (s: Section) => void }) {
  const short: Partial<Record<Section, string>> = { dashboard: "الرئيسية", students: "الطلاب", attendance: "الرصد", reports: "التقارير" };
  const items = visibleSections(codes, canTanafas).filter((item) => short[item.id]);
  if (items.length < 2) return null;
  return (
    <nav aria-label="التنقل السريع" className="bottom-nav lg:hidden">
      {items.map((item) => (
        <button key={item.id} type="button" aria-current={section === item.id ? "page" : undefined} onClick={() => navigate(item.id)}>
          <item.icon className="size-5" />
          <span>{short[item.id]}</span>
        </button>
      ))}
    </nav>
  );
}

/** قراءة القسم المفتوح من رابط الصفحة حتى لا يعود المستخدم للرئيسية عند التحديث */
function readSectionFromUrl(): Section {
  if (typeof window === "undefined") return "dashboard";
  const value = new URLSearchParams(window.location.search).get("s");
  return navigation.some((item) => item.id === value) ? (value as Section) : "dashboard";
}

export function SchoolPlatform() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [section, setSection] = useState<Section>(readSectionFromUrl);
  const [mobileNav, setMobileNav] = useState(false);
  const [dark, setDark] = useState(false);
  const { step } = useAppearance();
  const [dialog, setDialog] = useState<
    "attendance" | "late" | "violation" | "positive" | "case" | null
  >(null);
  const profileQuery = useQuery({ queryKey: ["profile"], queryFn: getCurrentProfile });
  // تحديث تلقائي لكل سجلات نقاط الانضباط (مخالفات، غيابات، تأخر، سلوك إيجابي) في لوحة القيادة
  const dashboard = useQuery({
    queryKey: ["dashboard"],
    queryFn: getDashboardData,
    enabled: Boolean(profileQuery.data) && section === "dashboard",
    refetchInterval: section === "dashboard" ? 60_000 : false,
    refetchOnWindowFocus: true,
  });
  const shell = useQuery({
    queryKey: ["school-shell"],
    queryFn: getSchoolShellData,
    enabled: Boolean(profileQuery.data),
  });
  const students = useQuery({
    queryKey: ["students"],
    queryFn: () => getStudentsForClass(),
    enabled: Boolean(dialog),
  });
  const occasionImage = useQuery({
    queryKey: ["occasion-image", shell.data?.school?.occasion_image_path],
    queryFn: () => getSchoolLogoUrl(shell.data?.school?.occasion_image_path),
    enabled: Boolean(
      shell.data?.school?.occasion_enabled && shell.data?.school?.occasion_image_path,
    ),
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  // حفظ القسم المفتوح في الرابط، ودعم زر الرجوع في المتصفح
  useEffect(() => {
    const url = new URL(window.location.href);
    if ((url.searchParams.get("s") ?? "dashboard") === section) return;
    if (section === "dashboard") url.searchParams.delete("s");
    else url.searchParams.set("s", section);
    window.history.replaceState(window.history.state, "", url.toString());
  }, [section]);
  useEffect(() => {
    const onPop = () => setSection(readSectionFromUrl());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  useEffect(() => {
    const refresh = coalesceRefresh(() => {
      for (const key of [
        ["dashboard"],
        ["school-shell"],
        ["teacher-activity"],
        ["sidebar-counts"],
        ["referrals"],
        ["notifications"],
        ["my-notifications"],
        ["school-alerts"],
        ["discipline-source"],
        ["boards"],
        ["motivation-board"],
        ["badges-data"],
        ["dashboard-badges"],
        ["reports-data"],
        ["directorate"],
        ["attendance-records"],
        ["lateness-records"],
        ["positive-records"],
        ["violation-records"],
        ["permits"],
        ["student-profile"],
        ["student-list"],
        ["cancelled-records"],
        ["my-records"],
        ["participation-records"],
        ["participation-today"],
        ["participation-day"],
        ["exam-entry"],
        ["exam-records"],
        ["school-stars"],
        ["public-stars"],
        ["tanafas"],
      ]) {
        queryClient.invalidateQueries({ queryKey: key }, { cancelRefetch: false });
      }
    });
    const tables = [
      "tanafas_achievements",
      "class_participation",
      "exams",
      "exam_scores",
      "notifications",
      "cases",
      "case_actions",
      "attendance",
      "lateness",
      "positive_behaviors",
      "behavior_violations",
      "student_permits",
      "students",
      "schools",
    ];
    let channel = supabase.channel("school-live");
    for (const table of tables)
      channel = channel.on("postgres_changes", { event: "*", schema: "public", table }, refresh);
    channel.subscribe();
    return () => {
      refresh.cancel();
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  const data = shell.data;
  const profile = profileQuery.data?.profile;
  const roles = profileQuery.data?.roles ?? [];
  const role = primaryRole(roles);
  const occasionNow = Date.now();
  const occasionStarted =
    !data?.school?.occasion_starts_at ||
    new Date(data.school.occasion_starts_at).getTime() <= occasionNow;
  const occasionNotEnded =
    !data?.school?.occasion_ends_at ||
    new Date(data.school.occasion_ends_at).getTime() >= occasionNow;
  const occasionVisible = Boolean(
    data?.school?.occasion_enabled && occasionStarted && occasionNotEnded,
  );
  const [occasionZoomOpen, setOccasionZoomOpen] = useState(false);
  useEffect(() => {
    if (data?.school?.primary_color) applyPrimaryColor(data.school.primary_color);
  }, [data?.school?.primary_color]);
  // وكيل شؤون الطلاب يبدأ من صفحته (جدول المعالجة والإغلاق) بدل لوحة القيادة
  const viceLanded = useRef(false);
  useEffect(() => {
    if (viceLanded.current || !roles.length) return;
    viceLanded.current = true;
    const isVice =
      roles.includes("vice_principal") &&
      !roles.includes("main_admin") &&
      !roles.includes("principal");
    if (isVice && !new URLSearchParams(window.location.search).get("s")) {
      const url = new URL(window.location.href);
      url.searchParams.set("s", "vice-inbox");
      window.history.replaceState(window.history.state, "", url.toString());
      setSection("vice-inbox");
    }
  }, [roles]);
  const today = new Date().toISOString().slice(0, 10);
  // «تنافس» للمعلم مقصور على من لديه إسناد في الصف الثالث أو السادس
  const teacherOnly =
    roles.includes("teacher") &&
    !roles.some((r) =>
      [
        "main_admin",
        "principal",
        "vice_principal",
        "counselor",
        "administrative_staff",
        "activity_leader",
      ].includes(r),
    );
  const tanafasAccessQuery = useQuery({
    queryKey: ["tanafas-access", profile?.id],
    queryFn: () => (profile?.id ? getMyTanafasAccess(profile.id) : Promise.resolve(false)),
    enabled: Boolean(profile?.id && teacherOnly),
  });
  const canTanafas = !teacherOnly || tanafasAccessQuery.data === true;

  const title = navigation.find((item) => item.id === section)?.label ?? "نظرة عامة";

  function openSection(nextSection: Section) {
    if (nextSection === section) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("t");
    if (nextSection === "dashboard") url.searchParams.delete("s");
    else url.searchParams.set("s", nextSection);
    window.history.pushState({ ...window.history.state, schoolSection: true }, "", url.toString());
    setSection(nextSection);
  }

  function goBack() {
    if (window.history.state?.schoolSection) {
      window.history.back();
      return;
    }
    const url = new URL(window.location.href);
    url.searchParams.delete("s");
    window.history.replaceState(window.history.state, "", url.toString());
    setSection("dashboard");
  }

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    await supabase.auth.signOut().catch(() => undefined);
    // إعادة تحميل كاملة حتى لا تبقى بيانات المستخدم السابق في الذاكرة
    window.location.replace("/");
  }
  return (
    <div dir="rtl" className="student-experience-shell min-h-screen bg-background text-foreground">
      <aside className="brand-sidebar-shell fixed inset-y-0 right-0 z-40 hidden w-72 border-l border-sidebar-border bg-sidebar text-sidebar-foreground shadow-[var(--shadow-overlay)] lg:block">
        <Sidebar
          schoolName={data?.school?.name}
          profileName={profile?.full_name}
          role={role ? roleLabels[role] : ""}
          roleCode={role}
          roles={roles}
          canTanafas={canTanafas}
          section={section}
          setSection={openSection}
          signOut={signOut}
        />
      </aside>
      <Sheet open={mobileNav} onOpenChange={setMobileNav}>
        <SheetContent side="right" className="w-72 p-0">
          <SheetHeader className="sr-only">
            <SheetTitle>التنقل</SheetTitle>
          </SheetHeader>
          <Sidebar
            schoolName={data?.school?.name}
            profileName={profile?.full_name}
            role={role ? roleLabels[role] : ""}
            roleCode={role}
            roles={roles}
            canTanafas={canTanafas}
            section={section}
            setSection={(value) => {
              openSection(value);
              setMobileNav(false);
            }}
            signOut={signOut}
          />
        </SheetContent>
      </Sheet>
      <div className="lg:ms-72">
        <header className={`brand-app-header sticky top-0 z-30 flex h-[72px] items-center gap-3 border-b border-border/60 bg-background/80 px-4 shadow-sm backdrop-blur-xl md:px-8 ${role === "student" ? "student-experience-header" : ""}`}>
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setMobileNav(true)}
            aria-label="فتح القائمة"
          >
            <Menu />
          </Button>
          {section !== "dashboard" && (
            <Button
              variant="outline"
              size="icon"
              onClick={goBack}
              aria-label="العودة"
              title="العودة"
            >
              <ArrowRight />
            </Button>
          )}
          <div className="brand-header-mark hidden shrink-0 items-center justify-center rounded-xl border border-primary/15 bg-card/90 p-1 shadow-sm sm:flex">
            <img
              src="/sultan-crown.svg"
              alt="شعار منصة السلطان المدرسية"
              className="h-10 w-10 object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-muted-foreground">
              السلطان المدرسية · الطلاب
            </p>
            <h1 className="text-base font-black leading-tight sm:text-lg">{title}</h1>
          </div>
          <div className="ms-auto flex items-center gap-1 rounded-xl border border-border/60 bg-card/70 p-1 shadow-sm">
            <Button variant="ghost" size="icon" onClick={() => step(-1)} aria-label="تصغير الخط">
              <span className="text-xs font-black">أ-</span>
            </Button>
            <Button variant="ghost" size="icon" onClick={() => step(1)} aria-label="تكبير الخط">
              <span className="text-base font-black">أ+</span>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setDark(!dark)}
              aria-label="تبديل الوضع"
            >
              {dark ? <Sun /> : <Moon />}
            </Button>
            <NotificationsBell userId={profile?.id} />
          </div>
        </header>
        {occasionVisible &&
          data?.school &&
          (data.school.occasion_title || data.school.occasion_message || occasionImage.data) && (
            <div className="border-b border-primary/20 bg-primary/5 px-4 py-3 md:px-8">
              <div className="mx-auto flex max-w-[1500px] items-center justify-center gap-3 text-center sm:gap-5">
                {occasionImage.data ? (
                  <button
                    type="button"
                    onClick={() => setOccasionZoomOpen(true)}
                    aria-label="تكبير صورة المناسبة"
                    title="اضغط لتكبير الصورة"
                    className="shrink-0 cursor-zoom-in rounded-md transition hover:opacity-85 focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    <img
                      src={occasionImage.data}
                      alt={data.school.occasion_title || "شعار المناسبة"}
                      className="size-14 object-contain sm:size-16"
                    />
                  </button>
                ) : (
                  <PartyPopper className="size-7 shrink-0 text-primary" />
                )}
                <div className="min-w-0 text-right sm:text-center">
                  {data.school.occasion_title && (
                    <p className="text-base font-black text-primary sm:text-lg">
                      {data.school.occasion_title}
                    </p>
                  )}
                  {data.school.occasion_message && (
                    <p className="mt-0.5 break-words text-sm font-medium leading-6 text-foreground">
                      {data.school.occasion_message}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        {occasionZoomOpen && occasionImage.data && (
          <Dialog open={occasionZoomOpen} onOpenChange={setOccasionZoomOpen}>
            <DialogContent className="max-w-3xl overflow-hidden p-3">
              <DialogHeader className="sr-only">
                <DialogTitle>{data?.school?.occasion_title || "صورة المناسبة"}</DialogTitle>
              </DialogHeader>
              <img
                src={occasionImage.data}
                alt={data?.school?.occasion_title || "شعار المناسبة"}
                className="mx-auto max-h-[75vh] w-auto max-w-full rounded-lg object-contain"
              />
              {data?.school?.occasion_title && (
                <p className="pb-1 text-center text-sm font-bold text-primary">
                  {data.school.occasion_title}
                </p>
              )}
            </DialogContent>
          </Dialog>
        )}
        <main className="brand-app-content mx-auto max-w-[1500px] p-4 pb-10 md:p-8">
          {profileQuery.isLoading || shell.isLoading ? (
            <Loading />
          ) : profileQuery.error || shell.error ? (
            <Empty title="تعذر تحميل البيانات" subtitle="تحقق من الاتصال ثم حاول مجددًا." />
          ) : (
            <Suspense fallback={<Loading />}>
              {section === "dashboard" &&
                (dashboard.isLoading ? (
                  <Loading />
                ) : dashboard.error ? (
                  <Empty title="تعذر تحميل البيانات" subtitle="تحقق من الاتصال ثم حاول مجددًا." />
                ) : (
                  <div className="space-y-6">
                  <SectionTiles codes={roles.length ? roles : role ? [role] : []} canTanafas={canTanafas} navigate={openSection} />
                  <Dashboard
                    data={dashboard.data}
                    onAction={setDialog}
                    navigate={openSection}
                    {...(profile?.id ? { userId: profile.id } : {})}
                    {...(role ? { role } : {})}
                  />
                  </div>
                ))}
              {section === "alerts" && <AlertsView userId={profile?.id} />}
              {section === "attendance" && (
                <AttendanceModule
                  {...(profile?.id ? { userId: profile.id } : {})}
                  {...(role ? { role } : {})}
                />
              )}
              {section === "teacher" && <TeacherWorkspace userId={profile?.id} />}
              {section === "students" && <StudentsView />}
              {section === "teachers" && <TeachersView />}
              {section === "staff" && <StaffView />}
              {section === "classes" && <ClassesView />}
              {section === "teacher-activity" && <TeacherActivityView />}
              {section === "positive" && (
                <PositiveModule
                  userId={profile?.id}
                  roles={roles}
                  canManage={roles.includes("main_admin") || roles.includes("principal")}
                />
              )}
              {section === "violations" && (
                <ViolationsView
                  userId={profile?.id}
                  roles={roles}
                  canManage={roles.includes("main_admin") || roles.includes("principal")}
                />
              )}
              {section === "behavior-forms" && (
                <BehaviorFormsView
                  userId={profile?.id}
                  schoolId={profile?.school_id ?? undefined}
                  roles={roles}
                />
              )}
              {section === "vice-inbox" && <ViceInboxView userId={profile?.id} />}
              {section === "boards" && (
                <BoardsView canSeeViolations={!roles.includes("student") || roles.length > 1} />
              )}
              {section === "motivation" && <MotivationWithDiscipline roles={roles} />}
              {section === "badges" && <BadgesView userId={profile?.id} roles={roles} />}
              {section === "leaderboard" && <LeaderboardView userId={profile?.id} roles={roles} />}
              {section === "cases" && (
                <ReferralsView
                  {...(profile?.id ? { userId: profile.id } : {})}
                  {...(role ? { role } : {})}
                  roles={roles}
                />
              )}
              {section === "permits" && <PermitsView userId={profile?.id} />}
              {section === "participation" && (
                <ParticipationView
                  userId={profile?.id}
                  canSeeAll={roles.some((r) => ["main_admin", "principal"].includes(r))}
                  teacherName={profile?.full_name}
                />
              )}
              {section === "wheel" && <RandomWheelView userId={profile?.id} />}
              {section === "initiatives" && (
                <InitiativesView
                  {...(profile?.id ? { userId: profile.id } : {})}
                  {...(profile?.school_id ? { schoolId: profile.school_id } : {})}
                />
              )}
              {section === "archive" && (
                <SchoolArchiveView
                  {...(profile?.school_id ? { schoolId: profile.school_id } : {})}
                  roles={roles}
                />
              )}
              {section === "follow-up" && (
                <FollowUpRecordsView
                  {...(profile?.id ? { userId: profile.id } : {})}
                  {...(profile?.school_id ? { schoolId: profile.school_id } : {})}
                />
              )}
              {section === "exams" && (
                <ExamsView
                  {...(profile?.id ? { userId: profile.id } : {})}
                  {...(profile?.school_id ? { schoolId: profile.school_id } : {})}
                  canSeeAll={roles.some((r) => ["main_admin", "principal"].includes(r))}
                  standardOnly={
                    !roles.some((r) => ["main_admin", "principal", "teacher"].includes(r))
                  }
                />
              )}
              {section === "nafes-tests" && (
                <NafesTestsView {...(profile?.id ? { userId: profile.id } : {})} roles={roles} />
              )}
              {section === "tanafas" &&
                (canTanafas ? (
                  <TanafasView userId={profile?.id} roles={roles} />
                ) : (
                  <Empty
                    title="تنافس غير متاح"
                    subtitle="برنامج تنافس مخصص للمعلمين المسندين للصف الثالث أو السادس."
                  />
                ))}
              {section === "communications" && <CommunicationsView />}
              {(section === "reports" || section === "my-reports") && (
                <ReportsHub userId={profile?.id} roles={roles} teacherName={profile?.full_name} />
              )}

              {section === "student-file" && <StudentProfileView />}
              {section === "rules" && (
                <BehaviorRulesView canManage={roles.includes("main_admin")} />
              )}
              {section === "settings" && (
                <SettingsView
                  school={data?.school}
                  userId={profile?.id}
                  canManageMotivation={roles.includes("main_admin") || roles.includes("principal")}
                  canManageTheme={roles.includes("main_admin")}
                  canManageCalendar={roles.some((r) =>
                    ["main_admin", "principal", "vice_principal"].includes(r),
                  )}
                  onSaved={() => {
                    queryClient.invalidateQueries({ queryKey: ["school-shell"] });
                    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
                  }}
                />
              )}
              {section === "cancelled" && (
                <CancelledRecordsView
                  userId={profile?.id}
                  canManage={roles.includes("main_admin")}
                />
              )}
              {section === "audit" && <AuditView />}
            </Suspense>
          )}
        </main>
        <BottomNav codes={roles.length ? roles : role ? [role] : []} canTanafas={canTanafas} section={section} navigate={openSection} />
        <footer className="border-t border-border/60 bg-card/35 py-5 text-center text-sm text-muted-foreground">
          {data?.school?.principal_name && (
            <p className="font-semibold text-foreground">
              مدير المدرسة / {data.school.principal_name}
            </p>
          )}
          <p className="mt-1 font-semibold text-foreground">
            مسؤول المنصة / {schoolLeadership.platformManagerName} —{" "}
            {schoolLeadership.vicePrincipalTitle}
          </p>
          <p className="mt-1">جميع الحقوق محفوظة — SulTaN AlkhaiBari</p>
        </footer>
      </div>
      <ActionDialog
        kind={dialog}
        setKind={setDialog}
        students={students.data ?? []}
        classes={data?.classes ?? []}
        userId={profile?.id}
        onSaved={() => {
          queryClient.invalidateQueries({ queryKey: ["dashboard"] });
          setDialog(null);
        }}
      />
    </div>
  );
}

/** لوحة التحفيز مع لوحة الانضباط والمخالفات كتبويبات داخلها */
function MotivationWithDiscipline({ roles }: { roles: string[] }) {
  return (
    <Tabs defaultValue="motivation" className="space-y-4">
      <TabsList className="flex w-full flex-wrap gap-1">
        <TabsTrigger value="motivation" className="flex-1">
          لوحة التحفيز
        </TabsTrigger>
        <TabsTrigger value="discipline" className="flex-1">
          لوحة الانضباط
        </TabsTrigger>
        <TabsTrigger value="violations" className="flex-1">
          المخالفات
        </TabsTrigger>
        <TabsTrigger value="stars" className="flex-1">
          نجوم المدرسة
        </TabsTrigger>
      </TabsList>
      <TabsContent value="motivation">
        <MotivationBoardView />
      </TabsContent>
      <TabsContent value="discipline">
        <DisciplineView />
      </TabsContent>
      <TabsContent value="violations">
        <ViolationCountsBoard />
      </TabsContent>
      <TabsContent value="stars">
        <SchoolStarsBoard
          canPrintCertificates={roles.some((role) => ["main_admin", "principal"].includes(role))}
        />
      </TabsContent>
    </Tabs>
  );
}

/** التقارير الشخصية والعامة في مكان واحد */
function ReportsHub({
  userId,
  roles,
  teacherName,
}: {
  userId?: string | undefined;
  roles: string[];
  teacherName?: string | undefined;
}) {
  const canSeeGeneral = roles.some((r) =>
    [
      "main_admin",
      "principal",
      "vice_principal",
      "counselor",
      "administrative_staff",
      "activity_leader",
    ].includes(r),
  );
  if (!canSeeGeneral)
    return <MyReportsView userId={userId} canSeeAll={false} teacherName={teacherName} />;
  return (
    <Tabs defaultValue="mine" className="space-y-4">
      <TabsList className="flex w-full flex-wrap gap-1">
        <TabsTrigger value="mine" className="flex-1">
          تقاريري
        </TabsTrigger>
        <TabsTrigger value="general" className="flex-1">
          التقارير العامة
        </TabsTrigger>
      </TabsList>
      <TabsContent value="mine">
        <MyReportsView
          userId={userId}
          canSeeAll={roles.some((r) => ["main_admin", "principal"].includes(r))}
          teacherName={teacherName}
        />
      </TabsContent>
      <TabsContent value="general">
        <DetailedReportsView />
      </TabsContent>
    </Tabs>
  );
}

function Sidebar({
  schoolName,
  profileName,
  role,
  roleCode,
  roles,
  canTanafas = true,
  section,
  setSection,
  signOut,
}: {
  schoolName?: string | undefined;
  profileName: string | undefined;
  role: string;
  roleCode: string | undefined;
  roles?: string[];
  canTanafas?: boolean;
  section: Section;
  setSection: (s: Section) => void;
  signOut: () => void;
}) {
  const [sultanEmail, setSultanEmail] = useState<string | null>(null);
  useEffect(() => {
    supabase.auth
      .getUser()
      .then(({ data }) => setSultanEmail(data.user?.email ?? null))
      .catch(() => undefined);
  }, []);
  const sultanReturnHref = `https://sultan-vision-platform.lovable.app/return?email=${encodeURIComponent(sultanEmail ?? "")}`;
  const codes = roles && roles.length ? roles : roleCode ? [roleCode] : [];
  const visible = visibleSections(codes, canTanafas);
  const byId = new Map(visible.map((item) => [item.id as string, item]));
  const [open, setOpen] = useState<string[]>(() =>
    navGroups.filter((g) => (g.items as string[]).includes(section)).map((g) => g.id),
  );
  useEffect(() => {
    const active = navGroups.find((g) => (g.items as string[]).includes(section));
    if (active) setOpen((prev) => (prev.includes(active.id) ? prev : [...prev, active.id]));
  }, [section]);
  const counts = useQuery({
    queryKey: ["sidebar-counts"],
    queryFn: getSidebarCounts,
    enabled: codes.some((c) =>
      [
        "main_admin",
        "principal",
        "vice_principal",
        "counselor",
        "administrative_staff",
        "activity_leader",
      ].includes(c),
    ),
    refetchInterval: 120_000,
    refetchOnWindowFocus: true,
  });
  const countFor = (id: string) => {
    if (!counts.data) return null;
    if (id === "students") return counts.data.students;
    if (id === "teachers") return counts.data.teachers;
    return null;
  };
  const rest = visible.filter(
    (item) =>
      !groupedIds.has(item.id) &&
      !topOrder.includes(item.id as Section) &&
      !bottomOrder.includes(item.id as Section),
  );
  const NavButton = ({
    item,
    nested = false,
  }: {
    item: (typeof navigation)[number];
    nested?: boolean;
  }) => (
    <Button
      variant="ghost"
      className={`brand-nav-item w-full rounded-xl border transition-all duration-200 ${nested ? "aspect-square h-auto flex-col justify-center gap-2 px-2 py-3 text-center text-xs font-bold leading-5 " + (section === item.id ? "border-sidebar-primary/45 bg-sidebar-primary/12 text-sidebar-primary shadow-md" : "border-sidebar-border/70 bg-sidebar/55 text-sidebar-foreground/80 hover:border-sidebar-primary/35 hover:bg-sidebar-accent") : "h-11 justify-start gap-3 " + (section === item.id ? "border-sidebar-primary/25 bg-sidebar-accent text-sidebar-accent-foreground shadow-sm" : "border-transparent text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground") + " font-semibold"}`}
      onClick={() => setSection(item.id)}
    >
      <span
        className={`grid shrink-0 place-items-center border ${nested ? "size-11 rounded-xl " + (section === item.id ? "border-sidebar-primary/30 bg-sidebar-primary/15 text-sidebar-primary" : "border-sidebar-border bg-sidebar-accent/70 text-sidebar-foreground/70") : "size-7 rounded-md " + (section === item.id ? "border-sidebar-primary/25 bg-sidebar-primary/10 text-sidebar-primary" : "border-sidebar-border bg-sidebar-accent/60 text-sidebar-foreground/60")}`}
      >
        <item.icon className="size-4" />
      </span>
      <span className={nested ? "line-clamp-2 whitespace-normal break-words" : "truncate"}>{item.label}</span>
      {countFor(item.id) !== null && (
        <span
          className="ms-1.5 shrink-0 rounded-full bg-sidebar-primary/12 px-2 py-0.5 text-[11px] font-bold tabular-nums text-sidebar-primary"
          title={item.id === "students" ? "عدد الطلاب النشطين" : "عدد المعلمين"}
        >
          {countFor(item.id)}
        </span>
      )}
    </Button>
  );
  return (
    <div className="brand-sidebar-content flex h-full flex-col p-4">
      <div className="brand-sidebar-header border-b border-sidebar-border px-2 pb-5 pt-2">
        <div className="flex items-center gap-3">
          <div className="brand-sidebar-logo shrink-0 rounded-xl border border-sidebar-border bg-card p-1.5 shadow-md">
            <img
              src={officialLogoAsset.url}
              alt="شعار منصة السلطان المدرسية"
              className="h-14 w-16 object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="truncate font-black text-sidebar-foreground">منصة السلطان المدرسية</p>
            <p className="mt-0.5 truncate text-xs text-sidebar-foreground/55">
              {schoolName ?? "منصة تعليمية ذكية"}
            </p>
          </div>
        </div>
      </div>
      <nav className="mt-4 space-y-1.5 overflow-y-auto pb-4 [scrollbar-width:thin]">
        {topOrder.map((id) => {
          const item = byId.get(id);
          return item ? <NavButton key={id} item={item} /> : null;
        })}
        {navGroups.map((group) => {
          const items = group.items
            .map((id) => byId.get(id))
            .filter(Boolean) as (typeof navigation)[number][];
          if (!items.length) return null;
          const isOpen = open.includes(group.id);
          return (
            <div
              key={group.id}
              className="rounded-xl border border-sidebar-border bg-sidebar-accent/35 p-1"
            >
              <button
                type="button"
                onClick={() =>
                  setOpen((prev) =>
                    prev.includes(group.id)
                      ? prev.filter((x) => x !== group.id)
                      : [...prev, group.id],
                  )
                }
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-right text-sm font-bold text-sidebar-foreground/85 transition-colors hover:bg-sidebar-accent"
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-md border border-sidebar-primary/20 bg-sidebar-primary/10 text-sidebar-primary">
                  <group.icon className="size-4" />
                </span>
                <span className="flex-1 truncate">{group.label}</span>
                <ChevronLeft
                  className={`size-4 shrink-0 text-sidebar-foreground/45 transition-transform ${isOpen ? "-rotate-90" : ""}`}
                />
              </button>
              {isOpen && (
                <div className="grid grid-cols-2 gap-2 px-1.5 pb-2 pt-1">
                  {items.map((item) => (
                    <NavButton key={item.id} item={item} nested />
                  ))}
                </div>
              )}
            </div>
          );
        })}
        {rest.map((item) => (
          <NavButton key={item.id} item={item} />
        ))}
        {bottomOrder.map((id) => {
          const item = byId.get(id);
          return item ? <NavButton key={id} item={item} /> : null;
        })}
      </nav>
      <div className="mt-auto border-t border-sidebar-border pt-4">
        <div className="mb-3 rounded-xl bg-sidebar-accent/55 px-3 py-2.5">
          <p className="truncate text-sm font-bold text-sidebar-foreground">
            {profileName ?? "المستخدم"}
          </p>
          <p className="mt-0.5 text-xs text-sidebar-foreground/55">{role}</p>
        </div>
        <Button asChild className="mb-2 w-full">
          <a href={sultanReturnHref} target="_blank" rel="noopener noreferrer">
            العودة إلى منصة السلطان المدرسية
          </a>
        </Button>
        <Button
          variant="ghost"
          className="w-full border border-sidebar-border text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground"
          onClick={signOut}
        >
          تسجيل الخروج
        </Button>
      </div>
    </div>
  );
}

function Dashboard({
  data,
  onAction,
  navigate,
  userId,
  role,
}: {
  data: Awaited<ReturnType<typeof getDashboardData>> | undefined;
  onAction: (v: (typeof actionKinds)[number]["id"]) => void;
  navigate: (v: Section) => void;
  userId?: string;
  role?: string;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const studentFile = useStudentFileDialog();
  const absences = (data?.attendance ?? []).filter((a) => a.status !== "present");
  const fullDayToday = logicalFullDayAbsences(absences.filter((a) => a.attendance_date === today));
  const periodToday = logicalPeriodAbsences(absences.filter((a) => a.attendance_date === today));

  const fullDayStudentsToday = new Set(fullDayToday.map((a) => a.student_id));
  const totalStudents = data?.students.length ?? 0;
  const metrics = [
    ["إجمالي الطلاب", totalStudents, Users, "مسجل نشط", "students"],
    [
      "الحضور اليوم",
      Math.max(totalStudents - fullDayStudentsToday.size, 0),
      UserRoundCheck,
      "حاضر تلقائيًا (غير المسجلين غيابًا ليوم كامل)",
      "attendance",
    ],
    [
      "غياب يوم كامل اليوم",
      fullDayStudentsToday.size,
      UserX,
      `${fullDayToday.filter((a) => a.status === "excused").length} بعذر · ${fullDayToday.filter((a) => a.status !== "excused").length} بدون عذر`,
      "attendance",
    ],
    [
      "غياب عن الحصص اليوم",
      periodToday.length,
      ClipboardCheck,
      `${new Set(periodToday.map((a) => a.student_id)).size} طالب · من رصد المعلمين والوكيل والموجه`,
      "attendance",
    ],
    [
      "حالات التأخر",
      data?.lateness.filter((a) => a.late_date === today).length ?? 0,
      Clock3,
      "اليوم",
      "attendance",
    ],
    [
      "طلاب السلوك الإيجابي",
      new Set(data?.positives.map((p) => p.student_id)).size,
      Sparkles,
      "طلاب حاصلون على نقاط",
      "positive",
    ],
    [
      "طلاب لديهم مخالفات",
      new Set(data?.violations.map((v) => v.student_id)).size,
      AlertTriangle,
      "طلاب مسجل عليهم مخالفات",
      "violations",
    ],
    [
      "الحالات المفتوحة",
      data?.cases.filter((c) => !["resolved", "closed"].includes(c.status)).length ?? 0,
      FolderKanban,
      "تحتاج متابعة",
      "cases",
    ],
    [
      "لدى وكيل شؤون الطلاب",
      data?.cases.filter((c) => ["with_vice_principal", "in_progress"].includes(c.status)).length ??
        0,
      ShieldCheck,
      "بانتظار إجراء الوكيل",
      "cases",
    ],
    [
      "لدى الموجه الطلابي",
      data?.cases.filter((c) =>
        ["with_counselor", "follow_up", "awaiting_guardian"].includes(c.status),
      ).length ?? 0,
      UserRoundCheck,
      "إحالات إرشادية",
      "cases",
    ],
    [
      "الحالات المغلقة",
      data?.cases.filter((c) => c.status === "closed").length ?? 0,
      CheckCircle2,
      "مكتملة ومعتمدة",
      "cases",
    ],
  ] as const;
  const teacherActivity = useQuery({
    queryKey: ["teacher-activity"],
    queryFn: getTeacherActivityData,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
  // يستخدم الملخص المصدر نفسه لتقرير فعالية المعلم حتى يتطابق الترتيب في الموضعين.
  const activity = (teacherActivity.data?.rows ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    count: row.total,
    points: row.positivePoints,
    monthly: row.monthly,
  }));
  const totalOps = teacherActivity.data?.grandTotal || 1;
  const monthPrefix = today.slice(0, 7);
  const monthOps = (id: string) =>
    activity.find((row) => row.id === id)?.monthly.find((row) => row.month === monthPrefix)
      ?.total ?? 0;
  const repeatedStudents = (data?.students ?? [])
    .map((student) => ({
      id: student.id,
      name: student.full_name,
      count: data?.cases.filter((c) => c.student_id === student.id).length ?? 0,
    }))
    .filter((s) => s.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
  const badgeBoard = useQuery({
    queryKey: ["dashboard-badges"],
    queryFn: getBadgeData,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
  const studentMeta = (id: string) => {
    const s = data?.students.find((x) => x.id === id);
    return { name: s?.full_name ?? "طالب", cls: className(data, s?.class_id ?? null) };
  };
  const topAbsent = (data?.students ?? [])
    .map((s) => ({
      id: s.id,
      name: s.full_name,
      cls: className(data, s.class_id),
      count: logicalFullDayAbsences(absences.filter((a) => a.student_id === s.id)).length,
    }))
    .filter((s) => s.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
  const topPeriodAbsent = (data?.students ?? [])
    .map((s) => ({
      id: s.id,
      name: s.full_name,
      cls: className(data, s.class_id),
      count: logicalPeriodAbsences(absences.filter((a) => a.student_id === s.id)).length,
    }))
    .filter((s) => s.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
  const topLate = (data?.students ?? [])
    .map((s) => ({
      id: s.id,
      name: s.full_name,
      cls: className(data, s.class_id),
      count: data?.lateness.filter((l) => l.student_id === s.id).length ?? 0,
      minutes:
        data?.lateness
          .filter((l) => l.student_id === s.id)
          .reduce((sum, l) => sum + l.minutes_late, 0) ?? 0,
    }))
    .filter((s) => s.count > 0)
    .sort((a, b) => b.count - a.count || b.minutes - a.minutes)
    .slice(0, 10);
  const topViolators = (data?.students ?? [])
    .map((s) => ({
      id: s.id,
      name: s.full_name,
      cls: className(data, s.class_id),
      count: data?.violations.filter((v) => v.student_id === s.id).length ?? 0,
    }))
    .filter((s) => s.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
  const pointLeaders = (data?.students ?? [])
    .map((s) => ({
      id: s.id,
      name: s.full_name,
      cls: className(data, s.class_id),
      points:
        data?.positives
          .filter((p) => p.student_id === s.id)
          .reduce((sum, p) => sum + p.points, 0) ?? 0,
    }))
    .filter((s) => s.points > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, 5);
  const badgeAwards = (badgeBoard.data?.awards ?? []).filter((a) => a.status === "active");
  const badgeLeaders = Object.entries(
    badgeAwards.reduce<Record<string, { count: number; points: number }>>((acc, a) => {
      const row = acc[a.student_id] ?? (acc[a.student_id] = { count: 0, points: 0 });
      row.count += 1;
      row.points += a.points_granted;
      return acc;
    }, {}),
  )
    .map(([id, v]) => ({ id, ...studentMeta(id), ...v }))
    .sort((a, b) => b.count - a.count || b.points - a.points)
    .slice(0, 5);
  const classRanking = (data?.classes ?? [])
    .map((c) => ({
      id: c.id,
      name: c.name.includes(c.grades?.name ?? "￼")
        ? c.name
        : `${c.grades?.name ?? ""} / ${c.name}`.trim(),
      points:
        data?.positives
          .filter((p) => data.students.find((s) => s.id === p.student_id)?.class_id === c.id)
          .reduce((sum, p) => sum + p.points, 0) ?? 0,
      members: data?.students.filter((s) => s.class_id === c.id).length ?? 0,
    }))
    .filter((c) => c.members > 0)
    .sort((a, b) => b.points - a.points)
    .slice(0, 10);
  return (
    <div className="app-enter space-y-6">
      <section className="dashboard-brand-hero relative overflow-hidden rounded-lg bg-[image:var(--gradient-hero)] p-5 text-primary-foreground shadow-[var(--shadow-card-hover)] md:p-7">
        <div className="absolute inset-0 opacity-[.07] school-pattern" />
        <div className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-5">
          <div className="min-w-0">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-primary-foreground/20 bg-primary-foreground/10 px-3 py-1 text-xs font-bold backdrop-blur">
              <span className="size-1.5 rounded-full bg-sidebar-primary" />
              متابعة يومية دقيقة لأداء المدرسة
            </div>
            <h2 className="text-2xl font-black md:text-3xl">صباح الخير، هذه صورة اليوم</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 opacity-75">
              مؤشرات المدرسة الأساسية في مساحة موحدة تساعدك على المتابعة واتخاذ القرار.
            </p>
          </div>
          <div className="relative hidden shrink-0 rounded-lg border border-primary-foreground/15 bg-card/95 p-2 shadow-[var(--shadow-overlay)] sm:block">
            <img
              src={officialLogoAsset.url}
              alt="شعار منصة السلطان المدرسية"
              className="h-20 w-24 object-contain md:h-24 md:w-28"
            />
          </div>
        </div>
      </section>
      <CalendarNowBadge />
      <DisciplineSummaryCard onOpen={() => navigate("motivation")} />
      <div className="app-card-grid">
        {metrics.map(([label, value, Icon, note, target]) => (
          <button
            type="button"
            onClick={() => navigate(target)}
            key={label}
            className="dashboard-metric-card group flex min-h-36 flex-col rounded-lg border border-border/70 bg-card p-5 text-right shadow-[var(--shadow-card)] transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-[var(--shadow-card-hover)]"
          >
            <div className="flex w-full items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-medium text-muted-foreground">{label}</p>
                <p className="mt-2 text-3xl font-black">{value}</p>
              </div>
              <div className="app-icon-tile transition-transform duration-200 group-hover:scale-105">
                <Icon className="size-5" />
              </div>
            </div>
            <p className="mt-auto pt-3 text-xs leading-5 text-muted-foreground">{note}</p>
          </button>
        ))}
      </div>
      {role !== "teacher" && <AdminLiveTable onOpenStudent={studentFile.openStudent} />}
      <section className="dashboard-content-panel app-panel p-5">
        <div className="mb-4">
          <h3 className="font-black">إجراءات سريعة</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            الوصول المباشر إلى أكثر العمليات استخدامًا
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {actionKinds.map((a) => (
            <Button
              key={a.id}
              variant="outline"
              className="app-action-card group"
              onClick={() => onAction(a.id)}
            >
              <span className="app-icon-tile size-10 transition-transform duration-200 group-hover:scale-105">
                <a.icon className="size-5" />
              </span>
              <span className="w-full text-sm">{a.label}</span>
            </Button>
          ))}
        </div>
      </section>
      <section className="app-panel p-5">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="font-black">أكثر المعلمين تفاعلاً</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {role === "teacher"
                ? "ترتيب تنافسي حسب العمليات المسجلة، ومكانك بينهم"
                : "نسبة التفاعل من إجمالي العمليات المسجلة (غياب وتأخر واستئذان وسلوك إيجابي ومشاركة صفية)"}
            </p>
          </div>
          {role !== "teacher" && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => navigate("teacher-activity")}>
                تقرير فعالية المعلم
              </Button>
              <Button size="sm" variant="ghost" onClick={() => navigate("leaderboard")}>
                لوحة المتصدرين
              </Button>
            </div>
          )}
        </div>
        <div className="grid auto-rows-fr gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {activity.slice(0, 6).map((a, i) => {
            const share = Math.round((a.count / totalOps) * 1000) / 10;
            const month = monthOps(a.id);
            const me = a.id === userId;
            return (
              <button
                type="button"
                key={a.id}
                onClick={() => navigate(role === "teacher" ? "leaderboard" : "teacher-activity")}
                className={`h-full rounded-lg border p-4 text-right transition hover:bg-muted ${me ? "border-primary/50 bg-primary/5" : "border-border/60 bg-muted/60 hover:border-primary/30"}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">
                      {i + 1}. {a.name}
                      {me && " (أنت)"}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {a.count} عملية · {month} هذا الشهر · {a.points} نقطة إيجابية
                    </p>
                  </div>
                  <Badge variant="outline">{share}%</Badge>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-background">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${Math.min(share, 100)}%` }}
                  />
                </div>
              </button>
            );
          })}
          {!activity.length && (
            <p className="text-sm text-muted-foreground">لا توجد تفاعلات مسجلة بعد.</p>
          )}
        </div>
        {role === "teacher" &&
          activity.length > 0 &&
          activity.findIndex((a) => a.id === userId) > 5 &&
          (() => {
            const i = activity.findIndex((a) => a.id === userId);
            const a = activity[i]!;
            const share = Math.round((a.count / totalOps) * 1000) / 10;
            return (
              <div className="mt-3 rounded-lg border border-primary/50 bg-primary/5 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">
                      {i + 1}. {a.name} (أنت)
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {a.count} عملية · {monthOps(a.id)} هذا الشهر · {a.points} نقطة إيجابية
                    </p>
                  </div>
                  <Badge variant="outline">{share}%</Badge>
                </div>
              </div>
            );
          })()}
      </section>
      <div className="grid gap-5 lg:grid-cols-3">
        {[
          {
            title: "الطلاب الأكثر غيابًا (يوم كامل)",
            rows: topAbsent.map((s) => ({ ...s, badge: `${s.count} يوم` })),
            target: "attendance" as Section,
            empty: "لا توجد حالات غياب يوم كامل.",
          },
          {
            title: "الطلاب الأكثر غيابًا عن الحصص",
            rows: topPeriodAbsent.map((s) => ({ ...s, badge: `${s.count} حصة` })),
            target: "attendance" as Section,
            empty: "لا توجد حالات غياب عن الحصص.",
          },
          {
            title: "الطلاب الأكثر تأخرًا",
            rows: topLate.map((s) => ({ ...s, badge: `${s.count} تأخر · ${s.minutes} دقيقة` })),
            target: "attendance" as Section,
            empty: "لا توجد حالات تأخر مسجلة.",
          },
          {
            title: "الطلاب الأكثر مخالفات",
            rows: topViolators.map((s) => ({ ...s, badge: `${s.count} مخالفة` })),
            target: "violations" as Section,
            empty: "لا توجد مخالفات مسجلة.",
          },
        ].map((card) => (
          <section
            key={card.title}
            className="dashboard-ranking-card rounded-lg border bg-card p-5"
          >
            <h3 className="font-bold">{card.title}</h3>
            <p className="mt-1 text-xs text-muted-foreground">أعلى ١٠ طلاب</p>
            <div className="mt-4 space-y-2">
              {card.rows.map((s, i) => (
                <button
                  type="button"
                  key={s.id}
                  onClick={() => studentFile.openStudent(s.id)}
                  className="flex w-full items-center gap-3 rounded-md bg-muted p-3 text-right transition hover:border-primary"
                >
                  <span className="grid size-7 shrink-0 place-items-center rounded-md bg-background text-xs font-bold">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[.78rem] leading-snug font-medium">{s.name}</span>
                    <span className="block text-[.7rem] text-muted-foreground">{s.cls}</span>
                  </span>
                  <Badge variant="outline">{s.badge}</Badge>
                </button>
              ))}
              {!card.rows.length && <p className="text-sm text-muted-foreground">{card.empty}</p>}
            </div>
          </section>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <section className="rounded-lg border bg-card p-5">
          <h3 className="font-bold">المتصدرون بالنقاط</h3>
          <p className="mt-1 text-xs text-muted-foreground">أول ٥ طلاب في نقاط السلوك الإيجابي</p>
          <div className="mt-4 space-y-2">
            {pointLeaders.map((s, i) => (
              <button
                type="button"
                key={s.id}
                onClick={() => navigate("leaderboard")}
                className="flex w-full items-center gap-3 rounded-md bg-muted p-3 text-right transition hover:border-primary"
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-md bg-background text-xs font-bold">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[.78rem] leading-snug font-medium">{s.name}</span>
                  <span className="block text-[.7rem] text-muted-foreground">{s.cls}</span>
                </span>
                <Badge>+{s.points}</Badge>
              </button>
            ))}
            {!pointLeaders.length && (
              <p className="text-sm text-muted-foreground">لا توجد نقاط مسجلة بعد.</p>
            )}
          </div>
        </section>
        <section className="rounded-lg border bg-card p-5">
          <h3 className="font-bold">المتصدرون بالشارات</h3>
          <p className="mt-1 text-xs text-muted-foreground">أول ٥ طلاب في الشارات الممنوحة</p>
          <div className="mt-4 space-y-2">
            {badgeLeaders.map((s, i) => (
              <button
                type="button"
                key={s.id}
                onClick={() => navigate("badges")}
                className="flex w-full items-center gap-3 rounded-md bg-muted p-3 text-right transition hover:border-primary"
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-md bg-background text-xs font-bold">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[.78rem] leading-snug font-medium">{s.name}</span>
                  <span className="block text-[.7rem] text-muted-foreground">{s.cls}</span>
                </span>
                <Badge>
                  {s.count} شارة · {s.points} نقطة
                </Badge>
              </button>
            ))}
            {!badgeLeaders.length && (
              <p className="text-sm text-muted-foreground">لا توجد شارات ممنوحة بعد.</p>
            )}
          </div>
        </section>
        <section className="rounded-lg border bg-card p-5">
          <h3 className="font-bold">ترتيب الفصول</h3>
          <p className="mt-1 text-xs text-muted-foreground">حسب مجموع نقاط السلوك الإيجابي</p>
          <div className="mt-4 space-y-2">
            {classRanking.map((c, i) => (
              <button
                type="button"
                key={c.id}
                onClick={() => navigate("motivation")}
                className="flex w-full items-center gap-3 rounded-md bg-muted p-3 text-right transition hover:border-primary"
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-md bg-background text-xs font-bold">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 break-words text-[.78rem] leading-snug font-medium">
                  {c.name}
                </span>
                <Badge variant="outline">{c.points} نقطة</Badge>
              </button>
            ))}
            {!classRanking.length && (
              <p className="text-sm text-muted-foreground">لا توجد فصول نشطة.</p>
            )}
          </div>
        </section>
      </div>
      {role !== "teacher" && (
        <section className="rounded-lg border bg-card p-5">
          <h3 className="font-bold">الطلاب الأكثر تكرارًا للحالات</h3>
          <div className="mt-4 space-y-2">
            {repeatedStudents.map((s) => (
              <button
                type="button"
                key={s.id}
                onClick={() => studentFile.openStudent(s.id)}
                className="flex w-full items-center justify-between rounded-md bg-muted p-3 text-right"
              >
                <span>{s.name}</span>
                <Badge variant="outline">{s.count} حالة</Badge>
              </button>
            ))}
            {!repeatedStudents.length && (
              <p className="text-sm text-muted-foreground">لا توجد حالات مسجلة.</p>
            )}
          </div>
        </section>
      )}
      <StudentFileDialog studentId={studentFile.studentId} onClose={studentFile.closeStudent} />
    </div>
  );
}

const actionKinds = [
  { id: "attendance" as const, label: "تسجيل الحضور", icon: ClipboardCheck },
  { id: "late" as const, label: "تسجيل تأخر", icon: Clock3 },
  { id: "violation" as const, label: "إضافة مخالفة", icon: AlertTriangle },
  { id: "positive" as const, label: "سلوك إيجابي", icon: Sparkles },
  { id: "case" as const, label: "فتح إحالة", icon: FolderKanban },
];

function BehaviorView({
  data,
  onAction,
}: {
  data: Awaited<ReturnType<typeof getDashboardData>> | undefined;
  onAction: (v: "violation" | "positive") => void;
}) {
  return (
    <Module
      title="السلوك الطلابي"
      subtitle="المخالفات والتعزيز الإيجابي في شاشة واحدة"
      actions={
        <>
          <Button onClick={() => onAction("positive")}>
            <Sparkles /> إضافة نقطة إيجابية
          </Button>
          <Button variant="outline" onClick={() => onAction("violation")}>
            <AlertTriangle /> تسجيل مخالفة
          </Button>
        </>
      }
    >
      <Tabs defaultValue="positive" dir="rtl">
        <TabsList>
          <TabsTrigger value="positive">السلوك الإيجابي</TabsTrigger>
          <TabsTrigger value="violations">المخالفات</TabsTrigger>
        </TabsList>
        <TabsContent value="positive">
          <DataTable
            headers={["الطالب", "النقاط", "التاريخ"]}
            rows={(data?.positives ?? []).map((r) => [
              studentName(data, r.student_id),
              <Badge key="p">+{r.points}</Badge>,
              formatDate(r.awarded_at),
            ])}
          />
        </TabsContent>
        <TabsContent value="violations">
          <DataTable
            headers={["الطالب", "الخطورة", "الحالة"]}
            rows={(data?.violations ?? []).map((r) => [
              studentName(data, r.student_id),
              severityLabels[r.severity],
              r.status === "open" ? "مفتوحة" : "تمت المعالجة",
            ])}
          />
        </TabsContent>
      </Tabs>
    </Module>
  );
}
function CasesView({
  data,
  onAction,
}: {
  data: Awaited<ReturnType<typeof getDashboardData>> | undefined;
  onAction: (v: "case") => void;
}) {
  const [selected, setSelected] = useState<NonNullable<typeof data>["cases"][number] | null>(null);
  return (
    <Module
      title="الحالات والإحالات"
      subtitle="المعلم أو الإداري ← وكيل شؤون الطلاب ← الموجه الطلابي"
      actions={
        <Button onClick={() => onAction("case")}>
          <Plus /> فتح إحالة
        </Button>
      }
    >
      <div className="grid gap-3">
        {(data?.cases ?? []).map((item) => (
          <button
            type="button"
            key={item.id}
            onClick={() => setSelected(item)}
            className="flex flex-wrap items-center gap-4 rounded-md border p-4 text-right transition hover:border-primary"
          >
            <div className="grid size-10 place-items-center rounded-md bg-secondary">
              <FolderKanban className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{item.title}</p>
              <p className="text-xs text-muted-foreground">
                {studentName(data, item.student_id)} · {item.referral_reason ?? "بدون سبب"} ·{" "}
                {formatDate(item.created_at)}
              </p>
            </div>
            <Badge variant="outline">{caseLabel(item.status)}</Badge>
            <ChevronLeft className="size-4 text-muted-foreground" />
          </button>
        ))}
        {!data?.cases.length && (
          <Empty title="لا توجد حالات" subtitle="ستظهر الحالات الجديدة هنا مع خطها الزمني." />
        )}
      </div>
      {selected && <CaseTimeline item={selected} close={() => setSelected(null)} />}
    </Module>
  );
}
function CaseTimeline({
  item,
  close,
}: {
  item: {
    id: string;
    title: string;
    status: CaseStatus;
    problem_details: string | null;
    referrer_action: string | null;
  };
  close: () => void;
}) {
  const qc = useQueryClient();
  const profile = useQuery({ queryKey: ["profile"], queryFn: getCurrentProfile }).data;
  const actions = useQuery({
    queryKey: ["case-actions", item.id],
    queryFn: () => getCaseActions(item.id),
  });
  const staff = useQuery({ queryKey: ["staff-list"], queryFn: getStaffList });
  const [status, setStatus] = useState<CaseStatus>(item.status);
  const [assignee, setAssignee] = useState("");
  const [notes, setNotes] = useState("");
  async function save() {
    if (!profile?.profile?.id) return;
    if (assignee) {
      await routeCase({
        caseId: item.id,
        assigneeId: assignee,
        actorId: profile.profile!.id,
        notes,
      });
    } else
      await updateCaseStatus({
        caseId: item.id,
        fromStatus: item.status,
        toStatus: status,
        notes,
        userId: profile.profile!.id,
      });
    notifySuccess("تم تحديث مسار الحالة");
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["case-actions", item.id] });
  }
  return (
    <Dialog open onOpenChange={close}>
      <DialogContent dir="rtl">
        <DialogHeader>
          <DialogTitle>{item.title}</DialogTitle>
        </DialogHeader>
        {item.problem_details && (
          <div className="rounded-md bg-muted p-3 text-sm">
            <b>المشكلة:</b> {item.problem_details}
            <br />
            <b>إجراء المحيل:</b> {item.referrer_action ?? "—"}
          </div>
        )}
        <div className="max-h-60 space-y-3 overflow-auto">
          {actions.data?.map((a) => (
            <div key={a.id} className="border-s-2 border-primary ps-3">
              <p className="text-sm font-medium">{caseLabel(a.to_status ?? item.status)}</p>
              <p className="text-xs text-muted-foreground">
                {a.notes ?? a.action_type} · {formatDate(a.created_at)}
              </p>
            </div>
          ))}
        </div>
        <Label>تحويل إلى وكيل أو موجه</Label>
        <Select value={assignee} onValueChange={setAssignee}>
          <SelectTrigger>
            <SelectValue placeholder="اختر المستلم" />
          </SelectTrigger>
          <SelectContent>
            {staff.data?.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.full_name} — {s.role === "counselor" ? "موجه طلابي" : "وكيل"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {!assignee && (
          <>
            <Label>نقل الحالة إلى</Label>
            <Select value={status} onValueChange={(v) => setStatus(v as CaseStatus)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["new", "referred", "in_progress", "awaiting_guardian", "resolved", "closed"].map(
                  (v) => (
                    <SelectItem key={v} value={v}>
                      {caseLabel(v)}
                    </SelectItem>
                  ),
                )}
              </SelectContent>
            </Select>
          </>
        )}
        <Textarea
          placeholder="ملاحظات الإجراء"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
        <div className="flex gap-2">
          <Button onClick={save}>حفظ الإجراء</Button>
          <Button
            variant="outline"
            onClick={async () => {
              if (!profile?.profile?.id) return;
              try {
                await acknowledgeCase({
                  caseId: item.id,
                  actorId: profile.profile!.id,
                  actorName: profile.profile!.full_name,
                });
                notifySuccess("تم تأكيد استلام الإحالة وإشعار المحيل");
                qc.invalidateQueries({ queryKey: ["dashboard"] });
                qc.invalidateQueries({ queryKey: ["case-actions", item.id] });
              } catch {
                toast.error("تعذر تأكيد الاستلام");
              }
            }}
          >
            <CheckCircle2 /> تأكيد الاستلام
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
function ReportsView({ data }: { data: Awaited<ReturnType<typeof getDashboardData>> | undefined }) {
  const [preview, setPreview] = useState<
    { student_number: string; full_name: string; class_name: string; error: string | null }[]
  >([]);
  const rows =
    data?.students.map((s) => ({
      "رقم الطالب": s.student_number,
      "اسم الطالب": s.full_name,
      الفصل: className(data, s.class_id),
    })) ?? [];
  async function exportExcel() {
    const XLSX = await import("xlsx");
    const sheet = XLSX.utils.json_to_sheet(rows);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "الطلاب");
    XLSX.writeFile(book, "تقرير-الطلاب.xlsx");
  }
  async function exportPdf() {
    await downloadOfficialReport({
      title: "تقرير طلاب المدرسة",
      schoolName: data?.school?.name ?? null,
      academicYear: data?.school?.academic_year_label ?? null,
      headers: ["رقم الطالب", "اسم الطالب", "الفصل"],
      rows: rows.map((r) => [r["رقم الطالب"], r["اسم الطالب"], r["الفصل"]]),
      summary: [`إجمالي الطلاب: ${rows.length}`],
    });
  }
  async function readFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const XLSX = await import("xlsx");
    const book = XLSX.read(await file.arrayBuffer());
    const firstName = book.SheetNames[0];
    if (!firstName) return;
    const first = book.Sheets[firstName];
    if (!first) return;
    const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(first);
    setPreview(
      raw.map((r) => {
        const number = String(r["رقم الطالب"] ?? "").trim(),
          name = String(r["اسم الطالب"] ?? "").trim(),
          class_name = String(r["الفصل"] ?? "").trim();
        return {
          student_number: number,
          full_name: name,
          class_name,
          error:
            !number || !name || !class_name
              ? "بيانات ناقصة"
              : data?.classes.some((c) => c.name === class_name)
                ? null
                : "الفصل غير موجود",
        };
      }),
    );
  }
  async function saveImport() {
    const schoolId = data?.school?.id;
    if (!data || !schoolId || preview.some((r) => r.error)) return;
    await importStudents(
      preview.map((r) => ({
        student_number: r.student_number,
        full_name: r.full_name,
        class_id: data.classes.find((c) => c.name === r.class_name)?.id ?? "",
        school_id: schoolId,
      })),
    );
    notifySuccess("تم استيراد الطلاب");
    setPreview([]);
  }
  return (
    <Module title="التقارير" subtitle="تقارير الطالب والفصل والمدرسة مع تصدير وطباعة">
      <div className="grid gap-4 sm:grid-cols-3">
        <ReportCard
          title="تقرير Excel"
          subtitle={`${rows.length} طالب`}
          onClick={exportExcel}
          icon={FileSpreadsheet}
        />
        <ReportCard
          title="تقرير PDF عربي"
          subtitle="جاهز للطباعة"
          onClick={exportPdf}
          icon={FileDown}
        />
        <ReportCard
          title="طباعة التقرير"
          subtitle="السجل الحالي"
          onClick={() => window.print()}
          icon={Download}
        />
      </div>
      <div className="mt-6 rounded-lg border border-dashed p-8 text-center">
        <Upload className="mx-auto text-muted-foreground" />
        <h3 className="mt-3 font-bold">استيراد الطلاب من Excel</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          الأعمدة المطلوبة: رقم الطالب، اسم الطالب، الفصل.
        </p>
        <Input
          type="file"
          accept=".xlsx,.xls"
          className="mx-auto mt-4 max-w-sm"
          onChange={readFile}
        />
      </div>
      {preview.length > 0 && (
        <div className="mt-5">
          <DataTable
            headers={["رقم الطالب", "الاسم", "الفصل", "التحقق"]}
            rows={preview.map((r) => [
              r.student_number,
              r.full_name,
              r.class_name,
              r.error ? <Badge variant="destructive">{r.error}</Badge> : <Badge>صحيح</Badge>,
            ])}
          />
          <Button
            className="mt-4"
            onClick={saveImport}
            disabled={preview.some((r) => Boolean(r.error))}
          >
            حفظ {preview.length} طالب
          </Button>
        </div>
      )}
    </Module>
  );
}
function SettingsView({
  school,
  userId,
  canManageMotivation,
  onSaved,
  canManageTheme,
  canManageCalendar,
}: {
  userId: string | undefined;
  canManageMotivation: boolean;
  school:
    | {
        id: string;
        name: string;
        academic_year_label: string;
        timezone: string;
        primary_color: string;
        logo_path: string | null;
        principal_name?: string | null;
        occasion_enabled: boolean;
        occasion_title: string | null;
        occasion_message: string | null;
        occasion_image_path: string | null;
        occasion_starts_at: string | null;
        occasion_ends_at: string | null;
      }
    | null
    | undefined;
  onSaved: () => void;
  canManageTheme: boolean;
  canManageCalendar?: boolean;
}) {
  const qc = useQueryClient();
  const [name, setName] = useState(school?.name ?? "");
  const [year, setYear] = useState(school?.academic_year_label ?? "");
  const [color, setColor] = useState(school?.primary_color ?? "#1D4ED8");
  const [principal, setPrincipal] = useState(school?.principal_name ?? "");
  const [occasionEnabled, setOccasionEnabled] = useState(school?.occasion_enabled ?? false);
  const [occasionTitle, setOccasionTitle] = useState(school?.occasion_title ?? "");
  const [occasionMessage, setOccasionMessage] = useState(school?.occasion_message ?? "");
  const [occasionStartsAt, setOccasionStartsAt] = useState(
    toDateTimeInput(school?.occasion_starts_at),
  );
  const [occasionEndsAt, setOccasionEndsAt] = useState(toDateTimeInput(school?.occasion_ends_at));
  const [occasionPreviewOpen, setOccasionPreviewOpen] = useState(false);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [occasionPreview, setOccasionPreview] = useState<string | null>(null);
  const [logoBusy, setLogoBusy] = useState(false);
  const [occasionBusy, setOccasionBusy] = useState(false);
  const logo = useQuery({
    queryKey: ["settings-school-logo", school?.logo_path],
    queryFn: () => getSchoolLogoUrl(school?.logo_path),
    enabled: Boolean(school?.logo_path),
  });
  const occasionImage = useQuery({
    queryKey: ["settings-occasion-image", school?.occasion_image_path],
    queryFn: () => getSchoolLogoUrl(school?.occasion_image_path),
    enabled: Boolean(school?.occasion_image_path),
  });
  async function save() {
    if (!school || !name.trim() || !year.trim()) return;
    if (
      canManageTheme &&
      occasionEnabled &&
      !occasionTitle.trim() &&
      !occasionMessage.trim() &&
      !school.occasion_image_path &&
      !occasionPreview
    ) {
      toast.error("أضف عنوانًا أو عبارة أو صورة للمناسبة");
      return;
    }
    if (
      occasionStartsAt &&
      occasionEndsAt &&
      new Date(occasionEndsAt) <= new Date(occasionStartsAt)
    ) {
      toast.error("وقت الانتهاء يجب أن يكون بعد وقت البدء");
      return;
    }
    await saveSchoolSettings({
      schoolId: school.id,
      name,
      academicYear: year,
      ...(canManageTheme
        ? {
            primaryColor: color,
            principalName: principal,
            occasionEnabled,
            occasionTitle,
            occasionMessage,
            occasionStartsAt: occasionStartsAt ? new Date(occasionStartsAt).toISOString() : null,
            occasionEndsAt: occasionEndsAt ? new Date(occasionEndsAt).toISOString() : null,
          }
        : {}),
    });
    applyPrimaryColor(color);
    notifySuccess("تم حفظ الإعدادات");
    onSaved();
  }
  async function selectLogo(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!school || !file) return;
    setLogoPreview(URL.createObjectURL(file));
    setLogoBusy(true);
    try {
      await uploadSchoolLogo({ schoolId: school.id, file, previousPath: school.logo_path });
      notifySuccess("تم حفظ شعار المدرسة");
      onSaved();
      await qc.invalidateQueries({ queryKey: ["school-logo"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر رفع الشعار");
      setLogoPreview(null);
    } finally {
      setLogoBusy(false);
      event.target.value = "";
    }
  }
  async function deleteLogo() {
    if (!school?.logo_path) return;
    setLogoBusy(true);
    try {
      await removeSchoolLogo({ schoolId: school.id, path: school.logo_path });
      setLogoPreview(null);
      notifySuccess("تم حذف شعار المدرسة");
      onSaved();
      await qc.invalidateQueries({ queryKey: ["school-logo"] });
    } catch {
      toast.error("تعذر حذف الشعار");
    } finally {
      setLogoBusy(false);
    }
  }
  async function selectOccasionImage(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!school || !file) return;
    setOccasionPreview(URL.createObjectURL(file));
    setOccasionBusy(true);
    try {
      await uploadOccasionImage({
        schoolId: school.id,
        file,
        previousPath: school.occasion_image_path,
      });
      notifySuccess("تم حفظ صورة المناسبة");
      onSaved();
      await qc.invalidateQueries({ queryKey: ["occasion-image"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر رفع صورة المناسبة");
      setOccasionPreview(null);
    } finally {
      setOccasionBusy(false);
      event.target.value = "";
    }
  }
  async function deleteOccasionImage() {
    if (!school?.occasion_image_path) return;
    setOccasionBusy(true);
    try {
      await removeOccasionImage({ schoolId: school.id, path: school.occasion_image_path });
      setOccasionPreview(null);
      notifySuccess("تم حذف صورة المناسبة");
      onSaved();
      await qc.invalidateQueries({ queryKey: ["occasion-image"] });
    } catch {
      toast.error("تعذر حذف صورة المناسبة");
    } finally {
      setOccasionBusy(false);
    }
  }
  return (
    <Module title="إعدادات المدرسة" subtitle="الهوية والسنة الدراسية وتكاملات التواصل">
      <div className="grid gap-6 lg:grid-cols-2">
        {canManageMotivation && school && (
          <Suspense fallback={<Loading />}>
            <MotivationSettingsSection schoolId={school.id} userId={userId} />
          </Suspense>
        )}
        <div className="space-y-4 rounded-lg border p-5">
          <h3 className="font-bold">هوية المدرسة</h3>
          {canManageTheme && (
            <div>
              <Label>شعار المدرسة</Label>
              <div className="mt-2 flex items-center gap-4 rounded-md border border-dashed p-4">
                <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-md bg-muted">
                  {logoPreview || logo.data ? (
                    <img
                      src={logoPreview ?? logo.data ?? ""}
                      alt="معاينة شعار المدرسة"
                      className="size-full object-contain"
                    />
                  ) : (
                    <GraduationCap className="size-9 text-muted-foreground" />
                  )}
                </div>
                <div className="min-w-0 space-y-2">
                  <p className="text-xs text-muted-foreground">
                    PNG، JPG، WEBP، GIF، SVG، AVIF أو BMP — حتى 5 ميجابايت.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild variant="outline" size="sm" disabled={logoBusy}>
                      <label className="cursor-pointer">
                        <ImagePlus />
                        {school?.logo_path ? "استبدال الشعار" : "رفع شعار"}
                        <input
                          type="file"
                          className="sr-only"
                          accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,image/avif,image/bmp"
                          onChange={selectLogo}
                        />
                      </label>
                    </Button>
                    {school?.logo_path && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={logoBusy}
                        onClick={deleteLogo}
                      >
                        <Trash2 />
                        حذف
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
          <div>
            <Label>اسم المدرسة</Label>
            <Input className="mt-2" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <Label>العام الدراسي</Label>
            <Input className="mt-2" value={year} onChange={(e) => setYear(e.target.value)} />
          </div>
          {canManageTheme && (
            <div>
              <Label>اسم مدير المدرسة</Label>
              <Input
                className="mt-2"
                value={principal}
                onChange={(e) => setPrincipal(e.target.value)}
                placeholder="اسم مدير المدرسة"
              />
              <p className="mt-1 text-xs text-muted-foreground">مدير المدرسة / عبدالحكيم الأحمري</p>
            </div>
          )}
          {canManageTheme && (
            <div>
              <Label>لون المنصة الرئيسي</Label>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {colorPresets.map((p) => (
                  <button
                    type="button"
                    key={p.value}
                    title={p.label}
                    aria-label={p.label}
                    onClick={() => {
                      setColor(p.value);
                      applyPrimaryColor(p.value);
                    }}
                    className={`size-10 rounded-full border-4 ${color === p.value ? "border-foreground" : "border-transparent"}`}
                    style={{ backgroundColor: p.value }}
                  />
                ))}
                <Input
                  type="color"
                  value={color}
                  onChange={(e) => {
                    setColor(e.target.value);
                    applyPrimaryColor(e.target.value);
                  }}
                  className="h-10 w-16 p-1"
                />
              </div>
            </div>
          )}
          <Button onClick={save}>حفظ التغييرات</Button>
        </div>
        {canManageTheme && (
          <div className="space-y-4 rounded-lg border p-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="flex items-center gap-2 font-bold">
                  <PartyPopper className="size-5 text-primary" /> إعلان المناسبات
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  يظهر أعلى جميع صفحات المنصة لجميع الحسابات.
                </p>
              </div>
              <Switch
                checked={occasionEnabled}
                onCheckedChange={setOccasionEnabled}
                aria-label="تشغيل إعلان المناسبة"
              />
            </div>
            <div>
              <Label>عنوان المناسبة</Label>
              <Input
                className="mt-2"
                value={occasionTitle}
                onChange={(e) => setOccasionTitle(e.target.value)}
                placeholder="مثال: اليوم الوطني السعودي"
                maxLength={80}
              />
            </div>
            <div>
              <Label>الرسالة أو العبارة</Label>
              <Textarea
                className="mt-2"
                value={occasionMessage}
                onChange={(e) => setOccasionMessage(e.target.value)}
                placeholder="اكتب عبارة الاحتفاء التي ستظهر داخل المنصة"
                maxLength={240}
              />
              <p className="mt-1 text-xs text-muted-foreground">{occasionMessage.length}/240</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>تاريخ ووقت البدء (اختياري)</Label>
                <Input
                  type="datetime-local"
                  className="mt-2"
                  value={occasionStartsAt}
                  onChange={(e) => setOccasionStartsAt(e.target.value)}
                />
              </div>
              <div>
                <Label>تاريخ ووقت الانتهاء (اختياري)</Label>
                <Input
                  type="datetime-local"
                  className="mt-2"
                  value={occasionEndsAt}
                  onChange={(e) => setOccasionEndsAt(e.target.value)}
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              إذا تُرك الموعد فارغًا يبدأ الإعلان فور تشغيله ويستمر حتى إيقافه.
            </p>
            <div>
              <Label>شعار أو صورة المناسبة (اختياري)</Label>
              <div className="mt-2 flex items-center gap-4 rounded-md border border-dashed p-4">
                <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-md bg-muted">
                  {occasionPreview || occasionImage.data ? (
                    <img
                      src={occasionPreview ?? occasionImage.data ?? ""}
                      alt="معاينة صورة المناسبة"
                      className="size-full object-contain"
                    />
                  ) : (
                    <PartyPopper className="size-9 text-muted-foreground" />
                  )}
                </div>
                <div className="min-w-0 space-y-2">
                  <p className="text-xs text-muted-foreground">
                    صورة واضحة بخلفية شفافة أو عادية، حتى 5 ميجابايت.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild variant="outline" size="sm" disabled={occasionBusy}>
                      <label className="cursor-pointer">
                        <ImagePlus />
                        {school?.occasion_image_path ? "استبدال الصورة" : "رفع صورة"}
                        <input
                          type="file"
                          className="sr-only"
                          accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,image/avif,image/bmp"
                          onChange={selectOccasionImage}
                        />
                      </label>
                    </Button>
                    {school?.occasion_image_path && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={occasionBusy}
                        onClick={deleteOccasionImage}
                      >
                        <Trash2 />
                        حذف الصورة
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </div>
            {(occasionTitle || occasionMessage || occasionPreview || occasionImage.data) && (
              <div className="flex items-center gap-3 rounded-md border border-primary/20 bg-primary/5 p-4">
                {occasionPreview || occasionImage.data ? (
                  <img
                    src={occasionPreview ?? occasionImage.data ?? ""}
                    alt=""
                    className="size-14 shrink-0 object-contain"
                  />
                ) : (
                  <PartyPopper className="size-7 shrink-0 text-primary" />
                )}
                <div className="min-w-0">
                  <p className="font-black text-primary">{occasionTitle || "عنوان المناسبة"}</p>
                  {occasionMessage && <p className="mt-1 break-words text-sm">{occasionMessage}</p>}
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button onClick={save} disabled={occasionBusy}>
                حفظ إعلان المناسبة
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOccasionPreviewOpen(true)}
                disabled={
                  !occasionTitle && !occasionMessage && !occasionPreview && !occasionImage.data
                }
              >
                معاينة الإعلان
              </Button>
            </div>
            <Dialog open={occasionPreviewOpen} onOpenChange={setOccasionPreviewOpen}>
              <DialogContent dir="rtl">
                <DialogHeader>
                  <DialogTitle>معاينة إعلان المناسبة</DialogTitle>
                </DialogHeader>
                <div className="flex items-center gap-4 rounded-md border border-primary/20 bg-primary/5 p-5">
                  {occasionPreview || occasionImage.data ? (
                    <img
                      src={occasionPreview ?? occasionImage.data ?? ""}
                      alt="معاينة صورة المناسبة"
                      className="size-20 shrink-0 object-contain"
                    />
                  ) : (
                    <PartyPopper className="size-9 shrink-0 text-primary" />
                  )}
                  <div className="min-w-0">
                    <p className="text-lg font-black text-primary">
                      {occasionTitle || "عنوان المناسبة"}
                    </p>
                    {occasionMessage && (
                      <p className="mt-1 break-words text-sm leading-7">{occasionMessage}</p>
                    )}
                  </div>
                </div>
                {(occasionStartsAt || occasionEndsAt) && (
                  <p className="text-xs text-muted-foreground">
                    {occasionStartsAt
                      ? `يبدأ: ${new Date(occasionStartsAt).toLocaleString("ar-SA")}`
                      : "يبدأ فورًا"}{" "}
                    ·{" "}
                    {occasionEndsAt
                      ? `ينتهي: ${new Date(occasionEndsAt).toLocaleString("ar-SA")}`
                      : "دون وقت انتهاء"}
                  </p>
                )}
              </DialogContent>
            </Dialog>
          </div>
        )}
        <div className="space-y-5 rounded-lg border p-5">
          <h3 className="font-bold">حالة التكاملات</h3>
          <SettingRow label="روابط WhatsApp" active />
          <SettingRow label="الدخول برمز البريد الإلكتروني" active />
          <SettingRow label="رسائل الجوال SMS" active={false} />
          <p className="text-xs text-muted-foreground">
            تُرسل رموز الدخول عبر خدمة البريد المدمجة بدون أي تكلفة إضافية. عند التوسّع يمكن ربط
            خادم بريد خاص (SMTP) من إعدادات البريد لاحقًا دون تغيير في طريقة الدخول.
          </p>
        </div>
        {canManageTheme && <LetterheadSettings />}
        {school && (
          <SchoolCalendarManager schoolId={school.id} canManage={Boolean(canManageCalendar)} />
        )}
        <AppearanceCard />
        <SecurityCard />
        {canManageTheme && <AccountCard />}
      </div>
    </Module>
  );
}
function CustomFontForm({ onAdd }: { onAdd: (label: string, url: string) => boolean }) {
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  return (
    <div className="space-y-2 rounded-md border border-dashed p-3">
      <Label>إضافة خط برابط</Label>
      <Input
        placeholder="اسم الخط كما في المصدر (مثل: Amiri)"
        value={label}
        onChange={(e) => setLabel(e.target.value)}
      />
      <Input
        dir="ltr"
        placeholder="https://…/font.woff2"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
      />
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          if (onAdd(label, url)) {
            toast.success("أُضيف الخط");
            setLabel("");
            setUrl("");
          } else toast.error("أدخل اسمًا ورابط https لملف woff2 أو ttf أو otf أو Google Fonts");
        }}
      >
        إضافة الخط
      </Button>
    </div>
  );
}
function AppearanceCard() {
  const { appearance, update, step, customFonts, addCustomFont, removeCustomFont } =
    useAppearance();
  return (
    <div className="space-y-4 rounded-lg border p-5">
      <h3 className="font-bold">الخطوط وحجم العرض</h3>
      <div>
        <Label>نوع الخط</Label>
        <Select value={appearance.family} onValueChange={(v) => update({ family: v })}>
          <SelectTrigger className="mt-2">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {fontOptions.map((f) => (
              <SelectItem key={f.id} value={f.id}>
                {f.label}
              </SelectItem>
            ))}
            {customFonts.map((f) => (
              <SelectItem key={f.id} value={f.label}>
                {f.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {customFonts.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {customFonts.map((f) => (
            <Button
              key={f.id}
              size="sm"
              variant="ghost"
              onClick={() => {
                removeCustomFont(f.id);
                if (appearance.family === f.label) update({ family: "Tajawal" });
              }}
            >
              حذف {f.label}
            </Button>
          ))}
        </div>
      )}
      <CustomFontForm onAdd={addCustomFont} />
      <div>
        <Label>حجم الخط</Label>
        <Select
          value={String(appearance.scale)}
          onValueChange={(v) => update({ scale: Number(v) })}
        >
          <SelectTrigger className="mt-2">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {fontScales.map((s) => (
              <SelectItem key={s.value} value={String(s.value)}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => step(-1)}>
          تصغير الخط
        </Button>
        <Button variant="outline" onClick={() => step(1)}>
          تكبير الخط
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">تُطبق الإعدادات فورًا وتُحفظ لجهازك.</p>
    </div>
  );
}
function AuditView() {
  const logs = useQuery({ queryKey: ["audit"], queryFn: getAuditLogs });
  return (
    <Module title="سجل التدقيق" subtitle="أثر أمني لجميع الإجراءات الإدارية">
      {logs.isLoading ? (
        <Loading />
      ) : (
        <DataTable
          headers={["الإجراء", "الكيان", "المنفذ", "التاريخ"]}
          rows={(logs.data ?? []).map((log) => [
            auditLabel(log.action),
            log.entity_type,
            log.profiles?.full_name ?? "النظام",
            formatDate(log.created_at),
          ])}
        />
      )}
    </Module>
  );
}

function ActionDialog({
  kind,
  setKind,
  students,
  classes,
  userId,
  onSaved,
}: {
  kind: (typeof actionKinds)[number]["id"] | null;
  setKind: (v: null) => void;
  students: Awaited<ReturnType<typeof getStudentsForClass>>;
  classes: Awaited<ReturnType<typeof getDashboardData>>["classes"];
  userId: string | undefined;
  onSaved: () => void;
}) {
  const [studentId, setStudentId] = useState("");
  const [classId, setClassId] = useState("");
  const [status, setStatus] = useState<AttendanceStatus>("present");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState<Severity>("medium");
  const [points, setPoints] = useState(5);
  const [minutes, setMinutes] = useState(5);
  const [caseType, setCaseType] = useState("other");
  const [occurredAt, setOccurredAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [busy, setBusy] = useState(false);
  const [gradeId, setGradeId] = useState("");
  const [studentSearch, setStudentSearch] = useState("");
  const [violationDegree, setViolationDegree] = useState(1);
  const [deduction, setDeduction] = useState<number | null>(null);
  const [manualViolation, setManualViolation] = useState("");
  const behaviorTypes = useQuery({
    queryKey: ["behavior-types"],
    queryFn: getBehaviorTypes,
    enabled: kind === "violation",
  });
  const violationTypes = useMemo(
    () => (behaviorTypes.data ?? []).filter((t) => t.kind === "violation" && t.is_active),
    [behaviorTypes.data],
  );
  const selected = students.find((s) => s.id === studentId);
  useEffect(() => {
    if (selected?.class_id) setClassId(selected.class_id);
  }, [selected]);
  useEffect(() => {
    setGradeId("");
    setStudentSearch("");
    setStudentId("");
    setViolationDegree(1);
    setManualViolation("");
    setDeduction(null);
  }, [kind]);
  const gradeOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of classes) {
      if (c.grade_id && c.grades?.name && !map.has(c.grade_id)) map.set(c.grade_id, c.grades.name);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [classes]);
  const filteredStudents = useMemo(() => {
    let list = students;
    if (gradeId)
      list = list.filter((s) => classes.some((c) => c.id === s.class_id && c.grade_id === gradeId));
    const q = studentSearch.trim();
    if (q) list = list.filter((s) => s.full_name.includes(q) || s.student_number?.includes(q));
    return list;
  }, [students, gradeId, studentSearch, classes]);
  const filteredViolationTypes = useMemo(
    () => violationTypes.filter((t) => (t.violation_degree ?? 1) === violationDegree),
    [violationTypes, violationDegree],
  );
  const labels = {
    attendance: "تسجيل الحضور",
    late: "تسجيل التأخر",
    violation: "إضافة مخالفة",
    positive: "إضافة سلوك إيجابي",
    case: "فتح إحالة",
  };
  // قاعدة الإجراءات قبل التحويل للوكيل: الدرجة الأولى ثلاثة إجراءات، الدرجة الثانية إجراءان
  const priorViolations = useQuery({
    queryKey: ["violation-records"],
    queryFn: getViolationRecords,
    enabled: kind === "violation",
  });
  const requiredActions = violationDegree === 1 ? 3 : violationDegree === 2 ? 2 : 0;
  const actionNumber =
    (priorViolations.data ?? []).filter(
      (r) =>
        r.student_id === studentId &&
        !r.is_cancelled &&
        (r.violation_degree ?? 1) === violationDegree &&
        r.reported_by === userId,
    ).length + 1;
  const canSendToVice = requiredActions === 0 || actionNumber >= requiredActions;
  // لا يُقبل أكثر من إجراء واحد لنفس الطالب في اليوم الواحد
  const todayKey = new Date().toISOString().slice(0, 10);
  const hasSameDayAction = (priorViolations.data ?? []).some(
    (r) =>
      r.student_id === studentId &&
      !r.is_cancelled &&
      r.reported_by === userId &&
      r.category ===
        (violationDegree === 1 && manualViolation.trim() ? manualViolation.trim() : category) &&
      new Date(r.occurred_at).toISOString().slice(0, 10) === todayKey,
  );
  async function submit(sendToVice = true) {
    if (!kind || !userId || !studentId) {
      toast.error("اختر الطالب أولًا");
      return;
    }
    const violationCategory =
      violationDegree === 1 && manualViolation.trim() ? manualViolation.trim() : category;
    if (kind === "violation" && !violationCategory) {
      toast.error("اختر وصف السلوك أو اكتبه يدويًا");
      return;
    }
    if (kind === "violation" && hasSameDayAction) {
      toast.error("سُجّلت هذه المخالفة نفسها لهذا الطالب منك في هذا اليوم.");
      return;
    }
    if (kind === "violation" && sendToVice && !canSendToVice) {
      toast.error(
        `لا يمكن التحويل قبل استكمال ${requiredActions} إجراءات من المعلم — هذا الإجراء رقم ${actionNumber}.`,
      );
      return;
    }
    setBusy(true);
    try {
      if (kind === "attendance")
        await saveAttendance({ studentId, classId, status, userId, reason: description });
      if (kind === "late")
        await saveLateness({ studentId, classId, minutes, userId, reason: description });
      if (kind === "violation") {
        const selectedType = manualViolation.trim()
          ? undefined
          : violationTypes.find((t) => t.name === category);
        await addViolation({
          studentId,
          category: violationCategory,
          description: description || violationCategory,
          severity,
          userId,
          degree: violationDegree,
          deduction,
          sentToVice: sendToVice,
          ...(selectedType
            ? { behaviorTypeId: selectedType.id, guideCategory: selectedType.guide_category }
            : {}),
        });
      }
      if (kind === "positive")
        await addPositive({ studentId, category, description, points, userId });
      if (kind === "case")
        await addCase({
          studentId,
          title: category || "إحالة طالب",
          reason: category || "إحالة طالب",
          description,
          referrerAction: description,
          priority: severity,
          userId,
          caseType,
          occurredAt: new Date(occurredAt).toISOString(),
        });
      notifySuccess(
        kind === "case"
          ? "تم إرسال الإحالة لوكيل شؤون الطلاب"
          : kind === "violation"
            ? sendToVice
              ? "تم تسجيل المخالفة وإرسالها لوكيل شؤون الطلاب"
              : "تم حفظ المخالفة لديك دون إرسالها للوكيل"
            : "تم الحفظ بنجاح",
      );
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذر حفظ السجل");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={Boolean(kind)} onOpenChange={(open) => !open && setKind(null)}>
      <DialogContent dir="rtl">
        <DialogHeader>
          <DialogTitle>{kind ? labels[kind] : ""}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label>الصف</Label>
            <Select
              value={gradeId}
              onValueChange={(v) => {
                setGradeId(v);
                setStudentId("");
              }}
            >
              <SelectTrigger className="mt-2">
                <SelectValue placeholder="اختر الصف أولًا" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">الكل</SelectItem>
                {gradeOptions.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    {g.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>البحث بالاسم أو الرقم</Label>
            <Input
              className="mt-2"
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              placeholder="اكتب اسم الطالب أو رقمه"
            />
          </div>
          <div>
            <Label>الطالب</Label>
            <Select value={studentId} onValueChange={setStudentId}>
              <SelectTrigger className="mt-2">
                <SelectValue
                  placeholder={gradeId || studentSearch ? "اختر الطالب" : "اختر الصف أو اكتب اسمًا"}
                />
              </SelectTrigger>
              <SelectContent>
                {filteredStudents.map((s) => {
                  const cls = classes.find((c) => c.id === s.class_id);
                  return (
                    <SelectItem key={s.id} value={s.id}>
                      {s.full_name} — {s.student_number}
                      {cls ? ` (${cls.name})` : ""}
                    </SelectItem>
                  );
                })}
                {!filteredStudents.length && (
                  <div className="p-3 text-center text-sm text-muted-foreground">
                    لا يوجد طلاب مطابقون
                  </div>
                )}
              </SelectContent>
            </Select>
          </div>
          {kind === "attendance" && (
            <div>
              <Label>الحالة</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as AttendanceStatus)}>
                <SelectTrigger className="mt-2">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="present">حاضر</SelectItem>
                  <SelectItem value="absent">غائب</SelectItem>
                  <SelectItem value="excused">غائب بعذر</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
          {kind === "late" && (
            <div>
              <Label>دقائق التأخر</Label>
              <Input
                type="number"
                min={1}
                max={600}
                value={minutes}
                onChange={(e) => setMinutes(Number(e.target.value))}
                className="mt-2"
              />
            </div>
          )}
          {kind === "violation" && (
            <>
              <div>
                <Label>درجة المخالفة</Label>
                <Select
                  value={String(violationDegree)}
                  onValueChange={(v) => {
                    const d = Number(v);
                    setViolationDegree(d);
                    setCategory("");
                    setManualViolation("");
                  }}
                >
                  <SelectTrigger className="mt-2">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[1, 2, 3, 4, 5].map((d) => (
                      <SelectItem key={d} value={String(d)}>
                        الدرجة {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>المخالفة</Label>
                <Select
                  value={category}
                  onValueChange={(v) => {
                    const t = violationTypes.find((x) => x.name === v);
                    setCategory(v);
                    setSeverity((t?.severity as Severity) ?? "medium");
                    setDeduction(t?.deduction_points ?? null);
                  }}
                >
                  <SelectTrigger className="mt-2">
                    <SelectValue placeholder="اختر المخالفة" />
                  </SelectTrigger>
                  <SelectContent>
                    {filteredViolationTypes.map((t) => (
                      <SelectItem key={t.id} value={t.name}>
                        {(t as { short_name?: string | null }).short_name || t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {violationDegree === 1 && (
                <div>
                  <Label>أو اكتب وصف السلوك يدويًا</Label>
                  <Input
                    value={manualViolation}
                    onChange={(e) => {
                      setManualViolation(e.target.value);
                      if (e.target.value.trim()) setDeduction(null);
                    }}
                    className="mt-2"
                    placeholder="اكتب وصف السلوك للدرجة الأولى"
                  />
                </div>
              )}
              <div>
                <Label>درجة الحسم (ثابتة)</Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={deduction ?? 0}
                  readOnly
                  disabled
                  className="mt-2"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  تُحدَّد تلقائيًا حسب المخالفة، وتُعدَّل بعد الإدخال من قبل المدير أو وكيل شؤون
                  الطلاب فقط.
                </p>
              </div>
              <div>
                <Label>درجة الخطورة</Label>
                <Select value={severity} onValueChange={(v) => setSeverity(v as Severity)}>
                  <SelectTrigger className="mt-2">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(severityLabels).map(([v, l]) => (
                      <SelectItem key={v} value={v}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </>
          )}
          {kind === "case" && (
            <>
              <div>
                <Label>نوع الحالة</Label>
                <Select value={caseType} onValueChange={setCaseType}>
                  <SelectTrigger className="mt-2">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="absence">غياب</SelectItem>
                    <SelectItem value="morning_lateness">تأخر صباحي</SelectItem>
                    <SelectItem value="class_lateness">تأخر عن الحصة</SelectItem>
                    <SelectItem value="behavior_violation">مخالفة سلوكية</SelectItem>
                    <SelectItem value="other">مخالفة أخرى</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>تاريخ ووقت الواقعة</Label>
                <Input
                  className="mt-2"
                  type="datetime-local"
                  value={occurredAt}
                  onChange={(e) => setOccurredAt(e.target.value)}
                />
              </div>
              <div>
                <Label>سبب الإحالة</Label>
                <Input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-2"
                />
              </div>
              <div>
                <Label>المستوى</Label>
                <Select value={severity} onValueChange={(v) => setSeverity(v as Severity)}>
                  <SelectTrigger className="mt-2">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(severityLabels).map(([v, l]) => (
                      <SelectItem key={v} value={v}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </>
          )}
          {kind === "positive" && (
            <>
              <div>
                <Label>التصنيف</Label>
                <Input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-2"
                />
              </div>
              <div>
                <Label>النقاط (الحد الأقصى 5)</Label>
                <Input
                  type="number"
                  min={1}
                  max={5}
                  value={points}
                  onChange={(e) => setPoints(Math.min(5, Math.max(1, Number(e.target.value) || 1)))}
                  className="mt-2"
                />
              </div>
            </>
          )}
          <div>
            <Label>{kind === "case" ? "وصف المشكلة وإجراء المحيل" : "ملاحظات"}</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-2"
            />
          </div>
          {classId && (
            <p className="text-xs text-muted-foreground">
              الفصل: {classes.find((c) => c.id === classId)?.name}
            </p>
          )}
          {kind === "violation" ? (
            <>
              {hasSameDayAction && studentId && (
                <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive">
                  سُجّلت هذه المخالفة نفسها لهذا الطالب منك اليوم — يمكنك تسجيل مخالفة مختلفة.
                </div>
              )}
              {requiredActions > 0 && studentId && (
                <div
                  className={`rounded-xl border p-3 text-xs ${canSendToVice ? "border-primary/40 bg-primary/5" : "border-amber-500/40 bg-amber-500/5"}`}
                >
                  هذه الدرجة تتطلب {requiredActions} إجراءات من المعلم قبل التحويل، وهذا{" "}
                  <b>الإجراء رقم {actionNumber}</b>.
                  {canSendToVice ? " يمكنك الآن التحويل للوكيل." : " احفظه لديك أولًا."}
                </div>
              )}
              <div className="grid gap-2 sm:grid-cols-2">
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => submit(false)}
                  disabled={busy || hasSameDayAction}
                >
                  {busy ? "جارٍ الحفظ..." : "حفظ لدى المعلم فقط"}
                </Button>
                <Button
                  className="w-full"
                  onClick={() => submit(true)}
                  disabled={busy || !canSendToVice || hasSameDayAction}
                >
                  {busy
                    ? "جارٍ الإرسال..."
                    : canSendToVice
                      ? "إضافة وإرسال للوكيل"
                      : `أكمل الإجراءات (${actionNumber}/${requiredActions})`}
                </Button>
              </div>
            </>
          ) : (
            <Button className="w-full" onClick={() => submit()} disabled={busy}>
              {busy ? "جارٍ الحفظ..." : kind === "case" ? "إرسال لوكيل شؤون الطلاب" : "حفظ السجل"}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
function Module({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="app-enter">
      <div className="module-heading mb-6 grid grid-cols-1 gap-4 border-b border-border/70 pb-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <div className="min-w-0">
          <div className="mb-3 h-1 w-10 rounded-full bg-primary" />
          <h2 className="text-2xl font-black md:text-3xl">{title}</h2>
          <p className="mt-1.5 max-w-3xl text-sm leading-6 text-muted-foreground">{subtitle}</p>
        </div>
        {actions && <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
function DataTable({ headers, rows }: { headers: string[]; rows: React.ReactNode[][] }) {
  if (!rows.length) return <Empty title="لا توجد سجلات" subtitle="أضف أول سجل ليظهر هنا." />;
  return (
    <div
      className="data-surface overflow-hidden rounded-lg border border-border/70 bg-card shadow-[var(--shadow-card)]"
      dir="rtl"
    >
      <Table>
        <TableHeader>
          <TableRow>
            {headers.map((h) => (
              <TableHead key={h}>{h}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, i) => (
            <TableRow key={i}>
              {row.map((cell, j) => (
                <TableCell key={j}>{cell}</TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
function Empty({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="rounded-lg border border-dashed p-10 text-center">
      <BookOpenCheck className="mx-auto text-muted-foreground" />
      <h3 className="mt-3 font-bold">{title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
    </div>
  );
}
function Loading() {
  return (
    <div className="grid min-h-[60vh] place-items-center">
      <div className="text-center">
        <div className="mx-auto size-9 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <p className="mt-3 text-sm text-muted-foreground">جارٍ تحميل بيانات المدرسة...</p>
      </div>
    </div>
  );
}
function Notice({
  icon: Icon,
  title,
  value,
}: {
  icon: typeof AlertTriangle;
  title: string;
  value: number;
}) {
  return (
    <div className="flex items-center gap-3 rounded-md border p-3">
      <Icon className="size-5 text-primary" />
      <div className="flex-1">
        <p className="text-sm font-medium">{title}</p>
      </div>
      <b>{value}</b>
    </div>
  );
}
function ReportCard({
  title,
  subtitle,
  onClick,
  icon: Icon,
}: {
  title: string;
  subtitle: string;
  onClick: () => void;
  icon: typeof FileDown;
}) {
  return (
    <Button
      variant="outline"
      onClick={onClick}
      className="h-auto justify-start gap-4 p-5 text-right"
    >
      <div className="rounded-md bg-secondary p-3">
        <Icon />
      </div>
      <div>
        <p className="font-bold">{title}</p>
        <p className="text-xs text-muted-foreground">{subtitle}</p>
      </div>
    </Button>
  );
}
function SettingRow({ label, active }: { label: string; active: boolean }) {
  return (
    <div className="flex items-center justify-between rounded-md border p-3">
      <span className="text-sm font-medium">{label}</span>
      <div className="flex items-center gap-2">
        <Badge variant={active ? "default" : "outline"}>{active ? "متصل" : "غير متصل"}</Badge>
        <Switch checked={active} disabled />
      </div>
    </div>
  );
}
function studentName(data: Awaited<ReturnType<typeof getDashboardData>> | undefined, id: string) {
  return data?.students.find((s) => s.id === id)?.full_name ?? "طالب";
}
function className(
  data: Awaited<ReturnType<typeof getDashboardData>> | undefined,
  id: string | null,
) {
  return data?.classes.find((c) => c.id === id)?.name ?? "غير محدد";
}
function toDateTimeInput(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 16);
}
function formatDate(value: string) {
  return new Intl.DateTimeFormat("ar-SA", { dateStyle: "medium" }).format(new Date(value));
}
function caseLabel(value: string) {
  return (
    (
      {
        new: "جديدة",
        referred: "محالة",
        in_progress: "قيد المتابعة",
        awaiting_guardian: "بانتظار ولي الأمر",
        resolved: "تم الحل",
        closed: "مغلقة",
      } as Record<string, string>
    )[value] ?? value
  );
}
function auditLabel(value: string) {
  return (
    (
      {
        initial_admin_created: "إنشاء حساب المدير",
        status_changed: "تغيير الحالة",
        settings_updated: "تحديث الإعدادات",
        otp_request_success: "إرسال رمز دخول",
        otp_request_failed: "محاولة إرسال رمز لبريد غير مسجل",
        otp_verify_success: "دخول ناجح برمز البريد",
        otp_verify_failed: "رمز دخول خاطئ",
        otp_blocked_failed: "إيقاف مؤقت لمحاولات الدخول",
      } as Record<string, string>
    )[value] ?? value.replaceAll("_", " ")
  );
}
function SecurityCard() {
  const change = useServerFn(changeMyPassword);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  async function save() {
    if (!currentPassword || !newPassword) {
      toast.error("أدخل كلمة المرور الحالية والجديدة");
      return;
    }
    if (newPassword.length < 8) {
      toast.error("كلمة المرور الجديدة 8 أحرف فأكثر");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("تأكيد كلمة المرور غير مطابق");
      return;
    }
    setBusy(true);
    try {
      const result = await change({ data: { currentPassword, newPassword } });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      notifySuccess("تم تغيير كلمة المرور بنجاح");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch {
      toast.error("تعذر تغيير كلمة المرور");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-4 rounded-lg border p-5">
      <h3 className="font-bold">الأمان — تغيير كلمة المرور</h3>
      <p className="text-xs text-muted-foreground">
        اختياري: يمكنك الدخول بكلمة المرور التي حددها المدير، وتغييرها متى شئت من هنا.
      </p>
      <div>
        <Label>كلمة المرور الحالية</Label>
        <Input
          type="password"
          autoComplete="current-password"
          className="mt-2"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
        />
      </div>
      <div>
        <Label>كلمة المرور الجديدة</Label>
        <Input
          type="password"
          autoComplete="new-password"
          className="mt-2"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />
      </div>
      <div>
        <Label>تأكيد كلمة المرور الجديدة</Label>
        <Input
          type="password"
          autoComplete="new-password"
          className="mt-2"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />
      </div>
      <Button onClick={save} disabled={busy}>
        تحديث كلمة المرور
      </Button>
    </div>
  );
}
function AccountCard() {
  const update = useServerFn(updateMyAccount);
  const [currentPassword, setCurrentPassword] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  async function save() {
    if (!currentPassword) {
      toast.error("أدخل كلمة المرور الحالية");
      return;
    }
    if (!email.trim() && !username.trim()) {
      toast.error("لا يوجد تغيير للحفظ");
      return;
    }
    setBusy(true);
    try {
      const result = await update({
        data: {
          currentPassword,
          ...(email.trim() ? { email: email.trim() } : {}),
          ...(username.trim() ? { username: username.trim() } : {}),
        },
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      notifySuccess("تم تحديث بيانات الحساب على جميع الأجهزة");
      setCurrentPassword("");
    } catch {
      toast.error("تعذر تحديث الحساب");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-4 rounded-lg border p-5">
      <h3 className="font-bold">حساب المدير</h3>
      <p className="text-xs text-muted-foreground">
        تعديل اسم المستخدم والبريد. كلمات مرور الموظفين يديرها المدير الرئيسي من صفحات الحسابات.
      </p>
      <div>
        <Label>كلمة المرور الحالية</Label>
        <Input
          type="password"
          className="mt-2"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
        />
      </div>
      <div>
        <Label>اسم المستخدم الجديد</Label>
        <Input
          className="mt-2"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="اختياري"
        />
      </div>
      <div>
        <Label>البريد الجديد (للدخول)</Label>
        <Input
          type="email"
          className="mt-2"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="اختياري"
        />
      </div>
      <Button onClick={save} disabled={busy}>
        حفظ بيانات الحساب
      </Button>
    </div>
  );
}

type Notice = {
  id: string;
  title: string;
  body: string | null;
  channel: string | null;
  created_at: string;
  read_at: string | null;
};
function NotificationsBell({ userId }: { userId: string | undefined }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [autoMsg, setAutoMsg] = useState<Notice | null>(null);
  const seenRef = useRef<Set<string> | null>(null);
  const notifications = useQuery({
    queryKey: ["my-notifications", userId],
    queryFn: () => getMyNotifications(userId!),
    enabled: Boolean(userId),
    refetchInterval: 15000,
  });
  const list = (notifications.data ?? []) as Notice[];
  const unread = list.filter((n) => !n.read_at).length;
  async function read(id: string) {
    await markNotificationRead(id);
    qc.invalidateQueries({ queryKey: ["my-notifications", userId] });
  }
  async function openNotifications() {
    setOpen(true);
    if (userId && unread > 0) {
      try {
        await markAllNotificationsRead(userId);
        qc.invalidateQueries({ queryKey: ["my-notifications", userId] });
      } catch {
        // Keep the notification panel available if marking notifications fails.
      }
    }
  }
  useEffect(() => {
    const unreadMsgs = list.filter((n) => !n.read_at && n.channel === "whatsapp");
    if (seenRef.current === null) {
      seenRef.current = new Set(unreadMsgs.map((n) => n.id));
      return;
    }
    const fresh = unreadMsgs.find((n) => !seenRef.current!.has(n.id));
    if (fresh) {
      seenRef.current.add(fresh.id);
      setAutoMsg(fresh);
    }
  }, [notifications.data]);
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-label="الإشعارات"
        className="relative"
        onClick={openNotifications}
      >
        <Bell />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 grid size-4 place-items-center rounded-full bg-primary text-[10px] text-primary-foreground">
            {unread}
          </span>
        )}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>الإشعارات</DialogTitle>
          </DialogHeader>
          <div className="max-h-96 space-y-2 overflow-auto">
            {list.map((n) => (
              <button
                type="button"
                key={n.id}
                onClick={() => read(n.id)}
                className={`w-full rounded-md border p-3 text-right ${n.read_at ? "opacity-60" : "border-primary"}`}
              >
                <p className="font-semibold">{n.title}</p>
                <NotificationBody body={n.body ?? ""} />
                <p className="mt-1 text-xs text-muted-foreground">
                  وقت وصول الإشعار: {formatDate(n.created_at)}
                </p>
              </button>
            ))}
            {!list.length && <p className="text-sm text-muted-foreground">لا توجد إشعارات.</p>}
          </div>
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(autoMsg)}
        onOpenChange={(v) => {
          if (!v && autoMsg) {
            void read(autoMsg.id);
            setAutoMsg(null);
          }
        }}
      >
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex min-w-0 items-start gap-2 break-words">
              <MessageCircle className="mt-0.5 size-5 shrink-0 text-primary" />{" "}
              <span className="min-w-0">{autoMsg?.title}</span>
            </DialogTitle>
          </DialogHeader>
          {autoMsg && (
            <>
              <div className="min-w-0 break-words whitespace-pre-wrap rounded-lg border bg-muted/40 p-4 text-sm leading-7">
                {autoMsg.body}
              </div>
              <p className="text-xs text-muted-foreground">
                وقت الإرسال: {formatDate(autoMsg.created_at)}
              </p>
              <Button
                onClick={() => {
                  void read(autoMsg.id);
                  setAutoMsg(null);
                }}
              >
                <CheckCircle2 /> تمت القراءة
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
