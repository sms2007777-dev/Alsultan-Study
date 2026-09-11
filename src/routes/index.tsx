import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { GraduationCap, LockKeyhole, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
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
  const navigate = useNavigate();
  const [email,setEmail]=useState(""); const [password,setPassword]=useState(""); const [error,setError]=useState(""); const [message,setMessage]=useState(""); const [busy,setBusy]=useState(false); const [forgot,setForgot]=useState(false);
  useEffect(()=>{ supabase.auth.getUser().then(({data})=>{ if(data.user) navigate({to:"/dashboard",replace:true}); }); },[navigate]);
  async function submit(event:FormEvent){ event.preventDefault(); setBusy(true); setError(""); const {error:authError}=await supabase.auth.signInWithPassword({email,password}); if(authError){setError("البريد الإلكتروني أو كلمة المرور غير صحيحة");setBusy(false);return;} navigate({to:"/dashboard",replace:true}); }
  async function resetPassword(){ if(!email.trim()){setError("أدخل البريد الإلكتروني أولًا");return;} setBusy(true);setError("");const {error:resetError}=await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo:`${window.location.origin}/reset-password`});setBusy(false);if(resetError){setError("تعذر إرسال الرابط، حاول مرة أخرى لاحقًا");return;}setMessage("إذا كان البريد مسجلًا فسيصلك رابط آمن لتعيين كلمة مرور جديدة."); }
  return <main dir="rtl" className="grid min-h-screen lg:grid-cols-[1.1fr_.9fr]">
    <section className="relative hidden overflow-hidden bg-primary p-12 text-primary-foreground lg:flex lg:flex-col lg:justify-between">
      <div className="absolute inset-0 opacity-10 school-pattern" />
      <div className="relative flex items-center gap-3"><div className="grid size-12 place-items-center rounded-md border border-primary-foreground/30"><GraduationCap/></div><div><p className="text-xl font-black">منصة السلطان الذكية</p><p className="text-sm opacity-75">نظام الإدارة المدرسية</p></div></div>
      <div className="relative max-w-xl"><p className="mb-4 text-sm font-bold opacity-80">بيانات واضحة · قرارات أسرع · رعاية أفضل</p><h1 className="text-5xl font-black leading-tight">كل يوم دراسي<br/>في صورة واحدة.</h1><p className="mt-6 max-w-lg text-lg leading-8 opacity-80">إدارة الحضور والسلوك والإحالات والتواصل مع أولياء الأمور من مساحة عربية آمنة ومترابطة.</p></div>
      <div className="relative flex gap-6 text-sm opacity-80"><span className="flex items-center gap-2"><ShieldCheck className="size-4"/>صلاحيات دقيقة</span><span className="flex items-center gap-2"><LockKeyhole className="size-4"/>سجل أمني كامل</span></div>
    </section>
    <section className="flex items-center justify-center bg-background p-5 md:p-10"><form onSubmit={submit} className="w-full max-w-md">
      <div className="mb-9 lg:hidden"><div className="mb-3 grid size-12 place-items-center rounded-md bg-primary text-primary-foreground"><GraduationCap/></div><p className="text-xl font-black">منصة السلطان الذكية</p></div>
      <p className="text-sm font-semibold text-primary">مرحبًا بعودتك</p><h2 className="mt-2 text-3xl font-black">{forgot?"استعادة كلمة المرور":"تسجيل الدخول"}</h2><p className="mt-2 text-sm text-muted-foreground">{forgot?"سنرسل رابطًا آمنًا إلى بريدك المسجل.":"استخدم بريدك الإلكتروني المدرسي للوصول إلى حسابك."}</p>
      <div className="mt-8 space-y-5"><div><Label htmlFor="email">البريد الإلكتروني</Label><Input id="email" type="email" autoComplete="email" value={email} onChange={(e)=>setEmail(e.target.value)} placeholder="name@school.edu.sa" className="mt-2 h-11" required/></div>{!forgot&&<div><Label htmlFor="password">كلمة المرور</Label><Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e)=>setPassword(e.target.value)} className="mt-2 h-11" required/></div>}</div>
      {error&&<p className="mt-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}{message&&<p className="mt-4 rounded-md bg-secondary p-3 text-sm text-secondary-foreground">{message}</p>}{forgot?<Button type="button" onClick={resetPassword} className="mt-6 h-11 w-full" disabled={busy}>{busy?"جارٍ الإرسال...":"إرسال رابط التعيين"}</Button>:<Button className="mt-6 h-11 w-full" disabled={busy}>{busy?"جارٍ التحقق...":"دخول آمن"}</Button>}<Button type="button" variant="link" className="mt-2 w-full" onClick={()=>{setForgot(!forgot);setError("");setMessage("");}}>{forgot?"العودة لتسجيل الدخول":"نسيت كلمة المرور؟"}</Button>
    </form></section>
  </main>;
}