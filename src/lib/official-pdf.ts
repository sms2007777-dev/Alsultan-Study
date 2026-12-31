import type { jsPDF } from "jspdf";
import { loadLetterheadForReports } from "@/lib/letterhead";
import { getPdfPrintFontSources } from "@/lib/print-font";
import { wrapPrintWords } from "@/lib/print-text";
import { percentOnly, toVisualOrder } from "@/lib/bidi";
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
    /** أشرطة مكدسة لكل فصل تحت الشريط العام */
    bars?: {
      label: string;
      segments: { label: string; value: number; color: [number, number, number] }[];
    }[];
  };
  /** جدول معلومات مختصر في الصفحة الأولى (المعلم | المادة | الصف | الفصل) */
  infoTable?: { headers: string[]; rows: string[][] };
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
  // jsPDF يشكّل الحروف العربية دون إعادة ترتيب مقاطع الجملة، فتظهر الأرقام
  // والأقواس معكوسة («33 من 11»). نحوّل كل نص إلى ترتيبه البصري قبل الرسم،
  // فيغطي ذلك الجداول والملخصات والتوقيعات وأرقام الصفحات دفعة واحدة.
  const flagged = doc as unknown as { __bidiVisualOrder?: boolean };
  if (!flagged.__bidiVisualOrder) {
    flagged.__bidiVisualOrder = true;
    const originalText = doc.text.bind(doc) as (
      text: string | string[],
      x: number,
      y: number,
      options?: Record<string, unknown>,
    ) => unknown;
    doc.text = ((text: string | string[], x: number, y: number, options?: Record<string, unknown>) =>
      originalText(
        Array.isArray(text) ? text.map(toVisualOrder) : toVisualOrder(String(text)),
        x,
        y,
        options,
      )) as typeof doc.text;
  }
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
  const infoHeight = options.infoTable
    ? (options.infoTable.rows.length + 1) * 7 + 4
    : 0;
  const chartHeight = options.kpiChart
    ? 34 + (options.kpiChart.bars?.length ?? 0) * 9
    : 0;
  const tableTop =
    headerBottom +
    (hasSubtitle ? 14 : 8) +
    (introductionLines.length ? introductionLines.length * 5.5 + 12 : 0) +
    infoHeight +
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
    if (options.infoTable && doc.getCurrentPageInfo().pageNumber === 1) {
      const infoTop =
        headerBottom +
        (hasSubtitle ? 14 : 8) +
        (introductionLines.length ? introductionLines.length * 5.5 + 12 : 0);
      const cols = options.infoTable.headers.length;
      const colW = (width - 24) / cols;
      const drawRow = (cells: string[], y: number, head: boolean) => {
        cells.forEach((cell, i) => {
          const x = right - (i + 1) * colW;
          if (head) doc.setFillColor(30, 64, 124);
          else doc.setFillColor(244, 247, 252);
          doc.rect(x, y, colW, 7, "F");
          doc.setDrawColor(210, 218, 228);
          doc.rect(x, y, colW, 7, "S");
          if (head) doc.setTextColor(255, 255, 255);
          else doc.setTextColor(28, 36, 48);
          doc.setFont("Tajawal", head ? "bold" : "normal");
          doc.setFontSize(9.5);
          doc.text(cell, x + colW / 2, y + 4.8, { align: "center" });
        });
      };
      drawRow(options.infoTable.headers, infoTop, true);
      options.infoTable.rows.forEach((row, i) => drawRow(row, infoTop + (i + 1) * 7, false));
      doc.setTextColor(20, 20, 20);
    }
    if (options.kpiChart && doc.getCurrentPageInfo().pageNumber === 1) {
      const chart = options.kpiChart;
      const total = chart.segments.reduce((sum, seg) => sum + seg.value, 0);
      const chartTop = tableTop - chartHeight + 2;
      doc.setFontSize(10);
      doc.setFont("Tajawal", "bold");
      doc.text(`${chart.title} — ${chart.percentLabel}`, right, chartTop, { align: "right" });
      doc.setFont("Tajawal", "normal");
      // دونات على اليسار تلخص الحالة كلها في صورة واحدة
      const cx = left + 17;
      const cy = chartTop + 19;
      const radius = 13;
      if (total > 0) {
        let angle = -Math.PI / 2;
        for (const seg of chart.segments) {
          if (!seg.value) continue;
          const sweep = (seg.value / total) * Math.PI * 2;
          doc.setFillColor(seg.color[0], seg.color[1], seg.color[2]);
          const steps = Math.max(2, Math.ceil(sweep / 0.08));
          for (let i = 0; i < steps; i += 1) {
            const a1 = angle + (sweep * i) / steps;
            const a2 = angle + (sweep * (i + 1)) / steps;
            doc.triangle(
              cx,
              cy,
              cx + radius * Math.cos(a1),
              cy + radius * Math.sin(a1),
              cx + radius * Math.cos(a2),
              cy + radius * Math.sin(a2),
              "F",
            );
          }
          angle += sweep;
        }
        doc.setFillColor(255, 255, 255);
        doc.circle(cx, cy, radius * 0.58, "F");
        doc.setFont("Tajawal", "bold");
        doc.setFontSize(9);
        // مركز الدونات للنسبة وحدها؛ العبارة كاملة في العنوان خارجها فلا تتداخل
        doc.text(percentOnly(chart.percentLabel), cx, cy + 1.5, { align: "center" });
        doc.setFont("Tajawal", "normal");
      }
      // الشريط العام وأشرطة الفصول على يمين الدونات
      const barRight = right;
      const barLeft = left + 40;
      const barWidth = barRight - barLeft;
      const drawBar = (
        segments: { value: number; color: [number, number, number] }[],
        y: number,
        h: number,
      ) => {
        const sum = segments.reduce((a, seg) => a + seg.value, 0);
        let x = barRight;
        if (!sum) return;
        for (const seg of segments) {
          if (!seg.value) continue;
          const w = (seg.value / sum) * barWidth;
          doc.setFillColor(seg.color[0], seg.color[1], seg.color[2]);
          doc.rect(x - w, y, w, h, "F");
          x -= w;
        }
      };
      drawBar(chart.segments, chartTop + 3, 6);
      doc.setFontSize(9);
      const legend = chart.segments
        .map((seg) => `${seg.label}: ${seg.value} من ${total}`)
        .join("   ·   ");
      doc.text(legend, right, chartTop + 14, { align: "right" });
      (chart.bars ?? []).forEach((bar, i) => {
        const y = chartTop + 18 + i * 9;
        doc.setFontSize(8.5);
        doc.text(bar.label, right, y + 3.5, { align: "right" });
        drawBar(bar.segments, y + 4.5, 3.5);
      });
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
    // صف طويل (أسماء ناقصين) ينقسم على الصفحات بدل ترك نصف صفحة فارغًا
    rowPageBreak: "auto",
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
