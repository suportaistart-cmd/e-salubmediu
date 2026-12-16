import Link from "next/link";
import { notFound } from "next/navigation";
import { anCurent, contextFirma } from "@/lib/firma";
import { Card, Mesaj, Titlu } from "@/components/ui";
import { FormIncadrare, FormIndicator, FormProfil } from "./forms";

export default async function Punct({ params, searchParams }: { params: Promise<{ firma: string; punct: string }>; searchParams: Promise<{ an?: string }> }) {
  const { firma, punct } = await params;
  const an = Number((await searchParams).an ?? anCurent());
  const { sb } = await contextFirma(firma);
  const { data: p } = await sb.from("puncte_lucru").select("*, uat(id, denumire), profiluri_activitate(id, denumire, coduri_deseuri_tipice)").eq("id", punct).single();
  if (!p) notFound();
  const { data: sablon } = await sb.rpc("sablon_valabil", { p_uat: p.uat_id, p_an: an });
  const [{ data: profiluri }, { data: norme }, { data: valori }, { data: clase }, { data: referinta }, { data: caen }] = await Promise.all([
    sb.from("profiluri_activitate").select("id, denumire").order("denumire"),
    sb.from("norme").select("kg_pe_zi, sursa, sablon_uat_id, indicatori(id, denumire, unitate, document_doveditor)").eq("profil_id", p.profil_id ?? ""),
    sb.from("valori_indicatori").select("indicator_id, valoare, document_id").eq("punct_lucru_id", punct).eq("an", an),
    sb.from("clase_activitate").select("grupa, grup, activitate, indicator, ordine").order("activitate_ordine").order("ordine"),
    sb.rpc("referinta_punct", { p_punct: punct }),
    sb.from("caen_activitate").select("revizie, denumire, grup, principal").eq("cod_caen", (p.cod_caen ?? "").slice(0, 4)),
  ]);
  const grupuri = [...new Map((clase ?? []).map((c) => [c.grup, c])).values()];
  const numeActivitate = new Map(grupuri.map((g) => [g.grup, g.activitate]));
  const ref = ((referinta ?? []) as { cod: string; clasa: string; descriere: string; factor: number; rez_mc: number; rec_mc: number | null }[])[0];
  const mc = (v: number | null) => (v == null ? "—" : `${Number(v).toLocaleString("ro-RO", { maximumFractionDigits: 2 })} m³/lună`);
  type N = { kg_pe_zi: number; sursa: string; sablon_uat_id: string | null; indicatori: { id: string; denumire: string; unitate: string; document_doveditor: string } };
  const sablonId = (sablon as { id?: string } | null)?.id ?? null;
  const pe = new Map<string, N>();
  for (const n of (norme ?? []) as unknown as N[]) {
    if (n.sablon_uat_id && n.sablon_uat_id !== sablonId) continue;
    const existent = pe.get(n.indicatori.id);
    if (!existent || (n.sablon_uat_id && !existent.sablon_uat_id)) pe.set(n.indicatori.id, n);
  }
  const val = new Map((valori ?? []).map((v) => [v.indicator_id, v]));

  return (
    <>
      <Titlu titlu={p.denumire} subtitlu={`${p.adresa} · ${p.uat?.denumire}`}
        actiune={<div className="flex gap-2 text-sm">{[an - 1, an, an + 1].map((a) => (
          <Link key={a} href={`?an=${a}`} className={`rounded-lg border px-3 py-1 ${a === an ? "border-green-800 bg-green-50 text-green-900" : "border-stone-300"}`}>{a}</Link>
        ))}</div>} />
      <div className="space-y-5">
        <Card titlu="Activitatea">
          <FormProfil firmaId={firma} punctId={punct} profilId={p.profil_id} caen={p.cod_caen} zile={p.zile_functionare_an} sezonier={p.sezonier} tomberonReziduale={p.tomberon_reziduale_l} tomberonReciclabile={p.tomberon_reciclabile_l} tomberonBio={p.tomberon_bio_l} profiluri={profiluri ?? []} />
          {p.profiluri_activitate && (
            <p className="mt-3 text-xs text-stone-500">Coduri de deșeuri tipice: {p.profiluri_activitate.coduri_deseuri_tipice.join(", ")}</p>
          )}
        </Card>
        <Card titlu="Încadrarea pe activitate și mărime">
          <FormIncadrare firmaId={firma} punctId={punct} activitate={p.activitate_adi} valoare={p.valoare_activitate} angajati={p.nr_angajati} grupuri={grupuri} />
          {p.cod_caen && (caen ?? []).length > 0 && (
            <p className="mt-3 text-xs text-stone-600">
              CAEN {p.cod_caen}: {(caen ?? []).filter((c) => c.principal).map((c) => `${c.revizie === "rev3" ? "Rev.3" : "Rev.2"} ${c.denumire} → ${numeActivitate.get(c.grup) ?? c.grup}`).join("; ")}.
              {(caen ?? []).some((c) => !c.principal) && <> Pentru acest cod se poate alege și: {[...new Set((caen ?? []).filter((c) => !c.principal).map((c) => numeActivitate.get(c.grup) ?? c.grup))].join(", ")}.</>}
              {" "}Activitatea se alege automat după codul CAEN; o poți schimba.
            </p>
          )}
          {ref ? (
            <p className="mt-3 text-sm">Clasa <b>{ref.clasa}</b> ({ref.cod}: {ref.descriere}){Number(ref.factor) !== 1 && `, × ${Number(ref.factor).toLocaleString("ro-RO")}`}. Volum de referință: rezidual (inclusiv bio) <b>{mc(ref.rez_mc)}</b>, reciclabile <b>{mc(ref.rec_mc)}</b>.</p>
          ) : <p className="mt-3 text-sm text-stone-600">Alege activitatea ca să vezi clasa și volumul de referință.</p>}
          <p className="mt-1 text-xs text-stone-500">Informativ: firma se compară doar cu clasa activității ei. Clasa se alege după oameni (angajați, elevi, paturi, efectiv); la restaurante, catering, hoteluri, baruri și piețe, după mese, porții, camere, locuri sau tarabe. Volum = recipient × nr. recipienți × frecvență, ca în Anexa 5; peste ultimul prag crește proporțional.</p>
        </Card>
        <Card titlu={`Indicatorii pentru ${an}`}>
          <p className="mb-2 text-sm text-stone-600">
            Norma pe unitate e fixă și nu se poate modifica. Cantitatea scade doar dacă scad indicatorii, fiecare cu documentul lui oficial.
          </p>
          {!sablonId && <Mesaj tip="atentie">Regulile UAT-ului {p.uat?.denumire} pentru {an} nu sunt încă introduse în platformă. Se folosesc normele SR 13400:2016, iar calculul sumei va fi posibil după ce administratorul adaugă HCL-ul.</Mesaj>}
          {pe.size === 0 ? (
            <p className="text-sm text-stone-600">Alege profilul de activitate ca să apară indicatorii.</p>
          ) : (
            [...pe.values()].map((n) => (
              <FormIndicator key={n.indicatori.id} firmaId={firma} punctId={punct} an={an} indicatorId={n.indicatori.id}
                denumire={n.indicatori.denumire} unitate={n.indicatori.unitate} dovada={n.indicatori.document_doveditor}
                valoare={val.get(n.indicatori.id)?.valoare ?? null} areDocument={!!val.get(n.indicatori.id)?.document_id}
                norma={n.kg_pe_zi} sursaNorma={n.sablon_uat_id ? "HCL" : "SR 13400:2016"} zile={p.zile_functionare_an} />
            ))
          )}
        </Card>
      </div>
    </>
  );
}
