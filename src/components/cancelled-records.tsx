import { notifySuccess } from "@/lib/action-feedback";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataTable, Empty, Loading, Module, SearchField, formatDate } from "@/components/shared-ui";
import { RecordHistoryDialog } from "@/components/record-actions";
import {
  entityLabels,
  getCancelledRecords,
  getEditSettings,
  getSchoolContext,
  saveEditSettings,
  setRecordCancelled,
  type RecordEntity,
} from "@/lib/people-data";
import { confirmAction } from "@/components/ui/confirm-dialog";

export function CancelledRecordsView({
  userId,
  canManage,
}: {
  userId: string | undefined;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const rows = useQuery({ queryKey: ["cancelled-records"], queryFn: getCancelledRecords });
  const settings = useQuery({ queryKey: ["record-edit-settings"], queryFn: getEditSettings });
  const context = useQuery({ queryKey: ["school-context"], queryFn: getSchoolContext });
  const [search, setSearch] = useState("");
  const [entity, setEntity] = useState("all");
  const [history, setHistory] = useState<{ entity: RecordEntity; id: string } | null>(null);

  const filtered = useMemo(
    () =>
      (rows.data ?? []).filter((r) => {
        if (entity !== "all" && r.entity !== entity) return false;
        const term = search.trim();
        return !term || `${r.student} ${r.details} ${r.reason} ${r.by}`.includes(term);
      }),
    [rows.data, search, entity],
  );

  async function restore(target: { entity: RecordEntity; id: string }) {
    if (
      !(await confirmAction({
        destructive: true,
        title: "هل أنت متأكد من استعادة هذا السجل؟ سيعود احتسابه في الإحصائيات والنقاط.",
      }))
    )
      return;
    try {
      await setRecordCancelled(target.entity, target.id, false);
      notifySuccess("تمت استعادة السجل");
      qc.invalidateQueries({ queryKey: ["cancelled-records"] });
      for (const key of [
        ["attendance-records"],
        ["lateness-records"],
        ["positive-records"],
        ["violation-records"],
        ["dashboard"],
        ["boards"],
        ["reports-data"],
      ])
        qc.invalidateQueries({ queryKey: key });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذر استعادة السجل");
    }
  }

  if (rows.isLoading) return <Loading />;

  return (
    <Module
      title="السجلات الملغاة وإعدادات التعديل"
      subtitle="مراجعة السجلات المتراجَع عنها واستعادتها وضبط صلاحيات التعديل"
    >
      <Tabs defaultValue="cancelled" dir="rtl">
        <TabsList>
          <TabsTrigger value="cancelled">السجلات الملغاة</TabsTrigger>
          {canManage && <TabsTrigger value="settings">صلاحيات التعديل والتراجع</TabsTrigger>}
        </TabsList>

        <TabsContent value="cancelled" className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <SearchField
              placeholder="بحث بالطالب أو السبب أو المستخدم"
              value={search}
              onChange={setSearch}
            />
            <Select value={entity} onValueChange={setEntity}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل السجلات</SelectItem>
                {Object.entries(entityLabels).map(([key, label]) => (
                  <SelectItem key={key} value={key}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {filtered.length === 0 ? (
            <Empty
              title="لا توجد سجلات ملغاة"
              subtitle="ستظهر هنا السجلات التي تم التراجع عنها مع أسبابها"
            />
          ) : (
            <DataTable
              headers={[
                "النوع",
                "الطالب",
                "تفاصيل السجل",
                "سبب الإلغاء",
                "أُلغي بواسطة",
                "تاريخ الإلغاء",
                "إجراءات",
              ]}
              rows={filtered.map((r) => [
                <Badge key="t" variant="outline">
                  {entityLabels[r.entity]}
                </Badge>,
                r.student,
                r.details,
                r.reason,
                r.by,
                r.at ? formatDate(r.at) : "—",
                <div key="a" className="flex gap-1">
                  {canManage && (
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="استعادة"
                      title="استعادة"
                      onClick={() => restore({ entity: r.entity, id: r.id })}
                    >
                      <RotateCcw className="size-4" />
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setHistory({ entity: r.entity, id: r.id })}
                  >
                    سجل العمليات
                  </Button>
                </div>,
              ])}
            />
          )}
        </TabsContent>

        {canManage && (
          <TabsContent value="settings">
            <EditSettingsPanel
              schoolId={context.data?.school?.id}
              userId={userId}
              current={settings.data}
              onSaved={() => qc.invalidateQueries({ queryKey: ["record-edit-settings"] })}
            />
          </TabsContent>
        )}
      </Tabs>

      {history && (
        <RecordHistoryDialog
          entity={history.entity}
          id={history.id}
          open
          onOpenChange={() => setHistory(null)}
        />
      )}
    </Module>
  );
}

function EditSettingsPanel({
  schoolId,
  userId,
  current,
  onSaved,
}: {
  schoolId: string | undefined;
  userId: string | undefined;
  current:
    | {
        allow_edit: boolean;
        allow_cancel: boolean;
        edit_window_hours: number;
        allow_admin_override: boolean;
      }
    | null
    | undefined;
  onSaved: () => void;
}) {
  const [allowEdit, setAllowEdit] = useState(current?.allow_edit ?? true);
  const [allowCancel, setAllowCancel] = useState(current?.allow_cancel ?? true);
  const [windowHours, setWindowHours] = useState(current?.edit_window_hours ?? 48);
  const [allowOverride, setAllowOverride] = useState(current?.allow_admin_override ?? true);

  async function save() {
    if (!schoolId || !userId) return;
    try {
      await saveEditSettings({
        schoolId,
        allowEdit,
        allowCancel,
        windowHours,
        allowOverride,
        userId,
      });
      notifySuccess("تم حفظ الصلاحيات");
      onSaved();
    } catch {
      toast.error("تعذر الحفظ، الصلاحية للمدير الرئيسي");
    }
  }

  return (
    <div className="max-w-xl space-y-4 rounded-lg border p-5">
      <div className="flex items-center justify-between rounded-md border p-3">
        <Label htmlFor="allow-edit">السماح للمعلم بتعديل سجلاته</Label>
        <Switch id="allow-edit" checked={allowEdit} onCheckedChange={setAllowEdit} />
      </div>
      <div className="flex items-center justify-between rounded-md border p-3">
        <Label htmlFor="allow-cancel">السماح للمعلم بالتراجع عن سجلاته</Label>
        <Switch id="allow-cancel" checked={allowCancel} onCheckedChange={setAllowCancel} />
      </div>
      <div>
        <Label>المدة المسموح فيها بالتعديل (بالساعات)</Label>
        <Select value={String(windowHours)} onValueChange={(v) => setWindowHours(Number(v))}>
          <SelectTrigger className="mt-2">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[6, 12, 24, 48, 72, 168].map((h) => (
              <SelectItem key={h} value={String(h)}>
                {h} ساعة
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex items-center justify-between rounded-md border p-3">
        <Label htmlFor="override">السماح بالتعديل بعد انتهاء المدة بموافقة المدير</Label>
        <Switch id="override" checked={allowOverride} onCheckedChange={setAllowOverride} />
      </div>
      <p className="text-xs text-muted-foreground">
        المدير والمدير المدرسي والوكلاء يعدلون ويلغون ويستعيدون أي سجل في أي وقت.
      </p>
      <Button className="w-full" onClick={save}>
        حفظ الصلاحيات
      </Button>
    </div>
  );
}
