import type { jsPDF } from "jspdf";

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
};

let fontLoaded: string | null = null;

async function loadArabicFont(doc: jsPDF) {
  if (!fontLoaded) {
    const bytes = new Uint8Array(await (await fetch("/fonts/NotoNaskhArabic-Regular.ttf")).arrayBuffer());
    let binary = "";
    bytes.forEach((b) => { binary += String.fromCharCode(b); });
    fontLoaded = btoa(binary);
  }
  doc.addFileToVFS("ArabicPdf.ttf", fontLoaded);
  doc.addFont("ArabicPdf.ttf", "Tajawal", "normal");
  doc.addFont("ArabicPdf.ttf", "Tajawal", "bold");
  doc.setFont("Tajawal");
}

export async function buildOfficialReport(options: OfficialReportOptions) {
  const { jsPDF: JsPdf } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;
  const orientation = options.orientation ?? "landscape";
  const doc = new JsPdf({ orientation, unit: "mm", format: "a4" });
  await loadArabicFont(doc);
  const width = doc.internal.pageSize.getWidth();
  const right = width - 12;
  const today = new Intl.DateTimeFormat("ar-SA", { dateStyle: "long" }).format(new Date());

  const drawHeader = () => {
    doc.setFont("Tajawal");
    doc.setFontSize(12);
    doc.text("المملكة العربية السعودية — وزارة التعليم", right, 14, { align: "right" });
    doc.setFontSize(11);
    doc.text(options.schoolName || "المدرسة", right, 20, { align: "right" });
    if (options.academicYear) doc.text(`العام الدراسي: ${options.academicYear}`, 12, 20, { align: "left" });
    doc.text(`التاريخ: ${today}`, 12, 14, { align: "left" });
    doc.setLineWidth(0.4);
    doc.line(12, 23, right, 23);
    doc.setFontSize(14);
    doc.text(options.title, width / 2, 31, { align: "center" });
    if (options.subtitle || options.stage) {
      doc.setFontSize(10);
      doc.text([options.stage, options.subtitle].filter(Boolean).join(" — "), width / 2, 37, { align: "center" });
    }
  };

  autoTable(doc, {
    head: [options.headers],
    body: options.rows.length ? options.rows : [options.headers.map(() => "—")],
    startY: options.subtitle || options.stage ? 42 : 36,
    margin: { top: 42, right: 12, left: 12, bottom: 18 },
    styles: { font: "Tajawal", fontSize: 9, halign: "right", cellPadding: 2, overflow: "linebreak", valign: "middle" },
    headStyles: { font: "Tajawal", fillColor: [30, 64, 124], textColor: 255, halign: "center" },
    alternateRowStyles: { fillColor: [244, 247, 252] },
    didDrawPage: () => { drawHeader(); },
  });

  let cursor = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 50;
  (options.summary ?? []).forEach((line) => {
    cursor += 7;
    if (cursor > doc.internal.pageSize.getHeight() - 20) { doc.addPage(); drawHeader(); cursor = 50; }
    doc.setFontSize(10);
    doc.text(line, right, cursor, { align: "right" });
  });

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setFont("Tajawal");
    doc.setFontSize(9);
    doc.text(`صفحة ${page} من ${pages}`, width / 2, doc.internal.pageSize.getHeight() - 8, { align: "center" });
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
