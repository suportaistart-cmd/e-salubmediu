import Link from "next/link";
import { anCurent, contextFirma } from "@/lib/firma";
import { data as fData, kg, lei } from "@/lib/format";
import { Printeaza } from "@/components/printeaza";
import { anexeRand, dosarAn, numeColector, numeDocument, numePersoana } from "./date";
import { FormAutorizatie, FormCopie } from "./forms";

function Dovada({ lipsuri }: { lipsuri: string[] }) {
  return lipsuri.length === 0
    ? <span className="rounded bg-green-100 px-1 text-green-900">cu dovadă</span>
    : <><span className="rounded bg-amber-100 px-1 text-amber-900">lipsește dovada</span><span className="mt-1 block text-xs text-amber-900">{lipsuri.join("; ")}</span></>;
}

// Dosarul de control: registrul în centru, fiecare cantitate cu trimitere la dovada predării.
export default async function Dosar({ params, searchParams }: { params: Promise<{ firma: string }>; searchParams: Promise<{ an?: string }> }) {
  const { firma } = await params;
  const an = Number((await searchParams).an) || anCurent() - 1;
  const { sb, firma: f } = await contextFirma(firma);
  const d = await dosarAn(sb, firma, an);
  const c = "border border-stone-300 px-2 py-1 align-top";
  const doc = (id: string | null, text: string) => id ? <a className="text-green-800 underline" href={`/f/${firma}/document/${id}`} target="_blank">{text}</a> : text;

  return (
    <div className="mx-auto max-w-4xl bg-white p-6 text-sm">
      <div className="nu-printa mb-4 flex flex-wrap items-center justify-between gap-3">
        <form className="flex gap-2"><input name="an" type="number" defaultValue={an} className="w-24 rounded border border-stone-300 px-2 py-1" /><button className="underline">Arată</button></form>
        <div className="flex gap-2">
          <Printeaza text="Printează pagina" />
          <a href={`/f/${firma}/dosar/pdf?an=${an}`} className="rounded-lg bg-green-800 px-4 py-2 text-sm font-medium text-white">Descarcă dosarul PDF, cu copii</a>
        </div>
      </div>
      <h1 className="text-xl font-semibold">Dosar de control – gestiunea deșeurilor, anul {an}</h1>
      <p className="text-stone-600">{f.denumire}, CUI {f.cui}{f.sediu ? `, ${f.sediu}` : ""}</p>
      {d.total > 0 && <p className="mt-2 font-medium">Dovada predării: {d.cuDovada} din {d.total} cu dovadă completă.</p>}

      <h2 className="mt-6 text-base font-semibold">1. Evidența gestiunii deșeurilor (HG 856/2002, Anexa 1)</h2>
      {d.evidenta.map(({ p, randuri }) => (
        <div key={p.id} className="mt-3">
          <p className="font-medium">{p.denumire} – {p.adresa}</p>
          {randuri.length === 0 ? <p className="text-stone-500">Nicio predare.</p> : (
            <table className="mt-1 w-full border-collapse">
              <thead><tr><th className={c}>Luna</th><th className={c}>Cod</th><th className={c}>Generat</th><th className={c}>Valorificat</th><th className={c}>Eliminat</th><th className={c}>Dovada</th></tr></thead>
              <tbody>
                {randuri.map((x) => (
                  <tr key={x.luna + x.cod_deseu}>
                    <td className={c}>{x.luna.slice(0, 7)}</td><td className={c}>{x.cod_deseu}</td><td className={c}>{kg(x.total_kg)}</td>
                    <td className={c}>{kg(x.valorificare_kg ?? 0)}</td><td className={c}>{kg(x.eliminare_kg ?? 0)}</td><td className={c}>{anexeRand(d, p.id, x).join(", ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ))}

      <h2 className="mt-6 text-base font-semibold">2. Dovada predării: deșeuri municipale, prin operatorul de salubrizare al UAT</h2>
      {d.municipal.length === 0 ? <p className="mt-1 text-stone-500">Nicio cantitate pe declarația de impunere în {an}.</p> : (
        <table className="mt-1 w-full border-collapse">
          <thead><tr><th className={c}>Nr.</th><th className={c}>Punct de lucru</th><th className={c}>Decizia de impunere</th><th className={c}>Cantități pe an</th><th className={c}>Plăți</th><th className={c}>Dovada</th></tr></thead>
          <tbody>
            {d.municipal.map((m) => (
              <tr key={m.nr}>
                <td className={c}>{m.nr}</td>
                <td className={c}>{m.punct.denumire}</td>
                <td className={c}>
                  {m.decizie ? <>{doc(m.decizie.document_id, `nr. ${m.decizie.numar} din ${fData(m.decizie.data)}`)}<span className="block">{lei(m.decizie.suma)}</span></> : "—"}
                  {m.decizie && !m.decizie.document_id && <FormCopie firmaId={firma} tabel="decizii_impunere" id={m.decizie.id} text="Adaugă copia" />}
                  {!m.decizie && <Link className="nu-printa block text-green-800 underline" href={`/f/${firma}/declaratie?punct=${m.punct.id}&an=${an}`}>{m.ultima ? "Adaugă decizia" : "La declarație"}</Link>}
                </td>
                <td className={c}>{m.cantitati.length === 0 ? "—" : m.cantitati.map((q) => (
                  <span key={q.nume} className="block">{q.nume}: {q.mc != null && `${Number(q.mc).toLocaleString("ro-RO")} m³, `}{kg(q.kg)}</span>
                ))}</td>
                <td className={c}>
                  {m.plati.length === 0 ? "—" : m.plati.map((p) => (
                    <div key={p.id}>{doc(p.document_id, `${fData(p.data)}, ${lei(p.suma)}`)}
                      {!p.document_id && <> (fără copie)<FormCopie firmaId={firma} tabel="plati" id={p.id} text="Adaugă copia" /></>}</div>
                  ))}
                  {m.plati.length === 0 && m.ultima && <Link className="nu-printa block text-green-800 underline" href={`/f/${firma}/declaratie?punct=${m.punct.id}&an=${an}`}>Adaugă plata</Link>}
                </td>
                <td className={c}><Dovada lipsuri={m.lipsuri} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2 className="mt-6 text-base font-semibold">3. Dovada predării: predări cu document</h2>
      {d.predari.length === 0 ? <p className="mt-1 text-stone-500">Nicio predare cu document în {an}.</p> : (
        <table className="mt-1 w-full border-collapse">
          <thead><tr><th className={c}>Nr.</th><th className={c}>Data</th><th className={c}>Cod</th><th className={c}>Cantitate</th><th className={c}>Colector</th><th className={c}>Document</th><th className={c}>Dovada</th></tr></thead>
          <tbody>
            {d.predari.map((p) => (
              <tr key={p.id}>
                <td className={c}>{p.nr}</td><td className={c}>{fData(p.data)}</td><td className={c}>{p.cod_deseu}</td><td className={c}>{kg(p.cantitate_kg)}</td>
                <td className={c}>{numeColector(p)}{p.contract && <span className="block text-xs text-stone-600">contract nr. {p.contract.numar}</span>}
                  {p.autorizatie && <span className="block text-xs text-stone-600">autorizația nr. {p.autorizatie.numar}</span>}</td>
                <td className={c}>{doc(p.document_id, numeDocument(p))}
                  {!p.document_id && <FormCopie firmaId={firma} tabel="predari" id={p.id} text="Adaugă copia" />}</td>
                <td className={c}><Dovada lipsuri={p.lipsuri} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2 className="mt-6 text-base font-semibold">4. Contracte și autorizațiile colectorilor</h2>
      <ul className="mt-1 list-disc pl-5">
        {d.contracte.length === 0 && <li className="text-stone-500">Niciun contract valabil în {an}.</li>}
        {d.contracte.map((k) => (
          <li key={k.id}>{numeColector(k)} – {doc(k.document_id, `contract nr. ${k.numar} din ${fData(k.data)}`)}{k.valabil_pana_la && `, valabil până la ${fData(k.valabil_pana_la)}`}
            {k.tip === "colector_separat" ? ` (separat: ${k.coduri_deseuri.join(", ")})` : " (operatorul UAT)"}{!k.document_id && " (fără copie)"}
            {d.autorizatii.filter((x) => x.colector_id === k.colector_id).map((x) => <span key={x.numar}>; autorizația nr. {x.numar}{x.emitent ? `, ${x.emitent}` : ""}, valabilă până la {fData(x.valabil_pana_la)}</span>)}
            {!k.document_id && <FormCopie firmaId={firma} tabel="contracte" id={k.id} text="Adaugă copia contractului" />}
            {k.tip === "colector_separat" && k.colector_id && d.predari.some((p) => p.contract_id === k.id && !p.autorizatie) && <FormAutorizatie firmaId={firma} contractId={k.id} />}
          </li>
        ))}
      </ul>

      <h2 className="mt-6 text-base font-semibold">5. Persoane desemnate</h2>
      <ul className="mt-1 list-disc pl-5">
        {d.persoane.length === 0 ? <li className="text-amber-800">Lipsește numirea responsabilului cu gestiunea deșeurilor.</li> :
          d.persoane.map((p, i) => <li key={i}>{numePersoana(p)}</li>)}
      </ul>
      <p className="mt-6 text-xs text-stone-500">Generat de SalubMediu la {new Date().toLocaleString("ro-RO", { timeZone: "Europe/Bucharest" })}. Platforma păstrează documentele; nu confirmă plăți sau cantități.</p>
    </div>
  );
}
