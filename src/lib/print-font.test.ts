import { describe, expect, it } from "vitest";
import { getPdfPrintFontSources, printFontSources } from "./print-font";

describe("selected PDF font source", () => {
  it("uses Thmanyah bytes instead of the default font when Thmanyah is selected", async () => {
    const source = await getPdfPrintFontSources("Thmanyah Sans");
    expect(source).toEqual(printFontSources["Thmanyah Sans"]);
    expect(source.regular).not.toBe(printFontSources["Tajawal"]?.regular);
    expect(source.bold).not.toBe(source.regular);
  });
  it.each(["Tajawal", "Cairo", "Almarai", "Noto Kufi Arabic"])(
    "resolves both weights for %s",
    async (family) => {
      const source = await getPdfPrintFontSources(family);
      expect(source.regular).toMatch(/-Regular\.ttf$/);
      expect(source.bold).toMatch(/-Bold\.ttf$/);
      expect(source.regular).not.toBe(source.bold);
    },
  );
});
