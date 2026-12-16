import { anCurent, contextFirma } from "@/lib/firma";
import { data as fData, kg, lei } from "@/lib/format";
import { Printeaza } from "@/components/printeaza";
import { evidentaAn } from "../evidenta/date";

// Dosarul de control: evidența HG 856 în centru, fiecare cantitate cu trimitere la documentul ei.
export default async function Dosar({ params, searchParams }: { params: Promise<{ firma: string }>; searchParams: Promise<{ an?: string }> }) {
  const { firma } = await params;
  const an = Number((await searchParams).an ?? anCurent() - 1);
  const { sb, firma: f } = await contextFirma(firma);
  const [{ data: puncte }, { data: predari }, { data: contracte }, { data: declaratii }, { data: decizii }, { data: persoane }] = await Promise.all([
    sb.from("puncte_lucru").select("id, denumire, adresa").eq("firma_id", firma),
    sb.from("predari").select("id, punct_lucru_id, data, cod_deseu, cantitate_kg, sursa, tip_document, numar_document, document_id, destinatie, colectori(denumire, cui), colectori_propusi(denumire)")
      .eq("firma_id", firma).gte("data", `${an}-01-01`).lte("data", `${an}-12-31`).order("data"),
    sb.from("contracte").select("tip, numar, data, valabil_pana_la, coduri_deseuri, document_id, colector_id, colectori(denumire, cui)").eq("firma_id", firma),
    sb.from("declaratii").select("an, tip, versiune, suma, stare, numar_inregistrare, depusa_la, puncte_lucru(denumire)").eq("firma_id", firma).eq("an", an),
    sb.from("decizii_impunere").select("numar, data, suma, plati(data, suma)").eq("firma_id", firma).eq("perioada", String(an)),
    sb.from("persoane_firma").select("rol, nume, functie").eq("firma_id", firma),
  ]);
  const { data: autorizatii } = await sb.from("autorizatii_colectori").select("colector_id, numar, emitent, valabil_pana_la, coduri_deseuri")
    .in("colector_id", (contracte ?? []).map((c) => c.colector_id).filter(Boolean) as string[]);
  const evid = await Promise.all((puncte ?? []).map(async (p) => ({ p, r: await evidentaAn(sb, firma, p.id, an) })));
  type Pr = { id: string; punct_lucru_id: string; data: string; cod_deseu: string; cantitate_kg: number; sursa: string; tip_document: string | null; numar_document: string | null; document_id: string | null; destinatie: string; colectori: { denumire: string; cui: string } | null; colectori_propusi: { denumire: string } | null };
  const anexe = ((predari ?? []) as unknown as Pr[]).map((p, i) => ({ ...p, nr: i + 1 }));
  const c = "border border-stone-300 px-2 py-1";

  return (
    <div className="mx-auto max-w-4xl bg-white p-6 text-sm">
      <div className="nu-printa mb-4 flex items-center justify-between">
        <form className="flex gap-2"><input name="an" type="number" defaultValue={an} className="w-24 rounded border border-stone-300 px-2 py-1" /><button className="underline">Arată</button></form>
        <Printeaza text="Printează / salvează dosarul PDF" />
      </div>
      <h1 className="text-xl font-semibold">Dosar de control – gestiunea deșeurilor, anul {an}</h1>
      <p className="text-stone-600">{f.denumire}, CUI {f.cui}, {f.sediu ?? ""}</p>

      <h2 className="mt-6 text-base font-semibold">1. Evidența gestiunii deșeurilor (HG 856/2002, Anexa 1)</h2>
      {evid.map(({ p, r }) => (
        <div key={p.id} className="mt-3">
          <p className="font-medium">{p.denumire} – {p.adresa}</p>
          {r.length === 0 ? <p className="text-stone-500">Nicio predare.</p> : (
            <table className="mt-1 w-full border-collapse">
              <thead><tr><th className={c}>Luna</th><th className={c}>Cod</th><th className={c}>Generat</th><th className={c}>Valorificat</th><th className={c}>Eliminat</th><th className={c}>Anexe</th></tr></thead>
              <tbody>
                {r.map((x) => {
                  const nr = anexe.filter((a) => a.punct_lucru_id === p.id && a.cod_deseu === x.cod_deseu && a.data.slice(0, 7) === x.luna.slice(0, 7)).map((a) => a.nr);
                  return (
                    <tr key={x.luna + x.cod_deseu}>
                      <td className={c}>{x.luna.slice(0, 7)}</td><td className={c}>{x.cod_deseu}</td><td className={c}>{kg(x.total_kg)}</td>
                      <td className={c}>{kg(x.valorificare_kg ?? 0)}</td><td className={c}>{kg(x.eliminare_kg ?? 0)}</td><td className={c}>{nr.join(", ")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      ))}

      <h2 className="mt-6 text-base font-semibold">2. Anexe: documentele de predare</h2>
      <table className="mt-1 w-full border-collapse">
        <thead><tr><th className={c}>Anexa</th><th className={c}>Data</th><th className={c}>Cod</th><th className={c}>Cantitate</th><th className={c}>Colector</th><th className={c}>Document</th></tr></thead>
        <tbody>
          {anexe.map((a) => (
            <tr key={a.id}><td className={c}>{a.nr}</td><td className={c}>{fData(a.data)}</td><td className={c}>{a.cod_deseu}</td><td className={c}>{kg(a.cantitate_kg)}</td>
              <td className={c}>{a.colectori?.denumire ?? a.colectori_propusi?.denumire}</td>
              <td className={c}>{a.sursa === "declaratie" ? "conform declarației de impunere" : `${a.tip_document} ${a.numar_document}${a.document_id ? "" : " (fără copie încărcată)"}`}</td></tr>
          ))}
        </tbody>
      </table>

      <h2 className="mt-6 text-base font-semibold">3. Contracte și autorizațiile colectorilor</h2>
      <ul className="mt-1 list-disc pl-5">
        {(contracte ?? []).map((k, i) => {
          const col = k.colectori as unknown as { denumire: string; cui: string } | null;
          const a = (autorizatii ?? []).filter((x) => x.colector_id === k.colector_id);
          return <li key={i}>{col?.denumire ?? "colector în verificare"} – contract nr. {k.numar}/{fData(k.data)}{k.tip === "colector_separat" ? ` (separat: ${k.coduri_deseuri.join(", ")})` : " (operator UAT)"}
            {a.map((x) => <span key={x.numar}>; autorizația nr. {x.numar}{x.emitent ? `, ${x.emitent}` : ""}, valabilă până la {fData(x.valabil_pana_la)}</span>)}</li>;
        })}
      </ul>

      <h2 className="mt-6 text-base font-semibold">4. Persoane desemnate</h2>
      <ul className="mt-1 list-disc pl-5">
        {(persoane ?? []).length === 0 ? <li className="text-amber-800">Lipsește numirea responsabilului cu gestiunea deșeurilor.</li> :
          (persoane ?? []).map((p, i) => <li key={i}>{p.rol === "responsabil_deseuri" ? "Responsabil gestiunea deșeurilor" : "Reprezentant legal"}: {p.nume}{p.functie ? `, ${p.functie}` : ""}</li>)}
      </ul>

      <h2 className="mt-6 text-base font-semibold">5. Declarația de impunere, decizia și plățile</h2>
      <ul className="mt-1 list-disc pl-5">
        {(declaratii ?? []).map((d, i) => <li key={i}>{(d.puncte_lucru as unknown as { denumire: string })?.denumire}: {d.tip === "initiala" ? `declarația de impunere anuală ${d.an}` : `declarație de impunere rectificativă nr. ${d.versiune - 1}/${d.an}`}, {lei(d.suma)}, {d.stare === "depusa" ? `depusă ${fData(d.depusa_la)} nr. ${d.numar_inregistrare}` : "nedepusă"}</li>)}
        {(decizii ?? []).map((z, i) => <li key={`z${i}`}>Decizia nr. {z.numar}/{fData(z.data)}: {lei(z.suma)}; plăți: {(z.plati ?? []).map((p: { data: string; suma: number }) => `${fData(p.data)} ${lei(p.suma)}`).join(", ") || "niciuna"}</li>)}
      </ul>
      <p className="mt-6 text-xs text-stone-500">Generat de SalubMediu la {new Date().toLocaleString("ro-RO")}. Copiile documentelor se descarcă din aplicație.</p>
    </div>
  );
}
