import { createFileRoute } from "@tanstack/react-router";
import { readBehaviorShare } from "@/lib/behavior-card.functions";
import { buildBehaviorCardReport } from "@/lib/behavior-card-report";
export const Route = createFileRoute("/behavior-card/$token")({
  headers: () => ({
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow, noarchive",
    "Referrer-Policy": "no-referrer",
  }),
  loader: async ({ params }) =>
    /^[a-f0-9]{64}$/.test(params.token) ? readBehaviorShare({ data: params.token }) : null,
  head: () => ({
    meta: [
      { title: "بطاقة متابعة السلوك | منصة السلطان الذكية" },
      { name: "description", content: "بطاقة متابعة سلوكية خاصة بولي الأمر." },
      { property: "og:title", content: "بطاقة متابعة السلوك" },
      { property: "og:description", content: "بطاقة متابعة سلوكية خاصة بولي الأمر." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow,noarchive" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: SharedBehaviorCard,
});
function SharedBehaviorCard() {
  const snapshot = Route.useLoaderData();
  if (!snapshot)
    return (
      <main dir="rtl" className="p-8 text-center">
        <h1 className="text-xl font-bold">الرابط غير متاح</h1>
        <p className="mt-3 text-muted-foreground">
          انتهت صلاحية الرابط أو تم إلغاؤه؛ تواصل مع المدرسة.
        </p>
      </main>
    );
  return (
    <iframe
      title="بطاقة متابعة السلوك"
      className="min-h-screen w-full border-0"
      style={{ height: "100dvh" }}
      sandbox="allow-same-origin"
      srcDoc={buildBehaviorCardReport(snapshot)}
    />
  );
}
