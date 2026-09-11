import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { KeyRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [
    { title: "تعيين كلمة المرور | منصة السلطان الذكية" },
    { name: "description", content: "تعيين كلمة مرور جديدة لحساب منصة السلطان الذكية." },
    { property: "og:title", content: "تعيين كلمة المرور | منصة السلطان الذكية" },
    { property: "og:description", content: "تعيين كلمة مرور جديدة لحساب منصة السلطان الذكية." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setError("");
    if (password.length < 8) return setError("يجب ألا تقل كلمة المرور عن 8 أحرف");
    if (password !== confirm) return setError("كلمتا المرور غير متطابقتين");
    setBusy(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) { setError("انتهت صلاحية الرابط أو تعذر تحديث كلمة المرور"); setBusy(false); return; }
    navigate({ to: "/dashboard", replace: true });
  }
  return <main dir="rtl" className="grid min-h-screen place-items-center bg-background p-4"><form onSubmit={submit} className="w-full max-w-md rounded-lg border bg-card p-8 shadow-sm"><div className="mb-6 grid size-12 place-items-center rounded-md bg-primary text-primary-foreground"><KeyRound /></div><h1 className="text-2xl font-black">تعيين كلمة مرور جديدة</h1><p className="mt-2 text-sm text-muted-foreground">اختر كلمة قوية خاصة بحسابك.</p><div className="mt-7 space-y-4"><div><Label htmlFor="password">كلمة المرور الجديدة</Label><Input id="password" type="password" value={password} onChange={(event)=>setPassword(event.target.value)} className="mt-2" required /></div><div><Label htmlFor="confirm">تأكيد كلمة المرور</Label><Input id="confirm" type="password" value={confirm} onChange={(event)=>setConfirm(event.target.value)} className="mt-2" required /></div></div>{error&&<p className="mt-4 text-sm text-destructive">{error}</p>}<Button className="mt-6 w-full" disabled={busy}>{busy?"جارٍ الحفظ...":"حفظ كلمة المرور"}</Button></form></main>;
}