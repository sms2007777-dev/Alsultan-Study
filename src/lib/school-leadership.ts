/** Job titles are display data, not authorization roles. */
export const schoolLeadership = {
  principalName: "عبدالحكيم الأحمري",
  vicePrincipalName: "سلطان الخيبري",
  vicePrincipalTitle: "وكيل الشؤون التعليمية",
  platformManagerName: "سلطان الخيبري",
} as const;

export function resolveSchoolLeadership(input: {
  principalName?: string | null;
  vicePrincipalName?: string | null;
}) {
  return {
    principalName: input.principalName?.trim() || schoolLeadership.principalName,
    vicePrincipalName: input.vicePrincipalName?.trim() || schoolLeadership.vicePrincipalName,
  };
}
