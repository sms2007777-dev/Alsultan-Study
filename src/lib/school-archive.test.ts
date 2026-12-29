import { describe, it, expect } from "vitest";
import {
  archivePermissions,
  archiveStudents,
  validateArchiveYear,
  archiveDate,
} from "./school-archive";
describe("school archive rules", () => {
  it("only main admin can delete", () => {
    expect(archivePermissions(["principal"]).remove).toBe(false);
    expect(archivePermissions(["main_admin"]).remove).toBe(true);
  });
  it("teachers and students cannot read historical school-wide data", () => {
    expect(archivePermissions(["teacher"]).read).toBe(false);
    expect(archivePermissions(["student"]).read).toBe(false);
    expect(archivePermissions(["vice_principal"]).read).toBe(true);
  });
  it("preserves archived class membership after promotion", () => {
    const archived = {
      students: [{ id: "s1", status: "active", class_id: "third-a" }],
      classes: [],
      grades: [],
    };
    const live = {
      students: [{ id: "s1", status: "active", class_id: "fourth-a" }],
      classes: [],
      grades: [],
    };
    expect(archiveStudents(archived, ["third-a"]).map((s) => s.id)).toEqual(["s1"]);
    expect(archiveStudents(live, ["third-a"])).toEqual([]);
  });
  it("rejects year end before start", () => {
    expect(() => validateArchiveYear("1448", "2026-09-01", "2026-01-01")).toThrow();
    expect(() => validateArchiveYear("1448", "2026-09-01", "2027-06-01")).not.toThrow();
  });
  it("uses school local date for midnight-sensitive badge timestamps", () => {
    expect(archiveDate("2026-11-05T22:30:00Z")).toBe("2026-11-06");
  });
});
