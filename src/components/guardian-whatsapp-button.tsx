import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { guardianWhatsAppUrl, guardianContactOptions } from "@/lib/guardian-whatsapp";
import { getCurrentProfile } from "@/lib/school-data";
import { canSendWhatsApp } from "@/lib/whatsapp-access";
import { activeTemplates, fillMessageTemplate } from "@/lib/message-templates";
import { MESSAGE_TEMPLATES_KEY, getMessageTemplates } from "@/lib/message-templates-data";
import { logGuardianMessage } from "@/lib/guardian-message-log";

export function useCanSendWhatsApp() {
  const profile = useQuery({
    queryKey: ["profile"],
    queryFn: getCurrentProfile,
    staleTime: 60_000,
  });
  return canSendWhatsApp(profile.data?.roles);
}

export function OwnWhatsAppHint() {
  return (
    <p className="rounded-md bg-muted/50 p-2 text-xs leading-6 text-muted-foreground">
      تُرسل الرسالة من حساب واتساب المسجّل برقمك على جهازك، فتأكد أنك داخل واتساب برقمك الخاص.
    </p>
  );
}

export function GuardianWhatsAppButton({
  studentId,
  studentName,
  details = "",
}: {
  studentId: string;
  studentName: string;
  details?: string;
}) {
  const allowed = useCanSendWhatsApp();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState("");
  const contacts = useQuery({
    queryKey: ["guardian-whatsapp-contacts", studentId],
    enabled: open,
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
  const [templateId, setTemplateId] = useState("");
  const templates = useQuery({
    queryKey: MESSAGE_TEMPLATES_KEY,
    queryFn: getMessageTemplates,
    enabled: open,
    staleTime: 60_000,
  });
  const placement = useQuery({
    queryKey: ["guardian-whatsapp-placement", studentId],
    enabled: open,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("students")
        .select("classes(name,grades(name))")
        .eq("id", studentId)
        .maybeSingle();
      if (error) throw error;
      return { className: data?.classes?.name ?? "", gradeName: data?.classes?.grades?.name ?? "" };
    },
  });
  const templateList = activeTemplates(templates.data?.templates ?? []);
  const applyTemplate = (id: string) => {
    setTemplateId(id);
    const template = templateList.find((t) => t.id === id);
    if (template)
      setMessage(
        fillMessageTemplate(template.body, {
          studentName,
          gradeName: placement.data?.gradeName ?? "",
          className: placement.data?.className ?? "",
          schoolName: templates.data?.schoolName ?? "",
        }),
      );
  };
  const contact = contacts.data?.find((c) => c.id === selected) ?? contacts.data?.[0];
  const url = guardianWhatsAppUrl(contact?.phone, message);
  if (!allowed) return null;
  return (
    <>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="shrink-0 text-primary print:hidden"
        aria-label={`واتساب ولي أمر ${studentName}`}
        title="واتساب ولي الأمر"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setSelected("");
          setTemplateId("");
          setMessage(
            `السلام عليكم ورحمة الله وبركاته\nولي أمر الطالب ${studentName} المحترم،\n${details || "نود التواصل معكم بشأن الطالب."}\nشاكرين تعاونكم مع المدرسة.`,
          );
          setOpen(true);
        }}
      >
        <MessageCircle className="size-4" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent dir="rtl" className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="pe-8 leading-7">واتساب ولي أمر {studentName}</DialogTitle>
          </DialogHeader>
          {contacts.isPending ? (
            <p role="status">جارٍ تحميل رقم ولي الأمر…</p>
          ) : contacts.isError ? (
            <div role="alert">
              تعذر تحميل رقم ولي الأمر.
              <Button variant="link" onClick={() => void contacts.refetch()}>
                إعادة المحاولة
              </Button>
            </div>
          ) : !contact ? (
            <p role="status">لا يوجد رقم صالح للتواصل مع ولي الأمر في بيانات الطالب.</p>
          ) : (
            <>
              <Label>ولي الأمر</Label>
              <Select value={contact.id} onValueChange={setSelected}>
                <SelectTrigger aria-label="ولي الأمر للتواصل">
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
              {templateList.length > 0 && (
                <>
                  <Label>قالب جاهز (اختياري)</Label>
                  <Select
                    value={templateId}
                    disabled={placement.isPending}
                    onValueChange={applyTemplate}
                  >
                    <SelectTrigger aria-label="قالب جاهز">
                      <SelectValue placeholder="اختر قالبًا ليُكتب نص الرسالة" />
                    </SelectTrigger>
                    <SelectContent>
                      {templateList.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.title} — {t.category}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </>
              )}
              <Label htmlFor={`whatsapp-message-${studentId}`}>الرسالة</Label>
              <Textarea
                id={`whatsapp-message-${studentId}`}
                rows={7}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
              <OwnWhatsAppHint />
              {url && message.trim() ? (
                <Button asChild>
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      void logGuardianMessage({ studentId, parentId: contact.id, body: message })
                    }
                  >
                    <MessageCircle className="size-4" />
                    فتح واتساب ولي الأمر
                  </a>
                </Button>
              ) : (
                <Button disabled>
                  <MessageCircle className="size-4" />
                  فتح واتساب ولي الأمر
                </Button>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function StudentWhatsAppName(props: {
  studentId: string;
  studentName: string;
  details?: string;
}) {
  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-1">
      <span className="min-w-0 whitespace-normal">{props.studentName}</span>
      <GuardianWhatsAppButton {...props} />
    </span>
  );
}
