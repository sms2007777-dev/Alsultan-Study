import { printFontHead, waitForPrintFonts } from "@/lib/print-font";
import ministryLogoAsset from "@/assets/ministry-of-education-logo-transparent.png.asset.json";
import { DEFAULT_EDUCATION_DIRECTORATE, DEFAULT_SCHOOL_NAME } from "@/lib/letterhead";
import {
  monthlyRegisterExcelRows,
  monthlyRegisterTitle,
  paginateMonthlyRegister,
  type MonthlyRegister,
  type MonthlyRegisterMeta,
} from "@/lib/monthly-absence-register";

const esc = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c,
  );

const statusLabel = (state: "observed" | "unobserved" | "future", compact = false) =>
  state === "observed"
    ? compact
      ? "تم"
      : "مرصود"
    : state === "future"
      ? "قادم"
      : compact
        ? "لم يُرصد"
        : "غير مرصود";

export type MonthlyRegisterExportOptions = { fitOnePage?: boolean };

export function buildMonthlyRegisterHtml(
  report: MonthlyRegister,
  meta: MonthlyRegisterMeta,
  options?: MonthlyRegisterExportOptions,
): string {
  const fitOnePage = options?.fitOnePage ?? true;
  const pages = fitOnePage
    ? report.rows.length && report.days.length
      ? [{ rows: report.rows, days: report.days, dayPart: 1, dayParts: 1 }]
      : []
    : paginateMonthlyRegister(report, 18, 12);
  const title = monthlyRegisterTitle(meta.gradeName, meta.monthLabel);
  const totalPages = pages.length;
  const issueDate =
    meta.issueDate ||
    new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura", {
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(new Date());

  const rowCount = Math.max(1, pages[0]?.rows.length ?? 1);
  const dayCount = Math.max(1, pages[0]?.days.length ?? 1);
  const rowHeightMm = fitOnePage
    ? Math.max(3.6, Math.min(6.2, Number((156 / rowCount).toFixed(2))))
    : 6.1;
  const nameFontPt = fitOnePage ? (rowCount > 32 ? 6.6 : rowCount > 24 ? 7.2 : 7.8) : 8.2;
  const cellFontPt = fitOnePage ? (dayCount > 20 ? 5.8 : dayCount > 15 ? 6.4 : 7.2) : 7.8;
  const headDayPt = fitOnePage ? (dayCount > 20 ? 5.4 : dayCount > 15 ? 6.0 : 6.8) : 7.0;
  const nameColMm = fitOnePage ? (dayCount > 20 ? 45 : 52) : 64;
  const numColMm = fitOnePage ? 6.5 : 9;
  const totColMm = fitOnePage ? 10 : 15;

  const sheetsHtml = pages
    .map((page, index) => {
      const isLast = index === totalPages - 1;
      const partBadge = page.dayParts > 1 ? ` — الجزء ${page.dayPart} من ${page.dayParts}` : "";
      const dayHeads = page.days
        .map(
          (d) =>
            `<th class="day-col"><span class="wd">${esc(d.weekday)}</span><span class="dt">${esc(d.label)}</span></th>`,
        )
        .join("");
      const statusCells = page.days
        .map((d) => `<td class="st st-${d.recording}">${statusLabel(d.recording, fitOnePage)}</td>`)
        .join("");
      const bodyRows = page.rows
        .map((r) => {
          const set = new Set(r.absentDates);
          const cells = page.days
            .map((d) => {
              const absent = set.has(d.date);
              return `<td class="cell${absent ? " absent" : d.recording === "unobserved" ? " unobs" : ""}">${absent ? "غائب" : ""}</td>`;
            })
            .join("");
          return `<tr><td class="num">${r.number}</td><td class="name">${esc(r.name)}</td>${cells}<td class="tot${r.total > 0 ? " has-abs" : ""}">${r.total}</td></tr>`;
        })
        .join("");

      const signatures = isLast
        ? `
      <div class="sigs">
        <div class="sig"><span>إعداد وكيل الشؤون التعليمية</span><strong>${esc(meta.vicePrincipalName || "........................")}</strong><i>التوقيع: ........................</i></div>
        <div class="sig"><span>اعتماد مدير المدرسة</span><strong>${esc(meta.principalName || "........................")}</strong><i>التوقيع: ........................</i></div>
        <div class="sig"><span>التاريخ</span><strong>${esc(issueDate)}</strong><i>الختم الرسمي</i></div>
      </div>`
        : "";

      return `<section class="sheet${fitOnePage ? " compact" : ""}">
      <header class="hdr">
        <div class="official">
          <img src="${esc(ministryLogoAsset.url)}" alt="شعار وزارة التعليم" />
          <span class="divider" aria-hidden="true"></span>
          <div class="lines"><span>المملكة العربية السعودية</span><span>وزارة التعليم</span><span>${esc(DEFAULT_EDUCATION_DIRECTORATE)}</span><strong>${esc(meta.schoolName || DEFAULT_SCHOOL_NAME)}</strong></div>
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
              <th class="tot-col">${fitOnePage ? "الإجمالي" : "إجمالي الغياب"}</th>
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
          <span>يُعتمد السجل من واقع بيانات الحضور والغياب المسجلة في منصة السلطان المدرسية</span>
          <strong>صفحة ${index + 1} من ${totalPages}</strong>
        </div>
      </footer>
    </section>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(title)}</title>
${printFontHead()}
<style>
  @page { size: A4 landscape; margin: 0; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html, body { margin: 0; padding: 0; background: #fff; color: #0f172a; direction: rtl; }
  .sheet {
    width: 297mm; height: 210mm; padding: ${fitOnePage ? "4.5mm 5mm 4mm" : "8mm 9mm 7mm"};
    display: flex; flex-direction: column; justify-content: space-between;
    background: #fff; page-break-after: always; break-after: page; overflow: hidden;
  }
  .sheet:last-child { page-break-after: auto; break-after: auto; }
  .hdr { border-bottom: 1.2px solid #149b97; padding-bottom: ${fitOnePage ? "1.2mm" : "2.5mm"}; margin-bottom: ${fitOnePage ? "1.5mm" : "2.5mm"}; }
  .hdr-top { display: flex; justify-content: space-between; align-items: center; font-size: ${fitOnePage ? "8pt" : "9.5pt"}; color: #334155; }
  .official { display: flex; align-items: center; justify-content: center; gap: 3mm; position: relative; }
  .official img { height: ${fitOnePage ? "11mm" : "14mm"}; max-width: 24mm; object-fit: contain; }
  .official .divider { width: 0.8mm; height: ${fitOnePage ? "13mm" : "16mm"}; background: #149b97; flex: none; }
  .official .lines { display: flex; flex-direction: column; text-align: right; color: #192b3f; font-size: ${fitOnePage ? "7pt" : "8.5pt"}; line-height: 1.45; }
  .official .lines strong { color: #061d32; }
  .official .meta-line { position: absolute; left: 0; top: 0; color: #334155; font-size: ${fitOnePage ? "7.5pt" : "9pt"}; }
  .school { font-weight: 700; color: #1e407c; font-size: ${fitOnePage ? "9pt" : "10.5pt"}; }
  h1 { margin: ${fitOnePage ? "0.5mm 0 0.8mm" : "1.5mm 0 1.5mm"}; font-size: ${fitOnePage ? "10.5pt" : "13pt"}; font-weight: 700; text-align: center; color: #0f172a; }
  .sub { display: flex; justify-content: center; flex-wrap: wrap; gap: ${fitOnePage ? "4.5mm" : "6mm"}; font-size: ${fitOnePage ? "7.5pt" : "9pt"}; color: #334155; }
  .sub b { color: #0f172a; }
  .tbl-wrap { flex: 1 1 auto; min-height: 0; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 8.5pt; }
  th, td { border: 0.6px solid #94a3b8; padding: ${fitOnePage ? "0.35mm 0.4mm" : "1.2mm 1mm"}; text-align: center; vertical-align: middle; line-height: 1.15; }
  thead th { background: #1e407c; color: #ffffff; font-weight: 700; }
  .num-col { width: ${numColMm}mm; font-size: ${fitOnePage ? "6.8pt" : "8.5pt"}; }
  .name-col { width: ${nameColMm}mm; text-align: right; padding-right: ${fitOnePage ? "1.5mm" : "2.5mm"}; font-size: ${fitOnePage ? "7.2pt" : "8.5pt"}; }
  .tot-col { width: ${totColMm}mm; font-size: ${fitOnePage ? "6.2pt" : "8pt"}; }
  .day-col { font-size: ${headDayPt}pt; padding: ${fitOnePage ? "0.6mm 0.2mm" : "1.2mm 0.6mm"}; }
  .day-col .wd { display: block; font-size: ${headDayPt}pt; font-weight: 700; }
  .day-col .dt { display: block; font-size: ${headDayPt + 0.3}pt; direction: ltr; unicode-bidi: embed; margin-top: 0.25mm; }
  .status-row td { font-size: ${fitOnePage ? "5.2pt" : "6.8pt"}; padding: ${fitOnePage ? "0.4mm 0.2mm" : "0.8mm 0.5mm"}; background: #f8fafc; color: #475569; font-weight: 700; }
  .st-lbl { text-align: right; padding-right: ${fitOnePage ? "1.5mm" : "2.5mm"}; color: #334155; }
  .st-observed { background: #ecfdf5 !important; color: #065f46 !important; }
  .st-unobserved { background: #fffbeb !important; color: #92400e !important; }
  .st-future { background: #f1f5f9 !important; color: #64748b !important; }
  tbody tr { height: ${rowHeightMm}mm; break-inside: avoid; page-break-inside: avoid; }
  tbody tr:nth-child(even) td { background: #fcfcfd; }
  td.num { font-weight: 700; color: #334155; font-size: ${nameFontPt}pt; }
  td.name { text-align: right; padding: ${fitOnePage ? "0.3mm 1.5mm" : "1mm 2.5mm"}; font-weight: 700; color: #0f172a; font-size: ${nameFontPt}pt; line-height: 1.15; white-space: normal; word-break: normal; overflow-wrap: normal; }
  td.cell.absent { background: #fee2e2 !important; color: #991b1b; font-weight: 700; font-size: ${cellFontPt}pt; }
  td.cell.unobs { background: #fffdf5 !important; }
  td.tot { font-weight: 700; font-size: ${nameFontPt + 0.3}pt; }
  td.tot.has-abs { background: #fef2f2 !important; color: #991b1b; }
  .ftr { margin-top: ${fitOnePage ? "1.2mm" : "2.5mm"}; }
  .sigs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; margin-bottom: ${fitOnePage ? "1mm" : "2.5mm"}; padding-top: ${fitOnePage ? "1mm" : "2mm"}; border-top: 1px dashed #cbd5e1; }
  .sig { text-align: center; font-size: ${fitOnePage ? "7pt" : "8.5pt"}; }
  .sig span { display: block; font-weight: 700; color: #1e407c; margin-bottom: 0.4mm; }
  .sig strong { display: block; color: #0f172a; margin-bottom: 0.4mm; }
  .sig i { display: block; font-style: normal; color: #64748b; font-size: ${fitOnePage ? "6.5pt" : "7.8pt"}; }
  .pg-line { display: flex; justify-content: space-between; align-items: center; font-size: ${fitOnePage ? "6.6pt" : "7.8pt"}; color: #475569; border-top: 0.6px solid #cbd5e1; padding-top: ${fitOnePage ? "0.8mm" : "1.5mm"}; }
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
  frame.style.cssText =
    "position:fixed;left:-10000px;top:0;width:1123px;height:794px;border:0;pointer-events:none";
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
  await new Promise<void>((r) =>
    win.requestAnimationFrame(() => win.requestAnimationFrame(() => r())),
  );
  return frame;
}

export async function printMonthlyRegister(
  report: MonthlyRegister,
  meta: MonthlyRegisterMeta,
  options?: MonthlyRegisterExportOptions,
): Promise<void> {
  const html = buildMonthlyRegisterHtml(report, meta, options);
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

export async function downloadMonthlyRegisterPdf(
  report: MonthlyRegister,
  meta: MonthlyRegisterMeta,
  options?: MonthlyRegisterExportOptions,
): Promise<void> {
  const html = buildMonthlyRegisterHtml(report, meta, options);
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import("html2canvas-pro"),
    import("jspdf"),
  ]);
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

export async function downloadMonthlyRegisterExcel(
  report: MonthlyRegister,
  meta: MonthlyRegisterMeta,
): Promise<void> {
  const XLSX = await import("xlsx");
  const rows = monthlyRegisterExcelRows(report, meta);
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet["!cols"] = [{ wch: 6 }, { wch: 30 }, ...report.days.map(() => ({ wch: 13 })), { wch: 14 }];
  const book = XLSX.utils.book_new();
  book.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(book, sheet, "سجل الغياب الشهري");
  XLSX.writeFile(
    book,
    `${monthlyRegisterTitle(meta.gradeName, meta.monthLabel)} - ${meta.className}.xlsx`,
  );
}
