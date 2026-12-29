import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { confirmAction } from "@/components/ui/confirm-dialog";
import { Loading } from "@/components/shared-ui";
import {
  TEMPLATE_BODY_MAX,
  TEMPLATE_VARIABLES,
  type GuardianTemplate,
} from "@/lib/message-templates";
import {
  MESSAGE_TEMPLATES_KEY,
  deleteMessageTemplate,
  getMessageTemplates,
  saveMessageTemplate,
  setMessageTemplateActive,
} from "@/lib/message-templates-data";

type Draft = { id?: string; title: string; category: string; body: string; sort_order: number };
const STARTER =
  "السلام عليكم ورحمة الله وبركاته\nولي أمر الطالب / {الطالب}\n{الصف} — {الفصل}\n\nشاكرين تعاونكم.\nإدارة {المدرسة}";

/** إدارة القوالب: للمدير العام ومدير المدرسة والوكيل فقط (والقاعدة مفروضة في قاعدة البيانات أيضًا). */
export function MessageTemplatesManager() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: MESSAGE_TEMPLATES_KEY, queryFn: getMessageTemplates });
  const [draft, setDraft] = useState<Draft | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: MESSAGE_TEMPLATES_KEY });
  const fail = (error: unknown) =>
    toast.error(error instanceof Error ? error.message : "تعذر تنفيذ العملية");
  const save = useMutation({
    mutationFn: saveMessageTemplate,
    onSuccess: () => {
      toast.success("تم حفظ القالب");
      setDraft(null);
      void refresh();
    },
    onError: fail,
  });
  const toggle = useMutation({
    mutationFn: (v: { id: string; active: boolean }) => setMessageTemplateActive(v.id, v.active),
    onSuccess: () => void refresh(),
    onError: fail,
  });
  const remove = useMutation({
    mutationFn: deleteMessageTemplate,
    onSuccess: () => {
      toast.success("تم حذف القالب");
      void refresh();
    },
    onError: fail,
  });

  if (query.isPending) return <Loading />;
  if (query.isError)
    return (
      <div role="alert" className="rounded-lg border bg-card p-5">
        تعذر تحميل القوالب.
        <Button variant="link" onClick={() => void query.refetch()}>
          إعادة المحاولة
        </Button>
      </div>
    );
  const templates = query.data.templates;
  const nextOrder = Math.max(0, ...templates.map((t) => t.sort_order)) + 10;
  const askDelete = async (t: GuardianTemplate) => {
    if (
      await confirmAction({
        title: `حذف قالب «${t.title}»؟`,
        description: "يُحذف القالب نهائيًا. يمكنك إيقافه بدل حذفه إن أردت الاحتفاظ به.",
        confirmLabel: "حذف",
        destructive: true,
      })
    )
      remove.mutate(t.id);
  };
  const valid = !!draft && draft.title.trim().length > 0 && draft.body.trim().length > 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <p className="min-w-0 text-sm leading-6 text-muted-foreground">
          القوالب المفعّلة تظهر لكل من يملك صلاحية الإرسال في تبويب «ولي الأمر». تعديل المرسل
          للرسالة قبل الإرسال لا يغيّر القالب.
        </p>
        <Button
          className="shrink-0"
          onClick={() =>
            setDraft({ title: "", category: "عام", body: STARTER, sort_order: nextOrder })
          }
        >
          <Plus className="size-4" /> قالب جديد
        </Button>
      </div>
      {!templates.length && (
        <p className="rounded-lg border bg-card p-5 text-muted-foreground">لا توجد قوالب بعد.</p>
      )}
      <ul className="grid gap-3 md:grid-cols-2">
        {templates.map((t) => (
          <li
            key={t.id}
            className={`space-y-3 rounded-lg border bg-card p-4 ${t.is_active ? "" : "opacity-60"}`}
          >
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
              <div className="min-w-0">
                <h3 className="font-bold">{t.title}</h3>
                <Badge variant="secondary" className="mt-1">
                  {t.category}
                </Badge>
              </div>
              <label className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                {t.is_active ? "مفعّل" : "موقوف"}
                <Switch
                  checked={t.is_active}
                  disabled={toggle.isPending}
                  onCheckedChange={(active) => toggle.mutate({ id: t.id, active })}
                  aria-label={`تفعيل قالب ${t.title}`}
                />
              </label>
            </div>
            <p className="whitespace-pre-line text-sm leading-6 text-muted-foreground">{t.body}</p>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setDraft({
                    id: t.id,
                    title: t.title,
                    category: t.category,
                    body: t.body,
                    sort_order: t.sort_order,
                  })
                }
              >
                <Pencil className="size-4" /> تعديل
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="text-destructive"
                disabled={remove.isPending}
                onClick={() => void askDelete(t)}
              >
                <Trash2 className="size-4" /> حذف
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <Dialog
        open={!!draft}
        onOpenChange={(open) => {
          if (!open) setDraft(null);
        }}
      >
        <DialogContent dir="rtl" className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="pe-8">{draft?.id ? "تعديل القالب" : "قالب جديد"}</DialogTitle>
          </DialogHeader>
          {draft && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="template-title">عنوان القالب</Label>
                  <Input
                    id="template-title"
                    className="mt-2"
                    maxLength={80}
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    placeholder="مثال: نقص الأدوات المدرسية"
                  />
                </div>
                <div>
                  <Label htmlFor="template-category">التصنيف</Label>
                  <Input
                    id="template-category"
                    className="mt-2"
                    maxLength={40}
                    value={draft.category}
                    onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                    placeholder="مثال: التحصيل"
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="template-body">نص الرسالة</Label>
                <Textarea
                  id="template-body"
                  className="mt-2"
                  rows={9}
                  maxLength={TEMPLATE_BODY_MAX}
                  value={draft.body}
                  onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                />
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span>إدراج متغير:</span>
                  {TEMPLATE_VARIABLES.map((v) => (
                    <Button
                      key={v}
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="h-7 px-2 text-xs"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          body: `${draft.body}${v}`.slice(0, TEMPLATE_BODY_MAX),
                        })
                      }
                    >
                      {v}
                    </Button>
                  ))}
                  <span className="ms-auto">
                    {draft.body.length}/{TEMPLATE_BODY_MAX}
                  </span>
                </div>
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDraft(null)}>
              إلغاء
            </Button>
            <Button disabled={!valid || save.isPending} onClick={() => draft && save.mutate(draft)}>
              {save.isPending ? "جارٍ الحفظ…" : "حفظ القالب"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
