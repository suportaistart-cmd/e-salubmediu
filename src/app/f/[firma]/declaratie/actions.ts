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

export async function genereaza(firmaId: string, estimareId: string, form: FormData): Promise<void> {
  const { sb } = await contextFirma(firmaId);
  const deLa = String(form.get("de_la") ?? "").trim();
  const { data, error } = await sb.rpc("genereaza_declaratie", { p_estimare: estimareId, p_de_la: deLa ? `${deLa}-01` : null });
  if (error) redirect(`${cale(firmaId)}?eroare=${encodeURIComponent(error.message)}`);
  redirect(`${cale(firmaId)}/${data}`);
}

const DEPUSA = "Declarația e depusă. Cantitățile au intrat automat în registrul deșeurilor, pe fracții, iar ponderea punctului s-a actualizat.";

export async function marcheazaDepusa(firmaId: string, declaratieId: string, _: Stare, form: FormData): Promise<Stare> {
  const { sb, user } = await contextFirma(firmaId);
  try {
    const dovada = await incarcaDocument(sb, firmaId, user.id, form.get("dovada") as File | null, "dovada_depunere");
    const { data: confirmata, error } = await sb.rpc("marcheaza_depusa", {
      p_declaratie: declaratieId,
      p_numar: String(form.get("numar") ?? "").trim(),
      p_data: String(form.get("data")),
      p_dovada: dovada,
    });
    if (error) return { eroare: error.message };
    revalidatePath(cale(firmaId));
    return { ok: confirmata ? DEPUSA : "Declarația e marcată depusă." };
  } catch (e) {
    return { eroare: (e as Error).message };
  }
}

export async function ataseazaScan(firmaId: string, declaratieId: string, _: Stare, form: FormData): Promise<Stare> {
  const { sb, user } = await contextFirma(firmaId);
  try {
    const doc = await incarcaDocument(sb, firmaId, user.id, form.get("scan") as File | null, "dovada_depunere");
    if (!doc) return { eroare: "Alege scanul sau fotografia declarației înregistrate." };
    const { error } = await sb.rpc("ataseaza_confirmare_fiscala", { p_declaratie: declaratieId, p_document: doc });
    if (error) return { eroare: error.message };
    revalidatePath(cale(firmaId));
    return { ok: "Scanul e salvat în arhivă." };
  } catch (e) {
    return { eroare: (e as Error).message };
  }
}

export async function platesteDeclaratia(firmaId: string, declaratieId: string, _: Stare, form: FormData): Promise<Stare> {
  const { sb, user } = await contextFirma(firmaId);
  try {
    const documentId = await incarcaDocument(sb, firmaId, user.id, form.get("document") as File | null, "dovada_plata");
    if (!documentId) return { eroare: "Încarcă dovada plății (ordin de plată, chitanță)." };
    const { error } = await sb.from("plati").insert({
      firma_id: firmaId, declaratie_id: declaratieId, data: String(form.get("data")),
      suma: Number(String(form.get("suma")).replace(",", ".")), document_id: documentId,
    });
    if (error) return { eroare: error.message };
    revalidatePath(cale(firmaId));
    return { ok: "Plata e salvată în arhivă." };
  } catch (e) {
    return { eroare: (e as Error).message };
  }
}

export async function adaugaDecizie(firmaId: string, _: Stare, form: FormData): Promise<Stare> {
  const { sb, user } = await contextFirma(firmaId);
  try {
    const declaratieId = String(form.get("declaratie_id"));
    const { data: d } = await sb.from("declaratii").select("an, suma, puncte_lucru(uat_id)").eq("id", declaratieId).single();
    const difera = form.get("difera") === "on";
    if (!d) return { eroare: "Alege declarația." };
    const scadente = String(form.get("scadente") ?? "")
      .split("\n").map((l) => l.trim()).filter(Boolean)
      .map((l) => { const [data, suma] = l.split(/\s+/); return { data, suma: Number(String(suma).replace(",", ".")) }; });
    const mc = (k: string) => { const v = String(form.get(k) ?? "").trim().replace(",", "."); return v === "" ? null : Number(v); };
    if (difera) {
      if (!(Number(String(form.get("suma") ?? "").replace(",", ".")) >= 0) || String(form.get("suma") ?? "").trim() === "") return { eroare: "Trece suma de plată din decizie." };
      if (["reziduale_mc", "reciclabile_mc", "biodegradabile_mc"].some((k) => mc(k) == null || !(mc(k)! >= 0)))
        return { eroare: "Trece cantitățile impuse pe fiecare fracție (m³ pe an; 0 dacă fracția nu e impusă)." };
    }
    const documentId = await incarcaDocument(sb, firmaId, user.id, form.get("document") as File | null, "decizie_impunere");
    const { error } = await sb.from("decizii_impunere").insert({
      firma_id: firmaId,
      declaratie_id: declaratieId,
      uat_id: (d.puncte_lucru as unknown as { uat_id: string }).uat_id,
      numar: String(form.get("numar")).trim(),
      data: String(form.get("data")),
      perioada: String(d.an),
      suma: difera ? Number(String(form.get("suma")).replace(",", ".")) : Number(d.suma),
      scadente,
      document_id: documentId,
      motiv_diferenta: difera ? String(form.get("motiv") ?? "").trim() || null : null,
      reziduale_mc: difera ? mc("reziduale_mc") : null,
      reciclabile_mc: difera ? mc("reciclabile_mc") : null,
      biodegradabile_mc: difera ? mc("biodegradabile_mc") : null,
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
