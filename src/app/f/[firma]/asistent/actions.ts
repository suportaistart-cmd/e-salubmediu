"use server";
import { revalidatePath } from "next/cache";
import { contextFirma } from "@/lib/firma";
import { cripteaza } from "@/lib/ai/cripto";
import { configFirma, EroareAI, noteazaUtilizare, raspundeAsistent, testeazaCheia } from "@/lib/ai";
import type { Furnizor } from "@/lib/ai/furnizori";
import { MODULE, moduleActive } from "@/lib/module";

type Stare = { eroare?: string; ok?: string };
const FURNIZORI: Furnizor[] = ["anthropic", "google", "openai"];

// Salvează cheia criptată, apoi o încearcă imediat cu o cerere foarte mică.
export async function salveazaCheia(firmaId: string, _: Stare, form: FormData): Promise<Stare> {
  const { sb, gestioneaza } = await contextFirma(firmaId);
  if (!gestioneaza) return { eroare: "Doar administratorul firmei sau consultantul pune cheia." };
  const furnizor = String(form.get("furnizor")) as Furnizor;
  if (!FURNIZORI.includes(furnizor)) return { eroare: "Alege serviciul AI." };
  const cheie = String(form.get("cheie") ?? "").trim();
  if (cheie.length < 20 || cheie.length > 300 || /\s/.test(cheie)) return { eroare: "Cheia nu pare completă. Copiaz-o din nou, întreagă, fără spații." };
  const model = String(form.get("model") ?? "").trim().slice(0, 80) || null;
  const regiune_ue = furnizor === "openai" && form.get("regiune_ue") === "on";
  let criptata: string;
  try {
    criptata = cripteaza(cheie, firmaId);
  } catch (e) {
    return { eroare: (e as Error).message };
  }
  const { error } = await sb.from("chei_ai").upsert({
    firma_id: firmaId, furnizor, model, regiune_ue, cheie_criptata: criptata, ultimele4: cheie.slice(-4), activ: true, verificata_la: null, setata_la: new Date().toISOString(),
  });
  if (error) return { eroare: error.message };
  revalidatePath(`/f/${firmaId}`, "layout");
  const t = await testeaza(firmaId);
  return t.eroare ? { eroare: `Cheia s-a salvat, dar testul nu a trecut: ${t.eroare}` } : { ok: "Cheia s-a salvat și funcționează. Modulul e activ." };
}

export async function testeaza(firmaId: string): Promise<Stare> {
  const { sb } = await contextFirma(firmaId);
  try {
    const cfg = await configFirma(sb, firmaId);
    if (!cfg) return { eroare: "Modulul nu e activ sau nu are cheie." };
    await noteazaUtilizare(sb, firmaId, "test");
    await testeazaCheia(cfg);
    await sb.from("chei_ai").update({ verificata_la: new Date().toISOString() }).eq("firma_id", firmaId);
    revalidatePath(`/f/${firmaId}/asistent`);
    return { ok: `Conexiunea funcționează (${cfg.model}).` };
  } catch (e) {
    return { eroare: e instanceof EroareAI ? e.message : "Testul nu a reușit." };
  }
}

export async function testeazaForm(firmaId: string, _stare: Stare): Promise<Stare> {
  void _stare;
  return testeaza(firmaId);
}

export async function seteazaActiv(firmaId: string, activ: boolean) {
  const { sb, gestioneaza } = await contextFirma(firmaId);
  if (!gestioneaza) return;
  await sb.from("chei_ai").update({ activ }).eq("firma_id", firmaId);
  revalidatePath(`/f/${firmaId}`, "layout");
}

export async function stergeCheia(firmaId: string) {
  const { sb, gestioneaza } = await contextFirma(firmaId);
  if (!gestioneaza) return;
  await sb.from("chei_ai").delete().eq("firma_id", firmaId);
  revalidatePath(`/f/${firmaId}`, "layout");
}

export type StareAsistent = { intrebare?: string; raspuns?: string; eroare?: string };

export async function intreaba(firmaId: string, _: StareAsistent, form: FormData): Promise<StareAsistent> {
  const { sb } = await contextFirma(firmaId);
  const intrebare = String(form.get("intrebare") ?? "").trim();
  if (!intrebare) return { eroare: "Scrie întrebarea." };
  try {
    const cfg = await configFirma(sb, firmaId);
    if (!cfg) return { intrebare, eroare: "Modulul AI nu e activ." };
    await noteazaUtilizare(sb, firmaId, "asistent");
    const active = await moduleActive(sb, firmaId);
    const raspuns = await raspundeAsistent(cfg, intrebare, MODULE.filter((m) => active.has(m.cod)).map((m) => m.nume));
    return { intrebare, raspuns };
  } catch (e) {
    return { intrebare, eroare: e instanceof EroareAI ? e.message : "Asistentul nu a putut răspunde." };
  }
}

