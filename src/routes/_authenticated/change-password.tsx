import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { changeMyPassword } from "@/lib/admin.functions";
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
  const change = useServerFn(changeMyPassword);
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError("");
    if (password.length < 8) return setError("يجب أن تتكون كلمة المرور من 8 أحرف على الأقل");
    if (password !== confirm) return setError("كلمتا المرور غير متطابقتين");
    setBusy(true);
    try {
      const result = await change({ data: { currentPassword, newPassword: password } });
      if (!result.ok) { setError(result.error); setBusy(false); return; }
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: result.email, password });
      if (signInError) { setError("تم تغيير كلمة المرور، سجّل الدخول من جديد."); setBusy(false); return; }
      navigate({ to: "/dashboard", replace: true });
    } catch {
      setError("تعذر تغيير كلمة المرور، حاول مرة أخرى");
      setBusy(false);
    }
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
