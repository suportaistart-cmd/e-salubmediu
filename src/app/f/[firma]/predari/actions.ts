"use server";
import { revalidatePath } from "next/cache";
import { contextFirma, incarcaDocument } from "@/lib/firma";

type Stare = { eroare?: string; ok?: string; avertisment?: string };

export async function adaugaPredare(firmaId: string, _: Stare, form: FormData): Promise<Stare> {
  const { sb, user } = await contextFirma(firmaId);
  const contractId = String(form.get("contract_id"));
  const { data: contract } = await sb.from("contracte").select("id, colector_id, colector_propus_id").eq("id", contractId).single();
  if (!contract) return { eroare: "Alege contractul / colectorul." };
  const cod = String(form.get("cod_deseu"));
  const tipDoc = String(form.get("tip_document"));
  const nrDoc = String(form.get("numar_document")).trim();
  if (contract.colector_id) {
    const { data: folosit } = await sb.rpc("document_deja_folosit", { p_colector: contract.colector_id, p_tip: tipDoc, p_numar: nrDoc, p_cod: cod });
    if (folosit) return { eroare: "Acest document de predare este deja înregistrat. Un document se folosește o singură dată." };
  }
  const volum = Number(form.get("volum_litri") || 0) * Number(form.get("nr_recipiente") || 1);
  let cantitate = Number(form.get("cantitate_kg") || 0);
  let densitate: number | null = null;
  if (form.get("mod") === "volum") {
    const { data: d } = await sb.rpc("densitate_cod", { p_cod: cod });
    densitate = d as number | null;
    if (!densitate) return { eroare: "Nu există densitate pentru acest cod: introdu greutatea în kg." };
    cantitate = Math.round((volum / 1000) * densitate * 1000) / 1000;
  }
  if (!(cantitate > 0)) return { eroare: "Cantitatea trebuie să fie mai mare decât zero." };
  try {
    const documentId = await incarcaDocument(sb, firmaId, user.id, form.get("document") as File | null, "document_predare");
    const { data, error } = await sb.from("predari").insert({
      firma_id: firmaId,
      punct_lucru_id: String(form.get("punct_lucru_id")),
      contract_id: contract.id,
      colector_id: contract.colector_id,
      colector_propus_id: contract.colector_propus_id,
      cod_deseu: cod,
      cantitate_kg: cantitate,
      volum_litri: form.get("mod") === "volum" ? volum : null,
      densitate_kg_m3: densitate,
      data: String(form.get("data")),
      tip_document: tipDoc,
      numar_document: nrDoc,
      mijloc_transport: String(form.get("mijloc_transport") || "AS"),
      document_id: documentId,
      introdus_de: user.id,
    }).select("avertisment, cantitate_kg").single();
    if (error) {
      if (error.code === "23505") return { eroare: "Acest document de predare este deja înregistrat." };
      return { eroare: error.message };
    }
    revalidatePath(`/f/${firmaId}/predari`);
    return { ok: `Predarea de ${Number(data.cantitate_kg).toLocaleString("ro-RO")} kg a fost salvată.`, avertisment: data.avertisment ?? undefined };
  } catch (e) {
    return { eroare: (e as Error).message };
  }
}

export async function stergePredare(firmaId: string, id: string) {
  const { sb } = await contextFirma(firmaId);
  await sb.from("predari").delete().eq("id", id).eq("sursa", "document");
  revalidatePath(`/f/${firmaId}/predari`);
}

