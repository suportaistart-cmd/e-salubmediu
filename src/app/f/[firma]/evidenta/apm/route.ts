import { contextFirma } from "@/lib/firma";
import { anexa1An, tone } from "../date";

// Datele anuale centralizate pentru raportarea la APM până la 15 martie (OUG 92/2021 art. 48 alin. (1); HG 856/2002 art. 1 alin. (2)):
// pe punct de lucru și cod, în tone, cu operațiile și operatorii. Se introduc în chestionarul din SIM (ANMAP, fosta ANPM).
export async function GET(req: Request, { params }: { params: Promise<{ firma: string }> }) {
  const { firma } = await params;
  const an = Number(new URL(req.url).searchParams.get("an"));
  const { sb, firma: f } = await contextFirma(firma);
  const [{ data: puncte }, { data: coduri }, randuri] = await Promise.all([
    sb.from("puncte_lucru").select("id, denumire, adresa").eq("firma_id", firma),
    sb.from("coduri_deseuri").select("cod, denumire, periculos"),
    anexa1An(sb, firma, an),
  ]);
  const pct = new Map((puncte ?? []).map((p) => [p.id, p]));
  const den = new Map((coduri ?? []).map((x) => [x.cod, x]));
  type Tot = { punct: string; cod: string; stare: string; gen: number; val: number; elim: number; stoc: number; opV: Set<string>; agV: Set<string>; opE: Set<string>; agE: Set<string> };
  const tot = new Map<string, Tot>();
  const add = (s: Set<string>, v: string | null) => v?.split(", ").forEach((x) => x && s.add(x));
  for (const r of randuri) {
    const k = `${r.punct_lucru_id}|${r.cod_deseu}`;
    if (!tot.has(k)) tot.set(k, { punct: r.punct_lucru_id, cod: r.cod_deseu, stare: r.stare_fizica ?? "solidă", gen: 0, val: 0, elim: 0, stoc: 0, opV: new Set(), agV: new Set(), opE: new Set(), agE: new Set() });
    const t = tot.get(k)!;
    t.gen += Number(r.generat_kg); t.val += Number(r.valorificat_kg); t.elim += Number(r.eliminat_kg);
    t.stoc = Number(r.stoc_kg); // stocul de la sfârșitul ultimei luni cu predări
    add(t.opV, r.operatii_valorificare); add(t.agV, r.operatori_valorificare); add(t.opE, r.operatii_eliminare); add(t.agE, r.operatori_eliminare);
  }
  const c = (v: string | number | null | undefined) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const j = (s: Set<string>) => [...s].join(", ");
  const linii = [
    [`Date pentru raportarea anuală la APM (OUG 92/2021 art. 48), anul ${an}`, f.denumire, `CUI ${f.cui}`].map(c).join(";"),
    ["Punct de lucru", "Adresa", "Cod deșeu", "Denumire deșeu", "Periculos", "Starea fizică", "Generată (t)", "Valorificată (t)", "Eliminată final (t)",
     "Stoc la 31.12 (t)", "Operații de valorificare", "Agenți economici care valorifică", "Operații de eliminare", "Agenți economici care elimină"].map(c).join(";"),
    ...[...tot.values()].sort((a, b) => (pct.get(a.punct)?.denumire ?? "").localeCompare(pct.get(b.punct)?.denumire ?? "") || a.cod.localeCompare(b.cod)).map((t) => [
      pct.get(t.punct)?.denumire, pct.get(t.punct)?.adresa, t.cod, den.get(t.cod)?.denumire, den.get(t.cod)?.periculos ? "da" : "nu", t.stare,
      tone(t.gen), tone(t.val), tone(t.elim), tone(t.stoc), j(t.opV), j(t.agV), j(t.opE), j(t.agE),
    ].map(c).join(";")),
  ];
  return new Response("﻿" + linii.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="raportare-apm-${f.cui}-${an}.csv"`,
    },
  });
}
