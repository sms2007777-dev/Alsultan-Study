import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileDown, Printer } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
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
import { Empty } from "@/components/shared-ui";
import { runAction } from "@/lib/action-feedback";
import { downloadOfficialReport, printOfficialReport } from "@/lib/official-pdf";
import { buildOutcomeTracking, type TrackingOverride } from "@/lib/outcome-tracking";
import { getSubjects, getTeacherList } from "@/lib/people-data";
import {
  assertRecordingAllowed,
  resolveTeacherScope,
  scopeAllClassIds,
  scopeClassIds,
  scopeSubjectIds,
} from "@/lib/teacher-assignment";
import {
  isTanafasTargetStudent,
  TANAFAS_SCOPE_LABEL,
  type TanafasData,
} from "@/lib/tanafas-data";

export function OutcomeTrackingTab({
  data,
  userId,
  canManage,
}: {
  data: TanafasData;
  userId: string | undefined;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const teachers = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of data.achievements)
      if (!m.has(a.teacher_id)) m.set(a.teacher_id, a.teacher_name || "معلم");
    if (userId && !m.has(userId)) m.set(userId, "أنا");
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1], "ar"));
  }, [data.achievements, userId]);
  const classes = useMemo(() => {
    const m = new Map<string, { name: string; grade: string; gradeId: string | null }>();
    for (const s of data.students)
      if (s.class_id && isTanafasTargetStudent(s, data.grades) && !m.has(s.class_id))
        m.set(s.class_id, { name: s.class_name, grade: s.grade_name, gradeId: s.grade_id });
    return [...m.entries()].sort((a, b) =>
      `${a[1].grade} ${a[1].name}`.localeCompare(`${b[1].grade} ${b[1].name}`, "ar"),
    );
  }, [data.students, data.grades]);

  const [teacherId, setTeacherId] = useState(userId ?? "");
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const editable = !!teacherId && (teacherId === userId || canManage);

  // التتبع مربوط بإسناد المعلم المختار: مواده وفصوله فيها فقط، حتى عند عرض الإدارة له
  const directory = useQuery({ queryKey: ["teacher-nafes-directory"], queryFn: getTeacherList });
  const catalog = useQuery({ queryKey: ["subjects"], queryFn: getSubjects });
  const scope = useMemo(
    () =>
      resolveTeacherScope(
        directory.data?.assignments ?? [],
        catalog.data ?? [],
        data.subjects.filter((s) => s.is_active),
        teacherId,
      ),
    [directory.data, catalog.data, data.subjects, teacherId],
  );
  const allowedSubjectIds = new Set(scopeSubjectIds(scope));
  const allowedClassIds = new Set(
    subjectId ? scopeClassIds(scope, subjectId) : scopeAllClassIds(scope),
  );
  const scopedClasses = classes.filter(([id]) => allowedClassIds.has(id));

  const overridesQuery = useQuery({
    queryKey: ["tanafas-outcome-tracking", teacherId, classId],
    enabled: !!teacherId && !!classId,
    queryFn: async () => {
      const { data: rows, error } = await supabase
        .from("tanafas_outcome_tracking")
        .select("outcome_id,needs_reinforcement,reinforcement_done")
        .eq("teacher_id", teacherId)
        .eq("class_id", classId);
      if (error) throw error;
      return (rows ?? []) as TrackingOverride[];
    },
  });

  const cls = classes.find(([id]) => id === classId)?.[1];
  const rows = useMemo(() => {
    if (!teacherId || !classId || !subjectId) return [];
    return buildOutcomeTracking({
      outcomes: data.outcomes,
      indicators: data.indicators,
      studentIds: data.students
        .filter((s) => s.class_id === classId && isTanafasTargetStudent(s, data.grades))
        .map((s) => s.id),
      achievements: data.achievements.filter((a) => a.teacher_id === teacherId),
      overrides: overridesQuery.data ?? [],
      gradeId: cls?.gradeId ?? null,
      subjectId,
      grades: data.grades,
    });
  }, [data, teacherId, classId, subjectId, overridesQuery.data, cls?.gradeId]);

  const save = async (outcomeId: string, patch: Partial<TrackingOverride>) => {
    try {
      assertRecordingAllowed({
        isAdmin: canManage && teacherId !== userId,
        scope,
        tanafasSubjectId: subjectId,
        classIds: [classId],
        subjectName: data.subjects.find((s) => s.id === subjectId)?.name,
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "الحفظ خارج إسناد المعلم ممنوع");
      return;
    }
    const current = (overridesQuery.data ?? []).find((o) => o.outcome_id === outcomeId);
    await runAction({ key: `outcome-track-${outcomeId}`, success: "تم الحفظ" }, async () => {
      const { error } = await supabase.from("tanafas_outcome_tracking").upsert(
        {
          teacher_id: teacherId,
          class_id: classId,
          outcome_id: outcomeId,
          updated_by: userId ?? null,
          needs_reinforcement:
            patch.needs_reinforcement !== undefined
              ? patch.needs_reinforcement
              : (current?.needs_reinforcement ?? null),
          reinforcement_done: patch.reinforcement_done ?? current?.reinforcement_done ?? false,
        },
        { onConflict: "teacher_id,class_id,outcome_id" },
      );
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: ["tanafas-outcome-tracking", teacherId, classId] });
    });
  };

  const teacherName = teachers.find(([id]) => id === teacherId)?.[1] ?? "";
  const subjectName = data.subjects.find((s) => s.id === subjectId)?.name ?? "";
  const report = {
    title: "تتبع مؤشرات نواتج التعلم",
    subtitle: `المعلم: ${teacherName} — الفصل: ${cls ? `${cls.grade} ${cls.name}` : ""} — المادة: ${subjectName} — النطاق: ${TANAFAS_SCOPE_LABEL} فقط`,
    headers: ["م", "ناتج التعلم", "التنفيذ", "الحاجة إلى التعزيز", "تكرار التعزيز"],
    rows: rows.map(
      (r, i) =>
        [
          i + 1,
          r.title,
          r.executed ? "منفذ" : "",
          r.needs ? "نعم" : "لا",
          r.needs && r.reinforcementDone ? "منفذ" : "",
        ] as (string | number)[],
    ),
    summary: [
      `عدد النواتج: ${rows.length}`,
      `المنفذ: ${rows.filter((r) => r.executed).length}`,
      `تحتاج تعزيزًا: ${rows.filter((r) => r.needs).length}`,
      `نُفذ تعزيزها: ${rows.filter((r) => r.needs && r.reinforcementDone).length}`,
    ],
    orientation: "portrait" as const,
  };

  return (
    <section className="rounded-xl border bg-card p-4">
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <div>
          <Label>المعلم</Label>
          <Select
            value={teacherId}
            disabled={!canManage}
            onValueChange={(v) => {
              setTeacherId(v);
              setClassId("");
              setSubjectId("");
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="اختر المعلم" />
            </SelectTrigger>
            <SelectContent>
              {teachers.map(([id, n]) => (
                <SelectItem key={id} value={id}>
                  {n}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>الصف والفصل</Label>
          <Select value={classId} onValueChange={setClassId}>
            <SelectTrigger>
              <SelectValue placeholder="اختر الفصل" />
            </SelectTrigger>
            <SelectContent>
              {scopedClasses.map(([id, c]) => (
                <SelectItem key={id} value={id}>
                  {c.grade} {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>المادة</Label>
          <Select
            value={subjectId}
            onValueChange={(v) => {
              setSubjectId(v);
              setClassId("");
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="اختر المادة" />
            </SelectTrigger>
            <SelectContent>
              {data.subjects
                .filter((s) => s.is_active && allowedSubjectIds.has(s.id))
                .map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.icon} {s.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {directory.data && teacherId && !scope.groups.length ? (
        <Empty
          title="لا يوجد إسناد مادة وفصول لهذا المعلم في تنافس"
          subtitle="أسند للمعلم مادته وفصوله من شاشة المعلمين ليظهر تتبع نواتجه."
        />
      ) : !classId || !subjectId ? (
        <Empty
          title="اختر المادة والفصل"
          subtitle="تظهر مواد المعلم المسندة وفصوله فيها فقط، ويظهر جدول التتبع بعد الاختيار."
        />
      ) : !rows.length ? (
        <Empty title="لا توجد نواتج تعلم" subtitle="لا توجد نواتج لهذه المادة في هذا الصف." />
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-2">
            <Button onClick={() => downloadOfficialReport(report)}>
              <FileDown /> PDF
            </Button>
            <Button variant="outline" onClick={() => printOfficialReport(report)}>
              <Printer /> طباعة
            </Button>
            <p className="text-xs text-muted-foreground self-center">
              «منفذ» يظهر تلقائيًا عند رصد جميع مؤشرات الناتج لجميع طلاب الفصل.
            </p>
          </div>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/60">
                <tr>
                  {report.headers.map((h) => (
                    <th key={h} className="p-2 text-start font-bold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.outcomeId} className="border-t align-top">
                    <td className="p-2">{i + 1}</td>
                    <td className="p-2">
                      <p className="font-semibold">{r.title}</p>
                      <p className="text-xs text-muted-foreground">
                        اكتمال رصد المؤشرات {r.recorded} من {r.required} ({r.coverage ?? "—"}%) · الإتقان من إجمالي الطلاب {r.masteryRate ?? "—"}% ({r.mastered} من {r.totalStudents}) · الإتقان من المكتمل قياسه {r.masteryOfMeasuredRate ?? "—"}% ({r.mastered} من {r.mastered + r.support + r.near}) · يحتاج دعمًا (أقل من 3) {r.support} طالبًا · قريب من الإتقان {r.near} طالبًا · لم يكتمل قياسه {r.unmeasured} طالبًا
                      </p>
                    </td>
                    <td className="p-2">
                      {r.executed ? (
                        <Badge>منفذ</Badge>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="p-2">
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={r.needs}
                          disabled={!editable}
                          onCheckedChange={(v) => save(r.outcomeId, { needs_reinforcement: v })}
                        />
                        <span>{r.needs ? "نعم" : "لا"}</span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {r.needsIsManual ? (
                          <>
                            محدد يدويًا ·{" "}
                            <button
                              className="underline"
                              disabled={!editable}
                              onClick={() => save(r.outcomeId, { needs_reinforcement: null })}
                            >
                              الاقتراح التلقائي
                            </button>
                          </>
                        ) : (
                          "اقتراح تلقائي"
                        )}
                      </p>
                    </td>
                    <td className="p-2">
                      {r.needs ? (
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={r.reinforcementDone}
                            disabled={!editable}
                            onCheckedChange={(v) => save(r.outcomeId, { reinforcement_done: v })}
                          />
                          <span>{r.reinforcementDone ? "منفذ" : ""}</span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
