import thmanyahRegular from "@/assets/fonts/Thmanyah-Regular.ttf.asset.json";
import thmanyahBold from "@/assets/fonts/Thmanyah-Bold.ttf.asset.json";
import tajawalRegular from "@/assets/fonts/Tajawal-Regular.ttf.asset.json";
import tajawalBold from "@/assets/fonts/Tajawal-Bold.ttf.asset.json";
import cairoRegular from "@/assets/fonts/Cairo-Regular.ttf.asset.json";
import cairoBold from "@/assets/fonts/Cairo-Bold.ttf.asset.json";
import almaraiRegular from "@/assets/fonts/Almarai-Regular.ttf.asset.json";
import almaraiBold from "@/assets/fonts/Almarai-Bold.ttf.asset.json";
import kufiRegular from "@/assets/fonts/Noto-Kufi-Arabic-Regular.ttf.asset.json";
import kufiBold from "@/assets/fonts/Noto-Kufi-Arabic-Bold.ttf.asset.json";

const thmanyahSource = { regular: thmanyahRegular.url, bold: thmanyahBold.url };
export const printFontSources: Record<string, { regular: string; bold: string }> = {
  "Thmanyah Sans": thmanyahSource,
  Tajawal: { regular: tajawalRegular.url, bold: tajawalBold.url },
  Cairo: { regular: cairoRegular.url, bold: cairoBold.url },
  Almarai: { regular: almaraiRegular.url, bold: almaraiBold.url },
  "Noto Kufi Arabic": { regular: kufiRegular.url, bold: kufiBold.url },
};

export function getSelectedPrintFont() {
  // خط الطباعة مثبّت على ثمانية لكل المطبوعات، لا يتبع إعدادات مظهر المستخدم.
  return "Thmanyah Sans";
}


const cssString = (value: string) => JSON.stringify(value).replace(/</g, "\\3c ");
const absolute = (url: string) =>
  typeof window === "undefined" ? url : new URL(url, window.location.origin).href;

/** Print documents carry their own fixed Thmanyah declarations rather than inheriting from the app window. */
export function printFontHead(_ignoredFamily?: string) {
  const family = "Thmanyah Sans";
  const source = thmanyahSource;
  const declarations = [400, 700]
    .map(
      (weight) =>
        `@font-face{font-family:${cssString(family)};src:url(${cssString(absolute(weight === 400 ? source.regular : source.bold))});font-weight:${weight};font-display:block}`,
    )
    .join("");
  return `<style id="selected-print-font">${declarations}html body,html body *{font-family:${cssString(family)},Tahoma,Arial,sans-serif!important}html body :is(th,td),html body :is(th,td) *{word-break:normal!important;overflow-wrap:normal!important;hyphens:none!important;letter-spacing:0!important}</style>`;
}

export function withSelectedPrintFont(html: string) {
  return html.replace("</head>", `${printFontHead()}</head>`);
}

export async function waitForPrintFonts(doc: Document) {
  // Trigger layout first, so font loading starts before awaiting FontFaceSet.ready.
  void doc.body.offsetHeight;
  await doc.fonts.ready;
}

export async function getPdfPrintFontSources(_ignoredFamily?: string) {
  // مثبّت على ثمانية؛ ملفاته مضمّنة في المنصة فلا حاجة لبديل خارجي.
  return thmanyahSource;
}
