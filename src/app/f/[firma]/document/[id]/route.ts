import { notFound, redirect } from "next/navigation";
import { contextFirma } from "@/lib/firma";

// Deschide un document încărcat (dovadă) printr-un link temporar; RLS pe documente și pe Storage decide accesul.
export async function GET(_: Request, { params }: { params: Promise<{ firma: string; id: string }> }) {
  const { firma, id } = await params;
  const { sb } = await contextFirma(firma);
  const { data: d } = await sb.from("documente").select("cale_storage").eq("id", id).eq("firma_id", firma).maybeSingle();
  if (!d) notFound();
  const { data: u } = await sb.storage.from("documente").createSignedUrl(d.cale_storage, 300);
  if (!u?.signedUrl) notFound();
  redirect(u.signedUrl);
}
