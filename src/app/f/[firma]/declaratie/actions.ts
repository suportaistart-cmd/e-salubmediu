"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { contextFirma, incarcaDocument } from "@/lib/firma";

type Stare = { eroare?: string; ok?: string };
const cale = (f: string) => `/f/${f}/declaratie`;

export async function calculeaza(firmaId: string, punct: string, an: number): Promise<void> {
  const { sb } = await contextFirma(firmaId);
  const { error } = await sb.rpc("calculeaza_estimare", { p_punct: punct, p_an: an });
  if (error) redirect(`${cale(firmaId)}?punct=${punct}&an=${an}&eroare=${encodeURIComponent(error.message)}`);
  revalidatePath(cale(firmaId));
  redirect(`${cale(firmaId)}?punct=${punct}&an=${an}`);
}

export async function aproba(firmaId: string, estimareId: string, _: Stare, form: FormData): Promise<Stare> {
  const { sb } = await contextFirma(firmaId);
  const { error } = await sb.rpc("aproba_estimare", { p_id: estimareId, p_motiv: String(form.get("motiv") ?? "") });
  if (error) return { eroare: error.message };
  revalidatePath(cale(firmaId));
  return { ok: "Aprobat." };
}

export async function genereaza(firmaId: string, estimareId: string): Promise<void> {
  const { sb } = await contextFirma(firmaId);
  const { data, error } = await sb.rpc("genereaza_declaratie", { p_estimare: estimareId });
  if (error) redirect(`${cale(firmaId)}?eroare=${encodeURIComponent(error.message)}`);
  redirect(`${cale(firmaId)}/${data}`);
}

export async function marcheazaDepusa(firmaId: string, declaratieId: string, _: Stare, form: FormData): Promise<Stare> {
  const { sb, user } = await contextFirma(firmaId);
  try {
    const dovada = await incarcaDocument(sb, firmaId, user.id, form.get("dovada") as File | null, "dovada_depunere");
    const { error } = await sb.from("declaratii").update({
      stare: "depusa",
      numar_inregistrare: String(form.get("numar")).trim(),
      depusa_la: String(form.get("data")),
      ...(dovada ? { dovada_document_id: dovada } : {}),
    }).eq("id", declaratieId);
    if (error) return { eroare: error.message };
    const { data: n, error: e2 } = await sb.rpc("genereaza_predari_declarate", { p_declaratie: declaratieId });
    if (e2) return { eroare: `Declarația e marcată depusă, dar predările lunare nu s-au generat: ${e2.message}` };
    revalidatePath(cale(firmaId));
    return { ok: `Declarația e marcată depusă. Am trecut în evidență ${n} luni de predări către operatorul UAT.` };
  } catch (e) {
    return { eroare: (e as Error).message };
  }
}

export async function adaugaDecizie(firmaId: string, _: Stare, form: FormData): Promise<Stare> {
  const { sb, user } = await contextFirma(firmaId);
  try {
    const declaratieId = String(form.get("declaratie_id"));
    const { data: d } = await sb.from("declaratii").select("an, puncte_lucru(uat_id)").eq("id", declaratieId).single();
    if (!d) return { eroare: "Alege declarația." };
    const scadente = String(form.get("scadente") ?? "")
      .split("\n").map((l) => l.trim()).filter(Boolean)
      .map((l) => { const [data, suma] = l.split(/\s+/); return { data, suma: Number(String(suma).replace(",", ".")) }; });
    const documentId = await incarcaDocument(sb, firmaId, user.id, form.get("document") as File | null, "decizie_impunere");
    const { error } = await sb.from("decizii_impunere").insert({
      firma_id: firmaId,
      declaratie_id: declaratieId,
      uat_id: (d.puncte_lucru as unknown as { uat_id: string }).uat_id,
      numar: String(form.get("numar")).trim(),
      data: String(form.get("data")),
      perioada: String(d.an),
      suma: Number(String(form.get("suma")).replace(",", ".")),
      scadente,
      document_id: documentId,
      motiv_diferenta: String(form.get("motiv") ?? "").trim() || null,
    });
    if (error) return { eroare: error.message };
  } catch (e) {
    return { eroare: (e as Error).message };
  }
  revalidatePath(cale(firmaId));
  return { ok: "Decizia a fost salvată." };
}

export async function adaugaPlata(firmaId: string, decizieId: string, _: Stare, form: FormData): Promise<Stare> {
  const { sb, user } = await contextFirma(firmaId);
  try {
    const documentId = await incarcaDocument(sb, firmaId, user.id, form.get("document") as File | null, "dovada_plata");
    const { error } = await sb.from("plati").insert({
      firma_id: firmaId, decizie_id: decizieId, data: String(form.get("data")),
      suma: Number(String(form.get("suma")).replace(",", ".")), document_id: documentId,
    });
    if (error) return { eroare: error.message };
  } catch (e) {
    return { eroare: (e as Error).message };
  }
  revalidatePath(cale(firmaId));
  return { ok: "Plata a fost salvată." };
}
