import { describe, expect, it } from "vitest";
import { resolveSchoolLeadership, schoolLeadership } from "./school-leadership";

describe("approved school leadership", () => {
  it("uses the approved principal when report settings are absent", () => {
    expect(resolveSchoolLeadership({ principalName: null }).principalName).toBe(
      "عبدالحكيم الأحمري",
    );
  });
  it("keeps the deputy and platform manager separate from the principal", () => {
    expect(resolveSchoolLeadership({}).vicePrincipalName).toBe("سلطان الخيبري");
    expect(schoolLeadership.platformManagerName).toBe("سلطان الخيبري");
    expect(schoolLeadership.platformManagerName).not.toBe(schoolLeadership.principalName);
  });
  it("respects a saved leadership update", () => {
    expect(
      resolveSchoolLeadership({ principalName: " مدير جديد ", vicePrincipalName: " وكيل جديد " }),
    ).toEqual({ principalName: "مدير جديد", vicePrincipalName: "وكيل جديد" });
  });
});
