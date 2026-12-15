"use server";
import { revalidatePath } from "next/cache";
import { contextFirma } from "@/lib/firma";

type Stare = { eroare?: string; ok?: string };

export async function adaugaTomberoane(firmaId: string, _: Stare, form: FormData): Promise<Stare> {
  const { sb } = await contextFirma(firmaId);
  const luna = String(form.get("luna") ?? "");
  if (!/^\d{4}-\d{2}$/.test(luna)) return { eroare: "Alege luna." };
  const nr = (k: string) => Number(String(form.get(k) ?? "").replace(",", "."));
  const volum = Math.round(nr("volum_l")), containere = Math.round(nr("nr_containere")), ridicari = Math.round(nr("nr_ridicari") * 100) / 100;
  if (!(volum > 0) || !(containere > 0) || !(ridicari > 0)) return { eroare: "Volumul, numărul de containere și ridicările trebuie să fie mai mari ca zero." };
  const { error } = await sb.from("tomberoane_lunare").insert({
    firma_id: firmaId,
    punct_lucru_id: String(form.get("punct_lucru_id")),
    luna: `${luna}-01`,
    tarif_id: String(form.get("tarif_id")).split("|")[0],
    fractie: String(form.get("tarif_id")).split("|")[1] || null,
    volum_l: volum,
    nr_containere: containere,
    frecventa: String(form.get("frecventa") ?? "").trim(),
    nr_ridicari: ridicari,
    separare_incorecta: form.get("separare_incorecta") === "on",
  });
  if (error) return { eroare: error.message };
  revalidatePath(`/f/${firmaId}/tomberoane`);
  return { ok: "Salvat." };
}

export async function stergeTomberoane(firmaId: string, id: string) {
  const { sb } = await contextFirma(firmaId);
  await sb.from("tomberoane_lunare").delete().eq("id", id).eq("firma_id", firmaId);
  revalidatePath(`/f/${firmaId}/tomberoane`);
}
