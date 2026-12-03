"use server";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

export type Stare = { eroare?: string; info?: string };

export async function autentificare(_: Stare, form: FormData): Promise<Stare> {
  const sb = await supabaseServer();
  const email = String(form.get("email") ?? "").trim();
  const parola = String(form.get("parola") ?? "");
  const inapoi = String(form.get("inapoi") ?? "/") || "/";
  if (form.get("mod") === "cont_nou") {
    const nume = String(form.get("nume") ?? "").trim();
    const { error } = await sb.auth.signUp({ email, password: parola, options: { data: { nume } } });
    if (error) return { eroare: traduce(error.message) };
    return { info: "Contul a fost creat. Dacă primești un e-mail de confirmare, deschide linkul, apoi intră în cont." };
  }
  const { error } = await sb.auth.signInWithPassword({ email, password: parola });
  if (error) return { eroare: traduce(error.message) };
  redirect(inapoi.startsWith("/") ? inapoi : "/");
}

export async function iesire() {
  const sb = await supabaseServer();
  await sb.auth.signOut();
  redirect("/login");
}

function traduce(m: string) {
  if (/invalid login/i.test(m)) return "E-mail sau parolă greșită.";
  if (/already registered/i.test(m)) return "Există deja un cont cu acest e-mail.";
  if (/password/i.test(m)) return "Parola trebuie să aibă cel puțin 8 caractere.";
  return m;
}
