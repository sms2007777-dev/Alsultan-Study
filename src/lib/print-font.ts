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

export const printFontSources: Record<string, { regular: string; bold: string }> = {
  "Thmanyah Sans": { regular: thmanyahRegular.url, bold: thmanyahBold.url },
  Tajawal: { regular: tajawalRegular.url, bold: tajawalBold.url },
  Cairo: { regular: cairoRegular.url, bold: cairoBold.url },
  Almarai: { regular: almaraiRegular.url, bold: almaraiBold.url },
  "Noto Kufi Arabic": { regular: kufiRegular.url, bold: kufiBold.url },
};

export function getSelectedPrintFont() {
  if (typeof window === "undefined") return "Thmanyah Sans";
  try {
    const value = JSON.parse(window.localStorage.getItem("sultan-appearance") || "{}");
    return typeof value.family === "string" && value.family.trim() ? value.family : "Thmanyah Sans";
  } catch {
    return "Thmanyah Sans";
  }
}

function customSource(family: string): string | undefined {
  if (typeof window === "undefined") return;
  try {
    const fonts = JSON.parse(window.localStorage.getItem("sultan-custom-fonts") || "[]");
    if (!Array.isArray(fonts)) return;
    return fonts.find((font) => font?.label === family && typeof font.url === "string")?.url;
  } catch {
    return;
  }
}

const attr = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c,
  );
const cssString = (value: string) => JSON.stringify(value).replace(/</g, "\\3c ");
const absolute = (url: string) =>
  typeof window === "undefined" ? url : new URL(url, window.location.origin).href;

/** Print documents carry their own font declarations rather than inheriting from the app window. */
export function printFontHead(family = getSelectedPrintFont()) {
  const source = printFontSources[family];
  let declarations = "";
  let link = "";
  if (source) {
    declarations = [400, 700]
      .map(
        (weight) =>
          `@font-face{font-family:${cssString(family)};src:url(${cssString(absolute(weight === 400 ? source.regular : source.bold))});font-weight:${weight};font-display:block}`,
      )
      .join("");
  } else {
    const url = customSource(family);
    if (url) {
      try {
        const parsed = new URL(url);
        if (parsed.protocol === "https:") {
          if (parsed.hostname === "fonts.googleapis.com")
            link = `<link rel="stylesheet" href="${attr(url)}">`;
          else
            declarations = `@font-face{font-family:${cssString(family)};src:url(${cssString(url)});font-display:block}`;
        }
      } catch {
        /* invalid saved URL */
      }
    }
  }
  return `${link}<style id="selected-print-font">${declarations}html body,html body *{font-family:${cssString(family)},Tahoma,Arial,sans-serif!important}html body :is(th,td),html body :is(th,td) *{word-break:normal!important;overflow-wrap:normal!important;hyphens:none!important;letter-spacing:0!important}</style>`;
}

export function withSelectedPrintFont(html: string) {
  return html.replace("</head>", `${printFontHead()}</head>`);
}

export async function waitForPrintFonts(doc: Document) {
  // Trigger layout first, so font loading starts before awaiting FontFaceSet.ready.
  void doc.body.offsetHeight;
  await doc.fonts.ready;
}

export async function getPdfPrintFontSources(family = getSelectedPrintFont()) {
  const source = printFontSources[family];
  if (source) return source;
  let url = customSource(family);
  if (url && new URL(url).hostname === "fonts.googleapis.com") {
    const response = await fetch(url);
    const css = await response.text();
    url = css.match(/url\((https:[^)]+\.ttf)\)/)?.[1];
  }
  if (url && /\.ttf(?:\?|$)/i.test(url)) return { regular: url, bold: url };
  throw new Error(
    "لطباعة هذا الخط في PDF، أضفه برابط نسخة TTF؛ يمكنك استخدام الخط نفسه في الطباعة المباشرة.",
  );
}
