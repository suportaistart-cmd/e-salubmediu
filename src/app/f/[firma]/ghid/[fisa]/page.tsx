import Link from "next/link";
import { notFound } from "next/navigation";
import { FISE, NUME_VERIFICARE } from "@/lib/ghid";
import { Card, LinkButon, Titlu } from "@/components/ui";

export default async function FisaGhid({ params }: { params: Promise<{ firma: string; fisa: string }> }) {
  const { firma, fisa } = await params;
  const f = FISE[fisa];
  if (!f) notFound();
  const rand = (eticheta: string, text: string) => (
    <div className="grid gap-1 py-2 md:grid-cols-[10rem_1fr]"><dt className="font-medium text-stone-600">{eticheta}</dt><dd>{text}</dd></div>
  );
  return (
    <>
      <p className="mb-2 text-sm"><Link className="text-green-800 underline" href={`/f/${firma}/ghid`}>← Ghid</Link></p>
      <Titlu titlu={f.titlu} actiune={f.platforma && <LinkButon variant="principal" href={`/f/${firma}${f.platforma.cale}`}>Fă asta în platformă: {f.platforma.text}</LinkButon>} />
      <Card>
        <h2 className="mb-2 text-sm font-semibold">Ce trebuie făcut</h2>
        <ul className="mb-4 list-disc space-y-1 pl-5 text-sm">{f.ce.map((c) => <li key={c}>{c}</li>)}</ul>
        <dl className="divide-y divide-stone-100 text-sm">
          {rand("Cine", f.cine)}
          {rand("Temei legal", f.temei)}
          {rand("Termen", f.termen)}
          {rand("Unde", f.unde)}
        </dl>
        <p className={`mt-4 text-xs ${f.verificat === "verificat" ? "text-stone-500" : "text-amber-800"}`}>
          [{NUME_VERIFICARE[f.verificat]}]{f.sursa && <> · <a className="underline" href={f.sursa} target="_blank" rel="noreferrer">sursa</a></>}
        </p>
      </Card>
    </>
  );
}
