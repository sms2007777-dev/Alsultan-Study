import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { LockKeyhole } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/change-password")({
  head: () => ({ meta: [
    { title: "تغيير كلمة المرور | منصة السلطان الذكية" },
    { name: "description", content: "تحديث كلمة مرور حساب منصة السلطان الذكية بأمان." },
    { property: "og:title", content: "تغيير كلمة المرور | منصة السلطان الذكية" },
    { property: "og:description", content: "تحديث كلمة مرور حساب منصة السلطان الذكية بأمان." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ChangePassword,
});

function ChangePassword() {
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError("");
    if (password.length < 8) return setError("يجب أن تتكون كلمة المرور من 8 أحرف على الأقل");
    if (password !== confirm) return setError("كلمتا المرور غير متطابقتين");
    setBusy(true);
    const { data: auth } = await supabase.auth.getUser();
    const { error: updateError } = await supabase.auth.updateUser({ password, current_password: currentPassword });
    if (updateError) {
      const code = (updateError as { code?: string }).code ?? "";
      const raw = updateError.message ?? "";
      let text = "تعذر تغيير كلمة المرور. تحقق من كلمة المرور الحالية.";
      if (code === "same_password" || raw.includes("should be different")) text = "كلمة المرور الجديدة يجب أن تختلف عن الحالية.";
      else if (raw.includes("weak") || raw.includes("pwned") || code === "weak_password") text = "كلمة المرور ضعيفة أو مسربة سابقًا، اختر كلمة أقوى (أحرف وأرقام ورموز).";
      else if (raw.includes("at least") || code === "weak_password_length") text = "كلمة المرور قصيرة جدًا.";
      else if (code === "session_not_found" || raw.includes("session")) text = "انتهت الجلسة، سجّل الدخول مرة أخرى ثم أعد المحاولة.";
      setError(text); setBusy(false); return;
    }
    if (auth.user) await supabase.from("profiles").update({ must_change_password: false }).eq("id", auth.user.id);
    navigate({ to: "/dashboard", replace: true });
  }
  return <main dir="rtl" className="grid min-h-screen place-items-center bg-background p-4">
    <form onSubmit={submit} className="w-full max-w-md rounded-lg border bg-card p-8 shadow-sm">
      <div className="mb-7 flex size-12 items-center justify-center rounded-md bg-primary text-primary-foreground"><LockKeyhole /></div>
      <h1 className="text-2xl font-bold">أنشئ كلمة مرور جديدة</h1>
      <p className="mt-2 text-sm text-muted-foreground">هذه الخطوة إلزامية لحماية حسابك عند أول دخول.</p>
      <div className="mt-7 space-y-4">
        <div><Label htmlFor="current">كلمة المرور المؤقتة</Label><Input id="current" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required className="mt-2" /></div>
        <div><Label htmlFor="password">كلمة المرور الجديدة</Label><Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required className="mt-2" /></div>
        <div><Label htmlFor="confirm">تأكيد كلمة المرور</Label><Input id="confirm" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required className="mt-2" /></div>
      </div>
      {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
      <Button className="mt-6 w-full" disabled={busy}>{busy ? "جارٍ الحفظ..." : "حفظ والمتابعة"}</Button>
    </form>
  </main>;
}
