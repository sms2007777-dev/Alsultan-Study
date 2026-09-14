import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { GraduationCap, LockKeyhole, MailCheck, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { requestLoginOtp, checkOtpAllowed, recordOtpVerification } from "@/lib/auth.functions";
import { getPublicSchoolBranding } from "@/lib/branding.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "منصة السلطان الذكية | إدارة مدرسية متكاملة" },
    { name: "description", content: "منصة عربية آمنة لإدارة الحضور والسلوك والإحالات والتواصل المدرسي." },
    { property: "og:title", content: "منصة السلطان الذكية | إدارة مدرسية متكاملة" },
    { property: "og:description", content: "منصة عربية آمنة لإدارة الحضور والسلوك والإحالات والتواصل المدرسي." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: Index,
});

function Index() {
  
  const sendOtp = useServerFn(requestLoginOtp);
  const canVerify = useServerFn(checkOtpAllowed);
  const recordVerify = useServerFn(recordOtpVerification);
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
  const [branding, setBranding] = useState<{ name: string; logoUrl: string | null }>({ name: "منصة السلطان الذكية", logoUrl: null });
  const [activeEmail, setActiveEmail] = useState<string | null>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => { setActiveEmail(data.user?.email ?? null); });
    loadBranding().then(setBranding).catch(() => undefined);
  }, [loadBranding]);

  /** يمنع بقاء جلسة حساب سابق على الجهاز نفسه قبل بدء دخول جديد. */
  async function clearExistingSession() {
    const { data } = await supabase.auth.getUser();
    if (!data.user) return;
    await supabase.auth.signOut();
    queryClient.clear();
    setActiveEmail(null);
  }

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function requestCode(event?: FormEvent) {
    event?.preventDefault();
    if (!email.trim()) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await clearExistingSession();
      const result = await sendOtp({ data: { email: email.trim().toLowerCase() } });
      if (!result.ok) { setError(result.error); return; }
      setStep("code");
      setCooldown(60);
      setNotice("إذا كان البريد مسجلًا في المنصة فسيصلك رمز مكوّن من 6 أرقام خلال لحظات، وهو صالح لمدة 10 دقائق.");
    } catch {
      setError("تعذر إرسال رمز الدخول، حاول مرة أخرى");
    } finally { setBusy(false); }
  }

  async function verifyCode(event: FormEvent) {
    event.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const token = code.replace(/\D/g, "");
    if (token.length !== 6) { setError("أدخل الرمز المكوّن من 6 أرقام"); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      await clearExistingSession();
      const gate = await canVerify({ data: { email: cleanEmail } });
      if (!gate.allowed) { setError("تم إيقاف المحاولات مؤقتًا لمدة 15 دقيقة، حاول لاحقًا"); return; }
      const { data, error: verifyError } = await supabase.auth.verifyOtp({ email: cleanEmail, token, type: "email" });
      if (verifyError || !data.user) {
        const state = await recordVerify({ data: { email: cleanEmail, success: false } });
        setError(state.locked
          ? "تم إيقاف المحاولات مؤقتًا لمدة 15 دقيقة بسبب تكرار الرمز الخاطئ"
          : `الرمز غير صحيح أو منتهي الصلاحية، المحاولات المتبقية: ${state.remaining}`);
        setCode("");
        return;
      }
      await recordVerify({ data: { email: cleanEmail, success: true, userId: data.user.id } });
      queryClient.clear();
      // دخول بصفحة جديدة تمامًا حتى لا تبقى أي بيانات من حساب سابق في الذاكرة
      window.location.replace("/dashboard");
    } catch {
      setError("تعذر التحقق من الرمز، حاول مرة أخرى");
    } finally { setBusy(false); }
  }

  async function passwordLogin(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError("");
    await clearExistingSession();
    const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (authError) { setError("البريد الإلكتروني أو كلمة المرور غير صحيحة"); setBusy(false); return; }
    queryClient.clear();
    window.location.replace("/dashboard");
  }

  return <main dir="rtl" className="grid min-h-screen lg:grid-cols-[1.1fr_.9fr]">
    <section className="relative hidden overflow-hidden bg-primary p-12 text-primary-foreground lg:flex lg:flex-col lg:justify-between">
      <div className="absolute inset-0 opacity-10 school-pattern" />
      <div className="relative flex items-center gap-3"><BrandMark logoUrl={branding.logoUrl} dark/><div><p className="text-xl font-black">{branding.name}</p><p className="text-sm opacity-75">منصة السلطان الذكية</p></div></div>
      <div className="relative max-w-xl"><p className="mb-4 text-sm font-bold opacity-80">بيانات واضحة · قرارات أسرع · رعاية أفضل</p><h1 className="text-5xl font-black leading-tight">كل يوم دراسي<br/>في صورة واحدة.</h1><p className="mt-6 max-w-lg text-lg leading-8 opacity-80">إدارة الحضور والسلوك والإحالات والتواصل مع أولياء الأمور من مساحة عربية آمنة ومترابطة.</p></div>
      <div className="relative flex gap-6 text-sm opacity-80"><span className="flex items-center gap-2"><ShieldCheck className="size-4"/>صلاحيات دقيقة</span><span className="flex items-center gap-2"><LockKeyhole className="size-4"/>سجل أمني كامل</span></div>
    </section>
    <section className="flex items-center justify-center bg-background p-5 md:p-10">
      <div className="w-full max-w-md">
        <div className="mb-9 lg:hidden"><BrandMark logoUrl={branding.logoUrl}/><p className="mt-3 text-xl font-black">{branding.name}</p></div>
        <p className="text-sm font-semibold text-primary">مرحبًا بعودتك</p>
        <h2 className="mt-2 text-3xl font-black">تسجيل الدخول</h2>

        {activeEmail && <div className="mt-4 rounded-md border bg-muted/60 p-3 text-sm">
          <p className="font-semibold">يوجد حساب مفتوح على هذا الجهاز: {activeEmail}</p>
          <p className="mt-1 text-muted-foreground">تابع بحسابك أو أغلق الحساب المفتوح قبل الدخول ببريدك.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => window.location.replace("/dashboard")}>متابعة بهذا الحساب</Button>
            <Button size="sm" variant="outline" onClick={async () => { await clearExistingSession(); setStep("email"); setCode(""); setError(""); setNotice(""); }}>إغلاق الحساب والدخول بحساب آخر</Button>
          </div>
        </div>}

        {mode === "otp" ? <>
          <p className="mt-2 text-sm text-muted-foreground">أدخل بريدك المسجّل في المنصة ليصلك رمز دخول مكوّن من 6 أرقام.</p>
          {step === "email" ? <form onSubmit={requestCode}>
            <div className="mt-8"><Label htmlFor="email">البريد الإلكتروني</Label><Input id="email" type="email" autoComplete="email" value={email} onChange={(e)=>setEmail(e.target.value)} placeholder="name@school.edu.sa" className="mt-2 h-11" required/></div>
            <Button className="mt-6 h-11 w-full" disabled={busy}>{busy?"جارٍ الإرسال...":"إرسال رمز الدخول"}</Button>
          </form> : <form onSubmit={verifyCode}>
            <div className="mt-8"><Label htmlFor="code">رمز الدخول</Label><Input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e)=>setCode(e.target.value)} placeholder="------" className="mt-2 h-11 text-center text-lg tracking-[0.6em]" required/></div>
            <Button className="mt-6 h-11 w-full" disabled={busy}>{busy?"جارٍ التحقق...":"تأكيد الدخول"}</Button>
            <div className="mt-3 flex items-center justify-between text-sm">
              <button type="button" className="text-primary disabled:text-muted-foreground" disabled={cooldown>0||busy} onClick={()=>requestCode()}>{cooldown>0?`إعادة الإرسال بعد ${cooldown} ثانية`:"إعادة إرسال الرمز"}</button>
              <button type="button" className="text-muted-foreground" onClick={()=>{setStep("email");setCode("");setError("");setNotice("")}}>تغيير البريد</button>
            </div>
          </form>}
          {notice && <p className="mt-4 flex items-start gap-2 rounded-md bg-primary/10 p-3 text-sm text-primary"><MailCheck className="mt-0.5 size-4 shrink-0"/>{notice}</p>}
        </> : <form onSubmit={passwordLogin}>
          <p className="mt-2 text-sm text-muted-foreground">صفحة دخول موحّدة لجميع المستخدمين: أدخل بريدك المسجّل في المنصة وكلمة المرور.</p>
          <div className="mt-8 space-y-5">
            <div><Label htmlFor="admin-email">البريد الإلكتروني</Label><Input id="admin-email" type="email" autoComplete="email" value={email} onChange={(e)=>setEmail(e.target.value)} className="mt-2 h-11" required/></div>
            <div><Label htmlFor="password">كلمة المرور</Label><Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e)=>setPassword(e.target.value)} className="mt-2 h-11" required/></div>
          </div>
          <Button className="mt-6 h-11 w-full" disabled={busy}>{busy?"جارٍ التحقق...":"دخول آمن"}</Button>
        </form>}

        {error && <p className="mt-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}

        <div className="mt-6 space-y-2 border-t pt-5 text-sm">
          <button type="button" className="text-primary" onClick={()=>{setMode(mode==="otp"?"password":"otp");setError("");setNotice("");setStep("email");setCode("")}}>
            {mode==="otp"?"الدخول بالبريد وكلمة المرور":"نسيت كلمة المرور؟ الدخول برمز يصل إلى بريدك"}
          </button>
          <p className="text-muted-foreground">إن لم تعرف كلمة المرور استخدم رمز البريد الإلكتروني، وإن لم يكن بريدك مسجلًا تواصل مع المدير الرئيسي لتحديثه.</p>
        </div>
      </div>
    </section>
  </main>;
}

function BrandMark({ logoUrl, dark = false }: { logoUrl: string | null; dark?: boolean }) {
  return logoUrl
    ? <img src={logoUrl} alt="شعار المدرسة" className="size-14 rounded-md object-contain" />
    : <div className={`grid size-12 place-items-center rounded-md ${dark ? "border border-primary-foreground/30" : "bg-primary text-primary-foreground"}`}><GraduationCap/></div>;
}
