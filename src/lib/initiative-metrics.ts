/** حسابات المبادرات: كل النسب محصورة بين 0 و100 حتى تكون مفهومة وقابلة للمقارنة. */
export type Better = "up" | "down";

export function initiativeMetricKeys(domain: string, includeViolations = true): string[] {
  if (domain === "teacher_impact") return ["teacherEntries", "teacherCoverage", "studentReach"];
  if (domain === "positive") return ["positive", "badges"];
  if (domain === "tanafas") return ["tanafas"];
  if (domain === "discipline")
    return includeViolations ? ["absence", "late", "violations"] : ["absence", "late"];
  return [];
}

export const clampPct = (v: number) => Math.max(0, Math.min(100, Number.isFinite(v) ? v : 0));

/** نسبة من إجمالي (0–100). */
export function ratePct(count: number, total: number) {
  return total > 0 ? clampPct((count / total) * 100) : 0;
}

/** Match execution's school-day count using the immediately preceding school days. */
export function automaticBaseline(
  evalStart: string,
  evalEnd: string,
  excluded = new Set<string>(),
) {
  const start = new Date(`${evalStart}T00:00:00Z`);
  const end = new Date(`${evalEnd}T00:00:00Z`);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end < start) {
    throw new Error("تأكد من تاريخ بداية التنفيذ ونهاية التقييم");
  }
  const isSchoolDay = (d: Date) =>
    d.getUTCDay() <= 4 && !excluded.has(d.toISOString().slice(0, 10));
  let length = 0;
  for (const d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1))
    if (isSchoolDay(d)) length++;
  const baseEnd = new Date(start);
  baseEnd.setUTCDate(baseEnd.getUTCDate() - 1);
  while (!isSchoolDay(baseEnd)) baseEnd.setUTCDate(baseEnd.getUTCDate() - 1);
  const baseStart = new Date(baseEnd);
  let found = 1;
  while (found < length) {
    baseStart.setUTCDate(baseStart.getUTCDate() - 1);
    if (isSchoolDay(baseStart)) found++;
  }
  return {
    baseStart: baseStart.toISOString().slice(0, 10),
    baseEnd: baseEnd.toISOString().slice(0, 10),
  };
}

/** Daily student coverage, not cumulative reach over unequal observed periods. */
export function dailyStudentRate(
  rows: { student_id: string; date: string }[],
  students: number,
  days: number,
) {
  return ratePct(new Set(rows.map((r) => `${r.student_id}|${r.date}`)).size, students * days);
}

/** Positive coverage includes active badge awards, counting a student only once per day. */
export function positiveActivitySummary(
  behaviors: { student_id: string; date: string }[],
  badges: { student_id: string; date: string; status: string }[],
  studentIds: Set<string>,
  days: string[],
) {
  const eligible = new Set(days);
  const rows = [...behaviors, ...badges.filter((r) => r.status !== "revoked")].filter(
    (r) => studentIds.has(r.student_id) && eligible.has(r.date),
  );
  return {
    count: rows.length,
    rate: dailyStudentRate(rows, studentIds.size, eligible.size),
    daily: days.map((date) => ({ date, count: rows.filter((r) => r.date === date).length })),
  };
}

/** Exclusions affect only violations, including their denominator, never other metrics. */
export function violationSummary(
  rows: { student_id: string; date: string }[],
  days: string[],
  students: number,
  excluded: string[] = [],
) {
  const allowed = new Set(days.filter((d) => !excluded.includes(d)));
  const kept = rows.filter((r) => allowed.has(r.date));
  return {
    count: kept.length,
    rate: dailyStudentRate(kept, students, allowed.size),
    days: allowed.size,
    daily: days.map((date) => ({
      date,
      count: rows.filter((r) => r.date === date).length,
      excluded: !allowed.has(date),
    })),
  };
}

/** Compare recording volume by daily average, bounded without truncating either average. */
export function violationRecordImprovement(before: number, after: number) {
  return Math.max(before, after) > 0 ? ((before - after) / Math.max(before, after)) * 100 : 0;
}

export function pairComparisonDays<T extends { date: string }>(before: T[], after: T[]) {
  return Array.from({ length: Math.max(before.length, after.length) }, (_, i) => ({
    before: before[i] ?? null,
    after: after[i] ?? null,
  }));
}

/**
 * نسبة التحسن بين -100 و+100:
 * - للمؤشرات السلبية (غياب/تأخر/مخالفات): الانخفاض كنسبة من القيمة السابقة، والارتفاع كنسبة من المساحة المتبقية حتى 100.
 * - للمؤشرات الإيجابية: الارتفاع كنسبة من الفجوة المتبقية حتى 100٪، والانخفاض كنسبة من القيمة السابقة.
 */
export function improvementPct(before: number, after: number, better: Better) {
  const b = clampPct(before),
    a = clampPct(after);
  if (Math.abs(a - b) < 1e-9) return 0;
  let v: number;
  if (better === "down") v = a < b ? ((b - a) / b) * 100 : -((a - b) / (100 - b || 1)) * 100;
  else v = a > b ? ((a - b) / (100 - b || 1)) * 100 : -((b - a) / (b || 1)) * 100;
  return Math.max(-100, Math.min(100, v));
}

export function statusOf(improvement: number): "improved" | "declined" | "flat" {
  if (Math.abs(improvement) < 1) return "flat";
  return improvement > 0 ? "improved" : "declined";
}

/** مخطط دائري (حلقة) بصيغة SVG يعمل في الشاشة والطباعة. */
export function donutSvg(value: number, color: string, track: string, label = "", size = 96) {
  const v = clampPct(value),
    r = 38,
    c = 2 * Math.PI * r,
    dash = (v / 100) * c;
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" role="img" aria-label="${label} ${v.toFixed(1)}%"><circle cx="50" cy="50" r="${r}" fill="none" stroke="${track}" stroke-width="14"/><circle cx="50" cy="50" r="${r}" fill="none" stroke="${color}" stroke-width="14" stroke-dasharray="${dash} ${c - dash}" transform="rotate(-90 50 50)" stroke-linecap="butt"/><text x="50" y="${label ? 50 : 56}" text-anchor="middle" font-size="17" font-weight="700" fill="currentColor">${v.toFixed(1)}%</text>${label ? `<text x="50" y="68" text-anchor="middle" font-size="11" fill="currentColor" opacity="0.7">${label}</text>` : ""}</svg>`;
}

/** مخطط دائري لتوزيع عدة أجزاء (مثل: تحسن/ثابت/تراجع). */
export function pieSvg(parts: { value: number; color: string }[], size = 120) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  if (!total)
    return `<svg width="${size}" height="${size}" viewBox="0 0 100 100"><circle cx="50" cy="50" r="45" fill="#e5e7eb"/></svg>`;
  let angle = -Math.PI / 2;
  const paths = parts
    .filter((p) => p.value > 0)
    .map((p) => {
      const frac = p.value / total;
      if (frac >= 0.9999) return `<circle cx="50" cy="50" r="45" fill="${p.color}"/>`;
      const a2 = angle + frac * 2 * Math.PI;
      const x1 = 50 + 45 * Math.cos(angle),
        y1 = 50 + 45 * Math.sin(angle),
        x2 = 50 + 45 * Math.cos(a2),
        y2 = 50 + 45 * Math.sin(a2);
      const d = `M50 50 L${x1} ${y1} A45 45 0 ${frac > 0.5 ? 1 : 0} 1 ${x2} ${y2} Z`;
      angle = a2;
      return `<path d="${d}" fill="${p.color}" stroke="#fff" stroke-width="1"/>`;
    })
    .join("");
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100">${paths}</svg>`;
}
