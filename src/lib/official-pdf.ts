import type { jsPDF } from "jspdf";
import { loadLetterheadForReports } from "@/lib/letterhead";
import { getPdfPrintFontSources } from "@/lib/print-font";
import { wrapPrintWords } from "@/lib/print-text";
import type { CellHookData } from "jspdf-autotable";

export type OfficialReportOptions = {
  title: string;
  schoolName?: string | null;
  academicYear?: string | null;
  stage?: string | null;
  subtitle?: string | null;
  headers: string[];
  rows: (string | number)[][];
  summary?: string[];
  orientation?: "portrait" | "landscape";
  introduction?: string;
  signatures?: { role: string; name: string }[];
  columnWidths?: number[];
  compact?: boolean;
  highlightedRowIndices?: number[];
  /** شريط حالة مكدس في الصفحة الأولى فوق الجدول: ملخص بصري قبل التفاصيل */
  kpiChart?: {
    title: string;
    percentLabel: string;
    segments: { label: string; value: number; color: [number, number, number] }[];
  };
};

const fontCache = new Map<string, Promise<string>>();

function fontBytes(url: string) {
  const cached = fontCache.get(url);
  if (cached) return cached;
  const pending = (async () => {
    const response = await fetch(url);
    if (!response.ok) throw new Error("تعذر تحميل خط الطباعة؛ حاول مرة أخرى");
    const bytes = new Uint8Array(await response.arrayBuffer());
    let binary = "";
    bytes.forEach((b) => {
      binary += String.fromCharCode(b);
    });
    return btoa(binary);
  })();
  fontCache.set(url, pending);
  pending.catch(() => fontCache.delete(url));
  return pending;
}

export async function loadArabicFont(doc: jsPDF) {
  const source = await getPdfPrintFontSources();
  const [regular, bold] = await Promise.all([fontBytes(source.regular), fontBytes(source.bold)]);
  // Preserve the shared PDF alias used by all tables; its actual bytes follow the selected font.
  doc.addFileToVFS("ArabicPdf-Regular.ttf", regular);
  doc.addFileToVFS("ArabicPdf-Bold.ttf", bold);
  doc.addFont("ArabicPdf-Regular.ttf", "Tajawal", "normal");
  doc.addFont("ArabicPdf-Bold.ttf", "Tajawal", "bold");
  doc.setFont("Tajawal");
  // jsPDF's default splitter breaks long words into individual letter fragments.
  doc.splitTextToSize = (text, maxWidth, options = {}) => {
    const size = typeof options.fontSize === "number" ? options.fontSize : doc.getFontSize();
    return wrapPrintWords(
      text,
      maxWidth,
      (line) => (doc.getTextWidth(doc.processArabic(line)) * size) / doc.getFontSize(),
    );
  };
}

/** Fit complete wrapped lines inside narrow cells without clipping or splitting a word. */
export function fitPdfCellText(data: CellHookData) {
  const { doc, cell } = data;
  const available = cell.width - cell.padding("horizontal");
  if (available <= 0) return;
  const widest = Math.max(0, ...cell.text.map((line) => doc.getTextWidth(doc.processArabic(line))));
  if (widest > available) {
    const size = (cell.styles.fontSize * available) / widest;
    cell.styles.fontSize = size;
    doc.setFontSize(size);
  }
}

export async function buildOfficialReport(options: OfficialReportOptions) {
  const { jsPDF: JsPdf } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;
  const letterhead = await loadLetterheadForReports();
  const orientation =
    options.orientation ?? (options.headers.length > 6 ? "landscape" : "portrait");
  const doc = new JsPdf({ orientation, unit: "mm", format: "a4" });
  await loadArabicFont(doc);
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const right = width - 12;
  const left = 12;
  const today = new Intl.DateTimeFormat("ar-SA", { dateStyle: "long" }).format(new Date());
  const schoolName = letterhead.schoolName || options.schoolName || "";
  const academicYear = letterhead.academicYear || options.academicYear || "";
  const logo = letterhead.logoData;
  const logoHeight = logo ? 18 : 0;
  const baseY = 8;
  const hasSubtitle = Boolean(options.subtitle || options.stage);
  const headerBottom = 39;
  doc.setFontSize(10);
  const introductionLines = options.introduction
    ? (doc.splitTextToSize(options.introduction, width - 24) as string[])
    : [];
  const introductionTop = headerBottom + (hasSubtitle ? 24 : 16);
  const pageTop = headerBottom + (hasSubtitle ? 14 : 8) + 4;
  const chartHeight = options.kpiChart ? 20 : 0;
  const tableTop =
    headerBottom +
    (hasSubtitle ? 14 : 8) +
    (introductionLines.length ? introductionLines.length * 5.5 + 12 : 0) +
    chartHeight;

  const drawHeader = () => {
    doc.setFont("Tajawal");
    doc.setTextColor(20, 20, 20);
    // Approved Ministry identity: official logo, teal divider, and four Arabic identity lines.
    const groupWidth = 142;
    const groupLeft = (width - groupWidth) / 2;
    const logoWidth = logo ? Math.min(logoHeight * (logo.ratio || 1), 30) : 0;
    const logoX = groupLeft + groupWidth - logoWidth;
    if (logo) {
      try {
        doc.addImage(logo.data, logo.format, logoX, baseY + 1, logoWidth, logoHeight);
      } catch {
        /* ignore logo errors */
      }
    }
    const dividerX = groupLeft + groupWidth - 35;
    doc.setDrawColor(20, 155, 151);
    doc.setLineWidth(0.8);
    doc.line(dividerX, baseY + 1, dividerX, baseY + 23);
    doc.setTextColor(25, 43, 63);
    doc.setFontSize(9);
    const identityRight = dividerX - 4;
    doc.text("المملكة العربية السعودية", identityRight, baseY + 5, { align: "right" });
    doc.text("وزارة التعليم", identityRight, baseY + 10, { align: "right" });
    doc.text(
      letterhead.educationDirectorate || "الإدارة العامة للتعليم بالمنطقة الشرقية",
      identityRight,
      baseY + 15,
      { align: "right" },
    );
    doc.setFont("Tajawal", "bold");
    doc.text(schoolName || "اسم المدرسة", identityRight, baseY + 20, { align: "right" });
    doc.setFont("Tajawal", "normal");
    if (letterhead.department || academicYear) {
      doc.setFontSize(8);
      doc.text(
        [letterhead.department, academicYear ? `العام الدراسي: ${academicYear}` : ""]
          .filter(Boolean)
          .join(" — "),
        width / 2,
        baseY + 28,
        { align: "center" },
      );
    }
    doc.setDrawColor(190, 202, 214);
    doc.setLineWidth(0.35);
    doc.line(left, headerBottom, right, headerBottom);
    doc.setFont("Tajawal", "bold");
    doc.setFontSize(14);
    doc.text(options.title, width / 2, headerBottom + 7, { align: "center" });
    doc.setFontSize(9);
    doc.text(`التاريخ: ${today}`, left, headerBottom + 7, { align: "left" });
    if (hasSubtitle) {
      doc.setFont("Tajawal", "normal");
      doc.setFontSize(10.5);
      doc.text(
        [options.stage, options.subtitle].filter(Boolean).join(" — "),
        width / 2,
        headerBottom + 13,
        { align: "center" },
      );
    }
    if (introductionLines.length && doc.getCurrentPageInfo().pageNumber === 1) {
      doc.setFont("Tajawal", "normal");
      doc.setFontSize(10);
      doc.setLineHeightFactor(1.55);
      doc.text(introductionLines, right, introductionTop, { align: "right" });
      doc.setLineHeightFactor(1.15);
    }
    if (options.kpiChart && doc.getCurrentPageInfo().pageNumber === 1) {
      const chart = options.kpiChart;
      const total = chart.segments.reduce((sum, seg) => sum + seg.value, 0);
      const chartTop = tableTop - chartHeight + 2;
      doc.setFontSize(10);
      doc.setFont("Tajawal", "bold");
      doc.text(`${chart.title} — ${chart.percentLabel}`, right, chartTop, { align: "right" });
      doc.setFont("Tajawal", "normal");
      // شريط مكدس يبدأ من اليمين: مكتمل ثم ناقص ثم لم ينفذ
      const barRight = right;
      const barWidth = width - 24;
      let x = barRight;
      if (total > 0) {
        for (const seg of chart.segments) {
          if (!seg.value) continue;
          const w = (seg.value / total) * barWidth;
          doc.setFillColor(seg.color[0], seg.color[1], seg.color[2]);
          doc.rect(x - w, chartTop + 3, w, 6, "F");
          x -= w;
        }
      }
      doc.setFontSize(9);
      const legend = chart.segments
        .map((seg) => `${seg.label}: ${seg.value} من ${total}`)
        .join("   ·   ");
      doc.text(legend, right, chartTop + 15, { align: "right" });
    }
  };

  const tableHeaders = [...options.headers].reverse();
  const tableRows = (options.rows.length ? options.rows : [options.headers.map(() => "—")]).map(
    (row) => [...row].reverse(),
  );
  const columnCount = Math.max(tableHeaders.length, 1);
  const tableFontSize = columnCount > 11 ? 6 : columnCount > 8 ? 7 : columnCount > 5 ? 8 : 9;
  const columnStyles = options.columnWidths
    ? Object.fromEntries(
        [...options.columnWidths].reverse().map((cellWidth, index) => [index, { cellWidth }]),
      )
    : {};

  autoTable(doc, {
    head: [tableHeaders],
    body: tableRows,
    startY: tableTop,
    margin: { top: pageTop, right: 10, left: 10, bottom: 18 },
    tableWidth: "auto",
    columnStyles,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    pageBreak: "auto",
    styles: {
      font: "Tajawal",
      fontSize: options.compact ? 7.5 : tableFontSize,
      halign: "right",
      cellPadding: options.compact ? { top: 1.1, right: 1.6, bottom: 1.1, left: 1.6 } : columnCount > 9 ? 1.25 : 2,
      overflow: "linebreak",
      valign: "middle",
      lineColor: [210, 218, 228],
      lineWidth: 0.15,
      minCellHeight: options.compact ? 5.5 : 7,
    },
    headStyles: {
      font: "Tajawal",
      fontStyle: "bold",
      fillColor: [30, 64, 124],
      textColor: 255,
      halign: "center",
      valign: "middle",
    },
    alternateRowStyles: { fillColor: [244, 247, 252] },
    bodyStyles: { textColor: [28, 36, 48] },
    didParseCell: (data) => {
      if (data.section === "body" && options.highlightedRowIndices?.includes(data.row.index))
        data.cell.styles.fillColor = [210, 218, 228];
    },
    willDrawCell: fitPdfCellText,
    didDrawPage: () => {
      drawHeader();
    },
  });

  let cursor =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? tableTop;
  (options.summary ?? []).forEach((line) => {
    cursor += 7;
    if (cursor > height - 20) {
      doc.addPage();
      drawHeader();
      cursor = introductionLines.length ? pageTop : tableTop;
    }
    doc.setFontSize(9.5);
    doc.setLineHeightFactor(1.55);
    const wrapped = doc.splitTextToSize(line, width - 24) as string[];
    doc.text(wrapped, right, cursor, { align: "right" });
    doc.setLineHeightFactor(1.15);
    cursor += Math.max(0, wrapped.length - 1) * 5;
  });

  // Official signature area (vice principal on the right, principal on the left).
  const signatures =
    options.signatures ??
    [
      { role: "وكيل الشؤون التعليمية", name: letterhead.vicePrincipalName },
      { role: "مدير المدرسة", name: letterhead.principalName },
    ].filter((s) => s.name);
  const hasSignatures = signatures.length > 0;
  if (hasSignatures) {
    const blockHeight = 26;
    if (cursor + blockHeight > height - 16) {
      doc.addPage();
      drawHeader();
      cursor = introductionLines.length ? pageTop : tableTop;
    }
    const top = cursor + 10;
    const columnCenter = { rightSide: width * 0.75, leftSide: width * 0.25 };
    const column = (centerX: number, role: string, name: string) => {
      doc.setFontSize(11);
      doc.text(role, centerX, top, { align: "center" });
      doc.setFontSize(11);
      doc.text(name, centerX, top + 7, { align: "center" });
      doc.setFontSize(10);
      doc.text("التوقيع: ..............................", centerX, top + 16, { align: "center" });
    };
    signatures.forEach((s, i) =>
      column(
        i === 0 ? columnCenter.rightSide : columnCenter.leftSide,
        s.role,
        s.name || "..............................",
      ),
    );
  }

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setFont("Tajawal");
    doc.setFontSize(9);
    doc.text(`صفحة ${page} من ${pages}`, width / 2, height - 8, { align: "center" });
  }
  return doc;
}

export async function downloadOfficialReport(options: OfficialReportOptions) {
  const doc = await buildOfficialReport(options);
  doc.save(`${options.title}.pdf`);
}

export async function previewOfficialReport(options: OfficialReportOptions) {
  const doc = await buildOfficialReport(options);
  const url = doc.output("bloburl");
  window.open(url as unknown as string, "_blank", "noopener");
}

export async function printOfficialReport(options: OfficialReportOptions) {
  const doc = await buildOfficialReport(options);
  doc.autoPrint();
  const url = doc.output("bloburl");
  window.open(url as unknown as string, "_blank", "noopener");
}
