"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";

type Stare = { eroare?: string; ok?: string };
const t = (f: FormData, k: string) => String(f.get(k) ?? "").trim() || null;

export async function adaugaSablon(_: Stare, f: FormData): Promise<Stare> {
  const sb = await supabaseServer();
  const { error } = await sb.from("sabloane_uat").insert({
    uat_id: t(f, "uat_id"), valabil_de_la: t(f, "valabil_de_la"), valabil_pana_la: t(f, "valabil_pana_la"),
    hcl_numar: t(f, "hcl_numar"), hcl_data: t(f, "hcl_data"), hcl_link: t(f, "hcl_link"),
    se_aplica_firmelor_cu_contract: f.get("se_aplica") === "on", unitate_tarif: t(f, "unitate_tarif"),
    tarif: Number(String(f.get("tarif")).replace(",", ".")), multiplicator_fara_contract: Number(String(f.get("multiplicator") || "1").replace(",", ".")),
    densitate_kg_m3: t(f, "densitate") ? Number(t(f, "densitate")) : null, baza_taxare: t(f, "baza_taxare"),
    periodicitate_declaratie: t(f, "periodicitate"), termen_declaratie: t(f, "termen"), canal_depunere: t(f, "canal"),
    sursa: t(f, "sursa"), verificat: f.get("verificat") === "on",
  });
  if (error) return { eroare: error.message };
  revalidatePath("/admin");
  return { ok: "Regulile UAT-ului au fost salvate." };
}

export async function adaugaColector(_: Stare, f: FormData): Promise<Stare> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("colectori").upsert({
    cui: String(f.get("cui")).replace(/^RO/i, "").trim(), denumire: t(f, "denumire"), adresa: t(f, "adresa"), este_operator_uat: f.get("operator_uat") === "on",
  }, { onConflict: "cui" }).select("id").single();
  if (error) return { eroare: error.message };
  if (t(f, "aut_numar")) {
    const { error: e2 } = await sb.from("autorizatii_colectori").insert({
      colector_id: data.id, numar: t(f, "aut_numar"), emitent: t(f, "aut_emitent"),
      coduri_deseuri: String(f.get("aut_coduri") ?? "").split(/[,;\n]/).map((x) => x.trim()).filter(Boolean),
      operatii: String(f.get("aut_operatii") ?? "").split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean),
      valabil_pana_la: t(f, "aut_valabil"),
    });
    if (e2) return { eroare: e2.message };
  }
  if (t(f, "propus_id")) {
    const { error: e3 } = await sb.rpc("valideaza_colector", { p_propus: t(f, "propus_id"), p_colector: data.id });
    if (e3) return { eroare: e3.message };
  }
  revalidatePath("/admin");
  return { ok: "Colectorul a fost salvat." };
}

export async function seteazaAbonament(firmaId: string, f: FormData) {
  const sb = await supabaseServer();
  await sb.from("firme").update({ stare_abonament: String(f.get("stare")), abonament_pana_la: String(f.get("pana_la")) }).eq("id", firmaId);
  revalidatePath("/admin");
}
