import type { contextFirma } from "@/lib/firma";
import { data as fData, dupaZile } from "@/lib/format";
import { moduleActive, type CodModul } from "@/lib/module";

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
  const active = await moduleActive(sb, firmaId);
  const s: Sarcina[] = [];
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
  return s;
}
