import type { StandardData, Cycle, Stage } from "@/lib/standard-assessments-data";
export { Pick, Kpi, Panel, Note, TableWrap, tableCls, usePaged } from "@/components/nafes/shared";
export type StandardCtx = {
  data: StandardData;
  cycle: Cycle;
  stage: Stage | null;
  schoolId: string;
  userId: string;
  busy: boolean;
  run: (fn: () => Promise<unknown>, message?: string) => Promise<boolean>;
  refresh: () => Promise<unknown>;
};
export const personName = (ctx: StandardCtx, id: string | null) =>
  ctx.data.staff.find((p) => p.id === id)?.full_name ?? "غير محدد";
export const className = (ctx: StandardCtx, id: string) => {
  const c = ctx.data.classes.find((c) => c.id === id);
  return c ? `${c.gradeName} / ${c.name}` : "—";
};
export const studentName = (ctx: StandardCtx, id: string) =>
  ctx.data.students.find((s) => s.id === id)?.full_name ?? "طالب غير موجود";
export const subjectName = (ctx: StandardCtx, id: string) =>
  ctx.data.subjects.find((s) => s.id === id)?.name ?? "—";
export const canEdit = (ctx: StandardCtx, owner: string) =>
  ctx.data.canWrite && (ctx.data.canManage || owner === ctx.userId);
