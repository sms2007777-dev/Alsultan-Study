import { logGuardianMessage } from "@/lib/guardian-message-log";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarSearch, Copy, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loading, SearchField } from "@/components/shared-ui";
import { riyadhTodayIso } from "@/lib/school-calendar";
import { getGuardianDatedRecords } from "@/lib/guardian-date-records";
import {
  arabicDay,
  fillTemplate,
  RECORD_KIND_LABEL,
  recordsForTemplate,
  templatesFor,
  type RecordKind,
} from "@/lib/guardian-message-templates";
import { guardianContactOptions, guardianWhatsAppUrl } from "@/lib/guardian-whatsapp";

const KINDS: RecordKind[] = ["absence", "lateness", "violation"];
const KIND_TONE: Record<RecordKind, string> = {
  absence: "bg-destructive/10 text-destructive",
  lateness: "bg-accent text-accent-foreground",
  violation: "bg-primary/10 text-primary",
};

export function GuardianDateMessagesTab() {
  const today = riyadhTodayIso();
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [kinds, setKinds] = useState<RecordKind[]>(KINDS);
  const [search, setSearch] = useState("");
  const [studentId, setStudentId] = useState("");
  const [excluded, setExcluded] = useState<string[]>([]);
  const [templateId, setTemplateId] = useState("");
  const [message, setMessage] = useState("");
  const [contactId, setContactId] = useState("");

  const start = from <= to ? from : to;
  const end = from <= to ? to : from;
  const data = useQuery({
    queryKey: ["guardian-dated-records", start, end, [...kinds].sort().join(",")],
    enabled: Boolean(start && end && kinds.length),
    staleTime: 30_000,
    queryFn: () => getGuardianDatedRecords({ from: start, to: end, kinds }),
  });
  const groups = useMemo(() => {
    const q = search.trim();
    const list = data.data?.groups ?? [];
    return q ? list.filter((g) => g.studentName.includes(q) || g.className.includes(q)) : list;
  }, [data.data, search]);
  const group = (data.data?.groups ?? []).find((g) => g.studentId === studentId);
  const selected = useMemo(
    () => (group?.records ?? []).filter((r) => !excluded.includes(`${r.kind}:${r.id}`)),
    [group, excluded],
  );
  const templates = useMemo(
    () => templatesFor([...new Set(selected.map((r) => r.kind))]),
    [selected],
  );
  const template = templates.find((t) => t.id === templateId) ?? templates[0];

  useEffect(() => {
    if (!group || !template) {
      setMessage("");
      return;
    }
    setMessage(
      fillTemplate(template.body, {
        studentName: group.studentName,
        gradeName: group.gradeName,
        className: group.className,
        schoolName: data.data?.schoolName ?? "",
        records: recordsForTemplate(template, selected),
      }),
    );
  }, [group, template, selected, data.data?.schoolName]);

  const contacts = useQuery({
    queryKey: ["guardian-whatsapp-contacts", studentId],
    enabled: Boolean(studentId),
    staleTime: 60_000,
    queryFn: async () => {
      const [links, student] = await Promise.all([
        supabase
          .from("student_parents")
          .select("is_primary,can_receive_messages,parents(id,full_name,phone,whatsapp_phone)")
          .eq("student_id", studentId),
        supabase.from("students").select("phone").eq("id", studentId).maybeSingle(),
      ]);
      if (links.error || student.error) throw links.error ?? student.error;
      return guardianContactOptions(links.data ?? [], student.data?.phone);
    },
  });
  const contact = contacts.data?.find((c) => c.id === contactId) ?? contacts.data?.[0];
  const url = guardianWhatsAppUrl(contact?.phone, message);

  const pickStudent = (id: string) => {
    setStudentId(id);
    setExcluded([]);
    setTemplateId("");
    setContactId("");
  };
  const toggleKind = (k: RecordKind) => {
    setKinds((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));
    pickStudent("");
  };
  const toggleRecord = (key: string) =>
    setExcluded((p) => (p.includes(key) ? p.filter((x) => x !== key) : [...p, key]));
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      toast.success("تم نسخ الرسالة");
    } catch {
      toast.error("تعذر النسخ، انسخ النص يدويًا");
    }
  };

  return (
    <div className="student-guardian-date-messages space-y-4">
      <div className="student-guardian-date-filters grid gap-3 rounded-xl border bg-card p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Label htmlFor="dated-from">من تاريخ</Label>
          <Input
            id="dated-from"
            className="mt-2"
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              pickStudent("");
            }}
          />
        </div>
        <div>
          <Label htmlFor="dated-to">إلى تاريخ</Label>
          <Input
            id="dated-to"
            className="mt-2"
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              pickStudent("");
            }}
          />
        </div>
        <div>
          <Label>نوع السجل</Label>
          <div className="mt-3 flex flex-wrap gap-3">
            {KINDS.map((k) => (
              <label key={k} className="flex items-center gap-2 text-sm">
                <Checkbox checked={kinds.includes(k)} onCheckedChange={() => toggleKind(k)} />
                {RECORD_KIND_LABEL[k]}
              </label>
            ))}
          </div>
        </div>
        <div>
          <Label>بحث بالاسم أو الفصل</Label>
          <SearchField
            className="mt-2"
            value={search}
            onChange={setSearch}
            placeholder="اسم الطالب أو الفصل"
          />
        </div>
      </div>

      <div className="student-guardian-date-workspace grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div className="rounded-xl border bg-card p-4 shadow-sm">
          <h3 className="mb-3 flex items-center gap-2 font-bold">
            <CalendarSearch className="size-4" /> الطلاب المسجّل عليهم ({groups.length})
          </h3>
          {!kinds.length ? (
            <p className="text-sm text-muted-foreground">اختر نوع سجل واحد على الأقل.</p>
          ) : data.isPending ? (
            <Loading />
          ) : data.isError ? (
            <div role="alert" className="text-sm">
              تعذر تحميل السجلات.
              <Button variant="link" onClick={() => void data.refetch()}>
                إعادة المحاولة
              </Button>
            </div>
          ) : !groups.length ? (
            <p className="text-sm text-muted-foreground">لا توجد سجلات في هذه الفترة.</p>
          ) : (
            <div className="max-h-[70dvh] space-y-2 overflow-y-auto pe-1">
              {groups.map((g) => {
                const counts = KINDS.map(
                  (k) => [k, g.records.filter((r) => r.kind === k).length] as const,
                ).filter(([, n]) => n);
                return (
                  <button
                    key={g.studentId}
                    type="button"
                    onClick={() => pickStudent(g.studentId)}
                    className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border p-3 text-start transition-colors ${g.studentId === studentId ? "border-primary bg-primary/5" : "bg-background hover:bg-muted/50"}`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{g.studentName}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {g.gradeName} — {g.className}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-wrap justify-end gap-1">
                      {counts.map(([k, n]) => (
                        <span
                          key={k}
                          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${KIND_TONE[k]}`}
                        >
                          {RECORD_KIND_LABEL[k]} {n}
                        </span>
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-4 rounded-xl border bg-card p-4 shadow-sm">
          {!group ? (
            <p className="text-muted-foreground">اختر الطالب لعرض سجلاته والنماذج الجاهزة.</p>
          ) : (
            <>
              <div>
                <h3 className="font-bold">{group.studentName}</h3>
                <p className="text-sm text-muted-foreground">
                  {group.gradeName} — فصل {group.className}
                </p>
              </div>
              <div className="space-y-2">
                <Label>السجلات المضمّنة في الرسالة</Label>
                {group.records.map((r) => {
                  const key = `${r.kind}:${r.id}`;
                  return (
                    <label
                      key={key}
                      className="flex items-start gap-2 rounded-md border p-2 text-sm"
                    >
                      <Checkbox
                        className="mt-0.5"
                        checked={!excluded.includes(key)}
                        onCheckedChange={() => toggleRecord(key)}
                      />
                      <span className="min-w-0">
                        <span
                          className={`me-2 rounded-full px-2 py-0.5 text-xs font-semibold ${KIND_TONE[r.kind]}`}
                        >
                          {RECORD_KIND_LABEL[r.kind]}
                        </span>
                        {arabicDay(r.date)} — {r.detail}
                      </span>
                    </label>
                  );
                })}
              </div>
              {!selected.length ? (
                <p className="text-sm text-muted-foreground">حدد سجلًا واحدًا على الأقل.</p>
              ) : (
                <>
                  <div>
                    <Label>النموذج الجاهز</Label>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {templates.map((t) => (
                        <Button
                          key={t.id}
                          type="button"
                          size="sm"
                          variant={t.id === template?.id ? "default" : "outline"}
                          onClick={() => setTemplateId(t.id)}
                        >
                          {t.title}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="dated-message">نص الرسالة (يمكن تعديله)</Label>
                    <Textarea
                      id="dated-message"
                      className="mt-2 leading-7"
                      rows={12}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                    />
                  </div>
                  {contacts.isPending ? (
                    <p role="status" className="text-sm">
                      جارٍ تحميل رقم ولي الأمر…
                    </p>
                  ) : contacts.isError ? (
                    <div role="alert" className="text-sm">
                      تعذر تحميل رقم ولي الأمر.
                      <Button variant="link" onClick={() => void contacts.refetch()}>
                        إعادة المحاولة
                      </Button>
                    </div>
                  ) : !contact ? (
                    <p role="status" className="text-sm text-muted-foreground">
                      لا يوجد رقم صالح لولي الأمر في بيانات الطالب. يمكنك نسخ الرسالة.
                    </p>
                  ) : (
                    <div>
                      <Label>ولي الأمر</Label>
                      <Select value={contact.id} onValueChange={setContactId}>
                        <SelectTrigger className="mt-2" aria-label="ولي الأمر للتواصل">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {contacts.data?.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name} — {c.phone}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  <div className="grid gap-2 sm:grid-cols-2">
                    {url && message.trim() ? (
                      <Button asChild>
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() =>
                            void logGuardianMessage({
                              studentId,
                              parentId: contact?.id,
                              body: message,
                            })
                          }
                        >
                          <MessageCircle className="size-4" />
                          إرسال عبر واتساب
                        </a>
                      </Button>
                    ) : (
                      <Button disabled>
                        <MessageCircle className="size-4" />
                        إرسال عبر واتساب
                      </Button>
                    )}
                    <Button variant="outline" onClick={() => void copy()}>
                      <Copy className="size-4" /> نسخ الرسالة
                    </Button>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
