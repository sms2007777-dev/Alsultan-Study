import { buildBehaviorCardReport } from "./behavior-card-report";
import type { BehaviorCardSnapshot } from "./behavior-card";
export async function exportBehaviorCardPdf(snapshot: BehaviorCardSnapshot) {
  const { default: html2canvas } = await import("html2canvas-pro");
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  for (let start = 0; start < snapshot.records.length; start += 8) {
    const frame = document.createElement("iframe");
    frame.title = "تجهيز بطاقة متابعة السلوك";
    frame.style.cssText =
      "position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0;pointer-events:none";
    document.body.appendChild(frame);
    try {
      const doc = frame.contentDocument;
      const win = frame.contentWindow;
      if (!doc || !win) throw new Error("تعذر تجهيز البطاقة");
      doc.open();
      doc.write(
        buildBehaviorCardReport(snapshot, { start, end: start + 8 }).replace(
          "<head>",
          '<head><base href="' + window.location.origin + '/">',
        ),
      );
      doc.close();
      void doc.body.offsetHeight;
      await doc.fonts.ready;
      await Promise.all(Array.from(doc.images).map((i) => i.decode()));
      await new Promise<void>((r) =>
        win.requestAnimationFrame(() => win.requestAnimationFrame(() => r())),
      );
      const canvas = await html2canvas(doc.body, {
        scale: 2,
        useCORS: true,
        logging: false,
        windowHeight: doc.body.scrollHeight,
        height: doc.body.scrollHeight,
      });
      if (start) pdf.addPage();
      const width = 190;
      const height = (canvas.height / canvas.width) * width;
      const fit = Math.min(1, 277 / height);
      pdf.addImage(
        canvas.toDataURL("image/jpeg", 0.95),
        "JPEG",
        (210 - width * fit) / 2,
        10,
        width * fit,
        height * fit,
      );
    } finally {
      frame.remove();
    }
  }
  pdf.save(`بطاقة متابعة السلوك - ${snapshot.studentName}.pdf`);
}
