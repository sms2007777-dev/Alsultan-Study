import { describe, expect, it } from "vitest";
import {
  buildMadrasatiImport,
  parseMadrasatiTable,
  parsePeriods,
  matchMadrasati,
} from "./madrasati-import";
const header = ["م", "اسم الطالب", "الفصل", "حصص الغياب", "العذر"];
const rows = parseMadrasatiTable([
  header,
  [1, "أحمد محمد", "الصف الأول الابتدائي - الأول ب", "الأولى، الثانية، الرابعة", "بدون عذر"],
]);
describe("غياب مدرستي", () => {
  it("يرسل غياب يوم كامل لكل طالب مهما كانت حصص الملف", () => {
    const matched = matchMadrasati(
      rows,
      [{ id: "1", full_name: "احمد محمد", class_id: "b", status: "active" }],
      [{ id: "b", name: "أول ب", grades: { name: "الصف الأول" } }],
    );
    expect(buildMadrasatiImport("2026-12-20", matched)).toEqual({
      _date: "2026-12-20",
      _mode: "full_day",
      _rows: [{ student_id: "1", excused: false }],
    });
  });
  it("يقرأ حصص الملف للمعاينة", () => {
    expect(rows[0]?.periods).toEqual([1, 2, 4]);
    expect(rows[0]?.excused).toBe(false);
  });
  it("يميز العذر الصريح", () => {
    expect(parseMadrasatiTable([header, [1, "طالب", "فصل", "الثالثة", "بعذر"]])[0]?.excused).toBe(
      true,
    );
  });
  it("يطابق الاسم والصف والفصل معًا", () => {
    const result = matchMadrasati(
      rows,
      [
        { id: "1", full_name: "احمد محمد", class_id: "b", status: "active" },
        { id: "2", full_name: "احمد محمد", class_id: "a", status: "active" },
      ],
      [
        { id: "b", name: "أول ب", grades: { name: "الصف الأول" } },
        { id: "a", name: "أول أ", grades: { name: "الصف الأول" } },
      ],
    );
    expect(result[0]?.student?.id).toBe("1");
  });
  it("لا يخمن الطالب عند تكرار الاسم في الفصل", () => {
    const s = { full_name: "احمد محمد", class_id: "b", status: "active" };
    expect(
      matchMadrasati(
        rows,
        [
          { ...s, id: "1" },
          { ...s, id: "2" },
        ],
        [{ id: "b", name: "أول ب", grades: { name: "الصف الأول" } }],
      )[0]?.issue,
    ).toBe("أكثر من طالب مطابق");
  });
  it("يتجاهل تكرار الطالب داخل الملف", () => {
    const result = matchMadrasati(
      [...rows, ...rows],
      [{ id: "1", full_name: "احمد محمد", class_id: "b", status: "active" }],
      [{ id: "b", name: "أول ب", grades: { name: "الصف الأول" } }],
    );
    expect(result[1]?.issue).toBe("مكرر داخل الملف");
  });
  it("يقرأ الحصص الرقمية دون الخلط مع رقم أكبر", () => {
    expect(parsePeriods("١، ٣، ٧، 12")).toEqual([1, 3, 7]);
  });
  it("يرفض الملفات التي لا تحتوي اسم الطالب والفصل", () => {
    expect(() => parseMadrasatiTable([["اسم", "صف"]])).toThrow();
  });
  const cls = [
    { id: "b", name: "أول ب", grades: { name: "الصف الأول" } },
    { id: "a", name: "أول أ", grades: { name: "الصف الأول" } },
  ];
  const row = (name: string, classroom = "الصف الأول الابتدائي - الأول ب") => ({
    name,
    classroom,
    periods: [],
    excused: false,
    sourceRow: 2,
  });
  const st = (id: string, full_name: string, class_id = "b") => ({
    id,
    full_name,
    class_id,
    status: "active",
  });
  it("يربط الطالب عند تشابه ثلاثة أسماء في فصله", () => {
    const r = matchMadrasati(
      [row("احمد بن مبارك بن محمد الدوسري"), row("محمد بن مبارك بن محمد الدوسري")],
      [st("1", "أحمد مبارك الدوسري"), st("2", "محمد مبارك الدوسري")],
      cls,
    );
    expect(r.map((v) => [v.student?.id, v.how, v.issue])).toEqual([
      ["1", "similar", ""],
      ["2", "similar", ""],
    ]);
  });
  it("لا يربط عند تشابه اسمين فقط أو اختلاف الاسم الأول", () => {
    const r = matchMadrasati(
      [row("سعد علي حسن القحطاني"), row("فهد خالد سالم العتيبي")],
      [st("1", "سعد علي الغامدي"), st("2", "ماجد خالد سالم العتيبي")],
      cls,
    );
    expect(r.map((v) => v.student)).toEqual([undefined, undefined]);
  });
  it("لا يربط بالتشابه طالبًا من فصل آخر", () => {
    expect(
      matchMadrasati(
        [row("عبدالرحمن حسين صالح صغير")],
        [st("1", "عبدالرحمن حسين صالح الدبش", "a")],
        cls,
      )[0]?.student,
    ).toBeUndefined();
  });
  it("يطلب الاختيار عند تساوي التشابه مع أكثر من طالب", () => {
    const r = matchMadrasati(
      [row("محمد احمد علي سالم ناصر")],
      [st("1", "محمد احمد علي"), st("2", "محمد سالم ناصر")],
      cls,
    );
    expect(r[0]?.student).toBeUndefined();
    expect(r[0]?.issue).toContain("أكثر من طالب مشابه");
  });
  it("يفضل المطابقة التامة ولا يعطي طالبها لسطر مشابه", () => {
    const r = matchMadrasati(
      [row("محمد خالد سعيد العمري الأول"), row("محمد خالد سعيد العمري")],
      [st("1", "محمد خالد سعيد العمري")],
      cls,
    );
    expect(r.map((v) => v.student?.id)).toEqual([undefined, "1"]);
  });
  it("يعتمد الاختيار اليدوي والاستبعاد", () => {
    const r = matchMadrasati(
      [row("RAED RASHIDULLAH"), row("احمد بن مبارك بن محمد الدوسري")],
      [st("1", "رائد رشيدالله"), st("2", "أحمد مبارك الدوسري")],
      cls,
      { 0: "1", 1: "" },
    );
    expect(r.map((v) => [v.student?.id, v.how, v.issue])).toEqual([
      ["1", "manual", ""],
      [undefined, "", "مستبعد يدويًا"],
    ]);
    expect(buildMadrasatiImport("2026-12-20", r)._rows).toEqual([
      { student_id: "1", excused: false },
    ]);
  });
  it.each([
    ["RAED RASHIDULLAH FADAL AHMED TAJ MLOUK", "رائد رشيدالله فضل تاج ملوك"],
    ["MOAAZ AEOUB ZAHEAD HOUSEAN LAL MOUHAMMEAD", "معاذ أيوب زاهد حسين"],
    ["MAHER ABU ALQASIM - ABU ALKHAYR", "ماهر أبوالقاسم ابوالخير"],
    ["RAAD ABU ALQASIM - ABU ALKHAYR", "رعد ابو القاسم ابو الخير"],
    ["MUHANNAD AEOUB ZAHEAD HOUSEAN LAL MOUHAMMEAD", "مهند أيوب زاهد حسين"],
    ["MOHAMMAD - - ESMAEL", "محمد محمد _ اسماعيل"],
  ])("يعتمد المقابل العربي المؤكد لـ %s", (source_name, full_name) => {
    const aliases = [
      { source_name, source_classroom: row(source_name).classroom, student_id: "1" },
    ];
    const result = matchMadrasati([row(source_name)], [st("1", full_name)], cls, {}, aliases);
    expect(result[0]?.student?.full_name).toBe(full_name);
    expect(result[0]?.how).toBe("confirmed");
    expect(buildMadrasatiImport("2026-12-20", result)._rows).toEqual([
      { student_id: "1", excused: false },
    ]);
  });
  it("يربط عبدالرحمن صغير بالدبش باستثناء مؤكد فقط دون تغيير الفصل", () => {
    const student = st("1", "عبدالرحمن حسين صالح الدبش", "a");
    const r = row("عبدالرحمن حسين صالح صغير");
    const result = matchMadrasati([r], [student], cls, {}, [
      { source_name: r.name, source_classroom: r.classroom, student_id: "1" },
    ]);
    expect(result[0]?.student).toEqual(student);
    expect(result[0]?.how).toBe("confirmed");
    expect(student.class_id).toBe("a");
  });
  it("لا يستخدم الربط المؤكد لاسم أو فصل آخر ولا لطالب غير نشط", () => {
    const aliases = [
      { source_name: "MOHAMMAD - - ESMAEL", source_classroom: row("").classroom, student_id: "1" },
    ];
    const result = matchMadrasati(
      [
        row("MOHAMMAD OTHER ESMAEL"),
        row("MOHAMMAD - - ESMAEL", "الصف الأول الابتدائي - الأول أ"),
        row("MOHAMMAD - - ESMAEL"),
      ],
      [{ ...st("1", "محمد محمد اسماعيل"), status: "inactive" }],
      cls,
      {},
      aliases,
    );
    expect(result.map((r) => r.student)).toEqual([undefined, undefined, undefined]);
  });
  it("يبقى الاستبعاد اليدوي وحماية المكرر نافذين بعد الربط المؤكد", () => {
    const r = row("MOHAMMAD - - ESMAEL"),
      aliases = [{ source_name: r.name, source_classroom: r.classroom, student_id: "1" }];
    const result = matchMadrasati(
      [r, r, r],
      [st("1", "محمد محمد اسماعيل")],
      cls,
      { 2: "" },
      aliases,
    );
    expect(result.map((v) => v.issue)).toEqual(["", "مكرر داخل الملف", "مستبعد يدويًا"]);
    expect(buildMadrasatiImport("2026-12-20", result)._rows).toHaveLength(1);
  });
});
