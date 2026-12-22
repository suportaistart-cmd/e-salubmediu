import type { contextFirma } from "@/lib/firma";
import { evidentaAn } from "../evidenta/date";
import { autorizatieLaData, lipsuriMunicipal, lipsuriPredare, type Autorizatie } from "./dovada";

type Sb = Awaited<ReturnType<typeof contextFirma>>["sb"];
type Colector = { denumire: string; cui: string } | null;
export type Contract = { id: string; tip: string; numar: string; data: string; valabil_pana_la: string | null; coduri_deseuri: string[]; document_id: string | null; colector_id: string | null; colectori: Colector; colectori_propusi: { denumire: string } | null };
type Predare = { id: string; punct_lucru_id: string; data: string; cod_deseu: string; cantitate_kg: number; tip_document: string | null; numar_document: string | null; document_id: string | null; contract_id: string | null; colector_id: string | null; colectori: Colector; colectori_propusi: { denumire: string } | null };
type Plata = { id: string; data: string; suma: number; document_id: string | null };
type Decizie = { id: string; numar: string; data: string; suma: number; document_id: string | null; reziduale_mc: number | null; reciclabile_mc: number | null; biodegradabile_mc: number | null; plati: Plata[] };
type Declaratie = { id: string; punct_lucru_id: string; versiune: number; numar_inregistrare: string | null; depusa_la: string | null; luni: Record<string, { kg?: number[] }> | null; plati: Plata[]; decizii_impunere: Decizie[] };

export const FRACTII = [["reziduale", "Reziduale"], ["reciclabile", "Reciclabile"], ["biodegradabile", "Biodegradabile"]] as const;
export const numeDocument = (p: { tip_document: string | null; numar_document: string | null }) =>
  `${p.tip_document ?? "document"} nr. ${p.numar_document ?? "—"}`;
export const numeColector = (p: { colectori: { denumire: string } | null; colectori_propusi: { denumire: string } | null }) =>
  p.colectori?.denumire ?? p.colectori_propusi?.denumire ?? "colector necunoscut";

// Tot ce intră în dosar pentru un an; aceleași date pentru pagină și pentru PDF.
export async function dosarAn(sb: Sb, firma: string, an: number) {
  const [rPuncte, rPredari, rContracte, rDeclaratii, rPersoane] = await Promise.all([
    sb.from("puncte_lucru").select("id, denumire, adresa").eq("firma_id", firma).order("creat_la"),
    sb.from("predari").select("id, punct_lucru_id, data, cod_deseu, cantitate_kg, tip_document, numar_document, document_id, contract_id, colector_id, colectori(denumire, cui), colectori_propusi(denumire)")
      .eq("firma_id", firma).eq("sursa", "document").gte("data", `${an}-01-01`).lte("data", `${an}-12-31`).order("data").order("introdus_la"),
    sb.from("contracte").select("id, tip, numar, data, valabil_pana_la, coduri_deseuri, document_id, colector_id, colectori(denumire, cui), colectori_propusi(denumire)")
      .eq("firma_id", firma).lte("data", `${an}-12-31`).or(`valabil_pana_la.is.null,valabil_pana_la.gte.${an}-01-01`).order("data"),
    sb.from("declaratii").select("id, punct_lucru_id, versiune, numar_inregistrare, depusa_la, luni, plati(id, data, suma, document_id), decizii_impunere(id, numar, data, suma, document_id, reziduale_mc, reciclabile_mc, biodegradabile_mc, plati(id, data, suma, document_id))")
      .eq("firma_id", firma).eq("an", an).eq("stare", "depusa").order("versiune"),
    sb.from("persoane_firma").select("rol, nume, functie").eq("firma_id", firma),
  ]);
  for (const r of [rPuncte, rPredari, rContracte, rDeclaratii, rPersoane]) if (r.error) throw new Error(r.error.message);
  const puncte = (rPuncte.data ?? []) as { id: string; denumire: string; adresa: string }[];
  const contracte = (rContracte.data ?? []) as unknown as Contract[];
  const declaratii = (rDeclaratii.data ?? []) as unknown as Declaratie[];
  const brute = (rPredari.data ?? []) as unknown as Predare[];

  const colectori = [...new Set([...contracte, ...brute].map((c) => c.colector_id).filter(Boolean))] as string[];
  const { data: aut, error: eAut } = colectori.length
    ? await sb.from("autorizatii_colectori").select("colector_id, numar, emitent, valabil_de_la, valabil_pana_la, coduri_deseuri, document_link").in("colector_id", colectori)
    : { data: [], error: null };
  if (eAut) throw new Error(eAut.message);
  const autorizatii = (aut ?? []) as Autorizatie[];

  // Contractul predării poate fi expirat înainte de anul ales; îl luăm separat ca să spunem exact ce lipsește.
  const lipsa = [...new Set(brute.map((p) => p.contract_id).filter((id): id is string => !!id && !contracte.some((c) => c.id === id)))];
  const { data: extra } = lipsa.length
    ? await sb.from("contracte").select("id, tip, numar, data, valabil_pana_la, coduri_deseuri, document_id, colector_id, colectori(denumire, cui), colectori_propusi(denumire)").in("id", lipsa)
    : { data: [] };
  const dupaId = new Map([...contracte, ...((extra ?? []) as unknown as Contract[])].map((c) => [c.id, c]));

  const predari = brute.map((p, i) => {
    const contract = (p.contract_id && dupaId.get(p.contract_id)) || null;
    const autorizatie = autorizatieLaData(autorizatii, p.colector_id, p.cod_deseu, p.data);
    return { ...p, nr: `P${i + 1}`, contract, autorizatie, lipsuri: lipsuriPredare(p, contract, autorizatie) };
  });

  const evidenta = await Promise.all(puncte.map(async (p) => ({ p, randuri: await evidentaAn(sb, firma, p.id, an) })));

  const municipal = evidenta
    .map(({ p, randuri }) => ({ p, ale: declaratii.filter((d) => d.punct_lucru_id === p.id), dinDeclaratie: randuri.some((r) => Number(r.din_declaratie_kg) > 0) }))
    .filter((x) => x.ale.length > 0 || x.dinDeclaratie)
    .map(({ p, ale }, i) => {
      // Ultima declarație depusă acoperă tot anul, deci decizia ei e cea în vigoare.
      const ultima = ale.at(-1) ?? null;
      const decizie = [...(ultima?.decizii_impunere ?? [])].sort((a, b) => b.data.localeCompare(a.data))[0] ?? null;
      const plati = ale.flatMap((d) => [...d.plati, ...d.decizii_impunere.flatMap((z) => z.plati)]).sort((a, b) => a.data.localeCompare(b.data));
      const cantitati = decizie && ultima ? FRACTII.map(([k, nume]) => ({
        nume,
        mc: decizie[`${k}_mc`],
        kg: (ultima.luni?.[k]?.kg ?? []).reduce((s, v) => s + Number(v), 0),
      })) : [];
      return { nr: `U${i + 1}`, punct: p, ultima, decizie, plati, cantitati, lipsuri: lipsuriMunicipal(decizie, plati) };
    });

  const toate = [...municipal, ...predari];
  return {
    an, evidenta, predari, municipal, contracte, autorizatii,
    persoane: (rPersoane.data ?? []) as { rol: string; nume: string; functie: string | null }[],
    cuDovada: toate.filter((x) => x.lipsuri.length === 0).length, total: toate.length,
  };
}
export type DateDosar = Awaited<ReturnType<typeof dosarAn>>;

// Anexele la care trimite un rând din registru.
export const anexeRand = (d: DateDosar, punct: string, r: { luna: string; cod_deseu: string; din_declaratie_kg: number | null }) => [
  ...(Number(r.din_declaratie_kg) > 0 ? d.municipal.filter((m) => m.punct.id === punct).map((m) => m.nr) : []),
  ...d.predari.filter((p) => p.punct_lucru_id === punct && p.cod_deseu === r.cod_deseu && p.data.slice(0, 7) === r.luna.slice(0, 7)).map((p) => p.nr),
];

export const numePersoana = (p: { rol: string; nume: string; functie: string | null }) =>
  `${p.rol === "responsabil_deseuri" ? "Responsabil gestiunea deșeurilor" : "Reprezentant legal"}: ${p.nume}${p.functie ? `, ${p.functie}` : ""}`;
