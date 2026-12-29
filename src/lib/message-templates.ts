/** Ready-made guardian message templates: pure placeholder filling and manager rule, shared by UI and tests. */
export type GuardianTemplate = {
  id: string;
  title: string;
  category: string;
  body: string;
  sort_order: number;
  is_active: boolean;
};
export type TemplateContext = {
  studentName: string;
  gradeName: string;
  className: string;
  schoolName: string;
};

export const TEMPLATE_VARIABLES = ["{الطالب}", "{الصف}", "{الفصل}", "{المدرسة}"] as const;
export const TEMPLATE_BODY_MAX = 650;

/** Only the general manager, principal and vice principal add, edit, pause or delete templates. */
export const TEMPLATE_MANAGER_ROLES = ["main_admin", "principal", "vice_principal"] as const;
export function canManageMessageTemplates(roles: readonly string[] | null | undefined) {
  return (roles ?? []).some((role) => (TEMPLATE_MANAGER_ROLES as readonly string[]).includes(role));
}

/** Replaces the four variables only; anything else in the text stays exactly as written. */
export function fillMessageTemplate(body: string, ctx: TemplateContext) {
  return body
    .replaceAll("{الطالب}", ctx.studentName.trim())
    .replaceAll("{الصف}", ctx.gradeName.trim())
    .replaceAll("{الفصل}", ctx.className.trim())
    .replaceAll("{المدرسة}", ctx.schoolName.trim());
}

/** Active templates in saved order for the sender's list. */
export function activeTemplates(list: readonly GuardianTemplate[]) {
  return list
    .filter((t) => t.is_active)
    .sort((a, b) => a.sort_order - b.sort_order || a.title.localeCompare(b.title, "ar"));
}

/** Class broadcast: the next student who has a valid number and whose message was not opened yet. */
export function nextUnsentRecipient<T extends { studentId: string; phone: string }>(
  recipients: readonly T[],
  opened: ReadonlySet<string>,
) {
  return recipients.find((r) => r.phone && !opened.has(r.studentId)) ?? null;
}
