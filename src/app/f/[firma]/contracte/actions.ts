"use server";
import { revalidatePath } from "next/cache";
import { contextFirma, incarcaDocument } from "@/lib/firma";

type Stare = { eroare?: string; ok?: string };

export async function adaugaContract(firmaId: string, _: Stare, form: FormData): Promise<Stare> {
  const { sb, user } = await contextFirma(firmaId);
  try {
    let colectorId: string | null = String(form.get("colector_id") ?? "") || null;
    let propusId: string | null = null;
    if (colectorId === "nou") {
      colectorId = null;
      const { data, error } = await sb.from("colectori_propusi").insert({
        firma_id: firmaId,
        cui: String(form.get("nou_cui")).trim(),
        denumire: String(form.get("nou_denumire")).trim(),
        autorizatie_numar: String(form.get("nou_autorizatie") ?? "").trim() || null,
        autorizatie_valabila_pana: String(form.get("nou_valabila") ?? "") || null,
      }).select("id").single();
      if (error) return { eroare: error.message };
      propusId = data.id;
    }
    const tip = String(form.get("tip"));
    const documentId = await incarcaDocument(sb, firmaId, user.id, form.get("document") as File | null, "contract");
    const coduri = tip === "colector_separat" ? form.getAll("coduri").map(String) : [];
    if (tip === "colector_separat" && coduri.length === 0) return { eroare: "Alege codurile de deșeuri din contractul separat." };
    const { error } = await sb.from("contracte").insert({
      firma_id: firmaId,
      punct_lucru_id: String(form.get("punct_lucru_id") ?? "") || null,
      colector_id: colectorId,
      colector_propus_id: propusId,
      tip,
      coduri_deseuri: coduri,
      numar: String(form.get("numar")).trim(),
      data: String(form.get("data")),
      valabil_pana_la: String(form.get("valabil_pana_la") ?? "") || null,
      document_id: documentId,
    });
    if (error) return { eroare: error.message };
  } catch (e) {
    return { eroare: (e as Error).message };
  }
  revalidatePath(`/f/${firmaId}/contracte`);
  return { ok: "Contractul a fost adăugat." };
}
