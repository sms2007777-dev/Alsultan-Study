import { createServerFn } from "@tanstack/react-start";

export const getPublicSchoolBranding = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: school } = await supabaseAdmin
    .from("schools")
    .select("name,logo_path")
    .limit(1)
    .maybeSingle();

  if (!school?.logo_path) return { name: school?.name ?? "منصة السلطان المدرسية", logoUrl: null };

  const { data } = await supabaseAdmin.storage
    .from("school-branding")
    .createSignedUrl(school.logo_path, 60 * 60);

  return { name: school.name, logoUrl: data?.signedUrl ?? null };
});
