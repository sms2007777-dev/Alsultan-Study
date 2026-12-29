import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileDown, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DataTable, Empty, Loading } from "@/components/shared-ui";
import { getSchoolContext } from "@/lib/people-data";
import type { AttendanceRecord } from "@/lib/school-data";
import {
  logicalFullDayAbsences,
  logicalPeriodAbsences,
  logicalAbsenceDays,
} from "@/lib/attendance-analytics";
import {
  downloadOfficialReport,
  printOfficialReport,
  type OfficialReportOptions,
} from "@/lib/official-pdf";

const dayName = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("ar-SA", { weekday: "long" }).format(new Date(y!, m! - 1, d!, 12));
};

export function DailyAbsenceCountTab({
  records,
  loading,
}: {
  records: AttendanceRecord[];
  loading: boolean;
}) {
  const context = useQuery({ queryKey: ["school-context"], queryFn: getSchoolContext });
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const rows = useMemo(() => {
    const scoped = records.filter(
      (r) => (!from || r.attendance_date >= from) && (!to || r.attendance_date <= to),
    );
    const map = new Map<string, { total: number; full: number; period: number }>();
    const bump = (date: string, key: "total" | "full" | "period") => {
      const e = map.get(date) ?? { total: 0, full: 0, period: 0 };
      e[key] += 1;
      map.set(date, e);
    };
    logicalAbsenceDays(scoped).forEach((r) => bump(r.attendance_date, "total"));
    logicalFullDayAbsences(scoped).forEach((r) => bump(r.attendance_date, "full"));
    logicalPeriodAbsences(scoped).forEach((r) => bump(r.attendance_date, "period"));
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [records, from, to]);

  const headers = ["م", "اليوم", "التاريخ", "عدد الغياب", "غياب يوم كامل", "غياب حصص"];
  const tableRows = rows.map(
    ([date, e], i) =>
      [i + 1, dayName(date), date, e.total, e.full, e.period] as (string | number)[],
  );
  const total = rows.reduce((s, [, e]) => s + e.total, 0);
  const report: OfficialReportOptions = {
    title: "إحصائية الغياب اليومي",
    subtitle: from || to ? `الفترة: ${from || "—"} إلى ${to || "—"}` : null,
    schoolName: context.data?.school?.name ?? null,
    academicYear: context.data?.school?.academic_year_label ?? null,
    headers,
    rows: tableRows,
    orientation: "portrait",
    summary: [`عدد الأيام: ${rows.length}`, `إجمالي الغياب: ${total}`],
  };

  if (loading) return <Loading />;
  return (
    <div className="student-daily-absence space-y-4">
      <div className="student-daily-absence-filters grid gap-3 rounded-lg border bg-card p-4 md:grid-cols-3">
        <div>
          <Label>من تاريخ</Label>
          <Input
            type="date"
            className="mt-2"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </div>
        <div>
          <Label>إلى تاريخ</Label>
          <Input type="date" className="mt-2" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div className="flex items-end gap-2">
          <Button
            variant="outline"
            disabled={!rows.length}
            onClick={() => void printOfficialReport(report)}
          >
            <Printer className="size-4" />
            طباعة
          </Button>
          <Button
            variant="outline"
            disabled={!rows.length}
            onClick={() => void downloadOfficialReport(report)}
          >
            <FileDown className="size-4" />
            PDF
          </Button>
        </div>
      </div>
      {rows.length ? (
        <DataTable headers={headers} rows={tableRows} />
      ) : (
        <Empty title="لا يوجد غياب" subtitle="لا توجد سجلات غياب في الفترة المحددة." />
      )}
    </div>
  );
}
