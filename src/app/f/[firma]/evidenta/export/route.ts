import { contextFirma } from "@/lib/firma";
import { evidentaAn } from "../date";

export async function GET(req: Request, { params }: { params: Promise<{ firma: string }> }) {
  const { firma } = await params;
  const u = new URL(req.url);
  const an = Number(u.searchParams.get("an"));
  const punct = u.searchParams.get("punct") ?? "";
  const { sb, firma: f } = await contextFirma(firma);
  const { data: p } = await sb.from("puncte_lucru").select("denumire").eq("id", punct).single();
  const randuri = await evidentaAn(sb, firma, punct, an);
  const n = (v: number | null) => (v == null ? "" : String(Number(v)).replace(".", ","));
  const linii = [
    `Evidența gestiunii deșeurilor (HG 856/2002 Anexa 1);${f.denumire};CUI ${f.cui};${p?.denumire ?? ""};${an}`,
    "Luna;Cod deșeu;Cantitate generată (kg);Valorificată (kg);Eliminată (kg);Din declarație (kg);Din documente (kg);Nr. predări",
    ...randuri.map((r) =>
      [r.luna.slice(0, 7), r.cod_deseu, n(r.total_kg), n(r.valorificare_kg), n(r.eliminare_kg), n(r.din_declaratie_kg), n(r.din_documente_kg), r.nr_predari].join(";"),
    ),
  ];
  return new Response("﻿" + linii.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="evidenta-${f.cui}-${an}.csv"`,
    },
  });
}
