/**
 * اتجاه النص العربي (Bidi) — مصدر واحد للمنصة كلها.
 *
 * القاعدة: النص يُكتب بترتيبه المنطقي (ترتيب القراءة) «مكتمل 11 من 33»،
 * والمتصفح في صفحة dir="rtl" يعرضه صحيحًا. الخطأ الذي كان يعكس الأرقام
 * هو فرض dir="ltr" على عبارة عربية مثل «11 من 33»: تُرسم من اليسار لليمين
 * داخل الجملة العربية فتُقرأ «33 من 11». الحل عزل العبارة بـ <bdi> دون
 * فرض اتجاه، أو بعلامات العزل Unicode في النصوص الصرفة.
 *
 * أما PDF (jsPDF) فيشكّل الحروف العربية دون إعادة ترتيب مقاطع الجملة،
 * فتظهر الأرقام والأقواس معكوسة؛ لذلك نحوّل النص إلى ترتيبه البصري
 * قبل الرسم بـ toVisualOrder.
 */

export const FSI = "\u2068"; // First Strong Isolate
export const LRI = "\u2066"; // Left-to-Right Isolate
export const PDI = "\u2069"; // Pop Directional Isolate

/** «11 من 33» معزولة في نص صرف (طباعة HTML، تصدير، رسائل) بترتيب منطقي */
export function ratioText(a: number | string, b: number | string, unit?: string): string {
  return `${FSI}${a} من ${b}${unit ? ` ${unit}` : ""}${PDI}`;
}

/** «33.3%» معزولة؛ علامة ٪/٪ تبقى ملتصقة بالرقم */
export function pctText(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === "—") return "—";
  return `${LRI}${value}%${PDI}`;
}

/** عبارة بين قوسين معزولة حتى يحتضن القوسان محتواهما في الاتجاه الصحيح */
export function parenText(inner: string): string {
  return `${FSI}(${inner})${PDI}`;
}

/** رقم أو تاريخ أو هاتف معزول داخل جملة عربية */
export function isolateText(value: number | string): string {
  return `${LRI}${value}${PDI}`;
}

const ARABIC_LETTER = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
const TOKEN =
  /[؁-؊؍-؟ؠ-يً-ٰٰٟ-ۓۖ-ۜ۟-۪ۤۧۨ-ۭۮۯۺ-ۼۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]+|[%٪]?[0-9٠-٩۰-۹]+(?:[.,:/-][0-9٠-٩۰-۹]+)*[%٪]?|[A-Za-z]+(?:[._@/-][A-Za-z0-9]+)*|[^؁-؊؍-؟ؠ-يً-ٰٰٟ-ۓۖ-ۜ۟-۪ۤۧۨ-ۭۮۯۺ-ۼۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿0-9٠-٩۰-۹A-Za-z]+/g;

const MIRROR: Record<string, string> = {
  "(": ")",
  ")": "(",
  "[": "]",
  "]": "[",
  "{": "}",
  "}": "{",
  "<": ">",
  ">": "<",
};

/**
 * تحويل سطر عربي من الترتيب المنطقي إلى الترتيب البصري (يسار ← يمين)
 * لرسمه في PDF: تُعكس مقاطع الجملة، وتبقى حروف كل كلمة عربية بترتيبها
 * المنطقي ليشكّلها jsPDF، وتبقى الأرقام والنسب كما هي، وتُعكس الأقواس.
 * مثال: «مكتمل 11 من 33» ← «33 من 11 مكتمل» بصريًا، وتُقرأ من اليمين
 * «مكتمل 11 من 33».
 */
export function toVisualOrder(text: string): string {
  return text
    .split("\n")
    .map((line) => {
      if (!ARABIC_LETTER.test(line)) return line;
      const tokens = line.match(TOKEN) ?? [line];
      return tokens
        .reverse()
        .map((token) =>
          /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿0-9٠-٩۰-۹A-Za-z]/.test(token)
            ? token
            : [...token].reverse().join("").replace(/[()[\]{}<>]/g, (ch) => MIRROR[ch] ?? ch),
        )
        .join("");
    })
    .join("\n");
}

/** استخراج النسبة الرقمية وحدها من وسم مثل «اكتمال رصد النواتج 24.2٪ (8 من 33)» */
export function percentOnly(label: string): string {
  const match = label.match(/[0-9٠-٩]+(?:[.,][0-9٠-٩]+)?\s*[%٪]/);
  return match ? match[0].replace(/\s+/g, "") : "—";
}
