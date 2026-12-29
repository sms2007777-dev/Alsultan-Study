/** Wrap only at whitespace: an Arabic word must never become separate letter fragments. */
export function wrapPrintWords(
  text: string | string[],
  width: number,
  measure: (text: string) => number,
): string[] {
  const paragraphs = (Array.isArray(text) ? text : [text]).flatMap((line) => line.split(/\r?\n/));
  return paragraphs.flatMap((paragraph) => {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [""];
    const lines: string[] = [];
    let line = "";
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && measure(candidate) > width) {
        lines.push(line);
        line = word;
      } else line = candidate;
    }
    lines.push(line);
    return lines;
  });
}
