export type MadrasatiRow = { name: string; classroom: string; periods: number[]; excused: boolean; sourceRow: number };
export function normalizeMadrasati(value: string) {
  return value.normalize('NFKC').replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
}
export function classKey(value: string) {
  return normalizeMadrasati(value.replace(/الصف|الابتدائي/g, '').replace(/الأول|الاول/g, 'اول').replace(/الثاني/g, 'ثاني').replace(/الثالث/g, 'ثالث').replace(/الرابع/g, 'رابع').replace(/الخامس/g, 'خامس').replace(/السادس/g, 'سادس'));
}
export function parsePeriods(value: string): number[] {
  const words = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة'];
  const digits = value.replace(/[٠-٩]/g, c => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
  return [1,2,3,4,5,6,7].filter(n => normalizeMadrasati(value).includes(normalizeMadrasati(words[n-1] ?? '')) || new RegExp(`(^|[^0-9])${n}([^0-9]|$)`).test(digits));
}
export function parseMadrasatiTable(table: unknown[][]): MadrasatiRow[] {
  const headerIndex = table.findIndex(row => row.some(v => normalizeMadrasati(String(v ?? '')) === 'اسمالطالب'));
  if (headerIndex < 0) throw new Error('لم نجد عمود اسم الطالب؛ استخدم تقرير الغياب الأصلي من مدرستي.');
  const header = (table[headerIndex] ?? []).map(v => normalizeMadrasati(String(v ?? '')));
  const name = header.indexOf('اسمالطالب'), classroom = header.indexOf('الفصل'), periods = header.indexOf('حصصالغياب'), excuse = header.indexOf('العذر');
  if (classroom < 0) throw new Error('لا يحتوي الملف عمود الفصل المطلوب لمطابقة الطلاب.');
  return table.slice(headerIndex + 1).flatMap((row, i) => {
    const student = String(row[name] ?? '').trim(), cls = String(row[classroom] ?? '').trim();
    if (!student && !cls) return [];
    if (!student || !cls) throw new Error(`بيانات ناقصة في السطر ${headerIndex + i + 2}.`);
    if (normalizeMadrasati(student) === 'اسمالطالب') return [];
    const reason = normalizeMadrasati(String(row[excuse] ?? ''));
    return [{ name: student, classroom: cls, periods: parsePeriods(String(row[periods] ?? '')), excused: reason === 'بعذر' || reason === 'عذر', sourceRow: headerIndex + i + 2 }];
  });
}
export type ImportStudent = { id: string; full_name: string; class_id: string | null; status: string };
export type ImportClass = { id: string; name: string; grades: { name: string } | null };
export function matchMadrasati(rows: MadrasatiRow[], students: ImportStudent[], classes: ImportClass[]) {
  const seen = new Set<string>();
  return rows.map(row => {
    const candidates = students.filter(s => s.status === 'active' && normalizeMadrasati(s.full_name) === normalizeMadrasati(row.name) && classes.some(c => c.id === s.class_id && classKey(`${c.grades?.name ?? ''} - ${c.name}`) === classKey(row.classroom)));
    // Many class names already include the grade (e.g. ثالث ب).
    const fallback = candidates.length ? candidates : students.filter(s => s.status === 'active' && normalizeMadrasati(s.full_name) === normalizeMadrasati(row.name) && classes.some(c => c.id === s.class_id && classKey(c.name) === classKey(row.classroom)));
    const student = fallback.length === 1 ? fallback[0] : undefined;
    let issue = !student ? (fallback.length > 1 ? 'أكثر من طالب مطابق' : 'لم يُطابق طالبًا في الفصل') : '';
    if (student && seen.has(student.id)) issue = 'مكرر داخل الملف';
    if (student) seen.add(student.id);
    return { ...row, student, issue };
  });
}
export async function readMadrasatiFile(file: File) {
  if (file.size > 15 * 1024 * 1024) throw new Error('الحد الأقصى للملف 15 ميجابايت.');
  if (/\.xlsx?$/i.test(file.name)) {
    const XLSX = await import('xlsx');
    const book = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const rows = book.SheetNames.flatMap(name => {
      const sheet = book.Sheets[name];
      if (!sheet) return [];
      const table = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
      if (!table.some(row => row.some(v => normalizeMadrasati(String(v)) === 'اسمالطالب'))) return [];
      return parseMadrasatiTable(table);
    });
    if (!rows.length) throw new Error('لا توجد سجلات غياب قابلة للقراءة في الملف.');
    if (rows.length > 3000) throw new Error('الحد الأقصى 3000 طالب في الملف.');
    return rows;
  }
  if (!/\.pdf$/i.test(file.name)) throw new Error('اختر ملف Excel أو PDF.');
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
  const pdf = await task.promise;
  try {
    if (pdf.numPages > 50) throw new Error('الحد الأقصى 50 صفحة.');
    const tables: unknown[][] = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p), content = await page.getTextContent();
      const lines = new Map<number, { text: string; x: number }[]>();
      for (const item of content.items) if ('str' in item && item.str.trim()) {
        const y = Math.round((item.transform[5] ?? 0) / 4) * 4;
        const line = lines.get(y) ?? []; line.push({ text: item.str, x: item.transform[4] ?? 0 }); lines.set(y, line);
      }
      const ordered = [...lines.entries()].sort((a,b) => b[0]-a[0]).map(([,line]) => line);
      const header = ordered.find(line => line.some(c => normalizeMadrasati(c.text) === 'اسمالطالب'));
      if (!header) continue;
      const columns = header.filter(c => ['م','اسمالطالب','الفصل','حصصالغياب','العذر','جوالوليالامر'].includes(normalizeMadrasati(c.text))).sort((a,b) => b.x-a.x);
      if (!columns.some(c => normalizeMadrasati(c.text) === 'الفصل')) continue;
      tables.push(columns.map(c => c.text));
      for (const line of ordered.slice(ordered.indexOf(header)+1)) {
        const cells = columns.map(col => line.filter(item => columns.reduce((best, c) => Math.abs(c.x-item.x) < Math.abs(best.x-item.x) ? c : best, columns[0]!) === col).sort((a,b) => b.x-a.x).map(c => c.text).join(' '));
        if (cells.some(c => /الابتدائي/.test(c))) tables.push(cells);
      }
    }
    if (!tables.length) throw new Error('تعذّر قراءة جدول PDF. استخدم Excel؛ ملفات الصور الممسوحة تحتاج نموذجًا منفصلًا.');
    return parseMadrasatiTable(tables);
  } finally { await task.destroy(); }
}

export function buildMadrasatiImport(date: string, rows: ReturnType<typeof matchMadrasati>) {
  return { _date: date, _mode: 'full_day', _rows: rows.flatMap(row => row.student && !row.issue ? [{student_id: row.student.id, excused: row.excused}] : []) };
}
