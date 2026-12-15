"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextFirma, incarcaDocument } from "@/lib/firma";

type Stare = { eroare?: string; ok?: string };

export async function adaugaPunct(firmaId: string, _: Stare, form: FormData): Promise<Stare> {
  const { sb } = await contextFirma(firmaId);
  const { data, error } = await sb
    .from("puncte_lucru")
    .insert({
      firma_id: firmaId,
      denumire: String(form.get("denumire")).trim(),
      adresa: String(form.get("adresa")).trim(),
      uat_id: String(form.get("uat_id")),
      cod_caen: String(form.get("cod_caen") ?? "").trim() || null,
      profil_id: String(form.get("profil_id") ?? "") || null,
      zile_functionare_an: Number(form.get("zile") || 365),
      sezonier: form.get("sezonier") === "on",
    })
    .select("id")
    .single();
  if (error) return { eroare: error.message };
  redirect(`/f/${firmaId}/puncte/${data.id}`);
}

export async function salveazaIndicator(firmaId: string, punctId: string, _: Stare, form: FormData): Promise<Stare> {
  const { sb, user } = await contextFirma(firmaId);
  try {
    const an = Number(form.get("an"));
    const indicatorId = String(form.get("indicator_id"));
    const documentId = await incarcaDocument(sb, firmaId, user.id, form.get("document") as File | null, "dovada_indicator");
    const rand: Record<string, unknown> = {
      firma_id: firmaId, punct_lucru_id: punctId, an, indicator_id: indicatorId, valoare: Number(form.get("valoare")),
    };
    if (documentId) rand.document_id = documentId;
    const { error } = await sb.from("valori_indicatori").upsert(rand, { onConflict: "punct_lucru_id,an,indicator_id" });
    if (error) return { eroare: error.message };
  } catch (e) {
    return { eroare: (e as Error).message };
  }
  revalidatePath(`/f/${firmaId}/puncte/${punctId}`);
  return { ok: "Salvat." };
}

export async function actualizeazaPunct(firmaId: string, punctId: string, _: Stare, form: FormData): Promise<Stare> {
  const { sb } = await contextFirma(firmaId);
  const { error } = await sb
    .from("puncte_lucru")
    .update({
      profil_id: String(form.get("profil_id") ?? "") || null,
      cod_caen: String(form.get("cod_caen") ?? "").trim() || null,
      zile_functionare_an: Number(form.get("zile") || 365),
      sezonier: form.get("sezonier") === "on",
      tomberon_reziduale_l: Number(form.get("tomberon_reziduale_l") || 240),
      tomberon_reciclabile_l: Number(form.get("tomberon_reciclabile_l") || 240),
      tomberon_bio_l: Number(form.get("tomberon_bio_l") || 240),
    })
    .eq("id", punctId);
  if (error) return { eroare: error.message };
  revalidatePath(`/f/${firmaId}/puncte/${punctId}`);
  return { ok: "Salvat." };
}

export async function salveazaIncadrare(firmaId: string, punctId: string, _: Stare, form: FormData): Promise<Stare> {
  const { sb } = await contextFirma(firmaId);
  const nr = (k: string) => { const v = String(form.get(k) ?? "").trim().replace(",", "."); return v === "" ? null : Number(v); };
  const { error } = await sb
    .from("puncte_lucru")
    .update({
      activitate_adi: String(form.get("activitate_adi") ?? "") || null,
      valoare_activitate: nr("valoare_activitate"),
      suprafata_mp: nr("suprafata_mp"),
      nr_angajati: nr("nr_angajati") == null ? null : Math.round(nr("nr_angajati")!),
    })
    .eq("id", punctId);
  if (error) return { eroare: error.message };
  revalidatePath(`/f/${firmaId}/puncte/${punctId}`);
  return { ok: "Salvat." };
}
