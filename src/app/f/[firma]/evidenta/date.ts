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

// HG 856/2002 Anexa 1 + OUG 92/2021 art. 48: pe lună și cod, cu transport, destinație, operații, operatori și stocare.
export type RandAnexa1 = {
  punct_lucru_id: string; luna: string; cod_deseu: string; generat_kg: number; valorificat_kg: number; eliminat_kg: number; stoc_kg: number;
  operatii_valorificare: string | null; operatori_valorificare: string | null; operatii_eliminare: string | null; operatori_eliminare: string | null;
  mijloace_transport: string | null; destinatii: string | null; predari_documente: number; predari_declaratie: number;
  tip_stocare: string | null; stare_fizica: string | null;
};

export async function anexa1An(sb: SupabaseClient, firma: string, an: number, punct?: string) {
  let q = sb.from("evidenta_anexa1").select("*").eq("firma_id", firma).gte("luna", `${an}-01-01`).lte("luna", `${an}-12-01`);
  if (punct) q = q.eq("punct_lucru_id", punct);
  const { data } = await q.order("cod_deseu").order("luna");
  return (data ?? []) as RandAnexa1[];
}

// Frecvența colectării (art. 48 alin. (1)): numărul de predări cu document din lună; cele din declarația de impunere
// urmează programul operatorului UAT.
export function frecventa(r: Pick<RandAnexa1, "predari_documente" | "predari_declaratie">) {
  const p: string[] = [];
  if (Number(r.predari_documente) > 0) p.push(`${r.predari_documente} ${Number(r.predari_documente) === 1 ? "predare" : "predări"}`);
  if (Number(r.predari_declaratie) > 0) p.push("program operator UAT");
  return p.join(" + ");
}

export const tone = (kg: number | null | undefined) => (Number(kg ?? 0) / 1000).toLocaleString("ro-RO", { minimumFractionDigits: 3, maximumFractionDigits: 3 });

export const TIP_STOCARE: Record<string, string> = {
  RM: "recipient metalic", RP: "recipient de plastic", BZ: "bazin decantor", CT: "container transportabil", CF: "container fix",
  S: "saci", PD: "platformă de deshidratare", VN: "vrac, neacoperit", VA: "vrac, incintă acoperită", RL: "recipient din lemn", A: "altele",
};
