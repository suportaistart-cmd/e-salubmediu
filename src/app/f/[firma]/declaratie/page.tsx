import Link from "next/link";
import { anCurent, contextFirma } from "@/lib/firma";
import { data as fData, kg, lei, luna as fLuna } from "@/lib/format";
import { Card, Mesaj, Tabel, Titlu } from "@/components/ui";
import { calculeaza, genereaza } from "./actions";
import { FormDecizie, FormDepusa, FormPlata, FormPlataDeclaratie, FormScan } from "./forms";

type Categorie = { categorie: string; procent?: number; kg_norma?: number; kg_documentat?: number; sursa_compozitie?: string; kg: number; densitate_kg_m3: number; mc: number; tarif_lei_m3: number; sursa_tarif?: string; tarif_firma_id?: string | null; tomberon_litri: number; kg_pe_tomberon: number; pret_tomberon: number; nr_tomberoane: number; suma: number };
type Modificare = { indicator: string; unitate: string; inainte: number; acum: number; document_id: string | null };
const numeFractie = (c: string) => (c === "reciclabile" ? "Reciclabile" : c === "biodegradabile" ? "Biodegradabile" : "Reziduale");
type Indicator = { indicator: string; unitate: string; valoare: number; kg_pe_zi: number; zile: number; kg_an: number; sursa_norma: string; document_id: string | null };

export default async function Declaratie({ params, searchParams }: { params: Promise<{ firma: string }>; searchParams: Promise<{ an?: string; punct?: string; eroare?: string; de_la?: string }> }) {
  const { firma } = await params;
  const sp = await searchParams;
  const an = Number(sp.an ?? anCurent());
  const { sb } = await contextFirma(firma);
  const { data: puncte } = await sb.from("puncte_lucru").select("id, denumire, uat(denumire)").eq("firma_id", firma).order("creat_la");
  const punct = sp.punct ?? puncte?.[0]?.id;
  if (!punct) return <Mesaj tip="atentie">Adaugă întâi un punct de lucru.</Mesaj>;

  const [{ data: est }, { data: declaratii }, { data: decizii }] = await Promise.all([
    sb.from("estimari").select("*").eq("punct_lucru_id", punct).eq("an", an).order("calculat_la", { ascending: false }).limit(1),
    sb.from("declaratii").select("*, puncte_lucru(denumire), plati(id, suma, document_id), decizii_impunere(numar, data, suma, diferenta_fata_de_declaratie)").eq("firma_id", firma).order("creat_la", { ascending: false }),
    sb.from("decizii_impunere").select("*, plati(id, data, suma)").eq("firma_id", firma).order("data", { ascending: false }),
  ]);
  const e = est?.[0];
  const det = e?.detaliu as { norma_kg: number; predat_documentat_kg: number; coduri_contract_separat: string[]; fara_dovada?: string[]; are_contract_operator: boolean; multiplicator: number; tarif: number; baza_taxare: string; nu_e_necesara_declaratie: boolean; indicatori: Indicator[]; categorii?: Categorie[]; fata_de_declaratia?: string | null; modificari?: Modificare[] } | undefined;
  const ale = (declaratii ?? []).filter((d) => d.punct_lucru_id === punct && d.an === an);

  return (
    <>
      <Titlu titlu="Declarația de impunere" subtitlu="Calculată din normele UAT-ului și din indicatorii punctului de lucru. Fiecare cifră are sursa ei."
        actiune={
          <form className="flex gap-2 text-sm">
            <select name="punct" defaultValue={punct} className="rounded border border-stone-300 px-2 py-1">
              {(puncte ?? []).map((p) => <option key={p.id} value={p.id}>{p.denumire}</option>)}
            </select>
            <input name="an" type="number" defaultValue={an} className="w-24 rounded border border-stone-300 px-2 py-1" />
            <button className="underline">Arată</button>
          </form>
        } />
      <div className="space-y-5">
        {sp.eroare && <Mesaj tip="eroare">{sp.eroare}</Mesaj>}
        <Card titlu={`Calculul pentru ${an}`} actiune={
          <form action={calculeaza.bind(null, firma, punct, an)}><button className="rounded-lg bg-green-800 px-3 py-1.5 text-sm text-white">{e ? "Recalculează" : "Calculează"}</button></form>
        }>
          {!e || !det ? <p className="text-sm text-stone-600">Apasă „Calculează”. Ai nevoie de indicatorii punctului de lucru pentru {an} și de regulile UAT-ului.</p> : (
            <div className="space-y-4">
              <Tabel cap={["Indicator", "Valoare", "Normă (kg/zi)", "Zile", "kg/an", "Sursa normei", "Dovadă"]}>
                {det.indicatori.map((i) => (
                  <tr key={i.indicator}>
                    <td className="px-2 py-2">{i.indicator}</td>
                    <td className="px-2 py-2">{i.valoare} {i.unitate}</td>
                    <td className="px-2 py-2">{i.kg_pe_zi}</td>
                    <td className="px-2 py-2">{i.zile}</td>
                    <td className="px-2 py-2 tabular-nums">{kg(i.kg_an)}</td>
                    <td className="px-2 py-2 text-xs">{i.sursa_norma}</td>
                    <td className="px-2 py-2">{i.document_id ? "✓" : <span className="text-amber-800">lipsește</span>}</td>
                  </tr>
                ))}
              </Tabel>
              <dl className="grid gap-x-6 gap-y-2 text-sm md:grid-cols-2">
                <div className="flex justify-between"><dt>Cantitate după normă</dt><dd className="tabular-nums">{kg(det.norma_kg)}</dd></div>
                <div className="flex justify-between"><dt>Predat cu documente în {an}</dt><dd className="tabular-nums">{kg(det.predat_documentat_kg)}</dd></div>
                <div className="flex justify-between"><dt>Total declarat (niciodată sub normă)</dt><dd className="font-medium tabular-nums">{kg(e.total_kg)}</dd></div>
                <div className="flex justify-between"><dt>{det.categorii && det.categorii.length > 0 ? "Din care reciclabile" : "Din care reciclat documentat"}</dt><dd className="tabular-nums">{kg(e.reciclat_kg)}</dd></div>
                <div className="flex justify-between"><dt>Rezidual</dt><dd className="tabular-nums">{kg(e.rezidual_kg)}</dd></div>
                <div className="flex justify-between"><dt>Baza de taxare</dt><dd>{det.baza_taxare === "rezidual" ? "rezidual" : "total"}</dd></div>
                {det.categorii && det.categorii.length > 0 ? (
                  <div className="md:col-span-2">
                    <Tabel cap={["Fracție", "Pondere", "Din normă", "Predat documentat", "kg declarat", "Densitate", "m³", "Tomberon", "kg/tomberon", "Preț/tomberon", "Nr. tomberoane", "Tarif lei/m³", "Valoare"]}>
                      {det.categorii.map((c) => (
                        <tr key={c.categorie}>
                          <td className="px-2 py-2">{numeFractie(c.categorie)}</td>
                          <td className="px-2 py-2 tabular-nums" title={c.sursa_compozitie}>{c.procent != null ? `${Number(c.procent).toLocaleString("ro-RO")} %` : "—"}</td>
                          <td className="px-2 py-2 tabular-nums">{c.kg_norma != null ? kg(c.kg_norma) : "—"}</td>
                          <td className="px-2 py-2 tabular-nums">{c.kg_documentat != null ? kg(c.kg_documentat) : "—"}</td>
                          <td className="px-2 py-2 tabular-nums">{kg(c.kg)}</td>
                          <td className="px-2 py-2 tabular-nums">{c.densitate_kg_m3} kg/m³</td>
                          <td className="px-2 py-2 tabular-nums">{Number(c.mc).toLocaleString("ro-RO")}</td>
                          <td className="px-2 py-2">{c.tomberon_litri} l</td>
                          <td className="px-2 py-2 tabular-nums">{kg(c.kg_pe_tomberon)}</td>
                          <td className="px-2 py-2 tabular-nums">{lei(c.pret_tomberon)}</td>
                          <td className="px-2 py-2 tabular-nums">{Number(c.nr_tomberoane).toLocaleString("ro-RO")}</td>
                          <td className="px-2 py-2 tabular-nums" title={c.sursa_tarif}>{lei(c.tarif_lei_m3)}{c.tarif_firma_id ? <span className="block text-xs text-green-800">tariful firmei</span> : <span className="block text-xs text-stone-500">tarif UAT</span>}</td>
                          <td className="px-2 py-2 tabular-nums">{lei(c.suma)}</td>
                        </tr>
                      ))}
                    </Tabel>
                    <p className="mt-1 text-xs text-stone-500">Fiecare fracție = cantitatea după normă × ponderea ei (sursa: {det.categorii[0]?.sursa_compozitie ?? "—"}); predările documentate o pot doar crește, iar ce crește la reciclabile sau bio scade din reziduale. Preț/tomberon = volumul tomberonului × tarif; kg/tomberon = volumul × densitate. Tarife fără TVA: cele introduse de firmă la „Tarife”; unde firma nu are tariful ei, tariful UAT-ului. Tomberonul se alege la punctul de lucru.</p>
                  </div>
                ) : <>
                <div className="flex justify-between"><dt>Cantitate taxabilă</dt><dd className="tabular-nums">{Number(e.cantitate_taxabila).toLocaleString("ro-RO")} {e.unitate === "tona" ? "t" : "m³"}{e.unitate === "m3" && ` (densitate ${e.densitate_kg_m3} kg/m³)`}</dd></div>
                <div className="flex justify-between"><dt>Tarif × multiplicator</dt><dd>{lei(det.tarif)} × {det.multiplicator}{!det.are_contract_operator && " (fără contract cu operatorul)"}</dd></div>
                </>}
                <div className="flex justify-between border-t border-stone-200 pt-2 md:col-span-2 text-base"><dt className="font-semibold">Suma</dt><dd className="font-semibold tabular-nums">{lei(e.suma)}</dd></div>
              </dl>
              {det.coduri_contract_separat.length > 0 && <p className="text-xs text-stone-500">Coduri excluse din declarație (contract separat): {det.coduri_contract_separat.join(", ")}.</p>}
              {det.nu_e_necesara_declaratie && <Mesaj tip="ok">Firma are contract cu operatorul, iar UAT-ul nu impune taxa firmelor cu contract: nu e nevoie de declarație.</Mesaj>}
              {e.stare === "lipsa_dovada" && (
                <Mesaj tip="atentie">Încarcă documentul doveditor pentru indicatorii care au scăzut față de anul trecut: {(det.fara_dovada ?? []).join(", ")}. Apoi recalculează.</Mesaj>
              )}
              {det.fata_de_declaratia && (
                <div className="rounded-lg border border-stone-200 p-3 text-sm">
                  <p className="font-medium">Există o declarație depusă pe {an}: orice schimbare se declară printr-o declarație de impunere rectificativă. Calculul de mai sus e pe an întreg cu situația de acum; rectificativa îl aplică de la luna aleasă, iar diferența (+/−) apare pe declarație.</p>
                  {(det.modificari ?? []).length > 0 ? (
                    <ul className="mt-1 list-disc pl-5 text-stone-700">
                      {(det.modificari ?? []).map((m) => <li key={m.indicator}>{m.indicator}: {m.inainte} → {m.acum} {m.unitate}{m.document_id ? " (cu document)" : ""}</li>)}
                    </ul>
                  ) : <p className="mt-1 text-stone-600">Indicatorii sunt la fel; diferența vine din predări sau din tomberoane.</p>}
                </div>
              )}
              {e.stare !== "lipsa_dovada" && !det.nu_e_necesara_declaratie && (
                <form action={genereaza.bind(null, firma, e.id)} className="flex flex-wrap items-end gap-3 text-sm">
                  {det.fata_de_declaratia && (
                    <label className="block">
                      <span className="font-medium">Se aplică de la luna</span>
                      <input name="de_la" type="month" required defaultValue={sp.de_la && /^\d{4}-\d{2}$/.test(sp.de_la) ? sp.de_la : undefined} min={`${an}-01`} max={`${an}-12`} className="mt-1 block rounded border border-stone-300 px-2 py-1" />
                      <span className="mt-1 block text-xs text-stone-500">Luna în care s-a schimbat situația. Lunile dinainte rămân ca în declarația depusă.</span>
                    </label>
                  )}
                  <button className="rounded-lg bg-green-800 px-4 py-2 text-white">{det.fata_de_declaratia ? "Generează declarația de impunere rectificativă" : `Generează declarația de impunere anuală ${an}`}</button>
                </form>
              )}
            </div>
          )}
        </Card>

        <Card titlu={`Declarațiile pe ${an}`}>
          {ale.length === 0 ? <p className="text-sm text-stone-600">Nicio declarație pentru {an}.</p> : ale.map((d) => (
            <div key={d.id} className="border-b border-stone-100 py-3 last:border-0">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>
                  <b>{d.tip === "initiala" ? `Declarația de impunere anuală ${d.an}` : `Declarație de impunere rectificativă nr. ${d.versiune - 1}/${d.an}`}</b>
                  {d.tip === "rectificativa" && d.aplicabila_de_la && <> (de la {fLuna(d.aplicabila_de_la)})</>} · {lei(d.suma)}
                  {d.diferente && <> · diferență {Number(d.diferente.diferenta) > 0 ? "+" : ""}{lei(d.diferente.diferenta)}</>}
                  {" · "}{d.stare === "depusa" ? <>depusă {fData(d.depusa_la)}, nr. {d.numar_inregistrare}{d.confirmata_la && <span className="text-green-800">, în registrul deșeurilor</span>}</> : "nedepusă"}
                  <span className="mt-1 block text-xs">
                    <span className="rounded bg-green-50 px-1 text-green-900" title="Calculată din indicatorii punctului de lucru și norma UAT; scăderile au documentul lor; tarifele au documentul lor.">verificată de platformă</span>
                    {" · "}
                    {(d.decizii_impunere ?? []).length > 0
                      ? <span className="rounded bg-green-100 px-1 text-green-900">certificată de UAT: decizia de impunere nr. {(d.decizii_impunere as { numar: string }[])[0].numar}, {lei((d.decizii_impunere as { suma: number }[])[0].suma)}{Number((d.decizii_impunere as { diferenta_fata_de_declaratie: number | null }[])[0].diferenta_fata_de_declaratie ?? 0) !== 0 && <> (diferență față de declarație {Number((d.decizii_impunere as { diferenta_fata_de_declaratie: number }[])[0].diferenta_fata_de_declaratie) > 0 ? "+" : ""}{lei((d.decizii_impunere as { diferenta_fata_de_declaratie: number }[])[0].diferenta_fata_de_declaratie)})</>}</span>
                      : <span className="rounded bg-amber-50 px-1 text-amber-900">provizorie: cantitățile și suma de plată devin cele din decizia de impunere a UAT-ului, când o încarci{d.dovada_document_id ? " (declarația înregistrată e încărcată)" : ""}</span>}
                  </span>
                </span>
                <Link className="text-green-800 underline" href={`/f/${firma}/declaratie/${d.id}`}>Vezi / printează</Link>
              </div>
              {d.stare !== "depusa" && (
                <div className="mt-3 space-y-2">
                  <p className="text-xs text-stone-600">Printează declarația (sau salveaz-o ca PDF) și depune-o la serviciul de impozite și taxe al UAT-ului{d.canal_depunere ? `: ${d.canal_depunere}` : ""}. Apoi trece aici numărul de înregistrare.</p>
                  <FormDepusa firmaId={firma} declaratieId={d.id} />
                </div>
              )}
              {d.stare === "depusa" && (!d.dovada_document_id || !(d.plati ?? []).some((p: { document_id: string | null }) => p.document_id)) && (
                <div className="mt-3 space-y-2 rounded-lg bg-stone-50 p-3">
                  <p className="text-xs text-stone-600">Opțional, pentru arhivă: scanul declarației înregistrate și dovada plății.</p>
                  {d.dovada_document_id ? <p className="text-xs">Scanul înregistrat: ✓</p> : <FormScan firmaId={firma} declaratieId={d.id} />}
                  {(d.plati ?? []).some((p: { document_id: string | null }) => p.document_id) ? <p className="text-xs">Dovada plății: ✓</p> : <FormPlataDeclaratie firmaId={firma} declaratieId={d.id} />}
                </div>
              )}
            </div>
          ))}
        </Card>

        <Card titlu="Decizia de impunere și plățile">
          <p className="mb-3 text-sm text-stone-600">Decizia de la UAT este confirmarea oficială a sumei. Încarc-o aici; plățile se leagă de scadențele ei.</p>
          {(decizii ?? []).map((z) => {
            const platit = (z.plati ?? []).reduce((s: number, p: { suma: number }) => s + Number(p.suma), 0);
            return (
              <div key={z.id} className="mb-4 rounded-lg border border-stone-200 p-3 text-sm">
                <div className="flex flex-wrap justify-between gap-2">
                  <span><b>Decizia nr. {z.numar}</b> din {fData(z.data)} · {lei(z.suma)} · perioada {z.perioada}</span>
                  <span>Plătit {lei(platit)} · Rest {lei(Number(z.suma) - platit)}</span>
                </div>
                {Number(z.diferenta_fata_de_declaratie) !== 0 && z.diferenta_fata_de_declaratie != null && (
                  <p className="mt-1 text-amber-800">Diferență față de declarație: {lei(z.diferenta_fata_de_declaratie)} · motiv: {z.motiv_diferenta}</p>
                )}
                {(z.scadente as { data: string; suma: number }[]).length > 0 && (
                  <p className="mt-1 text-stone-600">Scadențe: {(z.scadente as { data: string; suma: number }[]).map((s) => `${fData(s.data)} – ${lei(s.suma)}`).join("; ")}</p>
                )}
                <FormPlata firmaId={firma} decizieId={z.id} />
              </div>
            );
          })}
          {(declaratii ?? []).some((d) => d.stare === "depusa") ? (
            <FormDecizie firmaId={firma} declaratii={(declaratii ?? []).filter((d) => d.stare === "depusa").map((d) => ({ id: d.id, eticheta: `${d.puncte_lucru?.denumire} ${d.an} ${d.tip === "initiala" ? "anuală" : `rectificativă nr. ${d.versiune - 1}`} (${lei(d.suma)})` }))} />
          ) : <p className="text-sm text-stone-500">Decizia se adaugă după ce declarația e marcată depusă.</p>}
        </Card>
      </div>
    </>
  );
}
