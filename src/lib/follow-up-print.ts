import type { jsPDF } from "jspdf";

/** Rebuild the entire vector table at a smaller size, never discard rows. */
export async function fitFollowUpPrint(
  createDocument: () => Promise<jsPDF>,
  drawTable: (document: jsPDF, scale: number) => void,
): Promise<jsPDF> {
  let scale = 1;
  for (let attempt = 0; attempt < 24; attempt++) {
    const document = await createDocument();
    drawTable(document, scale);
    const pages = document.getNumberOfPages();
    if (pages <= 2) return document;
    scale *= Math.min(0.85, 1.7 / pages);
  }
  throw new Error("تعذر ضبط السجل في ورقتين؛ قلل النصوص الطويلة داخل الخلايا ثم أعد المحاولة");
}