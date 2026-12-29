import { useCallback, useEffect, useState } from "react";
import thmRegular from "@/assets/fonts/thmanyahsans-Regular.woff2.asset.json";
import thmMedium from "@/assets/fonts/thmanyahsans-Medium.woff2.asset.json";
import thmBold from "@/assets/fonts/thmanyahsans-Bold.woff2.asset.json";
import thmBlack from "@/assets/fonts/thmanyahsans-Black.woff2.asset.json";

export type CustomFont = { id: string; label: string; url: string };
const CUSTOM_KEY = "sultan-custom-fonts";

/** يسجل خط ثمانية من ملفاته المرفوعة مرة واحدة. */
function ensureBundledFonts() {
  if (document.getElementById("thmanyah-font-face")) return;
  const style = document.createElement("style");
  style.id = "thmanyah-font-face";
  style.textContent = [
    [thmRegular, 400],
    [thmMedium, 500],
    [thmBold, 700],
    [thmBlack, 900],
  ]
    .map(
      ([a, w]) =>
        `@font-face{font-family:"Thmanyah Sans";src:url("${(a as { url: string }).url}") format("woff2");font-weight:${w};font-display:swap}`,
    )
    .join("");
  document.head.appendChild(style);
}

/** يقبل رابط ملف خط مباشر أو رابط ورقة أنماط Google Fonts. */
export function isValidFontUrl(url: string) {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    return (
      /\.(woff2?|ttf|otf)$/i.test(u.pathname) ||
      (u.hostname === "fonts.googleapis.com" && u.pathname.startsWith("/css"))
    );
  } catch {
    return false;
  }
}

function registerCustomFont(f: CustomFont) {
  const id = `custom-font-${f.id}`;
  if (document.getElementById(id)) return;
  if (new URL(f.url).hostname === "fonts.googleapis.com") {
    const link = document.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    link.href = f.url;
    document.head.appendChild(link);
  } else {
    const style = document.createElement("style");
    style.id = id;
    style.textContent = `@font-face{font-family:"${f.label.replace(/["\\]/g, "")}";src:url("${encodeURI(f.url)}");font-display:swap}`;
    document.head.appendChild(style);
  }
}

export function loadCustomFonts(): CustomFont[] {
  try {
    const v = JSON.parse(localStorage.getItem(CUSTOM_KEY) || "[]");
    return Array.isArray(v) ? v.filter((f) => f && isValidFontUrl(f.url)) : [];
  } catch {
    return [];
  }
}

export const fontOptions = [
  { id: "Thmanyah Sans", label: "ثمانية" },
  { id: "Tajawal", label: "تجوال" },
  { id: "Cairo", label: "القاهرة" },
  { id: "Almarai", label: "المراعي" },
  { id: "Noto Kufi Arabic", label: "كوفي" },
] as const;

export const fontScales = [
  { value: 0.9, label: "صغير جدًا" },
  { value: 1, label: "صغير" },
  { value: 1.1, label: "متوسط" },
  { value: 1.2, label: "كبير" },
  { value: 1.35, label: "كبير جدًا" },
] as const;

const STORAGE_KEY = "sultan-appearance";
const DEFAULTS = { family: "Thmanyah Sans", scale: 1 };

export const colorPresets = [
  { value: "#1D4ED8", label: "أزرق" },
  { value: "#0D9488", label: "أخضر مزرق" },
  { value: "#CA8A04", label: "ذهبي" },
  { value: "#9333EA", label: "بنفسجي" },
] as const;

export function applyPrimaryColor(color: string) {
  if (/^#[0-9A-Fa-f]{6}$/.test(color)) {
    const root = document.documentElement;
    root.style.setProperty("--primary", color);
    root.style.setProperty("--ring", color);
    root.style.setProperty("--sidebar-primary", color);
    root.style.setProperty("--chart-2", color);
  }
}

export type Appearance = { family: string; scale: number };

function apply(value: Appearance) {
  ensureBundledFonts();
  loadCustomFonts().forEach(registerCustomFont);
  const root = document.documentElement;
  root.style.setProperty(
    "--app-font-family",
    `"${value.family}", "Tajawal", system-ui, sans-serif`,
  );
  root.style.setProperty("--app-font-scale", String(value.scale));
}

export function useAppearance() {
  const [appearance, setAppearance] = useState<Appearance>(DEFAULTS);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as Partial<Appearance>;
        let scale = Number(parsed.scale) || DEFAULTS.scale;
        // الانتقال من الوضع المتوسط القديم إلى العرض المضغوط الافتراضي
        if (scale === 1.1) scale = DEFAULTS.scale;
        const next = { family: parsed.family ?? DEFAULTS.family, scale };
        setAppearance(next);
        apply(next);
        return;
      }
    } catch {
      /* ignore malformed stored value */
    }
    apply(DEFAULTS);
  }, []);

  const update = useCallback((patch: Partial<Appearance>) => {
    setAppearance((current) => {
      const next = { ...current, ...patch };
      apply(next);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  }, []);

  const step = useCallback((direction: 1 | -1) => {
    setAppearance((current) => {
      const values = fontScales.map((item) => item.value as number);
      const index = values.indexOf(current.scale);
      const safeIndex = index === -1 ? 1 : index;
      const nextIndex = Math.min(values.length - 1, Math.max(0, safeIndex + direction));
      const next = { ...current, scale: values[nextIndex] ?? current.scale };
      apply(next);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  }, []);

  const [customFonts, setCustomFonts] = useState<CustomFont[]>([]);
  useEffect(() => {
    setCustomFonts(loadCustomFonts());
  }, []);
  const addCustomFont = useCallback((label: string, url: string) => {
    const name = label.trim().slice(0, 40);
    if (!name || !isValidFontUrl(url.trim())) return false;
    const font = { id: String(Date.now()), label: name, url: url.trim() };
    const next = [...loadCustomFonts(), font];
    try {
      localStorage.setItem(CUSTOM_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable */
    }
    registerCustomFont(font);
    setCustomFonts(next);
    return true;
  }, []);
  const removeCustomFont = useCallback((id: string) => {
    const next = loadCustomFonts().filter((f) => f.id !== id);
    try {
      localStorage.setItem(CUSTOM_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable */
    }
    setCustomFonts(next);
  }, []);

  return { appearance, update, step, customFonts, addCustomFont, removeCustomFont };
}
