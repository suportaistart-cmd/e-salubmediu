import Link from "next/link";
import { anCurent, contextFirma } from "@/lib/firma";
import { kg } from "@/lib/format";
import { Card, Mesaj, Tabel, Titlu } from "@/components/ui";
import { DocumenteAnuale } from "../documente-anuale";

export default async function Uleiuri({ params }: { params: Promise<{ firma: string }> }) {
  const { firma } = await params;
  const { sb } = await contextFirma(firma);
  const an = anCurent() - 1;
  const { data } = await sb.from("predari").select("cod_deseu, cantitate_kg, coduri_deseuri(denumire)")
    .eq("firma_id", firma).like("cod_deseu", "13%").gte("data", `${an}-01-01`).lte("data", `${an}-12-31`);
  const pe = new Map<string, { denumire: string; kg: number }>();
  for (const p of data ?? []) {
    const e = pe.get(p.cod_deseu) ?? { denumire: (p.coduri_deseuri as unknown as { denumire: string } | null)?.denumire ?? "", kg: 0 };
    e.kg += Number(p.cantitate_kg); pe.set(p.cod_deseu, e);
  }
  return (
    <>
      <Titlu titlu="Uleiuri uzate" subtitlu={`Raport anual la APM până la 30 aprilie ${an + 1}, pentru ${an} (OUG 92/2021, art. 49 alin. (9)). Uleiul uzat se predă doar operatorilor autorizați.`} />
      <p className="mb-4 text-sm"><Link className="text-green-800 underline" href={`/f/${firma}/ghid/uleiuri`}>Ce cere legea</Link></p>
      <div className="space-y-5">
        <Card titlu={`Datele pentru raport: uleiuri uzate predate în ${an}`}>
          {pe.size === 0 ? <Mesaj>Nicio predare cu cod 13 xx xx în {an}.</Mesaj> : (
            <Tabel cap={["Cod", "Denumire", "Cantitate predată"]}>
              {[...pe].map(([cod, e]) => <tr key={cod}><td className="px-2 py-2 font-medium">{cod}*</td><td className="px-2 py-2">{e.denumire}</td><td className="px-2 py-2">{kg(e.kg)}</td></tr>)}
            </Tabel>
          )}
          <p className="mt-3 text-xs text-stone-500">Cantitățile vin din predări. Formularul raportului îl dă APM; aici păstrezi dovada depunerii.</p>
        </Card>
        <DocumenteAnuale firma={firma} cale="uleiuri" titlu="Raportul depus" tipuri={[{ tip: "raport_uleiuri", eticheta: "Raport uleiuri uzate (APM)" }]} />
      </div>
    </>
  );
}
