import { useEffect, useMemo, useRef, useState } from "react";
import { fetchAllRows } from "@/lib/fetch-all";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SearchField } from "@/components/shared-ui";
import { NotificationBody } from "@/components/notification-body";
import { notifySuccess, notifyError } from "@/lib/action-feedback";

export type AlertKind = "attendance" | "violation" | "participation" | "tanafas" | "other";

const kindLabels: Record<AlertKind, string> = {
  attendance: "غياب",
  violation: "مخالفة سلوكية",
  participation: "مشاركة صفية",
  tanafas: "إنجاز تنافس",
  other: "أخرى",
};

const kindColors: Record<AlertKind, string> = {
  attendance: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  violation: "bg-destructive/15 text-destructive",
  participation: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  tanafas: "bg-primary/15 text-primary",
  other: "bg-muted text-muted-foreground",
};

type AlertRow = { id: string; title: string; body: string; created_at: string; read_at: string | null; kind: AlertKind };

function parseKind(body: string): AlertKind {
  if (body.includes("[attendance:")) return "attendance";
  if (body.includes("[violation:")) return "violation";
  if (body.includes("[participation:")) return "participation";
  if (body.includes("[tanafas:")) return "tanafas";
  return "other";
}

async function getAlerts(userId: string): Promise<AlertRow[]> {
  const { data, error } = await fetchAllRows((from, to) => supabase
    .from("notifications")
    .select("id,title,body,created_at,read_at")
    .eq("recipient_id", userId)
    .eq("channel", "in_app")
    .order("created_at", { ascending: false })
    .range(from, to));
  if (error) throw error;
  return (data ?? []).map((n) => ({ ...n, kind: parseKind(n.body) }));
}

function formatTime(value: string) {
  const d = new Date(value);
  return `${d.toLocaleDateString("ar-SA-u-nu-latn")} — ${d.toLocaleTimeString("ar-SA-u-nu-latn", { hour: "2-digit", minute: "2-digit" })}`;
}

export function AlertsView({ userId }: { userId: string | undefined }) {
  const qc = useQueryClient();
  const [kind, setKind] = useState<"all" | AlertKind>("all");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);

  const alerts = useQuery({
    queryKey: ["school-alerts", userId],
    queryFn: () => getAlerts(userId!),
    enabled: Boolean(userId),
    refetchInterval: 20000,
  });

  const rows = useMemo(() => {
    const term = search.trim();
    return (alerts.data ?? []).filter((a) =>
      (kind === "all" || a.kind === kind) &&
      (!unreadOnly || !a.read_at) &&
      (!term || a.body.includes(term) || a.title.includes(term)));
  }, [alerts.data, kind, unreadOnly, search]);

  const counts = useMemo(() => {
    const list = alerts.data ?? [];
    return {
      total: list.length,
      unread: list.filter((a) => !a.read_at).length,
      attendance: list.filter((a) => a.kind === "attendance").length,
      violation: list.filter((a) => a.kind === "violation").length,
      participation: list.filter((a) => a.kind === "participation").length,
      tanafas: list.filter((a) => a.kind === "tanafas").length,
    };
  }, [alerts.data]);

  const autoMarked = useRef(false);
  useEffect(() => {
    if (autoMarked.current || !alerts.data) return;
    const unreadIds = alerts.data.filter((a) => !a.read_at).map((a) => a.id);
    if (!unreadIds.length) { autoMarked.current = true; return; }
    autoMarked.current = true;
    void supabase.from("notifications").update({ read_at: new Date().toISOString() }).in("id", unreadIds).then(() => {
      qc.invalidateQueries({ queryKey: ["school-alerts", userId] });
      qc.invalidateQueries({ queryKey: ["my-notifications", userId] });
    });
  }, [alerts.data, qc, userId]);

  async function markRead(ids: string[]) {
    if (!ids.length) return;
    setBusy(true);
    const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).in("id", ids);
    setBusy(false);
    if (error) { notifyError("تعذر تحديث حالة الإشعار", error.message); return; }
    notifySuccess(ids.length > 1 ? "تم تعليم جميع الإشعارات كمقروءة" : "تم تعليم الإشعار كمقروء");
    qc.invalidateQueries({ queryKey: ["school-alerts", userId] });
    qc.invalidateQueries({ queryKey: ["my-notifications", userId] });
  }

  if (!userId) return null;

  return <section className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-black"><Bell className="size-5" /> التنبيهات الفورية</h2>
        <p className="text-sm text-muted-foreground">تنبيه مباشر عند تسجيل غياب أو مخالفة أو مشاركة صفية أو إنجاز في تنافس.</p>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => alerts.refetch()} disabled={alerts.isFetching}><RefreshCw className="size-4" /> تحديث</Button>
        <Button onClick={() => markRead((alerts.data ?? []).filter((a) => !a.read_at).map((a) => a.id))} disabled={busy || !counts.unread}><CheckCheck className="size-4" /> تعليم الكل كمقروء</Button>
      </div>
    </div>

    <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
      {[["الإجمالي", counts.total], ["غير مقروء", counts.unread], ["غياب", counts.attendance], ["مخالفات", counts.violation], ["مشاركة صفية", counts.participation], ["إنجاز تنافس", counts.tanafas]].map(([label, value]) =>
        <div key={String(label)} className="rounded-lg border p-4">
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="text-2xl font-black">{value}</p>
        </div>)}
    </div>

    <div className="grid gap-3 rounded-lg border p-4 md:grid-cols-3">
      <div>
        <Label>نوع التنبيه</Label>
        <Select value={kind} onValueChange={(v) => setKind(v as typeof kind)}>
          <SelectTrigger className="mt-2"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">الكل</SelectItem>
            <SelectItem value="attendance">غياب</SelectItem>
            <SelectItem value="violation">مخالفة سلوكية</SelectItem>
            <SelectItem value="participation">مشاركة صفية</SelectItem>
            <SelectItem value="tanafas">إنجاز تنافس</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label>بحث (اسم الطالب أو الفصل)</Label>
        <SearchField className="mt-2" value={search} onChange={setSearch} placeholder="اكتب للبحث" />
      </div>
      <div className="flex items-end">
        <Button variant={unreadOnly ? "secondary" : "outline"} className="w-full" onClick={() => setUnreadOnly(!unreadOnly)}>
          {unreadOnly ? "عرض الكل" : "غير المقروء فقط"}
        </Button>
      </div>
    </div>

    <div className="space-y-2">
      {alerts.isLoading && <p className="text-sm text-muted-foreground">جارٍ التحميل…</p>}
      {!alerts.isLoading && !rows.length && <p className="rounded-lg border p-6 text-center text-sm text-muted-foreground">لا توجد تنبيهات مطابقة.</p>}
      {rows.map((a) => <div key={a.id} className={`flex flex-wrap items-start gap-3 rounded-lg border p-4 ${a.read_at ? "opacity-70" : "border-primary"}`}>
        <Badge className={kindColors[a.kind]}>{kindLabels[a.kind]}</Badge>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{a.title}</p>
          <NotificationBody body={a.body} />
          <p className="text-xs text-muted-foreground">{formatTime(a.created_at)}</p>
        </div>
        {!a.read_at && <Button size="sm" variant="outline" disabled={busy} onClick={() => markRead([a.id])}>تعليم كمقروء</Button>}
      </div>)}
    </div>
  </section>;
}
