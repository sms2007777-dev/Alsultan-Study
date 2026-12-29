/** Extract the section, not the grade, from school labels such as «أول أ» or «الصف الأول / أ». */
export function sectionCodeOf(className: string): string {
  const normalized = className
    .replace(/[\u064B-\u0652\u0640]/g, "")
    .replace(/[إآأ]/g, "ا")
    .trim();
  const tail =
    normalized
      .split(/[\s/\-–—]+/)
      .filter(Boolean)
      .at(-1) ?? "";
  const letters = ["ا", "ب", "ج", "د", "ه", "و", "ز", "ح"];
  const index = letters.indexOf(tail);
  if (index >= 0) return String(index + 1);
  const digits = tail
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
  return /^[1-8]$/.test(digits) ? digits : "";
}
