"use server";
import { revalidatePath } from "next/cache";
import { contextFirma, incarcaDocument } from "@/lib/firma";

type Stare = { eroare?: string; ok?: string };

const numar = (v: FormDataEntryValue | null) => Number(String(v ?? "").trim().replace(",", "."));

export async function adaugaTarif(firmaId: string, _: Stare, form: FormData): Promise<Stare> {
  const { sb, user } = await contextFirma(firmaId);
  try {
    const tip = String(form.get("tip") ?? "");
    const alt = tip === "alt";
    const coduri = alt ? form.getAll("coduri").map(String) : [];
    const denumire = alt ? String(form.get("denumire") ?? "").trim() : null;
    if (alt && !denumire) return { eroare: "Scrie denumirea tipului de deșeu." };
    if (alt && coduri.length === 0) return { eroare: "Alege codurile de deșeu pentru acest tip." };
    const tarif = numar(form.get("tarif"));
    if (!(tarif > 0)) return { eroare: "Scrie tariful (lei, fără TVA)." };
    const unitate = String(form.get("unitate"));
    const densitate = alt && String(form.get("densitate") ?? "").trim() ? numar(form.get("densitate")) : null;
    if (densitate !== null && !(densitate > 0)) return { eroare: "Densitatea trebuie să fie un număr mai mare ca zero (kg/m³)." };
    const fisier = form.get("document") as File | null;
    if (!fisier || fisier.size === 0) return { eroare: "Încarcă contractul sau factura din care ai luat tariful." };
    const documentId = await incarcaDocument(sb, firmaId, user.id, fisier, "tarif");
    const { error } = await sb.from("tarife_firma").insert({
      firma_id: firmaId,
      punct_lucru_id: String(form.get("punct_lucru_id") ?? "") || null,
      categorie: alt ? null : tip,
      denumire,
      coduri_deseuri: coduri,
      unitate,
      tarif,
      densitate_kg_m3: densitate,
      valabil_de_la: String(form.get("valabil_de_la")),
      valabil_pana_la: String(form.get("valabil_pana_la") ?? "") || null,
      sursa: String(form.get("sursa") ?? "").trim(),
      document_id: documentId,
    });
    if (error) return { eroare: error.message };
  } catch (e) {
    return { eroare: (e as Error).message };
  }
  revalidatePath(`/f/${firmaId}/tarife`);
  revalidatePath(`/f/${firmaId}/declaratie`);
  return { ok: "Tariful a fost salvat. Recalculează declarația ca să îl folosească." };
}

export async function stergeTarif(firmaId: string, id: string) {
  const { sb } = await contextFirma(firmaId);
  await sb.from("tarife_firma").delete().eq("id", id).eq("firma_id", firmaId);
  revalidatePath(`/f/${firmaId}/tarife`);
}
