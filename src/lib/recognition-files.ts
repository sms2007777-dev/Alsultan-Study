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
    doc.setDrawColor(206, 154, 67);
    doc.setLineWidth(0.8);
    doc.rect(9, 9, 279, 192);
    doc.setDrawColor(20, 155, 151);
    doc.setLineWidth(0.4);
    doc.rect(12, 12, 273, 186);
    doc.setTextColor(6, 29, 50);
    // الكليشة الموحدة: شعار الوزارة في المنتصف، خط طولي فيروزي بجانبه، ثم الأسطر الأربعة.
    const groupWidth = 142;
    const groupLeft = (297 - groupWidth) / 2;
    const logoW = head.logoData ? Math.min(18 * head.logoData.ratio, 30) : 0;
    const logoX = groupLeft + groupWidth - logoW;
    if (head.logoData) {
      doc.addImage(head.logoData.data, head.logoData.format, logoX, 15, logoW, 18);
    }
    const dividerX = logoX - 4;
    doc.setDrawColor(20, 155, 151);
    doc.setLineWidth(0.8);
    doc.line(dividerX, 14, dividerX, 36);
    doc.setFont("Tajawal", "normal");
    text("المملكة العربية السعودية", dividerX - 4, 19, 10, "right", 90);
    text("وزارة التعليم", dividerX - 4, 25, 10, "right", 90);
    text(head.educationDirectorate, dividerX - 4, 31, 9, "right", 90);
    doc.setFont("Tajawal", "bold");
    text(head.schoolName, dividerX - 4, 37, 10, "right", 90);
    doc.setFont("Tajawal", "bold");
    text("شهادة شكر وتقدير", 148.5, 65, 30);
    doc.setFont("Tajawal", "normal");
    text("تتشرف إدارة المدرسة بتكريم الطالب", 148.5, 82, 16);
    doc.setFont("Tajawal", "bold");
    doc.setTextColor(160, 120, 40);
    text(s.full_name, 148.5, 101, 28);
    doc.setTextColor(6, 29, 50);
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
