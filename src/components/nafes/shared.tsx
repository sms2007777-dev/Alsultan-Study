import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { RecordPageControls } from "@/components/record-page-controls";
import { tablePage } from "@/lib/table-page";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { NafesData } from "@/lib/nafes-insights";
import type { NafesCatalog } from "@/lib/nafes-tests-data";
import {
  NAFES_LEVELS,
  NAFES_STATUSES,
  NAFES_TRENDS,
  levelOf,
  nafesAccess,
  type NafesLevel,
  type NafesSettings,
  type NafesStatus,
  type NafesTest,
  type NafesTrend,
} from "@/lib/nafes-tests";

export type NafesTab =
  | "dashboard"
  | "tests"
  | "matrix"
  | "entry"
  | "analysis"
  | "cumulative"
  | "remediation"
  | "reports";
export type NafesCtx = {
  userId: string;
  schoolId: string;
  access: ReturnType<typeof nafesAccess>;
  data: NafesData;
  catalog: NafesCatalog;
  testId: string;
  setTestId: (id: string) => void;
  go: (tab: NafesTab, testId?: string) => void;
  refreshTests: () => Promise<unknown>;
  refreshResults: () => Promise<unknown>;
  refreshPlans: () => Promise<unknown>;
  refreshCatalog: () => Promise<unknown>;
  /** Management edits any test; a teacher edits only their own test until it is approved. */
  canEditTest: (test: NafesTest) => boolean;
  /** Classes of a grade the user may record for: all for management, assigned ones for a teacher. */
  recordClasses: (gradeId: string) => { id: string; name: string }[];
};

const ALL = "__all";
export function Pick({
  label,
  value,
  onChange,
  options,
  all,
  placeholder,
  disabled,
  className,
  hideLabel,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: readonly { id: string; name: string }[];
  all?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  hideLabel?: boolean;
}) {
  return (
    <div className={className}>
      <Label className={hideLabel ? "sr-only" : "text-xs text-muted-foreground"}>{label}</Label>
      <Select
        value={value || (all ? ALL : "")}
        onValueChange={(v) => onChange(v === ALL ? "" : v)}
        {...(disabled ? { disabled } : {})}
      >
        <SelectTrigger className={hideLabel ? "" : "mt-1"} aria-label={label}>
          <SelectValue placeholder={placeholder ?? "اختر"} />
        </SelectTrigger>
        <SelectContent>
          {all && <SelectItem value={ALL}>{all}</SelectItem>}
          {options.map((o) => (
            <SelectItem key={o.id} value={o.id}>
              {o.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export const testLabel = (data: NafesData, t: NafesTest) =>
  `${t.title} — ${data.subjects.find((s) => s.id === t.subjectId)?.name ?? ""} · ${data.grades.find((g) => g.id === t.gradeId)?.name ?? ""} · ${t.testDate}`;
export function TestPick({
  ctx,
  tests,
  label = "الاختبار",
  className,
}: {
  ctx: NafesCtx;
  tests?: readonly NafesTest[];
  label?: string;
  className?: string;
}) {
  const list = tests ?? ctx.data.tests;
  return (
    <Pick
      label={label}
      value={list.some((t) => t.id === ctx.testId) ? ctx.testId : ""}
      onChange={ctx.setTestId}
      options={list.map((t) => ({ id: t.id, name: testLabel(ctx.data, t) }))}
      placeholder={list.length ? "اختر الاختبار" : "لا توجد اختبارات"}
      {...(className ? { className } : {})}
    />
  );
}

const tones = {
  primary: "bg-primary/10 text-primary",
  success: "bg-success/15 text-success",
  warning: "bg-warning/20 text-warning",
  danger: "bg-destructive/10 text-destructive",
  muted: "bg-muted text-muted-foreground",
} as const;
export function Kpi({
  label,
  value,
  hint,
  icon: Icon,
  tone = "primary",
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: LucideIcon;
  tone?: keyof typeof tones;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 rounded-xl border border-border/70 bg-card p-4 shadow-[var(--shadow-card)]">
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="mt-1 text-2xl font-black tabular-nums">{value}</p>
        {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      </div>
      {Icon && (
        <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${tones[tone]}`}>
          <Icon className="size-5" />
        </span>
      )}
    </div>
  );
}

export function Panel({
  title,
  hint,
  actions,
  children,
  className = "",
}: {
  title?: string;
  hint?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`border-t border-border/70 py-4 sm:py-5 ${className}`}>
      {(title || actions) && (
        <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <div className="min-w-0">
            {title && <h3 className="font-black">{title}</h3>}
            {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

const levelCls: Record<NafesLevel, string> = {
  mastered: "bg-success/15 text-success border-success/30",
  partial: "bg-warning/20 text-warning border-warning/40",
  support: "bg-destructive/10 text-destructive border-destructive/30",
};
const levelBar: Record<NafesLevel, string> = {
  mastered: "bg-success",
  partial: "bg-warning",
  support: "bg-destructive",
};
export function LevelBadge({ level }: { level: NafesLevel }) {
  return (
    <Badge variant="outline" className={levelCls[level]}>
      {NAFES_LEVELS[level]}
    </Badge>
  );
}
const trendCls: Record<NafesTrend, string> = {
  improved: "bg-success/15 text-success border-success/30",
  declined: "bg-destructive/10 text-destructive border-destructive/30",
  stable: "bg-muted text-muted-foreground",
  single: "bg-muted text-muted-foreground",
};
export function TrendBadge({ trend, change }: { trend: NafesTrend; change?: number }) {
  return (
    <Badge variant="outline" className={trendCls[trend]}>
      {NAFES_TRENDS[trend]}
      {change !== undefined && trend !== "single" ? ` ${change > 0 ? "+" : ""}${change}` : ""}
    </Badge>
  );
}
const statusCls: Record<NafesStatus, string> = {
  draft: "bg-muted text-muted-foreground",
  ready: "bg-primary/10 text-primary border-primary/30",
  completed: "bg-warning/20 text-warning border-warning/40",
  approved: "bg-success/15 text-success border-success/30",
};
export function StatusBadge({ status }: { status: NafesStatus }) {
  return (
    <Badge variant="outline" className={statusCls[status]}>
      {NAFES_STATUSES[status]}
    </Badge>
  );
}

/** Percentage with a bar coloured by the school's mastery levels. */
export function PctBar({
  pct,
  settings,
  className = "",
}: {
  pct: number | null;
  settings: NafesSettings;
  className?: string;
}) {
  if (pct === null) return <span className="text-xs text-muted-foreground">لم يُقَس</span>;
  return (
    <div className={`grid grid-cols-[minmax(0,1fr)_3.2rem] items-center gap-2 ${className}`}>
      <div className="h-2 overflow-hidden rounded-full bg-muted" dir="ltr">
        <div
          className={`h-full rounded-full ${levelBar[levelOf(pct, settings)]}`}
          style={{ width: `${Math.max(2, Math.min(100, pct))}%` }}
        />
      </div>
      <span className="text-sm font-bold tabular-nums">{pct}٪</span>
    </div>
  );
}

export function Note({
  children,
  tone = "muted",
}: {
  children: React.ReactNode;
  tone?: "muted" | "warning" | "danger";
}) {
  const cls =
    tone === "warning"
      ? "border-warning/40 bg-warning/10"
      : tone === "danger"
        ? "border-destructive/30 bg-destructive/5 text-destructive"
        : "border-border bg-muted/40 text-muted-foreground";
  return <div className={`rounded-lg border p-3 text-sm leading-6 ${cls}`}>{children}</div>;
}
export const tableCls =
  "w-full border-collapse text-sm [&_td]:border-t [&_td]:border-border/60 [&_td]:px-3 [&_td]:py-2 [&_th]:bg-muted/60 [&_th]:px-3 [&_th]:py-2 [&_th]:text-right [&_th]:text-xs [&_th]:font-bold [&_th]:text-muted-foreground";
export function TableWrap({ children }: { children: React.ReactNode }) {
  return <div className="overflow-x-auto rounded-lg border border-border/70">{children}</div>;
}

/** Shared 30-per-page slicing for on-screen record lists; exports and statistics keep using the full list. */
export function usePaged<T>(list: readonly T[]) {
  const [requested, setRequested] = useState(1);
  const { page, count, start, rows } = tablePage(list, requested);
  const controls = (
    <RecordPageControls
      page={page}
      count={count}
      start={start}
      shown={rows.length}
      total={list.length}
      onPageChange={setRequested}
    />
  );
  return { rows, start, controls };
}
