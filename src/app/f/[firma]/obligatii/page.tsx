import Link from "next/link";
import { contextFirma } from "@/lib/firma";
import { MODULE, moduleActive, modulePropuse } from "@/lib/module";
import { Buton, Card, Titlu } from "@/components/ui";
import { seteazaModul } from "./actions";

export default async function Obligatii({ params }: { params: Promise<{ firma: string }> }) {
  const { firma } = await params;
  const { sb, gestioneaza } = await contextFirma(firma);
  const [active, propuse] = await Promise.all([moduleActive(sb, firma), modulePropuse(sb, firma)]);
  return (
    <>
      <Titlu titlu="Alte obligații" subtitlu="Activează doar ce se potrivește activității firmei. Fiecare modul cere documentul ca dovadă și verifică singur termenele." />
      <div className="grid gap-4 md:grid-cols-2">
        {MODULE.map((m) => {
          const activ = active.has(m.cod);
          return (
            <Card key={m.cod} titlu={m.nume} actiune={activ
              ? <span className="rounded bg-green-100 px-2 py-0.5 text-xs text-green-900">activ</span>
              : <span className="rounded bg-stone-100 px-2 py-0.5 text-xs text-stone-600">inactiv</span>}>
              {propuse.has(m.cod) && <p className="mb-2 rounded bg-amber-50 px-2 py-1 text-xs text-amber-900">Propus pentru firma ta: {propuse.get(m.cod)}.</p>}
              <p className="text-sm text-stone-700">{m.cine} <Link className="text-green-800 underline" href={`/f/${firma}/ghid/${m.fisa}`}>Ce cere legea</Link></p>
              <div className="mt-3 flex flex-wrap gap-3">
                {activ && <Link href={`/f/${firma}/obligatii/${m.cale}`} className="rounded-lg bg-green-800 px-4 py-2 text-sm font-medium text-white hover:bg-green-900">Deschide</Link>}
                {gestioneaza && (
                  <form action={seteazaModul.bind(null, firma, m.cod, !activ)}>
                    <Buton variant="secundar" type="submit">{activ ? "Dezactivează" : "Activează"}</Buton>
                  </form>
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
