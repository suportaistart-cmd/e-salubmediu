"use server";
import { revalidatePath } from "next/cache";
import { contextFirma, incarcaDocument } from "@/lib/firma";
import type { StareForm } from "@/components/form-actiune";

const txt = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const opt = (f: FormData, k: string) => txt(f, k) || null;

// Rulează inserarea cu documentul obligatoriu încărcat; erorile din baza de date (verificările automate) ajung la utilizator.
async function cuDocument(firmaId: string, form: FormData, tipDoc: string, cale: string,
  scrie: (sb: Awaited<ReturnType<typeof contextFirma>>["sb"], documentId: string) => PromiseLike<{ error: { message: string } | null }>,
  ok: string): Promise<StareForm> {
  const { sb, user } = await contextFirma(firmaId);
  try {
    const doc = await incarcaDocument(sb, firmaId, user.id, form.get("document") as File | null, tipDoc);
    if (!doc) return { eroare: "Încarcă documentul (PDF sau poză)." };
    const { error } = await scrie(sb, doc);
    if (error) return { eroare: error.message.includes("unique") || error.message.includes("duplicate") ? "Documentul acesta e deja înregistrat." : error.message };
  } catch (e) {
    return { eroare: (e as Error).message };
  }
  revalidatePath(`/f/${firmaId}/obligatii/${cale}`);
  revalidatePath(`/f/${firmaId}`);
  return { ok };
}

export async function seteazaModul(firmaId: string, modul: string, activ: boolean) {
  const { sb } = await contextFirma(firmaId);
  await sb.from("module_firma").upsert({ firma_id: firmaId, modul, activ, modificat_la: new Date().toISOString() });
  revalidatePath(`/f/${firmaId}`, "layout");
}

export async function profilAlimentar(firmaId: string, punctId: string, valoare: boolean) {
  const { sb } = await contextFirma(firmaId);
  await sb.from("puncte_lucru").update({ profil_alimentar: valoare }).eq("id", punctId).eq("firma_id", firmaId);
  revalidatePath(`/f/${firmaId}/obligatii/ddd`);
}

export async function adaugaDdd(firmaId: string, _: StareForm, f: FormData): Promise<StareForm> {
  const operatii = f.getAll("operatii").map(String);
  if (operatii.length === 0) return { eroare: "Bifează ce s-a făcut: dezinsecție, deratizare sau dezinfecție." };
  return cuDocument(firmaId, f, "proces_verbal_ddd", "ddd", (sb, doc) => sb.from("lucrari_ddd").insert({
    firma_id: firmaId, punct_lucru_id: txt(f, "punct_lucru_id"), data: txt(f, "data"), operatii,
    operator_denumire: txt(f, "operator_denumire"), operator_cui: txt(f, "operator_cui"), licenta_anrsc: txt(f, "licenta_anrsc"),
    licenta_valabila_pana: txt(f, "licenta_valabila_pana"), numar_proces_verbal: txt(f, "numar_proces_verbal"), document_id: doc,
  }), "Procesul-verbal a fost înregistrat.");
}

export async function adaugaCaracterizare(firmaId: string, _: StareForm, f: FormData): Promise<StareForm> {
  return cuDocument(firmaId, f, "buletin_analiza", "periculoase", (sb, doc) => sb.from("caracterizari_deseuri").insert({
    firma_id: firmaId, punct_lucru_id: txt(f, "punct_lucru_id"), cod_deseu: txt(f, "cod_deseu"), data_analiza: txt(f, "data_analiza"),
    laborator: txt(f, "laborator"), numar_buletin: txt(f, "numar_buletin"), proprietati_hp: opt(f, "proprietati_hp"), document_id: doc,
  }), "Caracterizarea a fost înregistrată.");
}

export async function adaugaAprobare(firmaId: string, _: StareForm, f: FormData): Promise<StareForm> {
  const coduri = f.getAll("coduri").map(String);
  if (coduri.length === 0) return { eroare: "Alege codurile din aprobare." };
  return cuDocument(firmaId, f, "aprobare_transport", "periculoase", (sb, doc) => sb.from("aprobari_transport").insert({
    firma_id: firmaId, colector_id: opt(f, "colector_id"), destinatar: txt(f, "destinatar"), coduri_deseuri: coduri, numar: txt(f, "numar"),
    data_emiterii: txt(f, "data_emiterii"), valabil_pana_la: txt(f, "valabil_pana_la"), document_id: doc,
  }), "Aprobarea a fost înregistrată.");
}

export async function adaugaDocumentAnual(firmaId: string, cale: string, _: StareForm, f: FormData): Promise<StareForm> {
  const tip = txt(f, "tip");
  return cuDocument(firmaId, f, tip, cale, (sb, doc) => sb.from("documente_anuale").insert({
    firma_id: firmaId, tip, an: Number(txt(f, "an")), depus_la: txt(f, "depus_la"), numar_inregistrare: opt(f, "numar_inregistrare"), document_id: doc,
  }), "Dovada a fost înregistrată.");
}

export async function adaugaAutorizatie(firmaId: string, _: StareForm, f: FormData): Promise<StareForm> {
  return cuDocument(firmaId, f, "autorizatie_mediu", "autorizatie", (sb, doc) => sb.from("autorizatii_mediu").insert({
    firma_id: firmaId, punct_lucru_id: opt(f, "punct_lucru_id"), numar: txt(f, "numar"), data_emiterii: txt(f, "data_emiterii"),
    emitent: txt(f, "emitent"), document_id: doc,
  }), "Autorizația a fost înregistrată.");
}

export async function adaugaCertificat(firmaId: string, _: StareForm, f: FormData): Promise<StareForm> {
  return cuDocument(firmaId, f, "certificat_instruire", "autorizatie", (sb, doc) => sb.from("persoane_firma")
    .update({ certificat_document_id: doc, certificat_valabil_pana: opt(f, "certificat_valabil_pana") })
    .eq("id", txt(f, "persoana_id")).eq("firma_id", firmaId), "Certificatul a fost înregistrat.");
}
