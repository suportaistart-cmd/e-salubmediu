"use server";
import { revalidatePath } from "next/cache";
import { contextFirma } from "@/lib/firma";

export async function confirmaLuna(firmaId: string, punctId: string, luna: string) {
  const { sb } = await contextFirma(firmaId);
  await sb.rpc("confirma_luna", { p_punct: punctId, p_luna: luna });
  revalidatePath(`/f/${firmaId}/evidenta`);
  revalidatePath(`/f/${firmaId}`);
}

export async function inchideLuna(firmaId: string, punctId: string, luna: string) {
  const { sb } = await contextFirma(firmaId);
  await sb.rpc("inchide_luna", { p_punct: punctId, p_luna: luna });
  revalidatePath(`/f/${firmaId}/evidenta`);
}

export async function salveazaStocare(firmaId: string, punctId: string, cod: string, form: FormData) {
  const { sb } = await contextFirma(firmaId);
  await sb.from("stocare_deseuri").upsert({
    firma_id: firmaId, punct_lucru_id: punctId, cod_deseu: cod,
    tip_stocare: String(form.get("tip_stocare")), stare_fizica: String(form.get("stare_fizica")),
  }, { onConflict: "punct_lucru_id,cod_deseu" });
  revalidatePath(`/f/${firmaId}/evidenta`);
}
