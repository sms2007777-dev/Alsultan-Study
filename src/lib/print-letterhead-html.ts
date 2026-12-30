import ministryLogoAsset from "@/assets/ministry-of-education-logo-transparent.png.asset.json";
import { DEFAULT_EDUCATION_DIRECTORATE, DEFAULT_SCHOOL_NAME } from "@/lib/letterhead";

const esc = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c,
  );

/**
 * الكليشة الرسمية الموحدة لكل المطبوعات:
 * شعار وزارة التعليم في المنتصف، بجانبه خط طولي فيروزي، ثم الأسطر الأربعة.
 */
export const officialLetterheadCss = `
  @page { size: A4; margin: 12mm; @bottom-center { content: "صفحة " counter(page) " من " counter(pages); font-size: 10px; color: #50606e; } }
  .official-letterhead { display: flex; align-items: center; justify-content: center; gap: 14px; padding-bottom: 10px; margin-bottom: 14px; border-bottom: 1px solid #d2dae4; }
  .official-letterhead img { height: 18mm; max-width: 32mm; object-fit: contain; }
  .official-letterhead .divider { width: 0.8mm; height: 22mm; background: #149b97; flex: none; }
  .official-letterhead .lines { display: flex; flex-direction: column; gap: 1px; text-align: right; color: #192b3f; font-size: 12px; line-height: 1.5; }
  .official-letterhead .lines strong { font-size: 13px; }
  .official-table th { background: #1e407c !important; color: #fff !important; }
  .official-table th, .official-table td { border: 1px solid #d2dae4 !important; }
  .official-table tbody tr:nth-child(even) td { background: #f4f7fc; }
`;

export function officialLetterheadHtml(options?: {
  educationDirectorate?: string | null;
  schoolName?: string | null;
  logoUrl?: string | null;
}) {
  const logoUrl = options?.logoUrl || ministryLogoAsset.url;
  const directorate = options?.educationDirectorate?.trim() || DEFAULT_EDUCATION_DIRECTORATE;
  const schoolName = options?.schoolName?.trim() || DEFAULT_SCHOOL_NAME;
  return `<header class="official-letterhead"><img src="${esc(logoUrl)}" alt="شعار وزارة التعليم" /><span class="divider" aria-hidden="true"></span><div class="lines"><span>المملكة العربية السعودية</span><span>وزارة التعليم</span><span>${esc(directorate)}</span><strong>${esc(schoolName)}</strong></div></header>`;
}
