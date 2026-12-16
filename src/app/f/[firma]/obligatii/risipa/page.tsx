import Link from "next/link";
import { anCurent } from "@/lib/firma";
import { Mesaj, Titlu } from "@/components/ui";
import { DocumenteAnuale } from "../documente-anuale";

export default async function Risipa({ params }: { params: Promise<{ firma: string }> }) {
  const { firma } = await params;
  const an = anCurent();
  return (
    <>
      <Titlu titlu="Risipa alimentară" subtitlu={`Planul de reducere a risipei și raportul anual se încarcă pe risipaalimentara.madr.ro până la 31 martie ${an}, pentru ${an - 1} (Legea 217/2016, modificată prin Legea 49/2024).`} />
      <p className="mb-4 text-sm"><Link className="text-green-800 underline" href={`/f/${firma}/ghid/risipa`}>Ce cere legea</Link></p>
      <div className="space-y-5">
        <Mesaj tip="atentie">Termenul și conținutul sunt luate din surse de presă și nu sunt verificate încă în textul legii. Verifică pe platforma MADR înainte de depunere.</Mesaj>
        <DocumenteAnuale firma={firma} cale="risipa" titlu="Planul și raportul depuse"
          tipuri={[{ tip: "plan_risipa", eticheta: "Plan de reducere a risipei alimentare" }, { tip: "raport_risipa", eticheta: "Raport anual risipă alimentară" }]} />
      </div>
    </>
  );
}
