import { describe, expect, it } from "vitest";
import { guardianWhatsAppPhone, guardianWhatsAppUrl } from "./guardian-whatsapp";

describe("guardian WhatsApp contact", () => {
  it("normalizes stored Saudi numbers including Arabic digits", () => {
    for (const phone of ["0501234567", "501234567", "+966 50 123 4567", "00966501234567", "٠٥٠١٢٣٤٥٦٧"]) {
      expect(guardianWhatsAppPhone(phone)).toBe("966501234567");
    }
  });
  it("opens the selected guardian with the exact composed Arabic message", () => {
    const message = "السلام عليكم\nولي أمر الطالب أحمد & الأسرة";
    const url = guardianWhatsAppUrl("0501234567", message);
    expect(url).toBe(`https://wa.me/966501234567?text=${encodeURIComponent(message)}`);
    expect(new URL(url ?? "").searchParams.get("text")).toBe(message);
  });
  it("does not construct a contact link without a valid phone number", () => {
    expect(guardianWhatsAppUrl(null, "رسالة")).toBeNull();
    expect(guardianWhatsAppUrl("123", "رسالة")).toBeNull();
  });
});