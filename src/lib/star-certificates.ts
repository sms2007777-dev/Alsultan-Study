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
          <div class="ministry-copy">
            <strong>وزارة التعليم</strong>
            <span>الإدارة العامة للتعليم بالمنطقة الشرقية</span>
            <span>مدرسة ${escapeHtml(letterhead.schoolName)}</span>
          </div>
          <img src="${escapeHtml(ministryLogoUrl)}" alt="شعار وزارة التعليم" />
          <div class="header-balance" aria-hidden="true"></div>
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
      @page{size:A4 landscape;margin:0}*{box-sizing:border-box}html,body{margin:0;color:#17211c;font-family:Tahoma,Arial,sans-serif;background:#eef3f0}.toolbar{position:sticky;top:0;z-index:5;display:flex;align-items:center;justify-content:center;gap:14px;padding:12px;background:#163e31;color:#fff}.toolbar button{border:0;border-radius:7px;background:#d6a836;color:#18241d;padding:10px 24px;font:700 15px Tahoma;cursor:pointer}.toolbar span{font-size:13px}.certificate{width:297mm;height:210mm;margin:14px auto;padding:10mm;background:#fff;overflow:hidden;break-after:page;page-break-after:always}.certificate:last-child{break-after:auto;page-break-after:auto}.frame{position:relative;height:100%;overflow:hidden;border:2px solid #b98a24;outline:6px double #184f3d;outline-offset:-10px;padding:9mm 20mm 11mm;text-align:center;background:linear-gradient(135deg,#fff 0%,#fbf8ee 50%,#fff 100%)}.frame:before,.frame:after{content:"";position:absolute;width:70mm;height:70mm;border:16px solid rgba(24,79,61,.07);transform:rotate(45deg)}.frame:before{right:-44mm;top:-44mm}.frame:after{left:-44mm;bottom:-44mm}.official-header{display:grid;grid-template-columns:1fr 35mm 1fr;align-items:center;min-height:29mm;border-bottom:1px solid #d6bf86;padding-bottom:3mm}.official-header img{display:block;width:31mm;height:25mm;margin:auto;object-fit:contain}.ministry-copy{display:flex;flex-direction:column;gap:1.2mm;text-align:right;font-size:12px;line-height:1.45}.ministry-copy strong{font-size:14px;color:#174f3d}.header-balance{min-height:1px}.ornament{display:flex;align-items:center;justify-content:center;gap:4mm;margin-top:2mm;color:#b98a24}.ornament i{width:31mm;border-top:1px solid #b98a24}.ornament b{font-size:17px}.kicker{margin:1mm 0 0;color:#66736c;font-size:11px}h1{margin:1mm 0 2mm;color:#174f3d;font-size:31px}.intro{margin:1mm 0 2mm;color:#4d5b53;font-size:15px}h2{display:inline-block;min-width:112mm;margin:0;padding:0 8mm 2mm;border-bottom:1px solid #d6bf86;color:#9b751e;font-size:28px}.class-name{margin:2mm 0 3mm;color:#355248;font-size:14px;font-weight:700}.copy{max-width:205mm;margin:0 auto;font-size:14px;line-height:1.8}.copy strong{color:#174f3d}.footer{position:absolute;right:20mm;bottom:9mm;left:20mm;display:grid;grid-template-columns:1fr auto 1fr;align-items:end;gap:16mm}.signature,.issued{display:flex;flex-direction:column;gap:2mm;padding-top:3mm}.signature{border-top:1px solid #b98a24}.footer span{color:#66736c;font-size:11px}.footer strong{font-size:14px}.footer small{color:#66736c;font-size:9px}.issued{min-width:35mm}.issued strong{font-size:11px}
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
