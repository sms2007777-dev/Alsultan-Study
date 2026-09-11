import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const smsSchema = z.object({
  recipient: z.string().regex(/^9665\d{8}$/),
  body: z.string().min(1).max(500),
  studentId: z.string().uuid().optional(),
  parentId: z.string().uuid().optional(),
});

export const sendTaqnyatSms = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => smsSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("is_school_staff", { _user_id: context.userId });
    if (!allowed) throw new Error("غير مصرح بإرسال الرسائل");
    const apiKey = process.env["TAQNYAT_API_KEY"];
    const sender = process.env["TAQNYAT_SENDER"];
    if (!apiKey || !sender) return { ok: false as const, error: "لم يتم إعداد بيانات Taqnyat بعد" };
    const response = await fetch("https://api.taqnyat.sa/v1/messages", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ recipients: [data.recipient], body: data.body, sender }),
    });
    const result = await response.json().catch(() => ({})) as { messageId?: string; message?: string };
    await context.supabase.from("notifications").insert({
      channel: "sms", title: "رسالة لولي الأمر", body: data.body,
      student_id: data.studentId ?? null, parent_id: data.parentId ?? null,
      sent_by: context.userId, status: response.ok ? "sent" : "failed",
      sent_at: response.ok ? new Date().toISOString() : null,
      provider_message_id: result.messageId ?? null,
      error_message: response.ok ? null : "تعذر الإرسال عبر بوابة الرسائل",
    });
    if (!response.ok) return { ok: false as const, error: "تعذر إرسال الرسالة" };
    return { ok: true as const };
  });

const teacherSchema = z.object({
  fullName: z.string().min(2).max(120),
  nationalId: z.string().regex(/^\d{10}$/),
  phone: z.string().regex(/^05\d{8}$/),
  email: z.string().email(),
  role: z.enum(["teacher", "vice_principal", "counselor"]).default("teacher"),
  specialty: z.enum(["student_affairs", "educational_affairs", "school_affairs", "student_guidance"]).optional(),
});

function generateTemporaryPassword() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const body = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
  return `${body}Aa1!`;
}

export const createTeacher = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => teacherSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "main_admin" });
    if (!allowed) throw new Error("إنشاء حسابات الموظفين متاح للمدير الرئيسي فقط");
    const { data: school } = await context.supabase.from("schools").select("id").limit(1).maybeSingle();
    if (!school) return { ok: false as const, error: "لم يتم إعداد بيانات المدرسة" };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const email = data.email;
    const temporaryPassword = generateTemporaryPassword();
    const { data: created, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email, password: temporaryPassword, email_confirm: true,
    });
    if (authError || !created.user) return { ok: false as const, error: "تعذر إنشاء الحساب، تحقق من عدم تكرار رقم الهوية" };

    const userId = created.user.id;
    const { error: profileError } = await supabaseAdmin.from("profiles").insert({
      id: userId, school_id: school.id, username: `t${data.nationalId}`, full_name: data.fullName,
      email, phone: data.phone, national_id: data.nationalId, must_change_password: true,
      staff_specialty: data.specialty ?? null,
    });
    if (profileError) {
      await supabaseAdmin.auth.admin.deleteUser(userId);
      return { ok: false as const, error: "تعذر حفظ بيانات المعلم" };
    }
    const { error: roleError } = await supabaseAdmin.from("user_roles").insert({ user_id: userId, role: data.role });
    if (roleError) {
      await supabaseAdmin.from("profiles").delete().eq("id", userId);
      await supabaseAdmin.auth.admin.deleteUser(userId);
      return { ok: false as const, error: "تعذر إسناد دور المعلم" };
    }
    return { ok: true as const, email, temporaryPassword };
  });

export const deleteTeacher = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ teacherId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "main_admin" });
    if (!allowed) throw new Error("حذف حسابات الموظفين متاح للمدير الرئيسي فقط");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("staff_class_assignments").delete().eq("staff_id", data.teacherId);
    await supabaseAdmin.from("user_roles").delete().eq("user_id", data.teacherId);
    await supabaseAdmin.from("profiles").delete().eq("id", data.teacherId);
    await supabaseAdmin.auth.admin.deleteUser(data.teacherId);
    return { ok: true as const };
  });
