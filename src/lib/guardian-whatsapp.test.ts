import { describe, expect, it } from "vitest";
import {
  guardianWhatsAppPhone,
  guardianWhatsAppUrl,
  guardianContactOptions,
} from "./guardian-whatsapp";

describe("guardian WhatsApp contact", () => {
  it("prefers the primary guardian and their WhatsApp number", () => {
    const parent = {
      id: "one",
      full_name: "ولي الأمر",
      phone: "0501234567",
      whatsapp_phone: "0551234567",
    };
    expect(
      guardianContactOptions(
        [
          { is_primary: false, can_receive_messages: true, parents: { ...parent, id: "two" } },
          { is_primary: true, can_receive_messages: true, parents: parent },
        ],
        null,
      )[0],
    ).toEqual({ id: "one", name: "ولي الأمر", phone: "966551234567" });
  });
  it("does not bypass a guardian's contact opt-out using the student phone", () => {
    expect(
      guardianContactOptions(
        [
          {
            is_primary: true,
            can_receive_messages: false,
            parents: {
              id: "one",
              full_name: "ولي الأمر",
              phone: "0501234567",
              whatsapp_phone: null,
            },
          },
        ],
        "0501234567",
      ),
    ).toEqual([]);
  });
  it("uses the stored contact number when there are no guardian links", () => {
    expect(guardianContactOptions([], "0501234567")[0]?.phone).toBe("966501234567");
  });
  it("normalizes stored Saudi numbers including Arabic digits", () => {
    for (const phone of [
      "0501234567",
      "501234567",
      "+966 50 123 4567",
      "00966501234567",
      "٠٥٠١٢٣٤٥٦٧",
    ]) {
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
