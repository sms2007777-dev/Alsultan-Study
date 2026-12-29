import { notifySuccess } from "@/lib/action-feedback";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { History, Pencil, RotateCcw, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatDate } from "@/components/shared-ui";
import {
  adminDeleteRecord,
  canEditRecord,
  deleteOwnRecord,
  getEditSettings,
  getRecordHistory,
  setRecordCancelled,
  type RecordEntity,
} from "@/lib/people-data";
import { confirmAction } from "@/components/ui/confirm-dialog";

const managerRoles = ["main_admin", "principal", "vice_principal"];

export function useRecordPolicy(roles: string[] | undefined, userId: string | undefined) {
  const settings = useQuery({ queryKey: ["record-edit-settings"], queryFn: getEditSettings });
  const isAdmin = (roles ?? []).some((r) => managerRoles.includes(r));
  const allowEdit = settings.data?.allow_edit ?? true;
  const allowCancel = settings.data?.allow_cancel ?? true;
  const windowHours = settings.data?.edit_window_hours ?? 48;
  const isMainAdmin = (roles ?? []).includes("main_admin");
  return {
    isAdmin,
    isMainAdmin,
    allowEdit,
    allowCancel,
    windowHours,
    userId,
    canEdit: (ownerId: string | null, createdAt: string | null) =>
      canEditRecord({ ownerId, createdAt, userId, isAdmin, allowEdit, windowHours }),
    canCancel: (ownerId: string | null, createdAt: string | null) =>
      isAdmin ||
      (allowCancel &&
        canEditRecord({
          ownerId,
          createdAt,
          userId,
          isAdmin: false,
          allowEdit: true,
          windowHours,
        })),
  };
}

export function CancelledBadge({ reason }: { reason?: string | null }) {
  return (
    <Badge
      variant="outline"
      className="border-destructive text-destructive"
      title={reason ?? undefined}
    >
      ملغى
    </Badge>
  );
}

export function RecordActions({
  entity,
  id,
  isCancelled,
  canCancel,
  canRestore,
  canDelete,
  canSelfDelete,
  invalidate,
}: {
  entity: RecordEntity;
  id: string;
  isCancelled: boolean;
  canCancel: boolean;
  canRestore: boolean;
  canDelete?: boolean;
  canSelfDelete?: boolean;
  invalidate: string[][];
}) {
  const qc = useQueryClient();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  function refresh() {
    for (const key of invalidate) qc.invalidateQueries({ queryKey: key });
  }

  async function cancel() {
    if (!reason.trim()) {
      toast.error("سبب الإلغاء مطلوب");
      return;
    }
    setBusy(true);
    try {
      await setRecordCancelled(entity, id, true, reason);
      notifySuccess("تم إلغاء السجل بنجاح", [
        { label: "ملاحظة", value: "تم استبعاده من الإحصائيات" },
      ]);
      setCancelOpen(false);
      setReason("");
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر إلغاء السجل");
    }
    setBusy(false);
  }

  async function restore() {
    if (
      !(await confirmAction({
        destructive: true,
        title: "هل أنت متأكد من استعادة هذا السجل؟ سيعود احتسابه في الإحصائيات والنقاط.",
      }))
    )
      return;
    try {
      await setRecordCancelled(entity, id, false);
      notifySuccess("تمت استعادة السجل بنجاح");
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر استعادة السجل");
    }
  }

  async function hardDelete() {
    const why = window.prompt("سيتم حذف هذا السجل نهائيًا ولا يمكن التراجع. اكتب سبب الحذف:");
    if (why === null) return;
    try {
      await adminDeleteRecord(entity, id, why);
      notifySuccess("تم حذف السجل بنجاح");
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر حذف السجل");
    }
  }

  async function selfDelete() {
    if (
      !(await confirmAction({
        destructive: true,
        title: "هل تريد حذف هذا السجل الذي سجّلته؟ لا يمكن التراجع عن الحذف.",
      }))
    )
      return;
    try {
      await deleteOwnRecord(entity as "attendance" | "lateness", id);
      notifySuccess("تم حذف السجل بنجاح");
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر حذف السجل");
    }
  }

  return (
    <>
      {canSelfDelete && !canDelete && (
        <Button
          size="icon"
          variant="ghost"
          aria-label="حذف السجل"
          title="حذف السجل الذي سجلته"
          onClick={selfDelete}
        >
          <Trash2 className="size-4 text-destructive" />
        </Button>
      )}
      {!isCancelled && canCancel && (
        <Button
          size="icon"
          variant="ghost"
          aria-label="تراجع عن السجل"
          title="تراجع"
          onClick={() => setCancelOpen(true)}
        >
          <Undo2 className="size-4 text-destructive" />
        </Button>
      )}
      {isCancelled && canRestore && (
        <Button
          size="icon"
          variant="ghost"
          aria-label="استعادة السجل"
          title="استعادة"
          onClick={restore}
        >
          <RotateCcw className="size-4" />
        </Button>
      )}
      {canDelete && (
        <Button
          size="icon"
          variant="ghost"
          aria-label="حذف نهائي"
          title="حذف نهائي"
          onClick={hardDelete}
        >
          <Trash2 className="size-4 text-destructive" />
        </Button>
      )}
      <Button
        size="icon"
        variant="ghost"
        aria-label="سجل التعديلات"
        title="سجل التعديلات"
        onClick={() => setHistoryOpen(true)}
      >
        <History className="size-4" />
      </Button>

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent dir="rtl">
          <DialogHeader>
            <DialogTitle>تأكيد التراجع عن السجل</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            هل أنت متأكد من إلغاء هذا السجل؟ سيتم استبعاده من الحسابات والإحصائيات مع الاحتفاظ به في
            سجل العمليات.
          </p>
          <div>
            <Label>سبب الإلغاء</Label>
            <Textarea
              className="mt-2"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="مثال: خطأ في إدخال اسم الطالب"
            />
          </div>
          <div className="flex gap-2">
            <Button className="flex-1" variant="destructive" disabled={busy} onClick={cancel}>
              {busy ? "جارٍ التنفيذ…" : "تأكيد الإلغاء"}
            </Button>
            <Button className="flex-1" variant="outline" onClick={() => setCancelOpen(false)}>
              رجوع
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <RecordHistoryDialog
        entity={entity}
        id={id}
        open={historyOpen}
        onOpenChange={setHistoryOpen}
      />
    </>
  );
}

export function BulkDeleteBar({
  entity,
  ids,
  total,
  onToggleAll,
  onClear,
  invalidate,
  noun = "سجل",
  mode = "admin",
  onDelete,
  onEdit,
}: {
  entity?: RecordEntity;
  ids: string[];
  total: number;
  onToggleAll: (checked: boolean) => void;
  onClear: () => void;
  invalidate: string[][];
  noun?: string;
  mode?: "admin" | "self";
  /** دالة حذف مخصصة لكل سجل (تتجاوز حذف المدير/الذات الافتراضي) */
  onDelete?: (id: string) => Promise<void>;
  /** تعديل السجل المحدد — يظهر زر «تعديل المحدد» بجانب زر الحذف أعلى الجدول */
  onEdit?: () => void;
}) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const allSelected = total > 0 && ids.length === total;

  async function removeSelected() {
    if (!ids.length) return;
    let why: string | null = null;
    if (onDelete) {
      if (
        !(await confirmAction({
          destructive: true,
          title: `سيتم حذف ${ids.length} ${noun} نهائيًا ولا يمكن التراجع. متابعة؟`,
        }))
      )
        return;
    } else if (mode === "self") {
      if (
        !(await confirmAction({
          destructive: true,
          title: `سيتم حذف ${ids.length} ${noun} سجّلتها ولا يمكن التراجع. متابعة؟`,
        }))
      )
        return;
    } else {
      why = window.prompt(
        `سيتم حذف ${ids.length} ${noun} نهائيًا ولا يمكن التراجع. اكتب سبب الحذف:`,
      );
      if (why === null) return;
    }
    setBusy(true);
    let done = 0;
    try {
      for (const id of ids) {
        if (onDelete) await onDelete(id);
        else if (mode === "self") await deleteOwnRecord(entity as "attendance" | "lateness", id);
        else await adminDeleteRecord(entity as RecordEntity, id, why ?? undefined);
        done += 1;
      }
      notifySuccess("تم الحذف بنجاح", [{ label: "عدد السجلات المحذوفة", value: done }]);
      onClear();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر حذف السجلات", {
        description: done ? `تم حذف ${done} سجل قبل توقف العملية` : undefined,
      });
    }
    for (const key of invalidate) qc.invalidateQueries({ queryKey: key });
    setBusy(false);
  }

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 p-3">
      <Button size="sm" variant="outline" onClick={() => onToggleAll(!allSelected)}>
        {allSelected ? "إلغاء تحديد الكل" : "تحديد الكل"}
      </Button>
      <span className="text-sm font-medium">
        المحدد: {ids.length} من {total}
      </span>
      <Button
        size="sm"
        variant="destructive"
        className="mr-auto"
        disabled={!ids.length || busy}
        onClick={removeSelected}
      >
        <Trash2 className="size-4" /> {busy ? "جارٍ الحذف…" : `حذف المحدد (${ids.length})`}
      </Button>
      {onEdit && (
        <Button
          size="sm"
          variant="outline"
          disabled={ids.length !== 1 || busy}
          title={ids.length === 1 ? "تعديل السجل المحدد" : "اختر سجلًا واحدًا فقط لتعديله"}
          onClick={onEdit}
        >
          <Pencil className="size-4" /> تعديل المحدد
        </Button>
      )}
      {ids.length > 0 && (
        <Button size="sm" variant="ghost" onClick={onClear}>
          إلغاء التحديد
        </Button>
      )}
    </div>
  );
}

const actionLabels: Record<string, string> = {
  insert: "إضافة",
  update: "تعديل",
  delete: "حذف",
};

export function RecordHistoryDialog({
  entity,
  id,
  open,
  onOpenChange,
}: {
  entity: RecordEntity;
  id: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const history = useQuery({
    queryKey: ["record-history", entity, id],
    queryFn: () => getRecordHistory(entity, id),
    enabled: open,
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>سجل التعديلات على السجل</DialogTitle>
        </DialogHeader>
        {(history.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">لا توجد عمليات مسجلة على هذا السجل.</p>
        ) : (
          <ol className="space-y-3">
            {(history.data ?? []).map((entry) => {
              const details = (entry.details ?? {}) as {
                operation?: string;
                old?: Record<string, unknown>;
                new?: Record<string, unknown>;
              };
              const op = (details.operation ?? "").toLowerCase();
              const changes =
                op === "update" && details.old && details.new
                  ? Object.keys(details.new).filter(
                      (key) =>
                        !["updated_at"].includes(key) &&
                        JSON.stringify(details.old?.[key]) !== JSON.stringify(details.new?.[key]),
                    )
                  : [];
              const cancelled =
                details.new?.["is_cancelled"] === true && details.old?.["is_cancelled"] !== true;
              return (
                <li key={entry.id} className="rounded-md border p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge>{cancelled ? "تراجع" : (actionLabels[op] ?? op)}</Badge>
                    <span className="font-semibold">{entry.profiles?.full_name ?? "مستخدم"}</span>
                    <span className="text-xs text-muted-foreground">
                      {formatDate(entry.created_at)} —{" "}
                      {new Date(entry.created_at).toLocaleTimeString("ar-SA")}
                    </span>
                  </div>
                  {changes.length > 0 && (
                    <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                      {changes.map((key) => (
                        <li key={key}>
                          {key}:{" "}
                          <span className="line-through">{String(details.old?.[key] ?? "—")}</span>{" "}
                          ←{" "}
                          <span className="text-foreground">
                            {String(details.new?.[key] ?? "—")}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {typeof details.new?.["cancel_reason"] === "string" &&
                    details.new["cancel_reason"] && (
                      <p className="mt-2 text-xs">
                        سبب الإلغاء: {String(details.new["cancel_reason"])}
                      </p>
                    )}
                  {typeof details.new?.["edit_reason"] === "string" &&
                    details.new["edit_reason"] && (
                      <p className="mt-1 text-xs">
                        سبب التعديل: {String(details.new["edit_reason"])}
                      </p>
                    )}
                </li>
              );
            })}
          </ol>
        )}
      </DialogContent>
    </Dialog>
  );
}
