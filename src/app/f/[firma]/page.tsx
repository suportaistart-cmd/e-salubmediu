import Link from "next/link";
import { anCurent, contextFirma } from "@/lib/firma";
import { data as fData, dupaZile, lei, luna as fLuna } from "@/lib/format";
import { Card, Titlu } from "@/components/ui";
import { sarciniModule, type Sarcina } from "@/lib/sarcini-module";

export default async function CeAmDeFacut({ params }: { params: Promise<{ firma: string }> }) {
  const { firma } = await params;
  const { sb, firma: f, gestioneaza } = await contextFirma(firma);
  const an = anCurent();
  const azi = dupaZile(0);
  const peste30 = dupaZile(30);
  const s: Sarcina[] = [];

  const [{ data: puncte }, { data: contracte }, { data: neconf }, { data: obligatii }] = await Promise.all([
    sb.from("puncte_lucru").select("id, denumire, profil_id").eq("firma_id", firma).eq("activ", true),
    sb.from("contracte").select("numar, valabil_pana_la, colector_id, colectori(denumire)").eq("firma_id", firma),
    sb.from("predari").select("punct_lucru_id, data").eq("firma_id", firma).eq("sursa", "declaratie").is("confirmat_la", null).lte("data", azi),
    sb.from("obligatii").select("denumire, termen, institutie").eq("firma_id", firma).eq("stare", "de_facut").order("termen"),
  ]);

  if ((puncte ?? []).length === 0 && gestioneaza) s.push({ text: "Adaugă primul punct de lucru", link: `/f/${firma}/puncte`, urgent: true });
  if ((contracte ?? []).length === 0 && gestioneaza) s.push({ text: "Adaugă contractul cu operatorul de salubrizare", link: `/f/${firma}/contracte` });

  for (const l of [...new Set((neconf ?? []).map((p) => p.data.slice(0, 7)))])
    s.push({ text: `Confirmă predările din declarație pentru ${fLuna(l + "-01")}`, detaliu: "Un clic, dacă nu s-a schimbat nimic.", link: `/f/${firma}/evidenta` });

  if (gestioneaza) {
    const ids = (puncte ?? []).map((p) => p.id);
    const [{ data: valori }, { data: estimari }, { data: declaratii }, { data: decizii }] = await Promise.all([
      sb.from("valori_indicatori").select("punct_lucru_id").eq("an", an).in("punct_lucru_id", ids),
      sb.from("estimari").select("punct_lucru_id, stare").eq("an", an).in("punct_lucru_id", ids),
      sb.from("declaratii").select("id, punct_lucru_id, an, stare, suma, confirmata_la").eq("firma_id", firma),
      sb.from("decizii_impunere").select("numar, suma, scadente, plati(suma)").eq("firma_id", firma),
    ]);
    for (const p of puncte ?? []) {
      if (!p.profil_id) s.push({ text: `Alege activitatea pentru „${p.denumire}”`, link: `/f/${firma}/puncte/${p.id}` });
      else if (!(valori ?? []).some((v) => v.punct_lucru_id === p.id))
        s.push({ text: `Completează indicatorii ${an} pentru „${p.denumire}”`, detaliu: "Angajați, suprafață etc., cu documentul fiecăruia.", link: `/f/${firma}/puncte/${p.id}?an=${an}` });
      if ((estimari ?? []).some((e) => e.punct_lucru_id === p.id && e.stare === "lipsa_dovada"))
        s.push({ text: `Încarcă dovada pentru indicatorii care au scăzut la „${p.denumire}”`, link: `/f/${firma}/puncte/${p.id}?an=${an}` });
    }
    for (const d of (declaratii ?? []).filter((d) => d.stare !== "depusa"))
      s.push({ text: `Depune declarația ${d.an} (${lei(d.suma)}) și marchează-o depusă`, link: `/f/${firma}/declaratie?punct=${d.punct_lucru_id}&an=${d.an}`, urgent: true });
    for (const d of (declaratii ?? []).filter((d) => d.stare === "depusa" && !d.confirmata_la))
      s.push({ text: `Încarcă scanul declarației ${d.an} înregistrate la organul fiscal și dovada plății`, detaliu: "Abia apoi cantitățile intră în registrul deșeurilor.", link: `/f/${firma}/declaratie?punct=${d.punct_lucru_id}&an=${d.an}` });
    for (const z of decizii ?? []) {
      const platit = (z.plati ?? []).reduce((a: number, p: { suma: number }) => a + Number(p.suma), 0);
      const urm = (z.scadente as { data: string; suma: number }[]).find((x) => x.data >= azi);
      if (platit < Number(z.suma))
        s.push({ text: `Plată de făcut pe decizia nr. ${z.numar}: rest ${lei(Number(z.suma) - platit)}`, detaliu: urm ? `Următoarea scadență: ${fData(urm.data)}` : undefined, link: `/f/${firma}/declaratie`, urgent: !!urm && urm.data <= peste30 });
    }
    for (const c of contracte ?? [])
      if (c.valabil_pana_la && c.valabil_pana_la <= peste30)
        s.push({ text: `Contractul nr. ${c.numar} cu ${(c.colectori as unknown as { denumire: string } | null)?.denumire ?? "colectorul"} expiră ${fData(c.valabil_pana_la)}`, link: `/f/${firma}/contracte`, urgent: c.valabil_pana_la < azi });
    const colIds = (contracte ?? []).map((c) => c.colector_id).filter(Boolean) as string[];
    if (colIds.length) {
      const { data: aut } = await sb.from("autorizatii_colectori").select("colector_id, valabil_pana_la, colectori(denumire)").in("colector_id", colIds);
      const maxim = new Map<string, { v: string; n: string }>();
      for (const a of aut ?? []) { const e = maxim.get(a.colector_id); if (!e || a.valabil_pana_la > e.v) maxim.set(a.colector_id, { v: a.valabil_pana_la, n: (a.colectori as unknown as { denumire: string }).denumire }); }
      for (const [, a] of maxim) if (a.v <= peste30)
        s.push({ text: `Autorizația de mediu a colectorului ${a.n} ${a.v < azi ? "a expirat" : "expiră"} la ${fData(a.v)}`, detaliu: "Predările după expirare rămân la rezidual.", link: `/f/${firma}/contracte`, urgent: a.v < azi });
    }
  }
  for (const o of obligatii ?? [])
    if (o.termen <= dupaZile(60))
      s.push({ text: `${o.denumire} (${o.institutie})`, detaliu: `Termen: ${fData(o.termen)}`, link: `/f/${firma}/evidenta`, urgent: o.termen <= peste30 });

  if (gestioneaza) s.push(...(await sarciniModule(sb, firma)));

  s.sort((a, b) => Number(!!b.urgent) - Number(!!a.urgent));

  return (
    <>
      <Titlu titlu="Ce am de făcut" subtitlu={`${f.denumire} · abonament ${f.stare_abonament} până la ${fData(f.abonament_pana_la)}`} />
      <Card>
        {s.length === 0 ? <p className="text-sm text-stone-600">Totul e la zi. 👍</p> : (
          <ul className="divide-y divide-stone-100">
            {s.map((x, i) => (
              <li key={i}>
                <Link href={x.link} className="flex items-start gap-3 py-3 hover:text-green-800">
                  <span className={`mt-1.5 h-2.5 w-2.5 flex-none rounded-full ${x.urgent ? "bg-red-600" : "bg-amber-500"}`} />
                  <span><span className="font-medium">{x.text}</span>{x.detaliu && <span className="block text-xs text-stone-500">{x.detaliu}</span>}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
