import { describe, expect, it } from "vitest";
import {
  studentCasesToWatchValues,
  captureCaseManualEdits,
  caseManualKey,
  type StudentCaseRow,
} from "./behavior-forms";

const row = (
  id: string,
  at: string,
  teacher: string,
  extra: Partial<StudentCaseRow> = {},
): StudentCaseRow => ({
  id,
  category: "التأخر",
  description: "",
  degree: 1,
  occurredAt: at,
  period: null,
  occurrence: null,
  status: "open",
  resolution: null,
  teacherName: teacher,
  subject: "",
  className: "سادس / ب",
  ...extra,
});

describe("student watch form cases", () => {
  it("numbers cases oldest first across teachers and drops duplicate ids", () => {
    const v = studentCasesToWatchValues("أحمد", [
      row("b", "2026-10-02T06:00:00Z", "سعد"),
      row("a", "2026-10-01T06:00:00Z", "مسعود"),
      row("a", "2026-10-01T06:00:00Z", "مسعود"),
    ]);
    expect(v["__cases"]).toBe("2");
    expect(v["__case0"]).toBe("a");
    expect(v["__case1"]).toBe("b");
    expect(v["b0.0"]).toBe("مسعود، سعد");
  });
  it("shows the recorded Riyadh occurrence time and period, not now", () => {
    const v = studentCasesToWatchValues("أحمد", [
      row("a", "2026-10-01T05:40:00Z", "مسعود", { period: 2 }),
    ]);
    expect(v["b1t0_2"]).toBe("الحصة الثانية — 08:40");
  });
  it("keeps manual action edits on the same violation when a newer case is added", () => {
    const first = studentCasesToWatchValues("أحمد", [row("a", "2026-10-01T06:00:00Z", "م")]);
    const saved = captureCaseManualEdits({ ...first, b1t0_5: "تنبيه شفهي" });
    const next = studentCasesToWatchValues(
      "أحمد",
      [row("z", "2026-09-01T06:00:00Z", "م"), row("a", "2026-10-01T06:00:00Z", "م")],
      saved,
    );
    expect(saved[caseManualKey("a", 5)]).toBe("تنبيه شفهي");
    expect(next["b1t1_5"]).toBe("تنبيه شفهي");
  });
});

import { slotForClock, slotForOccurrence, SUMMER_SLOTS, WINTER_START_DATE } from "./behavior-forms";
describe("season selection from the original occurrence", () => {
  it("starts winter on Sunday 28 Jumada I 1448 (8 November 2026)", () => {
    expect(WINTER_START_DATE).toBe("2026-11-08");
    const parts = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
      timeZone: "Asia/Riyadh",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      weekday: "long",
    }).formatToParts(new Date(`${WINTER_START_DATE}T09:00:00Z`));
    for (const [type, value] of [
      ["year", "1448"],
      ["month", "5"],
      ["day", "28"],
      ["weekday", "Sunday"],
    ]) {
      expect(parts.find((p) => p.type === type)?.value).toBe(value);
    }
    expect(slotForOccurrence("2026-11-08T06:40:00Z")).toBe("الفسحة");
  });
  it("uses summer before the confirmed start", () => {
    expect(slotForOccurrence("2026-11-07T06:40:00Z")).toBe("الحصة الرابعة");
  });
  it("uses Riyadh time regardless of timestamp offset", () => {
    expect(slotForOccurrence("2026-11-08T09:40:00+03:00")).toBe("الفسحة");
  });
  it("fills a missing period in the actual student form without changing the record", () => {
    const r = row("a", "2026-11-08T06:40:00Z", "مسعود");
    expect(studentCasesToWatchValues("أحمد", [r])["b1t0_2"]).toBe("الفسحة — 09:40");
    expect(r.period).toBeNull();
    expect(r.occurredAt).toBe("2026-11-08T06:40:00Z");
  });
  it("keeps only the clock outside school hours and tolerates invalid dates", () => {
    expect(
      studentCasesToWatchValues("أحمد", [row("a", "2026-11-08T15:00:00Z", "م")])["b1t0_2"],
    ).toBe("18:00");
    expect(slotForOccurrence("invalid")).toBe("");
  });
});
describe("summer timetable", () => {
  it.each([
    ["06:45", "07:00", "الطابور"],
    ["07:00", "07:45", "الحصة الأولى"],
    ["07:45", "08:30", "الحصة الثانية"],
    ["08:30", "09:15", "الحصة الثالثة"],
    ["09:15", "09:35", "الفسحة"],
    ["09:35", "10:20", "الحصة الرابعة"],
    ["10:20", "11:05", "الحصة الخامسة"],
    ["11:05", "11:50", "الحصة السادسة"],
    ["11:50", "12:35", "الحصة السابعة"],
  ])("uses official interval %s–%s", (from, to, label) => {
    const minutes = (clock: string) => {
      const [h = 0, m = 0] = clock.split(":").map(Number);
      return h * 60 + m;
    };
    expect(SUMMER_SLOTS.find((slot) => slot.label === label)).toEqual({
      label,
      from: minutes(from),
      to: minutes(to),
    });
    expect(slotForClock(from, SUMMER_SLOTS)).toBe(label);
    expect(slotForClock(to, SUMMER_SLOTS)).not.toBe(label);
  });
  it("does not infer a period outside summer hours", () => {
    expect(slotForClock("06:44", SUMMER_SLOTS)).toBe("");
    expect(slotForClock("12:35", SUMMER_SLOTS)).toBe("");
  });
});
describe("winter timetable", () => {
  it("maps clock times to official winter slots", () => {
    expect(slotForClock("07:20")).toBe("الحصة الأولى");
    expect(slotForClock("09:40")).toBe("الفسحة");
    expect(slotForClock("12:10")).toBe("الصلاة");
    expect(slotForClock("12:54")).toBe("الحصة السابعة");
    expect(slotForClock("13:30")).toBe("");
  });
});
