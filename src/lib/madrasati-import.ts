export type MadrasatiRow = {
  name: string;
  classroom: string;
  periods: number[];
  excused: boolean;
  sourceRow: number;
};
export function normalizeMadrasati(value: string) {
  return value
    .normalize("NFKC")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/[^\p{L}\p{N}]/gu, "")
    .toLowerCase();
}
export function classKey(value: string) {
  return normalizeMadrasati(
    value
      .replace(/الصف|الابتدائي/g, "")
      .replace(/الأول|الاول/g, "اول")
      .replace(/الثاني/g, "ثاني")
      .replace(/الثالث/g, "ثالث")
      .replace(/الرابع/g, "رابع")
      .replace(/الخامس/g, "خامس")
      .replace(/السادس/g, "سادس"),
  );
}
export function parsePeriods(value: string): number[] {
  const words = ["الأولى", "الثانية", "الثالثة", "الرابعة", "الخامسة", "السادسة", "السابعة"];
  const digits = value.replace(/[٠-٩]/g, (c) => String("٠١٢٣٤٥٦٧٨٩".indexOf(c)));
  return [1, 2, 3, 4, 5, 6, 7].filter(
    (n) =>
      normalizeMadrasati(value).includes(normalizeMadrasati(words[n - 1] ?? "")) ||
      new RegExp(`(^|[^0-9])${n}([^0-9]|$)`).test(digits),
  );
}
export function parseMadrasatiTable(table: unknown[][]): MadrasatiRow[] {
  const headerIndex = table.findIndex((row) =>
    row.some((v) => normalizeMadrasati(String(v ?? "")) === "اسمالطالب"),
  );
  if (headerIndex < 0)
    throw new Error("لم نجد عمود اسم الطالب؛ استخدم تقرير الغياب الأصلي من مدرستي.");
  const header = (table[headerIndex] ?? []).map((v) => normalizeMadrasati(String(v ?? "")));
  const name = header.indexOf("اسمالطالب"),
    classroom = header.indexOf("الفصل"),
    periods = header.indexOf("حصصالغياب"),
    excuse = header.indexOf("العذر");
  if (classroom < 0) throw new Error("لا يحتوي الملف عمود الفصل المطلوب لمطابقة الطلاب.");
  return table.slice(headerIndex + 1).flatMap((row, i) => {
    const student = String(row[name] ?? "").trim(),
      cls = String(row[classroom] ?? "").trim();
    if (!student && !cls) return [];
    if (!student || !cls) throw new Error(`بيانات ناقصة في السطر ${headerIndex + i + 2}.`);
    if (normalizeMadrasati(student) === "اسمالطالب") return [];
    const reason = normalizeMadrasati(String(row[excuse] ?? ""));
    return [
      {
        name: student,
        classroom: cls,
        periods: parsePeriods(String(row[periods] ?? "")),
        excused: reason === "بعذر" || reason === "عذر",
        sourceRow: headerIndex + i + 2,
      },
    ];
  });
}
export type ImportStudent = {
  id: string;
  full_name: string;
  class_id: string | null;
  status: string;
};
export type ImportClass = { id: string; name: string; grades: { name: string } | null };
/** Name parts for similarity: drops «بن», joins «عبد/ابو/ال» with the following part, unifies ة/ه. */
export function nameParts(value: string): string[] {
  const raw = value
    .normalize("NFKC")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((part) => part && part !== "بن" && part !== "ابن");
  const parts: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const part = raw[i] ?? "",
      next = raw[i + 1];
    if ((part === "عبد" || part === "ابو" || part === "ال") && next) {
      parts.push(part + next);
      i++;
    } else parts.push(part);
  }
  return parts;
}
/** Shared name parts when the first name is identical; 0 otherwise. */
export function sharedNameParts(a: string, b: string): number {
  const x = nameParts(a),
    y = new Set(nameParts(b));
  if (!x.length || x[0] !== nameParts(b)[0]) return 0;
  return new Set(x.filter((part) => y.has(part))).size;
}
export const MIN_SHARED_NAME_PARTS = 3;
export type MadrasatiMatchKind = "exact" | "similar" | "manual" | "confirmed" | "";
export type MadrasatiAlias = { source_name: string; source_classroom: string; student_id: string };
function rowClassStudents(row: MadrasatiRow, students: ImportStudent[], classes: ImportClass[]) {
  const full = classes.filter(
    (c) => classKey(`${c.grades?.name ?? ""} - ${c.name}`) === classKey(row.classroom),
  );
  // Many class names already include the grade (e.g. ثالث ب).
  const ids = new Set(
    (full.length ? full : classes.filter((c) => classKey(c.name) === classKey(row.classroom))).map(
      (c) => c.id,
    ),
  );
  return students.filter(
    (s) => s.status === "active" && s.class_id !== null && ids.has(s.class_id),
  );
}
/** Choices for manual linking: the row's class, or every active student when the class is unknown. */
export function madrasatiClassStudents(
  row: MadrasatiRow,
  students: ImportStudent[],
  classes: ImportClass[],
) {
  const pool = rowClassStudents(row, students, classes);
  return pool.length ? pool : students.filter((s) => s.status === "active");
}
/** overrides: row index -> chosen student id, or '' to exclude the row. */
export function matchMadrasati(
  rows: MadrasatiRow[],
  students: ImportStudent[],
  classes: ImportClass[],
  overrides: Record<number, string> = {},
  aliases: MadrasatiAlias[] = [],
) {
  const pools = rows.map((row) => rowClassStudents(row, students, classes));
  const draft = rows.map((row, index) => {
    const chosen = overrides[index];
    if (chosen === "")
      return {
        student: undefined as ImportStudent | undefined,
        issue: "مستبعد يدويًا",
        how: "" as MadrasatiMatchKind,
      };
    if (chosen) {
      const student = students.find((s) => s.id === chosen && s.status === "active");
      return student
        ? { student, issue: "", how: "manual" as MadrasatiMatchKind }
        : { student, issue: "الطالب المختار غير متاح", how: "" as MadrasatiMatchKind };
    }
    const confirmed = aliases.filter(
      (a) =>
        normalizeMadrasati(a.source_name) === normalizeMadrasati(row.name) &&
        classKey(a.source_classroom) === classKey(row.classroom),
    );
    if (confirmed.length) {
      const ids = new Set(confirmed.map((a) => a.student_id));
      const student =
        ids.size === 1
          ? students.find(
              (s) =>
                s.id === confirmed[0]?.student_id && s.status === "active" && s.class_id !== null,
            )
          : undefined;
      return {
        student,
        issue: student ? "" : "الربط المؤكد غير متاح — اختر الطالب",
        how: student ? ("confirmed" as MadrasatiMatchKind) : ("" as MadrasatiMatchKind),
      };
    }
    const exact = (pools[index] ?? []).filter(
      (s) => normalizeMadrasati(s.full_name) === normalizeMadrasati(row.name),
    );
    if (exact.length === 1)
      return { student: exact[0], issue: "", how: "exact" as MadrasatiMatchKind };
    return {
      student: undefined as ImportStudent | undefined,
      issue: exact.length > 1 ? "أكثر من طالب مطابق" : "",
      how: "" as MadrasatiMatchKind,
    };
  });
  const claimed = new Set(draft.flatMap((d) => (d.student ? [d.student.id] : [])));
  draft.forEach((d, index) => {
    if (d.student || d.issue) return;
    const row = rows[index];
    if (!row) return;
    const similar = (pools[index] ?? [])
      .filter((s) => !claimed.has(s.id))
      .map((s) => ({ s, shared: sharedNameParts(row.name, s.full_name) }))
      .filter((v) => v.shared >= MIN_SHARED_NAME_PARTS)
      .sort((a, b) => b.shared - a.shared);
    const best = similar[0];
    if (best && best.shared > (similar[1]?.shared ?? 0)) {
      d.student = best.s;
      d.how = "similar";
    } else
      d.issue =
        similar.length > 1
          ? "أكثر من طالب مشابه — اختر الطالب"
          : "لم يُطابق طالبًا في الفصل — اختر الطالب";
  });
  const seen = new Set<string>();
  return rows.map((row, index) => {
    const d = draft[index] ?? {
      student: undefined,
      issue: "لم يُطابق طالبًا في الفصل — اختر الطالب",
      how: "" as MadrasatiMatchKind,
    };
    let issue = d.issue;
    if (d.student && seen.has(d.student.id)) issue = "مكرر داخل الملف";
    if (d.student) seen.add(d.student.id);
    return {
      ...row,
      student: d.student,
      issue,
      how: d.student && !issue ? d.how : ("" as MadrasatiMatchKind),
      index,
    };
  });
}
export async function readMadrasatiFile(file: File) {
  if (file.size > 15 * 1024 * 1024) throw new Error("الحد الأقصى للملف 15 ميجابايت.");
  if (/\.xlsx?$/i.test(file.name)) {
    const XLSX = await import("xlsx");
    const book = XLSX.read(await file.arrayBuffer(), { type: "array" });
    const rows = book.SheetNames.flatMap((name) => {
      const sheet = book.Sheets[name];
      if (!sheet) return [];
      const table = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "" });
      if (!table.some((row) => row.some((v) => normalizeMadrasati(String(v)) === "اسمالطالب")))
        return [];
      return parseMadrasatiTable(table);
    });
    if (!rows.length) throw new Error("لا توجد سجلات غياب قابلة للقراءة في الملف.");
    if (rows.length > 3000) throw new Error("الحد الأقصى 3000 طالب في الملف.");
    return rows;
  }
  if (!/\.pdf$/i.test(file.name)) throw new Error("اختر ملف Excel أو PDF.");
  const pdfjs = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
  const pdf = await task.promise;
  try {
    if (pdf.numPages > 50) throw new Error("الحد الأقصى 50 صفحة.");
    const tables: unknown[][] = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p),
        content = await page.getTextContent();
      const lines = new Map<number, { text: string; x: number }[]>();
      for (const item of content.items)
        if ("str" in item && item.str.trim()) {
          const y = Math.round((item.transform[5] ?? 0) / 4) * 4;
          const line = lines.get(y) ?? [];
          line.push({ text: item.str, x: item.transform[4] ?? 0 });
          lines.set(y, line);
        }
      const ordered = [...lines.entries()].sort((a, b) => b[0] - a[0]).map(([, line]) => line);
      const header = ordered.find((line) =>
        line.some((c) => normalizeMadrasati(c.text) === "اسمالطالب"),
      );
      if (!header) continue;
      const columns = header
        .filter((c) =>
          ["م", "اسمالطالب", "الفصل", "حصصالغياب", "العذر", "جوالوليالامر"].includes(
            normalizeMadrasati(c.text),
          ),
        )
        .sort((a, b) => b.x - a.x);
      if (!columns.some((c) => normalizeMadrasati(c.text) === "الفصل")) continue;
      tables.push(columns.map((c) => c.text));
      for (const line of ordered.slice(ordered.indexOf(header) + 1)) {
        const cells = columns.map((col) =>
          line
            .filter(
              (item) =>
                columns.reduce(
                  (best, c) => (Math.abs(c.x - item.x) < Math.abs(best.x - item.x) ? c : best),
                  columns[0]!,
                ) === col,
            )
            .sort((a, b) => b.x - a.x)
            .map((c) => c.text)
            .join(" "),
        );
        if (cells.some((c) => /الابتدائي/.test(c))) tables.push(cells);
      }
    }
    if (!tables.length)
      throw new Error(
        "تعذّر قراءة جدول PDF. استخدم Excel؛ ملفات الصور الممسوحة تحتاج نموذجًا منفصلًا.",
      );
    return parseMadrasatiTable(tables);
  } finally {
    await task.destroy();
  }
}

export function buildMadrasatiImport(date: string, rows: ReturnType<typeof matchMadrasati>) {
  return {
    _date: date,
    _mode: "full_day",
    _rows: rows.flatMap((row) =>
      row.student && !row.issue ? [{ student_id: row.student.id, excused: row.excused }] : [],
    ),
  };
}
