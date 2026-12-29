import { useRef, useState } from "react";
import { Paperclip, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { stageRoster, uploadStandardEvidence } from "@/lib/standard-assessments-data";
import { className, type StandardCtx } from "./shared";

/** Uploads a proof linked to one action, issue or plan; the count comes from the unified evidence centre. */
export function EvidenceCell({
  ctx,
  stageId,
  link,
  label,
}: {
  ctx: StandardCtx;
  stageId: string;
  link: { checklistId?: string; issueId?: string; planId?: string };
  label: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const count = ctx.data.evidence.filter(
    (e) =>
      (link.checklistId && e.checklist_id === link.checklistId) ||
      (link.issueId && e.issue_id === link.issueId) ||
      (link.planId && e.plan_id === link.planId),
  ).length;
  return (
    <span className="inline-flex items-center gap-1">
      <input
        ref={input}
        type="file"
        className="hidden"
        accept="application/pdf,image/png,image/jpeg,image/webp"
        aria-label={`ملف شاهد ${label}`}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file)
            void ctx.run(
              () =>
                uploadStandardEvidence({
                  file,
                  stageId,
                  schoolId: ctx.schoolId,
                  userId: ctx.userId,
                  title: `${label} — ${file.name.replace(/\.[^.]+$/, "")}`.slice(0, 160),
                  description: "",
                  ...link,
                }),
              "حُفظ الشاهد",
            );
        }}
      />
      <Button
        type="button"
        variant={count ? "secondary" : "outline"}
        size="sm"
        disabled={!ctx.data.canWrite || ctx.busy}
        title="إرفاق شاهد"
        aria-label={`إرفاق شاهد ${label}`}
        onClick={() => input.current?.click()}
      >
        <Paperclip className="size-4" />
        {count}
      </Button>
    </span>
  );
}

export function StudentPicker({
  ctx,
  stageId,
  value,
  onChange,
  label,
}: {
  ctx: StandardCtx;
  stageId: string;
  value: string[];
  onChange: (ids: string[]) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const roster = stageRoster(ctx.data, ctx.cycle.id, stageId).filter(
    (s) => !search || s.full_name.includes(search) || s.student_number.includes(search),
  );
  const set = new Set(value);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="w-full justify-start"
        onClick={() => setOpen(true)}
      >
        <Users className="size-4" />
        {label}: {value.length}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto" dir="rtl">
          <DialogHeader>
            <DialogTitle>{label}</DialogTitle>
            <DialogDescription>من طلاب الفصول المستهدفة · المحدد {value.length}</DialogDescription>
          </DialogHeader>
          <Input
            aria-label="بحث في الطلاب"
            placeholder="اسم الطالب أو رقمه"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="max-h-[50vh] space-y-1 overflow-y-auto">
            {roster.map((s) => (
              <label
                key={s.id}
                className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
              >
                <input
                  type="checkbox"
                  checked={set.has(s.id)}
                  onChange={() =>
                    onChange(set.has(s.id) ? value.filter((id) => id !== s.id) : [...value, s.id])
                  }
                />
                <span className="min-w-0 truncate">{s.full_name}</span>
                <span className="text-xs text-muted-foreground">
                  {className(ctx, s.class_id ?? "")}
                </span>
              </label>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => onChange([])}>
              إلغاء التحديد
            </Button>
            <Button onClick={() => setOpen(false)}>تم</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
