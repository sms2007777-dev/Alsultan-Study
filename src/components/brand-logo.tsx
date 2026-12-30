import { cn } from "@/lib/utils";

/** الشعار الجديد: تاج أزرق فاتح بأعمدة بيانية كحلية ونقطة فيروزية وشريط ذهبي. */
export function SultanCrownIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 214" role="img" aria-label="شعار منصة السلطان المدرسية" className={className}>
      <defs>
        <linearGradient id="sultan-crown-gold" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#E3B959" />
          <stop offset=".55" stopColor="#C9A227" />
          <stop offset="1" stopColor="#9A7418" />
        </linearGradient>
      </defs>
      <circle cx="168" cy="26" r="15" fill="#2EC4C6" />
      <path d="M28 152V74l48 38 44-62 44 62 48-38v78c0 8-6 14-14 14H42c-8 0-14-6-14-14Z" fill="#759BFE" stroke="#759BFE" strokeWidth="10" strokeLinejoin="round" />
      <rect x="66" y="118" width="18" height="34" rx="9" fill="#0B1F4D" />
      <rect x="111" y="102" width="18" height="50" rx="9" fill="#0B1F4D" />
      <rect x="156" y="86" width="18" height="66" rx="9" fill="#0B1F4D" />
      <rect x="24" y="178" width="192" height="20" rx="10" fill="url(#sultan-crown-gold)" />
    </svg>
  );
}

export function SultanLogo({
  variant = "dark",
  iconOnly = false,
  className,
}: {
  /** dark: للخلفيات الكحلية (نص أبيض) — light: للخلفيات الفاتحة (نص كحلي) */
  variant?: "dark" | "light";
  iconOnly?: boolean;
  className?: string;
}) {
  if (iconOnly) return <SultanCrownIcon className={cn("h-11 w-auto shrink-0", className)} />;
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-3", className)} aria-label="منصة السلطان المدرسية">
      <SultanCrownIcon className="h-full w-auto shrink-0" />
      <span className="flex flex-col justify-center leading-[1.05]">
        <span className={cn("text-[1.55em] font-black tracking-tight", variant === "dark" ? "text-white" : "text-[#0E2F74]")}>السلطان</span>
        <span className="text-[1.55em] font-black tracking-tight text-[#2EC4C6]">المدرسية</span>
      </span>
    </span>
  );
}
