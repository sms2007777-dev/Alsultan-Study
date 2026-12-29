/** Saudi local mobile numbers and international numbers accepted by click-to-chat. */
export function guardianWhatsAppPhone(raw: string | null | undefined): string {
  const digits = (raw ?? "")
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 1776))
    .replace(/\D/g, "");
  const international = digits.startsWith("00") ? digits.slice(2) : digits;
  const phone = /^05\d{8}$/.test(international)
    ? `966${international.slice(1)}`
    : /^5\d{8}$/.test(international)
      ? `966${international}`
      : international;
  return /^[1-9]\d{7,14}$/.test(phone) ? phone : "";
}

export function guardianWhatsAppUrl(
  raw: string | null | undefined,
  message: string,
): string | null {
  const phone = guardianWhatsAppPhone(raw);
  return phone ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}` : null;
}

type GuardianLink = {
  is_primary: boolean | null;
  can_receive_messages: boolean | null;
  parents: {
    id: string;
    full_name: string;
    phone: string | null;
    whatsapp_phone: string | null;
  } | null;
};
export function guardianContactOptions(links: GuardianLink[], fallback: string | null | undefined) {
  const contacts = [...links]
    .sort((a, b) => Number(b.is_primary) - Number(a.is_primary))
    .flatMap((link) => {
      if (link.can_receive_messages === false || !link.parents) return [];
      const parent = link.parents;
      const phone =
        guardianWhatsAppPhone(parent.whatsapp_phone) || guardianWhatsAppPhone(parent.phone);
      return phone ? [{ id: parent.id, name: parent.full_name, phone }] : [];
    });
  const phone = guardianWhatsAppPhone(fallback);
  return contacts.length || links.length || !phone
    ? contacts
    : [{ id: "student-contact", name: "ولي الأمر", phone }];
}
