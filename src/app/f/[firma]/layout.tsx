import Link from "next/link";
import { contextFirma } from "@/lib/firma";
import { PozeMici } from "@/components/poze-mici";
import { modulAIActiv } from "@/lib/ai";

export default async function LayoutFirma({ children, params }: { children: React.ReactNode; params: Promise<{ firma: string }> }) {
  const { firma: id } = await params;
  const { sb, firma, rol, gestioneaza } = await contextFirma(id);
  const ai = await modulAIActiv(sb, id);
  const meniu = [
    ["", "Ce am de făcut"],
    ["/predari", "Predări"],
    ["/evidenta", "Evidența deșeurilor"],
    ...(gestioneaza
      ? [
          ["/declaratie", "Declarația de impunere"],
          ["/puncte", "Puncte de lucru"],
          ["/contracte", "Contracte și colectori"],
          ["/tarife", "Tarife"],
          ["/tomberoane", "Tomberoane pe lună"],
          ["/obligatii", "Alte obligații"],
          ["/dosar", "Dosar de control"],
          ["/membri", "Utilizatori"],
        ]
      : []),
    ["/ghid", "Ghid"],
    ...(gestioneaza || ai ? [["/asistent", "Asistent AI"]] : []),
  ];
  const expirat = firma.stare_abonament === "expirat" || firma.stare_abonament === "inchis" || firma.abonament_pana_la < new Date().toISOString().slice(0, 10);
  return (
    <div className="min-h-screen">
      <PozeMici />
      <header className="nu-printa border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/firme" className="text-sm font-semibold text-green-800">SalubMediu</Link>
          <span className="text-sm font-medium">{firma.denumire}</span>
          <nav className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {meniu.map(([cale, nume]) => (
              <Link key={cale} href={`/f/${id}${cale}`} className="text-stone-700 hover:text-green-800">{nume}</Link>
            ))}
          </nav>
          <span className="ml-auto text-xs text-stone-500">{rol === "admin_firma" ? "Administrator" : rol === "consultant" ? "Consultant" : "Operator"}</span>
        </div>
      </header>
      {expirat && (
        <div className="nu-printa bg-red-50 px-4 py-2 text-center text-sm text-red-900">
          Abonamentul a expirat: datele se pot citi și exporta, dar nu se mai pot modifica.
        </div>
      )}
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
