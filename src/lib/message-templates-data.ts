import { supabase } from "@/integrations/supabase/client";
import type { GuardianTemplate } from "@/lib/message-templates";

export const MESSAGE_TEMPLATES_KEY = ["guardian-message-templates"] as const;

export async function getMessageTemplates(): Promise<{
  schoolName: string;
  templates: GuardianTemplate[];
}> {
  const [templates, school] = await Promise.all([
    supabase
      .from("guardian_message_templates")
      .select("id,title,category,body,sort_order,is_active")
      .order("sort_order")
      .order("created_at"),
    supabase.from("schools").select("name").limit(1).maybeSingle(),
  ]);
  if (templates.error || school.error) throw templates.error ?? school.error;
  return { schoolName: school.data?.name ?? "", templates: templates.data ?? [] };
}

export async function saveMessageTemplate(input: {
  id?: string;
  title: string;
  category: string;
  body: string;
  sort_order: number;
}) {
  const values = {
    title: input.title.trim(),
    category: input.category.trim() || "عام",
    body: input.body.trim(),
    sort_order: input.sort_order,
  };
  const result = input.id
    ? await supabase
        .from("guardian_message_templates")
        .update(values)
        .eq("id", input.id)
        .select("id")
    : await supabase.from("guardian_message_templates").insert(values).select("id");
  if (result.error) throw result.error;
  if (!result.data?.length) throw new Error("لم يُحفظ القالب: لا تملك صلاحية إدارة القوالب");
}

export async function setMessageTemplateActive(id: string, is_active: boolean) {
  const { data, error } = await supabase
    .from("guardian_message_templates")
    .update({ is_active })
    .eq("id", id)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("لا تملك صلاحية إدارة القوالب");
}

export async function deleteMessageTemplate(id: string) {
  const { data, error } = await supabase
    .from("guardian_message_templates")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("لا تملك صلاحية إدارة القوالب");
}
