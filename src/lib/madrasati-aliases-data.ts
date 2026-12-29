import { supabase } from "@/integrations/supabase/client";
import type { MadrasatiAlias } from "./madrasati-import";

/** RLS returns only the current school's confirmed mappings to active management. */
export async function getMadrasatiAliases(): Promise<MadrasatiAlias[]> {
  const aliases: MadrasatiAlias[] = [];
  for (let offset = 0; ;) {
    const { data, error } = await supabase
      .from("madrasati_student_aliases")
      .select("source_name,source_classroom,student_id")
      .order("id")
      .range(offset, offset + 499);
    if (error) throw error;
    if (!data.length) return aliases;
    aliases.push(...data);
    offset += data.length;
  }
}
