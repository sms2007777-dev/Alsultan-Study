import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DataTable, Empty, Loading, SearchField } from "@/components/shared-ui";
import { getDeletedStudents } from "@/lib/student-deletion";

export function DeletedStudentsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [search, setSearch] = useState("");
  const query = useQuery({
    queryKey: ["deleted-students"],
    queryFn: getDeletedStudents,
    enabled: open,
  });
  const rows = (query.data ?? []).filter(
    (row) =>
      !search.trim() ||
      `${row.student_name} ${row.student_number} ${row.class_name}`.includes(search.trim()),
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="max-h-[85dvh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>سجل الطلاب المحذوفين</DialogTitle>
        </DialogHeader>
        <SearchField
          placeholder="بحث باسم الطالب أو رقمه أو الفصل"
          value={search}
          onChange={setSearch}
        />
        <p className="text-sm text-muted-foreground">عدد الطلاب المحذوفين: {rows.length}</p>
        {query.isLoading ? (
          <Loading />
        ) : query.isError ? (
          <p className="text-destructive">تعذر تحميل سجل الطلاب المحذوفين</p>
        ) : !rows.length ? (
          <Empty title="لا يوجد طلاب محذوفون" subtitle="لا توجد نتائج مطابقة للبحث" />
        ) : (
          <DataTable
            headers={[
              "م",
              "اسم الطالب",
              "رقم الطالب",
              "الصف",
              "الفصل وقت الحذف",
              "تاريخ الحذف",
              "حذف بواسطة",
            ]}
            rows={rows.map((row, index) => [
              index + 1,
              row.student_name ?? "—",
              row.student_number ?? "—",
              row.grade_name ?? "—",
              row.class_name ?? "—",
              new Date(row.deleted_at).toLocaleString("ar-SA", {
                timeZone: "Asia/Riyadh",
                dateStyle: "medium",
                timeStyle: "short",
              }),
              row.deleted_by,
            ])}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
