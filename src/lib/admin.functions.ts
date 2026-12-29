import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const teacherSchema = z.object({
  fullName: z.string().min(2).max(120),
  nationalId: z.string().regex(/^\d{10}$/),
  phone: z.string().regex(/^05\d{8}$/),
  email: z.string().email(),
  role: z
    .enum(["teacher", "vice_principal", "counselor", "administrative_staff", "activity_leader"])
    .default("teacher"),
  specialty: z
    .enum([
      "student_affairs",
      "educational_affairs",
      "school_affairs",
      "student_guidance",
      "activity",
    ])
    .optional(),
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
    const { data: allowed } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "main_admin",
    });
    if (!allowed) throw new Error("إنشاء حسابات الموظفين متاح للمدير الرئيسي فقط");
    const { data: school } = await context.supabase
      .from("schools")
      .select("id")
      .limit(1)
      .maybeSingle();
    if (!school) return { ok: false as const, error: "لم يتم إعداد بيانات المدرسة" };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const email = data.email.trim().toLowerCase();

    const { data: nationalIdTaken } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name")
      .eq("national_id", data.nationalId)
      .maybeSingle();
    if (nationalIdTaken)
      return {
        ok: false as const,
        error: `رقم الهوية مسجل مسبقًا باسم "${nationalIdTaken.full_name}" — احذفه أولًا من صفحة المعلمين إذا كان خطأً`,
      };

    const { data: emailTaken } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name")
      .eq("email", email)
      .maybeSingle();
    if (emailTaken)
      return {
        ok: false as const,
        error: `البريد الإلكتروني مستخدم مسبقًا باسم "${emailTaken.full_name}"، استخدم بريدًا آخر`,
      };

    const temporaryPassword = generateTemporaryPassword();
    const { data: created, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password: temporaryPassword,
      email_confirm: true,
    });
    if (authError || !created.user) {
      const msg = authError?.message ?? "";
      if (/already been registered|already exists|duplicate/i.test(msg)) {
        // حساب مصادقة يتيم من محاولة سابقة غير مكتملة: نحذفه ونخبر المستخدم بإعادة المحاولة
        try {
          const { data: list } = await supabaseAdmin.auth.admin.listUsers({
            page: 1,
            perPage: 1000,
          });
          const orphan = list?.users?.find((u) => u.email?.toLowerCase() === email);
          if (orphan) await supabaseAdmin.auth.admin.deleteUser(orphan.id);
        } catch {
          /* تجاهل */
        }
        return {
          ok: false as const,
          error: "وجد حساب غير مكتمل بنفس البريد من محاولة سابقة، تم تنظيفه — أعد الإضافة الآن",
        };
      }
      return { ok: false as const, error: `تعذر إنشاء حساب الدخول: ${msg || "خطأ غير متوقع"}` };
    }

    const userId = created.user.id;
    const { error: profileError } = await supabaseAdmin.from("profiles").insert({
      id: userId,
      school_id: school.id,
      username: `t${data.nationalId}`,
      full_name: data.fullName,
      email,
      phone: data.phone,
      national_id: data.nationalId,
      must_change_password: false,
      staff_specialty: data.specialty ?? null,
    });
    if (profileError) {
      await supabaseAdmin.auth.admin.deleteUser(userId);
      const msg = /duplicate|unique/i.test(profileError.message)
        ? "رقم الهوية أو اسم المستخدم مسجل مسبقًا"
        : `تعذر حفظ بيانات المعلم: ${profileError.message}`;
      return { ok: false as const, error: msg };
    }
    const { error: roleError } = await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: userId, role: data.role });
    if (roleError) {
      await supabaseAdmin.from("profiles").delete().eq("id", userId);
      await supabaseAdmin.auth.admin.deleteUser(userId);
      return { ok: false as const, error: "تعذر إسناد دور المعلم" };
    }
    return { ok: true as const, email, temporaryPassword };
  });

export const updateTeacher = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        teacherId: z.string().uuid(),
        fullName: z.string().min(2).max(120),
        nationalId: z.string().regex(/^\d{10}$/),
        phone: z.string().regex(/^05\d{8}$/),
        email: z.string().email(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "main_admin",
    });
    if (!allowed) throw new Error("تعديل بيانات المعلمين متاح للمدير الرئيسي فقط");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: current } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name, email, national_id, username")
      .eq("id", data.teacherId)
      .maybeSingle();
    if (!current) return { ok: false as const, error: "لم يتم العثور على بيانات هذا المعلم" };

    const email = data.email.trim().toLowerCase();
    if (email !== current.email) {
      const { data: emailTaken } = await supabaseAdmin
        .from("profiles")
        .select("id, full_name")
        .eq("email", email)
        .neq("id", data.teacherId)
        .maybeSingle();
      if (emailTaken)
        return {
          ok: false as const,
          error: `البريد الإلكتروني مستخدم مسبقًا باسم "${emailTaken.full_name}"`,
        };
      const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(data.teacherId, {
        email,
        email_confirm: true,
      });
      if (authError)
        return {
          ok: false as const,
          error: "تعذر تحديث البريد الإلكتروني في حساب الدخول، قد يكون مستخدمًا هناك",
        };
    }
    if (data.nationalId !== current.national_id) {
      const { data: idTaken } = await supabaseAdmin
        .from("profiles")
        .select("id, full_name")
        .eq("national_id", data.nationalId)
        .neq("id", data.teacherId)
        .maybeSingle();
      if (idTaken)
        return { ok: false as const, error: `رقم الهوية مسجل مسبقًا باسم "${idTaken.full_name}"` };
    }

    const payload: {
      full_name: string;
      phone: string;
      national_id: string;
      email: string;
      username?: string;
    } = {
      full_name: data.fullName.trim(),
      phone: data.phone,
      national_id: data.nationalId,
      email,
    };
    if (current.national_id !== data.nationalId) payload.username = `t${data.nationalId}`;
    const { error } = await supabaseAdmin.from("profiles").update(payload).eq("id", data.teacherId);
    if (error) {
      const msg = /duplicate|unique/i.test(error.message)
        ? "رقم الهوية أو اسم المستخدم مسجل مسبقًا"
        : error.message;
      return { ok: false as const, error: `تعذر حفظ التعديلات: ${msg}` };
    }
    return { ok: true as const };
  });

function isStrongPassword(value: string) {
  return (
    value.length >= 8 &&
    /[A-Z]/.test(value) &&
    /[a-z]/.test(value) &&
    /\d/.test(value) &&
    /[^A-Za-z0-9]/.test(value)
  );
}

export const setStaffPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        staffId: z.string().uuid(),
        password: z.string().min(8).max(72).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "main_admin",
    });
    if (!allowed) throw new Error("تغيير كلمات المرور متاح للمدير الرئيسي فقط");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("email, full_name")
      .eq("id", data.staffId)
      .maybeSingle();
    if (!profile?.email)
      return { ok: false as const, error: "لا يوجد بريد إلكتروني مسجل لهذا الموظف" };

    const password = data.password ?? generateTemporaryPassword();
    if (data.password && !isStrongPassword(data.password)) {
      return {
        ok: false as const,
        error: "كلمة المرور ضعيفة: يجب أن تتضمن 8 أحرف على الأقل، حرف كبير، حرف صغير، رقم، ورمز",
      };
    }

    const { data: existingUser, error: getUserError } = await supabaseAdmin.auth.admin.getUserById(
      data.staffId,
    );
    if (getUserError || !existingUser?.user) {
      return { ok: false as const, error: "لا يوجد حساب مصادقة مرتبط بهذا الموظف" };
    }
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.staffId, {
      password,
      email_confirm: true,
    });
    if (error) return { ok: false as const, error: error.message || "تعذر تعيين كلمة المرور" };

    await supabaseAdmin
      .from("profiles")
      .update({ must_change_password: false })
      .eq("id", data.staffId);
    return { ok: true as const, password };
  });

export const updateMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        currentPassword: z.string().min(1),
        email: z.string().email().optional(),
        username: z.string().min(3).max(60).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: profile } = await context.supabase
      .from("profiles")
      .select("email,username")
      .eq("id", context.userId)
      .single();
    if (!profile) return { ok: false as const, error: "تعذر قراءة بيانات الحساب" };

    const { createClient } = await import("@supabase/supabase-js");
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
    const verifier = createClient(process.env["SUPABASE_URL"]!, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input: RequestInfo | URL, init?: RequestInit) => {
          const headers = new Headers(init?.headers);
          if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`)
            headers.delete("Authorization");
          headers.set("apikey", key);
          return fetch(input, { ...init, headers });
        },
      },
    });
    const { error: signInError } = await verifier.auth.signInWithPassword({
      email: profile.email,
      password: data.currentPassword,
    });
    if (signInError) return { ok: false as const, error: "كلمة المرور الحالية غير صحيحة" };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const payload: { email?: string; email_confirm?: boolean } = {};
    if (data.email && data.email !== profile.email) {
      payload.email = data.email;
      payload.email_confirm = true;
    }
    if (Object.keys(payload).length) {
      const { error } = await supabaseAdmin.auth.admin.updateUserById(context.userId, payload);
      if (error)
        return { ok: false as const, error: "تعذر تحديث بيانات الدخول، قد يكون البريد مستخدمًا" };
    }
    const profileUpdate: { email?: string; username?: string } = {};
    if (payload.email) profileUpdate.email = payload.email;
    if (data.username && data.username !== profile.username)
      profileUpdate.username = data.username.trim();
    if (Object.keys(profileUpdate).length) {
      const { error } = await supabaseAdmin
        .from("profiles")
        .update(profileUpdate)
        .eq("id", context.userId);
      if (error) return { ok: false as const, error: "تعذر حفظ اسم المستخدم" };
    }
    return { ok: true as const, email: payload.email ?? profile.email };
  });

export const changeMyPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        currentPassword: z.string().min(1),
        newPassword: z.string().min(8).max(72),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    if (data.currentPassword === data.newPassword)
      return { ok: false as const, error: "كلمة المرور الجديدة مطابقة للحالية" };
    const { data: profile } = await context.supabase
      .from("profiles")
      .select("email")
      .eq("id", context.userId)
      .single();
    if (!profile) return { ok: false as const, error: "تعذر قراءة بيانات الحساب" };

    const { createClient } = await import("@supabase/supabase-js");
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
    const verifier = createClient(process.env["SUPABASE_URL"]!, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input: RequestInfo | URL, init?: RequestInit) => {
          const headers = new Headers(init?.headers);
          if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`)
            headers.delete("Authorization");
          headers.set("apikey", key);
          return fetch(input, { ...init, headers });
        },
      },
    });
    const { error: signInError } = await verifier.auth.signInWithPassword({
      email: profile.email,
      password: data.currentPassword,
    });
    if (signInError) return { ok: false as const, error: "كلمة المرور الحالية غير صحيحة" };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.updateUserById(context.userId, {
      password: data.newPassword,
    });
    if (error) return { ok: false as const, error: "تعذر تحديث كلمة المرور، اختر كلمة مرور أقوى" };
    await supabaseAdmin
      .from("profiles")
      .update({ must_change_password: false })
      .eq("id", context.userId);
    return { ok: true as const };
  });

export const deleteTeacher = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ teacherId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "main_admin",
    });
    if (!allowed) throw new Error("حذف حسابات الموظفين متاح للمدير الرئيسي فقط");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("staff_class_assignments").delete().eq("staff_id", data.teacherId);
    await supabaseAdmin.from("user_roles").delete().eq("user_id", data.teacherId);
    await supabaseAdmin.from("profiles").delete().eq("id", data.teacherId);
    await supabaseAdmin.auth.admin.deleteUser(data.teacherId);
    return { ok: true as const };
  });

export const setStaffRoles = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        staffId: z.string().uuid(),
        roles: z
          .array(
            z.enum([
              "teacher",
              "vice_principal",
              "counselor",
              "administrative_staff",
              "activity_leader",
            ]),
          )
          .min(1)
          .max(5),
        specialty: z
          .enum([
            "student_affairs",
            "educational_affairs",
            "school_affairs",
            "student_guidance",
            "activity",
          ])
          .nullable()
          .optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "main_admin",
    });
    if (!allowed) throw new Error("تعديل التكليفات متاح للمدير الرئيسي فقط");
    if (data.staffId === context.userId)
      return { ok: false as const, error: "لا يمكن تعديل تكليفات حسابك الشخصي" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const unique = [...new Set(data.roles)];
    const { error: deleteError } = await supabaseAdmin
      .from("user_roles")
      .delete()
      .eq("user_id", data.staffId)
      .not("role", "in", `(${unique.join(",")})`);
    if (deleteError) return { ok: false as const, error: "تعذر تحديث التكليفات" };
    const { error: insertError } = await supabaseAdmin.from("user_roles").upsert(
      unique.map((role) => ({ user_id: data.staffId, role })),
      { onConflict: "user_id,role" },
    );
    if (insertError) return { ok: false as const, error: "تعذر حفظ التكليفات الجديدة" };
    if (data.specialty !== undefined) {
      await supabaseAdmin
        .from("profiles")
        .update({ staff_specialty: data.specialty })
        .eq("id", data.staffId);
    }
    return { ok: true as const };
  });
