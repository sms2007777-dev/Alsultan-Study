import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, MessageCircle, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loading } from "@/components/shared-ui";
import { getGuardianCommunications } from "@/lib/school-data";
import { getStudentList } from "@/lib/people-data";
import { guardianContactOptions, guardianWhatsAppUrl } from "@/lib/guardian-whatsapp";
import {
  TEMPLATE_BODY_MAX,
  TEMPLATE_VARIABLES,
  activeTemplates,
  fillMessageTemplate,
  nextUnsentRecipient,
} from "@/lib/message-templates";
import { MESSAGE_TEMPLATES_KEY, getMessageTemplates } from "@/lib/message-templates-data";
import { GUARDIAN_LOG_KEY, logGuardianMessage } from "@/lib/guardian-message-log";

/** رسالة واحدة لأولياء أمور فصل كامل: واتساب يفتح محادثة واحدة في كل ضغطة، فيُفتح الطلاب واحدًا تلو الآخر. */
export function ClassBroadcastTab() {
  const queryClient = useQueryClient();
  const students = useQuery({ queryKey: ["student-list"], queryFn: getStudentList });
  const comms = useQuery({ queryKey: ["communications"], queryFn: getGuardianCommunications });
  const templatesQuery = useQuery({
    queryKey: MESSAGE_TEMPLATES_KEY,
    queryFn: getMessageTemplates,
    staleTime: 60_000,
  });
  const templates = useMemo(
    () => activeTemplates(templatesQuery.data?.templates ?? []),
    [templatesQuery.data],
  );
  const [classId, setClassId] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [body, setBody] = useState("");
  const [opened, setOpened] = useState<Set<string>>(new Set());

  const classes = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of students.data ?? [])
      if (s.class_id && s.classes?.name)
        map.set(s.class_id, `${s.classes.grades?.name ?? ""} / ${s.classes.name}`);
    return Array.from(map, ([id, name]) => ({ id, name })).sort((a, b) =>
      a.name.localeCompare(b.name, "ar"),
    );
  }, [students.data]);

  const recipients = useMemo(
    () =>
      (students.data ?? [])
        .filter((s) => s.class_id === classId)
        .map((s) => {
          const links = (comms.data?.links ?? [])
            .filter((l) => l.student_id === s.id)
            .map((l) => ({
              is_primary: l.is_primary,
              can_receive_messages: l.can_receive_messages,
              parents: l.parents && !Array.isArray(l.parents) ? l.parents : null,
            }));
          const contact = guardianContactOptions(links, s.phone)[0];
          const message = fillMessageTemplate(body, {
            studentName: s.full_name,
            gradeName: s.classes?.grades?.name ?? "",
            className: s.classes?.name ?? "",
            schoolName: templatesQuery.data?.schoolName ?? "",
          });
          return {
            studentId: s.id,
            name: s.full_name,
            phone: contact?.phone ?? "",
            parentId: contact?.id ?? null,
            guardian: contact?.name ?? "",
            message,
          };
        }),
    [students.data, comms.data, classId, body, templatesQuery.data?.schoolName],
  );

  if (students.isLoading || comms.isLoading || templatesQuery.isLoading) return <Loading />;

  const withPhone = recipients.filter((r) => r.phone).length;
  const done = recipients.filter((r) => opened.has(r.studentId)).length;
  const next = nextUnsentRecipient(recipients, opened);
  const ready = body.trim().length > 0;
  const open = (r: (typeof recipients)[number]) => {
    const url = guardianWhatsAppUrl(r.phone, r.message);
    if (!url) {
      toast.error("لا يوجد رقم صالح لولي أمر هذا الطالب");
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
    setOpened((prev) => new Set(prev).add(r.studentId));
    void logGuardianMessage({ studentId: r.studentId, parentId: r.parentId, body: r.message }).then(
      () => queryClient.invalidateQueries({ queryKey: GUARDIAN_LOG_KEY }),
    );
  };
  const pickTemplate = (id: string) => {
    setTemplateId(id);
    const t = templates.find((x) => x.id === id);
    if (t) setBody(t.body);
    setOpened(new Set());
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
      <div className="space-y-4 rounded-lg border bg-card p-5">
        <div>
          <Label>الفصل</Label>
          <Select
            value={classId}
            onValueChange={(v) => {
              setClassId(v);
              setOpened(new Set());
            }}
          >
            <SelectTrigger className="mt-2" aria-label="الفصل المستهدف">
              <SelectValue placeholder="اختر الفصل" />
            </SelectTrigger>
            <SelectContent>
              {classes.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>قالب الرسالة</Label>
          <Select value={templateId} onValueChange={pickTemplate}>
            <SelectTrigger className="mt-2" aria-label="قالب رسالة الفصل">
              <SelectValue placeholder="اختر قالبًا جاهزًا" />
            </SelectTrigger>
            <SelectContent>
              {templates.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.title} — {t.category}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="class-broadcast-body">نص الرسالة لجميع طلاب الفصل</Label>
          <Textarea
            id="class-broadcast-body"
            className="mt-2"
            rows={10}
            maxLength={TEMPLATE_BODY_MAX}
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              setTemplateId("");
            }}
            placeholder="اختر قالبًا أو اكتب الرسالة، واستخدم المتغيرات ليُكتب اسم كل طالب تلقائيًا"
          />
          <p className="mt-1 text-xs leading-6 text-muted-foreground">
            المتغيرات {TEMPLATE_VARIABLES.join(" ")} تُستبدل ببيانات كل طالب. أضف التفاصيل (مثل موعد
            الاختبار) مرة واحدة هنا.
          </p>
        </div>
        <p className="rounded-md border border-dashed bg-muted/40 p-3 text-xs leading-6 text-muted-foreground">
          واتساب يفتح محادثة واحدة في كل مرة، لذلك اضغط «فتح الرسالة التالية» ثم أرسلها من واتساب
          وعُد للضغط مرة أخرى حتى ينتهي الفصل.
        </p>
      </div>
      <div className="space-y-3 rounded-lg border bg-card p-5">
        {!classId ? (
          <p className="text-muted-foreground">اختر الفصل لعرض طلابه وأرقام أولياء أمورهم.</p>
        ) : (
          <>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
              <p className="min-w-0 text-sm" role="status">
                فُتحت {done} من {withPhone} رسالة
                {recipients.length - withPhone
                  ? ` · ${recipients.length - withPhone} بدون رقم`
                  : ""}
              </p>
              <div className="flex shrink-0 gap-2">
                {done > 0 && (
                  <Button size="sm" variant="outline" onClick={() => setOpened(new Set())}>
                    <RotateCcw className="size-4" /> إعادة
                  </Button>
                )}
                <Button size="sm" disabled={!ready || !next} onClick={() => next && open(next)}>
                  <MessageCircle className="size-4" />{" "}
                  {next ? "فتح الرسالة التالية" : "اكتمل الفصل"}
                </Button>
              </div>
            </div>
            <ul className="divide-y rounded-md border">
              {recipients.map((r) => (
                <li
                  key={r.studentId}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{r.name}</p>
                    <p
                      className="truncate text-xs text-muted-foreground"
                      dir={r.phone ? "ltr" : "rtl"}
                    >
                      {r.phone || "لا يوجد رقم صالح لولي الأمر"}
                    </p>
                  </div>
                  {opened.has(r.studentId) ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="shrink-0 text-primary"
                      onClick={() => open(r)}
                    >
                      <Check className="size-4" /> فُتحت
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      className="shrink-0"
                      disabled={!ready || !r.phone}
                      onClick={() => open(r)}
                      aria-label={`فتح واتساب ولي أمر ${r.name}`}
                    >
                      <MessageCircle className="size-4" /> فتح
                    </Button>
                  )}
                </li>
              ))}
              {!recipients.length && (
                <li className="p-3 text-sm text-muted-foreground">لا يوجد طلاب في هذا الفصل.</li>
              )}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
