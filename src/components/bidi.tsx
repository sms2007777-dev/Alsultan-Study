import type { ReactNode } from "react";

/**
 * مكوّنات اتجاه النص للشاشة — تُستخدم أينما ظهر «X من Y» أو نسبة أو قوسان
 * فيهما أرقام داخل نص عربي، في المنصة كلها.
 *
 * لا تفرض dir="ltr" على عبارة عربية: ذلك يعكسها («33 من 11»). العزل بـ
 * <bdi> وحده يكفي؛ اتجاه العبارة يُشتق من أول حرف قوي فيها (من/ناتجًا).
 */

/** «11 من 33» أو «11 من 33 ناتجًا» بترتيب قراءة عربي صحيح */
export function Ratio({
  a,
  b,
  unit,
  className,
}: {
  a: number | string;
  b: number | string;
  unit?: string;
  className?: string;
}) {
  return (
    <bdi className={`tabular-nums ${className ?? ""}`}>
      {a} من {b}
      {unit ? ` ${unit}` : ""}
    </bdi>
  );
}

/** رقم مفرد معزول (تاريخ، هاتف، عدد) داخل جملة عربية */
export function Num({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <bdi dir="ltr" className={`tabular-nums ${className ?? ""}`}>
      {children}
    </bdi>
  );
}

/** «33.3%» — النسبة وحدها اتجاهها يسار ليمين فتُعزل كذلك */
export function Pct({
  value,
  className,
}: {
  value: number | string | null | undefined;
  className?: string;
}) {
  if (value === null || value === undefined || value === "—") return <>—</>;
  return (
    <bdi dir="ltr" className={`tabular-nums ${className ?? ""}`}>
      {value}%
    </bdi>
  );
}

/** عبارة بين قوسين معزولة حتى يحتضن القوسان محتواهما بالاتجاه الصحيح */
export function Paren({ children, className }: { children: ReactNode; className?: string }) {
  return <bdi className={className}>({children})</bdi>;
}
