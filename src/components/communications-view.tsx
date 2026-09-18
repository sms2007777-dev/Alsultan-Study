import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Copy, MessageCircle, Smartphone, Globe, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataTable, Loading, Module, SearchField, formatDate } from "@/components/shared-ui";
import { getGuardianCommunications } from "@/lib/school-data";
import { getStudentList, getTeacherList } from "@/lib/people-data";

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

function SendButtons({ phone, body, disabled, onSent }: { phone: string; body: string; disabled?: boolean; onSent?: () => void }) {
  const guard = () => {
    if (!phone) { toast.error("لا يوجد رقم جوال مسجّل"); return false; }
    if (!body.trim()) { toast.error("اكتب نص الرسالة أولًا"); return false; }
    return true;
  };
  const send = (mode: "app" | "web") => {
    if (!guard()) return;
    openWhatsApp(phone, body, mode);
    onSent?.();
  };
  return <div className="flex w-full flex-wrap gap-2 sm:w-auto">
    <Button size="sm" className="flex-1 sm:flex-none" disabled={disabled} onClick={() => send("app")}>
      <Smartphone className="size-4" /> تطبيق واتساب
    </Button>
    <Button size="sm" variant="outline" className="flex-1 sm:flex-none" disabled={disabled} onClick={() => send("web")}>
      <Globe className="size-4" /> واتساب ويب
    </Button>
  </div>;
}

function WhatsAppHint() {
  return <p className="rounded-md border border-dashed bg-muted/40 p-3 text-xs leading-6 text-muted-foreground">
    إذا ظهرت شاشة الباركود (QR) فهذا يعني فتح «واتساب ويب» بدون تسجيل دخول. استخدم زر «تطبيق واتساب»
    ليفتح التطبيق المثبّت على الجهاز مباشرة، أو سجّل الدخول مرة واحدة في واتساب ويب بمسح الباركود
    ولن يُطلب منك بعدها. وفي جميع الأحوال يمكنك نسخ الرسالة وإرسالها يدويًا.
  </p>;
}

function GuardiansTab() {
  const students = useQuery({ queryKey: ["student-list"], queryFn: getStudentList });
  const comms = useQuery({ queryKey: ["communications"], queryFn: getGuardianCommunications });
  const [gradeId, setGradeId] = useState("");
  const [classId, setClassId] = useState("");
  const [search, setSearch] = useState("");
  const [studentId, setStudentId] = useState("");
  const [body, setBody] = useState("");

  const grades = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of students.data ?? []) if (s.classes?.grade_id && s.classes.grades?.name) map.set(s.classes.grade_id, s.classes.grades.name);
    return Array.from(map, ([id, name]) => ({ id, name }));
  }, [students.data]);

  const classes = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of students.data ?? []) if (s.class_id && s.classes?.name && (!gradeId || s.classes.grade_id === gradeId)) map.set(s.class_id, s.classes.name);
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
  const guardians = useMemo(() => (comms.data?.links ?? [])
    .filter((l) => l.student_id === studentId)
    .map((l) => (l.parents && !Array.isArray(l.parents) ? { ...l.parents, relationship: l.relationship } : null))
    .filter(Boolean) as { id: string; full_name: string; phone: string; whatsapp_phone: string | null; relationship: string }[],
  [comms.data, studentId]);

  if (students.isLoading || comms.isLoading) return <Loading />;

  return <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
    <div className="space-y-4 rounded-lg border bg-card p-5">
      <div><Label>الصف</Label><Select value={gradeId} onValueChange={(v) => { setGradeId(v); setClassId(""); setStudentId(""); }}><SelectTrigger className="mt-2"><SelectValue placeholder="اختر الصف" /></SelectTrigger><SelectContent><SelectItem value="">الكل</SelectItem>{grades.map((g) => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}</SelectContent></Select></div>
      <div><Label>الفصل</Label><Select value={classId} onValueChange={(v) => { setClassId(v); setStudentId(""); }}><SelectTrigger className="mt-2"><SelectValue placeholder="اختر الفصل" /></SelectTrigger><SelectContent><SelectItem value="">الكل</SelectItem>{classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div>
      <div><Label>اسم الطالب</Label><SearchField className="mt-2" value={search} onChange={setSearch} placeholder="اكتب اسم الطالب أو رقمه" /></div>
      <div><Label>الطالب</Label><Select value={studentId} onValueChange={setStudentId}><SelectTrigger className="mt-2"><SelectValue placeholder="اختر الطالب" /></SelectTrigger><SelectContent>{filtered.map((s) => <SelectItem key={s.id} value={s.id}>{s.full_name} — {s.student_number}{s.classes?.name ? ` (${s.classes.name})` : ""}</SelectItem>)}{!filtered.length && <div className="p-3 text-center text-sm text-muted-foreground">لا يوجد طلاب مطابقون</div>}</SelectContent></Select></div>
      <div><Label>نص الرسالة</Label><Textarea className="mt-2" rows={5} maxLength={700} value={body} onChange={(e) => setBody(e.target.value)} placeholder="اكتب رسالتك لولي الأمر" /></div>
      <Button variant="outline" size="sm" onClick={() => copyText(body)}><Copy className="size-4" /> نسخ الرسالة</Button>
      <WhatsAppHint />
    </div>
    <div className="space-y-4">
      {!studentId && <p className="text-muted-foreground">اختر الصف ثم الفصل ثم اسم الطالب لعرض أرقام التواصل.</p>}
      {studentId && <div className="space-y-3 rounded-lg border bg-card p-5">
        <h3 className="font-bold">أولياء أمر: {student?.full_name}</h3>
        {!guardians.length && <p className="text-sm text-muted-foreground">لا يوجد ولي أمر مرتبط بهذا الطالب. يمكن التواصل على جوال الطالب إن وُجد.</p>}
        {guardians.map((g) => {
          const phone = normalizePhone(g.whatsapp_phone || g.phone);
          return <div key={g.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
            <div><p className="font-semibold">{g.full_name}</p><p className="text-xs text-muted-foreground">{g.relationship} — {g.whatsapp_phone || g.phone}</p></div>
            <SendButtons phone={phone} body={body} />
          </div>;
        })}
        {student?.phone && <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
          <div><p className="font-semibold">جوال الطالب</p><p className="text-xs text-muted-foreground">{student.phone}</p></div>
          <SendButtons phone={normalizePhone(student.phone)} body={body} />
        </div>}
      </div>}
      <div>
        <h3 className="mb-3 font-bold">سجل الرسائل</h3>
        <DataTable headers={["القناة", "الرسالة", "الحالة", "التاريخ"]} rows={(comms.data?.notifications ?? []).map((n) => [n.channel === "sms" ? "سجل قديم" : "WhatsApp", n.body, n.status, formatDate(n.created_at)])} />
      </div>
    </div>
  </div>;
}

function TeachersTab() {
  const teachers = useQuery({ queryKey: ["teacher-list"], queryFn: getTeacherList });
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [body, setBody] = useState("");

  const list = useMemo(() => {
    const rows = teachers.data?.teachers ?? [];
    const q = search.trim();
    return q ? rows.filter((t) => t.full_name.includes(q)) : rows;
  }, [teachers.data, search]);

  const toggle = (id: string) => setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const allSelected = list.length > 0 && list.every((t) => selected.includes(t.id));
  const selectedTeachers = (teachers.data?.teachers ?? []).filter((t) => selected.includes(t.id));

  function sendGroup(mode: "app" | "web") {
    if (!body.trim()) { toast.error("اكتب نص الرسالة أولًا"); return; }
    const targets = selectedTeachers.map((t) => ({ name: t.full_name, phone: normalizePhone(t.phone) })).filter((t) => t.phone);
    if (!targets.length) { toast.error("لا توجد أرقام جوال لدى المعلمين المحددين"); return; }
    const first = targets[0]!;
    openWhatsApp(first.phone, body, mode);
    if (targets.length > 1) toast.info(`سيُفتح المعلم الأول، ثم أرسل للبقية من القائمة (${targets.length - 1} متبقٍ)`);
  }

  if (teachers.isLoading) return <Loading />;

  return <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
    <div className="space-y-4 rounded-lg border bg-card p-5">
      <div><Label>البحث عن معلم</Label><SearchField className="mt-2" value={search} onChange={setSearch} placeholder="اكتب اسم المعلم" /></div>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => setSelected(allSelected ? [] : list.map((t) => t.id))}>
          <Users className="size-4" /> {allSelected ? "إلغاء تحديد الكل" : "تحديد الكل"}
        </Button>
        <span className="text-sm text-muted-foreground">المحدد: {selected.length}</span>
      </div>
      <div><Label>نص الرسالة</Label><Textarea className="mt-2" rows={5} maxLength={700} value={body} onChange={(e) => setBody(e.target.value)} placeholder="اكتب رسالتك للمعلمين" /></div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => sendGroup("app")}><MessageCircle className="size-4" /> إرسال جماعي (تطبيق)</Button>
        <Button size="sm" variant="outline" onClick={() => sendGroup("web")}><Globe className="size-4" /> إرسال جماعي (ويب)</Button>
        <Button size="sm" variant="outline" onClick={() => copyText(body)}><Copy className="size-4" /> نسخ الرسالة</Button>
        <Button size="sm" variant="outline" onClick={() => copyText(selectedTeachers.map((t) => normalizePhone(t.phone)).filter(Boolean).join("\n"))}><Copy className="size-4" /> نسخ الأرقام</Button>
      </div>
      <WhatsAppHint />
    </div>
    <div className="space-y-2 rounded-lg border bg-card p-5">
      <h3 className="mb-2 font-bold">المعلمون ({list.length})</h3>
      {!list.length && <p className="text-sm text-muted-foreground">لا يوجد معلمون مطابقون.</p>}
      {list.map((t) => {
        const phone = normalizePhone(t.phone);
        return <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
          <label className="flex min-w-0 items-center gap-3">
            <Checkbox checked={selected.includes(t.id)} onCheckedChange={() => toggle(t.id)} />
            <span className="min-w-0"><span className="block font-semibold">{t.full_name}</span><span className="block text-xs text-muted-foreground">{t.phone || "بدون رقم"}{t.staff_specialty ? ` — ${t.staff_specialty}` : ""}</span></span>
          </label>
          <SendButtons phone={phone} body={body} />
        </div>;
      })}
    </div>
  </div>;
}

export function CommunicationsView() {
  return <Module title="التواصل" subtitle="التواصل مع أولياء الأمور والمعلمين عبر واتساب">
    <Tabs defaultValue="guardians">
      <TabsList className="mb-4">
        <TabsTrigger value="guardians">التواصل مع ولي الأمر</TabsTrigger>
        <TabsTrigger value="teachers">التواصل مع المعلمين</TabsTrigger>
      </TabsList>
      <TabsContent value="guardians"><GuardiansTab /></TabsContent>
      <TabsContent value="teachers"><TeachersTab /></TabsContent>
    </Tabs>
  </Module>;
}
