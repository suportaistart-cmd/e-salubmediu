import type { SupabaseClient } from "@supabase/supabase-js";

export type RandEvidenta = {
  punct_lucru_id: string; luna: string; cod_deseu: string; total_kg: number; valorificare_kg: number | null;
  eliminare_kg: number | null; din_declaratie_kg: number | null; din_documente_kg: number | null; nr_predari: number; neconfirmate: number;
};

export async function evidentaAn(sb: SupabaseClient, firma: string, punct: string, an: number) {
  const { data } = await sb
    .from("evidenta_lunara")
    .select("*")
    .eq("firma_id", firma)
    .eq("punct_lucru_id", punct)
    .gte("luna", `${an}-01-01`)
    .lte("luna", `${an}-12-01`)
    .order("cod_deseu")
    .order("luna");
  return (data ?? []) as RandEvidenta[];
}
