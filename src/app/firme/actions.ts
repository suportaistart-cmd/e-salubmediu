"use server";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

export async function creeazaFirma(_: { eroare?: string }, form: FormData): Promise<{ eroare?: string }> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("creeaza_firma", {
    p_cui: String(form.get("cui") ?? ""),
    p_denumire: String(form.get("denumire") ?? "").trim(),
    p_nr_reg_com: String(form.get("nr_reg_com") ?? "").trim() || null,
    p_sediu: String(form.get("sediu") ?? "").trim() || null,
  });
  if (error) return { eroare: error.message };
  redirect(`/f/${data}/puncte?nou=1`);
}
