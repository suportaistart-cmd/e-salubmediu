import Link from "next/link";
import { contextFirma } from "@/lib/firma";
import { data as fData, kg } from "@/lib/format";
import { Card, Tabel, Titlu } from "@/components/ui";
import { FormPredare } from "./form-predare";
import { stergePredare } from "./actions";
import { modulAIActiv } from "@/lib/ai";

export default async function Predari({ params, searchParams }: { params: Promise<{ firma: string }>; searchParams: Promise<{ luna?: string }> }) {
  const { firma } = await params;
  const luna = (await searchParams).luna ?? new Date().toISOString().slice(0, 7);
  const { sb, gestioneaza } = await contextFirma(firma);
  const citireAI = await modulAIActiv(sb, firma);
  const inceput = `${luna}-01`;
  const d = new Date(inceput); d.setMonth(d.getMonth() + 1);
  const sfarsit = d.toISOString().slice(0, 10);
  // Predările obișnuite: ce s-a predat luna trecută (pe document) și nu s-a predat încă luna aceasta.
  const lunaAceasta = new Date().toISOString().slice(0, 7);
  const t = new Date(`${lunaAceasta}-01`); t.setMonth(t.getMonth() - 1);
  const inceputTrecuta = t.toISOString().slice(0, 10);
  const n = new Date(`${lunaAceasta}-01`); n.setMonth(n.getMonth() + 1);
  const sfarsitAceasta = n.toISOString().slice(0, 10);
  const [{ data: puncte }, { data: contracte }, { data: coduri }, { data: densitati }, { data: predari }, { data: recente }] = await Promise.all([
    sb.from("puncte_lucru").select("id, denumire, profiluri_activitate(coduri_deseuri_tipice)").eq("firma_id", firma).eq("activ", true),
    sb.from("contracte").select("id, tip, numar, coduri_deseuri, colectori(denumire), colectori_propusi(denumire)").eq("firma_id", firma),
    sb.from("coduri_deseuri").select("cod, denumire, periculos").order("cod"),
    sb.from("densitati").select("coduri, kg_m3"),
    sb.from("predari").select("id, data, cod_deseu, cantitate_kg, volum_litri, sursa, tip_document, numar_document, destinatie, avertisment, anexa3_numar, expeditie_numar, confirmat_la, puncte_lucru(denumire), colectori(denumire), colectori_propusi(denumire)")
      .eq("firma_id", firma).gte("data", inceput).lt("data", sfarsit).order("data", { ascending: false }),
    sb.from("predari").select("data, punct_lucru_id, contract_id, cod_deseu, tip_document, mijloc_transport")
      .eq("firma_id", firma).eq("sursa", "document").gte("data", inceputTrecuta).lt("data", sfarsitAceasta).order("data", { ascending: false }),
  ]);
  type Rec = { data: string; punct_lucru_id: string; contract_id: string | null; cod_deseu: string; tip_document: string | null; mijloc_transport: string };
  const cheie = (r: Rec) => `${r.punct_lucru_id}|${r.contract_id}|${r.cod_deseu}`;
  const rec = (recente ?? []) as Rec[];
  const deja = new Set(rec.filter((r) => r.data.slice(0, 7) === lunaAceasta).map(cheie));
  const recurente = new Map<string, Rec>();
  for (const r of rec) if (r.contract_id && r.data.slice(0, 7) !== lunaAceasta && !deja.has(cheie(r)) && !recurente.has(cheie(r))) recurente.set(cheie(r), r);
  const dens: Record<string, number> = {};
  for (const r of densitati ?? []) for (const c of r.coduri) dens[c] = Number(r.kg_m3);
  type Pct = { id: string; denumire: string; profiluri_activitate: { coduri_deseuri_tipice: string[] } | null };
  type Ctr = { id: string; tip: string; numar: string; coduri_deseuri: string[]; colectori: { denumire: string } | null; colectori_propusi: { denumire: string } | null };
  type Pr = { id: string; data: string; cod_deseu: string; cantitate_kg: number; volum_litri: number | null; sursa: string; tip_document: string | null; numar_document: string | null;
    destinatie: string; avertisment: string | null; anexa3_numar: number | null; expeditie_numar: number | null; confirmat_la: string | null; puncte_lucru: { denumire: string } | null;
    colectori: { denumire: string } | null; colectori_propusi: { denumire: string } | null };

  return (
    <>
      <Titlu titlu="Predări" subtitlu="Fiecare predare intră automat în evidența lunară HG 856, pe codul ei." />
      <div className="space-y-5">
        <Card titlu="Predare nouă">
          <FormPredare firmaId={firma}
            puncte={((puncte ?? []) as unknown as Pct[]).map((x) => ({ id: x.id, denumire: x.denumire, tipice: x.profiluri_activitate?.coduri_deseuri_tipice ?? [] }))}
            contracte={((contracte ?? []) as unknown as Ctr[]).map((c) => ({
              id: c.id, coduri: c.coduri_deseuri,
              eticheta: `${c.colectori?.denumire ?? c.colectori_propusi?.denumire} (${c.tip === "operator_uat" ? "operator UAT" : "contract separat"}, nr. ${c.numar})`,
            }))}
            coduri={coduri ?? []} densitati={dens} citireAI={citireAI}
            recurente={[...recurente.values()].map((r) => ({
              punct_lucru_id: r.punct_lucru_id, contract_id: r.contract_id!, cod_deseu: r.cod_deseu,
              tip_document: r.tip_document ?? "aviz", mijloc_transport: r.mijloc_transport,
            }))} />
        </Card>
        <Card titlu="Predările lunii" actiune={<form className="flex items-center gap-2 text-sm"><input type="month" name="luna" defaultValue={luna} className="rounded border border-stone-300 px-2 py-1" /><button className="underline">Arată</button></form>}>
          {(predari ?? []).length === 0 ? <p className="text-sm text-stone-600">Nicio predare în această lună.</p> : (
            <Tabel cap={["Data", "Punct", "Cod", "Cantitate", "Către", "Document", "Destinație", ""]}>
              {((predari ?? []) as unknown as Pr[]).map((p) => (
                <tr key={p.id}>
                  <td className="px-2 py-2">{fData(p.data)}</td>
                  <td className="px-2 py-2">{p.puncte_lucru?.denumire}</td>
                  <td className="px-2 py-2 font-mono">{p.cod_deseu}</td>
                  <td className="px-2 py-2">{kg(p.cantitate_kg)}{p.volum_litri && <span className="block text-xs text-stone-500">din {p.volum_litri} l</span>}</td>
                  <td className="px-2 py-2">{p.colectori?.denumire ?? p.colectori_propusi?.denumire}</td>
                  <td className="px-2 py-2">{p.sursa === "declaratie" ? <span className="text-stone-600">conform declarației{p.confirmat_la ? " ✓" : " (neconfirmat)"}</span> : `${p.tip_document} ${p.numar_document}`}</td>
                  <td className="px-2 py-2">{p.destinatie === "reciclare" ? "reciclare" : "rezidual"}{p.avertisment && <span className="block text-xs text-amber-800">{p.avertisment}</span>}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right">
                    {p.expeditie_numar
                      ? <Link className="text-green-800 underline" href={`/f/${firma}/predari/${p.id}/expeditie`}>Formular expediție</Link>
                      : p.anexa3_numar && <Link className="text-green-800 underline" href={`/f/${firma}/predari/${p.id}/anexa3`}>Anexa 3</Link>}
                    {gestioneaza && p.sursa === "document" && (
                      <form action={stergePredare.bind(null, firma, p.id)} className="ml-3 inline"><button className="text-red-700 underline">Șterge</button></form>
                    )}
                  </td>
                </tr>
              ))}
            </Tabel>
          )}
        </Card>
      </div>
    </>
  );
}
