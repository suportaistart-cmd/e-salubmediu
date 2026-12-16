import { contextFirma } from "@/lib/firma";
import { anexa1An, frecventa, tone } from "../date";

// Evidența gestiunii deșeurilor (HG 856/2002 Anexa 1, OUG 92/2021 art. 48), pe punct de lucru și an, în tone.
export async function GET(req: Request, { params }: { params: Promise<{ firma: string }> }) {
  const { firma } = await params;
  const u = new URL(req.url);
  const an = Number(u.searchParams.get("an"));
  const punct = u.searchParams.get("punct") ?? "";
  const { sb, firma: f } = await contextFirma(firma);
  const [{ data: p }, randuri] = await Promise.all([
    sb.from("puncte_lucru").select("denumire").eq("id", punct).single(),
    anexa1An(sb, firma, an, punct),
  ]);
  const c = (v: string | number | null | undefined) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const linii = [
    [`Evidența gestiunii deșeurilor (HG 856/2002 Anexa 1; OUG 92/2021 art. 48)`, f.denumire, `CUI ${f.cui}`, p?.denumire ?? "", an].map(c).join(";"),
    ["Luna", "Cod deșeu", "Starea fizică", "Unitatea de măsură", "Generată", "Valorificată", "Eliminată final", "Rămasă în stoc",
     "Secția", "Tip stocare", "Tratare", "Mijloc de transport", "Destinația", "Frecvența colectării",
     "Operația de valorificare", "Agentul economic care valorifică", "Operația de eliminare", "Agentul economic care elimină"].map(c).join(";"),
    ...randuri.map((r) => [
      r.luna.slice(0, 7), r.cod_deseu, r.stare_fizica ?? "solidă", "t", tone(r.generat_kg), tone(r.valorificat_kg), tone(r.eliminat_kg), tone(r.stoc_kg),
      p?.denumire ?? "", r.tip_stocare ?? "CT", "fără tratare", r.mijloace_transport, r.destinatii, frecventa(r),
      r.operatii_valorificare, r.operatori_valorificare, r.operatii_eliminare, r.operatori_eliminare,
    ].map(c).join(";")),
  ];
  return new Response("﻿" + linii.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="evidenta-${f.cui}-${an}.csv"`,
    },
  });
}
