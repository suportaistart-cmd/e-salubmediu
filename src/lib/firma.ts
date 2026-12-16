import { notFound } from "next/navigation";
import { utilizatorCurent } from "@/lib/supabase/server";
import { POZA_MAX_OCTETI } from "@/lib/limite";

export type Rol = "admin_firma" | "operator" | "consultant";

export async function contextFirma(firmaId: string) {
  const { sb, user } = await utilizatorCurent();
  if (!user) notFound();
  const { data: firma } = await sb.from("firme").select("*").eq("id", firmaId).single();
  if (!firma) notFound();
  const { data: ap } = await sb
    .from("apartenente")
    .select("id, rol, puncte_lucru_permise")
    .eq("firma_id", firmaId)
    .eq("utilizator_id", user.id)
    .is("revocat_la", null)
    .maybeSingle();
  const rol = (ap?.rol ?? null) as Rol | null;
  return { sb, user, firma, rol, gestioneaza: rol === "admin_firma" || rol === "consultant" };
}

export const anCurent = () => new Date().getFullYear();

// Încarcă un fișier în Storage (dosar pe firmă) și îl înregistrează în tabelul documente.
export async function incarcaDocument(
  sb: Awaited<ReturnType<typeof contextFirma>>["sb"],
  firmaId: string,
  userId: string,
  fisier: File | null,
  tip: string,
): Promise<string | null> {
  if (!fisier || fisier.size === 0) return null;
  if (fisier.type.startsWith("image/") && fisier.size > POZA_MAX_OCTETI)
    throw new Error("Poza e la rezoluție prea mare (peste 1 MB). Fă o poză nouă din platformă sau încarcă documentul ca PDF.");
  const buf = new Uint8Array(await fisier.arrayBuffer());
  const hashBuf = await crypto.subtle.digest("SHA-256", buf);
  const hash = Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  const nume = fisier.name.replace(/[^\w.\-]+/g, "_");
  const cale = `${firmaId}/${crypto.randomUUID()}-${nume}`;
  const { error: eUp } = await sb.storage.from("documente").upload(cale, buf, { contentType: fisier.type || "application/octet-stream" });
  if (eUp) throw new Error(`Fișierul nu s-a încărcat: ${eUp.message}`);
  const { data, error } = await sb
    .from("documente")
    .insert({ firma_id: firmaId, cale_storage: cale, tip, denumire: fisier.name, hash, incarcat_de: userId })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}
