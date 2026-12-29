import { StudentWhatsAppName } from "@/components/guardian-whatsapp-button";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, FileText, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTable, Loading, formatDate } from "@/components/shared-ui";
import { BehaviorFormsView } from "@/components/behavior-forms-view";
import { getBehaviorFormEntries } from "@/lib/behavior-forms-data";
import {
  groupTeacherStudentWatch,
  type TeacherStudentWatchGroup,
  type WatchRegisterSource,
} from "@/lib/teacher-watch-register";
import { RECORD_PAGE_SIZE } from "@/lib/table-page";

type Props = {
  records: (WatchRegisterSource & { category?: string })[];
  students: { id: string; full_name: string; classes?: { name: string } | null }[];
  staff: { id: string; full_name: string }[];
  schoolId: string | undefined;
  userId: string | undefined;
  roles: string[];
};

export function TeacherWatchRegister({ records, students, staff, schoolId, userId, roles }: Props) {
  const qc = useQueryClient();
  const saved = useQuery({
    queryKey: ["behavior-form-entries", "all"],
    queryFn: () => getBehaviorFormEntries(null),
  });
  const [teacherSearch, setTeacherSearch] = useState("");
  const [teacherId, setTeacherId] = useState(roles.includes("teacher") ? (userId ?? "") : "");
  const [studentSearch, setStudentSearch] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<TeacherStudentWatchGroup | null>(null);
  const names = useMemo(() => new Map(staff.map((s) => [s.id, s.full_name])), [staff]);
  const studentMap = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const groups = useMemo(() => {
    const result = groupTeacherStudentWatch(records);
    const keys = new Set(result.map((g) => `${g.teacherId}:${g.studentId}`));
    for (const entry of saved.data ?? []) {
      if (
        entry.formId !== "watch" ||
        !entry.teacherId ||
        !entry.studentId ||
        keys.has(`${entry.teacherId}:${entry.studentId}`)
      )
        continue;
      result.push({
        teacherId: entry.teacherId,
        studentId: entry.studentId,
        count: 0,
        firstDate: entry.createdAt,
        lastDate: entry.updatedAt,
      });
      keys.add(`${entry.teacherId}:${entry.studentId}`);
    }
    return result;
  }, [records, saved.data]);
  const teachers = useMemo(
    () =>
      [...new Set(groups.map((g) => g.teacherId))]
        .map((id) => ({ id, name: names.get(id) ?? "اسم غير متاح" }))
        .sort((a, b) => a.name.localeCompare(b.name, "ar")),
    [groups, names],
  );
  const teacherOptions = teachers.filter(
    (t) => !teacherSearch.trim() || t.name.includes(teacherSearch.trim()),
  );
  const items = groups
    .filter(
      (g) =>
        g.teacherId === teacherId &&
        (!studentSearch.trim() ||
          (studentMap.get(g.studentId)?.full_name ?? "").includes(studentSearch.trim())),
    )
    .sort((a, b) =>
      (studentMap.get(a.studentId)?.full_name ?? "").localeCompare(
        studentMap.get(b.studentId)?.full_name ?? "",
        "ar",
      ),
    );
  const currentPage = Math.min(page, Math.max(0, Math.ceil(items.length / RECORD_PAGE_SIZE) - 1));
  const savedKeys = new Set(
    (saved.data ?? [])
      .filter((e) => e.formId === "watch" && e.teacherId && e.studentId)
      .map((e) => `${e.teacherId}:${e.studentId}`),
  );

  if (selected)
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="outline" onClick={() => setSelected(null)}>
            <ArrowRight />
            سجل رصد السلوك المخالف
          </Button>
          <span className="font-bold">{names.get(selected.teacherId) ?? ""}</span>
        </div>
        <StudentWhatsAppName
          studentId={selected.studentId}
          studentName={studentMap.get(selected.studentId)?.full_name ?? "طالب"}
          details={`المعلم: ${names.get(selected.teacherId) ?? ""}\nعدد المخالفات: ${selected.count}\n${records
            .filter(
              (r) =>
                !r.is_cancelled &&
                r.student_id === selected.studentId &&
                r.reported_by === selected.teacherId,
            )
            .map((r) => `${formatDate(r.occurred_at)}: ${r.category}`)
            .join("\n")}`}
        />
        <BehaviorFormsView
          key={`${selected.teacherId}:${selected.studentId}`}
          userId={userId}
          schoolId={schoolId}
          roles={roles}
          watchOnly
          initialTeacherId={selected.teacherId}
          initialStudentId={selected.studentId}
        />
      </div>
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 font-bold">
          <FileText className="size-5" />
          سجل رصد السلوك المخالف
        </h3>
        <Button
          size="icon"
          variant="outline"
          aria-label="تحديث سجل الرصد"
          title="تحديث سجل الرصد"
          onClick={() => {
            void qc.invalidateQueries({ queryKey: ["violation-records"] });
            void qc.invalidateQueries({ queryKey: ["behavior-forms-cases"] });
            void qc.invalidateQueries({ queryKey: ["behavior-form-entries"] });
          }}
        >
          <RefreshCw className="size-4" />
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor="watch-teacher-search">البحث باسم المعلم</Label>
          <div className="relative mt-2">
            <Search className="pointer-events-none absolute right-3 top-3 size-4 text-muted-foreground" />
            <Input
              id="watch-teacher-search"
              className="pr-9"
              value={teacherSearch}
              onChange={(e) => {
                setTeacherSearch(e.target.value);
                setTeacherId("");
                setPage(0);
              }}
              placeholder="اسم المعلم"
            />
          </div>
        </div>
        <div>
          <Label>المعلم</Label>
          <Select
            value={teacherId}
            onValueChange={(id) => {
              setTeacherId(id);
              setPage(0);
            }}
          >
            <SelectTrigger className="mt-2" aria-label="معلم نماذج الرصد">
              <SelectValue placeholder="اختر المعلم" />
            </SelectTrigger>
            <SelectContent>
              {teacherOptions.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                </SelectItem>
              ))}
              {!teacherOptions.length && (
                <p className="p-3 text-sm text-muted-foreground">لا يوجد معلم مطابق</p>
              )}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="watch-student-search">البحث بالطالب</Label>
          <Input
            id="watch-student-search"
            className="mt-2"
            value={studentSearch}
            onChange={(e) => {
              setStudentSearch(e.target.value);
              setPage(0);
            }}
            placeholder="اسم الطالب"
          />
        </div>
      </div>
      {saved.isLoading ? (
        <Loading />
      ) : !teacherId ? (
        <p className="text-sm text-muted-foreground">اختر المعلم</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-4 text-sm">
            <span>
              المعلم: <b>{names.get(teacherId) ?? "—"}</b>
            </span>
            <span>
              النماذج: <b>{items.length}</b>
            </span>
            <span>
              المخالفات: <b>{items.reduce((sum, g) => sum + g.count, 0)}</b>
            </span>
          </div>
          <DataTable
            paginate={false}
            headers={["الطالب", "الفصل", "عدد المخالفات", "آخر رصد", "حفظ النموذج", "النموذج"]}
            rows={items
              .slice(currentPage * RECORD_PAGE_SIZE, (currentPage + 1) * RECORD_PAGE_SIZE)
              .map((g) => [
                <StudentWhatsAppName
                  key="student"
                  studentId={g.studentId}
                  studentName={studentMap.get(g.studentId)?.full_name ?? "طالب غير متاح"}
                  details={`المعلم: ${names.get(g.teacherId) ?? ""}\nعدد المخالفات: ${g.count}\n${records
                    .filter(
                      (r) =>
                        !r.is_cancelled &&
                        r.student_id === g.studentId &&
                        r.reported_by === g.teacherId,
                    )
                    .map((r) => `${formatDate(r.occurred_at)}: ${r.category}`)
                    .join("\n")}`}
                />,
                studentMap.get(g.studentId)?.classes?.name ?? "—",
                g.count,
                formatDate(g.lastDate),
                savedKeys.has(`${g.teacherId}:${g.studentId}`) ? "محفوظ" : "المخالفات مسجلة",
                <Button key="open" size="sm" variant="outline" onClick={() => setSelected(g)}>
                  <FileText className="size-4" />
                  فتح النموذج
                </Button>,
              ])}
          />
          {items.length > RECORD_PAGE_SIZE && (
            <div className="flex items-center justify-center gap-3">
              <Button
                variant="outline"
                size="sm"
                disabled={currentPage === 0}
                onClick={() => setPage(currentPage - 1)}
              >
                السابق
              </Button>
              <span className="text-sm">
                {currentPage + 1} / {Math.ceil(items.length / RECORD_PAGE_SIZE)}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={(currentPage + 1) * RECORD_PAGE_SIZE >= items.length}
                onClick={() => setPage(currentPage + 1)}
              >
                التالي
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
