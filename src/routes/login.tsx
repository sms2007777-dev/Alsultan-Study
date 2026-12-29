import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { finishSultanSso } from "@/lib/sultan-sso.functions";
import { Button } from "@/components/ui/button";

type Search = { sso?: string | undefined; sso_error?: string | undefined };

export const Route = createFileRoute("/login")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): Search => ({
    sso: typeof s["sso"] === "string" ? s["sso"] : undefined,
    sso_error: typeof s["sso_error"] === "string" ? s["sso_error"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "الدخول بحساب منصة السلطان المدرسية" },
      { name: "description", content: "تسجيل الدخول الموحد عبر حساب منصة السلطان المدرسية." },
      { property: "og:title", content: "الدخول بحساب منصة السلطان المدرسية" },
      {
        property: "og:description",
        content: "تسجيل الدخول الموحد عبر حساب منصة السلطان المدرسية.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LoginPage,
});

const errors: Record<string, string> = {
  denied: "تم إلغاء الدخول من منصة السلطان المدرسية.",
  state: "انتهت صلاحية طلب الدخول، حاول مرة أخرى.",
  inactive: "هذا الحساب موقوف، تواصل مع المدير الرئيسي.",
  start: "تعذر الاتصال بمنصة السلطان المدرسية حاليًا.",
  callback: "تعذر إكمال الدخول عبر منصة السلطان المدرسية.",
  session: "تعذر إنشاء الجلسة، حاول مرة أخرى.",
};

function LoginPage() {
  const { sso, sso_error } = Route.useSearch();
  const finish = useServerFn(finishSultanSso);
  const [error, setError] = useState(sso_error ? (errors[sso_error] ?? errors["callback"]) : "");

  useEffect(() => {
    if (sso_error) return;
    if (sso === "sultan") {
      window.location.href = "/api/public/sso/sultan/start";
      return;
    }
    if (sso === "complete") {
      finish()
        .then(async (res) => {
          if (!res.ok) {
            setError(errors["session"]!);
            return;
          }
          const { error: e } = await supabase.auth.setSession({
            access_token: res.access_token,
            refresh_token: res.refresh_token,
          });
          if (e) {
            setError(errors["session"]!);
            return;
          }
          window.location.replace("/dashboard");
        })
        .catch(() => setError(errors["session"]!));
      return;
    }
    window.location.replace("/");
  }, [sso, sso_error, finish]);

  return (
    <main dir="rtl" className="flex min-h-screen items-center justify-center bg-background p-6">
      <div className="w-full max-w-sm rounded-2xl border bg-card p-6 text-center shadow-sm">
        {error ? (
          <>
            <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>
            <div className="mt-4 flex flex-col gap-2">
              <Button
                onClick={() => {
                  window.location.href = "/api/public/sso/sultan/start";
                }}
              >
                إعادة المحاولة
              </Button>
              <Button variant="outline" asChild>
                <Link to="/">صفحة الدخول</Link>
              </Button>
            </div>
          </>
        ) : (
          <p className="font-bold">جارٍ الدخول عبر منصة السلطان المدرسية…</p>
        )}
      </div>
    </main>
  );
}
