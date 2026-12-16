import { notFound } from "next/navigation";
import { contextFirma } from "@/lib/firma";
import { data as fData, kg, lei, luna as fLuna } from "@/lib/format";
import { Printeaza } from "@/components/printeaza";

export default async function DeclaratiePrint({ params }: { params: Promise<{ firma: string; id: string }> }) {
  const { firma, id } = await params;
  const { sb, firma: f } = await contextFirma(firma);
  const { data: d } = await sb.from("declaratii").select("*, estimari(*), puncte_lucru(denumire, adresa, cod_caen, uat(denumire))").eq("id", id).single();
  if (!d) notFound();
  const e = d.estimari;
  const det = e.detaliu as { indicatori: { indicator: string; unitate: string; valoare: number; kg_pe_zi: number; zile: number; kg_an: number }[]; tarif: number; multiplicator: number; coduri_contract_separat: string[]; categorii?: { categorie: string; procent?: number; kg: number; densitate_kg_m3: number; mc: number; tarif_lei_m3: number; tomberon_litri: number; kg_pe_tomberon: number; pret_tomberon: number; nr_tomberoane: number; suma: number }[] };
  const { data: s } = await sb.from("sabloane_uat").select("hcl_numar, hcl_data").eq("id", e.sablon_uat_id).maybeSingle();
  const c = "border border-stone-400 px-2 py-1";
  const fr = (x: string) => (x === "reciclabile" ? "Reciclabile" : x === "biodegradabile" ? "Biodegradabile" : "Reziduale");
  const semn = (n: number) => `${Number(n) > 0 ? "+" : ""}${lei(n)}`;
  const dif = d.diferente as null | { suma_initiala: number; suma_rectificata: number; diferenta: number; rectifica_numar: string; rectifica_data: string; aplicabila_de_la: string;
    fractii: { categorie: string; kg_initial: number; kg_rectificat: number; diferenta_kg: number; lei_initial: number; lei_rectificat: number; diferenta_lei: number }[];
    modificari: { indicator: string; unitate: string; inainte: number; acum: number; document_id: string | null }[] };
  const rect = d.tip === "rectificativa";
  return (
    <div className="mx-auto max-w-3xl bg-white p-8 text-sm leading-relaxed">
      <div className="mb-4 flex justify-end"><Printeaza /></div>
      <p className="nu-printa mb-4 rounded border border-sky-200 bg-sky-50 p-3 text-sky-900">
        Model general. Când formularul oficial al UAT-ului {d.puncte_lucru.uat.denumire} e încărcat în platformă, declarația se generează pe acel formular.
      </p>
      <p>Către: Primăria {d.puncte_lucru.uat.denumire}, Serviciul impozite și taxe locale</p>
      <h1 className="my-4 text-center text-lg font-semibold">
        {rect ? `DECLARAȚIE DE IMPUNERE RECTIFICATIVĂ nr. ${d.versiune - 1}` : "DECLARAȚIE DE IMPUNERE ANUALĂ"}<br />
        pentru stabilirea taxei speciale de salubrizare, persoane juridice, anul {d.an}
      </h1>
      {rect && dif && (
        <p className="mb-2">
          Rectifică declarația înregistrată cu nr. <b>{dif.rectifica_numar}</b> din {fData(dif.rectifica_data)}, începând cu luna <b>{fLuna(dif.aplicabila_de_la)}</b>.
        </p>
      )}
      <p>
        Subscrisa <b>{f.denumire}</b>, CUI {f.cui}, nr. Registrul Comerțului {f.nr_reg_com ?? "—"}, cu sediul în {f.sediu ?? "—"},
        declar pentru punctul de lucru <b>{d.puncte_lucru.denumire}</b>, situat în {d.puncte_lucru.adresa}
        {d.puncte_lucru.cod_caen && <>, activitate CAEN {d.puncte_lucru.cod_caen}</>}, următoarele:
      </p>
      <table className="my-4 w-full border-collapse">
        <thead><tr><th className={c}>Indicator</th><th className={c}>Valoare</th><th className={c}>Normă kg/zi</th><th className={c}>Zile</th><th className={c}>kg/an</th></tr></thead>
        <tbody>
          {det.indicatori.map((i) => (
            <tr key={i.indicator}><td className={c}>{i.indicator}</td><td className={c}>{i.valoare} {i.unitate}</td><td className={c}>{i.kg_pe_zi}</td><td className={c}>{i.zile}</td><td className={c}>{kg(i.kg_an)}</td></tr>
          ))}
        </tbody>
      </table>
      <p>{rect ? "Situația de la luna aplicării, calculată pe an întreg" : "Cantitate anuală estimată"}: <b>{kg(e.total_kg)}</b>.</p>
      {det.categorii && det.categorii.length > 0 ? (
        <table className="my-4 w-full border-collapse">
          <thead><tr><th className={c}>Fracție</th><th className={c}>Pondere</th><th className={c}>kg/an</th><th className={c}>Densitate kg/m³</th><th className={c}>m³/an</th><th className={c}>Tomberon</th><th className={c}>Preț/tomberon</th><th className={c}>Nr. tomberoane</th><th className={c}>Tarif lei/m³</th><th className={c}>Valoare</th></tr></thead>
          <tbody>
            {det.categorii.map((t) => (
              <tr key={t.categorie}><td className={c}>{fr(t.categorie)}</td><td className={c}>{t.procent != null ? `${Number(t.procent).toLocaleString("ro-RO")} %` : "—"}</td><td className={c}>{kg(t.kg)}</td><td className={c}>{t.densitate_kg_m3}</td><td className={c}>{Number(t.mc).toLocaleString("ro-RO")}</td><td className={c}>{t.tomberon_litri} l ({kg(t.kg_pe_tomberon)})</td><td className={c}>{lei(t.pret_tomberon)}</td><td className={c}>{Number(t.nr_tomberoane).toLocaleString("ro-RO")}</td><td className={c}>{lei(t.tarif_lei_m3)}</td><td className={c}>{lei(t.suma)}</td></tr>
            ))}
          </tbody>
        </table>
      ) : <>
      <p>Cantitate taxabilă: <b>{Number(e.cantitate_taxabila).toLocaleString("ro-RO")} {e.unitate === "tona" ? "tone" : "m³"}</b>{e.unitate === "m3" && ` (densitate ${e.densitate_kg_m3} kg/m³)`}.</p>
      <p>Tarif: {lei(det.tarif)} / {e.unitate === "tona" ? "tonă" : "m³"}{Number(det.multiplicator) !== 1 && `, multiplicator ${det.multiplicator}`}.</p>
      </>}
      {rect && dif && (
        <>
          <p className="mt-4 font-medium">Diferențe pe anul {d.an}, pe fracții</p>
          <table className="my-2 w-full border-collapse">
            <thead><tr><th className={c}>Fracție</th><th className={c}>kg inițial</th><th className={c}>kg rectificat</th><th className={c}>Diferență kg</th><th className={c}>Lei inițial</th><th className={c}>Lei rectificat</th><th className={c}>Diferență lei</th></tr></thead>
            <tbody>
              {dif.fractii.map((f) => (
                <tr key={f.categorie}><td className={c}>{fr(f.categorie)}</td><td className={c}>{kg(f.kg_initial)}</td><td className={c}>{kg(f.kg_rectificat)}</td><td className={c}>{Number(f.diferenta_kg) > 0 ? "+" : ""}{kg(f.diferenta_kg)}</td><td className={c}>{lei(f.lei_initial)}</td><td className={c}>{lei(f.lei_rectificat)}</td><td className={c}>{semn(f.diferenta_lei)}</td></tr>
              ))}
              <tr><td className={c}><b>Total</b></td><td className={c} colSpan={3}></td><td className={c}>{lei(dif.suma_initiala)}</td><td className={c}>{lei(dif.suma_rectificata)}</td><td className={c}><b>{semn(dif.diferenta)}</b></td></tr>
            </tbody>
          </table>
          {dif.modificari.length > 0 && (
            <>
              <p className="mt-2">Motivul rectificării, modificarea indicatorilor:</p>
              <ul className="list-disc pl-6">
                {dif.modificari.map((m) => <li key={m.indicator}>{m.indicator}: {m.inainte} → {m.acum} {m.unitate}{m.document_id ? ", conform documentului doveditor anexat" : ""}</li>)}
              </ul>
            </>
          )}
        </>
      )}
      <p className="mt-2 text-base">Taxa {rect ? "rectificată pe anul " + d.an : "anuală"}{det.categorii && det.categorii.length > 0 ? " (fără TVA)" : ""}: <b>{lei(d.suma)}</b>
        {rect && dif && <> (diferență {semn(dif.diferenta)})</>}</p>
      {det.coduri_contract_separat.length > 0 && <p className="mt-2">Deșeurile cu codurile {det.coduri_contract_separat.join(", ")} sunt predate pe contract separat și nu fac obiectul prezentei declarații.</p>}
      <p className="mt-4 text-xs text-stone-600">
        Normele de calcul: {e.sursa_norme}{s?.hcl_numar ? `, HCL nr. ${s.hcl_numar}/${fData(s.hcl_data)}` : ""}. Calculat la {fData(e.calculat_la)}.
      </p>
      <p className="mt-6">Declar pe propria răspundere că datele de mai sus sunt corecte și complete.</p>
      <div className="mt-10 grid grid-cols-2 gap-6">
        <div>Data: ____________</div>
        <div className="text-center">Reprezentant legal<br />(nume, semnătură, ștampilă)<div className="mt-10 border-t border-stone-400" /></div>
      </div>
    </div>
  );
}
