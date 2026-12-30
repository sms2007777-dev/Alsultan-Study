import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Lock, LockKeyhole, Mail, MailCheck, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { requestLoginOtp, verifyLoginOtp } from "@/lib/auth.functions";
import { getPublicSchoolBranding } from "@/lib/branding.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SultanCrownIcon, SultanLogo } from "@/components/brand-logo";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "منصة السلطان المدرسية | إدارة مدرسية متكاملة" },
      {
        name: "description",
        content: "منصة عربية آمنة لإدارة الحضور والسلوك والإحالات والتواصل المدرسي.",
      },
      { property: "og:title", content: "منصة السلطان المدرسية | إدارة مدرسية متكاملة" },
      {
        property: "og:description",
        content: "منصة عربية آمنة لإدارة الحضور والسلوك والإحالات والتواصل المدرسي.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const sendOtp = useServerFn(requestLoginOtp);
  const verifyOtp = useServerFn(verifyLoginOtp);
  const loadBranding = useServerFn(getPublicSchoolBranding);

  const [mode, setMode] = useState<"otp" | "password">("password");
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [branding, setBranding] = useState<{ name: string; logoUrl: string | null }>({
    name: "منصة السلطان المدرسية",
    logoUrl: null,
  });
  const queryClient = useQueryClient();

  useEffect(() => {
    loadBranding()
      .then(setBranding)
      .catch(() => undefined);
  }, [loadBranding]);

  /** يمنع بقاء جلسة حساب سابق على الجهاز نفسه قبل بدء دخول جديد. */
  async function clearExistingSession() {
    const { data } = await supabase.auth.getUser();
    if (!data.user) return;
    await supabase.auth.signOut();
    queryClient.clear();
  }

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function requestCode(event?: FormEvent) {
    event?.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await clearExistingSession();
      const result = await sendOtp({ data: { email: email.trim().toLowerCase() } });
      if (!result.ok) {
        setError("تعذر إرسال رمز الدخول، حاول مرة أخرى");
        return;
      }
      setStep("code");
      setCooldown(60);
      setNotice(
        "إذا كان البريد مسجلًا في المنصة فسيصلك رمز مكوّن من 6 أرقام خلال لحظات، وهو صالح لمدة 10 دقائق.",
      );
    } catch {
      setError("تعذر إرسال رمز الدخول، حاول مرة أخرى");
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(event: FormEvent) {
    event.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const token = code.replace(/\D/g, "");
    if (token.length !== 6) {
      setError("أدخل الرمز المكوّن من 6 أرقام");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await clearExistingSession();
      const result = await verifyOtp({ data: { email: cleanEmail, token } });
      if (!result.ok) {
        setError("الرمز غير صحيح أو منتهي الصلاحية");
        setCode("");
        return;
      }
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: result.access_token,
        refresh_token: result.refresh_token,
      });
      if (sessionError) {
        setError("تعذر إنشاء الجلسة، حاول مرة أخرى");
        return;
      }
      queryClient.clear();
      // دخول بصفحة جديدة تمامًا حتى لا تبقى أي بيانات من حساب سابق في الذاكرة
      window.location.replace("/dashboard");
    } catch {
      setError("تعذر التحقق من الرمز، حاول مرة أخرى");
    } finally {
      setBusy(false);
    }
  }

  async function passwordLogin(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    await clearExistingSession();
    const { error: authError } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (authError) {
      setError("البريد الإلكتروني أو كلمة المرور غير صحيحة");
      setBusy(false);
      return;
    }
    queryClient.clear();
    window.location.replace("/dashboard");
  }

  return (
    <main
      dir="rtl"
      className="brand-login-layout relative flex min-h-screen flex-col overflow-hidden lg:grid lg:grid-cols-[1.08fr_.92fr]"
    >
      <section className="brand-login-story relative overflow-hidden bg-[image:var(--gradient-hero)] px-6 pb-20 pt-10 text-primary-foreground lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <div className="brand-login-crown-pattern absolute inset-0" aria-hidden="true" />
        <div className="absolute inset-x-0 top-0 h-52 bg-gradient-to-b from-card/10 to-transparent" />
        <div className="relative text-center lg:text-start">
          <div className="flex justify-center lg:justify-start">
            <BrandMark dark />
          </div>
          <p className="mt-3 text-sm font-bold opacity-80">{branding.name}</p>
        </div>
        <div className="relative hidden max-w-xl lg:block">
          <div className="brand-login-kicker mb-5 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold backdrop-blur">
            <span className="size-1.5 rounded-full bg-sidebar-primary" />
            بيانات واضحة · قرارات أسرع · رعاية أفضل
          </div>
          <h1 className="text-5xl font-black leading-tight xl:text-6xl">
            كل يوم دراسي
            <br />
            <span className="brand-login-title-accent">في صورة واحدة.</span>
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-8 opacity-75">
            إدارة الحضور والسلوك والإحالات والتواصل مع أولياء الأمور من مساحة عربية آمنة ومترابطة.
          </p>
        </div>
        <div className="relative hidden gap-6 text-sm opacity-80 lg:flex">
          <span className="flex items-center gap-2">
            <ShieldCheck className="size-4" />
            صلاحيات دقيقة
          </span>
          <span className="flex items-center gap-2">
            <LockKeyhole className="size-4" />
            سجل أمني كامل
          </span>
        </div>
      </section>
      <section className="brand-login-form relative -mt-12 flex flex-1 items-start justify-center rounded-t-[2.5rem] border-t border-[#C9A227]/60 bg-white px-5 pb-10 pt-8 shadow-[0_-18px_50px_-20px_rgb(8_31_82/45%)] md:p-10 lg:mt-0 lg:items-center lg:rounded-none lg:border-t-0 lg:bg-transparent lg:shadow-none">
        <SultanCrownIcon className="pointer-events-none absolute -bottom-16 -left-16 h-80 w-auto opacity-[.07] lg:hidden" />
        
        <div className="brand-login-card relative w-full max-w-[26rem] bg-white lg:rounded-3xl lg:border lg:border-[#C9A227]/55 lg:p-7 lg:shadow-[var(--shadow-overlay)]">
          <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-1.5 text-xs font-bold text-secondary-foreground">
            <span className="size-1.5 rounded-full bg-primary" />
            مرحبًا بعودتك
          </div>
          <h2 className="mt-3 text-3xl font-black md:text-4xl">تسجيل الدخول</h2>

          {mode === "otp" ? (
            <>
              <p className="mt-2 text-sm text-muted-foreground">
                أدخل بريدك المسجّل في المنصة ليصلك رمز دخول مكوّن من 6 أرقام.
              </p>
              {step === "email" ? (
                <form onSubmit={requestCode}>
                  <div className="mt-8">
                    <Label htmlFor="email">البريد الإلكتروني</Label>
                    <div className="relative mt-2">
                      <Mail className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-[#0E8C86]" />
                    <Input
                      id="email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@school.edu.sa"
                      className="brand-login-input h-12 bg-white ps-11"
                      required
                    />
                    </div>
                  </div>
                  <Button className="brand-login-submit mt-6 h-12 w-full" disabled={busy}>
                    {busy ? "جارٍ الإرسال..." : "إرسال رمز الدخول"}
                  </Button>
                </form>
              ) : (
                <form onSubmit={verifyCode}>
                  <div className="mt-8">
                    <Label htmlFor="code">رمز الدخول</Label>
                    <Input
                      id="code"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="------"
                      className="brand-login-input mt-2 h-12 bg-white text-center text-lg tracking-[0.6em]"
                      required
                    />
                  </div>
                  <Button className="brand-login-submit mt-6 h-12 w-full" disabled={busy}>
                    {busy ? "جارٍ التحقق..." : "تأكيد الدخول"}
                  </Button>
                  <div className="mt-3 flex items-center justify-between text-sm">
                    <button
                      type="button"
                      className="text-primary disabled:text-muted-foreground"
                      disabled={cooldown > 0 || busy}
                      onClick={() => requestCode()}
                    >
                      {cooldown > 0 ? `إعادة الإرسال بعد ${cooldown} ثانية` : "إعادة إرسال الرمز"}
                    </button>
                    <button
                      type="button"
                      className="text-muted-foreground"
                      onClick={() => {
                        setStep("email");
                        setCode("");
                        setError("");
                        setNotice("");
                      }}
                    >
                      تغيير البريد
                    </button>
                  </div>
                </form>
              )}
              {notice && (
                <p className="mt-4 flex items-start gap-2 rounded-md bg-primary/10 p-3 text-sm text-primary">
                  <MailCheck className="mt-0.5 size-4 shrink-0" />
                  {notice}
                </p>
              )}
            </>
          ) : (
            <form onSubmit={passwordLogin}>
              <p className="mt-2 text-sm text-muted-foreground">
                صفحة دخول موحّدة لجميع المستخدمين: أدخل بريدك المسجّل في المنصة وكلمة المرور.
              </p>
              <div className="mt-8 space-y-5">
                <div>
                  <Label htmlFor="admin-email">البريد الإلكتروني</Label>
                  <div className="relative mt-2">
                    <Mail className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-[#0E8C86]" />
                  <Input
                    id="admin-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="brand-login-input h-12 bg-white ps-11"
                    required
                  />
                  </div>
                </div>
                <div>
                  <Label htmlFor="password">كلمة المرور</Label>
                  <div className="relative mt-2">
                    <Lock className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-[#0E8C86]" />
                  <Input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="brand-login-input h-12 bg-white ps-11"
                    required
                  />
                  </div>
                </div>
              </div>
              <Button className="brand-login-submit mt-6 h-12 w-full" disabled={busy}>
                {busy ? "جارٍ التحقق..." : "دخول آمن"}
              </Button>
            </form>
          )}

          {error && (
            <p className="mt-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </p>
          )}

          <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            أو
            <span className="h-px flex-1 bg-border" />
          </div>
          <Button
            type="button"
            variant="outline"
            className="h-12 w-full border-[#0E2F74]/35 bg-white font-bold text-[#0E2F74] hover:bg-[#EEF4FB]"
            disabled={busy}
            onClick={() => {
              window.location.href = "/api/public/sso/sultan/start";
            }}
          >
            <ShieldCheck /> الدخول بحساب منصة السلطان المدرسية
          </Button>

          <div className="mt-7 space-y-2 border-t border-border/70 pt-5 text-sm">
            <button
              type="button"
              className="text-primary"
              onClick={() => {
                setMode(mode === "otp" ? "password" : "otp");
                setError("");
                setNotice("");
                setStep("email");
                setCode("");
              }}
            >
              {mode === "otp"
                ? "الدخول بالبريد وكلمة المرور"
                : "نسيت كلمة المرور؟ الدخول برمز يصل إلى بريدك"}
            </button>
            <p className="text-muted-foreground">
              إن لم تعرف كلمة المرور استخدم رمز البريد الإلكتروني، وإن لم يكن بريدك مسجلًا تواصل مع
              المدير الرئيسي لتحديثه.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}

function BrandMark({ dark = false }: { dark?: boolean }) {
  return <SultanLogo variant={dark ? "dark" : "light"} className="h-24 text-lg sm:h-28" />;
}
