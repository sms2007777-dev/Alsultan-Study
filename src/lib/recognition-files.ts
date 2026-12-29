import { buildOfficialReport, loadArabicFont } from "@/lib/official-pdf";
import { loadLetterheadForReports } from "@/lib/letterhead";
import type { buildRecognition } from "@/lib/discipline-recognition";

export type Honoree = ReturnType<typeof buildRecognition>[number];

export async function buildRecognitionReport(students: Honoree[], period: string) {
  const doc = await buildOfficialReport({
    title: "تقرير تكريم الطلاب المنضبطين ١٠٠٪",
    subtitle: period,
    headers: ["م", "اسم الطالب", "الصف", "الفصل", "الانضباط"],
    rows: students.map((s, i) => [i + 1, s.full_name, s.grade, s.className, "١٠٠٪"]),
    summary: [`عدد الطلاب المستحقين للتكريم: ${students.length}`],
  });
  return doc.output("blob");
}

export async function buildRecognitionCertificates(students: Honoree[], period: string) {
  if (!students.length) throw new Error("لا يوجد طلاب مستحقون للتكريم");
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const head = await loadLetterheadForReports();
  await loadArabicFont(doc);
  const text = (
    value: string,
    x: number,
    y: number,
    size: number,
    align: "center" | "right" = "center",
    maxWidth = 240,
  ) => {
    doc.setFontSize(size);
    const width = doc.getTextWidth(doc.processArabic(value));
    if (width > maxWidth) doc.setFontSize((size * maxWidth) / width);
    doc.text(value, x, y, { align });
  };
  for (const [index, s] of students.entries()) {
    if (index) doc.addPage();
    doc.setDrawColor(170, 140, 65);
    doc.setLineWidth(0.8);
    doc.rect(9, 9, 279, 192);
    doc.setDrawColor(35, 95, 72);
    doc.setLineWidth(0.4);
    doc.rect(12, 12, 273, 186);
    doc.setTextColor(35, 65, 52);
    doc.setFont("Tajawal", "normal");
    text("المملكة العربية السعودية", 271, 23, 11, "right", 90);
    text("وزارة التعليم", 271, 30, 11, "right", 90);
    text(head.educationDirectorate, 271, 37, 10, "right", 90);
    text(head.schoolName, 271, 44, 11, "right", 90);
    if (head.logoData) {
      const w = Math.min(25 * head.logoData.ratio, 40);
      doc.addImage(head.logoData.data, head.logoData.format, (297 - w) / 2, 20, w, 25);
    }
    doc.setFont("Tajawal", "bold");
    text("شهادة شكر وتقدير", 148.5, 65, 30);
    doc.setFont("Tajawal", "normal");
    text("تتشرف إدارة المدرسة بتكريم الطالب", 148.5, 82, 16);
    doc.setFont("Tajawal", "bold");
    doc.setTextColor(145, 108, 28);
    text(s.full_name, 148.5, 101, 28);
    doc.setTextColor(35, 65, 52);
    doc.setFont("Tajawal", "normal");
    text(`${s.grade} — الفصل ${s.className}`, 148.5, 113, 14);
    text(
      "تقديرًا لالتزامه بالانضباط المدرسي بنسبة ١٠٠٪، دون غياب أو تأخر أو مخالفات،",
      148.5,
      128,
      15,
    );
    text("ونتقدم بالشكر لأسرته الكريمة على تعاونها ومتابعتها وحرصها على انتظامه.", 148.5, 139, 15);
    text("مع أطيب الأمنيات له بدوام النجاح والتوفيق.", 148.5, 150, 14);
    text(period, 148.5, 162, 11);
    text("وكيل الشؤون التعليمية", 232, 177, 12);
    text(head.vicePrincipalName || "..............................", 232, 188, 12);
    text("مدير المدرسة", 65, 177, 12);
    text(head.principalName || "..............................", 65, 188, 12);
  }
  return doc.output("blob");
}

/** Invoke synchronously from the prepared-file button to retain Safari activation. */
export async function deliverRecognitionFile(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: "application/pdf" });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
