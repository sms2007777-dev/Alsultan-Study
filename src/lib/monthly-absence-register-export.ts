import { printFontHead, waitForPrintFonts } from "@/lib/print-font";
import { monthlyRegisterExcelRows, monthlyRegisterTitle, paginateMonthlyRegister, type MonthlyRegister, type MonthlyRegisterMeta } from "@/lib/monthly-absence-register";

const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] ?? c));

const statusLabel = (state: "observed" | "unobserved" | "future") =>
  state === "observed" ? "مرصود" : state === "future" ? "قادم" : "غير مرصود";

export function buildMonthlyRegisterHtml(report: MonthlyRegister, meta: MonthlyRegisterMeta): string {
  const pages = paginateMonthlyRegister(report, 18, 12);
  const title = monthlyRegisterTitle(meta.gradeName, meta.monthLabel);
  const totalPages = pages.length;
  const issueDate = meta.issueDate || new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura", { year: "numeric", month: "long", day: "numeric" }).format(new Date());

  const sheetsHtml = pages.map((page, index) => {
    const isLast = index === totalPages - 1;
    const partBadge = page.dayParts > 1 ? ` — الجزء ${page.dayPart} من ${page.dayParts}` : "";
    const dayHeads = page.days.map(d => `<th class="day-col"><span class="wd">${esc(d.weekday)}</span><span class="dt">${esc(d.label)}</span></th>`).join("");
    const statusCells = page.days.map(d => `<td class="st st-${d.recording}">${statusLabel(d.recording)}</td>`).join("");
    const bodyRows = page.rows.map(r => {
      const set = new Set(r.absentDates);
      const cells = page.days.map(d => {
        const absent = set.has(d.date);
        return `<td class="cell${absent ? " absent" : d.recording === "unobserved" ? " unobs" : ""}">${absent ? "غائب" : ""}</td>`;
      }).join("");
      return `<tr><td class="num">${r.number}</td><td class="name">${esc(r.name)}</td>${cells}<td class="tot${r.total > 0 ? " has-abs" : ""}">${r.total}</td></tr>`;
    }).join("");

    const signatures = isLast ? `
      <div class="sigs">
        <div class="sig"><span>إعداد وكيل الشؤون المدرسية</span><strong>${esc(meta.vicePrincipalName || "........................")}</strong><i>التوقيع: ........................</i></div>
        <div class="sig"><span>اعتماد مدير المدرسة</span><strong>${esc(meta.principalName || "........................")}</strong><i>التوقيع: ........................</i></div>
        <div class="sig"><span>التاريخ</span><strong>${esc(issueDate)}</strong><i>الختم الرسمي</i></div>
      </div>` : "";

    return `<section class="sheet">
      <header class="hdr">
        <div class="hdr-top">
          <div class="school">${esc(meta.schoolName || "المدرسة")}</div>
          <div class="meta-line">${esc(meta.yearLabel)} · ${esc(meta.termLabel)}</div>
        </div>
        <h1>${esc(title)}${esc(partBadge)}</h1>
        <div class="sub">
          <span>الصف: <b>${esc(meta.gradeName)}</b></span>
          <span>الفصل والشعبة: <b>${esc(meta.className)}</b></span>
          <span>الشهر: <b>${esc(meta.monthLabel)}</b></span>
          <span>عدد الطلاب: <b>${report.rows.length}</b></span>
        </div>
      </header>
      <div class="tbl-wrap">
        <table>
          <thead>
            <tr>
              <th class="num-col">م</th>
              <th class="name-col">اسم الطالب</th>
              ${dayHeads}
              <th class="tot-col">إجمالي الغياب</th>
            </tr>
            <tr class="status-row">
              <td class="st-lbl" colspan="2">حالة رصد اليوم</td>
              ${statusCells}
              <td class="st">—</td>
            </tr>
          </thead>
          <tbody>${bodyRows}</tbody>
        </table>
      </div>
      <footer class="ftr">
        ${signatures}
        <div class="pg-line">
          <span>يُعتمد السجل من واقع بيانات الحضور والغياب المسجلة في منصة السلطان الذكية</span>
          <strong>صفحة ${index + 1} من ${totalPages}</strong>
        </div>
      </footer>
    </section>`;
  }).join("");

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(title)}</title>
${printFontHead()}
<style>
  @page { size: A4 landscape; margin: 0; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html, body { margin: 0; padding: 0; background: #fff; color: #0f172a; direction: rtl; }
  .sheet {
    width: 297mm; height: 210mm; padding: 8mm 9mm 7mm;
    display: flex; flex-direction: column; justify-content: space-between;
    background: #fff; page-break-after: always; break-after: page; overflow: hidden;
  }
  .sheet:last-child { page-break-after: auto; break-after: auto; }
  .hdr { border-bottom: 1.5px solid #0d4b5a; padding-bottom: 2.5mm; margin-bottom: 2.5mm; }
  .hdr-top { display: flex; justify-content: space-between; align-items: center; font-size: 9.5pt; color: #334155; }
  .school { font-weight: 700; color: #0d4b5a; font-size: 10.5pt; }
  h1 { margin: 1.5mm 0 1.5mm; font-size: 13pt; font-weight: 700; text-align: center; color: #0f172a; }
  .sub { display: flex; justify-content: center; flex-wrap: wrap; gap: 6mm; font-size: 9pt; color: #334155; }
  .sub b { color: #0f172a; }
  .tbl-wrap { flex: 1 1 auto; min-height: 0; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 8.5pt; }
  th, td { border: 0.7px solid #94a3b8; padding: 1.2mm 1mm; text-align: center; vertical-align: middle; line-height: 1.25; }
  thead th { background: #0d4b5a; color: #ffffff; font-weight: 700; }
  .num-col { width: 9mm; }
  .name-col { width: 64mm; text-align: right; padding-right: 2.5mm; }
  .tot-col { width: 15mm; }
  .day-col { font-size: 7.5pt; }
  .day-col .wd { display: block; font-size: 7pt; font-weight: 700; }
  .day-col .dt { display: block; font-size: 7.5pt; direction: ltr; unicode-bidi: embed; margin-top: 0.4mm; }
  .status-row td { font-size: 6.8pt; padding: 0.8mm 0.5mm; background: #f8fafc; color: #475569; font-weight: 700; }
  .st-lbl { text-align: right; padding-right: 2.5mm; color: #334155; }
  .st-observed { background: #ecfdf5 !important; color: #065f46 !important; }
  .st-unobserved { background: #fffbeb !important; color: #92400e !important; }
  .st-future { background: #f1f5f9 !important; color: #64748b !important; }
  tbody tr { min-height: 6.1mm; break-inside: avoid; page-break-inside: avoid; }
  tbody tr:nth-child(even) td { background: #fcfcfd; }
  td.num { font-weight: 700; color: #334155; }
  td.name { text-align: right; padding: 1mm 2.5mm; font-weight: 700; color: #0f172a; font-size: 8.2pt; line-height: 1.25; white-space: normal; word-break: normal; overflow-wrap: normal; }
  td.cell.absent { background: #fee2e2 !important; color: #991b1b; font-weight: 700; font-size: 7.8pt; }
  td.cell.unobs { background: #fffdf5 !important; }
  td.tot { font-weight: 700; font-size: 8.8pt; }
  td.tot.has-abs { background: #fef2f2 !important; color: #991b1b; }
  .ftr { margin-top: 2.5mm; }
  .sigs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5mm; margin-bottom: 2.5mm; padding-top: 2mm; border-top: 1px dashed #cbd5e1; }
  .sig { text-align: center; font-size: 8.5pt; }
  .sig span { display: block; font-weight: 700; color: #0d4b5a; margin-bottom: 1mm; }
  .sig strong { display: block; color: #0f172a; margin-bottom: 1mm; }
  .sig i { display: block; font-style: normal; color: #64748b; font-size: 7.8pt; }
  .pg-line { display: flex; justify-content: space-between; align-items: center; font-size: 7.8pt; color: #475569; border-top: 0.7px solid #cbd5e1; padding-top: 1.5mm; }
  .pg-line strong { color: #0f172a; }
  @media screen {
    body { background: #e2e8f0; padding: 12px; display: flex; flex-direction: column; align-items: center; gap: 14px; }
    .sheet { box-shadow: 0 4px 18px rgba(15, 23, 42, 0.14); }
  }
</style></head><body>${sheetsHtml}</body></html>`;
}

async function mountRegisterFrame(html: string): Promise<HTMLIFrameElement> {
  const frame = document.createElement("iframe");
  frame.title = "سجل الغياب الشهري للطلاب";
  frame.style.cssText = "position:fixed;left:-10000px;top:0;width:1123px;height:794px;border:0;pointer-events:none";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!doc || !win) {
    frame.remove();
    throw new Error("تعذر تجهيز صفحة الطباعة");
  }
  doc.open();
  doc.write(html.replace("<head>", `<head><base href="${window.location.origin}/">`));
  doc.close();
  await waitForPrintFonts(doc);
  await new Promise<void>((r) => win.requestAnimationFrame(() => win.requestAnimationFrame(() => r())));
  return frame;
}

export async function printMonthlyRegister(report: MonthlyRegister, meta: MonthlyRegisterMeta): Promise<void> {
  const html = buildMonthlyRegisterHtml(report, meta);
  const frame = await mountRegisterFrame(html);
  const win = frame.contentWindow;
  if (!win) {
    frame.remove();
    return;
  }
  const cleanup = () => {
    win.removeEventListener("afterprint", cleanup);
    window.setTimeout(() => frame.remove(), 300);
  };
  win.addEventListener("afterprint", cleanup);
  win.focus();
  win.print();
  window.setTimeout(() => frame.remove(), 60_000);
}

export async function downloadMonthlyRegisterPdf(report: MonthlyRegister, meta: MonthlyRegisterMeta): Promise<void> {
  const html = buildMonthlyRegisterHtml(report, meta);
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas-pro"), import("jspdf")]);
  const frame = await mountRegisterFrame(html);
  try {
    const doc = frame.contentDocument;
    if (!doc) throw new Error("تعذر تجهيز ملف PDF");
    const sheets = Array.from(doc.querySelectorAll(".sheet")) as HTMLElement[];
    if (!sheets.length) throw new Error("لا توجد صفحات صالحة للتصدير");
    const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    for (let i = 0; i < sheets.length; i += 1) {
      const sheet = sheets[i];
      if (!sheet) continue;
      const canvas = await html2canvas(sheet, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: "#ffffff",
        windowWidth: 1123,
        windowHeight: 794,
      });
      if (i > 0) pdf.addPage("a4", "landscape");
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, 297, 210);
    }
    const filename = `${monthlyRegisterTitle(meta.gradeName, meta.monthLabel)} - ${meta.className}.pdf`;
    pdf.save(filename);
  } finally {
    frame.remove();
  }
}

export async function downloadMonthlyRegisterExcel(report: MonthlyRegister, meta: MonthlyRegisterMeta): Promise<void> {
  const XLSX = await import("xlsx");
  const rows = monthlyRegisterExcelRows(report, meta);
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet["!cols"] = [{ wch: 6 }, { wch: 30 }, ...report.days.map(() => ({ wch: 13 })), { wch: 14 }];
  const book = XLSX.utils.book_new();
  book.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(book, sheet, "سجل الغياب الشهري");
  XLSX.writeFile(book, `${monthlyRegisterTitle(meta.gradeName, meta.monthLabel)} - ${meta.className}.xlsx`);
}