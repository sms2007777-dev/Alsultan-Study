import { toast } from "sonner";

export type ActionSummary = { label: string; value?: string | number | null | undefined }[];

function formatSummary(summary?: ActionSummary) {
  if (!summary) return undefined;
  const parts = summary
    .filter((s) => s.value !== null && s.value !== undefined && String(s.value).trim() !== "")
    .map((s) => `${s.label}: ${s.value}`);
  return parts.length ? parts.join(" • ") : undefined;
}

export function notifySuccess(message: string, summary?: ActionSummary) {
  const description = formatSummary(summary);
  toast.success(`✓ ${message}`, {
    description,
    duration: description ? 7000 : 4000,
    closeButton: true,
  });
}

/** استخراج سبب الخطأ بلغة مفهومة من أي نوع خطأ (بما فيها أخطاء قاعدة البيانات) */
export function errorReason(e: unknown): string | undefined {
  const msg = (e as { message?: unknown } | null)?.message;
  if (typeof msg !== "string" || !msg.trim()) return undefined;
  if (/row-level security/i.test(msg))
    return "ليست لديك صلاحية التسجيل لهذا الطالب — يجب أن يكون الفصل مسندًا لحسابك أو أن تكون من الإدارة.";
  if (/Failed to fetch|NetworkError|Load failed/i.test(msg))
    return "تعذر الاتصال بالخادم، تحقق من الإنترنت ثم أعد المحاولة.";
  if (/Importing a module script failed|dynamically imported module/i.test(msg))
    return "تم تحديث المنصة، أعد تحميل الصفحة ثم حاول مرة أخرى.";
  return msg;
}

export function notifyError(message?: string, detail?: string, retry?: () => void | Promise<void>) {
  toast.error(`⚠ ${message || "تعذر حفظ العملية"}`, {
    description: detail || "لم يتم حفظ البيانات، يرجى المحاولة مرة أخرى.",
    duration: 10000,
    closeButton: true,
    action: retry
      ? {
          label: "إعادة المحاولة",
          onClick: () => {
            void retry();
          },
        }
      : undefined,
  });
}

const inflight = new Set<string>();

export type RunActionOptions<T> = {
  /** معرف فريد للعملية لمنع الحفظ المكرر */
  key: string;
  /** رسالة النجاح، تظهر فقط بعد تأكيد قاعدة البيانات */
  success: string;
  /** رسالة الخطأ الافتراضية */
  error?: string;
  /** ملخص العملية داخل رسالة التأكيد */
  summary?: ActionSummary | ((result: T) => ActionSummary);
  /** يمنع إظهار رسالة النجاح (عند الحاجة لرسالة مخصصة) */
  silentSuccess?: boolean;
};

/**
 * تنفيذ عملية مع تأكيد موحد:
 * - منع التكرار عبر مفتاح العملية
 * - رسالة نجاح فقط بعد استجابة مؤكدة من قاعدة البيانات
 * - رسالة فشل مع زر إعادة المحاولة دون فقدان بيانات المستخدم
 */
export async function runAction<T>(
  options: RunActionOptions<T>,
  fn: () => Promise<T>,
): Promise<{ ok: true; data: T } | { ok: false; error: unknown }> {
  if (inflight.has(options.key)) {
    toast.info("جارٍ تنفيذ العملية…", { description: "يرجى الانتظار حتى اكتمال العملية السابقة." });
    return { ok: false, error: new Error("duplicate") };
  }
  inflight.add(options.key);
  try {
    const data = await fn();
    if (!options.silentSuccess) {
      const summary =
        typeof options.summary === "function" ? options.summary(data) : options.summary;
      notifySuccess(options.success, summary);
    }
    return { ok: true, data };
  } catch (e) {
    notifyError(
      options.error || "تعذر حفظ العملية",
      e instanceof Error ? e.message : undefined,
      () => {
        void runAction(options, fn);
      },
    );
    return { ok: false, error: e };
  } finally {
    inflight.delete(options.key);
  }
}
