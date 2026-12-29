import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
export const captureSchoolArchive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ yearId: z.string().uuid(), title: z.string().min(1).max(250) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: year, error } = await context.supabase
      .from("school_archive_years")
      .select("school_id")
      .eq("id", data.yearId)
      .single();
    if (error || !year) throw new Error("تعذر فتح العام المؤرشف");
    const { data: allowed } = await context.supabase.rpc("can_write_school_archive", {
      _school: year.school_id,
    });
    if (!allowed) throw new Error("حفظ الأرشيف متاح لمدير المدرسة والمدير الرئيسي");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const result = await supabaseAdmin.rpc("capture_school_archive_server", {
      _year: data.yearId,
      _title: data.title,
      _actor: context.userId,
    });
    if (result.error) throw new Error("تعذر حفظ النسخة كاملة؛ لم تُعتمد نسخة ناقصة، أعد المحاولة");
    return result.data;
  });
