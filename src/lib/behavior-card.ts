import { z } from "zod";
export const cardSnapshotSchema = z.object({
  studentName: z.string(),
  className: z.string(),
  gradeName: z.string(),
  schoolName: z.string(),
  directorate: z.string(),
  yearLabel: z.string(),
  yearStartsOn: z.string(),
  yearEndsOn: z.string(),
  yearCount: z.number(),
  issuedOn: z.string(),
  responsibleName: z.string(),
  responsibleRole: z.string(),
  recommendation: z.string(),
  reviewDate: z.string().nullable(),
  records: z.array(
    z.object({
      id: z.string(),
      date: z.string(),
      category: z.string(),
      description: z.string().nullable(),
      teacher: z.string(),
      degree: z.number().nullable(),
      status: z.string(),
      resolution: z.string().nullable(),
    }),
  ),
});
export type BehaviorCardSnapshot = z.infer<typeof cardSnapshotSchema>;
export function behaviorAlert(count: number) {
  return count >= 5 ? "urgent" : count >= 3 ? "warning" : "normal";
}
export function schoolDay(value: string) {
  return value.length === 10
    ? value
    : new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Riyadh",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date(value));
}
export function currentYearViolations<
  T extends { occurred_at: string; is_cancelled?: boolean | null },
>(
  rows: T[],
  year: { starts_on: string; ends_on: string } | undefined,
  today = schoolDay(new Date().toISOString()),
) {
  if (!year) return [];
  return rows.filter((r) => {
    const day = schoolDay(r.occurred_at);
    return !r.is_cancelled && day >= year.starts_on && day <= year.ends_on && day <= today;
  });
}
export const behaviorRecommendation =
  "نأمل من ولي الأمر مناقشة الطالب بهدوء حول الملاحظات الواردة، ومتابعة تجهيز أدواته وإنجاز واجباته يوميًا، وتعزيز التزامه بأنظمة الفصل، مع التواصل مع المدرسة لمتابعة التحسن خلال الأسبوعين القادمين.";
export function shareIsActive(
  share: { revoked_at: string | null; expires_at: string },
  now = Date.now(),
) {
  return !share.revoked_at && new Date(share.expires_at).getTime() > now;
}
export const behaviorStaffRole = (roles: string[]) =>
  roles.includes("vice_principal")
    ? "وكيل المدرسة"
    : roles.includes("principal")
      ? "مدير المدرسة"
      : roles.includes("counselor")
        ? "الموجّه الطلابي"
        : roles.includes("teacher")
          ? "المعلم"
          : "مسؤول المتابعة";
