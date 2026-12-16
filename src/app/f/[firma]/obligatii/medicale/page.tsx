import Link from "next/link";
import { anCurent, contextFirma } from "@/lib/firma";
import { data as fData, dupaZile, kg } from "@/lib/format";
import { Card, Mesaj, Tabel, Titlu } from "@/components/ui";
import { DocumenteAnuale } from "../documente-anuale";

export default async function Medicale({ params }: { params: Promise<{ firma: string }> }) {
  const { firma } = await params;
  const { sb } = await contextFirma(firma);
  const an = anCurent();
  const [{ data: pred }, { data: stoc }, { data: contr }] = await Promise.all([
    sb.from("predari").select("cod_deseu, cantitate_kg, coduri_deseuri(denumire, periculos)").eq("firma_id", firma).like("cod_deseu", "18%").gte("data", `${an - 1}-01-01`).lte("data", `${an - 1}-12-31`),
    sb.from("medicale_stocare").select("*, puncte_lucru(denumire)").eq("firma_id", firma).gt("zile", 2).gte("data", dupaZile(-365)).order("data", { ascending: false }),
    sb.from("contracte").select("numar, data, valabil_pana_la, coduri_deseuri, colectori(denumire)").eq("firma_id", firma),
  ]);
  const pe = new Map<string, { d: string; p: boolean; kg: number }>();
  for (const x of pred ?? []) {
    const c = x.coduri_deseuri as unknown as { denumire: string; periculos: boolean } | null;
    const e = pe.get(x.cod_deseu) ?? { d: c?.denumire ?? "", p: !!c?.periculos, kg: 0 };
    e.kg += Number(x.cantitate_kg); pe.set(x.cod_deseu, e);
  }
  const contracte = (contr ?? []).filter((c) => (c.coduri_deseuri as string[]).some((k) => k.startsWith("18")));
  return (
    <>
      <Titlu titlu="Deșeuri medicale și veterinare" subtitlu="Normele tehnice aprobate prin Ord. MS 1226/2012: plan propriu, coordonator certificat, instruire anuală, contract cu operator autorizat, stocare limitată, raport anual." />
      <p className="mb-4 text-sm"><Link className="text-green-800 underline" href={`/f/${firma}/ghid/medicale`}>Ce cere legea</Link></p>
      <div className="space-y-5">
        <Mesaj tip="atentie">Pentru cabinetele veterinare (coduri 18 02) nu am găsit o normă specifică: se aplică regulile generale pentru deșeuri și, la cele cu *, modulul Deșeuri periculoase.</Mesaj>
        <Card titlu="Contracte pentru coduri 18">
          {contracte.length === 0 ? <Mesaj tip="eroare">Niciun contract cu un operator autorizat pentru coduri 18. <Link className="underline" href={`/f/${firma}/contracte`}>Adaugă-l</Link> ca „contract separat”.</Mesaj> : (
            <ul className="text-sm">{contracte.map((c) => <li key={c.numar}>{(c.colectori as unknown as { denumire: string } | null)?.denumire}: nr. {c.numar} din {fData(c.data)}{c.valabil_pana_la && `, până la ${fData(c.valabil_pana_la)}`} · {(c.coduri_deseuri as string[]).filter((k) => k.startsWith("18")).join(", ")}</li>)}</ul>
          )}
        </Card>
        <Card titlu="Stocarea deșeurilor infecțioase (18 01 03*)">
          {(stoc ?? []).length === 0 ? <Mesaj tip="ok">Niciun interval peste 48 de ore între predări în ultimul an.</Mesaj> : (
            <Tabel cap={["Punct", "Între predările din", "Zile", ""]}>
              {(stoc ?? []).map((r) => (
                <tr key={`${r.punct_lucru_id}-${r.data}`}>
                  <td className="px-2 py-2">{r.puncte_lucru?.denumire}</td>
                  <td className="px-2 py-2">{fData(r.anterioara)} și {fData(r.data)}</td>
                  <td className="px-2 py-2">{r.zile}</td>
                  <td className="px-2 py-2">{r.zile > 7 ? <span className="text-red-700">peste limita de 7 zile</span> : <span className="text-amber-800">permis doar cu spațiu sub 4°C</span>}</td>
                </tr>
              ))}
            </Tabel>
          )}
          <p className="mt-3 text-xs text-stone-500">Se calculează din predări: intervalul dintre două predări e timpul cât deșeul a stat la punct (art. 34).</p>
        </Card>
        <Card titlu={`Cantitățile predate în ${an - 1}, pentru raportul anual`}>
          {pe.size === 0 ? <Mesaj>Nicio predare cu cod 18 în {an - 1}.</Mesaj> : (
            <Tabel cap={["Cod", "Denumire", "Cantitate"]}>
              {[...pe].map(([cod, e]) => <tr key={cod}><td className="px-2 py-2 font-medium">{cod}{e.p && "*"}</td><td className="px-2 py-2">{e.d}</td><td className="px-2 py-2">{kg(e.kg)}</td></tr>)}
            </Tabel>
          )}
        </Card>
        <DocumenteAnuale firma={firma} cale="medicale" titlu="Planul, coordonatorul, instruirea și raportul"
          tipuri={[
            { tip: "plan_medicale", eticheta: "Planul propriu de gestionare (anexa 4)" },
            { tip: "certificat_coordonator", eticheta: "Certificatul INSP al coordonatorului (3 ani)" },
            { tip: "instruire_medicale", eticheta: "Instruirea personalului (12 luni)" },
            { tip: "raport_medicale", eticheta: "Raportul anual privind gestiunea deșeurilor" },
          ]} />
      </div>
    </>
  );
}
