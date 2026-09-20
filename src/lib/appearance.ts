import { useCallback, useEffect, useState } from "react";

export const fontOptions = [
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
const DEFAULTS = { family: "Tajawal", scale: 1 };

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
  const root = document.documentElement;
  root.style.setProperty("--app-font-family", `"${value.family}", "Tajawal", system-ui, sans-serif`);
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
    } catch { /* ignore malformed stored value */ }
    apply(DEFAULTS);
  }, []);

  const update = useCallback((patch: Partial<Appearance>) => {
    setAppearance((current) => {
      const next = { ...current, ...patch };
      apply(next);
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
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
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
      return next;
    });
  }, []);

  return { appearance, update, step };
}
