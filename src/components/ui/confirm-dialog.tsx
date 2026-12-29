import { useSyncExternalStore } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export type ConfirmOptions = {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
};

type State = (ConfirmOptions & { resolve: (v: boolean) => void }) | null;

let state: State = null;
const listeners = new Set<() => void>();
function emit() {
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
function getSnapshot() {
  return state;
}

/** نافذة تأكيد موحدة للعمليات الحساسة */
export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  if (state) state.resolve(false);
  return new Promise<boolean>((resolve) => {
    state = { ...options, resolve };
    emit();
  });
}

function close(value: boolean) {
  const current = state;
  state = null;
  emit();
  current?.resolve(value);
}

export function ConfirmHost() {
  const current = useSyncExternalStore(subscribe, getSnapshot, () => null);
  return (
    <AlertDialog
      open={!!current}
      onOpenChange={(open) => {
        if (!open) close(false);
      }}
    >
      <AlertDialogContent dir="rtl" className="text-right">
        <AlertDialogHeader>
          <AlertDialogTitle>{current?.title ?? ""}</AlertDialogTitle>
          {current?.description ? (
            <AlertDialogDescription>{current.description}</AlertDialogDescription>
          ) : null}
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-row-reverse gap-2 sm:flex-row-reverse">
          <AlertDialogAction
            className={
              current?.destructive
                ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                : undefined
            }
            onClick={() => close(true)}
          >
            {current?.confirmLabel ?? "تأكيد"}
          </AlertDialogAction>
          <AlertDialogCancel onClick={() => close(false)}>
            {current?.cancelLabel ?? "إلغاء"}
          </AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
