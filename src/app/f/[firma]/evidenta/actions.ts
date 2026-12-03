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
