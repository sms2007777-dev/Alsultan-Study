/** Roles allowed to contact guardians or staff on WhatsApp; teachers, activity leaders and students cannot. */
export const WHATSAPP_SENDER_ROLES = [
  "main_admin",
  "principal",
  "vice_principal",
  "administrative_staff",
  "counselor",
] as const;

export function canSendWhatsApp(roles: readonly string[] | null | undefined) {
  return (roles ?? []).some((role) => (WHATSAPP_SENDER_ROLES as readonly string[]).includes(role));
}
