import { describe, expect, it } from "vitest";
import { canSendWhatsApp } from "./whatsapp-access";

describe("WhatsApp sending access", () => {
  it("allows the general manager, principal, vice principal, administrative staff and counselor", () => {
    for (const role of [
      "main_admin",
      "principal",
      "vice_principal",
      "administrative_staff",
      "counselor",
    ])
      expect(canSendWhatsApp([role])).toBe(true);
  });
  it("blocks teachers, activity leaders, students and users without roles", () => {
    for (const role of ["teacher", "activity_leader", "student"])
      expect(canSendWhatsApp([role])).toBe(false);
    expect(canSendWhatsApp([])).toBe(false);
  });
  it("allows a teacher who also holds an administrative role", () => {
    expect(canSendWhatsApp(["teacher", "administrative_staff"])).toBe(true);
  });
});
