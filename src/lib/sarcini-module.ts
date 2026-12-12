import type { contextFirma } from "@/lib/firma";
import { data as fData, dupaZile } from "@/lib/format";
import { MODULE, moduleActive, modulePropuse, type CodModul } from "@/lib/module";

export type Sarcina = { text: string; detaliu?: string; link: string; urgent?: boolean };
type Sb = Awaited<ReturnType<typeof contextFirma>>["sb"];

const NUME_OP: Record<string, string> = { dezinsectie: "Dezinsecția", deratizare: "Deratizarea" };

// Viza anuală (Ord. 1150/2020 art. 5 alin. (4)): cererea se depune cu 90–60 de zile înainte de ziua și luna emiterii.
export function termenViza(dataEmiterii: string, an: number) {
  const aniv = new Date(`${an}${dataEmiterii.slice(4)}T00:00:00Z`);
  const zi = (n: number) => new Date(aniv.getTime() - n * 864e5).toISOString().slice(0, 10);
  return { aniversare: aniv.toISOString().slice(0, 10), de_la: zi(90), pana_la: zi(60) };
}

// Ce are firma de făcut din modulele active. Se calculează din documentele încărcate, fără confirmări manuale.
export async function sarciniModule(sb: Sb, firmaId: string): Promise<Sarcina[]> {
  const [active, propuse] = await Promise.all([moduleActive(sb, firmaId), modulePropuse(sb, firmaId)]);
  const s: Sarcina[] = [];
  for (const [cod, motiv] of propuse)
    s.push({ text: `Activează modulul „${MODULE.find((m) => m.cod === cod)?.nume}”`, detaliu: `Propus pentru ${motiv}.`, link: `/f/${firmaId}/obligatii` });
  const azi = dupaZile(0);
  const peste30 = dupaZile(30);
  const an = new Date().getFullYear();
  const baza = `/f/${firmaId}/obligatii`;

  if (active.has("ddd")) {
    const { data } = await sb.from("ddd_scadente").select("*").eq("firma_id", firmaId);
    for (const r of data ?? []) {
      if (!r.ultima)
        s.push({ text: `${NUME_OP[r.operatie]} la „${r.denumire}”: încarcă procesul-verbal`, detaliu: `Cel puțin o dată la ${r.luni_interval} ${r.luni_interval === 1 ? "lună" : "luni"}.`, link: `${baza}/ddd` });
      else if (r.urmatoarea <= peste30)
        s.push({ text: `${NUME_OP[r.operatie]} la „${r.denumire}” ${r.urmatoarea < azi ? "a depășit termenul" : "e scadentă"}`, detaliu: `Termen: ${fData(r.urmatoarea)}`, link: `${baza}/ddd`, urgent: r.urmatoarea < azi });
    }
  }

  if (active.has("periculoase")) {
    const { data } = await sb.from("periculoase_an").select("*").eq("firma_id", firmaId).gte("an", an - 1);
    for (const r of data ?? []) {
      if (!r.caracterizat)
        s.push({ text: `Încarcă buletinul de caracterizare pentru deșeul periculos ${r.cod_deseu}`, detaliu: "OUG 92/2021, art. 8 alin. (4)", link: `${baza}/periculoase`, urgent: true });
      if (r.peste_1t && Number(r.fara_aprobare) > 0)
        s.push({ text: `${r.cod_deseu}: peste 1 t în ${r.an}, ${r.fara_aprobare} predări fără aprobarea transportului de la APM`, detaliu: "HG 1061/2008, Anexa 1", link: `${baza}/periculoase`, urgent: true });
    }
  }

  const tipuri: { tip: string; modul: CodModul; text: string; termen: string; cale: string }[] = [
    { tip: "raport_uleiuri", modul: "uleiuri", text: `Raportul uleiurilor uzate pe ${an - 1} la APM`, termen: `${an}-04-30`, cale: "uleiuri" },
    { tip: "plan_risipa", modul: "risipa", text: `Planul de reducere a risipei alimentare (${an - 1}) pe platforma MADR`, termen: `${an}-03-31`, cale: "risipa" },
    { tip: "raport_risipa", modul: "risipa", text: `Raportul de risipă alimentară pe ${an - 1} pe platforma MADR`, termen: `${an}-03-31`, cale: "risipa" },
  ];
  const tipuriActive = tipuri.filter((t) => active.has(t.modul));
  const { data: dovezi } = await sb.from("documente_anuale").select("tip, an").eq("firma_id", firmaId);
  const are = (tip: string, a: number) => (dovezi ?? []).some((d) => d.tip === tip && d.an === a);
  for (const t of tipuriActive)
    if (!are(t.tip, an - 1)) s.push({ text: t.text, detaliu: `Termen: ${fData(t.termen)}`, link: `${baza}/${t.cale}`, urgent: t.termen <= peste30 });

  if (active.has("autorizatie_mediu")) {
    const [{ data: aut }, { data: pers }] = await Promise.all([
      sb.from("autorizatii_mediu").select("numar, data_emiterii").eq("firma_id", firmaId),
      sb.from("persoane_firma").select("nume, rol, certificat_document_id, certificat_valabil_pana").eq("firma_id", firmaId).eq("rol", "responsabil_deseuri"),
    ]);
    if ((aut ?? []).length === 0) s.push({ text: "Încarcă autorizația de mediu", link: `${baza}/autorizatie` });
    for (const a of aut ?? []) {
      const t = termenViza(a.data_emiterii, an);
      if (!are("viza_mediu", an) && Number(a.data_emiterii.slice(0, 4)) < an && dupaZile(120) >= t.aniversare)
        s.push({ text: `Viza anuală ${an} pentru autorizația de mediu nr. ${a.numar}`, detaliu: `Cererea se depune între ${fData(t.de_la)} și ${fData(t.pana_la)}.`, link: `${baza}/autorizatie`, urgent: t.pana_la <= peste30 });
    }
    if ((pers ?? []).length === 0)
      s.push({ text: "Desemnează persoana responsabilă cu gestiunea deșeurilor", detaliu: "OUG 92/2021, art. 23 alin. (4)", link: `/f/${firmaId}/membri` });
    else if (!(pers ?? []).some((p) => p.certificat_document_id && (!p.certificat_valabil_pana || p.certificat_valabil_pana >= azi)))
      s.push({ text: "Încarcă certificatul de instruire al persoanei responsabile cu deșeurile", detaliu: "OUG 92/2021, art. 23 alin. (5)", link: `${baza}/autorizatie` });
  }
  if (active.has("medicale")) {
    const [{ data: doc }, { data: contr }, { data: stoc }] = await Promise.all([
      sb.from("documente_anuale").select("tip, an, depus_la").eq("firma_id", firmaId).in("tip", ["plan_medicale", "certificat_coordonator", "instruire_medicale"]).order("depus_la", { ascending: false }),
      sb.from("contracte").select("coduri_deseuri, valabil_pana_la").eq("firma_id", firmaId),
      sb.from("medicale_stocare").select("data, zile").eq("firma_id", firmaId).gt("zile", 7).gte("data", dupaZile(-90)),
    ]);
    const ultim = (tip: string) => (doc ?? []).find((d) => d.tip === tip)?.depus_la as string | undefined;
    const plus = (d: string, luni: number) => { const x = new Date(d + "T00:00:00Z"); x.setUTCMonth(x.getUTCMonth() + luni); return x.toISOString().slice(0, 10); };
    const m = `${baza}/medicale`;
    if (!ultim("plan_medicale")) s.push({ text: "Încarcă planul propriu de gestionare a deșeurilor medicale", detaliu: "Ord. MS 1226/2012, art. 2 alin. (4)", link: m });
    const cert = ultim("certificat_coordonator");
    if (!cert || plus(cert, 36) <= peste30)
      s.push({ text: cert ? `Certificarea coordonatorului pentru deșeurile medicale expiră la ${fData(plus(cert, 36))}` : "Încarcă certificatul INSP al coordonatorului pentru deșeurile medicale", detaliu: "Ord. MS 1226/2012, art. 58 lit. a): o dată la 3 ani", link: m, urgent: !!cert && plus(cert, 36) < azi });
    const instr = ultim("instruire_medicale");
    if (!instr || plus(instr, 12) <= peste30)
      s.push({ text: instr ? `Instruirea personalului privind deșeurile medicale: următoarea până la ${fData(plus(instr, 12))}` : "Încarcă dovada instruirii personalului privind deșeurile medicale", detaliu: "Ord. MS 1226/2012, art. 55 alin. (2): cel mult 12 luni", link: m, urgent: !!instr && plus(instr, 12) < azi });
    if (!(contr ?? []).some((c) => (c.coduri_deseuri as string[]).some((k) => k.startsWith("18")) && (!c.valabil_pana_la || c.valabil_pana_la >= azi)))
      s.push({ text: "Adaugă contractul cu operatorul autorizat pentru deșeurile medicale (coduri 18)", detaliu: "Ord. MS 1226/2012, art. 38", link: `/f/${firmaId}/contracte`, urgent: true });
    if (!are("raport_medicale", an - 1)) s.push({ text: `Raportul anual privind gestiunea deșeurilor medicale pe ${an - 1}`, detaliu: "Ord. MS 1226/2012, art. 52 alin. (2)", link: m });
    for (const r of stoc ?? [])
      s.push({ text: `Deșeuri infecțioase stocate ${r.zile} zile până la predarea din ${fData(r.data)}`, detaliu: "Limita: 48 de ore, cel mult 7 zile sub 4°C (art. 34)", link: m, urgent: true });
  }
  return s;
}
