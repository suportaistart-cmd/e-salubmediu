"use server";
import { revalidatePath } from "next/cache";
import { contextFirma, incarcaDocument } from "@/lib/firma";

type Stare = { eroare?: string; ok?: string };
const TIPURI = { predari: "document_predare", decizii_impunere: "decizie_impunere", plati: "dovada_plata", contracte: "contract" } as const;
export type TabelCopie = keyof typeof TIPURI;

// Adaugă copia care lipsește la un rând existent; nu înlocuiește o copie deja încărcată.
export async function ataseazaCopie(firmaId: string, tabel: TabelCopie, id: string, _: Stare, form: FormData): Promise<Stare> {
  if (!Object.hasOwn(TIPURI, tabel)) return { eroare: "Document necunoscut." };
  const { sb, user } = await contextFirma(firmaId);
  try {
    const { data: rand } = await sb.from(tabel).select("id, document_id").eq("id", id).eq("firma_id", firmaId).maybeSingle();
    if (!rand) return { eroare: "Înregistrarea nu mai există." };
    if (rand.document_id) return { eroare: "Copia e deja încărcată." };
    const doc = await incarcaDocument(sb, firmaId, user.id, form.get("document") as File | null, TIPURI[tabel]);
    if (!doc) return { eroare: "Alege copia documentului (PDF sau poză)." };
    const { data, error } = await sb.from(tabel).update({ document_id: doc }).eq("id", id).eq("firma_id", firmaId).is("document_id", null).select("id");
    if (error) return { eroare: error.message };
    if (!data?.length) return { eroare: "Copia nu s-a putut salva: nu ai drept de modificare." };
  } catch (e) {
    return { eroare: (e as Error).message };
  }
  revalidatePath(`/f/${firmaId}/dosar`);
  return { ok: "Copia e salvată." };
}

// Autorizația nouă a colectorului, pe codurile din contract.
export async function adaugaAutorizatie(firmaId: string, contractId: string, _: Stare, form: FormData): Promise<Stare> {
  const { sb, user } = await contextFirma(firmaId);
  try {
    const { data: c } = await sb.from("contracte").select("colector_id, coduri_deseuri, colectori(cui, denumire)").eq("id", contractId).eq("firma_id", firmaId).maybeSingle();
    const col = c?.colectori as unknown as { cui: string; denumire: string } | null;
    if (!c || !col) return { eroare: "Contractul nu are un colector din registru." };
    const numar = String(form.get("numar") ?? "").trim();
    const valabil = String(form.get("valabil_pana_la") ?? "");
    if (!numar || !valabil) return { eroare: "Trece numărul autorizației și data până la care e valabilă." };
    const { data: exista } = await sb.from("autorizatii_colectori").select("id").eq("colector_id", c.colector_id).eq("numar", numar).limit(1);
    if (exista?.length) return { eroare: `Autorizația nr. ${numar} e deja în registru.` };
    const doc = await incarcaDocument(sb, firmaId, user.id, form.get("document") as File | null, "autorizatie");
    if (!doc) return { eroare: "Încarcă autorizația (PDF sau poză)." };
    const { error } = await sb.rpc("adauga_colector", {
      p_firma: firmaId, p_cui: col.cui, p_denumire: col.denumire, p_aut_numar: numar, p_aut_valabil: valabil, p_coduri: c.coduri_deseuri, p_document: doc,
    });
    if (error) return { eroare: error.message };
  } catch (e) {
    return { eroare: (e as Error).message };
  }
  revalidatePath(`/f/${firmaId}/dosar`);
  return { ok: "Autorizația e salvată." };
}
