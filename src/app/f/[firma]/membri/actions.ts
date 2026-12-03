"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { contextFirma, incarcaDocument } from "@/lib/firma";

type Stare = { eroare?: string; ok?: string; link?: string };

export async function invita(firmaId: string, _: Stare, form: FormData): Promise<Stare> {
  const { sb, user } = await contextFirma(firmaId);
  const { data, error } = await sb.from("invitatii").insert({
    firma_id: firmaId, email: String(form.get("email")).trim().toLowerCase(), rol: String(form.get("rol")), creat_de: user.id,
  }).select("token").single();
  if (error) return { eroare: error.message.includes("row-level") ? "Doar administratorul firmei poate invita." : error.message };
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  return { ok: "Invitația e gata. Trimite linkul persoanei (e valabil 7 zile):", link: `${origin}/invitatie/${data.token}` };
}

export async function revoca(firmaId: string, apartenentaId: string) {
  const { sb } = await contextFirma(firmaId);
  await sb.rpc("revoca_membru", { p_apartenenta: apartenentaId });
  revalidatePath(`/f/${firmaId}/membri`);
}

export async function puncteOperator(firmaId: string, apartenentaId: string, form: FormData) {
  const { sb } = await contextFirma(firmaId);
  const puncte = form.getAll("puncte").map(String);
  await sb.rpc("seteaza_puncte_operator", { p_apartenenta: apartenentaId, p_puncte: puncte });
  revalidatePath(`/f/${firmaId}/membri`);
}

export async function adaugaPersoana(firmaId: string, _: Stare, form: FormData): Promise<Stare> {
  const { sb, user } = await contextFirma(firmaId);
  try {
    const doc = await incarcaDocument(sb, firmaId, user.id, form.get("document") as File | null, "numire");
    const { error } = await sb.from("persoane_firma").insert({
      firma_id: firmaId, rol: String(form.get("rol")), nume: String(form.get("nume")).trim(),
      functie: String(form.get("functie") ?? "").trim() || null, document_numire_id: doc,
    });
    if (error) return { eroare: error.message };
  } catch (e) {
    return { eroare: (e as Error).message };
  }
  revalidatePath(`/f/${firmaId}/membri`);
  return { ok: "Salvat." };
}
