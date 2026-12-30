import ministryLogoAsset from "@/assets/ministry-of-education-logo-transparent.png.asset.json";
import { printFontHead, waitForPrintFonts } from "@/lib/print-font";

export type CertificateStudent = {
  name: string;
  className: string;
  points: number;
  rank: number;
};

export type CertificateLetterhead = {
  schoolName: string;
  vicePrincipalName: string;
  principalName: string;
};

function escapeHtml(value: string | number) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function printStarCertificates(
  students: CertificateStudent[],
  groupLabel: string,
  letterhead: CertificateLetterhead,
) {
  if (students.length === 0) return false;
  const printWindow = window.open("", "_blank");
  if (!printWindow) return false;
  printWindow.opener = null;
  const selected = students.slice(0, 10);
  const issuedOn = new Intl.DateTimeFormat("ar-SA", { dateStyle: "long" }).format(new Date());
  const ministryLogoUrl = new URL(ministryLogoAsset.url, window.location.origin).href;
  const certificates = selected
    .map(
      (student) => `
    <article class="certificate">
      <div class="frame">
        <header class="official-header">
          <img src="${escapeHtml(ministryLogoUrl)}" alt="شعار وزارة التعليم" />
          <span class="header-divider" aria-hidden="true"></span>
          <div class="ministry-copy">
            <span>المملكة العربية السعودية</span>
            <span>وزارة التعليم</span>
            <span>الإدارة العامة للتعليم بالمنطقة الشرقية</span>
            <strong>${escapeHtml(letterhead.schoolName || "ابتدائية طارق بن زياد")}</strong>
          </div>
        </header>
        <div class="ornament"><i></i><b>✦</b><i></i></div>
        <p class="kicker">تقديرًا للتميّز والسلوك الإيجابي</p>
        <h1>شهادة شكر وتقدير</h1>
        <p class="intro">تتشرف إدارة المدرسة بتكريم الطالب</p>
        <h2>${escapeHtml(student.name)}</h2>
        <p class="class-name">${escapeHtml(student.className)}</p>
        <p class="copy">لحصوله على المركز <strong>${escapeHtml(student.rank)}</strong> ضمن <strong>${escapeHtml(groupLabel)}</strong><br />
        برصيد <strong>${escapeHtml(student.points)} نقطة</strong>، تقديرًا لتميّزه، مع أطيب الأمنيات له بدوام النجاح والتألق.</p>
        <div class="footer">
          <div class="signature"><span>وكيل الشؤون التعليمية</span><strong>${escapeHtml(letterhead.vicePrincipalName)}</strong><small>التوقيع: ..............................</small></div>
          <div class="issued"><span>تاريخ الإصدار</span><strong>${escapeHtml(issuedOn)}</strong></div>
          <div class="signature"><span>مدير المدرسة</span><strong>${escapeHtml(letterhead.principalName)}</strong><small>التوقيع: ..............................</small></div>
        </div>
      </div>
    </article>`,
    )
    .join("");

  printWindow.document
    .write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>شهادات تكريم ${escapeHtml(groupLabel)}</title>
    <style>
      @page{size:A4 landscape;margin:0}*{box-sizing:border-box}html,body{margin:0;color:#192b3f;font-family:Tahoma,Arial,sans-serif;background:#f2f9fb}.toolbar{position:sticky;top:0;z-index:5;display:flex;align-items:center;justify-content:center;gap:14px;padding:12px;background:#061d32;color:#fff}.toolbar button{border:0;border-radius:7px;background:#ce9a43;color:#192b3f;padding:10px 24px;font:700 15px Tahoma;cursor:pointer}.toolbar span{font-size:13px}.certificate{width:297mm;height:210mm;margin:14px auto;padding:10mm;background:#fff;overflow:hidden;break-after:page;page-break-after:always}.certificate:last-child{break-after:auto;page-break-after:auto}.frame{position:relative;height:100%;overflow:hidden;border:2px solid #ce9a43;outline:6px double #061d32;outline-offset:-10px;padding:9mm 20mm 11mm;text-align:center;background:linear-gradient(135deg,#fff 0%,#f4f7fc 50%,#fff 100%)}.frame:before,.frame:after{content:"";position:absolute;width:70mm;height:70mm;border:16px solid rgba(6,29,50,.07);transform:rotate(45deg)}.frame:before{right:-44mm;top:-44mm}.frame:after{left:-44mm;bottom:-44mm}.official-header{display:flex;align-items:center;justify-content:center;gap:5mm;min-height:29mm;border-bottom:1px solid #d2dae4;padding-bottom:3mm}.official-header img{display:block;height:18mm;max-width:32mm;object-fit:contain}.header-divider{width:.8mm;height:22mm;background:#149b97;flex:none}.ministry-copy{display:flex;flex-direction:column;gap:.6mm;text-align:right;font-size:12px;line-height:1.45;color:#192b3f}.ministry-copy strong{font-size:13px;color:#061d32}.header-balance{min-height:1px}.ornament{display:flex;align-items:center;justify-content:center;gap:4mm;margin-top:2mm;color:#149b97}.ornament i{width:31mm;border-top:1px solid #ce9a43}.ornament b{font-size:17px}.kicker{margin:1mm 0 0;color:#50606e;font-size:11px}h1{margin:1mm 0 2mm;color:#061d32;font-size:31px}.intro{margin:1mm 0 2mm;color:#334155;font-size:15px}h2{display:inline-block;min-width:112mm;margin:0;padding:0 8mm 2mm;border-bottom:1px solid #d2dae4;color:#a07828;font-size:28px}.class-name{margin:2mm 0 3mm;color:#1e407c;font-size:14px;font-weight:700}.copy{max-width:205mm;margin:0 auto;font-size:14px;line-height:1.8}.copy strong{color:#061d32}.footer{position:absolute;right:20mm;bottom:9mm;left:20mm;display:grid;grid-template-columns:1fr auto 1fr;align-items:end;gap:16mm}.signature,.issued{display:flex;flex-direction:column;gap:2mm;padding-top:3mm}.signature{border-top:1px solid #ce9a43}.footer span{color:#50606e;font-size:11px}.footer strong{font-size:14px}.footer small{color:#50606e;font-size:9px}.issued{min-width:35mm}.issued strong{font-size:11px}
      @media print{html,body{background:#fff}.toolbar{display:none!important}.certificate{margin:0}}
      @media screen and (max-width:1000px){.certificate{transform-origin:top right;transform:scale(.6);margin-bottom:-78mm}}
    </style>${printFontHead()}</head><body><div class="toolbar"><button type="button" onclick="document.fonts.ready.then(()=>window.print())">طباعة الشهادات</button><span>${selected.length} شهادات — كل شهادة في صفحة A4 أفقية مستقلة</span></div>${certificates}</body></html>`);
  printWindow.document.close();
  const focusWhenReady = async () => {
    await waitForPrintFonts(printWindow.document);
    printWindow.focus();
  };
  if (printWindow.document.readyState === "complete") focusWhenReady();
  else printWindow.addEventListener("load", focusWhenReady, { once: true });
  return true;
}
