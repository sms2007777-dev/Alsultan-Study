import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, MessageCircle, Smartphone, Globe, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataTable, Loading, Module, SearchField, formatDate } from "@/components/shared-ui";
import { getGuardianCommunications } from "@/lib/school-data";
import { getStudentList, getTeacherList } from "@/lib/people-data";
import { getTeacherMessages, logTeacherMessages } from "@/lib/teacher-messages";
import { Input } from "@/components/ui/input";
import { guardianWhatsAppUrl } from "@/lib/guardian-whatsapp";
import { GuardianDateMessagesTab } from "@/components/guardian-date-messages";
import { OwnWhatsAppHint, useCanSendWhatsApp } from "@/components/guardian-whatsapp-button";
import { getCurrentProfile } from "@/lib/school-data";
import { MessageTemplatesManager } from "@/components/message-templates-manager";
import { ClassBroadcastTab } from "@/components/class-broadcast-tab";
import {
  GUARDIAN_LOG_KEY,
  getGuardianMessageLog,
  logGuardianMessage,
} from "@/lib/guardian-message-log";
import {
  activeTemplates,
  canManageMessageTemplates,
  fillMessageTemplate,
} from "@/lib/message-templates";
import { MESSAGE_TEMPLATES_KEY, getMessageTemplates } from "@/lib/message-templates-data";

/** تحويل الرقم إلى الصيغة الدولية المقبولة في واتساب */
function normalizePhone(raw: string | null | undefined) {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.startsWith("966")) return digits;
  if (digits.startsWith("0")) return `966${digits.slice(1)}`;
  if (digits.length === 9) return `966${digits}`;
  return digits;
}

function isMobileDevice() {
  return typeof navigator !== "undefined" && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

/**
 * فتح واتساب بالطريقة المناسبة للجهاز:
 * الجوال وسطح المكتب يفتحان تطبيق واتساب مباشرة (whatsapp://) فلا تظهر شاشة الباركود،
 * وواتساب ويب يبقى خيارًا يدويًا لمن لا يملك التطبيق.
 */
function openWhatsApp(phone: string, text: string, mode: "app" | "web") {
  const query = `phone=${phone}&text=${encodeURIComponent(text)}`;
  if (mode === "app" && !isMobileDevice()) {
    window.location.href = `whatsapp://send?${query}`;
    return;
  }
  if (mode === "app") {
    window.open(`https://api.whatsapp.com/send?${query}`, "_blank", "noopener,noreferrer");
    return;
  }
  window.open(`https://web.whatsapp.com/send?${query}`, "_blank", "noopener,noreferrer");
}

async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success("تم نسخ النص");
  } catch {
    toast.error("تعذر النسخ، انسخ النص يدويًا");
  }
}

function SendButtons({
  phone,
  body,
  disabled,
  onSent,
}: {
  phone: string;
  body: string;
  disabled?: boolean;
  onSent?: () => void;
}) {
  const guard = () => {
    if (!phone) {
      toast.error("لا يوجد رقم جوال مسجّل");
      return false;
    }
    if (!body.trim()) {
      toast.error("اكتب نص الرسالة أولًا");
      return false;
    }
    return true;
  };
  const send = (mode: "app" | "web") => {
    if (!guard()) return;
    openWhatsApp(phone, body, mode);
    onSent?.();
  };
  return (
    <div className="flex w-full flex-wrap gap-2 sm:w-auto">
      <Button
        size="sm"
        className="flex-1 sm:flex-none"
        disabled={disabled}
        onClick={() => send("app")}
      >
        <Smartphone className="size-4" /> تطبيق واتساب
      </Button>
      <Button
        size="sm"
        variant="outline"
        className="flex-1 sm:flex-none"
        disabled={disabled}
        onClick={() => send("web")}
      >
        <Globe className="size-4" /> واتساب ويب
      </Button>
    </div>
  );
}

function WhatsAppHint() {
  return (
    <p className="rounded-md border border-dashed bg-muted/40 p-3 text-xs leading-6 text-muted-foreground">
      إذا ظهرت شاشة الباركود (QR) فهذا يعني فتح «واتساب ويب» بدون تسجيل دخول. استخدم زر «تطبيق
      واتساب» ليفتح التطبيق المثبّت على الجهاز مباشرة، أو سجّل الدخول مرة واحدة في واتساب ويب بمسح
      الباركود ولن يُطلب منك بعدها. وفي جميع الأحوال يمكنك نسخ الرسالة وإرسالها يدويًا.
    </p>
  );
}

function GuardiansTab() {
  const queryClient = useQueryClient();
  const log = useQuery({ queryKey: GUARDIAN_LOG_KEY, queryFn: getGuardianMessageLog });
  const students = useQuery({ queryKey: ["student-list"], queryFn: getStudentList });
  const comms = useQuery({ queryKey: ["communications"], queryFn: getGuardianCommunications });
  const [gradeId, setGradeId] = useState("");
  const [classId, setClassId] = useState("");
  const [search, setSearch] = useState("");
  const [studentId, setStudentId] = useState("");
  const [body, setBody] = useState("");
  const [guardianPhone, setGuardianPhone] = useState<string | null>(null);

  const grades = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of students.data ?? [])
      if (s.classes?.grade_id && s.classes.grades?.name)
        map.set(s.classes.grade_id, s.classes.grades.name);
    return Array.from(map, ([id, name]) => ({ id, name }));
  }, [students.data]);

  const classes = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of students.data ?? [])
      if (s.class_id && s.classes?.name && (!gradeId || s.classes.grade_id === gradeId))
        map.set(s.class_id, s.classes.name);
    return Array.from(map, ([id, name]) => ({ id, name }));
  }, [students.data, gradeId]);

  const filtered = useMemo(() => {
    let list = students.data ?? [];
    if (gradeId) list = list.filter((s) => s.classes?.grade_id === gradeId);
    if (classId) list = list.filter((s) => s.class_id === classId);
    const q = search.trim();
    if (q) list = list.filter((s) => s.full_name.includes(q) || s.student_number.includes(q));
    return list;
  }, [students.data, gradeId, classId, search]);

  const student = (students.data ?? []).find((s) => s.id === studentId);
  const guardians = useMemo(
    () =>
      (comms.data?.links ?? [])
        .filter((l) => l.student_id === studentId)
        .map((l) =>
          l.parents && !Array.isArray(l.parents)
            ? { ...l.parents, relationship: l.relationship }
            : null,
        )
        .filter(Boolean) as {
        id: string;
        full_name: string;
        phone: string;
        whatsapp_phone: string | null;
        relationship: string;
      }[],
    [comms.data, studentId],
  );
  const contactPhone =
    guardianPhone ?? guardians[0]?.whatsapp_phone ?? guardians[0]?.phone ?? student?.phone ?? "";
  const contactUrl = guardianWhatsAppUrl(contactPhone, body);
  const templatesQuery = useQuery({
    queryKey: MESSAGE_TEMPLATES_KEY,
    queryFn: getMessageTemplates,
    staleTime: 60_000,
  });
  const templates = useMemo(
    () => activeTemplates(templatesQuery.data?.templates ?? []),
    [templatesQuery.data],
  );
  const [templateId, setTemplateId] = useState("");
  const lastFilled = useRef("");
  const fillFor = (tplId: string, stuId: string) => {
    const tpl = templates.find((t) => t.id === tplId);
    const stu = (students.data ?? []).find((s) => s.id === stuId);
    if (!tpl || !stu) return null;
    return fillMessageTemplate(tpl.body, {
      studentName: stu.full_name,
      gradeName: stu.classes?.grades?.name ?? "",
      className: stu.classes?.name ?? "",
      schoolName: templatesQuery.data?.schoolName ?? "",
    });
  };
  const applyTemplate = (tplId: string) => {
    setTemplateId(tplId);
    const text = fillFor(tplId, studentId);
    if (text !== null) {
      lastFilled.current = text;
      setBody(text);
    }
  };
  /** تغيير الطالب يعيد تعبئة القالب فقط إذا لم يعدّل المرسل النص، حتى لا تضيع كتابته. */
  /** يُسجَّل فتح واتساب (لا يمكن للمنصة التأكد من ضغط «إرسال» داخل واتساب). */
  const record = (parentId?: string | null) => {
    if (!studentId) return;
    void logGuardianMessage({ studentId, parentId, body }).then(() =>
      queryClient.invalidateQueries({ queryKey: GUARDIAN_LOG_KEY }),
    );
  };
  const selectStudent = (id: string) => {
    setStudentId(id);
    setGuardianPhone(null);
    if (!id) {
      if (body === lastFilled.current) {
        setBody("");
        lastFilled.current = "";
      }
      setTemplateId("");
      return;
    }
    if (templateId && (body === lastFilled.current || !body.trim())) {
      const text = fillFor(templateId, id);
      if (text !== null) {
        lastFilled.current = text;
        setBody(text);
      }
    } else setTemplateId("");
  };

  if (students.isLoading || comms.isLoading) return <Loading />;

  return (
    <div className="student-guardian-comms grid gap-5 lg:grid-cols-[1fr_1.2fr]">
      <div className="student-guardian-comms-form space-y-4 rounded-lg border bg-card p-5">
        <div>
          <Label>الصف</Label>
          <Select
            value={gradeId || "all"}
            onValueChange={(v) => {
              setGradeId(v === "all" ? "" : v);
              setClassId("");
              selectStudent("");
            }}
          >
            <SelectTrigger className="mt-2">
              <SelectValue placeholder="اختر الصف" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">الكل</SelectItem>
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
            value={classId || "all"}
            onValueChange={(v) => {
              setClassId(v === "all" ? "" : v);
              selectStudent("");
            }}
          >
            <SelectTrigger className="mt-2">
              <SelectValue placeholder="اختر الفصل" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">الكل</SelectItem>
              {classes.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>اسم الطالب</Label>
          <SearchField
            className="mt-2"
            value={search}
            onChange={setSearch}
            placeholder="اكتب اسم الطالب أو رقمه"
          />
        </div>
        <div>
          <Label>الطالب</Label>
          <Select value={studentId} onValueChange={selectStudent}>
            <SelectTrigger className="mt-2">
              <SelectValue placeholder="اختر الطالب" />
            </SelectTrigger>
            <SelectContent>
              {filtered.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.full_name} — {s.student_number}
                  {s.classes?.name ? ` (${s.classes.name})` : ""}
                </SelectItem>
              ))}
              {!filtered.length && (
                <div className="p-3 text-center text-sm text-muted-foreground">
                  لا يوجد طلاب مطابقون
                </div>
              )}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="guardian-whatsapp-phone">رقم واتساب ولي الأمر</Label>
          <Input
            id="guardian-whatsapp-phone"
            type="tel"
            dir="ltr"
            className="mt-2"
            value={contactPhone}
            onChange={(e) => setGuardianPhone(e.target.value)}
            placeholder="05xxxxxxxx"
          />
        </div>
        <div>
          <Label>قالب الرسالة</Label>
          <Select
            value={templateId || "none"}
            disabled={!studentId}
            onValueChange={(v) => (v === "none" ? setTemplateId("") : applyTemplate(v))}
          >
            <SelectTrigger className="mt-2" aria-label="قالب الرسالة">
              <SelectValue placeholder="اختر قالبًا جاهزًا" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">بدون قالب (كتابة يدوية)</SelectItem>
              {templates.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.title} — {t.category}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="mt-1 text-xs text-muted-foreground">
            {studentId
              ? "يُعبّأ اسم الطالب وصفه وفصله تلقائيًا، وأضف بقية التفاصيل في نص الرسالة قبل الإرسال."
              : "اختر الطالب أولًا لتظهر القوالب الجاهزة."}
          </p>
        </div>
        <div>
          <Label>نص الرسالة</Label>
          <Textarea
            className="mt-2"
            rows={9}
            maxLength={700}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="اكتب رسالتك لولي الأمر"
          />
        </div>
        {contactUrl && body.trim() ? (
          <Button asChild className="w-full">
            <a
              href={contactUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                record(guardians.find((g) => (g.whatsapp_phone || g.phone) === contactPhone)?.id)
              }
            >
              <MessageCircle className="size-4" />
              فتح واتساب ولي الأمر
            </a>
          </Button>
        ) : (
          <Button className="w-full" disabled>
            <MessageCircle className="size-4" />
            فتح واتساب ولي الأمر
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={() => copyText(body)}>
          <Copy className="size-4" /> نسخ الرسالة
        </Button>
      </div>
      <div className="space-y-4">
        {!studentId && (
          <p className="text-muted-foreground">
            اختر الصف ثم الفصل ثم اسم الطالب لعرض أرقام التواصل.
          </p>
        )}
        {studentId && (
          <div className="student-guardian-contact-card space-y-3 rounded-lg border bg-card p-5">
            <h3 className="font-bold">أولياء أمر: {student?.full_name}</h3>
            {!guardians.length && (
              <p className="text-sm text-muted-foreground">
                لا يوجد ولي أمر مرتبط بهذا الطالب. يمكن التواصل على جوال الطالب إن وُجد.
              </p>
            )}
            {guardians.map((g) => {
              const phone = normalizePhone(g.whatsapp_phone || g.phone);
              return (
                <div
                  key={g.id}
                  className="student-guardian-contact-row flex flex-wrap items-center justify-between gap-3 rounded-md border p-3"
                >
                  <div>
                    <p className="font-semibold">{g.full_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {g.relationship} — {g.whatsapp_phone || g.phone}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setGuardianPhone(g.whatsapp_phone || g.phone)}
                  >
                    اختيار رقم ولي الأمر
                  </Button>
                  {guardianWhatsAppUrl(phone, body) && body.trim() && (
                    <Button asChild size="sm">
                      <a
                        href={guardianWhatsAppUrl(phone, body) ?? ""}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => record(g.id)}
                      >
                        <MessageCircle className="size-4" />
                        فتح واتساب
                      </a>
                    </Button>
                  )}
                </div>
              );
            })}
            {student?.phone && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
                <div>
                  <p className="font-semibold">جوال الطالب</p>
                  <p className="text-xs text-muted-foreground">{student.phone}</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => setGuardianPhone(student.phone)}>
                  استخدام الرقم المسجّل
                </Button>
              </div>
            )}
          </div>
        )}
        <div>
          <h3 className="mb-1 font-bold">سجل رسائل أولياء الأمور</h3>
          <p className="mb-3 text-xs text-muted-foreground">
            يُسجَّل السطر عند فتح واتساب بالرسالة؛ إتمام الإرسال يتم داخل واتساب.
          </p>
          {log.isError ? (
            <p role="alert" className="text-sm text-destructive">
              تعذر تحميل السجل.
            </p>
          ) : (
            <DataTable
              headers={["الطالب", "الرسالة", "المرسل", "التاريخ"]}
              rows={(log.data ?? []).map((n) => [
                n.student,
                <span key={n.id} className="whitespace-pre-line">
                  {n.body}
                </span>,
                n.sender,
                formatDate(n.at),
              ])}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function TeachersTab() {
  const queryClient = useQueryClient();
  const teachers = useQuery({ queryKey: ["teacher-list"], queryFn: getTeacherList });
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [body, setBody] = useState("");

  const list = useMemo(() => {
    const rows = teachers.data?.teachers ?? [];
    const q = search.trim();
    return q ? rows.filter((t) => t.full_name.includes(q)) : rows;
  }, [teachers.data, search]);

  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const allSelected = list.length > 0 && list.every((t) => selected.includes(t.id));
  const selectedTeachers = (teachers.data?.teachers ?? []).filter((t) => selected.includes(t.id));

  async function logMessages(recipientIds: string[], kind: "individual" | "group") {
    try {
      await logTeacherMessages({ recipientIds, body, kind });
      await queryClient.invalidateQueries({ queryKey: ["teacher-messages"] });
      toast.success("تم تسجيل الرسالة في سجل المعلمين");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر تسجيل الرسالة");
    }
  }

  function sendGroup(mode: "app" | "web") {
    if (!body.trim()) {
      toast.error("اكتب نص الرسالة أولًا");
      return;
    }
    const targets = selectedTeachers
      .map((t) => ({ id: t.id, phone: normalizePhone(t.phone) }))
      .filter((t) => t.phone);
    if (!targets.length) {
      toast.error("لا توجد أرقام جوال لدى المعلمين المحددين");
      return;
    }
    const first = targets[0]!;
    openWhatsApp(first.phone, body, mode);
    void logMessages(
      targets.map((t) => t.id),
      targets.length > 1 ? "group" : "individual",
    );
    if (targets.length > 1)
      toast.info(`سيُفتح المعلم الأول، ثم أرسل للبقية من القائمة (${targets.length - 1} متبقٍ)`);
  }

  if (teachers.isLoading) return <Loading />;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:gap-6">
      <div className="space-y-4 rounded-xl border bg-card p-4 shadow-sm sm:p-5">
        <div>
          <Label>البحث عن معلم</Label>
          <SearchField
            className="mt-2"
            value={search}
            onChange={setSearch}
            placeholder="اكتب اسم المعلم (اختياري)"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setSelected(allSelected ? [] : list.map((t) => t.id))}
          >
            <Users className="size-4" /> {allSelected ? "إلغاء تحديد الكل" : "تحديد الكل"}
          </Button>
          <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold">
            المحدد: {selected.length}
          </span>
        </div>
        <div>
          <Label>نص الرسالة</Label>
          <Textarea
            className="mt-2"
            rows={5}
            maxLength={700}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="اكتب رسالتك للمعلمين"
          />
          <p className="mt-1 text-xs text-muted-foreground">{body.length} / 700</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Button size="sm" onClick={() => sendGroup("app")}>
            <MessageCircle className="size-4" /> إرسال جماعي (تطبيق)
          </Button>
          <Button size="sm" variant="outline" onClick={() => sendGroup("web")}>
            <Globe className="size-4" /> إرسال جماعي (ويب)
          </Button>
          <Button size="sm" variant="outline" onClick={() => copyText(body)}>
            <Copy className="size-4" /> نسخ الرسالة
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              copyText(
                selectedTeachers
                  .map((t) => normalizePhone(t.phone))
                  .filter(Boolean)
                  .join("\n"),
              )
            }
          >
            <Copy className="size-4" /> نسخ الأرقام
          </Button>
        </div>
        <WhatsAppHint />
      </div>
      <div className="rounded-xl border bg-card p-4 shadow-sm sm:p-5">
        <h3 className="mb-3 font-bold">المعلمون ({list.length})</h3>
        {!list.length && <p className="text-sm text-muted-foreground">لا يوجد معلمون مطابقون.</p>}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          {list.map((t) => {
            const phone = normalizePhone(t.phone);
            const isSelected = selected.includes(t.id);
            return (
              <div
                key={t.id}
                className={`flex h-full flex-col gap-3 rounded-lg border p-3 transition-colors ${isSelected ? "border-primary/60 bg-primary/5" : "bg-background"}`}
              >
                <label className="flex min-w-0 items-start gap-3">
                  <Checkbox
                    className="mt-1"
                    checked={isSelected}
                    onCheckedChange={() => toggle(t.id)}
                  />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{t.full_name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {t.phone || "بدون رقم"}
                      {t.staff_specialty ? ` — ${t.staff_specialty}` : ""}
                    </span>
                  </span>
                </label>
                <SendButtons
                  phone={phone}
                  body={body}
                  onSent={() => void logMessages([t.id], "individual")}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function MessagesReportTab() {
  const guardianLog = useQuery({ queryKey: GUARDIAN_LOG_KEY, queryFn: getGuardianMessageLog });
  const messages = useQuery({ queryKey: ["teacher-messages"], queryFn: getTeacherMessages });
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const rows = useMemo(
    () =>
      (messages.data ?? []).filter((m) => {
        const day = (m.sentAt ?? "").slice(0, 10);
        if (from && day < from) return false;
        if (to && day > to) return false;
        return true;
      }),
    [messages.data, from, to],
  );

  const stats = useMemo(() => {
    const group = rows.filter((r) => r.isGroup).length;
    const read = rows.filter((r) => r.readAt).length;
    const days = new Set(rows.map((r) => (r.sentAt ?? "").slice(0, 10)).filter(Boolean));
    return { total: rows.length, group, individual: rows.length - group, read, days: days.size };
  }, [rows]);

  if (messages.isLoading) return <Loading />;

  const cards = [
    { label: "إجمالي الرسائل", value: stats.total },
    { label: "رسائل فردية", value: stats.individual },
    { label: "رسائل جماعية", value: stats.group },
    { label: "تمت قراءتها", value: stats.read },
    { label: "أيام الإرسال", value: stats.days },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-3 rounded-xl border bg-card p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Label>من تاريخ</Label>
          <Input
            className="mt-2"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </div>
        <div>
          <Label>إلى تاريخ</Label>
          <Input className="mt-2" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div className="flex items-end">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setFrom("");
              setTo("");
            }}
          >
            مسح التصفية
          </Button>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border bg-card p-4 text-center shadow-sm">
            <p className="text-2xl font-bold">{c.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{c.label}</p>
          </div>
        ))}
      </div>
      <div className="rounded-xl border bg-card p-4 shadow-sm sm:p-5">
        <h3 className="mb-1 font-bold">سجل رسائل أولياء الأمور</h3>
        <p className="mb-3 text-xs text-muted-foreground">
          أحدث ٣٠٠ رسالة؛ يُسجَّل فتح واتساب، وليس تأكيد الإرسال أو القراءة.
        </p>
        {guardianLog.isPending ? (
          <Loading />
        ) : guardianLog.isError ? (
          <p role="alert">
            تعذر تحميل السجل.
            <Button variant="link" onClick={() => void guardianLog.refetch()}>
              إعادة المحاولة
            </Button>
          </p>
        ) : (
          <DataTable
            headers={["الطالب", "المرسل", "الرسالة", "وقت فتح واتساب"]}
            rows={(guardianLog.data ?? [])
              .filter(
                (m) => (!from || m.at.slice(0, 10) >= from) && (!to || m.at.slice(0, 10) <= to),
              )
              .map((m) => [
                m.student,
                m.sender,
                <span key={m.id} className="whitespace-pre-line">
                  {m.body}
                </span>,
                formatDate(m.at),
              ])}
          />
        )}
        <h3 className="mb-3 mt-6 font-bold">سجل رسائل المعلمين</h3>
        <DataTable
          headers={["المعلم", "النوع", "الرسالة", "وقت الإرسال", "حالة القراءة"]}
          rows={rows.map((m) => [
            m.recipientName,
            m.isGroup ? "جماعية" : "فردية",
            m.body,
            formatDate(m.sentAt),
            m.readAt ? `مقروءة — ${formatDate(m.readAt)}` : "غير مقروءة",
          ])}
        />
      </div>
    </div>
  );
}

export function CommunicationsView() {
  const profile = useQuery({
    queryKey: ["profile"],
    queryFn: getCurrentProfile,
    staleTime: 60_000,
  });
  const allowed = useCanSendWhatsApp();
  const canManage = canManageMessageTemplates(profile.data?.roles);
  if (profile.isPending) return <Loading />;
  if (!allowed)
    return (
      <Module title="التواصل" subtitle="التواصل مع أولياء الأمور والمعلمين عبر واتساب">
        <p role="status" className="rounded-lg border bg-card p-5 text-muted-foreground">
          الإرسال عبر واتساب متاح لمدير المدرسة والوكيل والإداريين والموجه الطلابي فقط.
        </p>
      </Module>
    );
  return (
    <Module title="التواصل" subtitle="التواصل مع أولياء الأمور والمعلمين عبر واتساب">
      <div className="mb-4">
        <OwnWhatsAppHint />
      </div>
      <Tabs defaultValue="guardians">
        <TabsList className="mb-4 flex w-full flex-wrap gap-1 sm:w-auto">
          <TabsTrigger className="flex-1 sm:flex-none" value="guardians">
            ولي الأمر
          </TabsTrigger>
          <TabsTrigger className="flex-1 sm:flex-none" value="dated">
            رسائل حسب التاريخ
          </TabsTrigger>
          <TabsTrigger className="flex-1 sm:flex-none" value="class">
            رسالة لفصل
          </TabsTrigger>
          <TabsTrigger className="flex-1 sm:flex-none" value="teachers">
            المعلمون
          </TabsTrigger>
          <TabsTrigger className="flex-1 sm:flex-none" value="report">
            تقرير الرسائل
          </TabsTrigger>
          {canManage && (
            <TabsTrigger className="flex-1 sm:flex-none" value="templates">
              إدارة القوالب
            </TabsTrigger>
          )}
        </TabsList>
        <TabsContent value="guardians">
          <GuardiansTab />
        </TabsContent>
        <TabsContent value="dated">
          <GuardianDateMessagesTab />
        </TabsContent>
        <TabsContent value="class">
          <ClassBroadcastTab />
        </TabsContent>
        <TabsContent value="teachers">
          <TeachersTab />
        </TabsContent>
        <TabsContent value="report">
          <MessagesReportTab />
        </TabsContent>
        {canManage && (
          <TabsContent value="templates">
            <MessageTemplatesManager />
          </TabsContent>
        )}
      </Tabs>
    </Module>
  );
}
