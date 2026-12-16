import Link from "next/link";
import { anCurent, contextFirma } from "@/lib/firma";
import { data as fData, kg, lei, luna as fLuna } from "@/lib/format";
import { Card, Mesaj, Tabel, Titlu } from "@/components/ui";
import { evidentaAn, TIP_STOCARE } from "./date";
import { confirmaLuna, inchideLuna, salveazaStocare } from "./actions";

const LUNI = ["ian", "feb", "mar", "apr", "mai", "iun", "iul", "aug", "sep", "oct", "nov", "dec"];

export default async function Evidenta({ params, searchParams }: { params: Promise<{ firma: string }>; searchParams: Promise<{ an?: string; punct?: string }> }) {
  const { firma } = await params;
  const sp = await searchParams;
  const an = Number(sp.an ?? anCurent());
  const { sb, gestioneaza } = await contextFirma(firma);
  const { data: puncte } = await sb.from("puncte_lucru").select("id, denumire").eq("firma_id", firma).order("creat_la");
  const punct = sp.punct ?? puncte?.[0]?.id;
  if (!punct) return <Mesaj tip="atentie">Adaugă întâi un punct de lucru.</Mesaj>;
  const [randuri, { data: stocare }, { data: inchise }, { data: coduri }, { data: reg }, { data: contracteSep }, { data: declAn }, { data: predDoc }] = await Promise.all([
    evidentaAn(sb, firma, punct, an),
    sb.from("stocare_deseuri").select("cod_deseu, tip_stocare, stare_fizica").eq("punct_lucru_id", punct),
    sb.from("luni_inchise").select("luna").eq("punct_lucru_id", punct).gte("luna", `${an}-01-01`).lte("luna", `${an}-12-01`),
    sb.from("coduri_deseuri").select("cod, denumire"),
    sb.from("registru_anual").select("*").eq("punct_lucru_id", punct).eq("an", an).maybeSingle(),
    sb.from("registru_contracte").select("*").eq("punct_lucru_id", punct).eq("an", an).order("numar"),
    sb.from("declaratii").select("id, tip, versiune, numar_inregistrare, depusa_la, dovada_document_id, confirmata_la, plati(id, data, suma, document_id), decizii_impunere(numar, plati(id, data, suma, document_id))")
      .eq("punct_lucru_id", punct).eq("an", an).not("confirmata_la", "is", null).order("versiune"),
    sb.from("predari").select("id, contract_id, cod_deseu, data, tip_document, numar_document, document_id, contracte(document_id)")
      .eq("punct_lucru_id", punct).eq("sursa", "document").not("contract_id", "is", null).gte("data", `${an}-01-01`).lte("data", `${an}-12-31`).order("data"),
  ]);
  type PlataDoc = { id: string; data: string; suma: number; document_id: string | null };
  const docLink = (id: string | null | undefined, text: string) =>
    id ? <a className="text-green-800 underline" href={`/f/${firma}/document/${id}`} target="_blank">{text}</a> : <span className="text-amber-800">{text} (fără copie)</span>;
  const den = new Map((coduri ?? []).map((c) => [c.cod, c.denumire]));
  const inch = new Set((inchise ?? []).map((l) => l.luna));
  const perCod = new Map<string, Map<number, typeof randuri[number]>>();
  for (const r of randuri) {
    if (!perCod.has(r.cod_deseu)) perCod.set(r.cod_deseu, new Map());
    perCod.get(r.cod_deseu)!.set(new Date(r.luna).getMonth(), r);
  }
  const neconf = [...new Set(randuri.filter((r) => r.neconfirmate > 0 && new Date(r.luna) <= new Date()).map((r) => r.luna))];
  const lunaTrecuta = (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 10); })();

  return (
    <>
      <Titlu titlu="Evidența gestiunii deșeurilor" subtitlu="OUG 92/2021 art. 48 și HG 856/2002 Anexa 1: lunar, pe fiecare cod. Se completează singură din predări. Se păstrează minimum 3 ani."
        actiune={
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <form className="flex gap-2">
              <select name="punct" defaultValue={punct} className="rounded border border-stone-300 px-2 py-1">
                {(puncte ?? []).map((p) => <option key={p.id} value={p.id}>{p.denumire}</option>)}
              </select>
              <input name="an" type="number" defaultValue={an} className="w-24 rounded border border-stone-300 px-2 py-1" />
              <button className="underline">Arată</button>
            </form>
            <Link className="rounded-lg border border-stone-300 bg-white px-3 py-1" href={`/f/${firma}/evidenta/anexa1?an=${an}&punct=${punct}`} target="_blank">Anexa 1 (printează / PDF)</Link>
            <Link className="rounded-lg border border-stone-300 bg-white px-3 py-1" href={`/f/${firma}/evidenta/export?an=${an}&punct=${punct}`}>Export Excel (CSV)</Link>
            <Link className="rounded-lg border border-stone-300 bg-white px-3 py-1" href={`/f/${firma}/evidenta/apm?an=${an}`} title="Datele anuale pentru raportarea la APM, termen 15 martie anul următor">Raportare APM {an} (CSV)</Link>
          </div>
        } />
      <div className="space-y-5">
        {neconf.length > 0 && (
          <Card titlu="De confirmat">
            <p className="mb-3 text-sm text-stone-600">Cantitățile din declarație se consideră predate operatorului UAT. Confirmă lunar că nu s-a schimbat nimic.</p>
            <div className="flex flex-wrap gap-2">
              {neconf.map((l) => (
                <form key={l} action={confirmaLuna.bind(null, firma, punct, l)}>
                  <button className="rounded-lg bg-green-800 px-3 py-1.5 text-sm text-white">Confirm {fLuna(l)}</button>
                </form>
              ))}
            </div>
          </Card>
        )}
        {gestioneaza && reg && (
          <Card titlu={`Registrul deșeurilor pe ${an}`}>
            <p className="mb-3 text-sm text-stone-600">Se completează automat din declarația de impunere anuală și din rectificative (de la depunere) și din tomberoanele declarate, plus predările cu documente.</p>
            <dl className="grid gap-x-6 gap-y-2 text-sm md:grid-cols-2">
              <div className="flex justify-between"><dt>Reziduale</dt><dd className="tabular-nums">{kg(reg.reziduale_kg)}</dd></div>
              <div className="flex justify-between"><dt>Reciclabile</dt><dd className="tabular-nums">{kg(reg.reciclabile_kg)}</dd></div>
              <div className="flex justify-between"><dt>Biodegradabile</dt><dd className="tabular-nums">{kg(reg.biodegradabile_kg)}</dd></div>
              <div className="flex justify-between font-medium"><dt>Total produs</dt><dd className="tabular-nums">{kg(reg.total_kg)}</dd></div>
              <div className="flex justify-between"><dt>Prin salubrizarea UAT (decizia de impunere sau, provizoriu, declarația)</dt><dd className="tabular-nums">{kg(reg.uat_kg)}</dd></div>
              <div className="flex justify-between"><dt>Prin contracte separate</dt><dd className="tabular-nums">{kg(reg.contracte_separate_kg)}</dd></div>
              <div className="flex justify-between"><dt>Datorat pentru salubrizare {(declAn ?? []).find((d) => d.id === reg.declaratie_id)?.decizii_impunere?.length ? <span className="text-xs text-green-800">(decizia de impunere UAT)</span> : <span className="text-xs text-amber-800">(provizoriu, din declarație, până la decizia UAT)</span>}</dt><dd className="tabular-nums">{lei(reg.datorat)}</dd></div>
              <div className="flex justify-between font-medium"><dt>Plătit (cu dovadă)</dt><dd className="tabular-nums">{lei(reg.platit)}</dd></div>
              {Number(reg.rest_de_plata) > 0 && <div className="flex justify-between text-amber-800"><dt>Rest de plată</dt><dd className="tabular-nums">{lei(reg.rest_de_plata)}</dd></div>}
            </dl>
            {(contracteSep ?? []).length > 0 && (
              <ul className="mt-3 space-y-1 text-sm">
                {(contracteSep ?? []).map((c) => (
                  <li key={`${c.contract_id}-${c.cod_deseu}`}>
                    Operator {c.operator}, contract nr. {c.numar} din {fData(c.data)}, cod <span className="font-mono">{c.cod_deseu}</span>: {kg(c.cantitate_kg)}
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4 text-sm">
              <p className="font-medium">Dovezi</p>
              <ul className="mt-1 space-y-1">
                {(declAn ?? []).map((d) => {
                  const plati = [...((d.plati ?? []) as PlataDoc[]), ...((d.decizii_impunere ?? []) as { plati: PlataDoc[] }[]).flatMap((z) => z.plati ?? [])];
                  return (
                    <li key={d.id}>
                      {d.tip === "initiala" ? `Declarația de impunere anuală ${an}` : `Declarația de impunere rectificativă nr. ${d.versiune - 1}/${an}`}, nr. {d.numar_inregistrare} din {fData(d.depusa_la)}:{" "}
                      {docLink(d.dovada_document_id, "scan înregistrat")}
                      {plati.map((p) => <span key={p.id}> · {docLink(p.document_id, `plata ${lei(p.suma)} din ${fData(p.data)}`)}</span>)}
                    </li>
                  );
                })}
                {(contracteSep ?? []).map((c) => {
                  const pred = (predDoc ?? []).filter((p) => p.contract_id === c.contract_id && p.cod_deseu === c.cod_deseu);
                  const docContract = (pred[0]?.contracte as unknown as { document_id: string | null } | null)?.document_id;
                  return (
                    <li key={`d-${c.contract_id}-${c.cod_deseu}`}>
                      Contract nr. {c.numar} ({c.operator}), cod <span className="font-mono">{c.cod_deseu}</span>:{" "}
                      {pred.length === 0 ? <span className="text-stone-500">nicio predare în {an}</span> : pred.map((p, i) => (
                        <span key={p.id}>{i > 0 && " · "}{docLink(p.document_id, `${p.tip_document} ${p.numar_document} (${fData(p.data)})`)}</span>
                      ))}
                      {docContract && <> · {docLink(docContract, "contractul")}</>}
                    </li>
                  );
                })}
              </ul>
            </div>
            {reg.declaratie_id && (
              <p className="mt-2 text-xs text-stone-500">
                În vigoare: {reg.tip === "initiala" ? `declarația de impunere anuală ${an}` : `declarația de impunere rectificativă nr. ${reg.versiune - 1}/${an}`}, nr. {reg.numar_inregistrare} din {fData(reg.depusa_la)}.
              </p>
            )}
          </Card>
        )}
        <Card titlu={`Anul ${an}, cantități în kg`}>
          {perCod.size === 0 ? <p className="text-sm text-stone-600">Nicio predare în acest an.</p> : (
            <Tabel cap={["Cod", ...LUNI, "Total"]}>
              {[...perCod.entries()].map(([cod, luni]) => {
                const total = [...luni.values()].reduce((s, r) => s + Number(r.total_kg), 0);
                return (
                  <tr key={cod}>
                    <td className="px-2 py-2"><span className="font-mono">{cod}</span><span className="block max-w-48 text-xs text-stone-500">{den.get(cod)}</span></td>
                    {LUNI.map((_, i) => {
                      const r = luni.get(i);
                      return (
                        <td key={i} className="px-2 py-2 text-right tabular-nums">
                          {r ? Number(r.total_kg).toLocaleString("ro-RO", { maximumFractionDigits: 1 }) : ""}
                          {r?.din_declaratie_kg && <span className="block text-[10px] text-stone-500">{r.neconfirmate ? "declarat" : "declarat ✓"}</span>}
                          {r?.din_documente_kg && <span className="block text-[10px] text-green-800">cu document</span>}
                        </td>
                      );
                    })}
                    <td className="px-2 py-2 text-right font-medium tabular-nums">{kg(total)}</td>
                  </tr>
                );
              })}
            </Tabel>
          )}
          <p className="mt-3 text-xs text-stone-500">„Declarat” = cantitatea considerată predată operatorului UAT: tomberoanele declarate în lună (m³ × densitate) sau, dacă sunt mai puține, cantitatea din declarația în vigoare, până la rectificativă. Dacă în aceeași lună ai predat mai mult, cu document (aviz, certificat, Anexa 3), se ia cantitatea din document. Platforma verifică cifrele după regulile ei (norma, tarifele, documentele, termenele); cantitățile le certifică UAT-ul (declarația înregistrată, decizia de impunere) și operatorii (documentele de predare).</p>
        </Card>
        {perCod.size > 0 && (
          <Card titlu="Stocarea la punctul de lucru">
            <p className="mb-3 text-sm text-stone-600">Cum se păstrează deșeul până îl ridică colectorul (HG 856/2002, Anexa 1, cap. 2). Se setează o dată pe cod.</p>
            <div className="space-y-2">
              {[...perCod.keys()].map((cod) => {
                const s = (stocare ?? []).find((x) => x.cod_deseu === cod);
                return (
                  <form key={cod} action={salveazaStocare.bind(null, firma, punct, cod)} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="w-24 font-mono">{cod}</span>
                    <select name="tip_stocare" defaultValue={s?.tip_stocare ?? "CT"} className="rounded border border-stone-300 px-2 py-1">
                      {Object.entries(TIP_STOCARE).map(([k, v]) => <option key={k} value={k}>{k} – {v}</option>)}
                    </select>
                    <select name="stare_fizica" defaultValue={s?.stare_fizica ?? "solidă"} className="rounded border border-stone-300 px-2 py-1">
                      {["solidă", "lichidă", "semisolidă", "gazoasă"].map((v) => <option key={v}>{v}</option>)}
                    </select>
                    <button className="underline">Salvează</button>
                    {!s && <span className="text-xs text-stone-500">implicit: container transportabil, solidă</span>}
                  </form>
                );
              })}
            </div>
          </Card>
        )}
        {gestioneaza && (
          <Card titlu="Închiderea lunii">
            <p className="mb-3 text-sm text-stone-600">După închidere, predările lunii se corectează doar cu motiv, care rămâne în jurnal.</p>
            {inch.has(lunaTrecuta) ? <Mesaj tip="ok">{fLuna(lunaTrecuta)} este închisă.</Mesaj> : (
              <form action={inchideLuna.bind(null, firma, punct, lunaTrecuta)}>
                <button className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm">Închide {fLuna(lunaTrecuta)}</button>
              </form>
            )}
          </Card>
        )}
      </div>
    </>
  );
}
